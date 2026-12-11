/* Cutroom — updates: see when a new Cutroom is out (or coming soon) and install it in one click.
   Cutroom only asks GitHub for its public list of releases; nothing about you or your projects is sent. */
(function (C) {
  const N = window.native;
  const U = (C.updates = { state: null });
  const LS = 'cutroom.updates';
  const pref = { auto: true, soon: true, notify: true, skip: null, last: 0, seenVersion: null, toasted: null, notified: null, soonNotified: null, cache: null };
  try { Object.assign(pref, JSON.parse(localStorage.getItem(LS) || '{}')); } catch (_) {}
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(pref)); } catch (_) {} };
  U.pref = pref;
  let dl = null; // { got, total } while downloading, { path, verified } when ready, { error } when it failed
  let checking = null, current = null;

  // ---- tiny, safe markdown for release notes
  U.md = (src) => {
    const esc = C.esc(String(src || '')).replace(/\r/g, '');
    const inline = (s) => s
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')
      .replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, (m, t, u) => `<a href="#" data-href="${u}">${t}</a>`);
    const out = []; let list = null;
    for (const line of esc.split('\n')) {
      const m = line.match(/^\s*[-*]\s+(.*)$/);
      if (m) { if (!list) { list = []; } list.push(`<li>${inline(m[1])}</li>`); continue; }
      if (list) { out.push(`<ul>${list.join('')}</ul>`); list = null; }
      const h = line.match(/^(#{1,4})\s+(.*)$/);
      if (h) { const lv = Math.min(4, h[1].length + 1); out.push(`<h${lv}>${inline(h[2])}</h${lv}>`); continue; }
      if (line.trim()) out.push(`<p>${inline(line)}</p>`);
    }
    if (list) out.push(`<ul>${list.join('')}</ul>`);
    return out.join('');
  };
  const wireLinks = (el) => el.querySelectorAll('a[data-href]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); const u = a.dataset.href; if (/^https:\/\//.test(u)) window.open(u); }));
  const ago = (t) => { if (!t) return 'never'; const s = (Date.now() - t) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago'; return Math.round(s / 86400) + ' days ago'; };
  const day = (iso) => { try { return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); } catch (_) { return ''; } };
  const mb = (n) => (n / 1048576).toFixed(n > 100 * 1048576 ? 0 : 1) + ' MB';

  // ---- check GitHub
  U.check = async (manual = false) => {
    if (!N.updateCheck) return null;
    if (checking) return checking;
    checking = (async () => {
      const r = await N.updateCheck().catch((e) => ({ ok: false, error: e.message }));
      current = r.current || current;
      if (r.ok) {
        pref.last = Date.now();
        pref.cache = { mine: r.mine, upcoming: r.upcoming && { version: r.upcoming.version } };
        save();
      }
      U.state = r; render(); C.emit('updates', r);
      if (r.ok) announce(r, manual);
      return r;
    })();
    try { return await checking; } finally { checking = null; }
  };

  // ---- telling the person: banner, the bell, a Windows notification and a taskbar badge
  const vparts = (v) => String(v || '').split(/[.-]/).map((n) => parseInt(n, 10) || 0);
  const cmp = (a, b) => { const x = vparts(a), y = vparts(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
  U.cmp = cmp;
  // the headline of each main point in a version's notes: "Claude helps edit · Alerts for new versions"
  U.highlights = (notes, v) => {
    if (!notes) return '';
    const mm = String(v || '').split('.').slice(0, 2).join('\\.');
    const m = mm && notes.match(new RegExp(`##\\s*What's new in ${mm}(?:\\.\\d+)?\\b[\\s\\S]*?(?=\n##\\s|$)`, 'i'));
    const src = m ? m[0] : notes;
    const heads = [...src.matchAll(/^[-*]\s+(.*)$/gm)].map((x) => x[1]).slice(0, 3).map((b) => {
      const bold = b.match(/\*\*([^*]+)\*\*/);
      return (bold ? bold[1] : b.split(/[.:]/)[0]).replace(/[`_*]/g, '').replace(/[:.]\s*$/, '').replace(/^[^\p{L}\p{N}]+/u, '').trim();
    }).filter(Boolean);
    const out = heads.join(' · ');
    return out.length > 150 ? out.slice(0, 147) + '…' : out;
  };
  function announce(r, manual) {
    const NT = C.notices; if (!NT) return;
    const cur = r.current || current;
    // old news: versions you already have
    NT.remove((x) => /^(new|ready|soon):/.test(x.id) && cur && cmp(x.id.split(':')[1], cur) <= 0);
    const L = r.available && r.latest && pref.skip !== r.latest.version ? r.latest : null;
    if (L) {
      const v = L.version, hl = U.highlights(L.notes, v);
      const one = !!(r.windows && L.asset);
      NT.push({ id: 'new:' + v, kind: 'new', title: `Cutroom ${v} is out`, text: hl || 'A new version is ready to install.', act: 'updates', actLabel: one ? 'Update' : "See what's new" });
      if (!(dl && dl.path)) NT.banner({ id: 'new:' + v, kind: 'new', title: `Cutroom ${v} is out`, text: hl || 'See what changed and update in one click.', buttons: [{ label: "What's new", act: 'updates' }, { label: one ? 'Update now' : 'Get it', primary: true, act: one ? 'updateNow' : 'updates' }] });
      NT.badge(true, `Cutroom ${v} is out`);
      if (!manual && pref.notify && pref.notified !== v) {
        pref.notified = v; save();
        NT.os({ title: `Cutroom ${v} is out`, body: (hl ? hl + '\n' : '') + (one ? 'Click to update — it takes one click and keeps your work.' : 'Click to see what changed.'), tag: 'updates' });
      }
    } else if (!(dl && dl.path)) NT.badge(false);
    const S = r.upcoming;
    if (S && pref.soon && !(L && cmp(S.version, L.version) <= 0) && !(cur && cmp(S.version, cur) <= 0)) {
      const tested = S.state === 'tested';
      const hl = U.highlights(S.notes, S.version);
      NT.push({ id: 'soon:' + S.version, kind: 'soon', title: `Coming soon: Cutroom ${S.version}`, text: (tested ? 'Passed its Windows tests — almost ready. ' : 'Being tested right now. ') + (hl || ''), act: 'soon', actLabel: "See what's coming" });
      if (!L) NT.banner({ id: 'soon:' + S.version, kind: 'soon', title: `Cutroom ${S.version} is coming soon`, text: hl || (tested ? 'It passed its Windows tests and is almost ready.' : 'It is being tested right now.'), buttons: [{ label: "See what's coming", act: 'soon' }] });
      if (!manual && pref.notify && tested && pref.soonNotified !== S.version) {
        pref.soonNotified = S.version; save();
        NT.os({ title: `Cutroom ${S.version} is almost ready`, body: (hl ? hl + '\n' : '') + 'It passed its Windows tests. Cutroom will tell you when you can install it.', tag: 'soon' });
      }
    }
  }
  if (C.notices) {
    C.notices.action('updates', () => U.open());
    C.notices.action('soon', () => U.open({ soon: true }));
    C.notices.action('updateNow', async () => { await U.open(); if (U.state && U.state.available) U.download(); });
    C.notices.action('install', () => U.install());
    C.notices.action('whatsnew', () => U.whatsNew(true));
  }

  // ---- download & install
  U.download = async () => {
    const r = U.state; const a = r && r.latest && r.latest.asset;
    if (!a) return C.toast('No installer is attached to that release yet', 'info');
    if (dl && dl.got != null && !dl.path) return;
    dl = { got: 0, total: a.size || 0 }; render();
    const res = await N.updateDownload(a);
    dl = res.ok ? { path: res.path, verified: res.verified } : res.cancelled ? null : { error: res.error };
    render();
    if (res.ok) {
      C.toast(`Cutroom ${C.esc(r.latest.version)} is downloaded${res.verified ? ' and checked' : ''} — install it whenever you like`, 'ok', 4000);
      if (C.notices) {
        const v = r.latest.version;
        C.notices.push({ id: 'ready:' + v, kind: 'ready', title: `Cutroom ${v} is ready to install`, text: 'Your work is saved first, then Cutroom restarts into the new version.', act: 'install', actLabel: 'Install & restart' });
        C.notices.hideBanner(true);
        C.notices.banner({ id: 'ready:' + v, kind: 'ready', title: `Cutroom ${v} is ready to install`, text: 'Your work is saved first, then Cutroom opens again by itself.', buttons: [{ label: 'Later', act: 'none' }, { label: 'Install & restart', primary: true, act: 'install' }] });
        C.notices.os({ title: `Cutroom ${v} is ready to install`, body: 'Click to install it — your work is saved first.', tag: 'updates' });
      }
    }
    else if (!res.cancelled) C.toast('Update download failed: ' + C.esc(res.error || ''), 'err', 5000);
  };
  U.cancel = () => N.updateCancel && N.updateCancel();
  U.install = async () => {
    if (!dl || !dl.path) return;
    // keep your work: save the open project, and leave a fresh autosave to reopen after the update
    try { if (C.UI.filePath && C.UI.dirty && C.app && C.app.save) await C.app.save(); } catch (_) {}
    try { await N.autosaveSave(JSON.stringify({ filePath: C.UI.filePath, dirty: C.UI.dirty, data: C.serialize() })); } catch (_) {}
    pref.seenVersion = current; save();
    const r = await N.updateInstall(dl.path);
    if (!r.ok) C.toast(C.esc(r.error || 'Could not start the installer'), 'err', 6000);
    else C.toast('Installing the update — Cutroom will open again in a moment…', 'info', 8000);
  };
  N.onUpdateProgress && N.onUpdateProgress((p) => { if (dl && !dl.path) { dl.got = p.got; dl.total = p.total || dl.total; render(); } });

  // ---- top bar pill & home screen line
  let pill = null;
  const render = () => {
    const r = U.state;
    if (!pill) {
      const tr = document.querySelector('.topbar .top-right');
      if (tr) { pill = C.h('<button class="upd-pill" hidden></button>'); pill.onclick = () => U.open(); tr.insertBefore(pill, tr.firstChild); }
    }
    if (pill) {
      let html = '', cls = '';
      if (dl && dl.path) { html = `${C.icon('refresh')}<span>Restart to update</span>`; cls = 'ready'; }
      else if (dl && dl.got != null && !dl.error) { html = `<i class="upd-ring" style="--p:${dl.total ? Math.round((dl.got / dl.total) * 100) : 0}%"></i><span>Updating ${dl.total ? Math.round((dl.got / dl.total) * 100) : 0}%</span>`; cls = 'busy'; }
      else if (r && r.ok && r.available && pref.skip !== r.latest.version) { html = `${C.icon('import')}<span>Update ${C.esc(r.latest.version)}</span>`; cls = 'new'; }
      pill.hidden = !html; pill.className = 'upd-pill ' + cls; pill.innerHTML = html;
      pill.dataset.tip = cls === 'ready' ? 'The new version is downloaded — click to install it' : 'A new Cutroom is out — see what changed';
    }
    const hu = document.getElementById('homeUpd');
    if (hu) {
      let h = '';
      if (dl && dl.path) h = `<button class="hu ready">${C.icon('refresh')}Update ready — install</button>`;
      else if (r && r.ok && r.available) h = `<button class="hu new">${C.icon('import')}Cutroom ${C.esc(r.latest.version)} is out</button>`;
      else if (r && r.ok && r.upcoming && pref.soon) h = `<button class="hu soon">${C.icon('clock')}Coming soon: ${C.esc(r.upcoming.version)}</button>`;
      else if (r && r.ok) h = `<button class="hu ok">${C.icon('check')}Up to date</button>`;
      else if (r && !r.ok) h = `<button class="hu off">${C.icon('refresh')}Check for updates</button>`;
      hu.innerHTML = h; const b = hu.querySelector('button'); if (b) b.onclick = () => U.open();
    }
    if (U._paint) U._paint();
  };
  U.render = render;

  // ---- the Updates window
  U.open = async (opts = {}) => {
    const { el, close } = C.modal(`
      <div class="modal-head"><h2>${C.icon('import')} Updates</h2><button class="icon-btn" data-close>${C.icon('x')}</button></div>
      <div class="modal-body upd-body"><div class="upd-main"><div class="upd-loading">${C.icon('refresh')} Checking GitHub for new versions…</div></div>
        <div class="upd-opts">
          <label class="ph-chk"><input type="checkbox" data-p="auto"> Check for updates when Cutroom starts</label>
          <label class="ph-chk"><input type="checkbox" data-p="soon"> Show versions that are coming soon</label>
          <label class="ph-chk"><input type="checkbox" data-p="notify"> Tell me with a Windows notification when a new version is out</label>
          <span class="hint upd-last"></span><button class="btn" data-a="recheck">${C.icon('refresh')}<span>Check now</span></button>
        </div>
        <p class="hint upd-privacy">Cutroom only asks GitHub for its public list of releases — nothing about you or your projects is sent. Installers are downloaded from this project's GitHub releases and checked against GitHub's checksum before they run.</p>
      </div>`, { cls: 'wide upd-modal', onClose: () => { U._paint = null; } });
    el.querySelectorAll('[data-p]').forEach((i) => { i.checked = !!pref[i.dataset.p]; i.onchange = () => { pref[i.dataset.p] = i.checked; save(); render(); }; });
    const main = el.querySelector('.upd-main');
    const paint = () => {
      const r = U.state;
      el.querySelector('.upd-last').textContent = 'Last checked ' + ago(pref.last);
      if (!r) return;
      const cur = r.current || current || '?';
      let h = '';
      if (!r.ok) {
        h += `<div class="upd-card off"><div class="upd-row"><div class="upd-ico">${C.icon('wifi')}</div><div><b>Couldn't reach GitHub</b><p class="hint">${C.esc(r.error || '')}. You're on Cutroom ${C.esc(cur)}. Check your internet connection and try again.</p></div></div></div>`;
      } else if (r.available) {
        const L = r.latest, a = L.asset, skipped = pref.skip === L.version;
        let act = '';
        if (dl && dl.path) act = `<button class="btn primary" data-a="install">${C.icon('refresh')}<span>Install now & restart</span></button><span class="hint">Your work is saved first. The installer runs quietly and Cutroom opens again by itself.</span>`;
        else if (dl && dl.got != null && !dl.error) act = `<div class="upd-bar"><i style="width:${dl.total ? (dl.got / dl.total) * 100 : 0}%"></i></div><span class="hint">${mb(dl.got)}${dl.total ? ' of ' + mb(dl.total) : ''}</span><button class="btn" data-a="cancel">Cancel</button>`;
        else if (a && r.windows) act = `<button class="btn primary" data-a="download">${C.icon('import')}<span>Download & install (${mb(a.size)})</span></button><button class="btn" data-a="page">Open on GitHub</button>${skipped ? '' : '<button class="btn ghost" data-a="skip">Skip this version</button>'}`;
        else act = `<button class="btn primary" data-a="page">${C.icon('import')}<span>Get it on GitHub</span></button>${skipped ? '' : '<button class="btn ghost" data-a="skip">Skip this version</button>'}`;
        if (dl && dl.error) act = `<span class="hint warn">${C.esc(dl.error)}</span>` + act;
        h += `<div class="upd-card new"><div class="upd-row"><div class="upd-ico">${C.icon('sparkles')}</div><div><small>New version${L.published ? ' · ' + C.esc(day(L.published)) : ''}</small><b>Cutroom ${C.esc(L.version)} is out</b><p class="hint">You have ${C.esc(cur)}.${skipped ? ' You chose to skip this one.' : ''}</p></div></div>
          <div class="upd-act">${act}</div><div class="upd-notes">${U.md(L.notes)}</div></div>`;
      } else {
        h += `<div class="upd-card ok"><div class="upd-row"><div class="upd-ico">${C.icon('check')}</div><div><b>You have the newest Cutroom</b><p class="hint">Version ${C.esc(cur)}${r.latest && r.latest.published ? ' · released ' + C.esc(day(r.latest.published)) : ''}</p></div></div>
          ${r.mine && r.mine.notes ? `<details class="upd-more"><summary>What's new in ${C.esc(cur)}</summary><div class="upd-notes">${U.md(r.mine.notes)}</div></details>` : ''}</div>`;
      }
      if (r.ok && pref.soon) {
        if (r.upcoming) {
          const S = r.upcoming;
          h += `<div class="upd-card soon"><div class="upd-row"><div class="upd-ico">${C.icon('clock')}</div><div><small>Coming soon${S.updated ? ' · updated ' + C.esc(day(S.updated)) : ''}</small><b>Cutroom ${C.esc(S.version)} is on its way</b>
            <p class="hint">${S.state === 'tested' ? 'It passed its Windows tests and is being finished.' : 'It is being tested right now.'} It isn't ready to install yet — Cutroom will tell you the moment it is.</p></div></div>
            <details class="upd-more" ${opts.soon ? 'open' : ''}><summary>See what's coming</summary><div class="upd-notes">${U.md(S.notes)}</div></details>
            <div class="upd-act"><button class="btn ghost" data-a="soonpage">Follow it on GitHub</button></div></div>`;
        } else h += `<div class="upd-card quiet"><div class="upd-row"><div class="upd-ico">${C.icon('clock')}</div><div><b>Nothing new in testing right now</b><p class="hint">When the next version passes its tests it shows up here (and on the GitHub Releases page) as “Coming soon”.</p></div></div></div>`;
      }
      main.innerHTML = h; wireLinks(main);
      const on = (a, fn) => { const b = main.querySelector(`[data-a=${a}]`); if (b) b.onclick = fn; };
      on('download', () => U.download());
      on('cancel', () => U.cancel());
      on('install', () => U.install());
      on('page', () => r.latest && window.open(r.latest.url));
      on('soonpage', () => r.upcoming && window.open(r.upcoming.url));
      on('skip', () => { pref.skip = r.latest.version; save(); render(); });
    };
    U._paint = paint;
    el.querySelector('[data-a=recheck]').onclick = async (e) => { e.currentTarget.disabled = true; await U.check(true); e.currentTarget.disabled = false; paint(); };
    if (U.state && Date.now() - pref.last < 60000 && !opts.refresh) paint(); else { await U.check(true); paint(); }
  };

  // ---- "What's new" after an update
  U.whatsNew = async (force) => {
    const cur = current || (await N.info().catch(() => ({}))).version;
    const mineOf = () => (U.state && U.state.ok && U.state.mine && U.state.mine.version === cur ? U.state.mine.notes : pref.cache && pref.cache.mine && pref.cache.mine.version === cur ? pref.cache.mine.notes : null);
    let notes = mineOf();
    if (!notes && force) { await U.check(true); notes = mineOf(); }
    if (!notes) { if (force) C.toast('Release notes for this version are on the GitHub Releases page', 'info'); return false; }
    // only the section about this version
    const mm = cur.split('.').slice(0, 2).join('\\.');
    const m = notes.match(new RegExp(`##\\s*What's new in ${mm}(?:\\.\\d+)?\\b[\\s\\S]*?(?=\n##\\s|$)`, 'i'));
    const { el } = C.modal(`<div class="modal-head"><h2>${C.icon('sparkles')} What's new in Cutroom ${C.esc(cur)}</h2><button class="icon-btn" data-close>${C.icon('x')}</button></div>
      <div class="modal-body"><div class="upd-notes big">${U.md(m ? m[0].replace(/^##[^\n]*\n/, '') : notes)}</div></div>
      <div class="modal-foot"><button class="btn primary" data-close>Let's go</button></div>`, { cls: 'wide upd-modal' });
    wireLinks(el);
    return true;
  };

  // ---- start-up
  setTimeout(async () => {
    const info = await N.info().catch(() => null);
    current = info && info.version;
    const updated = pref.seenVersion && current && pref.seenVersion !== current;
    if (pref.auto) await U.check(false); else render();
    if (current && pref.seenVersion !== current) {
      pref.seenVersion = current; save();
      if (updated && C.notices) C.notices.push({ id: 'now:' + current, kind: 'info', title: `You're on Cutroom ${current}`, text: 'See what changed in this version.', act: 'whatsnew', actLabel: "What's new" });
      if (updated && !C.modalOpen()) U.whatsNew(false);
    }
  }, +(localStorage.getItem('cutroom.updDelay') || 5000));
  // keep looking while Cutroom stays open (every 3 hours), so the news arrives without restarting
  setInterval(() => { if (pref.auto && Date.now() - pref.last > 3 * 3600e3) U.check(false); }, 20 * 60e3);
})(window.C);
