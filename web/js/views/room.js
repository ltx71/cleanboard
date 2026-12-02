/**
 * 净界 CleanBoard · 房间：概览 / 记录 / 成员 / 设置
 */
import {
  h, icon, api, state, navigate, toast, toastError, refreshMe, relativeTime,
  statusBadge, fmtDateTime, monthDay, dutyDateLabel, openModal, confirmDialog,
  copyText, initials, avatarStyle,
} from '../core.js';
import { roomLayout, pageHead } from '../layout.js';
import { spaceOf, spaceChips } from '../space.js';

async function fetchRoom(id) {
  const data = await api(`/rooms/${id}`);
  data.room.roleLabel = data.isAdmin ? data.labels.admin : data.labels.member;
  state.currentRoom = data.room;
  return data;
}

/* ------------------------------ 记录条目 ------------------------------ */

export function recordItem(record) {
  const { day, month } = monthDay(record.dutyDate);
  const thumbs = (record.photos || []).slice(0, 3).map((src) =>
    h('img', { class: 'record-thumb', src, alt: '打扫照片', loading: 'lazy' }));
  const extra = (record.photos || []).length - 3;

  return h('div', {
    class: 'record-item',
    on: { click: () => navigate(`/records/${record.id}`) },
    attrs: { role: 'button', tabindex: '0' },
  },
    h('div', { class: 'record-date' },
      h('div', { class: 'record-date__day', text: String(day) }),
      h('div', { class: 'record-date__mon', text: month }),
    ),
    h('div', { class: 'record-main' },
      h('div', { class: 'record-main__title' },
        h('span', { text: `${record.dutyTime} 值日` }),
        statusBadge(record.review?.status),
      ),
      h('div', { class: 'record-main__sub' },
        h('span', { text: `寝室长 ${record.leader.name}` }),
        h('span', { text: `· ${record.keepers.length} 位值日人员` }),
        record.submitter ? h('span', { text: `· 提交人 ${record.submitter.name}` }) : null,
      ),
      thumbs.length ? h('div', { class: 'record-thumbs' }, thumbs,
        extra > 0 ? h('span', { class: 'record-thumb record-thumb--more', text: `+${extra}` }) : null) : null,
    ),
    h('div', { class: 'record-item__side' },
      h('span', { class: 'faint', style: { fontSize: '11px' }, text: relativeTime(record.submittedAt) }),
      icon('chevron-right', 'icon icon--sm'),
    ),
  );
}

/* ------------------------------ 概览 ------------------------------ */

function ring(percent) {
  const value = Math.max(0, Math.min(100, Math.round(percent || 0)));
  const c = 2 * Math.PI * 48;
  const offset = c * (1 - value / 100);
  return h('div', {
    class: 'ring',
    html: `
      <svg viewBox="0 0 116 116" aria-hidden="true">
        <defs>
          <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#8bf0d2"/><stop offset="1" stop-color="#7cc8ff"/>
          </linearGradient>
        </defs>
        <circle cx="58" cy="58" r="48" fill="none" stroke="rgba(255,255,255,.09)" stroke-width="9"/>
        <circle cx="58" cy="58" r="48" fill="none" stroke="url(#ringGrad)" stroke-width="9"
          stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"
          style="transition: stroke-dashoffset 900ms cubic-bezier(.22,1,.36,1)"/>
      </svg>
      <div class="ring__value">
        <div class="ring__num">${value}<span style="font-size:14px">%</span></div>
        <div class="ring__label">本周完成率</div>
      </div>`,
  });
}

function heatmap(days) {
  return h('div', { class: 'heatmap' },
    days.map((d) => {
      const level = d.count >= 2 ? 3 : d.count === 1 ? 2 : 0;
      return h('div', {
        class: `heat-cell${d.date === days[days.length - 1].date ? ' is-today' : ''}`,
        dataset: { level: String(level), redo: d.redo ? '1' : '0' },
        attrs: { title: `${d.date} · ${d.count} 次值日${d.redo ? ' · 需整改' : ''}` },
        text: d.date.slice(8),
      });
    }),
  );
}

