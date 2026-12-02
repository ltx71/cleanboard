/**
 * 净界 CleanBoard · HTTP 服务
 * 原生 Node（零第三方依赖）：静态资源 + 媒体文件 + API 路由 + gzip + 安全响应头
 */
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { handleApi } from './api.js';
import { fail, HttpError } from './util.js';
import { flush, mediaFile, ROOT, DATA_DIR } from './store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.join(ROOT, 'web');
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Content-Security-Policy': [
    "default-src 'self'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self'",
    "font-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
  ].join('; '),
};

const gzipCache = new Map();

function sendStatic(req, res, filePath, { immutable = false } = {}) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return false;
  }
  if (!stat.isFile()) return false;

  const ext = path.extname(filePath).toLowerCase();
  const etag = `"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  const isText = /^(text\/|application\/(json|manifest\+json)|image\/svg)/.test(MIME[ext] || '');

  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, { ETag: etag, 'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache' });
    res.end();
    return true;
  }

  const headers = {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    ETag: etag,
    'X-Content-Type-Options': 'nosniff',
  };

  const acceptsGzip = /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''));
  if (isText && acceptsGzip && stat.size > 1024) {
    const cacheKey = `${filePath}:${etag}`;
    let buf = gzipCache.get(cacheKey);
    if (!buf) {
      buf = zlib.gzipSync(fs.readFileSync(filePath), { level: 6 });
      if (gzipCache.size > 40) gzipCache.clear();
      gzipCache.set(cacheKey, buf);
    }
    headers['Content-Encoding'] = 'gzip';
    headers['Content-Length'] = buf.length;
    headers.Vary = 'Accept-Encoding';
    res.writeHead(200, headers);
    res.end(buf);
    return true;
  }

  headers['Content-Length'] = stat.size;
  res.writeHead(200, headers);
  fs.createReadStream(filePath).pipe(res);
  return true;
}

function serveMedia(req, res, pathname) {
  const name = pathname.replace(/^\/media\//, '');
  const file = mediaFile(name);
  if (!file) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return true;
  }
  return sendStatic(req, res, file, { immutable: true });
}

function logLine(req, res, start) {
  const ms = Date.now() - start;
  const status = res.statusCode;
  const time = new Date().toTimeString().slice(0, 8);
  console.log(`[${time}] ${status} ${req.method} ${decodeURIComponent(req.url)} ${ms}ms`);
}

const server = http.createServer(async (req, res) => {
  const start = Date.now();
  res.on('finish', () => {
    if (!String(req.url).startsWith('/media/')) logLine(req, res, start);
  });

  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);

  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      throw new HttpError(400, 'bad_request', '请求路径不合法');
    }

    if (pathname === '/api' || pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
      return;
    }

    if (pathname.startsWith('/media/')) {
      serveMedia(req, res, pathname);
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', Allow: 'GET, HEAD' });
      res.end('Method Not Allowed');
      return;
    }

    const relative = pathname.replace(/^\/+/, '');
    const target = path.resolve(WEB_DIR, relative || 'index.html');
    if (!target.startsWith(WEB_DIR + path.sep) && target !== WEB_DIR) {
      throw new HttpError(403, 'forbidden', '非法路径');
    }

    if (pathname === '/sw.js' || pathname === '/index.html' || pathname === '/') {
      res.setHeader('Service-Worker-Allowed', '/');
    }

    if (relative && sendStatic(req, res, target)) return;
    if (sendStatic(req, res, path.join(WEB_DIR, 'index.html'))) return;

    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<h1>404 · 页面不存在</h1>');
  } catch (err) {
    if (err instanceof HttpError) {
      fail(res, err);
    } else {
      console.error('[server] 未捕获异常', err);
      fail(res, new HttpError(500, 'internal_error', '服务器开小差了，请稍后重试'));
    }
  }
});

server.requestTimeout = 60_000;
server.headersTimeout = 65_000;

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n端口 ${PORT} 已被占用。请关闭占用程序，或使用：set PORT=8790 && npm start\n`);
    process.exit(1);
  }
  console.error(err);
  process.exit(1);
});

function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const item of list || []) {
      if (item.family === 'IPv4' && !item.internal) out.push({ name, address: item.address });
    }
  }
  return out;
}

server.listen(PORT, HOST, () => {
  const banner = [
    '',
    '  ┌─────────────────────────────────────────────────────────────┐',
    '  │  净界 CleanBoard · 智慧值日签到与存证平台                   │',
    '  │  Liquid Glass Duty Ledger                                   │',
    '  └─────────────────────────────────────────────────────────────┘',
    '',
    `  本机访问   http://localhost:${PORT}`,
  ];
  for (const item of lanAddresses()) {
    banner.push(`  局域网访问 http://${item.address}:${PORT}   (${item.name})  ← 手机连同一 Wi-Fi 可直接打开`);
  }
  banner.push(`  数据目录   ${DATA_DIR}`);
  banner.push('  演示模式   验证码会直接显示在登录页与终端中');
  banner.push('');
  banner.push('  按 Ctrl+C 停止服务');
  banner.push('');
  console.log(banner.join('\n'));
  console.log(`  [${new Date().toLocaleString('zh-CN', { hour12: false })}] 服务已启动，会话密钥指纹 ${crypto
    .createHash('sha256')
    .update(String(PORT))
    .digest('hex')
    .slice(0, 8)}`);
});

async function shutdown(signal) {
  console.log(`\n[server] 收到 ${signal}，正在保存数据并退出…`);
  server.close();
  await flush();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (err) => console.error('[server] unhandledRejection', err));
