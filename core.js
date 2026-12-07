/* KChat core: helpers, filter, state, presence, auth, profiles. made by kevltn */
'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const COLORS=['#2f5bff','#ff5a4e','#8a3ffc','#00a3a3','#ff9f1a','#e0115f','#1e88e5','#43a047'];
const colorOf=u=>{let h=0;for(const c of String(u))h=(h*31+c.charCodeAt(0))>>>0;return COLORS[h%COLORS.length]};
const ls={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}},del(k){try{localStorage.removeItem(k)}catch{}}};
const lsJ={get(k,d){try{return JSON.parse(ls.get(k))??d}catch{return d}},set(k,v){ls.set(k,JSON.stringify(v))}};
const rid=(n=10)=>{const a='abcdefghijkmnopqrstuvwxyz23456789';let s='';const r=crypto.getRandomValues(new Uint8Array(n));for(const x of r)s+=a[x%a.length];return s};
const UNAME=/^[a-z0-9_]{3,16}$/;
const MAXF=4*1024*1024,CH=135000;
const BOT='claude';
/* ---------- icon set (stroke icons, drawn for KChat) ---------- */
const ICONS={
 chat:'<path d="M21 12a8.5 8.5 0 0 1-12.3 7.6L3.5 21l1.4-5A8.5 8.5 0 1 1 21 12z"/>',
 users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8"/><path d="M18.5 14.3A6.5 6.5 0 0 1 21.5 20"/>',
 userplus:'<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M19 8v6M16 11h6"/>',
 bell:'<path d="M6 9.5a6 6 0 0 1 12 0c0 5.5 2.5 7 2.5 7h-17S6 15 6 9.5z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
 belloff:'<path d="M6 9.5a6 6 0 0 1 12 0c0 5.5 2.5 7 2.5 7h-17S6 15 6 9.5z"/><path d="M10 20a2 2 0 0 0 4 0M3 3l18 18"/>',
 bookmark:'<path d="M6 3.5h12V21l-6-4-6 4z"/>',
 search:'<circle cx="11" cy="11" r="7"/><path d="M20.5 20.5 16 16"/>',
 sliders:'<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',back:'<path d="M15 5l-7 7 7 7"/>',
 more:'<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.6v.1"/>',
 image:'<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
 clip:'<path d="M20 11.5 12 19.5a5 5 0 0 1-7-7l8.5-8.5a3.5 3.5 0 0 1 5 5L10 17.5a2 2 0 0 1-3-3L14.5 7"/>',
 send:'<path d="M4 12 20 4l-5.5 16-3-6.5z"/><path d="M11.5 13.5 20 4"/>',
 smile:'<circle cx="12" cy="12" r="9"/><path d="M8.5 14a4 4 0 0 0 7 0M9 9.5v.1M15 9.5v.1"/>',
 x:'<path d="M6 6l12 12M18 6 6 18"/>',
 pin:'<path d="M9 3.5h6l-1 5.5 4 3V14H6v-2l4-3z"/><path d="M12 14v7"/>',
 archive:'<rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v10h14V9M10 13h4"/>',
 reply:'<path d="M10 7 4 12.5l6 5.5"/><path d="M4 12.5h10a6 6 0 0 1 6 6"/>',
 forward:'<path d="M14 7l6 5.5-6 5.5"/><path d="M20 12.5H10a6 6 0 0 0-6 6"/>',
 copy:'<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
 edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
 trash:'<path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 13h10l1-13"/>',
 flag:'<path d="M5 21V4M5 4h11.5l-2 4 2 4H5"/>',
 shield:'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
 hash:'<path d="M5 9h14M5 15h14M10 4 8 20M16 4l-2 16"/>',
 mega:'<path d="M4 10v4h3l8 4V6l-8 4z"/><path d="M18 9.5a4 4 0 0 1 0 5"/>',
 lock:'<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>',
 check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',check2:'<path d="M2.5 12.5 7 17l9.5-9.5M11 17l9.5-9.5"/>',
 clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
 logout:'<path d="M15 4h3.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H15M10 8l-4 4 4 4M6 12h10"/>',
 side:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
 moon:'<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
 eye:'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
 key:'<circle cx="8" cy="15" r="4"/><path d="M11 12l8.5-8.5M16 7l2.5 2.5M14 9l2 2"/>',
 palette:'<path d="M12 3a9 9 0 0 0 0 18c1.4 0 2-1 2-2 0-1.5-1.5-2-1.5-3.3 0-1 .8-1.7 1.8-1.7H17a4 4 0 0 0 4-4c0-4-4-7-9-7z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10.5" cy="7" r="1"/><circle cx="15.5" cy="7.5" r="1"/>',
 a11y:'<circle cx="12" cy="4.5" r="1.8"/><path d="M5 8.5l7 1.5 7-1.5M12 10v4.5M9 21l3-6.5 3 6.5"/>',
 msgset:'<path d="M21 12a8.5 8.5 0 0 1-12.3 7.6L3.5 21l1.4-5A8.5 8.5 0 1 1 21 12z"/><path d="M8.5 10.5h7M8.5 13.5h4"/>',
 list:'<path d="M9 6h11M9 12h11M9 18h11M4.5 6v.1M4.5 12v.1M4.5 18v.1"/>',
 link:'<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>',
 file:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
 crown:'<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
 door:'<path d="M14 3H6v18h8M14 3l5 2v14l-5 2zM11 12h.1"/>',
};
const ic=(n,s)=>`<svg class="i${s?' s':''}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]||''}</svg>`;
const paintIcons=(root=document)=>root.querySelectorAll('[data-ic]').forEach(el=>{el.outerHTML=ic(el.dataset.ic,el.dataset.s)});
async function sha(s){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
const fmtSize=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(0)+' KB':(n/1048576).toFixed(1)+' MB';
const fmtTime=t=>new Date(t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
const dayKey=t=>new Date(t).toDateString();
const fmtJoin=t=>t?new Date(t).toLocaleDateString([],{year:'numeric',month:'long',day:'numeric'}):'Unknown';
function ago(t){
  if(!t)return '';const d=new Date(t),now=new Date(),y=new Date(now);y.setDate(now.getDate()-1);
  if(d.toDateString()===now.toDateString())return 'today at '+fmtTime(t);
  if(d.toDateString()===y.toDateString())return 'yesterday at '+fmtTime(t);
  return d.toLocaleDateString([],{month:'short',day:'numeric',year:d.getFullYear()===now.getFullYear()?undefined:'numeric'});
}
function listTime(t){if(!t)return '';const d=new Date(t),n=new Date();if(d.toDateString()===n.toDateString())return fmtTime(t);const y=new Date(n);y.setDate(n.getDate()-1);if(d.toDateString()===y.toDateString())return 'Yesterday';return d.toLocaleDateString([],{month:'short',day:'numeric'})}

/* ---------- bad-word filter ---------- */
const STEMS=['fuck','fuk','fck','fack','phuck','fvck','shit','bitch','biatch','cunt','nigg','fagg','whore','slut','pussy','pussies','retard','motherf','asshole','bastard','dick','penis','vagina','porn','twat','wank','dildo','jizz','boob','tits','horny','skank','douche','bollock','dumbass','jackass','smartass'];
const EXACT=['ass','asses','arse','fag','fags','tit','sex','sexy','rape','raped','rapist','hoe','hoes','cum','cums','cock','cocks','kys','wtf','stfu','prick','pricks'];
const LEET={'0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','8':'b','9':'g','@':'a','$':'s','!':'i','|':'i','+':'t','(':'c'};
const norm=w=>w.toLowerCase().replace(/[0-9@$!|+(]/g,c=>LEET[c]||c).replace(/[^a-z]/g,'');
const squash=w=>w.replace(/(.)\1+/g,'$1');
function isBad(word){
  if(/^https:\/\//i.test(word))return false;
  const n=norm(word);if(!n)return false;const q=squash(n);
  if(EXACT.includes(n)||EXACT.includes(q))return true;
  return STEMS.some(s=>n.includes(s)||q.includes(s));
}
const clean=t=>String(t??'').replace(/\S+/g,w=>isBad(w)?'*'.repeat(Math.min(w.length,8)):w);
const hasBad=t=>{const w=String(t??'').split(/\s+/);if(w.some(isBad))return true;
  let run='';for(const x of [...w,'  ']){if(norm(x).length===1)run+=x;else{if(run.length>2&&isBad(run))return true;run=''}}return false};

/* ---------- state ---------- */
let db=null,dl=null,room=null,sample=null,me=null,cur=null;
let chats=[],unChats=null,unProf=null,unMsgs=null,unLinks=null,unNotifs=null,unInv=null;
const profiles=new Map();
const chatById=id=>chats.find(c=>c.id===id);
const isGroup=c=>c?.type==='group';
const dmOther=c=>(c?.members||[]).find(m=>m!==me)||me;
const myProf=()=>profiles.get(me)||{};

/* ---------- names & pictures ---------- */
const okPic=p=>typeof p==='string'&&p.length<80000&&/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(p);
const disp=u=>u===BOT?'🤖 Claude':(clean(profiles.get(u)?.display||'')||u);
function nameIn(u,c){ /* group nickname first, then global display name */
  if(isGroup(c)&&u!==BOT){const n=c.nicks?.[u];if(typeof n==='string'&&n.trim())return clean(n.slice(0,24))}
  return disp(u);
}
const picOf=u=>{const p=profiles.get(u)?.pfp;return okPic(p)?p:null};
function avInner(u){const p=picOf(u);return p?`<img alt="" src="${p}">`:esc(u===BOT?'🤖':([...disp(u)][0]||'?'))}
function avHTML(u,cls=''){return `<span class="av ${cls}" style="background:${picOf(u)?'none':colorOf(u)}">${avInner(u)}</span>`}
function paintAv(el,u){el.innerHTML=avInner(u);el.style.background=picOf(u)?'none':colorOf(u);el.classList.remove('sq')}
const chatName=c=>!c?'':isGroup(c)?clean(c.name||'Group'):nameIn(dmOther(c),c);
function chatAvHTML(c,cls=''){
  if(!isGroup(c))return avHTML(dmOther(c),cls);
  const p=okPic(c.pic)?c.pic:null;
  return `<span class="av sq ${cls}" style="background:${p?'none':colorOf(c.id)}">${p?`<img alt="" src="${p}">`:esc([...chatName(c)][0]||'#')}</span>`;
}

/* ---------- blocking ---------- */
const iBlocked=u=>(myProf().blocked||[]).includes(u);
const blocksMe=u=>(profiles.get(u)?.blocked||[]).includes(me);
const blockedEither=u=>u!==me&&(iBlocked(u)||blocksMe(u));

/* ---------- presence: on = tab active, away = tab open in background, off = none ---------- */
const ST_LABEL={on:'Online',away:'Idle · tab in background',dnd:'Do not disturb',off:'Offline'};
const PSTAT={auto:'Online',idle:'Idle',dnd:'Do not disturb',invisible:'Invisible'};
let status=new Map(),typing=new Map(),myTyp=null;
/* privacy: 'everyone' | 'friends' | 'nobody' */
function canSee(u,key){if(u===me||u===BOT)return true;const v=profiles.get(u)?.privacy?.[key]||'everyone';return v==='everyone'||(v==='friends'&&isFriend(u))}
function statusOf(u){
  if(u===BOT)return 'on';if(u===me)return myState();
  if(blockedEither(u)||!canSee(u,'presence'))return 'off';
  const s=status.get(u);return s==='on'||s==='away'||s==='dnd'?s:'off';
}
function statusText(u){
  if(u===BOT)return 'Bot · always online';
  if(blockedEither(u))return '';
  const s=statusOf(u);if(s!=='off')return ST_LABEL[s];
  const p=profiles.get(u);if(!canSee(u,'lastSeen')||myProf().privacy?.lastSeen==='nobody')return 'Offline';
  return p?.lastSeen?'Last seen '+ago(p.lastSeen):'Offline';
}
function myState(){const m=myProf().pstat||'auto';if(m==='invisible')return 'off';if(m==='dnd')return 'dnd';if(m==='idle')return 'away';return document.visibilityState==='visible'&&document.hasFocus()?'on':'away'}
function pushPresence(){if(!room||!me)return;const s=myState();room.presence({u:me,st:s==='off'?'inv':s}).catch(()=>{})}
const isDnd=()=>myProf().pstat==='dnd';
function setTyping(c){if(c===myTyp)return;myTyp=c;if(room&&me)room.presence({typ:c}).catch(()=>{})}
function readPeers(peers){
  const m=new Map(),ty=new Map();
  for(const p of peers){const u=p.presence?.u,s=p.presence?.st,c=p.presence?.typ;if(typeof u!=='string'||!UNAME.test(u))continue;
    const v=s==='on'?'on':s==='dnd'?'dnd':s==='inv'?'inv':'away';const rank={on:3,dnd:2,away:1,inv:0};if((rank[m.get(u)]??-1)<rank[v])m.set(u,v);
    if(typeof c==='string'&&c.length<120&&u!==me){if(!ty.has(c))ty.set(c,new Set());ty.get(c).add(u)}}
  status=m;typing=ty;if(me)refreshAll();
}
let lastSeenW=0;
function touchSeen(force){if(!db||!me)return;const n=Date.now();if(!force&&n-lastSeenW<20000)return;lastSeenW=n;db.doc('accounts/'+me).update({lastSeen:n}).catch(()=>{})}
['visibilitychange','focus','blur'].forEach(ev=>window.addEventListener(ev,()=>{pushPresence();if(document.visibilityState==='hidden')touchSeen(true)}));
document.addEventListener('visibilitychange',()=>{pushPresence();if(document.visibilityState==='hidden')touchSeen(true);else markReadCur()});
window.addEventListener('pagehide',()=>touchSeen(true));

/* ---------- toasts, sound, confirm, sheets ---------- */
const opt=(k,d)=>{const v=prefs?.notif?.[k];return v===undefined?d:!!v}; /* prefs lives in social.js */
let actx=null;
function ding(){if(!opt('sound',false)||isDnd())return;try{actx=actx||new AudioContext();const o=actx.createOscillator(),g=actx.createGain();o.type='sine';o.frequency.value=880;g.gain.setValueAtTime(.0001,actx.currentTime);g.gain.exponentialRampToValueAtTime(.15,actx.currentTime+.02);g.gain.exponentialRampToValueAtTime(.0001,actx.currentTime+.35);o.connect(g).connect(actx.destination);o.start();o.stop(actx.currentTime+.4)}catch{}}
function toast(title,text,avh,onClick){
  if(!opt('toast',true)||isDnd())return;
  const b=document.createElement('button');b.className='toast';b.innerHTML=`${avh||''}<span class="t"><b></b><span></span></span>`;b.setAttribute('role','status');
  b.querySelector('b').textContent=title;b.querySelector('.t span').textContent=text;
  b.onclick=()=>{b.remove();onClick&&onClick()};$('toasts').prepend(b);
  while($('toasts').children.length>3)$('toasts').lastChild.remove();
  setTimeout(()=>b.remove(),5000);ding();
}
let confRes=null;
function confirmBox(title,text,ok='OK'){
  $('confT').textContent=title;$('confP').textContent=text||'';$('confYes').textContent=ok;$('confM').classList.remove('hide');$('confNo').focus();
  return new Promise(r=>{confRes=r});
}
$('confYes').onclick=()=>{$('confM').classList.add('hide');confRes&&confRes(true);confRes=null};
$('confNo').onclick=()=>{$('confM').classList.add('hide');confRes&&confRes(false);confRes=null};
let genKind='';
function openSheet(kind,title,html){genKind=kind;$('genH').textContent=title;$('genB').innerHTML=html;paintIcons($('genB'));openModal('genM')}
function openModal(id){$(id).classList.remove('hide');setTimeout(()=>$(id).querySelector('.x')?.focus(),0)}
function closeModal(id){$(id).classList.add('hide');if(id==='genM')genKind='';if(id==='dashM')dashKind='';try{lastFocus?.focus()}catch{}}
let dashKind='';
document.querySelectorAll('.modal').forEach(m=>m.addEventListener('click',e=>{if(m.id==='confM')return;if(e.target===m||e.target.closest('[data-close]'))closeModal(m.id)}));
let lastFocus=null;document.addEventListener('focusin',e=>{if(!e.target.closest('.modal,.menu'))lastFocus=e.target});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('confM').classList.contains('hide'))return $('confNo').click();if(!$('menu').classList.contains('hide'))return closeMenu();if(!$('lightbox').classList.contains('hide'))return $('lbX').click();const open=[...document.querySelectorAll('.modal:not(.hide)')];if(open.length)closeModal(open.at(-1).id)}});
/* context menu: anchored popover on desktop, bottom sheet on phones */
function openMenu(html,x,y){
  const m=$('menu');m.innerHTML=html;paintIcons(m);m.classList.remove('hide');$('menuBg').classList.remove('hide');
  if(matchMedia('(min-width:761px)').matches){const r=m.getBoundingClientRect();m.style.left=Math.max(8,Math.min(x,innerWidth-r.width-8))+'px';m.style.top=Math.max(8,Math.min(y,innerHeight-r.height-8))+'px'}
  setTimeout(()=>m.querySelector('button')?.focus(),0);
}
function closeMenu(){$('menu').classList.add('hide');$('menuBg').classList.add('hide')}
$('menuBg').addEventListener('click',closeMenu);
$('menuBg').addEventListener('contextmenu',e=>{e.preventDefault();closeMenu()});
function flashErr(el,msg){el.textContent=msg;setTimeout(()=>{if(el.textContent===msg)el.textContent=''},4000)}

