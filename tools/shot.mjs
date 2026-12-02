/**
 * 无头浏览器截图 + 控制台错误采集（CDP，零依赖）
 * 用法：node tools/shot.mjs <url> <out.png> [width] [height] [scale]
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const EDGE = process.env.EDGE_PATH
  || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = Number(process.env.CDP_PORT || 9333);

const [, , url, out, widthArg, heightArg, scaleArg] = process.argv;
if (!url || !out) {
  console.error('usage: node tools/shot.mjs <url> <out.png> [width] [height] [scale]');
  process.exit(1);
}

const width = Number(widthArg || 1440);
const height = Number(heightArg || 1000);
const scale = Number(scaleArg || 1);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-cdp-'));

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(fn, timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      const value = await fn();
      if (value) return value;
    } catch { /* retry */ }
    await wait(150);
  }
  throw new Error('timeout');
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.handlers = [];
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        for (const handler of this.handlers) handler(msg);
      }
    });
  }

  send(method, params = {}) {
    this.id += 1;
    const id = this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP timeout: ${method}`));
        }
      }, 30000);
    });
  }

  on(fn) { this.handlers.push(fn); }
}

const browser = spawn(EDGE, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${profile}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-gpu',
  '--hide-scrollbars',
  '--disable-extensions',
  'about:blank',
], { stdio: 'ignore', detached: false });

let errors = [];

try {
  const version = await waitFor(async () => {
    const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
    return res.ok ? res.json() : null;
  }, 20000);

  const target = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' }).then((r) => r.json());
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  const cdp = new Cdp(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: scale, mobile: width < 700,
  });

  cdp.on((msg) => {
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      errors.push(d.exception?.description || d.text || 'Runtime exception');
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errors.push(msg.params.args.map((a) => a.value || a.description || '').join(' '));
    }
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      errors.push(`${msg.params.entry.text} ${msg.params.entry.url || ''}`);
    }
  });

  const loaded = new Promise((resolve) => {
    const timer = setTimeout(resolve, 12000);
    cdp.on((msg) => {
      if (msg.method === 'Page.loadEventFired') { clearTimeout(timer); resolve(); }
    });
  });

  await cdp.send('Page.navigate', { url });
  await loaded;
  await wait(2600);

  const state = await cdp.send('Runtime.evaluate', {
    expression: `JSON.stringify({title: document.title, ready: document.readyState, appLen: (document.querySelector('#app')||{}).innerHTML?.length || 0, body: document.body.innerText.slice(0,160)})`,
    returnByValue: true,
  });

  const shot = await cdp.send('Page.captureScreenshot', {
    format: 'png',
    fromSurface: true,
    captureBeyondViewport: false,
  });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));

  console.log(JSON.stringify({ out, bytes: fs.statSync(out).size, state: JSON.parse(state.result.value || '{}'), errors }, null, 2));

  try {
    const browserWs = new WebSocket(version.webSocketDebuggerUrl);
    await new Promise((r) => browserWs.addEventListener('open', r, { once: true }));
    browserWs.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
    await wait(300);
  } catch { /* ignore */ }
} catch (err) {
  console.error('shot failed:', err.message);
  if (errors.length) console.error(errors.join('\n'));
  process.exitCode = 1;
} finally {
  try { browser.kill(); } catch { /* ignore */ }
}
