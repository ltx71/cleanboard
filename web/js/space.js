/**
 * 净界 CleanBoard · 场所类型
 * 寝室 / 教室 / 实验室 / 办公室 / 公共区域，字段称谓随之变化
 */
import { h } from './core.js';

export const SPACE_ORDER = ['dorm', 'classroom', 'lab', 'office', 'public'];

export const SPACE = {
  dorm: {
    key: 'dorm', label: '寝室', unit: '寝室号', leader: '寝室长',
    placeholder: '如 301', namePlaceholder: '如 301 寝室值日组', icon: 'home',
  },
  classroom: {
    key: 'classroom', label: '教室', unit: '教室号', leader: '负责人',
    placeholder: '如 教三 204', namePlaceholder: '如 教三 204 值日组', icon: 'grid',
  },
  lab: {
    key: 'lab', label: '实验室', unit: '实验室号', leader: '负责人',
    placeholder: '如 实验楼 B302', namePlaceholder: '如 B302 实验室值日组', icon: 'sliders',
  },
  office: {
    key: 'office', label: '办公室', unit: '房间号', leader: '负责人',
    placeholder: '如 行政楼 508', namePlaceholder: '如 508 办公室值日组', icon: 'users',
  },
  public: {
    key: 'public', label: '公共区域', unit: '区域名称', leader: '负责人',
    placeholder: '如 3 号楼走廊', namePlaceholder: '如 3 号楼公共区域值日组', icon: 'grid',
  },
};

export function spaceOf(room) {
  return SPACE[room?.spaceType] || SPACE.dorm;
}

/** 可复用的场所类型选择器 */
export function spaceChips(current, onChange) {
  const row = h('div', { class: 'row wrap', style: { gap: '8px' } });
  SPACE_ORDER.forEach((key) => {
    const btn = h('button', {
      class: `chip${key === current ? ' is-active' : ''}`,
      type: 'button',
      dataset: { key },
      on: {
        click: () => {
          [...row.children].forEach((c) => c.classList.toggle('is-active', c.dataset.key === key));
          onChange(key);
        },
      },
    }, SPACE[key].label);
    row.append(btn);
  });
  return row;
}
