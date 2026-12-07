/* KChat groups: roles & permissions, create/join, invitations, group dashboard, moderation, audit log */
'use strict';
const PERMS=[['send','Send messages','Post in the group and its open channels'],['invite','Invite people','Send invitations and share the invite code'],['edit','Edit group info','Change the name, picture and description'],['pin','Pin messages','Pin and unpin messages for everyone'],['del','Delete messages','Remove other people’s messages'],['manage','Moderate members','Remove, time out and ban members below them'],['roles','Manage roles','Create roles and assign them to members below them'],['channels','Manage channels','Create, edit and delete channels']];
const ROLE_COLORS=['#e0115f','#7c3aed','#2f5bff','#0ea5e9','#10b981','#f59e0b','#ff5a4e','#64748b'];

/* ---------- roles & permissions ---------- */
function roleOf(c,u){if(!isGroup(c))return 'member';if(u===c.owner)return 'owner';const r=c.roles?.[u];return typeof r==='string'&&(r==='admin'||c.customRoles?.[r])?r:'member'}
function rankOf(c,u){if(!isGroup(c))return 0;const r=roleOf(c,u);if(r==='owner')return 1000;if(r==='admin')return 500;if(r==='member')return 0;return Math.min(400,Math.max(1,+c.customRoles[r]?.pos||1))}
function roleColor(c,u){const r=roleOf(c,u);if(r==='owner')return '#d97706';if(r==='admin')return '#e0115f';const cr=c.customRoles?.[r];return cr&&/^#[0-9a-f]{6}$/i.test(cr.color)?cr.color:''}
function roleName(c,r){if(r==='owner')return 'Owner';if(r==='admin')return 'Admin';if(r==='member')return 'Member';return clean(c.customRoles?.[r]?.name||'Role')}
function roleBadge(c,u){if(u===BOT)return '<span class="rolebadge" style="background:var(--acc)">BOT</span>';const r=roleOf(c,u);if(r==='member')return '';return `<span class="rolebadge" style="background:${roleColor(c,u)||'var(--mute)'}">${r==='owner'?'👑 ':''}${esc(roleName(c,r))}</span>`}
function can(c,u,p,ch){
  if(!c)return false;
  if(!isGroup(c))return ['send','pin','edit'].includes(p);
  if(!c.members?.includes(u)||(c.banned||[]).includes(u))return false;
  if(u===c.owner)return true;
  const rank=rankOf(c,u),r=roleOf(c,u);
  if(p==='send'){
    const x=c.restricted?.[u];if(typeof x==='number'&&(x===-1||x>Date.now()))return false;
    if(ch&&ch!=='general'){const o=chanObj(c,ch);if(o.send==='admins')return rank>=500||!!c.customRoles?.[r]?.perms?.channels;if(o.send==='roles')return rank>=500||(o.roles||[]).includes(r)}
  }
  if(rank>=500)return c.adminPerms?.[p]!==false;
  if(c.customRoles?.[r]?.perms?.[p])return true;
  const s=c.settings||{};
  if(p==='send')return s.send!=='admins';if(p==='invite')return s.invite!=='admins';if(p==='edit')return s.edit==='all';if(p==='pin')return s.pin==='all';
  return false;
}
const canActOn=(c,actor,target,p)=>target!==c.owner&&can(c,actor,p)&&rankOf(c,actor)>rankOf(c,target);
function audit(c,text){if(c&&isGroup(c))db.collection('chats/'+c.id+'/audit').add({by:me,text:String(text).slice(0,200),at:Date.now()}).catch(()=>{})}
async function gUpdate(c,patch,okMsg){try{await db.doc('chats/'+c.id).update(patch);if(okMsg)toast(okMsg,chatName(c));return true}catch{toast('Couldn’t save','Try again.');return false}}

/* ---------- create / join ---------- */
const CH_PRESETS=[['announcements','announcements','announce','admins','Only admins post; everyone reads'],['gaming','gaming','text','all',''],['media','media','text','all','Photos, clips and files'],['off-topic','off-topic','text','all','']];
let ngPic=null,ngSel=new Set();
function inviteCandidates(c){
  const set=new Set([...links.keys()].filter(isFriend));for(const x of chats)if(!isGroup(x)){const o=dmOther(x);if(o!==BOT)set.add(o)}
  return [...set].filter(u=>u!==me&&profiles.has(u)&&!blockedEither(u)&&!(c?.members||[]).includes(u));
}
function openNewGroup(tab){
  ngPic=null;ngSel=new Set();const t=tab||'create';
  openSheet('newgrp',t==='join'?'Join a group':'Create a group',`<div class="tabs" style="margin-bottom:16px"><button type="button" data-ngt="create" class="${t==='create'?'on':''}">Create</button><button type="button" data-ngt="join" class="${t==='join'?'on':''}">Join with code</button></div>`+(t==='join'?
  `<p class="desc">Ask someone in the group for its invite code.</p><input class="field code" id="jcIn" maxlength="10" placeholder="ABCD2345" autocomplete="off" style="text-transform:uppercase;text-align:center"><button class="go" id="jcGo">Join group</button><div class="err" id="ngErr"></div>`:
  `<div style="display:flex;gap:14px;align-items:center;margin-bottom:14px"><button type="button" class="av sq lg" id="ngAv" style="background:var(--soft2);color:var(--mute)" aria-label="Add group picture">${ic('image')}</button><div style="flex:1"><label class="lb" for="ngName">Group name</label><input class="field" id="ngName" maxlength="40" placeholder="e.g. Squad 🎮"></div></div>
  <input type="file" id="ngPicIn" accept="image/png,image/jpeg,image/webp,image/gif" class="hide">
  <label class="lb" for="ngDesc">Description <span style="color:var(--mute);font-weight:400">(optional)</span></label><textarea class="field" id="ngDesc" maxlength="300" placeholder="What’s this group about?"></textarea>
  <h3>CHANNELS</h3><p class="desc">#general is always included. Add more now or later.</p><div class="grid2">${CH_PRESETS.map(([id,n,k,s,d])=>`<label class="chk"><input type="checkbox" data-chp="${id}" ${id==='announcements'?'checked':''}> #${n}${d?` <small style="color:var(--mute)">· ${d}</small>`:''}</label>`).join('')}</div>
  <h3>INVITE PEOPLE</h3><input class="field" id="ngQ" placeholder="Search friends" autocomplete="off"><div id="ngList" style="max-height:220px;overflow-y:auto;margin-top:6px"></div>
  <button class="go" id="ngGo">Create group</button><div class="err" id="ngErr"></div>`));
  if(t==='create'){paintNgList();$('ngQ').addEventListener('input',paintNgList);setTimeout(()=>$('ngName').focus(),30)}else setTimeout(()=>$('jcIn').focus(),30);
}
function paintNgList(){
  const q=nameKey($('ngQ')?.value||''),pool=inviteCandidates(null).filter(u=>!q||u.includes(q)||nameKey(disp(u)).includes(q));
  $('ngList').innerHTML=pool.length?pool.map(u=>{const ok=mayContact(u,'invites');return `<label class="chk" style="${ok?'':'opacity:.5'}"><input type="checkbox" data-ngu="${esc(u)}" ${ngSel.has(u)?'checked':''} ${ok?'':'disabled'}> ${avHTML(u,'sm')} <span>${esc(disp(u))} <small style="color:var(--mute)">@${esc(u)}${ok?'':' · only accepts invites from friends'}</small></span></label>`}).join(''):'<p class="desc">No friends to invite yet — you can invite people later or share the invite code.</p>';
}
$('genB').addEventListener('change',async e=>{
  if(genKind!=='newgrp')return;
  if(e.target.dataset.ngu){e.target.checked?ngSel.add(e.target.dataset.ngu):ngSel.delete(e.target.dataset.ngu)}
  if(e.target.id==='ngPicIn'){const f=e.target.files[0];e.target.value='';if(!f)return;try{ngPic=await squarePic(f);$('ngAv').innerHTML=`<img alt="" src="${ngPic}">`}catch{flashErr($('ngErr'),'Use a PNG, JPG, WebP or GIF picture.')}}
});
$('genB').addEventListener('click',async e=>{
  if(genKind!=='newgrp')return;const b=e.target.closest('button');if(!b)return;
  if(b.dataset.ngt)return openNewGroup(b.dataset.ngt);
  if(b.id==='ngAv')return $('ngPicIn').click();
  if(b.id==='jcGo')return joinByCode();
  if(b.id!=='ngGo')return;
  const name=$('ngName').value.trim(),desc=$('ngDesc').value.trim(),err=$('ngErr');
  if(!name)return flashErr(err,'Give your group a name.');if(hasBad(name)||hasBad(desc))return flashErr(err,'🚫 No bad words in group names or descriptions.');
  b.disabled=true;
  try{
    const gid='g-'+rid(12),at=Date.now(),gcode=rid(8).toUpperCase();
    const channels=[{id:'general',name:'general',kind:'text',send:'all'}];
    document.querySelectorAll('[data-chp]:checked').forEach(x=>{const p=CH_PRESETS.find(z=>z[0]===x.dataset.chp);channels.push({id:p[0],name:p[1],kind:p[2],send:p[3],view:'all'})});
    await db.doc('chats/'+gid).set({type:'group',name,desc,pic:ngPic||'',owner:me,members:[me],roles:{},customRoles:{},adminPerms:{},banned:[],restricted:{},nicks:{},
      settings:{send:'all',invite:'all',edit:'admins',pin:'admins',slow:0,joinCode:true},channels,code:gcode,created:at,lastAt:at,last:'Group created',lastFrom:'',n:0,readN:{},pins:[]});
    await db.doc('codes/'+gcode).set({gid});
    await new Promise(r=>setTimeout(r,250));
    const c={id:gid,type:'group',name,members:[me],owner:me};
    audit(c,'created the group');sysMsg(c,disp(me)+' created the group');
    for(const u of ngSel)await sendInvite(c,u,true);
    closeModal('genM');showView('groups');toast('Group created',name+(ngSel.size?' · '+ngSel.size+' invite'+(ngSel.size>1?'s':'')+' sent':''));
    setTimeout(()=>openChat(gid),400);
  }catch{b.disabled=false;flashErr(err,'Couldn’t create the group. Try again.')}
});
async function joinByCode(){
  const code=$('jcIn').value.trim().toUpperCase(),err=$('ngErr');if(!/^[A-Z0-9]{6,10}$/.test(code))return flashErr(err,'Codes are 6–10 letters and numbers.');
  try{const cs=await db.doc('codes/'+code).get();if(!cs.exists)return flashErr(err,'No group has that code.');const gid=cs.data().gid;
    if(!chatById(gid)){try{await db.doc('chats/'+gid).update({members:KC.union(me),joinedWith:code})}catch{return flashErr(err,'Couldn’t join — joining by code may be off, or you’re banned from this group.')}
      const g={id:gid,type:'group'};audit(g,'joined with the invite code');sysMsg(g,disp(me)+' joined with the invite code')}
    closeModal('genM');showView('groups');setTimeout(()=>openChat(gid),900);toast('Joined','Welcome to the group!');
  }catch{flashErr(err,'Couldn’t join. Try again.')}
}
async function sendInvite(c,u,quiet){
  if(blockedEither(u)||!mayContact(u,'invites'))return false;
  await db.doc('invites/'+c.id+'__'+u).set({gid:c.id,name:String(c.name||'').slice(0,40),from:me,to:u,at:Date.now()});
  notify(u,{type:'invite',gid:c.id,text:'invited you to '+clean(c.name||'a group')});
  if(!quiet)toast('Invite sent',disp(u));return true;
}
async function acceptInvite(id){
  const iv=invites.find(i=>i.id===id);if(!iv)return;
  const g={id:iv.gid,type:'group',name:iv.name};
  try{if(!chatById(g.id))await db.doc('chats/'+g.id).update({members:KC.union(me)})}
  catch{await db.doc('invites/'+id).delete().catch(()=>{});return toast('Can’t join','The group was deleted or you’re banned from it.')}
  try{await db.doc('invites/'+id).delete();audit(g,'joined (invited by @'+iv.from+')');sysMsg(g,disp(me)+' joined the group');
    toast('Joined',clean(g.name));setTimeout(()=>openChat(g.id),900);
  }catch{}
}
async function declineInvite(id){try{await db.doc('invites/'+id).delete();toast('Invite declined','')}catch{}}

/* ---------- leave / delete ---------- */
async function leaveGroup(c){
  const owner=c.owner===me,others=c.members.filter(u=>u!==me&&u!==BOT);
  if(!await confirmBox('Leave '+chatName(c)+'?',owner?(others.length?'You’re the owner, so ownership passes to the highest-ranked member.':'You’re the only member, so the group will be deleted.'):'You’ll stop getting its messages. You can rejoin if invited.','Leave group'))return;
  try{
    if(owner&&!others.length){await db.doc('chats/'+c.id).delete()}
    else{const patch={members:c.members.filter(u=>u!==me)};
      if(owner){const next=others.sort((a,b)=>rankOf(c,b)-rankOf(c,a))[0];patch.owner=next;patch.roles={[next]:'admin'};notify(next,{type:'role',chat:c.id,text:'made you the owner of '+clean(c.name)});audit(c,'left and passed ownership to @'+next)}else audit(c,'left the group');
      await sysMsg(c,disp(me)+' left');await db.doc('chats/'+c.id).update(patch)}
    closeModal('dashM');if(cur===c.id)closeChat();toast('You left',chatName(c));
  }catch{toast('Couldn’t leave','Try again.')}
}
async function deleteGroup(c){
  if(c.owner!==me)return;
  if(!await confirmBox('Delete '+chatName(c)+' for everyone?','All members lose access to the group and its messages. This can’t be undone.','Delete group'))return;
  try{for(const u of c.members)if(u!==me)notify(u,{type:'removed',text:'deleted the group '+clean(c.name)});if(c.code)await db.doc('codes/'+c.code).delete().catch(()=>{});await db.doc('chats/'+c.id).delete();closeModal('dashM');if(cur===c.id)closeChat();toast('Group deleted',clean(c.name))}catch{toast('Couldn’t delete','Try again.')}
}

/* ---------- group dashboard ---------- */
let lastGRender=null,gId=null,gSec='general',gPic,gAudit=[],gReports=[],gInvites=[];
function openGroupInfo(id,sec){
  const c=chatById(id);if(!c)return;gId=id;gSec=sec||'general';dashKind='group';gPic=undefined;
  renderGroupDash();openModal('dashM');
}
function gSections(c){
  const s=[['general','General','info'],['members','Members','users'],['roles','Roles','shield'],['perms','Permissions','lock'],['channels','Channels','hash'],['invites','Invitations','userplus'],['notifs','Notifications','bell']];
  if(can(c,me,'manage')||can(c,me,'del'))s.push(['mod','Moderation','flag']);
  if(rankOf(c,me)>=500||can(c,me,'manage'))s.push(['audit','Audit log','list']);
  return s;
}
function renderGroupDash(){
  const c=chatById(gId);if(!c){closeModal('dashM');return}lastGRender=c;
  $('dash').innerHTML=`<nav aria-label="Group sections"><div style="display:flex;gap:10px;align-items:center;margin:0 6px 14px">${chatAvHTML(c)}<b style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(chatName(c))}</b></div>${gSections(c).map(([k,l,i])=>`<button data-gs="${k}" class="${k===gSec?'on':''}">${ic(i)}${l}</button>`).join('')}<button data-gs="leave" style="margin-top:auto;color:var(--acc)">${ic('door')}Leave group</button></nav><div class="dbody" id="gbody"></div>`;
  renderGroupSection();
}
function refreshGroupPanel(){if(dashKind!=='group')return;const b=$('gbody');
  if(b&&b.contains(document.activeElement)&&document.activeElement.matches('input,textarea,select'))return;
  /* don't wipe half-filled forms (new role, channel edits, unsaved name) when live data arrives */
  if(b&&($('roleForm')?.innerHTML||[...b.querySelectorAll('input,textarea')].some(i=>i.type==='checkbox'?i.checked!==i.defaultChecked:i.type!=='hidden'&&i.type!=='file'&&i.value!==i.defaultValue)))return;
  const c=chatById(gId);if(c&&c===lastGRender)return;lastGRender=c;const st=b?.scrollTop||0;renderGroupDash();if($('gbody'))$('gbody').scrollTop=st}
function memberRow(c,u){
  const st=statusOf(u),canRole=can(c,me,'roles')&&rankOf(c,me)>rankOf(c,u)&&u!==c.owner&&u!==BOT,canMod=canActOn(c,me,u,'manage')&&u!==BOT;
  const r=c.restricted?.[u],restr=typeof r==='number'&&(r===-1||r>Date.now());
  const opts=[['member','Member'],...Object.entries(c.customRoles||{}).filter(([,v])=>(+v.pos||1)<rankOf(c,me)).sort((a,b)=>(b[1].pos||0)-(a[1].pos||0)).map(([k,v])=>[k,clean(v.name)]),...(rankOf(c,me)>500?[['admin','Admin']]:[])];
  return `<div class="mem" data-k="gm-${esc(u)}"><button class="avw" data-gp="${esc(u)}" style="background:none;padding:0;min-height:0;line-height:0" aria-label="View profile">${avHTML(u,'sm')}<span class="st ${st}" style="width:11px;height:11px;border-width:2px"></span></button><span class="t"><b>${esc(nameIn(u,c))}${roleBadge(c,u)}${u===me?' <small style="margin-left:6px">(you)</small>':''}</b><small>@${esc(u)} · ${esc(statusText(u)||'')}${restr?' · ⏳ restricted':''}</small></span>
  ${canRole?`<select data-setrole="${esc(u)}" aria-label="Role for ${esc(u)}">${opts.map(([k,l])=>`<option value="${k}" ${roleOf(c,u)===k?'selected':''}>${esc(l)}</option>`).join('')}</select>`:''}
  ${(canMod||(c.owner===me&&u!==me&&u!==BOT))?`<button class="ib" data-gm="${esc(u)}" aria-label="More for ${esc(u)}">${ic('more',1)}</button>`:''}</div>`;
}
function renderGroupSection(){
  const c=chatById(gId),b=$('gbody');if(!c||!b)return;
  $('dash').querySelectorAll('nav [data-gs]').forEach(x=>x.classList.toggle('on',x.dataset.gs===gSec));
  const head=(t,d)=>`<button type="button" class="x" data-close aria-label="Close">${ic('x')}</button><h2>${t}</h2><p class="desc">${d}</p>`;
  const ed=can(c,me,'edit'),s=c.settings||{},canSet=rankOf(c,me)>=500&&can(c,me,'edit');
  let h='';
  switch(gSec){
  case 'general':{const pic=gPic!==undefined?gPic:(okPic(c.pic)?c.pic:null);h=head('General','The group’s identity. '+(ed?'You can edit this.':'Only people with “Edit group info” can change it.'))+
    `<div style="display:flex;gap:16px;align-items:center;margin-bottom:14px"><span class="av sq lg" id="gAv" style="background:${pic?'none':colorOf(c.id)}">${pic?`<img alt="" src="${pic}">`:esc([...chatName(c)][0]||'#')}</span>${ed?`<div class="acts"><button class="btn" id="gPicB">${ic('image',1)} Change picture</button>${pic?'<button class="btn" id="gPicX">Remove</button>':''}</div><input type="file" id="gPicIn" class="hide" accept="image/png,image/jpeg,image/webp,image/gif">`:''}</div>
    <label class="lb" for="gName">Group name</label><input class="field" id="gName" maxlength="40" value="${esc(c.name||'')}" ${ed?'':'disabled'}>
    <div style="margin-top:12px"><label class="lb" for="gDesc">Description</label><textarea class="field" id="gDesc" maxlength="300" ${ed?'':'disabled'}>${esc(c.desc||'')}</textarea></div>
    ${ed?'<button class="btn pri" id="gSave" style="margin-top:10px">Save changes</button>':''}
    <div class="card2" style="margin-top:18px"><b>Your nickname in this group</b><p class="desc" style="margin:4px 0 8px">Only shown in this group. Nicknames can repeat — your @${esc(me)} stays the same.</p><div style="display:flex;gap:8px"><input class="field" id="gNick" maxlength="24" placeholder="${esc(disp(me))}" value="${esc(c.nicks?.[me]||'')}" style="background:var(--sheet)"><button class="btn" id="gNickGo">Save</button></div></div>
    <div class="info"><span>Owner</span><b>${esc(nameIn(c.owner,c))} (@${esc(c.owner)})</b></div><div class="info"><span>Members</span><b>${c.members.length}</b></div><div class="info"><span>Created</span><b>${esc(fmtJoin(c.created))}</b></div>
    <h3>DANGER ZONE</h3><div class="acts"><button class="btn" id="gLeave">${ic('door',1)} Leave group</button>${c.owner===me?`<button class="btn dan" id="gDel">${ic('trash',1)} Delete group</button>`:''}<button class="btn" id="gRep">${ic('flag',1)} Report group</button></div>`;break}
  case 'members':{const ord=[...c.members].sort((a,b)=>rankOf(c,b)-rankOf(c,a)||nameIn(a,c).localeCompare(nameIn(b,c)));const onl=c.members.filter(u=>statusOf(u)!=='off').length;
    h=head('Members',c.members.length+' members · '+onl+' online. People higher in the list outrank those below.')+
    `<div class="acts" style="margin-bottom:10px">${can(c,me,'invite')?`<button class="btn pri" id="gInv">${ic('userplus',1)} Invite people</button>`:''}${c.members.includes(BOT)||!KC.bot?'':`<button class="btn" id="gAddBot">🤖 Add Claude bot</button>`}</div>
    <input class="field" id="gMQ" placeholder="Search members" autocomplete="off"><div id="gML" style="margin-top:6px">${ord.map(u=>memberRow(c,u)).join('')}</div>`;break}
  case 'roles':{const cr=Object.entries(c.customRoles||{}).sort((a,b)=>(b[1].pos||0)-(a[1].pos||0)),canR=can(c,me,'roles');
    h=head('Roles','Roles give members extra powers. Higher roles outrank lower ones, and people can only manage roles below their own.')+
    `<div class="card2"><div style="display:flex;align-items:center;gap:8px"><span class="rolebadge" style="background:#d97706;margin:0">👑 Owner</span><small style="color:var(--mute)">${esc(nameIn(c.owner,c))} · can do everything</small></div></div>
    <div class="card2"><div style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><span class="rolebadge" style="background:#e0115f;margin:0">Admin</span><small style="color:var(--mute)">${(n=>n+(n===1?' member':' members'))(c.members.filter(u=>roleOf(c,u)==='admin').length)}</small></div>
    ${c.owner===me?`<p class="desc">Choose what admins can do:</p><div class="grid2">${PERMS.map(([k,l])=>`<label class="chk"><input type="checkbox" data-ap="${k}" ${c.adminPerms?.[k]!==false?'checked':''}> ${l}</label>`).join('')}</div>`:`<small style="color:var(--mute)">${PERMS.filter(([k])=>c.adminPerms?.[k]!==false).map(x=>x[1]).join(' · ')}</small>`}</div>
    ${cr.map(([k,v])=>{const mine=(+v.pos||1)<rankOf(c,me)&&canR;return `<div class="card2"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="rolebadge" style="background:${esc(v.color||'#64748b')};margin:0">${esc(clean(v.name))}</span><small style="color:var(--mute);flex:1">Rank ${+v.pos||1} · ${(n=>n+(n===1?' member':' members'))(c.members.filter(u=>roleOf(c,u)===k).length)}</small>${mine?`<button class="mini" data-re="${esc(k)}">Edit</button><button class="mini" data-rd="${esc(k)}" aria-label="Delete role">${ic('trash',1)}</button>`:''}</div><small style="color:var(--mute);display:block;margin-top:6px">${PERMS.filter(([p])=>v.perms?.[p]).map(x=>x[1]).join(' · ')||'No extra permissions'}</small></div>`}).join('')}
    <div class="card2"><span class="rolebadge" style="background:var(--mute);margin:0">Member</span> <small style="color:var(--mute)">Everyone else · follows the Permissions page</small></div>
    ${canR?`<button class="btn pri" id="gNewRole">${ic('plus',1)} Create role</button>`:''}<div id="roleForm"></div>`;break}
  case 'perms':h=head('Permissions','What regular members can do. Roles and admins can be given more.')+
    `${!canSet?'<p class="desc" style="color:var(--acc)">Only admins with “Edit group info” can change these.</p>':''}`+
    sel('pSend',s.send||'all',[['all','Everyone'],['admins','Only admins & roles with “Send messages”']],'Who can send messages','Set to admins-only for an announcement-style group.')+
    sel('pInv',s.invite||'all',[['all','Everyone'],['admins','Only admins & roles with “Invite people”']],'Who can invite people','')+
    sel('pEdit',s.edit||'admins',[['admins','Only admins & roles with “Edit group info”'],['all','Everyone']],'Who can edit group info','Name, picture and description.')+
    sel('pPin',s.pin||'admins',[['admins','Only admins & roles with “Pin messages”'],['all','Everyone']],'Who can pin messages','')+
    sel('pSlow',String(s.slow||0),[['0','Off'],['5','5 seconds'],['10','10 seconds'],['30','30 seconds'],['60','1 minute'],['300','5 minutes']],'Slow mode','How long members wait between messages. Admins skip it.')+
    sw('pCode',s.joinCode!==false,'Allow joining with invite code','Anyone with the code can join.');break;
  case 'channels':{const canC=can(c,me,'channels'),crs=Object.entries(c.customRoles||{});
    h=head('Channels','Split the group into topics. Each channel has its own messages and permissions.')+
    chanList(c).map(x=>`<div class="card2"><div style="display:flex;align-items:center;gap:8px">${ic(x.kind==='announce'?'mega':'hash',1)}<b style="flex:1">${esc(clean(x.name))}</b>${canC&&x.id!=='general'?`<button class="mini" data-ce="${esc(x.id)}">Edit</button><button class="mini" data-cd="${esc(x.id)}" aria-label="Delete channel">${ic('trash',1)}</button>`:''}</div><small style="color:var(--mute);display:block;margin-top:4px">Posting: ${x.send==='admins'?'admins only':x.send==='roles'?'chosen roles':'everyone'} · Visible to: ${x.view==='roles'?'chosen roles':'everyone'}</small></div>`).join('')+
    (canC?`<div class="card2" id="chanForm"><b id="cfTitle">New channel</b><input type="hidden" id="cfId"><div class="grid2" style="margin-top:10px"><div><label class="lb" for="cfName">Name</label><input class="field" id="cfName" maxlength="24" placeholder="e.g. memes" style="background:var(--sheet)"></div><div><label class="lb" for="cfKind">Type</label><select class="field" id="cfKind" style="background:var(--sheet)"><option value="text">Text channel</option><option value="announce">Announcements</option></select></div>
    <div><label class="lb" for="cfSend">Who can post</label><select class="field" id="cfSend" style="background:var(--sheet)"><option value="all">Everyone</option><option value="admins">Admins only</option>${crs.length?'<option value="roles">Chosen roles</option>':''}</select></div><div><label class="lb" for="cfView">Who can see it</label><select class="field" id="cfView" style="background:var(--sheet)"><option value="all">Everyone</option>${crs.length?'<option value="roles">Chosen roles + admins</option>':''}</select></div></div>
    ${crs.length?`<p class="desc" style="margin-top:10px">Chosen roles:</p><div class="grid2">${crs.map(([k,v])=>`<label class="chk"><input type="checkbox" data-cr="${esc(k)}"> <span class="rolebadge" style="background:${esc(v.color||'#64748b')};margin:0">${esc(clean(v.name))}</span></label>`).join('')}</div>`:''}
    <div class="acts" style="margin-top:10px"><button class="btn pri" id="cfGo">Create channel</button><button class="btn hide" id="cfCancel">Cancel</button></div><div class="err" id="cfErr"></div></div>`:'<p class="desc">Only people with “Manage channels” can add channels.</p>');break}
  case 'invites':h=head('Invitations','Bring people in with an invite or the group code.')+
    (can(c,me,'invite')?`<div class="card2" style="text-align:center"><small style="color:var(--mute)">INVITE CODE</small><div class="code" style="margin:8px 0">${s.joinCode===false?'—':esc(c.code||'')}</div><div class="acts" style="justify-content:center">${s.joinCode===false?'<small style="color:var(--mute)">Joining by code is off (Permissions).</small>':`<button class="btn" id="gCopy">${ic('copy',1)} Copy code</button>${rankOf(c,me)>=500?`<button class="btn" id="gReset">New code</button>`:''}`}</div></div><button class="btn pri" id="gInv">${ic('userplus',1)} Invite people</button>`:'<p class="desc">You don’t have permission to invite people.</p>')+
    `<h3>PENDING INVITATIONS</h3><div id="gInvL">${skel(2)}</div>`;loadGroupInvites(c);break;
  case 'notifs':{const mu=isMuted(c.id);h=head('Notifications','Only affects you.')+
    `<div class="info"><span>Status</span><b>${mu?(prefs.muted[c.id]===-1?'Muted until you unmute':'Muted until '+esc(ago(prefs.muted[c.id]))):'On'}</b></div><div class="acts" style="margin-top:12px">${mu?`<button class="btn pri" data-gmu="0">${ic('bell',1)} Unmute</button>`:`<button class="btn" data-gmu="8h">Mute 8 hours</button><button class="btn" data-gmu="1w">Mute 1 week</button><button class="btn" data-gmu="f">Mute until I unmute</button>`}</div>
    <p class="desc" style="margin-top:14px">Muted groups still show unread counts (in grey) and you still get alerts when someone @mentions you.</p>`;break}
  case 'mod':{const now=Date.now(),rs=Object.entries(c.restricted||{}).filter(([,v])=>v===-1||v>now),bn=c.banned||[];
    h=head('Moderation','Review reports and manage restricted and banned people.')+`<h3>OPEN REPORTS</h3><div id="gRepL">${skel(2)}</div>
    <h3>RESTRICTED · ${rs.length}</h3>${rs.length?rs.map(([u,v])=>`<div class="mem">${avHTML(u,'sm')}<span class="t"><b>${esc(nameIn(u,c))}</b><small>${v===-1?'Until lifted':'Until '+esc(ago(v))}</small></span>${canActOn(c,me,u,'manage')?`<button class="mini" data-lift="${esc(u)}">Lift</button>`:''}</div>`).join(''):'<p class="desc">No one is restricted.</p>'}
    <h3>BANNED · ${bn.length}</h3>${bn.length?bn.map(u=>`<div class="mem">${avHTML(u,'sm')}<span class="t"><b>${esc(disp(u))}</b><small>@${esc(u)}</small></span>${can(c,me,'manage')?`<button class="mini" data-unban="${esc(u)}">Unban</button>`:''}</div>`).join(''):'<p class="desc">No one is banned.</p>'}`;loadGroupReports(c);break}
  case 'audit':h=head('Audit log','A record of important admin actions in this group.')+`<div id="gAud">${skel(4)}</div>`;loadAudit(c);break;
  }
  b.innerHTML=h;
}
async function loadAudit(c){try{const s=await db.collection('chats/'+c.id+'/audit').orderBy('at','desc').limit(150).get();const el=$('gAud');if(!el)return;gAudit=s.docs.map(d=>d.data());
  el.innerHTML=gAudit.length?gAudit.map(a=>`<div class="mem">${avHTML(a.by,'sm')}<span class="t"><b style="white-space:normal;font-weight:400"><b>${esc(nameIn(a.by,c))}</b> ${esc(clean(a.text))}</b><small>${esc(ago(a.at))}</small></span></div>`).join(''):'<p class="desc">Nothing yet.</p>'}catch{const el=$('gAud');if(el)el.innerHTML='<p class="desc">Couldn’t load the log.</p>'}}
async function loadGroupReports(c){try{const s=await db.collection('reports').where('group','==',c.id).limit(200).get();const el=$('gRepL');if(!el)return;gReports=s.docs.map(d=>({id:d.id,...d.data()})).filter(r=>r.status==='open').sort((a,b)=>b.at-a.at);
  el.innerHTML=gReports.length?gReports.map(r=>reportCard(r,false)).join(''):'<p class="desc">No open reports 🎉</p>'}catch{const el=$('gRepL');if(el)el.innerHTML='<p class="desc">Couldn’t load reports.</p>'}}
async function loadGroupInvites(c){try{const s=await db.collection('invites').where('gid','==',c.id).limit(200).get();const el=$('gInvL');if(!el)return;gInvites=s.docs.map(d=>({id:d.id,...d.data()}));
  el.innerHTML=gInvites.length?gInvites.map(i=>`<div class="mem">${avHTML(i.to,'sm')}<span class="t"><b>${esc(disp(i.to))}</b><small>Invited by ${esc(disp(i.from))} · ${esc(ago(i.at))}</small></span>${i.from===me||rankOf(c,me)>=500?`<button class="mini" data-xinv="${esc(i.id)}">Cancel</button>`:''}</div>`).join(''):'<p class="desc">No pending invitations.</p>'}catch{const el=$('gInvL');if(el)el.innerHTML='<p class="desc">Couldn’t load invitations.</p>'}}
function openInvitePicker(c){
  const pool=inviteCandidates(c).filter(u=>!(c.banned||[]).includes(u)),sel_=new Set();
  openSheet('ginv','Invite to '+chatName(c),`<input class="field" id="giQ" placeholder="Search people" autocomplete="off"><div id="giL" style="max-height:50vh;overflow-y:auto;margin:8px 0"></div><p class="desc">Can’t find someone? Search their @username.</p><button class="go" id="giGo">Send invites</button>`);
  const paint=()=>{const q=nameKey($('giQ').value).replace(/^@/,'');const list=q?[...new Set([...pool,...[...profiles.keys()].filter(u=>u!==me&&u!==BOT&&!c.members.includes(u)&&!blockedEither(u)&&(u.includes(q)||nameKey(disp(u)).includes(q)))])].filter(u=>u.includes(q)||nameKey(disp(u)).includes(q)):pool;
    $('giL').innerHTML=list.length?list.slice(0,40).map(u=>{const ok=mayContact(u,'invites');return `<label class="chk" style="${ok?'':'opacity:.5'}"><input type="checkbox" data-giu="${esc(u)}" ${sel_.has(u)?'checked':''} ${ok?'':'disabled'}> ${avHTML(u,'sm')} ${esc(disp(u))} <small style="color:var(--mute)">@${esc(u)}${ok?'':' · friends only'}</small></label>`}).join(''):'<p class="desc">No one to invite.</p>'};
  $('giQ').addEventListener('input',paint);$('giL').addEventListener('change',e=>{const u=e.target.dataset.giu;if(u)e.target.checked?sel_.add(u):sel_.delete(u)});paint();
  $('giGo').onclick=async()=>{if(!sel_.size)return toast('Pick someone','Choose at least one person.');$('giGo').disabled=true;let n=0;for(const u of sel_)if(await sendInvite(c,u,true).catch(()=>false))n++;audit(c,'invited '+[...sel_].map(u=>'@'+u).join(', '));closeModal('genM');toast('Invites sent',n+' invitation'+(n===1?'':'s')+' sent')};
}
function roleForm(c,key){
  const v=key?c.customRoles[key]:{name:'',color:ROLE_COLORS[0],pos:Math.min(rankOf(c,me)-1,100),perms:{}},maxPos=Math.min(400,rankOf(c,me)-1);
  $('roleForm').innerHTML=`<div class="card2" style="margin-top:12px"><b>${key?'Edit role':'New role'}</b><input type="hidden" id="rfKey" value="${esc(key||'')}">
  <div class="grid2" style="margin-top:10px"><div><label class="lb" for="rfName">Role name</label><input class="field" id="rfName" maxlength="20" value="${esc(v.name||'')}" placeholder="e.g. Moderator" style="background:var(--sheet)"></div>
  <div><label class="lb" for="rfPos">Rank (1–${maxPos}) · higher outranks lower</label><input class="field" id="rfPos" type="number" min="1" max="${maxPos}" value="${Math.min(maxPos,+v.pos||1)}" style="background:var(--sheet)"></div></div>
  <label class="lb" style="margin-top:12px">Colour</label><div class="swatches" id="rfCol">${ROLE_COLORS.map(x=>`<button type="button" data-rc="${x}" class="${v.color===x?'on':''}" style="background:${x}" aria-label="Colour ${x}"></button>`).join('')}</div>
  <label class="lb" style="margin-top:12px">Permissions</label>${PERMS.map(([k,l,d])=>`<label class="set" style="padding:8px 0"><div><b>${l}</b><small>${d}</small></div><span class="sw"><input type="checkbox" data-rp="${k}" ${v.perms?.[k]?'checked':''}><i></i></span></label>`).join('')}
  <div class="acts" style="margin-top:12px"><button class="btn pri" id="rfGo">${key?'Save role':'Create role'}</button><button class="btn" id="rfX">Cancel</button></div><div class="err" id="rfErr"></div></div>`;
  $('roleForm').dataset.color=v.color||ROLE_COLORS[0];$('rfName').focus();
}
$('dash').addEventListener('click',async e=>{
  if(dashKind!=='group')return;const c=chatById(gId);if(!c)return;const b=e.target.closest('button');if(!b)return;
  if(b.dataset.gs){if(b.dataset.gs==='leave')return leaveGroup(c);gSec=b.dataset.gs;renderGroupSection();$('gbody').scrollTop=0;return}
  try{
  if(b.id==='gPicB')return $('gPicIn').click();
  if(b.id==='gPicX'){gPic=null;return renderGroupSection()}
  if(b.id==='gSave'){const n=$('gName').value.trim(),d=$('gDesc').value.trim();if(!n)return toast('Name needed','Groups need a name.');if(hasBad(n)||hasBad(d))return toast('🚫 No bad words','Change the name or description.');
    const patch={name:n,desc:d};if(gPic!==undefined)patch.pic=gPic||'';const changed=[n!==c.name&&'name',d!==(c.desc||'')&&'description',gPic!==undefined&&'picture'].filter(Boolean);
    if(await gUpdate(c,patch,'Group updated')){gPic=undefined;lastGRender=null;renderGroupSection();if(changed.length){audit(c,'changed the group '+changed.join(', '));sysMsg(c,disp(me)+' changed the group '+changed.join(' and '))}}return}
  if(b.id==='gNickGo'){const n=$('gNick').value.trim();if(n&&hasBad(n))return toast('🚫 No bad words','Pick another nickname.');if(n.toLowerCase().includes('claude'))return toast('Reserved','“Claude” is for the bot.');await gUpdate(c,{nicks:{[me]:n}},n?'Nickname set':'Nickname cleared');lastGRender=null;renderGroupSection();return}
  if(b.id==='gLeave')return leaveGroup(c);if(b.id==='gDel')return deleteGroup(c);
  if(b.id==='gRep'){closeModal('dashM');return openReport({type:'group',target:c.owner,group:c.id,chat:c.id})}
  if(b.id==='gInv')return openInvitePicker(c);
  if(b.id==='gAddBot'){await gUpdate(c,{members:[...c.members,BOT]},'Claude added');sysMsg(c,disp(me)+' added 🤖 Claude');return audit(c,'added the Claude bot')}
  if(b.dataset.gp)return openProfile(b.dataset.gp);
  if(b.dataset.gm){const u=b.dataset.gm,r=b.getBoundingClientRect(),mod=canActOn(c,me,u,'manage');
    openMenu(`<div style="padding:6px 10px 8px;font-weight:700;border-bottom:1px solid var(--line);margin-bottom:4px">${esc(nameIn(u,c))}</div><button class="mi" data-ga="msg">${ic('chat')}Message</button><button class="mi" data-ga="prof">${ic('user')}View profile</button>
    ${mod?`<hr><button class="mi" data-ga="t10">${ic('clock')}Time out 10 minutes</button><button class="mi" data-ga="t60">${ic('clock')}Time out 1 hour</button><button class="mi" data-ga="t1d">${ic('clock')}Time out 1 day</button><button class="mi" data-ga="tinf">${ic('lock')}Restrict until lifted</button><button class="mi d" data-ga="kick">${ic('door')}Remove from group</button><button class="mi d" data-ga="ban">${ic('shield')}Ban from group</button>`:''}
    ${c.owner===me&&u!==me?`<hr><button class="mi d" data-ga="owner">${ic('crown')}Transfer ownership</button>`:''}`,r.left-220,r.bottom);$('menu').dataset.u=u;return}
  if(b.dataset.re)return roleForm(c,b.dataset.re);
  if(b.id==='gNewRole')return roleForm(c,null);
  if(b.id==='rfX'){$('roleForm').innerHTML='';return}
  if(b.dataset.rc){$('roleForm').dataset.color=b.dataset.rc;$('rfCol').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));return}
  if(b.id==='rfGo'){const name=$('rfName').value.trim(),pos=Math.round(+$('rfPos').value),key=$('rfKey').value||'r'+rid(6),max=Math.min(400,rankOf(c,me)-1);
    if(!name)return flashErr($('rfErr'),'Name the role.');if(hasBad(name))return flashErr($('rfErr'),'🚫 No bad words.');if(!(pos>=1&&pos<=max))return flashErr($('rfErr'),'Rank must be 1–'+max+'.');
    const perms={};document.querySelectorAll('[data-rp]').forEach(x=>perms[x.dataset.rp]=x.checked);
    if(await gUpdate(c,{customRoles:{[key]:{name,color:$('roleForm').dataset.color,pos,perms}}},$('rfKey').value?'Role saved':'Role created')){audit(c,($('rfKey').value?'edited':'created')+' the role “'+name+'”');$('roleForm').innerHTML='';lastGRender=null;renderGroupSection()}return}
  if(b.dataset.rd){const k=b.dataset.rd,v=c.customRoles[k];if(!await confirmBox('Delete the “'+clean(v.name)+'” role?','Members with it go back to Member.','Delete role'))return;
    const cr={...c.customRoles};delete cr[k];const roles={...(c.roles||{})};for(const u in roles)if(roles[u]===k)roles[u]='member';
    if(await gUpdate(c,{customRoles:{[k]:KC.del()},roles},'Role deleted'))audit(c,'deleted the role “'+clean(v.name)+'”');return}
  if(b.id==='cfGo'){const name=$('cfName').value.trim().toLowerCase().replace(/[^a-z0-9-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,24),editId=$('cfId').value;
    if(!name)return flashErr($('cfErr'),'Use letters, numbers and dashes.');if(hasBad(name))return flashErr($('cfErr'),'🚫 No bad words.');
    const list=chanList(c).map(x=>({...x}));if(!editId&&list.some(x=>x.id===name||x.name===name))return flashErr($('cfErr'),'There’s already a #'+name+'.');if(!editId&&list.length>=15)return flashErr($('cfErr'),'Groups can have up to 15 channels.');
    const roles=[...document.querySelectorAll('[data-cr]:checked')].map(x=>x.dataset.cr);
    const obj={name,kind:$('cfKind').value,send:$('cfSend').value,view:$('cfView').value,roles};
    if(editId){const i=list.findIndex(x=>x.id===editId);list[i]={...list[i],...obj}}else list.push({id:name,...obj});
    if(await gUpdate(c,{channels:list},editId?'Channel saved':'Channel created')){audit(c,(editId?'edited':'created')+' #'+name);if(!editId)sysMsg(c,disp(me)+' created #'+name);lastGRender=null;renderGroupSection()}return}
  if(b.dataset.ce){const x=chanObj(c,b.dataset.ce);$('cfId').value=x.id;$('cfName').value=x.name;$('cfName').disabled=false;$('cfKind').value=x.kind||'text';$('cfSend').value=x.send||'all';$('cfView').value=x.view||'all';document.querySelectorAll('[data-cr]').forEach(i=>i.checked=(x.roles||[]).includes(i.dataset.cr));$('cfTitle').textContent='Edit #'+x.name;$('cfGo').textContent='Save channel';$('cfCancel').classList.remove('hide');$('chanForm').scrollIntoView({behavior:'smooth'});return}
  if(b.id==='cfCancel')return renderGroupSection();
  if(b.dataset.cd){const x=chanObj(c,b.dataset.cd);if(!await confirmBox('Delete #'+x.name+'?','Its messages will no longer be reachable. This can’t be undone.','Delete channel'))return;
    if(await gUpdate(c,{channels:chanList(c).filter(y=>y.id!==x.id)},'Channel deleted')){audit(c,'deleted #'+x.name);if(cur===c.id&&curCh===x.id){curCh='general';subscribeMsgs()}}return}
  if(b.id==='gCopy'){try{await navigator.clipboard.writeText(c.code);toast('Copied','Invite code: '+c.code)}catch{toast('Invite code',c.code)}return}
  if(b.id==='gReset'){if(await confirmBox('Make a new invite code?','The old code stops working.','New code')){const nc=rid(8).toUpperCase();await db.doc('codes/'+nc).set({gid:c.id});if(await gUpdate(c,{code:nc},'New code made')){if(c.code)db.doc('codes/'+c.code).delete().catch(()=>{});audit(c,'reset the invite code')}}return}
  if(b.dataset.xinv){await db.doc('invites/'+b.dataset.xinv).delete();toast('Invite cancelled','');return loadGroupInvites(c)}
  if(b.dataset.gmu){const v=b.dataset.gmu;setMute(c.id,v==='0'?0:v==='8h'?Date.now()+8*3600e3:v==='1w'?Date.now()+7*86400e3:-1);return renderGroupSection()}
  if(b.dataset.lift){await gUpdate(c,{restricted:{[b.dataset.lift]:0}},'Restriction lifted');audit(c,'lifted the restriction on @'+b.dataset.lift);return}
  if(b.dataset.unban){if(await gUpdate(c,{banned:(c.banned||[]).filter(u=>u!==b.dataset.unban)},'Unbanned'))audit(c,'unbanned @'+b.dataset.unban);return}
  if(await handleReportClick(e)){setTimeout(()=>loadGroupReports(c),400);return}
  }catch(x){console.error(x);toast('Something went wrong','Please try again.')}
});
$('menu').addEventListener('click',async e=>{
  const b=e.target.closest('[data-ga]');if(!b||dashKind!=='group')return;const c=chatById(gId),u=$('menu').dataset.u,k=b.dataset.ga;closeMenu();if(!c)return;
  if(k==='msg'){closeModal('dashM');return openDM(u)}if(k==='prof')return openProfile(u);
  const T={t10:10*60e3,t60:3600e3,t1d:86400e3};
  if(T[k]||k==='tinf'){const until=k==='tinf'?-1:Date.now()+T[k];if(await gUpdate(c,{restricted:{[u]:until}},'Restricted')){audit(c,(k==='tinf'?'restricted':'timed out')+' @'+u+(k==='tinf'?'':' for '+{t10:'10 minutes',t60:'1 hour',t1d:'1 day'}[k]));notify(u,{type:'role',chat:c.id,text:'restricted you from posting in '+clean(c.name)})}return}
  if(k==='kick'){if(!await confirmBox('Remove '+nameIn(u,c)+'?','They can rejoin if invited again.','Remove'))return;if(await gUpdate(c,{members:c.members.filter(x=>x!==u),roles:{[u]:'member'}},'Member removed')){audit(c,'removed @'+u);sysMsg(c,disp(me)+' removed '+nameIn(u,c));notify(u,{type:'removed',text:'removed you from '+clean(c.name)})}return}
  if(k==='ban'){if(!await confirmBox('Ban '+nameIn(u,c)+'?','They’re removed and can’t rejoin until unbanned.','Ban'))return;if(await gUpdate(c,{members:c.members.filter(x=>x!==u),banned:[...new Set([...(c.banned||[]),u])],roles:{[u]:'member'}},'Member banned')){audit(c,'banned @'+u);sysMsg(c,nameIn(u,c)+' was banned');notify(u,{type:'removed',text:'banned you from '+clean(c.name)})}return}
  if(k==='owner'){if(!await confirmBox('Make '+nameIn(u,c)+' the owner?','You’ll become an admin and can’t undo this yourself.','Transfer'))return;if(await gUpdate(c,{owner:u,roles:{[me]:'admin',[u]:'member'}},'Ownership transferred')){audit(c,'transferred ownership to @'+u);sysMsg(c,nameIn(u,c)+' is now the owner');notify(u,{type:'role',chat:c.id,text:'made you the owner of '+clean(c.name)})}return}
});
$('dash').addEventListener('change',async e=>{
  if(dashKind!=='group')return;const c=chatById(gId);if(!c)return;const el=e.target;
  if(el.id==='gPicIn'){const f=el.files[0];el.value='';if(!f)return;try{gPic=await squarePic(f,200);renderGroupSection()}catch{toast('Picture not used','Use a PNG, JPG, WebP or GIF.')}return}
  if(el.dataset.setrole){const u=el.dataset.setrole,r=el.value;if(await gUpdate(c,{roles:{[u]:r}},'Role updated')){audit(c,'set @'+u+'’s role to '+roleName(c,r));if(r!=='member')notify(u,{type:'role',chat:c.id,text:'gave you the '+roleName(c,r)+' role in '+clean(c.name)})}return}
  if(el.dataset.ap){if(c.owner!==me)return;if(await gUpdate(c,{adminPerms:{[el.dataset.ap]:el.checked}},'Admin permissions updated'))audit(c,(el.checked?'allowed':'removed')+' admin permission: '+PERMS.find(p=>p[0]===el.dataset.ap)[1]);return}
  const S={pSend:'send',pInv:'invite',pEdit:'edit',pPin:'pin',pSlow:'slow',pCode:'joinCode'};
  if(S[el.id]){if(rankOf(c,me)<500||!can(c,me,'edit')){toast('Not allowed','Only admins can change permissions.');return renderGroupSection()}
    const v=el.id==='pSlow'?+el.value:el.id==='pCode'?el.checked:el.value;if(await gUpdate(c,{settings:{[S[el.id]]:v}},'Permissions updated'))audit(c,'changed “'+S[el.id]+'” to '+(typeof v==='boolean'?(v?'on':'off'):v));return}
});
$('dash').addEventListener('input',e=>{if(dashKind!=='group'||e.target.id!=='gMQ')return;const q=nameKey(e.target.value);$('gML').querySelectorAll('.mem').forEach(r=>{r.classList.toggle('hide',!!q&&!r.textContent.toLowerCase().includes(q))})});
