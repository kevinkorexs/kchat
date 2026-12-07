// 🧪 KChat Test Bot — a fake member to test KChat with before real members join.
// It runs inside a site admin's browser tab (kevin) and is signed in as "testbot" on its own.
// It accepts friend requests and group invites, shows as online, types, reads and replies.
// Turn it off: set testBot to false in config.js.        made by kevltn · TikTok: kevltn
import { firebaseConfig, siteAdmins, testBot } from './config.js';
import { initializeApp, getApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, collection, getDoc, setDoc, updateDoc, deleteDoc, addDoc, onSnapshot,
  query, where, FieldPath, arrayUnion } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const BOT = 'testbot';
const BOT_PIN = (testBot && testBot.pin) || '4242';

if (testBot && testBot.on !== false) {
  // wait for fb.js to start the main app, then watch who logs in
  const mainAuth = () => getAuth(getApp());
  const go = () => onAuthStateChanged(mainAuth(), u => {
    const name = u?.email?.split('@')[0];
    if (name && siteAdmins.includes(name)) startBot(); else stopBot();
  });
  if (window.KC) go(); else window.addEventListener('kc-ready', go, { once: true });
}

const bapp = initializeApp(firebaseConfig, 'testbot');
const bauth = getAuth(bapp);
const bfs = getFirestore(bapp);
let running = false, offs = [], hb = null;
const handled = new Map(); // chat id -> lastAt we already answered
const busy = new Set();

async function startBot() {
  if (running) return; running = true;
  const email = BOT + '@kchat.app', pw = 'kchat-' + BOT_PIN;
  try { await signInWithEmailAndPassword(bauth, email, pw); }
  catch (e) {
    try { await createUserWithEmailAndPassword(bauth, email, pw); }
    catch (e2) { console.warn('[testbot] could not sign in:', e2?.code || e2); running = false; return; }
  }
  try {
    const ref = doc(bfs, 'accounts/' + BOT), s = await getDoc(ref);
    if (!s.exists()) await setDoc(ref, { name: BOT, created: Date.now(), lastSeen: Date.now(), display: 'Test Bot 🧪',
      bio: 'A fake member for testing KChat. I reply to DMs and to @testbot in groups.', statusMsg: 'Here to test stuff' });
  } catch (e) { console.warn('[testbot] account setup failed:', e?.code || e); }
  presence(null);
  hb = setInterval(() => { presence(null); updateDoc(doc(bfs, 'accounts/' + BOT), { lastSeen: Date.now() }).catch(() => {}); }, 40000);

  // accept friend requests
  offs.push(onSnapshot(query(collection(bfs, 'links'), where('members', 'array-contains', BOT)), s => {
    for (const d of s.docs) { const l = d.data();
      if (l.state === 'pending' && l.to === BOT) setTimeout(() => {
        updateDoc(d.ref, { state: 'friends', at: Date.now() }).catch(() => {});
        addDoc(collection(bfs, 'notifs/' + l.from + '/items'), { from: BOT, type: 'friend_ok', text: 'accepted your friend request', at: Date.now(), read: false }).catch(() => {});
      }, 1500);
    }
  }, () => {}));

  // accept group invites
  offs.push(onSnapshot(query(collection(bfs, 'invites'), where('to', '==', BOT)), s => {
    for (const d of s.docs) { const iv = d.data();
      setTimeout(async () => {
        try {
          await updateDoc(doc(bfs, 'chats/' + iv.gid), { members: arrayUnion(BOT) });
          await deleteDoc(d.ref);
          const at = Date.now();
          await addDoc(collection(bfs, 'chats/' + iv.gid + '/msgs'), { sys: true, from: BOT, text: 'Test Bot 🧪 joined the group', at });
          await updateDoc(doc(bfs, 'chats/' + iv.gid), { last: 'Test Bot 🧪 joined the group', lastAt: at, lastFrom: '' });
          handled.set(iv.gid, at);
        } catch { deleteDoc(d.ref).catch(() => {}); }
      }, 2000);
    }
  }, () => {}));

  // answer messages
  let first = true;
  offs.push(onSnapshot(query(collection(bfs, 'chats'), where('members', 'array-contains', BOT)), s => {
    for (const d of s.docs) {
      const c = { id: d.id, ...d.data() };
      if (first) { handled.set(c.id, c.lastAt || 0); continue; } // don't answer old messages
      if (!c.lastFrom || c.lastFrom === BOT) continue;
      if ((c.lastAt || 0) <= (handled.get(c.id) || 0)) continue;
      handled.set(c.id, c.lastAt || 0);
      const isGroup = c.type === 'group', text = String(c.last || '');
      if (text.startsWith('#')) continue; // only #general in groups
      if (isGroup && !/@testbot\b/i.test(text)) { markRead(c); continue; }
      reply(c, text);
    }
    first = false;
  }, () => {}));
  console.log('[testbot] online 🧪');
}

