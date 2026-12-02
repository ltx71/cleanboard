/**
 * 净界 CleanBoard · 手写签名
 * 指针事件 + 二次贝塞尔平滑 + 压感笔宽 + 自动裁白 + 本机复用
 */
import { h, icon, openModal, toast, lastSignature, rememberSignature } from './core.js';

const INK = '#0b1220';

function drawStroke(ctx, stroke, scale = 1) {
  const pts = stroke.points;
  if (!pts.length) return;
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = (2.1 + Math.min(1.4, stroke.pressure * 1.6)) * scale;

  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fillStyle = INK;
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i += 1) {
    const midX = (pts[i].x + pts[i + 1].x) / 2;
    const midY = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

export function openSignaturePad({ title = '手写签名', subtitle = '', name = '' } = {}) {
  return new Promise((resolve) => {
    const canvas = h('canvas', { attrs: { 'aria-label': '签名画布' } });
    const guide = h('div', { class: 'sig-guide' }, h('span', { text: '请在此处签名' }));
    const wrap = h('div', { class: 'sig-canvas-wrap' }, canvas, guide);
    const hint = h('div', { class: 'signature-field__hint', style: { color: 'rgba(12,23,48,.55)' }, text: '支持手指、触控笔与鼠标书写 · 签名将作为值日存证的一部分' });

    let strokes = [];
    let current = null;
    let ctx = null;
    let dpr = 1;
    let settled = false;
    let last = lastSignature();

    const finish = (value) => {
      if (settled) return;
      settled = true;
      modal.close();
      resolve(value);
    };

    const redraw = () => {
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
      for (const stroke of strokes) drawStroke(ctx, stroke);
    };

    const setup = () => {
      const rect = wrap.getBoundingClientRect();
      if (!rect.width) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      redraw();
    };

    const pointOf = (event) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
        pressure: typeof event.pressure === 'number' && event.pressure > 0 ? event.pressure : 0.5,
        t: Date.now(),
      };
    };

    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== undefined && event.button !== 0 && event.pointerType === 'mouse') return;
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      current = { points: [pointOf(event)], pressure: event.pressure || 0.5 };
      strokes.push(current);
      redraw();
    });

    canvas.addEventListener('pointermove', (event) => {
      if (!current) return;
      event.preventDefault();
      const events = typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : [event];
      for (const e of events) current.points.push(pointOf(e));
      redraw();
    });

    const end = (event) => {
      if (!current) return;
      if (event?.pointerId != null && canvas.hasPointerCapture?.(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId);
      }
      if (current.points.length < 2) current.points.push({ ...current.points[0] });
      current = null;
      redraw();
      undoBtn.disabled = false;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointerleave', (event) => { if (event.buttons === 0) end(event); });

    const undoBtn = h('button', {
      class: 'btn btn--glass btn--sm',
      on: { click: () => { strokes.pop(); redraw(); } },
    }, icon('undo', 'icon icon--sm'), '撤销');

    const clearBtn = h('button', {
      class: 'btn btn--ghost btn--sm',
      on: { click: () => { strokes = []; redraw(); toast('已清空签名', 'info', 1400); } },
    }, icon('trash', 'icon icon--sm'), '清空');

    const reuseBtn = h('button', {
      class: 'btn btn--glass btn--sm',
      style: last ? {} : { display: 'none' },
      on: { click: () => { finish(last.dataUrl); } },
    }, icon('clock', 'icon icon--sm'), '复用上次签名');

    const toolbar = h('div', { class: 'sig-toolbar' }, undoBtn, clearBtn, reuseBtn);

    const exportTrimmed = () => {
      const pts = strokes.flatMap((s) => s.points);
      if (!pts.length) return null;
      let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
      for (const p of pts) {
        minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
      }
      const pad = 16;
      const width = Math.max(60, maxX - minX + pad * 2);
      const height = Math.max(48, maxY - minY + pad * 2);
      const scale = 2;
      const out = document.createElement('canvas');
      out.width = Math.round(width * scale);
      out.height = Math.round(height * scale);
      const octx = out.getContext('2d');
      octx.fillStyle = '#ffffff';
      octx.fillRect(0, 0, out.width, out.height);
      octx.setTransform(scale, 0, 0, scale, 0, 0);
      octx.translate(-minX + pad, -minY + pad);
      for (const stroke of strokes) drawStroke(octx, stroke);
      return out.toDataURL('image/png');
    };

    const modal = openModal({
      title,
      subtitle: subtitle || (name ? `${name} · 请签写与证件一致的姓名` : '请签写与证件一致的姓名'),
      wide: true,
      body: h('div', { class: 'col', style: { gap: '14px' } }, wrap, hint, toolbar),
      footer: [
        h('button', { class: 'btn btn--glass', on: { click: () => finish(null) } }, '取消'),
        h('button', {
          class: 'btn btn--primary',
          on: {
            click: () => {
              if (!strokes.length) { toast('请先手写签名', 'warn'); return; }
              const dataUrl = exportTrimmed();
              if (!dataUrl) { toast('签名内容为空', 'warn'); return; }
              rememberSignature({ dataUrl, name, at: Date.now() });
              finish(dataUrl);
            },
          },
        }, icon('check', 'icon icon--sm'), '确认签名'),
      ],
      onClose: () => { if (!settled) { settled = true; resolve(null); } },
    });

    requestAnimationFrame(() => {
      setup();
      const observer = new ResizeObserver(() => setup());
      observer.observe(wrap);
      modal.panel.addEventListener('transitionend', () => observer.disconnect(), { once: true });
    });
  });
}

/** 只读签名缩略图 */
export function signatureThumb(dataUrl, { alt = '签名' } = {}) {
  if (!dataUrl) return null;
  return h('div', { class: 'signature-card__img' }, h('img', { src: dataUrl, alt }));
}
