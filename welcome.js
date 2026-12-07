/* KChat welcome screen: shows for a few seconds after you log in, then fades into the app.
   made by kevltn · TikTok: kevltn */
'use strict';
(function(){
  // login clock: hour, minute, second + date
  const clk = () => { const t = document.getElementById('lgTime'), d = document.getElementById('lgDate'); if (!t) return; const n = new Date();
    t.textContent = n.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
    d.textContent = n.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }); };
  clk(); setInterval(clk, 1000);

  const css = `
  #wel{position:fixed;inset:0;z-index:60;display:grid;place-items:center;padding:16px;background:radial-gradient(circle at 30% 20%,#1b2350,#05070f 70%);transition:opacity .45s ease}
  #wel.out{opacity:0;pointer-events:none}
  #wel .win{width:min(640px,100%);font-size:.93rem;max-height:100%;overflow:auto;background:#0d0f17ee;border:1px solid #2a2d3d;border-radius:18px;box-shadow:0 30px 80px #000a;color:#f2f3f8;animation:welIn .5s cubic-bezier(.2,.9,.3,1.2)}
  @keyframes welIn{from{transform:scale(.92) translateY(14px);opacity:0}}
  #wel .bar{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid #22252f}
  #wel .bar svg{width:30px;height:30px}
  #wel .bar b{font-size:1.05rem}
  #wel .bar small{color:#8a8fa3}
  #wel .body{display:flex}
  #wel .side{display:flex;flex-direction:column;gap:14px;padding:14px 10px;border-right:1px solid #22252f;color:#9aa0b5}
  #wel .side span{display:grid;place-items:center;width:38px;height:38px;border-radius:10px;font-size:18px}
  #wel .side span.on{background:#1d2030;color:#fff}
  #wel .main{flex:1;min-width:0;padding:14px;display:grid;gap:12px}
  #wel .top{display:flex;gap:12px;align-items:stretch}
  #wel .pic{flex:none;width:92px;height:92px;border-radius:14px;background:#1a1d29;display:grid;place-items:center;overflow:hidden}
  #wel .pic .av{width:76px!important;height:76px!important;font-size:30px!important}
  #wel .hello{flex:1;min-width:0;border:1px solid #2a2d3d;border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;justify-content:center;background:#111420}
  #wel .hello b{font-size:1.25rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #wel .hello span{color:#9aa0b5;font-size:.92rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #wel .grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  #wel .card{border-radius:14px;padding:14px;border:1px solid #23263a;background:#07080d;position:relative;overflow:hidden}
  #wel .card h4{margin:0;font-size:1.02rem}
  #wel .card p{margin:2px 0 10px;color:#9aa0b5;font-size:.78rem}
  #wel .ses{background:radial-gradient(circle at 0 100%,#0f5d44 0,#07080d 60%)}
  #wel .fr{background:radial-gradient(circle at 0 100%,#6b5a10 0,#07080d 60%)}
  #wel .wb{background:linear-gradient(110deg,#b3262e,#3a0d12 55%,#07080d);display:flex;flex-direction:column;justify-content:center}
  #wel .wb p{color:#ffd9dc;margin:4px 0 0;font-size:.88rem}
  #wel .tt{background:linear-gradient(110deg,#4b3cf0,#3a1d7a 50%,#07080d);display:flex;flex-direction:column;justify-content:center;text-decoration:none;color:#fff}
  #wel .tt h4{font-size:1.35rem}
  #wel .tt p{color:#d9d5ff;margin:2px 0 0;font-size:.9rem}
  #wel .tiles{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  #wel .tile{background:#1a1d27cc;border:1px solid #2a2d3d;border-radius:10px;padding:9px 11px;min-width:0}
  #wel .tile b{display:block;font-size:.85rem}
  #wel .tile small{color:#9aa0b5;font-size:.72rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}
  #wel .go2{position:sticky;bottom:8px;z-index:3;width:100%;min-height:48px;border:0;border-radius:12px;background:linear-gradient(90deg,#22a06b,#2f5bff,#7c3aed);color:#fff;font:inherit;font-size:1.05rem;font-weight:800;cursor:pointer;box-shadow:0 0 18px #2f5bff66;transition:transform .15s,filter .15s}
  #wel .go2:hover{filter:brightness(1.15);transform:translateY(-1px)}
  #wel .go2:active{transform:scale(.97)}
  #wel .go2:focus-visible{outline:3px solid #fff;outline-offset:2px}
  #wel .side{padding:14px 12px;border-right:0;justify-content:center}
  #wel .side i{display:block;width:3px;border-radius:3px;flex:1;min-height:200px;background:linear-gradient(#22c55e,#2f5bff,#a855f7);box-shadow:0 0 10px #2f5bffcc,0 0 22px #a855f788;animation:wglow 2.4s ease-in-out infinite alternate}
  @keyframes wglow{from{opacity:.55}to{opacity:1;filter:brightness(1.35)}}
  #wel .clk{margin-left:auto;text-align:right;line-height:1.15}
  #wel .clk b{display:block;font-variant-numeric:tabular-nums}
  #wel .clk small{color:#8a8fa3;font-size:.72rem;white-space:nowrap}
  #wel .load{height:4px;background:#1d2030;border-radius:4px;overflow:hidden}
  #wel .load i{display:block;height:100%;width:0;background:linear-gradient(90deg,#4b3cf0,#2f5bff,#22c55e);border-radius:4px}
  #wel .lt{display:flex;justify-content:space-between;color:#8a8fa3;font-size:.78rem;margin-top:-4px}
  @media(max-width:600px){#wel{padding:10px}#wel .main{gap:9px;padding:10px}#wel .card{padding:11px}#wel .card p{margin-bottom:7px}#wel .tile{padding:6px 9px}#wel .hello{padding:10px 12px}#wel .hello b{font-size:1.05rem}#wel .tt h4{font-size:1.1rem}#wel .bar{padding:9px 12px}#wel .url{display:none}#wel .side{padding:12px 0 12px 10px}#wel .grid{grid-template-columns:1fr}#wel .pic{width:72px;height:72px}#wel .pic .av{width:58px!important;height:58px!important}}
  @media(prefers-reduced-motion:reduce){#wel .win{animation:none}#wel{transition:none}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const logo = '<svg viewBox="0 0 52 52" aria-hidden="true"><rect x="2" y="6" width="38" height="30" rx="12" fill="#2f5bff"/><path d="M12 36l-4 10 14-10z" fill="#2f5bff"/><rect x="18" y="16" width="32" height="26" rx="11" fill="#ff5a4e"/><path d="M40 42l4 8-12-8z" fill="#ff5a4e"/></svg>';
  const tile = (id, t) => `<div class="tile"><b>${t}</b><small id="${id}">…</small></div>`;
  const greet = () => { const h = new Date().getHours(); return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

  let tick = null;
  function show(u){
    document.getElementById('wel')?.remove();
    const w = document.createElement('div'); w.id = 'wel'; w.setAttribute('role','status');
    w.innerHTML = `<div class="win">
      <div class="bar">${logo}<b>KChat</b><small class="url">kevinkorexs.github.io/kchat</small><span class="clk"><b id="wClk"></b><small id="wDate"></small></span></div>
      <div class="body">
        <div class="side" aria-hidden="true"><i></i></div>
        <div class="main">
          <div class="top"><div class="pic" id="welPic"></div>
            <div class="hello"><b id="welHi"></b><span id="welSub"></span></div></div>
          <div class="grid">
            <div class="card ses"><h4>Session</h4><p>Info about KChat right now</p>
              <div class="tiles">${tile('wOn','Online now')}${tile('wAll','Members')}${tile('wPing','Ping')}${tile('wTime','Your chats')}</div></div>
            <div style="display:grid;gap:12px">
              <div class="card wb"><h4 id="welBig">Welcome back!</h4><p id="welMsg">Getting your chats ready…</p></div>
              <div class="card fr"><h4>Friends</h4><p>See what your friends are up to</p>
                <div class="tiles">${tile('fOn','Online')}${tile('fOff','Offline')}${tile('fReq','Requests')}${tile('fAll','All')}</div></div>
            </div>
          </div>
          <a class="card tt" href="https://www.tiktok.com/@kevltn" target="_blank" rel="noopener"><h4>TikTok: kevltn</h4><p>made by kevltn · tap to follow</p></a>
          <button type="button" class="go2" id="welGo">Let’s go! 🚀</button>
        </div>
      </div></div>`;
    document.body.appendChild(w);
    const $w = id => document.getElementById(id);
    // picture and name come in after your profile loads, so keep refreshing them
    let lastPic = '';
    const paintMe = () => {
      const h = avHTML(u, 'lg'); if (h !== lastPic) { lastPic = h; $w('welPic').innerHTML = h; }
      const name = disp(u);
      $w('welHi').textContent = greet() + ', ' + name + '!';
      $w('welBig').textContent = 'Welcome back, ' + name + '!';
    };
    paintMe();
    $w('welSub').textContent = '@' + u + ' · KChat Messenger';

    // ping: how long one read from the server takes
    const t0 = performance.now();
    db.doc('accounts/' + u).get().then(() => { const el = $w('wPing'); if (el) el.textContent = Math.round(performance.now() - t0) + 'ms'; }).catch(() => { const el = $w('wPing'); if (el) el.textContent = '—'; });

    const start = Date.now();
    const fill = () => {
      if (!document.getElementById('wel')) return;
      paintMe();
      const set = (id, v) => { const el = $w(id); if (el) el.textContent = v; };
      const others = [...profiles.keys()].filter(x => x !== u && !profiles.get(x)?.banned);
      const on = others.filter(x => statusOf(x) !== 'off').length;
      set('wOn', on + (on === 1 ? ' person' : ' people'));
      set('wAll', others.length + 1 + ' accounts');
      set('wTime', chats.length + (chats.length === 1 ? ' chat' : ' chats'));
      const nw = new Date(); set('wClk', nw.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' }));
      set('wDate', nw.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }));
      const fr = [...links].filter(([, l]) => l.state === 'friends').map(([x]) => x);
      const fon = fr.filter(x => statusOf(x) !== 'off').length;
      const fs = n => n + (n === 1 ? ' friend' : ' friends');
      set('fOn', fs(fon)); set('fOff', fs(fr.length - fon));
      set('fReq', [...links.values()].filter(l => l.state === 'pending' && l.to === u).length + ' waiting');
      set('fAll', fs(fr.length));
      const unread = chats.filter(c => chatUnread(c)).length;
      set('welMsg', unread ? `You have ${unread} chat${unread === 1 ? '' : 's'} with new messages 💬` : 'No new messages. Say hi to someone 👋');
    };
    fill(); clearInterval(tick); tick = setInterval(fill, 300);
    const go = () => { clearInterval(tick); w.classList.add('out'); setTimeout(() => w.remove(), 500); };
    $w('welGo').addEventListener('click', go);
    setTimeout(() => $w('welGo')?.focus(), 400);
  }

  const _start = start;
  start = function(u){ _start(u); try { if (!document.getElementById('app').classList.contains('hide')) show(u); } catch (e) {} };
})();
