/**
 * 净界 CleanBoard · 端到端冒烟测试（零依赖）
 * 运行：node tests/smoke.mjs
 * 覆盖：注册登录 → 完善资料 → 建房 → 邀请码加入 → 签名+照片提交 → 统计 → 复核 → 越权校验
 */
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8787';

let passed = 0;
let failed = 0;

function assert(condition, label, detail) {
  if (condition) {
    passed += 1;
    console.log(`  ✓ ${label}`);
  } else {
    failed += 1;
    console.error(`  ✗ ${label}${detail ? ` → ${JSON.stringify(detail).slice(0, 300)}` : ''}`);
  }
}

async function call(method, path, { token, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, ...json };
}

const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const rand = () => Math.floor(Math.random() * 90000000 + 10000000);

async function login(phone, profile) {
  const cap = await call('GET', '/api/captcha');
  assert(cap.status === 200 && !!cap.data?.captcha?.id, `获取图形验证码 ${phone}`);
  const codeRes = await call('POST', '/api/auth/request-code', {
    body: { phone, captchaId: cap.data.captcha.id, captchaCode: cap.data.captcha.devAnswer },
  });
  assert(codeRes.status === 200 && !!codeRes.data?.devCode, `获取验证码 ${phone}`);
  const verify = await call('POST', '/api/auth/verify', { body: { phone, code: codeRes.data.devCode } });
  assert(verify.status === 200 && !!verify.data?.token, `验证码登录 ${phone}`);
  const token = verify.data.token;
  if (profile) {
    const upd = await call('PATCH', '/api/me', { token, body: profile });
    assert(upd.status === 200 && upd.data.user.name === profile.name, `完善资料 ${profile.name}`);
  }
  return { token, user: verify.data.user };
}