export async function renderOverview(roomId) {
  const { room, members, isAdmin, labels } = await fetchRoom(roomId);
  const stats = await api(`/rooms/${roomId}/stats`);
  const space = spaceOf(room);
  const pending = stats.counts.pending;

  const hero = h('section', { class: 'glass room-hero glass--spot rise' },
    h('div', { class: 'room-hero__bg' }),
    h('div', { class: 'room-hero__grid' },
      h('div', {},
        h('div', { class: 'room-hero__eyebrow' },
          icon('sparkle', 'icon icon--sm'),
          h('span', { text: '数智值日 · 实时存证' }),
        ),
        h('h1', { class: 'room-hero__title', text: room.name }),
        h('div', { class: 'room-hero__meta' },
          h('span', { class: 'badge' }, icon('grid', 'icon icon--sm'), room.college),
          h('span', { class: 'badge' }, icon(space.icon, 'icon icon--sm'), `${space.unit} ${room.roomNo}`),
          h('span', { class: 'badge' }, icon('users', 'icon icon--sm'), `${room.memberCount} 位成员`),
          h('span', { class: 'badge badge--violet' }, isAdmin ? labels.admin : labels.member),
        ),
        h('div', { class: 'room-hero__code' },
          h('span', { text: '邀请码' }),
          h('b', { text: room.inviteCode }),
          h('button', {
            class: 'btn btn--ghost btn--xs',
            style: { marginLeft: '4px' },
            attrs: { 'aria-label': '复制邀请码' },
            on: {
              click: async (event) => {
                event.stopPropagation();
                const ok = await copyText(room.inviteCode);
                toast(ok ? '邀请码已复制，发给室友吧' : `邀请码：${room.inviteCode}`, ok ? 'success' : 'info');
              },
            },
          }, icon('copy', 'icon icon--sm'), '复制'),
        ),
      ),
      ring(stats.completion),
    ),
  );

  const statCards = h('div', { class: 'stat-grid' },
    [
      { label: '本周提交', icon: 'calendar', value: stats.counts.week, unit: '次', foot: `覆盖 ${stats.weekCovered ?? 0} / 7 天` },
      { label: '待复核', icon: 'clock', value: pending, unit: '条', foot: isAdmin ? '等待你确认' : '等待主理人确认' },
      { label: '连续值日', icon: 'sparkle', value: stats.streak, unit: '天', foot: '不含需整改记录' },
      { label: '累计存证', icon: 'shield', value: stats.counts.total, unit: '份', foot: `平均 ${stats.avgPhotos} 张照片` },
    ].map((item, i) => h('div', { class: 'glass stat-card glass--spot rise', style: { animationDelay: `${80 + i * 50}ms` } },
      h('div', { class: 'stat-card__label' }, icon(item.icon, 'icon icon--sm'), item.label),
      h('div', { class: 'stat-card__value' }, String(item.value), h('small', { text: item.unit })),
      h('div', { class: 'stat-card__foot', text: item.foot }),
    )),
  );

  const recentPanel = h('section', { class: 'glass panel glass--soft' },
    h('div', { class: 'panel__head' },
      h('div', {},
        h('h3', { class: 'panel__title', text: '最近值日' }),
        h('p', { class: 'panel__hint', style: { marginTop: '3px' }, text: '所有提交均由服务器加盖时间戳' }),
      ),
      h('a', { class: 'link', href: `#/r/${room.id}/records` }, '全部记录'),
    ),
    stats.recent.length
      ? h('div', { class: 'record-list' }, stats.recent.map(recordItem))
      : h('div', { class: 'empty', style: { padding: '32px 12px' } },
          h('div', { class: 'empty__art' }, icon('pen', 'icon icon--lg')),
          h('div', { class: 'empty__title', text: '还没有值日记录' }),
          h('div', { class: 'empty__desc', text: '完成打扫后，点「记一笔」上传签名与照片，完成第一次存证。' }),
          h('a', { class: 'btn btn--primary btn--sm', href: `#/r/${room.id}/new` }, icon('plus', 'icon icon--sm'), '记一笔'),
        ),
  );

  const heatPanel = h('section', { class: 'glass panel glass--soft' },
    h('div', { class: 'panel__head' },
      h('h3', { class: 'panel__title', text: '近 28 天值日热力' }),
      h('span', { class: 'panel__hint', text: '颜色越深，当日提交越多' }),
    ),
    heatmap(stats.days),
    h('div', { class: 'heat-legend' },
      h('span', { text: '少' }),
      h('i', { style: { background: 'rgba(255,255,255,.06)' } }),
      h('i', { style: { background: 'rgba(139,240,210,.34)' } }),
      h('i', { style: { background: 'linear-gradient(140deg,#a9ffe2,#8bf0d2)' } }),
      h('span', { text: '多' }),
      h('span', { style: { marginLeft: '10px', color: 'var(--danger)' }, text: '红色 = 需整改' }),
    ),
  );

  const keeperPanel = h('section', { class: 'glass panel glass--soft' },
    h('div', { class: 'panel__head' },
      h('h3', { class: 'panel__title', text: '值日之星' }),
      h('span', { class: 'panel__hint', text: '按参与次数' }),
    ),
    stats.topKeepers.length
      ? h('div', { class: 'col', style: { gap: '10px' } }, stats.topKeepers.map((k, i) =>
          h('div', { class: 'row', style: { gap: '12px' } },
            h('span', {
              class: 'num',
              style: { width: '22px', fontSize: '12px', color: i === 0 ? 'var(--accent)' : 'var(--faint)' },
              text: String(i + 1).padStart(2, '0'),
            }),
            h('span', { class: 'avatar avatar--sm', style: avatarStyle(k.name), text: initials(k.name) }),
            h('div', { class: 'grow' },
              h('div', { style: { fontSize: '13px' }, text: k.name }),
              h('div', { class: 'faint', style: { fontSize: '10.5px' }, text: `${k.count} 次参与` }),
            ),
            icon('sparkle', 'icon icon--sm'),
          )))
      : h('p', { class: 'faint', style: { fontSize: '12px', padding: '8px 0' }, text: '完成第一次值日提交后，这里会出现参与排行。' }),
  );

  return roomLayout({
    room,
    active: 'overview',
    content: [
      hero,
      pending > 0 && isAdmin
        ? h('div', { class: 'form-tip', style: { background: 'rgba(255,199,107,.09)', boxShadow: 'inset 0 0 0 1px rgba(255,199,107,.22)', color: 'var(--warn)' } },
            icon('clock', 'icon icon--sm'),
            h('span', { class: 'grow', text: `有 ${pending} 条记录等待复核，及时确认可以保证存证闭环。` }),
            h('a', { class: 'btn btn--xs btn--glass', href: `#/r/${room.id}/records?status=pending` }, '去复核'),
          )
        : null,
      statCards,
      h('div', { class: 'grid-main-side' }, recentPanel, h('div', { class: 'col', style: { gap: '18px' } }, heatPanel, keeperPanel)),
    ],
  });
}

