/**
 * 净界 CleanBoard · 布局
 */
import { h, icon, state, navigate, initials, avatarStyle, copyText, toast, toggleTheme } from './core.js';
import { spaceOf } from './space.js';

export function brand({ large = false } = {}) {
  return h('a', {
    class: `brand${large ? ' brand--xl' : ''}`,
    href: '#/rooms',
    attrs: { 'aria-label': '净界 CleanBoard 首页' },
  },
    h('span', { class: 'brand__mark' }, icon('logo')),
    h('span', {},
      h('span', { class: 'brand__name', text: '净界 CleanBoard' }),
      h('span', { class: 'brand__en', text: 'Duty Ledger' }),
    ),
  );
}

function themeButton() {
  const btn = h('button', {
    class: 'icon-btn',
    attrs: { 'aria-label': state.theme === 'dark' ? '切换到浅色模式' : '切换到深色模式', title: '切换主题' },
    on: {
      click: () => {
        toggleTheme();
        btn.replaceChildren(icon(state.theme === 'dark' ? 'moon' : 'sun'));
      },
    },
  }, icon(state.theme === 'dark' ? 'moon' : 'sun'));
  return btn;
}

function userButton() {
  const name = state.user?.name || '我的';
  return h('button', {
    class: 'user-btn',
    on: { click: () => navigate('/me') },
    attrs: { 'aria-label': '个人中心' },
  },
    h('span', { class: 'avatar avatar--sm', style: avatarStyle(name), text: name.slice(0, 1) }),
    h('span', { class: 'user-btn__name', text: name }),
    icon('chevron-down', 'icon icon--sm'),
  );
}

export function topbar({ room = null } = {}) {
  const inner = h('div', { class: 'topbar__inner' },
    brand(),
    room
      ? h('button', {
          class: 'room-switch',
          on: { click: () => navigate(`/r/${room.id}`) },
          attrs: { title: '切换房间' },
        },
          h('span', { class: 'room-switch__dot' }),
          h('span', { class: 'truncate', text: room.name.includes(room.roomNo) ? room.name : `${room.roomNo} · ${room.name}` }),
          icon('chevron-down', 'icon icon--sm'),
        )
      : null,
    h('span', { class: 'topbar__spacer' }),
    h('div', { class: 'topbar__actions' }, themeButton(), userButton()),
  );
  return h('header', { class: 'topbar' }, inner);
}

export function notificationDot() {
  return h('span', { style: { width: '6px', height: '6px', borderRadius: '50%', background: 'var(--danger)', boxShadow: '0 0 8px var(--danger)' } });
}

/* ------------------------------ 房间导航 ------------------------------ */

const ROOM_NAV = [
  { key: 'overview', label: '概览', icon: 'home', path: '' },
  { key: 'records', label: '值日记录', icon: 'calendar', path: '/records' },
  { key: 'members', label: '成员', icon: 'users', path: '/members' },
  { key: 'roster', label: '名单核对', icon: 'list', path: '/roster', adminOnly: true },
  { key: 'settings', label: '房间设置', icon: 'sliders', path: '/settings', adminOnly: true },
];

