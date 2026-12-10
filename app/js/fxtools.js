/* Cutroom — Fix & enhance: one place for the FFmpeg tools that make a processed copy of a clip
   (stabilize, smooth slow motion, reverse, clean up grain, remove a logo, fix flicker / interlacing, best frame,
   GIF) plus instant fixes (black bars, studio voice, hum). Originals are never changed; the new file goes into the
   project like an import, so it's shared with everyone in a live session too. */
(function (C) {
  const N = window.native, esc = C.esc;
  const FX = (C.fxTools = {});
  const fmt = (s) => { s = Math.max(0, s); const m = Math.floor(s / 60), r = s - m * 60; return m ? `${m}:${String(Math.floor(r)).padStart(2, '0')}` : `${r.toFixed(r < 10 ? 1 : 0)} s`; };
  const seg = (k, vals, def) => `<div class="seg fx-seg" data-k="${k}">${vals.map(([v, l]) => `<button data-v="${v}" class="${String(v) === String(def) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;

  FX.TOOLS = [
    { id: 'stabilize', ico: '🫳', name: 'Stabilize shaky video', text: 'Smooths out handheld shake, like a gimbal', needs: 'video',
      opts: [['strength', 'Strength', [[1, 'Gentle'], [2, 'Normal'], [3, 'Strong']], 2]], tip: 'Strong zooms in a little more to hide the moving edges.' },
    { id: 'slowmo', ico: '🐢', name: 'Smooth slow motion', text: 'Makes new in-between frames so slow motion stays fluid', needs: 'video', time: true,
      opts: [['factor', 'Slower by', [[2, '2×'], [4, '4×']], 2], ['quality', 'Quality', [['smooth', 'Smoothest'], ['fast', 'Quick']], 'smooth'], ['sound', 'Sound', [['slow', 'Slowed down'], ['off', 'Off']], 'slow']],
      tip: 'The clip gets longer — clips after it on the same layer move along.' },
    { id: 'reverse', ico: '⏪', name: 'Reverse', text: 'Plays the clip backwards, sound included', needs: 'video', time: true },
    { id: 'denoise', ico: '🌙', name: 'Clean up grainy video', text: 'Removes noise from dark or low-light footage', needs: 'video', opts: [['level', 'Strength', [['light', 'Light'], ['medium', 'Medium'], ['strong', 'Strong']], 'medium']] },
    { id: 'delogo', ico: '🩹', name: 'Remove a logo or watermark', text: 'Paints out a small area — draw a box over it', needs: 'video', box: true },
    { id: 'blackbars', ico: '⬛', name: 'Remove black bars', text: 'Finds letterbox / pillarbox bars and crops them off', needs: 'visual', instant: true },
    { id: 'deflicker', ico: '💡', name: 'Fix flicker', text: 'Evens out flickering light in timelapses and screen recordings', needs: 'video' },
    { id: 'deinterlace', ico: '📼', name: 'Fix interlace lines', text: 'Removes comb-like lines from old camcorder or TV recordings', needs: 'video' },
    { id: 'studio', ico: '🎧', name: 'Studio voice', text: 'Cuts rumble and hiss and evens out speech — instantly, undo any time', needs: 'audio', instant: true },
    { id: 'hum', ico: '🔌', name: 'Remove hum', text: 'Takes out electrical buzz (50 / 60 Hz) from mic recordings', needs: 'audio', instant: true },
    { id: 'thumbnail', ico: '🖼️', name: 'Find the best frame', text: 'Picks the most representative frame — great for thumbnails', needs: 'video', output: 'image' },
    { id: 'gif', ico: '🎞️', name: 'Save as GIF', text: 'Turns the clip into a looping GIF file', needs: 'video', output: 'file',
      opts: [['width', 'Width', [[320, 'Small'], [480, 'Medium'], [720, 'Large']], 480], ['fps', 'Smoothness', [[10, '10 fps'], [15, '15 fps'], [24, '24 fps']], 15]] },
  ];
  const tool = (id) => FX.TOOLS.find((t) => t.id === id);
  // the clips that carry a clip's sound: itself, or its linked audio layer(s) when the sound was split off
  const linkedAudio = (c) => (c.group ? C.allClips().filter((x) => x.id !== c.id && x.group === c.group && x.kind === 'audio') : []);
  const soundOf = (c) => (C.hasAudio(c) ? [c] : []).concat(c.kind === 'video' ? linkedAudio(c) : []);
  const usable = (t, c) => {
    if (!c) return 'Select a clip first';
    const m = C.mediaOf(c);
    if (t.needs === 'audio') return soundOf(c).length ? '' : 'This clip has no sound';
    if (!m) return 'Works on videos';
    if (t.needs === 'visual') return c.kind === 'video' || c.kind === 'image' ? '' : 'Works on videos and photos';
    return c.kind === 'video' && m.hasVideo !== false ? '' : 'Works on videos';
  };
  // the part of the file the clip uses
  const rangeOf = (c) => ({ start: Math.max(0, c.in || 0), dur: Math.max(0.1, c.duration * (c.speed || 1)) });

  // ---------- jobs (keep running when the window is closed) ----------
  const jobs = new Map(); // id -> { onProgress }
  N.onFxProgress && N.onFxProgress((id, v, stage) => { const j = jobs.get(id); if (j) { j.v = v; j.stage = stage; j.onProgress && j.onProgress(v, stage); } });
  FX.busy = () => jobs.size > 0;

  function trackAbove(trackId) {
    const i = C.project.trackOrder.indexOf(trackId);
    return C.addTrack('video', Math.max(0, i), true);
  }
  // put a processed file into the project and onto the timeline
  async function useResult(c, t, r, mode) {
    await C.importPaths([r.path]);
    const nm = Object.values(C.project.media).find((m) => C.mediaPath(m) === r.path);
    if (!nm || !C.MR[nm.id] || C.MR[nm.id].status !== 'ready') { C.toast('The new file couldn’t be loaded', 'err'); return false; }
    if (t.output === 'image') {
      C.emit('revealMedia', nm.id);
      C.toast(`🖼️ Best frame (at ${fmt((r.meta && r.meta.at) || 0)} into the clip) added to your media`, 'ok', 4000);
      return true;
    }
    const k = t.id === 'slowmo' ? (r.meta && r.meta.factor) || 2 : 1;
    C.act(t.name, () => {
      const cur = C.project.clips[c.id];
      if (!cur) { C.addMediaClip(nm.id, C.UI.playhead); return; }
      if (mode === 'layer') {
        const d = C.deep(cur); d.id = C.uid('c_'); d.mediaId = nm.id; d.in = 0; d.duration = cur.duration * k; d.group = null; d.name = nm.name;
        d.trackId = trackAbove(cur.trackId); C.project.clips[d.id] = d; C.renumberTracks();
        C.select([d.id], 'set', false);
        return;
      }
      // longer clip: everything after it on the same layer moves along
      const stretch = (x) => { if (k === 1) return; const end = C.clipEnd(x), extra = x.duration * (k - 1); for (const y of C.clipsOn(x.trackId)) if (y.id !== x.id && y.start >= end - 1e-4) y.start += extra; x.duration *= k; };
      const oldMedia = cur.mediaId, oldIn = cur.in || 0, oldStart = cur.start;
      // its own sound on a linked layer follows the new file; other recorded tracks can't follow a timing change
      for (const x of linkedAudio(cur)) {
        const same = x.mediaId === oldMedia && Math.abs(x.start - oldStart) < 1e-3 && Math.abs((x.in || 0) - oldIn) < 1e-3;
        if (same && nm.hasAudio) { stretch(x); x.mediaId = nm.id; x.in = 0; }
        else if (t.time) x.muted = true;
      }
      stretch(cur);
      cur.mediaId = nm.id; cur.in = 0; cur.name = nm.name;
    });
    return true;
  }

  // run a tool on a clip; `ui` (optional) receives progress
  FX.run = async (c, t, opts = {}, mode = 'replace', ui = null) => {
    const m = C.mediaOf(c); const src = m && C.mediaPath(m);
    // instant, non-destructive fixes
    if (t.id === 'studio' || t.id === 'hum') {
      const targets = soundOf(c).map((x) => x.id);
      C.act(t.name, () => { for (const id of targets) { const cur = C.project.clips[id]; if (cur) cur.voice = Object.assign({}, cur.voice || {}, { preset: t.id === 'studio' ? 'studio' : 'dehum' }); } });
      targets.forEach((id) => C.project.clips[id] && C.voice.ensure(C.project.clips[id]));
      C.toast(`${t.ico} ${t.name} on “${esc(c.name || 'clip')}” — change it any time in Audio → Voice effect`, 'ok', 3500);
      return { ok: true, targets };
    }
    if (!src) { C.toast('This clip’s file isn’t available', 'err'); return { ok: false }; }
    const { start, dur } = rangeOf(c);
    const id = 'fx' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    let out = null;
    if (t.id === 'gif') {
      out = opts.out || await N.fileSaveDialog({ title: 'Save GIF', name: (c.name || 'clip').replace(/\.[^.]+$/, ''), ext: 'gif', extName: 'GIF image', dir: 'videos' });
      if (!out) return { ok: false, cancelled: true };
    }
    const job = { onProgress: ui && ui.progress, t, c };
    jobs.set(id, job); C.emit('fxJobs');
    if (ui) ui.started(id);
    const recipe = t.id === 'blackbars' ? 'cropdetect' : t.id;
    let r;
    try { r = await N.fxRun({ id, recipe, src, start: c.kind === 'image' ? 0 : start, dur: c.kind === 'image' ? 1 : dur, opts, name: m.name, out }); }
    finally { jobs.delete(id); C.emit('fxJobs'); }
    if (!r || !r.ok) {
      if (r && r.cancelled) C.toast(`${t.name} cancelled`, 'info', 2000);
      else C.toast(`${t.name} didn’t work: ${(r && r.error) || 'unknown error'}`, 'err', 7000);
      return r || { ok: false };
    }
    if (t.id === 'blackbars') {
      const b = r.crop;
      if (!b || b.w * b.h > 0.985) { C.toast('No black bars found in this clip', 'info', 2600); return { ok: true, none: true }; }
      C.act('Remove black bars', () => {
        const cur = C.project.clips[c.id]; if (!cur) return;
        if (cur.kf) for (const key of Object.keys(cur.kf)) if (/^t\.(x|y|scale)$|^crop\./.test(key)) delete cur.kf[key];
        C.shorts.place(cur, b, [0, 0, 1, 1], C.project.settings.width, C.project.settings.height);
      });
      C.toast(`⬛ Black bars removed (${Math.round((1 - b.w) * r.W)} × ${Math.round((1 - b.h) * r.H)} px cropped)`, 'ok', 3000);
      return r;
    }
    if (t.output === 'file') {
      C.toast(`🎞️ GIF saved`, 'ok', 3000);
      if (N.showItem) setTimeout(() => N.showItem(out), 300);
      return r;
    }
    await useResult(c, t, r, mode);
    if (!ui || !ui.open()) C.toast(`✅ ${t.name} finished`, 'ok', 3000);
    return r;
  };

  // ---------- the window ----------
  FX.open = async (clip, toolId) => {
    const c0 = clip || (C.primary && C.primary()) || C.selectedClips()[0] || C.allClips().filter((x) => x.kind === 'video').sort((a, b) => b.duration - a.duration)[0];
    let c = c0;
    if (!c) { C.toast('Add a clip to the timeline first, then pick it here', 'info', 3000); return; }
    let cur = tool(toolId) || FX.TOOLS.find((t) => !usable(t, c)) || FX.TOOLS[0];
    const vals = {};
    let running = null, open = true;
    const { el, close } = C.modal(`<div class="modal-head"><h2>🛠️ Fix & enhance</h2><button class="icon-btn" data-close>${C.icon('x')}</button></div>
      <div class="modal-body fxw">
        <div class="fxw-clip" id="fxClip"></div>
        <div class="fxw-main">
          <div class="fxw-grid" id="fxGrid"></div>
          <div class="fxw-side" id="fxSide"></div>
        </div>
      </div>`, { cls: 'wide fxw-modal', onClose: () => { open = false; if (running && jobs.has(running)) C.toast(`${cur.name} keeps going in the background — you’ll get a message when it’s done`, 'info', 4000); } });

    const ui = {
      open: () => open,
      started: (id) => { running = id; renderSide(); },
      progress: (v, stage) => { if (!open) return; const b = el.querySelector('#fxBar'); if (b) b.style.width = Math.round(v * 100) + '%'; const s = el.querySelector('#fxStage'); if (s) s.textContent = `${stage || 'Working'} — ${Math.round(v * 100)}%`; },
    };

    function renderClip() {
      const { dur } = rangeOf(c);
      el.querySelector('#fxClip').innerHTML = `<span class="fxw-k">Working on</span><b>${esc(c.name || 'Clip')}</b><span class="fxw-k">${c.kind === 'image' ? 'photo' : fmt(dur) + ' — just the part used on the timeline'}</span><span style="flex:1"></span><span class="hint">Your original file is never changed.</span>`;
    }
    function renderGrid() {
      el.querySelector('#fxGrid').innerHTML = FX.TOOLS.map((t) => { const why = usable(t, c); return `<button class="fxw-card${t === cur ? ' on' : ''}${why ? ' off' : ''}" data-t="${t.id}" title="${esc(why || t.text)}"><span class="fxw-ico">${t.ico}</span><span><b>${esc(t.name)}</b><small>${esc(why || t.text)}</small></span>${t.instant ? '<i class="fxw-fast">instant</i>' : ''}</button>`; }).join('');
      el.querySelectorAll('.fxw-card').forEach((b) => (b.onclick = () => { if (running) return; cur = tool(b.dataset.t); renderGrid(); renderSide(); }));
    }
    let boxState = null;
    function renderSide() {
      const t = cur, why = usable(t, c), side = el.querySelector('#fxSide');
      const { dur } = rangeOf(c);
      let est = '';
      if (t.id === 'slowmo') {
        // rough guide: making in-between frames costs ~1.5 s per output second of 640×360 on a typical computer
        const m = C.mediaOf(c) || {}, w = Math.min(1920, m.width || 1920), h = (m.height || 1080) * (w / (m.width || 1920));
        const k = +(vals.slowmofactor ?? 2), smooth = (vals.slowmoquality ?? 'smooth') === 'smooth';
        const sec = dur * k * (smooth ? 1.5 : 0.12) * (w * h) / (640 * 360);
        if (sec > 45) est = `<p class="hint${sec > 240 ? ' warn' : ''}">Takes about ${sec < 90 ? '1 minute' : Math.round(sec / 60) + ' minutes'} for this clip${smooth ? ' — <b>Quick</b> is much faster' : ''}. You can keep editing while it works${dur > 8 ? ', or trim the clip to just the moment you want slowed down' : ''}.</p>`;
      }
      const out = t.output === 'image' ? 'The frame is added to your media.' : t.output === 'file' ? 'You choose where to save the GIF.' : t.instant ? '' : null;
      side.innerHTML = `<div class="fxw-h"><span class="fxw-ico big">${t.ico}</span><div><h3>${esc(t.name)}</h3><p class="hint">${esc(t.text)}</p></div></div>
        ${(t.opts || []).map(([k, l, vs, d]) => `<div class="fxw-opt"><label>${esc(l)}</label>${seg(k, vs, vals[t.id + k] ?? d)}</div>`).join('')}
        ${t.box ? '<div class="fxw-box"><canvas id="fxBox"></canvas><div class="fxw-load" id="fxBoxLoad">Grabbing a frame…</div></div><p class="hint">Drag the box over the logo — drag a corner to resize, or drag anywhere else to draw a new one.</p>' : ''}
        ${t.tip ? `<p class="hint">${esc(t.tip)}</p>` : ''}${est}
        ${out === null ? `<div class="fxw-opt"><label>Result</label>${seg('mode', [['replace', 'Replace the clip'], ['layer', 'New layer above']], vals.mode || 'replace')}</div>` : out ? `<p class="hint">${out}</p>` : ''}
        ${running ? `<div class="fxw-prog"><div class="fxw-bar"><div id="fxBar"></div></div><div class="fxw-stage"><span id="fxStage">Starting…</span><button class="btn" id="fxCancel">Cancel</button></div></div>`
        : `<button class="btn primary fxw-go" id="fxGo" ${why ? 'disabled' : ''}>${t.instant ? 'Apply' : t.output === 'file' ? 'Save GIF…' : t.output === 'image' ? 'Find it' : 'Process'}</button>${why ? `<p class="hint">${esc(why)}</p>` : ''}`}`;
      side.querySelectorAll('.fx-seg').forEach((sg) => sg.querySelectorAll('button').forEach((b) => (b.onclick = () => {
        const k = sg.dataset.k; if (k === 'mode') vals.mode = b.dataset.v; else vals[t.id + k] = b.dataset.v;
        sg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
        if (t.id === 'slowmo') renderSide();
      })));
      const go = side.querySelector('#fxGo');
      if (go) go.onclick = async () => {
        const opts = {}; for (const [k, , , d] of t.opts || []) opts[k] = vals[t.id + k] ?? d;
        if (t.box) { if (!boxState) return; opts.box = boxState.box; saveBox(); }
        const r = await FX.run(c, t, opts, vals.mode || 'replace', ui);
        running = null;
        if (!open) return;
        if (r && r.ok && !r.none) close(); else renderSide();
      };
      const cancel = side.querySelector('#fxCancel'); if (cancel) cancel.onclick = () => running && N.fxCancel(running);
      if (t.box && !running) setupBox();
      if (running) { const j = jobs.get(running); if (j && j.v != null) ui.progress(j.v, j.stage); }
    }
    // ----- logo box picker -----
    const boxKey = 'cutroom.delogo';
    const saveBox = () => { try { const all = JSON.parse(localStorage.getItem(boxKey) || '{}'); all[c.mediaId] = boxState.box; localStorage.setItem(boxKey, JSON.stringify(all)); } catch (_) {} };
    async function setupBox() {
      const cv = el.querySelector('#fxBox'), lo = el.querySelector('#fxBoxLoad'); if (!cv) return;
      const m = C.mediaOf(c); const mw = m.width || 1920, mh = m.height || 1080;
      let saved = null; try { saved = JSON.parse(localStorage.getItem(boxKey) || '{}')[c.mediaId]; } catch (_) {}
      boxState = { box: saved || { x: 0.78, y: 0.04, w: 0.18, h: 0.1 }, img: null };
      const W = 460, H = Math.round((W * mh) / mw); cv.width = W * 2; cv.height = H * 2; cv.style.width = '100%'; cv.style.aspectRatio = `${W} / ${H}`;
      const x = cv.getContext('2d'); x.scale(2, 2);
      const draw = () => {
        x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
        if (boxState.img) x.drawImage(boxState.img, 0, 0, W, H);
        const b = boxState.box;
        x.save(); x.fillStyle = 'rgba(0,0,0,.45)'; x.beginPath(); x.rect(0, 0, W, H); x.rect(b.x * W, b.y * H, b.w * W, b.h * H); x.fill('evenodd'); x.restore();
        x.strokeStyle = '#ff5c7a'; x.lineWidth = 2; x.setLineDash([6, 4]); x.strokeRect(b.x * W, b.y * H, b.w * W, b.h * H); x.setLineDash([]);
        x.fillStyle = '#ff5c7a'; for (const [px, py] of [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]]) x.fillRect(px * W - 4, py * H - 4, 8, 8);
      };
      draw();
      const p = C.mediaPath(m);
      N.frame({ path: p, t: (c.in || 0) + Math.min(1, c.duration * (c.speed || 1) / 2), width: 960 }).then((url) => {
        if (!url) { lo.textContent = 'Couldn’t read a frame — you can still place the box'; return; }
        const im = new Image(); im.onload = () => { boxState.img = im; lo.remove(); draw(); }; im.src = url;
      }).catch(() => { lo.textContent = 'Couldn’t read a frame'; });
      const pt = (e) => { const r = cv.getBoundingClientRect(); return { x: C.clamp((e.clientX - r.left) / r.width, 0, 1), y: C.clamp((e.clientY - r.top) / r.height, 0, 1) }; };
      let drag = null;
      cv.onpointerdown = (e) => {
        const q = pt(e), b = boxState.box, near = (a, v) => Math.abs(a - v) < 0.03;
        const corners = [[b.x, b.y, b.x + b.w, b.y + b.h], [b.x + b.w, b.y, b.x, b.y + b.h], [b.x, b.y + b.h, b.x + b.w, b.y], [b.x + b.w, b.y + b.h, b.x, b.y]];
        const hit = corners.find(([cx, cy]) => near(q.x, cx) && near(q.y, cy));
        if (hit) drag = { mode: 'size', ax: hit[2], ay: hit[3] };
        else if (q.x > b.x && q.x < b.x + b.w && q.y > b.y && q.y < b.y + b.h) drag = { mode: 'move', dx: q.x - b.x, dy: q.y - b.y };
        else drag = { mode: 'size', ax: q.x, ay: q.y };
        cv.setPointerCapture(e.pointerId); e.preventDefault();
      };
      cv.onpointermove = (e) => {
        if (!drag) return; const q = pt(e), b = boxState.box;
        if (drag.mode === 'move') boxState.box = { x: C.clamp(q.x - drag.dx, 0, 1 - b.w), y: C.clamp(q.y - drag.dy, 0, 1 - b.h), w: b.w, h: b.h };
        else { const w = Math.max(0.02, Math.abs(q.x - drag.ax)), h = Math.max(0.02, Math.abs(q.y - drag.ay)); boxState.box = { x: Math.min(q.x, drag.ax), y: Math.min(q.y, drag.ay), w: Math.min(w, 1), h: Math.min(h, 1) }; }
        draw();
      };
      cv.onpointerup = cv.onpointercancel = () => { drag = null; };
    }
    renderClip(); renderGrid(); renderSide();
  };

  // entry points
  if (C.smart && C.smart.TOOLS) {
    const i = C.smart.TOOLS.findIndex((t) => t.id === 'shorts');
    C.smart.TOOLS.splice(i + 1, 0, { id: 'fix', ico: '🛠️', name: 'Fix & enhance', text: 'Stabilize, smooth slow motion, reverse, remove a logo, clean up grain…', run: () => FX.open() });
  }
})(window.C);
