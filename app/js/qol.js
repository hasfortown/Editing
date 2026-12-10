/* Cutroom — quality of life: copy & paste style, player right-click menu, arrow-key nudging, scrubbable labels,
   maths in number boxes, middle-mouse timeline panning, undo history, fit / fill / centre. */
(function (C) {
  const Q = (C.qol = {});
  let overPlayer = false, scratch = null;

  // ---------- copy / paste style ----------
  const kfOf = (c, pre) => Object.fromEntries(Object.entries(c.kf || {}).filter(([k]) => pre.some((p) => k.startsWith(p))));
  Q.GROUPS = [
    ['effects', 'Effects', (c) => (c.effects || []).length, ['effects'], ['e.']],
    ['color', 'Color & filters', (c) => c.fx || c.grade, ['fx', 'grade'], ['fx.', 'grade.']],
    ['anim', 'In / out animation', (c) => c.anim && (c.anim.in !== 'none' || c.anim.out !== 'none' || c.anim.kenburns), ['anim'], []],
    ['masks', 'Masks', (c) => (c.masks || []).length, ['masks'], ['m.']],
    ['crop', 'Crop', (c) => C.cropOn(c.crop), ['crop', 'cropAspect'], ['crop.']],
    ['styles', 'Layer styles (glow, shadow…)', (c) => c.styles, ['styles'], []],
    ['blend', 'Blend mode', (c) => c.blend && c.blend !== 'source-over', ['blend'], []],
    ['transform', 'Position, size & rotation', (c) => c.t, ['t'], ['t.']],
    ['motion', 'Motion blur & warp', (c) => (c.mblur && c.mblur.on) || (c.warp && c.warp.mode && c.warp.mode !== 'none'), ['mblur', 'warp'], ['warp.']],
    ['puppet', 'Puppet pins', (c) => c.puppet && Object.keys(c.puppet.pins || {}).length, ['puppet'], ['puppet.']],
    ['text', 'Text style (font, colours…)', (c) => c.kind === 'text' && !c.sticker, ['text'], ['text.']],
    ['audio', 'Volume & voice', (c) => C.hasAudio && (c.kind === 'audio' || C.hasAudio(c)), ['volume', 'voice', 'muted'], ['volume']],
  ];
  Q.copyStyle = (c = C.primary()) => {
    if (!c) return C.toast('Select a clip to copy its style', 'info');
    Q.style = C.deep(c); C.toast(`Copied the style of “${c.kind === 'text' ? 'text' : c.name}” — select clips and press Ctrl+Alt+V`, 'ok', 2200);
  };
  Q.pasteStyle = (groups, targets = C.selectedClips()) => {
    const src = Q.style; if (!src) return C.toast('Copy a style first (Ctrl+Alt+C)', 'info');
    targets = targets.filter((c) => c.id !== src.id && c.kind !== 'effect'); if (!targets.length) return C.toast('Select the clips to paste onto', 'info');
    const gs = Q.GROUPS.filter((g) => groups.includes(g[0]));
    C.act('Paste style', () => {
      for (const c of targets) for (const [id, , , keys, kfp] of gs) {
        if (id === 'text' && c.kind !== 'text') continue;
        if (id === 'audio' && !(c.kind === 'audio' || C.hasAudio(c))) continue;
        if ((id === 'effects' || id === 'masks' || id === 'puppet' || id === 'crop' || id === 'styles') && c.kind === 'audio') continue;
        for (const k of keys) {
          if (id === 'text') { const content = c.text.content; c.text = Object.assign(C.deep(src.text), { content }); continue; }
          if (id === 'transform') { const fit = c.t.fit; c.t = Object.assign(C.deep(src.t), { fit }); continue; }
          if (src[k] === undefined) delete c[k]; else c[k] = C.deep(src[k]);
        }
        if (kfp.length) { c.kf = c.kf || {}; for (const k of Object.keys(c.kf)) if (kfp.some((p) => k.startsWith(p))) delete c.kf[k]; Object.assign(c.kf, C.deep(kfOf(src, kfp))); }
      }
    });
    C.toast(`Pasted onto ${targets.length} clip${targets.length > 1 ? 's' : ''}`, 'ok', 1500);
  };
  Q.pasteDialog = () => {
    const src = Q.style; if (!src) return C.toast('Copy a style first (Ctrl+Alt+C)', 'info');
    const avail = Q.GROUPS.filter((g) => g[2](src));
    if (!avail.length) return C.toast('That clip has no style to paste', 'info');
    const last = Q.lastGroups || avail.filter((g) => g[0] !== 'transform').map((g) => g[0]);
    C.modal(`<div class="modal-head"><h2>Paste style</h2><button class="icon-btn" data-close>${C.icon('x')}</button></div>
      <div class="modal-body"><p class="hint" style="margin:0 0 12px">Choose what to copy from “${C.esc(src.kind === 'text' ? 'text' : src.name)}” onto the ${C.selectedClips().length} selected clip(s).</p>
      <div class="ps-list">${avail.map(([id, l]) => `<label class="ph-chk"><input type="checkbox" value="${id}" ${last.includes(id) ? 'checked' : ''}> ${l}</label>`).join('')}</div></div>
      <div class="modal-foot"><button class="btn" data-a="all">Select all</button><span style="flex:1"></span><button class="btn" data-close>Cancel</button><button class="btn primary" data-a="go">Paste</button></div>`);
    const m = C.$('#modal');
    m.querySelector('[data-a=all]').onclick = () => m.querySelectorAll('input').forEach((i) => (i.checked = true));
    m.querySelector('[data-a=go]').onclick = () => { const g = [...m.querySelectorAll('input:checked')].map((i) => i.value); Q.lastGroups = g; C._modalClose(); Q.pasteStyle(g); };
  };

  // ---------- fit / fill / centre ----------
  Q.frame = (mode, list = C.selectedClips()) => {
    list = list.filter((c) => c.kind !== 'audio' && c.kind !== 'effect'); if (!list.length) return;
    const W = C.project.settings.width, H = C.project.settings.height;
    C.act(mode === 'center' ? 'Centre' : mode === 'reset' ? 'Reset transform' : mode === 'fit' ? 'Fit to frame' : 'Fill frame', () => {
      for (const c of list) {
        for (const k of ['t.x', 't.y', 't.scale', 't.rotation']) if (c.kf && mode !== 'center') delete c.kf[k];
        if (c.kf && mode === 'center') { delete c.kf['t.x']; delete c.kf['t.y']; }
        c.t.x = 0.5; c.t.y = 0.5; if (mode === 'center') continue;
        c.t.rotation = 0;
        if (mode === 'reset') { c.t.scale = 1; continue; }
        const sz = C.contentSize(Object.assign({}, c, { t: Object.assign({}, c.t, { fit: c.t.fit }) }), W, H, scratch);
        const k = Object.assign({ l: 0, r: 0, t: 0, b: 0 }, C.cropOn(c.crop) ? c.crop : {});
        const vw = sz.w * (1 - k.l - k.r), vh = sz.h * (1 - k.t - k.b);
        c.t.scale = +(mode === 'fit' ? Math.min(W / vw, H / vh) : Math.max(W / vw, H / vh)).toFixed(4);
        if (C.cropOn(c.crop)) { c.t.x = 0.5 - (((k.l - k.r) / 2) * sz.w * c.t.scale * (c.t.flipH ? -1 : 1)) / W; c.t.y = 0.5 - (((k.t - k.b) / 2) * sz.h * c.t.scale * (c.t.flipV ? -1 : 1)) / H; }
      }
    });
  };

  // ---------- player right-click menu ----------
  function playerMenu(e) {
    if (C.mode !== 'video' || (C.crop && C.crop.activeOn(C.primary()))) return;
    e.preventDefault();
    const hit = (C.preview.hitAll(e) || [])[0];
    if (hit && !C.selection.has(hit.id)) C.select([hit.id]);
    const c = hit || null; const sel = C.selectedClips(); const vis = c && c.kind !== 'audio' && c.kind !== 'effect';
    const tab = (t) => { C.emit('inspectTab', t); };
    const items = c ? [
      { label: 'Fit to frame', icon: 'fit', disabled: !vis, action: () => Q.frame('fit') },
      { label: 'Fill frame', icon: 'fullscreen', disabled: !vis, action: () => Q.frame('fill') },
      { label: 'Centre', icon: 'move', disabled: !vis, action: () => Q.frame('center') },
      { label: 'Reset position & size', icon: 'refresh', disabled: !vis, action: () => Q.frame('reset') },
      '-',
      { label: 'Crop…', icon: 'crop', disabled: !vis || c.kind === 'color', action: () => C.crop.start(c) },
      { label: 'Make a Short…', icon: 'phone', disabled: !(c.kind === 'video' || c.kind === 'image'), action: () => C.shorts.open(c) },
      { label: 'Fix & enhance…', icon: 'wand', action: () => C.fxTools.open(c) },
      { label: 'Draw a rectangle mask', icon: 'mask', disabled: !vis, action: () => { C.select([c.id], 'set', false); tab('mask'); setTimeout(() => C.easy.armMask(C.getClip(c.id), 'rect'), 60); } },
      { label: 'Draw a circle mask', icon: 'mask', disabled: !vis, action: () => { C.select([c.id], 'set', false); tab('mask'); setTimeout(() => C.easy.armMask(C.getClip(c.id), 'ellipse'), 60); } },
      { label: 'Draw a freeform mask (pen)', icon: 'mask', disabled: !vis, action: () => { C.select([c.id], 'set', false); tab('mask'); setTimeout(() => C.penMask.start(C.getClip(c.id)), 60); } },
      { label: 'Auto captions…', icon: 'text', disabled: !(c.kind === 'audio' || (c.kind === 'video' && C.hasAudio(c))), action: () => C.captions.open() },
      { label: 'Puppet pins…', icon: 'marker', disabled: !vis, action: () => tab('puppet') },
      { label: 'Flip horizontal', icon: 'flipH', disabled: !vis, action: () => C.act('Flip', () => sel.forEach((x) => { x.t.flipH = !x.t.flipH; })) },
      { label: 'Flip vertical', icon: 'flipV', disabled: !vis, action: () => C.act('Flip', () => sel.forEach((x) => { x.t.flipV = !x.t.flipV; })) },
      '-',
      { label: 'Copy style', icon: 'copy', key: 'Ctrl+Alt+C', action: () => Q.copyStyle(c) },
      { label: 'Paste style…', icon: 'copy', key: 'Ctrl+Alt+V', disabled: !Q.style, action: Q.pasteDialog },
      { label: 'Bring to front', icon: 'layers', action: () => C.ops.bringToFront(sel) },
      { label: 'Duplicate', icon: 'copy', key: 'Ctrl+D', action: () => C.ops.duplicate() },
      { label: 'Delete', icon: 'trash', key: 'Del', action: () => C.ops.deleteSelected(false) },
    ] : [
      { label: 'Add text here', icon: 'text', action: () => { const p = C.preview.toProject(e); C.act('Add text', () => { const t = C.ops.addText(null); t.t.x = p.x / C.project.settings.width; t.t.y = p.y / C.project.settings.height; C.select([t.id]); }); C.emit('focusText'); } },
      { label: 'Paste', icon: 'copy', key: 'Ctrl+V', disabled: !C.ops.clipboard, action: () => C.ops.paste() },
      { label: 'Save this frame as PNG', icon: 'camera', action: () => C.exporter.snapshot() },
    ];
    C.menu(e.clientX, e.clientY, items);
  }

  // ---------- undo history ----------
  Q.history = (x, y) => {
    const u = C.history.undo, r = C.history.redo;
    if (!u.length && !r.length) return C.toast('Nothing to undo yet', 'info');
    const quiet = (fn, n) => { const t = C.toast; C.toast = () => {}; try { for (let i = 0; i < n; i++) fn(); } finally { C.toast = t; } C.toast(`${fn === C.undo ? 'Undid' : 'Redid'} ${n} step${n > 1 ? 's' : ''}`, 'info', 1400); };
    const items = [];
    r.slice(-8).forEach((e, i, arr) => items.push({ label: '↷ ' + e.label, icon: 'redo', action: () => quiet(C.redo, arr.length - i) }));
    if (r.length) items.push('-');
    items.push({ label: '● Now' + (u.length ? ' — after “' + u[u.length - 1].label + '”' : ''), icon: 'check', disabled: true, action: () => {} });
    u.slice(-14).reverse().forEach((e, i) => items.push({ label: '↶ Before “' + e.label + '”', icon: 'undo', action: () => quiet(C.undo, i + 1) }));
    const b = C.$('#btnUndo') || document.querySelector('[data-tip^="Undo"]'); const rr = b ? b.getBoundingClientRect() : { left: innerWidth / 2, bottom: 60 };
    C.menu(x ?? rr.left, y ?? rr.bottom + 4, items);
  };

  // ---------- scrubbable slider labels + maths in number boxes ----------
  function evalExpr(s) {
    // numbers with + - * / ( ) — no eval
    const t = String(s).replace(/,/g, '.').replace(/[^\d.+\-*/() ]/g, '').trim(); let i = 0;
    const peek = () => t[i], ws = () => { while (t[i] === ' ') i++; };
    const num = () => { ws(); if (t[i] === '(') { i++; const v = add(); ws(); i++; return v; } if (t[i] === '-') { i++; return -num(); } if (t[i] === '+') { i++; return num(); } const m = /^\d*\.?\d+(?:e-?\d+)?/i.exec(t.slice(i)); if (!m) throw 0; i += m[0].length; return parseFloat(m[0]); };
    const mul = () => { let v = num(); for (;;) { ws(); const o = peek(); if (o !== '*' && o !== '/') return v; i++; const r = num(); v = o === '*' ? v * r : v / r; } };
    const add = () => { let v = mul(); for (;;) { ws(); const o = peek(); if (o !== '+' && o !== '-') return v; i++; const r = mul(); v = o === '+' ? v + r : v - r; } };
    const v = add(); ws(); if (i < t.length || !isFinite(v)) throw 0; return v;
  }
  Q.evalExpr = evalExpr;
  function wireInputs() {
    // number boxes: "1920/2", "50+25", "*2" (relative to the current value) all work
    document.addEventListener('change', (e) => {
      const n = e.target; if (!n.classList || !n.classList.contains('num') || n._qolBusy) return;
      const raw = n.value.trim(); const unit = (raw.match(/[a-z%°]+\s*$/i) || [''])[0]; const body = raw.slice(0, raw.length - unit.length).trim();
      if (!/[*/()]|\d\s*[+-]\s*\d/.test(body) && !/^[*/]/.test(body)) return;
      try {
        const prev = parseFloat(n.dataset.prev ?? n.defaultValue ?? '0');
        const v = /^[*/+]/.test(body) && !isNaN(prev) ? evalExpr(prev + body) : evalExpr(body);
        e.stopImmediatePropagation(); n.value = +v.toFixed(4) + unit; n._qolBusy = true; n.dispatchEvent(new Event('change', { bubbles: true })); n._qolBusy = false;
      } catch (_) { /* leave it to the normal parser */ }
    }, true);
    document.addEventListener('focusin', (e) => { const n = e.target; if (n.classList && n.classList.contains('num')) n.dataset.prev = parseFloat(n.value); });
    // drag a slider's label left/right to scrub its value (Shift = fast, Alt = fine)
    document.addEventListener('pointerdown', (e) => {
      const lab = e.target.closest && e.target.closest('.inspector .row > label'); if (!lab || e.button !== 0) return;
      const r = lab.parentElement.querySelector('input[type=range]'); if (!r) return;
      e.preventDefault(); const x0 = e.clientX, v0 = +r.value, step = +r.step || 1, min = +r.min, max = +r.max; let moved = false;
      document.body.classList.add('scrubbing');
      const mv = (m) => {
        const dx = m.clientX - x0; if (!moved && Math.abs(dx) < 3) return; moved = true;
        const span = (max - min) / 300 * (m.shiftKey ? 4 : m.altKey ? 0.15 : 1);
        let v = C.clamp(v0 + dx * span, min, max); v = Math.round(v / step) * step;
        if (+r.value !== v) { r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); }
      };
      const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); document.body.classList.remove('scrubbing'); if (moved) r.dispatchEvent(new Event('change', { bubbles: true })); };
      addEventListener('pointermove', mv); addEventListener('pointerup', up);
    });
  }

  // ---------- middle-mouse / Alt+drag panning of the timeline ----------
  function wirePan() {
    const sc = C.$('#tlScroll'); if (!sc) return;
    sc.addEventListener('pointerdown', (e) => {
      if (e.button !== 1) return; e.preventDefault();
      const x0 = e.clientX, y0 = e.clientY, l0 = sc.scrollLeft, t0 = sc.scrollTop; sc.classList.add('panning');
      const mv = (m) => { sc.scrollLeft = l0 - (m.clientX - x0); sc.scrollTop = t0 - (m.clientY - y0); };
      const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); sc.classList.remove('panning'); };
      addEventListener('pointermove', mv); addEventListener('pointerup', up);
    });
    sc.addEventListener('auxclick', (e) => { if (e.button === 1) e.preventDefault(); });
  }

  // ---------- arrow keys move the selected clip while the pointer is over the player ----------
  function onKey(e) {
    if (C.mode !== 'video' || C.home.visible() || C.modalOpen() || C.isTyping()) return;
    const ctrl = e.ctrlKey || e.metaKey; const k = e.key.toLowerCase();
    if (ctrl && e.altKey && k === 'c') { e.preventDefault(); e.stopImmediatePropagation(); Q.copyStyle(); return; }
    if (ctrl && e.altKey && k === 'v') { e.preventDefault(); e.stopImmediatePropagation(); e.shiftKey && Q.style ? Q.pasteStyle(Q.GROUPS.map((g) => g[0]).filter((g) => g !== 'transform')) : Q.pasteDialog(); return; }
    if (ctrl && k === 'l') { e.preventDefault(); e.stopImmediatePropagation(); e.shiftKey ? C.ops.unlink() : C.ops.link(); return; }
    if (!ctrl && !e.altKey && k === 'h') { e.preventDefault(); Q.history(); return; }
    if (!ctrl && !e.altKey && k === 'f' && C.selection.size) { e.preventDefault(); Q.frame(e.shiftKey ? 'fill' : 'fit'); return; }
    if (!overPlayer || ctrl || e.altKey || !e.key.startsWith('Arrow')) return;
    const list = C.selectedClips().filter((c) => c.kind !== 'audio' && c.kind !== 'effect'); if (!list.length) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const W = C.project.settings.width, H = C.project.settings.height, px = e.shiftKey ? 10 : 1;
    const dx = k === 'arrowleft' ? -px : k === 'arrowright' ? px : 0, dy = k === 'arrowup' ? -px : k === 'arrowdown' ? px : 0;
    C.begin();
    for (const c of list) { const l = C.UI.playhead - c.start; C.setParam(c, 't.x', C.kf.value(c, 't.x', l) + dx / W, l); C.setParam(c, 't.y', C.kf.value(c, 't.y', l) + dy / H, l); }
    C.live(); clearTimeout(Q._nt); Q._nt = setTimeout(() => C.commit('Nudge'), 400);
  }

  Q.init = () => {
    scratch = document.createElement('canvas').getContext('2d');
    const stage = C.$('#stage');
    stage.addEventListener('pointerenter', () => (overPlayer = true));
    stage.addEventListener('pointerleave', () => (overPlayer = false));
    C.$('#canvasWrap').addEventListener('contextmenu', playerMenu);
    addEventListener('keydown', onKey, true);
    wireInputs(); wirePan();
    const ub = C.$('#btnUndo'); if (ub) ub.addEventListener('contextmenu', (e) => { e.preventDefault(); Q.history(e.clientX, e.clientY); });
  };
})(window.C);
