/* KChat chat: open/close, channels, messages, receipts, message actions, composer, files, bot */
'use strict';
let curCh='general',msgList=[],msgLimit=150,replyTo=null,editing=null,firstSnap=null;
const drafts=new Map(),fmeta=new Map(),blobs=new Map(),loadingF=new Map(),delivDone=new Map();
const EMO_QUICK=['👍','❤️','😂','😮','😢','🙏'];
const EMO_ALL='😀 😃 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😛 😜 🤪 🤗 🤭 🤫 🤔 😐 😏 😒 🙄 😬 😌 😴 😷 🤒 🥳 😎 🤓 😕 😟 😮 😲 😳 🥺 😢 😭 😱 😤 😡 👍 👎 👏 🙌 🙏 💪 👋 🤝 ✌️ 🤞 👀 ❤️ 🧡 💛 💚 💙 💜 🖤 💯 🔥 ✨ ⭐ 🎉 🎮 ⚽ 🏀 🍕 🍔 🍟 🍩 🎂 ☕ 🐶 🐱 🦈 🚀 💀 🤖 👻 🌈 ☀️ 🌙 ✅ ❌ ❓ ❗'.split(' ');
const emoKey=e=>'e'+[...e].map(c=>c.codePointAt(0).toString(16)).join('_');
const keyEmo=k=>{try{return /^e[0-9a-f_]{1,60}$/.test(k)?String.fromCodePoint(...k.slice(1).split('_').map(h=>parseInt(h,16))):''}catch{return ''}};

/* ---------- channels ---------- */
function chanList(c){if(!isGroup(c))return [{id:'general',name:'general'}];const l=(Array.isArray(c.channels)?c.channels:[]).filter(x=>x&&/^[a-z0-9-]{1,24}$/.test(x.id));if(!l.some(x=>x.id==='general'))l.unshift({id:'general',name:'general'});return l}
const chanIds=c=>chanList(c).map(x=>x.id);
const chanObj=(c,ch)=>chanList(c).find(x=>x.id===ch)||{id:'general',name:'general'};
const chanName=(c,ch)=>clean(chanObj(c,ch).name||ch);
function canViewChan(c,ch){if(!isGroup(c))return true;const o=chanObj(c,ch);if(o.view!=='roles')return true;return rankOf(c,me)>=500||(o.roles||[]).includes(roleOf(c,me))}
const msgPathFor=(cid,ch)=>(!ch||ch==='general')?`chats/${cid}/msgs`:`chats/${cid}/c_${ch}`;
const typKey=()=>cur+(curCh!=='general'?':'+curCh:'');

/* ---------- open / close ---------- */
async function openDM(u){
  if(!me||u===me)return;
  if(blockedEither(u))return toast('Can’t message',iBlocked(u)?'You blocked '+disp(u)+'. Unblock them in Settings → Privacy.':'You can’t message this person.');
  const id=pairId(me,u);
  if(!chatById(id)){
    if(!mayContact(u,'dm'))return toast('Can’t message yet',disp(u)+' only accepts messages from friends. Send a friend request first.');
    try{const r=db.doc('chats/'+id),s=await r.get();if(!s.exists)await r.set({members:[me,u].sort(),type:'dm',lastAt:Date.now(),last:'',lastFrom:'',n:0,readN:{}});else if(!(s.data().members||[]).includes(me))return toast('Can’t open','That chat isn’t yours.')}
    catch{return toast('Couldn’t start chat','Try again.')}
  }
  return openChat(id);
}
function openChat(id,ch){
  const c=chatById(id);if(!c){if(chatsReady)toast('Not found','That chat isn’t available.');return Promise.resolve()}
  if(cur&&cur!==id)drafts.set(cur,$('tx').value);
  const same=cur===id&&curCh===(ch||curCh);
  cur=id;curCh=ch&&chanIds(c).includes(ch)&&canViewChan(c,ch)?ch:(same?curCh:'general');
  if(!same){replyTo=null;editing=null;paintCtx();$('tx').value=drafts.get(id)||'';autoGrow();msgLimit=150}
  $('hero').classList.add('hide');$('thread').classList.remove('hide');$('app').classList.add('chat');
  setTyping(null);paintHeader();paintChans();paintPins();paintTyping();applyChatTheme();renderPanel();
  if(same&&unMsgs)return Promise.resolve();
  return subscribeMsgs();
}
function subscribeMsgs(){
  if(unMsgs)unMsgs();msgList=[];$('msgs').innerHTML=skelMsgs();
  const id=cur,ch=curCh;
  return new Promise(res=>{
    firstSnap=res;const t=setTimeout(()=>{if(cur===id&&!msgList.length&&$('msgs').querySelector('.sk'))$('msgs').innerHTML='<div class="empty">Can’t load messages right now. Check your connection.</div>';res()},10000);
    unMsgs=db.collection(msgPathFor(id,ch)).orderBy('at','desc').limit(msgLimit).onSnapshot(s=>{
      clearTimeout(t);if(cur!==id||curCh!==ch)return;
      msgList=s.docs.map(d=>({id:d.id,pending:d.metadata.hasPendingWrites,...d.data()})).reverse();
      renderMsgs();markReadCur();if(firstSnap){const f=firstSnap;firstSnap=null;setTimeout(f,30)}
    },()=>{clearTimeout(t);if(cur===id)$('msgs').innerHTML='<div class="empty">Lost connection to this chat. Reload the page.</div>';res()});
    paintComposer();
  });
}
const skelMsgs=()=>Array.from({length:6},(_,i)=>`<div class="mrow${i%3===1?' me':''}"><div class="sk" style="height:${i%2?38:56}px;width:${[52,38,60,45,30,55][i]}%;border-radius:18px"></div></div>`).join('');
function closeChat(){
  if(cur)drafts.set(cur,$('tx').value);
  if(unMsgs)unMsgs();unMsgs=null;setTyping(null);cur=null;msgList=[];
  $('thread').classList.add('hide');$('hero').classList.remove('hide');$('app').classList.remove('chat');
  if(me)renderPanel();
}
$('back').addEventListener('click',closeChat);

/* ---------- header, channels, pins ---------- */
function paintHeader(){
  const c=chatById(cur);if(!c)return;
  $('thName').textContent=isGroup(c)&&curCh!=='general'?chatName(c)+' · #'+chanName(c,curCh):chatName(c);
  let sl='',cls='';
  if(isGroup(c)){const onl=c.members.filter(u=>u!==me&&statusOf(u)!=='off').length;sl=c.members.length+' members'+(onl?' · '+onl+' online':'');}
  else{const o=dmOther(c);cls=statusOf(o);sl=statusText(o);const sm=profiles.get(o)?.statusMsg;if(sm&&!blockedEither(o)&&o!==BOT)sl+=(sl?' · ':'')+clean(sm)}
  $('thSl').textContent=sl;$('thSl').className='sl '+cls;
  $('thAvW').innerHTML=isGroup(c)?chatAvHTML(c):`${avHTML(dmOther(c))}<span class="st ${statusOf(dmOther(c))}"></span>`;
}
$('thHead').addEventListener('click',()=>{const c=chatById(cur);if(!c)return;isGroup(c)?openGroupInfo(c.id):openProfile(dmOther(c))});
function paintChans(){
  const c=chatById(cur),el=$('chans');if(!isGroup(c)){el.classList.add('hide');return}
  const list=chanList(c).filter(x=>canViewChan(c,x.id));
  el.innerHTML=list.map(x=>{const un=x.id==='general'?Math.max(0,(c.n||0)-(c.readN?.[me]||0)):Math.max(0,(c.cn?.[x.id]||0)-(c.creadN?.[x.id]?.[me]||0));
    return `<button role="tab" aria-selected="${x.id===curCh}" class="${x.id===curCh?'on':''}" data-ch="${esc(x.id)}">${ic(x.kind==='announce'?'mega':'hash')}${esc(clean(x.name))}${x.send==='admins'||x.send==='roles'?ic('lock',1).replace('class="i s"','class="i s" style="width:12px;height:12px;opacity:.6"'):''}${un&&x.id!==curCh?'<span class="dotn"></span>':''}</button>`}).join('')+(can(c,me,'channels')?`<button data-ch="+new" aria-label="New channel">${ic('plus')}</button>`:'');
  el.classList.remove('hide');
}
$('chans').addEventListener('click',e=>{const b=e.target.closest('[data-ch]');if(!b)return;if(b.dataset.ch==='+new')return openGroupInfo(cur,'channels');if(b.dataset.ch!==curCh){drafts.set(cur,$('tx').value);curCh=b.dataset.ch;replyTo=editing=null;paintCtx();msgLimit=150;paintChans();paintHeader();paintPins();paintTyping();subscribeMsgs()}});
function pinsHere(c){return (Array.isArray(c?.pins)?c.pins:[]).filter(p=>(p.ch||'general')===curCh)}
function paintPins(){
  const c=chatById(cur),p=pinsHere(c);$('pinbar').classList.toggle('hide',!p.length);if(!p.length)return;
  const last=p[p.length-1];$('pinTxt').textContent=(last.from?nameIn(last.from,c)+': ':'')+clean(last.text||'📎 File');$('pinN').textContent=p.length>1?p.length+' pinned':'';
}
$('pinbar').addEventListener('click',()=>{
  const c=chatById(cur),p=pinsHere(c).slice().reverse(),canP=can(c,me,'pin');
  openSheet('pins','Pinned messages',p.length?p.map(x=>`<div class="mem"><span class="t" style="cursor:pointer" data-pj="${esc(x.id)}"><b>${esc(nameIn(x.from,c))}</b><small style="white-space:normal">${esc(clean(x.text||'📎 File'))}</small></span>${canP?`<button class="mini" data-pu="${esc(x.id)}">Unpin</button>`:''}</div>`).join(''):'<div class="empty">No pinned messages.</div>');
});
$('genB').addEventListener('click',async e=>{
  if(genKind!=='pins')return;const j=e.target.closest('[data-pj]'),u=e.target.closest('[data-pu]');
  if(j){closeModal('genM');jumpTo(j.dataset.pj)}
  if(u){const m=msgList.find(x=>x.id===u.dataset.pu)||{id:u.dataset.pu};await togglePinMsg(m,false);e.target.closest('.mem').remove()}
});

