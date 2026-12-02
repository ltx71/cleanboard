/**
 * 净界 CleanBoard · 我的
 */
import {
  h, icon, api, state, navigate, toast, toastError, refreshMe, logout,
  openModal, confirmDialog, setTheme, toggleTheme, initials, avatarStyle, fmtDateTime,
} from '../core.js';
import { pageHead } from '../layout.js';

const VERSION = '1.0.0';

function bindingCard({ platform, title, subtitle, bound, logoClass, onBind, onUnbind }) {
  return h('div', { class: 'binding-card' },
    h('span', { class: `binding-card__logo ${logoClass}` }, icon(platform, 'icon')),
    h('div', { class: 'grow' },
      h('div', { class: 'binding-card__title', text: title }),
      h('div', { class: 'binding-card__sub', text: bound ? subtitle : '未绑定 · 绑定后可使用快捷登录' }),
    ),
    bound
      ? h('button', { class: 'btn btn--ghost btn--sm', on: { click: onUnbind } }, '解绑')
      : h('button', { class: 'btn btn--glass btn--sm', on: { click: onBind } }, '绑定'),
  );
}

export function renderProfile() {
  const user = state.user || {};
  const rooms = state.rooms || [];

  const editProfile = () => {
    const nameInput = h('input', { class: 'input', value: user.name || '', maxlength: 20 });
    const snoInput = h('input', { class: 'input', value: user.studentNo || '', maxlength: 30 });
    const collegeInput = h('input', { class: 'input', value: user.college || '', maxlength: 40 });
    const submit = h('button', { class: 'btn btn--primary' }, '保存资料');
    const modal = openModal({
      title: '编辑个人资料',
      subtitle: '姓名 / 学号 / 学院会展示给同房间成员',
      body: h('div', { class: 'col', style: { gap: '14px' } },
        h('div', { class: 'field' }, h('label', { class: 'label' }, '姓名'), h('div', { class: 'input-wrap' }, nameInput)),
        h('div', { class: 'field' }, h('label', { class: 'label' }, '学号'), h('div', { class: 'input-wrap' }, snoInput)),
        h('div', { class: 'field' }, h('label', { class: 'label' }, '学院'), h('div', { class: 'input-wrap' }, collegeInput)),
      ),
      footer: [
        h('button', { class: 'btn btn--glass', on: { click: () => modal.close() } }, '取消'),
        submit,
      ],
    });
    submit.addEventListener('click', async () => {
      if (nameInput.value.trim().length < 2) { toast('请填写姓名', 'warn'); return; }
      if (snoInput.value.trim().length < 4) { toast('请填写有效学号', 'warn'); return; }
      if (collegeInput.value.trim().length < 2) { toast('请填写学院', 'warn'); return; }
      submit.disabled = true;
      submit.replaceChildren(icon('refresh', 'icon icon--sm spin'), '保存中…');
      try {
        const data = await api('/me', {
          method: 'PATCH',
          body: { name: nameInput.value.trim(), studentNo: snoInput.value.trim(), college: collegeInput.value.trim() },
        });
        state.user = data.user;
        await refreshMe();
        modal.close();
        toast('资料已更新', 'success');
        navigate('/me', { replace: true });
      } catch (err) {
        toastError(err);
        submit.disabled = false;
        submit.replaceChildren('保存资料');
      }
    });
  };

  const bind = (platform, label) => {
    const modal = openModal({
      title: `绑定${label}`,
      subtitle: '演示环境 · 模拟开放平台授权',
      body: h('div', { class: 'col', style: { alignItems: 'center', gap: '16px', textAlign: 'center' } },
        h('div', { class: 'qr-box' },
          icon(platform, 'icon icon--lg'),
          h('span', { class: 'qr-box__badge', text: `${label}授权二维码\n（演示占位）` }),
        ),
        h('p', { class: 'muted', style: { fontSize: '12.5px', lineHeight: '1.8' }, text: `生产环境将跳转${label}开放平台 OAuth 授权页，获取 openid 后与手机号账号绑定。演示环境点击下方按钮模拟成功回调。` }),
      ),
      footer: [
        h('button', { class: 'btn btn--glass', on: { click: () => modal.close() } }, '取消'),
        h('button', {
          class: 'btn btn--primary',
          on: {
            click: async () => {
              try {
                const data = await api('/me/bind', { method: 'POST', body: { platform } });
                state.user = data.user;
                modal.close();
                toast(`${label}绑定成功`, 'success');
                navigate('/me', { replace: true });
              } catch (err) { toastError(err); }
            },
          },
        }, '模拟授权并绑定'),
      ],
    });
  };

  const unbind = async (platform, label) => {
    const ok = await confirmDialog({ title: `解绑${label}`, message: `解绑后将无法使用${label}快捷登录，仍可使用手机号登录。`, confirmText: '解绑', danger: true });
    if (!ok) return;
    try {
      const data = await api(`/me/bind/${platform}`, { method: 'DELETE' });
      state.user = data.user;
      toast(`已解绑${label}`, 'success');
      navigate('/me', { replace: true });
    } catch (err) { toastError(err); }
  };

  const install = async () => {
    const prompt = window.__deferredInstall;
    if (prompt) {
      prompt.prompt();
      const choice = await prompt.userChoice;
      window.__deferredInstall = null;
      if (choice.outcome === 'accepted') toast('正在安装净界…', 'success');
      else toast('已取消安装', 'info');
      return;
    }
    if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone) {
      toast('你已经在使用已安装的净界', 'success');
      return;
    }
    const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
    openModal({
      title: '安装到主屏幕',
      subtitle: '像原生 App 一样使用',
      body: h('div', { class: 'col', style: { gap: '12px', fontSize: '13px', lineHeight: '1.8', color: 'var(--muted)' } },
        isIOS
          ? h('p', { text: 'iPhone / iPad：用 Safari 打开本页 → 点击底部「分享」→ 选择「添加到主屏幕」→ 完成。' })
          : h('p', { text: '电脑：Chrome / Edge 地址栏右侧会出现「安装」图标，点击即可；手机：浏览器菜单选择「添加到主屏幕」。' }),
        h('p', { text: '安装后支持全屏运行、离线打开，并通过 Service Worker 缓存界面资源。' }),
      ),
    });
  };

  const themeSeg = h('div', { class: 'segmented' },
    h('button', { class: `segmented__btn${state.theme === 'dark' ? ' is-active' : ''}` }, '深色'),
    h('button', { class: `segmented__btn${state.theme === 'light' ? ' is-active' : ''}` }, '浅色'),
  );
  [...themeSeg.querySelectorAll('button')].forEach((btn, i) => {
    btn.addEventListener('click', () => {
      const theme = i === 0 ? 'dark' : 'light';
      setTheme(theme);
      [...themeSeg.querySelectorAll('button')].forEach((b, j) => b.classList.toggle('is-active', j === i));
    });
  });

  const wechat = user.bindings?.wechat;
  const qq = user.bindings?.qq;

  const view = h('div', { class: 'page' },
    pageHead({ title: '我的', subtitle: '账号、绑定与桌面端安装' }),
    h('div', { class: 'grid-main-side' },
      h('div', { class: 'col', style: { gap: '18px' } },
        h('section', { class: 'glass hero glass--spot' },
          h('div', { class: 'room-hero__bg' }),
          h('div', { class: 'row', style: { gap: '18px', flexWrap: 'wrap', position: 'relative' } },
            h('span', { class: 'avatar avatar--lg avatar--ring', style: avatarStyle(user.name), text: initials(user.name) }),
            h('div', { class: 'grow', style: { minWidth: '180px' } },
              h('div', { style: { fontSize: '24px', fontWeight: '700', letterSpacing: '-0.02em' }, text: user.name || '未完善资料' }),
              h('div', { class: 'muted', style: { fontSize: '12.5px', marginTop: '5px' }, text: `${user.studentNo || '学号未填'} · ${user.college || '学院未填'}` }),
              h('div', { class: 'row', style: { gap: '6px', marginTop: '10px', flexWrap: 'wrap' } },
                h('span', { class: 'badge' }, icon('phone', 'icon icon--sm'), user.phone),
                wechat ? h('span', { class: 'badge badge--ok' }, '微信已绑定') : null,
                qq ? h('span', { class: 'badge badge--ok' }, 'QQ 已绑定') : null,
              ),
            ),
            h('button', { class: 'btn btn--glass btn--sm', on: { click: editProfile } }, icon('edit', 'icon icon--sm'), '编辑资料'),
          ),
        ),

        h('section', { class: 'glass panel' },
          h('div', { class: 'panel__head' }, h('h3', { class: 'panel__title', text: '账号绑定' }), h('span', { class: 'panel__hint', text: '演示环境模拟 OAuth' })),
          h('div', { class: 'col', style: { gap: '10px' } },
            bindingCard({
              platform: 'wechat',
              title: '微信',
              subtitle: wechat ? `已绑定 · ${wechat.nickname || '微信用户'} · ${fmtDateTime(wechat.boundAt).slice(0, 10)}` : '',
              bound: !!wechat,
              logoClass: 'binding-card__logo--wechat',
              onBind: () => bind('wechat', '微信'),
              onUnbind: () => unbind('wechat', '微信'),
            }),
            bindingCard({
              platform: 'qq',
              title: 'QQ',
              subtitle: qq ? `已绑定 · ${qq.nickname || 'QQ 用户'} · ${fmtDateTime(qq.boundAt).slice(0, 10)}` : '',
              bound: !!qq,
              logoClass: 'binding-card__logo--qq',
              onBind: () => bind('qq', 'QQ'),
              onUnbind: () => unbind('qq', 'QQ'),
            }),
          ),
        ),

        h('section', { class: 'glass panel' },
          h('div', { class: 'panel__head' }, h('h3', { class: 'panel__title', text: '我参与的房间' }), h('span', { class: 'panel__hint', text: `${rooms.length} 个` })),
          rooms.length
            ? h('div', { class: 'col', style: { gap: '8px' } }, rooms.map((item) =>
                h('a', { class: 'member-row', href: `#/r/${item.room.id}`, style: { cursor: 'pointer' } },
                  h('span', { class: 'avatar avatar--sm', style: avatarStyle(item.room.name), text: initials(item.room.name) }),
                  h('div', { class: 'grow' },
                    h('div', { style: { fontSize: '13.5px' }, text: item.room.name }),
                    h('div', { class: 'faint', style: { fontSize: '11px', marginTop: '2px' }, text: `${item.room.college} · ${item.room.roomNo}` }),
                  ),
                  h('span', { class: 'badge badge--violet', text: item.roleLabel }),
                  icon('chevron-right', 'icon icon--sm'),
                )))
            : h('p', { class: 'faint', style: { fontSize: '12px' }, text: '还没有加入房间' }),
        ),
      ),

      h('div', { class: 'col', style: { gap: '18px' } },
        h('section', { class: 'glass panel' },
          h('div', { class: 'panel__head' }, h('h3', { class: 'panel__title', text: '安装到桌面' }), icon('download', 'icon icon--sm')),
          h('p', { class: 'faint', style: { fontSize: '11.5px', lineHeight: '1.75' }, text: '一个地址，全平台可用：Android / iOS / Windows / macOS / 鸿蒙，安装后可全屏、离线打开。' }),
          h('button', { class: 'btn btn--primary btn--block', style: { marginTop: '14px' }, on: { click: install } }, icon('download', 'icon icon--sm'), '安装净界'),
          h('div', { class: 'faint', style: { fontSize: '10.5px', lineHeight: '1.7', marginTop: '10px' }, text: 'iOS 需使用 Safari「添加到主屏幕」；鸿蒙 / Android 使用浏览器菜单安装。' }),
        ),

        h('section', { class: 'glass panel' },
          h('div', { class: 'panel__head' }, h('h3', { class: 'panel__title', text: '外观' }), icon('sun', 'icon icon--sm')),
          h('div', { class: 'row', style: { justifyContent: 'space-between' } },
            h('span', { class: 'muted', style: { fontSize: '12.5px' }, text: '液态玻璃主题' }),
            themeSeg,
          ),
        ),

        h('section', { class: 'glass panel' },
          h('div', { class: 'panel__head' }, h('h3', { class: 'panel__title', text: '关于' }), h('span', { class: 'panel__hint', text: `v${VERSION}` })),
          h('div', { class: 'col', style: { gap: '8px', fontSize: '12px', color: 'var(--muted)' } },
            h('div', { class: 'row', style: { justifyContent: 'space-between' } }, h('span', { text: '产品名称' }), h('span', { text: '净界 CleanBoard' })),
            h('div', { class: 'row', style: { justifyContent: 'space-between' } }, h('span', { text: '技术架构' }), h('span', { text: 'Node.js + 原生 ES Modules' })),
            h('div', { class: 'row', style: { justifyContent: 'space-between' } }, h('span', { text: '数据存储' }), h('span', { text: '本地原子快照 + 媒体文件' })),
            h('div', { class: 'row', style: { justifyContent: 'space-between' } }, h('span', { text: '版权归属' }), h('span', { text: '罗天祥 · 保留所有权利' })),
          ),
          h('button', {
            class: 'btn btn--danger btn--block',
            style: { marginTop: '16px' },
            on: {
              click: async () => {
                const ok = await confirmDialog({ title: '退出登录', message: '退出后需要重新使用手机号验证码登录。', confirmText: '退出', danger: true });
                if (ok) logout();
              },
            },
          }, icon('logout', 'icon icon--sm'), '退出登录'),
        ),
      ),
    ),
  );

  return view;
}
