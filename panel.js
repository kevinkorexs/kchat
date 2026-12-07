/* KChat panel: rail navigation and the list views (DMs, groups, friends, notifications, saved, search) */
'use strict';
let view='dms',tabSel={dms:'all',groups:'all',friends:'online',notifs:'all',search:'all'},chatsReady=false;
let saved=[],unSaved=null,sCache=new Map(),sT=null;

/* ---------- scroll fade-ins: GSAP tweens, triggered when items scroll into view ---------- */
const fxKeys=new Set(),fxObs=new Map();
function fxShow(list){
  if(window.gsap)gsap.to(list,{opacity:1,y:0,duration:.4,stagger:.04,ease:'power2.out',overwrite:true,clearProps:'transform'});
  else list.forEach(el=>{el.style.transition='opacity .35s ease,transform .35s ease';el.style.opacity='';el.style.transform=''});
}
function fx(root){
  if(!root)return;
  const els=[...root.querySelectorAll('[data-k]')].filter(e=>!fxKeys.has(e.dataset.k));
  els.forEach(e=>fxKeys.add(e.dataset.k));
  if(!els.length||prefs.look?.motion===false||matchMedia('(prefers-reduced-motion:reduce)').matches||!('IntersectionObserver' in window))return;
  const sc=root.matches('.pbody,#msgs,.dbody,.sheet')?root:root.closest('.pbody,#msgs,.dbody,.sheet');
  let io=fxObs.get(sc||document);
  if(!io){io=new IntersectionObserver(en=>{const vis=en.filter(e=>e.isIntersecting).map(e=>e.target);vis.forEach(el=>io.unobserve(el));if(vis.length)fxShow(vis)},{root:sc||null,rootMargin:'0px 0px 30px 0px'});fxObs.set(sc||document,io)}
  for(const el of els){if(window.gsap)gsap.set(el,{opacity:0,y:14});else{el.style.opacity='0';el.style.transform='translateY(14px)'}io.observe(el)}
}
const skel=n=>Array.from({length:n},()=>'<div class="skrow"><div class="sk c"></div><div class="l"><div class="sk" style="width:55%"></div><div class="sk" style="width:85%"></div></div></div>').join('');

/* ---------- view switching ---------- */
const VIEWS={dms:['Messages','Search messages & people'],groups:['Groups','Search groups'],friends:['Friends','Search friends'],notifs:['Notifications',''],saved:['Saved messages','Search saved'],search:['Search','People, chats, messages, files, links…']};
function showView(v){
  view=v;document.querySelectorAll('.rail [data-view]').forEach(b=>b.classList.toggle('on',b.dataset.view===v));
  $('pTitle').textContent=VIEWS[v][0];$('pSearch').placeholder=VIEWS[v][1];$('pSearchW').classList.toggle('hide',!VIEWS[v][1]);$('pSearch').value='';
  if(v==='saved')startSaved();
  if($('app').classList.contains('collapsed'))$('app').classList.remove('collapsed');
  if(matchMedia('(max-width:760px)').matches&&$('app').classList.contains('chat'))closeChat();
  renderPanel();$('pBody').scrollTop=0;if(v==='search')setTimeout(()=>$('pSearch').focus(),30);
}
document.querySelectorAll('.rail [data-view]').forEach(b=>b.addEventListener('click',()=>showView(b.dataset.view)));
$('collapse').addEventListener('click',()=>$('app').classList.toggle('collapsed'));
$('pSearch').addEventListener('input',()=>{clearTimeout(sT);sT=setTimeout(renderPanel,view==='search'?300:120)});
function setTabs(list){const v=view;$('pTabs').innerHTML=list.map(([k,l,n])=>`<button data-tab="${k}" class="${tabSel[v]===k?'on':''}">${l}${n?`<span class="n">${n}</span>`:''}</button>`).join('');$('pTabs').classList.toggle('hide',!list.length)}
$('pTabs').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b){tabSel[view]=b.dataset.tab;renderPanel()}});
function setActs(html){$('pActs').innerHTML=html}
function refreshAll(){
  if(!me)return;paintMe();renderPanel();renderBadges();
  if(cur){paintHeader();paintTyping();paintChans()}
  if(genKind==='group'||dashKind==='group')refreshGroupPanel();
}
function renderBadges(){
  const ds=chats.filter(c=>!isGroup(c)&&!isArchived(c.id)&&chatUnread(c)&&!isMuted(c.id)).length;
  const gs=chats.filter(c=>isGroup(c)&&!isArchived(c.id)&&chatUnread(c)&&!isMuted(c.id)).length+invites.length;
  const fr=[...links.values()].filter(l=>l.state==='pending'&&l.to===me).length;
  const nn=notifs.filter(n=>!n.read).length;
  const set=(k,n)=>{const el=document.querySelector(`[data-badge="${k}"]`);el.textContent=n>99?'99+':n;el.classList.toggle('hide',!n)};
  set('dms',ds);set('groups',gs);set('friends',fr);set('notifs',nn);
  const tot=ds+gs+nn;document.title=(tot?`(${tot}) `:'')+'KChat Messenger';
}
function renderPanel(){
  if(!me)return;
  const q=$('pSearch').value.trim().toLowerCase();
  if(view==='dms'||view==='groups')return renderChats(q);
  if(view==='friends')return renderFriends(q);
  if(view==='notifs')return renderNotifs();
  if(view==='saved')return renderSaved(q);
  if(view==='search')return runSearch(q);
}

