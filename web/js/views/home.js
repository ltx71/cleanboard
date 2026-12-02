/**
 * 净界 CleanBoard · 首页 / 房间列表 / 创建与加入
 */
import {
  h, icon, api, state, navigate, toast, toastError, refreshMe, relativeTime,
  openModal, copyText, initials, avatarStyle, greeting,
} from '../core.js';
import { pageHead } from '../layout.js';
import { spaceOf, spaceChips, SPACE } from '../space.js';

/* ------------------------------ 创建房间 ------------------------------ */

export function openCreateRoom() {
  let spaceType = 'dorm';
  const collegeInput = h('input', { class: 'input', value: state.user?.college || '', placeholder: '如 数学与人工智能学院', maxlength: 40 });
  const roomNoInput = h('input', { class: 'input', placeholder: SPACE.dorm.placeholder, maxlength: 20 });
  const nameInput = h('input', { class: 'input', placeholder: SPACE.dorm.namePlaceholder, maxlength: 40 });
  const adminLabel = h('input', { class: 'input', value: '主理人', maxlength: 8 });
  const memberLabel = h('input', { class: 'input', value: '值日官', maxlength: 8 });

  const roomNoText = h('span', { text: SPACE.dorm.unit });
  const roomNoLabel = h('label', { class: 'label' }, roomNoText, h('span', { class: 'label__req', text: '*' }));
  const spaceRow = spaceChips(spaceType, (key) => {
    spaceType = key;
    const meta = SPACE[key];
    roomNoText.textContent = meta.unit;
    roomNoInput.placeholder = meta.placeholder;
    nameInput.placeholder = meta.namePlaceholder;
  });

  const submit = h('button', { class: 'btn btn--primary', type: 'submit' }, icon('check', 'icon icon--sm'), '创建房间');

  const form = h('form', {
    class: 'col',
    style: { gap: '16px' },
    on: {
      submit: async (event) => {
        event.preventDefault();
        const name = nameInput.value.trim();
        const roomNo = roomNoInput.value.trim();
        const college = collegeInput.value.trim();
        if (!college) { toast('请填写学院名称', 'warn'); collegeInput.focus(); return; }
        if (!roomNo) { toast('请填写寝室号', 'warn'); roomNoInput.focus(); return; }
        if (name.length < 2) { toast('请填写房间名称', 'warn'); nameInput.focus(); return; }

        submit.disabled = true;
        submit.replaceChildren(icon('refresh', 'icon icon--sm spin'), '创建中…');
        try {
          const data = await api('/rooms', {
            method: 'POST',
            body: {
              name,
              roomNo,
              college,
              spaceType,
              roleLabels: { admin: adminLabel.value.trim() || '主理人', member: memberLabel.value.trim() || '值日官' },
            },
          });
          await refreshMe();
          modal.close();
          toast(`房间已创建，邀请码 ${data.room.inviteCode}`, 'success', 3600);
          navigate(`/r/${data.room.id}`);
        } catch (err) {
          toastError(err);
          submit.disabled = false;
          submit.replaceChildren(icon('check', 'icon icon--sm'), '创建房间');
        }
      },
    },
  },
    h('div', { class: 'form-tip' }, icon('sparkle', 'icon icon--sm'),
      h('span', { text: '创建后你将自动成为房间主理人，并获得一枚 6 位邀请码，发给室友即可加入。' })),
    h('div', { class: 'field' },
      h('label', { class: 'label' }, '场所类型', h('span', { class: 'label__tip', text: '决定字段称谓' })),
      spaceRow,
    ),
    h('div', { class: 'field' }, h('label', { class: 'label' }, '学院名称', h('span', { class: 'label__req', text: '*' })),
      h('div', { class: 'input-wrap' }, h('span', { class: 'input-wrap__icon' }, icon('grid', 'icon icon--sm')), collegeInput)),
    h('div', { class: 'grid-2' },
      h('div', { class: 'field' }, roomNoLabel,
        h('div', { class: 'input-wrap' }, h('span', { class: 'input-wrap__icon' }, icon('home', 'icon icon--sm')), roomNoInput)),
      h('div', { class: 'field' }, h('label', { class: 'label' }, '房间名称', h('span', { class: 'label__req', text: '*' })),
        h('div', { class: 'input-wrap' }, h('span', { class: 'input-wrap__icon' }, icon('pen', 'icon icon--sm')), nameInput)),
    ),
    h('div', { class: 'divider' }),
    h('div', { class: 'field' },
      h('label', { class: 'label' }, '角色称谓（可自定义）', h('span', { class: 'label__tip', text: '会显示在房间内' })),
      h('div', { class: 'grid-2' },
        h('div', {},
          h('div', { class: 'faint', style: { fontSize: '11px', marginBottom: '6px' }, text: '管理者' }),
          h('div', { class: 'input-wrap' }, adminLabel),
        ),
        h('div', {},
          h('div', { class: 'faint', style: { fontSize: '11px', marginBottom: '6px' }, text: '被管理者' }),
          h('div', { class: 'input-wrap' }, memberLabel),
        ),
      ),
    ),
  );

  const modal = openModal({
    title: '创建值日房间',
    subtitle: '学院 · 寝室 · 邀请码，一分钟建好',
    body: form,
    footer: [
      h('button', { class: 'btn btn--glass', on: { click: () => modal.close() } }, '取消'),
      submit,
    ],
  });

  // 让底部按钮触发表单提交
  submit.addEventListener('click', (event) => {
    event.preventDefault();
    form.requestSubmit();
  });

  collegeInput.focus();
  return modal;
}

