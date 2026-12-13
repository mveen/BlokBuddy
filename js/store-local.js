// Demo mode: everything is kept in this browser (localStorage). Used when no
// Firebase project is filled in (js/firebase-config.js), and by the tests.
// Same interface as store-firebase.js.

const KEY = 'blokbuddy.demo.v1';

export function createLocalStore(storage = globalThis.localStorage) {
  const read = () => {
    try { return JSON.parse(storage.getItem(KEY)) || { users: {}, current: null }; }
    catch { return { users: {}, current: null }; }
  };
  const write = db => storage.setItem(KEY, JSON.stringify(db));
  const listeners = new Set();
  const userOf = (db) => db.current && db.users[db.current] ? { uid: db.current, name: db.users[db.current].name } : null;
  const emit = () => { const u = userOf(read()); listeners.forEach(cb => cb(u)); };
  const userData = (db, uid) => {
    if (!db.users[uid]) throw new Error('not-signed-in');
    db.users[uid].sets ??= {};
    db.users[uid].progress ??= {};
    return db.users[uid];
  };

  return {
    mode: 'demo',
    onUser(cb) { listeners.add(cb); queueMicrotask(() => cb(userOf(read()))); return () => listeners.delete(cb); },
    currentUser() { return userOf(read()); },
    // Demo: the name is the profile; there is no password.
    async signIn(name) {
      const clean = String(name ?? '').trim();
      if (!clean) throw Object.assign(new Error('empty'), { code: 'auth/missing-name' });
      const uid = 'demo-' + clean.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const db = read();
      db.users[uid] ??= { name: clean[0].toUpperCase() + clean.slice(1), sets: {}, progress: {} };
      db.current = uid;
      write(db);
      emit();
    },
    async signOut() { const db = read(); db.current = null; write(db); emit(); },
    profiles() { const db = read(); return Object.entries(db.users).map(([uid, u]) => ({ uid, name: u.name })); },
    async listSets(uid) {
      const sets = Object.values(userData(read(), uid).sets);
      return sets.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
    },
    async getSet(uid, id) { return userData(read(), uid).sets[id] ?? null; },
    async saveSet(uid, set) {
      const db = read();
      userData(db, uid).sets[set.id] = JSON.parse(JSON.stringify(set));
      write(db);
    },
    async deleteSet(uid, id) {
      const db = read();
      const u = userData(db, uid);
      delete u.sets[id];
      delete u.progress[id];
      write(db);
    },
    async getProgress(uid, setId) { return userData(read(), uid).progress[setId] ?? null; },
    async saveProgress(uid, setId, progress) {
      const db = read();
      userData(db, uid).progress[setId] = JSON.parse(JSON.stringify(progress));
      write(db);
    },
  };
}