/* ---------- conversation list ---------- */
function chatUnread(c){
  if(!c)return 0;let n=0;
  if(typeof c.n==='number')n+=Math.max(0,c.n-(c.readN?.[me]||0));
  else if(c.lastFrom&&c.lastFrom!==me&&(c.lastAt||0)>(c.reads?.[me]||0))n+=1;
  if(isGroup(c))for(const ch of chanIds(c))if(ch!=='general'&&canViewChan(c,ch))n+=Math.max(0,(c.cn?.[ch]||0)-(c.creadN?.[ch]?.[me]||0));
  return n;
}
function previewOf(c){
  const ty=[...(typing.get(c.id)||[])].concat(...chanIds(c).map(ch=>[...(typing.get(c.id+':'+ch)||[])])).filter(u=>c.members.includes(u)&&!blockedEither(u));
  if(ty.length)return {ty:true,text:isGroup(c)?ty.map(u=>nameIn(u,c)).join(', ')+' typing…':'typing…'};
  if(!c.last)return {text:isGroup(c)?(c.desc?clean(c.desc):c.members.length+' members'):'Say hi 👋'};
  const who=c.lastFrom===me?'You: ':isGroup(c)&&c.lastFrom?nameIn(c.lastFrom,c)+': ':'';
  if(c.lastFrom&&c.lastFrom!==me&&iBlocked(c.lastFrom))return {text:'Message from someone you blocked'};
  return {text:who+clean(c.last)};
}
function chatRow(c){
  const un=chatUnread(c),mu=isMuted(c.id),pv=previewOf(c),dm=!isGroup(c),o=dm?dmOther(c):null;
  const av=dm?`<span class="avw">${avHTML(o)}<span class="st ${statusOf(o)}"></span></span>`:`<span class="avw">${chatAvHTML(c)}</span>`;
  const flags=(isPinned(c.id)?ic('pin',1):'')+(mu?ic('belloff',1):'');
  const mine=c.lastFrom===me&&c.last?ticksFor(c,{at:c.lastAt,from:me}):'';
  return `<button class="row${cur===c.id?' on':''}${un?' unread':''}" data-chat="${esc(c.id)}" data-k="c-${esc(c.id)}">${av}<span class="t"><span class="n"><span>${esc(chatName(c))}</span>${o===BOT?'<span class="chip" style="padding:1px 6px">BOT</span>':''}</span><span class="p${pv.ty?' ty':''}">${pv.ty?'':mine}${esc(pv.text)}</span></span><span class="r"><time>${esc(listTime(c.lastAt))}</time><span style="display:flex;gap:4px;align-items:center"><span class="flags">${flags}</span>${un?`<span class="cnt${mu?' muted':''}">${un>99?'99+':un}</span>`:''}</span></span></button>`;
}
function renderChats(q){
  const g=view==='groups';
  setActs(g?`<button class="ib" id="newGrp" aria-label="New group or join with code" title="New group">${ic('plus')}</button>`:`<button class="ib" id="newDm" aria-label="New message" title="New message">${ic('edit')}</button>`);
  const mine=chats.filter(c=>g?isGroup(c):!isGroup(c));
  const arch=mine.filter(c=>isArchived(c.id)),unr=mine.filter(c=>!isArchived(c.id)&&chatUnread(c));
  setTabs([['all','All'],['unread','Unread',unr.length||''],['archived','Archived',arch.length||'']]);
  if(!chatsReady){$('pBody').innerHTML=skel(7);return}
  const t=tabSel[view];
  let list=t==='archived'?arch:mine.filter(c=>!isArchived(c.id));
  if(t==='unread')list=list.filter(c=>chatUnread(c));
  if(q)list=mine.filter(c=>nameKey(chatName(c)+' '+(isGroup(c)?'':dmOther(c))).includes(q));
  list.sort((a,b)=>(isPinned(b.id)-isPinned(a.id))||((b.lastAt||0)-(a.lastAt||0)));
  let h='';
  if(g&&invites.length&&!q)h+=`<div class="sec">${ic('users',1)} INVITATIONS · ${invites.length}</div>`+invites.map(i=>`<div class="row" data-k="i-${esc(i.id)}" style="cursor:default"><span class="av sq" style="background:${colorOf(i.gid)}">${esc([...clean(i.name||'#')][0])}</span><span class="t"><span class="n"><span>${esc(clean(i.name||'Group'))}</span></span><span class="p">Invited by ${esc(disp(i.from))}</span></span><span class="acts"><button class="mini pri" data-ij="${esc(i.id)}">Join</button><button class="mini" data-id_="${esc(i.id)}" aria-label="Decline">${ic('x',1)}</button></span></div>`).join('');
  const pinned=list.filter(c=>isPinned(c.id)),rest=list.filter(c=>!isPinned(c.id));
  if(pinned.length&&!q)h+=`<div class="sec">${ic('pin',1)} PINNED</div>`+pinned.map(chatRow).join('')+(rest.length?`<div class="sec">${g?'ALL GROUPS':'ALL MESSAGES'}</div>`:'');
  h+=(q||!pinned.length?list:rest).map(chatRow).join('');
  if(!g&&q){const ppl=[...profiles.keys()].filter(u=>u!==me&&!profiles.get(u)?.banned&&!mine.some(c=>dmOther(c)===u)&&(u.includes(q)||nameKey(disp(u)).includes(q))).slice(0,6);
    if(ppl.length)h+=`<div class="sec">START A NEW CHAT</div>`+ppl.map(u=>`<button class="row" data-dm="${esc(u)}" data-k="p-${esc(u)}"><span class="avw">${avHTML(u)}<span class="st ${statusOf(u)}"></span></span><span class="t"><span class="n"><span>${esc(disp(u))}</span></span><span class="p">@${esc(u)} · ${esc(statusText(u))}</span></span></button>`).join('')}
  if(!h)h=q?`<div class="empty"><span class="big">🔍</span>Nothing matches “${esc(q)}”.</div>`:t==='archived'?'<div class="empty"><span class="big">🗄️</span>No archived chats. Right-click or long-press a chat to archive it.</div>':t==='unread'?'<div class="empty"><span class="big">✅</span>You’ve read everything.</div>':g?`<div class="empty"><span class="big">👥</span>No groups yet.<br><button class="btn pri" id="newGrp2" style="margin-top:12px">${ic('plus',1)} Create a group</button></div>`:'<div class="empty"><span class="big">💬</span>No chats yet. Search a username above to start one.</div>';
  $('pBody').innerHTML=h;fx($('pBody'));
}
$('pActs').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.id==='newGrp')openNewGroup();else if(b.id==='newDm')openNewDm();else if(b.dataset.pa2)panelAction(b.dataset.pa2)});
function openNewDm(){
  const fr=[...links.keys()].filter(isFriend);
  openSheet('newdm','New message',`<p class="desc">Pick a friend, or search anyone by username.</p><input class="field" id="ndIn" placeholder="Search by name or @username" autocomplete="off"><div id="ndList" style="margin-top:10px"></div>`);
  const paint=()=>{const q=($('ndIn').value||'').trim().toLowerCase().replace(/^@/,'');const pool=q?[...profiles.keys()].filter(u=>u!==me&&!profiles.get(u)?.banned&&(u.includes(q)||nameKey(disp(u)).includes(q))):[...(KC.bot?[BOT]:[]),...fr];
    $('ndList').innerHTML=pool.slice(0,30).map(u=>`<button class="row" data-dm="${esc(u)}"><span class="avw">${avHTML(u)}<span class="st ${statusOf(u)}"></span></span><span class="t"><span class="n"><span>${esc(disp(u))}</span></span><span class="p">@${esc(u)}${isFriend(u)?' · friend':''}</span></span></button>`).join('')||'<div class="empty">No one found.</div>'};
  $('ndIn').addEventListener('input',paint);paint();setTimeout(()=>$('ndIn').focus(),30);
}
$('genB').addEventListener('click',e=>{if(genKind!=='newdm')return;const b=e.target.closest('[data-dm]');if(b){closeModal('genM');openDM(b.dataset.dm)}});

