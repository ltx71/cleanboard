/**
 * 净界 CleanBoard · API 层
 * 路由、鉴权、校验、序列化、统计
 */
import {
  db,
  save,
  findRoom,
  findRoomByCode,
  findUserById,
  membershipOf,
  membershipsOfRoom,
  membershipsOfUser,
  recordsOfRoom,
  findRecord,
  createRoom,
  addMembership,
  saveMedia,
} from './store.js';
import { requireUser, userFromRequest, requestCode, verifyCode } from './auth.js';
import { parseRoster, RosterError } from './roster.js';
import { createCaptcha, verifyCaptcha } from './captcha.js';
import {
  HttpError,
  ok,
  bad,
  notFound,
  forbidden,
  conflict,
  text,
  phone as phoneField,
  dateStr,
  timeStr,
  int,
  oneOf,
  newId,
  nowIso,
  dayKey,
  addDays,
  weekStart,
  createLimiter,
  clientIp,
  readJson,
  randomCode,
} from './util.js';

/* ============================== 路由表 ============================== */

const routes = [];

function on(method, pattern, handler, opts = {}) {
  routes.push({ method, parts: pattern.split('/').filter(Boolean), handler, ...opts });
}

const apiLimiter = createLimiter({ windowMs: 60_000, max: 400 });
const recordLimiter = createLimiter({ windowMs: 60 * 60_000, max: 30 });
const joinLimiter = createLimiter({ windowMs: 10 * 60_000, max: 20 });

/* ============================== 序列化 ============================== */

export function maskPhone(value) {
  const v = String(value || '');
  return v.length === 11 ? `${v.slice(0, 3)}****${v.slice(7)}` : v;
}

function defaultLabels() {
  return { admin: '主理人', member: '值日官' };
}

const SPACE_TYPES = ['dorm', 'classroom', 'lab', 'office', 'public'];

function labelsOf(room) {
  return { ...defaultLabels(), ...(room.roleLabels || {}) };
}

export function publicUser(user, { self = false } = {}) {
  if (!user) return null;
  const bindings = user.bindings || {};
  return {
    id: user.id,
    name: user.name || '',
    phone: self ? user.phone : maskPhone(user.phone),
    studentNo: user.studentNo || '',
    college: user.college || '',
    bindings: {
      wechat: bindings.wechat ? { boundAt: bindings.wechat.boundAt, nickname: bindings.wechat.nickname } : null,
      qq: bindings.qq ? { boundAt: bindings.qq.boundAt, nickname: bindings.qq.nickname } : null,
    },
    createdAt: user.createdAt,
    needsProfile: !user.name || !user.studentNo || !user.college,
  };
}

function memberView(membership, room) {
  const user = findUserById(membership.userId);
  return {
    membershipId: membership.id,
    role: membership.role,
    roleLabel: labelsOf(room)[membership.role],
    joinedAt: membership.joinedAt,
    user: publicUser(user),
  };
}

function roomView(room, membership) {
  const members = membershipsOfRoom(room.id);
  const records = recordsOfRoom(room.id);
  const latest = records.reduce((acc, r) => (!acc || r.submittedAt > acc ? r.submittedAt : acc), null);
  const inviteExpiresAt = room.inviteExpiresAt || null;
  return {
    id: room.id,
    name: room.name,
    roomNo: room.roomNo,
    college: room.college,
    spaceType: room.spaceType || 'dorm',
    inviteCode: room.inviteCode,
    inviteExpiresAt,
    inviteExpired: !!inviteExpiresAt && new Date(inviteExpiresAt).getTime() < Date.now(),
    roleLabels: labelsOf(room),
    ownerId: room.ownerId,
    memberCount: members.length,
    recordCount: records.length,
    hasRoster: !!room.roster,
    rosterCount: room.roster?.entries?.length || 0,
    lastRecordAt: latest,
    createdAt: room.createdAt,
    myRole: membership?.role || null,
    isOwner: room.ownerId === membership?.userId,
  };
}

function mediaUrl(file) {
  return file ? `/media/${file}` : null;
}

