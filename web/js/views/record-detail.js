/**
 * 净界 CleanBoard · 值日存证详情
 */
import {
  h, icon, api, state, navigate, toast, toastError, statusBadge, fmtDateTime,
  dutyDateLabel, openModal, confirmDialog, relativeTime,
} from '../core.js';
import { roomLayout } from '../layout.js';
import { openLightbox } from '../photo.js';
import { spaceOf } from '../space.js';

function signatureCard({ role, name, phone, signature, signatureUrl }) {
  return h('div', { class: 'signature-card' },
    h('div', { class: 'row', style: { justifyContent: 'space-between' } },
      h('span', { class: 'signature-card__role', text: role }),
      phone ? h('span', { class: 'signature-card__phone', text: phone }) : null,
    ),
    h('div', { class: 'signature-card__name', text: name }),
    h('div', { class: 'signature-card__img' },
      (signatureUrl || signature)
        ? h('img', { src: signatureUrl || signature, alt: `${name} 的签名`, loading: 'lazy' })
        : h('span', { class: 'faint', style: { fontSize: '11px' }, text: '无签名' }),
    ),
  );
}

function reviewPanel({ record, isAdmin, room, reload }) {
  const review = record.review || { status: 'pending' };
  const meta = review.status !== 'pending'
    ? h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap', marginTop: '4px' } },
        h('span', { class: 'faint', style: { fontSize: '11.5px' }, text: `${review.byName || '主理人'} · ${fmtDateTime(review.at)}` }),
      )
    : null;

  const openReview = (status) => {
    const textarea = h('textarea', {
      class: 'textarea',
      maxlength: 200,
      placeholder: status === 'approved' ? '复核意见（选填），如「打扫到位」' : '请填写整改要求，便于值日人员改进',
    });
    const submit = h('button', { class: 'btn btn--primary' }, status === 'approved' ? '确认通过' : '发送整改要求');
    const modal = openModal({
      title: status === 'approved' ? '通过本次值日' : '要求整改',
      subtitle: `提交人 ${record.submitter?.name || '—'} · ${record.dutyDate} ${record.dutyTime}`,
      body: textarea,
      footer: [
        h('button', { class: 'btn btn--glass', on: { click: () => modal.close() } }, '取消'),
        submit,
      ],
    });
    submit.addEventListener('click', async () => {
      submit.disabled = true;
      submit.replaceChildren(icon('refresh', 'icon icon--sm spin'), '提交中…');
      try {
        await api(`/records/${record.id}/review`, {
          method: 'POST',
          body: { status, comment: textarea.value.trim() },
        });
        modal.close();
        toast(status === 'approved' ? '已通过复核' : '已通知整改', 'success');
        reload();
      } catch (err) {
        toastError(err);
        submit.disabled = false;
        submit.replaceChildren(status === 'approved' ? '确认通过' : '发送整改要求');
      }
    });
    textarea.focus();
  };

  if (isAdmin) {
    return h('section', { class: 'glass panel' },
      h('div', { class: 'panel__head' },
        h('h3', { class: 'panel__title', text: '复核工作台' }),
        statusBadge(review.status),
      ),
      review.status === 'pending'
        ? h('p', { class: 'review-comment', text: '确认签名、照片与现场情况后给出结论。通过后记录进入已归档状态；要求整改会通知提交人。' })
        : h('div', { class: 'col', style: { gap: '6px' } },
            h('p', { class: 'review-comment' }, h('b', { text: review.status === 'approved' ? '复核通过：' : '整改要求：' }), review.comment || '无附加意见'),
            meta,
          ),
      h('div', { class: 'review-bar', style: { marginTop: '14px' } },
        review.status !== 'approved'
          ? h('button', { class: 'btn btn--primary btn--sm', on: { click: () => openReview('approved') } }, icon('check', 'icon icon--sm'), '通过')
          : null,
        review.status !== 'redo'
          ? h('button', { class: 'btn btn--danger btn--sm', on: { click: () => openReview('redo') } }, icon('alert', 'icon icon--sm'), '要求整改')
          : null,
        h('button', {
          class: 'btn btn--ghost btn--sm',
          style: { marginLeft: 'auto' },
          on: {
            click: async () => {
              const ok = await confirmDialog({ title: '删除记录', message: '删除后签名与照片将一并移除，且不可恢复。', confirmText: '删除', danger: true });
              if (!ok) return;
              try {
                await api(`/records/${record.id}`, { method: 'DELETE' });
                toast('记录已删除', 'success');
                navigate(`/r/${room.id}/records`, { replace: true });
              } catch (err) { toastError(err); }
            },
          },
        }, icon('trash', 'icon icon--sm'), '删除记录'),
      ),
    );
  }

  return review.status === 'pending'
    ? h('div', { class: 'form-tip' },
        icon('clock', 'icon icon--sm'),
        h('span', { text: '已提交，等待房间主理人复核。复核结果会显示在这里。' }))
    : h('section', { class: 'glass panel' },
        h('div', { class: 'panel__head' },
          h('h3', { class: 'panel__title', text: '复核结果' }),
          statusBadge(review.status),
        ),
        h('p', { class: 'review-comment' }, h('b', { text: review.status === 'approved' ? '复核通过：' : '整改要求：' }), review.comment || '无附加意见'),
        meta,
        review.status === 'redo'
          ? h('a', { class: 'btn btn--primary btn--sm', style: { marginTop: '12px' }, href: `#/r/${room.id}/new` }, icon('pen', 'icon icon--sm'), '重新提交')
          : null,
      );
}

