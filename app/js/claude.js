/* Cutroom — Claude helps edit.
   Claude Desktop / Claude Code (or any MCP app) talks to Cutroom through a connector that only works on this computer.
   This file carries out what Claude asks: every change is one undo step called "Claude: …", the person sees it happen,
   and they choose how much Claude may do: look only, ask first, or edit. */
(function (C) {
  const N = window.native;
  const CL = (C.claude = { state: null, activity: [], working: null, clients: new Map() });
  const esc = (s) => C.esc(s);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const r3 = (n) => (typeof n === 'number' && isFinite(n) ? Math.round(n * 1000) / 1000 : n);
  const r2 = (n) => Math.round(n * 100) / 100;
  const secs = (t) => `${(+t).toFixed(t < 10 ? 2 : 1)}s`;
  const norm = (s) => String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]/g, '');
  const O = () => C.ops;

  // ---------- results ----------
  class Refuse extends Error {}
  const fail = (msg) => { throw new Refuse(msg); };
  const text = (t) => ({ content: [{ type: 'text', text: t }] });
  const json = (o, lead = '') => text((lead ? lead + '\n' : '') + JSON.stringify(o));

  // ---------- finding things ----------
  const clipOf = (id) => {
    const c = id && C.project.clips[id];
    if (!c) fail(`No clip with id "${id}". Call get_project to see the clip ids.`);
    return c;
  };
  const numArg = (v, name, { min = -Infinity, max = Infinity, def } = {}) => {
    if (v === undefined || v === null || v === '') { if (def === undefined) fail(`${name} is required`); return def; }
    const n = typeof v === 'string' ? parseFloat(v) : v;
    if (typeof n !== 'number' || !isFinite(n)) fail(`${name} must be a number`);
    return C.clamp(n, min, max);
  };
  const pick = (list, q, what, idOf, nameOf) => {
    const n = norm(q);
    const hit = list.find((x) => norm(idOf(x)) === n) || list.find((x) => norm(nameOf(x)) === n) || (n.length >= 3 && list.find((x) => norm(nameOf(x)).startsWith(n))) || (n.length >= 3 && list.find((x) => norm(nameOf(x)).includes(n)));
    if (!hit) fail(`Unknown ${what} "${q}". Some that exist: ${list.slice(0, 40).map((x) => idOf(x)).join(', ')}. (list_options shows them all)`);
    return hit;
  };
  const curveId = (q) => {
    if (q === undefined || q === null || q === '') return 'linear';
    if (C.kf.isCurve(q)) return q;
    const n = norm(q);
    const e = C.kf.EASES.find(([id, label]) => norm(id) === n || norm(label) === n);
    if (e) return e[0];
    const s = (C.kf.STYLES || []).find(([label]) => norm(label) === n); if (s) return s[1];
    const mine = (C.kf.myCurves || []).find((x) => norm(x.name) === n); if (mine) return mine.e;
    fail(`Unknown curve "${q}". Use one of: ${C.kf.EASES.map((x) => x[0]).join(', ')} — or a custom "cb:x1,y1,x2,y2".`);
  };
  const animId = (q, list, what) => {
    if (q === undefined || q === null || q === '' || norm(q) === 'none') return 'none';
    return pick(list.map(([id, label]) => ({ id, label })), q, what, (x) => x.id, (x) => x.label).id;
  };
  const PROP = { x: 't.x', y: 't.y', scale: 't.scale', rotation: 't.rotation', opacity: 't.opacity', volume: 'volume', blur: 'fx.blur', text_size: 'text.size' };
  const PROP_NAME = Object.fromEntries(Object.entries(PROP).map(([k, v]) => [v, k]));
  const trackName = (id) => { const t = C.project.tracks[id]; return t ? t.name : '?'; };
  const linkedOf = (c) => (c.group ? C.allClips().filter((x) => x.group === c.group && x.id !== c.id).map((x) => x.id) : []);
  const isAV = (c) => c.kind === 'video' || c.kind === 'audio';
  const hasSound = (c) => c && (c.kind === 'audio' || (c.kind === 'video' && C.hasAudio(c)));

  // ---------- describing the project ----------
  function clipBrief(c) {
    const o = { id: c.id, kind: c.kind, name: c.kind === 'text' ? undefined : c.name, start: r3(c.start), end: r3(C.clipEnd(c)) };
    if (c.kind === 'text') o.text = String(c.text.content).slice(0, 120);
    if (c.mediaId) o.media_id = c.mediaId;
    if (isAV(c)) { o.source_in = r3(c.in); if (c.speed !== 1) o.speed = r3(c.speed); }
    if (hasSound(c) && c.volume !== 1) o.volume = r3(c.volume);
    if (c.muted) o.muted = true;
    if (c.kind === 'video' && c.audioDetached) o.sound_on_linked_clip = true;
    const l = linkedOf(c); if (l.length) o.linked = l;
    if (c.t && c.t.opacity !== 1 && c.kind !== 'audio') o.opacity = r3(c.t.opacity);
    if (c.effects && c.effects.length) o.effects = c.effects.map((e) => e.type);
    if (c.filterName) o.filter = c.filterName;
    if (c.transition) o.transition = c.transition.type;
    if (c.anim && c.anim.in && c.anim.in !== 'none') o.animation_in = c.anim.in;
    if (c.anim && c.anim.out && c.anim.out !== 'none') o.animation_out = c.anim.out;
    const k = Object.keys(c.kf || {}).filter((p) => c.kf[p] && c.kf[p].length); if (k.length) o.keyframed = k.map((p) => PROP_NAME[p] || p);
    if (c.fadeIn) o.fade_in = r3(c.fadeIn); if (c.fadeOut) o.fade_out = r3(c.fadeOut);
    if (c.caption) o.caption = true;
    if (c.freeze) o.freeze_frame = true;
    if (c.kind === 'color') o.color = c.color;
    return o;
  }
  function projectInfo() {
    const p = C.project, s = p.settings;
    const used = {}; for (const c of C.allClips()) if (c.mediaId) used[c.mediaId] = (used[c.mediaId] || 0) + 1;
    let n = 0; const LIMIT = 600;
    const tracks = C.tracks().map((t) => {
      const clips = C.clipsOn(t.id).filter(() => ++n <= LIMIT).map(clipBrief);
      const o = { id: t.id, type: t.type, name: t.name, clips };
      if (t.muted) o.muted = true; if (t.hidden) o.hidden = true; if (t.locked) o.locked = true;
      return o;
    });
    const media = Object.values(p.media).map((m) => {
      const r = C.MR[m.id] || {};
      const o = { id: m.id, name: m.name, kind: m.kind, status: r.status || 'loading', path: C.mediaPath(m) };
      if (m.duration) o.duration = r3(m.duration); if (m.width) o.size = `${m.width}x${m.height}`;
      if (m.kind === 'video') o.has_sound = !!m.hasAudio;
      o.clips_on_timeline = used[m.id] || 0;
      return o;
    });
    const out = {
      name: p.name, file: C.UI.filePath || null, unsaved_changes: !!C.UI.dirty,
      canvas: { width: s.width, height: s.height, aspect: s.aspect, fps: s.fps, background: s.bg },
      length: r3(C.duration()), playhead: r3(C.UI.playhead), selected: [...C.selection],
      tracks_top_to_bottom: tracks, media,
      markers: Object.values(p.markers || {}).sort((a, b) => a.t - b.t).map((m) => ({ id: m.id, time: r3(m.t), label: m.label })),
      claude_can: CL.state ? CL.state.mode : 'edit',
    };
    if (n > LIMIT) out.note = `Only the first ${LIMIT} of ${n} clips are listed.`;
    if (p.range) out.in_out = [r3(p.range.in), r3(p.range.out)];
    return out;
  }
  function clipDetail(c) {
    const o = clipBrief(c);
    Object.assign(o, { name: c.name, track_id: c.trackId, track: trackName(c.trackId), duration: r3(c.duration), volume: hasSound(c) ? r3(c.volume) : undefined, speed: isAV(c) ? r3(c.speed) : undefined });
    if (c.kind !== 'audio') {
      Object.assign(o, { x: r3(c.t.x), y: r3(c.t.y), scale: r3(c.t.scale), rotation: r3(c.t.rotation), opacity: r3(c.t.opacity), fit: c.t.fit });
      if (c.t.flipH) o.flip_h = true; if (c.t.flipV) o.flip_v = true;
    }
    o.fade_in = r3(c.fadeIn || 0); o.fade_out = r3(c.fadeOut || 0);
    if (c.anim) o.animation = { in: c.anim.in, out: c.anim.out, length: r3(c.anim.dur) };
    if (c.transition) o.transition = { type: c.transition.type, duration: r3(c.transition.duration) };
    if (c.effects && c.effects.length) o.effects = c.effects.map((e) => { const d = C.fx.def(e.type); return { id: e.id, type: e.type, name: d ? d.name : e.type, on: e.on !== false, settings: e.p }; });
    const kf = {}; for (const p in c.kf || {}) if (c.kf[p] && c.kf[p].length) kf[PROP_NAME[p] || p] = c.kf[p].map((k) => ({ time: r3(k.t), value: r3(k.v), curve: k.e || 'linear' }));
    if (Object.keys(kf).length) o.keyframes = kf;
    if (c.kind === 'text') {
      const t = c.text;
      o.text_style = { text: t.content, font: t.font, size: t.size, color: t.color, bold: !!t.bold, italic: !!t.italic, align: t.align, outline_color: t.strokeColor, outline_width: t.strokeWidth, background_color: t.bg, background_opacity: t.bgOpacity, uppercase: !!t.uppercase, line_height: t.lineHeight, letter_spacing: t.letterSpacing };
    }
    const m = C.mediaOf(c);
    if (m) o.media = { id: m.id, name: m.name, path: C.mediaPath(m), duration: r3(m.duration) };
    if (c.label) o.label_color = c.label;
    return o;
  }

  // ---------- doing things safely ----------
  let chain = Promise.resolve();
  const serial = (fn) => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };
  async function settle() {
    if (C.UI.exporting) fail('Cutroom is exporting a video right now. Try again when the export has finished.');
    const t0 = Date.now();
    while ((C._txn || C.UI.dragging) && Date.now() - t0 < 8000) await sleep(120);
    if (C._txn || C.UI.dragging) fail('The person is in the middle of a change in Cutroom (dragging something). Try again in a moment.');
  }
  // run fn as Claude's undo step(s); every step made while it runs gets the "Claude: " label
  async function edit(label, fn, touched) {
    await settle();
    if (C.home && C.home.visible && C.home.visible()) C.home.hide();
    const last = C.history.undo[C.history.undo.length - 1];
    let r;
    try { r = await fn(); } finally {
      for (let i = C.history.undo.length - 1; i >= 0 && C.history.undo[i] !== last; i--) { const e = C.history.undo[i]; if (!/^Claude: /.test(e.label)) e.label = 'Claude: ' + (e.label === 'Edit' ? label : e.label); }
    }
    const ids = typeof touched === 'function' ? touched(r) : touched;
    if (ids && ids.length) CL.touch(ids);
    return r;
  }
  const act = (label, fn, touched) => edit(label, () => C.act('Claude: ' + label, fn), touched);

  // ---------- the tools ----------
  const H = {};
  H.get_project = () => json(projectInfo());
  H.get_clip = (a) => json(clipDetail(clipOf(a.clip_id)));

  H.look_at_frame = async (a) => {
    if (C.UI.exporting) fail('Cutroom is exporting right now — try again when it has finished.');
    const s = C.project.settings;
    const t = numArg(a.time, 'time', { min: 0, def: C.UI.playhead });
    const long = Math.round(numArg(a.size ?? a.width, 'size', { min: 320, max: 1280, def: 768 }));
    const k = long / Math.max(s.width, s.height);
    const W = Math.max(2, Math.round(s.width * k)), Ht = Math.max(2, Math.round(s.height * k));
    if (C.UI.playing) C.engine.pause();
    const cv = document.createElement('canvas'); cv.width = W; cv.height = Ht;
    C.UI.exporting = true;
    try { await C.engine.renderExact(t, cv.getContext('2d'), W, Ht); } finally { C.UI.exporting = false; C.engine.seek(C.UI.playhead); }
    const data = cv.toDataURL('image/jpeg', 0.84).split(',')[1];
    const vis = C.allClips().filter((c) => c.kind !== 'audio' && t >= c.start && t < C.clipEnd(c) && !(C.project.tracks[c.trackId] || {}).hidden)
      .map((c) => `${c.id} (${c.kind}${c.kind === 'text' ? ' "' + String(c.text.content).slice(0, 40) + '"' : ' ' + c.name})`);
    return { content: [{ type: 'image', data, mimeType: 'image/jpeg' }, { type: 'text', text: `Frame at ${r3(t)}s of ${r3(C.duration())}s (canvas ${s.width}x${s.height}, shown at ${W}x${Ht}). Visible clips: ${vis.join(', ') || 'none — empty frame'}.` }] };
  };

  const txJobs = new Map();
  H.get_transcript = async (a) => {
    const c0 = clipOf(a.clip_id);
    if (!hasSound(c0) && !linkedOf(c0).some((id) => hasSound(C.getClip(id)))) fail('That clip has no sound to listen to.');
    const c = C.smart.listenClips([c0])[0] || c0;
    const lang = String(a.language || (() => { try { return JSON.parse(localStorage.getItem('cutroom.captions') || '{}').lang; } catch (_) { return null; } })() || 'en').toLowerCase();
    const model = (() => { try { return JSON.parse(localStorage.getItem('cutroom.captions') || '{}').model; } catch (_) { return null; } })() || 'base';
    const key = [c.id, lang, c.in, c.duration, c.start].join('|');
    let job = txJobs.get(key);
    if (!job || job.error) {
      job = { progress: 'starting', at: Date.now() };
      job.promise = C.smart.transcribe(c, { lang, model }, (msg) => { job.progress = msg; if (job.active) CL.setWorking(`“${c.name}”: ${msg}`); })
        .then((w) => { job.words = w; }, (e) => { job.error = e.message || String(e); });
      txJobs.set(key, job);
    }
    job.active = true;
    const done = await Promise.race([job.promise.then(() => true), sleep(40000).then(() => false)]).finally(() => { job.active = false; });
    if (!done) return text(`Still working on it (${job.progress}). Cutroom keeps listening in the background — call get_transcript again in about 30 seconds.`);
    txJobs.delete(key);
    if (job.error) fail('Could not get the words: ' + job.error);
    const words = job.words || [];
    if (!words.length) return text(`No speech found in "${c.name}" (${c.id}).`);
    const lines = []; let cur = [];
    const flush = () => { if (!cur.length) return; lines.push(`[${r2(cur[0].s)}–${r2(cur[cur.length - 1].e)}] ` + cur.map((w) => `${w.w}@${r2(w.s)}`).join(' ')); cur = []; };
    words.forEach((w, i) => {
      if (cur.length && (w.s - cur[cur.length - 1].e > 0.7 || cur.length >= 14)) flush();
      cur.push(w);
      if (/[.?!…]$/.test(w.w) || i === words.length - 1) flush();
    });
    return text(`Transcript of "${c.name}" (clip ${c.id}${c.id !== c0.id ? ', the sound of ' + c0.id : ''}), ${words.length} words, timeline seconds. Each word is written word@start; it lasts until the next word starts (or the end time of its line).\n` + lines.join('\n'));
  };

  H.find_pauses = async (a) => {
    let base = (a.clip_ids && a.clip_ids.length ? a.clip_ids.map(clipOf) : C.selectedClips()).filter((c) => hasSound(c) || linkedOf(c).some((id) => hasSound(C.getClip(id))));
    if (!base.length) base = C.allClips().filter((c) => hasSound(c) && !(C.project.tracks[c.trackId] || {}).muted && !c.muted);
    const listen = C.smart.listenClips(base);
    if (!listen.length) fail('There are no clips with sound to listen to.');
    const LEVEL = { quiet: -42, normal: -34, noisy: -26 };
    const lv = LEVEL[a.room] || LEVEL.normal;
    const min = numArg(a.min_pause, 'min_pause', { min: 0.1, max: 10, def: 0.5 }), keep = numArg(a.keep, 'keep', { min: 0, max: 1, def: 0.12 });
    CL.setWorking('Listening for pauses…');
    const analyses = (await Promise.all(listen.map((c) => C.smart.speech(c, lv)))).filter((x) => x && x.span);
    const cuts = C.smart.pauseCuts(analyses, min, keep).map(([x, y]) => [r3(x), r3(y)]);
    const total = cuts.reduce((s, [x, y]) => s + (y - x), 0);
    return json({ pauses: cuts, count: cuts.length, total_seconds: r3(total), clip_ids: listen.map((c) => c.id) },
      cuts.length ? `Found ${cuts.length} pauses (${r2(total)} s in all). To remove them, call cut_ranges with these ranges and clip_ids.` : 'No pauses that long.');
  };

  H.list_options = (a) => {
    switch (a.kind) {
      case 'animation_presets': return json(C.kfTemplates.all().map((t) => ({ id: t.id, name: t.name, group: t.group, where: C.kfTemplates.place(t), seconds: t.dur, animates: Object.keys(t.keys).map((p) => PROP_NAME[p] || p) })));
      case 'curves': return json({ curves: C.kf.EASES.map(([id, label, group]) => ({ id, label, group })), styles: (C.kf.STYLES || []).map(([label, e]) => ({ name: label, curve: e })), mine: (C.kf.myCurves || []).map((x) => ({ name: x.name, curve: x.e })), custom: 'Any "cb:x1,y1,x2,y2" cubic bezier (y may overshoot, e.g. cb:0.3,1.4,0.6,1).' });
      case 'clip_animations': return json({ in: C.ANIMS_IN.map(([id, label]) => ({ id, label })), out: C.ANIMS_OUT.map(([id, label]) => ({ id, label })) });
      case 'text_styles': return json(C.TEXT_PRESETS.map((p) => ({ name: p.name, size: p.text && p.text.size, font: p.text && p.text.font, y: p.t && p.t.y })));
      case 'filters': return json(C.FILTERS.map((f) => ({ id: f.id, name: f.name })));
      case 'effects': return json(C.fx.DEFS.filter((d) => !d.hidden).map((d) => ({ id: d.id, name: d.name, category: d.cat, settings: d.params.filter((p) => p.type === 'range' || p.type === 'color' || p.type === 'bool' || p.type === undefined).map((p) => (p.type === 'range' ? { key: p.key, label: p.label, min: p.min, max: p.max, default: p.def } : { key: p.key, label: p.label, default: p.def })) })));
      case 'transitions': return json(C.TRANSITIONS.map((t) => ({ id: t.id, name: t.name })));
      case 'fonts': return json(C.FONTS);
      case 'speed_ramps': return json(C.speedRamp.PRESETS.map((p) => ({ id: p.id, name: p.name, what: p.tip, speeds: p.pts.map(([u, m]) => ({ at: r3(u), speed: m })) })));
      case 'edit_styles': return json(C.editStyles.STYLES.map((s) => ({ id: s.id, name: s.name, what: s.desc, speed_ramp: s.ramp || 'none', transition: s.tr })));
      default: fail('kind must be one of animation_presets, curves, clip_animations, text_styles, filters, effects, transitions, fonts, speed_ramps, edit_styles');
    }
  };

  // ----- edits -----
  H.import_media = async (a) => {
    const paths = (Array.isArray(a.paths) ? a.paths : [a.paths]).filter((p) => typeof p === 'string' && p.trim()).map((p) => p.trim());
    if (!paths.length) fail('Give at least one full file path.');
    const missing = []; for (const p of paths) if (!(await N.exists(p))) missing.push(p);
    if (missing.length) fail(`These files don't exist on this computer: ${missing.join(', ')}`);
    const bad = paths.filter((p) => !C.kindOfPath(p)); if (bad.length) fail(`Cutroom can't open these kinds of files: ${bad.join(', ')}`);
    const before = new Set(C.allClips().map((c) => c.id));
    const at = a.at == null ? undefined : numArg(a.at, 'at', { min: 0 });
    await edit('Import media', () => C.importPaths(paths, { addToTimeline: !!a.add_to_timeline, at }), () => C.allClips().filter((c) => !before.has(c.id)).map((c) => c.id));
    const media = paths.map((p) => Object.values(C.project.media).find((m) => C.mediaPath(m) === p)).filter(Boolean)
      .map((m) => ({ id: m.id, name: m.name, kind: m.kind, status: (C.MR[m.id] || {}).status, duration: r3(m.duration), path: C.mediaPath(m) }));
    const added = C.allClips().filter((c) => !before.has(c.id)).map(clipBrief);
    return json({ media, clips_added: added }, `Imported ${media.length} file${media.length === 1 ? '' : 's'}${added.length ? ` and added ${added.length} clip${added.length === 1 ? '' : 's'} to the timeline` : ''}.`);
  };

  H.add_to_timeline = async (a) => {
    const m = C.project.media[a.media_id]; if (!m) fail(`No media with id "${a.media_id}". get_project lists the media.`);
    const t0 = Date.now(); while ((C.MR[m.id] || {}).status !== 'ready' && (C.MR[m.id] || {}).status !== 'error' && Date.now() - t0 < 25000) await sleep(200);
    if ((C.MR[m.id] || {}).status !== 'ready') fail(`"${m.name}" isn't ready to use (${(C.MR[m.id] || {}).status || 'still loading'}).`);
    const start = numArg(a.start, 'start', { min: 0, def: C.UI.playhead });
    if (a.track_id && !C.project.tracks[a.track_id]) fail(`No track with id "${a.track_id}".`);
    const before = new Set(C.allClips().map((c) => c.id));
    const c = await act(`Add “${m.name}”`, () => C.addMediaClip(m.id, C.snapTime(start), a.track_id || null), () => C.allClips().filter((x) => !before.has(x.id)).map((x) => x.id));
    if (!c) fail('Could not place that media on the timeline.');
    const added = C.allClips().filter((x) => !before.has(x.id)).map(clipBrief);
    return json({ clips_added: added }, `Added "${m.name}" at ${secs(c.start)} on ${trackName(c.trackId)}.`);
  };

  function setTextStyle(c, s) {
    const t = c.text, ign = [];
    const map = { text: 'content', font: 'font', size: 'size', color: 'color', bold: 'bold', italic: 'italic', align: 'align', outline_color: 'strokeColor', outline_width: 'strokeWidth', background_color: 'bg', background_opacity: 'bgOpacity', uppercase: 'uppercase', line_height: 'lineHeight', letter_spacing: 'letterSpacing' };
    for (const k in s) {
      if (!(k in map)) { ign.push(k); continue; }
      let v = s[k]; const key = map[k];
      if (['bold', 'italic', 'uppercase'].includes(key)) v = !!v;
      else if (key === 'size') v = numArg(v, k, { min: 6, max: 1200 });
      else if (key === 'strokeWidth') v = numArg(v, k, { min: 0, max: 60 });
      else if (key === 'bgOpacity') v = numArg(v, k, { min: 0, max: 1 });
      else if (key === 'lineHeight') v = numArg(v, k, { min: 0.5, max: 4 });
      else if (key === 'letterSpacing') v = numArg(v, k, { min: -50, max: 200 });
      else if (key === 'align') { v = String(v).toLowerCase(); if (!['left', 'center', 'right'].includes(v)) v = v === 'centre' || v === 'middle' ? 'center' : 'center'; }
      else if (key === 'content') v = String(v).replace(/\\n/g, '\n');
      else v = String(v);
      t[key] = v;
    }
    return ign;
  }

  H.add_text = async (a) => {
    if (a.text == null || String(a.text) === '') fail('text is required');
    const preset = a.style ? pick(C.TEXT_PRESETS, a.style, 'text style', (p) => p.name, (p) => p.name) : null;
    const start = numArg(a.start, 'start', { min: 0, def: C.UI.playhead });
    const dur = numArg(a.duration, 'duration', { min: 0.1, max: 3600, def: 4 });
    const ain = a.animation_in ? animId(a.animation_in, C.ANIMS_IN, 'entrance animation') : null;
    const aout = a.animation_out ? animId(a.animation_out, C.ANIMS_OUT, 'exit animation') : null;
    const c = await act('Add text', () => {
      const c = O().addText(preset, start);
      if (Math.abs(dur - c.duration) > 1e-6) {
        c.duration = C.snapTime(dur);
        if (C.overlaps(c.trackId, c.start, c.start + c.duration, new Set([c.id]))) { delete C.project.clips[c.id]; c.trackId = C.overlayTrack(c.start, c.start + c.duration); C.project.clips[c.id] = c; }
      }
      const style = { text: a.text }; for (const k of ['size', 'color', 'font']) if (a[k] != null) style[k] = a[k];
      setTextStyle(c, style);
      if (a.x != null) c.t.x = numArg(a.x, 'x', { min: -1, max: 2 });
      if (a.y != null) c.t.y = numArg(a.y, 'y', { min: -1, max: 2 });
      if (ain) c.anim.in = ain; if (aout) c.anim.out = aout;
      C.select([c.id]);
      return c;
    }, (c) => [c.id]);
    return json(clipBrief(c), `Added text "${String(a.text).slice(0, 60)}" at ${secs(c.start)} for ${secs(c.duration)} (clip ${c.id}).`);
  };

  H.update_clip = async (a) => {
    const c = clipOf(a.clip_id);
    const ch = a.changes && typeof a.changes === 'object' ? a.changes : fail('changes must be an object like {"volume": 0.5}');
    if (!Object.keys(ch).length) fail('changes is empty');
    if ((C.project.tracks[c.trackId] || {}).locked) fail(`Clip ${c.id} is on a locked track. Ask the person to unlock it first.`);
    const notes = [], ignored = [];
    await act(`Change ${c.kind === 'text' ? 'text' : '“' + c.name + '”'}`, () => {
      const linked = linkedOf(c).map(C.getClip).filter(Boolean);
      const twins = linked.filter((x) => Math.abs(x.start - c.start) < 1e-3 && Math.abs(x.duration - c.duration) < 1e-3 && Math.abs((x.speed || 1) - (c.speed || 1)) < 1e-6);
      const kfNote = (p) => { if (C.kf.has(c, p)) notes.push(`${PROP_NAME[p] || p} is animated with keyframes, so the keyframes decide it — use set_keyframes to change them.`); };
      const textKeys = {};
      for (const [k, v] of Object.entries(ch)) {
        switch (k) {
          case 'start': {
            const s = C.snapTime(numArg(v, k, { min: 0 })); const d = s - c.start;
            for (const x of [c, ...linked]) x.start = Math.max(0, C.snapTime(x.start + d));
            if (linked.length) notes.push(`Its linked clips (${linked.map((x) => x.id).join(', ')}) moved with it.`);
            break;
          }
          case 'duration': {
            const d = C.snapTime(numArg(v, k, { min: C.frame(), max: Math.max(C.frame(), C.maxDuration(c)) }));
            if (d < v - 1e-3) notes.push(`Duration capped at ${secs(d)} — the source file isn't longer.`);
            for (const x of [c, ...twins]) x.duration = d;
            break;
          }
          case 'track_id': {
            const t = C.project.tracks[v]; if (!t) fail(`No track with id "${v}".`);
            if (!C.trackAccepts(t, c.kind)) fail(`A ${c.kind} clip can't go on ${t.type} track "${t.name}".`);
            c.trackId = v; break;
          }
          case 'source_in': {
            if (!isAV(c)) { ignored.push(k); break; }
            const m = C.mediaOf(c); const max = m && m.duration ? Math.max(0, m.duration - 0.05) : Infinity;
            const nv = numArg(v, k, { min: 0, max }); for (const x of [c, ...twins]) x.in = nv; break;
          }
          case 'speed_ramp': {
            if (!isAV(c) || c.freeze) { ignored.push(k); break; }
            if (['none', 'off', 'remove', ''].includes(norm(v))) C.speedRamp.remove([c], { noUndo: true });
            else { const p = pick(C.speedRamp.PRESETS, v, 'speed ramp', (x) => x.id, (x) => x.name); C.speedRamp.apply([c], p, { noUndo: true }); notes.push(`Speed ramp "${p.name}": ${c.id} is now ${secs(c.duration)} long (same footage).`); }
            break;
          }
          case 'speed': {
            if (!isAV(c)) { ignored.push(k); break; }
            const sp = numArg(v, k, { min: 0.1, max: 16 });
            for (const x of [c, ...twins]) C.setClipSpeed(x, sp);
            break;
          }
          case 'volume': {
            const nv = numArg(v, k, { min: 0, max: 4 }); c.volume = nv; kfNote('volume');
            if (c.kind === 'video' && c.audioDetached) { const snd = linked.filter((x) => x.kind === 'audio'); snd.forEach((x) => { x.volume = nv; }); if (snd.length) notes.push(`This video's sound is on its linked audio clip (${snd.map((x) => x.id).join(', ')}), so that changed too.`); }
            break;
          }
          case 'muted': c.muted = !!v; break;
          case 'opacity': c.t.opacity = numArg(v, k, { min: 0, max: 1 }); kfNote('t.opacity'); break;
          case 'x': case 'y': c.t[k] = numArg(v, k, { min: -2, max: 3 }); kfNote('t.' + k); break;
          case 'scale': c.t.scale = numArg(v, k, { min: 0.01, max: 20 }); kfNote('t.scale'); break;
          case 'rotation': c.t.rotation = numArg(v, k, { min: -3600, max: 3600 }); kfNote('t.rotation'); break;
          case 'flip_h': c.t.flipH = !!v; break;
          case 'flip_v': c.t.flipV = !!v; break;
          case 'fit': if (['contain', 'cover', 'stretch'].includes(v)) c.t.fit = v; else ignored.push(k); break;
          case 'fade_in': c.fadeIn = numArg(v, k, { min: 0, max: c.duration }); for (const x of twins) x.fadeIn = c.fadeIn; break;
          case 'fade_out': c.fadeOut = numArg(v, k, { min: 0, max: c.duration }); for (const x of twins) x.fadeOut = c.fadeOut; break;
          case 'animation_in': c.anim.in = animId(v, C.ANIMS_IN, 'entrance animation'); break;
          case 'animation_out': c.anim.out = animId(v, C.ANIMS_OUT, 'exit animation'); break;
          case 'animation_length': c.anim.dur = numArg(v, k, { min: 0.05, max: 10 }); break;
          case 'name': c.name = String(v).slice(0, 200); break;
          case 'label_color': c.label = v ? String(v) : null; break;
          case 'color': if (c.kind === 'color') c.color = String(v); else if (c.kind === 'text') textKeys.color = v; else ignored.push(k); break;
          default:
            if (c.kind === 'text' && ['text', 'font', 'size', 'bold', 'italic', 'align', 'outline_color', 'outline_width', 'background_color', 'background_opacity', 'uppercase', 'line_height', 'letter_spacing'].includes(k)) textKeys[k] = v;
            else ignored.push(k);
        }
      }
      if (Object.keys(textKeys).length) { setTextStyle(c, textKeys); if ('size' in textKeys) kfNote('text.size'); }
      // a clip that now overlaps another on its track moves to a free track
      for (const x of [c, ...linked]) {
        if (C.overlaps(x.trackId, x.start, x.start + x.duration, new Set([x.id]))) { const old = x.trackId; x.trackId = C.findSpace(x.kind, x.start, x.duration, x.trackId, new Set([x.id])); if (x.trackId !== old) notes.push(`${x.id} moved to ${trackName(x.trackId)} so it doesn't overlap another clip.`); }
      }
    }, [c.id]);
    const after = clipDetail(c);
    return json(after, `Changed ${c.id}.` + (notes.length ? ' ' + notes.join(' ') : '') + (ignored.length ? ` Ignored (not a setting of this clip): ${ignored.join(', ')}.` : ''));
  };

  H.split_clip = async (a) => {
    const c = clipOf(a.clip_id); const t = C.snapTime(numArg(a.time, 'time', { min: 0 }));
    if (t <= c.start + C.frame() / 2 || t >= C.clipEnd(c) - C.frame() / 2) fail(`${secs(t)} isn't inside clip ${c.id} (${secs(c.start)}–${secs(C.clipEnd(c))}).`);
    const pieces = await act('Split', () => {
      const out = []; for (const id of C.expandGroups([c.id])) { const x = C.getClip(id); if (x && t > x.start && t < C.clipEnd(x)) { const b = O().split(x, t); if (b) out.push([x.id, b]); } }
      O().regroup(out.map((p) => p[1])); return out;
    }, (out) => out.flatMap(([a1, b]) => [a1, b.id]));
    const main = pieces.find(([id]) => id === c.id);
    return json({ new_parts: pieces.map(([from, b]) => ({ from, new_clip: b.id, start: r3(b.start), end: r3(C.clipEnd(b)) })) }, `Split at ${secs(t)}. The second part of ${c.id} is ${main ? main[1].id : '?'}.`);
  };

  H.delete_clips = async (a) => {
    const list = (a.clip_ids || []).map(clipOf); if (!list.length) fail('clip_ids is empty');
    const all = C.expandGroups(list.map((c) => c.id)).map(C.getClip).filter((c) => c && !(C.project.tracks[c.trackId] || {}).locked);
    const ripple = !!a.close_gaps;
    await act(ripple ? 'Delete and close gaps' : 'Delete', () => {
      for (const c of all) delete C.project.clips[c.id];
      if (ripple) {
        const by = {}; for (const c of all) (by[c.trackId] = by[c.trackId] || []).push(c);
        for (const tid in by) for (const r of by[tid].sort((x, y) => y.start - x.start)) for (const x of C.clipsOn(tid)) if (x.start >= C.clipEnd(r) - 1e-4) x.start = Math.max(0, x.start - r.duration);
      }
      C.cleanSelection();
    });
    const extra = all.filter((c) => !list.includes(c)).map((c) => c.id);
    return text(`Deleted ${all.length} clip${all.length === 1 ? '' : 's'}${extra.length ? ` (including linked ${extra.join(', ')})` : ''}${ripple ? ' and closed the gaps' : ''}. The person can undo it with Ctrl+Z.`);
  };

  H.cut_ranges = async (a) => {
    const ranges = (Array.isArray(a.ranges) ? a.ranges : []).map((r) => (Array.isArray(r) ? [parseFloat(r[0]), parseFloat(r[1])] : [NaN, NaN]));
    if (!ranges.length || ranges.some(([x, y]) => !isFinite(x) || !isFinite(y) || y <= x || x < 0)) fail('ranges must be a list of [start, end] pairs in seconds, with end after start.');
    let targets = a.clip_ids && a.clip_ids.length ? a.clip_ids.map(clipOf) : C.allClips().filter((c) => isAV(c) && !(C.project.tracks[c.trackId] || {}).locked && ranges.some(([x, y]) => x < C.clipEnd(c) && y > c.start));
    if (!targets.length) fail('No video or audio clips are under those ranges.');
    const before = C.duration();
    const total = ranges.reduce((s, [x, y]) => s + (y - x), 0);
    const label = `Cut ${ranges.length} part${ranges.length === 1 ? '' : 's'} (${r2(total)} s)`;
    const removed = await edit(label, () => C.smart.cut(targets, ranges, 'Claude: ' + label));
    CL.touch(C.allClips().filter((c) => isAV(c) && ranges.some(([x]) => Math.abs(c.start - x) < 0.6)).map((c) => c.id));
    return text(`Removed ${r2(removed || 0)} s in ${ranges.length} cut${ranges.length === 1 ? '' : 's'}; the edit is now ${r2(C.duration())} s long (was ${r2(before)} s). One undo step.`);
  };

  H.animate_clip = async (a) => {
    const c = clipOf(a.clip_id);
    const tpl = pick(C.kfTemplates.all(), a.preset, 'animation preset', (t) => t.id, (t) => t.name);
    const len = numArg(a.length, 'length', { min: 0.1, max: 10, def: 1 }), str = numArg(a.strength, 'strength', { min: 0, max: 3, def: 1 });
    await act(`Animate: ${tpl.name}`, () => C.kfTemplates.apply(c, tpl, { len, str }), [c.id]);
    return json({ keyframes: Object.fromEntries(Object.keys(tpl.keys).filter((p) => c.kf[p]).map((p) => [PROP_NAME[p] || p, c.kf[p].map((k) => ({ time: r3(k.t), value: r3(k.v), curve: k.e }))])) }, `Added "${tpl.name}" to ${c.id}.`);
  };

  H.set_keyframes = async (a) => {
    const c = clipOf(a.clip_id);
    const path = PROP[a.property]; if (!path) fail(`property must be one of ${Object.keys(PROP).join(', ')}`);
    if (path === 'text.size' && c.kind !== 'text') fail('text_size only works on text clips.');
    if (path === 'volume' && !hasSound(c)) fail('That clip has no sound.');
    if (path !== 'volume' && c.kind === 'audio') fail('Audio clips can only animate volume.');
    const LIM = { 't.opacity': [0, 1], volume: [0, 4], 'fx.blur': [0, 100], 't.scale': [0, 20], 'text.size': [1, 1200] };
    const keys = (Array.isArray(a.keyframes) ? a.keyframes : []).map((k, i) => {
      const t = numArg(k && k.time, `keyframes[${i}].time`, { min: 0, max: c.duration });
      const lim = LIM[path] || [-1e6, 1e6];
      return { t: C.snapTime(t), v: numArg(k.value, `keyframes[${i}].value`, { min: lim[0], max: lim[1] }), e: curveId(k.curve) };
    }).sort((x, y) => x.t - y.t).filter((k, i, arr) => i === 0 || Math.abs(k.t - arr[i - 1].t) > 1e-6);
    await act(keys.length ? `Keyframes: ${a.property}` : `Remove ${a.property} animation`, () => {
      c.kf = c.kf || {};
      if (!keys.length) { if (c.kf[path]) C.kf.clear(c, path); return; }
      if (C.kf.get(c, path) === undefined) C.kf.set(c, path, keys[0].v);
      c.kf[path] = keys;
    }, [c.id]);
    return text(keys.length ? `${c.id}: ${a.property} now animates through ${keys.length} keyframe${keys.length === 1 ? '' : 's'} (${keys.map((k) => `${r2(k.t)}s→${r3(k.v)}`).join(', ')}), times from the clip start.` : `${c.id}: removed the ${a.property} animation.`);
  };

  H.set_transition = async (a) => {
    const c = clipOf(a.clip_id);
    if (c.kind === 'audio') fail('Audio clips use fade_in / fade_out (update_clip) instead of transitions.');
    const none = ['none', 'off', 'remove', ''].includes(norm(a.type));
    const tr = none ? null : pick(C.TRANSITIONS, a.type, 'transition', (t) => t.id, (t) => t.name);
    const d = numArg(a.duration, 'duration', { min: 0.05, max: 10, def: 0.6 });
    await act(tr ? `Transition: ${tr.name}` : 'Remove transition', () => O().setTransition([c], tr ? tr.id : null, d), [c.id]);
    return text(tr ? `${c.id} now starts with "${tr.name}" (${secs(c.transition ? c.transition.duration : d)}).` : `Removed the transition at the start of ${c.id}.`);
  };

  H.apply_edit_style = async (a) => {
    const st = pick(C.editStyles.STYLES, a.style, 'edit style', (s) => s.id, (s) => s.name);
    if (a.clip_ids && a.clip_ids.length) C.select(a.clip_ids.map(clipOf).map((c) => c.id));
    else C.select([]);
    const before = new Set(Object.keys(C.project.clips));
    const r = await edit(`Edit style: ${st.name}`, () => C.editStyles.apply(st.id, { beats: a.find_beats !== false, ramps: a.speed_ramps !== false, transitions: a.transitions !== false, look: a.look !== false }), (res) => (res ? Object.keys(C.project.clips).filter((id) => !before.has(id)).concat(C.editStyles.targets().map((c) => c.id)) : []));
    if (!r) fail('There are no video clips to style. Put some video on the timeline first.');
    return json({ style: st.id, beat_markers: r.beats, speed_ramps: r.ramps, transitions: r.transitions, effect_clip: r.look }, `Applied "${st.name}"${r.beats ? ` with hits on ${r.beats} beats` : ' (no beat markers, so hits follow 120 BPM)'}${r.ramps ? `, ${r.ramps} speed ramps` : ''}${r.transitions ? `, ${r.transitions} transitions` : ''}${r.look ? `, and the look as effect clip ${r.look} on top` : ''}. One undo takes the style back.`);
  };

  H.apply_filter = async (a) => {
    const list = (a.clip_ids || []).map(clipOf).filter((c) => c.kind !== 'audio'); if (!list.length) fail('Give clip_ids of visual clips.');
    const f = pick(C.FILTERS, a.filter, 'filter', (x) => x.id, (x) => x.name);
    await act(`Filter: ${f.name}`, () => O().applyFilter(list, f.id), list.map((c) => c.id));
    return text(`Applied "${f.name}" to ${list.map((c) => c.id).join(', ')}.`);
  };

  const paramsFor = (d, settings, base) => {
    const p = Object.assign({}, base); const ign = [];
    for (const [k, v] of Object.entries(settings || {})) {
      const prm = d.params.find((x) => x.key === k || norm(x.label) === norm(k));
      if (!prm) { ign.push(k); continue; }
      p[prm.key] = prm.type === 'range' ? numArg(v, k, { min: prm.min, max: prm.max }) : typeof prm.def === 'boolean' ? !!v : typeof prm.def === 'number' ? numArg(v, k) : v;
    }
    return { p, ign };
  };
  H.add_effect = async (a) => {
    const c = clipOf(a.clip_id); if (c.kind === 'audio') fail('Effects are for visual clips.');
    const d = pick(C.fx.DEFS, a.effect, 'effect', (x) => x.id, (x) => x.name);
    const have = (c.effects || []).find((e) => e.type === d.id);
    let ign = [];
    await act(`${have ? 'Change' : 'Add'} effect: ${d.name}`, () => {
      if (have) { const r = paramsFor(d, a.settings, have.p); have.p = r.p; ign = r.ign; have.on = true; }
      else { const e = C.fx.newEffect(d.id); const r = paramsFor(d, a.settings, e.p); e.p = r.p; ign = r.ign; c.effects = (c.effects || []).concat(e); }
    }, [c.id]);
    const e = c.effects.find((x) => x.type === d.id);
    return json({ effect_id: e.id, type: d.id, settings: e.p }, `${have ? 'Updated' : 'Added'} ${d.name} on ${c.id}.` + (ign.length ? ` Unknown settings ignored: ${ign.join(', ')} (list_options effects shows them).` : ''));
  };
  H.remove_effect = async (a) => {
    const c = clipOf(a.clip_id);
    const n = norm(a.effect);
    const e = (c.effects || []).find((x) => norm(x.id) === n) || (c.effects || []).find((x) => norm(x.type) === n || norm((C.fx.def(x.type) || {}).name) === n);
    if (!e) fail(`${c.id} has no effect "${a.effect}". It has: ${(c.effects || []).map((x) => x.type).join(', ') || 'none'}.`);
    await act('Remove effect', () => { c.effects = c.effects.filter((x) => x !== e); for (const p of Object.keys(c.kf || {})) if (p.startsWith('e.' + e.id + '.')) delete c.kf[p]; }, [c.id]);
    return text(`Removed ${e.type} from ${c.id}.`);
  };

  H.add_marker = async (a) => {
    const t = C.snapTime(numArg(a.time, 'time', { min: 0 }));
    const id = await act('Add marker', () => { const id = C.uid('k_'); C.project.markers[id] = { id, t, label: String(a.label || 'Claude').slice(0, 120), color: /^#[0-9a-f]{3,8}$/i.test(a.color || '') ? a.color : '#d97757' }; return id; });
    return text(`Added marker ${id} at ${secs(t)}.`);
  };
  H.set_playhead = (a) => { const t = numArg(a.time, 'time', { min: 0 }); C.engine.seek(t); if (C.tl.scrollTo) C.tl.scrollTo(t); return text(`Playhead at ${secs(t)}.`); };
  H.select_clips = (a) => { const ids = (a.clip_ids || []).map((id) => clipOf(id).id); C.select(ids); CL.touch(ids); return text(ids.length ? `Selected ${C.selection.size} clip${C.selection.size === 1 ? '' : 's'}.` : 'Cleared the selection.'); };
  const stepper = (dir) => async (a) => {
    const n = Math.round(numArg(a.steps, 'steps', { min: 1, max: 50, def: 1 }));
    await settle();
    const stack = dir === 'undo' ? C.history.undo : C.history.redo; const labels = [];
    for (let i = 0; i < n && stack.length; i++) { labels.push(stack[stack.length - 1].label); (dir === 'undo' ? C.undo : C.redo)(); }
    if (!labels.length) return text(`Nothing to ${dir}.`);
    return text(`${dir === 'undo' ? 'Undid' : 'Redid'}: ${labels.join('; ')}.`);
  };
  H.undo = stepper('undo');
  H.redo = stepper('redo');
  H.save_project = async () => { await settle(); const ok = await C.app.save(); return ok ? text(`Saved to ${C.UI.filePath}.`) : text('Not saved (the person closed the save window, or saving failed).'); };
  H.open_export = () => { if (C.home && C.home.visible()) C.home.hide(); C.exporter.open('video'); return text('The Export window is open in Cutroom. The person picks the format and starts the export.'); };

  // what each tool does, for the activity list and "Ask me first"
  const READ = new Set(['get_project', 'get_clip', 'look_at_frame', 'get_transcript', 'find_pauses', 'list_options']);
  const clipName = (id) => { const c = C.project.clips[id]; return c ? (c.kind === 'text' ? `text “${String(c.text.content).slice(0, 30)}”` : `“${c.name}”`) : id; };
  const DESCRIBE = {
    get_project: () => 'Looked at the project', get_clip: (a) => `Looked at ${clipName(a.clip_id)}`, look_at_frame: (a) => `Looked at the frame at ${secs(a.time ?? C.UI.playhead)}`,
    get_transcript: (a) => `Listened to ${clipName(a.clip_id)}`, find_pauses: () => 'Looked for pauses', list_options: (a) => `Looked at the ${String(a.kind || '').replace(/_/g, ' ')}`,
    import_media: (a) => `Import ${(a.paths || []).length} file(s)${a.add_to_timeline ? ' onto the timeline' : ''}`, add_to_timeline: (a) => `Put ${(C.project.media[a.media_id] || {}).name || 'media'} on the timeline`,
    add_text: (a) => `Add text “${String(a.text || '').slice(0, 40)}”`, update_clip: (a) => `Change ${clipName(a.clip_id)}: ${Object.keys(a.changes || {}).join(', ')}`,
    split_clip: (a) => `Split ${clipName(a.clip_id)} at ${secs(a.time || 0)}`, delete_clips: (a) => `Delete ${(a.clip_ids || []).map(clipName).join(', ')}`,
    cut_ranges: (a) => `Cut out ${(a.ranges || []).length} part(s) (${r2((a.ranges || []).reduce((s, r) => s + ((r && r[1] - r[0]) || 0), 0))} s)`,
    animate_clip: (a) => `Animate ${clipName(a.clip_id)}: ${a.preset}`, set_keyframes: (a) => `Keyframe ${a.property} on ${clipName(a.clip_id)}`,
    set_transition: (a) => `Transition “${a.type}” on ${clipName(a.clip_id)}`, apply_edit_style: (a) => `Edit style “${a.style}”${(a.clip_ids || []).length ? ` on ${a.clip_ids.length} clip(s)` : ''}`, apply_filter: (a) => `Filter “${a.filter}” on ${(a.clip_ids || []).length} clip(s)`,
    add_effect: (a) => `Effect “${a.effect}” on ${clipName(a.clip_id)}`, remove_effect: (a) => `Remove “${a.effect}” from ${clipName(a.clip_id)}`,
    add_marker: (a) => `Marker at ${secs(a.time || 0)}${a.label ? ': ' + a.label : ''}`, set_playhead: (a) => `Move the playhead to ${secs(a.time || 0)}`,
    select_clips: (a) => `Select ${(a.clip_ids || []).length} clip(s)`, undo: (a) => `Undo ${a.steps || 1} step(s)`, redo: (a) => `Redo ${a.steps || 1} step(s)`,
    save_project: () => 'Save the project', open_export: () => 'Open the Export window',
  };
  const describe = (tool, args) => { try { return (DESCRIBE[tool] || (() => tool))(args || {}); } catch (_) { return tool; } };

  // ---------- running a call ----------
  async function run(call) {
    const { tool, args = {}, client } = call;
    const what = describe(tool, args);
    CL.clients.set(client, Date.now());
    const entry = { tool, what, client, at: Date.now(), state: 'working' };
    const done = (r, state, note) => { entry.state = state; entry.note = note; CL.log(entry); if (state === 'blocked') r.isError = true; return r; };
    try {
      const h = H[tool]; if (!h) fail(`Cutroom doesn't know the tool "${tool}". It may need updating.`);
      const mode = (CL.state && CL.state.mode) || 'edit';
      const isEdit = !READ.has(tool);
      if (isEdit && mode === 'look') return done(text('The person has set Claude to "Look only" in Cutroom, so you can look but not change anything. Tell them what you would change, or ask them to switch Claude to "Can edit" (Help → Claude…).'), 'blocked', 'Look only');
      const go = async () => {
        if (isEdit && mode === 'ask') {
          const ok = await CL.ask(what, client);
          if (ok === 'timeout') return done(text('The person did not answer in Cutroom (they were asked to allow this). Nothing was changed. Ask them to look at Cutroom, then try again.'), 'blocked', 'No answer');
          if (!ok) return done(text('The person declined this change in Cutroom. Nothing was changed — ask them what they would like instead.'), 'blocked', 'Declined');
        }
        CL.setWorking(what);
        try { const r = await h(args); return done(r, 'ok'); } finally { CL.setWorking(null); }
      };
      CL.log(entry);
      return await (isEdit ? serial(go) : go());
    } catch (e) {
      const msg = e instanceof Refuse ? e.message : 'Something went wrong in Cutroom: ' + (e && e.message || e);
      if (!(e instanceof Refuse)) console.error('claude tool', tool, e);
      return done({ content: [{ type: 'text', text: msg }], isError: true }, 'error', msg);
    }
  }
  CL.run = run; // tests

  // ---------- what the person sees ----------
  const MAX_LOG = 60;
  CL.log = (e) => { if (!CL.activity.includes(e)) CL.activity.unshift(e); if (CL.activity.length > MAX_LOG) CL.activity.length = MAX_LOG; C.emit('claude'); };
  let chipTimer = null;
  CL.setWorking = (what) => {
    CL.working = what;
    document.body.classList.toggle('claude-working', !!what);
    const chip = document.getElementById('claudeChip');
    if (chip) {
      clearTimeout(chipTimer);
      if (what) { chip.querySelector('span').textContent = what; chip.classList.add('show'); }
      else chipTimer = setTimeout(() => chip.classList.remove('show'), 1600);
    }
    C.emit('claude');
  };
  // clips Claude just changed glow for a moment
  const touched = new Map();
  CL.touch = (ids) => { const until = Date.now() + 2600; for (const id of ids) touched.set(id, until); paintTouched(); setTimeout(paintTouched, 2700); };
  function paintTouched() {
    const now = Date.now();
    for (const [id, until] of touched) if (until < now) touched.delete(id);
    document.querySelectorAll('.clip.claude-touch').forEach((el) => { if (!touched.has(el.dataset.clip)) el.classList.remove('claude-touch'); });
    for (const id of touched.keys()) { const el = document.querySelector(`.clip[data-clip="${CSS.escape(id)}"]`); if (el) el.classList.add('claude-touch'); }
  }

  // "Ask me first": a card in the corner, Claude waits for the answer
  CL.ask = (what, client) => new Promise((resolve) => {
    const box = asksBox();
    const card = C.h(`<div class="claude-ask"><div class="ca-head">${C.icon('sparkles')}<b>${esc(client || 'Claude')}</b> wants to</div><div class="ca-what">${esc(what)}</div>
      <div class="ca-btns"><button class="btn sm" data-a="no">Decline</button><button class="btn sm primary" data-a="yes">Allow</button></div>
      <button class="ca-always" data-a="always">Allow everything from now on</button><i class="ca-bar"></i></div>`);
    box.appendChild(card);
    const WAIT = 50000;
    card.querySelector('.ca-bar').style.animationDuration = WAIT + 'ms';
    let settled = false;
    const finish = (v) => { if (settled) return; settled = true; clearTimeout(timer); card.classList.add('out'); setTimeout(() => card.remove(), 260); resolve(v); };
    const timer = setTimeout(() => finish('timeout'), WAIT);
    card.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      if (b.dataset.a === 'always') { CL.setMode('edit'); finish(true); } else finish(b.dataset.a === 'yes');
    });
    try { N.claudeFlash && N.claudeFlash(); } catch (_) {}
  });
  function asksBox() { let b = document.getElementById('claudeAsks'); if (!b) { b = C.h('<div class="claude-asks" id="claudeAsks"></div>'); document.body.appendChild(b); } return b; }

  // Claude asked for Cutroom while Claude was switched off
  function knock(client) {
    if (CL.state && CL.state.enabled) return;
    const box = asksBox();
    if (box.querySelector('.claude-knock')) return;
    const card = C.h(`<div class="claude-ask claude-knock"><div class="ca-head">${C.icon('sparkles')}<b>${esc(client || 'Claude')}</b> would like to help</div>
      <div class="ca-what">Let Claude see this project and make edits? Every change is one undo step, and you can switch it off any time in Help → Claude.</div>
      <div class="ca-btns"><button class="btn sm" data-a="no">Not now</button><button class="btn sm" data-a="ask">Ask me each time</button><button class="btn sm primary" data-a="yes">Allow</button></div></div>`);
    box.appendChild(card);
    const close = () => { card.classList.add('out'); setTimeout(() => card.remove(), 260); };
    const timer = setTimeout(close, 120000);
    card.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return; clearTimeout(timer); close();
      if (b.dataset.a === 'no') return;
      await CL.setMode(b.dataset.a === 'ask' ? 'ask' : 'edit');
      await CL.setEnabled(true);
      C.toast('Claude can help now — go back to Claude and ask again', 'ok', 3200);
    });
  }

  CL.refresh = async () => { try { CL.state = await N.claudeState(); } catch (_) {} C.emit('claude'); return CL.state; };
  CL.setEnabled = async (on) => { CL.state = await N.claudeSetEnabled(!!on); C.emit('claude'); return CL.state; };
  CL.setMode = async (m) => { CL.state = await N.claudeSetMode(m); C.emit('claude'); return CL.state; };

  // ---------- the top-bar button ----------
  function paintButton() {
    const b = document.getElementById('btnClaude'); if (!b) return;
    const s = CL.state || {};
    const live = [...CL.clients.values()].some((t) => Date.now() - t < 10 * 60e3);
    b.classList.toggle('on', !!s.enabled); b.classList.toggle('live', !!s.enabled && live); b.classList.toggle('busy', !!CL.working);
    b.dataset.tip = CL.working ? `Claude: ${CL.working}` : !s.enabled ? 'Claude — let Claude help you edit' : live ? `Claude is connected (${{ look: 'look only', ask: 'asks first', edit: 'can edit' }[s.mode] || ''})` : 'Claude is on — waiting for Claude to connect';
  }

  // ---------- the Claude window ----------
  const MODES = [['look', '👀', 'Look only', 'Claude can see the project and frames, but can’t change anything.'], ['ask', '✋', 'Ask me first', 'Claude asks before each change — you click Allow.'], ['edit', '✏️', 'Can edit', 'Claude makes changes right away. Each one is a single undo step.']];
  const EXAMPLES = ['Cut out all the pauses longer than half a second', 'Add a title “My Trip” at the start with a pop animation', 'Look at the frame at 10 seconds — is the text easy to read?', 'Remove the “um”s and “uh”s from my talking clip', 'Make the photos slowly zoom in, Ken Burns style', 'Put a marker on every moment you think could be cut'];
  const ago = (t) => { const s = (Date.now() - t) / 1000; return s < 10 ? 'just now' : s < 60 ? Math.floor(s) + ' s ago' : s < 3600 ? Math.floor(s / 60) + ' min ago' : Math.floor(s / 3600) + ' h ago'; };
  CL.open = async () => {
    await CL.refresh();
    const { el, close } = C.modal(`<div class="modal-head"><h2 class="ai-title"><span class="ai-logo">${C.icon('sparkles')}</span>Claude</h2><button class="icon-btn" data-close>${C.icon('x')}</button></div>
      <div class="modal-body ai-body" id="clBody"></div>`, { cls: 'wide claude-modal', onClose: () => C.off('claude', paint) });
    const body = el.querySelector('#clBody');
    let showSetup = null;
    function paint() {
      if (!document.body.contains(body)) return;
      const s = CL.state || {}; const d = s.desktop || {};
      const live = [...CL.clients.entries()].filter(([, t]) => Date.now() - t < 10 * 60e3);
      const status = !s.enabled ? ['off', 'Off'] : !s.running ? ['warn', 'Starting…'] : live.length ? ['ok', `Connected: ${live.map(([n]) => n).join(', ')}`] : ['wait', 'On — waiting for Claude to connect'];
      if (showSetup === null) showSetup = !d.added;
      C.keepFocus(body, () => {
        body.innerHTML = `
        <div class="ai-hero">
          <div class="ai-hero-text"><b>Let Claude help you edit.</b> Ask Claude in Claude Desktop or Claude Code to cut pauses, tidy your timeline, add titles and animations, or check how a frame looks. It works on the project open here, and you see every change — each one is a single undo step.</div>
          <label class="switch big"><input type="checkbox" id="clOn" ${s.enabled ? 'checked' : ''}><span></span></label>
        </div>
        <div class="ai-status ${status[0]}"><i></i>${esc(status[1])}${CL.working ? ` · <b>${esc(CL.working)}</b>` : ''}</div>
        <div class="ai-sec"><h4>What Claude may do</h4><div class="ai-modes">${MODES.map(([k, ic, l, h]) => `<button class="ai-mode ${s.mode === k ? 'on' : ''}" data-m="${k}"><span class="ai-mi">${ic}</span><b>${l}</b><small>${h}</small></button>`).join('')}</div></div>
        <div class="ai-sec"><h4 class="ai-fold" id="clFold">${C.icon(showSetup ? 'chevronDown' : 'chevronDown', showSetup ? '' : 'rot')}Connect Claude ${d.added ? '<span class="ai-pill ok">✓ Added to Claude Desktop</span>' : ''}</h4>
          <div class="ai-setup ${showSetup ? '' : 'hide'}">
            <div class="ai-card">
              <div class="ai-card-h"><b>Claude Desktop</b>${d.installed ? '' : '<span class="ai-pill">not found on this PC</span>'}</div>
              <p class="hint">${d.added ? (d.current ? 'Cutroom is in Claude Desktop’s connectors.' : 'Cutroom is in Claude Desktop, but it points to an older copy — click Update.') : 'One click adds Cutroom to Claude Desktop’s settings (a backup of its settings file is kept).'} After adding, <b>quit Claude Desktop completely</b> (right-click its icon by the clock → Quit) and open it again. You’ll see <b>cutroom</b> under the tools / connectors button in the chat box.</p>
              <div class="ai-row">${d.added ? `<button class="btn sm" id="clAdd">${d.current ? 'Add again' : 'Update'}</button><button class="btn sm ghost" id="clRemove">Remove from Claude Desktop</button>` : `<button class="btn sm primary" id="clAdd">${C.icon('plus')}Add Cutroom to Claude Desktop</button>`}${d.installed ? '' : '<a href="#" class="ai-link" data-href="https://claude.ai/download">Get Claude Desktop</a>'}</div>
            </div>
            <div class="ai-card">
              <div class="ai-card-h"><b>Claude Code</b><span class="hint">run once in a terminal</span></div>
              <div class="ai-code"><code id="clCmd">${esc(s.claudeCode || '')}</code><button class="btn sm" data-copy="clCmd">Copy</button></div>
            </div>
            <div class="ai-card">
              <div class="ai-card-h"><b>Other MCP apps</b><span class="hint">add this server to the app’s MCP settings</span></div>
              <div class="ai-code"><code id="clJson" class="pre">${esc(s.json || '')}</code><button class="btn sm" data-copy="clJson">Copy</button></div>
            </div>
            <p class="hint ai-safe">🔒 The connection only works on this computer and needs a secret key that changes every time Cutroom starts. Nothing about your project is sent anywhere by Cutroom — Claude sees what it asks Cutroom for.</p>
          </div>
        </div>
        <div class="ai-sec"><h4>Try asking Claude</h4><div class="ai-examples">${EXAMPLES.map((x) => `<button class="ai-ex" data-ex="${esc(x)}">“${esc(x)}”</button>`).join('')}</div></div>
        <div class="ai-sec"><h4>Activity</h4><div class="ai-activity">${CL.activity.length ? CL.activity.slice(0, 25).map((a) => `<div class="ai-act ${a.state}"><i></i><span>${esc(a.what)}</span><small>${esc(a.state === 'error' || a.state === 'blocked' ? a.note || '' : '')}</small><em>${ago(a.at)}</em></div>`).join('') : '<p class="hint">Nothing yet. When Claude works on your project, each step shows up here.</p>'}</div></div>`;
      });
      C.fillIcons && C.fillIcons(body);
      body.querySelector('#clOn').onchange = async (e) => { await CL.setEnabled(e.target.checked); C.toast(e.target.checked ? 'Claude can help now' : 'Claude is switched off', e.target.checked ? 'ok' : 'info', 1800); };
      body.querySelectorAll('.ai-mode').forEach((b) => (b.onclick = () => CL.setMode(b.dataset.m)));
      body.querySelector('#clFold').onclick = () => { showSetup = !showSetup; paint(); };
      const add = body.querySelector('#clAdd');
      if (add) add.onclick = async () => {
        add.disabled = true;
        const r = await N.claudeAddToDesktop(); CL.state = r.state || CL.state;
        if (r.ok) C.modal(`<div class="modal-head"><h2>Added to Claude Desktop ✓</h2></div><div class="modal-body"><ol class="ai-steps"><li><b>Quit Claude Desktop</b> completely: right-click its icon by the clock (or in the menu bar) → <b>Quit</b>.</li><li>Open Claude Desktop again.</li><li>In a chat, click the tools / connectors button — <b>cutroom</b> is listed. Ask Claude to help with your video!</li></ol><p class="hint">Claude is switched on in Cutroom (${esc({ look: 'look only', ask: 'asks first', edit: 'can edit' }[CL.state.mode] || '')}). Keep Cutroom open while Claude works — if it’s closed, Claude opens it.</p></div><div class="modal-foot"><button class="btn primary" data-close>Got it</button></div>`, { onClose: () => CL.open() });
        else { C.toast(r.error || 'Could not add Cutroom to Claude Desktop', 'err', 6000); add.disabled = false; C.emit('claude'); }
      };
      const rm = body.querySelector('#clRemove');
      if (rm) rm.onclick = async () => { const r = await N.claudeRemoveFromDesktop(); CL.state = r.state || CL.state; C.toast(r.ok ? 'Removed from Claude Desktop' : r.error, r.ok ? 'ok' : 'err'); C.emit('claude'); };
      body.querySelectorAll('[data-copy]').forEach((b) => (b.onclick = () => { navigator.clipboard.writeText(body.querySelector('#' + b.dataset.copy).textContent).then(() => { b.textContent = 'Copied ✓'; setTimeout(() => { b.textContent = 'Copy'; }, 1400); }); }));
      body.querySelectorAll('.ai-ex').forEach((b) => (b.onclick = () => navigator.clipboard.writeText(b.dataset.ex).then(() => C.toast('Copied — paste it into Claude', 'ok', 1500))));
      body.querySelectorAll('[data-href]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); window.open(a.dataset.href); }));
    }
    C.on('claude', paint);
    paint();
    return { el, close };
  };

  // ---------- start ----------
  CL.init = () => {
    const top = document.getElementById('btnCollab');
    if (top && !document.getElementById('btnClaude')) {
      const b = C.h(`<button class="icon-btn claude-btn" id="btnClaude" data-tip="Claude — let Claude help you edit">${C.icon('sparkles')}<i class="ai-dot"></i></button>`);
      top.parentNode.insertBefore(b, top);
      b.onclick = () => CL.open();
    }
    const stage = document.getElementById('stage');
    if (stage && !document.getElementById('claudeChip')) stage.appendChild(C.h(`<div class="claude-chip" id="claudeChip">${C.icon('sparkles')}<span></span></div>`));
    // clips Claude touched keep glowing through timeline redraws
    if (C.tl && C.tl.render && !C.tl.render._claude) { const base = C.tl.render; C.tl.render = (...a) => { const r = base(...a); if (touched.size) paintTouched(); return r; }; C.tl.render._claude = true; }
    C.on('claude', paintButton);
    setInterval(paintButton, 30000);
    N.onClaudeStatus && N.onClaudeStatus((s) => {
      if (s.event === 'hello' && s.client) CL.clients.set(s.client, Date.now());
      if (s.event === 'bye' && s.client) CL.clients.delete(s.client);
      if (s.event === 'knock') { CL.refresh().then(() => knock(s.client)); return; }
      CL.refresh();
    });
    N.onClaudeCall && N.onClaudeCall(async (call) => {
      let r;
      try { r = await run(call); } catch (e) { r = { content: [{ type: 'text', text: String(e && e.message || e) }], isError: true }; }
      N.claudeResult({ id: call.id, content: r.content, isError: !!r.isError });
    });
    CL.refresh().then(() => { N.claudeReady && N.claudeReady(); });
  };
})(window.C);
