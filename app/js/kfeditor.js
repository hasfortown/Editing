/* Cutroom — animation presets & keyframe editor */
(function (C) {
  const KT = (C.kfTemplates = { user: [] });
  // keys: path -> [[fraction 0..1, value, mode('abs'|'mul'|'add'), curve]]
  // place: where a preset lands on the clip — In (start), Out (end), Full (whole clip), Loop (repeats), At (at the playhead)
  const B = (id, name, group, icon, dur, keys, place) => ({ id, name, group, icon, dur, keys, builtin: true, place: place || group });
  KT.BUILTIN = [
    B('zoomIn', 'Zoom in', 'In', '🔍', 0.6, { 't.scale': [[0, 0.3, 'mul', 'back'], [1, 1, 'mul']], 't.opacity': [[0, 0, 'mul', 'out'], [0.5, 1, 'mul']] }),
    B('pop', 'Pop', 'In', '💥', 0.5, { 't.scale': [[0, 0, 'mul', 'out'], [0.6, 1.18, 'mul', 'inout'], [1, 1, 'mul']] }),
    B('fadeIn', 'Fade in', 'In', '🌅', 0.6, { 't.opacity': [[0, 0, 'mul', 'inout'], [1, 1, 'mul']] }),
    B('riseFade', 'Rise & fade', 'In', '🌤️', 0.7, { 't.y': [[0, 0.06, 'add', 'quint-out'], [1, 0, 'add']], 't.opacity': [[0, 0, 'mul', 'out'], [0.6, 1, 'mul']] }),
    B('slideL', 'Slide from left', 'In', '⬅️', 0.6, { 't.x': [[0, -0.75, 'add', 'out'], [1, 0, 'add']] }),
    B('slideR', 'Slide from right', 'In', '➡️', 0.6, { 't.x': [[0, 0.75, 'add', 'out'], [1, 0, 'add']] }),
    B('slideT', 'Slide from top', 'In', '⬆️', 0.6, { 't.y': [[0, -0.75, 'add', 'out'], [1, 0, 'add']] }),
    B('slideB', 'Slide from bottom', 'In', '⬇️', 0.6, { 't.y': [[0, 0.75, 'add', 'out'], [1, 0, 'add']] }),
    B('whipIn', 'Whip in', 'In', '💨', 0.45, { 't.x': [[0, -1, 'add', 'cb:0.1,0.7,0.1,1'], [1, 0, 'add']], 'fx.blur': [[0, 30, 'abs', 'out'], [0.7, 0, 'abs']] }),
    B('drop', 'Drop & bounce', 'In', '🏀', 0.9, { 't.y': [[0, -0.7, 'add', 'bounce'], [1, 0, 'add']] }),
    B('springUp', 'Spring up', 'In', '🪀', 0.9, { 't.y': [[0, 0.6, 'add', 'spring'], [1, 0, 'add']] }),
    B('elasticPop', 'Elastic pop', 'In', '🍮', 1, { 't.scale': [[0, 0, 'mul', 'elastic'], [1, 1, 'mul']] }),
    B('growIn', 'Grow', 'In', '🌱', 0.6, { 't.scale': [[0, 0.6, 'mul', 'quint-out'], [1, 1, 'mul']], 't.opacity': [[0, 0, 'mul', 'out'], [0.5, 1, 'mul']] }),
    B('tiltIn', 'Tilt in', 'In', '📐', 0.7, { 't.rotation': [[0, -14, 'add', 'back'], [1, 0, 'add']], 't.y': [[0, 0.06, 'add', 'quint-out'], [1, 0, 'add']], 't.opacity': [[0, 0, 'mul', 'out'], [0.5, 1, 'mul']] }),
    B('spinIn', 'Spin in', 'In', '🌀', 0.7, { 't.rotation': [[0, -360, 'add', 'out'], [1, 0, 'add']], 't.scale': [[0, 0.1, 'mul', 'out'], [1, 1, 'mul']] }),
    B('swingIn', 'Swing in', 'In', '🎐', 0.9, { 't.rotation': [[0, -40, 'add', 'elastic'], [1, 0, 'add']], 't.opacity': [[0, 0, 'mul', 'out'], [0.3, 1, 'mul']] }),
    B('blurIn', 'Focus in', 'In', '👓', 0.7, { 'fx.blur': [[0, 40, 'abs', 'out'], [1, 0, 'abs']], 't.opacity': [[0, 0, 'mul', 'out'], [0.6, 1, 'mul']] }),
    B('zoomBlast', 'Zoom blast', 'In', '🚀', 0.5, { 't.scale': [[0, 3, 'mul', 'expo'], [1, 1, 'mul']], 't.opacity': [[0, 0, 'mul', 'out'], [0.4, 1, 'mul']] }),
    B('zoomOut', 'Zoom out', 'Out', '🔎', 0.6, { 't.scale': [[0, 1, 'mul', 'in'], [1, 0.3, 'mul']], 't.opacity': [[0.4, 1, 'mul', 'in'], [1, 0, 'mul']] }),
    B('fadeOut', 'Fade out', 'Out', '🌇', 0.6, { 't.opacity': [[0, 1, 'mul', 'inout'], [1, 0, 'mul']] }),
    B('sinkOut', 'Sink & fade', 'Out', '🌫️', 0.6, { 't.y': [[0, 0, 'add', 'quint-in'], [1, 0.06, 'add']], 't.opacity': [[0, 1, 'mul', 'in'], [1, 0, 'mul']] }),
    B('outL', 'Slide out left', 'Out', '⏪', 0.6, { 't.x': [[0, 0, 'add', 'in'], [1, -0.75, 'add']] }),
    B('outR', 'Slide out right', 'Out', '⏩', 0.6, { 't.x': [[0, 0, 'add', 'in'], [1, 0.75, 'add']] }),
    B('whipOut', 'Whip out', 'Out', '🌪️', 0.45, { 't.x': [[0, 0, 'add', 'cb:0.9,0,0.9,0.3'], [1, 1, 'add']], 'fx.blur': [[0.3, 0, 'abs', 'in'], [1, 30, 'abs']] }),
    B('fall', 'Fall away', 'Out', '🍂', 0.8, { 't.y': [[0, 0, 'add', 'in'], [1, 0.9, 'add']], 't.rotation': [[0, 0, 'add', 'in'], [1, 25, 'add']] }),
    B('spinOut', 'Spin out', 'Out', '💫', 0.7, { 't.rotation': [[0, 0, 'add', 'in'], [1, 360, 'add']], 't.scale': [[0, 1, 'mul', 'in'], [1, 0.05, 'mul']] }),
    B('shrink', 'Shrink', 'Out', '🫧', 0.5, { 't.scale': [[0, 1, 'mul', 'back-in'], [1, 0, 'mul']] }),
    B('blurOut', 'Blur out', 'Out', '🌁', 0.7, { 'fx.blur': [[0, 0, 'abs', 'in'], [1, 40, 'abs']], 't.opacity': [[0.4, 1, 'mul', 'in'], [1, 0, 'mul']] }),
    B('kbIn', 'Ken Burns in', 'Full', '🖼️', 1, { 't.scale': [[0, 1, 'mul', 'linear'], [1, 1.2, 'mul']] }),
    B('kbOut', 'Ken Burns out', 'Full', '🏞️', 1, { 't.scale': [[0, 1.2, 'mul', 'linear'], [1, 1, 'mul']] }),
    B('kbDrift', 'Ken Burns drift', 'Full', '🗺️', 1, { 't.scale': [[0, 1.08, 'mul', 'linear'], [1, 1.2, 'mul']], 't.x': [[0, -0.03, 'add', 'sine'], [1, 0.03, 'add']] }),
    B('dolly', 'Slow push in', 'Full', '🎬', 1, { 't.scale': [[0, 1, 'mul', 'inout'], [1, 1.3, 'mul']] }),
    B('panLR', 'Pan left → right', 'Full', '↔️', 1, { 't.scale': [[0, 1.25, 'mul', 'linear'], [1, 1.25, 'mul']], 't.x': [[0, -0.1, 'add', 'sine'], [1, 0.1, 'add']] }),
    B('panUD', 'Pan top → bottom', 'Full', '↕️', 1, { 't.scale': [[0, 1.25, 'mul', 'linear'], [1, 1.25, 'mul']], 't.y': [[0, -0.1, 'add', 'sine'], [1, 0.1, 'add']] }),
    B('rot360', 'Rotate 360°', 'Full', '🔄', 1, { 't.rotation': [[0, 0, 'add', 'linear'], [1, 360, 'add']] }),
    B('drift', 'Slow drift', 'Full', '🎈', 1, { 't.x': [[0, -0.03, 'add', 'sine'], [1, 0.03, 'add']], 't.y': [[0, 0.02, 'add', 'sine'], [1, -0.02, 'add']], 't.scale': [[0, 1.05, 'mul', 'linear'], [1, 1.1, 'mul']] }),
    B('pulse', 'Pulse', 'Loop', '💗', 0.8, { 't.scale': [[0, 1, 'mul', 'sine'], [0.5, 1.08, 'mul', 'sine'], [1, 1, 'mul']] }),
    B('beatPunch', 'Beat punch', 'Loop', '🥁', 0.5, { 't.scale': [[0, 1.12, 'mul', 'expo-out'], [1, 1, 'mul']] }),
    B('heart', 'Heartbeat', 'Loop', '❤️', 0.9, { 't.scale': [[0, 1, 'mul', 'out'], [0.15, 1.15, 'mul', 'in'], [0.3, 1, 'mul', 'out'], [0.45, 1.1, 'mul', 'in'], [0.65, 1, 'mul'], [1, 1, 'mul']] }),
    B('wobble', 'Wobble', 'Loop', '〰️', 1, { 't.rotation': [[0, -5, 'add', 'sine'], [0.5, 5, 'add', 'sine'], [1, -5, 'add']] }),
    B('floatL', 'Float', 'Loop', '☁️', 2, { 't.y': [[0, 0, 'add', 'sine'], [0.5, -0.025, 'add', 'sine'], [1, 0, 'add']] }),
    B('bob', 'Bob', 'Loop', '🛟', 1.2, { 't.y': [[0, 0, 'add', 'sine'], [0.5, 0.02, 'add', 'sine'], [1, 0, 'add']], 't.rotation': [[0, -2, 'add', 'sine'], [0.5, 2, 'add', 'sine'], [1, -2, 'add']] }),
    B('swing', 'Swing', 'Loop', '🎢', 1.6, { 't.rotation': [[0, -12, 'add', 'sine'], [0.5, 12, 'add', 'sine'], [1, -12, 'add']] }),
    B('tickTock', 'Tick-tock', 'Loop', '⏱️', 1, { 't.rotation': [[0, -8, 'add', 'hold'], [0.5, 8, 'add', 'hold'], [1, -8, 'add']] }),
    B('camShake', 'Camera shake', 'Loop', '📷', 0.5, { 't.x': [[0, 0, 'add', 'sine'], [0.2, 0.006, 'add', 'sine'], [0.45, -0.005, 'add', 'sine'], [0.7, 0.004, 'add', 'sine'], [1, 0, 'add']], 't.y': [[0, 0, 'add', 'sine'], [0.3, -0.005, 'add', 'sine'], [0.6, 0.006, 'add', 'sine'], [1, 0, 'add']], 't.rotation': [[0, 0, 'add', 'sine'], [0.5, 0.4, 'add', 'sine'], [1, 0, 'add']], 't.scale': [[0, 1.03, 'mul', 'linear'], [1, 1.03, 'mul']] }),
    B('shakeL', 'Jitter', 'Loop', '📳', 0.24, { 't.x': [[0, 0, 'add', 'linear'], [0.25, 0.008, 'add', 'linear'], [0.5, -0.006, 'add', 'linear'], [0.75, 0.005, 'add', 'linear'], [1, 0, 'add']] }),
    B('blink', 'Blink', 'Loop', '👁️', 0.7, { 't.opacity': [[0, 1, 'mul', 'inout'], [0.5, 0.15, 'mul', 'inout'], [1, 1, 'mul']] }),
    B('flash', 'Flash', 'Loop', '⚡', 0.4, { 't.opacity': [[0, 1, 'mul', 'hold'], [0.5, 0.2, 'mul', 'hold'], [1, 1, 'mul']] }),
    B('breathe', 'Breathe', 'Loop', '🫁', 2.4, { 't.scale': [[0, 1, 'mul', 'sine'], [0.5, 1.04, 'mul', 'sine'], [1, 1, 'mul']] }),
    B('swellIn', 'Volume swell in', 'Audio', '🔊', 1.5, { volume: [[0, 0, 'mul', 'inout'], [1, 1, 'mul']] }, 'In'),
    B('fadeAudio', 'Volume fade out', 'Audio', '🔉', 1.5, { volume: [[0, 1, 'mul', 'inout'], [1, 0, 'mul']] }, 'Out'),
    B('duck', 'Duck under voice', 'Audio', '🦆', 1, { volume: [[0, 1, 'mul', 'inout'], [0.08, 0.25, 'mul'], [0.92, 0.25, 'mul', 'inout'], [1, 1, 'mul']] }, 'At'),
    B('dip', 'Dip & recover', 'Audio', '〽️', 1.2, { volume: [[0, 1, 'mul', 'out'], [0.25, 0.3, 'mul', 'inout'], [1, 1, 'mul']] }, 'At'),
  ];
  KT.GROUPS = ['In', 'Out', 'Full', 'Loop', 'Audio', 'Mine'];
  KT.PLACES = [['In', 'Start of the clip'], ['Out', 'End of the clip'], ['Full', 'Across the whole clip'], ['Loop', 'Repeat through the clip'], ['At', 'At the playhead']];
  KT.place = (t) => t.place || (t.group === 'Mine' ? 'At' : t.group === 'Audio' ? 'In' : t.group);
  KT.DEF = { 't.scale': 1, 't.opacity': 1, volume: 1, 'text.size': 72 };
  const LIMIT = { 't.opacity': [0, 1], 't.scale': [0, 50], volume: [0, 4], 'fx.blur': [0, 200] };
  const lim = (p, v) => (LIMIT[p] ? C.clamp(v, LIMIT[p][0], LIMIT[p][1]) : v);
  KT.val = (base, v, mode, str = 1) => (mode === 'mul' ? base * (1 + (v - 1) * str) : mode === 'add' ? base + v * str : base + (v - base) * str);

  const LS = 'cutroom.kfTemplates';
  KT.load = () => { try { KT.user = (JSON.parse(localStorage.getItem(LS) || '[]') || []).filter((t) => t && t.keys); } catch (_) { KT.user = []; } };
  KT.persist = () => { try { localStorage.setItem(LS, JSON.stringify(KT.user)); } catch (_) {} };
  KT.all = () => [...KT.BUILTIN, ...KT.user];
  KT.save = (tpl) => {
    const t = Object.assign({}, tpl, { group: 'Mine', builtin: false });
    if (!t.id || t.builtin || !KT.user.some((x) => x.id === t.id)) { t.id = C.uid('kt_'); KT.user.push(t); }
    else KT.user = KT.user.map((x) => (x.id === t.id ? t : x));
    delete t.builtin; KT.persist(); return t;
  };
  KT.remove = (id) => { KT.user = KT.user.filter((x) => x.id !== id); KT.persist(); };
  // a user copy of any preset, ready to change
  KT.copyOf = (t) => ({ name: t.builtin ? t.name : t.name + ' copy', icon: t.icon || '⭐', group: 'Mine', place: KT.place(t), dur: t.dur, keys: C.deep(t.keys) });

  // Apply a preset to a clip. opt: { len: length multiplier, str: strength (1 = as designed) }
  KT.apply = (c, tpl, opt = {}) => {
    c.kf = c.kf || {};
    const fps = C.fps(), snap = (t) => Math.round(t * fps) / fps;
    const len = C.clamp(opt.len || 1, 0.1, 10), str = opt.str ?? 1;
    const dur = Math.max(1 / fps, tpl.dur * len), place = KT.place(tpl);
    let t0, span, cycles = 1;
    if (place === 'Out') { span = Math.min(dur, c.duration); t0 = c.duration - span; }
    else if (place === 'Full') { t0 = 0; span = c.duration; }
    else if (place === 'Loop') { t0 = 0; span = Math.min(dur, c.duration); cycles = Math.max(1, Math.floor(c.duration / span + 1e-6)); }
    else if (place === 'At') { t0 = C.clamp(C.UI.playhead - c.start, 0, c.duration); span = Math.max(1 / fps, Math.min(dur, c.duration - t0)); }
    else { t0 = 0; span = Math.min(dur, c.duration); }
    const t1 = t0 + span * cycles;
    for (const path in tpl.keys) {
      const keys = (tpl.keys[path] || []).slice().sort((a, b) => a[0] - b[0]);
      if (!keys.length) continue;
      if (/^[em]\./.test(path) && C.kf.get(c, path) === undefined) continue;
      const base = C.kf.value(c, path, t0) ?? KT.DEF[path] ?? 0;
      const arr = (c.kf[path] || []).filter((k) => k.t < t0 - 1e-6 || k.t > t1 + 1e-6);
      if (!c.kf[path] && C.kf.get(c, path) === undefined) C.kf.set(c, path, base);
      const last = keys[keys.length - 1], endV = lim(path, KT.val(base, last[1], last[2], str));
      for (let n = 0; n < cycles; n++) for (const [f, v, mode, e] of keys) {
        const vv = lim(path, KT.val(base, v, mode, str));
        const t = snap(Math.min(c.duration, t0 + (n + f) * span));
        if (n > 0 && f === 0) {
          if (Math.abs(vv - endV) < 1e-9) continue;
          // a loop that jumps back to its start value: end the previous round one frame early
          const prev = arr[arr.length - 1]; if (prev && Math.abs(prev.t - t) < 1e-6) prev.t = Math.max(0, t - 1 / fps);
        }
        arr.push({ t, v: vv, e: e || 'linear' });
      }
      arr.sort((a, b) => a.t - b.t);
      c.kf[path] = arr.filter((k, i) => i === 0 || Math.abs(k.t - arr[i - 1].t) > 1e-6 || k.v !== arr[i - 1].v);
    }
  };

  // Where a preset's object is at progress p (0..1) — for the little previews
  KT.pose = (tpl, p, str = 1) => {
    const out = { 't.x': 0, 't.y': 0, 't.scale': 1, 't.rotation': 0, 't.opacity': 1, 'fx.blur': 0, volume: 1 };
    for (const path in tpl.keys) {
      const keys = (tpl.keys[path] || []).slice().sort((a, b) => a[0] - b[0]); if (!keys.length) continue;
      const base = out[path] ?? KT.DEF[path] ?? 0;
      out[path] = lim(path, C.kf.value({ kf: { p: keys.map(([f, v, mode, e]) => ({ t: f, v: KT.val(base, v, mode, str), e: e || 'linear' })) } }, 'p', p));
    }
    return out;
  };

  // Turn a clip's keyframes into a preset (positions are kept relative, so it works on any clip)
  const REL_MUL = new Set(['t.scale', 't.opacity', 'volume', 'text.size']), REL_ADD = new Set(['t.x', 't.y', 't.rotation', 'text.letterSpacing', 'text.curve']);
  const r4 = (n) => Math.round(n * 10000) / 10000;
  KT.fromClip = (c) => {
    const times = C.kf.times(c); const t0 = times[0], dur = Math.max(1 / C.fps(), times[times.length - 1] - t0);
    const keys = {};
    for (const path in c.kf) {
      if (/^[em]\./.test(path)) continue;
      const arr = c.kf[path]; if (!arr || !arr.length) continue;
      const v0 = C.kf.value(c, path, t0);
      const mode = REL_MUL.has(path) && Math.abs(v0) > 1e-6 ? 'mul' : REL_ADD.has(path) ? 'add' : 'abs';
      keys[path] = arr.map((k) => [r4(C.clamp((k.t - t0) / dur, 0, 1)), r4(mode === 'mul' ? k.v / v0 : mode === 'add' ? k.v - v0 : k.v), mode, k.e || 'linear']);
    }
    return { name: 'My animation', icon: '⭐', group: 'Mine', place: t0 < 0.05 ? 'In' : 'At', dur: r4(dur), keys };
  };
  KT.saveFromClip = (c) => {
    if (!C.kf.any(c)) { C.toast('This clip has no keyframes yet', 'info'); return; }
    const t = KT.fromClip(c);
    if (!Object.keys(t.keys).length) return C.toast('Only effect keyframes here — presets keep position, size, rotation, opacity, blur and volume', 'info');
    if (C.kfPresetEditor) C.kfPresetEditor.open(t, { isNew: true, clip: c });
    else { KT.save(t); C.toast('Saved to My presets'); }
  };
  KT.export = async () => {
    if (!KT.user.length) return C.toast('Save a preset first', 'info');
    const out = await window.native.saveExportDialog({ name: 'My animation presets', ext: 'cutkf', label: 'Cutroom animation presets' });
    if (!out) return;
    await window.native.writeText(out, JSON.stringify({ app: 'cutroom-kf', version: 2, templates: KT.user, curves: C.kf.myCurves }, null, 1));
    C.toast('Presets exported'); window.native.showItem(out);
  };
  const readPack = (text) => {
    let n = 0, nc = 0;
    try {
      const d = JSON.parse(text);
      for (const t of d.templates || []) { if (!t || typeof t.keys !== 'object') continue; KT.user.push(Object.assign({}, t, { id: C.uid('kt_'), group: 'Mine', builtin: false })); n++; }
      for (const cv of d.curves || []) { if (cv && cv.name && C.kf.isCurve(cv.e) && !C.kf.myCurves.some((x) => x.e === cv.e)) { C.kf.saveCurve(cv.name, cv.e); nc++; } }
    } catch (_) {}
    return [n, nc];
  };
  const told = (n, nc, any) => {
    KT.persist();
    if (n || nc) C.toast(`Imported ${n} preset${n === 1 ? '' : 's'}${nc ? ` and ${nc} curve${nc === 1 ? '' : 's'}` : ''} — find them under Keyframes → My presets`, 'ok', 3000);
    else if (any) C.toast('No animation presets found in that file', 'err');
    return n + nc;
  };
  KT.importText = (text) => { const [n, nc] = readPack(text); if (n) C.kfEditor.group = 'Mine'; return told(n, nc, true); };
  KT.import = async () => {
    const files = await window.native.presetsImportDialog();
    let n = 0, nc = 0;
    for (const f of files) { const r = readPack(f.text); n += r[0]; nc += r[1]; }
    return told(n, nc, files.length);
  };
  KT.load();

  // ---------- property names ----------
  const NAMES = { 't.x': 'Position X', 't.y': 'Position Y', 't.scale': 'Scale', 't.rotation': 'Rotation', 't.opacity': 'Opacity', 'fx.blur': 'Blur', volume: 'Volume', 'text.size': 'Text size', 'text.letterSpacing': 'Letter spacing', 'text.strokeWidth': 'Outline', 'text.curve': 'Curve' };
  KT.propName = (c, path) => {
    if (NAMES[path]) return NAMES[path];
    const p = path.split('.');
    if (p[0] === 'e') { const e = (c.effects || []).find((x) => x.id === p[1]); const d = e && C.fx.def(e.type); const prm = d && d.params.find((q) => q.key === p[2]); return d ? `${d.name} · ${prm ? prm.label : p[2]}` : path; }
    if (p[0] === 'grade') return 'Color · ' + p[1].replace(/^\w/, (m) => m.toUpperCase());
    if (p[0] === 'fx') return 'Adjust · ' + p[1].replace(/^\w/, (m) => m.toUpperCase());
    return path;
  };

  // ---------- hover previews: the preset's icon acts out the animation ----------
  let hoverRaf = 0;
  KT.animateIcon = (el, tpl) => {
    cancelAnimationFrame(hoverRaf);
    const place = KT.place(tpl), dur = Math.max(0.35, Math.min(2.4, tpl.dur)), t0 = performance.now();
    const tick = () => {
      if (!el.isConnected) return;
      const s = (performance.now() - t0) / 1000;
      const p = place === 'Loop' ? (s / dur) % 1 : Math.min(1, (s % (dur + 0.7)) / dur);
      const q = KT.pose(tpl, p);
      const vol = tpl.keys.volume ? q.volume : 1;
      el.style.transform = `translate(${q['t.x'] * 34}px, ${q['t.y'] * 34}px) scale(${q['t.scale'] * (tpl.keys.volume ? 0.6 + 0.4 * vol : 1)}) rotate(${q['t.rotation']}deg)`;
      el.style.opacity = C.clamp(q['t.opacity'] * (tpl.keys.volume ? 0.35 + 0.65 * Math.min(1, vol) : 1), 0, 1);
      el.style.filter = q['fx.blur'] > 0.5 ? `blur(${Math.min(6, q['fx.blur'] / 8)}px)` : '';
      hoverRaf = requestAnimationFrame(tick);
    };
    tick();
    return () => { cancelAnimationFrame(hoverRaf); el.style.transform = el.style.opacity = el.style.filter = ''; };
  };

  // ---------- editor UI (inspector tab) ----------
  const ED = (C.kfEditor = { sel: null, len: 1, str: 1 });
  const CE = C.curveEditor;
  ED.render = (body, c, ctx) => {
    const { section, commit, refreshers } = ctx;
    const local = () => C.UI.playhead - c.start;
    const reRender = () => { C.inspector.render(true); C.tl.render(); };

    // ---- presets
    const ts = section(body, 'Animation presets');
    let grp = ED.group || (c.kind === 'audio' ? 'Audio' : 'In');
    const groups = KT.GROUPS.filter((g) => (c.kind === 'audio' ? g === 'Audio' || g === 'Mine' : g !== 'Audio'));
    if (!groups.includes(grp)) grp = groups[0];
    const chips = C.h(`<div class="chips">${groups.map((g) => `<button class="chip ${g === grp ? 'on' : ''}" data-g="${g}">${g === 'Full' ? 'Whole clip' : g === 'Mine' ? 'My presets' : g}</button>`).join('')}</div>`);
    const grid = C.h('<div class="kt-grid"></div>');
    const apply = (t) => { C.begin(); KT.apply(c, t, { len: ED.len, str: ED.str }); commit('Animation: ' + t.name); reRender(); C.toast(`${C.esc(t.name)} added — press play to see it`, 'ok', 1500); };
    const edit = (t, isNew) => C.kfPresetEditor && C.kfPresetEditor.open(t.builtin || isNew ? KT.copyOf(t) : t, { isNew: !!(t.builtin || isNew), clip: c });
    const menuFor = (t, ev) => {
      ev.preventDefault();
      C.menu(ev.clientX, ev.clientY, [
        { label: 'Add to clip', icon: 'plus', action: () => apply(t) },
        t.builtin ? { label: 'Customize a copy…', icon: 'pen', action: () => edit(t) } : { label: 'Edit preset…', icon: 'pen', action: () => edit(t) },
        ...(t.builtin ? [] : [{ label: 'Duplicate', icon: 'copy', action: () => { KT.save(KT.copyOf(t)); fill(); } }, '-', { label: 'Delete preset', icon: 'trash', action: () => { KT.remove(t.id); fill(); } }]),
      ]);
    };
    const fill = () => {
      chips.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.g === grp));
      grid.innerHTML = '';
      const list = grp === 'Mine' ? KT.user : [...KT.BUILTIN.filter((t) => t.group === grp), ...KT.user.filter((t) => KT.place(t) === grp && !(grp !== 'Audio' && Object.keys(t.keys).every((p) => p === 'volume')))];
      if (grp === 'Mine') {
        const nb = C.h(`<button class="kt-btn kt-new"><span class="kt-ico">${C.icon('plus')}</span><b>New preset</b></button>`);
        nb.onclick = () => C.kfPresetEditor.open({ name: 'My animation', icon: '✨', group: 'Mine', place: 'In', dur: 0.6, keys: c.kind === 'audio' ? { volume: [[0, 0, 'mul', 'out'], [1, 1, 'mul']] } : { 't.scale': [[0, 0.5, 'mul', 'back'], [1, 1, 'mul']], 't.opacity': [[0, 0, 'mul', 'out'], [0.5, 1, 'mul']] } }, { isNew: true, clip: c });
        grid.appendChild(nb);
        if (C.kf.any(c)) { const fb = C.h(`<button class="kt-btn kt-new"><span class="kt-ico">${C.icon('save')}</span><b>From this clip</b></button>`); fb.onclick = () => KT.saveFromClip(c); grid.appendChild(fb); }
      }
      if (!list.length && grp === 'Mine') grid.appendChild(C.h('<div class="hint" style="grid-column:1/-1">Make your own: start a new preset, save this clip\'s keyframes, or right-click any preset → Customize a copy.</div>'));
      for (const t of list) {
        const b = C.h(`<button class="kt-btn ${t.builtin ? '' : 'mine'}" title="${C.esc(t.name)} · right-click for more"><span class="kt-ico">${C.esc(t.icon || '⭐')}</span><b>${C.esc(t.name)}</b><i class="kt-edit" title="${t.builtin ? 'Customize a copy' : 'Edit preset'}">${C.icon('pen')}</i></button>`);
        b.onclick = (ev) => { if (ev.target.closest('.kt-edit')) return edit(t); apply(t); };
        b.oncontextmenu = (ev) => menuFor(t, ev);
        let stop = null;
        b.onpointerenter = () => { stop = KT.animateIcon(b.querySelector('.kt-ico'), t); };
        b.onpointerleave = () => { stop && stop(); stop = null; };
        grid.appendChild(b);
      }
    };
    chips.querySelectorAll('button').forEach((b) => (b.onclick = () => { grp = ED.group = b.dataset.g; fill(); }));
    ts.appendChild(chips); ts.appendChild(grid); fill();
    // length & strength
    const knobs = C.h(`<div class="kt-knobs">
      <label>Length<input type="range" min="0.25" max="3" step="0.05" data-k="len"><span></span></label>
      <label>Strength<input type="range" min="0" max="2" step="0.05" data-k="str"><span></span></label>
      <button class="icon-btn" data-tip="Reset length & strength">${C.icon('refresh')}</button></div>`);
    const showK = () => knobs.querySelectorAll('input').forEach((i) => { i.value = ED[i.dataset.k]; i.nextElementSibling.textContent = i.dataset.k === 'len' ? `${(+ED.len).toFixed(2)}×` : `${Math.round(ED.str * 100)}%`; C.setRangeFill && C.setRangeFill(i); });
    knobs.querySelectorAll('input').forEach((i) => (i.oninput = () => { ED[i.dataset.k] = +i.value; showK(); }));
    knobs.querySelector('.icon-btn').onclick = () => { ED.len = 1; ED.str = 1; showK(); };
    ts.appendChild(knobs); showK();
    ts.appendChild(C.h('<p class="hint" style="margin-top:6px">Hover a preset to preview it. Length makes it slower or faster, Strength makes it bigger or subtler. Right-click (or ✎) to customize — your presets keep their curves.</p>'));

    // ---- property lanes
    const paths = Object.keys(c.kf || {}).filter((p) => c.kf[p] && c.kf[p].length);
    const ps = section(body, `Animated properties (${paths.length})`);
    if (!paths.length) ps.appendChild(C.h('<p class="hint">Nothing animated yet. Add a preset above, or click a ◆ next to any slider in the other tabs.</p>'));
    if (ED.sel && (ED.sel.clip !== c.id || !c.kf[ED.sel.path])) ED.sel = null;
    if (!ED.sel && paths.length) ED.sel = { clip: c.id, path: paths[0], t: null };
    const isSel = (path, k) => ED.sel && ED.sel.path === path && ED.sel.t != null && Math.abs(ED.sel.t - k.t) < 1e-6;
    const scopesFor = (path, k) => {
      const arr = c.kf[path]; const m = { key: { label: 'This keyframe', keys: [k] } };
      if (arr.length > 2) m.path = { label: `Every ${KT.propName(c, path)} keyframe`, keys: arr.slice(0, -1) };
      const same = C.kf.keysAt(c, k.t); if (same.length > 1) m.time = { label: 'Every property at this moment', keys: same };
      const all = []; for (const p in c.kf) all.push(...c.kf[p].slice(0, -1));
      if (all.length > 1) m.clip = { label: 'Every keyframe on this clip', keys: all };
      return m;
    };
    const editCurve = async (path, k) => {
      const arr = c.kf[path], next = arr[arr.indexOf(k) + 1];
      await CE.editKeys(c, `Curve · ${KT.propName(c, path)}`, scopesFor(path, k), 'key', () => [c.start + k.t, c.start + (next ? next.t : c.duration)]);
      reRender();
    };
    const keyMenu = (ev, path, k) => {
      ev.preventDefault(); ev.stopPropagation();
      const arr = c.kf[path];
      C.menu(ev.clientX, ev.clientY, [
        ...CE.menuItems(k.e, (e) => { C.begin(); k.e = e; commit('Keyframe curve'); reRender(); }, () => editCurve(path, k)),
        '-', { label: 'Delete keyframe', icon: 'trash', action: () => { C.begin(); arr.splice(arr.indexOf(k), 1); if (!arr.length) { delete c.kf[path]; C.kf.set(c, path, k.v); } commit('Delete keyframe'); if (ED.sel) ED.sel.t = null; reRender(); } },
      ]);
    };
    const lanes = C.h('<div class="kf-lanes"></div>');
    for (const path of paths) {
      const row = C.h(`<div class="kf-lane ${ED.sel && ED.sel.path === path ? 'on' : ''}"><div class="kl-name" title="${C.esc(KT.propName(c, path))}">${C.esc(KT.propName(c, path))}</div><div class="kl-track"><div class="kl-ph"></div></div><button class="icon-btn" data-tip="Remove animation">${C.icon('x')}</button></div>`);
      const track = row.querySelector('.kl-track');
      for (const k of c.kf[path]) {
        const d = C.h(`<span class="kl-d k-${C.kf.easeKind(k.e)} ${isSel(path, k) ? 'on' : ''}" style="left:${(k.t / c.duration) * 100}%" title="${C.esc(C.kf.easeLabel(k.e))} · right-click for curves"></span>`);
        d.addEventListener('pointerdown', (e) => {
          if (e.button !== 0) return;
          e.preventDefault(); e.stopPropagation();
          ED.sel = { clip: c.id, path, t: k.t }; C.engine.seek(c.start + k.t);
          const r = track.getBoundingClientRect(); const t0 = k.t; let moved = false;
          C.begin();
          const mv = (m) => { moved = true; const nt = C.clamp(Math.round(((m.clientX - r.left) / r.width) * c.duration * C.fps()) / C.fps(), 0, c.duration); k.t = nt; d.style.left = (nt / c.duration) * 100 + '%'; ED.sel.t = nt; C.engine.requestDraw(); drawGraph(); };
          const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); c.kf[path].sort((a, b) => a.t - b.t); if (moved && k.t !== t0) commit('Move keyframe'); else C._txn = null; reRender(); };
          addEventListener('pointermove', mv); addEventListener('pointerup', up);
        });
        d.addEventListener('contextmenu', (e) => { ED.sel = { clip: c.id, path, t: k.t }; keyMenu(e, path, k); });
        d.addEventListener('dblclick', (e) => { e.stopPropagation(); editCurve(path, k); });
        track.appendChild(d);
      }
      track.addEventListener('pointerdown', (e) => { if (e.target !== track) return; const r = track.getBoundingClientRect(); C.engine.seek(c.start + ((e.clientX - r.left) / r.width) * c.duration); ED.sel = { clip: c.id, path, t: null }; C.inspector.render(true); });
      row.querySelector('.kl-name').onclick = () => { ED.sel = { clip: c.id, path, t: null }; C.inspector.render(true); };
      row.querySelector('.icon-btn').onclick = () => { C.begin(); C.kf.clear(c, path); commit('Remove animation'); reRender(); };
      lanes.appendChild(row);
      const ph = row.querySelector('.kl-ph');
      refreshers.push(() => { ph.style.left = C.clamp(local() / c.duration, 0, 1) * 100 + '%'; });
    }
    ps.appendChild(lanes);

    // ---- value graph with curve handles
    let drawGraph = () => {};
    if (ED.sel && c.kf[ED.sel.path]) {
      const path = ED.sel.path, arr = c.kf[path];
      const k = ED.sel.t != null ? arr.find((q) => Math.abs(q.t - ED.sel.t) < 1e-6) : null;
      const gs = section(body, 'Graph · ' + KT.propName(c, path));
      const GW = 560, GH = 260, GM = 16;
      const cv = C.h(`<canvas class="kf-graph" width="${GW}" height="${GH}"></canvas>`); gs.appendChild(cv);
      const gx = cv.getContext('2d');
      const evalAt = (t) => C.kf.value({ kf: { p: arr } }, 'p', t);
      const range = () => {
        let lo = Infinity, hi = -Infinity;
        for (const q of arr) { lo = Math.min(lo, q.v); hi = Math.max(hi, q.v); }
        for (let i = 0; i <= 120; i++) { const v = evalAt((i / 120) * c.duration); lo = Math.min(lo, v); hi = Math.max(hi, v); }
        if (hi - lo < 1e-6) { lo -= 1; hi += 1; }
        const m = (hi - lo) * 0.18; return [lo - m, hi + m];
      };
      let rg = range();
      const toX = (t) => GM + (t / c.duration) * (GW - 2 * GM), toY = (v) => GM + (1 - (v - rg[0]) / (rg[1] - rg[0])) * (GH - 2 * GM);
      const fromX = (x) => ((x - GM) / (GW - 2 * GM)) * c.duration, fromY = (y) => rg[0] + (1 - (y - GM) / (GH - 2 * GM)) * (rg[1] - rg[0]);
      // handles for the curves next to the selected keyframe: [segment start key, segment end key, handle 0|1]
      const handles = () => {
        if (!k) return [];
        const i = arr.indexOf(k), out = [];
        for (const [a, b] of [[arr[i - 1], k], [k, arr[i + 1]]]) {
          if (!a || !b || Math.abs(b.v - a.v) < 1e-9 || b.t - a.t < 1e-6) continue;
          const bz = C.kf.toBezier(a.e); if (!bz) continue;
          for (const h of [0, 1]) out.push({ a, b, h, x: toX(a.t + bz[h * 2] * (b.t - a.t)), y: toY(a.v + bz[h * 2 + 1] * (b.v - a.v)), ax: toX(h ? b.t : a.t), ay: toY(h ? b.v : a.v) });
        }
        return out;
      };
      const acc = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#19d3c5';
      drawGraph = () => {
        gx.clearRect(0, 0, GW, GH); gx.fillStyle = '#0b0c10'; gx.fillRect(0, 0, GW, GH);
        gx.strokeStyle = 'rgba(255,255,255,.06)'; gx.lineWidth = 1; for (let i = 0; i <= 4; i++) { const y = GM + (i * (GH - 2 * GM)) / 4; gx.beginPath(); gx.moveTo(GM, y); gx.lineTo(GW - GM, y); gx.stroke(); }
        // shade the segment that the selected key's curve controls
        if (k) { const nx = arr[arr.indexOf(k) + 1]; if (nx) { gx.fillStyle = 'rgba(255,255,255,.045)'; gx.fillRect(toX(k.t), 0, toX(nx.t) - toX(k.t), GH); } }
        gx.strokeStyle = acc; gx.lineWidth = 2.5; gx.beginPath();
        for (let i = 0; i <= 280; i++) { const t = (i / 280) * c.duration; const x = toX(t), y = toY(evalAt(t)); i ? gx.lineTo(x, y) : gx.moveTo(x, y); }
        gx.stroke();
        for (const hd of handles()) {
          gx.strokeStyle = 'rgba(255,255,255,.55)'; gx.lineWidth = 1.5; gx.beginPath(); gx.moveTo(hd.ax, hd.ay); gx.lineTo(hd.x, hd.y); gx.stroke();
          gx.fillStyle = '#fff'; gx.strokeStyle = '#000'; gx.lineWidth = 2; gx.beginPath(); gx.arc(hd.x, hd.y, 5.5, 0, Math.PI * 2); gx.fill(); gx.stroke();
        }
        for (const q of arr) {
          const x = toX(q.t), y = toY(q.v), kind = C.kf.easeKind(q.e);
          gx.save(); gx.translate(x, y); if (kind !== 'hold') gx.rotate(Math.PI / 4);
          gx.fillStyle = k === q ? '#fff' : kind === 'playful' ? '#ff8bd1' : kind === 'smooth' ? '#7fe3ff' : '#ffe066'; gx.strokeStyle = '#000'; gx.lineWidth = 2;
          if (kind === 'smooth') { gx.beginPath(); gx.arc(0, 0, 6.5, 0, Math.PI * 2); gx.fill(); gx.stroke(); } else { gx.fillRect(-6, -6, 12, 12); gx.strokeRect(-6, -6, 12, 12); }
          gx.restore();
        }
        const px = toX(C.clamp(local(), 0, c.duration)); gx.strokeStyle = '#fff'; gx.lineWidth = 1; gx.beginPath(); gx.moveTo(px, 8); gx.lineTo(px, GH - 8); gx.stroke();
        gx.fillStyle = '#8b8f9e'; gx.font = '11px Consolas, monospace'; gx.fillText(fmt(rg[1]), 20, 14); gx.fillText(fmt(rg[0]), 20, GH - 4);
      };
      const fmt = (v) => (Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(2));
      drawGraph(); refreshers.push(drawGraph);
      const pos = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * (GW / r.width), (e.clientY - r.top) * (GH / r.height)]; };
      cv.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        const [mx, my] = pos(e);
        // a curve handle?
        const hd = handles().find((q) => Math.hypot(q.x - mx, q.y - my) < 10);
        if (hd) {
          e.preventDefault(); C.begin(); const lock = rg.slice();
          const bz = C.kf.toBezier(hd.a.e);
          const mv = (m) => {
            const [x, y] = pos(m); rg = lock;
            const dt = hd.b.t - hd.a.t, dv = hd.b.v - hd.a.v;
            bz[hd.h * 2] = C.clamp((fromX(x) - hd.a.t) / dt, 0, 1);
            bz[hd.h * 2 + 1] = C.clamp((fromY(y) - hd.a.v) / dv, -1.5, 2.5);
            hd.a.e = C.kf.cb(bz); drawGraph(); C.engine.requestDraw();
            const btn = gs.querySelector('.kf-curvebtn'); if (btn && hd.a === k) btn.innerHTML = `${CE.thumb(k.e, 34, 22)}<span>${C.esc(C.kf.easeLabel(k.e))}</span>`;
          };
          const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); commit('Bend keyframe curve'); rg = range(); C.inspector.render(true); };
          addEventListener('pointermove', mv); addEventListener('pointerup', up);
          return;
        }
        const hit = arr.find((q) => Math.hypot(toX(q.t) - mx, toY(q.v) - my) < 12);
        if (!hit) { C.engine.seek(c.start + C.clamp(fromX(mx) / c.duration, 0, 1) * c.duration); return; }
        e.preventDefault(); ED.sel.t = hit.t; C.engine.seek(c.start + hit.t);
        C.begin(); const lock = rg.slice();
        const mv = (m) => {
          const [x2, y2] = pos(m); rg = lock;
          hit.t = C.clamp(Math.round(fromX(x2) * C.fps()) / C.fps(), 0, c.duration);
          hit.v = fromY(y2);
          if (m.shiftKey) hit.v = Math.round(hit.v * 100) / 100;
          if (path === 't.opacity') hit.v = C.clamp(hit.v, 0, 1);
          ED.sel.t = hit.t; drawGraph(); C.engine.requestDraw();
        };
        const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); arr.sort((a, b) => a.t - b.t); commit('Edit keyframe'); rg = range(); reRender(); };
        addEventListener('pointermove', mv); addEventListener('pointerup', up);
      });
      cv.addEventListener('dblclick', (e) => {
        const [mx, my] = pos(e);
        const hit = arr.find((q) => Math.hypot(toX(q.t) - mx, toY(q.v) - my) < 12);
        if (hit) return editCurve(path, hit);
        const t = C.clamp(Math.round(fromX(mx) * C.fps()) / C.fps(), 0, c.duration);
        if (arr.some((q) => Math.abs(q.t - t) < 0.5 / C.fps())) return;
        const prev = [...arr].reverse().find((q) => q.t < t);
        C.begin(); arr.push({ t, v: evalAt(t), e: prev ? prev.e : 'linear' }); arr.sort((a, b) => a.t - b.t); commit('Add keyframe');
        ED.sel.t = t; reRender();
      });
      cv.addEventListener('contextmenu', (e) => {
        const [mx, my] = pos(e);
        const hit = arr.find((q) => Math.hypot(toX(q.t) - mx, toY(q.v) - my) < 12);
        if (hit) { ED.sel.t = hit.t; keyMenu(e, path, hit); } else e.preventDefault();
      });
      if (k) {
        const next = arr[arr.indexOf(k) + 1];
        const row = C.h(`<div class="kf-selrow"><span class="hint">Keyframe at ${C.fmtTC(c.start + k.t, C.fps())}</span><input class="num" style="width:84px" value="${fmt(k.v)}"><button class="btn kf-curvebtn" data-tip="${next ? 'How the value moves to the next keyframe' : 'Last keyframe — its curve is used if you add a keyframe after it'}">${CE.thumb(k.e, 34, 22)}<span>${C.esc(C.kf.easeLabel(k.e))}</span></button><button class="icon-btn" data-tip="Delete keyframe">${C.icon('trash')}</button></div>`);
        row.querySelector('input').onchange = (e) => { const v = parseFloat(e.target.value); if (!isNaN(v)) { C.begin(); k.v = v; commit('Keyframe value'); C.inspector.render(true); } };
        row.querySelector('input').onkeydown = (e) => e.stopPropagation();
        row.querySelector('.kf-curvebtn').onclick = () => editCurve(path, k);
        row.querySelector('.icon-btn').onclick = () => { C.begin(); arr.splice(arr.indexOf(k), 1); if (!arr.length) { const v = k.v; delete c.kf[path]; C.kf.set(c, path, v); } commit('Delete keyframe'); ED.sel.t = null; reRender(); };
        gs.appendChild(row);
        const quick = C.h('<div class="kf-quick"></div>');
        const qlist = [...CE.QUICK.map((e) => [e, C.kf.easeLabel(e)]), ...C.kf.myCurves.slice(0, 8).map((x) => [x.e, x.name])];
        for (const [e, label] of qlist) {
          const b = C.h(`<button class="kf-qc ${k.e === e ? 'on' : ''}" data-tip="${C.esc(label)}">${CE.thumb(e, 30, 20)}</button>`);
          b.onclick = () => { C.begin(); k.e = e; commit('Keyframe curve'); C.inspector.render(true); };
          quick.appendChild(b);
        }
        const more = C.h(`<button class="kf-qc more" data-tip="All curves & your own">${C.icon('curve')}</button>`); more.onclick = () => editCurve(path, k); quick.appendChild(more);
        gs.appendChild(quick);
        if (!next) gs.appendChild(C.h('<p class="hint" style="margin-top:6px">This is the last keyframe, so its curve has nothing to lead into. Pick the keyframe before it to shape that move.</p>'));
      } else gs.appendChild(C.h('<p class="hint">Click a keyframe to change its value and curve. Drag keyframes to move them; drag the white handles to bend the curve. Double-click the line to add a keyframe.</p>'));
    }

    // ---- tools
    const as = section(body, 'Tools');
    const grid2 = C.h('<div class="kf-tools"></div>');
    const btn = (label, icon, fn) => { const b = C.h(`<button class="btn">${C.icon(icon)}<span>${label}</span></button>`); b.onclick = fn; grid2.appendChild(b); };
    btn('Key transform here', 'diamond', () => {
      if (C.UI.playhead < c.start || C.UI.playhead > C.clipEnd(c)) return C.toast('Move the playhead over this clip', 'info');
      C.begin(); for (const p of ['t.x', 't.y', 't.scale', 't.rotation', 't.opacity']) { if (!C.kf.at(c, p, local())) C.kf.toggle(c, p, local()); } commit('Keyframe transform'); reRender();
    });
    btn('One curve for all', 'curve', async () => {
      if (!C.kf.any(c)) return C.toast('No keyframes yet', 'info');
      const all = []; for (const p in c.kf) all.push(...c.kf[p].slice(0, -1));
      if (!all.length) return C.toast('Add a second keyframe first', 'info');
      await CE.editKeys(c, 'One curve for every keyframe', { clip: { label: 'Every keyframe on this clip', keys: all } }, 'clip', () => { const ts2 = C.kf.times(c); return [c.start + ts2[0], c.start + ts2[ts2.length - 1]]; });
      reRender();
    });
    btn('Play backwards', 'swap', () => { C.begin(); if (!C.kf.reverse(c)) { C._txn = null; return C.toast('Add at least two keyframes first', 'info'); } commit('Reverse animation'); reRender(); C.toast('Animation reversed — curves were mirrored too', 'ok', 1600); });
    btn('Copy keyframes', 'copy', () => { if (!C.kf.any(c)) return C.toast('No keyframes to copy', 'info'); const t0 = C.kf.times(c)[0]; ED.clip = {}; for (const p in c.kf) ED.clip[p] = c.kf[p].map((q) => Object.assign({}, q, { t: q.t - t0 })); C.toast('Keyframes copied'); });
    btn('Paste at playhead', 'import', () => {
      if (!ED.clip) return C.toast('Copy keyframes from a clip first', 'info');
      const t0 = C.clamp(local(), 0, c.duration); C.begin(); c.kf = c.kf || {};
      for (const p in ED.clip) { if (p.startsWith('e.') && !(c.effects || []).some((e) => e.id === p.split('.')[1])) continue; const add = ED.clip[p].map((q) => Object.assign({}, q, { t: Math.min(c.duration, q.t + t0) })); const keep = (c.kf[p] || []).filter((q) => !add.some((a) => Math.abs(a.t - q.t) < 1e-6)); c.kf[p] = [...keep, ...add].sort((a, b) => a.t - b.t); }
      commit('Paste keyframes'); reRender();
    });
    btn('Save as preset', 'save', () => KT.saveFromClip(c));
    btn('Import presets', 'import', async () => { await KT.import(); C.inspector.render(true); });
    btn('Export my presets', 'export', () => KT.export());
    as.appendChild(grid2);
  };
})(window.C);
