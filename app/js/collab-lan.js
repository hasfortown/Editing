/* Cutroom — Wi-Fi sessions: the host opens a session, people on the same network see it in a list or type the
   host's IP address, and join in one click. Remembers servers you've joined,
   shows a step-by-step join with clear fixes when something's wrong, and asks Windows for network access. */
(function (C) {
  const N = window.native, K = C.collab, UI = C.collabUI;
  const DEF_PORT = 47811;
  const LS = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } };
  const SS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = C.esc;

  K.lanOpen = () => LS('cutroom.lanOpen', true);
  K.setLanOpen = (v) => { SS('cutroom.lanOpen', !!v); if (K.mode === 'host') N.collabSetOpen(!!v); if (K.status().info) K.status().info.open = !!v; };

  // ---------- addresses ----------
  K.parseAddress = (s) => {
    s = String(s || '').trim().replace(/^(cutroom|wss?|https?):\/\//i, '').replace(/\/.*$/, '');
    let m = /^\[([0-9a-f:.]+)\](?::(\d{1,5}))?$/i.exec(s); if (m) return { address: m[1], port: m[2] ? +m[2] : 0 };
    m = /^((?:\d{1,3}\.){3}\d{1,3})(?::(\d{1,5}))?$/.exec(s);
    if (m) return m[1].split('.').some((n) => +n > 255) ? null : { address: m[1], port: m[2] ? +m[2] : 0 };
    m = /^([a-z0-9][a-z0-9.-]{0,62})(?::(\d{1,5}))?$/i.exec(s);
    if (m && (m[2] || m[1].includes('.') || /^localhost$/i.test(m[1]))) return { address: m[1], port: m[2] ? +m[2] : 0 };
    return null;
  };
  const isComputerName = (s) => /^[a-z][a-z0-9-]{1,62}$/i.test(String(s).trim());
  K.fmtAddress = (a, p) => (String(a).includes(':') ? `[${a}]` : a) + (p && p !== DEF_PORT ? ':' + p : '');

  // ---------- saved sessions ----------
  K.servers = () => LS('cutroom.servers', []);
  const sameSrv = (a, b) => a.address === b.address && (a.port || 0) === (b.port || 0);
  const saveServer = (s) => SS('cutroom.servers', [s, ...K.servers().filter((x) => !sameSrv(x, s))].slice(0, 12));
  const removeServer = (s) => SS('cutroom.servers', K.servers().filter((x) => !sameSrv(x, s)));

  // ---------- Windows network (firewall) permission ----------
  UI.fw = { supported: false, allowed: true };
  UI.checkFw = async (fresh) => { try { UI.fw = await N.firewallStatus(fresh); } catch (_) {} return UI.fw; };
  UI.allowFw = async () => {
    C.toast('Windows will ask for permission — choose “Yes”', 'info', 3500);
    const r = await N.firewallAllow(); await UI.checkFw(true);
    if (UI.fw.allowed || r.ok) C.toast('Cutroom can now use your Wi-Fi ✓ Friends on your network can join you', 'ok', 3500);
    else if (r.cancelled) C.toast('Not allowed — friends on your Wi-Fi may not be able to reach you. You can allow it later in Collaborate.', 'info', 5000);
    else C.toast('Couldn’t change the firewall setting. Windows may ask again the first time you host — choose “Allow”.', 'err', 5000);
    C.emit('collab'); return UI.fw.allowed;
  };
  // asked once when the app is first used (and again before hosting if still blocked)
  UI.netPrompt = ({ hosting = false } = {}) => new Promise(async (resolve) => {
    const st = await UI.checkFw(); if (!st.supported || st.allowed) return resolve(true);
    const { el, close } = C.modal(`<div class="modal-head"><h2>📶 Let Cutroom use your Wi-Fi?</h2></div>
      <div class="modal-body"><p style="margin-top:0">${st.blocked ? '<b style="color:var(--danger)">Windows Firewall is blocking Cutroom</b>, so people on your Wi-Fi can’t join your sessions. ' : ''}To edit together with people on the same Wi-Fi, Windows needs to let Cutroom accept connections on your network.</p>
      <ul class="hint" style="margin:0 0 6px 18px;padding:0;line-height:1.6"><li>Only Cutroom is allowed — nothing else changes. Any old “block” rules Windows made for Cutroom are removed.</li><li>Windows will show a permission box — choose <b>Yes</b>.</li><li>You can change it any time in Windows Security → Firewall.</li></ul></div>
      <div class="modal-foot"><button class="btn" data-a="no">${hosting ? 'Host anyway' : 'Not now'}</button><button class="btn primary" data-a="yes">${st.blocked ? 'Fix connection' : 'Allow on my Wi-Fi'}</button></div>`, { onClose: () => resolve(UI.fw.allowed) });
    SS('cutroom.netAsked', true);
    el.querySelector('[data-a=no]').onclick = () => close();
    el.querySelector('[data-a=yes]').onclick = async () => { close(); await UI.allowFw(); };
  });

  // ---------- join: step by step, with fixes when it fails ----------
  const tips = (addr) => `<ul class="jf-tips">
      <li>Both computers need to be on the <b>same Wi-Fi / network</b>.</li>
      <li>On the host's computer, a session must be open: <b>Collaborate → Open session</b>.</li>
      <li>Type the address exactly as it's shown on the host's screen (e.g. <span class="kbd">192.168.1.20</span>) — you typed <span class="kbd">${esc(addr)}</span>.</li>
      <li>The host should click <b>Allow on my Wi-Fi</b> in Collaborate (Windows firewall).</li>
      <li>Not on the same Wi-Fi? Use the <b>internet join code</b> from the host's session window instead.</li></ul>`;
  // turn a network check into plain advice
  const explain = (d, shown) => {
    const mine = (d.mine || []).filter((x) => !x.virtual).map((x) => x.address);
    if (d.isPublic && !d.sameSubnet) return `<b>${esc(shown)} is an internet address.</b> Typing an IP only works when you're on the same Wi-Fi. If your friend is somewhere else, ask for the <b>internet join code</b> from their session window and paste it below.`;
    if (d.isSelf) return `<b>That's this computer's own address.</b> Type the address shown on your <b>friend's</b> screen.`;
    if (d.probe && d.probe.result === 'refused') return `<b>Found ${esc(shown)}, but no session is open on it.</b> Ask your friend to click <b>Collaborate → Open session</b> and keep Cutroom open. If they have, check the address on their screen.`;
    if (d.probe && d.probe.result === 'open' && !d.cutroom) return `<b>Something else answered at ${esc(shown)} — not Cutroom.</b> Check the address on your friend's screen.`;
    if (d.sameSubnet === false) return `<b>You're on different networks.</b> Your computer is ${esc(mine[0] || '?')} but ${esc(shown)} isn't on the same network. One of you may be on a guest Wi-Fi, a phone hotspot or a VPN. Join the same Wi-Fi, or use the internet join code below.`;
    if (d.probe && d.probe.result === 'unreachable') return `<b>No computer answers at ${esc(shown)}.</b> Check the address on your friend's screen and that you're both on the same Wi-Fi.`;
    return `<b>${esc(shown)} didn't answer.</b> Usually one of these:<ul class="jf-tips">
      <li><b>Windows Firewall on your friend's computer</b> is blocking Cutroom — they open their session window and click <b>Fix connection</b>.</li>
      <li>Your router keeps devices apart (guest Wi-Fi or “AP isolation”) — use the internet join code below.</li>
      <li>A VPN or a third-party antivirus firewall on either computer.</li></ul>`;
  };
  UI.explainJoin = explain;
  UI.joinAddress = async (address, port = 0, { pin = '', knownName = null, label = null } = {}) => {
    if (K.mode !== 'off') { if (!(await C.confirm('Leave current session?', 'You are already in a session.', 'Leave'))) return false; await K.leave(); }
    const name = knownName || await UI.askName('Join session'); if (!name) return false;
    return new Promise((resolve) => {
      let cancelled = false, joined = false, finished = false, unsub = null;
      const shown = K.fmtAddress(address, port);
      const { el, close } = C.modal(`<div class="modal-head"><h2>Joining ${esc(label || shown)}</h2></div>
        <div class="modal-body jf">
          <div class="jf-step" data-s="find"><i></i><span>Finding the session at <b>${esc(shown)}</b></span><small></small></div>
          <div class="jf-step" data-s="connect"><i></i><span>Connecting</span><small></small></div>
          <div class="jf-step" data-s="load"><i></i><span>Opening the project</span><small></small></div>
          <div class="jf-step" data-s="media"><i></i><span>Getting the media</span><small></small><div class="jf-bar"><div></div></div></div>
          <div class="jf-pin" hidden><p class="hint" style="margin:0 0 6px"></p><div style="display:flex;gap:8px"><input class="text-input" maxlength="20" placeholder="6-digit code from the host" spellcheck="false"><button class="btn primary">Join</button></div></div>
          <div class="jf-err" hidden></div>
          <div class="jf-alt" hidden><p class="hint" style="margin:0 0 6px">Have the internet join code? It works from any network.</p><div style="display:flex;gap:8px"><input class="text-input" maxlength="40" placeholder="Internet join code" spellcheck="false"><button class="btn primary">Join with code</button></div></div>
        </div>
        <div class="modal-foot"><button class="btn" data-a="cancel">Cancel</button><span style="flex:1"></span><button class="btn" data-a="retry" hidden>${C.icon('refresh')}<span>Try again</span></button><button class="btn primary" data-a="go" hidden>Start editing</button></div>`,
      { dismissable: false, onClose: () => { if (unsub) unsub(); if (!finished) { finished = true; resolve(joined); } } });
      const step = (s, state, note) => { const x = el.querySelector(`[data-s=${s}]`); x.classList.remove('run', 'ok', 'err'); if (state) x.classList.add(state); if (note !== undefined) x.querySelector('small').innerHTML = note; };
      const errBox = el.querySelector('.jf-err'), pinBox = el.querySelector('.jf-pin'), retry = el.querySelector('[data-a=retry]'), go = el.querySelector('[data-a=go]'), cancel = el.querySelector('[data-a=cancel]');
      const altBox = el.querySelector('.jf-alt'); const altIn = altBox.querySelector('input');
      const fail = (html, alt = true) => { errBox.innerHTML = html; errBox.hidden = false; retry.hidden = false; altBox.hidden = !alt; };
      altIn.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') altBox.querySelector('button').click(); });
      altBox.querySelector('button').onclick = async () => { const v = altIn.value.trim(); if (!v) { altIn.focus(); return; } cancelled = true; close(); await UI.joinWithCode(v, null, null, name); };
      cancel.onclick = async () => { cancelled = true; if (!joined) { try { await N.collabLeave(); } catch (_) {} } close(); };
      retry.onclick = () => run(pin);
      go.onclick = () => close();
      const pinIn = pinBox.querySelector('input'); pinIn.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') pinBox.querySelector('button').click(); });
      pinBox.querySelector('button').onclick = () => { const v = pinIn.value.trim(); const t = K.readCode(v); const p = /^\d{6}$/.test(v) ? v : t ? t.pin : ''; if (!p) { pinIn.focus(); pinIn.classList.add('bad'); return; } pin = p; run(p); };
      async function run(p) {
        errBox.hidden = true; pinBox.hidden = true; retry.hidden = true; altBox.hidden = true; ['find', 'connect', 'load', 'media'].forEach((s) => step(s, null, ''));
        step('find', 'run');
        const info = await N.collabPing(address, port || 0); if (cancelled) return;
        if (!info) {
          step('find', 'run', 'Checking what’s wrong…');
          const d = await N.collabDiagnose(address, port || DEF_PORT).catch(() => null); if (cancelled) return;
          step('find', 'err', d && d.probe ? ({ timeout: 'No answer', refused: 'No session open there', unreachable: 'Address not reachable', open: 'Not a Cutroom session' })[d.probe.result] || 'No answer' : 'No answer');
          return fail(d ? explain(d, shown) : `<b>Couldn't find a Cutroom session at ${esc(shown)}.</b>${tips(shown)}`);
        }
        const ver = info.version && C.appVersion && info.version.split('.').slice(0, 2).join('.') !== String(C.appVersion).split('.').slice(0, 2).join('.') ? ` · <span style="color:var(--warn,#ffb547)">host has Cutroom ${esc(info.version)}</span>` : '';
        step('find', 'ok', `${esc(info.host)}'s “${esc(info.session || 'Untitled')}” · ${info.peers} ${info.peers === 1 ? 'person' : 'people'} · ${info.ms} ms${ver}`);
        if (!info.open && !p) { step('connect', null, ''); pinBox.querySelector('p').innerHTML = `${esc(info.host)} asked for a code. It's the <b>6-digit code</b> shown in their session window.`; pinBox.hidden = false; setTimeout(() => pinIn.focus(), 30); return; }
        step('connect', 'run');
        const r = await N.collabJoin({ address, port: info.port, pin: p, name });
        if (cancelled) { if (r.ok) N.collabLeave(); return; }
        if (!r.ok) {
          if (r.needPin) { step('connect', 'err', 'Code needed'); pinBox.querySelector('p').innerHTML = p ? '<span style="color:var(--danger)">That code wasn’t right.</span> Check the 6-digit code in the host’s session window.' : 'This session needs the host’s 6-digit code.'; pinBox.hidden = false; return; }
          if (r.version) { step('connect', 'err', 'Different Cutroom version'); return fail(`<b>${esc(r.error)}</b><p class="hint">Your version: ${esc(C.appVersion || '?')}${info.version ? ` · host: ${esc(info.version)}` : ''}. Install the newest Cutroom on both computers.</p>`, false); }
          step('connect', 'err', esc(r.error || 'Failed')); return fail(`<b>${esc(r.error || 'Couldn’t connect')}</b>${tips(shown)}`);
        }
        joined = true;
        step('connect', 'ok', `as <b>${esc(r.welcome.yourName || name)}</b>`);
        step('load', 'run'); await sleep(20);
        try { K.afterWelcome(r.welcome, { hostName: r.welcome.hostName, address, port: info.port }); } catch (e) { step('load', 'err', esc(e.message)); return fail('<b>The project couldn’t be opened.</b>'); }
        step('load', 'ok', `${C.allClips().length} clips · ${Object.keys(C.project.media).length} media files`);
        saveServer({ address, port: info.port === DEF_PORT ? 0 : info.port, name: info.session || 'Untitled', host: info.host, last: Date.now() });
        cancel.textContent = 'Close'; go.hidden = false; step('media', 'run');
        const bar = el.querySelector('.jf-bar div');
        const upd = () => {
          const ms = Object.values(C.project.media); if (!ms.length) { step('media', 'ok', 'Nothing to download'); return done(); }
          const st = ms.map((m) => C.MR[m.id] || { status: 'loading', progress: 0 });
          const ready = st.filter((x) => x.status === 'ready').length, bad = st.filter((x) => x.status === 'error' || x.status === 'missing').length, wait = st.filter((x) => x.status === 'waiting').length;
          const pct = st.reduce((a, x) => a + (['ready', 'error', 'missing', 'waiting'].includes(x.status) ? 1 : x.status === 'downloading' ? (x.progress || 0) * 0.9 : 0.05), 0) / ms.length;
          bar.style.width = Math.round(pct * 100) + '%';
          const fin = ready + bad + wait >= ms.length;
          step('media', fin ? (bad ? 'err' : 'ok') : 'run', `${ready} of ${ms.length} ready${wait ? ` · ${wait} still being sent by a friend (they'll appear by themselves)` : ''}${bad ? ` · ${bad} couldn't be fetched` : ''}`);
          if (fin) done();
        };
        const done = () => { if (finished) return; setTimeout(() => { if (!finished) close(); }, 700); };
        C.on('mediaProgress', upd); C.on('media', upd); unsub = () => { C.off('mediaProgress', upd); C.off('media', upd); };
        upd();
      }
      run(pin);
    });
  };

  // codes, IP addresses and computer names all go through one box
  const baseJoinWithCode = UI.joinWithCode;
  UI.joinWithCode = async (code, address = null, port = null, knownName = null) => {
    const raw = String(code || '').trim();
    if (address && /^\d{6}$/.test(raw)) return UI.joinAddress(address, port, { pin: raw, knownName });
    const lan = K.readCode(raw), net = K.net && K.net.isCode(raw);
    if (lan) return UI.joinAddress(lan.address, lan.port, { pin: lan.pin, knownName });
    if (!net) { const a = K.parseAddress(raw) || (isComputerName(raw) ? { address: raw, port: 0 } : null); if (a) return UI.joinAddress(a.address, a.port, { knownName }); }
    return baseJoinWithCode(code, address, port, knownName);
  };

  // ---------- the start screen ----------
  UI.openStart = (name) => {
    let sessions = [], pings = new Map(), alive = true;
    const { el, close } = C.modal(`<div class="modal-head"><h2>${C.icon('users').replace('<svg', '<svg style="width:18px;height:18px;vertical-align:-3px;margin-right:6px;color:var(--accent)"')}Collaborate</h2><button class="icon-btn" data-close>${C.icon('x')}</button></div>
      <div class="modal-body">
        <div class="you-are"><span class="name-avatar sm" style="background:var(--accent)">${esc(name[0].toUpperCase())}</span><span>You'll appear as <b>${esc(name)}</b></span><button class="reset-btn" id="cChange">Change name</button></div>
        <div class="fw-row" id="cFw" hidden></div>
        <div class="mp-grid">
          <div class="collab-box">
            <div class="section-title"><span>Host</span></div>
            <p class="hint">Open this project as a live session. People on your Wi-Fi see it in their list or type your IP address; anyone else uses the internet join code you'll get.</p>
            <label class="ph-chk" style="margin:10px 0 4px"><input type="checkbox" id="cOpenLan" ${K.lanOpen() ? 'checked' : ''}> Let people on my Wi-Fi join without a code</label>
            <label class="ph-chk" style="margin:0 0 12px"><input type="checkbox" id="cApprove" ${K.approveOn && K.approveOn() ? 'checked' : ''}> Ask me before someone joins</label>
            <button class="btn primary block" id="cHost">${C.icon('share')}<span>Open session</span></button>
          </div>
          <div class="collab-box">
            <div class="section-title"><span>Join</span></div>
            <div style="display:flex;gap:8px"><input class="text-input" id="cCode" placeholder="IP address (192.168.1.20) or join code" maxlength="60" spellcheck="false"><button class="btn primary" id="cJoin">Join</button></div>
            <div class="section-title" style="margin-top:14px"><span>On your Wi-Fi</span><span class="muted" id="cScan" style="text-transform:none;letter-spacing:0">Searching…</span></div>
            <div id="cList" class="srv-list"></div>
            <div class="section-title" style="margin-top:14px"><span>Saved servers</span></div>
            <div id="cSaved" class="srv-list"></div>
          </div>
        </div>
      </div>`, { onClose: () => { alive = false; N.collabDiscoverStop(); }, cls: 'wide' });
    el.querySelector('#cChange').onclick = async () => { close(); const n = await UI.askName(); if (n) UI.openStart(n); };
    el.querySelector('#cOpenLan').onchange = (e) => K.setLanOpen(e.target.checked);
    el.querySelector('#cApprove').onchange = (e) => K.setApprove && K.setApprove(e.target.checked);
    el.querySelector('#cHost').onclick = async () => {
      await UI.netPrompt({ hosting: true });
      if (await K.host(name)) { close(); UI.openSession(); }
    };
    const codeEl = el.querySelector('#cCode');
    codeEl.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') el.querySelector('#cJoin').click(); });
    el.querySelector('#cJoin').onclick = async () => {
      const v = codeEl.value.trim(); if (!v) { codeEl.focus(); return; }
      const ok = K.readCode(v) || (K.net && K.net.isCode(v)) || K.parseAddress(v) || isComputerName(v);
      if (!ok) { C.toast('Type the host’s IP address (like 192.168.1.20) or their join code', 'err', 4000); codeEl.focus(); return; }
      close(); if (!(await UI.joinWithCode(v, null, null, name))) setTimeout(() => UI.openStart(name), 50);
    };
    const row = (s, opts) => {
      const r = C.h(`<div class="srv"><div class="srv-ico">${opts.icon}</div><div class="srv-main"><b>${esc(s.name || s.session || 'Untitled')}</b><small>${opts.sub}</small></div><div class="srv-st">${opts.status || ''}</div><button class="btn primary small">Join</button>${opts.remove ? `<button class="icon-btn srv-x" data-tip="Remove">${C.icon('x')}</button>` : ''}</div>`);
      r.querySelector('.btn').onclick = async () => { close(); if (!(await UI.joinAddress(s.address, s.port || 0, { knownName: name, label: `${s.host || ''}${s.host ? '’s ' : ''}“${s.name || s.session || 'session'}”` }))) setTimeout(() => UI.openStart(name), 50); };
      if (opts.remove) r.querySelector('.srv-x').onclick = () => { removeServer(s); renderSaved(); };
      r.ondblclick = (e) => { if (!e.target.closest('button')) r.querySelector('.btn').click(); };
      return r;
    };
    const list = el.querySelector('#cList'), saved = el.querySelector('#cSaved');
    let scanned = [], scanState = 'Searching your network…';
    const merged = () => { const m = new Map(); for (const s of [...sessions, ...scanned]) m.set(`${s.address}:${s.port}`, Object.assign({}, m.get(`${s.address}:${s.port}`), s, { peers: s.peers != null ? s.peers : 0 })); return [...m.values()]; };
    const renderList = () => {
      const all = merged();
      el.querySelector('#cScan').textContent = all.length ? `${all.length} found` : scanState;
      list.innerHTML = all.length ? '' : '<div class="hint srv-empty">No sessions on your Wi-Fi yet. When someone opens one it shows up here — or type their IP address above.</div>';
      for (const s of all) { const n = s.ms != null ? s.peers : s.peers + 1; list.appendChild(row({ address: s.address, port: s.port, name: s.session, host: s.host }, { icon: '📶', sub: `${esc(s.host)} · ${esc(K.fmtAddress(s.address, s.port))}`, status: `<span class="srv-on">● ${n} ${n === 1 ? 'person' : 'people'}</span>${s.open === false ? ' 🔒' : ''}` })); }
    };
    const renderSaved = () => {
      const sv = K.servers();
      saved.innerHTML = sv.length ? '' : '<div class="hint srv-empty">Sessions you join are remembered here, so you can rejoin in one click.</div>';
      for (const s of sv) {
        const p = pings.get(K.fmtAddress(s.address, s.port));
        const status = p === undefined ? '<span class="muted">checking…</span>' : p ? `<span class="srv-on">● ${p.ms} ms · ${p.peers} ${p.peers === 1 ? 'person' : 'people'}</span>${p.open === false ? ' 🔒' : ''}` : '<span class="srv-off">○ offline</span>';
        saved.appendChild(row(s, { icon: '🖥️', sub: `${esc(s.host || '')}${s.host ? ' · ' : ''}${esc(K.fmtAddress(s.address, s.port))}${p && p.session && p.session !== s.name ? ' · now “' + esc(p.session) + '”' : ''}`, status, remove: true }));
      }
    };
    const pingAll = async () => {
      while (alive) {
        await Promise.all(K.servers().map(async (s) => { const r = await N.collabPing(s.address, s.port || DEF_PORT); pings.set(K.fmtAddress(s.address, s.port), r || null); }));
        if (!alive) return; renderSaved(); await sleep(5000);
      }
    };
    const renderFw = async () => {
      const st = await UI.checkFw(); const box = el.querySelector('#cFw'); if (!box) return;
      if (!st.supported) { box.hidden = true; return; }
      box.hidden = false;
      box.classList.toggle('warn', !st.allowed);
      box.innerHTML = st.allowed ? '<span>📶 Wi-Fi access: <b style="color:var(--ok,#3ee08f)">allowed ✓</b> — people on your network can join your sessions.</span>'
        : st.blocked ? `<span>⛔ <b>Windows Firewall is blocking Cutroom</b> — people on your Wi-Fi can't join your sessions.</span><button class="btn small primary">Fix connection</button>`
        : `<span>📶 Friends on your Wi-Fi can't reach you until Cutroom is allowed on your network.</span><button class="btn small primary">Allow on my Wi-Fi</button>`;
      const b = box.querySelector('button'); if (b) b.onclick = async () => { await UI.allowFw(); renderFw(); };
    };
    const scanLoop = async () => {
      while (alive) {
        try { scanned = await N.collabScan(); } catch (_) {}
        if (!alive) return; scanState = 'Nothing yet — still looking'; renderList(); await sleep(8000);
      }
    };
    renderList(); renderSaved(); renderFw(); pingAll(); scanLoop();
    N.onCollab('sessions', (s) => { sessions = s; if (alive && document.body.contains(list)) renderList(); });
    N.collabDiscoverStart();
    setTimeout(() => codeEl.focus(), 50);
  };

  // ---------- host session window: the address people type ----------
  UI.lanBlock = (info) => {
    if (!info) return '';
    const all = (info.addresses || []).map((a) => ({ ...a, shown: K.fmtAddress(a.address, info.port) }));
    const addrs = all.filter((a) => !a.virtual).length ? all.filter((a) => !a.virtual) : all;
    const open = info.open !== false;
    return `<div class="lan-hero">
      <div class="hint">📶 Same Wi-Fi — friends click your session in their list, or type this address</div>
      <div class="lan-addr" id="cLanAddr">${addrs[0] ? esc(addrs[0].shown) : 'No network found'}</div>
      ${addrs[0] ? `<div class="hint">${esc(addrs[0].kind || 'Network')} · ${esc(addrs[0].name)}</div>` : ''}
      ${addrs.length > 1 ? `<div class="hint lan-more">Not working? Try: ${addrs.slice(1).map((a) => `<span class="kbd" title="${esc(a.name)}">${esc(a.shown)}</span>`).join(' ')}</div>` : ''}
      <div class="lan-acts"><button class="btn small" id="cCopyIp">${C.icon('copy')}<span>Copy address</span></button>
      <label class="ph-chk"><input type="checkbox" id="cOpenNow" ${open ? 'checked' : ''}> No code needed on my Wi-Fi</label></div>
      ${open ? '' : `<div class="hint" style="margin-top:6px">Wi-Fi join code: <span class="kbd">${esc(info.pin)}</span></div>`}
      ${UI.fw.supported && !UI.fw.allowed ? `<div class="fw-row warn"><span>${UI.fw.blocked ? '⛔ <b>Windows Firewall is blocking Cutroom</b> — friends can’t join until you fix it.' : 'Windows may be blocking people on your Wi-Fi.'}</span><button class="btn small primary" id="cFwAllow">Fix connection</button></div>` : UI.fw.supported && UI.fw.allowed ? '<div class="hint" style="margin-top:8px">✓ Windows Firewall lets people on your network in</div>' : ''}
    </div>`;
  };
  UI.lanWire = (body, rerender) => {
    const cp = body.querySelector('#cCopyIp'); if (cp) cp.onclick = () => navigator.clipboard.writeText(body.querySelector('#cLanAddr').textContent).then(() => C.toast('Address copied — send it to people on your Wi-Fi'));
    const op = body.querySelector('#cOpenNow'); if (op) op.onchange = (e) => { K.setLanOpen(e.target.checked); rerender(); };
    const fw = body.querySelector('#cFwAllow'); if (fw) fw.onclick = async () => { await UI.allowFw(); rerender(); };
    // re-check the firewall once each time the session window opens
    if (!UI._fwChecking && Date.now() - (UI._fwAt || 0) > 15000) { UI._fwChecking = true; UI.checkFw(true).then(() => { UI._fwAt = Date.now(); UI._fwChecking = false; if (document.body.contains(body)) rerender(); }); }
  };

  N.info().then((i) => { if (i) C.appVersion = i.version; }).catch(() => {});
  // first launch: ask for Wi-Fi access once (Windows only)
  setTimeout(async () => { if (LS('cutroom.netAsked', false)) return; const st = await UI.checkFw(); if (st.supported && !st.allowed && !C.modalOpen()) UI.netPrompt(); }, 2500);
})(window.C);