/* ------------------------------ 加入房间 ------------------------------ */

export function openJoinRoom() {
  const input = h('input', {
    class: 'input num',
    placeholder: '例如 K7M2QX',
    maxlength: 8,
    attrs: { autocapitalize: 'characters', autocomplete: 'off', 'aria-label': '邀请码' },
    style: { letterSpacing: '0.3em', fontSize: '22px', textAlign: 'center', height: '60px' },
  });

  input.addEventListener('input', () => {
    input.value = input.value.toUpperCase().replace(/[^A-Z2-9]/g, '');
  });

  const submit = h('button', { class: 'btn btn--primary', type: 'submit' }, icon('key', 'icon icon--sm'), '加入房间');

  const form = h('form', {
    class: 'col',
    style: { gap: '16px' },
    on: {
      submit: async (event) => {
        event.preventDefault();
        const code = input.value.trim().toUpperCase();
        if (code.length < 4) { toast('请输入完整邀请码', 'warn'); input.focus(); return; }
        submit.disabled = true;
        submit.replaceChildren(icon('refresh', 'icon icon--sm spin'), '验证中…');
        try {
          const data = await api('/rooms/join', { method: 'POST', body: { code } });
          await refreshMe();
          modal.close();
          toast(data.alreadyJoined ? '你已在该房间中' : `已加入「${data.room.name}」`, 'success');
          navigate(`/r/${data.room.id}`);
        } catch (err) {
          toastError(err);
          submit.disabled = false;
          submit.replaceChildren(icon('key', 'icon icon--sm'), '加入房间');
          input.select();
        }
      },
    },
  },
    h('div', { class: 'form-tip' }, icon('info', 'icon icon--sm'),
      h('span', { text: '向房间主理人索取 6 位邀请码。加入后可提交值日记录、查看本房间全部存证。' })),
    input,
    h('p', { class: 'faint', style: { fontSize: '11.5px', textAlign: 'center' }, text: '邀请码不区分大小写，已自动过滤易混淆字符' }),
  );

  const modal = openModal({
    title: '加入值日房间',
    subtitle: '输入室友给你的邀请码',
    body: form,
    footer: [
      h('button', { class: 'btn btn--glass', on: { click: () => modal.close() } }, '取消'),
      submit,
    ],
  });

  submit.addEventListener('click', (event) => {
    event.preventDefault();
    form.requestSubmit();
  });

  setTimeout(() => input.focus(), 120);
  return modal;
}

