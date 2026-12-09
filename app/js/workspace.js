/* Cutroom — focus mode (just the player and the timeline) and version history (a copy of your project every time
   you save and every few minutes of work, with a picture of each, restorable in one click). */
(function (C) {
  const N = window.native, esc = C.esc;

  // ---------- focus mode ----------
  const FM = (C.focusMode = { on: false });
  FM.toggle = (v) => {
    FM.on = v == null ? !FM.on : !!v;
    document.body.classList.toggle('focus-mode', FM.on);
    const b = C.$('#btnFocus'); if (b) b.classList.toggle('on', FM.on);
    requestAnimationFrame(() => { try { C.engine.layout(); C.tl.render(); } catch (_) {} });
    let seen = false; try { seen = !!localStorage.getItem('cutroom.focusTip'); localStorage.setItem('cutroom.focusTip', '1'); } catch (_) {}
    if (FM.on && !seen) C.toast('Focus mode — press ` (the key under Esc) to bring the panels back', 'info', 3600);
  };

  // ---------- version history ----------
  const V = (C.versions = {});
  const keyOf = () => C.project.id || C.UI.filePath || 'untitled';
  let lastSig = '', lastAt = 0;
  const sig = () => `${C.history.undo.length}|${C.history.redo.length}|${Object.keys(C.project.clips).length}|${C.duration().toFixed(2)}|${C.project.name}`;
  const thumb = () => {
    try {
      const src = C.$('#previewCanvas'); if (!src || !src.width) return null;
      const cv = document.createElement('canvas'); const w = 192, h = Math.round(192 * (src.height / src.width)) || 108; cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(src, 0, 0, w, h); return cv.toDataURL('image/jpeg', 0.7);
    } catch (_) { return null; }
  };
  V.snapshot = async (label = 'Auto-save', note = '') => {
    if (!C.allClips().length && label !== 'Named') return null;
    const meta = { label, note: String(note || '').slice(0, 60), name: C.project.name, clips: C.allClips().length, dur: C.duration(), thumb: thumb() };
    const r = await N.versionsSave(keyOf(), meta, C.serialize()).catch(() => null);
    lastSig = sig(); lastAt = Date.now();
    return r;
  };
  // every few minutes of real work, quietly keep a copy
  setInterval(() => {
    if (!C.project || C.mode !== 'video' || !C.allClips().length) return;
    if (C.collab && C.collab.mode === 'guest') return;
    if (sig() !== lastSig && Date.now() - lastAt > 4 * 60 * 1000) V.snapshot('Auto-save');
  }, 60 * 1000);

  const when = (ts) => {
    const d = new Date(ts), now = new Date(), s = (now - d) / 1000;
    const hm = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (s < 60) return 'Just now'; if (s < 3600) return `${Math.floor(s / 60)} min ago · ${hm}`;
    if (d.toDateString() === now.toDateString()) return `Today ${hm}`;
    const y = new Date(now); y.setDate(now.getDate() - 1); if (d.toDateString() === y.toDateString()) return `Yesterday ${hm}`;
    return d.toLocaleDateString([], { day: 'numeric', month: 'short' }) + ' ' + hm;
  };
  const BADGE = { Saved: ['💾', 'saved'], 'Auto-save': ['⏱️', 'auto'], 'Before restore': ['↩️', 'restore'], Named: ['📌', 'named'] };
  V.open = async () => {
    const { el, close } = C.modal(`<div class="modal-head"><h2>${C.icon('clock')} Version history</h2><button class="icon-btn" data-close>${C.icon('x')}</button></div>
      <div class="modal-body vh-body">
        <p class="hint" style="margin-top:0">Cutroom keeps a copy of <b>${esc(C.project.name)}</b> every time you save and every few minutes while you work — the last 40. Restoring is safe: your current version is kept too.</p>
        <div class="vh-top"><input class="text-input" id="vhNote" maxlength="60" placeholder="Name this moment, e.g. “Before colour grade”"><button class="btn primary" id="vhSave">📌 Save a version now</button></div>
        <div class="vh-list" id="vhList"><div class="hint">Loading…</div></div>
      </div>`, { cls: 'wide' });
    const listEl = el.querySelector('#vhList'), note = el.querySelector('#vhNote');
    note.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') el.querySelector('#vhSave').click(); });
    const draw = async () => {
      const list = await N.versionsList(keyOf()).catch(() => []);
      if (!list.length) { listEl.innerHTML = '<div class="vh-empty">🕰️<b>No versions yet</b><span>Save your project (Ctrl+S) or click “Save a version now” — they’ll show up here.</span></div>'; return; }
      listEl.innerHTML = '';
      for (const v of list) {
        const [ico, cls] = BADGE[v.label] || ['•', 'auto'];
        const row = C.h(`<div class="vh-row"><div class="vh-thumb">${v.thumb ? `<img src="${v.thumb}" alt="">` : C.icon('film')}</div>
          <div class="vh-main"><b>${esc(v.note || v.name || 'Untitled')}</b><small>${when(v.ts)} · ${v.clips} clip${v.clips === 1 ? '' : 's'} · ${C.fmtDur ? C.fmtDur(v.dur || 0) : (v.dur || 0).toFixed(1) + 's'}</small></div>
          <span class="vh-badge ${cls}">${ico} ${esc(v.label === 'Named' ? 'Saved by you' : v.label)}</span>
          <button class="btn small" data-r>Restore</button></div>`);
        row.querySelector('[data-r]').onclick = async () => {
          if (!(await C.confirm('Restore this version?', `Your project goes back to how it was <b>${esc(when(v.ts))}</b>. The way it is now is kept in the history, so you can always come back.`, 'Restore'))) return;
          await V.restore(v.ts); close();
        };
        listEl.appendChild(row);
      }
    };
    el.querySelector('#vhSave').onclick = async () => { const r = await V.snapshot('Named', note.value.trim() || 'Saved version'); note.value = ''; C.toast(r && r.same ? 'Nothing changed since the last version' : '📌 Version saved', 'ok', 1500); draw(); };
    draw();
  };
  V.restore = async (ts) => {
    const text = await N.versionsRead(keyOf(), ts); if (!text) { C.toast('That version could not be read', 'err'); return false; }
    if (C.collab && C.collab.mode === 'guest') { C.toast('Only the host can restore versions in a live session', 'info', 3000); return false; }
    await V.snapshot('Before restore');
    const fp = C.UI.filePath, id = C.project.id;
    C.engine.pause();
    C.loadProjectData(text, fp);
    if (id) C.project.id = id;
    C.app.afterLoad(); C.markDirty();
    C.toast('↩️ Version restored — save (Ctrl+S) to keep it', 'ok', 3200);
    return true;
  };

  V.init = () => {
    // a copy on every save
    const baseSave = C.app.save;
    C.app.save = async (as) => { const ok = await baseSave(as); if (ok) V.snapshot('Saved'); return ok; };
    // focus mode button on the player
    const tools = C.$('.viewer-tools');
    if (tools && !C.$('#btnFocus')) {
      const b = C.h(`<button class="icon-btn" id="btnFocus" data-tip="Focus mode — just the player and timeline ( \` )">${C.icon('focus')}</button>`);
      b.onclick = () => FM.toggle(); tools.insertBefore(b, tools.firstChild);
    }
    document.addEventListener('keydown', (e) => {
      if (e.key !== '`' || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.target.closest('input, textarea, select, [contenteditable]') || C.mode !== 'video' || document.querySelector('.modal-backdrop.show')) return;
      e.preventDefault(); FM.toggle();
    });
  };
})(window.C);
