/* Cutroom — keyframes: animate any numeric property over time */
(function (C) {
  const KF = (C.kf = {});
  // A keyframe's `e` says how the value travels on to the NEXT keyframe: a named curve,
  // or a custom cubic-bezier written 'cb:x1,y1,x2,y2' (y may go below 0 / above 1 to overshoot).
  const P = Math.pow, PI = Math.PI;
  const bounceOut = (k) => { const n = 7.5625, d = 2.75; if (k < 1 / d) return n * k * k; if (k < 2 / d) return n * (k -= 1.5 / d) * k + 0.75; if (k < 2.5 / d) return n * (k -= 2.25 / d) * k + 0.9375; return n * (k -= 2.625 / d) * k + 0.984375; };
  const elasticOut = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : P(2, -10 * k) * Math.sin((k * 10 - 0.75) * ((2 * PI) / 3)) + 1);
  const c1 = 1.70158, c2 = c1 * 1.525, c3 = c1 + 1;
  const easeFn = {
    linear: (k) => k,
    hold: () => 0,
    steps: (k) => (k >= 1 ? 1 : Math.floor(k * 6) / 6),
    // smooth (in & out)
    sine: (k) => -(Math.cos(PI * k) - 1) / 2,
    'quad-inout': (k) => (k < 0.5 ? 2 * k * k : 1 - P(-2 * k + 2, 2) / 2),
    inout: (k) => (k < 0.5 ? 4 * k * k * k : 1 - P(-2 * k + 2, 3) / 2),
    'quart-inout': (k) => (k < 0.5 ? 8 * P(k, 4) : 1 - P(-2 * k + 2, 4) / 2),
    'quint-inout': (k) => (k < 0.5 ? 16 * P(k, 5) : 1 - P(-2 * k + 2, 5) / 2),
    expo: (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k < 0.5 ? P(2, 20 * k - 10) / 2 : (2 - P(2, -20 * k + 10)) / 2),
    'circ-inout': (k) => (k < 0.5 ? (1 - Math.sqrt(1 - P(2 * k, 2))) / 2 : (Math.sqrt(1 - P(-2 * k + 2, 2)) + 1) / 2),
    // slow down (ease out)
    'sine-out': (k) => Math.sin((k * PI) / 2),
    'quad-out': (k) => 1 - (1 - k) * (1 - k),
    out: (k) => 1 - P(1 - k, 3),
    'quart-out': (k) => 1 - P(1 - k, 4),
    'quint-out': (k) => 1 - P(1 - k, 5),
    'expo-out': (k) => (k >= 1 ? 1 : 1 - P(2, -10 * k)),
    'circ-out': (k) => Math.sqrt(1 - P(k - 1, 2)),
    // speed up (ease in)
    'sine-in': (k) => 1 - Math.cos((k * PI) / 2),
    'quad-in': (k) => k * k,
    in: (k) => k * k * k,
    'quart-in': (k) => P(k, 4),
    'quint-in': (k) => P(k, 5),
    'expo-in': (k) => (k <= 0 ? 0 : P(2, 10 * k - 10)),
    'circ-in': (k) => 1 - Math.sqrt(1 - k * k),
    // playful
    back: (k) => 1 + c3 * P(k - 1, 3) + c1 * P(k - 1, 2),
    'back-in': (k) => c3 * k * k * k - c1 * k * k,
    'back-inout': (k) => (k < 0.5 ? (P(2 * k, 2) * ((c2 + 1) * 2 * k - c2)) / 2 : (P(2 * k - 2, 2) * ((c2 + 1) * (k * 2 - 2) + c2) + 2) / 2),
    bounce: bounceOut,
    'bounce-in': (k) => 1 - bounceOut(1 - k),
    elastic: elasticOut,
    'elastic-in': (k) => (k <= 0 ? 0 : k >= 1 ? 1 : -P(2, 10 * k - 10) * Math.sin((k * 10 - 10.75) * ((2 * PI) / 3))),
    spring: (k) => (k >= 1 ? 1 : 1 - Math.exp(-6 * k) * Math.cos(3 * PI * k) * (1 - k)),
    wiggle: (k) => (k >= 1 ? 1 : k + Math.sin(k * PI * 6) * 0.12 * Math.sin(k * PI)),
  };
  // [id, label, group] — the group sorts curves in menus and in the curve gallery
  KF.EASES = [
    ['linear', 'Linear', 'Basic'], ['hold', 'Hold (jump)', 'Basic'], ['steps', 'Steps (stop-motion)', 'Basic'],
    ['sine', 'Smooth', 'Smooth'], ['quad-inout', 'Gentle', 'Smooth'], ['inout', 'Ease in & out', 'Smooth'], ['quart-inout', 'Strong', 'Smooth'], ['quint-inout', 'Stronger', 'Smooth'], ['expo', 'Expo in & out', 'Smooth'], ['circ-inout', 'Circular', 'Smooth'],
    ['sine-out', 'Soft stop', 'Slow down'], ['quad-out', 'Gentle stop', 'Slow down'], ['out', 'Ease out', 'Slow down'], ['quart-out', 'Strong stop', 'Slow down'], ['quint-out', 'Glide', 'Slow down'], ['expo-out', 'Expo out', 'Slow down'], ['circ-out', 'Circular out', 'Slow down'],
    ['sine-in', 'Soft start', 'Speed up'], ['quad-in', 'Gentle start', 'Speed up'], ['in', 'Ease in', 'Speed up'], ['quart-in', 'Strong start', 'Speed up'], ['quint-in', 'Launch', 'Speed up'], ['expo-in', 'Expo in', 'Speed up'], ['circ-in', 'Circular in', 'Speed up'],
    ['back', 'Overshoot', 'Playful'], ['back-in', 'Anticipate', 'Playful'], ['back-inout', 'Anticipate & overshoot', 'Playful'], ['bounce', 'Bounce', 'Playful'], ['bounce-in', 'Bounce in', 'Playful'], ['elastic', 'Elastic', 'Playful'], ['elastic-in', 'Elastic in', 'Playful'], ['spring', 'Spring', 'Playful'], ['wiggle', 'Wiggle', 'Playful'],
  ];
  // Friendly custom curves — every one of these is a bezier you can drag and change
  KF.STYLES = [
    ['Snappy', 'cb:0.2,0.9,0.1,1'], ['Swift', 'cb:0.4,0,0.2,1'], ['Whip', 'cb:0.85,0,0.15,1'], ['Rush in', 'cb:0,0,0.2,1'],
    ['Lazy start', 'cb:0.6,0,0.9,0.7'], ['Soft overshoot', 'cb:0.3,1.3,0.6,1'], ['Big overshoot', 'cb:0.2,1.8,0.5,1'], ['Pull back', 'cb:0.6,-0.45,0.4,1'],
    ['Pull & pop', 'cb:0.6,-0.5,0.35,1.5'], ['Drift', 'cb:0.3,0.3,0.4,1'], ['Cinematic', 'cb:0.7,0,0.2,1'], ['Punch', 'cb:0.1,0.7,0.1,1'],
  ];
  // Cubic-bezier equivalents of named curves, so they can be turned into an editable curve
  const BZ = {
    linear: [0, 0, 1, 1], sine: [0.37, 0, 0.63, 1], 'quad-inout': [0.45, 0, 0.55, 1], inout: [0.65, 0, 0.35, 1], 'quart-inout': [0.76, 0, 0.24, 1], 'quint-inout': [0.83, 0, 0.17, 1], expo: [0.87, 0, 0.13, 1], 'circ-inout': [0.85, 0, 0.15, 1],
    'sine-out': [0.61, 1, 0.88, 1], 'quad-out': [0.5, 1, 0.89, 1], out: [0.33, 1, 0.68, 1], 'quart-out': [0.25, 1, 0.5, 1], 'quint-out': [0.22, 1, 0.36, 1], 'expo-out': [0.16, 1, 0.3, 1], 'circ-out': [0, 0.55, 0.45, 1],
    'sine-in': [0.12, 0, 0.39, 0], 'quad-in': [0.11, 0, 0.5, 0], in: [0.32, 0, 0.67, 0], 'quart-in': [0.5, 0, 0.75, 0], 'quint-in': [0.64, 0, 0.78, 0], 'expo-in': [0.7, 0, 0.84, 0], 'circ-in': [0.55, 0, 1, 0.45],
    back: [0.34, 1.56, 0.64, 1], 'back-in': [0.36, 0, 0.66, -0.56], 'back-inout': [0.68, -0.6, 0.32, 1.6],
  };
  const r3 = (n) => Math.round(n * 1000) / 1000;
  KF.parseCB = (e) => {
    if (typeof e !== 'string' || e.slice(0, 3) !== 'cb:') return null;
    const a = e.slice(3).split(',').map(Number);
    if (a.length !== 4 || a.some((n) => !isFinite(n))) return null;
    return [C.clamp(a[0], 0, 1), C.clamp(a[1], -2, 3), C.clamp(a[2], 0, 1), C.clamp(a[3], -2, 3)];
  };
  KF.cb = (p) => 'cb:' + [C.clamp(p[0], 0, 1), C.clamp(p[1], -2, 3), C.clamp(p[2], 0, 1), C.clamp(p[3], -2, 3)].map(r3).join(',');
  // the editable bezier for a curve (null for curves that can't be drawn with two handles: bounce, elastic, hold…)
  KF.toBezier = (e) => KF.parseCB(e) || (BZ[e] ? BZ[e].slice() : null);
  const bezierFn = (x1, y1, x2, y2) => {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const sx = (t) => ((ax * t + bx) * t + cx) * t, sy = (t) => ((ay * t + by) * t + cy) * t, dx = (t) => (3 * ax * t + 2 * bx) * t + cx;
    return (k) => {
      if (k <= 0) return 0; if (k >= 1) return 1;
      let t = k;
      for (let i = 0; i < 8; i++) { const err = sx(t) - k; if (Math.abs(err) < 1e-7) return sy(t); const d = dx(t); if (Math.abs(d) < 1e-6) break; t -= err / d; }
      let lo = 0, hi = 1; t = k;
      for (let i = 0; i < 40; i++) { const v = sx(t); if (Math.abs(v - k) < 1e-7) break; if (v < k) lo = t; else hi = t; t = (lo + hi) / 2; }
      return sy(t);
    };
  };
  const cbCache = new Map();
  // easing function for any curve id
  KF.ease = (e) => {
    const f = easeFn[e]; if (f) return f;
    if (typeof e === 'string' && e.slice(0, 3) === 'cb:') {
      let g = cbCache.get(e);
      if (!g) { const p = KF.parseCB(e); g = p ? bezierFn(p[0], p[1], p[2], p[3]) : easeFn.linear; if (cbCache.size > 500) cbCache.clear(); cbCache.set(e, g); }
      return g;
    }
    return easeFn.linear;
  };
  KF.easeFn = easeFn;
  KF.isCurve = (e) => !!(easeFn[e] || KF.parseCB(e));

  // ---- your own saved curves (kept on this computer; a curve used on a keyframe travels with the project)
  const LSC = 'cutroom.kfCurves';
  KF.myCurves = [];
  try { KF.myCurves = (JSON.parse(localStorage.getItem(LSC) || '[]') || []).filter((x) => x && x.name && KF.isCurve(x.e)); } catch (_) {}
  const saveCurves = () => { try { localStorage.setItem(LSC, JSON.stringify(KF.myCurves)); } catch (_) {} C.emit && C.emit('kfCurves'); };
  KF.saveCurve = (name, e) => { const c = { id: C.uid('cv_'), name: String(name).slice(0, 40), e }; KF.myCurves.push(c); saveCurves(); return c; };
  KF.renameCurve = (id, name) => { const c = KF.myCurves.find((x) => x.id === id); if (c && name) { c.name = String(name).slice(0, 40); saveCurves(); } };
  KF.updateCurve = (id, e) => { const c = KF.myCurves.find((x) => x.id === id); if (c && KF.isCurve(e)) { c.e = e; saveCurves(); } };
  KF.removeCurve = (id) => { KF.myCurves = KF.myCurves.filter((x) => x.id !== id); saveCurves(); };
  KF.easeLabel = (e) => {
    const n = KF.EASES.find((x) => x[0] === e); if (n) return n[1];
    const m = KF.myCurves.find((x) => x.e === e); if (m) return m.name;
    const s = KF.STYLES.find((x) => x[1] === e); if (s) return s[0];
    return KF.parseCB(e) ? 'Custom curve' : 'Linear';
  };
  // rough family of a curve, for the diamond shapes on the timeline
  KF.easeKind = (e) => {
    if (!e || e === 'linear') return 'linear';
    if (e === 'hold' || e === 'steps') return 'hold';
    if (/^(back|bounce|elastic|spring|wiggle)/.test(e)) return 'playful';
    const p = KF.parseCB(e); if (p && (p[1] < -0.01 || p[1] > 1.01 || p[3] < -0.01 || p[3] > 1.01)) return 'playful';
    return 'smooth';
  };
  // y values of a curve (for thumbnails and graphs)
  KF.sample = (e, n = 32) => { const f = KF.ease(e); const out = []; for (let i = 0; i <= n; i++) out.push(i === n ? 1 : f(i / n)); return out; };

  // ---- property paths: "t.x", "fx.blur", "volume", "text.size", "e.<effectId>.<param>"
  KF.get = (c, path) => {
    const parts = path.split('.');
    if (parts[0] === 'e') { const e = (c.effects || []).find((x) => x.id === parts[1]); return e ? e.p[parts[2]] : undefined; }
    if (parts[0] === 'm') { const m = (c.masks || []).find((x) => x.id === parts[1]); return m ? m[parts[2]] : undefined; }
    let o = c;
    for (const p of parts) { if (o == null) return undefined; o = o[p]; }
    return o;
  };
  KF.set = (c, path, v) => {
    const parts = path.split('.');
    if (parts[0] === 'e') { const e = (c.effects || []).find((x) => x.id === parts[1]); if (e) e.p[parts[2]] = v; return; }
    if (parts[0] === 'm') { const m = (c.masks || []).find((x) => x.id === parts[1]); if (m) m[parts[2]] = v; return; }
    let o = c;
    for (let i = 0; i < parts.length - 1; i++) { if (o[parts[i]] == null) o[parts[i]] = {}; o = o[parts[i]]; }
    o[parts[parts.length - 1]] = v;
  };

  KF.has = (c, path) => !!(c.kf && c.kf[path] && c.kf[path].length);
  KF.any = (c) => !!(c.kf && Object.values(c.kf).some((a) => a && a.length));

  KF.value = (c, path, local) => {
    const arr = c.kf && c.kf[path];
    if (!arr || !arr.length) return KF.get(c, path);
    if (local <= arr[0].t) return arr[0].v;
    const last = arr[arr.length - 1];
    if (local >= last.t) return last.v;
    for (let i = 0; i < arr.length - 1; i++) {
      const a = arr[i], b = arr[i + 1];
      if (local >= a.t && local < b.t) {
        const k = (b.t - a.t) > 1e-9 ? (local - a.t) / (b.t - a.t) : 1;
        return a.v + (b.v - a.v) * KF.ease(a.e)(k);
      }
    }
    return last.v;
  };

  // A copy of the clip with every keyframed property resolved at clip-local time
  KF.evalClip = (c, local) => {
    if (!KF.any(c)) return c;
    const o = Object.assign({}, c, { t: Object.assign({}, c.t), fx: Object.assign({}, c.fx) });
    if (c.text) o.text = Object.assign({}, c.text);
    if (c.grade) o.grade = Object.assign({}, c.grade);
    if (c.warp) o.warp = Object.assign({}, c.warp);
    if (c.shape) o.shape = Object.assign({}, c.shape);
    if (c.masks) o.masks = c.masks.map((m) => Object.assign({}, m));
    if (c.crop) o.crop = Object.assign({}, c.crop);
    if (c.puppet) { const pins = {}; for (const k in c.puppet.pins || {}) pins[k] = Object.assign({}, c.puppet.pins[k]); o.puppet = Object.assign({}, c.puppet, { pins }); }
    if (c.effects) o.effects = c.effects.map((e) => Object.assign({}, e, { p: Object.assign({}, e.p) }));
    for (const path in c.kf) if (c.kf[path] && c.kf[path].length) KF.set(o, path, KF.value(c, path, local));
    return o;
  };
  C.evalClip = KF.evalClip;

  const near = (a, b) => Math.abs(a - b) < 0.5 / C.fps();
  KF.at = (c, path, local) => (c.kf && c.kf[path] ? c.kf[path].find((k) => near(k.t, local)) : null);
  KF.localNow = (c) => C.UI.playhead - c.start;

  // Set a value: updates the keyframe at the playhead if the property is animated, otherwise the static value
  KF.setParam = (c, path, v, local = KF.localNow(c)) => {
    if (KF.has(c, path)) {
      const ex = KF.at(c, path, local);
      if (ex) ex.v = v;
      else { c.kf[path].push({ t: local, v, e: 'linear' }); c.kf[path].sort((a, b) => a.t - b.t); }
    } else KF.set(c, path, v);
  };
  C.setParam = KF.setParam;

  // Toggle a keyframe at the playhead (diamond button)
  KF.toggle = (c, path, local = KF.localNow(c)) => {
    c.kf = c.kf || {};
    local = Math.round(C.clamp(local, 0, c.duration) * C.fps()) / C.fps();
    const arr = c.kf[path] = c.kf[path] || [];
    const ex = arr.find((k) => near(k.t, local));
    if (ex) {
      const cur = KF.value(c, path, local);
      arr.splice(arr.indexOf(ex), 1);
      if (!arr.length) { delete c.kf[path]; KF.set(c, path, cur); }
    } else {
      arr.push({ t: local, v: KF.value(c, path, local), e: 'linear' });
      arr.sort((a, b) => a.t - b.t);
    }
  };
  KF.clear = (c, path) => { if (!c.kf || !c.kf[path]) return; const v = KF.value(c, path, KF.localNow(c)); delete c.kf[path]; KF.set(c, path, v); };
  KF.clearAll = (c) => { if (!c.kf) return; for (const p of Object.keys(c.kf)) KF.clear(c, p); c.kf = {}; };
  KF.setEase = (c, path, local, ease) => { const k = KF.at(c, path, local); if (k) k.e = ease; };
  // set the curve on every keyframe of one property, or on every keyframe of the clip
  KF.setEaseAll = (c, path, ease) => { for (const p in c.kf || {}) if (!path || p === path) for (const k of c.kf[p]) k.e = ease; };
  // keyframes of every property at one moment (timeline diamonds stand for all of them)
  KF.keysAt = (c, local) => { const out = []; for (const p in c.kf || {}) for (const k of c.kf[p] || []) if (near(k.t, local)) out.push(k); return out; };
  KF.removeAt = (c, local) => { for (const p of Object.keys(c.kf || {})) { const arr = c.kf[p]; const v = KF.value(c, p, local); c.kf[p] = arr.filter((k) => !near(k.t, local)); if (!c.kf[p].length) { delete c.kf[p]; KF.set(c, p, v); } } };

  // All keyframe times on a clip (for timeline diamonds and navigation)
  KF.times = (c) => {
    const ts = [];
    if (!c.kf) return ts;
    for (const p in c.kf) for (const k of c.kf[p] || []) if (!ts.some((x) => near(x, k.t))) ts.push(k.t);
    return ts.sort((a, b) => a - b);
  };
  KF.moveTime = (c, from, to) => { for (const p in c.kf || {}) { for (const k of c.kf[p]) if (near(k.t, from)) k.t = to; c.kf[p].sort((a, b) => a.t - b.t); } };
  // motion-tracking data is keyed by clip-local frame; keep it aligned when a clip is trimmed or split
  const shiftTracks = (c, df, keep) => { for (const tk of c.tracks || []) { const o = {}; for (const f in tk.pts || {}) { const n = +f + df; if (!keep || keep(+f)) o[n] = tk.pts[f]; } tk.pts = o; if (tk.seed) tk.seed.f = Math.max(0, tk.seed.f + df); } };
  KF.shift = (c, dt) => { for (const p in c.kf || {}) for (const k of c.kf[p]) k.t += dt; shiftTracks(c, Math.round(dt * C.fps())); };

  // Split keyframes between two halves at clip-local time `at`
  KF.split = (a, b, at) => {
    if ((a.tracks || []).length) { const af = Math.round(at * C.fps()); b.tracks = C.deep(a.tracks); shiftTracks(a, 0, (f) => f <= af); shiftTracks(b, -af, (f) => f >= af); }
    if (!KF.any(a)) { b.kf = {}; return; }
    const src = C.deep(a.kf);
    a.kf = {}; b.kf = {};
    for (const p in src) {
      const arr = src[p]; if (!arr.length) continue;
      const v =KF.value({ kf: { [p]: arr } }, p, at);
      const left = arr.filter((k) => k.t < at - 1e-6);
      const right = arr.filter((k) => k.t > at + 1e-6).map((k) => Object.assign({}, k, { t: k.t - at }));
      a.kf[p] = [...left, { t: at, v, e: 'linear' }];
      b.kf[p] = [{ t: 0, v, e: (left[left.length - 1] || { e: 'linear' }).e }, ...right];
    }
  };

  // Mirror a curve in time (ease in <-> ease out) — used when an animation is played backwards
  const MIRROR = { 'sine-in': 'sine-out', 'quad-in': 'quad-out', in: 'out', 'quart-in': 'quart-out', 'quint-in': 'quint-out', 'expo-in': 'expo-out', 'circ-in': 'circ-out', 'back-in': 'back', 'bounce-in': 'bounce', 'elastic-in': 'elastic' };
  for (const k of Object.keys(MIRROR)) MIRROR[MIRROR[k]] = k;
  KF.mirrorEase = (e) => { const p = KF.parseCB(e); if (p) return KF.cb([1 - p[2], 1 - p[3], 1 - p[0], 1 - p[1]]); return MIRROR[e] || e || 'linear'; };
  // Play the clip's animation backwards (keyframes keep their place in the clip's key range)
  KF.reverse = (c, only) => {
    const ts = KF.times(c); if (ts.length < 2) return false;
    const T = ts[0] + ts[ts.length - 1];
    for (const p in c.kf || {}) {
      if (only && p !== only) continue;
      const arr = c.kf[p]; if (!arr || arr.length < 2) continue;
      const out = [];
      for (let i = arr.length - 1; i >= 0; i--) out.push({ t: Math.max(0, T - arr[i].t), v: arr[i].v, e: i > 0 ? KF.mirrorEase(arr[i - 1].e) : 'linear' });
      c.kf[p] = out;
    }
    return true;
  };

  // Rename effect-id based paths (when copying effects to a new clip)
  KF.remapEffects = (kf, idMap) => {
    const out = {};
    for (const p in kf || {}) {
      const parts = p.split('.');
      if (parts[0] === 'e' && idMap[parts[1]]) out[`e.${idMap[parts[1]]}.${parts[2]}`] = C.deep(kf[p]);
      else if (parts[0] !== 'e') out[p] = C.deep(kf[p]);
    }
    return out;
  };

  // FFmpeg volume expression from volume keyframes. Curved segments are cut into short straight pieces
  // so an exported fade follows the same curve you hear in the preview.
  KF.volumeExpr = (c) => {
    const arr = c.kf && c.kf.volume;
    if (!arr || arr.length < 1) return null;
    const f = (n) => (+n).toFixed(4);
    const curved = arr.slice(0, -1).filter((k) => k.e && k.e !== 'linear' && k.e !== 'hold').length;
    const pieces = curved ? C.clamp(Math.floor(360 / Math.max(1, curved)), 2, 16) : 1;
    // a flat sum of time ranges (no nesting), so even hundreds of keyframes stay a valid FFmpeg expression
    const parts = [`lt(t,${f(arr[0].t)})*${f(arr[0].v)}`];
    const lin = (t0, v0, t1, v1) => { if (t1 - t0 < 1e-5) return; const seg = Math.abs(v1 - v0) < 1e-6 ? f(v0) : `(${f(v0)}+(${f(v1 - v0)})*(t-${f(t0)})/${f(Math.max(1e-4, t1 - t0))})`; parts.push(`gte(t,${f(t0)})*lt(t,${f(t1)})*${seg}`); };
    for (let i = 0; i < arr.length - 1; i++) {
      const a = arr[i], b = arr[i + 1];
      if (a.e === 'hold' || Math.abs(b.v - a.v) < 1e-6) { lin(a.t, a.v, b.t, a.v); continue; }
      if (!a.e || a.e === 'linear') { lin(a.t, a.v, b.t, b.v); continue; }
      const fn = KF.ease(a.e), dt = b.t - a.t, dv = b.v - a.v;
      for (let j = 0; j < pieces; j++) {
        const k0 = j / pieces, k1 = (j + 1) / pieces;
        lin(a.t + dt * k0, Math.max(0, a.v + dv * fn(k0)), a.t + dt * k1, Math.max(0, a.v + dv * fn(k1)));
      }
    }
    parts.push(`gte(t,${f(arr[arr.length - 1].t)})*${f(arr[arr.length - 1].v)}`);
    return parts.join('+');
  };
})(window.C);
