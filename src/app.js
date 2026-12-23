import * as db from './db.js';
import { composePhoto, beforeAfter, fmtDate, fmtGps } from './image.js';
import { runQueue, effective, testKey, provider, activeKey } from './ai.js';
import { hasPlan, planSpan, plannedAt, variance, forecast } from './plan.js';
import { h, s as svg, icon, iconBtn, level, toast, hush, guard, picture, forget, sheet, daysAgo, ago, day, longDay, clock, dayKey } from './ui.js';
import { watchTurn, uprightFrame } from './motion.js';
import { openViewer } from './viewer.js';
import * as nat from './native.js';

const root = document.getElementById('app');
const newest = (a, b) => b.takenAt.localeCompare(a.takenAt);
const title = l => `${l.name} – ${l.activity}`;
/** Progress of a location = the newest photo that has a figure. */
const progressOf = ps => { const p = ps.find(p => effective(p) != null); return p ? effective(p) : null; };
const pointsOf = ps => ps.filter(p => effective(p) != null).map(p => ({ t: +new Date(p.takenAt), v: effective(p), id: p.id })).reverse();
const wide = p => p.w > p.h;
const signed = n => n > 0 ? `+${n}` : n < 0 ? `−${-n}` : 'no change';

/* ---------- navigation ---------- */
let route = { name: 'home' }, cleanup = null, drawing = 0;
const screens = { home, diary, location: locationScreen, photo: photoScreen, camera, settings };
async function draw(moving) {
  const mine = ++drawing;
  const { node, off } = await screens[route.name](route) || {};
  if (mine !== drawing) { off?.(); return; }
  if (!node) return;
  const swap = () => {
    cleanup?.(); cleanup = off || null;
    root.replaceChildren(node);
    nat.darkScreen(route.name === 'camera');
    if (moving) scrollTo(0, 0);
  };
  if (moving && document.startViewTransition && !document.hidden) {
    const v = document.startViewTransition(swap);
    v.ready.catch(() => {}); v.finished.catch(() => {});
    await v.updateCallbackDone;
  } else swap();
}
const show = guard(() => draw(false)), move = guard(() => draw(true));
function go(name, params = {}, replace) {
  route = { name, ...params }; hush();
  history[replace ? 'replaceState' : 'pushState'](route, '');
  return move();
}
addEventListener('popstate', e => { document.querySelector('.zoom')?.close(); route = e.state || { name: 'home' }; hush(); move(); });
const back = () => history.back();
nat.onAndroidBack(() => {
  const d = document.querySelector('dialog[open]');
  if (d) { d.close(); return true; }
  const z = document.querySelector('.zoom');
  if (z) { z.close(); return true; }
  if (route.name === 'home') return false;
  back(); return true;
});
/** Lets a photo grow from its tile into the next screen. */
const morph = el => { document.querySelectorAll('[style*="view-transition-name"]').forEach(x => { x.style.viewTransitionName = ''; }); el.style.viewTransitionName = 'photo'; };
const nav = (t, sub, ...btns) => h('header', { class: 'nav' }, iconBtn('back', 'Back', back), h('div', { class: 't' }, h('h2', {}, t), sub && h('p', { class: 'soft' }, sub)), btns);
const tabs = on => h('nav', { class: 'tabs', 'aria-label': 'Main' },
  h('button', { class: 'tab', 'aria-current': on === 'home' ? 'page' : null, onclick: () => on === 'home' ? scrollTo({ top: 0, behavior: 'smooth' }) : back() }, icon('grid'), 'Locations'),
  h('button', { class: 'snap', 'aria-label': 'Take photo', onclick: () => go('camera') }, icon('cam')),
  h('button', { class: 'tab', 'aria-current': on === 'diary' ? 'page' : null, onclick: () => on === 'diary' ? scrollTo({ top: 0, behavior: 'smooth' }) : go('diary') }, icon('diary'), 'Diary'));

/* ---------- forms ---------- */
function form(heading, fields, save, extra) {
  const inputs = {}, err = h('p', { class: 'err', role: 'alert', hidden: true });
  const field = f => {
    inputs[f.id] = h(f.long ? 'textarea' : 'input', { type: f.long ? null : f.date ? 'date' : 'text', value: f.value || '', placeholder: f.eg, required: !f.optional, maxlength: f.date ? null : f.long ? 400 : 80 });
    return h('label', { class: 'f' }, f.label, f.help && h('small', {}, f.help), inputs[f.id]);
  };
  const d = sheet(h('form', { method: 'dialog', onsubmit: guard(async e => {
    e.preventDefault();
    const v = Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value.trim()]));
    if (!!v.planStart !== !!v.planFinish || (v.planStart && v.planFinish < v.planStart)) {
      err.textContent = v.planStart && v.planFinish ? 'The planned finish must be on or after the start.' : 'Enter both planned dates, or leave both empty.';
      err.hidden = false; return;
    }
    d.close(); await save(v);
  }) }, h('h2', {}, heading), fields.map(f => Array.isArray(f) ? h('div', { class: 'two' }, f.map(field)) : field(f)), err,
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, 'Cancel'), h('button', { class: 'btn main grow' }, 'Save'))), extra?.(() => d.close()));
}
const locFields = l => [
  { id: 'name', label: 'Location', eg: 'Plot C1.2', value: l?.name },
  { id: 'activity', label: 'Activity', eg: 'Backfilling', value: l?.activity },
  { id: 'doneMeans', label: 'What does 100% look like?', help: 'Optional. The AI measures against this, so be specific.', eg: 'All layers placed and compacted up to formation level', value: l?.doneMeans, long: true, optional: true },
  [{ id: 'planStart', label: 'Planned start', date: true, optional: true, value: l?.planStart }, { id: 'planFinish', label: 'Planned finish', date: true, optional: true, value: l?.planFinish }]
];
function addProject() {
  form('New project', [{ id: 'name', label: 'Project name', eg: 'Backfilling works' }], async v => {
    const p = { id: db.uid(), name: v.name, createdAt: new Date().toISOString() };
    await db.put('projects', p); await setProject(p.id);
  });
}
const setProject = async id => { await db.put('settings', { id: 'current', projectId: id }); await show(); };
function addLocation(projectId) {
  form('New location', locFields(), async v => {
    await db.put('locations', { id: db.uid(), projectId, ...v, createdAt: new Date().toISOString() }); show();
  });
}
async function deletePhotos(list) {
  for (const p of list) { await nat.deletePhotoCopy(p.copyPath).catch(() => {}); forget(p.id); }
  await db.removePhotos(list.map(p => p.id)); saveRecords();
}