async function main() {
  console.log(`\n净界 CleanBoard · 冒烟测试 @ ${BASE}\n`);

  console.log('【基础】');
  const health = await call('GET', '/api/health');
  assert(health.status === 200 && health.data.service === 'cleanboard', '健康检查');

  const noCaptcha = await call('POST', '/api/auth/request-code', {
    body: { phone: `136${rand()}` },
  });
  assert(noCaptcha.status === 400, '未通过人机验证无法发送短信');

  console.log('【学生甲 · 创建房间】');
  const owner = await login(`139${rand()}`, {
    name: '王成',
    studentNo: '2022010101',
    college: '数学与人工智能学院',
  });
  const room = await call('POST', '/api/rooms', {
    token: owner.token,
    body: {
      name: '301 寝室值日组',
      roomNo: '301',
      college: '数学与人工智能学院',
      spaceType: 'classroom',
      roleLabels: { admin: '主理人', member: '值日官' },
    },
  });
  assert(room.status === 200 && /^[A-Z2-9]{6}$/.test(room.data.room.inviteCode), '创建房间并生成 6 位邀请码');
  assert(room.data.room.spaceType === 'classroom', '支持教室类型场所');
  const roomId = room.data.room.id;
  const inviteCode = room.data.room.inviteCode;

  const setLab = await call('PATCH', `/api/rooms/${roomId}`, { token: owner.token, body: { spaceType: 'lab' } });
  assert(setLab.status === 200 && setLab.data.room.spaceType === 'lab', '场所类型可改为实验室');
  const badSpace = await call('PATCH', `/api/rooms/${roomId}`, { token: owner.token, body: { spaceType: 'moon' } });
  assert(badSpace.status === 400, '非法场所类型被拒绝');

  console.log('【学生乙 · 邀请码加入】');
  const member = await login(`138${rand()}`, {
    name: '罗宁',
    studentNo: '2022010102',
    college: '数学与人工智能学院',
  });
  const join = await call('POST', '/api/rooms/join', { token: member.token, body: { code: inviteCode } });
  assert(join.status === 200 && join.data.room.memberCount === 2, '输入邀请码加入房间');

  const badJoin = await call('POST', '/api/rooms/join', { token: member.token, body: { code: 'XXXXXX' } });
  assert(badJoin.status === 404, '错误邀请码被拒绝');

  console.log('【邀请码时效】');
  const inviteLong = await call('PATCH', `/api/rooms/${roomId}/invite`, { token: owner.token, body: { duration: 0 } });
  assert(inviteLong.status === 200 && inviteLong.data.room.inviteExpiresAt === null, '邀请码可设为长期有效');
  const inviteRotate = await call('POST', `/api/rooms/${roomId}/invite`, { token: owner.token, body: { duration: 1 } });
  assert(inviteRotate.status === 200 && !!inviteRotate.data.room.inviteExpiresAt, '生成带有效期的邀请码');
  const inviteForbidden = await call('POST', `/api/rooms/${roomId}/invite`, { token: member.token, body: { duration: 7 } });
  assert(inviteForbidden.status === 403, '成员不能修改邀请码');

  console.log('【名单核对】');
  const csv = '\uFEFF姓名,学号\n王成,2022010101\n罗宁,2022010102\n李明明,2022010103\n';
  const roster = await call('POST', `/api/rooms/${roomId}/roster`, {
    token: owner.token,
    body: { filename: '301名单.csv', data: `data:text/csv;base64,${Buffer.from(csv).toString('base64')}` },
  });
  assert(roster.status === 200 && roster.data.roster.count === 3, '导入 CSV 名单并解析');
  assert(roster.data.summary.ok === 2, '名单核对：2 人通过');

  const rename = await call('PATCH', '/api/me', { token: member.token, body: { name: '罗小宁', studentNo: '2022010102', college: '数学与人工智能学院' } });
  assert(rename.status === 200, '成员修改姓名');
  const recheck = await call('GET', `/api/rooms/${roomId}/roster`, { token: owner.token });
  assert(recheck.data.summary.nameMismatch === 1, '名单核对：姓名不符被标记');

  const badType = await call('POST', `/api/rooms/${roomId}/roster`, {
    token: owner.token,
    body: { filename: 'fake.xlsx', data: Buffer.from('not-a-xlsx-file').toString('base64') },
  });
  assert(badType.status === 400, '非表格文件被拒绝');

  const rosterForbidden = await call('GET', `/api/rooms/${roomId}/roster`, { token: member.token });
  assert(rosterForbidden.status === 403, '普通成员无法查看名单');

  console.log('【学生乙 · 提交值日记录】');
  const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  const payload = {
    dutyDate: today,
    dutyTime: '07:30',
    leaderName: '王成',
    leaderSignature: PNG,
    keepers: [
      { name: '罗宁', phone: '13800000001', signature: PNG },
      { name: '王源哲', phone: '13800000002', signature: PNG },
    ],
    inspectorName: '李明明',
    inspectorPhone: '13900000003',
    inspectorSignature: PNG,
    photos: [PNG, PNG, PNG],
    note: '地面、桌面、阳台已清理，垃圾已清运。',
  };
  const created = await call('POST', `/api/rooms/${roomId}/records`, { token: member.token, body: payload });
  assert(created.status === 200 && created.data.record.photos.length === 3, '提交签名与照片（自动服务端时间戳）');
  assert(!!created.data.record.submittedAt, '服务端自动写入提交时间');
  const recordId = created.data.record?.id;

  const noSig = await call('POST', `/api/rooms/${roomId}/records`, {
    token: member.token,
    body: { ...payload, leaderSignature: '' },
  });
  assert(noSig.status === 400, '缺少签名时拒绝提交');

  const tooMany = await call('POST', `/api/rooms/${roomId}/records`, {
    token: member.token,
    body: { ...payload, photos: new Array(10).fill(PNG) },
  });
  assert(tooMany.status === 400, '超过 9 张照片被拒绝');

  console.log('【列表与统计】');
  const list = await call('GET', `/api/rooms/${roomId}/records?limit=10`, { token: member.token });
  assert(list.status === 200 && list.data.items.length === 1, '记录列表可读取');
  const stats = await call('GET', `/api/rooms/${roomId}/stats`, { token: owner.token });
  assert(stats.status === 200 && stats.data.counts.total === 1 && stats.data.days.length === 28, '统计面板数据正确');

  console.log('【主理人 · 复核】');
  const review = await call('POST', `/api/records/${recordId}/review`, {
    token: owner.token,
    body: { status: 'approved', comment: '打扫到位，予以通过。' },
  });
  assert(review.status === 200 && review.data.record.review.status === 'approved', '复核通过');
  const redoNoComment = await call('POST', `/api/records/${recordId}/review`, {
    token: owner.token,
    body: { status: 'redo', comment: '' },
  });
  assert(redoNoComment.status === 400, '整改必须填写意见');

  const memberReview = await call('POST', `/api/records/${recordId}/review`, {
    token: member.token,
    body: { status: 'approved' },
  });
  assert(memberReview.status === 403, '普通成员无权复核');

  console.log('【越权与边界】');
  const outsider = await login(`137${rand()}`, {
    name: '陌生人',
    studentNo: '2022019999',
    college: '外国语学院',
  });
  const forbidden = await call('GET', `/api/rooms/${roomId}`, { token: outsider.token });
  assert(forbidden.status === 403, '非房间成员无法查看房间');
  const noToken = await call('GET', '/api/me');
  assert(noToken.status === 401, '未登录访问被拒绝');

  console.log(`\n结果：${passed} 通过 / ${failed} 失败\n`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error('测试异常', err);
  process.exit(1);
});
