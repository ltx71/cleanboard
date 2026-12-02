/**
 * 净界 CleanBoard · 名单核对
 * 导入学院名单（xlsx / csv），核对成员姓名与学号，筛查填写错误
 */
import {
  h, icon, api, state, navigate, toast, toastError, openModal, confirmDialog,
  fmtDateTime, initials, avatarStyle,
} from '../core.js';
import { roomLayout, pageHead } from '../layout.js';

const STATUS = {
  ok: { label: '核对通过', cls: 'badge--ok' },
  name_mismatch: { label: '姓名不符', cls: 'badge--danger' },
  not_in_roster: { label: '学号不在名单', cls: 'badge--warn' },
  no_student_no: { label: '未填学号', cls: '' },
};

function downloadTemplate() {
  const csv = '\uFEFF姓名,学号,学院\n张三,2022010101,数学与人工智能学院\n李四,2022010102,数学与人工智能学院\n';
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = '净界-名单模板.csv';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function guidance() {
  return h('section', { class: 'glass panel glass--soft' },
    h('div', { class: 'panel__head' },
      h('h3', { class: 'panel__title', text: '核对规则' }),
      h('span', { class: 'panel__hint', text: '只做提醒，不阻断提交' }),
    ),
    h('div', { class: 'col', style: { gap: '10px', fontSize: '12.5px', lineHeight: '1.75', color: 'var(--muted)' } },
      h('div', { class: 'row', style: { alignItems: 'flex-start', gap: '10px' } },
        h('span', { class: 'badge badge--ok', text: '学号 + 姓名' }),
        h('span', { text: '以学号为主键匹配名单；姓名完全一致记为通过。' })),
      h('div', { class: 'row', style: { alignItems: 'flex-start', gap: '10px' } },
        h('span', { class: 'badge badge--danger', text: '姓名不符' }),
        h('span', { text: '学号在名单中，但成员资料里的姓名与名单不同，可能是录入笔误或借用学号。' })),
      h('div', { class: 'row', style: { alignItems: 'flex-start', gap: '10px' } },
        h('span', { class: 'badge badge--warn', text: '不在名单' }),
        h('span', { text: '学号未出现在导入名单中，需确认是否漏报或填错学号。' })),
      h('div', { class: 'row', style: { alignItems: 'flex-start', gap: '10px' } },
        h('span', { class: 'badge', text: '名单外签名' }),
        h('span', { text: '值日记录中的签名姓名不在名单内（检查人员可能是辅导员或宿管），仅作提示。' })),
    ),
  );
}

function readAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('读取文件失败'));
    reader.readAsDataURL(file);
  });
}

