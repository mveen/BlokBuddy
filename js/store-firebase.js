// Real accounts: Firebase Authentication (e-mail + password) and Firestore.
// Each user only ever reads and writes below users/{uid}/ (firestore.rules enforces that).
// The Firebase SDK is served from this site (vendor/firebase), not from Google's CDN.
import { initializeApp } from '../vendor/firebase/firebase-app.js';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, connectAuthEmulator,
} from '../vendor/firebase/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, getDoc, getDocs, setDoc, writeBatch, connectFirestoreEmulator,
} from '../vendor/firebase/firebase-firestore.js';
import { loginEmail, displayName } from './login-name.js';

// emulator: { auth: 'http://localhost:9099', firestore: ['localhost', 8180] } (only for the browser tests)
export function createFirebaseStore(config, loginDomain, emulator = null) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  if (emulator) connectAuthEmulator(auth, emulator.auth, { disableWarnings: true });
  let db;
  try {
    // Offline copy in the browser: the sets still open without internet.
    db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  } catch {
    db = initializeFirestore(app, {});
  }
  if (emulator) connectFirestoreEmulator(db, ...emulator.firestore);
  const toUser = u => (u ? { uid: u.uid, name: displayName(u) } : null);
  const setsCol = uid => collection(db, 'users', uid, 'sets');

  return {
    mode: 'firebase',
    onUser(cb) { return onAuthStateChanged(auth, u => cb(toUser(u))); },
    currentUser() { return toUser(auth.currentUser); },
    async signIn(name, password) {
      const email = loginEmail(name, loginDomain);
      if (!email) throw Object.assign(new Error('empty'), { code: 'auth/missing-name' });
      await signInWithEmailAndPassword(auth, email, password);
    },
    async signOut() { await signOut(auth); },
    async listSets(uid) {
      const snap = await getDocs(setsCol(uid));
      return snap.docs.map(d => d.data()).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
    },
    async getSet(uid, id) {
      const snap = await getDoc(doc(db, 'users', uid, 'sets', id));
      return snap.exists() ? snap.data() : null;
    },
    async saveSet(uid, set) { await setDoc(doc(db, 'users', uid, 'sets', set.id), JSON.parse(JSON.stringify(set))); },
    async deleteSet(uid, id) {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'users', uid, 'sets', id));
      batch.delete(doc(db, 'users', uid, 'progress', id));
      await batch.commit();
    },
    async getProgress(uid, setId) {
      const snap = await getDoc(doc(db, 'users', uid, 'progress', setId));
      return snap.exists() ? snap.data() : null;
    },
    async saveProgress(uid, setId, progress) { await setDoc(doc(db, 'users', uid, 'progress', setId), JSON.parse(JSON.stringify(progress))); },
  };
}

