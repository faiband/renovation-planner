// Speicherung in eine lokale JSON-Datei über die File System Access API (Chrome / Edge),
// ohne Server. Das Datei-Handle wird in IndexedDB gemerkt, damit die App die Datei beim
// nächsten Start wiederfindet (der Browser fragt dann einmal nach der Berechtigung).
window.FileStore = (() => {
  'use strict';

  const supported = 'showSaveFilePicker' in window && 'showOpenFilePicker' in window;
  const DB = 'bauprogramm-efh', STORE = 'handles', KEY = 'datafile';
  const PICKER = { types: [{ description: 'Bauprogramm (JSON)', accept: { 'application/json': ['.json'] } }], id: 'bauprogramm' };

  let handle = null;
  let lastModified = 0;          // Zeitstempel der Datei nach unserem letzten Lesen/Schreiben
  let pending = null;            // zu schreibender Inhalt (Debounce)
  let timer = null;
  let chain = Promise.resolve(); // Schreibvorgänge nacheinander
  let status = { state: supported ? 'none' : 'unsupported', name: '', savedAt: null, error: '' };
  const listeners = [];

  const setStatus = (patch) => { status = { ...status, ...patch }; listeners.forEach((fn) => fn(status)); };

  // ---- IndexedDB (nur für das Datei-Handle) ----
  function idb(mode, fn) {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open(DB, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        try {
          const tx = open.result.transaction(STORE, mode);
          const req = fn(tx.objectStore(STORE));
          tx.oncomplete = () => { open.result.close(); resolve(req && req.result); };
          tx.onerror = tx.onabort = () => { open.result.close(); reject(tx.error); };
        } catch (err) { open.result.close(); reject(err); }
      };
    });
  }
  // Fehler hier sind nicht fatal: dann wird die Datei nur für diese Sitzung verwendet.
  const rememberHandle = (h) => idb('readwrite', (s) => (h ? s.put(h, KEY) : s.delete(KEY)))
    .catch((err) => console.warn('Datei-Handle konnte nicht gemerkt werden:', err));
  const recallHandle = () => idb('readonly', (s) => s.get(KEY)).catch(() => null);

  // ---- Lesen / Schreiben ----
  function parse(text) {
    if (!text.trim()) return null; // neue, leere Datei
    const data = JSON.parse(text);
    if (!data || !Array.isArray(data.tasks)) throw new Error('Die Datei enthält kein Bauprogramm.');
    delete data.savedAt;
    return data;
  }
  async function readFile() {
    const file = await handle.getFile();
    lastModified = file.lastModified;
    return parse(await file.text());
  }
  async function writeNow(data) {
    const file = await handle.getFile();
    if (lastModified && file.lastModified !== lastModified) {
      const ok = confirm(`Die Datei «${handle.name}» wurde ausserhalb dieser Seite geändert (z.B. in einem anderen Fenster).\n\n` +
        'OK = trotzdem mit dem aktuellen Stand überschreiben\nAbbrechen = nicht speichern und Datei neu laden');
      if (!ok) { onExternalChange && onExternalChange(await readFile()); return; }
    }
    const w = await handle.createWritable(); // schreibt in Temp-Datei, ersetzt beim close() atomar
    await w.write(JSON.stringify({ ...data, savedAt: new Date().toISOString() }, null, 1));
    await w.close();
    lastModified = (await handle.getFile()).lastModified;
    setStatus({ state: 'saved', savedAt: new Date(), error: '' });
  }
  function flush() {
    clearTimeout(timer);
    if (!pending || !handle) return chain;
    const data = pending;
    pending = null;
    chain = chain.then(() => writeNow(data)).catch((err) => {
      setStatus({ state: 'error', error: err.message });
      console.error(err);
    });
    return chain;
  }

  let onExternalChange = null;

  return {
    supported,
    get status() { return status; },
    get connected() { return !!handle && (status.state === 'saved' || status.state === 'dirty'); },
    onStatus(fn) { listeners.push(fn); fn(status); },
    onExternal(fn) { onExternalChange = fn; },

    /** Beim Start: gemerkte Datei suchen. Liefert {data} bei erteilter Berechtigung, {needsPermission:name} sonst. */
    async init() {
      if (!supported) return {};
      const h = await recallHandle();
      if (!h) return {};
      handle = h;
      if ((await h.queryPermission({ mode: 'readwrite' })) === 'granted') {
        try {
          const data = await readFile();
          setStatus({ state: 'saved', name: h.name, savedAt: new Date(lastModified) });
          return { data };
        } catch (err) { setStatus({ state: 'error', name: h.name, error: err.message }); return {}; }
      }
      setStatus({ state: 'permission', name: h.name });
      return { needsPermission: h.name };
    },

    /** Berechtigung für die gemerkte Datei erneut einholen (braucht Klick) und Inhalt lesen. */
    async reconnect() {
      if ((await handle.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error('Zugriff verweigert');
      const data = await readFile();
      setStatus({ state: 'saved', name: handle.name, savedAt: new Date(lastModified) });
      return data;
    },

    /** Bestehende Datei öffnen; liefert deren Inhalt (null = leere Datei). */
    async open() {
      const [h] = await window.showOpenFilePicker({ ...PICKER, multiple: false });
      if ((await h.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error('Schreibzugriff verweigert');
      const prev = handle;
      handle = h;
      try {
        const data = await readFile();
        await rememberHandle(h);
        setStatus({ state: 'saved', name: h.name, savedAt: new Date(lastModified), error: '' });
        return data;
      } catch (err) { handle = prev; throw err; }
    },

    /** Neue Datei anlegen und aktuellen Stand hineinschreiben. */
    async create(data) {
      const h = await window.showSaveFilePicker({ ...PICKER, suggestedName: 'bauprogramm.json' });
      await flush();
      handle = h;
      lastModified = 0;
      await rememberHandle(h);
      setStatus({ name: h.name });
      await writeNow(data);
    },

    async disconnect() {
      await flush();
      handle = null;
      lastModified = 0;
      await rememberHandle(null);
      setStatus({ state: 'none', name: '', savedAt: null, error: '' });
    },

    /** Änderung vormerken; wird kurz verzögert geschrieben. */
    save(data) {
      if (!handle || status.state === 'permission' || status.state === 'unsupported') return;
      pending = JSON.parse(JSON.stringify(data));
      setStatus({ state: 'dirty' });
      clearTimeout(timer);
      timer = setTimeout(flush, 400);
    },
    flush,
    get dirty() { return !!pending; },

    /** Prüfen, ob die Datei extern geändert wurde (z.B. beim Zurückkehren ins Fenster). */
    async checkExternal() {
      if (!handle || pending || !['saved', 'error'].includes(status.state)) return null;
      try {
        const file = await handle.getFile();
        if (file.lastModified === lastModified) return null;
        lastModified = file.lastModified;
        return parse(await file.text());
      } catch { return null; }
    },
  };
})();