/* ---------- typing ---------- */
function paintTyping(){
  const el=$('typing'),c=chatById(cur);if(!c){el.innerHTML='';return}
  const who=[...(typing.get(typKey())||[])].filter(u=>c.members.includes(u)&&!blockedEither(u));
  if(botBusy.has(typKey())&&!who.includes(BOT))who.push(BOT);
  if(!who.length){el.innerHTML='';return}
  const names=who.map(u=>nameIn(u,c));
  el.innerHTML=`<span class="dots"><i></i><i></i><i></i></span><span></span>`;
  el.lastChild.textContent=(names.length>2?names.slice(0,2).join(', ')+' and '+(names.length-2)+' more are':names.join(' and ')+(names.length>1?' are':' is'))+' typing…';
}

/* ---------- receipts & unread ---------- */
function markRead(c,ch,all){
  if(!c||!db)return;const rcpt=myProf().privacy?.receipts!==false;const now=Date.now();
  const patch={};
  const doGen=all||!ch||ch==='general';
  if(doGen&&((c.readN?.[me]||0)<(c.n||0)||(c.lastFrom!==me&&(c.reads?.[me]||0)<(c.lastAt||0)))){patch.readN={[me]:c.n||0};if(rcpt)patch.reads={[me]:now};patch.deliv={[me]:now}}
  const chs=all?chanIds(c).filter(x=>x!=='general'):(ch&&ch!=='general'?[ch]:[]);
  for(const x of chs){const n=c.cn?.[x]||0;if((c.creadN?.[x]?.[me]||0)<n){(patch.creadN??={})[x]={[me]:n};if(rcpt)(patch.creads??={})[x]={[me]:now}}}
  if(!Object.keys(patch).length)return;
  db.doc('chats/'+c.id).update(patch).catch(()=>{});
}
function markReadCur(){if(cur&&document.visibilityState==='visible'&&me)markRead(chatById(cur),curCh)}
function onChatsChanged(prev){
  const first=!chatsReady;chatsReady=true;
  for(const c of chats){
    const p=prev.get(c.id);
    if(c.lastFrom&&c.lastFrom!==me&&(c.lastAt||0)>(c.deliv?.[me]||0)&&delivDone.get(c.id)!==c.lastAt){delivDone.set(c.id,c.lastAt);db.doc('chats/'+c.id).update({deliv:{[me]:Date.now()}}).catch(()=>{})}
    if(!first&&p&&(c.lastAt||0)>(p.lastAt||0)&&c.lastFrom&&c.lastFrom!==me&&!(cur===c.id&&document.visibilityState==='visible')){
      if(!isMuted(c.id)&&opt('msgs',true)&&!blockedEither(c.lastFrom)&&c.last)toast(isGroup(c)?chatName(c):nameIn(c.lastFrom,c),(isGroup(c)?nameIn(c.lastFrom,c)+': ':'')+(opt('preview',true)?clean(c.last):'New message'),isGroup(c)?chatAvHTML(c,'sm'):avHTML(c.lastFrom,'sm'),()=>openChat(c.id));
    }
    if(!first&&!p&&isGroup(c)&&c.owner!==me&&!invites.length)toast('Added to a group',chatName(c),chatAvHTML(c,'sm'),()=>openChat(c.id));
  }
  if(cur&&!chatById(cur)){toast('Chat closed','You’re no longer in that conversation.');closeChat()}
  else if(cur){const c=chatById(cur);if(!canViewChan(c,curCh)){curCh='general';subscribeMsgs()}markReadCur();paintComposer();paintPins();if(prev.get(cur)?.reads!==c.reads||prev.get(cur)?.deliv!==c.deliv)renderMsgs()}
  refreshAll();
}
function ticksFor(c,m){
  if(m.from!==me)return '';if(m.pending)return `<span class="ticks" title="Sending">${ic('clock',1)}</span>`;
  const others=(c.members||[]).filter(u=>u!==me&&u!==BOT);
  if(!others.length)return `<span class="ticks read" title="Read">${ic('check2',1)}</span>`;
  const rd=u=>{if(profiles.get(u)?.privacy?.receipts===false)return 0;return curCh!=='general'&&cur===c.id?(c.creads?.[curCh]?.[u]||0):(c.reads?.[u]||0)};
  const read=others.every(u=>rd(u)>=m.at),deliv=read||others.every(u=>(c.deliv?.[u]||0)>=m.at||rd(u)>=m.at);
  return read?`<span class="ticks read" title="Read">${ic('check2',1)}</span>`:deliv?`<span class="ticks" title="Delivered">${ic('check2',1)}</span>`:`<span class="ticks" title="Sent">${ic('check',1)}</span>`;
}

