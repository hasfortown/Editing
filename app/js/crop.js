/* Cutroom — Crop: trim the edges of any clip, by dragging on the player or with sliders. Crops can be keyframed. */
(function (C) {
  const CR = (C.crop = {});
  let ui = null, scratch = null, active = null; // active = clip id while cropping on the player
  const MIN = 0.03;
  CR.ASPECTS = [['free', 'Free'], ['orig', 'Original'], ['1', '1:1'], ['1.7778', '16:9'], ['0.5625', '9:16'], ['0.8', '4:5'], ['1.3333', '4:3']];
  CR.activeOn = (c) => !!c && active === c.id;
  const dims = () => { const W = C.project.settings.width, H = C.project.settings.height; return { W, H, k: C.$('#canvasWrap').clientWidth / W }; };
  const evalNow = (c) => C.evalClip(c, C.UI.playhead - c.start);
  const cur = (c) => { const k = evalNow(c).crop || {}; return { l: k.l || 0, r: k.r || 0, t: k.t || 0, b: k.b || 0 }; };
  const write = (c, k) => { for (const s of ['l', 'r', 't', 'b']) C.setParam(c, 'crop.' + s, +C.clamp(k[s], 0, 0.97).toFixed(4)); };

  // largest centred crop with the given visible aspect (w/h)
  CR.aspectCrop = (c, A) => {
    const { W, H } = dims(); const b = C.clipBox(scratch, evalNow(c), W, H); const r = b.w / b.h;
    if (!A) return { l: 0, r: 0, t: 0, b: 0 };
    if (r > A) { const s = (1 - A / r) / 2; return { l: s, r: s, t: 0, b: 0 }; }
    const s = (1 - r / A) / 2; return { l: 0, r: 0, t: s, b: s };
  };
  CR.setAspect = (c, v) => {
    C.act('Crop aspect', () => { c.cropAspect = v; if (v !== 'free') write(c, CR.aspectCrop(c, v === 'orig' ? null : +v)); });
    C.inspector.render(true); render();
  };
  CR.reset = (c) => { C.act('Reset crop', () => { for (const s of ['l', 'r', 't', 'b']) if (c.kf) delete c.kf['crop.' + s]; delete c.crop; c.cropAspect = 'free'; }); C.inspector.render(true); render(); };

  CR.start = (c) => {
    if (!c || c.kind === 'audio' || c.kind === 'effect') return;
    if (C.UI.playhead < c.start || C.UI.playhead >= C.clipEnd(c)) C.engine.seek(c.start + Math.min(0.5, c.duration / 2));
    if (C.UI.playing) C.engine.pause();
    active = c.id; C.preview.update(); render();
  };
  CR.stop = () => { if (!active) return; active = null; render(); C.preview.update(); C.inspector.render(true); };
  CR.toggle = (c) => (active === (c && c.id) ? CR.stop() : CR.start(c));

  function render() {
    if (!ui) return;
    const c = active && C.getClip(active);
    if (!c || C.UI.playing || !C.selection.has(c.id)) { ui.classList.remove('on'); if (active && (!c || !C.selection.has(c.id))) active = null; return; }
    const ev = evalNow(c); const { W, H, k } = dims(); const b = C.clipBox(scratch, ev, W, H); const q = cur(c);
    const fx = ev.t.flipH ? -1 : 1, fy = ev.t.flipV ? -1 : 1;
    const full = ui.querySelector('.crop-full'), win = ui.querySelector('.crop-win');
    Object.assign(full.style, { left: (b.cx - b.w / 2) * k + 'px', top: (b.cy - b.h / 2) * k + 'px', width: b.w * k + 'px', height: b.h * k + 'px', transform: `rotate(${b.rot}deg) scale(${fx}, ${fy})` });
    const pos = { left: q.l * 100 + '%', top: q.t * 100 + '%', right: q.r * 100 + '%', bottom: q.b * 100 + '%' };
    Object.assign(win.style, pos); Object.assign(ui.querySelector('.crop-hole').style, pos);
    const vw = Math.round(b.w * (1 - q.l - q.r) / Math.abs(ev.t.scale || 1)), vh = Math.round(b.h * (1 - q.t - q.b) / Math.abs(ev.t.scale || 1));
    ui.querySelector('.crop-size').textContent = `${vw} × ${vh}`;
    const asp = c.cropAspect || 'free'; ui.querySelectorAll('[data-asp]').forEach((x) => x.classList.toggle('on', x.dataset.asp === asp));
    ui.classList.add('on');
  }
  CR.render = render;

  function onDown(e) {
    const h = e.target.closest('[data-ch]'); const bar = e.target.closest('.crop-bar');
    if (bar) { e.stopPropagation(); return; } // keep the player from treating bar clicks as deselects
    const c = active && C.getClip(active); if (!c) return;
    e.preventDefault(); e.stopPropagation();
    if (!h) { CR.stop(); return; } // click outside the clip finishes cropping
    const handle = h.dataset.ch; const ev = evalNow(c); const { W, H } = dims(); const b = C.clipBox(scratch, ev, W, H);
    const fx = ev.t.flipH ? -1 : 1, fy = ev.t.flipV ? -1 : 1, a = (-b.rot * Math.PI) / 180;
    const uv = (m) => { const p = C.preview.toProject(m); const dx = p.x - b.cx, dy = p.y - b.cy; return [(dx * Math.cos(a) - dy * Math.sin(a)) / (b.w * fx) + 0.5, (dx * Math.sin(a) + dy * Math.cos(a)) / (b.h * fy) + 0.5]; };
    const q0 = cur(c); const [u0, v0] = uv(e); const asp = c.cropAspect && c.cropAspect !== 'free' ? (c.cropAspect === 'orig' ? b.w / b.h : +c.cropAspect) : 0;
    let pend = null, raf = 0, moved = false; C.begin();
    const apply = () => {
      raf = 0; const m = pend; if (!m) return; pend = null; moved = true;
      const [u, v] = uv(m); const q = Object.assign({}, q0); const du = u - u0, dv = v - v0;
      if (handle === 'move') {
        const mx = C.clamp(du, -q0.l, q0.r), my = C.clamp(dv, -q0.t, q0.b); q.l = q0.l + mx; q.r = q0.r - mx; q.t = q0.t + my; q.b = q0.b - my;
      } else {
        if (handle.includes('l')) q.l = C.clamp(q0.l + du, 0, 1 - q0.r - MIN);
        if (handle.includes('r')) q.r = C.clamp(q0.r - du, 0, 1 - q0.l - MIN);
        if (handle.includes('t')) q.t = C.clamp(q0.t + dv, 0, 1 - q0.b - MIN);
        if (handle.includes('b')) q.b = C.clamp(q0.b - dv, 0, 1 - q0.t - MIN);
        const lock = asp || (m.shiftKey ? ((1 - q0.l - q0.r) * b.w) / ((1 - q0.t - q0.b) * b.h) : 0);
        if (lock) {
          const horiz = handle === 'l' || handle === 'r' || (handle.length === 2 && Math.abs(du) * b.w >= Math.abs(dv) * b.h);
          if (horiz) { // width drives height, centred on the old middle
            let vh = ((1 - q.l - q.r) * b.w) / lock / b.h; const mid = handle.length === 2 ? null : (q0.t + (1 - q0.b)) / 2;
            vh = Math.min(vh, 1); if (mid === null) { if (handle.includes('t')) q.t = C.clamp(1 - q0.b - vh, 0, 1); else q.b = C.clamp(1 - q0.t - vh, 0, 1); } else { q.t = C.clamp(mid - vh / 2, 0, 1 - vh); q.b = 1 - vh - q.t; }
          } else {
            let vw = ((1 - q.t - q.b) * b.h * lock) / b.w; const mid = handle.length === 2 ? null : (q0.l + (1 - q0.r)) / 2;
            vw = Math.min(vw, 1); if (mid === null) { if (handle.includes('l')) q.l = C.clamp(1 - q0.r - vw, 0, 1); else q.r = C.clamp(1 - q0.l - vw, 0, 1); } else { q.l = C.clamp(mid - vw / 2, 0, 1 - vw); q.r = 1 - vw - q.l; }
          }
        }
      }
      write(c, q); C.live(); render();
    };
    const mv = (m) => { pend = m; if (!raf) raf = requestAnimationFrame(apply); };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (raf) { cancelAnimationFrame(raf); apply(); } if (moved) C.commit('Crop'); else C._txn = null; };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  }

  // inspector section (Transform tab)
  CR.section = (body, c, h) => {
    const s = h.section(body, 'Crop', C.cropOn(c.crop) ? () => { for (const k of ['l', 'r', 't', 'b']) if (c.kf) delete c.kf['crop.' + k]; delete c.crop; c.cropAspect = 'free'; } : null);
    const row = C.h(`<div class="an-btns"><button class="btn ${CR.activeOn(c) ? 'primary' : ''}" data-a="crop">${C.icon('crop') || ''}<span>${CR.activeOn(c) ? 'Done cropping' : 'Crop on player'}</span></button></div>`);
    row.querySelector('[data-a=crop]').onclick = () => { CR.toggle(c); C.inspector.render(true); };
    s.appendChild(row);
    const asp = C.h(`<div class="crop-asp">${CR.ASPECTS.map(([v, l]) => `<button data-asp="${v}" class="${(c.cropAspect || 'free') === v ? 'on' : ''}">${l}</button>`).join('')}</div>`);
    asp.querySelectorAll('[data-asp]').forEach((b) => (b.onclick = () => CR.setAspect(c, b.dataset.asp)));
    s.appendChild(asp);
    const o = { min: 0, max: 0.95, step: 0.001, def: 0, fmt: (v) => Math.round(v * 100), parse: (x) => parseFloat(x) / 100, unit: '%', clamp: (v) => C.clamp(v, 0, 0.95) };
    h.prop(s, c, 'crop.l', 'Left', o); h.prop(s, c, 'crop.r', 'Right', o); h.prop(s, c, 'crop.t', 'Top', o); h.prop(s, c, 'crop.b', 'Bottom', o);
  };

  CR.init = () => {
    scratch = document.createElement('canvas').getContext('2d');
    ui = C.h(`<div class="crop-ui"><div class="crop-full"><div class="crop-dim"><div class="crop-hole"></div></div><div class="crop-win" data-ch="move">
      <i class="cg v1"></i><i class="cg v2"></i><i class="cg h1"></i><i class="cg h2"></i>
      ${['tl', 't', 'tr', 'r', 'br', 'b', 'bl', 'l'].map((x) => `<span class="ch ch-${x}" data-ch="${x}"></span>`).join('')}</div></div>
      <div class="crop-bar">${CR.ASPECTS.map(([v, l]) => `<button data-asp="${v}">${l}</button>`).join('')}<span class="crop-size"></span><button data-a="reset">Reset</button><button data-a="done" class="primary">Done</button></div></div>`);
    C.$('#overlay').appendChild(ui);
    ui.addEventListener('pointerdown', onDown);
    ui.addEventListener('dblclick', (e) => { if (e.target.closest('.crop-win')) CR.stop(); });
    ui.querySelectorAll('.crop-bar [data-asp]').forEach((b) => (b.onclick = () => { const c = C.getClip(active); if (c) CR.setAspect(c, b.dataset.asp); }));
    ui.querySelector('[data-a=reset]').onclick = () => { const c = C.getClip(active); if (c) CR.reset(c); };
    ui.querySelector('[data-a=done]').onclick = () => CR.stop();
    addEventListener('keydown', (e) => { if (!active) return; if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); CR.stop(); } }, true);
    ['drawn', 'change', 'select'].forEach((ev) => C.on(ev, render));
  };
})(window.C);
