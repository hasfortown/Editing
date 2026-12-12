/* Cutroom — project store, undo/redo, diffs */
(function (C) {
  C.ASPECTS = {
    '16:9': [1920, 1080], '9:16': [1080, 1920], '1:1': [1080, 1080], '4:5': [1080, 1350], '4:3': [1440, 1080], '21:9': [2560, 1080],
  };
  const ENTITY = ['clips', 'tracks', 'media', 'markers'];

  C.UI = { playhead: 0, playing: false, pps: 80, tool: 'select', snap: true, ripple: false, loop: false, dragging: false, filePath: null, dirty: false, previewScale: 0.5 };
  C.selection = new Set();
  C.MR = {}; // media runtime (local only): {status, progress, thumbs, poster, peaks, localPath, el}

  C.defaultTransform = () => ({ x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1, fit: 'contain', flipH: false, flipV: false });
  C.defaultFx = () => ({ brightness: 0, contrast: 0, saturation: 0, hue: 0, blur: 0, grayscale: 0, sepia: 0, vignette: 0, temperature: 0, invert: 0 });
  C.defaultText = () => ({
    content: 'Your text here', font: 'Segoe UI', size: 96, color: '#ffffff', bold: true, italic: false, align: 'center',
    strokeColor: '#000000', strokeWidth: 4, shadow: 0.6, bg: '#000000', bgOpacity: 0, lineHeight: 1.15, letterSpacing: 0, uppercase: false,
    ...(C.textFX ? C.deep(C.textFX.DEFAULTS) : {}),
  });

  C.defaultShape = (kind) => ({ kind, w: kind === 'line' ? 600 : kind === 'arrow' ? 600 : 500, h: kind === 'line' ? 0 : kind === 'arrow' ? 260 : kind === 'speech' ? 380 : 500, fill: '#19d3c5', fillOn: true, fillMode: 'solid', grad1: '#19d3c5', grad2: '#7c5cff', gradAngle: 90, stroke: '#ffffff', strokeW: kind === 'line' ? 10 : 0, radius: kind === 'rounded' ? 30 : 0, points: kind === 'polygon' ? 6 : 5, inner: kind === 'ring' ? 0.62 : kind === 'cross' ? 0.32 : 0.45, dash: 0 });
  C.newProject = (name = 'Untitled project') => {
    const p = {
      id: C.uid('p_'), name, version: 2,
      settings: { aspect: '16:9', width: 1920, height: 1080, fps: 30, bg: '#000000' },
      tracks: {}, trackOrder: [], clips: {}, media: {}, markers: {}, range: null,
    };
    C.project = p;
    C.addTrack('video', null, true);
    C.addTrack('audio', null, true);
    C.history = { undo: [], redo: [] };
    C._txn = null;
    C.selection.clear();
    C.UI.filePath = null; C.UI.dirty = false; C.UI.playhead = 0;
    return p;
  };

  // ---------- accessors ----------
  C.P = () => C.project;
  C.tracks = () => C.project.trackOrder.map((id) => C.project.tracks[id]).filter(Boolean);
  C.getClip = (id) => C.project.clips[id];
  C.allClips = () => Object.values(C.project.clips);
  C.clipEnd = (c) => c.start + c.duration;
  C.clipsOn = (trackId) => C.allClips().filter((c) => c.trackId === trackId).sort((a, b) => a.start - b.start);
  C.mediaOf = (c) => (c && c.mediaId ? C.project.media[c.mediaId] : null);
  C.mediaPath = (m) => (m ? (C.MR[m.id] && C.MR[m.id].localPath) || m.path : null);
  C.mediaUrl = (m) => { const mr = m && C.MR[m.id]; const p = mr && mr.proxyPath ? mr.proxyPath : C.mediaPath(m); return p ? window.native.mediaUrl(p) : ''; };
  C.duration = () => { let d = 0; for (const c of C.allClips()) d = Math.max(d, C.clipEnd(c)); return d; };
  C.isVisualTrack = (t) => t && t.type === 'video';
  C.trackAccepts = (t, kind) => t && (kind === 'audio' ? t.type === 'audio' : t.type === 'video');
  C.hasAudio = (c) => { if (c.kind === 'audio') return true; if (c.kind !== 'video') return false; const m = C.mediaOf(c); return !!(m && m.hasAudio) && !c.audioDetached; };
  C.fps = () => C.project.settings.fps || 30;
  C.frame = () => 1 / C.fps();
  C.snapTime = (t) => Math.round(t * C.fps()) / C.fps();

  C.addTrack = (type, index = null, silent = false) => {
    const p = C.project;
    const same = C.tracks().filter((t) => t.type === type).length;
    const id = C.uid('t_');
    p.tracks[id] = { id, type, name: (type === 'video' ? 'Video ' : 'Audio ') + (same + 1), muted: false, hidden: false, locked: false };
    if (index === null) {
      if (type === 'video') {
        const firstAudio = p.trackOrder.findIndex((tid) => p.tracks[tid] && p.tracks[tid].type === 'audio');
        // new video tracks go above existing video tracks
        const firstVideo = p.trackOrder.findIndex((tid) => p.tracks[tid] && p.tracks[tid].type === 'video');
        index = firstVideo >= 0 ? firstVideo : (firstAudio >= 0 ? firstAudio : p.trackOrder.length);
      } else index = p.trackOrder.length;
    }
    p.trackOrder.splice(index, 0, id);
    // remember the neighbours: in a live session, a copy that gets this track while its own order changed puts it
    // back next to the same track, so every copy ends up with the same order
    p.tracks[id].below = p.trackOrder[index + 1] || null; p.tracks[id].above = p.trackOrder[index - 1] || null;
    if (!silent) C.renumberTracks();
    return id;
  };
  C.renumberTracks = () => {
    // Video tracks numbered bottom-up (V1 is closest to audio), audio top-down.
    const ts = C.tracks();
    const vids = ts.filter((t) => t.type === 'video').reverse();
    vids.forEach((t, i) => { if (/^Video \d+$/.test(t.name)) t.name = 'Video ' + (i + 1); });
    ts.filter((t) => t.type === 'audio').forEach((t, i) => { if (/^Audio \d+$/.test(t.name)) t.name = 'Audio ' + (i + 1); });
  };
  C.removeTrack = (id) => {
    const p = C.project;
    for (const c of C.clipsOn(id)) delete p.clips[c.id];
    delete p.tracks[id];
    p.trackOrder = p.trackOrder.filter((t) => t !== id);
    if (!C.tracks().some((t) => t.type === 'video')) C.addTrack('video', 0, true);
    if (!C.tracks().some((t) => t.type === 'audio')) C.addTrack('audio', null, true);
  };

  C.overlaps = (trackId, start, end, exclude = new Set()) => C.clipsOn(trackId).some((c) => !exclude.has(c.id) && start < C.clipEnd(c) - 1e-4 && end > c.start + 1e-4);

  // Find a track of the right type with free space; otherwise create one.
  C.findSpace = (kind, start, dur, preferId = null, exclude = new Set()) => {
    const ts = C.tracks();
    const pref = preferId && C.project.tracks[preferId];
    if (pref && C.trackAccepts(pref, kind) && !pref.locked && !C.overlaps(pref.id, start, start + dur, exclude)) return pref.id;
    const cand = kind === 'audio' ? ts.filter((t) => t.type === 'audio') : ts.filter((t) => t.type === 'video').reverse();
    for (const t of cand) if (!t.locked && !C.overlaps(t.id, start, start + dur, exclude)) return t.id;
    const id = C.addTrack(kind === 'audio' ? 'audio' : 'video');
    C.renumberTracks();
    return id;
  };

  C.makeClip = (o) => {
    const c = Object.assign({
      id: C.uid('c_'), trackId: null, kind: 'video', mediaId: null, name: 'Clip', start: 0, duration: 5, in: 0, speed: 1,
      volume: 1, muted: false, fadeIn: 0, fadeOut: 0, transition: null, t: C.defaultTransform(), fx: C.defaultFx(),
      anim: { in: 'none', out: 'none', dur: 0.5 }, audioDetached: false,
      effects: [], kf: {}, blend: 'source-over', group: null, label: null, masks: [], styles: {}, warp: null, voice: null,
    }, o);
    if (c.kind === 'shape' && !c.shape) c.shape = C.defaultShape('rect');
    if (c.kind === 'text' && !c.text) c.text = C.defaultText();
    if (c.kind === 'color' && !c.color) c.color = '#2b2d42';
    if (c.kind === 'effect' && !c.name) c.name = 'Effect';
    return c;
  };

  C.maxDuration = (c) => {
    if (c.kind === 'video' || c.kind === 'audio') { const m = C.mediaOf(c); if (m && m.duration) return C.tlOffset(c, m.duration - c.in); }
    return Infinity;
  };

  // ---------- selection ----------
  C.select = (ids, mode = 'set', expand = true) => {
    if (mode === 'set') C.selection.clear();
    if (expand && ids.length) ids = C.expandGroups(ids);
    if (ids.length) C.UI.anchor = ids[ids.length - 1];
    for (const id of ids) {
      if (mode === 'toggle' && C.selection.has(id)) C.selection.delete(id); else C.selection.add(id);
    }
    C.emit('select');
  };
  // groups: selecting one clip of a group selects all of it
  C.expandGroups = (ids) => {
    const out = new Set(ids);
    const groups = new Set([...out].map((id) => C.project.clips[id] && C.project.clips[id].group).filter(Boolean));
    if (groups.size) for (const c of Object.values(C.project.clips)) if (c.group && groups.has(c.group)) out.add(c.id);
    return [...out];
  };
  C.selectedClips = () => [...C.selection].map(C.getClip).filter(Boolean);
  // the clip you're working on: for a video with its linked sound, that's the video
  C.primary = () => { const s = C.selectedClips(); if (!s.length) return null; let p = s[s.length - 1]; if (p.kind === 'audio' && p.group) { const v = s.find((x) => x.group === p.group && x.kind !== 'audio'); if (v) p = v; } return p; };
  // a selection that is just one picture clip plus its linked sound counts as that one clip
  C.linkedLead = (sel = C.selectedClips()) => { if (sel.length < 2) return null; const g = sel[0].group; if (!g || sel.some((x) => x.group !== g)) return null; const vis = sel.filter((x) => x.kind !== 'audio'); return vis.length === 1 ? vis[0] : null; };

  // ---------- diffs ----------
  // A changed entity travels as a patch {$p: [[path, value] | [path]]} (path = array of keys; arrays are replaced
  // whole; [path] alone = remove). New entities travel whole, removed ones as null. Patches are applied IN PLACE, so
  // anything holding a clip (a drag on the canvas, the inspector) keeps editing the live object — and two people
  // changing different settings of the same clip both keep their change.
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  function pathDiff(a, b, pre, out) {
    for (const k in b) {
      const av = a[k], bv = b[k]; if (av === bv) continue; const p = pre.concat(k);
      if (isObj(av) && isObj(bv)) pathDiff(av, bv, p, out);
      else if (bv === undefined) { if (av !== undefined) out.push([p]); }
      else if (!same(av, bv)) out.push([p, C.deep(bv)]);
    }
    for (const k in a) if (!(k in b) && a[k] !== undefined) out.push([pre.concat(k)]);
    return out;
  }
  C.isPatch = (v) => !!v && typeof v === 'object' && Array.isArray(v.$p);
  C.patchOf = (a, b) => { const ops = pathDiff(a || {}, b || {}, [], []); return ops.length ? { $p: ops } : null; };
  C.getPath = (o, path) => { let x = o; for (const k of path) { if (x == null || typeof x !== 'object') return undefined; x = x[k]; } return x; };
  const setPath = (o, path, v, del) => {
    let x = o;
    for (let i = 0; i < path.length - 1; i++) { if (!isObj(x[path[i]])) { if (del) return; x[path[i]] = {}; } x = x[path[i]]; }
    const k = path[path.length - 1]; if (del) delete x[k]; else x[k] = C.deep(v);
  };
  C.setPath = setPath;
  C.patchApply = (o, patch) => { if (o && patch) for (const op of patch.$p) setPath(o, op[0], op[1], op.length < 2); };
  C.diff = (a, b) => {
    const d = {}; let any = false;
    for (const k of ENTITY) {
      const A = a[k] || {}, B = b[k] || {}, out = {};
      let n = false;
      for (const id in B) {
        if (!A[id]) { out[id] = C.deep(B[id]); n = true; }
        else if (!same(A[id], B[id])) { const pt = C.patchOf(A[id], B[id]); if (pt) { out[id] = pt; n = true; } }
      }
      for (const id in A) if (!B[id]) { out[id] = null; n = true; }
      if (n) { d[k] = out; any = true; }
    }
    if (!same(a.trackOrder, b.trackOrder)) { d.trackOrder = b.trackOrder.slice(); any = true; }
    if (!same(a.settings, b.settings)) { const pt = C.patchOf(a.settings, b.settings); if (pt) { d.settings = pt; any = true; } }
    if (!same(a.range || null, b.range || null)) { d.range = b.range ? C.deep(b.range) : null; any = true; }
    if (a.name !== b.name) { d.name = b.name; any = true; }
    return any ? d : null;
  };
  // track order: keep the given order, and slot in any track it doesn't mention next to its old neighbour
  // (video tracks stay above audio tracks) — two people adding tracks at once both keep theirs, in place
  // Tracks missing from an incoming order (made at the same time somewhere else) are slotted in by rules that only
  // use shared data — an explicit hint, then the neighbours the track was made next to, then its type — and in id
  // order, so all copies of the project compute the same result.
  function mergeOrder(order, hint, tracks) {
    const out = order.filter((id, i) => tracks[id] && order.indexOf(id) === i);
    const firstAudio = () => out.findIndex((x) => tracks[x] && tracks[x].type === 'audio');
    const missing = Object.keys(tracks).filter((id) => !out.includes(id)).sort();
    for (const id of missing) {
      const t = tracks[id]; let at = -1; const hi = hint ? hint.indexOf(id) : -1;
      if (hi >= 0) { at = 0; for (let j = hi - 1; j >= 0; j--) { const k = out.indexOf(hint[j]); if (k >= 0) { at = k + 1; break; } } }
      else if (t.below && out.includes(t.below)) at = out.indexOf(t.below);
      else if (t.above && out.includes(t.above)) at = out.indexOf(t.above) + 1;
      if (t.type === 'video') { const fa = firstAudio(); if (at < 0) at = fa < 0 ? out.length : fa; else if (fa >= 0 && at > fa) at = fa; }
      else { let lv = -1; out.forEach((x, i) => { if (tracks[x] && tracks[x].type === 'video') lv = i; }); if (at < 0 || at <= lv) at = at < 0 ? out.length : lv + 1; }
      out.splice(at, 0, id);
    }
    return out;
  }
  C.applyDiff = (p, d) => {
    if (!d) return;
    const prevOrder = (p.trackOrder || []).slice();
    for (const k of ENTITY) if (d[k]) {
      p[k] = p[k] || {};
      for (const id in d[k]) {
        const v = d[k][id];
        if (v === null) delete p[k][id];
        else if (C.isPatch(v)) { if (p[k][id]) C.patchApply(p[k][id], v); }
        else if (isObj(p[k][id])) C.patchApply(p[k][id], { $p: pathDiff(p[k][id], v, [], []) });
        else p[k][id] = C.deep(v);
      }
    }
    if (d.trackOrder || d.tracks) p.trackOrder = mergeOrder(d.trackOrder || prevOrder, d.orderHint || null, p.tracks);
    // orphan clips -> drop
    for (const id in p.clips) if (!p.tracks[p.clips[id].trackId]) delete p.clips[id];
    if (d.settings) { if (C.isPatch(d.settings)) C.patchApply(p.settings, d.settings); else p.settings = C.deep(d.settings); }
    if (d.range !== undefined) p.range = d.range ? C.deep(d.range) : null;
    if (d.name !== undefined) p.name = d.name;
  };
  // inverse of a diff relative to the state it was produced from
  const invPatch = (b, v) => ({ $p: v.$p.map((op) => { const old = C.getPath(b, op[0]); return old === undefined ? [op[0]] : [op[0], C.deep(old)]; }) });
  C.invertDiff = (before, d) => {
    const inv = {};
    for (const k of ENTITY) if (d[k]) {
      inv[k] = {};
      for (const id in d[k]) { const v = d[k][id], b = before[k] && before[k][id]; inv[k][id] = C.isPatch(v) && b ? invPatch(b, v) : b ? C.deep(b) : null; }
    }
    if (d.trackOrder) inv.trackOrder = before.trackOrder.slice();
    if (d.settings) inv.settings = C.isPatch(d.settings) ? invPatch(before.settings || {}, d.settings) : C.deep(before.settings);
    if (d.range !== undefined) inv.range = before.range ? C.deep(before.range) : null;
    if (d.name !== undefined) inv.name = before.name;
    return inv;
  };
  // Undo/redo only puts back what still looks the way that step left it: if a collaborator changed the same
  // setting since, their change stays. A track someone else has put clips on is never removed.
  function stillMine(target, from) {
    const out = {}; let any = false, skipped = 0;
    const want = (f, path) => { if (!C.isPatch(f)) return { known: false }; const op = f.$p.find((o) => same(o[0], path)); return op ? { known: true, v: op.length < 2 ? undefined : op[1] } : { known: false }; };
    const keepOps = (v, f, cur) => v.$p.filter((op) => { const w = want(f, op[0]); const ok = !w.known || same(C.getPath(cur, op[0]), w.v); if (!ok) skipped++; return ok; });
    for (const k of ENTITY) if (target[k]) for (const id in target[k]) {
      const v = target[k][id], f = from[k] && from[k][id], cur = C.project[k] && C.project[k][id];
      let keep = v;
      if (C.isPatch(v)) { if (!cur) { skipped++; continue; } const ops = keepOps(v, f, cur); if (!ops.length) continue; keep = { $p: ops }; }
      else if (v === null) {
        if (!cur) continue;
        if (k === 'tracks' && Object.values(C.project.clips).some((c) => c.trackId === id && !(target.clips && target.clips[c.id] === null))) { skipped++; continue; }
      }
      (out[k] = out[k] || {})[id] = keep; any = true;
    }
    if (target.trackOrder) { if (!from.trackOrder || same(C.project.trackOrder, from.trackOrder)) out.trackOrder = target.trackOrder; else out.orderHint = target.trackOrder; any = true; }
    if (target.settings) {
      if (C.isPatch(target.settings)) { const ops = keepOps(target.settings, from.settings, C.project.settings); if (ops.length) { out.settings = { $p: ops }; any = true; } }
      else { out.settings = target.settings; any = true; }
    }
    if (target.range !== undefined) { if (from.range === undefined || same(C.project.range || null, from.range || null)) { out.range = target.range; any = true; } else skipped++; }
    if (target.name !== undefined) { if (from.name === undefined || C.project.name === from.name) { out.name = target.name; any = true; } else skipped++; }
    return { d: any ? out : null, skipped };
  }
  C._stillMine = stillMine;

  // ---------- transactions ----------
  C.history = { undo: [], redo: [] };
  C.begin = () => { if (!C._txn) C._txn = C.deep(C.project); };
  C.live = () => { C.begin(); C.emit('change', { source: 'live' }); };
  C.commit = (label = 'Edit') => {
    if (!C._txn) { C.emit('change', { source: 'local' }); return; }
    const before = C._txn; C._txn = null;
    const d = C.diff(before, C.project);
    if (!d) { C.emit('change', { source: 'local' }); return; }
    C.history.undo.push({ label, redo: d, undo: C.invertDiff(before, d) });
    if (C.history.undo.length > 200) C.history.undo.shift();
    C.history.redo = [];
    C.markDirty();
    C.emit('change', { source: 'local', label });
  };
  C.cancel = () => { if (C._txn) { C.project = C._txn; C._txn = null; C.emit('change', { source: 'local' }); } };
  // Convenience: run fn as one undoable step
  C.act = (label, fn) => { C.begin(); const r = fn(); C.commit(label); return r; };

  const kept = (n) => (n ? ` — kept ${n} change${n === 1 ? '' : 's'} someone else made since` : '');
  C.undo = () => {
    if (C._txn) C.commit();
    const e = C.history.undo.pop(); if (!e) return;
    const r = stillMine(e.undo, e.redo);
    if (r.d) C.applyDiff(C.project, r.d); C.history.redo.push(e);
    C.cleanSelection(); C.markDirty();
    C.emit('change', { source: 'undo' }); C.toast('Undo: ' + e.label + kept(r.skipped), 'info', r.skipped ? 3200 : 1400);
  };
  C.redo = () => {
    const e = C.history.redo.pop(); if (!e) return;
    const r = stillMine(e.redo, e.undo);
    if (r.d) C.applyDiff(C.project, r.d); C.history.undo.push(e);
    C.cleanSelection(); C.markDirty();
    C.emit('change', { source: 'undo' }); C.toast('Redo: ' + e.label + kept(r.skipped), 'info', r.skipped ? 3200 : 1400);
  };
  C.cleanSelection = () => { for (const id of [...C.selection]) if (!C.project.clips[id]) C.selection.delete(id); };

  // remote diffs (collaboration) — keep open transaction base consistent
  C.applyRemote = (d) => {
    C.applyDiff(C.project, d);
    if (C._txn) C.applyDiff(C._txn, d);
    C.cleanSelection();
    C.markDirty(true);
    C.emit('change', { source: 'remote' });
  };

  // ---------- persistence ----------
  C.serialize = () => {
    const p = C.deep(C.project);
    for (const id in p.media) { const m = p.media[id]; m.path = C.mediaPath(C.project.media[id]) || m.path; }
    return JSON.stringify({ app: 'cutroom', version: 2, savedAt: new Date().toISOString(), project: p, ui: { pps: C.UI.pps, playhead: C.UI.playhead } }, null, 1);
  };
  C.loadProjectData = (text, filePath = null) => {
    const data = typeof text === 'string' ? JSON.parse(text) : text;
    if (!data || data.app !== 'cutroom' || !data.project) throw new Error('Not a Cutroom project file');
    const p = data.project;
    p.tracks = p.tracks || {}; p.trackOrder = p.trackOrder || Object.keys(p.tracks); p.clips = p.clips || {};
    p.media = p.media || {}; p.markers = p.markers || {}; p.settings = Object.assign({ aspect: '16:9', width: 1920, height: 1080, fps: 30, bg: '#000000' }, p.settings);
    for (const id in p.clips) {
      const c = p.clips[id];
      c.t = Object.assign(C.defaultTransform(), c.t); c.fx = Object.assign(C.defaultFx(), c.fx);
      c.anim = Object.assign({ in: 'none', out: 'none', dur: 0.5 }, c.anim);
      if (c.kind === 'text') c.text = Object.assign(C.defaultText(), c.text);
      c.effects = c.effects || []; c.kf = c.kf || {}; c.blend = c.blend || 'source-over'; c.masks = c.masks || []; c.styles = c.styles || {};
    }
    C.project = p;
    C.history = { undo: [], redo: [] }; C._txn = null;
    C.selection.clear();
    C.UI.filePath = filePath; C.UI.dirty = false;
    if (data.ui) { C.UI.pps = data.ui.pps || C.UI.pps; C.UI.playhead = data.ui.playhead || 0; }
    for (const k in C.MR) delete C.MR[k];
    return p;
  };

  C.markDirty = (remote = false) => { C.UI.dirty = true; C.emit('dirty'); C.scheduleAutosave(); };
  C.scheduleAutosave = C.debounce(() => {
    const payload = JSON.stringify({ filePath: C.UI.filePath, dirty: C.UI.dirty, data: C.serialize() });
    window.native.autosaveSave(payload).catch(() => {});
  }, 900);
})(window.C);