/* ---------- login ---------- */
let mode='in';
const pins=[...$('pins').querySelectorAll('input')];
pins.forEach((p,i)=>{
  p.addEventListener('input',()=>{p.value=p.value.replace(/\D/g,'').slice(-1);if(p.value&&i<3)pins[i+1].focus();if(i===3&&p.value)$('go').focus()});
  p.addEventListener('keydown',e=>{if(e.key==='Backspace'&&!p.value&&i>0)pins[i-1].focus()});
  p.addEventListener('paste',e=>{const d=(e.clipboardData.getData('text')||'').replace(/\D/g,'').slice(0,4);if(d.length){e.preventDefault();d.split('').forEach((c,j)=>pins[j].value=c);pins[Math.min(d.length,3)].focus()}});
});
function setMode(m){mode=m;$('tIn').classList.toggle('on',m==='in');$('tUp').classList.toggle('on',m==='up');$('go').textContent=m==='in'?'Log in':'Create account';$('lerr').textContent=''}
$('tIn').onclick=()=>setMode('in');$('tUp').onclick=()=>setMode('up');
$('lf').addEventListener('submit',async e=>{
  e.preventDefault();
  const u=$('un').value.trim().toLowerCase(),pin=pins.map(p=>p.value).join('');
  const err=m=>{$('lerr').textContent=m;$('go').disabled=false};
  if(!UNAME.test(u))return err('Username: 3–16 letters, numbers or _');
  if(!/^\d{4}$/.test(pin))return err('Enter all 4 PIN digits');
  if(u===BOT||(mode==='up'&&u.startsWith('claude')))return err('“'+u+'” is reserved for the 🤖 Claude bot.');
  if(mode==='up'&&isBad(u))return err('🚫 That username isn’t allowed. No bad words!');
  if(!db)return err('Still connecting… try again in a second.');
  $('go').disabled=true;$('lerr').textContent='';
  const ref=db.doc('accounts/'+u);
  try{
    if(mode==='up'){
      await KC.signUp(u,pin);
      const old=await ref.get();
      if(old.exists){if(old.data().banned){await KC.signOut();return err('This account has been banned by a KChat admin.')}}
      else{if(await nameTaken(u,u)){await KC.signOut();return err('Someone already uses that as their display name.')}
        await ref.set({name:u,created:Date.now(),lastSeen:Date.now()})}
    }else{
      await KC.signIn(u,pin);
      const s=await ref.get();
      if(s.exists&&s.data().banned){await KC.signOut();return err('This account has been banned by a KChat admin.')}
      if(!s.exists)await ref.set({name:u,created:Date.now(),lastSeen:Date.now()});
    }
    start(u);
  }catch(x){err(x?.message&&!x.code?x.message:'Could not reach the server. Try again.')}
  $('go').disabled=false;
});

