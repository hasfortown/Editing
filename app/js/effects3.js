/* Cutroom — beat & velocity effects (1.23): echo trails, hits that land on the beat, and preset looks for short-form edits.
   Beat effects follow the ♪ beat markers (Smart → Beats, or a clip's Audio tab), any markers, or a plain tempo. */
(function (C) {
  const FX = C.fx;
  const R = (key, label, min, max, def, step = 1, unit = '') => ({ key, label, type: 'range', min, max, def, step, unit });
  const COL = (key, label, def) => ({ key, label, type: 'color', def });
  const SEL = (key, label, options, def) => ({ key, label, type: 'select', options, def: def ?? options[0][0] });
  const BOOL = (key, label, def = false) => ({ key, label, type: 'bool', def });
  const reset = (cx) => { cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; cx.filter = 'none'; cx.imageSmoothingEnabled = true; cx.shadowColor = 'transparent'; };
  const k1080 = (env) => Math.min(env.W, env.H) / 1080;
  const CAT = 'Beat & velocity';
  if (!FX.CATS.includes(CAT)) FX.CATS.unshift(CAT);

  // ---------- beat clock ----------
  let bc = { sig: '', beats: [], all: [] };
  const lists = () => {
    const ms = Object.values((C.project && C.project.markers) || {});
    let sig = ms.length + ':'; for (const m of ms) sig += (m.beat ? 'b' : 'm') + m.t.toFixed(3);
    if (sig !== bc.sig) bc = { sig, beats: ms.filter((m) => m.beat).map((m) => m.t).sort((a, b) => a - b), all: ms.map((m) => m.t).sort((a, b) => a - b) };
    return bc;
  };
  FX.SYNC = SEL('sync', 'Hits on', [['beats', '♪ Beat markers'], ['markers', 'Every marker'], ['tempo', 'Tempo (BPM)']]);
  // { ago: seconds since the last hit (Infinity if none yet), n: which hit }
  FX.beatClock = (p, env) => {
    let list = null;
    if (p.sync !== 'tempo') { const L = lists(); list = p.sync === 'markers' ? L.all : L.beats.length ? L.beats : L.all; }
    if (!list || !list.length) { const per = 60 / Math.max(20, p.bpm || 120); const x = env.t; return { ago: ((x % per) + per) % per, n: Math.floor(x / per) }; }
    const T = env.T + 1e-4; let lo = 0, hi = list.length - 1;
    if (T < list[0]) return { ago: Infinity, n: -1 };
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (list[mid] <= T) lo = mid; else hi = mid - 1; }
    return { ago: env.T - list[lo], n: lo };
  };
  const hitEnv = (p, env) => { const b = FX.beatClock(p, env); const len = Math.max(0.03, p.length || 0.25); return { e: b.ago < 0 || !isFinite(b.ago) ? 0 : Math.exp((-3 * b.ago) / len), n: b.n, ago: b.ago }; };
  const BPM = R('bpm', 'Tempo (if no markers)', 40, 220, 120, 1, ' bpm');

  // ---------- echo trail: copies of the last moments behind the picture ----------
  const hist = new Map(); // clip id → { W, H, lastT, frames: [{T, cv}] }
  const takeCanvas = (h, W, H) => { const cv = h.spare.pop() || document.createElement('canvas'); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } return cv; };
  FX.echoReset = () => hist.clear();

  const DEFS = [
    { id: 'echo', name: 'Echo trail', cat: CAT, icon: '👥', params: [R('copies', 'Copies', 2, 12, 5), R('length', 'Trail length', 0.04, 1, 0.2, 0.01, 's'), R('decay', 'Fade', 0, 100, 60), SEL('mode', 'Look', [['blend', 'Motion blur'], ['glow', 'Light trails'], ['rainbow', 'Rainbow ghosts']]), R('strength', 'Strength', 0, 100, 80), BOOL('fast', 'Only while sped up (speed ramps)')],
      apply: (L, p, env) => {
        const key = (env.id || 'preview') + '|' + L.W + 'x' + L.H; let h = hist.get(key);
        if (!h) { if (hist.size > 12) hist.clear(); h = { lastT: -1e9, lastStore: -1e9, frames: [], spare: [] }; hist.set(key, h); }
        const len = Math.max(0.02, p.length), copies = Math.round(p.copies), step = len / copies;
        // time jumped (seek, scrub, a new export): forget the old frames
        if (env.T < h.lastT - 1e-4 || env.T - h.lastT > Math.max(0.35, len * 1.5)) { h.spare.push(...h.frames.map((f) => f.cv)); h.frames = []; h.lastStore = -1e9; }
        h.lastT = env.T;
        let k = p.strength / 100;
        if (p.fast) k *= C.clamp(((env.speed || 1) - 1.15) / 1.2, 0, 1);
        // keep a clean copy of this frame (before the trail is added) for the frames that follow
        let keep = null;
        if (env.T - h.lastStore >= step * 0.9) { keep = takeCanvas(h, L.W, L.H); const c2 = keep.getContext('2d'); reset(c2); c2.clearRect(0, 0, L.W, L.H); c2.drawImage(L.cv, 0, 0); }
        const old = h.frames.filter((f) => f.T < env.T - 1e-4 && f.T >= env.T - len - step * 0.6);
        if (k > 0.01 && old.length) {
          const W = L.W, H = L.H, D = 1 - p.decay / 100 * 0.85;
          const pick = []; for (let i = copies; i >= 1; i--) { const want = env.T - step * i; let best = null, bd = step * 0.75; for (const f of old) { const d = Math.abs(f.T - want); if (d < bd) { bd = d; best = f; } } if (best && !pick.some((x) => x.f === best)) pick.push({ f: best, i }); }
          if (pick.length) {
            const cx = L.cx;
            if (p.mode === 'blend') {
              // weighted average of the old frames and the new one (newest counts most)
              const A = FX.canvas('echoAcc', W, H), a = A._cx; reset(a); a.clearRect(0, 0, W, H);
              let tot = 0; for (const { f, i } of pick) { const w = 0.6 * Math.pow(D, i); tot += w; a.globalAlpha = w / tot; a.drawImage(f.cv, 0, 0); }
              tot += 1; a.globalAlpha = 1 / tot; a.drawImage(L.cv, 0, 0); reset(a);
              reset(cx); cx.globalAlpha = k; cx.drawImage(A, 0, 0); reset(cx);
            } else {
              // "lighten" keeps still parts unchanged, so only bright things that moved leave a trail
              reset(cx); cx.globalCompositeOperation = 'lighten';
              for (const { f, i } of pick) {
                cx.globalAlpha = Math.min(1, k * Math.pow(D, i));
                cx.filter = p.mode === 'rainbow' ? `sepia(1) saturate(6) hue-rotate(${(i * 360) / (copies + 1)}deg) brightness(1.15)` : 'brightness(1.25)';
                cx.drawImage(f.cv, 0, 0);
              }
              reset(cx);
            }
          }
        }
        // remember this frame (spaced so preview and export keep about the same number)
        if (keep) {
          h.frames.push({ T: env.T, cv: keep }); h.lastStore = env.T;
          while (h.frames.length && h.frames[0].T < env.T - len - step) h.spare.push(h.frames.shift().cv);
          if (h.spare.length > 4) h.spare.length = 4;
        }
      } },

    { id: 'beatPunch', name: 'Beat punch', cat: CAT, icon: '🥊', phase: 'pre', params: [FX.SYNC, BPM, R('zoom', 'Zoom punch', 0, 100, 35), R('shake', 'Shake', 0, 100, 20), R('tilt', 'Tilt', 0, 100, 0), R('length', 'Hit length', 0.05, 1, 0.3, 0.01, 's')],
      pre: (s, p, env) => {
        const { e, n } = hitEnv(p, env); if (e < 0.003) return;
        s.scale *= 1 + (p.zoom / 100) * 0.3 * e;
        if (p.shake) { const f = Math.floor(env.T * 30) + n * 17; const j = (o) => (FX.rnd(f * 3.1 + o) - 0.5) * 2; const k = (p.shake / 100) * e; s.dx += j(1) * 0.035 * k; s.dy += j(2) * 0.035 * k; s.rot += j(3) * 2.5 * k; }
        if (p.tilt) s.rot += (n % 2 ? 1 : -1) * (p.tilt / 100) * 8 * e;
      } },

    { id: 'beatHit', name: 'Beat hit', cat: CAT, icon: '💥', params: [FX.SYNC, BPM, SEL('look', 'Hit', [['flash', 'Flash'], ['rgb', 'RGB split'], ['zoomblur', 'Zoom blur'], ['glow', 'Glow burst'], ['exposure', 'Exposure pop'], ['invert', 'Invert flicker'], ['hue', 'Color jump'], ['mono', 'Black & white pop']]), R('strength', 'Strength', 0, 100, 70), R('length', 'Hit length', 0.03, 1, 0.22, 0.01, 's'), COL('color', 'Flash color', '#ffffff')],
      apply: (L, p, env) => {
        const { e, n } = hitEnv(p, env); const k = (p.strength / 100) * e; const cx = L.cx;
        if (p.look === 'hue') { // stays on until the next hit
          if (n < 0) return; const T = FX.canvas('bh1', L.W, L.H), t = T._cx; reset(t); t.clearRect(0, 0, L.W, L.H); t.filter = `hue-rotate(${((n * 137) % 360) * (p.strength / 100)}deg) saturate(${1 + 0.4 * (p.strength / 100)})`; t.drawImage(L.cv, 0, 0); reset(cx); cx.clearRect(0, 0, L.W, L.H); cx.drawImage(T, 0, 0); reset(cx); return;
        }
        if (k < 0.004) return;
        if (p.look === 'flash') { reset(cx); cx.globalCompositeOperation = 'source-atop'; cx.globalAlpha = Math.min(1, k); cx.fillStyle = p.color || '#fff'; cx.fillRect(0, 0, L.W, L.H); reset(cx); }
        else if (p.look === 'rgb') FX.def('rgbSplit').apply(L, { amount: 100 * k * 1.6, angle: n % 2 ? 0 : 180 }, env);
        else if (p.look === 'zoomblur') FX.def('zoomBlur').apply(L, Object.assign({}, FX.newEffect('zoomBlur').p, { amount: 100 * k }), env);
        else if (p.look === 'glow') FX.def('glow').apply(L, { intensity: 220 * k, radius: 18 + 30 * k }, env);
        else if (p.look === 'exposure' || p.look === 'mono' || p.look === 'invert') {
          const f = p.look === 'exposure' ? `brightness(${1 + 0.9 * k}) contrast(${1 + 0.35 * k}) saturate(${1 + 0.5 * k})` : p.look === 'mono' ? `grayscale(${Math.min(1, k * 1.3)}) contrast(${1 + 0.5 * k})` : `invert(${k > 0.35 ? 1 : 0})`;
          const T = FX.canvas('bh1', L.W, L.H), t = T._cx; reset(t); t.clearRect(0, 0, L.W, L.H); t.filter = f; t.drawImage(L.cv, 0, 0); reset(cx); cx.clearRect(0, 0, L.W, L.H); cx.drawImage(T, 0, 0); reset(cx);
        }
      } },

    { id: 'velocityBlur', name: 'Speed smear', cat: CAT, icon: '💨', params: [R('amount', 'Amount', 0, 100, 60), SEL('dir', 'Direction', [['h', 'Sideways'], ['v', 'Up & down'], ['zoom', 'Zoom']]), BOOL('fast', 'Only while sped up (speed ramps)', true)],
      apply: (L, p, env) => {
        let k = p.amount / 100; if (p.fast) k *= C.clamp(((env.speed || 1) - 1.15) / 1.5, 0, 1); if (k < 0.01) return;
        if (p.dir === 'zoom') { FX.def('zoomBlur').apply(L, Object.assign({}, FX.newEffect('zoomBlur').p, { amount: 70 * k }), env); return; }
        const T = FX.canvas('vb1', L.W, L.H), t = T._cx; reset(t); t.clearRect(0, 0, L.W, L.H); t.drawImage(L.cv, 0, 0);
        const cx = L.cx, n = 8, d = k * L.W * 0.03; reset(cx);
        for (let i = 1; i <= n; i++) { const o = (i / n - 0.5) * 2 * d; cx.globalAlpha = 1 / (i + 1); cx.drawImage(T, p.dir === 'h' ? o : 0, p.dir === 'v' ? o : 0); }
        reset(cx);
      } },
  ];
  for (const d of DEFS) { d.phase = d.phase || 'layer'; if (!FX.def(d.id)) FX.DEFS.push(d); }

  // ---------- preset looks for short-form edits ----------
  const mk = (type, params) => ({ type, p: params || {} });
  FX.EDIT_LOOKS = [
    { id: 'bp_velocity', name: 'Velocity edit', builtin: true, effects: [mk('velocityBlur', { amount: 70, dir: 'h', fast: true }), mk('echo', { copies: 5, length: 0.14, mode: 'blend', strength: 70, fast: true }), mk('beatPunch', { zoom: 30, shake: 15, length: 0.28 }), mk('beatHit', { look: 'flash', strength: 55, length: 0.16 }), mk('tealOrange', { amount: 55 })] },
    { id: 'bp_phonk', name: 'Phonk edit', builtin: true, effects: [mk('beatPunch', { zoom: 45, shake: 60, tilt: 30, length: 0.32 }), mk('beatHit', { look: 'rgb', strength: 70, length: 0.18 }), mk('beatHit', { look: 'flash', color: '#ff2a2a', strength: 35, length: 0.14 }), mk('ink', { contrast: 180, brightness: 95 }), mk('vignette', { amount: 60 }), mk('grain', { amount: 35 })] },
    { id: 'bp_hype', name: 'Hype highlight', builtin: true, effects: [mk('beatPunch', { zoom: 40, shake: 30, length: 0.25 }), mk('beatHit', { look: 'exposure', strength: 70, length: 0.2 }), mk('glow', { intensity: 45, radius: 20 }), mk('sharpen')] },
    { id: 'bp_amv', name: 'Anime edit', builtin: true, effects: [mk('echo', { copies: 4, length: 0.18, mode: 'glow', strength: 70 }), mk('beatHit', { look: 'glow', strength: 75, length: 0.25 }), mk('beatHit', { look: 'hue', strength: 35 }), mk('beatPunch', { zoom: 25, shake: 10, length: 0.22 })] },
    { id: 'bp_dreampop', name: 'Soft glow vlog', builtin: true, effects: [mk('glow', { intensity: 60, radius: 30 }), mk('tint', { color: '#ffb48a', amount: 18, mode: 'soft-light' }), mk('beatPunch', { zoom: 12, shake: 0, length: 0.4 })] },
  ];
  for (const p of FX.EDIT_LOOKS) {
    p.effects = p.effects.filter((e) => FX.def(e.type)).map((e) => { const n = FX.newEffect(e.type, e.p); delete n.id; return n; });
    if (Array.isArray(FX.BUILTIN_PRESETS) && !FX.BUILTIN_PRESETS.some((x) => x.id === p.id)) FX.BUILTIN_PRESETS.unshift(p);
  }
})(window.C);