/* row clicks, context menus, long-press */
$('pBody').addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;
  try{
    if(b.id==='newGrp2')return openNewGroup();
    if(b.dataset.chat)return openChat(b.dataset.chat);
    if(b.dataset.dm)return openDM(b.dataset.dm);
    if(b.dataset.ij)return acceptInvite(b.dataset.ij);
    if(b.dataset.id_)return declineInvite(b.dataset.id_);
    if(b.dataset.prof)return openProfile(b.dataset.prof);
    if(b.dataset.acc)return acceptReq(b.dataset.acc);
    if(b.dataset.dec)return declineReq(b.dataset.dec);
    if(b.dataset.unb)return setBlock(b.dataset.unb,false);
    if(b.dataset.fmore){const r=b.getBoundingClientRect();return friendMenu(b.dataset.fmore,r.left,r.bottom)}
    if(b.dataset.nf){tabSel.notifs=b.dataset.nf;return renderNotifs()}
    if(b.dataset.na)return notifAction(b.dataset.na);
    if(b.dataset.nx)return db.doc('notifs/'+me+'/items/'+b.dataset.nx).delete();
    if(b.dataset.nopen){const n=notifs.find(x=>x.id===b.dataset.nopen);if(n)return openNotif(n)}
    if(b.dataset.fa)return acceptReq(b.dataset.fa);if(b.dataset.fd)return declineReq(b.dataset.fd);
    if(b.dataset.sv){const s=saved.find(x=>x.id===b.dataset.sv);if(s){if(!chatById(s.chat))return toast('Can’t open','You’re no longer in that chat.');await openChat(s.chat,s.ch||'general');jumpTo(s.mid)}return}
    if(b.dataset.svx){await db.doc('saved/'+me+'/items/'+b.dataset.svx).delete();return toast('Removed from saved','')}
    if(b.dataset.go){const [kind,a,c,d]=b.dataset.go.split('|');if(kind==='u')return openProfile(a);if(kind==='c')return openChat(a);if(kind==='m'){await openChat(a,c);return jumpTo(d)}}
    if(b.dataset.sf){tabSel.search=b.dataset.sf;return renderPanel()}
    if(b.id==='frAddGo')return addFriendFromPanel();
  }catch{toast('Something went wrong','Please try again.')}
});
function chatMenu(id,x,y){
  const c=chatById(id);if(!c)return;const un=chatUnread(c);
  openMenu(`<div style="padding:6px 10px 8px;font-weight:700;border-bottom:1px solid var(--line);margin-bottom:4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(chatName(c))}</div>
  <button class="mi" data-cm="open">${ic('chat')}Open</button>
  ${un?`<button class="mi" data-cm="read">${ic('check')}Mark as read</button>`:''}
  <button class="mi" data-cm="pin">${ic('pin')}${isPinned(id)?'Unpin chat':'Pin to top'}</button>
  <button class="mi" data-cm="arch">${ic('archive')}${isArchived(id)?'Unarchive':'Archive'}</button>
  ${isMuted(id)?`<button class="mi" data-cm="unmute">${ic('bell')}Unmute</button>`:`<button class="mi" data-cm="m8">${ic('belloff')}Mute for 8 hours</button><button class="mi" data-cm="m7">${ic('belloff')}Mute for 1 week</button><button class="mi" data-cm="mf">${ic('belloff')}Mute until I unmute</button>`}
  <hr><button class="mi" data-cm="info">${ic('info')}${isGroup(c)?'Group info':'View profile'}</button>
  ${isGroup(c)?`<button class="mi d" data-cm="leave">${ic('door')}Leave group</button>`:''}`,x,y);
  $('menu').dataset.chat=id;
}
$('menu').addEventListener('click',async e=>{
  const b=e.target.closest('[data-cm]');if(!b)return;const id=$('menu').dataset.chat,c=chatById(id);closeMenu();if(!c)return;
  const k=b.dataset.cm;
  if(k==='open')openChat(id);else if(k==='read')markRead(c,null,true);else if(k==='pin')togglePin(id);else if(k==='arch')toggleArchive(id);
  else if(k==='unmute')setMute(id,0);else if(k==='m8')setMute(id,Date.now()+8*3600e3);else if(k==='m7')setMute(id,Date.now()+7*86400e3);else if(k==='mf')setMute(id,-1);
  else if(k==='info')isGroup(c)?openGroupInfo(id):openProfile(dmOther(c));else if(k==='leave')leaveGroup(c);
});
function friendMenu(u,x,y){
  openMenu(`<button class="mi" data-fm="dm">${ic('chat')}Message</button><button class="mi" data-fm="prof">${ic('user')}View profile</button><hr><button class="mi" data-fm="rm">${ic('x')}Remove friend</button><button class="mi d" data-fm="block">${ic('lock')}Block</button>`,x,y);$('menu').dataset.u=u;
}
$('menu').addEventListener('click',e=>{const b=e.target.closest('[data-fm]');if(!b)return;const u=$('menu').dataset.u;closeMenu();({dm:()=>openDM(u),prof:()=>openProfile(u),rm:()=>removeFriend(u),block:()=>setBlock(u,true)})[b.dataset.fm]()});
$('pBody').addEventListener('contextmenu',e=>{const r=e.target.closest('[data-chat]');if(r){e.preventDefault();chatMenu(r.dataset.chat,e.clientX,e.clientY)}});
function longPress(root,sel,cb){
  let t=null,sx=0,sy=0;
  root.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')return;const el=e.target.closest(sel);if(!el)return;sx=e.clientX;sy=e.clientY;t=setTimeout(()=>{t=null;el.dataset.lp='1';cb(el,e.clientX,e.clientY)},480)});
  const stop=e=>{if(t&&(e.type!=='pointermove'||Math.hypot(e.clientX-sx,e.clientY-sy)>10)){clearTimeout(t);t=null}};
  ['pointerup','pointercancel','pointermove','pointerleave'].forEach(ev=>root.addEventListener(ev,stop));
  root.addEventListener('click',e=>{const el=e.target.closest(sel);if(el?.dataset.lp){delete el.dataset.lp;e.preventDefault();e.stopImmediatePropagation()}},true);
}
longPress($('pBody'),'[data-chat]',(el,x,y)=>chatMenu(el.dataset.chat,x,y));