/* ---------- home ---------- */
async function currentProject() {
  const projects = (await db.all('projects')).sort((a, b) => a.name.localeCompare(b.name));
  const cur = (await db.get('settings', 'current'))?.projectId;
  return { projects, project: projects.find(p => p.id === cur) || projects[0] };
}
async function locationsOf(projectId) {
  const locs = await db.by('locations', 'project', projectId);
  return Promise.all(locs.map(async l => {
    const ps = (await db.by('photos', 'location', l.id)).sort(newest);
    return { l, ps, last: ps[0], v: progressOf(ps), src: ps[0] && await picture(ps[0]) };
  }));
}
function header(projects, project) {
  const pick = () => {
    const d = sheet(h('h2', {}, 'Projects'), h('div', {}, projects.map(p => h('button', { class: 'pick', 'aria-current': p.id === project.id ? 'true' : null, onclick: () => { d.close(); setProject(p.id); } }, h('h3', {}, p.name)))),
      h('button', { class: 'btn', onclick: () => { d.close(); addProject(); } }, icon('plus'), 'New project'));
  };
  return h('header', { class: 'top' }, h('button', { class: 'proj grow', 'aria-label': `Project: ${project.name}. Change project`, onclick: pick }, h('h1', {}, project.name), icon('down')), iconBtn('gear', 'Settings', () => go('settings')));
}
function planNote(l, ps) {
  const n = variance(l, pointsOf(ps));
  if (n == null) return null;
  return n <= -3 ? h('span', { class: 'late' }, `${-n}% behind plan`) : n >= 3 ? h('span', { class: 'good' }, `${n}% ahead of plan`) : h('span', { class: 'good' }, 'On plan');
}
let filter = 'all';
async function home() {
  const { projects, project } = await currentProject();
  if (!project) return { node: h('div', { class: 'wrap' }, h('header', { class: 'top', style: 'justify-content:flex-end' }, iconBtn('gear', 'Settings', () => go('settings'))),
    h('div', { class: 'stack', style: 'padding-top:9vh' }, h('div', { style: 'width:132px;height:165px;--v:62', class: 'level big' }, h('div', { style: 'position:absolute;inset:38% 0 0;background:#BFD0F9' }), h('div', { class: 'line' }, h('span', { class: 'tag', style: 'font-size:28px' }, '62%'))),
      h('h1', {}, 'Photograph the work. See how far it has come.'),
      h('p', { class: 'lead', style: 'margin:0' }, 'Every photo is stamped with time and GPS, filed by location, and measured against the last one.'),
      h('button', { class: 'btn main wide', onclick: addProject }, 'Create your first project'))) };
  const rows = await locationsOf(project.id);
  rows.sort((a, b) => (b.last?.takenAt || b.l.createdAt).localeCompare(a.last?.takenAt || a.l.createdAt));
  const today = rows.filter(r => r.last && daysAgo(r.last.takenAt) === 0).length;
  const behind = r => { const n = variance(r.l, pointsOf(r.ps)); return n != null && n <= -3; };
  const sets = { all: ['All', rows], due: ['Not today', rows.filter(r => !r.last || daysAgo(r.last.takenAt) > 0)], late: ['Behind plan', rows.filter(behind)] };
  if (rows.length < 4 || !sets[filter][1].length) filter = 'all';
  const chips = rows.length > 3 ? h('div', { class: 'chips', role: 'group', 'aria-label': 'Show' }, Object.entries(sets).map(([k, [t, r]]) => (k === 'all' || r.length > 0) && h('button', { 'aria-pressed': k === filter, onclick: () => { filter = k; show(); } }, `${t} ${r.length}`))) : null;
  return { node: h('div', {}, h('div', { class: 'wrap tabbed' }, header(projects, project),
    h('p', { class: 'lead' }, !rows.length ? 'Add the places you photograph, one for each activity.' : today === rows.length ? h('b', {}, rows.length === 1 ? 'Photographed today' : `All ${rows.length} locations photographed today`) : [h('b', {}, `${today} of ${rows.length}`), ' photographed today']),
    chips, h('div', { class: 'tiles' + (rows.length === 1 ? ' one' : '') }, sets[filter][1].map(({ l, ps, last, v, src }) => {
      const pic = level(src, v);
      return h('button', { class: 'tile', onclick: () => { morph(pic); go('location', { id: l.id }); } }, pic,
        h('h3', {}, l.name), h('p', {}, l.activity),
        h('p', { class: 'soft' }, last ? [`Last photo ${ago(last.takenAt)}`] : 'No photos yet'), h('p', {}, planNote(l, ps)));
    })),
    h('button', { class: 'btn wide addloc' + (rows.length ? '' : ' main'), onclick: () => addLocation(project.id) }, icon('plus'), 'Add location')),
    rows.length ? tabs('home') : null) };
}

