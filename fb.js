// KChat ↔ Firebase bridge. Gives the app the same db / presence / download helpers
// it uses everywhere, backed by Firebase Auth + Cloud Firestore.  made by kevltn
import { firebaseConfig, siteAdmins, maintenance } from './config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { initializeAuth, browserSessionPersistence, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged,
  updatePassword, reauthenticateWithCredential, EmailAuthProvider } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc, onSnapshot,
  query, where, orderBy, limit, FieldPath, deleteField, arrayUnion } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const app = initializeApp(firebaseConfig);
// login only lasts while the tab is open: close the tab and you have to log in again
const auth = initializeAuth(app, { persistence: browserSessionPersistence });
const fs = getFirestore(app);

const CODES = { 'permission-denied': 'invalid_argument', 'invalid-argument': 'invalid_argument', 'resource-exhausted': 'resource_exhausted', 'unavailable': 'unavailable', 'not-found': 'invalid_argument' };
const wrapErr = e => ({ code: CODES[e?.code] || 'unavailable', message: e?.message || String(e) });
const san = d => JSON.parse(JSON.stringify(d ?? {}));
const wrapDoc = s => ({ id: s.id, exists: s.exists(), data: () => (s.exists() ? s.data() : undefined), metadata: { fromCache: s.metadata.fromCache, hasPendingWrites: s.metadata.hasPendingWrites } });
const wrapQ = s => { const docs = s.docs.map(wrapDoc); return { docs, size: docs.length, empty: !docs.length, docChanges: () => s.docChanges(), metadata: { fromCache: s.metadata.fromCache, hasPendingWrites: s.metadata.hasPendingWrites } }; };
const isPlain = v => v && typeof v === 'object' && !Array.isArray(v);
/* The app writes nested objects as "merge into this map"; Firestore needs field paths for that. */
function flat(obj, prefix = [], out = []) {
  for (const [k, v] of Object.entries(obj)) {
    const p = [...prefix, k];
    if (isPlain(v) && v.__delete__) out.push(new FieldPath(...p), deleteField());
    else if (isPlain(v) && '__union__' in v) out.push(new FieldPath(...p), arrayUnion(v.__union__));
    else if (isPlain(v) && Object.keys(v).length) flat(v, p, out);
    else out.push(new FieldPath(...p), v === undefined ? null : v);
  }
  return out;
}
function docRef(path) {
  const r = doc(fs, path);
  return {
    id: r.id, path,
    get: async () => { try { return wrapDoc(await getDoc(r)); } catch (e) { if (e?.code === 'permission-denied') return { id: r.id, exists: false, data: () => undefined, metadata: {} }; throw wrapErr(e); } },
    set: async d => { try { await setDoc(r, san(d)); } catch (e) { throw wrapErr(e); } },
    update: async d => { try { const a = flat(d); await updateDoc(r, ...a); } catch (e) { throw wrapErr(e); } },
    delete: async () => { try { await deleteDoc(r); } catch (e) { throw wrapErr(e); } },
    acquire: async () => ({ acquired: true }), // usernames/names are protected by Auth + security rules instead
    onSnapshot: (next, err) => onSnapshot(r, { includeMetadataChanges: true }, s => next(wrapDoc(s)), e => err && err(wrapErr(e))),
    collection: p => coll(path + '/' + p),
  };
}
function coll(path, cons = []) {
  const q = () => query(collection(fs, path), ...cons);
  return {
    path,
    where: (f, op, v) => coll(path, [...cons, where(f, op, v)]),
    orderBy: (f, d = 'asc') => coll(path, [...cons, orderBy(f, d)]),
    limit: n => coll(path, [...cons, limit(n)]),
    doc: id => docRef(path + '/' + (id || doc(collection(fs, path)).id)),
    add: async d => { try { const r = await addDoc(collection(fs, path), san(d)); return docRef(r.path); } catch (e) { throw wrapErr(e); } },
    get: async () => { try { return wrapQ(await getDocs(q())); } catch (e) { throw wrapErr(e); } },
    onSnapshot: (next, err) => onSnapshot(q(), { includeMetadataChanges: true }, s => next(wrapQ(s)), e => err && err(wrapErr(e))),
  };
}
const db = { doc: docRef, collection: p => coll(p) };

