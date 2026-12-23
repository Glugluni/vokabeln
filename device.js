// Ersetzt die Claude-Dienste: Karten liegen in IndexedDB auf dem Gerät, Vorlesen übernimmt die Stimme des iPhones.
window.VK_OFFLINE = true;
// Dort wird gescannt. Die Seite ist privat und öffnet sich nur mit dem Claude-Konto der Besitzerin oder des Besitzers.
window.VK_SCAN = 'https://claude.ai/artifact/WVV5TrgqzzAdQLtnMzrwg2';
{
  const open = new Promise((ok, no) => {
    const r = indexedDB.open('vokabeln', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('docs');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  const docs = new Map();
  const loaded = open.then(db => new Promise((ok, no) => {
    const c = db.transaction('docs').objectStore('docs').openCursor();
    c.onsuccess = () => { const x = c.result; if (!x) return ok(); docs.set(x.key, x.value); x.continue(); };
    c.onerror = () => no(c.error);
  }));
  // Erst speichern, dann anzeigen: gelöst wird nur, wenn das Gerät den Schreibvorgang bestätigt hat.
  const write = async (id, doc) => {
    const db = await open;
    await new Promise((ok, no) => {
      const t = db.transaction('docs', 'readwrite'), s = t.objectStore('docs');
      doc ? s.put(doc, id) : s.delete(id);
      t.oncomplete = ok; t.onerror = t.onabort = () => no({ code: 'unavailable' });
    });
    doc ? docs.set(id, doc) : docs.delete(id);
    fire();
  };
  let listener;
  const fire = () => listener?.({ empty: !docs.size, metadata: { fromCache: false }, docs: [...docs].map(([id, d]) => ({ id, data: () => d })) });
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = isObj(b[k]) ? merge(isObj(o[k]) ? o[k] : {}, b[k]) : b[k]; return o; };
  const collection = () => ({
    onSnapshot(next, error) { listener = next; loaded.then(fire, () => error({ code: 'revoked' })); },
    doc(id = 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)) {
      return {
        id,
        get: async () => (await loaded, { exists: docs.has(id) }),
        set: d => write(id, d),
        update: async d => { if (!docs.has(id)) throw { code: 'invalid_argument' }; await write(id, merge(docs.get(id), d)); },
        delete: () => write(id, null),
      };
    },
  });
  const tts = 'speechSynthesis' in window ? {
    speak: async (text, o = {}) => {
      const u = new SpeechSynthesisUtterance(text);
      if (o.language) u.lang = o.language;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    },
  } : null;
  const services = { db: { collection }, user: { id: async () => 'ich' }, tts };
  window.claude = { use: async name => services[name] ?? null };
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