/* ---------- diary: everything recorded, day by day ---------- */
async function diary() {
  const { projects, project } = await currentProject();
  const rows = await locationsOf(project.id), days = new Map();
  for (const r of rows) for (const p of r.ps) {
    const k = dayKey(p.takenAt);
    if (!days.has(k)) days.set(k, new Map());
    const d = days.get(k);
    if (!d.has(r.l.id)) d.set(r.l.id, { r, ps: [] });
    d.get(r.l.id).ps.push(p);
  }
  const list = [...days].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 60);
  const blocks = await Promise.all(list.map(async ([k, d]) => {
    const items = await Promise.all([...d.values()].map(async ({ r, ps }) => {
      const v = progressOf(ps), prior = r.ps.find(p => dayKey(p.takenAt) < k && effective(p) != null), before = prior ? effective(prior) : null;
      return { l: r.l, ps, v, since: prior && day(prior.takenAt), delta: v != null && before != null ? v - before : null, src: await picture(ps[0]), text: ps[0].note || ps[0].ai?.change || ps[0].ai?.summary || '' };
    }));
    const shareDay = guard(async () => {
      const chosen = items.flatMap(i => i.ps.map(p => ({ i, p }))).slice(0, 30), files = [];
      for (const [n, { i, p }] of chosen.entries()) files.push({ name: `${k} ${nat.safeName(i.l.name)} ${n + 1}.jpg`, blob: (await db.get('blobs', p.id)).full });
      const text = [`${project.name}, ${new Date(items[0].ps[0].takenAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`, '',
        ...items.map(i => `${title(i.l)}${i.v != null ? `: ${i.v}%` : ''}${i.delta ? ` (${signed(i.delta)} since ${i.since})` : ''}${i.text ? `\n${i.text}` : ''}`)].join('\n');
      await nat.shareImages(files, text);
    });
    return [h('div', { class: 'dayhead' }, h('h2', {}, longDay(items[0].ps[0].takenAt)), h('button', { class: 'btn', 'aria-label': 'Share this day', onclick: shareDay }, icon('share'), 'Share day')),
      items.map(i => h('button', { class: 'entry', onclick: () => i.ps.length > 1 ? go('location', { id: i.l.id }) : go('photo', { id: i.ps[0].id }) }, level(i.src, i.v, 'small'),
        h('div', {}, h('h3', {}, i.l.name), h('p', { class: 'soft' }, `${i.l.activity}, ${i.ps.length} photo${i.ps.length > 1 ? 's' : ''}`),
          i.delta != null && h('p', { class: i.delta > 0 ? 'good' : 'soft' }, i.delta ? `${signed(i.delta)} points since ${i.since}` : `No change since ${i.since}`),
          i.text && h('p', {}, i.text))))];
  }));
  return { node: h('div', {}, h('div', { class: 'wrap tabbed' }, header(projects, project),
    blocks.length ? blocks.map(b => h('section', {}, b)) : h('p', { class: 'lead' }, 'Nothing recorded yet. Photos you take appear here, day by day.')), tabs('diary')) };
}