export function recordView(record) {
  return {
    id: record.id,
    roomId: record.roomId,
    dutyDate: record.dutyDate,
    dutyTime: record.dutyTime,
    leader: { name: record.leader.name, signature: mediaUrl(record.leader.signature) },
    keepers: (record.keepers || []).map((k) => ({
      name: k.name,
      phone: k.phone || '',
      signature: mediaUrl(k.signature),
    })),
    inspector: {
      name: record.inspector.name,
      phone: record.inspector.phone || '',
      signature: mediaUrl(record.inspector.signature),
    },
    photos: (record.photos || []).map(mediaUrl),
    note: record.note || '',
    submittedAt: record.submittedAt,
    submitter: (() => {
      const u = findUserById(record.userId);
      return u ? { id: u.id, name: u.name, phone: maskPhone(u.phone) } : null;
    })(),
    review: record.review || { status: 'pending' },
  };
}

/* ============================== 上下文 ============================== */

function roomContext(ctx, { admin = false } = {}) {
  const room = findRoom(ctx.params.id);
  if (!room) throw notFound('房间不存在或已被解散');
  const membership = membershipOf(room.id, ctx.user.id);
  if (!membership) throw forbidden('请先使用邀请码加入该房间');
  if (admin && room.ownerId !== ctx.user.id) {
    throw forbidden(`只有${labelsOf(room).admin}可以执行此操作`);
  }
  ctx.room = room;
  ctx.membership = membership;
  return room;
}

/* ============================== 认证 ============================== */

on('POST', '/api/auth/request-code', (ctx) => {
  const phone = phoneField(ctx.body.phone);
  if (!verifyCaptcha(ctx.body.captchaId, ctx.body.captchaCode)) {
    throw bad('人机验证未通过，请刷新验证码后重试', { captcha: '人机验证未通过' });
  }
  const result = requestCode(phone, clientIp(ctx.req));
  return { phone, ...result };
}, { auth: false });

on('GET', '/api/captcha', (ctx) => ({ captcha: createCaptcha(ctx.req) }), { auth: false });

on('POST', '/api/auth/verify', (ctx) => {
  const phone = phoneField(ctx.body.phone);
  const code = String(ctx.body.code || '').trim();
  if (!/^\d{6}$/.test(code)) throw bad('请输入 6 位数字验证码', { code: '请输入 6 位数字验证码' });
  return verifyCode(phone, code);
}, { auth: false });

on('GET', '/api/health', () => ({
  service: 'cleanboard',
  status: 'ok',
  time: nowIso(),
  stats: { users: db.users.length, rooms: db.rooms.length, records: db.records.length },
}), { auth: false });

/* ============================== 个人中心 ============================== */

on('GET', '/api/me', (ctx) => ({
  user: publicUser(ctx.user, { self: true }),
  rooms: membershipsOfUser(ctx.user.id)
    .map((m) => {
      const room = findRoom(m.roomId);
      if (!room) return null;
      return { room: roomView(room, m), role: m.role, roleLabel: labelsOf(room)[m.role] };
    })
    .filter(Boolean),
}));

on('PATCH', '/api/me', (ctx) => {
  const name = text(ctx.body.name, '姓名', { max: 20 });
  const studentNo = text(ctx.body.studentNo, '学号', { max: 30, min: 4 });
  const college = text(ctx.body.college, '学院', { max: 40, min: 2 });
  Object.assign(ctx.user, { name, studentNo, college });
  save();
  return { user: publicUser(ctx.user, { self: true }) };
});

on('POST', '/api/me/bind', (ctx) => {
  const platform = oneOf(ctx.body.platform, ['wechat', 'qq'], '绑定平台');
  const nickname = text(ctx.body.nickname ?? ctx.user.name ?? '微信用户', '昵称', { max: 30, required: false });
  // 演示环境：模拟 OAuth 回调结果。生产环境替换为开放平台 code2Session。
  ctx.user.bindings = ctx.user.bindings || {};
  ctx.user.bindings[platform] = {
    openid: `demo_${platform}_${ctx.user.id.slice(-8)}`,
    nickname: nickname || '已绑定用户',
    boundAt: nowIso(),
  };
  save();
  return { user: publicUser(ctx.user, { self: true }) };
});

