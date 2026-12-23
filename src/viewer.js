// Full-screen photo viewer: pinch or double-tap to zoom, swipe for the next photo, turns with the phone.
import * as db from './db.js';
import { h, iconBtn } from './ui.js';
import { watchTurn } from './motion.js';
export function openViewer(photos, start, caption) {
  let n = start, k = 1, tx = 0, ty = 0, turn = 0, url, tapAt = 0, gone = false;
  const img = h('img', { alt: '' }), cap = h('p', { class: 'cap', role: 'status' });
  const paint = () => {
    const side = Math.abs(turn) === 90;
    img.style.width = side ? '100vh' : '100vw'; img.style.height = side ? '100vw' : '100vh';
    img.style.transform = `translate(-50%,-50%) translate(${tx}px,${ty}px) rotate(${turn}deg) scale(${k})`;
  };
  const load = async i => {
    n = i; k = 1; tx = ty = 0;
    const b = await db.get('blobs', photos[i].id);
    if (gone || n !== i || !b) return;
    const old = url; url = URL.createObjectURL(b.full); img.src = url; if (old) URL.revokeObjectURL(old);
    cap.textContent = caption(photos[i]) + (photos.length > 1 ? `  (${i + 1} of ${photos.length})` : ''); paint();
  };
  const step = d => { if (photos[n + d]) load(n + d); else { tx = ty = 0; paint(); } };
  const pts = new Map(); let base, moved;
  const spread = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const hold = () => { base = { k, tx, ty, d: pts.size > 1 ? spread() : 0, p: [...pts.values()].map(p => ({ ...p })) }; };
  const area = h('div', { class: 'zoomarea',
    onpointerdown: e => { area.setPointerCapture(e.pointerId); if (!pts.size) moved = false; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); hold(); },
    onpointermove: e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); const now = [...pts.values()];
      if (now.length > 1) { k = Math.max(1, Math.min(8, base.k * spread() / base.d)); moved = true; }
      tx = base.tx + now[0].x - base.p[0].x; ty = base.ty + now[0].y - base.p[0].y;
      if (Math.hypot(tx - base.tx, ty - base.ty) > 8) moved = true;
      paint();
    },
    onpointerup: up, onpointercancel: up });
  area.append(img);
  function up(e) {
    if (!pts.delete(e.pointerId)) return;
    if (pts.size) return hold();
    if (!moved) {
      if (e.timeStamp - tapAt < 320) { k = k > 1 ? 1 : 3; tx = k > 1 ? (innerWidth / 2 - e.clientX) * 2 : 0; ty = k > 1 ? (innerHeight / 2 - e.clientY) * 2 : 0; tapAt = 0; } else tapAt = e.timeStamp;
    } else if (k === 1) {
      const r = turn * Math.PI / 180, along = tx * Math.cos(r) + ty * Math.sin(r);
      if (Math.abs(along) > 60) return step(along < 0 ? 1 : -1);
      tx = ty = 0;
    }
    if (k === 1) tx = ty = 0;
    paint();
  }
  const stop = watchTurn(m => { if (m.turn !== turn) { turn = m.turn; k = 1; tx = ty = 0; paint(); } });
  const keys = e => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); if (e.key === 'Escape') close(); };
  addEventListener('keydown', keys);
  const el = h('div', { class: 'zoom', role: 'dialog', 'aria-label': 'Photo' }, area, cap, iconBtn('close', 'Close photo', () => close()));
  function close() { gone = true; stop(); removeEventListener('keydown', keys); if (url) URL.revokeObjectURL(url); el.remove(); }
  el.close = close; document.body.append(el); load(start); return el;
}
