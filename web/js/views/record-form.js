/**
 * 净界 CleanBoard · 新建值日记录
 */
import {
  h, icon, api, state, navigate, toast, toastError, todayKey, fmtDateTime,
  statusBadge,
} from '../core.js';
import { openSignaturePad } from '../signature.js';
import { pickImages, preparePhotos, dataUrlKB } from '../photo.js';
import { spaceOf } from '../space.js';

const PHONE_RE = /^1[3-9]\d{9}$/;

function nowTime() {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date());
}

function signSlot({ label, getSigner, getValue, setValue, compact = false }) {
  const el = h('button', {
    class: 'sign-slot',
    type: 'button',
    attrs: { 'aria-label': `${label}手写签名` },
  });

  const paint = () => {
    const value = getValue();
    el.classList.toggle('has-sign', !!value);
    el.replaceChildren();
    if (value) {
      el.append(
        h('img', { src: value, alt: `${label}签名` }),
        h('span', { class: 'sign-slot__tick' }, icon('check', 'icon icon--sm')),
      );
      el.title = '点击重新签名';
    } else {
      el.append(icon('pen', 'icon icon--sm'), h('span', { text: compact ? '签名' : '手写签名' }));
      el.title = '点击手写签名';
    }
  };

  el.addEventListener('click', async () => {
    const signer = (getSigner() || '').trim();
    const dataUrl = await openSignaturePad({
      title: `${label}手写签名`,
      subtitle: signer ? `${signer} · 请签写与证件一致的姓名` : '请签写与证件一致的姓名',
      name: signer,
    });
    if (dataUrl) {
      setValue(dataUrl);
      paint();
    }
  });

  paint();
  return { el, paint };
}