on('DELETE', '/api/me/bind/:platform', (ctx) => {
  const platform = oneOf(ctx.params.platform, ['wechat', 'qq'], '绑定平台');
  if (ctx.user.bindings?.[platform]) {
    delete ctx.user.bindings[platform];
    save();
  }
  return { user: publicUser(ctx.user, { self: true }) };
});

/* ============================== 房间 ============================== */

on('GET', '/api/rooms', (ctx) => ({
  items: membershipsOfUser(ctx.user.id)
    .map((m) => {
      const room = findRoom(m.roomId);
      return room ? { ...roomView(room, m), role: m.role, roleLabel: labelsOf(room)[m.role] } : null;
    })
    .filter(Boolean)
    .sort((a, b) => String(b.lastRecordAt || b.createdAt).localeCompare(String(a.lastRecordAt || a.createdAt))),
}));

on('POST', '/api/rooms', (ctx) => {
  const name = text(ctx.body.name, '房间名称', { min: 2, max: 40 });
  const roomNo = text(ctx.body.roomNo, '房间号', { max: 20 });
  const college = text(ctx.body.college, '学院名称', { min: 2, max: 40 });
  const spaceType = oneOf(ctx.body.spaceType || 'dorm', SPACE_TYPES, '场所类型');
  const labelsIn = ctx.body.roleLabels || {};
  const roleLabels = {
    admin: text(labelsIn.admin || '主理人', '管理者称谓', { max: 8 }),
    member: text(labelsIn.member || '值日官', '成员称谓', { max: 8 }),
  };
  const room = createRoom({ name, roomNo, college, ownerId: ctx.user.id, roleLabels, spaceType });
  const membership = addMembership({ roomId: room.id, userId: ctx.user.id, role: 'admin' });
  save();
  return { room: { ...roomView(room, membership), role: 'admin' } };
});

on('POST', '/api/rooms/join', (ctx) => {
  joinLimiter(clientIp(ctx.req));
  const code = text(ctx.body.code, '邀请码', { min: 4, max: 12 }).toUpperCase();
  const room = findRoomByCode(code);
  if (!room) throw notFound('邀请码无效，请与房间主理人核对');
  if (room.inviteExpiresAt && new Date(room.inviteExpiresAt).getTime() < Date.now()) {
    throw new HttpError(410, 'invite_expired', '邀请码已过期，请向房间主理人索取新的邀请码');
  }
  const existing = membershipOf(room.id, ctx.user.id);
  if (existing) {
    return { room: roomView(room, existing), alreadyJoined: true };
  }
  const membership = addMembership({ roomId: room.id, userId: ctx.user.id, role: 'member' });
  save();
  return { room: roomView(room, membership), alreadyJoined: false };
});

on('GET', '/api/rooms/:id', (ctx) => {
  const room = roomContext(ctx);
  const members = membershipsOfRoom(room.id)
    .map((m) => memberView(m, room))
    .sort((a, b) => (a.role === b.role ? a.joinedAt.localeCompare(b.joinedAt) : a.role === 'admin' ? -1 : 1));
  return {
    room: roomView(room, ctx.membership),
    members,
    isAdmin: room.ownerId === ctx.user.id,
    labels: labelsOf(room),
  };
});

on('PATCH', '/api/rooms/:id', (ctx) => {
  const room = roomContext(ctx, { admin: true });
  if (ctx.body.name !== undefined) room.name = text(ctx.body.name, '房间名称', { min: 2, max: 40 });
  if (ctx.body.roomNo !== undefined) room.roomNo = text(ctx.body.roomNo, '房间号', { max: 20 });
  if (ctx.body.college !== undefined) room.college = text(ctx.body.college, '学院名称', { min: 2, max: 40 });
  if (ctx.body.spaceType !== undefined) room.spaceType = oneOf(ctx.body.spaceType, SPACE_TYPES, '场所类型');
  if (ctx.body.roleLabels) {
    const l = ctx.body.roleLabels;
    room.roleLabels = {
      admin: text(l.admin || room.roleLabels.admin, '管理者称谓', { max: 8 }),
      member: text(l.member || room.roleLabels.member, '成员称谓', { max: 8 }),
    };
  }
  room.updatedAt = nowIso();
  save();
  return { room: roomView(room, ctx.membership) };
});

