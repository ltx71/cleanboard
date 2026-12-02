/**
 * 净界 CleanBoard · 图形人机验证
 * 服务端生成、服务端校验、一次一用；字符以 7 段线段绘制，不输出明文。
 */
import crypto from 'node:crypto';
import { appSecret } from './store.js';
import { safeEqual, newId, createLimiter, clientIp } from './util.js';

const SECRET = appSecret();
const TTL_MS = 3 * 60 * 1000;
const MAX_ATTEMPTS = 4;

const store = new Map(); // id -> { hash, expiresAt, attempts }
const limiter = createLimiter({ windowMs: 10 * 60 * 1000, max: 80 });

setInterval(() => {
  const now = Date.now();
  for (const [id, item] of store) if (item.expiresAt < now) store.delete(id);
}, 60_000).unref?.();

/* 7 段数码管：把字符画成线段，SVG 里没有可被直接读取的文本 */
const SEGMENTS = {
  a: [0.08, 0, 0.92, 0],
  b: [0.94, 0.06, 0.94, 0.48],
  c: [0.94, 0.54, 0.94, 0.96],
  d: [0.08, 1, 0.92, 1],
  e: [0.06, 0.54, 0.06, 0.96],
  f: [0.06, 0.06, 0.06, 0.48],
  g: [0.08, 0.5, 0.92, 0.5],
};

const DIGITS = {
  0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc',
  5: 'afgcd', 6: 'afgecd', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg',
};

const COLORS = ['#0f3b66', '#123f5c', '#1c3a7a', '#0d4f5c'];

function sr(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function hashCode(id, code) {
  return crypto.createHmac('sha256', SECRET).update(`${id}:${code}`).digest('hex');
}

function renderSvg(code, seed) {
  const rnd = sr(seed);
  const width = 168;
  const height = 58;
  const cellW = 28;
  const cellH = 40;
  const startX = 18;
  const startY = 9;
  const parts = [];

  parts.push(`<rect width="${width}" height="${height}" rx="12" fill="#eef6ff"/>`);
  parts.push(`<rect width="${width}" height="${height}" rx="12" fill="none" stroke="rgba(15,59,102,.12)"/>`);

  // 干扰曲线
  for (let i = 0; i < 4; i += 1) {
    const y1 = 8 + rnd() * 42;
    const y2 = 8 + rnd() * 42;
    parts.push(
      `<path d="M2 ${y1.toFixed(1)} C ${40 + rnd() * 20} ${(rnd() * 50).toFixed(1)}, ${90 + rnd() * 20} ${(rnd() * 50).toFixed(1)}, ${width - 2} ${y2.toFixed(1)}" stroke="rgba(30,80,140,.18)" stroke-width="1.2" fill="none"/>`,
    );
  }
  // 噪点
  for (let i = 0; i < 26; i += 1) {
    parts.push(`<circle cx="${(rnd() * width).toFixed(1)}" cy="${(rnd() * height).toFixed(1)}" r="${(0.6 + rnd() * 1.4).toFixed(1)}" fill="rgba(20,60,110,.22)"/>`);
  }

  [...code].forEach((digit, index) => {
    const x = startX + index * (cellW + 6);
    const y = startY + (rnd() - 0.5) * 4;
    const angle = (rnd() - 0.5) * 10;
    const color = COLORS[Math.floor(rnd() * COLORS.length)];
    const segments = DIGITS[digit] || '';
    const lines = segments
      .split('')
      .map((key) => {
        const [x1, y1, x2, y2] = SEGMENTS[key];
        return `<line x1="${(x1 * cellW).toFixed(1)}" y1="${(y1 * cellH).toFixed(1)}" x2="${(x2 * cellW).toFixed(1)}" y2="${(y2 * cellH).toFixed(1)}"/>`;
      })
      .join('');
    parts.push(
      `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angle.toFixed(1)} ${cellW / 2} ${cellH / 2})" stroke="${color}" stroke-width="3.4" stroke-linecap="round" fill="none" opacity="0.92">${lines}</g>`,
    );
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="图形验证码">${parts.join('')}</svg>`;
}

export function createCaptcha(req) {
  limiter(clientIp(req));
  const id = newId('c');
  const code = Array.from({ length: 4 }, () => String(crypto.randomInt(0, 10))).join('');
  const seed = crypto.randomInt(1, 2 ** 31 - 1);
  store.set(id, {
    hash: hashCode(id, code),
    expiresAt: Date.now() + TTL_MS,
    attempts: 0,
  });
  const isDev = process.env.CLEANBOARD_PRODUCTION !== '1';
  return {
    id,
    svg: renderSvg(code, seed),
    expiresIn: Math.floor(TTL_MS / 1000),
    ...(isDev ? { devAnswer: code } : {}),
  };
}

export function verifyCaptcha(id, answer) {
  if (!id || !answer) return false;
  const entry = store.get(String(id));
  if (!entry) return false;
  if (entry.expiresAt < Date.now()) { store.delete(String(id)); return false; }
  entry.attempts += 1;
  if (entry.attempts > MAX_ATTEMPTS) { store.delete(String(id)); return false; }
  const ok = safeEqual(hashCode(String(id), String(answer).trim()), entry.hash);
  if (ok) store.delete(String(id));
  return ok;
}