export async function renderRecordForm(roomId) {
  const { room, isAdmin, labels } = await api(`/rooms/${roomId}`).then((data) => {
    data.room.roleLabel = data.isAdmin ? data.labels.admin : data.labels.member;
    return data;
  });
  state.currentRoom = room;
  const space = spaceOf(room);

  const formState = {
    dutyDate: todayKey(),
    dutyTime: nowTime(),
    leaderName: state.user?.name || '',
    leaderSignature: '',
    keeperRows: [],
    inspectorName: '',
    inspectorPhone: '',
    inspectorSignature: '',
    photos: [],
    note: '',
  };

  /* ------------------------------ 基础信息 ------------------------------ */

  const dateInput = h('input', { class: 'input', type: 'date', value: formState.dutyDate, max: todayKey(), attrs: { 'aria-label': '值日日期' } });
  const timeInput = h('input', { class: 'input', type: 'time', value: formState.dutyTime, attrs: { 'aria-label': '值日时间' } });

  dateInput.addEventListener('change', () => { formState.dutyDate = dateInput.value; });
  timeInput.addEventListener('change', () => { formState.dutyTime = timeInput.value; });

  const roomTile = h('div', { class: 'info-tile', style: { gridColumn: 'span 1' } },
    h('div', { class: 'info-tile__k', text: `${space.unit} · 自动带入` }),
    h('div', { class: 'info-tile__v num', style: { fontSize: '18px' }, text: room.roomNo }),
    h('div', { class: 'faint', style: { fontSize: '11px', marginTop: '4px' }, text: room.name }),
  );

  /* ------------------------------ 寝室长 ------------------------------ */

  const leaderInput = h('input', { class: 'input', value: formState.leaderName, placeholder: `请输入${space.leader}姓名`, maxlength: 20 });
  leaderInput.addEventListener('input', () => { formState.leaderName = leaderInput.value; });
  const leaderSign = signSlot({
    label: space.leader,
    getSigner: () => formState.leaderName,
    getValue: () => formState.leaderSignature,
    setValue: (v) => { formState.leaderSignature = v; updateSummary(); },
  });

  /* ------------------------------ 值日人员 ------------------------------ */

  const keeperList = h('div', { class: 'col', style: { gap: '10px' } });

  function addKeeper(focus = true) {
    if (formState.keeperRows.length >= 10) { toast('最多添加 10 位值日人员', 'warn'); return; }
    const row = { name: '', phone: '', signature: '' };

    const nameInput = h('input', { class: 'input k-name', placeholder: '值日人员姓名', maxlength: 20 });
    const phoneInput = h('input', { class: 'input k-phone', placeholder: '联系电话（选填）', maxlength: 11, attrs: { inputmode: 'numeric' } });
    nameInput.addEventListener('input', () => { row.name = nameInput.value; });
    phoneInput.addEventListener('input', () => { row.phone = phoneInput.value; });

    const sig = signSlot({
      label: '值日人员',
      compact: true,
      getSigner: () => row.name,
      getValue: () => row.signature,
      setValue: (v) => { row.signature = v; updateSummary(); },
    });

    const rowEl = h('div', { class: 'keeper-row' },
      h('span', { class: 'keeper-row__idx', text: String(formState.keeperRows.length + 1).padStart(2, '0') }),
      nameInput,
      phoneInput,
      sig.el,
      h('button', {
        class: 'icon-btn',
        type: 'button',
        attrs: { 'aria-label': '删除该值日人员' },
        on: {
          click: () => {
            formState.keeperRows = formState.keeperRows.filter((item) => item !== row);
            rowEl.remove();
            renumber();
            updateSummary();
          },
        },
      }, icon('x', 'icon icon--sm')),
    );

    formState.keeperRows.push(row);
    keeperList.append(rowEl);
    renumber();
    updateSummary();
    if (focus) nameInput.focus();
  }

  function renumber() {
    [...keeperList.children].forEach((el, i) => {
      const idx = el.querySelector('.keeper-row__idx');
      if (idx) idx.textContent = String(i + 1).padStart(2, '0');
    });
  }

  /* ------------------------------ 检查人员 ------------------------------ */

  const inspectorInput = h('input', { class: 'input', placeholder: '检查人员姓名', maxlength: 20 });
  const inspectorPhone = h('input', { class: 'input', placeholder: '检查人员电话（选填）', maxlength: 11, attrs: { inputmode: 'numeric' } });
  inspectorInput.addEventListener('input', () => { formState.inspectorName = inspectorInput.value; });
  inspectorPhone.addEventListener('input', () => { formState.inspectorPhone = inspectorPhone.value; });
  const inspectorSign = signSlot({
    label: '检查人员',
    getSigner: () => formState.inspectorName,
    getValue: () => formState.inspectorSignature,
    setValue: (v) => { formState.inspectorSignature = v; updateSummary(); },
  });

  /* ------------------------------ 照片 ------------------------------ */

  const photoGrid = h('div', { class: 'photo-grid' });
  const photoCount = h('span', { class: 'label__tip', text: '0 / 9' });

  function renderPhotos() {
    photoGrid.replaceChildren();
    formState.photos.forEach((dataUrl, index) => {
      photoGrid.append(
        h('div', { class: 'photo-tile' },
          h('img', { src: dataUrl, alt: `打扫照片 ${index + 1}`, loading: 'lazy' }),
          h('span', { class: 'photo-tile__idx', text: `${index + 1} · ${dataUrlKB(dataUrl)}KB` }),
          h('button', {
            class: 'photo-tile__del',
            type: 'button',
            attrs: { 'aria-label': `删除第 ${index + 1} 张照片` },
            on: {
              click: () => {
                formState.photos.splice(index, 1);
                renderPhotos();
                updateSummary();
              },
            },
          }, icon('x', 'icon icon--sm')),
        ),
      );
    });

    if (formState.photos.length < 9) {
      const remaining = 9 - formState.photos.length;
      photoGrid.append(
        h('button', {
          class: 'upload-tile',
          type: 'button',
          on: { click: () => addPhotos(false) },
        },
          h('span', { class: 'upload-tile__icon' }, icon('image', 'icon icon--sm')),
          h('span', { text: '从相册选择' }),
          h('span', { class: 'faint', style: { fontSize: '10px' }, text: `还可添加 ${remaining} 张` }),
        ),
        h('button', {
          class: 'upload-tile',
          type: 'button',
          on: { click: () => addPhotos(true) },
        },
          h('span', { class: 'upload-tile__icon' }, icon('camera', 'icon icon--sm')),
          h('span', { text: '现场拍照' }),
          h('span', { class: 'faint', style: { fontSize: '10px' }, text: '调用系统相机' }),
        ),
      );
    }
    photoCount.textContent = `${formState.photos.length} / 9`;
  }

  async function addPhotos(capture) {
    const remaining = 9 - formState.photos.length;
    if (remaining <= 0) { toast('最多上传 9 张照片', 'warn'); return; }
    const files = await pickImages({ multiple: !capture, capture });
    if (!files.length) return;
    toast(`正在压缩 ${Math.min(files.length, remaining)} 张照片…`, 'info', 1600);
    const results = await preparePhotos(files.slice(0, remaining), { max: remaining });
    const failed = results.filter((r) => r.error);
    results.filter((r) => r.dataUrl).forEach((r) => formState.photos.push(r.dataUrl));
    renderPhotos();
    updateSummary();
    if (failed.length) toast(`${failed.length} 张照片处理失败，请重试`, 'error');
  }

  const noteInput = h('textarea', {
    class: 'textarea',
    placeholder: '补充说明（选填）：如「阳台积水已清理」「垃圾桶已更换」…',
    maxlength: 200,
  });
  noteInput.addEventListener('input', () => { formState.note = noteInput.value; });

  /* ------------------------------ 提交 ------------------------------ */

  const summary = h('div', { class: 'submit-bar__info' });
  const submitBtn = h('button', {
    class: 'btn btn--primary btn--lg',
    type: 'submit',
  }, icon('send', 'icon icon--sm'), '提交存证');

  function updateSummary() {
    const signed = (formState.leaderSignature ? 1 : 0)
      + formState.keeperRows.filter((k) => k.signature).length
      + (formState.inspectorSignature ? 1 : 0);
    const totalPeople = 2 + formState.keeperRows.length;
    summary.replaceChildren(
      h('div', {}, h('b', { text: `${signed} / ${totalPeople}` }), ' 人已签名'),
      h('div', { class: 'faint', style: { fontSize: '11px', marginTop: '2px' }, text: `${formState.photos.length} 张照片 · 提交后自动加盖时间戳` }),
    );
  }

  async function onSubmit(event) {
    event.preventDefault();
    if (!formState.dutyDate) { toast('请选择值日日期', 'warn'); dateInput.focus(); return; }
    if (!formState.dutyTime) { toast('请选择值日时间', 'warn'); timeInput.focus(); return; }
    if (!formState.leaderName.trim()) { toast(`请填写${space.leader}姓名`, 'warn'); leaderInput.focus(); return; }
    if (!formState.leaderSignature) { toast(`请让${space.leader}手写签名`, 'warn'); return; }
    if (!formState.keeperRows.length) { toast('请至少添加一位值日人员', 'warn'); return; }
    for (let i = 0; i < formState.keeperRows.length; i += 1) {
      const k = formState.keeperRows[i];
      if (!k.name.trim()) { toast(`请填写第 ${i + 1} 位值日人员姓名`, 'warn'); return; }
      if (!k.signature) { toast(`请让第 ${i + 1} 位值日人员手写签名`, 'warn'); return; }
      if (k.phone && !PHONE_RE.test(k.phone)) { toast(`第 ${i + 1} 位值日人员电话格式不正确`, 'warn'); return; }
    }
    if (!formState.inspectorName.trim()) { toast('请填写检查人员姓名', 'warn'); inspectorInput.focus(); return; }
    if (!formState.inspectorSignature) { toast('请让检查人员手写签名', 'warn'); return; }
    if (formState.inspectorPhone && !PHONE_RE.test(formState.inspectorPhone)) { toast('检查人员电话格式不正确', 'warn'); inspectorPhone.focus(); return; }
    if (!formState.photos.length) { toast('请至少上传 1 张打扫后的照片', 'warn'); return; }

    submitBtn.disabled = true;
    submitBtn.replaceChildren(icon('refresh', 'icon icon--sm spin'), '正在存证…');

    try {
      const payload = {
        dutyDate: formState.dutyDate,
        dutyTime: formState.dutyTime,
        leaderName: formState.leaderName.trim(),
        leaderSignature: formState.leaderSignature,
        keepers: formState.keeperRows.map((k) => ({
          name: k.name.trim(),
          phone: k.phone.trim(),
          signature: k.signature,
        })),
        inspectorName: formState.inspectorName.trim(),
        inspectorPhone: formState.inspectorPhone.trim(),
        inspectorSignature: formState.inspectorSignature,
        photos: formState.photos,
        note: formState.note.trim(),
      };
      const data = await api(`/rooms/${roomId}/records`, { method: 'POST', body: payload });
      toast('提交成功，已完成时间戳存证', 'success', 3000);
      navigate(`/records/${data.record.id}`, { replace: true });
    } catch (err) {
      toastError(err);
      submitBtn.disabled = false;
      submitBtn.replaceChildren(icon('send', 'icon icon--sm'), '提交存证');
    }
  }

  const form = h('form', { class: 'col', style: { gap: '16px' }, on: { submit: onSubmit } },
    /* 值日信息 */
    h('section', { class: 'glass form-card' },
      h('div', { class: 'form-section__head' },
        h('span', { class: 'form-section__index', text: '1' }),
        h('span', { class: 'form-section__title', text: '值日信息' }),
        h('span', { class: 'form-section__desc', text: '系统将自动附加提交时间' }),
      ),
      h('div', { class: 'grid-2' },
        h('div', { class: 'field' }, h('label', { class: 'label' }, '值日日期', h('span', { class: 'label__req', text: '*' })), h('div', { class: 'input-wrap' }, h('span', { class: 'input-wrap__icon' }, icon('calendar', 'icon icon--sm')), dateInput)),
        h('div', { class: 'field' }, h('label', { class: 'label' }, '值日时间', h('span', { class: 'label__req', text: '*' })), h('div', { class: 'input-wrap' }, h('span', { class: 'input-wrap__icon' }, icon('clock', 'icon icon--sm')), timeInput)),
      ),
      h('div', { class: 'grid-2' },
        roomTile,
        h('div', { class: 'info-tile' },
          h('div', { class: 'info-tile__k', text: `${space.label} / 学院` }),
          h('div', { class: 'info-tile__v truncate', style: { fontSize: '13px' }, text: room.name }),
          h('div', { class: 'faint', style: { fontSize: '11px', marginTop: '4px' }, text: room.college }),
        ),
      ),
    ),

    /* 寝室长 */
    h('section', { class: 'glass form-card' },
      h('div', { class: 'form-section__head' },
        h('span', { class: 'form-section__index', text: '2' }),
        h('span', { class: 'form-section__title', text: space.leader }),
        h('span', { class: 'form-section__desc', text: '姓名 + 手写签名' }),
      ),
      h('div', { class: 'grid-2' },
        h('div', { class: 'field' }, h('label', { class: 'label' }, '姓名', h('span', { class: 'label__req', text: '*' })),
          h('div', { class: 'input-wrap' }, h('span', { class: 'input-wrap__icon' }, icon('user', 'icon icon--sm')), leaderInput)),
        h('div', { class: 'field' }, h('label', { class: 'label' }, '签名', h('span', { class: 'label__req', text: '*' })),
          h('div', { class: 'signature-field' }, leaderSign.el, h('span', { class: 'signature-field__hint', text: '支持手指 / 触控笔 / 鼠标' }))),
      ),
    ),

    /* 值日人员 */
    h('section', { class: 'glass form-card' },
      h('div', { class: 'form-section__head' },
        h('span', { class: 'form-section__index', text: '3' }),
        h('span', { class: 'form-section__title', text: '值日人员' }),
        h('span', { class: 'form-section__desc', text: '每位成员都需手写签名' }),
      ),
      keeperList,
      h('button', {
        class: 'btn btn--glass btn--sm',
        type: 'button',
        style: { alignSelf: 'flex-start' },
        on: { click: () => addKeeper() },
      }, icon('plus', 'icon icon--sm'), '添加值日人员'),
      h('div', { class: 'form-tip' }, icon('info', 'icon icon--sm'),
        h('span', { text: '签名与姓名需一一对应；联系电话选填，填写后将展示给本房间成员以便联系。' })),
    ),

    /* 检查人员 */
    h('section', { class: 'glass form-card' },
      h('div', { class: 'form-section__head' },
        h('span', { class: 'form-section__index', text: '4' }),
        h('span', { class: 'form-section__title', text: '检查人员' }),
        h('span', { class: 'form-section__desc', text: '负责验收本次值日' }),
      ),
      h('div', { class: 'grid-2' },
        h('div', { class: 'field' }, h('label', { class: 'label' }, '姓名', h('span', { class: 'label__req', text: '*' })),
          h('div', { class: 'input-wrap' }, h('span', { class: 'input-wrap__icon' }, icon('user', 'icon icon--sm')), inspectorInput)),
        h('div', { class: 'field' }, h('label', { class: 'label' }, '联系电话', h('span', { class: 'label__tip', text: '选填' })),
          h('div', { class: 'input-wrap' }, h('span', { class: 'input-wrap__icon' }, icon('phone', 'icon icon--sm')), inspectorPhone)),
      ),
      h('div', { class: 'field' }, h('label', { class: 'label' }, '签名', h('span', { class: 'label__req', text: '*' })),
        h('div', { class: 'signature-field' }, inspectorSign.el)),
    ),

    /* 照片 */
    h('section', { class: 'glass form-card' },
      h('div', { class: 'form-section__head' },
        h('span', { class: 'form-section__index', text: '5' }),
        h('span', { class: 'form-section__title', text: '打扫后的现场' }),
        photoCount,
      ),
      h('p', { class: 'faint', style: { fontSize: '12px', lineHeight: '1.7', marginTop: '-6px' }, text: '上传打扫完成后的照片，最多 9 张；图片会在本机压缩后上传，节省流量。' }),
      photoGrid,
      h('div', { class: 'field', style: { marginTop: '4px' } },
        h('label', { class: 'label' }, '备注', h('span', { class: 'label__tip', text: '选填 · 200 字以内' })),
        noteInput,
      ),
    ),

    /* 提交 */
    h('div', { class: 'glass submit-bar' },
      icon('shield', 'icon'),
      summary,
      submitBtn,
    ),
  );

  const view = h('div', { class: 'page' },
    h('div', { class: 'form-page' },
      h('div', { class: 'row', style: { justifyContent: 'space-between', marginBottom: '18px', flexWrap: 'wrap', gap: '10px' } },
        h('a', { class: 'btn btn--ghost btn--sm', href: `#/r/${roomId}` }, icon('arrow-left', 'icon icon--sm'), '返回房间'),
        h('span', { class: 'badge' }, icon('home', 'icon icon--sm'), `${room.roomNo} · ${room.name}`),
      ),
      h('div', { class: 'page-head', style: { marginTop: '0' } },
        h('div', {},
          h('div', { class: 'eyebrow' }, h('span', { style: { width: '18px', height: '1px', background: 'var(--accent)' } }), 'NEW DUTY RECORD'),
          h('h1', { class: 'page-title', style: { marginTop: '10px' }, text: '记一笔值日' }),
          h('p', { class: 'page-sub', text: '签名、照片与时间戳共同构成一份不可抵赖的值日存证' }),
        ),
        h('span', { class: 'badge badge--violet' }, isAdmin ? labels.admin : labels.member),
      ),
      form,
    ),
  );

  addKeeper(false);
  renderPhotos();
  updateSummary();

  return view;
}
