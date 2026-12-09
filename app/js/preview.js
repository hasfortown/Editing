/* Cutroom — interactive preview overlay (move / scale / rotate on canvas) */
(function (C) {
  const Pv = (C.preview = {});
  let overlay, wrap, scratch;

  Pv.init = () => {
    overlay = C.$('#overlay'); wrap = C.$('#canvasWrap');
    scratch = document.createElement('canvas').getContext('2d');
    C.on('drawn', update); C.on('change', update); C.on('inspectorRendered', update);
    C.on('select', () => { const f = C.UI.focusFx; if (f && !C.selection.has(f.clip)) C.UI.focusFx = null; update(); });
    overlay.addEventListener('pointerdown', onDown);
    overlay.addEventListener('dblclick', (e) => { const c = hit(e); if (c && c.kind === 'text') C.emit('focusText'); });
    overlay.addEventListener('wheel', (e) => {
      const c = activeSelected(); if (!c || c.kind === 'effect') return;
      e.preventDefault();
      const cur = C.kf.value(c, 't.scale', C.UI.playhead - c.start);
      C.begin(); C.setParam(c, 't.scale', C.clamp(cur * (e.deltaY < 0 ? 1.05 : 1 / 1.05), 0.02, 20)); C.live();
      clearTimeout(Pv._wt); Pv._wt = setTimeout(() => C.commit('Scale'), 300);
    }, { passive: false });
  };

  const dims = () => ({ W: C.project.settings.width, H: C.project.settings.height, dw: wrap.clientWidth, dh: wrap.clientHeight });
  const visibleAt = (c, t) => {
    const tr = C.project.tracks[c.trackId];
    return tr && tr.type === 'video' && !tr.hidden && c.kind !== 'audio' && t >= c.start && t < C.clipEnd(c);
  };
  function activeSelected() {
    const s = C.selectedClips();
    if (s.length !== 1) return null;
    return visibleAt(s[0], C.UI.playhead) ? s[0] : null;
  }

  const evalAt = (c) => C.evalClip(c, C.UI.playhead - c.start);
  function updateFx(c) {
    let fb = overlay.querySelector('.fx-box');
    const f = C.UI.focusFx;
    const e = f && c && f.clip === c.id ? (evalAt(c).effects || []).find((x) => x.id === f.fx) : null;
    const d = e && C.fx.def(e.type);
    const show = d && !C.UI.playing && ((d.region && e.p.area && e.p.area !== 'full') || d.point);
    if (!show) { if (fb) fb.remove(); return; }
    const { W, H, dw } = dims(); const k = dw / W;
    if (!fb) { fb = C.h('<div class="fx-box"><div class="fx-tag"></div></div>'); overlay.appendChild(fb); }
    fb.querySelector('.fx-tag').textContent = d.name;
    fb.dataset.fx = e.id;
    if (d.region && e.p.area !== 'full') {
      fb.className = 'fx-box region' + (e.p.area === 'ellipse' ? ' ellipse' : '');
      Object.assign(fb.style, { left: (e.p.rx - e.p.rw / 2) * W * k + 'px', top: (e.p.ry - e.p.rh / 2) * H * k + 'px', width: e.p.rw * W * k + 'px', height: e.p.rh * H * k + 'px' });
      fb.dataset.h = 'fxmove';
      if (!fb.querySelector('.hnd')) fb.insertAdjacentHTML('beforeend', '<div class="hnd br" data-h="fxsize"></div><div class="hnd tl" data-h="fxsize"></div>');
      fb.querySelectorAll('.fx-rad').forEach((x) => x.remove());
    } else {
      const rad = d.radius ? e.p.radius * Math.max(W, H) * k : 0;
      fb.className = 'fx-box point';
      Object.assign(fb.style, { left: e.p.x * W * k - 12 + 'px', top: e.p.y * H * k - 12 + 'px', width: '24px', height: '24px' });
      fb.dataset.h = 'fxmove';
      fb.querySelectorAll('.hnd').forEach((x) => x.remove());
      let r = fb.querySelector('.fx-rad');
      if (d.radius) {
        if (!r) { r = C.h('<div class="fx-rad"><div class="hnd" data-h="fxrad"></div></div>'); fb.appendChild(r); }
        Object.assign(r.style, { width: rad * 2 + 'px', height: rad * 2 + 'px', left: 12 - rad + 'px', top: 12 - rad + 'px' });
      } else if (r) r.remove();
    }
  }

  function updateMask(c) {
    let mb = overlay.querySelector('.mask-box');
    const f = C.UI.focusMask;
    const ev = f && c && f.clip === c.id ? evalAt(c) : null;
    const m = ev && (ev.masks || []).find((x) => x.id === f.mask);
    let mt = overlay.querySelector('.mask-tools');
    overlay.querySelectorAll('.mask-other').forEach((x) => x.remove());
    if (ev && !C.UI.playing && C.inspector.isTab('mask')) {
      const { W: W2, H: H2, dw: dw2 } = dims(); const k2 = dw2 / W2; const b2 = C.clipBox(scratch, ev, W2, H2); const a2 = (b2.rot * Math.PI) / 180;
      for (const o of ev.masks || []) {
        if (o.id === f.mask || o.type === 'path' || o.type === 'linear' || o.on === false) continue;
        const lx = (o.x || 0) * b2.w, ly = (o.y || 0) * b2.h, ox = b2.cx + lx * Math.cos(a2) - ly * Math.sin(a2), oy = b2.cy + lx * Math.sin(a2) + ly * Math.cos(a2);
        const w2 = (o.type === 'mirror' ? Math.max(b2.w, b2.h) * 1.2 : (o.w ?? 0.5) * b2.w), h2 = (o.h ?? 0.5) * b2.h;
        const d = C.h(`<div class="mask-other ${o.type === 'ellipse' ? 'ellipse' : ''}" data-tip="Click to edit this mask"></div>`);
        Object.assign(d.style, { left: (ox - w2 / 2) * k2 + 'px', top: (oy - h2 / 2) * k2 + 'px', width: w2 * k2 + 'px', height: h2 * k2 + 'px', transform: `rotate(${b2.rot + (o.rot || 0)}deg)` });
        d.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); C.UI.focusMask = { clip: c.id, mask: o.id }; C.inspector.render(true); update(); });
        overlay.appendChild(d);
      }
    }
    if (!m || C.UI.playing || !C.inspector.isTab('mask') || m.type === 'path') { if (mb) mb.remove(); if (mt) mt.remove(); return; }
    const { W, H, dw } = dims(); const k = dw / W;
    const b = C.clipBox(scratch, ev, W, H); const a = (b.rot * Math.PI) / 180;
    const lx = (m.x || 0) * b.w, ly = (m.y || 0) * b.h;
    const cx = b.cx + lx * Math.cos(a) - ly * Math.sin(a), cy = b.cy + lx * Math.sin(a) + ly * Math.cos(a);
    const line = m.type === 'linear' || m.type === 'mirror';
    const w = line ? Math.max(b.w, b.h) * 1.2 : (m.w ?? 0.5) * b.w, h = m.type === 'linear' ? 0 : (m.h ?? 0.5) * b.h;
    if (!mb) {
      const H8 = [['tl', -1, -1], ['t', 0, -1], ['tr', 1, -1], ['r', 1, 0], ['br', 1, 1], ['b', 0, 1], ['bl', -1, 1], ['l', -1, 0]];
      mb = C.h(`<div class="mask-box">${H8.map(([c, x, y]) => `<div class="hnd mh ${c}${x && y ? '' : ' edge'}" data-h="msz" data-sx="${x}" data-sy="${y}"></div>`).join('')}<div class="rot-line"></div><div class="hnd rot" data-h="mrot" data-tip="Rotate (Shift: 15° steps)"></div><div class="hnd feather" data-h="mfeather" data-tip="Drag to soften the edge"></div><div class="mask-feather-ring"></div></div>`);
      overlay.appendChild(mb);
    }
    if (!mt) {
      mt = C.h(`<div class="mask-tools"><button data-mt="invert" data-tip="Invert (show outside)">⇄<span>Invert</span></button><button data-mt="soft-" data-tip="Sharper edge"><span>Sharper</span></button><button data-mt="soft+" data-tip="Softer edge"><span>Softer</span></button><button data-mt="fit" data-tip="Fit to the clip">⤢<span>Fit</span></button><button data-mt="dup" data-tip="Duplicate mask">⧉</button><button data-mt="del" data-tip="Delete mask">🗑</button></div>`);
      mt.addEventListener('pointerdown', (e) => e.stopPropagation());
      mt.addEventListener('click', (e) => { const b = e.target.closest('[data-mt]'); if (b) maskTool(b.dataset.mt); });
      overlay.appendChild(mt);
    }
    const fr = mb.querySelector('.mask-feather-ring'); const fpx = ((m.feather || 0) / 100) * Math.min(b.w, b.h) * 0.2 * k; fr.style.inset = `${-fpx}px`; fr.style.display = fpx > 1 && !line ? '' : 'none';
    mb.querySelector('.hnd.feather').style.left = `calc(100% + ${10 + fpx}px)`;
    mb.classList.toggle('ellipse', m.type === 'ellipse'); mb.classList.toggle('line', line);
    Object.assign(mb.style, { left: (cx - w / 2) * k + 'px', top: (cy - h / 2) * k + 'px', width: w * k + 'px', height: Math.max(2, h * k) + 'px', transform: `rotate(${b.rot + (m.rot || 0)}deg)` });
    mb.dataset.h = 'mmove';
    mb.querySelectorAll('.mh').forEach((hd) => { const sx = +hd.dataset.sx, sy = +hd.dataset.sy; hd.style.display = m.type === 'linear' || (m.type === 'mirror' && (sx || !sy)) ? 'none' : ''; });
    // toolbar sits just below the mask, unrotated
    const rad = (Math.abs(w * Math.cos(((b.rot + (m.rot || 0)) * Math.PI) / 180)) + Math.abs(h * Math.sin(((b.rot + (m.rot || 0)) * Math.PI) / 180))) / 2 + Math.abs(h * Math.cos(((b.rot + (m.rot || 0)) * Math.PI) / 180)) / 2;
    const top = Math.min(wrap.clientHeight - 34, cy * k + Math.max(14, rad * k * 0.5) + 18);
    mt.style.left = C.clamp(cx * k, 120, wrap.clientWidth - 120) + 'px'; mt.style.top = Math.max(4, top) + 'px';
    mt.querySelector('[data-mt=invert]').classList.toggle('on', !!m.invert);
    PvState.box = b;
  }
  const PvState = {};

  function update() {
    if (!overlay) return;
    const c = activeSelected();
    updateFx(c);
    updateMask(c);
    let box = overlay.querySelector('.sel-box');
    if (!c || C.UI.playing || c.kind === 'effect' || (C.crop && C.crop.activeOn(c))) { if (box) box.remove(); return; }
    const { W, H, dw } = dims(); const k = dw / W;
    const b = C.visBox(scratch, evalAt(c), W, H);
    if (!box) {
      box = C.h('<div class="sel-box"><div class="rot-line"></div><div class="hnd rot" data-h="rot" data-tip="Rotate (Shift: 15° steps)"></div><div class="hnd tl" data-h="s" data-c="tl"></div><div class="hnd tr" data-h="s" data-c="tr"></div><div class="hnd bl" data-h="s" data-c="bl"></div><div class="hnd br" data-h="s" data-c="br"></div><div class="hnd edge ce-l" data-h="crop" data-side="l" data-tip="Drag to crop"></div><div class="hnd edge ce-r" data-h="crop" data-side="r" data-tip="Drag to crop"></div><div class="hnd edge ce-t" data-h="crop" data-side="t" data-tip="Drag to crop"></div><div class="hnd edge ce-b" data-h="crop" data-side="b" data-tip="Drag to crop"></div></div>');
      overlay.appendChild(box);
    }
    Object.assign(box.style, { left: (b.cx - b.w / 2) * k + 'px', top: (b.cy - b.h / 2) * k + 'px', width: b.w * k + 'px', height: b.h * k + 'px', transform: `rotate(${b.rot}deg)` });
    box.classList.toggle('can-crop', c.kind === 'video' || c.kind === 'image');
  }
  Pv.update = update;

  function toProject(e) {
    const r = wrap.getBoundingClientRect(); const { W, H } = dims();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  }
  // everything under the pointer, top layer first
  function hitAll(e) {
    const out = []; const p = toProject(e); const { W, H } = dims(); const t = C.UI.playhead;
    for (const tr of C.tracks()) {
      if (tr.type !== 'video' || tr.hidden || tr.locked) continue;
      const st = C.trackStateAt(tr, t); if (!st) continue; const c = st.b; if (c.kind === 'effect') continue;
      const b = C.visBox(scratch, evalAt(c), W, H); const a = -b.rot * Math.PI / 180; const dx = p.x - b.cx, dy = p.y - b.cy;
      const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a); const tol = 6 * W / wrap.clientWidth;
      if (Math.abs(lx) <= b.w / 2 + tol && Math.abs(ly) <= b.h / 2 + tol) out.push(c);
    }
    return out;
  }
  Pv.hitAll = hitAll; Pv.toProject = (e) => toProject(e);
  function hit(e) {
    // Alt+click picks the next clip underneath the selected one (for stacked layers)
    if (e.altKey) { const all = hitAll(e); if (!all.length) return null; const i = all.findIndex((c) => C.selection.has(c.id)); return all[(i + 1) % all.length]; }
    const p = toProject(e); const { W, H } = dims(); const t = C.UI.playhead;
    for (const tr of C.tracks()) {
      if (tr.type !== 'video' || tr.hidden || tr.locked) continue;
      const st = C.trackStateAt(tr, t); if (!st) continue;
      const c = st.b;
      if (c.kind === 'effect') continue;
      const b = C.visBox(scratch, evalAt(c), W, H);
      const a = -b.rot * Math.PI / 180;
      const dx = p.x - b.cx, dy = p.y - b.cy; const tol = 5 * W / wrap.clientWidth;
      const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
      if (Math.abs(lx) <= b.w / 2 + tol && Math.abs(ly) <= b.h / 2 + tol) return c;
    }
    return null;
  }

  // snap guides at project-space positions (xs: vertical lines, ys: horizontal lines)
  function guides(xs = [], ys = []) {
    const { W, H } = dims(); const want = new Set([...xs.map((x) => 'v' + Math.round((x / W) * 1000)), ...ys.map((y) => 'h' + Math.round((y / H) * 1000))]);
    overlay.querySelectorAll('.guide').forEach((g) => { if (!want.has(g.dataset.k)) g.remove(); else want.delete(g.dataset.k); });
    for (const k of want) { const v = +k.slice(1) / 10; overlay.appendChild(C.h(k[0] === 'v' ? `<div class="guide v" data-k="${k}" style="left:${v}%"></div>` : `<div class="guide h" data-k="${k}" style="top:${v}%"></div>`)); }
  }
  let ro = null;
  function readout(e, text) {
    if (!text) { if (ro) ro.classList.remove('show'); return; }
    if (!ro) { ro = C.h('<div class="tf-readout"></div>'); wrap.appendChild(ro); }
    const r = wrap.getBoundingClientRect(); ro.textContent = text; ro.style.transform = `translate(${e.clientX - r.left + 16}px, ${e.clientY - r.top + 18}px)`; ro.classList.add('show');
  }

  function onFxDown(e, handle) {
    const c = activeSelected(); const f = C.UI.focusFx; if (!c || !f) return;
    e.preventDefault(); e.stopPropagation();
    if (C.UI.playing) C.engine.pause();
    const ev = evalAt(c).effects.find((x) => x.id === f.fx); if (!ev) return;
    const { W, H } = dims(); const p0 = toProject(e); const o = Object.assign({}, ev.p);
    const d = C.fx.def(ev.type);
    const set = (k, v) => C.setParam(c, `e.${f.fx}.${k}`, v);
    C.begin(); let moved = false;
    const move = (m) => {
      const p = toProject(m); moved = true;
      const dx = (p.x - p0.x) / W, dy = (p.y - p0.y) / H;
      if (handle === 'fxmove') { if (d.region && o.area && o.area !== 'full') { set('rx', o.rx + dx); set('ry', o.ry + dy); } else { set('x', C.clamp(o.x + dx, 0, 1)); set('y', C.clamp(o.y + dy, 0, 1)); } }
      else if (handle === 'fxsize') { set('rw', C.clamp(Math.abs(p.x / W - o.rx) * 2, 0.02, 1.5)); set('rh', C.clamp(Math.abs(p.y / H - o.ry) * 2, 0.02, 1.5)); }
      else if (handle === 'fxrad') { set('radius', C.clamp(Math.hypot(p.x - o.x * W, p.y - o.y * H) / Math.max(W, H), 0.02, 1)); }
      C.live();
    };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); if (moved) C.commit('Position effect'); else C._txn = null; };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  }

  function maskTool(kind) {
    const c = activeSelected(); const f = C.UI.focusMask; if (!c || !f) return;
    const real = C.getClip(c.id); const m = (real.masks || []).find((x) => x.id === f.mask); if (!m) return;
    const local = C.UI.playhead - c.start;
    if (kind === 'invert') C.act('Invert mask', () => { m.invert = !m.invert; });
    else if (kind === 'soft-' || kind === 'soft+') C.act('Mask softness', () => { const cur = C.kf.value(real, `m.${m.id}.feather`, local) || 0; C.setParam(real, `m.${m.id}.feather`, C.clamp(cur + (kind === 'soft+' ? 10 : -10), 0, 100), local); });
    else if (kind === 'fit') C.act('Fit mask', () => { for (const k of ['x', 'y', 'w', 'h', 'rot']) if (real.kf) delete real.kf[`m.${m.id}.${k}`]; Object.assign(m, { x: 0, y: 0, w: m.type === 'mirror' ? 1 : 1, h: m.type === 'mirror' ? 0.35 : 1, rot: 0 }); });
    else if (kind === 'dup') C.act('Duplicate mask', () => { const n = Object.assign(C.deep(m), { id: C.uid('m_'), x: (m.x || 0) + 0.06, y: (m.y || 0) + 0.06 }); real.masks.splice(real.masks.indexOf(m) + 1, 0, n); for (const k of Object.keys(real.kf || {})) if (k.startsWith(`m.${m.id}.`)) real.kf[`m.${n.id}.` + k.split('.')[2]] = C.deep(real.kf[k]); C.UI.focusMask = { clip: c.id, mask: n.id }; });
    else if (kind === 'del') { C.act('Delete mask', () => { real.masks.splice(real.masks.indexOf(m), 1); for (const k of Object.keys(real.kf || {})) if (k.startsWith(`m.${m.id}.`)) delete real.kf[k]; }); C.UI.focusMask = null; }
    C.inspector.render(true); update();
  }
  function onMaskDown(e, handle) {
    const c = activeSelected(); const f = C.UI.focusMask; if (!c || !f) return;
    e.preventDefault(); e.stopPropagation();
    const ev = evalAt(c); const m = (ev.masks || []).find((x) => x.id === f.mask); if (!m) return;
    const { W, H } = dims(); const b = C.clipBox(scratch, ev, W, H); const a = (-b.rot * Math.PI) / 180;
    const toLocal = (p) => { const dx = p.x - b.cx, dy = p.y - b.cy; return [(dx * Math.cos(a) - dy * Math.sin(a)) / b.w, (dx * Math.sin(a) + dy * Math.cos(a)) / b.h]; };
    const p0 = toLocal(toProject(e)); const o = Object.assign({}, m);
    const set = (key, v) => C.setParam(c, `m.${m.id}.${key}`, v);
    C.begin(); let moved = false;
    let mv = (ev2) => {
      moved = true; const p = toLocal(toProject(ev2));
      if (handle === 'mmove') { set('x', o.x + p[0] - p0[0]); set('y', o.y + p[1] - p0[1]); }
      else if (handle === 'msize') { const ra = (-(o.rot || 0) * Math.PI) / 180; const dx = (p[0] - o.x) * b.w, dy = (p[1] - o.y) * b.h; const lx = dx * Math.cos(ra) - dy * Math.sin(ra), ly = dx * Math.sin(ra) + dy * Math.cos(ra); if (m.type !== 'mirror') set('w', C.clamp((Math.abs(lx) * 2) / b.w, 0.02, 3)); set('h', C.clamp((Math.abs(ly) * 2) / b.h, 0.02, 3)); }
      else if (handle === 'msz') {
        // drag a side or corner: the opposite side stays put (Alt: from the centre, Shift on a corner: keep the shape)
        const sx = +e.target.dataset.sx, sy = +e.target.dataset.sy, rr = ((o.rot || 0) * Math.PI) / 180;
        const W0 = (o.w ?? 0.5) * b.w, H0 = (o.h ?? 0.5) * b.h;
        const dx = (p[0] - o.x) * b.w, dy = (p[1] - o.y) * b.h;
        const mx = dx * Math.cos(-rr) - dy * Math.sin(-rr), my = dx * Math.sin(-rr) + dy * Math.cos(-rr);
        let nw = W0, nh = H0, cxm = 0, cym = 0; const alt = ev2.altKey;
        if (sx) nw = alt ? Math.abs(mx) * 2 : sx * mx + W0 / 2;
        if (sy) nh = alt ? Math.abs(my) * 2 : sy * my + H0 / 2;
        nw = Math.max(6, nw); nh = Math.max(6, nh);
        if (ev2.shiftKey && sx && sy) { const kk = Math.max(nw / W0, nh / H0); nw = W0 * kk; nh = H0 * kk; }
        if (!alt) { if (sx) cxm = (sx * (nw - W0)) / 2; if (sy) cym = (sy * (nh - H0)) / 2; }
        const ox = cxm * Math.cos(rr) - cym * Math.sin(rr), oy = cxm * Math.sin(rr) + cym * Math.cos(rr);
        set('x', o.x + ox / b.w); set('y', o.y + oy / b.h);
        if (m.type !== 'mirror') set('w', C.clamp(nw / b.w, 0.01, 4)); set('h', C.clamp(nh / b.h, 0.01, 4));
        readout(ev2, `${Math.round((nw / b.w) * 100)}% × ${Math.round((nh / b.h) * 100)}%`);
      }
      else if (handle === 'mfeather') { const sx = (toProject(ev2).x - toProject(e).x) * (wrap.clientWidth / W); set('feather', C.clamp(Math.round((o.feather || 0) + sx / 2), 0, 100)); }
      else if (handle === 'mrot') { const ang = (Math.atan2((p[1] - o.y) * b.h, (p[0] - o.x) * b.w) * 180) / Math.PI + 90; let r = ((ang + 540) % 360) - 180; if (ev2.shiftKey) r = Math.round(r / 15) * 15; set('rot', r); }
      C.live();
    };
    const mv0 = mv; let pendM = null, rafM = 0; const flushM = () => { rafM = 0; if (pendM) { const q = pendM; pendM = null; mv0(q); } };
    mv = (q) => { pendM = q; if (!rafM) rafM = requestAnimationFrame(flushM); };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (rafM) { cancelAnimationFrame(rafM); flushM(); } readout(null, null); if (moved) C.commit('Edit mask'); else C._txn = null; };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  }

  function onDown(e) {
    if (e.button !== 0) return;
    const handle = e.target.dataset && e.target.dataset.h;
    if (handle && handle.startsWith('m')) return onMaskDown(e, handle);
    if (e.target.closest && e.target.closest('.mask-box')) return onMaskDown(e, 'mmove');
    if (e.target.closest && e.target.closest('.mask-tools')) return;
    if (handle && handle.startsWith('fx')) return onFxDown(e, handle);
    if (e.target.closest && e.target.closest('.fx-box')) return onFxDown(e, 'fxmove');
    let c = activeSelected();
    if (!handle) {
      const hc = hit(e);
      if (!hc) { C.select([]); return; }
      if (!c || hc.id !== c.id) { C.select([hc.id]); c = hc; }
    }
    if (!c || C.project.tracks[c.trackId].locked || c.kind === 'effect') return;
    e.preventDefault();
    if (C.UI.playing) C.engine.pause();
    const { W, H, dw } = dims(); const k = dw / W;
    const p0 = toProject(e);
    const ev0 = evalAt(c); const o = C.deep(ev0.t);
    const cx = o.x * W, cy = o.y * H;
    const d0 = Math.hypot(p0.x - cx, p0.y - cy) || 1;
    const a0 = Math.atan2(p0.y - cy, p0.x - cx);
    // snapping targets: frame centre + edges, and the centres/edges of other visible clips
    const vb = C.visBox(scratch, ev0, W, H); const ra = (vb.rot * Math.PI) / 180;
    const hw = (Math.abs(vb.w * Math.cos(ra)) + Math.abs(vb.h * Math.sin(ra))) / 2, hh = (Math.abs(vb.w * Math.sin(ra)) + Math.abs(vb.h * Math.cos(ra))) / 2;
    const offX = vb.cx - cx, offY = vb.cy - cy;
    const TX = [W / 2, 0, W], TY = [H / 2, 0, H];
    for (const tr of C.tracks()) { if (tr.type !== 'video' || tr.hidden) continue; const st = C.trackStateAt(tr, C.UI.playhead); if (!st || st.b.id === c.id || st.b.kind === 'effect' || st.b.kind === 'audio') continue; const b2 = C.visBox(scratch, evalAt(st.b), W, H); if (b2.w > W * 0.98 && b2.h > H * 0.98) continue; TX.push(b2.cx, b2.cx - b2.w / 2, b2.cx + b2.w / 2); TY.push(b2.cy, b2.cy - b2.h / 2, b2.cy + b2.h / 2); }
    const snapAxis = (centre, half, targets) => { const th = 7 / k; let best = null; for (const t of targets) for (const [pt, d] of [[centre, 0], [centre - half, -half], [centre + half, half]]) { const dist = Math.abs(pt - t); if (dist < th && (!best || dist < best.dist)) best = { dist, at: t - d, line: t }; } return best; };
    // corner resize: the opposite corner stays put (Alt: resize from the centre)
    const rs = (vb.rot * Math.PI) / 180, cs = Math.cos(rs), sn = Math.sin(rs);
    const toW = (lx, ly) => [vb.cx + lx * cs - ly * sn, vb.cy + lx * sn + ly * cs];
    const cn = { tl: [-1, -1], tr: [1, -1], bl: [-1, 1], br: [1, 1] }[e.target.dataset && e.target.dataset.c] || [1, 1];
    const G = toW((cn[0] * vb.w) / 2, (cn[1] * vb.h) / 2);
    let A = toW((-cn[0] * vb.w) / 2, (-cn[1] * vb.h) / 2);
    // side handles crop (video & images)
    const fb = C.clipBox(scratch, ev0, W, H), flx = ev0.t.flipH ? -1 : 1, fly = ev0.t.flipV ? -1 : 1, crop0 = Object.assign({ l: 0, r: 0, t: 0, b: 0 }, ev0.crop || {});
    let side = e.target.dataset && e.target.dataset.side; if (side === 'l' || side === 'r') { if (flx < 0) side = side === 'l' ? 'r' : 'l'; } else if (side && fly < 0) side = side === 't' ? 'b' : 't';
    let moved = false, pend = null, raf = 0;
    C.begin();
    const apply = () => {
      raf = 0; const ev = pend; if (!ev) return; pend = null;
      const p = toProject(ev); moved = true;
      if (handle === 's') {
        const anchor = ev.altKey ? [vb.cx, vb.cy] : A;
        const dir = [G[0] - anchor[0], G[1] - anchor[1]], dd = dir[0] * dir[0] + dir[1] * dir[1] || 1;
        const ratio = ((p.x - anchor[0]) * dir[0] + (p.y - anchor[1]) * dir[1]) / dd;
        let sc = C.clamp(o.scale * ratio, 0.02, 20);
        if (!ev.shiftKey && Math.abs(sc - 1) < 0.025) sc = 1;
        const f = sc / o.scale;
        C.setParam(c, 't.scale', sc); C.setParam(c, 't.x', (anchor[0] - (anchor[0] - cx) * f) / W); C.setParam(c, 't.y', (anchor[1] - (anchor[1] - cy) * f) / H);
        readout(ev, Math.round(sc * 100) + '%');
      } else if (handle === 'crop') {
        const ar = (-fb.rot * Math.PI) / 180, dx = p.x - fb.cx, dy = p.y - fb.cy;
        const u = (dx * Math.cos(ar) - dy * Math.sin(ar)) / (fb.w * flx) + 0.5, v = (dx * Math.sin(ar) + dy * Math.cos(ar)) / (fb.h * fly) + 0.5;
        const opp = { l: 'r', r: 'l', t: 'b', b: 't' }[side];
        const raw = { l: u, r: 1 - u, t: v, b: 1 - v }[side];
        const val = +C.clamp(raw, 0, 1 - crop0[opp] - 0.03).toFixed(4);
        C.setParam(c, 'crop.' + side, val); readout(ev, `Crop ${Math.round(val * 100)}%`);
      } else if (handle === 'rot') {
        let ang = o.rotation + ((Math.atan2(p.y - cy, p.x - cx) - a0) * 180) / Math.PI;
        ang = ((ang + 540) % 360) - 180;
        if (ev.shiftKey) ang = Math.round(ang / 15) * 15;
        else for (const s of [-180, -90, -45, 0, 45, 90, 180]) if (Math.abs(ang - s) < 2.5) ang = s;
        C.setParam(c, 't.rotation', Math.round(ang * 10) / 10); readout(ev, Math.round(ang) + '°');
      } else {
        let nx = o.x + (p.x - p0.x) / W, ny = o.y + (p.y - p0.y) / H;
        let gx = [], gy = [];
        if (!ev.shiftKey) {
          const sx = snapAxis(nx * W + offX, hw, TX), sy = snapAxis(ny * H + offY, hh, TY);
          if (sx) { nx = (sx.at - offX) / W; gx = [sx.line]; } if (sy) { ny = (sy.at - offY) / H; gy = [sy.line]; }
        }
        guides(gx, gy);
        C.setParam(c, 't.x', nx); C.setParam(c, 't.y', ny); readout(ev, `x ${Math.round(nx * W)}  ·  y ${Math.round(ny * H)}`);
      }
      C.live();
    };
    const move = (ev) => { pend = ev; if (!raf) raf = requestAnimationFrame(apply); };
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up);
      if (raf) { cancelAnimationFrame(raf); apply(); }
      guides(); readout(null, null); wrap.classList.remove('tf-dragging');
      if (moved) C.commit(handle === 's' ? 'Resize' : handle === 'rot' ? 'Rotate' : handle === 'crop' ? 'Crop' : 'Move on canvas'); else C._txn = null;
    };
    wrap.classList.add('tf-dragging');
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  }
})(window.C);