export async function renderRecordDetail(recordId) {
  const data = await api(`/records/${recordId}`);
  const { record, room, isAdmin } = data;
  const labels = room.roleLabels || { admin: '主理人', member: '值日官' };
  room.roleLabel = isAdmin ? labels.admin : labels.member;
  state.currentRoom = room;
  const space = spaceOf(room);

  const reload = () => navigate(`/records/${recordId}`, { replace: true });

  const photoGrid = h('div', { class: 'detail-photos' },
    record.photos.map((src, i) =>
      h('button', {
        class: 'detail-photo',
        type: 'button',
        attrs: { 'aria-label': `查看第 ${i + 1} 张照片` },
        on: { click: () => openLightbox(record.photos, i) },
      }, h('img', { src, alt: `打扫照片 ${i + 1}`, loading: 'lazy' })),
    ),
  );

  const signatures = h('div', { class: 'grid-3' },
    signatureCard({ role: space.leader, name: record.leader.name, signatureUrl: record.leader.signature }),
    ...record.keepers.map((k, i) => {
      const card = signatureCard({
        role: `值日人员 ${String(i + 1).padStart(2, '0')}`,
        name: k.name,
        phone: k.phone,
        signatureUrl: k.signature,
      });
      return card;
    }),
    signatureCard({ role: '检查人员', name: record.inspector.name, phone: record.inspector.phone, signatureUrl: record.inspector.signature }),
  );

  const hero = h('section', { class: 'glass detail-hero glass--spot rise' },
    h('div', {},
      h('div', { class: 'eyebrow' }, h('span', { style: { width: '18px', height: '1px', background: 'var(--accent)' } }), 'DUTY EVIDENCE'),
      h('div', { class: 'detail-hero__date', style: { marginTop: '12px' }, text: dutyDateLabel(record.dutyDate) }),
      h('div', { class: 'detail-hero__meta' },
        h('span', {}, icon('clock', 'icon icon--sm'), ' ', record.dutyTime, ' 值日'),
        h('span', {}, icon('home', 'icon icon--sm'), ' ', `${space.unit} ${room.roomNo}`),
        h('span', { class: 'badge badge--violet', text: room.roleLabel }),
      ),
      h('div', { class: 'stamp', style: { marginTop: '14px' } },
        icon('shield', 'icon icon--sm'),
        h('span', { text: '服务端时间戳' }),
        h('b', { text: fmtDateTime(record.submittedAt) }),
      ),
    ),
    h('div', { class: 'col', style: { alignItems: 'flex-end', gap: '10px' } },
      statusBadge(record.review?.status),
      record.submitter ? h('div', { class: 'faint', style: { fontSize: '11.5px' }, text: `提交人 ${record.submitter.name} · ${record.submitter.phone}` }) : null,
      h('a', { class: 'btn btn--glass btn--sm', href: `#/r/${room.id}/records` }, '全部记录'),
    ),
  );

  const view = roomLayout({
    room,
    active: 'records',
    content: [
      h('div', { class: 'row', style: { justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' } },
        h('a', { class: 'btn btn--ghost btn--sm', href: `#/r/${room.id}/records` }, icon('arrow-left', 'icon icon--sm'), '返回值日记录'),
        h('span', { class: 'faint', style: { fontSize: '11px' }, text: `记录编号 ${record.id}` }),
      ),
      hero,
      reviewPanel({ record: { ...record }, isAdmin, room, reload }),
      h('section', { class: 'glass panel' },
        h('div', { class: 'panel__head' },
          h('h3', { class: 'panel__title', text: '签名存证' }),
          h('span', { class: 'panel__hint', text: `${2 + record.keepers.length} 份手写签名` }),
        ),
        signatures,
      ),
      record.photos.length
        ? h('section', { class: 'glass panel' },
            h('div', { class: 'panel__head' },
              h('h3', { class: 'panel__title', text: '现场照片' }),
              h('span', { class: 'panel__hint', text: `${record.photos.length} 张 · 点击查看大图` }),
            ),
            photoGrid,
          )
        : null,
      record.note
        ? h('section', { class: 'glass panel' },
            h('h3', { class: 'panel__title', style: { marginBottom: '10px' }, text: '备注' }),
            h('p', { class: 'review-comment', style: { whiteSpace: 'pre-wrap' }, text: record.note }),
          )
        : null,
      h('p', { class: 'faint', style: { fontSize: '10.5px', textAlign: 'center', lineHeight: '1.7' } },
        '本页签名与照片仅本房间成员可见 · 时间戳由服务器生成 · 净界 CleanBoard © 2026 罗天祥'),
    ],
  });

  return view;
}