/* ---------- unique display names ---------- */
/* a display name may not match anyone else's display name or username (case-insensitive). Group nicknames are exempt. */
const nameKey=n=>String(n).trim().toLowerCase().replace(/\s+/g,' ');
function hexKey(n){return 'n'+[...new TextEncoder().encode(nameKey(n))].map(b=>b.toString(16).padStart(2,'0')).join('').slice(0,180)}
async function nameTaken(name,forUser){
  const k=nameKey(name);if(!k)return false;
  for(const [u,p] of profiles){if(u===forUser)continue;if(u===k||nameKey(p.display||'')===k)return true}
  if(UNAME.test(k)&&k!==forUser){try{if((await db.doc('accounts/'+k).get()).exists)return true}catch{}}
  try{const s=await db.doc('names/'+hexKey(k)).get();if(s.exists&&s.data().u!==forUser)return true}catch{}
  return false;
}
async function claimName(name,oldName){
  const ref=db.doc('names/'+hexKey(name));
  const l=await ref.acquire({holder:rid(),ttlMs:5000});if(!l.acquired)throw {code:'busy'};
  const s=await ref.get();if(s.exists&&s.data().u!==me)throw {code:'taken'};
  if(!s.exists)await ref.set({u:me,at:Date.now()});
  if(oldName&&nameKey(oldName)!==nameKey(name)){try{const o=db.doc('names/'+hexKey(oldName)),os=await o.get();if(os.exists&&os.data().u===me)await o.delete()}catch{}}
}

