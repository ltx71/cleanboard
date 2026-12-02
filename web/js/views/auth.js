/**
 * 净界 CleanBoard · 登录 / 资料完善
 */
import {
  h, icon, api, state, setToken, navigate, toast, toastError, refreshMe, logout,
  openModal, fmtDateTime,
} from '../core.js';
import { brand } from '../layout.js';
import { signatureThumb } from '../signature.js';

const PHONE_RE = /^1[3-9]\d{9}$/;

function showcase() {
  const miniRow = (label, name) => h('div', { class: 'mini-row' },
    h('span', { text: label }),
    h('span', { class: 'row', style: { gap: '6px' } },
      h('span', { style: { color: 'var(--text-soft)' }, text: name }),
      h('span', { class: 'mini-check' }, icon('check', 'icon icon--sm')),
    ),
  );

  return h('div', { class: 'showcase', 'aria-hidden': 'true' },
    h('div', { class: 'glass showcase__card glass--spot' },
      h('div', { class: 'mini-head' },
        h('span', { class: 'brand__mark', style: { width: '30px', height: '30px', borderRadius: '10px' } }, icon('pen', 'icon icon--sm')),
        h('div', {},
          h('div', { class: 'mini-title', text: '301 寝室 · 值日存证' }),
          h('div', { class: 'mini-sub', text: '2026-12-02 07:30 · 已通过' }),
        ),
        h('span', { class: 'badge badge--ok', style: { marginLeft: 'auto', height: '22px', fontSize: '10px' }, text: '已通过' }),
      ),
      h('div', { class: 'mini-rows' },
        miniRow('寝室长 · 王成', '已签名'),
        miniRow('值日官 · 罗宁', '已签名'),
        miniRow('检查 · 李明明', '已签名'),
      ),
      h('div', { class: 'mini-photos' }, h('span', { class: 'mini-photo' }), h('span', { class: 'mini-photo' }), h('span', { class: 'mini-photo' })),
    ),
    h('div', { class: 'glass showcase__card showcase__card--back glass--spot' },
      h('div', { class: 'mini-head' },
        h('span', { class: 'brand__mark', style: { width: '30px', height: '30px', borderRadius: '10px' } }, icon('shield', 'icon icon--sm')),
        h('div', {},
          h('div', { class: 'mini-title', text: '服务端时间戳' }),
          h('div', { class: 'mini-sub', text: '提交即盖章 · 不可篡改' }),
        ),
      ),
      h('div', { class: 'mini-row', style: { marginTop: '4px' } },
        h('span', { class: 'faint', text: '提交时间' }),
        h('span', { class: 'num', style: { fontSize: '11px' }, text: '2026-12-02 18:32:07' }),
      ),
      h('div', { class: 'divider', style: { margin: '10px 0' } }),
      h('div', { class: 'mini-row' },
        h('span', { class: 'faint', text: '本周完成率' }),
        h('span', { class: 'num', style: { color: 'var(--accent)' }, text: '86%' }),
      ),
    ),
  );
}