on('POST', '/api/rooms/:id/invite', (ctx) => {
  const room = roomContext(ctx, { admin: true });
  const days = int(ctx.body?.duration, { min: 0, max: 365, fallback: 7 });
  room.inviteCode = randomCode(6);
  room.inviteExpiresAt = days > 0 ? new Date(Date.now() + days * 86400000).toISOString() : null;
  room.updatedAt = nowIso();
  save();
  return { room: roomView(room, ctx.membership) };
});

on('PATCH', '/api/rooms/:id/invite', (ctx) => {
  const room = roomContext(ctx, { admin: true });
  const days = int(ctx.body?.duration, { min: 0, max: 365, fallback: 7 });
  room.inviteExpiresAt = days > 0 ? new Date(Date.now() + days * 86400000).toISOString() : null;
  room.updatedAt = nowIso();
  save();
  return { room: roomView(room, ctx.membership) };
});

on('DELETE', '/api/rooms/:id/members/:mid', (ctx) => {
  const room = roomContext(ctx, { admin: true });
  const membership = db.memberships.find((m) => m.id === ctx.params.mid && m.roomId === room.id);
  if (!membership) throw notFound('成员不存在');
  if (membership.userId === room.ownerId) throw bad('不能移除房间创建者');
  db.memberships = db.memberships.filter((m) => m.id !== membership.id);
  save();
  return { removed: true };
});

/* ============================== 值日记录 ============================== */

async function storeSignature(dataUrl, who) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    throw bad(`${who}签名缺失，请手写签名后提交`);
  }
  const file = await saveMedia(dataUrl, 'sig', { maxBytes: 900 * 1024 });
  if (!file) throw bad(`${who}签名格式不正确，请重新签名`);
  return file;
}

on('POST', '/api/rooms/:id/records', async (ctx) => {
  const room = roomContext(ctx);
  recordLimiter(ctx.user.id);

  const dutyDate = dateStr(ctx.body.dutyDate, '值日日期');
  const dutyTime = timeStr(ctx.body.dutyTime, '值日时间');
  const today = dayKey();
  if (dutyDate > addDays(today, 1)) throw bad('值日日期不能晚于明天', { dutyDate: '值日日期不能晚于明天' });
  if (dutyDate < addDays(today, -120)) throw bad('值日日期过早，请检查后重新填写', { dutyDate: '值日日期过早' });

  const leaderName = text(ctx.body.leaderName, '寝室长姓名', { max: 20 });
  const inspectorName = text(ctx.body.inspectorName, '检查人员姓名', { max: 20 });
  const inspectorPhone = phoneField(ctx.body.inspectorPhone, '检查人员电话', { required: false });

  const rawKeepers = Array.isArray(ctx.body.keepers) ? ctx.body.keepers : [];
  if (!rawKeepers.length) throw bad('请至少添加一位值日人员', { keepers: '请至少添加一位值日人员' });
  if (rawKeepers.length > 10) throw bad('值日人员最多 10 位', { keepers: '值日人员最多 10 位' });

  const keepers = [];
  for (let i = 0; i < rawKeepers.length; i += 1) {
    const item = rawKeepers[i] || {};
    const name = text(item.name, `第 ${i + 1} 位值日人员姓名`, { max: 20 });
    const p = phoneField(item.phone, `第 ${i + 1} 位值日人员电话`, { required: false });
    keepers.push({ name, phone: p, sigData: item.signature });
  }

  const photosIn = Array.isArray(ctx.body.photos) ? ctx.body.photos : [];
  if (!photosIn.length) throw bad('请至少上传 1 张打扫后的照片', { photos: '请至少上传 1 张打扫后的照片' });
  if (photosIn.length > 9) throw bad('照片最多 9 张', { photos: '照片最多 9 张' });

  const photoFiles = [];
  for (const item of photosIn) {
    const file = await saveMedia(item, 'img', { maxBytes: 4 * 1024 * 1024 });
    if (!file) throw bad('存在无法识别的图片，请重新上传');
    photoFiles.push(file);
  }

  const leaderSig = await storeSignature(ctx.body.leaderSignature, '寝室长');
  const inspectorSig = await storeSignature(ctx.body.inspectorSignature, '检查人员');
  const keeperSigs = [];
  for (let i = 0; i < keepers.length; i += 1) {
    keeperSigs.push(await storeSignature(keepers[i].sigData, `第 ${i + 1} 位值日人员`));
  }

  const record = {
    id: newId('d'),
    roomId: room.id,
    userId: ctx.user.id,
    dutyDate,
    dutyTime,
    leader: { name: leaderName, signature: leaderSig },
    keepers: keepers.map((k, i) => ({ name: k.name, phone: k.phone, signature: keeperSigs[i] })),
    inspector: { name: inspectorName, phone: inspectorPhone, signature: inspectorSig },
    photos: photoFiles,
    note: text(ctx.body.note || '', '备注', { required: false, max: 200 }),
    submittedAt: nowIso(),
    review: { status: 'pending' },
  };
  db.records.push(record);
  save();
  return { record: recordView(record) };
});

