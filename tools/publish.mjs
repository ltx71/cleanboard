/**
 * 通过 GitHub REST API 发布仓库（无需本地 git）。
 * 用法：GH_TOKEN=xxx node tools/publish.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TOKEN = process.env.GH_TOKEN;
const OWNER = process.env.GH_OWNER || 'ltx71';
const REPO = process.env.GH_REPO || 'cleanboard';
const BRANCH = 'main';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

if (!TOKEN) {
  console.error('缺少 GH_TOKEN');
  process.exit(1);
}

const API = 'https://api.github.com';
const headers = {
  Authorization: `Bearer ${TOKEN}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'CleanBoard-Publisher',
  'Content-Type': 'application/json',
};

const IGNORE_DIRS = new Set(['.git', 'node_modules', 'data', 'raw', '__pycache__', '.idea', '.vscode']);
const IGNORE_FILES = new Set(['tmp-token.mjs', '.env', 'make_contact.py']);
const MAX_FILE = 8 * 1024 * 1024;

async function call(method, endpoint, body) {
  const res = await fetch(`${API}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* ignore */ }
  if (!res.ok) {
    const err = new Error(`${method} ${endpoint} → ${res.status} ${json?.message || text.slice(0, 200)}`);
    err.status = res.status;
    err.body = json;
    throw err;
  }
  return json;
}

function walk(dir, base = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = path.join(base, entry.name).replace(/\\/g, '/');
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (IGNORE_DIRS.has(entry.name)) continue;
      out.push(...walk(full, rel));
    } else {
      if (IGNORE_FILES.has(entry.name)) continue;
      if (entry.name.endsWith('.log')) continue;
      if (fs.statSync(full).size > MAX_FILE) {
        console.log(`skip large file ${rel}`);
        continue;
      }
      out.push({ rel, full });
    }
  }
  return out;
}

const DESCRIPTION = '液态玻璃风格的高校值日签到与存证平台：手写签名 · 现场照片 · 服务端时间戳 · Excel 名单核对 · 邀请码时效 · PWA 全端可用。Node.js 零依赖。';

async function main() {
  console.log(`publishing ${OWNER}/${REPO} …`);

  let repo;
  try {
    repo = await call('POST', '/user/repos', {
      name: REPO,
      description: DESCRIPTION,
      private: false,
      has_issues: true,
      has_projects: false,
      has_wiki: false,
      auto_init: false,
    });
    console.log('repo created:', repo.html_url);
  } catch (err) {
    if (err.status === 422) {
      repo = await call('GET', `/repos/${OWNER}/${REPO}`);
      console.log('repo exists:', repo.html_url);
    } else throw err;
  }

  const files = walk(ROOT);
  console.log(`uploading ${files.length} files …`);

  // 空仓库无法直接创建 blob，先用 Contents API 初始化 main 分支
  let parentSha = null;
  try {
    const ref = await call('GET', `/repos/${OWNER}/${REPO}/git/ref/heads/${BRANCH}`);
    parentSha = ref.object.sha;
  } catch (err) {
    if (err.status !== 404 && err.status !== 409) throw err;
    await call('PUT', `/repos/${OWNER}/${REPO}/contents/README.md`, {
      message: 'chore: initialize repository',
      content: Buffer.from('# 净界 CleanBoard\n').toString('base64'),
    });
    const ref = await call('GET', `/repos/${OWNER}/${REPO}/git/ref/heads/${BRANCH}`);
    parentSha = ref.object.sha;
  }

  const tree = [];
  for (const file of files) {
    const buffer = fs.readFileSync(file.full);
    const blob = await call('POST', `/repos/${OWNER}/${REPO}/git/blobs`, {
      content: buffer.toString('base64'),
      encoding: 'base64',
    });
    tree.push({ path: file.rel, mode: '100644', type: 'blob', sha: blob.sha });
    process.stdout.write('.');
  }
  console.log('');

  const treeRes = await call('POST', `/repos/${OWNER}/${REPO}/git/trees`, { tree });
  const commit = await call('POST', `/repos/${OWNER}/${REPO}/git/commits`, {
    message: 'feat: 净界 CleanBoard v1.0.0 —— 液态玻璃值日签到与存证平台\n\n- 零依赖 Node.js 后端 + 原生 ES Modules 前端\n- 手写签名 / 照片留痕 / 服务端时间戳 / 复核闭环\n- Excel·CSV 名单核对、邀请码有效期、图形人机验证\n- PWA 全端可用，37 项端到端测试\n',
    tree: treeRes.sha,
    parents: parentSha ? [parentSha] : [],
    author: {
      name: 'ltx71',
      email: 'ltx71@users.noreply.github.com',
      date: new Date().toISOString(),
    },
  });

  await call('PATCH', `/repos/${OWNER}/${REPO}/git/refs/heads/${BRANCH}`, {
    sha: commit.sha,
    force: true,
  });

  try {
    await call('PATCH', `/repos/${OWNER}/${REPO}`, {
      description: DESCRIPTION,
      homepage: 'http://localhost:8787',
      default_branch: BRANCH,
    });
    await call('PUT', `/repos/${OWNER}/${REPO}/topics`, {
      names: ['pwa', 'nodejs', 'zero-dependency', 'liquid-glass', 'duty-roster', 'signature', 'campus', 'dormitory', 'vanilla-javascript', 'education'],
    });
  } catch (err) {
    console.log('repo metadata warning:', err.message);
  }

  console.log('');
  console.log(`done: https://github.com/${OWNER}/${REPO}`);
  console.log(`commit: ${commit.sha}`);
}

main().catch((err) => {
  console.error('publish failed:', err.message);
  if (err.body) console.error(JSON.stringify(err.body, null, 2));
  process.exit(1);
});