/* ------------------------------ 记录列表 ------------------------------ */

export async function renderRecords(roomId, query) {
  const { room, isAdmin, labels } = await fetchRoom(roomId);
  const initialStatus = query?.get('status') || '';
  let status = initialStatus;
  let items = [];
  let nextBefore = null;
  let loading = false;

  const listEl = h('div', { class: 'record-list' }, h('div', { class: 'skeleton', style: { height: '88px' } }));
  const moreWrap = h('div', { style: { marginTop: '14px', textAlign: 'center' } });

  async function load({ append = false } = {}) {
    if (loading) return;
    loading = true;
    try {
      const qs = new URLSearchParams({ limit: '20' });
      if (status) qs.set('status', status);
      if (append && nextBefore) qs.set('before', nextBefore);
      const data = await api(`/rooms/${roomId}/records?${qs}`);
      items = append ? [...items, ...data.items] : data.items;
      nextBefore = data.nextBefore;
      renderList();
    } catch (err) {
      toastError(err);
    } finally {
      loading = false;
    }
  }

  function renderList() {
    if (!items.length) {
      listEl.replaceChildren(h('div', { class: 'glass panel' },
        h('div', { class: 'empty' },
          h('div', { class: 'empty__art' }, icon('calendar', 'icon icon--lg')),
          h('div', { class: 'empty__title', text: status ? '没有符合条件的记录' : '还没有值日记录' }),
          h('div', { class: 'empty__desc', text: status ? '换个筛选条件看看。' : '完成打扫后记一笔，签名、照片与时间戳会自动归档。' }),
          status ? null : h('a', { class: 'btn btn--primary btn--sm', href: `#/r/${roomId}/new` }, icon('plus', 'icon icon--sm'), '记一笔'),
        ),
      ));
    } else {
      listEl.replaceChildren(...items.map((r, i) =>
        h('div', { class: 'rise', style: { animationDelay: `${i * 25}ms` } }, recordItem(r))));
    }
    moreWrap.replaceChildren(nextBefore
      ? h('button', { class: 'btn btn--glass btn--sm', on: { click: () => load({ append: true }) } }, '加载更多')
      : items.length ? h('span', { class: 'faint', style: { fontSize: '11.5px' }, text: '— 已经到底了 —' }) : '');
  }

  const filters = [
    { key: '', label: '全部' },
    { key: 'pending', label: '待复核' },
    { key: 'approved', label: '已通过' },
    { key: 'redo', label: '需整改' },
  ];

  const filterBar = h('div', { class: 'filter-bar' },
    filters.map((f) => h('button', {
      class: `chip${status === f.key ? ' is-active' : ''}`,
      dataset: { key: f.key },
      on: {
        click: (event) => {
          status = f.key;
          [...filterBar.children].forEach((c) => c.classList.toggle('is-active', c.dataset.key === status));
          load();
        },
      },
    }, f.label)),
  );

  const view = roomLayout({
    room,
    active: 'records',
    content: [
      pageHead({
        title: '值日记录',
        subtitle: '按提交时间倒序 · 点击查看签名与照片存证',
        actions: h('a', { class: 'btn btn--primary btn--sm', href: `#/r/${roomId}/new` }, icon('plus', 'icon icon--sm'), '记一笔'),
      }),
      filterBar,
      listEl,
      moreWrap,
    ],
  });

  await load();
  return view;
}

