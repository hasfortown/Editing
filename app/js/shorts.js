/* Cutroom — Make a Short: turn a landscape recording (gameplay + facecam, a podcast, a stream VOD) into a 9:16 Short.
   Drag a Camera box and a Gameplay box over the video, pick a layout, watch the live preview, and it's done —
   every clip from that video gets the same crop, linked together, with the camera on its own track. */
(function (C) {
  const N = window.native, esc = C.esc, clamp = C.clamp;
  const SH = (C.shorts = {});
  const FW = 1080, FH = 1920;
  // slots are rectangles in the 9:16 frame (0..1). null = follows the shape of the box you drew
  SH.LAYOUTS = [
    { id: 'top', name: 'Camera on top', slots: { cam: [0, 0, 1, 0.4], game: [0, 0.4, 1, 0.6] } },
    { id: 'half', name: 'Half & half', slots: { cam: [0, 0, 1, 0.5], game: [0, 0.5, 1, 0.5] } },
    { id: 'bottom', name: 'Camera at bottom', slots: { game: [0, 0, 1, 0.62], cam: [0, 0.62, 1, 0.38] } },
    { id: 'corner', name: 'Camera in a corner', slots: { game: [0, 0, 1, 1], cam: [0.05, 0.035, 0.42, null] } },
    { id: 'crop', name: 'Just crop to vertical', slots: { game: [0, 0, 1, 1] } },
    { id: 'blur', name: 'Fit + blurred background', slots: { game: [0, null, 1, null] }, bg: true },
  ];
  const LS = 'cutroom.shorts';
  const load = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch (_) { return {}; } };
  const save = (o) => { try { localStorage.setItem(LS, JSON.stringify(o)); } catch (_) {} };

  // ---------- geometry (boxes are in the source video, 0..1) ----------
  const pxAspect = (b, mw, mh) => (b.w * mw) / Math.max(1e-6, b.h * mh);
  const fixedAspect = (L, key) => { const s = L.slots[key]; return s && s[3] != null && s[1] != null ? (s[2] * FW) / (s[3] * FH) : null; };
  // reshape a box to an aspect, keeping its centre, staying inside the video
  function fitBox(b, aspect, mw, mh) {
    if (!aspect) return clampBox(b);
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    let h = b.h, w = (aspect * h * mh) / mw;
    if (w > 1) { w = 1; h = (w * mw) / (aspect * mh); }
    if (h > 1) { h = 1; w = (aspect * h * mh) / mw; }
    return clampBox({ x: cx - w / 2, y: cy - h / 2, w, h });
  }
  const clampBox = (b) => { const w = clamp(b.w, 0.03, 1), h = clamp(b.h, 0.03, 1); return { w, h, x: clamp(b.x, 0, 1 - w), y: clamp(b.y, 0, 1 - h) }; };
  // where a box lands in the 9:16 frame
  SH.slotOf = (L, key, b, mw, mh) => {
    const s = L.slots[key]; if (!s) return null;
    let [x, y, w, h] = s;
    if (h == null) h = (w * FW) / pxAspect(b, mw, mh) / FH;
    if (y == null) y = (1 - h) / 2;
    return [x, y, w, h];
  };
  SH.defaults = (L, mw, mh) => {
    const cam = fitBox({ x: 0.015, y: 0.02, w: 0.27, h: 0.27 * (mw / mh) * (9 / 16) }, fixedAspect(L, 'cam') || 16 / 9, mw, mh);
    const game = fitBox({ x: 0.25, y: 0, w: 0.5, h: 1 }, fixedAspect(L, 'game') || (L.id === 'blur' ? mw / mh : 9 / 16), mw, mh);
    return { cam: Object.assign(cam, { x: 0.015, y: 0.02 }), game };
  };

  // put a clip's box into a slot of the frame (crop + scale + position)
  const scratch = document.createElement('canvas').getContext('2d');
  function place(clip, b, slot, W, H) {
    clip.crop = { l: +b.x.toFixed(5), r: +(1 - b.x - b.w).toFixed(5), t: +b.y.toFixed(5), b: +(1 - b.y - b.h).toFixed(5) };
    Object.assign(clip.t, { fit: 'contain', rotation: 0, flipH: false, flipV: false });
    const sz = C.contentSize(clip, W, H, scratch);
    const vw = sz.w * b.w, vh = sz.h * b.h;
    const s = Math.max((slot[2] * W) / vw, (slot[3] * H) / vh);
    const cx = (slot[0] + slot[2] / 2) * W, cy = (slot[1] + slot[3] / 2) * H;
    const k = clip.crop;
    clip.t.scale = +s.toFixed(5);
    clip.t.x = +((cx - ((k.l - k.r) / 2) * sz.w * s) / W).toFixed(5);
    clip.t.y = +((cy - ((k.t - k.b) / 2) * sz.h * s) / H).toFixed(5);
  }
  SH.place = place;
  const clearMotion = (c) => { if (!c.kf) return; for (const k of Object.keys(c.kf)) if (/^t\.(x|y|scale|rotation)$|^crop\./.test(k)) delete c.kf[k]; };

  SH.apply = (c, L, boxes, o = {}) => {
    const m = C.mediaOf(c); if (!m) return 0;
    const mw = m.width || 1920, mh = m.height || 1080;
    const targets = o.all ? C.allClips().filter((x) => x.mediaId === c.mediaId && x.kind === c.kind) : [c];
    let made = 0;
    C.act('Make a Short', () => {
      if (o.vertical && (C.project.settings.width !== FW || C.project.settings.height !== FH)) Object.assign(C.project.settings, { aspect: '9:16', width: FW, height: FH });
      const W = C.project.settings.width, H = C.project.settings.height;
      const camTracks = {}, bgTracks = {};
      const above = (tid) => camTracks[tid] || (camTracks[tid] = C.addTrack('video', Math.max(0, C.project.trackOrder.indexOf(tid)), true));
      const below = (tid) => bgTracks[tid] || (bgTracks[tid] = C.addTrack('video', C.project.trackOrder.indexOf(tid) + 1, true));
      for (const t of targets) {
        clearMotion(t);
        if (!t.group && (L.slots.cam || L.bg)) t.group = C.uid('g_');
        place(t, boxes.game, SH.slotOf(L, 'game', boxes.game, mw, mh), W, H);
        if (L.slots.cam) {
          const d = C.deep(t); d.id = C.uid('c_'); d.trackId = above(t.trackId); d.muted = true; d.name = (t.name || 'Clip') + ' (camera)';
          d.transition = null; d.effects = (d.effects || []).filter((e) => e.type !== 'frame' && e.type !== 'shadow');
          place(d, boxes.cam, SH.slotOf(L, 'cam', boxes.cam, mw, mh), W, H);
          if (L.id === 'corner' && C.fx && C.fx.newEffect) d.effects.push(C.fx.newEffect('frame', { radius: 8, border: 5 }), C.fx.newEffect('shadow', { blur: 40, opacity: 55 }));
          C.project.clips[d.id] = d; made++;
        }
        if (L.bg) {
          const g = C.deep(t); g.id = C.uid('c_'); g.trackId = below(t.trackId); g.muted = true; g.name = (t.name || 'Clip') + ' (background)'; g.transition = null;
          g.crop = null; g.t = Object.assign(C.defaultTransform(), { fit: 'cover', scale: 1.08 }); g.masks = []; g.effects = [];
          g.fx = Object.assign(C.defaultFx(), { blur: 90, brightness: -18, saturation: 10 });
          C.project.clips[g.id] = g; made++;
        }
      }
      C.renumberTracks();
    });
    try { C.$('#aspectSelect').value = C.project.settings.aspect; C.engine.resize(); C.engine.layout(); } catch (_) {}
    C.inspector && C.inspector.render(true); C.tl && C.tl.render();
    return targets.length;
  };

  // ---------- the window ----------
  SH.open = async (clip) => {
    let c = clip || C.primary && C.primary();
    if (!c || (c.kind !== 'video' && c.kind !== 'image')) c = C.selectedClips().find((x) => x.kind === 'video') || C.allClips().filter((x) => x.kind === 'video').sort((a, b) => b.duration - a.duration)[0];
    if (!c) { C.toast('Add a video to the timeline first, then make a Short from it', 'info', 3000); return; }
    const m = C.mediaOf(c); if (!m) return;
    const st = load();
    let L = SH.LAYOUTS.find((x) => x.id === st.layout) || SH.LAYOUTS[0];
    let mw = m.width || 1920, mh = m.height || 1080;
    const saved = (st.boxes || {})[c.mediaId];
    let boxes = saved ? { cam: clampBox(saved.cam), game: clampBox(saved.game) } : SH.defaults(L, mw, mh);
    const reshape = () => { boxes.cam = fitBox(boxes.cam, fixedAspect(L, 'cam'), mw, mh); boxes.game = fitBox(boxes.game, fixedAspect(L, 'game'), mw, mh); };
    reshape();
    const same = C.allClips().filter((x) => x.mediaId === c.mediaId && x.kind === c.kind).length;
    const vert = C.project.settings.width === FW && C.project.settings.height === FH;
    const mini = (Lx) => `<div class="shx-mini">${Lx.bg ? '<i class="bg"></i>' : ''}${Object.entries(Lx.slots).map(([k, s]) => { const h = s[3] == null ? (k === 'cam' ? 0.13 : 0.32) : s[3]; const y = s[1] == null ? (1 - h) / 2 : s[1]; return `<i class="${k}" style="left:${s[0] * 100}%;top:${y * 100}%;width:${s[2] * 100}%;height:${h * 100}%"></i>`; }).join('')}</div>`;
    const { el, close } = C.modal(`<div class="modal-head"><h2>📱 Make a Short</h2><button class="icon-btn" data-close>${C.icon('x')}</button></div>
      <div class="modal-body shx">
        <div class="shx-lays" id="shLays">${SH.LAYOUTS.map((x) => `<button class="shx-lay${x.id === L.id ? ' on' : ''}" data-l="${x.id}">${mini(x)}<span>${esc(x.name)}</span></button>`).join('')}</div>
        <div class="shx-main">
          <div class="shx-src"><canvas id="shSrc"></canvas><div class="shx-load" id="shLoad">Grabbing a frame…</div></div>
          <div class="shx-out"><canvas id="shOut" width="270" height="480"></canvas><small>Live 9:16 preview</small></div>
        </div>
        <div class="shx-row">
          <span class="shx-tag cam" id="shCamTag">Camera</span><span class="shx-sub" id="shCamSub">snap to a corner</span>
          <div class="seg" id="shCorner">${[['tl', '↖'], ['tr', '↗'], ['bl', '↙'], ['br', '↘']].map(([k, l]) => `<button data-k="${k}" title="Snap the camera box to this corner">${l}</button>`).join('')}</div>
          <span style="flex:1"></span>
          <label class="shx-sub">Frame</label><input type="range" id="shTime" min="0" max="1000" value="300" style="width:180px">
        </div>
        <div class="shx-row">
          ${same > 1 ? `<label class="chk"><input type="checkbox" id="shAll" checked> Apply to all ${same} clips from this video</label>` : ''}
          <label class="chk"><input type="checkbox" id="shVert" ${vert ? 'checked disabled' : 'checked'}> ${vert ? 'Project is already 9:16' : 'Switch the project to 9:16 (1080 × 1920)'}</label>
        </div>
      </div>
      <div class="modal-foot"><span class="hint">Drag the boxes to choose what goes where — drag a corner to resize. Undo with Ctrl+Z.</span><span style="flex:1"></span><button class="btn" data-close>Cancel</button><button class="btn primary" id="shGo">📱 Make Short</button></div>`, { cls: 'wide' });
    const src = el.querySelector('#shSrc'), out = el.querySelector('#shOut'), lo = el.querySelector('#shLoad'), tm = el.querySelector('#shTime');
    const sx = src.getContext('2d'), ox = out.getContext('2d');
    let img = null;
    const COL = { cam: '#19d3c5', game: '#ff9a3d' }, NAME = { cam: 'Camera', game: L.slots.cam ? 'Gameplay' : 'Keep this' };
    const keys = () => ['game', 'cam'].filter((k) => L.slots[k]);
    const draw = () => {
      if (!img) return;
      const W = src.width, H = src.height;
      sx.drawImage(img, 0, 0, W, H);
      // dim what won't be used
      sx.save(); sx.fillStyle = 'rgba(0,0,0,.55)'; sx.beginPath(); sx.rect(0, 0, W, H);
      for (const k of keys()) { const b = boxes[k]; sx.rect(b.x * W + b.w * W, b.y * H, -b.w * W, b.h * H); }
      sx.fill('evenodd'); sx.restore();
      for (const k of keys()) {
        const b = boxes[k], x = b.x * W, y = b.y * H, w = b.w * W, h = b.h * H;
        sx.save(); sx.strokeStyle = COL[k]; sx.lineWidth = Math.max(2, W / 320); sx.setLineDash(k === 'cam' ? [] : [10, 6]); sx.strokeRect(x, y, w, h); sx.setLineDash([]);
        sx.fillStyle = COL[k]; const hs = Math.max(9, W / 70);
        for (const [hx, hy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) sx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs);
        const lab = k === 'game' ? NAME.game : NAME.cam; sx.font = `700 ${Math.max(12, W / 48)}px Segoe UI, sans-serif`; const tw = sx.measureText(lab).width + 14;
        sx.fillRect(x, Math.max(0, y - Math.max(18, W / 34)), tw, Math.max(18, W / 34)); sx.fillStyle = '#0b0c10'; sx.textBaseline = 'middle'; sx.fillText(lab, x + 7, Math.max(0, y - Math.max(18, W / 34)) + Math.max(18, W / 34) / 2);
        sx.restore();
      }
      // live preview
      const OW = out.width, OH = out.height, iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
      ox.fillStyle = '#000'; ox.fillRect(0, 0, OW, OH);
      if (L.bg) { ox.save(); ox.filter = 'blur(10px) brightness(0.8)'; const s = Math.max(OW / iw, OH / ih) * 1.08; ox.drawImage(img, (OW - iw * s) / 2, (OH - ih * s) / 2, iw * s, ih * s); ox.restore(); }
      for (const k of keys()) {
        const b = boxes[k], s = SH.slotOf(L, k, b, mw, mh);
        ox.drawImage(img, b.x * iw, b.y * ih, b.w * iw, b.h * ih, s[0] * OW, s[1] * OH, s[2] * OW, s[3] * OH);
        if (L.id === 'corner' && k === 'cam') { ox.strokeStyle = '#fff'; ox.lineWidth = 2; ox.strokeRect(s[0] * OW, s[1] * OH, s[2] * OW, s[3] * OH); }
      }
    };
    const srcPath = C.mediaPath(m);
    const span = c.kind === 'video' ? c.duration * (c.speed || 1) : 0;
    let tok = 0;
    const grab = async () => {
      const my = ++tok; lo.style.display = '';
      const t = (c.in || 0) + span * (+tm.value / 1000);
      let url = null;
      try { url = c.kind === 'image' ? srcPath && N.mediaUrl(srcPath) : await N.frame({ path: srcPath, t, width: 960 }); } catch (_) {}
      if (my !== tok) return;
      if (!url) { const th = C.thumbAt(c.mediaId, t); if (th) url = th.src || th; }
      if (!url) { lo.textContent = "Couldn't read a frame from this video"; return; }
      const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { if (my !== tok) return; img = im; mw = m.width || im.naturalWidth; mh = m.height || im.naturalHeight; src.width = im.naturalWidth; src.height = im.naturalHeight; lo.style.display = 'none'; draw(); }; im.src = url;
    };
    tm.addEventListener('input', () => { clearTimeout(tm._t); tm._t = setTimeout(grab, 120); });
    grab();
    // drag & resize
    let drag = null;
    const pt = (e) => { const r = src.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, r }; };
    src.addEventListener('pointerdown', (e) => {
      const p = pt(e); const tolX = 12 / p.r.width, tolY = 12 / p.r.height;
      for (const k of [...keys()].reverse()) {
        const b = boxes[k];
        const corners = [[b.x, b.y, b.x + b.w, b.y + b.h], [b.x + b.w, b.y, b.x, b.y + b.h], [b.x, b.y + b.h, b.x + b.w, b.y], [b.x + b.w, b.y + b.h, b.x, b.y]];
        const hit = corners.find(([cx, cy]) => Math.abs(p.x - cx) < tolX && Math.abs(p.y - cy) < tolY);
        if (hit) { drag = { k, mode: 'size', ax: hit[2], ay: hit[3] }; break; }
        if (p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h) { drag = { k, mode: 'move', dx: p.x - b.x, dy: p.y - b.y }; break; }
      }
      if (drag) { src.setPointerCapture(e.pointerId); e.preventDefault(); }
    });
    src.addEventListener('pointermove', (e) => {
      const p = pt(e);
      if (!drag) { // cursor hints
        let cur = 'default'; const tolX = 12 / p.r.width, tolY = 12 / p.r.height;
        for (const k of keys()) { const b = boxes[k]; if ([[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]].some(([cx, cy]) => Math.abs(p.x - cx) < tolX && Math.abs(p.y - cy) < tolY)) cur = 'nwse-resize'; else if (cur === 'default' && p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h) cur = 'move'; }
        src.style.cursor = cur; return;
      }
      const b = boxes[drag.k];
      if (drag.mode === 'move') boxes[drag.k] = clampBox({ x: p.x - drag.dx, y: p.y - drag.dy, w: b.w, h: b.h });
      else {
        const asp = fixedAspect(L, drag.k), left = p.x < drag.ax, up = p.y < drag.ay;
        const maxW = left ? drag.ax : 1 - drag.ax, maxH = up ? drag.ay : 1 - drag.ay;
        let w = clamp(Math.abs(p.x - drag.ax), 0.04, maxW);
        let h = asp ? (w * mw) / (asp * mh) : clamp(Math.abs(p.y - drag.ay), 0.04, maxH);
        if (h > maxH) { h = maxH; if (asp) w = (asp * h * mh) / mw; }
        boxes[drag.k] = { x: left ? drag.ax - w : drag.ax, y: up ? drag.ay - h : drag.ay, w, h };
      }
      draw();
    });
    const end = () => { if (drag) { drag = null; remember(); } };
    src.addEventListener('pointerup', end); src.addEventListener('pointercancel', end);
    const remember = () => { const s = load(); s.layout = L.id; s.boxes = s.boxes || {}; s.boxes[c.mediaId] = boxes; const ks = Object.keys(s.boxes); if (ks.length > 30) delete s.boxes[ks[0]]; save(s); };
    el.querySelector('#shLays').addEventListener('click', (e) => {
      const b = e.target.closest('[data-l]'); if (!b) return;
      L = SH.LAYOUTS.find((x) => x.id === b.dataset.l); NAME.game = L.slots.cam ? 'Gameplay' : 'Keep this';
      el.querySelectorAll('.shx-lay').forEach((x) => x.classList.toggle('on', x === b));
      if (L.id === 'blur' && fixedAspect(L, 'game') == null && boxes.game.w < 0.6) boxes.game = { x: 0, y: 0, w: 1, h: 1 };
      reshape(); syncCam(); draw(); remember();
    });
    const syncCam = () => { const on = !!L.slots.cam; el.querySelector('#shCorner').style.display = on ? '' : 'none'; el.querySelector('#shCamTag').style.display = on ? '' : 'none'; el.querySelector('#shCamSub').style.display = on ? '' : 'none'; };
    syncCam();
    el.querySelector('#shCorner').addEventListener('click', (e) => {
      const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k, cb = boxes.cam, mx = 0.01, my = 0.015;
      boxes.cam = clampBox({ w: cb.w, h: cb.h, x: k.includes('l') ? mx : 1 - cb.w - mx, y: k.includes('t') ? my : 1 - cb.h - my }); draw(); remember();
    });
    el.querySelector('#shGo').onclick = () => {
      remember();
      const all = !!(el.querySelector('#shAll') || {}).checked, vertical = !!el.querySelector('#shVert').checked;
      const n = SH.apply(c, L, boxes, { all, vertical });
      close();
      C.toast(`📱 Short ready — ${L.name.toLowerCase()}${n > 1 ? ` on ${n} clips` : ''}. Undo with Ctrl+Z.`, 'ok', 3200);
    };
  };

  // in the Smart panel
  if (C.smart && C.smart.TOOLS) C.smart.TOOLS.splice(0, 0, { id: 'shorts', ico: '📱', name: 'Make a Short', text: 'Camera on top, gameplay below — crop a landscape video into 9:16 in seconds', run: () => SH.open() });
})(window.C);