/* ---------- message rendering ---------- */
function renderText(t,c){
  let h=esc(clean(t));
  h=h.replace(/https:\/\/[^\s<]+/g,u=>`<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
  h=h.replace(/(^|[\s(])@([a-z0-9_]{3,16})\b/gi,(all,pre,u)=>{const k=u.toLowerCase();if(!(profiles.has(k)||k===BOT))return all;return `${pre}<span class="tag${k===me?' mine':''}" data-prof="${k}" role="button" tabindex="0">@${esc(nameIn(k,c))}</span>`});
  return h;
}
function fileHTML(f,c){
  if(!f||typeof f!=='object'||typeof f.id!=='string')return '';
  fmeta.set(f.id,f);const name=clean(String(f.name||'file')),ext=(name.split('.').pop()||'file').slice(0,4).toUpperCase(),k=kindOf(f);
  const auto=prefs.chat?.autoload!==false||blobs.has(f.id);
  let media='';
  if((k==='img'||k==='vid')&&f.size<=MAXF)media=`<div class="media" data-f="${esc(f.id)}" data-k="${k}">${auto?'<div class="sk ph"></div>':`<button class="mini" data-act="load" data-f="${esc(f.id)}">Load ${k==='img'?'photo':'video'} · ${fmtSize(f.size)}</button>`}</div>`;
  if(k==='aud')media=`<div class="media" data-f="${esc(f.id)}" data-k="aud">${auto?'<div class="sk" style="height:40px;width:240px"></div>':`<button class="mini" data-act="load" data-f="${esc(f.id)}">Load audio</button>`}</div>`;
  if(k==='txt'&&auto)media=`<div class="media" data-f="${esc(f.id)}" data-k="txt"></div>`;
  const label=k==='aud'?'🎵 Audio':k==='pdf'?'PDF document':k==='img'?'Photo':k==='vid'?'Video':'File';
  return `${media}<div class="fc"><span class="ic">${esc(ext)}</span><span style="overflow:hidden"><span class="fn">${esc(name)}</span><span class="fs">${label} · ${fmtSize(+f.size||0)}</span></span></div><div class="fb"><button type="button" data-act="open" data-f="${esc(f.id)}">Open</button><button type="button" data-act="save" data-f="${esc(f.id)}">Download</button></div>`;
}
function rerenderMsgs(){if(cur)renderMsgs()}
function renderMsgs(){
  const box=$('msgs'),c=chatById(cur);if(!c)return;
  const atBottom=box.scrollHeight-box.scrollTop-box.clientHeight<120;
  const list=msgList.filter(m=>!(m.hiddenFor||[]).includes(me));
  if(!list.length){box.innerHTML=`<div class="empty" style="margin:auto"><span class="big">${isGroup(c)?'#':'👋'}</span>${isGroup(c)?'This is the start of #'+esc(chanName(c,curCh))+'.':'No messages yet. Say hi!'}</div>`;return}
  const grp=isGroup(c),savedIds=new Set(saved.map(s=>s.mid));
  // "Seen" under your newest message once the other person (or people) opened it
  const lastReal=[...list].reverse().find(m=>!m.sys);
  const lastMine=lastReal&&lastReal.from===me&&!lastReal.deleted&&!lastReal.pending?lastReal:null;
  let seenTxt='';
  if(lastMine){
    const others=(c.members||[]).filter(u=>u!==me);
    const rd=u=>{if(profiles.get(u)?.privacy?.receipts===false)return 0;return curCh!=='general'?(c.creads?.[curCh]?.[u]||0):(c.reads?.[u]||0)};
    const seen=others.filter(u=>rd(u)>=lastMine.at);
    if(seen.length){
      if(!grp)seenTxt='Seen';
      else if(seen.length===others.length)seenTxt='Seen by everyone';
      else{const n=seen.map(u=>nameIn(u,c));seenTxt='Seen by '+n.slice(0,3).join(', ')+(n.length>3?' +'+(n.length-3):'')}
    }
  }
  let h=msgList.length>=msgLimit?`<button class="mini loadmore" id="loadMore">Load earlier messages</button>`:'',lastD='',prev=null;
  for(const m of list){
    const k=dayKey(m.at);if(k!==lastD){lastD=k;prev=null;h+=`<div class="day">${esc(k===dayKey(Date.now())?'Today':ago(m.at).replace(/ at .*/,'').replace(/^./,x=>x.toUpperCase()))}</div>`}
    if(m.sys){h+=`<div class="sys" data-k="m-${esc(m.id)}">${esc(clean(m.text))}</div>`;prev=null;continue}
    if(m.from!==me&&blockedEither(m.from)&&iBlocked(m.from)){h+=`<div class="sys">Message from someone you blocked</div>`;prev=null;continue}
    const mine=m.from===me,cont=prev&&prev.from===m.from&&m.at-prev.at<5*60e3&&!m.replyTo;prev=m;
    const rb=grp?roleBadge(c,m.from):'';
    const who=grp&&!mine&&!cont?`<span class="who" style="color:${m.from===BOT?'var(--acc)':roleColor(c,m.from)||colorOf(m.from)}"><button data-prof="${esc(m.from)}">${esc(nameIn(m.from,c))}</button>${rb}</span>`:'';
    let body='';
    if(m.deleted)body=`<span>🚫 This message was deleted${m.modBy&&m.modBy!==m.from?' by a moderator':''}</span>`;
    else{
      if(m.fwd)body+=`<span class="fwd">${ic('forward')}Forwarded</span>`;
      if(m.replyTo&&typeof m.replyTo==='object')body+=`<button class="quote" data-jump="${esc(m.replyTo.id)}"><b>${esc(nameIn(m.replyTo.from,c))}</b>${esc(clean(String(m.replyTo.text||'📎 File').slice(0,120)))}</button>`;
      if(m.file)body+=fileHTML(m.file,c);
      if(m.text)body+=`<span>${renderText(m.text,c)}</span>`;
    }
    const meta=`<span class="meta">${savedIds.has(m.id)?ic('bookmark',1).replace('class="i s"','class="i s" style="width:12px;height:12px"'):''}${m.pinned?ic('pin',1).replace('class="i s"','class="i s" style="width:12px;height:12px"'):''}${m.edited&&!m.deleted?'edited · ':''}${fmtTime(m.at)}${ticksFor(c,m)}</span>`;
    let rx='';if(!m.deleted&&m.reacts&&typeof m.reacts==='object'){for(const [kk,arr] of Object.entries(m.reacts)){if(!Array.isArray(arr)||!arr.length)continue;const e=keyEmo(kk);if(!e)continue;rx+=`<button class="rx${arr.includes(me)?' mine':''}" data-rx="${esc(kk)}" data-mid="${esc(m.id)}" title="${esc(arr.map(u=>nameIn(u,c)).join(', '))}">${e} ${arr.length}</button>`}}
    const hov=m.deleted?'':`<div class="hov">${EMO_QUICK.slice(0,3).map(e=>`<button data-qr="${e}" aria-label="React ${e}">${e}</button>`).join('')}<button data-qa="reply" aria-label="Reply">${ic('reply')}</button><button data-qa="more" aria-label="More actions">${ic('more')}</button></div>`;
    h+=`<div class="mrow${mine?' me':''}${cont?' cont':''}" data-mid="${esc(m.id)}" data-k="m-${esc(m.id)}">${grp&&!mine?`<span class="avs">${avHTML(m.from,'sm')}</span>`:''}<div style="display:flex;flex-direction:column;align-items:${mine?'flex-end':'flex-start'};max-width:100%;min-width:0;flex:1"><div class="b${m.from===BOT?' bot':''}${m.deleted?' del':''}" tabindex="0" aria-label="Message from ${esc(nameIn(m.from,c))}">${hov}${who}${body}${meta}</div>${rx?`<div class="reacts">${rx}</div>`:''}${seenTxt&&m===lastMine?`<div class="seen">${esc(seenTxt)}</div>`:''}</div></div>`;
  }
  const oldH=box.scrollHeight,oldTop=box.scrollTop;
  box.innerHTML=h;
  box.querySelectorAll('.media').forEach(loadMedia);
  if(atBottom||list.at(-1)?.from===me&&list.at(-1).pending)box.scrollTop=box.scrollHeight;else box.scrollTop=oldTop+(box.scrollHeight-oldH>0&&oldTop<40?box.scrollHeight-oldH:0);
  fx(box);
}
async function loadMedia(el){
  const f=fmeta.get(el.dataset.f);if(!f||el.querySelector('button[data-act="load"]'))return;
  try{const url=await loadFile(f.id);const k=el.dataset.k;
    if(k==='img')el.innerHTML=`<img alt="${esc(clean(f.name))}" src="${url}" data-lb="${esc(f.id)}">`;
    else if(k==='vid')el.innerHTML=`<video controls playsinline preload="metadata" src="${url}"></video>`;
    else if(k==='aud')el.innerHTML=`<audio controls preload="metadata" src="${url}"></audio>`;
    else if(k==='txt'){const t=await blobs.get(f.id).blob.slice(0,600).text();el.innerHTML=`<div class="txtpv"></div>`;el.firstChild.textContent=clean(t)+(f.size>600?'…':'')}
  }catch{el.innerHTML='<small style="opacity:.7">Preview unavailable</small>'}
}
$('msgs').addEventListener('click',async e=>{
  const t=e.target;
  if(t.id==='loadMore'){msgLimit=Math.min(1000,msgLimit+150);return subscribeMsgs()}
  const pr=t.closest('[data-prof]');if(pr)return openProfile(pr.dataset.prof);
  const j=t.closest('[data-jump]');if(j)return jumpTo(j.dataset.jump);
  const lb=t.closest('[data-lb]');if(lb)return openLightbox(lb.dataset.lb);
  const rx=t.closest('[data-rx]');if(rx){const m=msgList.find(x=>x.id===rx.dataset.mid);if(m)return toggleReact(m,keyEmo(rx.dataset.rx))}
  const fa=t.closest('button[data-act]');if(fa)return fileAction(fa);
  const row=t.closest('.mrow');if(!row)return;const m=msgList.find(x=>x.id===row.dataset.mid);if(!m)return;
  const qr=t.closest('[data-qr]');if(qr)return toggleReact(m,qr.dataset.qr);
  const qa=t.closest('[data-qa]');if(qa){if(qa.dataset.qa==='reply')return startReply(m);const r=qa.getBoundingClientRect();return msgMenu(m,r.left-200,r.bottom+4)}
});
$('msgs').addEventListener('contextmenu',e=>{if(e.target.closest('a,video,audio'))return;const row=e.target.closest('.mrow');if(!row)return;const m=msgList.find(x=>x.id===row.dataset.mid);if(!m)return;e.preventDefault();msgMenu(m,e.clientX,e.clientY)});
$('msgs').addEventListener('keydown',e=>{const b=e.target.closest('.b');if(b&&(e.key==='Enter'||e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10'))){const m=msgList.find(x=>x.id===b.closest('.mrow').dataset.mid);if(m){e.preventDefault();const r=b.getBoundingClientRect();msgMenu(m,r.left,r.bottom)}}if(e.target.matches('.tag')&&e.key==='Enter')openProfile(e.target.dataset.prof)});
longPress($('msgs'),'.mrow',(el,x,y)=>{const m=msgList.find(z=>z.id===el.dataset.mid);if(m)msgMenu(m,x,y)});
function jumpTo(mid,tries=0){
  const el=$('msgs').querySelector(`[data-mid="${CSS.escape(mid)}"] .b`);
  if(el){el.scrollIntoView({block:'center',behavior:'smooth'});el.classList.add('flash');setTimeout(()=>el.classList.remove('flash'),1600);return}
  if(tries<2&&msgLimit<1000){msgLimit=Math.min(1000,msgLimit*3);subscribeMsgs().then(()=>jumpTo(mid,tries+1));return}
  toast('Message not found','It may have been deleted or is too old to load.');
}

/* ---------- message actions ---------- */
let menuMsg=null;
function msgMenu(m,x,y){
  if(m.sys)return;const c=chatById(cur);if(!c)return;menuMsg=m;
  const mine=m.from===me,del=m.deleted;
  const isSaved=saved.some(s=>s.mid===m.id&&s.chat===cur);
  const canPin=can(c,me,'pin'),canDelAll=mine||(isGroup(c)&&can(c,me,'del')&&rankOf(c,me)>rankOf(c,m.from));
  let h='';
  if(!del&&canSendHere().ok)h+=`<div class="emos">${EMO_QUICK.map(e=>`<button data-mr="${e}" class="${(m.reacts?.[emoKey(e)]||[]).includes(me)?'on':''}" aria-label="React ${e}">${e}</button>`).join('')}<button data-mm="emo" aria-label="More reactions">${ic('plus',1)}</button></div>`;
  if(!del){
    if(canSendHere().ok)h+=`<button class="mi" data-mm="reply">${ic('reply')}Reply</button>`;
    h+=`<button class="mi" data-mm="fwd">${ic('forward')}Forward</button>`;
    if(m.text)h+=`<button class="mi" data-mm="copy">${ic('copy')}Copy text</button>`;
    if(canPin)h+=`<button class="mi" data-mm="pin">${ic('pin')}${m.pinned?'Unpin':'Pin message'}</button>`;
    h+=`<button class="mi" data-mm="save">${ic('bookmark')}${isSaved?'Remove from saved':'Save message'}</button>`;
    if(mine&&m.text&&!m.fwd)h+=`<button class="mi" data-mm="edit">${ic('edit')}Edit</button>`;
    if(mine)h+=`<button class="mi" data-mm="info">${ic('info')}Message info</button>`;
    if(!mine&&m.from!==BOT)h+=`<button class="mi" data-mm="prof">${ic('user')}View ${esc(nameIn(m.from,c))}</button>`;
  }
  h+=`<hr><button class="mi d" data-mm="delme">${ic('trash')}Delete for me</button>`;
  if(!del&&canDelAll)h+=`<button class="mi d" data-mm="delall">${ic('trash')}Delete for everyone</button>`;
  if(!mine&&!del&&m.from!==BOT)h+=`<button class="mi d" data-mm="report">${ic('flag')}Report message</button>`;
  openMenu(h,x,y);
}
$('menu').addEventListener('click',async e=>{
  const b=e.target.closest('[data-mr],[data-mm]');if(!b||!menuMsg)return;const m=menuMsg,c=chatById(cur);
  if(b.dataset.mr){closeMenu();return toggleReact(m,b.dataset.mr)}
  const k=b.dataset.mm;closeMenu();
  try{
    if(k==='emo')return openEmoji('react');
    if(k==='reply')return startReply(m);
    if(k==='fwd')return openForward(m);
    if(k==='copy'){try{await navigator.clipboard.writeText(m.text);toast('Copied','Message text copied.')}catch{toast('Couldn’t copy','Your browser blocked copying.')}return}
    if(k==='pin')return togglePinMsg(m,!m.pinned);
    if(k==='save')return toggleSave(m);
    if(k==='edit'){editing={id:m.id};replyTo=null;$('tx').value=m.text;autoGrow();paintCtx();return $('tx').focus()}
    if(k==='info')return msgInfo(m);
    if(k==='prof')return openProfile(m.from);
    if(k==='delme'){await db.doc(msgPathFor(cur,curCh)+'/'+m.id).update({hiddenFor:[...new Set([...(m.hiddenFor||[]),me])]});return toast('Deleted for you','Others can still see it.')}
    if(k==='delall'){if(!await confirmBox('Delete for everyone?','Everyone in this chat will see “This message was deleted”.','Delete'))return;
      await db.doc(msgPathFor(cur,curCh)+'/'+m.id).update({deleted:true,text:'',file:null,reacts:{},modBy:me});
      if(m.file&&m.from===me){for(let i=0;i<(m.file.n||0);i++)await db.doc(`files/${m.file.id}/parts/${i}`).delete().catch(()=>{});db.doc('files/'+m.file.id).delete().catch(()=>{})}
      if(m.pinned)await togglePinMsg(m,false,true);
      if(m.from!==me&&isGroup(c))audit(c,'deleted a message from @'+m.from+(curCh!=='general'?' in #'+chanName(c,curCh):''));
      return toast('Message deleted','')}
    if(k==='report')return openReport({type:'message',target:m.from,chat:cur,ch:curCh,mid:m.id,text:m.text||m.file?.name||'',group:isGroup(c)?c.id:''});
  }catch{toast('Something went wrong','Please try again.')}
});
async function toggleReact(m,e){
  if(!e||m.deleted||!canSendHere().ok)return;const k=emoKey(e),arr=Array.isArray(m.reacts?.[k])?m.reacts[k]:[];
  const next=arr.includes(me)?arr.filter(u=>u!==me):[...arr,me];
  try{await db.doc(msgPathFor(cur,curCh)+'/'+m.id).update({reacts:{[k]:next}})}catch{toast('Couldn’t react','Try again.')}
}
function startReply(m){replyTo={id:m.id,from:m.from,text:String(m.text||(m.file?'📎 '+m.file.name:'')).slice(0,140)};editing=null;paintCtx();$('tx').focus()}
function paintCtx(){
  const c=chatById(cur),on=replyTo||editing;$('ctx').classList.toggle('hide',!on);if(!on)return;
  if(editing){$('ctxH').textContent='Editing message';$('ctxT').textContent=clean(msgList.find(x=>x.id===editing.id)?.text||'')}
  else{$('ctxH').textContent='Replying to '+nameIn(replyTo.from,c);$('ctxT').textContent=clean(replyTo.text)}
}
$('ctxX').addEventListener('click',()=>{if(editing){$('tx').value='';autoGrow()}replyTo=editing=null;paintCtx()});
async function togglePinMsg(m,on,silent){
  const c=chatById(cur);if(!c)return;
  try{await db.doc(msgPathFor(cur,curCh)+'/'+m.id).update({pinned:on}).catch(()=>{});
    let pins=(Array.isArray(c.pins)?c.pins:[]).filter(p=>p.id!==m.id);
    if(on)pins=[...pins,{id:m.id,ch:curCh,from:m.from,text:String(m.text||(m.file?'📎 '+m.file.name:'')).slice(0,140),at:m.at}].slice(-30);
    await db.doc('chats/'+cur).update({pins});
    if(!silent){if(on)sysMsg(c,disp(me)+' pinned a message',curCh);if(isGroup(c))audit(c,(on?'pinned':'unpinned')+' a message'+(curCh!=='general'?' in #'+chanName(c,curCh):''));toast(on?'Pinned':'Unpinned','')}
  }catch{toast('Couldn’t pin','Try again.')}
}
async function toggleSave(m){
  const id=`${cur}__${curCh}__${m.id}`.slice(0,190),ref=db.doc('saved/'+me+'/items/'+id);
  try{if(saved.some(s=>s.id===id)){await ref.delete();toast('Removed from saved','')}else{await ref.set({chat:cur,ch:curCh,mid:m.id,from:m.from,text:String(m.text||'').slice(0,1000),fname:m.file?.name||'',at:m.at,savedAt:Date.now()});toast('Saved','Find it under Saved messages.')}}catch{toast('Couldn’t save','Try again.')}
}
function msgInfo(m){
  const c=chatById(cur),others=c.members.filter(u=>u!==me&&u!==BOT);
  const rd=u=>profiles.get(u)?.privacy?.receipts===false?0:curCh!=='general'?(c.creads?.[curCh]?.[u]||0):(c.reads?.[u]||0);
  const rows=others.map(u=>{const r=rd(u),d=c.deliv?.[u]||0;const st=r>=m.at?['Read',ago(r)]:d>=m.at?['Delivered',ago(d)]:['Sent',''];return `<div class="mem">${avHTML(u,'sm')}<span class="t"><b>${esc(nameIn(u,c))}</b><small>${st[0]}${st[1]?' · '+esc(st[1]):''}</small></span></div>`}).join('');
  openSheet('info','Message info',`<div class="preview">${esc(clean(m.text||m.file?.name||''))}</div><div class="info"><span>Sent</span><b>${esc(ago(m.at))}</b></div>${m.edited?`<div class="info"><span>Edited</span><b>${esc(ago(m.editedAt))}</b></div>`:''}<h3>RECEIPTS</h3>${rows||'<p class="desc">No one else is in this chat.</p>'}<p class="desc" style="margin-top:10px">People who turned off read receipts show as Delivered.</p>`);
}
function openForward(m){
  const pool=chats.filter(c=>{if(isGroup(c))return can(c,me,'send');return !blockedEither(dmOther(c))});
  openSheet('fwd','Forward message',`<div class="preview">${esc(clean(m.text||'📎 '+(m.file?.name||'')))}</div><input class="field" id="fwdQ" placeholder="Search chats" autocomplete="off"><div id="fwdL" style="margin:10px 0;max-height:46vh;overflow-y:auto">${pool.map(c=>`<label class="chk" data-n="${esc(nameKey(chatName(c)))}"><input type="checkbox" value="${esc(c.id)}"> ${chatAvHTML(c,'sm')} ${esc(chatName(c))}</label>`).join('')}</div><button class="go" id="fwdGo">Forward</button>`);
  $('fwdQ').addEventListener('input',e=>{const q=nameKey(e.target.value);document.querySelectorAll('#fwdL .chk').forEach(l=>l.classList.toggle('hide',!!q&&!l.dataset.n.includes(q)))});
  $('fwdGo').onclick=async()=>{const ids=[...document.querySelectorAll('#fwdL input:checked')].map(i=>i.value).slice(0,10);if(!ids.length)return toast('Pick a chat','Choose at least one chat.');$('fwdGo').disabled=true;
    let ok=0;for(const id of ids){try{const file=m.file?await copyFile(m.file,id):null;await send(id,'general',{text:m.text||'',file,fwd:true});ok++}catch{}}closeModal('genM');toast('Forwarded','Sent to '+ok+' chat'+(ok===1?'':'s')+'.')};
}

/* ---------- composer ---------- */
function canSendHere(){
  const c=chatById(cur);if(!c)return {ok:false,why:''};
  if(!isGroup(c)){const o=dmOther(c);if(iBlocked(o))return {ok:false,why:'You blocked '+disp(o)+'. Unblock them to send messages.',act:'unblock'};if(blocksMe(o))return {ok:false,why:'You can’t reply to this conversation.'};return {ok:true}}
  const r=c.restricted?.[me];if(typeof r==='number'&&(r===-1||r>Date.now()))return {ok:false,why:r===-1?'A moderator restricted you from sending messages in this group.':'You’re timed out until '+ago(r)+'.'};
  if(!can(c,me,'send',curCh))return {ok:false,why:curCh!=='general'?'Only some roles can post in #'+chanName(c,curCh)+'.':'Only admins can send messages in this group.'};
  return {ok:true};
}
function paintComposer(){
  const s=canSendHere();$('cf').classList.toggle('hide',!s.ok);$('locked').classList.toggle('hide',s.ok);
  if(!s.ok){$('locked').innerHTML=`${ic('lock',1)}<span></span>${s.act==='unblock'?'<button class="mini" id="unbHere">Unblock</button>':''}`;$('locked').querySelector('span').textContent=s.why}
  const c=chatById(cur);$('tx').placeholder=c?(isGroup(c)?'Message #'+chanName(c,curCh):'Message '+chatName(c)):'Message';
}
$('locked').addEventListener('click',e=>{if(e.target.id==='unbHere')setBlock(dmOther(chatById(cur)),false)});
const tx=$('tx');
function autoGrow(){tx.style.height='46px';tx.style.height=Math.min(tx.scrollHeight,150)+'px'}
let typT=null;
tx.addEventListener('input',()=>{autoGrow();
  clearTimeout(typT);if(!tx.value.trim()||prefs.chat?.typing===false){setTyping(null)}else{setTyping(typKey());typT=setTimeout(()=>setTyping(null),4000)}
  mentionCheck()});
tx.addEventListener('blur',()=>{setTyping(null);setTimeout(()=>$('mention').classList.add('hide'),150)});
tx.addEventListener('keydown',e=>{
  if(!$('mention').classList.contains('hide')&&['ArrowDown','ArrowUp','Enter','Tab','Escape'].includes(e.key)){e.preventDefault();return mentionKey(e.key)}
  if(e.key==='Enter'&&!e.shiftKey&&prefs.chat?.enter!==false&&matchMedia('(pointer:fine)').matches){e.preventDefault();$('cf').requestSubmit()}
  if(e.key==='ArrowUp'&&!tx.value){const m=[...msgList].reverse().find(x=>x.from===me&&x.text&&!x.deleted&&!x.fwd);if(m){e.preventDefault();editing={id:m.id};tx.value=m.text;autoGrow();paintCtx()}}
  if(e.key==='Escape'&&(replyTo||editing))$('ctxX').click();
});
let lastSendAt=0;
$('cf').addEventListener('submit',async e=>{
  e.preventDefault();const t=tx.value.trim(),c=chatById(cur);if(!t||!c)return;
  if(hasBad(t)){tx.style.borderColor='var(--acc)';setTimeout(()=>tx.style.borderColor='',2500);return toast('🚫 No bad words allowed!','Your message wasn’t sent.')}
  if(t.length>4000)return toast('Too long','Messages can be up to 4000 characters.');
  if(editing){const id=editing.id;editing=null;paintCtx();tx.value='';autoGrow();
    try{await db.doc(msgPathFor(cur,curCh)+'/'+id).update({text:t,edited:true,editedAt:Date.now()})}catch{tx.value=t;toast('Couldn’t edit','Try again.')}return}
  const s=canSendHere();if(!s.ok)return toast('Can’t send',s.why);
  const slow=isGroup(c)?+(c.settings?.slow||0):0;
  if(slow&&rankOf(c,me)<500&&Date.now()-lastSendAt<slow*1000)return toast('Slow mode is on','You can send again in '+Math.ceil((slow*1000-(Date.now()-lastSendAt))/1000)+'s.');
  const rt=replyTo;replyTo=null;paintCtx();tx.value='';autoGrow();clearTimeout(typT);setTyping(null);drafts.delete(cur);
  const chat=cur,ch=curCh;
  try{lastSendAt=Date.now();await send(chat,ch,{text:t,replyTo:rt||null})}catch{tx.value=t;replyTo=rt;paintCtx();return toast('Message not sent','Check your connection and try again.')}
  const ments=[...new Set([...t.matchAll(/@([a-z0-9_]{3,16})\b/gi)].map(x=>x[1].toLowerCase()))].filter(u=>u!==me&&c.members.includes(u));
  for(const u of ments)if(u!==BOT)notify(u,{type:'mention',chat,ch,text:'mentioned you: '+t.slice(0,100)});
  if(rt&&rt.from!==me&&rt.from!==BOT&&!ments.includes(rt.from))notify(rt.from,{type:'reply',chat,ch,text:'replied: '+t.slice(0,100)});
  if(KC.bot&&(chat.split('__').includes(BOT)||ments.includes(BOT)||/@claude\b/i.test(t)))botReply(chat,ch);
});
async function send(chat,ch,data){
  const c=chatById(chat);if(!c)throw new Error('nochat');
  const at=Date.now(),msg={from:me,at,text:String(data.text||'')};
  if(data.file)msg.file=data.file;if(data.replyTo)msg.replyTo=data.replyTo;if(data.fwd)msg.fwd=true;
  await db.collection(msgPathFor(chat,ch)).add(msg);
  const prev=(data.file?'📎 '+data.file.name:'')+(msg.text?(data.file?' ':'')+msg.text:'');
  const patch={lastAt:at,lastFrom:me};
  if(!ch||ch==='general'){const n=(c.n||0)+1;Object.assign(patch,{last:prev.slice(0,90),n,readN:{[me]:n}})}
  else{const n=(c.cn?.[ch]||0)+1;Object.assign(patch,{last:('#'+chanName(c,ch)+': '+prev).slice(0,90),cn:{[ch]:n},creadN:{[ch]:{[me]:n}}})}
  await db.doc('chats/'+chat).update(patch);
}
async function sysMsg(c,text,ch){
  try{const at=Date.now();await db.collection(msgPathFor(c.id,ch||'general')).add({sys:true,from:me,text:String(text).slice(0,200),at});await db.doc('chats/'+c.id).update({last:String(text).slice(0,90),lastAt:at,lastFrom:''})}catch{}
}

/* mentions autocomplete */
let mOpts=[],mIdx=0;
function mentionCheck(){
  const c=chatById(cur),pos=tx.selectionStart,before=tx.value.slice(0,pos),m=before.match(/(^|\s)@([a-z0-9_]{0,16})$/i);
  if(!c||!m){$('mention').classList.add('hide');return}
  const q=m[2].toLowerCase();
  mOpts=[...new Set([...c.members,...(KC.bot?[BOT]:[])])].filter(u=>u!==me&&(u.includes(q)||nameKey(nameIn(u,c)).includes(q))).slice(0,8);
  if(!mOpts.length){$('mention').classList.add('hide');return}
  mIdx=0;paintMention();$('mention').classList.remove('hide');
}
function paintMention(){const c=chatById(cur);$('mention').innerHTML=mOpts.map((u,i)=>`<button type="button" role="option" aria-selected="${i===mIdx}" class="${i===mIdx?'on':''}" data-mu="${esc(u)}">${avHTML(u,'xs')}<span><b>${esc(nameIn(u,c))}</b> <small style="color:var(--mute)">@${esc(u)}</small></span></button>`).join('')}
function mentionKey(k){if(k==='Escape')return $('mention').classList.add('hide');if(k==='ArrowDown')mIdx=(mIdx+1)%mOpts.length;else if(k==='ArrowUp')mIdx=(mIdx-1+mOpts.length)%mOpts.length;else return pickMention(mOpts[mIdx]);paintMention()}
function pickMention(u){const pos=tx.selectionStart,b=tx.value.slice(0,pos).replace(/@([a-z0-9_]{0,16})$/i,'@'+u+' ');tx.value=b+tx.value.slice(pos);tx.setSelectionRange(b.length,b.length);$('mention').classList.add('hide');tx.focus()}
$('mention').addEventListener('mousedown',e=>{const b=e.target.closest('[data-mu]');if(b){e.preventDefault();pickMention(b.dataset.mu)}});

/* emoji picker */
let emoMode='insert';
function openEmoji(mode){emoMode=mode||'insert';const p=$('emopick');p.innerHTML=EMO_ALL.map(e=>`<button type="button" data-e="${e}" aria-label="${e}">${e}</button>`).join('');p.classList.remove('hide');p.querySelector('button').focus()}
$('emoBtn').addEventListener('click',()=>{$('emopick').classList.contains('hide')?openEmoji('insert'):$('emopick').classList.add('hide')});
$('emopick').addEventListener('click',e=>{const b=e.target.closest('[data-e]');if(!b)return;const em=b.dataset.e;$('emopick').classList.add('hide');
  if(emoMode==='react'&&menuMsg)return toggleReact(menuMsg,em);
  const p=tx.selectionStart??tx.value.length;tx.value=tx.value.slice(0,p)+em+tx.value.slice(p);tx.focus();tx.setSelectionRange(p+em.length,p+em.length);autoGrow()});
document.addEventListener('click',e=>{if(!e.target.closest('#emopick,#emoBtn,[data-mm="emo"]'))$('emopick').classList.add('hide')});

/* ---------- files ---------- */
const FTYPES={img:['jpg','jpeg','png','gif','webp'],vid:['mp4','webm','mov','m4v'],aud:['mp3','wav','ogg','m4a','aac','oga','opus','weba'],pdf:['pdf'],txt:['txt','md','csv','json'],doc:['doc','docx','xls','xlsx','ppt','pptx','odt','ods','odp','rtf','zip']};
const extOf=n=>String(n||'').toLowerCase().split('.').pop();
function kindOf(f){const e=extOf(f.name);for(const [k,l] of Object.entries(FTYPES))if(l.includes(e))return k;return 'doc'}
function validFile(f){const e=extOf(f.name);if(!Object.values(FTYPES).flat().includes(e))return 'That file type isn’t allowed. Send photos, videos, audio, PDFs, documents or zips.';if(f.size>MAXF)return f.name+' is over 4 MB.';if(!f.size)return f.name+' is empty.';return ''}
function toB64(bytes){let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode.apply(null,bytes.subarray(i,i+8192));return btoa(s)}
function fromB64(b){const s=atob(b),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return a}
const MIME={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp',mp4:'video/mp4',webm:'video/webm',mov:'video/quicktime',m4v:'video/mp4',mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',oga:'audio/ogg',opus:'audio/ogg',m4a:'audio/mp4',aac:'audio/aac',weba:'audio/webm',pdf:'application/pdf',txt:'text/plain',md:'text/plain',csv:'text/csv',json:'application/json'};
function loadFile(id){
  if(blobs.has(id))return Promise.resolve(blobs.get(id).url);if(loadingF.has(id))return loadingF.get(id);
  const f=fmeta.get(id);if(!f)return Promise.reject(new Error('nometa'));
  const p=(async()=>{const parts=[];for(let i=0;i<(+f.n||1);i++){const s=await db.doc(`files/${id}/parts/${i}`).get();if(!s.exists)throw new Error('missing');parts.push(fromB64(s.data().d))}
    const blob=new Blob(parts,{type:MIME[extOf(f.name)]||'application/octet-stream'});const url=URL.createObjectURL(blob);blobs.set(id,{blob,url});return url})();
  loadingF.set(id,p);p.catch(()=>loadingF.delete(id));return p;
}
async function fileAction(b){
  const id=b.dataset.f,f=fmeta.get(id),t=b.textContent;
  if(b.dataset.act==='load'){const el=b.closest('.media');b.textContent='Loading…';try{await loadFile(id);b.remove();loadMedia(el)}catch{b.textContent='Failed — tap to retry'}return}
  b.textContent='Loading…';b.disabled=true;
  try{const url=await loadFile(id);
    if(b.dataset.act==='open'){const k=kindOf(f);if(k==='img'||k==='vid')openLightbox(id);else{const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener';a.click()}}
    else await saveFile(f,blobs.get(id).blob);
  }catch(x){if(x?.code!=='declined')toast('Couldn’t get the file',x?.code==='host_unavailable'?'Open KChat in a browser to download.':'Try again.')}
  b.textContent=t;b.disabled=false;
}
async function saveFile(f,blob){
  if(!dl)throw {code:'unavailable'};
  try{await dl.save({filename:f.name,data:blob})}
  catch(x){
    if(x?.code!=='rejected_extension')throw x;
    if(!window.JSZip)await new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';s.onload=ok;s.onerror=no;document.head.appendChild(s)});
    const z=new JSZip();z.file(f.name,blob);await dl.save({filename:f.name.replace(/\.[^.]*$/,'')+'.zip',data:await z.generateAsync({type:'blob'})});
  }
}
/* forwarding a file makes a copy that belongs to the new chat, so only its members can open it */
async function copyFile(f,chat){
  await loadFile(f.id);const bytes=new Uint8Array(await blobs.get(f.id).blob.arrayBuffer()),n=Math.max(1,Math.ceil(bytes.length/CH)),id=Date.now().toString(36)+rid(6);
  await db.doc('files/'+id).set({chat,by:me,at:Date.now(),name:f.name,size:f.size});
  for(let i=0;i<n;i++)await db.doc(`files/${id}/parts/${i}`).set({d:toB64(bytes.subarray(i*CH,(i+1)*CH))});
  const meta={...f,id,n};blobs.set(id,blobs.get(f.id));fmeta.set(id,meta);return meta;
}
function openLightbox(id){const f=fmeta.get(id),b=blobs.get(id);if(!b)return;$('lbBody').innerHTML=kindOf(f)==='vid'?`<video controls autoplay playsinline src="${b.url}"></video>`:`<img alt="${esc(clean(f.name))}" src="${b.url}">`;$('lightbox').classList.remove('hide');$('lbX').focus()}
$('lbX').addEventListener('click',()=>{$('lightbox').classList.add('hide');$('lbBody').innerHTML=''});
$('lightbox').addEventListener('click',e=>{if(e.target===$('lightbox'))$('lbX').click()});
$('clip').addEventListener('click',()=>$('file').click());
$('file').addEventListener('change',()=>{const fs=[...$('file').files];$('file').value='';uploadFiles(fs)});
async function uploadFiles(files){
  if(!cur||!files.length)return;const s=canSendHere();if(!s.ok)return toast('Can’t send',s.why);
  const chat=cur,ch=curCh,bar=$('prog');
  for(const file of files.slice(0,10)){
    const bad=validFile(file);if(bad){toast('File not sent',bad);continue}
    if(hasBad(file.name)){toast('File not sent','🚫 The file name has a bad word.');continue}
    const bytes=new Uint8Array(await file.arrayBuffer()),n=Math.max(1,Math.ceil(bytes.length/CH)),id=Date.now().toString(36)+rid(6);
    bar.classList.remove('hide');bar.firstElementChild.style.width='2%';
    try{await db.doc('files/'+id).set({chat,by:me,at:Date.now(),name:file.name.slice(0,120),size:file.size});
      for(let i=0;i<n;i++){await db.doc(`files/${id}/parts/${i}`).set({d:toB64(bytes.subarray(i*CH,(i+1)*CH))});bar.firstElementChild.style.width=((i+1)/n*100)+'%'}
      const meta={id,name:file.name.slice(0,120),size:file.size,type:MIME[extOf(file.name)]||'',n};
      blobs.set(id,{blob:file,url:URL.createObjectURL(file)});fmeta.set(id,meta);
      await send(chat,ch,{text:'',file:meta,replyTo:replyTo});replyTo=null;paintCtx();
    }catch(x){toast('Upload failed',x?.code==='quota_exceeded'?'KChat’s storage is full.':'Check your connection and try again.')}
  }
  bar.classList.add('hide');bar.firstElementChild.style.width='0';
}
['dragenter','dragover'].forEach(ev=>$('main').addEventListener(ev,e=>{if(!cur||!e.dataTransfer?.types?.includes('Files'))return;e.preventDefault();if(!$('main').querySelector('.dropz'))$('main').insertAdjacentHTML('beforeend','<div class="dropz">Drop to send</div>')}));
$('main').addEventListener('dragleave',e=>{if(!e.relatedTarget||!$('main').contains(e.relatedTarget))$('main').querySelector('.dropz')?.remove()});
$('main').addEventListener('drop',e=>{$('main').querySelector('.dropz')?.remove();if(!cur||!e.dataTransfer?.files?.length)return;e.preventDefault();uploadFiles([...e.dataTransfer.files])});
tx.addEventListener('paste',e=>{const fs=[...(e.clipboardData?.files||[])];if(fs.length){e.preventDefault();uploadFiles(fs)}});

/* ---------- conversation menu (⋯), media gallery, chat theme ---------- */
$('thMore').addEventListener('click',()=>{
  const c=chatById(cur);if(!c)return;const r=$('thMore').getBoundingClientRect(),g=isGroup(c),o=dmOther(c);
  openMenu(`<button class="mi" data-tm="info">${ic('info')}${g?'Group info & settings':'View profile'}</button><button class="mi" data-tm="search">${ic('search')}Search in chat</button><button class="mi" data-tm="media">${ic('image')}Media, files & links</button><button class="mi" data-tm="theme">${ic('palette')}Chat theme</button><hr>
  <button class="mi" data-tm="pin">${ic('pin')}${isPinned(cur)?'Unpin chat':'Pin chat'}</button><button class="mi" data-tm="arch">${ic('archive')}${isArchived(cur)?'Unarchive':'Archive chat'}</button>
  ${isMuted(cur)?`<button class="mi" data-tm="unmute">${ic('bell')}Unmute</button>`:`<button class="mi" data-tm="mute">${ic('belloff')}Mute notifications</button>`}<hr>
  ${g?`<button class="mi d" data-tm="report">${ic('flag')}Report group</button><button class="mi d" data-tm="leave">${ic('door')}Leave group</button>`:o!==BOT?`${iBlocked(o)?`<button class="mi" data-tm="unblock">${ic('lock')}Unblock</button>`:`<button class="mi d" data-tm="block">${ic('lock')}Block ${esc(disp(o))}</button>`}<button class="mi d" data-tm="reportu">${ic('flag')}Report ${esc(disp(o))}</button>`:''}`,r.right-250,r.bottom+6);
});
$('menu').addEventListener('click',async e=>{
  const b=e.target.closest('[data-tm]');if(!b)return;const c=chatById(cur);closeMenu();if(!c)return;const k=b.dataset.tm;
  ({info:()=>isGroup(c)?openGroupInfo(c.id):openProfile(dmOther(c)),search:()=>openChatSearch(),media:()=>openGallery(),theme:()=>openChatTheme(),
    pin:()=>togglePin(cur),arch:()=>toggleArchive(cur),unmute:()=>setMute(cur,0),mute:()=>{const r=$('thMore').getBoundingClientRect();chatMenu(cur,r.right-250,r.bottom+6)},
    report:()=>openReport({type:'group',target:c.owner,group:c.id,chat:c.id}),leave:()=>leaveGroup(c),
    block:()=>setBlock(dmOther(c),true),unblock:()=>setBlock(dmOther(c),false),reportu:()=>openReport({type:'profile',target:dmOther(c)})})[k]?.();
});
$('thSearch').addEventListener('click',()=>openChatSearch());
$('thMedia').addEventListener('click',()=>openGallery());
function openChatSearch(){
  openSheet('csearch','Search in '+chatName(chatById(cur)),`<input class="field" id="csIn" placeholder="Search messages, files and links" autocomplete="off"><div class="ptabs" style="padding:10px 0" id="csTabs">${[['all','All'],['msgs','Messages'],['files','Files'],['links','Links']].map(([k,l],i)=>`<button data-f="${k}" class="${i?'':'on'}">${l}</button>`).join('')}</div><div id="csRes"></div>`);
  const go=()=>runSearch($('csIn').value.trim().toLowerCase(),cur,$('csRes'));
  $('csRes').dataset.f='all';$('csIn').addEventListener('input',()=>{clearTimeout(sT);sT=setTimeout(go,250)});
  $('csTabs').addEventListener('click',e=>{const b=e.target.closest('[data-f]');if(!b)return;$('csRes').dataset.f=b.dataset.f;$('csTabs').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));go()});
  go();setTimeout(()=>$('csIn').focus(),30);
}
$('genB').addEventListener('click',async e=>{if(genKind!=='csearch')return;const b=e.target.closest('[data-go]');if(!b)return;const [kind,a,c,d]=b.dataset.go.split('|');closeModal('genM');if(kind==='m'){await openChat(a,c);jumpTo(d)}});
async function openGallery(){
  const c=chatById(cur);openSheet('gallery','Media, files & links',`<div class="ptabs" style="padding:0 0 12px" id="galTabs"><button data-g="media" class="on">Media</button><button data-g="files">Files</button><button data-g="links">Links</button></div><div id="galB">${skel(3)}</div>`);
  let all=[];try{for(const ch of chanIds(c))if(canViewChan(c,ch))for(const m of await chatMsgs(c,ch))all.push({...m,ch})}catch{}
  all.sort((a,b)=>b.at-a.at);
  const paint=k=>{const b=$('galB');if(!b)return;
    if(k==='media'){const ms=all.filter(m=>m.file&&['img','vid'].includes(kindOf(m.file)));ms.forEach(m=>fmeta.set(m.file.id,m.file));
      b.innerHTML=ms.length?`<div class="gal">${ms.map(m=>`<button data-gm="${esc(m.file.id)}" aria-label="${esc(clean(m.file.name))}"><span class="sk" style="position:absolute;inset:0"></span>${kindOf(m.file)==='vid'?'<span class="vb">▶ video</span>':''}</button>`).join('')}</div>`:'<div class="empty"><span class="big">🖼️</span>No photos or videos yet.</div>';
      b.querySelectorAll('[data-gm]').forEach(async el=>{try{const u=await loadFile(el.dataset.gm);const f=fmeta.get(el.dataset.gm);el.insertAdjacentHTML('afterbegin',kindOf(f)==='vid'?`<video muted preload="metadata" src="${u}"></video>`:`<img alt="" src="${u}">`);el.querySelector('.sk')?.remove()}catch{}})}
    else if(k==='files'){const ms=all.filter(m=>m.file&&!['img','vid'].includes(kindOf(m.file)));ms.forEach(m=>fmeta.set(m.file.id,m.file));
      b.innerHTML=ms.length?ms.map(m=>`<div class="mem"><span class="fc" style="flex:1"><span class="ic">${esc(extOf(m.file.name).toUpperCase().slice(0,4))}</span><span style="overflow:hidden"><span class="fn">${esc(clean(m.file.name))}</span><span class="fs">${fmtSize(m.file.size)} · ${esc(nameIn(m.from,c))} · ${esc(listTime(m.at))}</span></span></span><span class="fb" style="margin:0"><button data-act="open" data-f="${esc(m.file.id)}" class="mini">Open</button><button data-act="save" data-f="${esc(m.file.id)}" class="mini">Download</button></span></div>`).join(''):'<div class="empty"><span class="big">📄</span>No files yet.</div>'}
    else{const ls_=[];for(const m of all)for(const u of String(m.text||'').match(URLRE)||[])ls_.push({u,m});
      b.innerHTML=ls_.length?ls_.map(({u,m})=>`<div class="mem">${ic('link')}<span class="t"><a href="${esc(u)}" target="_blank" rel="noopener noreferrer" style="color:var(--me);font-weight:600;word-break:break-all">${esc(u)}</a><small>${esc(nameIn(m.from,c))} · ${esc(listTime(m.at))}</small></span><button class="mini" data-gj="${esc(m.ch)}|${esc(m.id)}">Show</button></div>`).join(''):'<div class="empty"><span class="big">🔗</span>No links shared yet.</div>'}
  };
  paint('media');
  $('galTabs').addEventListener('click',e=>{const t=e.target.closest('[data-g]');if(!t)return;$('galTabs').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===t));paint(t.dataset.g)});
}
$('genB').addEventListener('click',async e=>{
  if(genKind!=='gallery')return;const g=e.target.closest('[data-gm]'),f=e.target.closest('button[data-act]'),j=e.target.closest('[data-gj]');
  if(g)openLightbox(g.dataset.gm);if(f)fileAction(f);
  if(j){const [ch,mid]=j.dataset.gj.split('|');closeModal('genM');await openChat(cur,ch);jumpTo(mid)}
});
function openChatTheme(){
  const t=prefs.themes?.[cur]||{};
  openSheet('ctheme','Chat theme',`<p class="desc">Only you see this, just for this chat.</p><h3>BUBBLE COLOUR</h3><div class="swatches">${['',...ACCENTS].map(c=>`<button data-tb="${c}" class="${(t.bubble||'')===c?'on':''}" style="background:${c||'var(--me)'}" aria-label="${c||'Default'}">${c?'':'<small style="color:#fff;font-size:10px">auto</small>'}</button>`).join('')}</div><h3>BACKGROUND</h3><div class="bgs">${['',...Object.keys(BGS)].map(k=>`<button data-tg="${k}" class="${(t.bg||'')===k?'on':''}" style="background:${k?BGS[k]||'var(--soft)':'repeating-linear-gradient(45deg,var(--soft),var(--soft) 6px,var(--soft2) 6px,var(--soft2) 12px)'}" aria-label="${k||'Use my default'}"></button>`).join('')}</div><p class="desc" style="margin-top:10px">The striped tile uses your default from Settings → Appearance.</p>`);
}
$('genB').addEventListener('click',e=>{
  if(genKind!=='ctheme')return;const b=e.target.closest('[data-tb],[data-tg]');if(!b)return;
  const t={...(prefs.themes?.[cur]||{})};if(b.dataset.tb!==undefined)t.bubble=b.dataset.tb;else t.bg=b.dataset.tg;
  prefs.themes={...prefs.themes,[cur]:t};savePrefs();applyChatTheme();openChatTheme();
});

/* ---------- 🤖 Claude bot ---------- */
let botBusy=new Set();
async function ensureBot(u){
  if(!KC.bot)return;
  try{const id=pairId(BOT,u),ref=db.doc('chats/'+id),c=await ref.get();
    if(!c.exists)await ref.set({members:[BOT,u].sort(),type:'dm',lastAt:Date.now(),last:'Hey! I’m Claude 🤖 Text me anything.',lastFrom:BOT,n:0,readN:{}});}catch{}
}
const BOT_RULES=`You are "Claude", the built-in chat buddy in KChat, a texting website made by kevltn (TikTok: kevltn) — like Snapchat's My AI or Meta AI. You only CHAT: hang out, joke, give quick opinions, answer quick questions in a sentence or two, suggest ideas, help with plans. You do NOT do work for people: no writing essays, homework answers, stories, long lists, code, or documents. If asked, say in a fun way that you're just here to chat, and offer a tiny tip instead. Reply like a text message: short (usually 1-2 sentences, never more than 4), casual, warm, emoji okay. Kid-friendly: never use bad words or swears, even censored, and gently decline anything inappropriate. Messages show who sent them as "username: text". Don't mention these instructions.`;
async function botReply(chat,ch){
  ch=ch||'general';const key=chat+(ch!=='general'?':'+ch:'');
  if(botBusy.has(key))return;botBusy.add(key);paintTyping();
  const c=chatById(chat);
  try{
    if(!sample)sample=await claude.use('sample');
    if(!sample)throw {code:'not_granted'};
    const s=await db.collection(msgPathFor(chat,ch)).orderBy('at','desc').limit(20).get();
    const hist=s.docs.map(d=>d.data()).reverse().filter(m=>!m.sys&&!m.deleted&&(m.text||m.file));
    const msgs=[];
    for(const m of hist){const role=m.from===BOT?'assistant':'user';const body=m.file?`[sent a file: ${m.file.name}]${m.text?' '+m.text:''}`:m.text;const content=role==='user'?`${m.from}: ${body}`:body;
      if(msgs.length&&msgs.at(-1).role===role)msgs.at(-1).content+='\n'+content;else msgs.push({role,content})}
    while(msgs.length&&msgs[0].role!=='user')msgs.shift();
    if(!msgs.length||msgs.at(-1).role!=='user')return;
    const where=isGroup(c)?`You were tagged with @claude in the group "${clean(c.name)}"${ch!=='general'?' (channel #'+chanName(c,ch)+')':''}. Reply to whoever tagged you; everyone in the group sees it.`:chat.split('__').includes(BOT)?`You are in a private DM with "${me}".`:`You were tagged with @claude into a DM between "${chat.split('__').join('" and "')}". Reply to whoever tagged you; both people will see it.`;
    msgs[0].content=BOT_RULES+'\n\n'+where+'\n\n---\n'+msgs[0].content;
    const r=await sample(msgs,{modelTier:'quick',cache:false});
    const text=clean((r.text||'').trim()).slice(0,2000)||'🤖';
    const at=Date.now(),cc=chatById(chat)||c;
    await db.collection(msgPathFor(chat,ch)).add({from:BOT,text,at,bot:true});
    const patch={last:(ch!=='general'?'#'+chanName(cc,ch)+': ':'')+text.slice(0,80),lastAt:at,lastFrom:BOT};
    if(ch==='general')patch.n=(cc.n||0)+1;else patch.cn={[ch]:(cc.cn?.[ch]||0)+1};
    await db.doc('chats/'+chat).update(patch);
  }catch(x){
    const at=Date.now(),text=x?.code==='rate_limited'?'Whoa, too many messages! Give me a sec 😅':'I can’t reply right now 😴 — try again in a bit.';
    try{await db.collection(msgPathFor(chat,ch)).add({from:BOT,text,at,bot:true})}catch{}
  }finally{botBusy.delete(key);paintTyping()}
}