/* ---------- location ---------- */
function status(p) {
  if (p.percent != null) return 'Set by you';
  switch (p.ai?.status) {
    case 'pending': return p.ai.message ? `${p.ai.message} Waiting to retry.` : 'Waiting for AI estimate';
    case 'error': return 'AI estimate failed';
    case 'done': return p.ai.percent == null ? 'AI could not judge this photo' : `${p.ai.by || 'AI'} estimate, ${p.ai.confidence} confidence`;
    default: return 'No progress recorded';
  }
}
function chart(l, pts, onPick) {
  const W = 348, H = 168, L = 34, R = 10, T = 8, B = 24, plan = hasPlan(l);
  let [t0, t1] = plan ? planSpan(l) : [pts[0].t, pts.at(-1).t];
  t0 = Math.min(t0, pts[0].t); t1 = Math.max(t1, pts.at(-1).t);
  if (t1 - t0 < 36e5) { t0 -= 18e5; t1 += 18e5; }
  const x = t => L + (t - t0) / (t1 - t0) * (W - L - R), y = v => T + (100 - v) / 100 * (H - T - B);
  const mark = svg('circle', { r: 6, style: 'fill:var(--line);stroke:var(--page);stroke-width:2.5' }), rule = svg('line', { y1: T, y2: H - B, style: 'stroke:var(--line);stroke-width:1;opacity:.45' });
  const same = dayKey(t0) === dayKey(t1), lab = same ? clock : day;
  const el = svg('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Progress from ${pts[0].v}% to ${pts.at(-1).v}%. Each figure is listed under Photos.` },
    [0, 50, 100].map(v => [svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), style: 'stroke:var(--rule);stroke-width:1' }), Object.assign(svg('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end' }), { textContent: v + '%' })]).flat(),
    Object.assign(svg('text', { x: L, y: H - 6 }), { textContent: lab(t0) }), Object.assign(svg('text', { x: W - R, y: H - 6, 'text-anchor': 'end' }), { textContent: lab(plan ? Math.max(planSpan(l)[1] - 1, pts.at(-1).t) : t1) }),
    plan && svg('polyline', { points: [t0, ...planSpan(l), t1].sort((a, b) => a - b).map(t => `${x(t)},${y(plannedAt(l, t))}`).join(' '), style: 'stroke:var(--slate);stroke-width:1.5;stroke-dasharray:4 5' }),
    svg('polygon', { points: `${x(pts[0].t)},${y(0)} ${pts.map(p => `${x(p.t)},${y(p.v)}`).join(' ')} ${x(pts.at(-1).t)},${y(0)}`, style: 'fill:var(--line);stroke:none;opacity:.12' }),
    svg('polyline', { points: pts.map(p => `${x(p.t)},${y(p.v)}`).join(' '), style: 'stroke:var(--line);stroke-width:2.5' }), rule, mark);
  const select = id => {
    const p = pts.find(p => p.id === id);
    for (const e of [mark, rule]) e.style.display = p ? '' : 'none';
    if (p) { mark.setAttribute('cx', x(p.t)); mark.setAttribute('cy', y(p.v)); rule.setAttribute('x1', x(p.t)); rule.setAttribute('x2', x(p.t)); }
  };
  const at = e => { const b = el.getBoundingClientRect(), px = (e.clientX - b.left) / b.width * W; onPick(pts.reduce((a, p) => Math.abs(x(p.t) - px) < Math.abs(x(a.t) - px) ? p : a).id); };
  el.addEventListener('pointerdown', at); el.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'mouse') at(e); });
  return { el, select };
}
async function locationScreen({ id }) {
  const l = await db.get('locations', id);
  if (!l) { back(); return; }
  const ps = (await db.by('photos', 'location', id)).sort(newest), old = [...ps].reverse();
  const v = progressOf(ps), pts = pointsOf(ps), diff = variance(l, pts), eta = forecast(pts);
  const src = await Promise.all(old.map(picture)), last = ps[0];
  // Compare photos taken the same way round: the newest direction if it has a pair, otherwise the other one.
  const pair = last && [wide(last), !wide(last)].map(w => old.filter(p => wide(p) === w)).find(g => g.length > 1), first = pair?.[0], now = pair?.at(-1);
  const edit = () => form('Edit location', locFields(l), async f => { await db.patch('locations', id, f); show(); }, close =>
    h('button', { type: 'button', class: 'btn bad', onclick: guard(async () => {
      if (!confirm(`Delete “${title(l)}” and its ${ps.length} photos? This also removes the copies in your Documents folder.`)) return;
      close(); await deletePhotos(ps); await db.remove('locations', id); back();
    }) }, 'Delete location'));

  let timer, mode = 'time', at = old.length - 1, graph;
  const stop = () => { clearInterval(timer); timer = null; play?.replaceChildren(icon('play')); play?.setAttribute('aria-label', 'Play time-lapse'); };
  const stage = h('div', { class: 'stage', style: `view-transition-name:photo;aspect-ratio:${last ? `${last.w}/${last.h}` : '4/3'}` });
  const range = h('input', { type: 'range', class: 'bar', min: 0, max: Math.max(1, old.length - 1), value: at, 'aria-label': 'Move through photos', oninput: () => { stop(); pick(+range.value); } });
  const play = h('button', { class: 'ico', 'aria-label': 'Play time-lapse', onclick: () => {
    if (timer) return stop();
    if (at === old.length - 1) pick(0);
    play.replaceChildren(icon('pause')); play.setAttribute('aria-label', 'Pause');
    timer = setInterval(() => { pick(at + 1); if (at === old.length - 1) stop(); }, 850);
  } }, icon('play'));
  const scrub = h('div', { class: 'scrub' }, play, range);
  stage.addEventListener('click', () => { if (mode === 'time' && last) { stop(); openViewer(old, at, p => fmtDate(p.takenAt)); } });
  function pick(n) {
    const quick = at === n; at = n; range.value = n; range.style.setProperty('--x', n / Math.max(1, old.length - 1) * 100 + '%');
    const p = old[n], pic = level(src[n], effective(p), 'big');
    if (!quick) pic.classList.add('fresh');
    stage.replaceChildren(...[...stage.querySelectorAll('.level')].slice(-1), pic, h('span', { class: 'd', style: 'left:0' }, fmtDate(p.takenAt)));
    stage.style.aspectRatio = `${p.w}/${p.h}`; stage.style.touchAction = ''; graph?.select(p.id);
  }
  function compare() {
    stage.style.touchAction = 'none'; stage.style.aspectRatio = `${now.w}/${now.h}`;
    stage.replaceChildren(h('img', { src: src[old.indexOf(now)], alt: 'Latest photo' }), h('img', { class: 'a', src: src[old.indexOf(first)], alt: 'First photo' }), h('div', { class: 'cut' }),
      h('span', { class: 'd', style: 'left:0' }, day(first.takenAt)), h('span', { class: 'd', style: 'right:0' }, day(now.takenAt)),
      h('input', { type: 'range', min: 0, max: 100, value: 50, 'aria-label': 'Compare first and latest photo', oninput: e => stage.style.setProperty('--p', e.target.value + '%') }));
  }
  const shareBtn = h('button', { class: 'btn wide', hidden: true, onclick: guard(async () => {
    const [a, b] = await Promise.all([db.get('blobs', first.id), db.get('blobs', now.id)]), text = `${title(l)}${v != null ? `: ${v}% complete` : ''}`;
    await nat.shareImages([{ blob: await beforeAfter(first, a.full, now, b.full, text), name: `${nat.safeName(l.name)} before and now.jpg` }], text);
  }) }, icon('share'), 'Share before and now');
  const setMode = m => { mode = m; stop(); segs.forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m)); scrub.hidden = m !== 'time'; shareBtn.hidden = m !== 'compare'; m === 'time' ? pick(at) : compare(); };
  const segs = [['time', 'Time-lapse'], pair && ['compare', 'Before and now']].filter(Boolean).map(([m, t]) => h('button', { 'data-m': m, 'aria-pressed': m === mode, onclick: () => setMode(m) }, t));

  if (pts.length > 1) graph = chart(l, pts, pid => { if (mode !== 'time') setMode('time'); stop(); const n = old.findIndex(p => p.id === pid); if (n !== at) pick(n); });
  if (last) pick(at); else stage.append(level(null));

  const verdict = v == null ? null : v >= 100 ? 'Complete.' : diff == null ? (eta ? `At this pace, complete around ${day(eta)}.` : null)
    : `${diff <= -3 ? `${-diff}% behind plan.` : diff >= 3 ? `${diff}% ahead of plan.` : 'On plan.'}${eta ? ` At this pace, complete around ${day(eta)}.` : ''}`;
  const entries = ps.map((p, i) => { const e = effective(p), prev = progressOf(ps.slice(i + 1)); return h('button', { class: 'entry', onclick: () => go('photo', { id: p.id }) }, level(src[old.length - 1 - i], e, 'small'),
    h('div', {}, h('h3', {}, fmtDate(p.takenAt)), e != null && prev != null && e !== prev && h('p', { class: e > prev ? 'good' : 'soft' }, `${signed(e - prev)} points`),
      h('p', { class: 'soft' }, status(p)), (p.note || p.ai?.change || p.ai?.summary) && h('p', {}, p.note || p.ai.change || p.ai.summary))); });
  return { off: stop, node: h('div', {}, nav(l.name, l.activity, iconBtn('edit', 'Edit location', edit)), stage,
    h('div', { class: 'wrap tabbed' },
      ps.length > 1 && h('div', { class: 'sec', style: 'margin-top:14px' }, scrub, segs.length > 1 && h('div', { class: 'seg' }, segs), shareBtn),
      !last && h('p', { class: 'lead', style: 'margin-top:18px' }, 'Take the first photo from a spot you can return to. The next ones will line up with it.'),
      (verdict || graph) && h('section', { class: 'sec' }, verdict && h('p', { class: 'verdict' + (diff <= -3 && diff != null ? ' late' : '') }, verdict),
        graph && [graph.el, hasPlan(l) && h('div', { class: 'keys' }, h('span', {}, h('i'), 'Actual'), h('span', {}, h('i', { class: 'pl' }), 'Plan, straight line'))]),
      last && !hasPlan(l) && h('button', { class: 'btn wide', style: 'margin-top:18px', onclick: edit }, 'Add planned dates to compare'),
      last && h('section', { class: 'sec', style: 'gap:4px' }, h('h2', { style: 'margin-bottom:8px' }, 'Photos'), entries)),
    h('div', { class: 'tabs', style: 'grid-template-columns:1fr' }, h('button', { class: 'snap', 'aria-label': 'Take photo', onclick: () => go('camera', { locationId: id }) }, icon('cam')))) };
}

