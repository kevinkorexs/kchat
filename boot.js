/* KChat boot (GitHub + Firebase version). made by kevltn · TikTok: kevltn */
'use strict';
paintIcons();
function loadScript(src){return new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=no;document.head.appendChild(s)})}
/* GSAP drives the scroll fade-ins (see fx in panel.js); without it, a CSS fade is used */
loadScript('https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js').catch(()=>{});
(async()=>{
  const t=setTimeout(()=>{if(!db)$('lerr').textContent='Can’t reach Firebase. Check config.js and your internet connection.'},10000);
  if(!window.KC)await new Promise(r=>window.addEventListener('kc-ready',r,{once:true}));
  try{db=await claude.use('db');dl=await claude.use('downloads');room=await claude.use('room');
    room.onPeers(c=>readPeers(c.peers));room.onConnection(ok=>{if(ok)pushPresence()})}catch{}
  clearTimeout(t);
  if(!db){$('lerr').textContent='Couldn’t start. Check config.js.';return}
  const u=await KC.firstUser;
  if(u){try{const s=await db.doc('accounts/'+u).get();if(s.exists&&!s.data().banned){start(u);return}}catch{}await KC.signOut()}
})();