/* ---------- friends view ---------- */
function renderFriends(q){
  setActs('');
  const inc=[],out=[],fr=[];
  for(const [u,l] of links){if(l.state==='friends')fr.push(u);else if(l.to===me)inc.push(u);else out.push(u)}
  const bl=myProf().blocked||[];
  const onl=fr.filter(u=>statusOf(u)!=='off');
  setTabs([['online','Online',onl.length||''],['all','All',fr.length||''],['pending','Pending',inc.length||''],['blocked','Blocked',bl.length||'']]);
  const sOrd={on:0,dnd:1,away:2,off:3};
  const row=(u,btns)=>`<div class="row" data-k="f-${esc(u)}" style="cursor:default"><button class="avw" data-prof="${esc(u)}" style="background:none;padding:0;min-height:0;line-height:0" aria-label="View ${esc(disp(u))}’s profile">${avHTML(u)}<span class="st ${statusOf(u)}"></span></button><span class="t"><span class="n"><span>${esc(disp(u))}</span></span><span class="p">${esc(profiles.get(u)?.statusMsg&&!blockedEither(u)?clean(profiles.get(u).statusMsg):'@'+u+' · '+(statusText(u)||''))}</span></span><span class="acts">${btns}</span></div>`;
  const t=tabSel.friends;const match=u=>!q||u.includes(q)||nameKey(disp(u)).includes(q);
  let h=`<form class="card2" id="frAdd" style="margin:4px 4px 10px;display:flex;gap:8px;padding:10px" onsubmit="return false"><input class="field" id="frIn" placeholder="Add friend by @username" autocapitalize="off" spellcheck="false" maxlength="17" style="min-height:42px;background:var(--sheet)"><button class="btn pri mini" id="frAddGo" style="min-height:42px">Send</button></form><div class="err" id="frErr" style="margin:-6px 10px 6px"></div>`;
  if(t==='pending'){
    h+=inc.filter(match).length?`<div class="sec">INCOMING · ${inc.length}</div>`+inc.filter(match).map(u=>row(u,`<button class="mini pri" data-acc="${esc(u)}">Accept</button><button class="mini" data-dec="${esc(u)}" aria-label="Decline">${ic('x',1)}</button>`)).join(''):'';
    h+=out.filter(match).length?`<div class="sec">SENT · ${out.length}</div>`+out.filter(match).map(u=>row(u,`<button class="mini" data-dec="${esc(u)}">Cancel</button>`)).join(''):'';
    if(!inc.length&&!out.length)h+='<div class="empty"><span class="big">📭</span>No pending requests.</div>';
  }else if(t==='blocked'){
    h+=bl.filter(match).length?bl.filter(match).map(u=>row(u,`<button class="mini" data-unb="${esc(u)}">Unblock</button>`)).join(''):'<div class="empty"><span class="big">🕊️</span>You haven’t blocked anyone.</div>';
  }else{
    const list=(t==='online'?onl:fr).filter(match).sort((a,b)=>sOrd[statusOf(a)]-sOrd[statusOf(b)]||disp(a).localeCompare(disp(b)));
    h+=list.length?`<div class="sec">${t==='online'?'ONLINE':'ALL FRIENDS'} · ${list.length}</div>`+list.map(u=>row(u,`<button class="ib" data-dm="${esc(u)}" aria-label="Message ${esc(disp(u))}">${ic('chat',1)}</button><button class="ib" data-fmore="${esc(u)}" aria-label="More">${ic('more',1)}</button>`)).join('')
      :`<div class="empty"><span class="big">${t==='online'?'😴':'👋'}</span>${t==='online'?'None of your friends are online right now.':'No friends yet. Add someone above!'}</div>`;
  }
  $('pBody').innerHTML=h;fx($('pBody'));
}
async function addFriendFromPanel(){
  const u=$('frIn').value.trim().toLowerCase().replace(/^@/,''),err=$('frErr');
  if(!UNAME.test(u))return flashErr(err,'Usernames are 3–16 letters, numbers or _.');
  if(u===me)return flashErr(err,'That’s you!');if(u===BOT)return flashErr(err,'Claude is a bot — open it from Messages.');
  try{const s=await db.doc('accounts/'+u).get();if(!s.exists)return flashErr(err,'No one is called @'+u+'.');await sendFriendReq(u);$('frIn').value=''}catch{flashErr(err,'Couldn’t send the request. Try again.')}
}
$('pBody').addEventListener('keydown',e=>{if(e.target.id==='frIn'&&e.key==='Enter'){e.preventDefault();addFriendFromPanel()}});