/* ---------- one photo ---------- */
async function photoScreen({ id }) {
  const p = await db.get('photos', id), b = await db.get('blobs', id);
  if (!p || !b) { back(); return; }
  const l = await db.get('locations', p.locationId), url = URL.createObjectURL(b.full), ai = p.ai || {};
  let v = effective(p);
  const num = h('span', {}), src = h('p', { class: 'soft' }, status(p));
  const paint = () => { num.replaceChildren(v == null ? 'Not set' : String(v), v == null ? '' : h('small', {}, '%')); range.style.setProperty('--x', (v || 0) + '%'); };
  const range = h('input', { type: 'range', class: 'bar', min: 0, max: 100, value: v ?? 0, 'aria-label': 'Percentage complete', oninput: () => { v = +range.value; paint(); }, onchange: guard(async () => {
    await db.patch('photos', id, { percent: v }); src.textContent = 'Set by you'; undo.hidden = ai.percent == null; saveRecords(); toast(`Progress set to ${v}%`);
  }) });
  const undo = h('button', { class: 'btn', hidden: p.percent == null || ai.percent == null, onclick: guard(async () => { await db.patch('photos', id, { percent: null }); saveRecords(); show(); }) }, `Use the AI figure, ${ai.percent}%`);
  paint();
  let saved = p.note || '';
  const saveNote = async () => { const n = note.value.trim(); if (n === saved) return; saved = n; await db.patch('photos', id, { note: n }); saveRecords(); return true; };
  const note = h('textarea', { value: saved, placeholder: 'Delays, plant on site, anything to remember', maxlength: 400, onchange: guard(async () => { if (await saveNote()) toast('Note saved'); }) });
  const ask = guard(async () => {
    if (!activeKey(await db.get('settings', 'ai'))) { await go('settings'); return toast('Turn on AI estimates first'); }
    await db.patch('photos', id, { ai: { status: 'pending' }, percent: null }); await show(); runQueue(onAI);
  });
  const zoom = async () => { const all = (await db.by('photos', 'location', p.locationId)).sort(newest).reverse(); openViewer(all, all.findIndex(q => q.id === id), q => fmtDate(q.takenAt)); };
  const share = guard(() => nat.shareImages([{ blob: b.full, name: `${nat.safeName(l.name)} ${dayKey(p.takenAt)}.jpg` }], `${title(l)}\n${fmtDate(p.takenAt)}${v != null ? `\nProgress: ${v}%` : ''}${note.value.trim() ? `\n${note.value.trim()}` : ''}`));
  return { off: () => { saveNote().catch(console.error); setTimeout(() => URL.revokeObjectURL(url), 600); }, node: h('div', {}, nav(l.name, l.activity, iconBtn('share', 'Share photo', share)),
    h('button', { class: 'shot', 'aria-label': 'Zoom photo', onclick: zoom }, h('img', { src: url, alt: `${title(l)}, ${fmtDate(p.takenAt)}`, style: `aspect-ratio:auto ${p.w}/${Math.round(p.h * 1.08)}` })),
    h('div', { class: 'wrap' },
      h('section', { class: 'sec', style: 'margin-top:22px;gap:4px' }, h('p', { class: 'bignum' + (v == null ? ' unset' : '') }, num), src, range, undo,
        ai.status === 'error' && h('p', { class: 'err' }, ai.message)),
      ai.attention && h('section', { class: 'sec note' }, h('h2', {}, 'Worth checking'), h('p', {}, ai.attention), h('p', { class: 'soft' }, 'Noticed by AI in this photo. It is not a safety inspection.')),
      (ai.summary || ai.change) && h('section', { class: 'sec' }, h('h2', {}, `What ${ai.by || 'the AI'} sees`), ai.change && h('p', { style: 'font-weight:600' }, ai.change), ai.summary && h('p', {}, ai.summary)),
      ai.status !== 'pending' && h('button', { class: 'btn wide', style: 'margin-top:16px', onclick: ask }, ai.status ? 'Estimate again' : 'Estimate with AI'),
      h('section', { class: 'sec' }, h('label', { class: 'f' }, h('h2', {}, 'Note'), note)),
      h('section', { class: 'sec', style: 'gap:2px' }, h('h2', { style: 'margin-bottom:6px' }, 'Record'), h('p', {}, fmtDate(p.takenAt)), h('p', {}, fmtGps(p.gps)),
        p.gps && h('a', { href: `https://www.google.com/maps/search/?api=1&query=${p.gps.lat},${p.gps.lng}`, target: '_blank', rel: 'noopener', style: 'color:var(--link);font-weight:600;padding:10px 0' }, 'Open in Maps')),
      h('div', { class: 'stack', style: 'margin-top:26px;gap:8px' }, h('button', { class: 'btn main wide', onclick: share }, icon('share'), 'Share to WhatsApp'),
        h('button', { class: 'btn bad wide', onclick: guard(async () => { if (confirm('Delete this photo? The copy in your Documents folder is removed too.')) { await deletePhotos([p]); back(); } }) }, 'Delete photo')))) };
}

