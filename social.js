/* KChat social: prefs & appearance, friends, blocking, profiles, settings dashboard, notifications, reports */
'use strict';
const SITE_ADMINS=['kevin']; /* app-wide moderators: review profile & DM reports, ban accounts */
const isSiteAdmin=()=>(window.KC?.siteAdmins||SITE_ADMINS).includes(me);

/* ---------- per-user preferences (prefs/{user}) ---------- */
const NOTIF_DEF={msgs:true,mentions:true,replies:true,friends:true,invites:true,groups:true,toast:true,sound:false,preview:true};
const LOOK_DEF={mode:'system',accent:'#2f5bff',font:16,motion:true,bg:'default'};
const CHAT_DEF={enter:true,autoload:true,typing:true};
let prefs={pinned:[],archived:[],muted:{},themes:{},notif:{...NOTIF_DEF},look:{...LOOK_DEF},chat:{...CHAT_DEF}},unPrefs=null,prefQ=Promise.resolve();
function savePrefs(){if(!me)return;const snap=JSON.parse(JSON.stringify(prefs));prefQ=prefQ.then(()=>db.doc('prefs/'+me).set(snap)).catch(()=>toast('Couldn’t save','Your settings change didn’t save. Try again.'))}
const isMuted=id=>{const m=prefs.muted?.[id];return m===-1||(typeof m==='number'&&m>Date.now())};
const isPinned=id=>prefs.pinned.includes(id);
const isArchived=id=>prefs.archived.includes(id);
function togglePin(id){prefs.pinned=isPinned(id)?prefs.pinned.filter(x=>x!==id):[id,...prefs.pinned].slice(0,10);savePrefs();refreshAll();toast(isPinned(id)?'Chat pinned':'Chat unpinned',chatName(chatById(id)))}
function toggleArchive(id){const was=isArchived(id);prefs.archived=was?prefs.archived.filter(x=>x!==id):[...prefs.archived,id];savePrefs();refreshAll();toast(was?'Moved out of archive':'Chat archived',chatName(chatById(id)))}
function setMute(id,until){if(until===0)delete prefs.muted[id];else prefs.muted[id]=until;savePrefs();refreshAll();toast(until?'Notifications muted':'Notifications on',chatName(chatById(id)))}
const ACCENTS=['#2f5bff','#7c3aed','#e0115f','#ff5a4e','#f59e0b','#10b981','#0ea5e9','#334155'];
const BGS={default:'',dusk:'linear-gradient(160deg,#ffe3d6,#e7d9ff)',ocean:'linear-gradient(160deg,#d6f1ff,#d9e3ff)',mint:'linear-gradient(160deg,#dcfce7,#e0f2fe)',grape:'linear-gradient(160deg,#f3e8ff,#fce7f3)',night:'linear-gradient(160deg,#0f172a,#1e1b4b)',dots:'radial-gradient(color-mix(in srgb,var(--me) 22%,transparent) 1.2px,transparent 1.4px) 0 0/18px 18px,var(--soft)',grid:'linear-gradient(var(--line) 1px,transparent 1px) 0 0/22px 22px,linear-gradient(90deg,var(--line) 1px,transparent 1px) 0 0/22px 22px,var(--soft)'};
function applyLook(){
  const L={...LOOK_DEF,...prefs.look},r=document.documentElement;
  if(L.mode==='system')delete r.dataset.theme;else r.dataset.theme=L.mode;
  r.style.setProperty('--me',/^#[0-9a-f]{6}$/i.test(L.accent)?L.accent:'#2f5bff');
  r.style.setProperty('--fs',Math.min(20,Math.max(14,+L.font||16))+'px');
  if(L.motion)delete r.dataset.motion;else r.dataset.motion='off';
  applyChatTheme();
}
function applyChatTheme(){
  const t=cur?prefs.themes?.[cur]:null,bg=t?.bg&&BGS[t.bg]!==undefined?t.bg:prefs.look?.bg||'default',m=$('main');
  $('msgs').style.setProperty('--chatbg',BGS[bg]||'var(--soft)');
  if(t?.bubble&&/^#[0-9a-f]{6}$/i.test(t.bubble))m.style.setProperty('--mine',t.bubble);else m.style.removeProperty('--mine');
}

/* ---------- friends (links/{a__b}) ---------- */
const links=new Map();
const pairId=(a,b)=>[a,b].sort().join('__');
const linkOf=u=>links.get(u);
const isFriend=u=>linkOf(u)?.state==='friends';
let notifs=[],notifsReady=false,seenNotif=new Set(),invites=[];

function startSocial(){
  unPrefs=db.doc('prefs/'+me).onSnapshot(s=>{
    const x=s.exists?s.data():{};
    prefs={pinned:Array.isArray(x.pinned)?x.pinned.filter(v=>typeof v==='string'):[],archived:Array.isArray(x.archived)?x.archived.filter(v=>typeof v==='string'):[],
      muted:x.muted&&typeof x.muted==='object'?x.muted:{},themes:x.themes&&typeof x.themes==='object'?x.themes:{},
      notif:{...NOTIF_DEF,...(x.notif||{})},look:{...LOOK_DEF,...(x.look||{})},chat:{...CHAT_DEF,...(x.chat||{})}};
    applyLook();refreshAll();
  },()=>{});
  unLinks=db.collection('links').where('members','array-contains',me).onSnapshot(s=>{
    links.clear();
    for(const d of s.docs){const x=d.data();if(!Array.isArray(x.members))continue;const o=x.members.find(m=>m!==me);if(o)links.set(o,{id:d.id,...x})}
    refreshAll();
    syncFriendList();
  },()=>{});
  unNotifs=db.collection('notifs/'+me+'/items').orderBy('at','desc').limit(150).onSnapshot(s=>{
    notifs=s.docs.map(d=>({id:d.id,...d.data()}));
    for(const n of notifs){if(!seenNotif.has(n.id)){seenNotif.add(n.id);if(notifsReady&&!n.read)popNotif(n)}}
    notifsReady=true;refreshAll();
  },()=>{});
  unInv=db.collection('invites').where('to','==',me).onSnapshot(s=>{invites=s.docs.map(d=>({id:d.id,...d.data()}));refreshAll()},()=>{});
}
function stopSocial(){if(unPrefs)unPrefs();unPrefs=null;links.clear();notifs=[];notifsReady=false;seenNotif=new Set();invites=[]}

async function sendFriendReq(u){
  if(u===me||u===BOT)return;if(blockedEither(u))return toast('Can’t add','You can’t add this person.');
  const l=linkOf(u);if(l?.state==='friends')return toast('Already friends',disp(u)+' is already your friend.');
  if(l?.state==='pending'&&l.to===me)return acceptReq(u);
  if(l)return toast('Request already sent','Waiting for '+disp(u)+' to accept.');
  await db.doc('links/'+pairId(me,u)).set({members:[me,u].sort(),from:me,to:u,state:'pending',at:Date.now()});
  notify(u,{type:'friend',text:'sent you a friend request'});toast('Friend request sent',disp(u)+' will get a notification.',avHTML(u,'sm'));
}
async function acceptReq(u){const l=linkOf(u);if(!l)return;await db.doc('links/'+l.id).update({state:'friends',at:Date.now()});notify(u,{type:'friend_ok',text:'accepted your friend request'});toast('New friend!','You and '+disp(u)+' are now friends.',avHTML(u,'sm'))}
async function declineReq(u){const l=linkOf(u);if(l)await db.doc('links/'+l.id).delete()}
async function removeFriend(u){if(!await confirmBox('Remove '+disp(u)+' as a friend?','You’ll stop being friends. Your chat history stays.','Remove friend'))return;const l=linkOf(u);if(l)await db.doc('links/'+l.id).delete();toast('Friend removed',disp(u))}
async function setBlock(u,on){
  if(on&&!await confirmBox('Block '+disp(u)+'?','They can’t message you or see your status, and your friendship is removed. You can unblock any time in Settings → Privacy.','Block'))return false;
  const list=new Set(myProf().blocked||[]);on?list.add(u):list.delete(u);
  await db.doc('accounts/'+me).update({blocked:[...list]});
  if(on){const l=linkOf(u);if(l)await db.doc('links/'+l.id).delete().catch(()=>{})}
  toast(on?'Blocked':'Unblocked',disp(u));return true;
}
/* who may DM / invite me */
function mayContact(u,key){if(u===BOT)return true;const v=profiles.get(u)?.privacy?.[key]||'everyone';return v==='everyone'||isFriend(u)}

/* ---------- public friend list: each person keeps accounts/{me}.friends up to date so others can see it ---------- */
let friendSync='';
function syncFriendList(){
  if(!me)return;const list=[...links].filter(([,l])=>l.state==='friends').map(([u])=>u).sort();const key=list.join(',');
  if(key===friendSync)return;friendSync=key;
  if((profiles.get(me)?.friends||[]).join(',')===key)return;
  db.doc('accounts/'+me).update({friends:list}).catch(()=>{friendSync=''});
}
function friendsHTML(u){
  const list=(profiles.get(u)?.friends||[]).filter(f=>profiles.has(f)&&!profiles.get(f).banned);
  if(!list.length)return `<div class="info"><span>Friends</span><b>None yet</b></div>`;
  return `<div class="flist"><div class="fhead"><span>Friends</span><b>${list.length}</b></div><div class="fgrid">${list.slice(0,60).map(f=>`<button type="button" class="fchip" data-fprof="${esc(f)}" aria-label="View ${esc(disp(f))}’s profile"><span class="avw">${avHTML(f,'sm')}<span class="st ${statusOf(f)}"></span></span><span class="fn">${esc(disp(f))}</span></button>`).join('')}</div></div>`;
}
/* ---------- profile cards ---------- */
let profU=null;
function mutualGroups(u){return chats.filter(c=>isGroup(c)&&c.members.includes(u)&&c.members.includes(me))}
function openProfile(u){
  profU=u;const p=profiles.get(u)||{},st=statusOf(u),self=u===me;
  const mg=self?[]:mutualGroups(u);
  let a='';
  if(!self){
    if(!blockedEither(u))a+=`<button class="btn pri" data-pa="dm">${ic('chat',1)} Message</button>`;
    if(u!==BOT){
      const l=linkOf(u);
      if(!blockedEither(u)){if(!l)a+=`<button class="btn" data-pa="add">${ic('userplus',1)} Add friend</button>`;else if(l.state==='friends')a+=`<button class="btn" data-pa="unfriend">Remove friend</button>`;else if(l.to===me)a+=`<button class="btn pri" data-pa="accept">Accept request</button>`;else a+=`<button class="btn" disabled>Request sent</button>`}
      a+=iBlocked(u)?`<button class="btn" data-pa="unblock">Unblock</button>`:`<button class="btn" data-pa="block">Block</button>`;
      a+=`<button class="btn" data-pa="report">${ic('flag',1)} Report</button>`;
    }
  }else a+=`<button class="btn pri" data-pa="edit">${ic('edit',1)} Edit profile</button><button class="btn" data-pa="status">Set status</button>`;
  $('prof').innerHTML=`<button type="button" class="x" data-close aria-label="Close">${ic('x')}</button>
  <div class="pcard"><div class="banner" style="background:linear-gradient(120deg,${colorOf(u)},var(--acc))"></div>
  <span class="avw">${avHTML(u,'lg')}<span class="st ${st}"></span></span>
  <p class="pname">${esc(disp(u))}</p><p class="puser">${u===BOT?'Chat bot':'@'+esc(u)}</p>
  ${p.statusMsg&&!blockedEither(u)?`<p class="pstat">${esc(clean(p.statusMsg))}</p>`:''}</div>
  ${(u===BOT||p.bio)?`<div class="bio">${esc(clean(u===BOT?'I’m KChat’s chat buddy. Tag @claude in any chat and I’ll jump in!':p.bio))}</div>`:''}
  <div class="info"><span>Status</span><b class="sl ${st}">${esc(statusText(u)||'—')}</b></div>
  <div class="info"><span>Member since</span><b>${esc(fmtJoin(p.created))}</b></div>
  ${self||u===BOT?'':`<div class="info"><span>Mutual groups</span><b>${mg.length?mg.map(g=>esc(chatName(g))).join(', '):'None'}</b></div>`}
  ${!self&&isFriend(u)?'<div class="info"><span>Friends</span><b>✓ You’re friends</b></div>':''}
  ${blockedEither(u)?'':friendsHTML(u)}
  <div class="acts" style="margin-top:16px">${a}</div>`;
  openModal('profM');
}
$('prof').addEventListener('click',async e=>{
  const fp=e.target.closest('[data-fprof]');if(fp)return openProfile(fp.dataset.fprof);
  const b=e.target.closest('[data-pa]');if(!b)return;const u=profU,k=b.dataset.pa;
  try{
    if(k==='dm'){closeModal('profM');openDM(u)}
    else if(k==='add')await sendFriendReq(u);else if(k==='accept')await acceptReq(u);
    else if(k==='unfriend')await removeFriend(u);
    else if(k==='block')await setBlock(u,true);else if(k==='unblock')await setBlock(u,false);
    else if(k==='report'){closeModal('profM');openReport({type:'profile',target:u})}
    else if(k==='edit'){closeModal('profM');openSettings('profile')}
    else if(k==='status'){closeModal('profM');const r=$('meBtn').getBoundingClientRect();statusMenu(r.right+8,r.top-200)}
    if(!$('profM').classList.contains('hide'))setTimeout(()=>openProfile(u),300);
  }catch{toast('Something went wrong','Try again.')}
});

/* ---------- status menu (your avatar) ---------- */
function paintMe(){if(!me)return;paintAv($('meAv'),me);$('meSt').className='st '+myState()}
function statusMenu(x,y){
  const cur_=myProf().pstat||'auto',dots={auto:'on',idle:'away',dnd:'dnd',invisible:'off'};
  openMenu(`<div style="padding:8px 10px 10px;display:flex;gap:10px;align-items:center;border-bottom:1px solid var(--line);margin-bottom:4px">${avHTML(me)}<span style="overflow:hidden"><b style="display:block">${esc(disp(me))}</b><small style="color:var(--mute)">@${esc(me)}</small></span></div>
  ${Object.entries(PSTAT).map(([k,l])=>`<button class="mi" data-ps="${k}"><span class="st ${dots[k]}" style="position:static;border:0;width:12px;height:12px;flex:none"></span>${l}${cur_===k?' ✓':''}</button>`).join('')}
  <hr><button class="mi" data-ms="custom">${ic('smile')}Set custom status</button><button class="mi" data-ms="profile">${ic('user')}View my profile</button><button class="mi" data-ms="settings">${ic('sliders')}Settings</button><hr><button class="mi d" data-ms="out">${ic('logout')}Log out</button>`,x,y);
}
$('meBtn').addEventListener('click',()=>{const r=$('meBtn').getBoundingClientRect();statusMenu(r.right+10,r.bottom-380)});
$('setBtn').addEventListener('click',()=>openSettings('account'));
$('menu').addEventListener('click',async e=>{
  const b=e.target.closest('[data-ps],[data-ms]');if(!b)return;
  if(b.dataset.ps){closeMenu();try{await db.doc('accounts/'+me).update({pstat:b.dataset.ps});profiles.get(me).pstat=b.dataset.ps;pushPresence();paintMe();toast('Status set',PSTAT[b.dataset.ps]+(b.dataset.ps==='dnd'?' — pop-ups and sounds are paused':b.dataset.ps==='invisible'?' — you’ll appear offline':''))}catch{toast('Couldn’t change status','Try again.')}}
  else{const k=b.dataset.ms;closeMenu();if(k==='custom')openSettings('profile',true);else if(k==='profile')openProfile(me);else if(k==='settings')openSettings('account');else if(k==='out')logout()}
});

/* ---------- settings dashboard ---------- */
const SECTIONS=[['account','Account','user'],['profile','Profile','smile'],['privacy','Privacy','eye'],['security','Security','key'],['appearance','Appearance','palette'],['notifications','Notifications','bell'],['chats','Chat settings','msgset'],['a11y','Accessibility','a11y']];
let setSec='account',draftPic;
function openSettings(sec,focusStatus){
  dashKind='settings';setSec=sec||setSec;
  const secs=isSiteAdmin()?[...SECTIONS,['admin','Reports (admin)','flag']]:SECTIONS;
  $('dash').innerHTML=`<nav aria-label="Settings sections"><h2>Settings</h2>${secs.map(([k,l,i])=>`<button data-sec="${k}" class="${k===setSec?'on':''}">${ic(i)}${l}</button>`).join('')}<button data-sec="logout" style="margin-top:auto;color:var(--acc)">${ic('logout')}Log out</button></nav><div class="dbody" id="dbody"></div>`;
  renderSettings();openModal('dashM');
  if(focusStatus)setTimeout(()=>$('sm')?.focus(),50);
}
const sw=(id,on,label,desc)=>`<label class="set"><div><b>${label}</b>${desc?`<small>${desc}</small>`:''}</div><span class="sw"><input type="checkbox" id="${id}" ${on?'checked':''}><i></i></span></label>`;
const sel=(id,val,opts,label,desc)=>`<div class="set"><div><b>${label}</b>${desc?`<small>${desc}</small>`:''}</div><select class="field" id="${id}" aria-label="${esc(label)}">${opts.map(([v,l])=>`<option value="${v}" ${v===val?'selected':''}>${l}</option>`).join('')}</select></div>`;
function renderSettings(){
  const p=myProf(),pv=p.privacy||{},b=$('dbody');if(!b)return;
  const head=(t,d)=>`<button type="button" class="x" data-close aria-label="Close">${ic('x')}</button><h2>${t}</h2><p class="desc">${d}</p>`;
  const W=['everyone','Everyone'],F=['friends','Friends only'],N=['nobody','Nobody'];
  let h='';
  switch(setSec){
  case 'account':h=head('Account','Your login details. Your username is permanent and is how friends find you.')+
    `<div class="card2" style="display:flex;gap:14px;align-items:center">${avHTML(me,'lg')}<div><b style="font-size:1.2rem;display:block">${esc(disp(me))}</b><span style="color:var(--mute)">@${esc(me)}</span></div></div>
    <div class="info"><span>Username</span><b>@${esc(me)}</b></div><div class="info"><span>${ic('lock',1)}</span><b>Joined ${esc(fmtJoin(p.created))} (can’t be changed)</b></div>
    <div class="info"><span>Status</span><b>${esc(PSTAT[p.pstat||'auto'])}</b></div>
    <div class="acts" style="margin-top:16px"><button class="btn" data-go="profile">Edit profile</button><button class="btn" data-go="security">Change PIN</button><button class="btn dan" data-act="logout">${ic('logout',1)} Log out</button></div>`;break;
  case 'profile':h=head('Profile','How other people see you. Display names are unique across KChat; inside a group you can also set a nickname.')+
    `<div style="display:flex;gap:16px;align-items:center;margin-bottom:8px"><div class="av lg" id="setAv"></div><div class="acts"><button type="button" class="btn" id="picBtn">${ic('image',1)} Change picture</button><button type="button" class="btn" id="picDel">Remove</button></div></div>
    <input type="file" id="picIn" accept="image/png,image/jpeg,image/webp,image/gif" class="hide">
    <div class="fld" style="margin-top:12px"><label class="lb" for="dn">Display name</label><p class="desc">Up to 24 characters. Must be different from everyone else’s name.</p><input class="field" id="dn" maxlength="24" placeholder="${esc(me)}" value="${esc(p.display||'')}"></div>
    <div class="fld" style="margin-top:12px"><label class="lb" for="sm">Custom status</label><p class="desc">A short line shown under your name, like “🎮 playing Roblox”.</p><input class="field" id="sm" maxlength="60" value="${esc(p.statusMsg||'')}"></div>
    <div class="fld" style="margin-top:12px"><label class="lb" for="bioIn">Bio</label><p class="desc">Up to 160 characters on your profile card.</p><textarea class="field" id="bioIn" maxlength="160">${esc(p.bio||'')}</textarea></div>
    <button class="go" id="profSave">Save profile</button><div class="err" id="setErr" role="alert"></div>`;break;
  case 'privacy':{const bl=p.blocked||[];h=head('Privacy','Choose who sees your activity and who can reach you.')+
    sel('pvPres',pv.presence||'everyone',[W,F,N],'Online status','Who sees when you’re online, idle or busy.')+
    sel('pvLast',pv.lastSeen||'everyone',[W,F,N],'Last seen','Who sees when you were last on KChat.')+
    sel('pvDm',pv.dm||'everyone',[W,F],'Who can message you','People outside this can’t start a new chat with you.')+
    sel('pvInv',pv.invites||'everyone',[W,F],'Who can invite you to groups','Invites from others are blocked.')+
    sw('pvRead',pv.receipts!==false,'Read receipts','If off, others won’t see blue ticks when you read their messages.')+
    `<h3>BLOCKED PEOPLE · ${bl.length}</h3>`+(bl.length?bl.map(u=>`<div class="mem">${avHTML(u,'sm')}<span class="t"><b>${esc(disp(u))}</b><small>@${esc(u)}</small></span><button class="mini" data-unb="${esc(u)}">Unblock</button></div>`).join(''):'<p class="desc">You haven’t blocked anyone.</p>');break}
  case 'security':h=head('Security','Keep your account safe.')+
    `<div class="card2"><b>Change your PIN</b><p class="desc" style="margin-top:4px">Enter your current PIN, then a new 4-digit PIN.</p>
    <div class="grid2"><div><label class="lb" for="pinOld">Current PIN</label><input class="field" id="pinOld" inputmode="numeric" maxlength="4" type="password" autocomplete="off"></div><div><label class="lb" for="pinNew">New PIN</label><input class="field" id="pinNew" inputmode="numeric" maxlength="4" type="password" autocomplete="off"></div></div>
    <button class="btn pri" id="pinGo" style="margin-top:12px">Update PIN</button><div class="err" id="pinErr" role="alert"></div></div>
    <div class="card2"><b>This device</b><p class="desc" style="margin-top:4px">KChat remembers your login on this browser. Log out to forget it.</p><button class="btn dan" data-act="logout">${ic('logout',1)} Log out of this device</button></div>
    <div class="card2"><b>How KChat keeps data</b><p class="desc" style="margin:4px 0 0">Logins are handled by Firebase Authentication, and Google’s servers check every read and write against KChat’s security rules — you can only see chats you’re in.</p></div>`;break;
  case 'appearance':{const L={...LOOK_DEF,...prefs.look};h=head('Appearance','Make KChat yours. Saved to your account, so it follows you to other devices.')+
    sel('lkMode',L.mode,[['system','Match my device'],['light','Light'],['dark','Dark']],'Theme','Light, dark, or follow your device.')+
    `<div class="set" style="display:block"><b>Accent colour</b><small style="display:block;color:var(--mute);margin-bottom:10px">Used for your message bubbles, buttons and highlights.</small><div class="swatches">${ACCENTS.map(c=>`<button data-acc="${c}" class="${L.accent===c?'on':''}" style="background:${c}" aria-label="Accent ${c}"></button>`).join('')}</div></div>
    <div class="set" style="display:block"><b>Default chat background</b><small style="display:block;color:var(--mute);margin-bottom:10px">Each chat can override this from its ⋯ menu.</small><div class="bgs">${Object.keys(BGS).map(k=>`<button data-bg="${k}" class="${L.bg===k?'on':''}" style="background:${BGS[k]||'var(--soft)'}" aria-label="Background ${k}"></button>`).join('')}</div></div>`;break}
  case 'notifications':{const n=prefs.notif,muted=Object.keys(prefs.muted||{}).filter(isMuted);h=head('Notifications','Pick what alerts you and how.')+
    sw('nToast',n.toast,'Pop-up alerts','Show a small card when something new arrives.')+sw('nSound',n.sound,'Sound','Play a soft chime with pop-ups.')+sw('nPrev',n.preview,'Show message previews','Include message text in pop-ups.')+
    '<h3>ALERT ME ABOUT</h3>'+sw('nMsgs',n.msgs,'New messages','Direct messages and group messages.')+sw('nMent',n.mentions,'Mentions','When someone writes your @username.')+sw('nRep',n.replies,'Replies','When someone replies to your message.')+sw('nFr',n.friends,'Friend requests','New requests and accepted requests.')+sw('nInv',n.invites,'Group invitations','When you’re invited to a group.')+sw('nGrp',n.groups,'Group activity','Role changes, removals and reports for groups you moderate.')+
    `<p class="desc" style="margin-top:12px">Tip: set your status to <b>Do not disturb</b> to pause all pop-ups and sounds.</p><h3>MUTED CHATS · ${muted.length}</h3>`+(muted.length?muted.map(id=>{const c=chatById(id);return c?`<div class="mem">${chatAvHTML(c,'sm')}<span class="t"><b>${esc(chatName(c))}</b><small>${prefs.muted[id]===-1?'Muted until you unmute':'Until '+esc(ago(prefs.muted[id]))}</small></span><button class="mini" data-unmute="${esc(id)}">Unmute</button></div>`:''}).join(''):'<p class="desc">No muted chats.</p>');break}
  case 'chats':{const c=prefs.chat;h=head('Chat settings','How sending and reading messages works.')+
    sw('cEnter',c.enter,'Press Enter to send','Shift+Enter adds a new line. On phones, use the send button.')+sw('cAuto',c.autoload,'Load photos and videos automatically','Turn off to save data; tap a file to load it.')+sw('cTyping',c.typing,'Show when I’m typing','Others see “typing…” while you write.');break}
  case 'a11y':{const L={...LOOK_DEF,...prefs.look};h=head('Accessibility','Make KChat easier to read and use.')+
    `<div class="set" style="display:block"><b>Text size · <span id="fsV">${L.font}px</span></b><small style="display:block;color:var(--mute);margin-bottom:8px">Scales text across the whole app.</small><input type="range" id="lkFont" min="14" max="20" step="1" value="${L.font}" style="width:100%;accent-color:var(--me)" aria-label="Text size"></div>`+
    sw('lkMotion',L.motion,'Animations','Fades and slides. Turn off to reduce motion.');break}
  case 'admin':h=head('Reports','Open reports about profiles and direct messages. Group reports also go to each group’s moderators.')+'<div id="admList"><div class="skrow"><div class="sk c"></div><div class="l"><div class="sk"></div><div class="sk" style="width:60%"></div></div></div></div>';loadAdminReports();break;
  }
  b.innerHTML=h;
  if(setSec==='profile'){draftPic=picOf(me);paintDraft()}
  $('dash').querySelectorAll('nav [data-sec]').forEach(x=>x.classList.toggle('on',x.dataset.sec===setSec));
}
function paintDraft(){const el=$('setAv');if(!el)return;if(draftPic){el.innerHTML=`<img alt="" src="${draftPic}">`;el.style.background='none'}else{el.textContent=[...(($('dn')?.value||'').trim()||me)][0];el.style.background=colorOf(me)}}
async function squarePic(f,size=160){
  if(!/^image\/(png|jpeg|webp|gif)$/.test(f.type))throw new Error('type');if(f.size>15*1024*1024)throw new Error('size');
  const img=await createImageBitmap(f);const c=document.createElement('canvas');c.width=c.height=size;const x=c.getContext('2d'),m=Math.min(img.width,img.height);
  x.drawImage(img,(img.width-m)/2,(img.height-m)/2,m,m,0,0,size,size);return c.toDataURL('image/jpeg',.82);
}
async function updMe(patch,msg){try{await db.doc('accounts/'+me).update(patch);Object.assign(profiles.get(me)||{},patch);if(msg)toast('Saved',msg)}catch{toast('Couldn’t save','Try again.')}}
$('dash').addEventListener('click',async e=>{
  if(dashKind!=='settings')return;
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.sec){if(t.dataset.sec==='logout')return logout();setSec=t.dataset.sec;renderSettings();$('dbody').scrollTop=0;return}
  if(t.dataset.go){setSec=t.dataset.go;renderSettings();return}
  if(t.dataset.act==='logout')return logout();
  if(t.id==='picBtn')return $('picIn').click();
  if(t.id==='picDel'){draftPic=null;return paintDraft()}
  if(t.dataset.unb){await setBlock(t.dataset.unb,false);return renderSettings()}
  if(t.dataset.unmute){setMute(t.dataset.unmute,0);return renderSettings()}
  if(t.dataset.acc){prefs.look={...prefs.look,accent:t.dataset.acc};applyLook();savePrefs();return renderSettings()}
  if(t.dataset.bg){prefs.look={...prefs.look,bg:t.dataset.bg};applyLook();savePrefs();return renderSettings()}
  if(t.id==='profSave')return saveProfile(t);
  if(t.id==='pinGo')return changePin(t);
  if(await handleReportClick(e))return;
});
$('dash').addEventListener('change',async e=>{
  if(dashKind!=='settings')return;const el=e.target,id=el.id;
  if(id==='picIn'){const f=el.files[0];el.value='';if(!f)return;try{draftPic=await squarePic(f);paintDraft()}catch{flashErr($('setErr'),'Use a PNG, JPG, WebP or GIF picture.')}return}
  const pv={...(myProf().privacy||{})};
  const PV={pvPres:'presence',pvLast:'lastSeen',pvDm:'dm',pvInv:'invites'};
  if(PV[id]){pv[PV[id]]=el.value;return updMe({privacy:pv},'Privacy updated')}
  if(id==='pvRead'){pv.receipts=el.checked;return updMe({privacy:pv},'Read receipts '+(el.checked?'on':'off'))}
  const N={nToast:'toast',nSound:'sound',nPrev:'preview',nMsgs:'msgs',nMent:'mentions',nRep:'replies',nFr:'friends',nInv:'invites',nGrp:'groups'};
  if(N[id]){prefs.notif={...prefs.notif,[N[id]]:el.checked};savePrefs();if(id==='nSound'&&el.checked)setTimeout(ding,50);return}
  const C={cEnter:'enter',cAuto:'autoload',cTyping:'typing'};
  if(C[id]){prefs.chat={...prefs.chat,[C[id]]:el.checked};savePrefs();return}
  if(id==='lkMode'){prefs.look={...prefs.look,mode:el.value};applyLook();savePrefs();return}
  if(id==='lkMotion'){prefs.look={...prefs.look,motion:el.checked};applyLook();savePrefs();return}
  if(id==='lkFont'){prefs.look={...prefs.look,font:+el.value};applyLook();savePrefs();return}
});
$('dash').addEventListener('input',e=>{if(e.target.id==='lkFont'){$('fsV').textContent=e.target.value+'px';document.documentElement.style.setProperty('--fs',e.target.value+'px')}if(e.target.id==='dn')paintDraft()});
async function saveProfile(btn){
  const err=$('setErr');
  const n=$('dn').value.trim().replace(/\s+/g,' '),sm=$('sm').value.trim(),bio=$('bioIn').value.trim();
  if([n,sm,bio].some(hasBad))return err.textContent='🚫 No bad words in your profile!';
  if(n.toLowerCase().includes('claude'))return err.textContent='“Claude” is reserved for the bot.';
  const old=myProf().display||'';btn.disabled=true;err.textContent='';
  try{
    if(n&&nameKey(n)!==nameKey(old)){
      if(await nameTaken(n,me)){btn.disabled=false;return err.textContent='Someone already has the name “'+n+'”. Pick another — or set a nickname inside a group, where names can repeat.'}
      await claimName(n,old);
    }else if(!n&&old){try{const o=db.doc('names/'+hexKey(old)),os=await o.get();if(os.exists&&os.data().u===me)await o.delete()}catch{}}
    await db.doc('accounts/'+me).update({display:n,pfp:draftPic||'',statusMsg:sm,bio});
    toast('Profile saved','Looking good!',avHTML(me,'sm'));
  }catch(x){err.textContent=x?.code==='taken'?'That name was just taken. Pick another.':'Couldn’t save. Try again.'}
  btn.disabled=false;
}
async function changePin(btn){
  const o=$('pinOld').value,n=$('pinNew').value,err=$('pinErr');
  if(!/^\d{4}$/.test(o)||!/^\d{4}$/.test(n))return err.textContent='Both PINs must be 4 digits.';
  btn.disabled=true;
  try{await KC.changePin(me,o,n);$('pinOld').value=$('pinNew').value='';err.textContent='';toast('PIN changed','Use your new PIN next time you log in.')}
  catch(x){err.textContent=x?.message||'Couldn’t change PIN. Try again.'}
  btn.disabled=false;
}
async function logout(){
  if(!await confirmBox('Log out of KChat?','You’ll need your username and PIN to get back in.','Log out'))return;
  touchSeen(true);stopAll();try{await KC.signOut()}catch{}
stopSocial();closeChat();me=null;chats=[];profiles.clear();
  document.querySelectorAll('.modal').forEach(m=>m.classList.add('hide'));closeMenu();$('toasts').innerHTML='';fxKeys.clear();
  $('app').classList.add('hide');$('login').classList.remove('hide');pins.forEach(p=>p.value='');
}

/* ---------- notifications (notifs/{user}/items) ---------- */
function notify(to,data){
  if(!to||to===me||to===BOT||!db)return;if(blocksMe(to)||iBlocked(to))return;
  db.collection('notifs/'+to+'/items').add({...data,from:me,at:Date.now(),read:false}).catch(()=>{});
}
const NT={friend:['friends','userplus'],friend_ok:['friends','check'],invite:['invites','users'],mention:['mentions','chat'],reply:['replies','reply'],role:['groups','shield'],removed:['groups','door'],report:['groups','flag']};
function notifLine(n){return {who:n.from===BOT?'🤖 Claude':disp(n.from),text:clean(String(n.text||'').slice(0,160))}}
function popNotif(n){
  const [k]=NT[n.type]||['msgs'];if(!opt(k,true))return;if(n.chat&&isMuted(n.chat)&&n.type!=='mention')return;
  const {who,text}=notifLine(n);toast(who,opt('preview',true)?text:'New notification',avHTML(n.from,'sm'),()=>openNotif(n));
}
async function openNotif(n){
  if(!n.read)db.doc('notifs/'+me+'/items/'+n.id).update({read:true}).catch(()=>{});
  if(n.type?.startsWith('friend'))openProfile(n.from);
  else if(n.chat&&chatById(n.chat)){await openChat(n.chat,n.ch||'general');if(n.mid)jumpTo(n.mid)}
  else if(n.type==='invite')showView('notifs');
}

/* ---------- reports ---------- */
let repCtx=null;
function openReport(ctx){
  repCtx=ctx;const what={message:'message',profile:'@'+ctx.target,group:'group'}[ctx.type];
  openSheet('report','Report '+what,`<p class="desc">${ctx.group?'The group’s moderators':'KChat admins'} will review this. The person won’t know who reported them.</p>
  ${ctx.text?`<div class="preview">${esc(clean(ctx.text))}</div>`:''}
  <label class="lb" for="repWhy">Reason</label><select class="field" id="repWhy"><option>Spam</option><option>Bullying or harassment</option><option>Bad words or rude</option><option>Inappropriate content</option><option>Pretending to be someone</option><option>Something else</option></select>
  <div class="fld" style="margin-top:12px"><label class="lb" for="repTx">More details (optional)</label><textarea class="field" id="repTx" maxlength="300"></textarea></div>
  <button class="go dan" id="repGo">Send report</button>`);
}
$('genB').addEventListener('click',async e=>{
  if(genKind!=='report'||e.target.id!=='repGo')return;const c=repCtx;e.target.disabled=true;
  try{await db.collection('reports').add({type:c.type,target:c.target||'',chat:c.chat||'',ch:c.ch||'',mid:c.mid||'',group:c.group||'',text:String(c.text||'').slice(0,300),reason:$('repWhy').value,details:$('repTx').value.trim().slice(0,300),by:me,at:Date.now(),status:'open'});
    closeModal('genM');toast('Report sent','Thanks — moderators will take a look.');
    if(c.group){const g=chatById(c.group);for(const u of (g?.members||[]))if(u!==me&&can(g,u,'manage'))notify(u,{type:'report',chat:g.id,text:'reported a '+c.type+' in '+clean(g.name||'a group')})}
    else for(const a of (window.KC?.siteAdmins||SITE_ADMINS))notify(a,{type:'report',text:'sent a new '+c.type+' report'});
  }catch{e.target.disabled=false;toast('Couldn’t send','Try again.')}
});
async function loadAdminReports(){
  try{const s=await db.collection('reports').where('status','==','open').limit(300).get();
    const list=s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>b.at-a.at);
    const el=$('admList');if(el)el.innerHTML=list.length?list.map(r=>reportCard(r,true)).join(''):'<div class="empty"><span class="big">🎉</span>No open reports.</div>';
  }catch{const el=$('admList');if(el)el.innerHTML='<div class="empty">Couldn’t load reports.</div>'}
}
function reportCard(r,site){
  return `<div class="nitem" style="border:1px solid var(--line);margin-bottom:8px"><span class="t"><b>${ic('flag',1)} ${esc(r.type)} · ${esc(r.reason)}</b><small>by @${esc(r.by)} · ${esc(ago(r.at))}${r.target?' · about @'+esc(r.target):''}</small>${r.text?`<div class="preview" style="margin:8px 0">${esc(clean(r.text))}</div>`:''}${r.details?`<small>“${esc(clean(r.details))}”</small>`:''}
  <span class="acts" style="margin-top:8px">${r.mid&&r.chat?`<button class="mini" data-rv="${esc(r.id)}">Go to message</button><button class="mini dan" data-rdel="${esc(r.id)}">Delete message</button>`:''}${site&&r.type==='profile'&&r.target?`<button class="mini dan" data-rban="${esc(r.target)}">Ban account</button>`:''}<button class="mini pri" data-rok="${esc(r.id)}">Resolve</button><button class="mini" data-rno="${esc(r.id)}">Dismiss</button></span></span></div>`;
}
async function handleReportClick(e){
  const b=e.target.closest('[data-rv],[data-rdel],[data-rban],[data-rok],[data-rno]');if(!b)return false;
  const id=b.dataset.rv||b.dataset.rdel||b.dataset.rok||b.dataset.rno;
  try{
    const snap=id?await db.doc('reports/'+id).get():null;const r=snap?.exists?snap.data():{};
    if(b.dataset.rv){if(chatById(r.chat)){closeModal('dashM');closeModal('genM');await openChat(r.chat,r.ch||'general');jumpTo(r.mid)}else toast('Can’t open','You’re not in that chat, so you can’t view it.')}
    else if(b.dataset.rdel){if(await confirmBox('Delete this message for everyone?','This can’t be undone.','Delete')){await db.doc(msgPathFor(r.chat,r.ch)+'/'+r.mid).update({deleted:true,text:'',file:null,modBy:me});await db.doc('reports/'+id).update({status:'resolved',handledBy:me});if(r.group)audit(chatById(r.group),'deleted a reported message from @'+(r.target||'someone'));b.closest('.nitem').remove();toast('Message deleted','The report is resolved.')}}
    else if(b.dataset.rban){if(await confirmBox('Ban @'+b.dataset.rban+' from KChat?','They won’t be able to log in until an admin unbans them.','Ban account')){await db.doc('accounts/'+b.dataset.rban).update({banned:true});toast('Account banned','@'+b.dataset.rban)}}
    else{await db.doc('reports/'+id).update({status:b.dataset.rok?'resolved':'dismissed',handledBy:me});b.closest('.nitem').remove();toast(b.dataset.rok?'Resolved':'Dismissed','Report closed.')}
  }catch{toast('Something went wrong','Try again.')}
  return true;
}