export function renderLogin() {
  let countdown = null;
  let devCode = '';

  const phoneInput = h('input', {
    class: 'input',
    type: 'tel',
    inputmode: 'numeric',
    autocomplete: 'tel',
    maxlength: 11,
    placeholder: '请输入手机号',
    attrs: { 'aria-label': '手机号' },
  });

  const codeInput = h('input', {
    class: 'input',
    type: 'text',
    inputmode: 'numeric',
    autocomplete: 'one-time-code',
    maxlength: 6,
    placeholder: '6 位验证码',
    attrs: { 'aria-label': '验证码' },
  });

  const sendBtn = h('button', {
    class: 'btn btn--glass',
    type: 'button',
    on: { click: sendCode },
  }, '获取验证码');

  const demoPill = h('div', { style: { display: 'none' } });

  /* 人机验证：图形由服务端渲染并校验，一次一用 */
  const captchaId = { value: '' };
  const captchaBox = h('div', {
    class: 'captcha-box',
    attrs: { title: '点击刷新验证码', role: 'button', tabindex: '0', 'aria-label': '图形验证码，点击刷新' },
    on: { click: () => loadCaptcha() },
  }, h('span', { class: 'faint', style: { fontSize: '10px' }, text: '加载中' }));
  const captchaInput = h('input', {
    class: 'input',
    type: 'text',
    inputmode: 'numeric',
    maxlength: 4,
    placeholder: '4 位图形码',
    attrs: { 'aria-label': '图形验证码', autocomplete: 'off' },
  });

  async function loadCaptcha() {
    captchaBox.replaceChildren(h('span', { class: 'faint', style: { fontSize: '10px' }, text: '加载中' }));
    try {
      const data = await api('/captcha');
      captchaId.value = data.captcha.id;
      captchaBox.innerHTML = data.captcha.svg;
      captchaInput.value = '';
    } catch {
      captchaBox.replaceChildren(h('span', { class: 'faint', style: { fontSize: '10px' }, text: '点击重试' }));
    }
  }
  loadCaptcha();

  const submitBtn = h('button', {
    class: 'btn btn--primary btn--lg btn--block',
    type: 'submit',
  }, icon('sparkle', 'icon icon--sm'), '进入净界');

  let sending = false;

  function setCountdown(seconds) {
    clearInterval(countdown);
    let left = seconds;
    sendBtn.disabled = true;
    sendBtn.textContent = `${left}s 后重发`;
    countdown = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        clearInterval(countdown);
        sendBtn.disabled = false;
        sendBtn.textContent = '重新获取';
      } else {
        sendBtn.textContent = `${left}s 后重发`;
      }
    }, 1000);
  }

  async function sendCode() {
    const phone = phoneInput.value.replace(/\s/g, '');
    if (!PHONE_RE.test(phone)) {
      toast('请输入正确的 11 位手机号', 'warn');
      phoneInput.focus();
      return;
    }
    if (captchaInput.value.trim().length !== 4) {
      toast('请先输入图形验证码', 'warn');
      captchaInput.focus();
      return;
    }
    if (sending) return;
    sending = true;
    sendBtn.disabled = true;
    sendBtn.textContent = '发送中…';
    try {
      const data = await api('/auth/request-code', {
        method: 'POST',
        body: { phone, captchaId: captchaId.value, captchaCode: captchaInput.value.trim() },
      });
      toast('验证码已发送', 'success');
      setCountdown(data.resendAfter || 60);
      loadCaptcha();
      if (data.devCode) {
        devCode = data.devCode;
        demoPill.replaceChildren();
        demoPill.append(
          h('div', { class: 'demo-pill' },
            icon('sparkle', 'icon icon--sm'),
            h('span', { text: '演示环境验证码' }),
            h('b', { text: data.devCode }),
            h('button', {
              class: 'btn btn--xs btn--glass',
              type: 'button',
              style: { marginLeft: 'auto', height: '26px' },
              on: {
                click: () => {
                  codeInput.value = data.devCode;
                  codeInput.focus();
                },
              },
            }, '一键填入'),
          ),
        );
        demoPill.style.display = 'block';
        codeInput.focus();
      }
    } catch (err) {
      sendBtn.disabled = false;
      sendBtn.textContent = '获取验证码';
      loadCaptcha();
      toastError(err);
    } finally {
      sending = false;
    }
  }

  async function onSubmit(event) {
    event.preventDefault();
    const phone = phoneInput.value.replace(/\s/g, '');
    const code = codeInput.value.trim();
    if (!PHONE_RE.test(phone)) { toast('请输入正确的手机号', 'warn'); phoneInput.focus(); return; }
    if (!/^\d{6}$/.test(code)) { toast('请输入 6 位数字验证码', 'warn'); codeInput.focus(); return; }

    submitBtn.disabled = true;
    submitBtn.replaceChildren(icon('refresh', 'icon icon--sm spin'), '验证中…');
    try {
      const data = await api('/auth/verify', { method: 'POST', body: { phone, code } });
      setToken(data.token);
      state.user = data.user;
      await refreshMe().catch(() => {});
      toast(data.isNew ? '欢迎加入净界' : `欢迎回来，${data.user.name || ''}`, 'success');
      navigate(data.needsProfile ? '/onboarding' : '/rooms', { replace: true });
    } catch (err) {
      toastError(err);
      submitBtn.disabled = false;
      submitBtn.replaceChildren(icon('sparkle', 'icon icon--sm'), '进入净界');
    }
  }

  const card = h('div', { class: 'glass auth-card rise', style: { animationDelay: '80ms' } },
    h('div', { class: 'auth-card__head' },
      h('div', { class: 'eyebrow', style: { marginBottom: '10px' } },
        h('span', { style: { width: '18px', height: '1px', background: 'var(--accent)' } }), 'SECURE SIGN-IN'),
      h('h2', { class: 'auth-card__title', text: '开始你的值日存证' }),
      h('p', { class: 'auth-card__sub', text: '手机号一键登录，无需记密码。首次登录会自动创建账号。' }),
    ),
    h('form', { class: 'auth-form', on: { submit: onSubmit } },
      h('div', { class: 'field' },
        h('label', { class: 'label', text: '手机号' }),
        h('div', { class: 'input-wrap' },
          h('span', { class: 'input-wrap__icon' }, icon('phone', 'icon icon--sm')),
          h('span', { class: 'prefix-text', text: '+86' }),
          phoneInput,
        ),
      ),
      h('div', { class: 'field' },
        h('label', { class: 'label' }, '人机验证', h('span', { class: 'label__tip', text: '点击图形可刷新' })),
        h('div', { class: 'captcha-row' },
          captchaBox,
          h('div', { class: 'input-wrap', style: { flex: '1', height: '52px' } }, captchaInput),
          h('button', {
            class: 'icon-btn', type: 'button', attrs: { 'aria-label': '刷新验证码' },
            on: { click: () => loadCaptcha() },
          }, icon('refresh', 'icon icon--sm')),
        ),
      ),
      h('div', { class: 'field' },
        h('label', { class: 'label' }, '验证码', h('span', { class: 'label__tip', text: '短信验证 · 5 分钟内有效' })),
        h('div', { class: 'otp-row' },
          h('div', { class: 'input-wrap', style: { flex: '1' } },
            h('span', { class: 'input-wrap__icon' }, icon('shield', 'icon icon--sm')),
            codeInput,
          ),
          sendBtn,
        ),
      ),
      demoPill,
      submitBtn,
      h('div', { class: 'auth-meta' },
        h('span', { text: '未注册手机号将自动创建账号' }),
        h('button', {
          class: 'link', type: 'button',
          on: {
            click: () => openModal({
              title: '关于登录与隐私',
              body: h('div', { class: 'col', style: { gap: '12px', fontSize: '13px', lineHeight: 1.8, color: 'var(--muted)' } },
                h('p', { text: '净界仅收集完成值日存证所必需的信息：手机号（登录）、姓名 / 学号 / 学院（责任追溯）、手写签名与打扫照片（存证）。' }),
                h('p', { text: '所有上传内容仅同一房间成员与房间主理人可见；演示环境不会向第三方发送短信，验证码直接显示在页面中。' }),
                h('p', { text: '生产部署时可接入阿里云 / 腾讯云短信、微信开放平台与 QQ 互联，配置方式见项目文档。' }),
              ),
            }),
          },
        }, '隐私说明'),
      ),
      h('div', { class: 'social-row' },
        h('button', {
          class: 'social-btn', type: 'button',
          on: { click: () => toast('请先用手机号登录，再到「我的」绑定微信', 'info') },
        }, icon('wechat'), '微信快捷登录'),
        h('button', {
          class: 'social-btn', type: 'button',
          on: { click: () => toast('请先用手机号登录，再到「我的」绑定 QQ', 'info') },
        }, icon('qq'), 'QQ 快捷登录'),
      ),
    ),
  );

  return h('div', { class: 'auth' },
    h('div', { class: 'auth__hero rise' },
      brand({ large: true }),
      h('h1', { class: 'display auth__title' },
        '让每一次值日，',
        h('br'),
        h('span', { class: 'gradient-text', text: '都有据可循。' }),
      ),
      h('p', { class: 'auth__lead', text: '告别贴满墙的纸质签到表。手写签名、现场照片、系统时间戳，一次提交完整存证；学院与寝室分级管理，值日情况一屏看清。' }),
      h('div', { class: 'auth__features' },
        h('span', { class: 'badge badge--accent' }, icon('sparkle', 'icon icon--sm'), '液态玻璃界面'),
        h('span', { class: 'badge' }, icon('pen', 'icon icon--sm'), '手写签名'),
        h('span', { class: 'badge' }, icon('shield', 'icon icon--sm'), '时间戳存证'),
        h('span', { class: 'badge' }, icon('grid', 'icon icon--sm'), '全平台可用'),
      ),
      showcase(),
    ),
    card,
  );
}

