/* Cutroom — more smart tools: split a long video at every scene change (with a preview of each scene), and even
   out the volume of all your clips to a streaming loudness target. Both run on this computer with FFmpeg. */
(function (C) {
  const N = window.native, S = C.smart, esc = C.esc, clamp = C.clamp;
  const srcOf = (c) => { const m = C.mediaOf(c); return m ? (C.voice && C.voice.processedPath && C.voice.processedPath(c)) || C.mediaPath(m) : null; };
  const fmtT = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(1).padStart(4, '0')}`; };
  const dB = (g) => (g >= 0 ? '+' : '−') + Math.abs(g).toFixed(1) + ' dB';

  // ---------- scenes ----------
  const sceneCache = new Map();
  const scenesOf = async (c, th) => {
    const src = srcOf(c); if (!src) return [];
    const sp = c.speed || 1, inS = c.in || 0, dur = c.duration * sp;
    const key = `${src}|${inS.toFixed(2)}|${dur.toFixed(2)}|${th}`;
    if (!sceneCache.has(key)) sceneCache.set(key, N.scenes({ path: src, start: inS, dur, threshold: th }).then((r) => (r && r.times) || []));
    const ts = await sceneCache.get(key);
    const out = []; for (const t of ts) { const tl = c.start + t / sp; if (tl > c.start + 0.25 && tl < C.clipEnd(c) - 0.25 && (!out.length || tl - out[out.length - 1].t > 0.3)) out.push({ t: tl, src: inS + t }); }
    return out;
  };
  S.scenes = async () => {
    let vids = C.selectedClips().filter((c) => c.kind === 'video' && !c.freeze);
    if (!vids.length) vids = C.allClips().filter((c) => c.kind === 'video' && !c.freeze && !(C.project.tracks[c.trackId] || {}).locked);
    if (!vids.length) { C.toast('Add or select a video clip first', 'info'); return; }
    const P = Object.assign({ level: 'normal', mode: 'split' }, (() => { try { return JSON.parse(localStorage.getItem('cutroom.scenes') || '{}'); } catch (_) { return {}; } })());
    const LEVEL = { few: 0.45, normal: 0.32, many: 0.2 };
    const { el, close } = C.modal(`<div class="modal-head"><h2>🎞️ Split at scene changes</h2><button class="icon-btn" data-close>${C.icon('x')}</button></div>
      <div class="modal-body sm-body">
        <p class="hint" style="margin-top:0">Finds every cut and camera change in <b>${esc(vids.map((c) => c.name).join(', '))}</b> and splits there — perfect for long recordings, highlight reels and screen captures. Linked sound is split too.</p>
        <div class="sc-strip" id="scStrip"><div class="sc-wait">Watching the video…</div></div>
        <div class="sm-legend"><b id="scStat" style="margin-left:auto">Watching…</b></div>
        <div class="cap-row"><label>Sensitivity</label><div class="seg" id="scLevel">${[['few', 'Only big changes'], ['normal', 'Normal'], ['many', 'Every little change']].map(([k, l]) => `<button data-l="${k}" class="${k === P.level ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <div class="cap-row"><label>Then</label><div class="seg" id="scMode">${[['split', '✂️ Split the clips'], ['markers', '📍 Just add markers']].map(([k, l]) => `<button data-m="${k}" class="${k === P.mode ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      </div>
      <div class="modal-foot"><span class="hint">Undo brings it all back (Ctrl+Z).</span><span style="flex:1"></span><button class="btn" data-close>Cancel</button><button class="btn primary" id="scGo" disabled>Split</button></div>`, { cls: 'wide' });
    const stripEl = el.querySelector('#scStrip'), stat = el.querySelector('#scStat'), go = el.querySelector('#scGo');
    let found = null, run = 0;
    const label = () => { const n = found ? found.reduce((a, f) => a + f.cuts.length, 0) : 0; go.disabled = !n; go.textContent = !n ? (P.mode === 'split' ? 'Split' : 'Add markers') : P.mode === 'split' ? `✂️ Split into ${n + found.filter((f) => f.cuts.length).length} scenes` : `📍 Add ${n} markers`; };
    const draw = () => {
      stripEl.innerHTML = '';
      const all = found.flatMap((f) => [{ t: f.c.start, src: f.c.in || 0, c: f.c, first: true }, ...f.cuts.map((x) => Object.assign({ c: f.c }, x))]);
      for (const s of all.slice(0, 60)) {
        const m = C.mediaOf(s.c); const img = m && C.thumbAt ? C.thumbAt(m.id, s.src + 0.15) : null;
        const tile = C.h(`<button class="sc-tile ${s.first ? 'first' : ''}" data-t="${s.t}"><span class="sc-img"></span><small>${fmtT(s.t)}</small></button>`);
        if (img) { const cv = document.createElement('canvas'); cv.width = 128; cv.height = 72; const x = cv.getContext('2d'); try { const k = Math.max(128 / (img.width || 128), 72 / (img.height || 72)); x.drawImage(img, (128 - img.width * k) / 2, (72 - img.height * k) / 2, img.width * k, img.height * k); } catch (_) {} tile.querySelector('.sc-img').appendChild(cv); }
        tile.onclick = () => C.engine.seek(+tile.dataset.t);
        stripEl.appendChild(tile);
      }
      if (all.length > 60) stripEl.appendChild(C.h(`<div class="sc-more">+${all.length - 60} more</div>`));
      const n = found.reduce((a, f) => a + f.cuts.length, 0);
      stat.textContent = n ? `${n} scene change${n > 1 ? 's' : ''} found` : 'No scene changes found — try "Every little change"';
      label();
    };
    const analyse = async () => {
      const my = ++run; found = null; go.disabled = true; stat.textContent = 'Watching…';
      stripEl.innerHTML = '<div class="sc-wait"><i class="sc-spin"></i>Watching the video for cuts…</div>';
      const r = await Promise.all(vids.map(async (c) => ({ c, cuts: await scenesOf(c, LEVEL[P.level]) })));
      if (my !== run) return; found = r; draw();
    };
    el.querySelectorAll('#scLevel [data-l]').forEach((b) => (b.onclick = () => { P.level = b.dataset.l; el.querySelectorAll('#scLevel [data-l]').forEach((x) => x.classList.toggle('on', x === b)); analyse(); }));
    el.querySelectorAll('#scMode [data-m]').forEach((b) => (b.onclick = () => { P.mode = b.dataset.m; el.querySelectorAll('#scMode [data-m]').forEach((x) => x.classList.toggle('on', x === b)); label(); }));
    go.onclick = () => {
      try { localStorage.setItem('cutroom.scenes', JSON.stringify(P)); } catch (_) {}
      const n = S.applyScenes(found, P.mode); close();
      C.toast(P.mode === 'split' ? `🎞️ Split into ${n} pieces at the scene changes` : `📍 Added ${n} scene markers`, 'ok', 2600);
    };
    label(); analyse();
  };
  // split each clip (and the sound linked to it) at its own scene changes — or just mark them
  S.applyScenes = (found, mode = 'split') => {
    let n = 0;
    C.act(mode === 'split' ? 'Split at scene changes' : 'Mark scene changes', () => {
      for (const f of found) {
        if (mode === 'markers') { for (const x of f.cuts) { const id = C.uid('k_'); C.project.markers[id] = { id, t: +x.t.toFixed(4), label: 'Scene', color: '#7c5cff' }; n++; } continue; }
        let pieces = C.expandGroups([f.c.id]).map(C.getClip).filter(Boolean);
        for (const x of f.cuts) {
          const t = C.snapTime ? C.snapTime(x.t) : x.t;
          const made = pieces.filter((p) => t > p.start + 1e-3 && t < C.clipEnd(p) - 1e-3).map((p) => C.ops.split(p, t)).filter(Boolean);
          C.ops.regroup(made); pieces = pieces.concat(made); if (made.length) n++;
        }
        n++;
      }
    });
    return n;
  };

  // ---------- loudness ----------
  const loudCache = new Map();
  const loudOf = (c) => {
    const src = srcOf(c); if (!src) return Promise.resolve(null);
    const sp = c.speed || 1, inS = c.freeze ? 0 : c.in || 0, dur = c.duration * sp, key = `${src}|${inS.toFixed(2)}|${dur.toFixed(2)}`;
    if (!loudCache.has(key)) loudCache.set(key, N.loudness({ path: src, start: inS, dur }).catch(() => null));
    return loudCache.get(key);
  };
  const TARGETS = [[-14, 'Loud & clear', 'YouTube · TikTok · Instagram'], [-16, 'Balanced', 'podcasts · voice-overs'], [-20, 'Gentle', 'calm, cinematic']];
  S.loudness = async () => {
    let base = C.selectedClips(); if (!base.length) base = C.allClips().filter((c) => !(C.project.tracks[c.trackId] || {}).muted);
    const list = S.listenClips(base);
    if (!list.length) { C.toast('There are no clips with sound', 'info'); return; }
    const P = Object.assign({ target: -14, protect: true, under: true }, (() => { try { return JSON.parse(localStorage.getItem('cutroom.loud') || '{}'); } catch (_) { return {}; } })());
    const { el, close } = C.modal(`<div class="modal-head"><h2>🔊 Even out volume</h2><button class="icon-btn" data-close>${C.icon('x')}</button></div>
      <div class="modal-body sm-body">
        <p class="hint" style="margin-top:0">Measures how loud every clip really sounds (the same way YouTube and Spotify do) and sets each clip's volume so they all match — no more reaching for the volume knob between clips.</p>
        <div class="ld-targets" id="ldT">${TARGETS.map(([v, n, d]) => `<button data-v="${v}" class="${v === P.target ? 'on' : ''}"><b>${n}</b><small>${v} LUFS · ${d}</small></button>`).join('')}</div>
        <div class="ld-opts"><label class="ph-chk"><input type="checkbox" id="ldUnder" ${P.under ? 'checked' : ''}> Keep music 12 dB under voices</label><label class="ph-chk"><input type="checkbox" id="ldProtect" ${P.protect ? 'checked' : ''}> Never push a clip so loud it distorts</label></div>
        <div class="ld-list" id="ldList"></div>
      </div>
      <div class="modal-foot"><span class="hint">Undo puts the old volumes back (Ctrl+Z).</span><span style="flex:1"></span><button class="btn" data-close>Cancel</button><button class="btn primary" id="ldGo" disabled>Listening…</button></div>`, { cls: 'wide' });
    const listEl = el.querySelector('#ldList'), go = el.querySelector('#ldGo');
    // standalone audio files are usually music; voiceovers and sound that came with a video are voices
    const looksLikeMusic = (c) => c.kind === 'audio' && !c.group && !/voice|vo\b|narrat|speech|podcast/i.test(c.name || '') && ((C.project.tracks[c.trackId] || {}).name || '') !== 'Voiceover';
    const rows = list.map((c) => ({ c, on: true, r: undefined, music: looksLikeMusic(c) }));
    const plan = (row) => {
      const r = row.r; if (!r || r.lufs == null || r.lufs < -60) return null;
      let g = P.target - (row.music && P.under ? 12 : 0) - r.lufs; let capped = false;
      if (P.protect && r.peak != null && g > -1 - r.peak) { g = -1 - r.peak; capped = true; }
      let v = Math.pow(10, g / 20); if (v > 2) { v = 2; capped = true; }
      return { g: 20 * Math.log10(Math.max(v, 1e-4)), v: clamp(v, 0, 2), capped };
    };
    const render = () => {
      listEl.innerHTML = '';
      for (const row of rows) {
        const p = plan(row), cur = row.c.volume ?? 1;
        const meter = row.r && row.r.lufs != null ? clamp((row.r.lufs + 40) / 36, 0, 1) : 0, tgt = clamp((P.target + 40) / 36, 0, 1);
        const st = row.r === undefined ? '<span class="muted">Listening…</span>' : !p ? '<span class="muted">Silent — left alone</span>' : `<b>${row.r.lufs.toFixed(1)}</b> LUFS → <b class="${p.g >= 0 ? 'up' : 'down'}">${dB(p.g)}</b> <span class="muted">(${Math.round(cur * 100)}% → ${Math.round(p.v * 100)}%)</span>${p.capped ? ' <span class="ld-cap" data-tip="Held back so it doesn’t distort">⚠ limited</span>' : ''}`;
        const rt = clamp((P.target - (row.music && P.under ? 12 : 0) + 40) / 36, 0, 1);
        const r = C.h(`<div class="ld-row ${row.on ? '' : 'off'}"><input type="checkbox" ${row.on ? 'checked' : ''}><span class="ld-name">${esc(row.c.name)}</span><button class="ld-role ${row.music ? 'music' : ''}" data-tip="Click to switch">${row.music ? '🎵 Music' : '🎤 Voice'}</button><span class="ld-meter"><i style="width:${meter * 100}%"></i><em style="left:${(P.under ? rt : tgt) * 100}%"></em></span><span class="ld-st">${st}</span></div>`);
        r.querySelector('input').onchange = (e) => { row.on = e.target.checked; render(); };
        r.querySelector('.ld-role').onclick = () => { row.music = !row.music; render(); };
        listEl.appendChild(r);
      }
      const n = rows.filter((x) => x.on && plan(x)).length;
      go.disabled = !n; go.textContent = rows.some((x) => x.r === undefined) ? 'Listening…' : n ? `🔊 Match ${n} clip${n > 1 ? 's' : ''}` : 'Nothing to change';
    };
    el.querySelectorAll('#ldT [data-v]').forEach((b) => (b.onclick = () => { P.target = +b.dataset.v; el.querySelectorAll('#ldT [data-v]').forEach((x) => x.classList.toggle('on', x === b)); render(); }));
    el.querySelector('#ldProtect').onchange = (e) => { P.protect = e.target.checked; render(); };
    el.querySelector('#ldUnder').onchange = (e) => { P.under = e.target.checked; render(); };
    go.onclick = () => {
      try { localStorage.setItem('cutroom.loud', JSON.stringify(P)); } catch (_) {}
      const todo = rows.filter((x) => x.on).map((x) => [x.c, plan(x)]).filter(([, p]) => p);
      C.act('Even out volume', () => { for (const [c, p] of todo) { const live = C.getClip(c.id); if (live) live.volume = +p.v.toFixed(3); } });
      close(); C.toast(`🔊 ${todo.length} clip${todo.length > 1 ? 's' : ''} evened out — voices at ${P.target} LUFS`, 'ok', 2600);
      if (C.inspector) C.inspector.render(true);
    };
    render();
    // measure a few at a time so long projects don't spawn dozens of FFmpegs at once
    let i = 0; const worker = async () => { while (i < rows.length) { const row = rows[i++]; row.r = (await loudOf(row.c)) || { lufs: null }; render(); } };
    await Promise.all([worker(), worker(), worker()]);
  };

  S.TOOLS.push(
    { id: 'scenes', ico: '🎞️', name: 'Split at scene changes', text: 'Find every cut in a long video and split there', run: () => S.scenes() },
    { id: 'loudness', ico: '🔊', name: 'Even out volume', text: 'Make every clip equally loud — streaming-ready', run: () => S.loudness() },
  );
})(window.C);
