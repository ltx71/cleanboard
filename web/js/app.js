/**
 * 净界 CleanBoard · 应用入口
 * 启动流程：主题 → 令牌恢复 → 路由守卫 → 视图渲染 → 外壳（顶栏 / 底栏）
 */
import {
  h, icon, state, setToken, setTheme, currentPath, navigate, toast, refreshMe,
  bindSpotlight, skeletonBlock, logout,
} from './core.js';
import { topbar, bottomNav, brand } from './layout.js';
import { renderLogin, renderOnboarding } from './views/auth.js';
import { renderHome } from './views/home.js';
import { renderOverview, renderRecords, renderMembers, renderSettings } from './views/room.js';
import { renderRecordForm } from './views/record-form.js';
import { renderRecordDetail } from './views/record-detail.js';
import { renderRoster } from './views/roster.js';
import { renderProfile } from './views/profile.js';

const ROUTES = [
  { name: 'login', re: /^\/login$/, public: true, view: () => renderLogin() },
  { name: 'onboarding', re: /^\/onboarding$/, view: () => renderOnboarding() },
  { name: 'home', re: /^\/rooms$/, view: () => renderHome() },
  { name: 'overview', re: /^\/r\/([\w-]+)$/, view: (m) => renderOverview(m[1]) },
  { name: 'records', re: /^\/r\/([\w-]+)\/records$/, view: (m, q) => renderRecords(m[1], q) },
  { name: 'members', re: /^\/r\/([\w-]+)\/members$/, view: (m) => renderMembers(m[1]) },
  { name: 'roster', re: /^\/r\/([\w-]+)\/roster$/, view: (m) => renderRoster(m[1]) },
  { name: 'settings', re: /^\/r\/([\w-]+)\/settings$/, view: (m) => renderSettings(m[1]) },
  { name: 'new', re: /^\/r\/([\w-]+)\/new$/, view: (m) => renderRecordForm(m[1]) },
  { name: 'record', re: /^\/records\/([\w-]+)$/, view: (m) => renderRecordDetail(m[1]) },
  { name: 'me', re: /^\/me$/, view: () => renderProfile() },
];

const ACTIVE_KEY = {
  overview: 'overview',
  records: 'records',
  new: 'new',
  members: 'members',
  roster: 'roster',
  settings: 'settings',
  record: 'records',
};

const app = document.getElementById('app');

function matchRoute(pathname) {
  for (const route of ROUTES) {
    const m = route.re.exec(pathname);
    if (m) return { route, params: m };
  }
  return null;
}

function splash(message = '正在同步值日数据…') {
  app.replaceChildren(
    h('div', { style: { minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '24px' } },
      h('div', { class: 'col', style: { alignItems: 'center', gap: '18px' } },
        brand({ large: true }),
        h('span', { class: 'badge' }, icon('refresh', 'icon icon--sm spin'), message),
      ),
    ),
  );
}

function errorView(err) {
  const forbidden = err?.status === 403;
  return h('div', { class: 'page', style: { paddingTop: '60px' } },
    h('div', { class: 'glass panel', style: { maxWidth: '520px', margin: '0 auto', textAlign: 'center', padding: '40px 28px' } },
      h('div', { class: 'empty__art', style: { margin: '0 auto 18px' } }, icon(forbidden ? 'lock' : 'alert', 'icon icon--lg')),
      h('h2', { style: { fontSize: '20px', fontWeight: '700' }, text: forbidden ? '没有访问权限' : '页面加载失败' }),
      h('p', { class: 'muted', style: { fontSize: '13px', marginTop: '8px', lineHeight: '1.8' }, text: err?.message || '请稍后重试' }),
      h('div', { class: 'row', style: { justifyContent: 'center', marginTop: '22px' } },
        h('a', { class: 'btn btn--glass btn--sm', href: '#/rooms' }, '返回首页'),
        h('button', { class: 'btn btn--primary btn--sm', on: { click: () => render() } }, '重新加载'),
      ),
    ),
  );
}

async function render() {
  const raw = currentPath();
  const [pathname, queryString] = raw.split('?');
  const query = new URLSearchParams(queryString || '');
  const matched = matchRoute(pathname || '/rooms');

  if (!matched) {
    navigate('/rooms', { replace: true });
    return;
  }

  const { route, params } = matched;

  /* 登录态恢复 */
  if (state.token && !state.user) {
    try {
      await refreshMe();
    } catch (err) {
      if (err?.status === 401) {
        setToken('');
        navigate('/login', { replace: true });
        return;
      }
    }
  }

  /* 路由守卫 */
  if (!route.public && !state.token) {
    navigate('/login', { replace: true });
    return;
  }
  if (route.public && state.token && state.user) {
    navigate(state.user.needsProfile ? '/onboarding' : '/rooms', { replace: true });
    return;
  }
  if (state.user?.needsProfile && route.name !== 'onboarding') {
    navigate('/onboarding', { replace: true });
    return;
  }
  if (state.user && !state.user.needsProfile && route.name === 'onboarding') {
    navigate('/rooms', { replace: true });
    return;
  }

  state.currentRoom = null;

  if (route.name === 'login' || route.name === 'onboarding') {
    app.replaceChildren(await route.view(params, query));
    bindSpotlight(app);
    window.scrollTo({ top: 0 });
    return;
  }

  splash();

  let view;
  try {
    view = await route.view(params, query);
  } catch (err) {
    console.error('[view]', err);
    view = errorView(err);
  }

  const room = state.currentRoom;
  const active = ACTIVE_KEY[route.name] || '';
  const shell = [
    topbar({ room }),
    view,
    bottomNav({ room, active }),
  ];
  app.replaceChildren(...shell);
  bindSpotlight(app);
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}

/* ------------------------------ 启动 ------------------------------ */

function bootstrapTheme() {
  setTheme(state.theme);
}

function consumeTokenFromUrl() {
  const url = new URL(location.href);
  const token = url.searchParams.get('token');
  if (token) {
    setToken(token);
    url.searchParams.delete('token');
    history.replaceState(null, '', `${url.pathname}${url.search}${url.hash || '#/rooms'}`);
  }
}

function setupSystemEvents() {
  window.addEventListener('hashchange', () => {
    render();
  });

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    window.__deferredInstall = event;
  });

  window.addEventListener('online', () => toast('网络已恢复', 'success', 1800));
  window.addEventListener('offline', () => toast('网络已断开，已缓存页面仍可浏览', 'warn', 2600));

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.token && !state.user) render();
  });
}

async function main() {
  bootstrapTheme();
  consumeTokenFromUrl();
  setupSystemEvents();

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  if (state.token) {
    try {
      await refreshMe();
    } catch (err) {
      if (err?.status === 401) {
        setToken('');
        logout({ silent: true });
        return;
      }
    }
  }

  const path = currentPath().split('?')[0];
  if (!state.token && path !== '/login') {
    navigate('/login', { replace: true });
    return;
  }
  if (!location.hash) {
    navigate(state.token ? '/rooms' : '/login', { replace: true });
    return;
  }

  await render();
}

main().catch((err) => {
  console.error('[app] 启动失败', err);
  app.replaceChildren(errorView(err));
});