/* ------------------------------ 首页 ------------------------------ */

function roomCard(room, index = 0) {
  const latest = room.lastRecordAt ? relativeTime(room.lastRecordAt) : '还没有记录';
  const space = spaceOf(room);
  return h('a', {
    class: 'glass room-card glass--spot rise',
    href: `#/r/${room.id}`,
    style: { animationDelay: `${60 + index * 40}ms` },
  },
    h('div', { class: 'room-card__top' },
      h('div', { class: 'grow', style: { minWidth: 0 } },
        h('div', { class: 'row', style: { gap: '8px', marginBottom: '8px' } },
          h('span', { class: 'badge badge--violet', text: room.roleLabel || (room.myRole === 'admin' ? '主理人' : '值日官') }),
          room.myRole === 'admin' ? h('span', { class: 'badge badge--dot', style: { color: 'var(--accent)' }, text: '可复核' }) : null,
        ),
        h('div', { class: 'room-card__name truncate', text: room.name }),
        h('div', { class: 'room-card__meta truncate', text: `${room.college} · ${space.label} ${room.roomNo}` }),
      ),
      h('span', { class: 'room-card__arrow' }, icon('chevron-right')),
    ),
    h('div', { class: 'row', style: { marginTop: '14px', justifyContent: 'space-between' } },
      h('div', {},
        h('div', { class: 'faint', style: { fontSize: '10px', letterSpacing: '0.12em' }, text: '邀请码' }),
        h('div', { class: 'room-card__code', text: room.inviteCode }),
      ),
      h('div', { style: { textAlign: 'right' } },
        h('div', { class: 'faint', style: { fontSize: '10.5px' }, text: '最近存证' }),
        h('div', { style: { fontSize: '12px', marginTop: '3px', color: 'var(--text-soft)' }, text: latest }),
      ),
    ),
    h('div', { class: 'room-card__stats' },
      h('div', { class: 'room-card__stat' }, h('b', { text: String(room.memberCount) }), h('span', { text: '成员' })),
      h('div', { class: 'room-card__stat' }, h('b', { text: String(room.recordCount) }), h('span', { text: '存证记录' })),
      h('div', { class: 'room-card__stat' }, h('b', { text: room.roomNo }), h('span', { text: space.unit })),
    ),
  );
}

