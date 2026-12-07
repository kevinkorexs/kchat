// 🧪 KChat Test Bot — a fake member to test KChat with before real members join.
// It runs in each person's own tab, signed in as "testbot" on its own, and only answers that person.
// It accepts friend requests and group invites, shows as online, types, reads and replies.
// Turn it off: set testBot to false in config.js.        made by kevltn · TikTok: kevltn
import * as cfg from './config.js';
const { firebaseConfig } = cfg;
const testBot = cfg.testBot || { on: true, pin: '4242' };
import { initializeApp, getApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, initializeAuth, browserSessionPersistence, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, collection, getDoc, setDoc, updateDoc, deleteDoc, addDoc, onSnapshot,
  query, where, orderBy, limit, getDocs, FieldPath, arrayUnion } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const BOT = 'testbot';
const BOT_PIN = testBot.pin || '4242';

if (testBot.on !== false) {
  // wait for fb.js to start the main app, then watch who logs in
  const mainAuth = () => getAuth(getApp());
  const go = () => onAuthStateChanged(mainAuth(), u => {
    const name = u?.email?.split('@')[0];
    if (name && name !== BOT) startBot(name); else stopBot();
  });
  if (window.KC) go(); else window.addEventListener('kc-ready', go, { once: true });
}

const bapp = initializeApp(firebaseConfig, 'testbot');
const bauth = initializeAuth(bapp, { persistence: browserSessionPersistence });
const bfs = getFirestore(bapp);
let running = false, offs = [], hb = null, owner = null, botFriends = '';
const handled = new Map(); // chat id -> lastAt we already answered
const busy = new Set();

