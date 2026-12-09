/* Cutroom — hosting with friends: a permanent studio code, invite messages and links, friends' studios with live
   online status, "let them in?" approval, and removing someone from a session. */
(function (C) {
  const N = window.native, K = C.collab, UI = C.collabUI;
  const LS = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } };
  const SS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  const esc = C.esc;
  const DOWNLOAD = 'https://github.com/hasfortown/Editing/releases/latest';

  // ---------- host settings ----------
  K.keepCode = () => LS('cutroom.keepCode', true);
  K.setKeepCode = (v) => SS('cutroom.keepCode', !!v);
  K.approveOn = () => LS('cutroom.approve', false);
  K.setApprove = (v) => { SS('cutroom.approve', !!v); if (K.mode === 'host') N.collabSetApprove(!!v); };
  // the code friends can save: stays the same every time you host (unless you turn that off)
  K.studioCode = () => { if (K.mode === 'host' && K.netCode) return K.netCode; const s = LS('cutroom.studio', null); return s && s.room && s.secret && K.keepCode() && K.net ? K.net.fmt(s.room + s.secret) : null; };
  K.newStudioCode = () => { try { localStorage.removeItem('cutroom.studio'); } catch (_) {} C.toast('You’ll get a new studio code the next time you host', 'info', 2500); };

  // ---------- friends' studios ----------
  K.studios = () => LS('cutroom.studios', []);
  const same = (a, b) => String(a).replace(/\W/g, '').toUpperCase() === String(b).replace(/\W/g, '').toUpperCase();
  K.saveStudio = (st) => { if (!st || !st.code) return; const old = K.studios().find((x) => same(x.code, st.code)) || {}; SS('cutroom.studios', [Object.assign({}, old, st, { name: old.name || st.name }), ...K.studios().filter((x) => !same(x.code, st.code))].slice(0, 20)); C.emit('studios'); };
  K.removeStudio = (code) => { SS('cutroom.studios', K.studios().filter((x) => !same(x.code, code))); C.emit('studios'); };
  K.renameStudio = (code, name) => { SS('cutroom.studios', K.studios().map((x) => (same(x.code, code) ? Object.assign({}, x, { name }) : x))); C.emit('studios'); };

  // ---------- invites ----------
  UI.inviteText = () => {
    const code = K.studioCode(); const info = K.status().info; const ip = info && info.addresses && info.addresses.find((a) => !a.virtual);
    const lines = ['🎬 Come edit with me in Cutroom!', ''];
    if (code) lines.push(`• Join code (works from anywhere): ${code}`, `• Or click: cutroom://join/${code}`);
    if (ip && K.mode === 'host') lines.push(`• On my Wi-Fi? Type my address: ${K.fmtAddress ? K.fmtAddress(ip.address, info.port) : ip.address}`);
    lines.push('', 'Open Cutroom → Collaborate (or the box on the home screen) and paste the code.', `No Cutroom yet? Free download: ${DOWNLOAD}`);
    return lines.join('\n');
  };
  UI.copyInvite = async () => {
    if (!K.studioCode()) { C.toast('Host a session once to get your studio code, then copy the invite', 'info', 3500); return; }
    try { await navigator.clipboard.writeText(UI.inviteText()); C.toast('Invite copied — paste it to your friends (Discord, WhatsApp, email…)', 'ok', 3000); } catch (_) { C.toast('Could not copy', 'err'); }
  };

  // ---------- host a session in one click ----------
  UI.hostNow = async () => {
    let name = ''; try { name = localStorage.getItem('cutroom.name') || ''; } catch (_) {}
    if (!name) { name = await UI.askName('Host a session'); if (!name) return false; }
    if (C.home && C.home.visible()) C.home.hide();
    if (C.mode !== 'video') C.setMode('video');
    if (UI.netPrompt) await UI.netPrompt({ hosting: true });
    if (K.mode === 'off' && !(await K.host(name))) return false;
    UI.openSession(); return true;
  };

  // ---------- "let them in?" ----------
  const cards = new Map();
  const stack = () => { let s = C.$('#approveStack'); if (!s) { s = C.h('<div id="approveStack" class="approve-stack"></div>'); document.body.appendChild(s); } return s; };
  N.onCollab('approveReq', (id, name) => {
    const card = C.h(`<div class="approve-card"><div class="ap-av">${esc((name || '?')[0].toUpperCase())}</div><div class="ap-text"><b>${esc(name)}</b><small>wants to join your session</small></div><button class="btn small" data-a="no">Not now</button><button class="btn small primary" data-a="yes">Let in</button></div>`);
    const done = (ok) => { N.collabApprove(id, ok); card.remove(); cards.delete(id); if (ok) C.toast(`${name} is joining…`, 'ok', 1800); };
    card.querySelector('[data-a=yes]').onclick = () => done(true); card.querySelector('[data-a=no]').onclick = () => done(false);
    cards.set(id, card); stack().appendChild(card);
  });
  N.onCollab('approveGone', (id) => { const c = cards.get(id); if (c) { c.remove(); cards.delete(id); } });
  C.on('collab', () => { if (K.mode !== 'host') { cards.forEach((c) => c.remove()); cards.clear(); } });

  // waiting to be let in (as a guest)
  N.onCollab('joinWaiting', (host) => { const n = document.querySelector('.jf-step[data-s=connect] small'); if (n) n.innerHTML = `⏳ Waiting for <b>${esc(host)}</b> to let you in…`; });
  if (K.net) K.net.onWaiting = (host) => C.toast(`⏳ Waiting for ${host} to let you in…`, 'info', 10000);

  // ---------- session window extras ----------
  const baseWire = UI.lanWire;
  UI.lanWire = (body, rerender) => {
    baseWire && baseWire(body, rerender);
    body.querySelectorAll('[data-kick]').forEach((b) => (b.onclick = async () => { if (await C.confirm(`Remove ${b.dataset.name}?`, 'They leave the session but keep their copy of the project.', 'Remove', true)) N.collabKick(b.dataset.kick); }));
    if (K.mode !== 'host' || body.querySelector('.host-opts')) return;
    const hero = body.querySelector('.code-hero');
    if (hero && !hero.querySelector('#cInvite')) { const b = C.h(`<button class="btn primary" id="cInvite">📨 Copy invite</button>`); b.onclick = UI.copyInvite; (hero.querySelector('#cCopy') || hero).insertAdjacentElement('afterend', b); }
    const opts = C.h(`<div class="host-opts"><label class="ph-chk"><input type="checkbox" data-o="approve" ${K.approveOn() ? 'checked' : ''}> Ask me before someone joins</label><label class="ph-chk"><input type="checkbox" data-o="keep" ${K.keepCode() ? 'checked' : ''}> Keep my join code the same every time</label></div>`);
    opts.querySelector('[data-o=approve]').onchange = (e) => K.setApprove(e.target.checked);
    opts.querySelector('[data-o=keep]').onchange = (e) => K.setKeepCode(e.target.checked);
    const people = [...body.querySelectorAll('.section-title')].find((x) => /People/.test(x.textContent));
    (people || body.querySelector('.modal-body') || body).insertAdjacentElement(people ? 'beforebegin' : 'beforeend', opts);
  };

  // ---------- invite links: cutroom://join/CODE ----------
  const handleLink = (l) => {
    const m = /cutroom:\/\/+join\/+([^?#\s/]+)/i.exec(String(l || '')); if (!m) return;
    const code = decodeURIComponent(m[1]);
    if (C.home && C.home.visible()) C.home.hide();
    UI.joinWithCode(code);
  };
  N.onJoinLink && N.onJoinLink(handleLink);
  N.pendingLink && setTimeout(() => N.pendingLink().then((l) => l && handleLink(l)).catch(() => {}), 1800);

  // ---------- online status of friends' studios (for the home screen) ----------
  K.studioStatus = async () => {
    const st = K.studios(); const out = {};
    const net = st.length && K.net && K.net.status ? await K.net.status(st.map((s) => s.code)).catch(() => null) : {};
    for (const s of st) out[K.net ? K.net.fmt(s.code) : s.code] = net === null ? undefined : net[K.net.fmt(s.code)] || null;
    return out; // code -> {host, session, peers} | null (offline) | undefined (couldn't check)
  };
})(window.C);
