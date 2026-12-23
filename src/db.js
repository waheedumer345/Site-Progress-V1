// On-device storage. Every record has a unique id and an updatedAt time so a team sync can be added later.
let dbp;
const open = () => dbp ??= new Promise((ok, bad) => {
  const r = indexedDB.open('site-progress', 1);
  r.onupgradeneeded = () => {
    const d = r.result;
    d.createObjectStore('projects', { keyPath: 'id' });
    d.createObjectStore('locations', { keyPath: 'id' }).createIndex('project', 'projectId');
    d.createObjectStore('photos', { keyPath: 'id' }).createIndex('location', 'locationId');
    d.createObjectStore('blobs', { keyPath: 'id' });
    d.createObjectStore('settings', { keyPath: 'id' });
  };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => bad(r.error);
});
async function run(stores, mode, fn) {
  const tx = (await open()).transaction(stores, mode);
  return new Promise((ok, bad) => {
    const req = fn(tx);
    tx.oncomplete = () => ok(req?.result);
    tx.onerror = tx.onabort = () => bad(tx.error);
  });
}
const stamp = v => ({ ...v, updatedAt: new Date().toISOString() });

export const uid = () => crypto.randomUUID();
export const get = (s, id) => run([s], 'readonly', t => t.objectStore(s).get(id));
export const all = s => run([s], 'readonly', t => t.objectStore(s).getAll());
export const by = (s, index, v) => run([s], 'readonly', t => t.objectStore(s).index(index).getAll(v));
export const put = (s, v) => run([s], 'readwrite', t => t.objectStore(s).put(stamp(v)));

/** Change only the given fields, so a slow AI result can never overwrite a note typed meanwhile. */
export const patch = (s, id, fields) => run([s], 'readwrite', t => {
  const st = t.objectStore(s), r = st.get(id);
  r.onsuccess = () => { if (r.result) st.put(stamp({ ...r.result, ...fields })); };
});
/** The photo and its record are written together or not at all. */
export const addPhoto = (photo, blobs) => run(['photos', 'blobs'], 'readwrite', t => {
  t.objectStore('photos').put(stamp(photo));
  t.objectStore('blobs').put({ id: photo.id, ...blobs });
});
export const removePhotos = ids => run(['photos', 'blobs'], 'readwrite', t => {
  for (const id of ids) { t.objectStore('photos').delete(id); t.objectStore('blobs').delete(id); }
});
export const remove = (s, id) => run([s], 'readwrite', t => { t.objectStore(s).delete(id); });