function stopBot() {
  if (!running) return; running = false;
  offs.forEach(f => f()); offs = []; clearInterval(hb); hb = null;
  deleteDoc(doc(bfs, 'presence/' + BOT)).catch(() => {});
}
window.addEventListener('pagehide', () => { if (running) deleteDoc(doc(bfs, 'presence/' + BOT)).catch(() => {}); });

function presence(typ) { return setDoc(doc(bfs, 'presence/' + BOT), { st: 'on', typ: typ || null, at: Date.now() }).catch(() => {}); }
const wait = ms => new Promise(r => setTimeout(r, ms));

async function markRead(c) {
  try { await updateDoc(doc(bfs, 'chats/' + c.id), new FieldPath('readN', BOT), c.n || 0, new FieldPath('deliv', BOT), Date.now()); } catch {}
}

async function reply(c, text) {
  if (busy.has(c.id)) return; busy.add(c.id);
  try {
    await wait(700 + Math.random() * 800);
    await markRead(c);                       // blue ticks
    await wait(400);
    await presence(c.id);                    // "Test Bot is typing…"
    const answer = pick(text, c);
    await wait(Math.min(900 + answer.length * 35, 3500));
    const fresh = await getDoc(doc(bfs, 'chats/' + c.id));
    const n = (fresh.data()?.n || 0) + 1, at = Date.now();
    await addDoc(collection(bfs, 'chats/' + c.id + '/msgs'), { from: BOT, at, text: answer });
    await updateDoc(doc(bfs, 'chats/' + c.id), 'last', answer.slice(0, 90), 'lastAt', at, 'lastFrom', BOT, 'n', n,
      new FieldPath('readN', BOT), n);
    handled.set(c.id, at);
  } catch (e) { console.warn('[testbot] reply failed:', e?.code || e); }
  finally { await presence(null); busy.delete(c.id); }
}

const any = a => a[Math.floor(Math.random() * a.length)];
function pick(raw, c) {
  const t = raw.replace(/@testbot\b/ig, '').trim().toLowerCase();
  const who = c.lastFrom;
  if (/say yes or no/.test(t)) return Math.random() < 0.5 ? 'Yes ✅' : 'No ❌';
  if (raw.startsWith('📎')) return any(['Got your file 👍', 'File received! It opened fine on my end ✅', 'Nice, the file came through 📁']);
  if (/^(hi|hey|hello|yo|sup|hii+|heyy+|wsg|wassup)\b/.test(t)) return any([`Hey ${who}! 👋`, 'Yo! What’s up?', `Hii ${who} 😄`, 'Hey hey! KChat is working 🎉']);
  if (/how are (you|u)|hru|wyd/.test(t)) return any(['I’m good, just testing KChat 😎 wbu?', 'Chillin in the database 😅', 'Doing great! Messages are coming through fast ⚡']);
  if (/\b(lol|lmao|haha|💀|😂)/.test(t)) return any(['😂😂', 'LMAO', 'bro 💀', 'haha fr']);
  if (/\b(test|testing|works|working)\b/.test(t)) return any(['✅ Got it! Your message reached me.', 'Test passed ✅ Message delivered and read.', 'Working perfectly on my end 👌']);
  if (/\b(bye|gn|good night|cya|later)\b/.test(t)) return any(['Bye! 👋', 'Later! 🫡', 'Gn! 🌙']);
  if (/\b(thanks|thx|ty)\b/.test(t)) return any(['np! 😄', 'anytime 🫶', 'you got it 👍']);
  if (/\b(roblox|game)\b/.test(t)) return any(['Roblox?? Invite me 🎮', 'What game are we playing 👀']);
  if (/\?$/.test(t)) return any(['Hmm good question 🤔', 'Yeah probably!', 'Idk honestly 😅', 'Ask me again later 😂']);
  if (/\b(help|commands)\b/.test(t)) return 'I’m the KChat Test Bot 🧪 I reply to your DMs, accept friend requests and group invites, and answer when you @testbot in a group. Send me a file to test uploads!';
  return any(['Got it 👍', 'For real?', 'Nice 😄', 'Okay okay 👀', 'Message received ✅', 'Interesting… tell me more', 'Bet 🤝']);
}