on('GET', '/api/rooms/:id/records', (ctx) => {
  const room = roomContext(ctx);
  const limit = int(ctx.query.get('limit'), { min: 1, max: 50, fallback: 20 });
  const before = ctx.query.get('before');
  const mine = ctx.query.get('mine') === '1';
  const status = ctx.query.get('status');

  let list = recordsOfRoom(room.id);
  if (mine) list = list.filter((r) => r.userId === ctx.user.id);
  if (status) list = list.filter((r) => (r.review?.status || 'pending') === status);
  list = list.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  if (before) list = list.filter((r) => r.submittedAt < before);
  const items = list.slice(0, limit).map(recordView);
  return {
    items,
    nextBefore: list.length > limit ? items[items.length - 1].submittedAt : null,
    total: list.length,
  };
});

on('GET', '/api/records/:id', (ctx) => {
  const record = findRecord(ctx.params.id);
  if (!record) throw notFound('记录不存在');
  const room = findRoom(record.roomId);
  if (!room) throw notFound('记录所属房间已不存在');
  const membership = membershipOf(room.id, ctx.user.id);
  if (!membership) throw forbidden('无权查看该记录');
  return {
    record: recordView(record),
    room: roomView(room, membership),
    isAdmin: room.ownerId === ctx.user.id,
  };
});

on('POST', '/api/records/:id/review', (ctx) => {
  const record = findRecord(ctx.params.id);
  if (!record) throw notFound('记录不存在');
  const room = findRoom(record.roomId);
  if (!room) throw notFound('房间不存在');
  roomContext({ ...ctx, params: { id: room.id } }, { admin: true });
  const status = oneOf(ctx.body.status, ['approved', 'redo'], '复核结论');
  const comment = text(ctx.body.comment || '', '复核意见', { required: false, max: 200 });
  record.review = {
    status,
    comment,
    by: ctx.user.id,
    byName: ctx.user.name,
    at: nowIso(),
  };
  if (status === 'redo' && !comment) throw bad('要求整改时请填写整改意见');
  save();
  return { record: recordView(record) };
});

on('DELETE', '/api/records/:id', (ctx) => {
  const record = findRecord(ctx.params.id);
  if (!record) throw notFound('记录不存在');
  const room = findRoom(record.roomId);
  if (!room) throw notFound('房间不存在');
  const membership = membershipOf(room.id, ctx.user.id);
  if (!membership) throw forbidden('无权操作');
  const isOwner = room.ownerId === ctx.user.id;
  if (record.userId !== ctx.user.id && !isOwner) throw forbidden('只能删除自己提交的记录');
  if (record.review?.status === 'approved' && !isOwner) throw bad('已通过复核的记录不可删除');
  db.records = db.records.filter((r) => r.id !== record.id);
  save();
  return { removed: true };
});