export function renderHome() {
  const rooms = (state.rooms || []).map((item) => ({
    ...(item.room || {}),
    myRole: item.room?.myRole || item.role,
    roleLabel: item.roleLabel,
  }));
  const totalRecords = rooms.reduce((sum, r) => sum + (r.recordCount || 0), 0);
  const latest = rooms
    .map((r) => r.lastRecordAt)
    .filter(Boolean)
    .sort()
    .pop();

  const hero = h('section', { class: 'glass hero glass--spot rise' },
    h('div', { class: 'room-hero__bg' }),
    h('div', { class: 'hero__grid' },
      h('div', {},
        h('div', { class: 'hero__greet' }, `${greeting()}，${state.user?.name || '同学'}`),
        h('h1', { class: 'hero__title' },
          '把值日这件小事，',
          h('br'),
          h('span', { class: 'gradient-text', text: '做得清清楚楚。' }),
        ),
        h('p', { class: 'hero__desc', text: '创建学院房间或输入邀请码加入，手写签名 + 现场照片 + 自动时间戳，一份记录就是一份责任。' }),
        h('div', { class: 'hero__actions' },
          h('button', { class: 'btn btn--primary', on: { click: openCreateRoom } }, icon('plus', 'icon icon--sm'), '创建房间'),
          h('button', { class: 'btn btn--glass', on: { click: openJoinRoom } }, icon('key', 'icon icon--sm'), '输入邀请码'),
        ),
      ),
      h('div', { class: 'hero__side' },
        h('div', { class: 'metric-box' },
          h('div', { class: 'metric-line' }, h('span', { class: 'metric-line__num', text: String(rooms.length) }), h('span', { class: 'metric-line__unit', text: '个房间' })),
          h('div', { class: 'faint', style: { fontSize: '11px', marginTop: '4px' }, text: '我参与的值日组' }),
        ),
        h('div', { class: 'metric-box' },
          h('div', { class: 'metric-line' }, h('span', { class: 'metric-line__num', text: String(totalRecords) }), h('span', { class: 'metric-line__unit', text: '份存证' })),
          h('div', { class: 'faint', style: { fontSize: '11px', marginTop: '4px' }, text: latest ? `最近 ${relativeTime(latest)}` : '等待第一份记录' }),
        ),
      ),
    ),
  );

  const newRoomCard = h('button', {
    class: 'glass room-card room-card--new',
    type: 'button',
    on: { click: openCreateRoom },
  },
    h('div', { class: 'empty__art', style: { width: '46px', height: '46px', borderRadius: '15px' } }, icon('plus', 'icon icon--sm')),
    h('div', { style: { fontSize: '15px', fontWeight: '600', marginTop: '12px' }, text: '创建新房间' }),
    h('div', { class: 'faint', style: { fontSize: '11.5px', marginTop: '4px' }, text: '学院 · 寝室 · 邀请码' }),
  );

  const list = rooms.length
    ? h('div', { class: 'rooms-grid' }, rooms.map((room, i) => roomCard(room, i)), newRoomCard)
    : h('div', { class: 'glass panel', style: { marginTop: '16px' } },
        h('div', { class: 'empty' },
          h('div', { class: 'empty__art' }, icon('home', 'icon icon--lg')),
          h('div', { class: 'empty__title', text: '还没有加入任何值日房间' }),
          h('div', { class: 'empty__desc', text: '创建一个房间，把邀请码发给室友；或输入室友给你的邀请码，立刻开始值日存证。' }),
          h('div', { class: 'empty-cta' },
            h('button', { class: 'btn btn--primary btn--sm', on: { click: openCreateRoom } }, icon('plus', 'icon icon--sm'), '创建房间'),
            h('button', { class: 'btn btn--glass btn--sm', on: { click: openJoinRoom } }, icon('key', 'icon icon--sm'), '输入邀请码'),
          ),
        ),
      );

  return h('div', { class: 'page' },
    hero,
    pageHead({
      title: '我的房间',
      subtitle: rooms.length ? `${rooms.length} 个值日组 · 数据实时同步` : '从创建或加入一个房间开始',
      actions: rooms.length ? h('button', { class: 'btn btn--glass btn--sm', on: { click: openJoinRoom } }, icon('key', 'icon icon--sm'), '加入房间') : null,
    }),
    list,
    h('div', { class: 'glass panel', style: { marginTop: '22px' } },
      h('div', { class: 'section-head' }, h('h3', { class: 'section-title' }, '三步开始'), h('span', { class: 'panel__hint', text: '30 秒上手' })),
      h('div', { class: 'grid-3' },
        [
          { n: '01', t: '建房间', d: '填写学院与寝室号，自动生成 6 位邀请码。' },
          { n: '02', t: '拉室友', d: '室友手机号登录后输入邀请码，即刻加入。' },
          { n: '03', t: '记一笔', d: '签名 + 照片提交，系统加盖时间戳等待复核。' },
        ].map((step) => h('div', { class: 'info-tile' },
          h('div', { class: 'num', style: { fontSize: '22px', color: 'var(--accent)', letterSpacing: '-0.03em' }, text: step.n }),
          h('div', { style: { fontSize: '14px', fontWeight: '600', marginTop: '8px' }, text: step.t }),
          h('div', { class: 'faint', style: { fontSize: '11.5px', lineHeight: '1.7', marginTop: '5px' }, text: step.d }),
        )),
      ),
    ),
  );
}

/* 全局事件：底部导航「加入房间」 */
if (!window.__cbJoinBound) {
  window.__cbJoinBound = true;
  window.addEventListener('cb:join-room', () => {
    if (location.hash.replace(/^#/, '') === '/rooms') openJoinRoom();
    else navigate('/rooms');
  });
}
