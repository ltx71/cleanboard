/**
 * 净界 CleanBoard · 身份认证
 * 手机号 + 一次性验证码（短信通道可插拔）→ 无状态 HMAC 会话令牌。
 */
import crypto from 'node:crypto';
import { appSecret, db, findUserById, findUserByPhone, createUser, save } from './store.js';
import { HttpError, bad, tooMany, unauthorized, createLimiter, safeEqual, nowIso } from './util.js';

const SECRET = appSecret();
const TTL_MS = 30 * 24 * 3600 * 1000;

const sendPhoneLimiter = createLimiter({ windowMs: 60 * 1000, max: 1 });
const sendIpLimiter = createLimiter({ windowMs: 60 * 60 * 1000, max: 40 });

const otpStore = new Map(); // phone -> { hash, expiresAt, attempts, sentAt }

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

function sign(payload) {
  return crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
}

export function issueToken(user) {
  const payload = b64url(
    JSON.stringify({ uid: user.id, iat: Date.now(), exp: Date.now() + TTL_MS }),
  );
  return `${payload}.${sign(payload)}`;
}

export function verifyToken(token) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, signature] = token.split('.');
  if (!payload || !signature || !safeEqual(signature, sign(payload))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.uid || !data.exp || data.exp < Date.now()) return null;
    return findUserById(data.uid);
  } catch {
    return null;
  }
}

export function userFromRequest(req) {
  const header = String(req.headers.authorization || '');
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  return token ? verifyToken(token) : null;
}

export function requireUser(req) {
  const user = userFromRequest(req);
  if (!user) throw unauthorized();
  return user;
}

/* ----------------------------- 验证码 ----------------------------- */

function hashCode(phone, code) {
  return crypto.createHmac('sha256', SECRET).update(`${phone}:${code}`).digest('hex');
}

const DEV_MODE = process.env.CLEANBOARD_PRODUCTION !== '1';

export function requestCode(phone, ip) {
  const existing = otpStore.get(phone);
  if (existing && Date.now() - existing.sentAt < 60_000) {
    const wait = Math.ceil((60_000 - (Date.now() - existing.sentAt)) / 1000);
    throw tooMany(`验证码已发送，请 ${wait} 秒后再试`, wait);
  }
  sendPhoneLimiter(phone);
  sendIpLimiter(ip);

  const code = String(crypto.randomInt(100000, 1000000));
  otpStore.set(phone, {
    hash: hashCode(phone, code),
    expiresAt: Date.now() + 5 * 60 * 1000,
    attempts: 0,
    sentAt: Date.now(),
  });

  if (DEV_MODE) console.log(`[auth] 演示验证码 ${phone} -> ${code}`);

  // 生产环境在此处调用短信服务商（阿里云 / 腾讯云 / 华为云），失败时抛错即可。
  return {
    expiresIn: 300,
    resendAfter: 60,
    devCode: DEV_MODE ? code : undefined,
  };
}

export function verifyCode(phone, code) {
  const entry = otpStore.get(phone);
  if (!entry) throw bad('请先获取验证码', { code: '请先获取验证码' });
  if (entry.expiresAt < Date.now()) {
    otpStore.delete(phone);
    throw bad('验证码已过期，请重新获取', { code: '验证码已过期' });
  }
  if (entry.attempts >= 5) {
    otpStore.delete(phone);
    throw new HttpError(429, 'too_many_attempts', '尝试次数过多，请重新获取验证码');
  }
  entry.attempts += 1;
  if (!safeEqual(hashCode(phone, code), entry.hash)) {
    throw bad(`验证码不正确，还可尝试 ${5 - entry.attempts} 次`, { code: '验证码不正确' });
  }
  otpStore.delete(phone);

  let user = findUserByPhone(phone);
  let isNew = false;
  if (!user) {
    user = createUser({ phone });
    isNew = true;
  }
  user.lastLoginAt = nowIso();
  save();

  return {
    token: issueToken(user),
    user,
    isNew,
    needsProfile: !user.name || !user.studentNo || !user.college,
  };
}

export function checkLoginThrottle(phone, ip) {
  sendIpLimiter(ip);
  const entry = otpStore.get(phone);
  return entry;
}

export function otpCount() {
  return otpStore.size;
}

export function sessionTtlDays() {
  return TTL_MS / 86400000;
}

export function stats() {
  return { users: db.users.length, rooms: db.rooms.length, records: db.records.length, pendingOtps: otpStore.size };
}