export function roomAside(room, active) {
  const isAdmin = room.myRole === 'admin';
  const nav = h('nav', { class: 'room-nav glass glass--soft', attrs: { 'aria-label': '房间导航' } },
    ROOM_NAV.filter((item) => !item.adminOnly || isAdmin).map((item) =>
      h('a', {
        class: `room-nav__item${active === item.key ? ' is-active' : ''}`,
        href: `#/r/${room.id}${item.path}`,
      },
        icon(item.icon),
        h('span', { text: item.label }),
        item.key === 'members' ? h('span', { class: 'badge room-nav__badge', text: String(room.memberCount) }) : null,
      ),
    ),
  );

  const code = h('button', {
    class: 'btn btn--ghost btn--sm',
    style: { padding: '0 8px', height: '32px' },
    attrs: { 'aria-label': '复制邀请码' },
    on: {
      click: async () => {
        const copied = await copyText(room.inviteCode);
        toast(copied ? '邀请码已复制' : `邀请码：${room.inviteCode}`, copied ? 'success' : 'info');
      },
    },
  }, icon('copy', 'icon icon--sm'));

  return h('aside', { class: 'room-aside' },
    h('div', { class: 'glass room-aside__card glass--spot' },
      h('div', { class: 'row', style: { gap: '9px' } },
        h('span', { class: 'room-switch__dot' }),
        h('span', { class: 'badge badge--violet', text: room.roleLabel || (isAdmin ? '主理人' : '值日官') }),
      ),
      h('div', { style: { fontSize: '17px', fontWeight: '650', marginTop: '12px', letterSpacing: '-0.01em' }, text: room.name }),
      h('div', { class: 'faint', style: { fontSize: '11.5px', marginTop: '5px' }, text: `${room.college} · ${spaceOf(room).unit} ${room.roomNo}` }),
      h('div', { class: 'divider', style: { margin: '14px 0' } }),
      h('div', { class: 'row', style: { justifyContent: 'space-between' } },
        h('div', {},
          h('div', { class: 'faint', style: { fontSize: '10.5px', letterSpacing: '0.12em' }, text: '房间邀请码' }),
          h('div', { class: 'num', style: { fontSize: '20px', letterSpacing: '0.2em', color: 'var(--accent)', marginTop: '4px' }, text: room.inviteCode }),
        ),
        code,
      ),
      h('a', {
        class: 'btn btn--primary btn--block',
        style: { marginTop: '16px' },
        href: `#/r/${room.id}/new`,
      }, icon('pen', 'icon icon--sm'), '记一笔值日'),
      h('p', { class: 'faint', style: { fontSize: '10.5px', marginTop: '10px', lineHeight: '1.6' }, text: '提交后由系统自动加盖服务端时间戳' }),
    ),
    nav,
  );
}

export function roomLayout({ room, active, content }) {
  return h('div', { class: 'page' },
    h('div', { class: 'room-layout' },
      roomAside(room, active),
      h('main', { class: 'room-main' }, content),
    ),
  );
}

/* ------------------------------ 底部导航 ------------------------------ */

function homeNav(active = 'home') {
  const item = (key, label, iconName, href, onClick) =>
    h(onClick ? 'button' : 'a', {
      class: `bottom-nav__item${active === key ? ' is-active' : ''}`,
      ...(href ? { href } : {}),
      ...(onClick ? { on: { click: onClick } } : {}),
    }, icon(iconName), h('span', { text: label }));

  return h('nav', { class: 'bottom-nav', attrs: { 'aria-label': '底部导航' } },
    item('home', '首页', 'home', '#/rooms'),
    item('join', '加入房间', 'key', null, () => window.dispatchEvent(new CustomEvent('cb:join-room'))),
    item('me', '我的', 'user', '#/me'),
  );
}

export function roomBottomNav(room, active) {
  return h('nav', { class: 'bottom-nav', attrs: { 'aria-label': '底部导航' } },
    h('a', { class: `bottom-nav__item${active === 'overview' ? ' is-active' : ''}`, href: `#/r/${room.id}` },
      icon('home'), h('span', { text: '概览' })),
    h('a', { class: `bottom-nav__item${active === 'records' ? ' is-active' : ''}`, href: `#/r/${room.id}/records` },
      icon('calendar'), h('span', { text: '记录' })),
    h('a', { class: 'bottom-nav__item bottom-nav__item--fab', href: `#/r/${room.id}/new`, attrs: { 'aria-label': '记一笔值日' } },
      h('span', { class: 'bottom-nav__fab' }, icon('plus'))),
    h('a', { class: `bottom-nav__item${active === 'members' ? ' is-active' : ''}`, href: `#/r/${room.id}/members` },
      icon('users'), h('span', { text: '成员' })),
    h('a', { class: `bottom-nav__item${active === 'me' ? ' is-active' : ''}`, href: '#/me' },
      icon('user'), h('span', { text: '我的' })),
  );
}

export function bottomNav({ room = null, active = 'home' } = {}) {
  return room ? roomBottomNav(room, active) : homeNav(active);
}

export function pageHead({ title, subtitle, actions = null }) {
  return h('div', { class: 'page-head' },
    h('div', {},
      h('h1', { class: 'page-title', text: title }),
      subtitle ? h('p', { class: 'page-sub', text: subtitle }) : null,
    ),
    actions ? h('div', { class: 'page-actions' }, actions) : null,
  );
}