/* ---------- notifications view ---------- */
function renderNotifs(){
  setActs(`<button class="ib" data-pa2="readall" aria-label="Mark all as read" title="Mark all read">${ic('check2')}</button><button class="ib" data-pa2="clear" aria-label="Clear all" title="Clear all">${ic('trash')}</button>`);
  const F={all:()=>true,mentions:n=>n.type==='mention'||n.type==='reply',friends:n=>n.type?.startsWith('friend'),groups:n=>['invite','role','removed','report'].includes(n.type)};
  const un=notifs.filter(n=>!n.read).length;
  setTabs([['all','All',un||''],['mentions','Mentions'],['friends','Friends'],['groups','Groups']]);
  const t=tabSel.notifs,list=notifs.filter(F[t]||F.all);
  let h='';
  if((t==='all'||t==='groups')&&invites.length)h+=`<div class="sec">GROUP INVITATIONS</div>`+invites.map(i=>`<div class="nitem new" data-k="iv-${esc(i.id)}">${avHTML(i.from,'sm')}<span class="t"><b>${esc(disp(i.from))}</b> invited you to <b>${esc(clean(i.name||'a group'))}</b><small>${esc(ago(i.at))}</small><span class="acts" style="margin-top:8px"><button class="mini pri" data-ij="${esc(i.id)}">Join group</button><button class="mini" data-id_="${esc(i.id)}">Decline</button></span></span></div>`).join('');
  if(list.length){const today=dayKey(Date.now());let lastD='';
    h+=list.map(n=>{const {who,text}=notifLine(n),[,icn]=NT[n.type]||['','bell'];const d=dayKey(n.at)===today?'TODAY':'EARLIER';const sec=d!==lastD?`<div class="sec">${d}</div>`:'';lastD=d;
      let act='';
      if(n.type==='friend'){const l=linkOf(n.from);if(l&&l.state==='pending'&&l.to===me)act=`<span class="acts" style="margin-top:8px"><button class="mini pri" data-fa="${esc(n.from)}">Accept</button><button class="mini" data-fd="${esc(n.from)}">Decline</button></span>`}
      return sec+`<div class="nitem${n.read?'':' new'}" data-k="n-${esc(n.id)}"><span class="avw">${avHTML(n.from,'sm')}<span class="st" style="background:var(--me);border-width:2px;width:18px;height:18px;display:grid;place-items:center;color:#fff">${ic(icn,1).replace('class="i s"','class="i s" style="width:10px;height:10px"')}</span></span><button class="t" data-nopen="${esc(n.id)}" style="background:none;padding:0;min-height:0;text-align:left;font-weight:400"><b>${esc(who)}</b> ${esc(text)}<small>${esc(ago(n.at))}</small></button>${act}<button class="x2" data-nx="${esc(n.id)}" aria-label="Remove">${ic('x',1)}</button></div>`}).join('');
  }
  if(!h)h='<div class="empty"><span class="big">🔔</span>You’re all caught up.</div>';
  $('pBody').innerHTML=h;fx($('pBody'));
}
async function panelAction(k){
  try{
    if(k==='readall'){const un=notifs.filter(n=>!n.read);for(const n of un)await db.doc('notifs/'+me+'/items/'+n.id).update({read:true});if(un.length)toast('All caught up',un.length+' marked as read')}
    else if(k==='clear'){if(notifs.length&&await confirmBox('Clear all notifications?','This removes them for good.','Clear all')){for(const n of notifs)await db.doc('notifs/'+me+'/items/'+n.id).delete();toast('Cleared','Notifications removed')}}
  }catch{toast('Something went wrong','Try again.')}
}
function notifAction(k){return panelAction(k)}