/* ============================== 名单核对 ============================== */

function normPerson(value) {
  return String(value ?? '').replace(/[\s\u3000]/g, '').toLowerCase();
}

const STATUS_ORDER = { name_mismatch: 0, not_in_roster: 1, no_student_no: 2, ok: 3 };

function buildRosterReport(room) {
  const roster = room.roster;
  if (!roster) return null;

  const bySno = new Map();
  for (const entry of roster.entries) if (!bySno.has(entry.studentNo)) bySno.set(entry.studentNo, entry);
  const nameSet = new Set(roster.entries.map((entry) => normPerson(entry.name)));

  const members = membershipsOfRoom(room.id)
    .map((m) => {
      const user = findUserById(m.userId) || {};
      const studentNo = String(user.studentNo || '').trim();
      let status = 'ok';
      let rosterName = '';
      if (!studentNo) status = 'no_student_no';
      else {
        const entry = bySno.get(studentNo);
        if (!entry) status = 'not_in_roster';
        else {
          rosterName = entry.name;
          if (normPerson(entry.name) !== normPerson(user.name)) status = 'name_mismatch';
        }
      }
      return {
        membershipId: m.id,
        userId: m.userId,
        name: user.name || '',
        studentNo,
        phone: maskPhone(user.phone),
        role: m.role,
        roleLabel: labelsOf(room)[m.role],
        status,
        rosterName,
      };
    })
    .sort((a, b) => (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9));

  const unknownMap = new Map();
  for (const record of recordsOfRoom(room.id)) {
    const people = [record.leader, ...(record.keepers || []), record.inspector].filter(Boolean);
    for (const person of people) {
      const key = normPerson(person.name);
      if (!key) continue;
      if (!nameSet.has(key)) unknownMap.set(person.name, (unknownMap.get(person.name) || 0) + 1);
    }
  }

  const count = (status) => members.filter((m) => m.status === status).length;
  return {
    roster: {
      filename: roster.filename,
      count: roster.entries.length,
      uploadedAt: roster.uploadedAt,
      uploadedByName: roster.uploadedByName || '',
      duplicates: (roster.duplicates || []).slice(0, 10),
      skipped: roster.skipped || 0,
    },
    summary: {
      ok: count('ok'),
      nameMismatch: count('name_mismatch'),
      notInRoster: count('not_in_roster'),
      noStudentNo: count('no_student_no'),
      memberCount: members.length,
      rosterCount: roster.entries.length,
      unknownNameCount: unknownMap.size,
    },
    members,
    unknownNames: [...unknownMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 30)
      .map(([name, n]) => ({ name, count: n })),
  };
}

on('POST', '/api/rooms/:id/roster', async (ctx) => {
  const room = roomContext(ctx, { admin: true });
  const filename = text(ctx.body.filename, '文件名', { max: 120 });
  const raw = String(ctx.body.data || '');
  if (!raw) throw bad('请选择要导入的名单文件');
  if (raw.length > 8 * 1024 * 1024) throw bad('名单文件过大，请控制在 5MB 以内');

  const buffer = Buffer.from(raw.replace(/^data:[^,]*,/, ''), 'base64');
  if (!buffer.length) throw bad('名单文件内容为空');

  let parsed;
  try {
    parsed = parseRoster(buffer, filename);
  } catch (err) {
    if (err instanceof RosterError) throw bad(err.message);
    throw err;
  }

  room.roster = {
    filename: parsed.filename,
    entries: parsed.entries,
    duplicates: parsed.duplicates,
    skipped: parsed.skipped,
    uploadedAt: nowIso(),
    uploadedBy: ctx.user.id,
    uploadedByName: ctx.user.name,
  };
  room.updatedAt = nowIso();
  save();

  return buildRosterReport(room);
});

