/**
 * 净界 CleanBoard · 通用工具层
 * 零依赖：HTTP 响应、请求体解析、校验、限流、ID、时间
 */
import crypto from 'node:crypto';

/* ------------------------------- 错误 ------------------------------- */

export class HttpError extends Error {
  constructor(status, code, message, fields = null) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export const bad = (message, fields) => new HttpError(400, 'bad_request', message, fields);
export const unauthorized = (message = '登录状态已失效，请重新登录') => new HttpError(401, 'unauthorized', message);
export const forbidden = (message = '没有操作权限') => new HttpError(403, 'forbidden', message);
export const notFound = (message = '资源不存在') => new HttpError(404, 'not_found', message);
export const conflict = (message, fields) => new HttpError(409, 'conflict', message, fields);
export const tooMany = (message, retryAfter = 60) => {
  const err = new HttpError(429, 'too_many_requests', message);
  err.retryAfter = retryAfter;
  return err;
};

/* ------------------------------- 响应 ------------------------------- */

export function sendJson(res, status, payload, extraHeaders = {}) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

export function ok(res, data = null, status = 200) {
  sendJson(res, status, { ok: true, data });
}

export function fail(res, err) {
  const status = err instanceof HttpError ? err.status : 500;
  const body = {
    ok: false,
    error: {
      code: err instanceof HttpError ? err.code : 'internal_error',
      message: err instanceof HttpError ? err.message : '服务器开小差了，请稍后重试',
      ...(err.fields ? { fields: err.fields } : {}),
    },
  };
  const headers = {};
  if (err.retryAfter) headers['Retry-After'] = String(err.retryAfter);
  sendJson(res, status, body, headers);
}

/* ----------------------------- 请求体解析 ---------------------------- */

const MAX_BODY = 18 * 1024 * 1024; // 18MB：最多 9 张压缩图 + 3 张签名

export async function readJson(req, limit = MAX_BODY) {
  const type = String(req.headers['content-type'] || '');
  if (!type.includes('application/json')) {
    throw new HttpError(415, 'unsupported_media_type', '请求格式必须为 application/json');
  }
  const declared = Number(req.headers['content-length'] || 0);
  if (declared > limit) throw new HttpError(413, 'payload_too_large', '提交内容过大，请减少图片数量或压缩后重试');

  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) {
      req.destroy();
      throw new HttpError(413, 'payload_too_large', '提交内容过大，请减少图片数量或压缩后重试');
    }
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw bad('请求内容不是合法的 JSON');
  }
}

/* ------------------------------- 校验 ------------------------------- */

export function text(value, label, { min = 1, max = 100, required = true, trim = true } = {}) {
  let v = typeof value === 'string' ? value : value == null ? '' : String(value);
  if (trim) v = v.trim();
  if (!v) {
    if (required) throw bad(`${label}不能为空`, { [label]: `${label}不能为空` });
    return '';
  }
  if (v.length < min) throw bad(`${label}至少需要 ${min} 个字符`, { [label]: `${label}至少需要 ${min} 个字符` });
  if (v.length > max) throw bad(`${label}不能超过 ${max} 个字符`, { [label]: `${label}不能超过 ${max} 个字符` });
  return v;
}

export const PHONE_RE = /^1[3-9]\d{9}$/;

export function phone(value, label = '手机号', { required = true } = {}) {
  const v = String(value ?? '').replace(/[\s-]/g, '');
  if (!v) {
    if (!required) return '';
    throw bad(`请填写${label}`, { [label]: `请填写${label}` });
  }
  if (!PHONE_RE.test(v)) throw bad(`${label}格式不正确`, { [label]: `${label}格式不正确` });
  return v;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
export function dateStr(value, label = '日期', { required = true } = {}) {
  const v = String(value ?? '').trim();
  if (!v) {
    if (!required) return '';
    throw bad(`请选择${label}`, { [label]: `请选择${label}` });
  }
  const m = DATE_RE.exec(v);
  if (!m) throw bad(`${label}格式应为 YYYY-MM-DD`, { [label]: `${label}格式不正确` });
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
    throw bad(`${label}不是一个有效的日期`, { [label]: `${label}不是一个有效的日期` });
  }
  return v;
}

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
export function timeStr(value, label = '时间', { required = true } = {}) {
  const v = String(value ?? '').trim();
  if (!v) {
    if (!required) return '';
    throw bad(`请选择${label}`, { [label]: `请选择${label}` });
  }
  if (!TIME_RE.test(v)) throw bad(`${label}格式应为 HH:mm`, { [label]: `${label}格式不正确` });
  return v;
}

export function oneOf(value, allowed, label = '选项') {
  if (!allowed.includes(value)) throw bad(`${label}不合法`);
  return value;
}

export function int(value, { min = Number.MIN_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER, fallback = 0 } = {}) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/* ------------------------------- 标识 ------------------------------- */

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 去掉易混淆字符 I O 0 1

export function randomCode(length = 6) {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

export function newId(prefix) {
  return `${prefix}_${crypto.randomBytes(9).toString('base64url')}`;
}

export function newToken(bytes = 24) {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

/* ------------------------------- 限流 ------------------------------- */

export function createLimiter({ windowMs, max }) {
  const buckets = new Map();
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, item] of buckets) if (item.resetAt <= now) buckets.delete(key);
  }, Math.min(windowMs, 60_000));
  timer.unref?.();

  return function hit(key) {
    const now = Date.now();
    let item = buckets.get(key);
    if (!item || item.resetAt <= now) {
      item = { count: 0, resetAt: now + windowMs };
      buckets.set(key, item);
    }
    item.count += 1;
    if (item.count > max) {
      const retryAfter = Math.max(1, Math.ceil((item.resetAt - now) / 1000));
      throw tooMany('操作太频繁，请稍后再试', retryAfter);
    }
  };
}

/* ------------------------------- 时间 ------------------------------- */

export const nowIso = () => new Date().toISOString();

export function clientIp(req) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || req.socket?.remoteAddress || 'unknown';
}

export function dayKey(date = new Date()) {
  // 统一按东八区（赛事/校园场景）计算自然日
  const tz = new Date(date.getTime() + 8 * 3600 * 1000);
  return tz.toISOString().slice(0, 10);
}

export function addDays(key, delta) {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

export function weekStart(key) {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = (dt.getUTCDay() + 6) % 7; // 周一为一周起点
  dt.setUTCDate(dt.getUTCDate() - dow);
  return dt.toISOString().slice(0, 10);
}
