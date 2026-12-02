/* Cutroom — easier hands-on editing: drag library items straight onto the player, hover-to-see what you'll select,
   and draw masks by dragging on the clip. */
(function (C) {
  const E = (C.easy = {});
  let scratch = null, wrap = null, hov = null, dropBox = null, drawLayer = null, draw = null;
  const TYPES = ['effect', 'transition', 'filter', 'sticker', 'text', 'color', 'media'].map((t) => 'application/x-cutroom-' + t);
  const dims = () => ({ W: C.project.settings.width, H: C.project.settings.height, k: wrap.clientWidth / C.project.settings.width });
  const evalNow = (c) => C.evalClip(c, C.UI.playhead - c.start);
  const ours = (e) => e.dataTransfer && [...e.dataTransfer.types].some((t) => TYPES.includes(t));
  const proj = (e) => { const r = wrap.getBoundingClientRect(); const { W, H } = dims(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }; };

  // place an outline div over a clip on the player
  function outline(el, c, label) {
    if (!c) { el.classList.remove('show'); return; }
    const { W, H, k } = dims(); const b = C.clipBox(scratch, evalNow(c), W, H);
    el.style.width = Math.max(8, b.w * k) + 'px'; el.style.height = Math.max(8, b.h * k) + 'px';
    el.style.transform = `translate(${b.cx * k - (b.w * k) / 2}px, ${b.cy * k - (b.h * k) / 2}px) rotate(${b.rot}deg)`;
    el.querySelector('span').textContent = label;
    el.classList.add('show');
  }
  const nameOf = (c) => (c.kind === 'text' ? (c.sticker ? 'Sticker' : '“' + String((c.text && c.text.content) || 'Text').slice(0, 24) + '”') : c.name || c.kind);

  // ---------- drag & drop onto the player ----------
  function onDragOver(e) {
    if (!ours(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
    const onClip = ['effect', 'transition', 'filter'].some((t) => e.dataTransfer.types.includes('application/x-cutroom-' + t));
    const c = onClip ? (C.preview.hitAll(e) || [])[0] : null;
    outline(dropBox, c, c ? 'Drop on ' + nameOf(c) : '');
    wrap.classList.add('drop-over');
  }
  function clearDrop() { dropBox.classList.remove('show'); wrap.classList.remove('drop-over'); }
  function onDrop(e) {
    if (!ours(e)) return; e.preventDefault(); e.stopPropagation(); clearDrop();
    const g = (t) => e.dataTransfer.getData('application/x-cutroom-' + t);
    const t = C.UI.playhead; const target = (C.preview.hitAll(e) || [])[0] || null;
    const p = proj(e); const { W, H } = dims(); const at = (c) => { c.t.x = C.clamp(p.x / W, 0, 1); c.t.y = C.clamp(p.y / H, 0, 1); };
    const efx = g('effect'), tr = g('transition'), fl = g('filter'), st = g('sticker'), tx = g('text'), col = g('color'), mid = g('media');
    if (efx) { C.presets.applyRef(efx, target ? [target] : [], t); return; }
    if (tr || fl) {
      if (!target) { C.toast('Drop it onto a clip in the player', 'info'); return; }
      if (tr) C.act('Add transition', () => C.ops.setTransition([C.getClip(target.id)], tr)); else C.act('Apply filter', () => C.ops.applyFilter([C.getClip(target.id)], fl));
      C.select([target.id]); C.toast(`Applied to ${nameOf(target)}`, 'ok', 1400); return;
    }
    if (st) { C.act('Add sticker', () => { const c = C.ops.addSticker(st, t); at(c); C.select([c.id]); }); return; }
    if (tx) { C.act('Add text', () => { const c = C.ops.addText(JSON.parse(tx), t); at(c); C.select([c.id]); }); return; }
    if (col) { C.act('Add color', () => { const c = C.ops.addColor(col, t); C.select([c.id]); }); return; }
    if (mid) C.act('Add to timeline', () => { let s = t; for (const id of mid.split(',')) { const c = C.addMediaClip(id, s); if (c) { s = C.clipEnd(c); C.select([c.id]); } } });
  }

  // ---------- hover outline: see what a click will pick ----------
  let hovRaf = 0, lastMove = null;
  function onHover(e) {
    lastMove = e; if (hovRaf) return;
    hovRaf = requestAnimationFrame(() => {
      hovRaf = 0; const m = lastMove;
      if (C.UI.playing || m.buttons || draw || C.mode === 'photo') { hov.classList.remove('show'); return; }
      const all = C.preview.hitAll(m) || [];
      const i = m.altKey ? all.findIndex((c) => C.selection.has(c.id)) : -1;
      const c = m.altKey ? all[(i + 1) % Math.max(1, all.length)] : all[0];
      if (!c || (C.selection.has(c.id) && !m.altKey)) { hov.classList.remove('show'); wrap.style.cursor = ''; return; }
      outline(hov, c, nameOf(c) + (all.length > 1 ? `  ·  Alt+click for the layer below (${all.length})` : ''));
    });
  }

  // ---------- draw a mask by dragging on the clip ----------
  E.maskArmed = () => draw;
  E.armMask = (c, type) => {
    if (draw && draw.type === type && draw.clip === c.id) { E.cancelMask(); return; }
    if (C.UI.playhead < c.start || C.UI.playhead >= C.clipEnd(c)) C.engine.seek(c.start + Math.min(0.5, c.duration / 2));
    draw = { clip: c.id, type }; drawLayer.classList.add('on');
    drawLayer.querySelector('.md-tip').textContent = `Drag on the clip to draw the ${type} mask · click for a centred one · Esc cancels`;
    C.$$('.mask-type').forEach((b) => b.classList.toggle('armed', b.dataset.t === type));
  };
  E.cancelMask = () => { draw = null; drawLayer.classList.remove('on'); drawLayer.querySelector('svg').innerHTML = ''; C.$$('.mask-type.armed').forEach((b) => b.classList.remove('armed')); };
  function maskDown(e) {
    if (!draw) return; e.preventDefault(); e.stopPropagation();
    const c = C.getClip(draw.clip); if (!c) { E.cancelMask(); return; }
    const { W, H, k } = dims(); const b = C.clipBox(scratch, evalNow(c), W, H); const a = (-b.rot * Math.PI) / 180;
    const toLocal = (q) => { const dx = q.x - b.cx, dy = q.y - b.cy; return [(dx * Math.cos(a) - dy * Math.sin(a)) / b.w, (dx * Math.sin(a) + dy * Math.cos(a)) / b.h]; };
    const toScreen = (u, v) => { const x = u * b.w, y = v * b.h, ra = (b.rot * Math.PI) / 180; return [(b.cx + x * Math.cos(ra) - y * Math.sin(ra)) * k, (b.cy + x * Math.sin(ra) + y * Math.cos(ra)) * k]; };
    const p0 = toLocal(proj(e)); let p1 = p0; const type = draw.type; const svg = drawLayer.querySelector('svg');
    const shape = () => {
      const x0 = Math.min(p0[0], p1[0]), x1 = Math.max(p0[0], p1[0]), y0 = Math.min(p0[1], p1[1]), y1 = Math.max(p0[1], p1[1]);
      const pts = type === 'ellipse' ? Array.from({ length: 40 }, (_, i) => { const t = (i / 40) * Math.PI * 2; return toScreen((x0 + x1) / 2 + Math.cos(t) * (x1 - x0) / 2, (y0 + y1) / 2 + Math.sin(t) * (y1 - y0) / 2); })
        : type === 'linear' ? [toScreen(-0.5, p1[1]), toScreen(0.5, p1[1]), toScreen(0.5, 0.5), toScreen(-0.5, 0.5)]
        : type === 'mirror' ? [toScreen(-0.5, y0), toScreen(0.5, y0), toScreen(0.5, y1), toScreen(-0.5, y1)]
        : [toScreen(x0, y0), toScreen(x1, y0), toScreen(x1, y1), toScreen(x0, y1)];
      svg.innerHTML = `<polygon points="${pts.map((q) => q.join(',')).join(' ')}"/>`;
    };
    const mv = (m) => { p1 = toLocal(proj(m)); if (m.shiftKey && type !== 'linear' && type !== 'mirror') { const s = Math.max(Math.abs(p1[0] - p0[0]) * b.w, Math.abs(p1[1] - p0[1]) * b.h); p1 = [p0[0] + Math.sign(p1[0] - p0[0] || 1) * s / b.w, p0[1] + Math.sign(p1[1] - p0[1] || 1) * s / b.h]; } shape(); };
    const up = () => {
      removeEventListener('pointermove', mv); removeEventListener('pointerup', up);
      const dragged = Math.abs(p1[0] - p0[0]) * b.w * k > 6 || Math.abs(p1[1] - p0[1]) * b.h * k > 6;
      const m = { id: C.uid('m_'), type, x: 0, y: 0, w: type === 'mirror' ? 1 : 0.55, h: type === 'mirror' ? 0.35 : 0.55, rot: 0, feather: type === 'linear' || type === 'mirror' ? 15 : 8, round: 0, invert: false, mode: 'add', on: true };
      if (dragged) {
        if (type === 'linear') { m.y = C.clamp(p1[1], -1, 1); }
        else { m.x = +((p0[0] + p1[0]) / 2).toFixed(4); m.y = +((p0[1] + p1[1]) / 2).toFixed(4); if (type !== 'mirror') m.w = +Math.max(0.02, Math.abs(p1[0] - p0[0])).toFixed(4); m.h = +Math.max(0.02, Math.abs(p1[1] - p0[1])).toFixed(4); }
      }
      E.cancelMask();
      C.act('Add mask', () => { c.masks = c.masks || []; c.masks.push(m); });
      C.UI.focusMask = { clip: c.id, mask: m.id }; C.inspector.render(true); C.preview.update();
    };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  }

  E.init = () => {
    scratch = document.createElement('canvas').getContext('2d'); wrap = C.$('#canvasWrap'); const stage = C.$('#stage');
    hov = C.h('<div class="pv-hover"><span></span></div>'); dropBox = C.h('<div class="pv-hover pv-drop"><span></span></div>');
    drawLayer = C.h('<div class="mask-draw"><svg></svg><div class="md-tip"></div></div>');
    wrap.append(hov, dropBox, drawLayer);
    stage.addEventListener('dragover', onDragOver);
    stage.addEventListener('dragleave', (e) => { if (!stage.contains(e.relatedTarget)) clearDrop(); });
    stage.addEventListener('drop', onDrop);
    wrap.addEventListener('pointermove', onHover);
    wrap.addEventListener('pointerleave', () => hov.classList.remove('show'));
    wrap.addEventListener('pointerdown', () => hov.classList.remove('show'));
    drawLayer.addEventListener('pointerdown', maskDown);
    addEventListener('keydown', (e) => { if (draw && e.key === 'Escape') { e.preventDefault(); E.cancelMask(); } }, true);
    C.on('select', () => { hov.classList.remove('show'); if (draw && !C.selection.has(draw.clip)) E.cancelMask(); });
  };
})(window.C);