/* ------------------------------ 资料完善 ------------------------------ */

export function renderOnboarding() {
  const user = state.user || {};
  const nameInput = h('input', { class: 'input', value: user.name || '', placeholder: '真实姓名', maxlength: 20, attrs: { autocomplete: 'name' } });
  const snoInput = h('input', { class: 'input', value: user.studentNo || '', placeholder: '如 2022010101', maxlength: 30, attrs: { inputmode: 'text' } });
  const collegeInput = h('input', {
    class: 'input', value: user.college || '', placeholder: '如 数学与人工智能学院', maxlength: 40, attrs: { list: 'college-options' },
  });

  const submit = h('button', { class: 'btn btn--primary btn--lg btn--block', type: 'submit' }, icon('check', 'icon icon--sm'), '完成，进入净界');

  async function onSubmit(event) {
    event.preventDefault();
    const name = nameInput.value.trim();
    const studentNo = snoInput.value.trim();
    const college = collegeInput.value.trim();
    if (name.length < 2) { toast('请填写真实姓名', 'warn'); nameInput.focus(); return; }
    if (studentNo.length < 4) { toast('请填写有效学号', 'warn'); snoInput.focus(); return; }
    if (college.length < 2) { toast('请填写所在学院', 'warn'); collegeInput.focus(); return; }

    submit.disabled = true;
    submit.replaceChildren(icon('refresh', 'icon icon--sm spin'), '保存中…');
    try {
      const data = await api('/me', { method: 'PATCH', body: { name, studentNo, college } });
      state.user = data.user;
      await refreshMe().catch(() => {});
      toast('资料已完善，开始值日吧', 'success');
      navigate('/rooms', { replace: true });
    } catch (err) {
      toastError(err);
      submit.disabled = false;
      submit.replaceChildren(icon('check', 'icon icon--sm'), '完成，进入净界');
    }
  }

  return h('div', { style: { minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '24px' } },
    h('div', { style: { width: 'min(520px, 100%)' } },
      h('div', { class: 'row', style: { justifyContent: 'space-between', marginBottom: '24px' } },
        brand(),
        h('button', { class: 'btn btn--ghost btn--sm', on: { click: () => logout() } }, icon('logout', 'icon icon--sm'), '退出'),
      ),
      h('div', { class: 'glass rise', style: { padding: '30px', borderRadius: '32px' } },
        h('div', { class: 'eyebrow' }, h('span', { style: { width: '18px', height: '1px', background: 'var(--accent)' } }), 'STEP 1 / 1 · 身份信息'),
        h('h1', { style: { fontSize: '26px', fontWeight: '700', letterSpacing: '-0.02em', marginTop: '12px' }, text: '先认识一下你' }),
        h('p', { class: 'muted', style: { fontSize: '13px', lineHeight: '1.8', marginTop: '8px' }, text: '姓名、学号与学院会展示给同房间成员，用于值日责任追溯与主理人复核。手机号 ' + (user.phone || '') + ' 已用于登录。' }),
        h('form', { class: 'col', style: { marginTop: '22px', gap: '16px' }, on: { submit: onSubmit } },
          h('div', { class: 'field' }, h('label', { class: 'label' }, '姓名', h('span', { class: 'label__req', text: '*' })), h('div', { class: 'input-wrap' }, h('span', { class: 'input-wrap__icon' }, icon('user', 'icon icon--sm')), nameInput)),
          h('div', { class: 'field' }, h('label', { class: 'label' }, '学号', h('span', { class: 'label__req', text: '*' })), h('div', { class: 'input-wrap' }, h('span', { class: 'input-wrap__icon' }, icon('list', 'icon icon--sm')), snoInput)),
          h('div', { class: 'field' }, h('label', { class: 'label' }, '学院', h('span', { class: 'label__req', text: '*' })), h('div', { class: 'input-wrap' }, h('span', { class: 'input-wrap__icon' }, icon('grid', 'icon icon--sm')), collegeInput)),
          h('datalist', { id: 'college-options' },
            ['数学与人工智能学院', '计算机科学与技术学院', '电子信息工程学院', '经济管理学院', '外国语学院', '机械工程学院'].map((c) => h('option', { value: c })),
          ),
          h('div', { class: 'form-tip' }, icon('shield', 'icon icon--sm'), h('span', { text: '资料仅用于校内值日管理；你可以随时在「我的」中修改。' })),
          submit,
        ),
      ),
      h('p', { class: 'faint', style: { textAlign: 'center', fontSize: '11px', marginTop: '16px' } },
        `当前登录时间 ${fmtDateTime(user.lastLoginAt || new Date().toISOString())}`),
    ),
  );
}
