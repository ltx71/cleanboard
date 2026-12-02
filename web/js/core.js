/**
 * 净界 CleanBoard · 前端核心
 * 原生 ES Modules，零构建、零依赖
 */

/* ============================== DOM ============================== */

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value === null || value === undefined || value === false) continue;
      if (key === 'class') el.className = value;
      else if (key === 'text') el.textContent = value;
      else if (key === 'html') el.innerHTML = value;
      else if (key === 'style' && typeof value === 'object') Object.assign(el.style, value);
      else if (key === 'dataset') Object.assign(el.dataset, value);
      else if (key === 'on') {
        for (const [event, fn] of Object.entries(value)) el.addEventListener(event, fn);
      } else if (key === 'attrs') {
        for (const [name, v] of Object.entries(value)) {
          if (v === false || v === null || v === undefined) continue;
          el.setAttribute(name, v === true ? '' : String(v));
        }
      } else if (key in el && typeof value !== 'string') {
        try { el[key] = value; } catch { el.setAttribute(key, value); }
      } else {
        el.setAttribute(key, value);
      }
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (Array.isArray(child)) append(el, child);
    else if (child instanceof Node) el.append(child);
    else el.append(document.createTextNode(String(child)));
  }
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function icon(name, cls = 'icon') {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('class', cls);
  el.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#i-${name}`);
  el.append(use);
  return el;
}

export function clear(el) {
  el.replaceChildren();
  return el;
}

/* ============================== 状态 ============================== */

const TOKEN_KEY = 'cleanboard.token';
const THEME_KEY = 'cleanboard.theme';
const LAST_SIG_KEY = 'cleanboard.lastSignature';

export const state = {
  token: localStorage.getItem(TOKEN_KEY) || '',
  user: null,
  rooms: [],
  theme: localStorage.getItem(THEME_KEY) || 'dark',
  currentRoom: null,
  offline: !navigator.onLine,
};

export function setToken(token) {
  state.token = token || '';
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function setTheme(theme) {
  state.theme = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = state.theme;
  localStorage.setItem(THEME_KEY, state.theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', state.theme === 'light' ? '#e9effc' : '#05070f');
}

export function toggleTheme() {
  setTheme(state.theme === 'dark' ? 'light' : 'dark');
}

export function lastSignature() {
  try { return JSON.parse(localStorage.getItem(LAST_SIG_KEY) || 'null'); } catch { return null; }
}

export function rememberSignature(payload) {
  try {
    if (payload) localStorage.setItem(LAST_SIG_KEY, JSON.stringify(payload));
    else localStorage.removeItem(LAST_SIG_KEY);
  } catch { /* 忽略存储配额异常 */ }
}

/* ============================== API ============================== */

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'error', fields = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export async function api(path, { method = 'GET', body, signal } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      signal,
      headers: {
        ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError('网络连接失败，请检查网络后重试', { code: 'network' });
  }

  let json = null;
  try { json = await res.json(); } catch { /* 非 JSON */ }

  if (res.status === 401) {
    setToken('');
    state.user = null;
    if (!location.hash.startsWith('#/login')) navigate('/login');
  }
  if (!res.ok || !json || json.ok === false) {
    const info = json?.error || {};
    throw new ApiError(info.message || `请求失败（${res.status}）`, {
      status: res.status,
      code: info.code || 'error',
      fields: info.fields || null,
    });
  }
  return json.data;
}

export async function refreshMe() {
  const data = await api('/me');
  state.user = data.user;
  state.rooms = data.rooms;
  return data;
}

export function logout({ silent = false } = {}) {
  setToken('');
  state.user = null;
  state.rooms = [];
  state.currentRoom = null;
  if (!silent) toast('已退出登录', 'info');
  navigate('/login');
}

/* ============================== 路由 ============================== */

export function navigate(path, { replace = false } = {}) {
  const target = `#${path.startsWith('/') ? path : `/${path}`}`;
  if (location.hash === target) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    return;
  }
  if (replace) {
    history.replaceState(null, '', target);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    return;
  }
  location.hash = target;
}

export function currentPath() {
  return location.hash.replace(/^#/, '') || '/rooms';
}

/* ============================== 格式化 ============================== */

const TZ = 'Asia/Shanghai';

export function pad(n) { return String(n).padStart(2, '0'); }

export function fmtDate(iso, opts = {}) {
  if (!iso) return '';
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    ...opts,
  }).format(new Date(iso)).replace(/\//g, '-');
}

export function fmtDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')}`;
}

export function dutyDateLabel(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][dt.getUTCDay()];
  return `${m} 月 ${d} 日 · ${week}`;
}

export function monthDay(dateStr) {
  const [, m, d] = dateStr.split('-').map(Number);
  return { day: d, month: `${m} 月` };
}

export function relativeTime(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return '刚刚';
  if (diff < 3600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86400_000) return `${Math.floor(diff / 3600_000)} 小时前`;
  if (diff < 7 * 86400_000) return `${Math.floor(diff / 86400_000)} 天前`;
  return fmtDateTime(iso).slice(0, 10);
}

export function todayKey() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
  return parts;
}

