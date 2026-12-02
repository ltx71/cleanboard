/**
 * 净界 CleanBoard · 数据层
 * 单文件 JSON 存储 + 原子写入 + 串行写队列。
 * 选型说明：赛事演示环境要求「零依赖、可离线、可拷贝」，JSON 原子快照最稳妥；
 * 仓储接口已隔离，生产环境可平移到 SQLite / PostgreSQL（见 docs/设计文档.md）。
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { newId } from './util.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');
export const DATA_DIR = process.env.CLEANBOARD_DATA
  ? path.resolve(process.env.CLEANBOARD_DATA)
  : path.join(ROOT, 'data');
export const MEDIA_DIR = path.join(DATA_DIR, 'media');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const SECRET_FILE = path.join(DATA_DIR, '.secret');

function blankDb() {
  return {
    meta: { version: 1, createdAt: new Date().toISOString() },
    users: [],
    rooms: [],
    memberships: [],
    records: [],
  };
}

function ensureDirs() {
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
}

function load() {
  ensureDirs();
  if (!fs.existsSync(DB_FILE)) {
    const db = blankDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
    return db;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    const base = blankDb();
    return {
      ...base,
      ...parsed,
      meta: { ...base.meta, ...(parsed.meta || {}) },
      users: Array.isArray(parsed.users) ? parsed.users : [],
      rooms: Array.isArray(parsed.rooms) ? parsed.rooms : [],
      memberships: Array.isArray(parsed.memberships) ? parsed.memberships : [],
      records: Array.isArray(parsed.records) ? parsed.records : [],
    };
  } catch (err) {
    const backup = `${DB_FILE}.corrupt-${Date.now()}`;
    fs.copyFileSync(DB_FILE, backup);
    console.error(`[store] db.json 解析失败，已备份至 ${backup}`, err.message);
    const db = blankDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
    return db;
  }
}

export const db = load();

/* ------------------------------ 持久化 ------------------------------ */

let writeChain = Promise.resolve();

async function writeAtomic(payload) {
  const tmp = path.join(DATA_DIR, `.db-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.tmp`);
  await fsp.writeFile(tmp, payload, 'utf8');
  await fsp.rename(tmp, DB_FILE);
}

export function save() {
  const snapshot = JSON.stringify(db, null, 2);
  writeChain = writeChain.then(() => writeAtomic(snapshot)).catch((err) => {
    console.error('[store] 持久化失败', err);
  });
  return writeChain;
}

export async function flush() {
  await writeChain;
}

/* ------------------------------ 密钥 ------------------------------ */

export function appSecret() {
  ensureDirs();
  if (process.env.CLEANBOARD_SECRET) return process.env.CLEANBOARD_SECRET;
  if (fs.existsSync(SECRET_FILE)) return fs.readFileSync(SECRET_FILE, 'utf8').trim();
  const secret = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(SECRET_FILE, secret, { mode: 0o600 });
  return secret;
}

/* ------------------------------ 媒体 ------------------------------ */

const DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$/;

export function decodeImage(dataUrl, { maxBytes = 6 * 1024 * 1024 } = {}) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return null;
  const m = DATA_URL_RE.exec(dataUrl);
  if (!m) return null;
  const buf = Buffer.from(m[2].replace(/\s/g, ''), 'base64');
  if (!buf.length || buf.length > maxBytes) return null;

  // 魔数校验：拒绝伪装成图片的可执行内容
  const isPng = buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isJpeg = buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isWebp = buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP';
  if (!isPng && !isJpeg && !isWebp) return null;

  const ext = m[1] === 'jpg' ? 'jpeg' : m[1];
  if (ext === 'png' && !isPng) return null;
  if (ext === 'jpeg' && !isJpeg) return null;
  if (ext === 'webp' && !isWebp) return null;
  return { buf, ext };
}

export async function saveMedia(dataUrl, kind = 'img', options) {
  const decoded = decodeImage(dataUrl, options);
  if (!decoded) return null;
  const name = `${kind}_${crypto.randomBytes(12).toString('hex')}.${decoded.ext}`;
  await fsp.writeFile(path.join(MEDIA_DIR, name), decoded.buf);
  return name;
}

export function mediaFile(name) {
  const safe = path.basename(String(name));
  if (!/^(img|sig)_[a-f0-9]{24}\.(png|jpe?g|webp)$/.test(safe)) return null;
  const full = path.join(MEDIA_DIR, safe);
  if (!fs.existsSync(full)) return null;
  return full;
}

/* ---------------------------- 领域查询 ---------------------------- */

export const findUserById = (id) => db.users.find((u) => u.id === id) || null;
export const findUserByPhone = (phone) => db.users.find((u) => u.phone === phone) || null;
export const findRoom = (id) => db.rooms.find((r) => r.id === id) || null;
export const findRoomByCode = (code) => db.rooms.find((r) => r.inviteCode === String(code).toUpperCase()) || null;
export const membershipsOfRoom = (roomId) => db.memberships.filter((m) => m.roomId === roomId);
export const membershipsOfUser = (userId) => db.memberships.filter((m) => m.userId === userId);
export const membershipOf = (roomId, userId) =>
  db.memberships.find((m) => m.roomId === roomId && m.userId === userId) || null;
export const recordsOfRoom = (roomId) => db.records.filter((r) => r.roomId === roomId);
export const findRecord = (id) => db.records.find((r) => r.id === id) || null;

export function uniqueInviteCode() {
  for (let i = 0; i < 40; i += 1) {
    const code = randomCode(6);
    if (!findRoomByCode(code)) return code;
  }
  throw new Error('邀请码生成失败，请重试');
}

function randomCode(length) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

export function createUser({ phone, name, studentNo, college }) {
  const user = {
    id: newId('u'),
    phone,
    name: name || '',
    studentNo: studentNo || '',
    college: college || '',
    createdAt: new Date().toISOString(),
    lastLoginAt: new Date().toISOString(),
    bindings: {},
  };
  db.users.push(user);
  return user;
}

export function createRoom({ name, roomNo, college, ownerId, roleLabels, inviteDays = 7, spaceType = 'dorm' }) {
  const room = {
    id: newId('r'),
    name,
    roomNo,
    college,
    ownerId,
    spaceType,
    inviteCode: uniqueInviteCode(),
    inviteExpiresAt: inviteDays > 0 ? new Date(Date.now() + inviteDays * 86400000).toISOString() : null,
    roleLabels: roleLabels || { admin: '主理人', member: '值日官' },
    roster: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  db.rooms.push(room);
  return room;
}

export function addMembership({ roomId, userId, role }) {
  const existing = membershipOf(roomId, userId);
  if (existing) return existing;
  const membership = { id: newId('m'), roomId, userId, role, joinedAt: new Date().toISOString() };
  db.memberships.push(membership);
  return membership;
}