on('GET', '/api/rooms/:id/roster', (ctx) => {
  const room = roomContext(ctx, { admin: true });
  const report = buildRosterReport(room);
  if (!report) throw notFound('尚未导入名单');
  return report;
});

on('DELETE', '/api/rooms/:id/roster', (ctx) => {
  const room = roomContext(ctx, { admin: true });
  room.roster = null;
  room.updatedAt = nowIso();
  save();
  return { removed: true };
});

/* ============================== 统计 ============================== */

on('GET', '/api/rooms/:id/stats', (ctx) => {
  const room = roomContext(ctx);
  const records = recordsOfRoom(room.id);
  const today = dayKey();
  const ws = weekStart(today);
  const inWeek = (d) => d >= ws && d <= addDays(ws, 6);

  const weekRecords = records.filter((r) => inWeek(r.dutyDate));
  const status = (r) => r.review?.status || 'pending';
  const counts = {
    total: records.length,
    week: weekRecords.length,
    pending: records.filter((r) => status(r) === 'pending').length,
    approved: records.filter((r) => status(r) === 'approved').length,
    redo: records.filter((r) => status(r) === 'redo').length,
  };

  const days = [];
  for (let i = 27; i >= 0; i -= 1) {
    const key = addDays(today, -i);
    const dayRecords = records.filter((r) => r.dutyDate === key);
    days.push({
      date: key,
      count: dayRecords.length,
      approved: dayRecords.filter((r) => status(r) === 'approved').length,
      redo: dayRecords.filter((r) => status(r) === 'redo').length,
    });
  }

  let streak = 0;
  for (let i = 0; i < 400; i += 1) {
    const key = addDays(today, -i);
    const hit = records.some((r) => r.dutyDate === key && status(r) !== 'redo');
    if (hit) streak += 1;
    else if (i === 0) continue; // 今天还没交，不打断连续天数
    else break;
  }

  const weekComplete = new Set(weekRecords.filter((r) => status(r) !== 'redo').map((r) => r.dutyDate)).size;
  const keeperCounter = new Map();
  for (const r of records) {
    for (const k of r.keepers || []) keeperCounter.set(k.name, (keeperCounter.get(k.name) || 0) + 1);
  }
  const topKeepers = [...keeperCounter.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  return {
    roomId: room.id,
    today,
    weekStart: ws,
    counts,
    completion: Math.round((weekComplete / 7) * 100),
    weekCovered: weekComplete,
    streak,
    avgPhotos: records.length
      ? Math.round((records.reduce((s, r) => s + (r.photos?.length || 0), 0) / records.length) * 10) / 10
      : 0,
    days,
    topKeepers,
    recent: records.slice().sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)).slice(0, 5).map(recordView),
  };
});

/* ============================== 分发 ============================== */

function match(route, segments) {
  if (route.parts.length !== segments.length) return null;
  const params = {};
  for (let i = 0; i < route.parts.length; i += 1) {
    const part = route.parts[i];
    if (part.startsWith(':')) params[part.slice(1)] = decodeURIComponent(segments[i]);
    else if (part !== segments[i]) return null;
  }
  return params;
}

export async function handleApi(req, res, url) {
  apiLimiter(clientIp(req));
  const segments = url.pathname.split('/').filter(Boolean);
  const method = req.method.toUpperCase();

  let matched = null;
  let params = null;
  for (const route of routes) {
    const p = match(route, segments);
    if (p && route.method === method) {
      matched = route;
      params = p;
      break;
    }
  }
  if (!matched) throw new HttpError(404, 'not_found', '接口不存在');

  const ctx = {
    req,
    res,
    params,
    query: url.searchParams,
    body: {},
    user: null,
  };

  if (method !== 'GET' && method !== 'DELETE') {
    ctx.body = await readJson(req);
  } else if (req.headers['content-length'] && Number(req.headers['content-length']) > 0) {
    ctx.body = await readJson(req);
  }

  if (matched.auth !== false) {
    ctx.user = requireUser(req);
  }

  const data = await matched.handler(ctx);
  ok(res, data);
}
