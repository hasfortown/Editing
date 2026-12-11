/* Cutroom — notices: the bell in the top bar (a short list of what's new), a banner under the top bar for big news
   (a new version is out / coming soon / ready to install), and alerts outside the window: a Windows notification
   and a badge on the taskbar button. */
(function (C) {
  const N = window.native;
  const NT = (C.notices = { last: null });
  const LS = 'cutroom.notices', LSB = 'cutroom.bannersClosed';
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (_) { return d; } };
  let items = load(LS, []);
  let closed = load(LSB, []);
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(items.slice(0, 30))); localStorage.setItem(LSB, JSON.stringify(closed.slice(-40))); } catch (_) {} };
  const esc = (s) => C.esc(s);
  const ACT = {};
  NT.action = (name, fn) => { ACT[name] = fn; };
  const run = (name) => { const f = ACT[name]; if (f) f(); };
  const ICON = { new: 'sparkles', soon: 'clock', ready: 'refresh', info: 'info', claude: 'sparkles' };
  const ago = (t) => { const s = (Date.now() - t) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago'; const d = Math.floor(s / 86400); return d === 1 ? 'yesterday' : d + ' days ago'; };

  // ---------- the list behind the bell ----------
  // n: { id, kind: new|soon|ready|info, title, text, act, actLabel } — the same id only updates the entry
  NT.push = (n) => {
    const old = items.find((x) => x.id === n.id);
    if (old) Object.assign(old, n);
    else items.unshift(Object.assign({ at: Date.now(), read: false }, n));
    items = items.slice(0, 30); save(); paint();
    return !old;
  };
  NT.remove = (test) => { const before = items.length; items = items.filter((x) => !(typeof test === 'function' ? test(x) : x.id === test)); if (items.length !== before) { save(); paint(); } };
  NT.list = () => items.slice();
  NT.unread = () => items.filter((x) => !x.read).length;
  NT.readAll = () => { items.forEach((x) => { x.read = true; }); save(); paint(); };

  let btn = null, panel = null;
  function paint() {
    if (!btn) return;
    const n = NT.unread();
    btn.classList.toggle('has', n > 0);
    btn.querySelector('.nt-count').textContent = n > 9 ? '9+' : n ? String(n) : '';
    btn.dataset.tip = n ? `${n} new notice${n === 1 ? '' : 's'}` : 'Notices';
    if (panel) fillPanel();
  }
  function fillPanel() {
    panel.innerHTML = `<div class="nt-head"><b>Notices</b>${items.some((x) => !x.read) ? '<button class="nt-link" data-a="read">Mark all read</button>' : ''}</div>
      <div class="nt-list">${items.length ? items.map((x) => `<div class="nt-item ${x.kind || 'info'} ${x.read ? '' : 'unread'}" data-id="${esc(x.id)}">
        <div class="nt-ico">${C.icon(ICON[x.kind] || 'info')}</div>
        <div class="nt-txt"><b>${esc(x.title)}</b>${x.text ? `<span>${esc(x.text)}</span>` : ''}<small>${ago(x.at)}</small>${x.act ? `<button class="btn sm" data-act="${esc(x.act)}">${esc(x.actLabel || 'Open')}</button>` : ''}</div>
        <button class="nt-x" data-x="${esc(x.id)}" data-tip="Remove">${C.icon('x')}</button></div>`).join('') : `<div class="nt-empty">${C.icon('check')}<b>You're all caught up</b><span>New versions and other news show up here.</span></div>`}</div>
      <div class="nt-foot"><button class="nt-link" data-a="updates">${C.icon('import')}Updates & notifications…</button></div>`;
    panel.onclick = (e) => {
      const a = e.target.closest('[data-a]'), act = e.target.closest('[data-act]'), x = e.target.closest('[data-x]');
      if (x) { e.stopPropagation(); NT.remove(x.dataset.x); return; }
      if (a && a.dataset.a === 'read') { NT.readAll(); return; }
      if (a && a.dataset.a === 'updates') { closePanel(); run('updates'); return; }
      if (act) { closePanel(); run(act.dataset.act); }
    };
  }
  function openPanel() {
    if (panel) return closePanel();
    panel = C.h('<div class="nt-panel"></div>');
    document.body.appendChild(panel); fillPanel();
    const r = btn.getBoundingClientRect();
    panel.style.top = r.bottom + 8 + 'px';
    panel.style.left = Math.max(8, Math.min(innerWidth - panel.offsetWidth - 8, r.right - panel.offsetWidth + 14)) + 'px';
    setTimeout(() => { NT.readAll(); }, 1200); // seen
    setTimeout(() => document.addEventListener('mousedown', outside, true), 0);
  }
  function closePanel() { if (panel) { panel.remove(); panel = null; } document.removeEventListener('mousedown', outside, true); }
  const outside = (e) => { if (panel && !panel.contains(e.target) && !btn.contains(e.target)) closePanel(); };
  NT.open = openPanel;
  NT.close = closePanel;

  // ---------- the banner ----------
  // b: { id, kind, title, text, buttons: [{ label, act, primary }] } — closing it hides that one for good
  let banner = null;
  NT.banner = (b) => {
    if (closed.includes(b.id)) return false;
    if (banner && banner.dataset.id === b.id) return true;
    NT.hideBanner(true);
    banner = C.h(`<div class="nt-banner ${b.kind || 'info'}" data-id="${esc(b.id)}" role="status">
      <div class="nb-ico">${C.icon(ICON[b.kind] || 'info')}</div>
      <div class="nb-txt"><b>${esc(b.title)}</b>${b.text ? `<span>${esc(b.text)}</span>` : ''}</div>
      <div class="nb-btns">${(b.buttons || []).map((x, i) => `<button class="btn sm ${x.primary ? 'primary' : ''}" data-i="${i}">${esc(x.label)}</button>`).join('')}</div>
      <button class="nb-x" data-tip="Not now">${C.icon('x')}</button></div>`);
    document.body.appendChild(banner);
    banner.onclick = (e) => {
      const x = e.target.closest('[data-i]');
      if (x) { const it = b.buttons[+x.dataset.i]; NT.hideBanner(); run(it.act); return; }
      if (e.target.closest('.nb-x')) NT.hideBanner();
    };
    return true;
  };
  // remember = true: closed by the person (don't show this one again)
  NT.hideBanner = (silent) => {
    if (!banner) return;
    if (!silent) { closed.push(banner.dataset.id); save(); }
    const b = banner; banner = null; b.classList.add('out'); setTimeout(() => b.remove(), 260);
  };
  NT.bannerId = () => (banner ? banner.dataset.id : null);

  // ---------- outside the window ----------
  // a Windows notification — only when the person isn't looking at Cutroom (otherwise the banner is enough)
  NT.os = async ({ title, body, tag, force }) => {
    if (!force && document.hasFocus()) return false;
    NT.last = { title, body, tag, at: Date.now() };
    try { const r = await N.alertNotify({ title, body, tag }); return r && r.ok; } catch (_) { return false; }
  };
  // a small badge on the taskbar button (Windows), dock badge (Mac)
  let badgeOn = null;
  NT.badge = (on, text = 'A new Cutroom is out') => {
    if (!N.alertBadge || badgeOn === !!on) return;
    badgeOn = !!on;
    if (!on) { N.alertBadge(null); return; }
    const cv = document.createElement('canvas'); cv.width = cv.height = 32; const x = cv.getContext('2d');
    const acc = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#19d3c5';
    x.fillStyle = acc; x.beginPath(); x.arc(16, 16, 15, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#ffffff'; x.lineWidth = 4; x.lineCap = 'round'; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(16, 8); x.lineTo(16, 22); x.moveTo(10, 16.5); x.lineTo(16, 22.5); x.lineTo(22, 16.5); x.stroke();
    N.alertBadge({ png: cv.toDataURL('image/png'), text, flash: true });
  };
  NT.badgeOn = () => !!badgeOn;

  NT.init = () => {
    const anchor = document.getElementById('btnTheme');
    if (anchor && !document.getElementById('btnBell')) {
      btn = C.h(`<button class="icon-btn nt-bell" id="btnBell" data-tip="Notices">${C.icon('bell')}<i class="nt-count"></i></button>`);
      anchor.parentNode.insertBefore(btn, anchor);
      btn.onclick = (e) => { e.stopPropagation(); openPanel(); };
    }
    N.onAlertClick && N.onAlertClick((tag) => run(tag || 'updates'));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && panel) closePanel(); });
    paint();
  };
})(window.C);