/* ---------- start / stop ---------- */
function start(u){
  me=u;pushPresence();touchSeen(true);
  $('login').classList.add('hide');$('app').classList.remove('hide');
  unProf=db.collection('accounts').onSnapshot(s=>{
    profiles.clear();
    for(const d of s.docs){const x=d.data();profiles.set(d.id,{
      display:typeof x.display==='string'?x.display.slice(0,24):'',pfp:x.pfp,created:typeof x.created==='number'?x.created:0,
      bio:typeof x.bio==='string'?x.bio.slice(0,160):'',statusMsg:typeof x.statusMsg==='string'?x.statusMsg.slice(0,60):'',
      lastSeen:typeof x.lastSeen==='number'?x.lastSeen:0,pstat:['auto','idle','dnd','invisible'].includes(x.pstat)?x.pstat:'auto',
      privacy:x.privacy&&typeof x.privacy==='object'?x.privacy:{},banned:!!x.banned,blocked:Array.isArray(x.blocked)?x.blocked.filter(v=>typeof v==='string'):[],friends:Array.isArray(x.friends)?x.friends.filter(v=>typeof v==='string'&&UNAME.test(v)):[],bot:!!x.bot})}
    refreshAll();
  },()=>{});
  const t=setTimeout(()=>{if(!chats.length)$('list').innerHTML='<div class="empty">Can’t reach the chat server yet. Check your connection.</div>'},10000);
  unChats=db.collection('chats').where('members','array-contains',u).onSnapshot(s=>{
    clearTimeout(t);
    const prev=new Map(chats.map(c=>[c.id,c]));
    chats=s.docs.map(d=>({id:d.id,...d.data()})).filter(c=>Array.isArray(c.members)).sort((a,b)=>(b.lastAt||0)-(a.lastAt||0));
    onChatsChanged(prev);
  },()=>{clearTimeout(t);$('list').innerHTML='<div class="empty">Lost connection to chats. Reload the page.</div>'});
  startSocial();startSaved();if(KC.bot)ensureBot(u);showView(view);paintMe();
}
function stopAll(){
  for(const f of [unProf,unChats,unMsgs,unLinks,unNotifs,unInv,unSaved])if(f)f();
  unProf=unChats=unMsgs=unLinks=unNotifs=unInv=unSaved=null;chatsReady=false;saved=[];
}