export async function renderRoster(roomId) {
  const data = await api(`/rooms/${roomId}`);
  const { room, isAdmin, labels } = data;
  room.roleLabel = isAdmin ? labels.admin : labels.member;
  state.currentRoom = room;

  if (!isAdmin) {
    return roomLayout({
      room,
      active: 'roster',
      content: h('div', { class: 'glass panel' },
        h('div', { class: 'empty' },
          h('div', { class: 'empty__art' }, icon('lock', 'icon icon--lg')),
          h('div', { class: 'empty__title', text: `仅${labels.admin}可使用名单核对` }),
          h('div', { class: 'empty__desc', text: '名单仅用于房间内部的姓名学号校验，不会展示给普通成员。' }),
          h('a', { class: 'btn btn--glass btn--sm', href: `#/r/${room.id}` }, '返回概览'),
        ),
      ),
    });
  }

  let report = null;
  try {
    report = await api(`/rooms/${roomId}/roster`);
  } catch (err) {
    if (err.status !== 404) throw err;
  }

  const fileInput = h('input', {
    type: 'file',
    accept: '.xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv',
    style: { display: 'none' },
  });

  let uploading = false;

  async function uploadFile(file) {
    if (!file || uploading) return;
    if (!/\.(xlsx|csv|xls|et)$/i.test(file.name)) {
      toast('请选择 .xlsx 或 .csv 格式的名单文件', 'warn', 3200);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast('文件不能超过 5MB', 'warn');
      return;
    }
    uploading = true;
    toast('正在解析名单…', 'info', 2000);
    try {
      const base64 = await readAsBase64(file);
      const result = await api(`/rooms/${roomId}/roster`, {
        method: 'POST',
        body: { filename: file.name, data: base64 },
      });
      toast(`已导入 ${result.roster.count} 人，核对完成`, 'success', 3200);
      navigate(`/r/${roomId}/roster`, { replace: true });
    } catch (err) {
      toastError(err);
    } finally {
      uploading = false;
    }
  }

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file) uploadFile(file);
    fileInput.value = '';
  });

  const zone = h('div', {
    class: 'upload-zone',
    on: {
      click: () => fileInput.click(),
      dragover: (e) => { e.preventDefault(); zone.classList.add('is-drag'); },
      dragleave: () => zone.classList.remove('is-drag'),
      drop: (e) => {
        e.preventDefault();
        zone.classList.remove('is-drag');
        uploadFile(e.dataTransfer?.files?.[0]);
      },
    },
    attrs: { role: 'button', tabindex: '0' },
  },
    h('span', { class: 'empty__art' }, icon('upload', 'icon icon--lg')),
    h('div', { class: 'empty__title', text: report ? '更换名单文件' : '导入学院名单' }),
    h('div', { class: 'empty__desc', text: '支持 WPS / Excel 导出的 .xlsx 与 .csv；表格需包含「姓名」「学号」两列表头，可包含学院等其它列。' }),
    h('div', { class: 'row', style: { justifyContent: 'center', gap: '10px', marginTop: '4px' } },
      h('button', { class: 'btn btn--primary btn--sm', on: { click: (e) => { e.stopPropagation(); fileInput.click(); } } },
        icon('image', 'icon icon--sm'), '选择文件'),
      h('button', {
        class: 'btn btn--glass btn--sm',
        on: { click: (e) => { e.stopPropagation(); downloadTemplate(); } },
      }, icon('download', 'icon icon--sm'), '下载模板'),
    ),
    h('div', { class: 'faint', style: { fontSize: '10.5px', marginTop: '6px' }, text: '支持拖拽文件到此处 · 单文件 ≤ 5MB' }),
  );

  const summaryCards = report
    ? h('div', { class: 'stat-grid' },
        [
          { label: '核对通过', value: report.summary.ok, cls: 'badge--ok', icon: 'check' },
          { label: '姓名不符', value: report.summary.nameMismatch, cls: 'badge--danger', icon: 'alert' },
          { label: '学号不在名单', value: report.summary.notInRoster, cls: 'badge--warn', icon: 'info' },
          { label: '未填学号', value: report.summary.noStudentNo, cls: '', icon: 'user' },
        ].map((item, i) => h('div', { class: 'glass stat-card rise', style: { animationDelay: `${i * 45}ms` } },
          h('div', { class: 'stat-card__label' }, icon(item.icon, 'icon icon--sm'), item.label),
          h('div', { class: 'stat-card__value' }, String(item.value), h('small', { text: '人' })),
          h('div', { class: 'stat-card__foot', text: item.value === 0 ? '暂无此类问题' : '需要主理人确认' }),
        )),
      )
    : null;

  const rosterMeta = report
    ? h('section', { class: 'glass panel' },
        h('div', { class: 'row', style: { justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' } },
          h('div', {},
            h('div', { class: 'eyebrow', text: 'ROSTER FILE' }),
            h('div', { style: { fontSize: '17px', fontWeight: '650', marginTop: '8px' }, text: report.roster.filename }),
            h('div', { class: 'faint', style: { fontSize: '11.5px', marginTop: '5px' }, text: `${report.roster.count} 条记录 · ${report.roster.uploadedByName || '主理人'} 上传于 ${fmtDateTime(report.roster.uploadedAt)}` }),
            report.roster.duplicates.length
              ? h('div', { class: 'badge badge--warn', style: { marginTop: '10px' }, text: `发现 ${report.roster.duplicates.length} 组重复学号+姓名，已自动去重` })
              : null,
          ),
          h('div', { class: 'row', style: { gap: '8px' } },
            h('button', { class: 'btn btn--glass btn--sm', on: { click: () => fileInput.click() } }, icon('refresh', 'icon icon--sm'), '更换名单'),
            h('button', {
              class: 'btn btn--danger btn--sm',
              on: {
                click: async () => {
                  const ok = await confirmDialog({ title: '删除名单', message: '删除后需要重新导入才能继续核对，成员资料不受影响。', confirmText: '删除', danger: true });
                  if (!ok) return;
                  try {
                    await api(`/rooms/${roomId}/roster`, { method: 'DELETE' });
                    toast('名单已删除', 'success');
                    navigate(`/r/${roomId}/roster`, { replace: true });
                  } catch (err) { toastError(err); }
                },
              },
            }, icon('trash', 'icon icon--sm'), '删除'),
          ),
        ),
      )
    : null;

  const memberRows = report
    ? h('div', { class: 'member-list' }, report.members.map((m) => {
        const meta = STATUS[m.status] || STATUS.ok;
        return h('div', { class: 'member-row', style: { alignItems: 'flex-start' } },
          h('span', { class: 'avatar', style: avatarStyle(m.name), text: initials(m.name) }),
          h('div', { class: 'grow', style: { minWidth: 0 } },
            h('div', { class: 'member-row__name' },
              h('span', { text: m.name || '未填写姓名' }),
              h('span', { class: `badge ${meta.cls}`, style: { height: '21px', fontSize: '10px' }, text: meta.label }),
              h('span', { class: 'role-label-chip', text: m.roleLabel }),
            ),
            h('div', { class: 'member-row__meta', text: `学号 ${m.studentNo || '—'} · ${m.phone}` }),
            m.status === 'name_mismatch'
              ? h('div', { class: 'review-comment', style: { marginTop: '6px', color: 'var(--danger)' }, text: `名单中的姓名为「${m.rosterName}」，请在「我的 → 编辑资料」中更正。` })
              : null,
          ),
        );
      }))
    : null;

  const unknownPanel = report && report.unknownNames.length
    ? h('section', { class: 'glass panel' },
        h('div', { class: 'panel__head' },
          h('h3', { class: 'panel__title', text: '名单外的签名姓名' }),
          h('span', { class: 'panel__hint', text: '仅提示，不阻断' }),
        ),
        h('div', { class: 'row wrap', style: { gap: '8px' } },
          report.unknownNames.map((u) =>
            h('span', { class: 'badge badge--warn' }, `${u.name} ×${u.count}`)),
        ),
        h('p', { class: 'faint', style: { fontSize: '11px', marginTop: '10px', lineHeight: '1.7' }, text: '检查人员可能是辅导员、宿管或学生干部，不一定在学生名单内，因此这里只做提示。' }),
      )
    : null;

  const content = [
    pageHead({
      title: '名单核对',
      subtitle: '导入学院/楼栋名单，自动比对成员姓名与学号',
      actions: h('button', { class: 'btn btn--glass btn--sm', on: { click: downloadTemplate } }, icon('download', 'icon icon--sm'), '名单模板'),
    }),
    summaryCards,
    rosterMeta,
    report
      ? h('section', { class: 'glass panel' },
          h('div', { class: 'panel__head' },
            h('h3', { class: 'panel__title', text: '成员核对结果' }),
            h('span', { class: 'panel__hint', text: `${report.summary.memberCount} 位成员` }),
          ),
          memberRows,
        )
      : h('section', { class: 'glass panel', style: { padding: '8px' } },
          h('div', { class: 'empty', style: { padding: '30px 20px' } },
            h('div', { class: 'empty__art' }, icon('list', 'icon icon--lg')),
            h('div', { class: 'empty__title', text: '还没有导入名单' }),
            h('div', { class: 'empty__desc', text: '把学院下发的 WPS / Excel 名单导入进来，系统会自动核对每位成员的姓名与学号，标出填写错误的人。' }),
            zone,
          ),
        ),
    report ? h('section', { class: 'glass panel', style: { padding: '8px' } }, zone) : null,
    unknownPanel,
    guidance(),
  ];

  return roomLayout({ room, active: 'roster', content });
}
