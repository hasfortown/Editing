/* Cutroom — the status bar along the bottom: is my work saved, what am I editing, and what's going on
   (Claude, live collaboration, updates). Everything in it is clickable. */
(function (C) {
  const SB = (C.statusBar = {});
  let el = null;
  const esc = (s) => C.esc(s);
  const item = (key, icon, html, tip, cls = '') => `<button class="sb-item ${cls}" data-k="${key}" data-tip="${esc(tip)}">${icon ? C.icon(icon) : ''}<span>${html}</span></button>`;

  function paint() {
    if (!el) return;
    const p = C.project, s = p.settings, U = C.UI;
    const live = C.collab && C.collab.mode && C.collab.mode !== 'off';
    const save = !U.filePath ? (C.allClips().length ? ['auto', 'Autosaved', 'Not saved to a file yet — Ctrl+S saves it'] : ['', 'New project', 'Ctrl+S saves the project']) : U.dirty ? ['dirty', 'Unsaved changes', 'Ctrl+S saves'] : ['ok', 'Saved', U.filePath];
    const n = C.allClips().length, sel = C.selection.size;
    const left = [
      `<button class="sb-item sb-save ${save[0]}" data-k="save" data-tip="${esc(save[2])}"><i class="sb-dot"></i><span>${save[1]}</span></button>`,
      item('canvas', 'film', `${s.width}×${s.height} · ${s.fps} fps`, 'Canvas size and frame rate — click to change'),
      item('length', 'clock', C.fmtTC(C.duration(), s.fps).replace(/^00:/, ''), 'Length of the edit'),
      item('clips', 'layers', `${n} clip${n === 1 ? '' : 's'}${sel ? ` · <b>${sel} selected</b>` : ''}`, sel ? 'Esc clears the selection' : 'Clips on the timeline'),
    ];
    const right = [];
    const cs = C.claude && C.claude.state;
    if (cs) {
      const connected = [...(C.claude.clients || new Map()).values()].some((t) => Date.now() - t < 10 * 60e3);
      const label = C.claude.working ? `Claude: ${esc(C.claude.working)}` : !cs.enabled ? 'Claude: off' : connected ? `Claude: connected` : 'Claude: ready';
      right.push(item('claude', 'sparkles', label, 'Let Claude help you edit', 'sb-claude ' + (C.claude.working ? 'busy' : cs.enabled ? (connected ? 'live' : 'on') : 'off')));
    }
    if (live) { const k = C.collab.peers ? C.collab.peers().length : 0; right.push(item('collab', 'users', `Live · ${k + 1} ${k ? 'people' : 'person'}`, 'Live collaboration', 'sb-live')); }
    const us = C.updates && C.updates.state;
    if (us && us.ok && us.available) right.push(item('update', 'import', `Update ${esc(us.latest.version)}`, 'A new Cutroom is out', 'sb-new'));
    else if (us && us.ok && us.upcoming && C.updates.pref && C.updates.pref.soon) right.push(item('update', 'clock', `${esc(us.upcoming.version)} coming soon`, 'See what is coming next', 'sb-soon'));
    if (us && us.current) right.push(item('about', '', `v${esc(us.current)}`, us.ok && !us.available ? 'Cutroom is up to date' : 'Cutroom version', 'sb-ver'));
    el.innerHTML = `<div class="sb-l">${left.join('')}</div><div class="sb-r">${right.join('')}</div>`;
    C.fillIcons && C.fillIcons(el);
  }
  const schedule = (() => { let t = null; return () => { if (t) return; t = requestAnimationFrame(() => { t = null; paint(); }); }; })();

  SB.init = () => {
    const app = document.getElementById('app'); if (!app || document.getElementById('statusBar')) return;
    el = C.h('<footer class="statusbar" id="statusBar"></footer>');
    app.appendChild(el);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-k]'); if (!b) return;
      ({
        save: () => C.app.save(),
        canvas: () => { C.select([]); C.inspector && C.inspector.render(true); },
        length: () => C.tl.fit(),
        clips: () => (C.selection.size ? C.select([]) : C.ops.selectAll()),
        claude: () => C.claude.open(),
        collab: () => C.collabUI.open(),
        update: () => C.updates.open({ soon: !(C.updates.state && C.updates.state.available) }),
        about: () => C.updates.open(),
      }[b.dataset.k] || (() => {}))();
    });
    ['change', 'select', 'dirty', 'media', 'claude', 'updates', 'collab'].forEach((ev) => C.on(ev, schedule));
    setInterval(schedule, 20000);
    paint();
  };
})(window.C);