/* ---------- saved messages (saved/{user}/items) ---------- */
function startSaved(){
  if(unSaved||!me)return;
  unSaved=db.collection('saved/'+me+'/items').orderBy('savedAt','desc').limit(300).onSnapshot(s=>{saved=s.docs.map(d=>({id:d.id,...d.data()}));if(view==='saved')renderPanel();if(cur)rerenderMsgs()},()=>{});
}
function renderSaved(q){
  setActs('');setTabs([]);
  const list=saved.filter(s=>!q||String(s.text||'').toLowerCase().includes(q)||String(s.fname||'').toLowerCase().includes(q));
  $('pBody').innerHTML=list.length?list.map(s=>{const c=chatById(s.chat);return `<div class="row" data-k="s-${esc(s.id)}" style="align-items:flex-start;cursor:default">${avHTML(s.from,'sm')}<button class="t" data-sv="${esc(s.id)}" style="background:none;padding:0;min-height:0;text-align:left;font-weight:400"><span class="n"><span>${esc(c?nameIn(s.from,c):disp(s.from))}</span><small style="color:var(--mute);font-weight:400">${esc(c?chatName(c):'')}</small></span><span style="display:block;white-space:pre-wrap;overflow-wrap:anywhere;font-size:.9rem;margin-top:2px">${s.fname?'📎 '+esc(clean(s.fname))+'\n':''}${esc(clean(String(s.text||'').slice(0,300)))}</span><small style="color:var(--mute)">${esc(ago(s.at))}</small></button><button class="ib" data-svx="${esc(s.id)}" aria-label="Remove from saved">${ic('trash',1)}</button></div>`}).join('')
    :`<div class="empty"><span class="big">⭐</span>${q?'Nothing saved matches that.':'Save messages to find them here later. Open a message’s menu and choose “Save message”.'}</div>`;
  fx($('pBody'));
}