/* ------------------------------ 成员 ------------------------------ */

export async function renderMembers(roomId) {
  const { room, members, isAdmin, labels } = await fetchRoom(roomId);

  const rows = members.map((m) => {
    const isOwner = m.user.id === room.ownerId;
    return h('div', { class: 'member-row' },
      h('span', { class: 'avatar', style: avatarStyle(m.user.name), text: initials(m.user.name) }),
      h('div', { class: 'grow', style: { minWidth: 0 } },
        h('div', { class: 'member-row__name' },
          h('span', { text: m.user.name || '未完善资料' }),
          isOwner ? h('span', { class: 'badge badge--accent', style: { height: '20px', fontSize: '10px' }, text: labels.admin }) : null,
          !isOwner && m.role === 'admin' ? h('span', { class: 'badge badge--violet', style: { height: '20px', fontSize: '10px' }, text: labels.admin }) : null,
          m.user.id === state.user?.id ? h('span', { class: 'faint', style: { fontSize: '10.5px' }, text: '（我）' }) : null,
        ),
        h('div', { class: 'member-row__meta', text: `${m.user.studentNo || '学号未填'} · ${m.user.college || '学院未填'}` }),
        h('div', { class: 'member-row__meta', text: `手机 ${m.user.phone} · 加入于 ${fmtDateTime(m.joinedAt).slice(0, 10)}` }),
      ),
      isAdmin && !isOwner
        ? h('button', {
            class: 'icon-btn',
            attrs: { 'aria-label': `移除 ${m.user.name}` },
            on: {
              click: async () => {
                const ok = await confirmDialog({
                  title: '移除成员',
                  message: `确定将「${m.user.name}」移出房间吗？其已提交的历史记录会保留。`,
                  confirmText: '移除',
                  danger: true,
                });
                if (!ok) return;
                try {
                  await api(`/rooms/${roomId}/members/${m.membershipId}`, { method: 'DELETE' });
                  toast('成员已移除', 'success');
                  await refreshMe();
                  navigate(`/r/${roomId}/members`, { replace: true });
                } catch (err) { toastError(err); }
              },
            },
          }, icon('trash', 'icon icon--sm'))
        : null,
    );
  });

  const expiryText = (iso) => {
    if (!iso) return '长期有效';
    return new Date(iso).getTime() < Date.now()
      ? `已过期（${fmtDateTime(iso)}）`
      : `有效期至 ${fmtDateTime(iso)}`;
  };

  const invitePanel = h('section', { class: 'glass panel glass--soft' },
    h('div', { class: 'row', style: { justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px' } },
      h('div', {},
        h('div', { class: 'eyebrow', text: 'INVITE CODE' }),
        h('div', { class: 'num', style: { fontSize: '32px', letterSpacing: '0.26em', color: 'var(--accent)', marginTop: '8px' }, text: room.inviteCode }),
        h('p', { class: 'faint', style: { fontSize: '11.5px', marginTop: '8px' }, text: '室友用手机号登录后输入此码即可加入本房间' }),
        h('p', {
          style: { fontSize: '11.5px', marginTop: '6px', color: room.inviteExpired ? 'var(--danger)' : 'var(--muted)' },
          text: expiryText(room.inviteExpiresAt),
        }),
      ),
      h('div', { class: 'row', style: { gap: '8px' } },
        h('button', {
          class: 'btn btn--glass btn--sm',
          on: { click: async () => toast((await copyText(room.inviteCode)) ? '邀请码已复制' : '复制失败', 'info') },
        }, icon('copy', 'icon icon--sm'), '复制'),
        isAdmin ? h('button', {
          class: 'btn btn--glass btn--sm',
          on: {
            click: async () => {
              const ok = await confirmDialog({ title: '重置邀请码', message: '重置后旧邀请码立即失效，已加入的成员不受影响。', confirmText: '重置' });
              if (!ok) return;
              try {
                const data = await api(`/rooms/${roomId}/invite`, { method: 'POST', body: { duration: 7 } });
                toast(`新邀请码 ${data.room.inviteCode}`, 'success');
                navigate(`/r/${roomId}/members`, { replace: true });
              } catch (err) { toastError(err); }
            },
          },
        }, icon('refresh', 'icon icon--sm'), '重置 · 7 天') : null,
      ),
    ),
  );

  return roomLayout({
    room,
    active: 'members',
    content: [
      pageHead({
        title: '房间成员',
        subtitle: `${room.memberCount} 位成员 · 角色称谓可在房间设置中自定义`,
      }),
      invitePanel,
      h('section', { class: 'glass panel glass--soft' },
        h('div', { class: 'panel__head' },
          h('h3', { class: 'panel__title', text: '成员列表' }),
          isAdmin ? h('span', { class: 'panel__hint', text: `你是本房间的${labels.admin}` }) : null,
        ),
        h('div', { class: 'member-list' }, rows),
      ),
    ],
  });
}

/* ------------------------------ 设置 ------------------------------ */

export async function renderSettings(roomId) {
  const { room, isAdmin, labels } = await fetchRoom(roomId);
  if (!isAdmin) {
    return roomLayout({
      room,
      active: 'settings',
      content: h('div', { class: 'glass panel' },
        h('div', { class: 'empty' },
          h('div', { class: 'empty__art' }, icon('lock', 'icon icon--lg')),
          h('div', { class: 'empty__title', text: `仅${labels.admin}可访问` }),
          h('div', { class: 'empty__desc', text: '房间名称、学院信息与角色称谓由房间创建者管理。' }),
          h('a', { class: 'btn btn--glass btn--sm', href: `#/r/${room.id}` }, '返回概览'),
        ),
      ),
    });
  }

  const nameInput = h('input', { class: 'input', value: room.name, maxlength: 40 });
  const noInput = h('input', { class: 'input', value: room.roomNo, maxlength: 20 });
  const collegeInput = h('input', { class: 'input', value: room.college, maxlength: 40 });
  const adminLabel = h('input', { class: 'input', value: labels.admin, maxlength: 8 });
  const memberLabel = h('input', { class: 'input', value: labels.member, maxlength: 8 });

  let spaceType = room.spaceType || 'dorm';
  const spaceRow = spaceChips(spaceType, (key) => { spaceType = key; });

  const preview = h('div', { class: 'row', style: { gap: '8px', marginTop: '10px' } },
    h('span', { class: 'badge badge--violet', text: labels.admin }),
    h('span', { class: 'faint', style: { fontSize: '11px' }, text: '管理 · 复核 · 设置' }),
    h('span', { class: 'badge', text: labels.member }),
    h('span', { class: 'faint', style: { fontSize: '11px' }, text: '提交 · 查看' }),
  );

  const updatePreview = () => {
    preview.replaceChildren(
      h('span', { class: 'badge badge--violet', text: adminLabel.value.trim() || '主理人' }),
      h('span', { class: 'faint', style: { fontSize: '11px' }, text: '管理 · 复核 · 设置' }),
      h('span', { class: 'badge', text: memberLabel.value.trim() || '值日官' }),
      h('span', { class: 'faint', style: { fontSize: '11px' }, text: '提交 · 查看' }),
    );
  };
  adminLabel.addEventListener('input', updatePreview);
  memberLabel.addEventListener('input', updatePreview);

  const submit = h('button', { class: 'btn btn--primary', type: 'submit' }, icon('check', 'icon icon--sm'), '保存设置');

  const form = h('form', {
    class: 'col',
    style: { gap: '16px' },
    on: {
      submit: async (event) => {
        event.preventDefault();
        submit.disabled = true;
        submit.replaceChildren(icon('refresh', 'icon icon--sm spin'), '保存中…');
        try {
          await api(`/rooms/${roomId}`, {
            method: 'PATCH',
            body: {
              name: nameInput.value.trim(),
              roomNo: noInput.value.trim(),
              college: collegeInput.value.trim(),
              spaceType,
              roleLabels: {
                admin: adminLabel.value.trim() || '主理人',
                member: memberLabel.value.trim() || '值日官',
              },
            },
          });
          await refreshMe();
          toast('设置已保存', 'success');
          navigate(`/r/${roomId}/settings`, { replace: true });
        } catch (err) {
          toastError(err);
          submit.disabled = false;
          submit.replaceChildren(icon('check', 'icon icon--sm'), '保存设置');
        }
      },
    },
  },
    h('div', { class: 'grid-2' },
      h('div', { class: 'field' }, h('label', { class: 'label' }, '房间名称'), h('div', { class: 'input-wrap' }, h('span', { class: 'input-wrap__icon' }, icon('home', 'icon icon--sm')), nameInput)),
      h('div', { class: 'field' }, h('label', { class: 'label' }, '房间号 / 场所编号'), h('div', { class: 'input-wrap' }, h('span', { class: 'input-wrap__icon' }, icon('grid', 'icon icon--sm')), noInput)),
    ),
    h('div', { class: 'field' }, h('label', { class: 'label' }, '学院名称'), h('div', { class: 'input-wrap' }, h('span', { class: 'input-wrap__icon' }, icon('grid', 'icon icon--sm')), collegeInput)),
    h('div', { class: 'field' },
      h('label', { class: 'label' }, '场所类型', h('span', { class: 'label__tip', text: '影响表单字段称谓' })),
      spaceRow,
    ),
    h('div', { class: 'field' },
      h('label', { class: 'label' }, '角色称谓', h('span', { class: 'label__tip', text: '可以把「管理者 / 被管理者」改成任意称呼' })),
      h('div', { class: 'grid-2' },
        h('div', {}, h('div', { class: 'faint', style: { fontSize: '11px', marginBottom: '6px' }, text: '管理者称谓（主理人）' }), h('div', { class: 'input-wrap' }, adminLabel)),
        h('div', {}, h('div', { class: 'faint', style: { fontSize: '11px', marginBottom: '6px' }, text: '成员称谓（值日官）' }), h('div', { class: 'input-wrap' }, memberLabel)),
      ),
      preview,
    ),
    h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '4px' } }, submit),
  );

  let selectedDays = 7;
  const durationOptions = [[1, '1 天'], [7, '7 天'], [30, '30 天'], [0, '永久']];
  const durationRow = h('div', { class: 'row wrap', style: { gap: '8px' } });
  durationOptions.forEach(([days, label]) => {
    const btn = h('button', {
      class: `chip${days === selectedDays ? ' is-active' : ''}`,
      type: 'button',
      on: {
        click: () => {
          selectedDays = days;
          [...durationRow.children].forEach((c) => c.classList.remove('is-active'));
          btn.classList.add('is-active');
        },
      },
    }, label);
    durationRow.append(btn);
  });

  const saveExpiry = async () => {
    try {
      await api(`/rooms/${roomId}/invite`, { method: 'PATCH', body: { duration: selectedDays } });
      toast(selectedDays === 0 ? '已设置为长期有效' : `有效期已设为 ${selectedDays} 天`, 'success');
      navigate(`/r/${roomId}/settings`, { replace: true });
    } catch (err) { toastError(err); }
  };

  const rotateInvite = async () => {
    const ok = await confirmDialog({
      title: '生成新邀请码',
      message: `旧邀请码将立即失效，新码有效期 ${selectedDays === 0 ? '长期' : `${selectedDays} 天`}。已加入的成员不受影响。`,
      confirmText: '生成',
    });
    if (!ok) return;
    try {
      const data = await api(`/rooms/${roomId}/invite`, { method: 'POST', body: { duration: selectedDays } });
      toast(`新邀请码 ${data.room.inviteCode}`, 'success', 3200);
      navigate(`/r/${roomId}/settings`, { replace: true });
    } catch (err) { toastError(err); }
  };

  const invitePanel = h('section', { class: 'glass panel glass--soft' },
    h('div', { class: 'panel__head' },
      h('h3', { class: 'panel__title', text: '邀请码与有效期' }),
      h('span', { class: 'panel__hint', text: expiryText(room.inviteExpiresAt) }),
    ),
    h('div', { class: 'row', style: { justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' } },
      h('div', {},
        h('div', { class: 'num', style: { fontSize: '26px', letterSpacing: '0.22em', color: 'var(--accent)' }, text: room.inviteCode }),
        h('div', { class: 'faint', style: { fontSize: '11px', marginTop: '4px' }, text: '成员输入此码加入房间' }),
      ),
      h('div', { class: 'row', style: { gap: '8px' } },
        h('button', { class: 'btn btn--glass btn--sm', on: { click: async () => toast((await copyText(room.inviteCode)) ? '已复制' : '复制失败', 'info') } }, icon('copy', 'icon icon--sm'), '复制'),
      ),
    ),
    h('div', { class: 'divider', style: { margin: '16px 0' } }),
    h('div', { class: 'field' },
      h('label', { class: 'label' }, '邀请码有效期', h('span', { class: 'label__tip', text: '从当前时间重新计算' })),
      durationRow,
      h('p', { class: 'faint', style: { fontSize: '11px', lineHeight: '1.7' }, text: '到期后邀请码不可再用于加入；已加入的成员与历史记录不受影响。' }),
    ),
    h('div', { class: 'row', style: { gap: '10px', flexWrap: 'wrap', marginTop: '14px' } },
      h('button', { class: 'btn btn--glass btn--sm', on: { click: saveExpiry } }, icon('clock', 'icon icon--sm'), '保存有效期'),
      h('button', { class: 'btn btn--primary btn--sm', on: { click: rotateInvite } }, icon('refresh', 'icon icon--sm'), '生成新邀请码'),
    ),
  );

  return roomLayout({
    room,
    active: 'settings',
    content: [
      pageHead({ title: '房间设置', subtitle: `当前身份：${labels.admin}` }),
      h('section', { class: 'glass panel' }, form),
      invitePanel,
      h('div', { class: 'glass panel glass--soft' },
        h('div', { class: 'row', style: { gap: '12px' } },
          h('span', { class: 'empty__art', style: { width: '46px', height: '46px', borderRadius: '16px' } }, icon('shield', 'icon icon--sm')),
          h('div', {},
            h('div', { style: { fontSize: '13.5px', fontWeight: '600' }, text: '数据范围说明' }),
            h('p', { class: 'faint', style: { fontSize: '11.5px', lineHeight: '1.7', marginTop: '4px' }, text: '房间内的签名、照片与联系方式仅本房间成员可见；主理人可复核、要求整改，并可移除成员（历史记录保留）。' }),
          ),
        ),
      ),
    ],
  });
}
