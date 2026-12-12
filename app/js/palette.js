/* Cutroom — command palette (Ctrl+K) */
(function (C) {
  const PL = (C.palette = {});
  PL.commands = () => {
    const A = C.app, O = C.ops;
    const sel = C.selectedClips(); const p = C.primary();
    const list = [
      ['New project', 'Ctrl+N', () => A.newProject()], ['Open project…', 'Ctrl+O', () => A.open()], ['Save', 'Ctrl+S', () => A.save()], ['Save as…', 'Ctrl+Shift+S', () => A.save(true)],
      ['Home screen', '', () => C.home.show()], ['Version history…', '', () => C.versions.open()], ['Focus mode', '`', () => C.focusMode.toggle()], ['Split at scene changes', '', () => C.smart.scenes()], ['Even out volume', '', () => C.smart.loudness()], ['Import media…', 'Ctrl+I', () => A.importDialog()], ['Export video…', 'Ctrl+E', () => C.exporter.open('video')], ['Export audio…', '', () => C.exporter.open('audio')],
      ['Share project package…', '', () => C.share.pack()], ['Collaborate…', '', () => C.collabUI.open()], ['Record voiceover', 'R', () => C.recorder.open()],
      ['Claude: let Claude help you edit…', '', () => C.claude.open()], ['Claude: look only', '', () => C.claude.setMode('look').then(() => C.toast('Claude can look but not change anything', 'info', 1800))], ['Claude: ask me before each change', '', () => C.claude.setMode('ask').then(() => C.toast('Claude will ask before each change', 'info', 1800))], ['Claude: can edit', '', () => C.claude.setMode('edit').then(() => C.toast('Claude can edit (each change is one undo step)', 'info', 1800))], ['Claude: switch off', '', () => C.claude.setEnabled(false).then(() => C.toast('Claude is switched off', 'info', 1800))],
      ['Effect Studio', '', () => C.presets.studio()], ['Photo editor', '', () => C.setMode('photo')], ['Video editor', '', () => C.setMode('video')], ['New image (photo editor)', '', () => { C.setMode('photo'); C.photoPanels.newDialog(); }], ['Edit current frame in Photo editor', '', () => C.photoPanels.editVideoFrame()], ['Add effect…', '', () => C.presets.picker(sel)], ['Import effect presets…', '', () => C.presets.importPresets()], ['Export my effect presets…', '', () => C.presets.exportPresets(C.presets.user, 'My Cutroom presets')],
      ['Add text', 'T', () => C.act('Add text', () => { const c = O.addText(null); C.select([c.id]); C.emit('focusText'); })],
      ['Split at playhead', 'S', () => O.splitAtPlayhead()], ['Delete selection', 'Del', () => O.deleteSelected(false)], ['Ripple delete', 'Shift+Del', () => O.deleteSelected(true)],
      ['Duplicate', 'Ctrl+D', () => O.duplicate()], ['Copy', 'Ctrl+C', () => O.copy()], ['Paste', 'Ctrl+V', () => O.paste()], ['Select all', 'Ctrl+A', () => O.selectAll()], ['Deselect all', 'Esc', () => C.select([])],
      ['Group selected clips', 'Ctrl+G', () => O.group()], ['Ungroup', 'Ctrl+Shift+G', () => O.ungroup()], ['Rename clip', 'F2', () => O.rename()],
      ['Select everything after playhead', '', () => O.selectAfter(C.UI.playhead, null)],
      ['Detach audio', '', () => O.detachAudio(p)], ['Freeze frame', '', () => C.$('#tlFreeze').click()], ['Picture-in-picture', '', () => p && O.pip(p)], ['Make a Short (camera + gameplay, 9:16)', '', () => C.shorts.open(p)], ['Stabilize shaky video', '', () => C.fxTools.open(p, 'stabilize')], ['Smooth slow motion', '', () => C.fxTools.open(p, 'slowmo')], ['Reverse clip', '', () => C.fxTools.open(p, 'reverse')], ['Remove a logo / watermark', '', () => C.fxTools.open(p, 'delogo')], ['Remove black bars', '', () => C.fxTools.open(p, 'blackbars')], ['Clean up grainy video', '', () => C.fxTools.open(p, 'denoise')], ['Studio voice (clean up speech)', '', () => C.fxTools.open(p, 'studio')], ['Find the best frame (thumbnail)', '', () => C.fxTools.open(p, 'thumbnail')], ['Save clip as GIF', '', () => C.fxTools.open(p, 'gif')], ['Fix & enhance…', '', () => C.fxTools.open(p)],
      ['Save effects as preset…', '', () => p && C.presets.saveFromClip(p)], ['Add marker', 'M', () => O.addMarker()], ['Combine selected clips', 'Ctrl+J', () => O.combine()], ['Trim start to playhead', 'Q', () => O.trimTo('start')], ['Trim end to playhead', 'W', () => O.trimTo('end')], ['Remove gaps', '', () => O.removeGaps()], ['Toggle: video sound on its own audio layer', '', () => C.cutting.setSplitAudio(!C.cutting.splitAudio)], ['Detect beats in selected music', '', () => { const a = C.selectedClips().find((x) => C.hasAudio(x)) || Object.values(C.project.clips).find((x) => x.kind === 'audio'); if (a) C.beats.detect(a, 4); else C.toast('Add some music first', 'info'); }], ['Cut clips on markers (beat sync)', '', () => { const s = C.selectedClips().filter((x) => x.kind !== 'audio'); C.beats.splitAtMarkers(s.length ? s : Object.values(C.project.clips).filter((x) => x.kind === 'video' || x.kind === 'image')); }], ['Clear beat markers', '', () => C.beats.clear()], ['Motion tracking (selected video)', '', () => { const v = C.selectedClips().find((x) => x.kind === 'video'); if (!v) return C.toast('Select a video clip first', 'info'); C.emit('inspectTab', 'track'); }],
      ['Set in point', 'I', () => C.tl.setRange('in')], ['Set out point', 'O', () => C.tl.setRange('out')], ['Clear in/out', 'Alt+X', () => C.tl.clearRange()],
      ['Toggle loop playback', '', () => C.$('#btnLoop').click()], ['Toggle snapping', 'N', () => C.$('#tlSnap').click()], ['Toggle ripple editing', '', () => C.$('#tlRipple').click()],
      ['Zoom timeline to fit', 'Shift+Z', () => C.tl.fit()], ['Blade tool', 'B', () => A.setTool('blade')], ['Selection tool', 'V', () => A.setTool('select')],
      ['Save current frame as PNG', '', () => C.exporter.snapshot()], ['Add video track', '', () => C.act('Add track', () => { C.addTrack('video'); C.renumberTracks(); })], ['Add audio track', '', () => C.act('Add track', () => { C.addTrack('audio'); C.renumberTracks(); })],
      ['Auto captions', '', () => C.captions.open()], ['Remove silences (jump cuts)', '', () => C.smart.silences()], ['Edit by transcript', '', () => C.smart.transcriptEditor()], ['Auto-duck music under speech', '', () => C.smart.duck()], ['Link selected clips', 'Ctrl+L', () => O.link()], ['Unlink selected clips', 'Ctrl+Shift+L', () => O.unlink()], ['Keyboard shortcuts', '?', () => A.showShortcuts()], ['Check for updates', '', () => C.updates.open({ refresh: true })], ['What\'s coming soon (next version)', '', () => C.updates.open({ refresh: true, soon: true })], ['What\'s new in this version', '', () => C.updates.whatsNew(true)], ['Edit a keyframe curve', '', () => C.curveEditor.open({ title: 'Curve gallery' })], ['Undo history', 'H', () => C.qol.history()], ['Copy style', 'Ctrl+Alt+C', () => C.qol.copyStyle()], ['Paste style…', 'Ctrl+Alt+V', () => C.qol.pasteDialog()],
      ['Fit to frame', 'F', () => C.qol.frame('fit')], ['Fill frame', 'Shift+F', () => C.qol.frame('fill')], ['Centre clip', '', () => C.qol.frame('center')], ['Crop…', '', () => p && C.crop.start(p)], ['Appearance & themes', '', () => C.theme.open()],
      ...C.theme.PRESETS.map((t) => [`Theme: ${t.name}`, '', () => C.theme.use(t.id)]), ['Theme: surprise me 🎲', '', () => C.toast('🎲 ' + C.theme.surprise(), 'ok', 1600)], ['Accent glow on/off', '', () => { C.theme.cfg.glow = !C.theme.cfg.glow; C.theme.apply(); }], ['Interface bigger', '', () => C.theme.zoomBy(0.05)], ['Interface smaller', '', () => C.theme.zoomBy(-0.05)], ['Interface size 100%', '', () => C.theme.zoomBy(0)],
      ['Edit styles (velocity, phonk, hype…)', '', () => C.editStyles.open()], ...C.editStyles.STYLES.map((s) => [`Edit style: ${s.name}`, s.icon, () => C.editStyles.apply(s.id)]),
      ...C.speedRamp.PRESETS.map((r) => [`Speed ramp: ${r.name}`, '', () => C.speedRamp.apply(C.selectedClips(), r.id)]), ['Remove speed ramp', '', () => C.speedRamp.remove(C.selectedClips())],
      ...C.pro.ws.LIST.map((w, i) => [`Workspace: ${w.name}`, `Alt+${i + 1}`, () => C.pro.ws.set(w.id)]),
      ['Video scopes on/off', '', () => C.pro.scopes.show()], ['Safe zones on/off', '', () => C.pro.safe.toggle()], ['Pace check', 'P', () => C.pro.pace.toggle()],
      ['Track select forward tool', 'A', () => A.setTool('trackfwd')], ['Slip tool', 'Y', () => A.setTool('slip')], ['Slide tool', 'U', () => A.setTool('slide')], ['Rate stretch tool', 'Shift+R', () => A.setTool('stretch')],
      ...C.fx.OVERLAYS.flatMap(([, l]) => l).map((o) => [`Overlay: ${o.name}`, o.icon, () => C.presets.applyRef('ov:' + o.id, [])]),
      ...C.geo.SHAPES.map(([k, l]) => [`Shape: ${l}`, '', () => C.act('Add shape', () => { const c = C.ops.addShape(k); C.select([c.id]); })]),
      ...['Media', 'Text', 'Stickers', 'Effects', 'Transitions', 'Filters', 'Elements'].map((n) => [`Show ${n} panel`, '', () => C.library.show(n.toLowerCase())]),
      ...Object.keys(C.ASPECTS).map((a) => [`Canvas ${a}`, '', () => C.setAspect(a)]),
      ...C.fx.DEFS.map((d) => [`Effect: ${d.name}`, d.icon, () => C.presets.applyRef('fx:' + d.id, sel.filter((c) => c.kind !== 'audio' && c.kind !== 'effect'))]),
      ...C.presets.all().map((pr) => [`Preset: ${pr.name}`, '★', () => C.presets.applyRef('preset:' + pr.id, sel.filter((c) => c.kind !== 'audio' && c.kind !== 'effect'))]),
      ...C.TRANSITIONS.map((t) => [`Transition: ${t.name}`, '', () => { const v = sel.filter((c) => c.kind !== 'audio'); if (!v.length) return C.toast('Select a clip first', 'info'); C.act('Add transition', () => O.setTransition(v, t.id)); }]),
    ];
    return list.map(([label, key, run]) => ({ label, key, run }));
  };
  const score = (label, q) => {
    const l = label.toLowerCase(); if (!q) return 1;
    if (l.startsWith(q)) return 100; const i = l.indexOf(q); if (i >= 0) return 80 - i;
    let j = 0, s = 0; for (const ch of l) { if (ch === q[j]) { j++; s += 2; } } return j === q.length ? s : 0;
  };
  PL.open = () => {
    const cmds = PL.commands(); let idx = 0, items = cmds;
    const { el, close } = C.modal(`<div class="palette"><div class="pal-in">${C.icon('search')}<input id="palQ" placeholder="Type a command, effect, preset…" spellcheck="false"><span class="kbd">Esc</span></div><div class="pal-list" id="palL"></div></div>`, { cls: 'pal-modal' });
    const q = el.querySelector('#palQ'), L = el.querySelector('#palL');
    const render = () => {
      const s = q.value.trim().toLowerCase();
      items = cmds.map((c) => ({ c, s: score(c.label, s) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 60).map((x) => x.c);
      idx = Math.min(idx, Math.max(0, items.length - 1));
      L.innerHTML = items.map((c, i) => `<div class="pal-item ${i === idx ? 'on' : ''}" data-i="${i}"><span>${C.esc(c.label)}</span><span class="k">${C.esc(c.key || '')}</span></div>`).join('') || '<div class="hint" style="padding:14px">No matching commands</div>';
      const on = L.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const run = (i) => { const c = items[i]; if (!c) return; close(); setTimeout(() => c.run(), 0); };
    q.addEventListener('input', () => { idx = 0; render(); });
    q.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'ArrowDown') { idx = Math.min(items.length - 1, idx + 1); render(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { idx = Math.max(0, idx - 1); render(); e.preventDefault(); }
      else if (e.key === 'Enter') run(idx);
      else if (e.key === 'Escape') close();
    });
    L.addEventListener('click', (e) => { const it = e.target.closest('.pal-item'); if (it) run(+it.dataset.i); });
    render(); setTimeout(() => q.focus(), 20);
  };
})(window.C);