/* ---- presence & typing (presence/{username}), with a heartbeat so closed tabs go offline ---- */
let pState = {}, pUser = null, peersCb = null, hb = null, lastPeers = [];
async function pWrite() {
  try {
    if (!pState.u) { if (pUser) await deleteDoc(doc(fs, 'presence/' + pUser)).catch(() => {}); pUser = null; clearInterval(hb); hb = null; return; }
    pUser = pState.u;
    await setDoc(doc(fs, 'presence/' + pUser), { st: pState.st || 'on', typ: pState.typ || null, at: Date.now() });
    if (!hb) hb = setInterval(pWrite, 40000);
  } catch {}
}
function emitPeers() { const now = Date.now(); peersCb && peersCb({ peers: lastPeers.filter(p => now - p.at < 100000) }); }
let unPres = null;
function watchPresence() {
  if (unPres) return;
  unPres = onSnapshot(collection(fs, 'presence'), s => { lastPeers = s.docs.map(d => ({ at: d.data().at || 0, presence: { u: d.id, st: d.data().st, typ: d.data().typ } })); emitPeers(); }, () => { unPres = null; });
  setInterval(emitPeers, 30000);
}
const room = {
  presence: async patch => { for (const [k, v] of Object.entries(patch)) { if (v === null) delete pState[k]; else pState[k] = v; } await pWrite(); },
  onPeers: cb => { peersCb = cb; if (auth.currentUser) watchPresence(); return () => { peersCb = null; }; },
  onConnection: cb => { setTimeout(() => cb(true), 0); return () => {}; },
};
window.addEventListener('pagehide', () => { if (pUser) deleteDoc(doc(fs, 'presence/' + pUser)).catch(() => {}); });

/* ---- downloads: a normal browser download ---- */
const downloads = { save: async ({ filename, data }) => {
  const blob = data instanceof Blob ? data : new Blob([data]); const u = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = u; a.download = filename; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 8000); return { status: 'saved' };
} };

/* ---- username + PIN login on top of Firebase Auth ---- */
const email = u => `${u}@kchat.app`;
const pw = pin => `kchat-${pin}`;
const AUTHERR = { 'auth/email-already-in-use': 'That username is taken.', 'auth/invalid-credential': 'Wrong username or PIN.', 'auth/wrong-password': 'Wrong username or PIN.', 'auth/user-not-found': 'Wrong username or PIN.', 'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.', 'auth/network-request-failed': 'No connection. Check your internet.', 'auth/operation-not-allowed': 'Email/Password sign-in isn’t turned on in Firebase yet.' };
const authMsg = e => AUTHERR[e?.code] || 'Something went wrong. Try again.';
window.KC = {
  mode: 'firebase', siteAdmins, maintenance: !!maintenance, bot: false,
  signUp: async (u, pin) => { try { await createUserWithEmailAndPassword(auth, email(u), pw(pin)); } catch (e) { throw { message: authMsg(e) }; } watchPresence(); },
  signIn: async (u, pin) => { try { await signInWithEmailAndPassword(auth, email(u), pw(pin)); } catch (e) { throw { message: authMsg(e) }; } watchPresence(); },
  signOut: async () => { await room.presence({ u: null }); try { unPres && unPres(); unPres = null; } catch {} await signOut(auth); },
  changePin: async (u, oldPin, newPin) => { try { await reauthenticateWithCredential(auth.currentUser, EmailAuthProvider.credential(email(u), pw(oldPin))); await updatePassword(auth.currentUser, pw(newPin)); } catch (e) { throw { message: e?.code === 'auth/invalid-credential' || e?.code === 'auth/wrong-password' ? 'Your current PIN isn’t right.' : authMsg(e) }; } },
  union: v => ({ __union__: v }),
  del: () => ({ __delete__: true }),
  firstUser: new Promise(res => { const off = onAuthStateChanged(auth, user => { off(); if (user) watchPresence(); res(user ? user.email.split('@')[0] : null); }); }),
};
window.claude = { use: async n => ({ db, room, downloads })[n] || null };
window.dispatchEvent(new Event('kc-ready'));
