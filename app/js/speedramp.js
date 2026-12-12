/* Cutroom — speed ramps: curve speed presets (velocity edits), a curve editor in the Speed tab, apply/remove that keep the
   same footage (the clip gets longer or shorter, like changing its speed). The time maths lives in render.js (C.srcOffset). */
(function (C) {
  const SR = (C.speedRamp = {});
  const RM = C.rampMath;
  const EPS = 0.02;

  SR.PRESETS = [
    { id: 'velocity', name: 'Velocity', tip: 'Fast in, a slow-motion hit in the middle, fast out', pts: [[0, 2.6], [0.36, 2.6], [0.48, 0.3], [0.62, 0.3], [0.74, 2.6], [1, 2.6]] },
    { id: 'slowhit', name: 'Slow hit', tip: 'Races in, then drops into slow motion', pts: [[0, 2.8], [0.5, 2.8], [0.66, 0.3], [1, 0.3]] },
    { id: 'launch', name: 'Launch', tip: 'Slow motion that shoots off fast', pts: [[0, 0.35], [0.45, 0.35], [0.62, 3], [1, 3]] },
    { id: 'double', name: 'Double hit', tip: 'Two slow-motion hits', pts: [[0, 2.4], [0.18, 2.4], [0.27, 0.35], [0.36, 0.35], [0.45, 2.4], [0.58, 2.4], [0.67, 0.35], [0.76, 0.35], [0.85, 2.4], [1, 2.4]] },
    { id: 'timestop', name: 'Time stop', tip: 'Normal speed, an almost frozen moment, then normal again', pts: [[0, 1], [0.3, 1], [0.42, 0.12], [0.62, 0.12], [0.74, 1], [1, 1]] },
    { id: 'rushin', name: 'Rush in', tip: 'A burst of speed at the start, then normal', pts: [[0, 4], [0.18, 4], [0.34, 1], [1, 1]] },
    { id: 'rushout', name: 'Rush out', tip: 'Normal, then a burst of speed at the end', pts: [[0, 1], [0.66, 1], [0.82, 4], [1, 4]] },
    { id: 'speedup', name: 'Speed up', tip: 'Gets faster and faster', pts: [[0, 0.6], [1, 3.2]] },
    { id: 'slowdown', name: 'Slow down', tip: 'Gets slower and slower', pts: [[0, 3.2], [1, 0.6]] },
  ];
  SR.preset = (id) => SR.PRESETS.find((p) => p.id === id || p.name.toLowerCase() === String(id).toLowerCase()) || null;

  const rampable = (c) => c && (c.kind === 'video' || c.kind === 'audio') && !c.freeze;
  // a clip plus its linked twins (the same footage on another track, e.g. its own sound)
  const twinsOf = (c) => (c.group ? C.allClips().filter((x) => x.id !== c.id && x.group === c.group && rampable(x) && x.mediaId === c.mediaId && Math.abs(x.start - c.start) < 1e-3 && Math.abs(x.duration - c.duration) < 1e-3) : []);
  const expand = (clips) => {
    const seen = new Set(), out = [];
    for (const c of [...clips].filter(rampable).sort((a, b) => a.start - b.start)) {
      if (seen.has(c.id)) continue;
      const set = [c, ...twinsOf(c)]; set.forEach((x) => seen.add(x.id)); out.push(set);
    }
    return out;
  };
  // after a clip changed length: keep what follows on its track (and their linked clips) touching it, never overlapping
  const fitAfter = (set, oldEnd) => {
    const delta = C.clipEnd(set[0]) - oldEnd; if (Math.abs(delta) < 1e-6) return;
    const move = new Set();
    for (const c of set) {
      const after = C.clipsOn(c.trackId).filter((x) => !set.includes(x) && x.start >= oldEnd - EPS);
      const first = after.reduce((m, x) => (!m || x.start < m.start ? x : m), null);
      if (!first) continue;
      const touching = Math.abs(first.start - oldEnd) < EPS, overlap = first.start < C.clipEnd(c) - 1e-4;
      if (!touching && !overlap) continue;
      for (const x of after) { move.add(x); if (x.group) for (const y of C.allClips()) if (y.group === x.group && y.start >= oldEnd - EPS && !set.includes(y)) move.add(y); }
    }
    for (const x of move) x.start = Math.max(0, C.snapTime(x.start + delta));
  };
  // put a ramp on one set of twins, keeping the footage they show (span = source seconds to keep)
  const setRamp = (set, pts, name, span) => {
    const c = set[0], oldEnd = C.clipEnd(c);
    span = span ?? C.srcSpan(c);
    const d = Math.max(C.frame() * 2, C.snapTime(span / (c.speed * RM.avg(pts))));
    for (const x of set) { x.ramp = { pts, a: 0, len: d, name: name || 'Custom' }; x.duration = d; x.fadeIn = Math.min(x.fadeIn || 0, d); x.fadeOut = Math.min(x.fadeOut || 0, d - x.fadeIn); }
    fitAfter(set, oldEnd);
  };
  const clearRamp = (set) => {
    const c = set[0], oldEnd = C.clipEnd(c), span = C.srcSpan(c);
    const d = Math.max(C.frame(), C.snapTime(span / c.speed));
    for (const x of set) { delete x.ramp; x.duration = d; x.fadeIn = Math.min(x.fadeIn || 0, d); x.fadeOut = Math.min(x.fadeOut || 0, d - x.fadeIn); }
    fitAfter(set, oldEnd);
  };

  // apply a preset (id or object) or a list of points to clips — one undo step
  SR.apply = (clips, what, opts = {}) => {
    const p = typeof what === 'string' ? SR.preset(what) : Array.isArray(what) ? { name: opts.name || 'Custom', pts: what } : what;
    const pts = p && RM.clean(p.pts); if (!pts) return 0;
    const sets = expand(clips); if (!sets.length) { if (!opts.quiet) C.toast('Speed ramps work on video and audio clips', 'info'); return 0; }
    const run = () => { for (const set of sets) setRamp(set, pts, p.name); };
    if (opts.noUndo) run(); else C.act('Speed ramp: ' + p.name, run);
    return sets.length;
  };
  SR.remove = (clips, opts = {}) => {
    const sets = expand(clips).filter((s) => C.isRamped(s[0])); if (!sets.length) return 0;
    const run = () => { for (const set of sets) clearRamp(set); };
    if (opts.noUndo) run(); else C.act('Remove speed ramp', run);
    return sets.length;
  };
  // the part of the curve a (trimmed or split) clip actually shows, as its own 0…1 curve
  SR.visiblePts = (c) => {
    const r = c.ramp, a = r.a, b = r.a + c.duration / r.len;
    if (Math.abs(a) < 1e-4 && Math.abs(b - 1) < 1e-4) return r.pts.map((p) => p.slice());
    const inner = r.pts.filter((p) => p[0] > a + 1e-3 && p[0] < b - 1e-3).map((p) => [(p[0] - a) / (b - a), p[1]]);
    return RM.clean([[0, RM.m(r.pts, a)], ...inner, [1, RM.m(r.pts, b)]]);
  };

  // ---------- small curve drawings ----------
  const ylog = (m, h, pad = 3) => { const k = Math.log10(C.clamp(m, 0.1, 10)); return pad + (1 - (k + 1) / 2) * (h - pad * 2); };
  SR.svg = (pts, w = 64, h = 30) => {
    const n = 40, d = []; for (let i = 0; i <= n; i++) { const u = i / n; d.push(`${(u * w).toFixed(1)},${ylog(RM.m(pts, u), h).toFixed(1)}`); }
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" class="ramp-svg"><line x1="0" x2="${w}" y1="${h / 2}" y2="${h / 2}" class="one"/><polyline points="${d.join(' ')}"/></svg>`;
  };
  // the curve drawn across a clip on the timeline (only the part the clip shows)
  SR.clipOverlay = (c, w) => {
    const r = c.ramp, n = Math.max(8, Math.min(160, Math.round(w / 4))), d = [];
    for (let i = 0; i <= n; i++) { const x = (i / n) * w; d.push(`${x.toFixed(1)},${ylog(RM.m(r.pts, r.a + (x / w) * (c.duration / r.len)), 100, 12).toFixed(1)}`); }
    return `<svg class="ramp-line" preserveAspectRatio="none" viewBox="0 0 ${w} 100" width="100%" height="100%"><line x1="0" x2="${w}" y1="50" y2="50" class="one" vector-effect="non-scaling-stroke"/><polyline points="${d.join(' ')}" vector-effect="non-scaling-stroke"/></svg>`;
  };

  // ---------- the Speed tab section ----------
  SR.section = (body, c, h) => {
    const s = h.section(body, 'Speed ramp');
    const ramped = C.isRamped(c);
    s.appendChild(C.h(`<p class="hint" style="margin:0 0 8px">Speeds the clip up and down along a curve — the slow-motion “hit” of a velocity edit. It keeps the same footage, so the clip gets longer or shorter.</p>`));
    const grid = C.h('<div class="ramp-grid"></div>');
    const cur = ramped ? c.ramp.name : null;
    for (const p of SR.PRESETS) {
      const b = C.h(`<button class="ramp-card ${cur === p.name ? 'on' : ''}" data-tip="${C.esc(p.tip)}">${SR.svg(p.pts)}<span>${C.esc(p.name)}</span></button>`);
      b.onclick = () => { SR.apply([c], p); C.inspector.render(true); };
      grid.appendChild(b);
    }
    s.appendChild(grid);
    if (!ramped) return;
    const ed = C.h(`<div class="ramp-editor"><canvas></canvas><div class="ramp-scale"><span>10×</span><span>1×</span><span>0.1×</span></div></div>`);
    s.appendChild(ed);
    const info = C.h('<div class="ramp-info hint"></div>'); s.appendChild(info);
    const row = C.h(`<div class="ramp-actions"><button class="btn sm" data-a="blur">${C.icon('trail')}<span>Motion trail on fast parts</span></button><button class="btn sm ghost" data-a="off">${C.icon('x')}<span>Remove ramp</span></button></div>`);
    s.appendChild(row);
    const hasTrail = () => (c.effects || []).some((e) => e.type === 'echo' && e.p && e.p.fast);
    const blurBtn = row.querySelector('[data-a=blur]');
    const syncBtn = () => blurBtn.classList.toggle('on', hasTrail());
    syncBtn();
    blurBtn.onclick = () => {
      C.act(hasTrail() ? 'Remove motion trail' : 'Motion trail on fast parts', () => {
        if (hasTrail()) c.effects = c.effects.filter((e) => !(e.type === 'echo' && e.p && e.p.fast));
        else { const e = C.fx.newEffect('echo', { fast: true, copies: 6, length: 0.16, decay: 70, mode: 'blend', strength: 85 }); if (e) c.effects = (c.effects || []).concat(e); }
      });
      syncBtn(); C.inspector.render(true);
    };
    row.querySelector('[data-a=off]').onclick = () => { SR.remove([c]); C.inspector.render(true); };
    s.appendChild(C.h('<p class="hint" style="margin-top:8px">Drag the dots to change the speed · double-click the line to add a dot · right-click a dot to remove it.</p>'));
    mountEditor(ed, c, info);
  };

  function mountEditor(wrap, c, info) {
    const cv = wrap.querySelector('canvas'), cx = cv.getContext('2d');
    let pts = SR.visiblePts(c), drag = -1, hover = -1, span0 = null, dirty = false;
    const H = 132, PAD = 10;
    const size = () => { const w = Math.max(160, wrap.clientWidth || 260); const dpr = devicePixelRatio || 1; cv.width = w * dpr; cv.height = H * dpr; cv.style.width = w + 'px'; cv.style.height = H + 'px'; cx.setTransform(dpr, 0, 0, dpr, 0, 0); return w; };
    let W = size();
    const X = (u) => PAD + u * (W - PAD * 2), U = (x) => C.clamp((x - PAD) / (W - PAD * 2), 0, 1);
    const Y = (m) => ylog(m, H, PAD), M = (y) => Math.pow(10, (1 - (C.clamp(y, PAD, H - PAD) - PAD) / (H - PAD * 2)) * 2 - 1);
    const css = getComputedStyle(document.documentElement);
    const col = (n, d) => (css.getPropertyValue(n) || d).trim() || d;
    const draw = () => {
      cx.clearRect(0, 0, W, H);
      const line = col('--line', '#262832'), muted = col('--muted', '#7d8191'), acc = col('--accent', '#19d3c5');
      cx.lineWidth = 1;
      for (const g of [0.25, 0.5, 1, 2, 4]) { cx.strokeStyle = g === 1 ? muted : line; cx.setLineDash(g === 1 ? [4, 4] : []); cx.beginPath(); cx.moveTo(PAD, Y(g) + 0.5); cx.lineTo(W - PAD, Y(g) + 0.5); cx.stroke(); }
      cx.setLineDash([]);
      // the shape under the curve
      cx.beginPath(); cx.moveTo(X(0), Y(1));
      for (let i = 0; i <= 120; i++) { const u = i / 120; cx.lineTo(X(u), Y(RM.m(pts, u))); }
      cx.lineTo(X(1), Y(1)); cx.closePath(); cx.fillStyle = 'rgba(25,211,197,.12)'; cx.fill();
      cx.beginPath(); for (let i = 0; i <= 120; i++) { const u = i / 120; const y = Y(RM.m(pts, u)); i ? cx.lineTo(X(u), y) : cx.moveTo(X(u), y); }
      cx.strokeStyle = acc; cx.lineWidth = 2; cx.stroke();
      // playhead
      const t = C.UI.playhead; if (t >= c.start && t <= C.clipEnd(c)) { const u = C.clamp((t - c.start) / c.duration, 0, 1); cx.strokeStyle = 'rgba(255,255,255,.55)'; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(X(u) + 0.5, PAD - 4); cx.lineTo(X(u) + 0.5, H - PAD + 4); cx.stroke(); }
      pts.forEach((p, i) => { cx.beginPath(); cx.arc(X(p[0]), Y(p[1]), i === drag || i === hover ? 6 : 4.5, 0, Math.PI * 2); cx.fillStyle = i === drag ? '#fff' : acc; cx.fill(); cx.strokeStyle = 'rgba(0,0,0,.55)'; cx.lineWidth = 1.5; cx.stroke(); });
      if (drag >= 0) { const p = pts[drag]; const lab = (p[1] >= 1 ? p[1].toFixed(1) : p[1].toFixed(2)) + '×'; cx.font = '600 11px ' + col('--mono', 'monospace'); const tw = cx.measureText(lab).width; const lx = C.clamp(X(p[0]) - tw / 2 - 4, 0, W - tw - 8), ly = Y(p[1]) > 26 ? Y(p[1]) - 24 : Y(p[1]) + 10; cx.fillStyle = 'rgba(0,0,0,.75)'; cx.fillRect(lx, ly, tw + 8, 16); cx.fillStyle = '#fff'; cx.fillText(lab, lx + 4, ly + 12); }
      const src = C.srcSpan(c);
      info.textContent = `${src.toFixed(2)} s of footage plays in ${c.duration.toFixed(2)} s · ${(Math.min(...pts.map((p) => p[1])) * c.speed).toFixed(2)}× to ${(Math.max(...pts.map((p) => p[1])) * c.speed).toFixed(2)}×`;
    };
    draw();
    const hit = (e) => { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let best = -1, bd = 11; pts.forEach((p, i) => { const d = Math.hypot(X(p[0]) - x, Y(p[1]) - y); if (d < bd) { bd = d; best = i; } }); return { i: best, x, y }; };
    const push = () => { C.begin(); const set = [c, ...twinsOf(c)]; setRamp(set, RM.clean(pts) || pts, 'Custom', span0); dirty = true; C.live(); draw(); };
    cv.addEventListener('pointermove', (e) => { if (drag >= 0) return; const h = hit(e); if (h.i !== hover) { hover = h.i; cv.style.cursor = h.i >= 0 ? 'grab' : 'crosshair'; draw(); } });
    cv.addEventListener('pointerleave', () => { if (hover !== -1 && drag < 0) { hover = -1; draw(); } });
    cv.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return; const h = hit(e); if (h.i < 0) return;
      e.preventDefault(); cv.setPointerCapture(e.pointerId); drag = h.i; span0 = C.srcSpan(c); dirty = false; cv.style.cursor = 'grabbing';
      const r = cv.getBoundingClientRect();
      const mv = (ev) => {
        const p = pts[drag]; const x = ev.clientX - r.left, y = ev.clientY - r.top;
        if (drag > 0 && drag < pts.length - 1) p[0] = C.clamp(U(x), pts[drag - 1][0] + 0.02, pts[drag + 1][0] - 0.02);
        let m = M(y); if (!ev.shiftKey) for (const g of [0.25, 0.5, 1, 2, 4]) if (Math.abs(Math.log(m / g)) < 0.06) m = g;
        p[1] = Math.round(m * 1000) / 1000; push();
      };
      const up = () => { cv.removeEventListener('pointermove', mv); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); drag = -1; cv.style.cursor = 'grab'; if (dirty) { C.commit('Edit speed ramp'); C.inspector.render(true); } else draw(); };
      cv.addEventListener('pointermove', mv); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    });
    cv.addEventListener('dblclick', (e) => {
      const h = hit(e); if (h.i >= 0) return; const u = U(h.x); if (u <= 0.01 || u >= 0.99) return;
      span0 = C.srcSpan(c); pts.push([u, Math.round(M(h.y) * 1000) / 1000]); pts.sort((a, b) => a[0] - b[0]); push(); C.commit('Add speed point'); C.inspector.render(true);
    });
    cv.addEventListener('contextmenu', (e) => {
      e.preventDefault(); const h = hit(e); if (h.i < 0) return;
      if (h.i === 0 || h.i === pts.length - 1) { if (pts.length <= 2) return; pts[h.i][1] = pts[h.i === 0 ? 1 : pts.length - 2][1]; }
      else pts.splice(h.i, 1);
      span0 = C.srcSpan(c); push(); C.commit('Remove speed point'); C.inspector.render(true);
    });
    const onTime = () => { if (!cv.isConnected) { setTimeout(() => C.off('time', onTime)); return; } if (drag < 0) draw(); };
    C.on('time', onTime);
    new ResizeObserver(() => { if (!cv.isConnected) return; const w = size(); if (w !== W) { W = w; draw(); } else draw(); }).observe(wrap);
  }
})(window.C);
