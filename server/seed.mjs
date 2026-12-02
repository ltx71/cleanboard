/**
 * 净界 CleanBoard · 演示数据
 * 运行：node server/seed.mjs [--reset]
 * 生成一个完整的「数学与人工智能学院 · 301 寝室」房间与 7 条值日记录，
 * 便于答辩演示、界面截图与功能验收。
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  db, save, createUser, addMembership, findUserByPhone, DATA_DIR, MEDIA_DIR,
} from './store.js';
import { issueToken } from './auth.js';
import { addDays, dayKey, nowIso } from './util.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DEMO = path.join(ROOT, 'demo');
const RESET = process.argv.includes('--reset');

const PHONES = {
  owner: '13900000001',
  luoning: '13800000002',
  wangyuanzhe: '13800000003',
  chenxiao: '13800000004',
  zhaoyiming: '13800000005',
};

function copyMedia(source, prefix, ext) {
  const name = `${prefix}_${crypto.randomBytes(12).toString('hex')}.${ext}`;
  fs.copyFileSync(source, path.join(MEDIA_DIR, name));
  return name;
}

function cleanup() {
  const users = new Set(db.users.filter((u) => Object.values(PHONES).includes(u.phone)).map((u) => u.id));
  const rooms = new Set(db.rooms.filter((r) => users.has(r.ownerId)).map((r) => r.id));
  db.records = db.records.filter((r) => !rooms.has(r.roomId));
  db.memberships = db.memberships.filter((m) => !rooms.has(m.roomId) && !users.has(m.userId));
  db.rooms = db.rooms.filter((r) => !rooms.has(r.id));
  db.users = db.users.filter((u) => !users.has(u.id));
}

function ensureUser(phone, profile) {
  let user = findUserByPhone(phone);
  if (!user) user = createUser({ phone });
  Object.assign(user, profile, { bindings: user.bindings || {} });
  user.bindings.wechat = user.bindings.wechat || { openid: `demo_${phone}`, nickname: profile.name, boundAt: nowIso() };
  return user;
}

async function main() {
  if (RESET) cleanup();
  if (findUserByPhone(PHONES.owner) && !RESET) {
    console.log('演示数据已存在。如需重建，请运行：node server/seed.mjs --reset');
    return;
  }

  const required = ['photo-1.jpg', 'sig-1.png'];
  for (const file of required) {
    if (!fs.existsSync(path.join(DEMO, file))) {
      throw new Error(`缺少演示素材 ${file}，请先运行 python tools/prepare_demo.py`);
    }
  }

  const owner = ensureUser(PHONES.owner, {
    name: '王成', studentNo: '2022010101', college: '数学与人工智能学院',
  });
  const luoning = ensureUser(PHONES.luoning, {
    name: '罗宁', studentNo: '2022010102', college: '数学与人工智能学院',
  });
  const wangyuanzhe = ensureUser(PHONES.wangyuanzhe, {
    name: '王源哲', studentNo: '2022010103', college: '数学与人工智能学院',
  });
  const chenxiao = ensureUser(PHONES.chenxiao, {
    name: '陈晓', studentNo: '2022010104', college: '数学与人工智能学院',
  });
  const zhaoyiming = ensureUser(PHONES.zhaoyiming, {
    name: '赵一鸣', studentNo: '2022010199', college: '数学与人工智能学院',
  });

  const room = {
    id: `r_${crypto.randomBytes(9).toString('base64url')}`,
    name: '301 寝室值日组',
    roomNo: '301',
    college: '数学与人工智能学院',
    ownerId: owner.id,
    spaceType: 'dorm',
    inviteCode: 'K7M2QX',
    inviteExpiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
    roleLabels: { admin: '主理人', member: '值日官' },
    roster: null,
    createdAt: new Date(Date.now() - 20 * 86400000).toISOString(),
    updatedAt: nowIso(),
  };
  if (db.rooms.some((r) => r.inviteCode === room.inviteCode)) {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    room.inviteCode = Array.from({ length: 6 }, () => alphabet[crypto.randomInt(alphabet.length)]).join('');
  }
  db.rooms.push(room);

  addMembership({ roomId: room.id, userId: owner.id, role: 'admin' });
  for (const user of [luoning, wangyuanzhe, chenxiao, zhaoyiming]) {
    addMembership({ roomId: room.id, userId: user.id, role: 'member' });
  }

  // 名单：故意让赵一鸣的学号不在名单中，用于演示核对告警
  room.roster = {
    filename: '数学与人工智能学院-2022级-301寝室名单.xlsx',
    uploadedAt: new Date(Date.now() - 6 * 86400000).toISOString(),
    uploadedBy: owner.id,
    uploadedByName: owner.name,
    duplicates: [],
    skipped: 0,
    entries: [
      { name: '王成', studentNo: '2022010101' },
      { name: '罗宁', studentNo: '2022010102' },
      { name: '王源哲', studentNo: '2022010103' },
      { name: '陈晓', studentNo: '2022010104' },
      { name: '李明明', studentNo: '2022010105' },
      { name: '周子涵', studentNo: '2022010106' },
      { name: '孙浩然', studentNo: '2022010107' },
      { name: '吴雨桐', studentNo: '2022010108' },
      { name: '郑思远', studentNo: '2022010109' },
      { name: '刘诗雨', studentNo: '2022010110' },
      { name: '何佳怡', studentNo: '2022010111' },
      { name: '马俊杰', studentNo: '2022010112' },
    ],
  };

  // 素材：签名与照片
  const sigs = {};
  for (let i = 1; i <= 5; i += 1) {
    const src = path.join(DEMO, `sig-${i}.png`);
    if (fs.existsSync(src)) sigs[i] = copyMedia(src, 'sig', 'png');
  }
  const photos = [];
  for (let i = 1; i <= 6; i += 1) {
    const src = path.join(DEMO, `photo-${i}.jpg`);
    if (fs.existsSync(src)) photos.push(copyMedia(src, 'img', 'jpg'));
  }

  const today = dayKey();
  const plan = [
    { offset: 0, time: '07:30', status: 'pending', note: '地面、桌面已清理，垃圾已清运，等待复核。', photos: [0, 1, 2] },
    { offset: 1, time: '07:35', status: 'approved', note: '阳台与卫生间已打扫，物品归位。', photos: [1, 2, 3], comment: '打扫到位，予以通过。' },
    { offset: 2, time: '12:20', status: 'approved', note: '午间例行整理，桌面与床铺整洁。', photos: [2, 3], comment: '保持得不错。' },
    { offset: 4, time: '21:10', status: 'redo', note: '已清扫地面。', photos: [0], comment: '阳台角落仍有积水，请重新清理并补交照片。' },
    { offset: 5, time: '07:40', status: 'approved', note: '大扫除：窗台、门后、床底均已清理。', photos: [3, 4, 5, 0], comment: '大扫除完成度高。' },
    { offset: 7, time: '07:25', status: 'approved', note: '垃圾袋已更换。', photos: [4, 5], comment: '通过。' },
    { offset: 9, time: '18:50', status: 'approved', note: '周末整理，衣物收纳完成。', photos: [5, 1, 2], comment: '通过。' },
  ];

  for (const item of plan) {
    const date = addDays(today, -item.offset);
    const submitted = new Date(`${date}T${item.time}:00+08:00`).getTime() + 11 * 60 * 1000;
    const record = {
      id: `d_${crypto.randomBytes(9).toString('base64url')}`,
      roomId: room.id,
      userId: item.offset % 2 === 0 ? owner.id : luoning.id,
      dutyDate: date,
      dutyTime: item.time,
      leader: { name: '王成', signature: sigs[1] },
      keepers: [
        { name: '罗宁', phone: '13800000002', signature: sigs[2] },
        { name: '王源哲', phone: '13800000003', signature: sigs[3] },
        { name: '陈晓', phone: '13800000004', signature: sigs[4] },
      ],
      inspector: {
        name: item.offset === 7 ? '宿管王阿姨' : '李明明',
        phone: '13900000006',
        signature: sigs[5],
      },
      photos: item.photos.map((i) => photos[i % photos.length]).filter(Boolean),
      note: item.note,
      submittedAt: new Date(submitted).toISOString(),
      review: item.status === 'pending'
        ? { status: 'pending' }
        : { status: item.status, comment: item.comment, by: owner.id, byName: '王成', at: new Date(submitted + 3600000).toISOString() },
    };
    db.records.push(record);
  }

  await save();

  const token = issueToken(owner);
  console.log('');
  console.log('  演示数据已生成');
  console.log('  ─────────────────────────────────────────────');
  console.log('  房间    301 寝室值日组（数学与人工智能学院）');
  console.log(`  邀请码  ${room.inviteCode}`);
  console.log('  主理人  王成 13900000001');
  console.log('  成员    罗宁 / 王源哲 / 陈晓 / 赵一鸣');
  console.log(`  目录    ${DATA_DIR}`);
  console.log('');
  console.log('  一键登录（演示）：');
  console.log(`  http://localhost:8787/?token=${token}#/rooms`);
  console.log('');
}

main().catch((err) => {
  console.error('生成演示数据失败：', err);
  process.exit(1);
});