/* ---------- camera ---------- */
const metres = (a, b) => { const k = Math.PI / 180, x = (b.lng - a.lng) * k * Math.cos((a.lat + b.lat) / 2 * k), y = (b.lat - a.lat) * k; return Math.hypot(x, y) * 6371000; };
async function camera({ locationId }) {
  const { project } = await currentProject();
  const rows = (await locationsOf(project.id)).sort((a, b) => a.l.name.localeCompare(b.l.name));
  const lastUsed = (await db.get('settings', 'lastLocation'))?.locationId;
  let loc = (rows.find(r => r.l.id === locationId) || rows.find(r => r.l.id === lastUsed) || rows[0]).l;

  const video = h('video', { autoplay: true, playsinline: true }); video.muted = true;
  const ghost = h('img', { class: 'ghost', alt: '', hidden: true, style: 'opacity:.35' });
  let stream, track, gps = null, busy = false, dead = false, watch, ghostOn = true, hasGhost = false;
  const name = h('b', {}), gpsLine = h('small', {}, 'Finding GPS'), blink = h('div', { class: 'blink' }), horizon = h('div', { class: 'horizon', hidden: true });
  let phone = 0, turn = 0, hold = 'auto', zoomCaps = null, zoomNow = 1;
  const lastBtn = h('button', { class: 'last', 'aria-label': 'Open last photo' });
  const slider = h('input', { type: 'range', class: 'bar', min: 0, max: 80, value: 35, style: `--x:${35 / .8}%`, 'aria-label': 'Previous photo strength', oninput: e => { ghost.style.opacity = e.target.value / 100; e.target.style.setProperty('--x', e.target.value / .8 + '%'); } });
  const ghostCtl = h('div', { class: 'ghostctl glass', hidden: true }, 'Last photo', slider);
  const ghostBtn = iconBtn('layers', 'Line up with last photo', () => { ghostOn = !ghostOn; paintGhost(); });
  const paintGhost = () => {
    ghostBtn.style.visibility = hasGhost ? '' : 'hidden'; ghostBtn.classList.toggle('on', ghostOn); ghostBtn.setAttribute('aria-pressed', ghostOn);
    ghost.hidden = ghostCtl.hidden = !(hasGhost && ghostOn);
  };
  const loadLast = async () => {
    const want = loc.id; name.textContent = title(loc);
    all = (await db.by('photos', 'location', want)).sort(newest), p = all[0], held = turn, side = Math.abs(turn) === 90;
    const like = all.find(q => wide(q) === side), src = p && await picture(p), over = like && await picture(like); // overlay only a photo taken the same way round
    if (want !== loc.id || held !== turn) return;
    hasGhost = !!like; if (like) ghost.src = over; ghost.classList.toggle('side', side); ghost.style.setProperty('--t', turn + 'deg'); paintGhost();
    lastBtn.classList.toggle('has', !!p);
    if (p) { lastBtn.replaceChildren(h('img', { src, alt: '' })); lastBtn.onclick = () => go('photo', { id: p.id }); }
  };
  const choose = () => {
    const near = r => { const g = r.ps.find(p => p.gps)?.gps; return gps && g ? metres(gps, g) : null; };
    const list = rows.map(r => ({ ...r, d: near(r) })).sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9));
    const d = sheet(h('h2', {}, 'Which location?'), h('div', {}, list.map(r => h('button', { class: 'pick', 'aria-current': r.l.id === loc.id ? 'true' : null, onclick: guard(async () => { d.close(); loc = r.l; await loadLast(); }) },
      r.src ? h('img', { src: r.src, alt: '' }) : h('span', { class: 'ph' }, icon('cam')), h('div', { class: 'grow' }, h('h3', {}, r.l.name), h('p', { class: 'soft' }, r.l.activity)),
      r.d != null && h('span', { class: 'soft' }, r.d < 1000 ? `${Math.round(r.d)} m` : `${(r.d / 1000).toFixed(1)} km`)))));
  };

  async function record(source, w, ht) {
    const l = loc, takenAt = new Date().toISOString(), id = db.uid();
    const fix = gps && Date.now() - gps.at < 120000 ? { lat: gps.lat, lng: gps.lng, acc: gps.acc } : null;
    const s = await db.get('settings', 'ai');
    const out = await composePhoto(source, w, ht, { project: project.name, location: l.name, activity: l.activity, takenAt, gps: fix });
    const d = new Date(takenAt), z = n => String(n).padStart(2, '0');
    const copyPath = `${nat.safeName(project.name)}/${nat.safeName(title(l))}/${dayKey(d)}_${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}_${id.slice(0, 4)}.jpg`;
    await db.addPhoto({ id, projectId: project.id, locationId: l.id, takenAt, gps: fix, w: out.w, h: out.h, percent: null, note: '', copyPath, ai: activeKey(s) ? { status: 'pending' } : null }, { full: out.full, thumb: out.thumb });
    await db.put('settings', { id: 'lastLocation', locationId: l.id });
    toast(`Saved to ${l.name}${fix ? '' : ' without GPS'}`, 5000, { label: 'Undo', run: guard(async () => { const p = await db.get('photos', id); if (p) await deletePhotos([p]); if (!dead) await loadLast(); toast('Photo removed'); }) });
    if (loc.id === l.id) await loadLast();
    nat.savePhotoCopy(copyPath, out.full).then(async () => { if (!await db.get('photos', id)) await nat.deletePhotoCopy(copyPath).catch(() => {}); saveRecords(); }).catch(e => { console.error(e); toast('Saved in the app, but the copy to Documents failed', 5000); });
    runQueue(onAI);
  }
  const shutter = h('button', { class: 'shutter', 'aria-label': 'Take photo', disabled: true, onclick: guard(async () => {
    if (busy || !video.videoWidth) return;
    busy = true; shutter.disabled = true;
    try {
      const c = uprightFrame(video, turn);
      navigator.vibrate?.(30); blink.classList.remove('go'); void blink.offsetWidth; blink.classList.add('go');
      await record(c, c.width, c.height);
    } finally { busy = false; shutter.disabled = false; }
  }) });
  let lit = false;
  const torch = iconBtn('torch', 'Torch', guard(async () => {
    await track.applyConstraints({ advanced: [{ torch: !lit }] });
    lit = !lit; torch.classList.toggle('on', lit); torch.setAttribute('aria-pressed', lit);
  }), { hidden: true, class: 'ico glass' });
  const zooms = h('div', { class: 'zooms glass', hidden: true, role: 'group', 'aria-label': 'Zoom' });
  const setZoom = guard(async n => {
    zoomNow = Math.max(zoomCaps.min, Math.min(zoomCaps.max, n));
    [...zooms.children].forEach(b => b.setAttribute('aria-pressed', Math.abs(b.dataset.z - zoomNow) < .05));
    await track.applyConstraints({ advanced: [{ zoom: zoomNow }] });
  });
  function setZooms(z) {
    zoomCaps = z || null; zoomNow = 1;
    const steps = z ? [z.min < .9 ? Math.max(z.min, .5) : null, 1, 2, 4].filter(n => n && n >= z.min && n <= z.max) : [];
    zooms.hidden = steps.length < 2;
    zooms.replaceChildren(...steps.map(n => h('button', { 'data-z': n, 'aria-pressed': n === 1, 'aria-label': `Zoom ${+n.toFixed(1)} times`, onclick: () => setZoom(n) }, `${+n.toFixed(1)}×`)));
  }
  const holdBtn = h('button', { class: 'hold glass', onclick: () => { hold = { auto: 'landscape', landscape: 'portrait', portrait: 'auto' }[hold]; applyTurn(); } });
  function applyTurn() {
    const next = hold === 'auto' ? phone : hold === 'portrait' ? 0 : Math.abs(phone) === 90 ? phone : 90;
    const side = Math.abs(next) === 90, text = hold === 'auto' ? `Auto: ${side ? 'landscape' : 'portrait'}` : hold === 'landscape' ? 'Landscape' : 'Portrait';
    if (holdBtn.dataset.t !== text) { holdBtn.dataset.t = text; holdBtn.replaceChildren(icon('turn'), text); holdBtn.setAttribute('aria-label', `Photo direction: ${text}. Change`); }
    if (next === turn) return;
    turn = next; node.style.setProperty('--turn', turn + 'deg'); loadLast().catch(console.error);
  }
  const stopTurn = watchTurn(m => {
    if (m.turn !== phone) { phone = m.turn; applyTurn(); }
    horizon.hidden = m.flat; if (m.flat) return;
    horizon.style.setProperty('--r', (phone + m.lean).toFixed(1) + 'deg'); horizon.classList.toggle('flat', Math.abs(m.lean) < 1);
  });
  // Pinch on the picture to zoom.
  const touch = new Map(); let pinch, waiting;
  const gap = () => { const [a, b] = [...touch.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const lift = e => { touch.delete(e.pointerId); pinch = null; };

  const node = h('div', { class: 'cam' }, h('div', { class: 'view', onpointerdown: e => { if (e.target.closest('button,input')) return; touch.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (touch.size === 2) pinch = { d: gap(), z: zoomNow }; }, onpointermove: e => {
      if (!touch.has(e.pointerId)) return; touch.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!pinch || !zoomCaps || waiting) return; waiting = true; setZoom(pinch.z * gap() / pinch.d).finally(() => { waiting = false; });
    }, onpointerup: lift, onpointercancel: lift }, video, ghost, horizon, blink,
    h('div', { class: 'camtop' }, iconBtn('back', 'Back', back, { class: 'ico glass' }), h('button', { class: 'where glass', 'aria-label': 'Change location', onclick: choose }, h('span', { class: 'grow' }, name, gpsLine), icon('down')), torch),
    h('div', { class: 'camlow' }, ghostCtl, h('div', { class: 'row' }, zooms, holdBtn))),
    h('div', { class: 'deck' }, lastBtn, shutter, ghostBtn));

  const fallback = why => {
    const file = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, onchange: guard(async e => {
      const f = e.target.files[0]; if (!f) return;
      const bmp = await createImageBitmap(f); await record(bmp, bmp.width, bmp.height); bmp.close(); e.target.value = '';
    }) });
    node.append(h('div', { class: 'msg' }, h('h2', {}, 'Camera preview is off'), h('p', {}, why), file,
      h('button', { class: 'btn main', onclick: () => file.click() }, 'Use the phone’s camera app'), h('button', { class: 'btn', onclick: show }, 'Try again')));
  };
  async function start() {
    if (dead || document.hidden) return;
    try {
      stream?.getTracks().forEach(t => t.stop());
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 }, zoom: true } });
      if (dead) { s.getTracks().forEach(t => t.stop()); return; }
      stream = s; track = s.getVideoTracks()[0]; video.srcObject = s; await video.play();
      shutter.disabled = false; lit = false; torch.classList.remove('on');
      const can = track.getCapabilities?.() || {}; torch.hidden = !can.torch; setZooms(can.zoom);
    } catch (e) {
      if (dead) return;
      console.error(e);
      if (!node.querySelector('.msg')) fallback(e.name === 'NotAllowedError' ? 'Allow camera access for Site Progress in Android Settings > Apps > Site Progress > Permissions.' : 'The camera could not be opened. Another app may be using it.');
    }
  }
  const vis = () => { if (document.hidden) stream?.getTracks().forEach(t => t.stop()); else start(); };
  document.addEventListener('visibilitychange', vis);
  // Ask for the camera first, then GPS: Android shows one permission prompt at a time.
  start().finally(() => {
    if (dead) return;
    if (!navigator.geolocation) { gpsLine.textContent = 'GPS not available'; return; }
    watch = navigator.geolocation.watchPosition(
      g => { gps = { lat: g.coords.latitude, lng: g.coords.longitude, acc: g.coords.accuracy, at: Date.now() }; gpsLine.textContent = `GPS accurate to ${Math.round(gps.acc)} m`; },
      e => { if (!gps) gpsLine.textContent = e.code === 1 ? 'GPS is off: allow location for this app' : 'No GPS signal yet'; },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 });
  });
  applyTurn(); await loadLast();
  return { node, off: () => { dead = true; stopTurn(); document.removeEventListener('visibilitychange', vis); stream?.getTracks().forEach(t => t.stop()); if (watch != null) navigator.geolocation.clearWatch(watch); } };
}

