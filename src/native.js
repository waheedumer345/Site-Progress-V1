// Bridges to Android features. In a desktop browser these fall back or do nothing.
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export const isNative = Capacitor.isNativePlatform();

const toBase64 = blob => new Promise((ok, bad) => {
  const r = new FileReader();
  r.onload = () => ok(r.result.split(',')[1]);
  r.onerror = () => bad(r.error);
  r.readAsDataURL(blob);
});
export { toBase64 };

export const safeName = s => (s || '').replace(/[^\p{L}\p{N} _-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Untitled';

/** Copy a photo into Documents/SiteProgress so it survives outside the app. */
export async function savePhotoCopy(path, blob) {
  if (!isNative) return false;
  await Filesystem.writeFile({ path: 'SiteProgress/' + path, data: await toBase64(blob), directory: Directory.Documents, recursive: true });
  return true;
}
export async function deletePhotoCopy(path) {
  if (isNative && path) await Filesystem.deleteFile({ path: 'SiteProgress/' + path, directory: Directory.Documents });
}
export async function saveText(path, text) {
  if (!isNative) return;
  await Filesystem.writeFile({ path: 'SiteProgress/' + path, data: text, directory: Directory.Documents, encoding: Encoding.UTF8, recursive: true });
}

/** Open Android's share sheet (WhatsApp, email, Drive...). items: [{ blob, name }] */
export async function shareImages(items, text) {
  if (isNative) {
    await Filesystem.rmdir({ path: 'share', directory: Directory.Cache, recursive: true }).catch(() => {});
    const files = [];
    for (const { blob, name } of items) files.push((await Filesystem.writeFile({ path: 'share/' + name, data: await toBase64(blob), directory: Directory.Cache, recursive: true })).uri);
    await Share.share({ text, files });
    return;
  }
  const files = items.map(i => new File([i.blob], i.name, { type: 'image/jpeg' }));
  if (navigator.canShare?.({ files })) return navigator.share({ files, text });
  for (const i of items) { const a = document.createElement('a'); a.href = URL.createObjectURL(i.blob); a.download = i.name; a.click(); }
}
/** White status bar icons over the camera, dark ones elsewhere. */
export function darkScreen(on) {
  if (isNative) SystemBars.setStyle({ style: on ? SystemBarsStyle.Dark : SystemBarsStyle.Default }).catch(() => {});
}

export function onAndroidBack(fn) {
  if (isNative) App.addListener('backButton', () => { if (!fn()) App.exitApp(); });
}
export function onResume(fn) {
  if (isNative) App.addListener('resume', fn);
}
