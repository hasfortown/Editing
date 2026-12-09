/* Cutroom — make the home screen yours: greeting, background (animated, calm, colour or your own picture), which
   sections show and in what order, compact layout, pinned projects — plus a Friends & sessions section for hosting
   and joining friends' studios with live online status. */
(function (C) {
  const N = window.native, Hm = C.home, K = C.collab, UI = C.collabUI;
  const HC = (C.homeCustom = {});
  const esc = C.esc;
  const LS = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } };
  const SS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  const SECTIONS = [['hero', 'Logo & greeting'], ['stats', 'What Cutroom can do'], ['editors', 'Editors (video, photo, animate)'], ['tip', 'Tip of the day'], ['start', 'New project & quick actions'], ['friends', 'Friends & sessions'], ['recent', 'Your previous files']];
  const DEF = { name: '', bg: 'aurora', bgColor: '#101521', bgImage: '', dim: 0.45, compact: false, order: SECTIONS.map((s) => s[0]), hidden: [], recentView: 'grid' };
  HC.prefs = () => { const p = Object.assign({}, DEF, LS('cutroom.home', {})); p.order = [...p.order.filter((k) => SECTIONS.some((s) => s[0] === k)), ...SECTIONS.map((s) => s[0]).filter((k) => !p.order.includes(k))]; return p; };
  const save = (p) => { SS('cutroom.home', p); apply(); };
  Hm.bgMode = () => HC.prefs().bg;
  Hm.pins = () => LS('cutroom.pins', []);
  Hm.togglePin = (path) => { const p = Hm.pins(); SS('cutroom.pins', p.includes(path) ? p.filter((x) => x !== path) : [path, ...p].slice(0, 12)); };

  let el, inner, friendsEl, lastBg = null, idleT;
  const greet = (name) => { const h = new Date().getHours(); const g = h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; return name ? `${g}, ${esc(name)} 👋` : ''; };

  function apply() {
    if (!el) return; const p = HC.prefs();
    // sections: order & visibility
    const map = { hero: '.home-hero', stats: '.home-stats', editors: '.home-editors', tip: '.home-tip', start: '.home-grid', friends: '.home-friends', recent: '.home-recent' };
    for (const k of p.order) { const n = inner.querySelector(map[k]); if (n) { inner.appendChild(n); n.style.display = p.hidden.includes(k) ? 'none' : ''; } }
    el.classList.toggle('home-compact', !!p.compact);
    // greeting
    const name = p.name || (() => { try { return localStorage.getItem('cutroom.name') || ''; } catch (_) { return ''; } })();
    let g = el.querySelector('.home-greet'); if (!g) { g = C.h('<div class="home-greet"></div>'); el.querySelector('.home-hero').insertBefore(g, el.querySelector('.home-tag')); }
    g.innerHTML = greet(name); g.style.display = name ? '' : 'none';
    // background
    el.dataset.bg = p.bg;
    el.style.setProperty('--home-solid', p.bgColor);
    el.style.setProperty('--home-dim', String(p.dim));
    el.style.setProperty('--home-img', p.bg === 'image' && p.bgImage ? `url("${N.mediaUrl(p.bgImage)}")` : 'none');
    // still backgrounds: let the intro play, then rest the hero's looping animations
    clearTimeout(idleT); el.classList.remove('home-idle'); if (p.bg !== 'aurora') idleT = setTimeout(() => el.classList.contains('show') && el.classList.add('home-idle'), 2600);
    const rg = el.querySelector('#homeRecent'); if (rg) rg.classList.toggle('as-list', p.recentView === 'list');
    if (p.bg !== lastBg) { lastBg = p.bg; if (el.classList.contains('show') && Hm.restartBg) Hm.restartBg(); }
  }
  HC.apply = apply;

  // ---------- the Customise drawer ----------
  HC.open = () => {
    let d = el.querySelector('.home-custom'); if (d) { d.remove(); return; }
    const p = HC.prefs();
    d = C.h(`<aside class="home-custom"><div class="hcu-head"><b>✎ Customise home</b><button class="icon-btn" data-x>${C.icon('x')}</button></div>
      <div class="hcu-body">
        <label class="hcu-l">Your name (for the greeting)</label><input class="text-input" id="hcuName" maxlength="24" placeholder="e.g. Alex" value="${esc(p.name)}">
        <label class="hcu-l">Background</label>
        <div class="hcu-bgs">${[['aurora', 'Animated'], ['calm', 'Calm'], ['solid', 'Colour'], ['image', 'My picture'], ['off', 'Plain']].map(([k, l]) => `<button data-bg="${k}" class="${p.bg === k ? 'on' : ''}"><i class="bgp bgp-${k}"></i>${l}</button>`).join('')}</div>
        <div class="hcu-row" data-show="solid"><label>Colour</label><input type="color" id="hcuColor" value="${p.bgColor}"></div>
        <div class="hcu-row" data-show="image"><button class="btn small" id="hcuPick">${C.icon('photo')}<span>${p.bgImage ? 'Change picture' : 'Choose a picture…'}</span></button></div>
        <div class="hcu-row" data-show="image solid"><label>Darken</label><input type="range" id="hcuDim" min="0" max="0.85" step="0.05" value="${p.dim}"></div>
        <label class="hcu-l">Sections — drag ⠿ to reorder, tick to show</label>
        <div class="hcu-secs">${p.order.map((k) => `<div class="hcu-sec" draggable="true" data-k="${k}"><span class="hcu-grip">⠿</span><label class="ph-chk"><input type="checkbox" ${p.hidden.includes(k) ? '' : 'checked'}> ${esc(SECTIONS.find((s) => s[0] === k)[1])}</label><span class="hcu-mv"><button data-mv="-1">▲</button><button data-mv="1">▼</button></span></div>`).join('')}</div>
        <label class="ph-chk" style="margin-top:12px"><input type="checkbox" id="hcuCompact" ${p.compact ? 'checked' : ''}> Compact layout (smaller header)</label>
        <label class="ph-chk"><input type="checkbox" id="hcuList" ${p.recentView === 'list' ? 'checked' : ''}> Show previous files as a list</label>
        <p class="hint" style="margin-top:10px">Tip: ★ on a previous file pins it to the top.</p>
        <button class="btn small" id="hcuReset" style="margin-top:6px">Reset to default</button>
      </div></aside>`);
    el.appendChild(d); C.fillIcons(d);
    const upd = (f) => { const q = HC.prefs(); f(q); save(q); showRows(); };
    const showRows = () => { const bg = HC.prefs().bg; d.querySelectorAll('[data-show]').forEach((r) => (r.style.display = r.dataset.show.split(' ').includes(bg) ? '' : 'none')); };
    d.querySelector('[data-x]').onclick = () => d.remove();
    const nm = d.querySelector('#hcuName'); nm.addEventListener('keydown', (e) => e.stopPropagation()); nm.oninput = () => upd((q) => { q.name = nm.value.trim(); });
    d.querySelectorAll('[data-bg]').forEach((b) => (b.onclick = async () => {
      if (b.dataset.bg === 'image' && !HC.prefs().bgImage) { const f = await pick(); if (!f) return; upd((q) => { q.bgImage = f; }); }
      d.querySelectorAll('[data-bg]').forEach((x) => x.classList.toggle('on', x === b)); upd((q) => { q.bg = b.dataset.bg; });
    }));
    const pick = () => N.fileOpenDialog({ title: 'Choose a background picture', exts: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'], extName: 'Pictures' });
    d.querySelector('#hcuPick').onclick = async () => { const f = await pick(); if (f) upd((q) => { q.bgImage = f; q.bg = 'image'; }); };
    d.querySelector('#hcuColor').oninput = (e) => upd((q) => { q.bgColor = e.target.value; });
    d.querySelector('#hcuDim').oninput = (e) => upd((q) => { q.dim = +e.target.value; });
    d.querySelector('#hcuCompact').onchange = (e) => upd((q) => { q.compact = e.target.checked; });
    d.querySelector('#hcuList').onchange = (e) => upd((q) => { q.recentView = e.target.checked ? 'list' : 'grid'; });
    d.querySelector('#hcuReset').onclick = () => { SS('cutroom.home', {}); d.remove(); apply(); HC.open(); };
    const list = d.querySelector('.hcu-secs');
    const readOrder = () => upd((q) => { q.order = [...list.querySelectorAll('.hcu-sec')].map((x) => x.dataset.k); q.hidden = [...list.querySelectorAll('.hcu-sec')].filter((x) => !x.querySelector('input').checked).map((x) => x.dataset.k); });
    list.querySelectorAll('.hcu-sec').forEach((row) => {
      row.querySelector('input').onchange = readOrder;
      row.querySelectorAll('[data-mv]').forEach((b) => (b.onclick = () => { const sib = +b.dataset.mv < 0 ? row.previousElementSibling : row.nextElementSibling; if (!sib) return; if (+b.dataset.mv < 0) list.insertBefore(row, sib); else list.insertBefore(sib, row); readOrder(); }));
      row.addEventListener('dragstart', (e) => { row.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; });
      row.addEventListener('dragend', () => { row.classList.remove('dragging'); readOrder(); });
      row.addEventListener('dragover', (e) => { e.preventDefault(); const drag = list.querySelector('.dragging'); if (!drag || drag === row) return; const r = row.getBoundingClientRect(); list.insertBefore(drag, e.clientY < r.top + r.height / 2 ? row : row.nextSibling); });
    });
    showRows();
  };

  // ---------- Friends & sessions ----------
  let status = {}, lanStatus = {}, checking = false, lastCheck = 0;
  function renderFriends() {
    if (!friendsEl) return;
    const code = K.studioCode(); const hosting = K.mode === 'host';
    const studios = K.studios(), servers = K.servers ? K.servers() : [];
    const dot = (s) => (s === undefined ? '<i class="hf-dot unk" title="Checking…"></i>' : s ? '<i class="hf-dot on" title="Online"></i>' : '<i class="hf-dot off" title="Offline"></i>');
    const rows = [
      ...studios.map((s) => { const st = status[K.net ? K.net.fmt(s.code) : s.code]; return `<div class="hf-row" data-code="${esc(s.code)}">${dot(st)}<div class="hf-main"><b>${esc(s.name || (s.host ? s.host + '’s studio' : 'Studio'))}</b><small>${st ? `Online · “${esc(st.session || 'Untitled')}” · ${st.peers} ${st.peers === 1 ? 'person' : 'people'}${st.approve ? ' · asks before letting in' : ''}` : st === null ? 'Offline — not hosting right now' : 'Checking…'}</small></div><button class="btn small ${st ? 'primary' : ''}" data-join>Join</button><button class="icon-btn" data-rename data-tip="Rename">✎</button><button class="icon-btn" data-del data-tip="Remove">${C.icon('x')}</button></div>`; }),
      ...servers.map((s) => { const st = lanStatus[`${s.address}:${s.port || 0}`]; return `<div class="hf-row" data-lan="${esc(s.address)}" data-port="${s.port || 0}">${dot(st)}<div class="hf-main"><b>${esc((s.host ? s.host + ' · ' : '') + (s.name || 'Session'))}</b><small>📶 Same Wi-Fi · ${esc(s.address)}${st ? ` · ${st.ms} ms` : st === null ? ' · offline' : ''}</small></div><button class="btn small ${st ? 'primary' : ''}" data-join>Join</button></div>`; }),
    ];
    friendsEl.innerHTML = `<h3>${C.icon('users')}Friends &amp; sessions${hosting ? '<span class="hf-live">● LIVE</span>' : ''}</h3>
      <div class="hf-grid">
        <div class="hf-host">
          <b>Your studio</b>
          <div class="hf-code" title="Friends save this once — it stays the same every time you host">${code ? esc(code) : '<span class="muted">Host once to get your studio code</span>'}</div>
          <div class="hf-acts"><button class="btn primary" data-host>${hosting ? 'Open session window' : '🎬 Host a session'}</button><button class="btn" data-invite ${code ? '' : 'disabled'}>📨 Copy invite</button></div>
          <label class="ph-chk"><input type="checkbox" data-approve ${K.approveOn() ? 'checked' : ''}> Ask me before someone joins</label>
        </div>
        <div class="hf-friends">
          <div class="hf-list">${rows.join('') || '<div class="hint">Studios you join show up here with a live online light — one click to rejoin.</div>'}</div>
          <div class="hf-add"><input class="text-input" placeholder="Add a friend's studio code" maxlength="40"><input class="text-input" placeholder="Name (optional)" maxlength="24" style="max-width:130px"><button class="btn">Add</button></div>
        </div>
      </div>`;
    C.fillIcons(friendsEl);
    friendsEl.querySelector('[data-host]').onclick = () => UI.hostNow();
    friendsEl.querySelector('[data-invite]').onclick = () => UI.copyInvite();
    friendsEl.querySelector('[data-approve]').onchange = (e) => K.setApprove(e.target.checked);
    friendsEl.querySelectorAll('.hf-row').forEach((r) => {
      r.querySelector('[data-join]').onclick = async () => { const ok = r.dataset.code ? await UI.joinWithCode(r.dataset.code) : await UI.joinAddress(r.dataset.lan, +r.dataset.port || 0); if (ok && Hm.visible()) Hm.hide(); };
      const del = r.querySelector('[data-del]'); if (del) del.onclick = () => K.removeStudio(r.dataset.code);
      const rn = r.querySelector('[data-rename]'); if (rn) rn.onclick = async () => { const v = await C.prompt('Rename', 'Name for this studio', '', 'Save'); if (v) K.renameStudio(r.dataset.code, v); };
    });
    const [ci, ni] = friendsEl.querySelectorAll('.hf-add input'); [ci, ni].forEach((i) => i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') add(); }));
    const add = () => { const v = ci.value.trim(); if (!K.net || !K.net.isCode(v)) { C.toast('That doesn’t look like a studio code (16 letters/numbers)', 'err', 3000); ci.focus(); return; } K.saveStudio({ code: K.net.fmt(v), name: ni.value.trim(), last: Date.now() }); check(true); };
    friendsEl.querySelector('.hf-add .btn').onclick = add;
  }
  async function check(force) {
    if (checking || (!force && Date.now() - lastCheck < 30000)) return; checking = true; lastCheck = Date.now();
    try {
      const [st] = await Promise.all([K.studioStatus ? K.studioStatus() : {}, Promise.all((K.servers ? K.servers() : []).map(async (s) => { lanStatus[`${s.address}:${s.port || 0}`] = (await N.collabPing(s.address, s.port || 0).catch(() => null)) || null; }))]);
      status = st || {};
    } finally { checking = false; renderFriends(); }
  }
  HC.check = check;

  HC.init = () => {
    el = C.$('#home'); if (!el) return; inner = el.querySelector('.home-inner');
    const top = el.querySelector('.home-top');
    const btn = C.h(`<button class="home-cust-btn" data-tip="Customise your home screen">✎ Customise</button>`); btn.onclick = () => HC.open(); top.appendChild(btn);
    friendsEl = C.h('<section class="home-card home-friends" style="animation-delay:.74s"></section>');
    inner.insertBefore(friendsEl, el.querySelector('.home-recent'));
    renderFriends(); apply();
    const baseShow = Hm.show; Hm.show = () => { baseShow(); lastBg = HC.prefs().bg; apply(); renderFriends(); check(); };
    let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (Hm.visible() && HC.prefs().bg === 'calm') Hm.restartBg(); }, 200); });
    ['collab', 'studios'].forEach((e) => C.on(e, () => { if (Hm.visible()) renderFriends(); }));
    setInterval(() => { if (Hm.visible() && !document.hidden) check(); }, 45000);
    if (Hm.visible()) check(true);
  };
})(window.C);