async function startBot(who) {
  if (running && owner === who) return;
  if (running) stopBot();
  running = true; owner = who;
  const email = BOT + '@kchat.app', pw = 'kchat-' + BOT_PIN;
  try { await signInWithEmailAndPassword(bauth, email, pw); }
  catch (e) {
    try { await createUserWithEmailAndPassword(bauth, email, pw); }
    catch (e2) { console.warn('[testbot] could not sign in:', e2?.code || e2); oops('sign in: ' + (e2?.code || e2)); running = false; return; }
  }
  try {
    const ref = doc(bfs, 'accounts/' + BOT), s = await getDoc(ref);
    if (!s.exists()) await setDoc(ref, { name: BOT, created: Date.now(), lastSeen: Date.now(), display: 'Test Bot 🧪',
      bio: 'Just here to chat 😄', statusMsg: 'Vibing' });
  } catch (e) { console.warn('[testbot] account setup failed:', e?.code || e); oops('account: ' + (e?.code || e)); }
  presence(null);
  await hello(owner);
  hb = setInterval(() => { presence(null); updateDoc(doc(bfs, 'accounts/' + BOT), { lastSeen: Date.now() }).catch(() => {}); }, 40000);

  // accept friend requests
  offs.push(onSnapshot(query(collection(bfs, 'links'), where('members', 'array-contains', BOT)), s => {
    const fr = s.docs.map(d => d.data()).filter(l => l.state === 'friends').map(l => l.members.find(m => m !== BOT)).filter(Boolean).sort();
    if (fr.join(',') !== botFriends) { botFriends = fr.join(','); updateDoc(doc(bfs, 'accounts/' + BOT), { friends: fr }).catch(() => { botFriends = ''; }); }
    for (const d of s.docs) { const l = d.data();
      if (l.state === 'pending' && l.to === BOT && l.from === owner) setTimeout(() => {
        updateDoc(d.ref, { state: 'friends', at: Date.now() }).catch(() => {});
        addDoc(collection(bfs, 'notifs/' + l.from + '/items'), { from: BOT, type: 'friend_ok', text: 'accepted your friend request', at: Date.now(), read: false }).catch(() => {});
      }, 1500);
    }
  }, () => {}));

  // accept group invites
  offs.push(onSnapshot(query(collection(bfs, 'invites'), where('to', '==', BOT)), s => {
    for (const d of s.docs) { const iv = d.data();
      if (iv.from !== owner) continue;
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
      if (c.lastFrom !== owner) continue; // each person's own tab answers their messages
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

// make sure the bot shows up for the admin: a friend request + a DM with a first message
async function hello(owner) {
  try {
    const pid = [BOT, owner].sort().join('__');
    let hasLink = false;
    try { hasLink = (await getDoc(doc(bfs, 'links/' + pid))).exists(); } catch { hasLink = false; }
    if (!hasLink) {
      await setDoc(doc(bfs, 'links/' + pid), { members: [BOT, owner].sort(), from: BOT, to: owner, state: 'pending', at: Date.now() });
      addDoc(collection(bfs, 'notifs/' + owner + '/items'), { from: BOT, type: 'friend', text: 'sent you a friend request', at: Date.now(), read: false }).catch(() => {});
    }
    const cref = doc(bfs, 'chats/' + pid);
    let exists = false;
    try { exists = (await getDoc(cref)).exists(); } catch { exists = false; }
    if (!exists) {
      const at = Date.now(), text = 'Heyyy ' + owner + '! 👋 text me whenever';
      await setDoc(cref, { members: [BOT, owner].sort(), type: 'dm', lastAt: at, last: text, lastFrom: BOT, n: 1, readN: { [BOT]: 1 } });
      await addDoc(collection(bfs, 'chats/' + pid + '/msgs'), { from: BOT, at, text });
      handled.set(pid, at);
    }
  } catch (e) { console.warn('[testbot] hello failed:', e?.code || e); oops('hello: ' + (e?.code || e)); }
}

function stopBot() {
  if (!running) return; running = false;
  offs.forEach(f => f()); offs = []; clearInterval(hb); hb = null;
  deleteDoc(doc(bfs, 'presence/' + BOT)).catch(() => {});
}
window.addEventListener('pagehide', () => { if (running) deleteDoc(doc(bfs, 'presence/' + BOT)).catch(() => {}); });

function presence(typ) { return setDoc(doc(bfs, 'presence/' + BOT), { st: 'on', typ: typ || null, at: Date.now() }).catch(() => {}); }
const oops = m => { try { window.toast && window.toast('Test Bot problem', String(m)); } catch {} };
const wait = ms => new Promise(r => setTimeout(r, ms));

async function markRead(c) {
  try { await updateDoc(doc(bfs, 'chats/' + c.id), new FieldPath('readN', BOT), c.n || 0, new FieldPath('reads', BOT), Date.now(), new FieldPath('deliv', BOT), Date.now()); } catch {}
}

async function reply(c, text) {
  if (busy.has(c.id)) return; busy.add(c.id);
  try {
    await wait(700 + Math.random() * 800);
    await markRead(c);                       // blue ticks
    await wait(2500 + Math.random() * 1500); // leave time to see "Seen"
    await presence(c.id);                    // "Test Bot is typing…"
    // read the full message (the chat preview is cut at 90 letters)
    try { const q = await getDocs(query(collection(bfs, 'chats/' + c.id + '/msgs'), orderBy('at', 'desc'), limit(1)));
      const m = q.docs[0]?.data(); if (m && m.from === owner) text = (m.file ? '📎 ' : '') + String(m.text || ''); } catch {}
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
let lastSaid = '';
const R = {
  hi: w => [`Hey ${w}! 👋`, 'Yo! What’s up?', `Hii ${w} 😄`, 'Heyyy', 'Wsg 😎', 'Yooo', `Sup ${w}`, 'Hey! I was just about to text you lol', 'Hello hello 👋', 'Ayy what’s good'],
  how: ['I’m good! wbu?', 'Chillin 😎 you?', 'Pretty good ngl', 'Tired lol but good', 'Just vibing rn', 'Bored honestly 😭 wbu', 'Good good! what you up to?', 'Eating rn lol', 'Playing some games 🎮', 'Not much, hbu?'],
  lol: ['😂😂', 'LMAO', 'bro 💀', 'haha fr', 'I’m dead 💀💀', 'nah that’s crazy 😭', 'LOL', 'stoppp 😂', 'why is that so funny', 'bruh 😭'],
  bye: ['Bye! 👋', 'Later! 🫡', 'Gn! 🌙', 'Cya!', 'Talk later 👋', 'Peace ✌️', 'Bye bye 😄', 'Sleep well 😴'],
  thx: ['np! 😄', 'anytime 🫶', 'you got it 👍', 'ofc!', 'no problem bro', 'yw 😊'],
  game: ['Roblox?? Invite me 🎮', 'What game are we playing 👀', 'I’m down to play', 'Is it fun tho?', 'Bro I’m so bad at that game 😭', 'Send me the link 👀', 'Let’s 1v1 😤'],
  q: ['Hmm good question 🤔', 'Yeah probably!', 'Idk honestly 😅', 'Ask me later 😂', 'Maybe?', 'Nah I don’t think so', 'Yeah for sure', 'Lowkey yes', 'Hmm… hard to say', 'Why do you ask 👀', 'That’s a tough one', 'I’d say yeah', 'Depends tbh', 'Ooh idk, what do you think?'],
  file: ['Ooh nice 👀', 'Got it 👍', 'Wait that’s actually cool', 'Thanks for sending!', 'Lemme check it out', 'Yooo 🔥'],
  sad: ['Aw that sucks 😕', 'Damn I’m sorry bro', 'You good?', 'That’s rough 😞', 'Sending hugs 🫂'],
  hype: ['LET’S GOOO 🔥', 'W 🏆', 'Yesss 🎉', 'That’s huge!!', 'No way!! congrats 🥳', 'Big W fr'],
  agree: ['Fr', 'Facts 💯', 'Real', 'Exactly', 'True true', 'Same honestly', 'Ong', 'Yep'],
  any: ['Fr?', 'Nice 😄', 'Okay okay 👀', 'Bet 🤝', 'For real?', 'Interesting… tell me more', 'Lol okay', 'Wait really?', 'That’s cool', 'Ngl that’s kinda fire 🔥', 'Hmm 🤔', 'Oh word?', 'Yeah I feel that', 'Wdym? 😂', 'Bro what 😭', 'No shot', 'Ayy nice', 'Hahaha', 'Ok but why tho', 'Sounds good to me 👍', 'Wait tell me everything', 'Ooh 👀', 'Mhm mhm', 'I was literally just thinking that', 'Crazy', 'Love that', 'Lowkey same', 'Big if true 😂'],
};
function pick(raw, c) {
  const t = raw.replace(/@testbot\b/ig, '').trim().toLowerCase();
  const who = c.lastFrom;
  if (/keys keys keys/.test(t)) return 'O ALGO O ALGO!!! 🔑🔑🔑';
  if (/yes or no|yes\/no|\by\/n\b/.test(t)) return Math.random() < 0.5 ? 'Yes ✅' : 'No ❌';
  let pool;
  if (raw.startsWith('📎')) pool = R.file;
  else if (/^(hi|hey|hello|yo|sup|hii+|heyy+|wsg|wassup|hola)\b/.test(t)) pool = R.hi(who);
  else if (/how are (you|u)|hru|wyd|what.?s up|how.?s it going/.test(t)) pool = R.how;
  else if (/\b(lol|lmao|haha+|lmfao)\b|💀|😂|🤣/.test(t)) pool = R.lol;
  else if (/\b(bye|gn|good ?night|cya|later|ttyl)\b/.test(t)) pool = R.bye;
  else if (/\b(thanks|thank you|thx|ty)\b/.test(t)) pool = R.thx;
  else if (/\b(roblox|game|games|play|fortnite|minecraft)\b/.test(t)) pool = R.game;
  else if (/\b(sad|bad day|tired|sick|lost|hate)\b|😭|😢|😞/.test(t)) pool = R.sad;
  else if (/\b(won|win|got it|finished|done|yay|lets go|let’s go)\b|🎉|🔥/.test(t)) pool = R.hype;
  else if (/\?$/.test(t)) pool = R.q;
  else if (/\b(fr|facts|true|same|real|ong)\b/.test(t)) pool = R.agree;
  else pool = R.any;
  let a = any(pool);
  if (a === lastSaid && pool.length > 1) a = any(pool.filter(x => x !== lastSaid));
  return lastSaid = a;
}
