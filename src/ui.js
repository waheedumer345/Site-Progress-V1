import * as db from './db.js';
import { pictureOnly } from './image.js';
export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || (v === false && !k.startsWith('aria-'))) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked') e[k] = v;
    else e.setAttribute(k, v === true && !k.startsWith('aria-') ? '' : v);
  }
  e.append(...kids.flat(2).filter(k => k != null && k !== false));
  return e;
}
export function s(tag, props = {}, ...kids) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(props)) if (v != null) e.setAttribute(k, v);
  e.append(...kids.flat().filter(k => k != null && k !== false));
  return e;
}
const PATHS = {
  back: 'M15 5l-7 7 7 7', down: 'M6 9l6 6 6-6', close: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14',
  gear: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 7a2 2 0 104 0 2 2 0 10-4 0M6 17a2 2 0 104 0 2 2 0 10-4 0',
  cam: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 100-7 3.5 3.5 0 000 7', share: 'M12 15V4M8 8l4-4 4 4M5 13v7h14v-7',
  edit: 'M4 20h4L19 9l-4-4L4 16z', torch: 'M13 3L6 13h5l-1 8 7-10h-5z', layers: 'M12 4l9 5-9 5-9-5zM3 14l9 5 9-5',
  grid: 'M4 4h7v9H4zM15 4h5v5h-5zM15 13h5v7h-5zM4 17h7v3H4z', diary: 'M6 3h13v18H6zM3 8h5M3 12h5M3 16h5M12 8h4M12 12h4',
  turn: 'M8 3h8v11H8zM4 17a10 6 0 0016 0M20 21v-4h-4',
  play: 'M8 5l11 7-11 7z', pause: 'M8 5v14M16 5v14'
};
export const icon = n => s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: PATHS[n] }));
export const iconBtn = (n, label, onclick, props = {}) => h('button', { class: 'ico', 'aria-label': label, onclick, ...props }, icon(n));
const datum = () => s('svg', { viewBox: '0 0 14 13', 'aria-hidden': 'true' }, s('path', { d: 'M0 0h14L7 13z' }));

/** The app's signature: photo in colour up to the percentage, grey above, with a survey datum mark on the line. */
export function level(src, v, size = '') {
  if (!src) return h('div', { class: `level none ${size}` }, icon('cam'));
  if (v == null) return h('div', { class: `level ${size}` }, h('img', { src, alt: '' }));
  const high = v > (size === 'small' ? 78 : 84);
  return h('div', { class: `level ${size}${high ? ' high' : ''}`, style: `--v:${v}` },
    h('img', { class: 'todo', src, alt: '' }), h('img', { class: 'done', src, alt: '' }),
    h('div', { class: 'line' }, h('span', { class: 'tag' }, datum(), v + '%')));
}

let toastT;
export function toast(m, ms = 2600, action) {
  const t = document.getElementById('toast');
  t.replaceChildren(m, action ? h('button', { onclick: () => { hush(); action.run(); } }, action.label) : ''); t.classList.toggle('act', !!action); t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(hush, ms);
}
export const hush = () => document.getElementById('toast').classList.remove('show');
export const guard = fn => async (...a) => {
  try { return await fn(...a); }
  catch (e) {
    if (/abort|cancel/i.test(`${e?.name} ${e?.message}`)) return; // share sheet closed
    console.error(e);
    toast(e?.name === 'QuotaExceededError' ? 'Phone storage is full. Free some space and try again.' : `Something went wrong: ${e?.message || e}`, 6000);
  }
};

/* ---------- pictures ---------- */
const urls = new Map();
/** Screen-size picture without the stamp. Made once per photo, then kept. */
export async function picture(p) {
  if (urls.has(p.id)) return urls.get(p.id);
  const b = await db.get('blobs', p.id);
  if (!b) return '';
  let mid = b.mid;
  if (!mid) {
    const c = await pictureOnly(p, b.full, 1100);
    mid = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .82));
    await db.patch('blobs', p.id, { mid });
  }
  if (!urls.has(p.id)) urls.set(p.id, URL.createObjectURL(mid));
  return urls.get(p.id);
}
export function forget(id) { const u = urls.get(id); if (u) { URL.revokeObjectURL(u); urls.delete(id); } }

export function sheet(...kids) {
  const d = h('dialog', { onclick: e => { if (e.target === d) d.close(); } }, h('div', { class: 'stack' }, kids));
  d.addEventListener('close', () => d.remove());
  document.body.append(d); d.showModal();
  return d;
}

/* ---------- dates ---------- */
const midnight = d => new Date(d).setHours(0, 0, 0, 0);
export const daysAgo = t => Math.round((midnight(Date.now()) - midnight(t)) / 864e5);
export const ago = t => { const n = daysAgo(t); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`; };
export const day = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export const longDay = t => { const n = daysAgo(t); return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : new Date(t).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }); };
export const clock = t => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
export const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
