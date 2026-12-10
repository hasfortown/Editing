/* Cutroom — live session extras: people dock, chat & reactions, live cursors on the player, follow mode,
   and collaborators' selections outlined on the player. */
(function (C) {
  const K = C.collab; const L = (C.collabLive = { follow: null, unread: 0, log: [] });
  let dock = null, chat = null, curLayer = null, selLayer = null, scratch = null;
  const on = () => K.mode !== 'off';
  const meName = () => { try { return localStorage.getItem('cutroom.name') || 'You'; } catch (_) { return 'You'; } };
  const initial = (n) => (String(n || '?').trim()[0] || '?').toUpperCase();

  // ---------- dock: people + chat button ----------
  function renderDock() {
    if (!dock) return;
    dock.classList.toggle('on', on() && C.mode === 'video');
    dock.classList.toggle('reconnecting', !!K.reconnecting); dock.querySelector('.cl-live').lastChild.textContent = K.reconnecting ? 'Reconnecting…' : 'Live';
    const sy = dock.querySelector('.cl-sync'), guest = K.mode === 'guest' && !K.reconnecting, st = K.sync ? K.sync.state : 'ok';
    sy.style.display = guest ? '' : 'none'; sy.className = 'cl-sync ' + st; sy.textContent = st === 'ok' ? '✓ In sync' : 'Syncing…'; sy.title = guest && K.healthText ? K.healthText() : ''; sy.onmouseenter = () => { if (K.healthText) sy.title = K.healthText(); };
    if (!on()) { L.follow = null; chat.classList.remove('open'); return; }
    const ps = K.peers();
    dock.querySelector('.cl-people').innerHTML = ps.map((p) => `<button class="cl-av ${L.follow === p.id ? 'following' : ''}" data-id="${p.id}" style="--c:${p.color}" title="${C.esc(p.name)}${p.mode && p.mode !== 'video' ? ' — in ' + C.esc(K.where(p.mode)) : ''} · click to follow">${C.esc(initial(p.name))}${p.mode && p.mode !== 'video' ? '<i>•</i>' : ''}</button>`).join('') || '<span class="cl-wait">Waiting for people…</span>';
    dock.querySelector('.cl-badge').textContent = L.unread || ''; dock.querySelector('.cl-badge').style.display = L.unread ? '' : 'none';
    dock.querySelectorAll('.cl-av').forEach((b) => (b.onclick = () => L.setFollow(L.follow === b.dataset.id ? null : b.dataset.id)));
    const fb = C.$('#clFollow'); const fp = L.follow && ps.find((p) => p.id === L.follow);
    fb.style.display = fp ? '' : 'none'; if (fp) { fb.innerHTML = `<span style="background:${fp.color}"></span>Following ${C.esc(fp.name)} — click or press Esc to stop`; }
  }
  L.setFollow = (id) => {
    L.follow = id; renderDock();
    const p = id && K.peers().find((x) => x.id === id);
    if (p) { if (p.playhead != null) C.engine.seek(p.playhead); if (p.selection && p.selection.length) C.select(p.selection.filter((x) => C.getClip(x))); C.toast(`Following ${p.name}'s playhead`, 'info', 1500); }
  };

  // ---------- chat ----------
  function addMsg(m, mine) {
    L.log.push(m); if (L.log.length > 200) L.log.shift();
    const list = chat.querySelector('.cl-msgs'); const t = new Date(m.at || Date.now());
    const big = /^\p{Extended_Pictographic}{1,3}$/u.test(m.text.trim());
    list.appendChild(C.h(`<div class="cl-msg ${mine ? 'mine' : ''}"><b style="color:${m.color || '#fff'}">${C.esc(mine ? 'You' : m.name)}</b><span class="cl-t">${t.getHours()}:${String(t.getMinutes()).padStart(2, '0')}</span><div class="${big ? 'big' : ''}">${C.esc(m.text)}</div></div>`));
    list.scrollTop = list.scrollHeight;
    if (!mine && !chat.classList.contains('open')) { L.unread++; renderDock(); C.toast(`💬 ${m.name}: ${m.text.slice(0, 60)}`, 'info', 2600); }
  }
  L.say = (text) => { text = String(text || '').trim(); if (!text || !on()) return; K.send({ t: 'chat', text }); addMsg({ name: meName(), color: 'var(--accent)', text, at: Date.now() }, true); };
  L.react = (emoji) => { if (!on()) return; K.send({ t: 'react', e: emoji, playhead: C.UI.playhead }); burst(emoji, 'var(--accent)', 'You'); };
  function burst(e, color, name) {
    const wrap = C.$('#canvasWrap'); const el = C.h(`<div class="cl-burst"><span>${C.esc(e)}</span><small style="background:${color}">${C.esc(name)}</small></div>`);
    el.style.left = 15 + Math.random() * 70 + '%'; wrap.appendChild(el); setTimeout(() => el.remove(), 2200);
  }
  L.toggleChat = (open = !chat.classList.contains('open')) => { chat.classList.toggle('open', open); if (open) { L.unread = 0; renderDock(); setTimeout(() => chat.querySelector('input').focus(), 30); } };

  // ---------- live cursors on the player ----------
  const peerCur = new Map();
  const sendCur = C.throttle((x, y, inside) => { if (on()) K.send({ t: 'cur', x: +x.toFixed(4), y: +y.toFixed(4), in: inside, mode: C.mode }); }, 50);
  function renderCursors() {
    if (!curLayer) return; const now = Date.now(); let html = '';
    for (const [id, c] of peerCur) {
      if (!c.in || c.mode !== C.mode || now - c.at > 6000 || C.mode !== 'video') continue;
      html += `<div class="cl-cur" style="left:${c.x * 100}%;top:${c.y * 100}%;--c:${c.color};opacity:${now - c.at > 4000 ? 0.35 : 1}"><svg viewBox="0 0 16 16"><path d="M1 1l5.5 13 2-5.5L14 6.5z"/></svg><span>${C.esc(c.name)}</span></div>`;
    }
    curLayer.innerHTML = html;
  }
  // collaborators' selected clips, outlined in their colour
  function renderPeerSel() {
    if (!selLayer) return; if (!on() || C.mode !== 'video') { selLayer.innerHTML = ''; return; }
    const W = C.project.settings.width, H = C.project.settings.height, k = C.$('#canvasWrap').clientWidth / W; let html = '';
    for (const p of K.peers()) for (const id of p.selection || []) {
      const c = C.getClip(id); if (!c || c.kind === 'audio' || c.kind === 'effect' || C.UI.playhead < c.start || C.UI.playhead >= C.clipEnd(c) || C.selection.has(id)) continue;
      const b = C.visBox(scratch, C.evalClip(c, C.UI.playhead - c.start), W, H);
      html += `<div class="cl-psel" style="--c:${p.color};left:${(b.cx - b.w / 2) * k}px;top:${(b.cy - b.h / 2) * k}px;width:${b.w * k}px;height:${b.h * k}px;transform:rotate(${b.rot}deg)"><span>${C.esc(p.name)}</span></div>`;
    }
    selLayer.innerHTML = html;
  }

  L.init = () => {
    scratch = document.createElement('canvas').getContext('2d');
    const stage = C.$('#stage'), wrap = C.$('#canvasWrap');
    dock = C.h(`<div class="cl-dock"><div class="cl-live"><i></i>Live</div><span class="cl-sync" style="display:none"></span><div class="cl-people"></div>
      <div class="cl-reacts">${['👍', '🔥', '😂', '❤️', '👀', '❓'].map((e) => `<button data-e="${e}" title="Send ${e}">${e}</button>`).join('')}</div>
      <button class="cl-chatbtn" title="Chat (Enter)">💬<span>Chat</span><b class="cl-badge"></b></button></div>`);
    chat = C.h(`<div class="cl-chat"><div class="cl-head"><b>Session chat</b><button class="icon-btn" data-x>${C.icon('x')}</button></div><div class="cl-msgs"><div class="hint" style="padding:8px">Messages go to everyone in the session.</div></div><form class="cl-form"><input maxlength="500" placeholder="Message everyone…" spellcheck="true"><button class="btn primary small">Send</button></form></div>`);
    const fol = C.h('<div class="cl-follow" id="clFollow" style="display:none"></div>');
    stage.append(dock, chat, fol);
    curLayer = C.h('<div class="cl-curs"></div>'); selLayer = C.h('<div class="cl-psels"></div>'); wrap.append(selLayer, curLayer);
    dock.querySelector('.cl-chatbtn').onclick = () => L.toggleChat();
    dock.querySelectorAll('[data-e]').forEach((b) => (b.onclick = () => L.react(b.dataset.e)));
    chat.querySelector('[data-x]').onclick = () => L.toggleChat(false);
    chat.querySelector('form').onsubmit = (e) => { e.preventDefault(); const i = chat.querySelector('input'); L.say(i.value); i.value = ''; };
    chat.querySelector('input').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') L.toggleChat(false); });
    fol.onclick = () => L.setFollow(null);
    // stop following as soon as you take the wheel
    const stop = () => { if (L.follow) L.setFollow(null); };
    C.$('#tlScroll').addEventListener('pointerdown', stop, true);
    addEventListener('keydown', (e) => {
      if (!on() || C.isTyping() || C.modalOpen()) return;
      if (e.key === 'Escape' && L.follow) { stop(); return; }
      if (e.key === 'Enter' && !e.ctrlKey && !e.altKey && C.mode === 'video' && !(C.crop && C.crop.activeOn(C.primary()))) { e.preventDefault(); L.toggleChat(true); }
    });
    wrap.addEventListener('pointermove', (e) => { const r = wrap.getBoundingClientRect(); sendCur((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, true); });
    wrap.addEventListener('pointerleave', () => sendCur(0, 0, false));
    K.onMessage((m) => {
      if (m.t === 'chat') addMsg(m, false);
      else if (m.t === 'react') burst(m.e, m.color, m.name);
      else if (m.t === 'cur') { peerCur.set(m.from, { x: m.x, y: m.y, in: m.in, mode: m.mode, name: m.name, color: m.color, at: Date.now() }); renderCursors(); }
      else if (m.t === 'left') { peerCur.delete(m.id); if (L.follow === m.id) L.setFollow(null); renderCursors(); }
    });
    let lastPh = new Map();
    C.on('peers', () => {
      renderDock(); renderPeerSel();
      const p = L.follow && K.peers().find((x) => x.id === L.follow);
      if (L.follow && !p) { L.setFollow(null); return; }
      if (p && p.playhead != null && lastPh.get(p.id) !== p.playhead) { lastPh.set(p.id, p.playhead); if (!C.UI.playing) C.engine.seek(p.playhead); }
      if (p && p.selection) { const want = p.selection.filter((x) => C.getClip(x)); if (want.join() !== [...C.selection].join()) C.select(want); }
    });
    C.on('collab', () => { if (!on()) { peerCur.clear(); renderCursors(); L.unread = 0; } renderDock(); renderPeerSel(); });
    C.on('drawn', renderPeerSel); C.on('change', renderPeerSel); C.on('select', renderPeerSel); C.on('modeChanged', renderDock);
    setInterval(renderCursors, 1000);
    renderDock();
  };
})(window.C);