/* ---------- settings ---------- */
const SERVICES = {
  gemini: { field: 'geminiKey', name: 'Google Gemini (free)', key: 'Google API key', eg: 'AQ.… or AIza…',
    about: 'Free up to a daily limit. Photos over the limit wait and are checked later. Google may use free-tier photos to improve its products, so do not use it for confidential sites. Get a key at aistudio.google.com.' },
  claude: { field: 'key', name: 'Anthropic Claude (paid)', key: 'Anthropic API key', eg: 'sk-ant-…',
    about: 'You pay Anthropic for each photo. Set a monthly spending limit. Get a key at platform.claude.com.' }
};
async function settings() {
  const s = await db.get('settings', 'ai') || { id: 'ai', on: false };
  let who = provider(s);
  const keys = { gemini: s.geminiKey || '', claude: s.key || '' };
  const key = h('input', { type: 'password', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', oninput: () => { keys[who] = key.value.trim(); } });
  const on = h('input', { type: 'checkbox', checked: s.on });
  const about = h('p', {}), keyName = h('span', {}), msg = h('p', { role: 'status' });
  const paint = () => { const v = SERVICES[who]; about.textContent = v.about; keyName.textContent = v.key; key.placeholder = v.eg; key.value = keys[who]; msg.textContent = ''; };
  const radios = Object.entries(SERVICES).map(([id, v]) => h('label', { class: 'check' },
    h('input', { type: 'radio', name: 'service', value: id, checked: id === who, onchange: () => { who = id; paint(); } }), v.name));
  paint();
  const photos = await db.all('photos'), use = await navigator.storage?.estimate?.().catch(() => null);
  const save = guard(async e => {
    const btn = e.currentTarget;
    let next = { ...s, id: 'ai', on: on.checked, provider: who, key: keys.claude, geminiKey: keys.gemini };
    msg.className = 'err';
    if (next.on && !keys[who]) { msg.textContent = 'Paste your API key to turn on AI estimates.'; return; }
    if (next.on) {
      btn.disabled = true; msg.className = 'soft'; msg.textContent = 'Checking the key…';
      try { next = { ...next, ...await testKey(next) }; }
      catch (x) {
        if (!x.retry) { msg.className = 'err'; msg.textContent = x.message || 'The key could not be checked.'; return; }
        toast(x.limit ? 'Saved. The free limit is used up for now, so photos will wait.' : 'No connection, so the key was saved but not checked', 4000);
      } finally { btn.disabled = false; }
    }
    await db.put('settings', next);
    msg.className = 'soft'; msg.textContent = next.on ? 'AI estimates are on. New photos are assessed automatically.' : 'Saved. AI estimates are off.';
    runQueue(onAI);
  });
  return { node: h('div', {}, nav('Settings'), h('div', { class: 'wrap' },
    h('section', { class: 'stack', style: 'margin-top:12px' }, h('h1', {}, 'AI estimates'),
      h('p', {}, 'Each new photo, plus the previous one from the same location, is sent to the service you choose, which estimates the percentage complete.'),
      h('label', { class: 'check' }, on, 'Estimate progress automatically'),
      h('div', { role: 'radiogroup', 'aria-label': 'AI service' }, radios), about,
      h('label', { class: 'f' }, keyName, h('small', {}, 'Stored only on this phone.'), key),
      h('button', { class: 'btn main wide', onclick: save }, 'Save'), msg),
    h('section', { class: 'sec', style: 'margin-top:44px' }, h('h2', {}, 'Storage'),
      h('p', {}, `${photos.length} photo${photos.length === 1 ? '' : 's'}${use?.usage ? `, using ${(use.usage / 1048576).toFixed(0)} MB` : ''}.`),
      h('p', { class: 'soft' }, 'Copies are kept in Documents/SiteProgress on this phone. Back that folder up: uninstalling the app erases its timelines.')))) };
}

/* ---------- background work ---------- */
async function onAI(id) {
  saveRecords();
  if (route.name === 'camera') {
    const p = await db.get('photos', id);
    if (p?.ai?.status !== 'done') return;
    const l = await db.get('locations', p.locationId);
    toast(p.ai.percent == null ? `${l.name}: AI could not judge this photo` : `${l.name}: about ${p.ai.percent}% complete`, 4500);
    return;
  }
  if (document.querySelector('dialog[open]')) return;
  const busy = /INPUT|TEXTAREA/.test(document.activeElement?.tagName);
  if (['home', 'diary', 'location'].includes(route.name) || (route.name === 'photo' && route.id === id && !busy)) show();
}
/** Plain-text copy of all records beside the photos, never including the API key. */
let recT;
function saveRecords() {
  if (!nat.isNative) return;
  clearTimeout(recT);
  recT = setTimeout(async () => {
    try {
      let inst = await db.get('settings', 'install');
      if (!inst) { inst = { id: 'install', tag: db.uid().slice(0, 8) }; await db.put('settings', inst); }
      const [projects, locations, photos] = await Promise.all(['projects', 'locations', 'photos'].map(db.all));
      await nat.saveText(`records-${inst.tag}.json`, JSON.stringify({ projects, locations, photos }, null, 1));
    } catch (e) { console.error('records copy', e); }
  }, 1500);
}
addEventListener('online', () => runQueue(onAI));
nat.onResume(() => runQueue(onAI));
navigator.storage?.persist?.().catch(() => {});
history.replaceState(route, '');
show(); runQueue(onAI);
