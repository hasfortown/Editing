/* Cutroom — pro editing (1.23): workspaces, the slip / slide / rate-stretch / track-select-forward tools, video scopes,
   a pace check for long shots and quick cuts, and safe zones. Layout rules: docs/DESIGN.md. */
(function (C) {
  const P = (C.pro = {});
  const store = { get: (k, d) => { try { const v = localStorage.getItem('cutroom.' + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } }, set: (k, v) => { try { localStorage.setItem('cutroom.' + k, JSON.stringify(v)); } catch (_) {} } };
  const isAV = (c) => c && (c.kind === 'video' || c.kind === 'audio') && !c.freeze;
  const twinsOf = (c) => (c.group ? C.allClips().filter((x) => x.id !== c.id && x.group === c.group && x.mediaId === c.mediaId && Math.abs(x.start - c.start) < 1e-3 && Math.abs(x.duration - c.duration) < 1e-3) : []);
  const clipNode = (id) => document.querySelector(`#tlTracks .clip[data-clip="${id}"]`);
  const fmt = (s) => C.fmtTC(s, Math.round(C.fps()));

  // ---------- floating readout while dragging with a tool ----------
  let tipEl = null;
  const tip = (e, html) => { if (!tipEl) { tipEl = C.h('<div class="tool-readout"></div>'); document.body.appendChild(tipEl); } tipEl.innerHTML = html; tipEl.style.left = e.clientX + 14 + 'px'; tipEl.style.top = e.clientY - 34 + 'px'; tipEl.style.display = 'block'; };
  const tipOff = () => { if (tipEl) tipEl.style.display = 'none'; };
  let seekRaf = 0; const reseek = () => { if (seekRaf) return; seekRaf = requestAnimationFrame(() => { seekRaf = 0; C.engine.seek(C.UI.playhead); }); };
  // drag helper: C.begin() → live changes → one undo step (or nothing if it didn't move)
  const drag = (e, label, onMove) => {
    e.stopPropagation(); e.preventDefault();
    const x0 = e.clientX; let moved = false;
    C.tl.beginDrag(); C.begin();
    const mv = (ev) => { const dx = ev.clientX - x0; if (!moved && Math.abs(dx) < 3) return; moved = true; onMove(dx / C.UI.pps, ev); C.engine.requestDraw(); };
    const up = () => {
      removeEventListener('pointermove', mv); removeEventListener('pointerup', up); tipOff(); C.tl.showSnap(null);
      C.tl.endDrag();
      if (moved) C.commit(label); else { C._txn = null; }
      C.tl.render(); reseek();
    };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
    return true;
  };

  // ---------- tools ----------
  P.toolDown = (e, c, lane, tr, clipE) => {
    const t = C.UI.tool;
    if (t === 'trackfwd') return trackForward(e, c, lane, tr);
    if (!c || (tr && tr.locked)) return false;
    if (t === 'slip') return slip(e, c);
    if (t === 'slide') return slide(e, c);
    if (t === 'stretch' && e.target.classList.contains('trim')) return stretch(e, c, e.target.classList.contains('l') ? 'l' : 'r');
    return false;
  };

  // A: everything from the click onwards on this track (Shift: on every track), then drag it
  function trackForward(e, c, lane, tr) {
    e.preventDefault();
    const t0 = c ? c.start : C.tl.timeAt(e.clientX);
    const tid = lane.parentElement.dataset.track;
    const ids = C.allClips().filter((x) => (e.shiftKey || x.trackId === tid) && !(C.project.tracks[x.trackId] || {}).locked && x.start >= t0 - 1e-4).map((x) => x.id);
    if (!ids.length) { C.toast('Nothing after this point on the track', 'info', 1500); return true; }
    C.select(ids);
    const primary = c && C.selection.has(c.id) ? c : C.selectedClips().sort((a, b) => a.start - b.start)[0];
    if (primary) C.tl.moveDrag(e, primary);
    return true;
  }

  // Y: same place and length, earlier or later footage
  function slip(e, c) {
    const m = C.mediaOf(c);
    if (!isAV(c) || !m || !m.duration) { C.toast('Slip works on video and audio clips', 'info', 1800); return true; }
    if (!C.selection.has(c.id)) C.select([c.id]);
    const set = [c, ...twinsOf(c)], o = set.map((x) => x.in);
    const span = C.srcSpan(c), maxIn = Math.max(0, m.duration - span - 0.01);
    if (maxIn < 0.02) { C.toast('This clip already uses all of its footage — trim it first to slip it', 'info', 2400); return true; }
    return drag(e, 'Slip clip', (dt, ev) => {
      const nin = C.clamp(o[0] - C.srcOffset(c, dt), 0, maxIn);
      set.forEach((x, i) => { x.in = C.clamp(o[i] + (nin - o[0]), 0, maxIn); });
      tip(ev, `<b>Slip</b> in ${fmt(c.in)} · out ${fmt(c.in + span)} <span>${nin - o[0] >= 0 ? '+' : '−'}${Math.abs(nin - o[0]).toFixed(2)}s</span>`);
      const n = clipNode(c.id); if (n) n.classList.add('tool-live');
      reseek();
    });
  }

  // U: move between the neighbours; the one before gets longer/shorter, the one after starts later/earlier
  function slide(e, c) {
    const prev = C.prevAdjacent(c), next = C.nextAdjacent(c);
    if (!prev && !next) return false; // nothing to slide against: a normal move
    if (!C.selection.has(c.id)) C.select([c.id]);
    const fr = C.frame();
    const grp = (x) => (x ? [x, ...twinsOf(x)] : []);
    const S = { c: grp(c), p: grp(prev), n: grp(next) };
    const snap = (arr) => arr.map((x) => ({ x, start: x.start, duration: x.duration, in: x.in, ramp: x.ramp }));
    const O = { c: snap(S.c), p: snap(S.p), n: snap(S.n) };
    let lo = -c.start, hi = Infinity;
    if (prev) { lo = Math.max(lo, -(prev.duration - fr)); if (isAV(prev)) { const m = C.mediaOf(prev); if (m && m.duration) hi = Math.min(hi, C.tlOffset(prev, m.duration - prev.in) - prev.duration); } }
    if (next) { hi = Math.min(hi, next.duration - fr); if (isAV(next)) lo = Math.max(lo, C.tlOffset(next, -next.in)); }
    if (hi < lo) { hi = lo = 0; }
    return drag(e, 'Slide clip', (dt, ev) => {
      const d = C.snapTime(C.clamp(dt, lo, hi));
      for (const o of [...O.c, ...O.p, ...O.n]) Object.assign(o.x, { start: o.start, duration: o.duration, in: o.in, ramp: o.ramp });
      for (const o of O.c) o.x.start = o.start + d;
      for (const o of O.p) o.x.duration = o.duration + d;
      for (const o of O.n) { o.x.start = o.start + d; o.x.duration = o.duration - d; C.headMoved(o.x, d); }
      for (const o of [...O.c, ...O.p, ...O.n]) { const n = clipNode(o.x.id); if (n) { n.style.left = o.x.start * C.UI.pps + 'px'; n.style.width = Math.max(2, o.x.duration * C.UI.pps) + 'px'; } }
      tip(ev, `<b>Slide</b> ${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(2)}s${prev ? ` · before: ${prev.duration.toFixed(2)}s` : ''}${next ? ` · after: ${next.duration.toFixed(2)}s` : ''}`);
      reseek();
    });
  }

  // Shift+R: drag an edge to change speed so the same footage fills the new length
  function stretch(e, c, side) {
    if (!isAV(c)) return false; // images and text: a normal trim
    if (!C.selection.has(c.id)) C.select([c.id]);
    const set = [c, ...twinsOf(c)];
    const o = set.map((x) => ({ x, start: x.start, duration: x.duration, speed: x.speed, ramp: x.ramp }));
    const o0 = o[0], end = o0.start + o0.duration;
    const others = C.clipsOn(c.trackId).filter((x) => !set.includes(x));
    const prevEnd = Math.max(0, ...others.filter((x) => C.clipEnd(x) <= o0.start + 1e-4).map(C.clipEnd));
    const nextStart = Math.min(Infinity, ...others.filter((x) => x.start >= end - 1e-4).map((x) => x.start));
    const minD = (o0.duration * o0.speed) / 16, maxD = (o0.duration * o0.speed) / 0.1;
    const pts = C.tl.snapPoints(new Set(set.map((x) => x.id)));
    return drag(e, 'Rate stretch', (dt, ev) => {
      let d = side === 'r' ? o0.duration + dt : o0.duration - dt, snapT = null;
      const edge = side === 'r' ? o0.start + d : end - d;
      if (C.UI.snap && !ev.shiftKey) for (const p of pts) if (Math.abs(p - edge) < 8 / C.UI.pps) { d = side === 'r' ? p - o0.start : end - p; snapT = p; break; }
      d = C.clamp(d, Math.max(minD, C.frame()), Math.min(maxD, side === 'r' ? nextStart - o0.start : end - prevEnd));
      d = Math.max(C.frame(), C.snapTime(d));
      for (const q of o) {
        const k = q.duration / d; q.x.speed = q.speed * k; q.x.duration = d; q.x.start = side === 'r' ? q.start : end - d;
        if (q.ramp) q.x.ramp = Object.assign({}, q.ramp, { len: q.ramp.len / k });
        q.x.fadeIn = Math.min(q.x.fadeIn || 0, d); q.x.fadeOut = Math.min(q.x.fadeOut || 0, d - q.x.fadeIn);
      }
      C.tl.showSnap(snapT);
      const n = clipNode(c.id); if (n) { n.style.left = c.start * C.UI.pps + 'px'; n.style.width = d * C.UI.pps + 'px'; }
      tip(ev, `<b>${(+c.speed.toFixed(2))}×</b> · ${d.toFixed(2)}s`);
    });
  }

  // ---------- workspaces ----------
  const W = (P.ws = {});
  W.LIST = [
    { id: 'edit', name: 'Edit', icon: 'film', lib: 'media', tab: 'video', tl: null, scopes: false, tip: 'Cutting and arranging' },
    { id: 'effects', name: 'Effects', icon: 'wand', lib: 'effects', tab: 'effects', tl: 0.33, scopes: false, tip: 'Effects, transitions and edit styles' },
    { id: 'color', name: 'Color', icon: 'droplet', lib: 'filters', tab: 'color', tl: 0.28, scopes: true, tip: 'Grading with scopes' },
    { id: 'audio', name: 'Audio', icon: 'audio', lib: 'media', tab: 'audio', tl: 0.5, scopes: false, tip: 'Levels, fades and voice' },
    { id: 'captions', name: 'Captions', icon: 'text', lib: 'text', tab: 'text', tl: 0.36, scopes: false, tip: 'Titles and captions' },
  ];
  W.cur = 'edit';
  const tlH = () => parseInt(getComputedStyle(document.documentElement).getPropertyValue('--tl-h'), 10) || 330;
  const setTlH = (px) => { px = C.clamp(Math.round(px), 160, Math.max(170, innerHeight - 330)); document.documentElement.style.setProperty('--tl-h', px + 'px'); };
  W.set = (id, o = {}) => {
    const w = W.LIST.find((x) => x.id === id); if (!w) return;
    if (!o.boot && W.cur !== id) store.set('ws.tlh.' + W.cur, tlH());
    W.cur = id; store.set('ws', id);
    document.body.dataset.ws = id;
    C.$$('#wsSwitch button').forEach((b) => { const on = b.dataset.ws === id; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    const saved = store.get('ws.tlh.' + id, null);
    if (saved) setTlH(saved); else if (w.tl) setTlH(innerHeight * w.tl); else if (!o.boot) { const g = store.get('tlh', null); if (g) setTlH(g); }
    P.scopes.show(store.get('ws.scopes.' + id, w.scopes), true);
    if (!o.boot) { C.library.show(w.lib); C.emit('inspectTab', w.tab); }
    requestAnimationFrame(() => { try { C.engine.layout(); C.tl.render(); } catch (_) {} });
  };
  W.reset = (id) => { store.set('ws.tlh.' + id, null); store.set('ws.scopes.' + id, null); W.set(id); C.toast(`${W.LIST.find((x) => x.id === id).name} workspace reset`, 'info', 1400); };
  function initWorkspaces() {
    const bar = C.$('#wsSwitch'); if (!bar) return;
    bar.innerHTML = W.LIST.map((w, i) => `<button data-ws="${w.id}" role="tab" data-tip="${w.name} workspace — ${w.tip} (Alt+${i + 1}) · right-click to reset">${C.icon(w.icon)}<span class="lbl">${w.name}</span></button>`).join('');
    bar.querySelectorAll('button').forEach((b) => {
      b.onclick = () => W.set(b.dataset.ws);
      b.oncontextmenu = (e) => { e.preventDefault(); W.reset(b.dataset.ws); };
    });
    // remember timeline height per workspace when the divider is dragged
    const rz = C.$('#tlResizer'); if (rz) rz.addEventListener('pointerdown', () => addEventListener('pointerup', () => setTimeout(() => store.set('ws.tlh.' + W.cur, tlH()), 0), { once: true }));
    addEventListener('keydown', (e) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || C.mode !== 'video' || C.isTyping() || C.modalOpen()) return;
      const n = parseInt(e.key, 10); if (n >= 1 && n <= W.LIST.length) { e.preventDefault(); W.set(W.LIST[n - 1].id); }
    });
    W.set(store.get('ws', 'edit'), { boot: true });
  }

  // ---------- video scopes ----------
  const SC = (P.scopes = { on: false, mode: store.get('scopes.mode', 'waveform') });
  const MODES = [['waveform', 'Waveform'], ['parade', 'Parade'], ['vector', 'Vector'], ['histogram', 'Histogram']];
  let scPanel = null, scCv = null, scSample = null, scTimer = 0, scLast = 0;
  SC.show = (v, fromWs) => {
    SC.on = v == null ? !SC.on : !!v;
    const ws = C.$('.workspace'); if (ws) ws.classList.toggle('has-scopes', SC.on);
    const b = C.$('#btnScopes'); if (b) b.classList.toggle('on', SC.on);
    if (!fromWs) store.set('ws.scopes.' + W.cur, SC.on);
    if (SC.on) { buildScopes(); SC.request(); }
    requestAnimationFrame(() => { try { C.engine.layout(); } catch (_) {} });
  };
  function buildScopes() {
    scPanel = C.$('#scopesPanel'); if (!scPanel || scPanel.dataset.built) return;
    scPanel.dataset.built = '1';
    scPanel.innerHTML = `<div class="sc-head"><span class="sc-title">${C.icon('scopes')}Scopes</span><div class="seg sc-modes">${MODES.map(([k, l]) => `<button data-m="${k}" class="${k === SC.mode ? 'on' : ''}">${l}</button>`).join('')}</div><button class="icon-btn sc-x" data-tip="Hide scopes">${C.icon('x')}</button></div><div class="sc-body"><canvas></canvas></div>`;
    scCv = scPanel.querySelector('canvas');
    scPanel.querySelectorAll('.sc-modes button').forEach((b) => (b.onclick = () => { SC.mode = b.dataset.m; store.set('scopes.mode', SC.mode); scPanel.querySelectorAll('.sc-modes button').forEach((x) => x.classList.toggle('on', x === b)); SC.request(true); }));
    scPanel.querySelector('.sc-x').onclick = () => SC.show(false);
    new ResizeObserver(() => SC.request(true)).observe(scPanel.querySelector('.sc-body'));
  }
  // redraw at most ~8 times a second, and only when the picture changed
  SC.request = (now) => {
    if (!SC.on || !scCv) return;
    if (scTimer) return;
    const wait = now ? 0 : Math.max(0, 125 - (performance.now() - scLast));
    scTimer = setTimeout(() => { scTimer = 0; scLast = performance.now(); try { drawScopes(); } catch (e) { console.warn('scopes', e); } }, wait);
  };
  function drawScopes() {
    const src = C.$('#previewCanvas'); if (!src || !src.width || !scCv.isConnected) return;
    const body = scCv.parentElement; const cw = Math.max(120, body.clientWidth), ch = Math.max(90, body.clientHeight);
    const dpr = devicePixelRatio || 1; if (scCv.width !== Math.round(cw * dpr) || scCv.height !== Math.round(ch * dpr)) { scCv.width = Math.round(cw * dpr); scCv.height = Math.round(ch * dpr); scCv.style.width = cw + 'px'; scCv.style.height = ch + 'px'; }
    const sw = 192, sh = Math.max(8, Math.round((192 * src.height) / src.width));
    if (!scSample) scSample = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    if (scSample.canvas.width !== sw || scSample.canvas.height !== sh) { scSample.canvas.width = sw; scSample.canvas.height = sh; }
    scSample.drawImage(src, 0, 0, sw, sh);
    const px = scSample.getImageData(0, 0, sw, sh).data;
    const g = scCv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
    const css = getComputedStyle(document.documentElement); const acc = (css.getPropertyValue('--accent') || '#19d3c5').trim();
    const grid = 'rgba(255,255,255,.09)', lab = 'rgba(255,255,255,.38)';
    g.font = '9px ' + (css.getPropertyValue('--mono') || 'monospace'); g.textBaseline = 'middle';
    const density = (bw, bh, plot) => { const buf = new Float32Array(bw * bh); plot(buf); let mx = 0; for (const v of buf) if (v > mx) mx = v; return { buf, mx }; };
    const blit = (bw, bh, layers, x, y, w, h) => { // layers: [{buf, mx, rgb}]
      const id = new ImageData(bw, bh); const d = id.data;
      for (const L of layers) { const lm = Math.log(1 + (L.mx || 1)); for (let i = 0; i < bw * bh; i++) { const v = L.buf[i]; if (!v) continue; const a = Math.min(255, 60 + Math.pow(Math.log(1 + v) / lm, 0.55) * 230); d[i * 4] = Math.min(255, d[i * 4] + (L.rgb[0] * a) / 255); d[i * 4 + 1] = Math.min(255, d[i * 4 + 1] + (L.rgb[1] * a) / 255); d[i * 4 + 2] = Math.min(255, d[i * 4 + 2] + (L.rgb[2] * a) / 255); d[i * 4 + 3] = 255; } }
      const t = document.createElement('canvas'); t.width = bw; t.height = bh; t.getContext('2d').putImageData(id, 0, 0);
      g.save(); g.globalCompositeOperation = 'lighter'; g.imageSmoothingEnabled = true; g.drawImage(t, x, y, w, h); g.restore();
    };
    const hexRgb = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(h); const n = m ? parseInt(m[1], 16) : 0x19d3c5; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
    const PAD = 22;
    if (SC.mode === 'waveform' || SC.mode === 'parade') {
      const H = ch - 12, top = 6, left = PAD, W2 = cw - PAD - 6;
      for (const v of [0, 25, 50, 75, 100]) { const y = top + H * (1 - v / 100); g.strokeStyle = grid; g.beginPath(); g.moveTo(left, y + 0.5); g.lineTo(left + W2, y + 0.5); g.stroke(); g.fillStyle = lab; g.fillText(String(v), 3, y); }
      const bh = 128;
      if (SC.mode === 'waveform') {
        const { buf, mx } = density(sw, bh, (b) => { for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { const i = (y * sw + x) * 4; const l = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]; b[Math.round((1 - l / 255) * (bh - 1)) * sw + x]++; } });
        blit(sw, bh, [{ buf, mx, rgb: hexRgb(acc) }], left, top, W2, H);
      } else {
        const cols = [[255, 70, 70], [70, 230, 110], [80, 140, 255]]; const third = (W2 - 8) / 3;
        cols.forEach((rgb, c) => { const { buf, mx } = density(sw, bh, (b) => { for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { const v = px[(y * sw + x) * 4 + c]; b[Math.round((1 - v / 255) * (bh - 1)) * sw + x]++; } }); blit(sw, bh, [{ buf, mx, rgb }], left + c * (third + 4), top, third, H); });
      }
    } else if (SC.mode === 'vector') {
      const R = Math.min(cw, ch) / 2 - 8, cx0 = cw / 2, cy0 = ch / 2;
      g.strokeStyle = grid; g.beginPath(); g.arc(cx0, cy0, R, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.moveTo(cx0 - R, cy0); g.lineTo(cx0 + R, cy0); g.moveTo(cx0, cy0 - R); g.lineTo(cx0, cy0 + R); g.stroke();
      const cbcr = (r, gg, b) => [(-0.1146 * r - 0.3854 * gg + 0.5 * b) / 255, (0.5 * r - 0.4542 * gg - 0.0458 * b) / 255];
      // targets for the six 75% colours, and the skin-tone line
      for (const [n, c] of [['R', [191, 0, 0]], ['Mg', [191, 0, 191]], ['B', [0, 0, 191]], ['Cy', [0, 191, 191]], ['G', [0, 191, 0]], ['Yl', [191, 191, 0]]]) { const [u, v] = cbcr(...c); const x = cx0 + u * 2 * R, y = cy0 - v * 2 * R; g.strokeStyle = 'rgba(255,255,255,.3)'; g.strokeRect(x - 4, y - 4, 8, 8); g.fillStyle = lab; g.fillText(n, x + 6, y - 6); }
      const [su, sv] = cbcr(224, 172, 140); const ang = Math.atan2(-sv, su); g.strokeStyle = 'rgba(255,190,140,.35)'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(cx0, cy0); g.lineTo(cx0 + Math.cos(ang) * R, cy0 + Math.sin(ang) * R); g.stroke(); g.setLineDash([]);
      const bw = 160; const { buf, mx } = density(bw, bw, (b) => { for (let i = 0; i < px.length; i += 4) { const [u, v] = cbcr(px[i], px[i + 1], px[i + 2]); const x = Math.round((0.5 + u) * (bw - 1)), y = Math.round((0.5 - v) * (bw - 1)); if (x >= 0 && y >= 0 && x < bw && y < bw) b[y * bw + x]++; } });
      blit(bw, bw, [{ buf, mx, rgb: [235, 245, 240] }], cx0 - R, cy0 - R, R * 2, R * 2);
    } else {
      const bins = [new Float32Array(256), new Float32Array(256), new Float32Array(256), new Float32Array(256)];
      for (let i = 0; i < px.length; i += 4) { bins[0][px[i]]++; bins[1][px[i + 1]]++; bins[2][px[i + 2]]++; bins[3][Math.round(0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2])]++; }
      const mx = Math.max(...bins.slice(0, 3).map((b) => Math.max(...b))) || 1; const left = 6, W2 = cw - 12, H = ch - 12, top = 6;
      for (const v of [0.25, 0.5, 0.75]) { g.strokeStyle = grid; g.beginPath(); g.moveTo(left + W2 * v + 0.5, top); g.lineTo(left + W2 * v + 0.5, top + H); g.stroke(); }
      g.save(); g.globalCompositeOperation = 'lighter';
      [[bins[0], 'rgba(255,70,70,.55)'], [bins[1], 'rgba(70,230,110,.5)'], [bins[2], 'rgba(80,140,255,.6)']].forEach(([b, col]) => { g.fillStyle = col; g.beginPath(); g.moveTo(left, top + H); for (let i = 0; i < 256; i++) g.lineTo(left + (i / 255) * W2, top + H - Math.sqrt(b[i] / mx) * H); g.lineTo(left + W2, top + H); g.closePath(); g.fill(); });
      g.restore(); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1; g.beginPath(); for (let i = 0; i < 256; i++) { const y = top + H - Math.sqrt(bins[3][i] / mx) * H; i ? g.lineTo(left + (i / 255) * W2, y) : g.moveTo(left, y); } g.stroke();
    }
    SC.lastDraw = { mode: SC.mode, at: Date.now() };
  }

  // ---------- pace check ----------
  const PC = (P.pace = { on: false });
  PC.limits = () => { const s = C.project.settings; const vertical = s.height > s.width; return { long: vertical ? 3.5 : 6, short: 0.3, hook: vertical ? 2 : 3 }; };
  const shots = () => C.tracks().filter((t) => t.type === 'video' && !t.hidden).flatMap((t) => C.clipsOn(t.id)).filter((c) => (c.kind === 'video' || c.kind === 'image' || c.kind === 'color') && !c.sticker);
  PC.report = () => {
    const L = PC.limits(); const list = shots();
    const long = list.filter((c) => c.duration > L.long), short = list.filter((c) => c.duration < L.short);
    const main = C.tracks().filter((t) => t.type === 'video' && C.clipsOn(t.id).some((c) => c.kind === 'video' || c.kind === 'image')).pop();
    const cuts = main ? C.clipsOn(main.id).map((c) => c.start).filter((t) => t > 0.05).sort((a, b) => a - b) : [];
    const avg = list.length ? list.reduce((s, c) => s + c.duration, 0) / list.length : 0;
    return { long: long.map((c) => c.id), short: short.map((c) => c.id), firstCut: cuts.length ? cuts[0] : null, avg, shots: list.length, limits: L };
  };
  PC.mark = () => {
    document.querySelectorAll('#tlTracks .pace-tag').forEach((n) => n.remove());
    document.querySelectorAll('#tlTracks .clip.pace-long, #tlTracks .clip.pace-short').forEach((n) => n.classList.remove('pace-long', 'pace-short'));
    if (!PC.on) return;
    const r = PC.report();
    for (const id of r.long) { const n = clipNode(id); if (n) { n.classList.add('pace-long'); n.insertAdjacentHTML('beforeend', `<span class="pace-tag" data-tip="Long shot for this format (over ${r.limits.long}s) — cut it shorter or add movement">${C.project.clips[id].duration.toFixed(1)}s</span>`); } }
    for (const id of r.short) { const n = clipNode(id); if (n) { n.classList.add('pace-short'); n.insertAdjacentHTML('beforeend', '<span class="pace-tag" data-tip="Very quick cut — it may look like a mistake">!</span>'); } }
  };
  PC.toggle = (v) => {
    PC.on = v == null ? !PC.on : !!v;
    const b = C.$('#tlPace'); if (b) b.classList.toggle('on', PC.on);
    document.body.classList.toggle('pace-on', PC.on);
    PC.mark();
    if (PC.on) {
      const r = PC.report();
      if (!r.shots) C.toast('Pace check: add some video first', 'info', 1800);
      else C.toast(`Pace: ${r.long.length ? `${r.long.length} shot${r.long.length > 1 ? 's' : ''} over ${r.limits.long}s` : `no shots over ${r.limits.long}s`}${r.short.length ? ` · ${r.short.length} very quick cut${r.short.length > 1 ? 's' : ''}` : ''} · average ${r.avg.toFixed(1)}s${r.firstCut != null ? ` · first cut at ${r.firstCut.toFixed(1)}s${r.firstCut > r.limits.hook ? ' (try to hook viewers sooner)' : ''}` : ''}`, r.long.length || r.short.length ? 'info' : 'ok', 5200);
    }
  };

  // ---------- safe zones ----------
  const SZ = (P.safe = { on: false });
  SZ.render = () => {
    let ov = C.$('#safeOv'); const wrap = C.$('#canvasWrap'); if (!wrap) return;
    if (!SZ.on) { if (ov) ov.remove(); return; }
    if (!ov) { ov = C.h('<div class="safe-ov" id="safeOv"></div>'); wrap.insertBefore(ov, C.$('#overlay')); }
    const s = C.project.settings; const vertical = s.height > s.width * 1.05;
    ov.className = 'safe-ov ' + (vertical ? 'vertical' : 'wide');
    ov.innerHTML = vertical
      ? `<div class="sz-top"><span>Top bar</span></div><div class="sz-side"><span>App buttons</span></div><div class="sz-bottom"><span>Caption, name &amp; music</span></div><div class="sz-title"></div>`
      : `<div class="sz-action"><span>Action safe</span></div><div class="sz-title"><span>Title safe</span></div><div class="sz-cross"></div>`;
  };
  SZ.toggle = (v) => { SZ.on = v == null ? !SZ.on : !!v; const b = C.$('#btnSafe'); if (b) b.classList.toggle('on', SZ.on); store.set('safe', SZ.on); SZ.render(); };

  // ---------- boot ----------
  P.init = () => {
    initWorkspaces();
    const bs = C.$('#btnScopes'); if (bs) bs.onclick = () => SC.show();
    const bz = C.$('#btnSafe'); if (bz) bz.onclick = () => SZ.toggle();
    const bp = C.$('#tlPace'); if (bp) bp.onclick = () => PC.toggle();
    C.on('drawn', () => SC.request());
    C.on('tlRendered', () => { if (PC.on) PC.mark(); });
    C.on('change', () => { if (SZ.on) SZ.render(); });
    if (store.get('safe', false)) SZ.toggle(true);
  };
})(window.C);