/* ---------- global search ---------- */
async function chatMsgs(c,ch){
  const key=c.id+'|'+ch,hit=sCache.get(key);if(hit&&Date.now()-hit.t<45000)return hit.list;
  const s=await db.collection(msgPathFor(c.id,ch)).orderBy('at','desc').limit(300).get();
  const list=s.docs.map(d=>({id:d.id,...d.data()})).filter(m=>!m.deleted&&!m.sys&&!(m.hiddenFor||[]).includes(me)&&!blockedEither(m.from));
  sCache.set(key,{t:Date.now(),list});return list;
}
const URLRE=/https:\/\/[^\s<>"']+/gi;
let searchSeq=0;
async function runSearch(q,scopeId,box){
  const inPanel=!box;box=box||$('pBody');const seq=++searchSeq;
  const filt=inPanel?tabSel.search:(box.dataset.f||'all');
  if(inPanel){setActs('');setTabs([['all','All'],['people','People'],['chats','Chats'],['groups','Groups'],['msgs','Messages'],['files','Files'],['links','Links']])}
  if(!q&&!['files','links'].includes(filt)){box.innerHTML='<div class="empty"><span class="big">🔍</span>Search people, chats, groups, messages, files and links.<br>Use the filters to narrow it down.</div>';return}
  const want=k=>filt==='all'||filt===k;let h='';
  if(!scopeId&&want('people')){const ppl=[...profiles.keys()].filter(u=>u!==me&&!profiles.get(u)?.banned&&(u.includes(q)||nameKey(disp(u)).includes(q))).slice(0,8);
    if(ppl.length)h+=`<div class="sec">PEOPLE</div>`+ppl.map(u=>`<button class="row" data-go="u|${esc(u)}" data-k="sp-${esc(u)}"><span class="avw">${avHTML(u)}<span class="st ${statusOf(u)}"></span></span><span class="t"><span class="n"><span>${esc(disp(u))}</span></span><span class="p">@${esc(u)} · ${esc(statusText(u))}</span></span></button>`).join('')}
  if(!scopeId&&(want('chats')||want('groups'))){const cs=chats.filter(c=>(filt==='groups'?isGroup(c):filt==='chats'?!isGroup(c):true)&&nameKey(chatName(c)+' '+(c.desc||'')).includes(q)).slice(0,10);
    if(cs.length)h+=`<div class="sec">${filt==='groups'?'GROUPS':filt==='chats'?'CHATS':'CHATS & GROUPS'}</div>`+cs.map(c=>`<button class="row" data-go="c|${esc(c.id)}" data-k="sc-${esc(c.id)}">${chatAvHTML(c)}<span class="t"><span class="n"><span>${esc(chatName(c))}</span></span><span class="p">${isGroup(c)?c.members.length+' members':'Direct message'}${isArchived(c.id)?' · archived':''}</span></span></button>`).join('')}
  if(want('msgs')||want('files')||want('links')){
    box.innerHTML=h+'<div class="sec">MESSAGES</div>'+skel(3);
    const pool=scopeId?[chatById(scopeId)].filter(Boolean):chats;const found=[];
    try{for(const c of pool){for(const ch of chanIds(c)){if(!canViewChan(c,ch))continue;for(const m of await chatMsgs(c,ch)){
      const t=String(m.text||''),fn=m.file?.name||'',lk=t.match(URLRE)||[];
      if(filt==='files'&&!m.file)continue;if(filt==='links'&&!lk.length)continue;
      if(q&&!(t.toLowerCase().includes(q)||fn.toLowerCase().includes(q)))continue;
      found.push({c,ch,m})}}}}catch{}
    if(seq!==searchSeq)return;
    found.sort((a,b)=>b.m.at-a.m.at);
    const hl=s=>{const e=esc(s);if(!q)return e;const i=e.toLowerCase().indexOf(esc(q));return i<0?e:e.slice(0,i)+'<mark>'+e.slice(i,i+esc(q).length)+'</mark>'+e.slice(i+esc(q).length)};
    if(found.length)h+=`<div class="sec">${filt==='files'?'FILES':filt==='links'?'LINKS':'MESSAGES'} · ${found.length}</div>`+found.slice(0,80).map(({c,ch,m})=>`<button class="row" data-go="m|${esc(c.id)}|${esc(ch)}|${esc(m.id)}" data-k="sm-${esc(m.id)}" style="align-items:flex-start">${avHTML(m.from,'sm')}<span class="t"><span class="n"><span>${esc(nameIn(m.from,c))}</span><small style="color:var(--mute);font-weight:400">${scopeId?'':'in '+esc(chatName(c))}${ch!=='general'?' #'+esc(chanName(c,ch)):''}</small></span><span style="font-size:.88rem;color:var(--mute);display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${m.file?'📎 '+hl(clean(m.file.name))+' ':''}${hl(clean(m.text||''))}</span></span><span class="r">${esc(listTime(m.at))}</span></button>`).join('');
  }
  box.innerHTML=h||`<div class="empty"><span class="big">🤷</span>Nothing found for “${esc(q)}”.</div>`;fx(box);
}