export function greeting() {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false }).format(new Date()));
  if (hour < 5) return '夜深了';
  if (hour < 9) return '早上好';
  if (hour < 12) return '上午好';
  if (hour < 14) return '中午好';
  if (hour < 18) return '下午好';
  return '晚上好';
}

export function initials(name) {
  if (!name) return '?';
  const trimmed = name.trim();
  if (/[\u4e00-\u9fa5]/.test(trimmed)) return trimmed.slice(-2);
  return trimmed.slice(0, 2).toUpperCase();
}

export function avatarStyle(name) {
  let hash = 0;
  for (const ch of String(name || '?')) hash = (hash * 31 + ch.codePointAt(0)) % 360;
  return { filter: `hue-rotate(${hash}deg)` };
}

/* ============================== 吐司 ============================== */

const TOAST_ICONS = { success: 'check', error: 'alert', info: 'info', warn: 'alert' };

export function toast(message, type = 'success', duration = 2600) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = h('div', { class: `toast toast--${type}`, role: 'status', attrs: { 'aria-live': 'polite' } },
    h('span', { class: 'toast__icon' }, icon(TOAST_ICONS[type] || 'info', 'icon icon--sm')),
    h('span', { text: message }),
  );
  root.append(el);
  const remove = () => {
    el.classList.add('is-out');
    setTimeout(() => el.remove(), 280);
  };
  setTimeout(remove, duration);
  el.addEventListener('click', remove);
}

export function toastError(err) {
  const msg = err instanceof ApiError ? err.message : (err?.message || '操作失败，请重试');
  toast(msg, 'error', 3400);
}

/* ============================== 弹层 ============================== */

let activeModal = null;

export function openModal({
  title,
  subtitle,
  body,
  footer,
  wide = false,
  full = false,
  closable = true,
  onClose,
  labelledBy,
} = {}) {
  const root = document.getElementById('modal-root');
  const backdrop = h('div', { class: 'modal-backdrop' });
  const panel = h('div', {
    class: `modal${wide ? ' modal--wide' : ''}${full ? ' modal--full' : ''}`,
    attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': title || '对话框' },
  });

  const close = () => {
    if (!panel.isConnected) return;
    backdrop.remove();
    panel.remove();
    document.body.style.overflow = '';
    document.removeEventListener('keydown', onKey);
    activeModal = null;
    onClose?.();
  };

  const onKey = (event) => {
    if (event.key === 'Escape' && closable) close();
  };

  if (title) {
    panel.append(
      h('div', { class: 'modal__head' },
        h('div', { class: 'grow' },
          h('h2', { class: 'modal__title', text: title, id: labelledBy }),
          subtitle ? h('p', { class: 'modal__sub', text: subtitle }) : null,
        ),
        closable ? h('button', { class: 'icon-btn modal__close', attrs: { 'aria-label': '关闭' }, on: { click: close } }, icon('x')) : null,
      ),
    );
  }
  if (body) panel.append(h('div', { class: 'modal__body' }, body));
  if (footer) panel.append(h('div', { class: 'modal__foot' }, footer));

  root.append(backdrop, panel);
  document.body.style.overflow = 'hidden';
  document.addEventListener('keydown', onKey);
  if (closable) backdrop.addEventListener('click', close);

  activeModal = { close, panel };
  requestAnimationFrame(() => {
    const target = panel.querySelector('input, textarea, button.btn--primary');
    target?.focus({ preventScroll: true });
  });

  return { close, panel, body: panel.querySelector('.modal__body') };
}

export function closeModal() {
  activeModal?.close();
}

export function confirmDialog({ title, message, confirmText = '确定', cancelText = '取消', danger = false }) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      modal.close();
      resolve(value);
    };
    const modal = openModal({
      title,
      body: h('p', { class: 'muted', style: { fontSize: '14px', lineHeight: 1.8 }, text: message }),
      footer: [
        h('button', { class: 'btn btn--glass', on: { click: () => finish(false) } }, cancelText),
        h('button', {
          class: `btn ${danger ? 'btn--danger' : 'btn--primary'}`,
          on: { click: () => finish(true) },
        }, confirmText),
      ],
      onClose: () => { if (!settled) { settled = true; resolve(false); } },
    });
  });
}

/* ============================== 杂物 ============================== */

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

export function debounce(fn, wait = 300) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

export function bindSpotlight(scope = document) {
  $$('.glass--spot', scope).forEach((card) => {
    if (card.dataset.spotBound) return;
    card.dataset.spotBound = '1';
    card.addEventListener('pointermove', (event) => {
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${event.clientX - rect.left}px`);
      card.style.setProperty('--my', `${event.clientY - rect.top}px`);
    });
  });
}

export function skeletonBlock(height = 120) {
  return h('div', { class: 'skeleton', style: { height: `${height}px`, borderRadius: '22px' } });
}

/* 状态徽标 */
export const STATUS_META = {
  pending: { label: '待复核', cls: 'badge--warn', icon: 'clock' },
  approved: { label: '已通过', cls: 'badge--ok', icon: 'check' },
  redo: { label: '需整改', cls: 'badge--danger', icon: 'alert' },
};

export function statusBadge(status = 'pending') {
  const meta = STATUS_META[status] || STATUS_META.pending;
  return h('span', { class: `badge ${meta.cls}` }, meta.label);
}
