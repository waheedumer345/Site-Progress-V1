const jpeg = (c, q) => new Promise((ok, bad) => c.toBlob(b => b ? ok(b) : bad(new Error('Could not encode photo')), 'image/jpeg', q));
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) });

function fit(ctx, text, max) {
  if (ctx.measureText(text).width <= max) return text;
  while (text.length > 1 && ctx.measureText(text + '…').width > max) text = text.slice(0, -1);
  return text + '…';
}

export const fmtGps = g => g ? `${g.lat.toFixed(6)}, ${g.lng.toFixed(6)} (±${Math.round(g.acc)} m)` : 'GPS not available';
export const fmtDate = iso => new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Stamp goes in a strip BELOW the picture, so it never hides any of the work. */
export async function composePhoto(source, sw, sh, info) {
  const k = Math.min(1, 2560 / Math.max(sw, sh));
  const w = Math.round(sw * k), h = Math.round(sh * k);
  const fs = Math.round(w > h ? w * .021 : w * .026), pad = Math.round(fs * .9);
  const bar = Math.round(fs * 1.15 + fs * 1.45 * 2 + pad * 2);
  await Promise.all(['700 20px Barlow', '500 20px Barlow'].map(f => document.fonts.load(f))).catch(() => {});
  const c = canvas(w, h + bar), x = c.getContext('2d');
  x.drawImage(source, 0, 0, w, h);
  x.fillStyle = '#0E2148'; x.fillRect(0, h, w, bar);
  x.fillStyle = '#1550E6'; x.fillRect(0, h, Math.round(pad * .4), bar);
  x.textBaseline = 'top';
  const left = Math.round(pad * 1.4), max = w - left - pad;
  let y = h + pad;
  x.fillStyle = '#fff'; x.font = `700 ${Math.round(fs * 1.2)}px Barlow, sans-serif`;
  x.fillText(fit(x, [info.location, info.activity].filter(Boolean).join(' – '), max), left, y);
  y += fs * 1.65; x.font = `500 ${fs}px Barlow, sans-serif`; x.fillStyle = '#D5DEF3';
  x.fillText(fit(x, `${fmtDate(info.takenAt)}   ${info.project}`, max), left, y);
  y += fs * 1.45;
  x.fillText(fit(x, fmtGps(info.gps), max), left, y);
  const full = await jpeg(c, .88);
  const t = 320 / Math.min(w, h), tc = canvas(w * t, h * t);
  tc.getContext('2d').drawImage(c, 0, 0, w, h, 0, 0, tc.width, tc.height);
  return { full, thumb: await jpeg(tc, .8), w, h };
}

/** Just the picture, without the stamp strip. */
export async function pictureOnly(photo, blob, maxEdge = 1600) {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, maxEdge / Math.max(photo.w, photo.h));
  const c = canvas(photo.w * k, photo.h * k);
  c.getContext('2d').drawImage(bmp, 0, 0, photo.w, photo.h, 0, 0, c.width, c.height);
  bmp.close();
  return c;
}
export const forAI = async (photo, blob) => jpeg(await pictureOnly(photo, blob, 1280), .82);

/** Landscape pairs are stacked, portrait pairs sit side by side, so both stay readable in a chat. */
export async function beforeAfter(a, aBlob, b, bBlob, title) {
  const gap = 12, strip = 76, foot = 84, wide = b.w > b.h;
  const cs = [await pictureOnly(a, aBlob), await pictureOnly(b, bBlob)];
  const size = cs.map(c => wide ? [1440, Math.round(c.height * 1440 / c.width)] : [Math.round(c.width * 1280 / c.height), 1280]);
  const W = wide ? 1440 : size[0][0] + gap + size[1][0], H = wide ? size[0][1] + size[1][1] + strip * 2 + foot : 1280 + strip + foot;
  const c = canvas(W, H), x = c.getContext('2d');
  await document.fonts.load('700 36px Barlow').catch(() => {});
  x.fillStyle = '#0E2148'; x.fillRect(0, 0, W, H); x.textBaseline = 'middle';
  let px = 0, py = 0;
  cs.forEach((im, i) => {
    const [w, h] = size[i];
    x.drawImage(im, px, py, w, h);
    x.fillStyle = '#A9C1FF'; x.font = '700 36px Barlow, sans-serif';
    x.fillText(fit(x, (i ? 'Now: ' : 'Before: ') + fmtDate((i ? b : a).takenAt), w - 48), px + 24, py + h + strip / 2 + 4);
    if (wide) py += h + strip; else px += w + gap;
  });
  x.fillStyle = '#fff'; x.font = '500 38px Barlow, sans-serif';
  x.fillText(fit(x, title, W - 48), 24, H - foot / 2 - 4);
  return jpeg(c, .88);
}
