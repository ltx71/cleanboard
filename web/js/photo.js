/**
 * 净界 CleanBoard · 图片处理
 * 选择 / 拍照 / EXIF 方向 / 等比压缩 / 体积控制
 */

const MAX_INPUT = 25 * 1024 * 1024;

export function pickImages({ multiple = true, capture = false } = {}) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = multiple;
    if (capture) input.setAttribute('capture', 'environment');
    input.style.cssText = 'position:fixed;left:-9999px;width:1px;height:1px;opacity:0';
    document.body.append(input);

    let settled = false;
    const done = (files) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(files);
    };

    input.addEventListener('change', () => done([...(input.files || [])]));
    input.addEventListener('cancel', () => done([]));
    input.click();
  });
}

async function loadBitmap(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch { /* 部分浏览器不支持该参数，回退 */ }
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('图片解码失败')); };
    img.src = url;
  });
}

/**
 * 压缩为 JPEG dataURL（最长边 maxEdge，质量 quality）
 * 1600px / 0.82 时单张通常 180–380KB，9 张仍可控制在 3MB 内。
 */
export async function compressImage(file, { maxEdge = 1600, quality = 0.82 } = {}) {
  if (!file.type.startsWith('image/')) throw new Error('请选择图片文件');
  if (file.size > MAX_INPUT) throw new Error('单张图片不能超过 25MB');

  const bitmap = await loadBitmap(file);
  const width = bitmap.width || bitmap.naturalWidth;
  const height = bitmap.height || bitmap.naturalHeight;
  const ratio = Math.min(1, maxEdge / Math.max(width, height));
  const w = Math.max(1, Math.round(width * ratio));
  const hgt = Math.max(1, Math.round(height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = hgt;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, w, hgt);
  if (bitmap.close) bitmap.close();

  return canvas.toDataURL('image/jpeg', quality);
}

export async function preparePhotos(files, { max = 9, maxEdge = 1600 } = {}) {
  const results = [];
  for (const file of files.slice(0, max)) {
    try {
      const dataUrl = await compressImage(file, { maxEdge });
      results.push({ dataUrl, name: file.name, size: Math.round((dataUrl.length * 3) / 4 / 1024) });
    } catch (err) {
      results.push({ error: err.message || '处理失败', name: file.name });
    }
  }
  return results;
}

export function dataUrlKB(dataUrl) {
  return Math.round(((dataUrl.length - dataUrl.indexOf(',') - 1) * 3) / 4 / 1024);
}

/** 灯箱 */
export function openLightbox(images, index = 0) {
  let current = index;
  const root = document.createElement('div');
  root.className = 'lightbox';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', '照片预览');

  const img = document.createElement('img');
  const counter = document.createElement('div');
  counter.className = 'lightbox__count';

  const render = () => {
    img.src = images[current];
    img.alt = `照片 ${current + 1}`;
    counter.textContent = `${current + 1} / ${images.length}`;
  };

  const close = () => {
    root.remove();
    document.removeEventListener('keydown', onKey);
    document.body.style.overflow = '';
  };

  const onKey = (event) => {
    if (event.key === 'Escape') close();
    if (event.key === 'ArrowRight' && images.length > 1) { current = (current + 1) % images.length; render(); }
    if (event.key === 'ArrowLeft' && images.length > 1) { current = (current - 1 + images.length) % images.length; render(); }
  };

  const closeBtn = document.createElement('button');
  closeBtn.className = 'icon-btn lightbox__close';
  closeBtn.setAttribute('aria-label', '关闭预览');
  closeBtn.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-x"></use></svg>';
  closeBtn.addEventListener('click', close);

  root.append(img, counter, closeBtn);
  root.addEventListener('click', (event) => { if (event.target === root) close(); });
  document.body.append(root);
  document.body.style.overflow = 'hidden';
  document.addEventListener('keydown', onKey);
  render();
}
