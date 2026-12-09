/* Cutroom — automatic captions. FFmpeg's built-in speech-to-text (whisper) listens to your clips on this computer,
   then the words become animated caption clips that highlight each word as it's spoken. */
(function (C) {
  const N = window.native; const CP = (C.captions = {});
  const esc = C.esc;

  // ---------- styles ----------
  CP.STYLES = [
    { id: 'pop', name: 'Bold pop', anim: 'pop', hl: '#ffe14d', words: 3, text: { font: 'Arial Black', size: 92, uppercase: true, color: '#ffffff', strokeWidth: 10, strokeColor: '#000000', shadow: 0.6, bold: false } },
    { id: 'karaoke', name: 'Karaoke', anim: 'karaoke', hl: '#19d3c5', words: 5, text: { font: 'Segoe UI', size: 78, bold: true, color: '#ffffff', strokeWidth: 7, strokeColor: '#000000', shadow: 0.5 } },
    { id: 'box', name: 'Highlight box', anim: 'box', hl: '#7c5cff', words: 4, text: { font: 'Arial Black', size: 80, uppercase: true, color: '#ffffff', strokeWidth: 6, strokeColor: '#000000', shadow: 0.4, bold: false } },
    { id: 'bounce', name: 'Bounce', anim: 'bounce', hl: '#ff4f9a', words: 3, text: { font: 'Arial Black', size: 88, color: '#ffffff', strokeWidth: 9, strokeColor: '#1a0012', shadow: 0.5, bold: false } },
    { id: 'glow', name: 'Neon glow', anim: 'glow', hl: '#19d3c5', words: 4, text: { font: 'Bahnschrift', size: 82, bold: true, color: '#e8fffd', strokeWidth: 0, shadow: 0, glow: 30, glowColor: '#19d3c5' } },
    { id: 'underline', name: 'Underline', anim: 'underline', hl: '#ffb547', words: 5, text: { font: 'Segoe UI', size: 74, bold: true, color: '#ffffff', strokeWidth: 6, strokeColor: '#000000', shadow: 0.5 } },
    { id: 'typewriter', name: 'Typewriter', anim: 'typewriter', hl: '#ffffff', words: 6, text: { font: 'Consolas', size: 60, bold: true, color: '#ffffff', strokeWidth: 0, shadow: 0, bg: '#000000', bgOpacity: 0.65, bgStyle: 'pill' } },
    { id: 'rise', name: 'Rise up', anim: 'rise', hl: '#3ee08f', words: 4, text: { font: 'Segoe UI', size: 80, bold: true, color: '#ffffff', strokeWidth: 8, strokeColor: '#000000', shadow: 0.5 } },
    { id: 'zoom', name: 'Punch zoom', anim: 'zoom', hl: '#3ee08f', words: 2, text: { font: 'Impact', size: 104, uppercase: true, color: '#ffffff', strokeWidth: 9, strokeColor: '#000000', shadow: 0.6, bold: false } },
    { id: 'classic', name: 'Classic subtitles', anim: 'classic', hl: '#ffffff', words: 8, text: { font: 'Segoe UI', size: 54, bold: false, color: '#ffffff', strokeWidth: 0, shadow: 0, bg: '#000000', bgOpacity: 0.7, bgStyle: 'pill' } },
  ];
  CP.HL = ['#ffe14d', '#19d3c5', '#7c5cff', '#ff4f9a', '#3ee08f', '#ffb547', '#4dd4ff', '#ffffff'];
  CP.LANGS = [['en', 'English'], ['auto', 'Detect automatically'], ['es', 'Spanish'], ['fr', 'French'], ['de', 'German'], ['pt', 'Portuguese'], ['it', 'Italian'], ['nl', 'Dutch'], ['pl', 'Polish'], ['tr', 'Turkish'], ['ru', 'Russian'], ['uk', 'Ukrainian'], ['ar', 'Arabic'], ['hi', 'Hindi'], ['ja', 'Japanese'], ['ko', 'Korean'], ['zh', 'Chinese'], ['id', 'Indonesian'], ['vi', 'Vietnamese'], ['sv', 'Swedish']];
  const LS = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } };
  const SS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  const styleOf = (id) => CP.STYLES.find((s) => s.id === id) || CP.STYLES[0];

  // ---------- words & timing ----------
  const JUNK = /^\s*[\[(（【]?\s*(blank[_ ]audio|music|applause|laughter|silence|inaudible|no speech|sound|noise)[^\])）】]*[\])）】]?\s*$|^[\s♪♫*.\-–—]*$/i;
  const FILLER = /^(um+|uh+|uhm+|erm+|hmm+|ah+|eh+|mm+)[,.!?…]*$/i;
  const norm = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, '');
  // segments [{start,end,text}] (seconds on the timeline) -> words [{w,s,e}]
  CP.wordsFromSegments = (segments, { fillers = false } = {}) => {
    const segs = segments.filter((g) => g.text && !JUNK.test(g.text) && g.end > g.start).sort((a, b) => a.start - b.start);
    const out = []; let prevTok = [];
    for (const g of segs) {
      let toks = g.text.replace(/\[[^\]]*\]|\([^)]*music[^)]*\)/gi, ' ').split(/\s+/).filter(Boolean);
      // whisper sometimes repeats the end of the last chunk at the start of the next one — drop the repeat
      const pn = prevTok.map(norm), tn = toks.map(norm);
      for (let k = Math.min(4, pn.length, tn.length); k >= 1; k--) { if (pn.slice(-k).join(' ') === tn.slice(0, k).join(' ') && g.start - (out.length ? out[out.length - 1].e : -9) < 1.5) { toks = toks.slice(k); break; } }
      if (!toks.length) continue;
      prevTok = toks;
      const wt = toks.map((t) => Math.max(1, norm(t).length) + 1.2 + (/[.!?…]$/.test(t) ? 3 : /[,;:]$/.test(t) ? 1.5 : 0));
      const tot = wt.reduce((a, b) => a + b, 0), span = g.end - g.start;
      let t = Math.max(g.start, out.length ? out[out.length - 1].e : -1);
      const scale = (g.end - t) / span || 1;
      toks.forEach((w, i) => { const d = (span * scale * wt[i]) / tot; const s0 = t, e0 = t + d; t = e0; if (!fillers && FILLER.test(w)) return; out.push({ w, s: +s0.toFixed(3), e: +Math.max(s0 + 0.06, e0 - 0.02).toFixed(3) }); });
    }
    return out;
  };
  // split words into captions
  CP.chunk = (words, max = 3) => {
    const out = []; let cur = [];
    const flush = () => { if (cur.length) out.push(cur); cur = []; };
    words.forEach((w, i) => {
      cur.push(w);
      const next = words[i + 1];
      const chars = cur.reduce((a, x) => a + x.w.length + 1, 0);
      if (!next || cur.length >= max || /[.!?…]$/.test(w.w) || (/[,;:]$/.test(w.w) && cur.length >= Math.ceil(max / 2)) || next.s - w.e > 0.6 || w.e - cur[0].s > 3.2 || chars > (max <= 4 ? 26 : 42)) flush();
    });
    flush(); return out;
  };
  // break a caption's words into 1–2 balanced lines
  const lineup = (ws, max) => {
    const s = ws.map((w) => w.w); const len = s.join(' ').length;
    if (s.length < 3 || len <= (max <= 4 ? 16 : 30)) return s.join(' ');
    let best = 1, bd = 1e9; for (let i = 1; i < s.length; i++) { const d = Math.abs(s.slice(0, i).join(' ').length - s.slice(i).join(' ').length); if (d < bd) { bd = d; best = i; } }
    return s.slice(0, best).join(' ') + '\n' + s.slice(best).join(' ');
  };
  // words for drawing: the caption's own timings, re-spread if the text was edited
  CP.wordsFor = (c) => {
    const cap = c.caption; const toks = String(c.text.content || '').split(/\s+/).filter(Boolean);
    const ws = cap.words || [];
    if (ws.length === toks.length) return ws;
    const s0 = ws.length ? ws[0].s : 0, e0 = ws.length ? ws[ws.length - 1].e : c.duration; const span = Math.max(0.2, e0 - s0);
    const wt = toks.map((t) => t.length + 1.2), tot = wt.reduce((a, b) => a + b, 0) || 1; let t = s0;
    return toks.map((w, i) => { const d = (span * wt[i]) / tot; const r = { w, s: t, e: t + d }; t += d; return r; });
  };

  // ---------- building caption clips ----------
  const POS = { bottom: 0.8, middle: 0.5, top: 0.18 };
  // a caption clip, placed exactly (no track hunting)
  const mkCap = (text, start, dur, track) => {
    const c = C.makeClip({ kind: 'text', name: 'Caption', start: +start.toFixed(3), duration: +Math.max(0.2, dur).toFixed(3), text: Object.assign(C.defaultText(), text), anim: { in: 'none', out: 'none', dur: 0.3 } });
    c.trackId = track; C.project.clips[c.id] = c; return c;
  };
  CP.build = (words, opts) => {
    const st = styleOf(opts.style); const max = opts.words || st.words;
    const chunks = CP.chunk(words, max);
    const group = opts.group || C.uid('cg_');
    const tid = C.addTrack('video', 0); C.renumberTracks(); C.project.tracks[tid].name = 'Captions';
    const made = [];
    chunks.forEach((ws, i) => {
      const start = ws[0].s, next = chunks[i + 1] ? chunks[i + 1][0].s : null;
      let end = Math.max(ws[ws.length - 1].e + 0.15, start + 0.35);
      if (next != null) end = next - end < 0.6 ? next : Math.min(end + 0.1, next); // no flicker between close captions
      const c = mkCap(Object.assign({}, st.text, { content: lineup(ws, max), uppercase: opts.uppercase ?? st.text.uppercase ?? false }), start, end - start, tid);
      c.t.y = POS[opts.position || 'bottom'] ?? 0.8;
      if (opts.size) c.text.size = Math.round(st.text.size * opts.size);
      c.caption = { group, anim: st.anim, style: st.id, hl: opts.hl || st.hl, words: ws.map((w) => ({ w: w.w, s: +(w.s - start).toFixed(3), e: +(w.e - start).toFixed(3) })), max };
      made.push(c);
    });
    return { group, clips: made, track: tid };
  };
  CP.groupClips = (g) => C.allClips().filter((c) => c.caption && c.caption.group === g).sort((a, b) => a.start - b.start);
  CP.allWords = (g) => CP.groupClips(g).flatMap((c) => CP.wordsFor(c).map((w) => ({ w: w.w, s: c.start + w.s, e: c.start + w.e })));
  // apply a look to every caption in a group
  CP.restyle = (g, styleId, extra = {}) => {
    const st = styleOf(styleId);
    for (const c of CP.groupClips(g)) {
      const keep = { content: c.text.content, size: extra.keepSize ? c.text.size : undefined };
      c.text = Object.assign(C.defaultText(), st.text, { content: keep.content }, extra.keepSize ? { size: keep.size } : {}, extra.uppercase != null ? { uppercase: extra.uppercase } : {});
      Object.assign(c.caption, { anim: st.anim, style: st.id, hl: extra.hl || st.hl });
    }
  };
  CP.regroup = (g, max, wordsOverride = null) => {
    const list = CP.groupClips(g); if (!list.length) return null;
    const ref = list[0]; const words = wordsOverride || CP.allWords(g); const track = ref.trackId;
    max = max || ref.caption.max || 4;
    const look = { text: C.deep(ref.text), cap: C.deep(ref.caption), y: ref.t.y };
    for (const c of list) delete C.project.clips[c.id];
    const chunks = CP.chunk(words, max); const made = [];
    chunks.forEach((ws, i) => {
      const start = ws[0].s, next = chunks[i + 1] ? chunks[i + 1][0].s : null;
      let end = Math.max(ws[ws.length - 1].e + 0.15, start + 0.35); if (next != null) end = next - end < 0.6 ? next : Math.min(end + 0.1, next);
      const c = mkCap(Object.assign({}, look.text, { content: lineup(ws, max) }), start, end - start, track); c.t.y = look.y;
      c.caption = Object.assign({}, look.cap, { words: ws.map((w) => ({ w: w.w, s: +(w.s - start).toFixed(3), e: +(w.e - start).toFixed(3) })), max });
      made.push(c);
    });
    return made;
  };
  // after cutting time out of the video: drop words that were cut, slide the rest (remap: old time -> new time or null)
  CP.remapAll = (remap) => {
    const groups = new Set(C.allClips().filter((c) => c.caption).map((c) => c.caption.group));
    for (const g of groups) {
      const ws = CP.allWords(g).map((w) => { const s = remap(w.s), e = remap(w.e); return s == null || e == null ? null : { w: w.w, s, e: Math.max(s + 0.05, e) }; }).filter(Boolean);
      if (ws.length) CP.regroup(g, null, ws); else CP.groupClips(g).forEach((c) => delete C.project.clips[c.id]);
    }
  };
  // .srt for YouTube & co.
  CP.toSRT = (g) => {
    const f = (t) => { const ms = Math.max(0, Math.round(t * 1000)); const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
    return CP.groupClips(g).map((c, i) => `${i + 1}\n${f(c.start)} --> ${f(C.clipEnd(c))}\n${c.text.content.replace(/\n/g, ' ')}\n`).join('\n');
  };

  // ---------- which clips to listen to ----------
  CP.sources = () => {
    const tr = (c) => C.project.tracks[c.trackId] || {};
    return C.allClips().filter((c) => !c.muted && !tr(c).muted && !tr(c).hidden && ((c.kind === 'audio') || (c.kind === 'video' && !c.audioDetached && C.hasAudio(c)))).sort((a, b) => a.start - b.start);
  };

  // ---------- animated style previews ----------
  const SAMPLE = [['THIS', 0.05, 0.35], ['IS', 0.35, 0.55], ['HOW', 0.55, 0.9], ['IT', 0.9, 1.05], ['LOOKS', 1.05, 1.6]];
  function previewClip(st, hl) {
    const ws = SAMPLE.map(([w, s, e]) => ({ w: st.text.uppercase ? w : w.toLowerCase().replace(/^./, (x) => x.toUpperCase()), s, e }));
    return { id: 'pv', kind: 'text', duration: 2.1, text: Object.assign(C.defaultText(), st.text, { content: ws.slice(0, 3).map((w) => w.w).join(' ') + '\n' + ws.slice(3).map((w) => w.w).join(' '), size: st.text.size }), caption: { anim: st.anim, hl: hl || st.hl, words: ws } };
  }
  let pvRaf = 0; const pvs = new Set();
  function pvLoop(now) {
    pvRaf = 0; let alive = 0;
    for (const p of pvs) {
      if (!p.cv.isConnected) { pvs.delete(p); continue; } alive++;
      const x = p.cx; const W = p.cv.width, H = p.cv.height; const local = ((now / 1000) % 2.4);
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H);
      const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#2a3446'); g.addColorStop(1, '#141820'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      const ms = C.contentSize(p.clip, 1920, 1080, x); const k = Math.min((W * 0.9) / ms.w, (H * 0.8) / ms.h, 0.6);
      x.save(); x.translate(W / 2, H / 2); x.scale(k, k); C.textFX.draw(x, p.clip, ms, 1, local); x.restore();
    }
    if (alive) pvRaf = requestAnimationFrame(pvLoop);
  }
  CP.preview = (cv, st, hl) => { cv.width = 260; cv.height = 140; pvs.add({ cv, cx: cv.getContext('2d'), clip: previewClip(st, hl) }); if (!pvRaf) pvRaf = requestAnimationFrame(pvLoop); };
  const styleGrid = (cur, hl, onPick) => {
    const g = C.h(`<div class="cap-styles">${CP.STYLES.map((s) => `<button class="cap-style ${s.id === cur ? 'on' : ''}" data-s="${s.id}"><canvas></canvas><span>${esc(s.name)}</span></button>`).join('')}</div>`);
    g.querySelectorAll('[data-s]').forEach((b) => { CP.preview(b.querySelector('canvas'), styleOf(b.dataset.s), hl && b.dataset.s === cur ? hl : null); b.onclick = () => { g.querySelectorAll('.cap-style').forEach((x) => x.classList.toggle('on', x === b)); onPick(b.dataset.s); }; });
    return g;
  };

  // ---------- install the speech model ----------
  const fmtMB = (b) => (b / 1048576).toFixed(0) + ' MB';
  let progressCb = null; N.onCaptionsProgress && N.onCaptionsProgress((p) => progressCb && progressCb(p));

  // ---------- the Auto captions window ----------
  CP.open = async (opts = {}) => {
    if (C.mode !== 'video') C.setMode('video');
    const sources = CP.sources();
    if (!sources.length) { C.toast('Add a video or audio clip with speech first', 'info', 3000); return; }
    const sel = new Set(C.selectedClips().flatMap((c) => [c, ...C.allClips().filter((x) => c.group && x.group === c.group)]).map((c) => c.id));
    const st0 = await N.captionsStatus().catch(() => ({ ok: false }));
    const prefs = Object.assign({ style: 'pop', lang: 'en', model: 'base', words: 0, position: 'bottom', hl: null, fillers: false, uppercase: null }, LS('cutroom.captions', {}));
    const picked = new Set(sources.filter((c) => !sel.size || sel.has(c.id)).map((c) => c.id)); if (!picked.size) sources.forEach((c) => picked.add(c.id));
    const { el, close } = C.modal(`<div class="modal-head"><h2>✨ Auto captions</h2><button class="icon-btn" data-close>${C.icon('x')}</button></div>
      <div class="modal-body cap-body">
        ${st0.ok ? '' : `<div class="fw-row warn"><span>This copy of Cutroom's FFmpeg can't listen to speech. Install the latest Cutroom to get auto captions.</span></div>`}
        <div class="cap-grid">
          <div>
            <div class="section-title"><span>Style</span></div>
            <div id="capStyles"></div>
            <div class="cap-row"><label>Highlight</label><div class="cap-sw">${CP.HL.map((h) => `<button data-hl="${h}" style="background:${h}"></button>`).join('')}<input type="color" id="capHl"></div></div>
          </div>
          <div>
            <div class="section-title"><span>Listen to</span></div>
            <div class="cap-src">${sources.map((c) => `<label class="ph-chk"><input type="checkbox" value="${c.id}" ${picked.has(c.id) ? 'checked' : ''}> ${c.kind === 'audio' ? '🔊' : '🎬'} ${esc(c.name)} <small class="muted">${C.fmtDur(c.duration)}</small></label>`).join('')}</div>
            <div class="cap-row"><label>Language</label><select class="select compact" id="capLang">${CP.LANGS.map(([k, l]) => `<option value="${k}" ${k === prefs.lang ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
            <div class="cap-row"><label>Accuracy</label><div class="seg" id="capModel">${Object.entries((st0.models) || { tiny: { label: 'Fast' }, base: { label: 'Balanced' }, small: { label: 'Accurate' } }).map(([k, m]) => `<button data-m="${k}" class="${k === prefs.model ? 'on' : ''}" title="${esc(m.note || '')}">${esc(m.label)}</button>`).join('')}</div></div>
            <div class="cap-row"><label>Words at once</label><input type="range" min="1" max="8" step="1" id="capWords"><span id="capWordsV" class="muted"></span></div>
            <div class="cap-row"><label>Position</label><div class="seg" id="capPos">${[['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']].map(([k, l]) => `<button data-p="${k}" class="${k === prefs.position ? 'on' : ''}">${l}</button>`).join('')}</div></div>
            <label class="ph-chk" style="margin-top:8px"><input type="checkbox" id="capFill" ${prefs.fillers ? 'checked' : ''}> Keep filler words (um, uh)</label>
            <p class="hint" id="capModelNote" style="margin-top:10px"></p>
          </div>
        </div>
        <div class="cap-run" hidden><div class="cap-msg"></div><div class="jf-bar" style="display:block"><div></div></div></div>
      </div>
      <div class="modal-foot"><span class="hint">🔒 Runs on your computer — nothing is uploaded.</span><span style="flex:1"></span><button class="btn" data-close>Cancel</button><button class="btn primary" id="capGo" ${st0.ok ? '' : 'disabled'}>✨ Generate captions</button></div>`, { cls: 'wide', onClose: () => { progressCb = null; if (job) N.captionsCancel(job); } });
    let job = null, running = false;
    const P = Object.assign({}, prefs);
    const grid = el.querySelector('#capStyles');
    const renderStyles = () => { grid.innerHTML = ''; grid.appendChild(styleGrid(P.style, P.hl, (id) => { P.style = id; P.hl = null; renderStyles(); syncWords(); })); };
    const wr = el.querySelector('#capWords'), wv = el.querySelector('#capWordsV');
    const syncWords = () => { const w = P.words || styleOf(P.style).words; wr.value = w; wv.textContent = w === 1 ? '1 word' : `${w} words`; C.setRangeFill && C.setRangeFill(wr); };
    wr.oninput = () => { P.words = +wr.value; syncWords(); };
    el.querySelectorAll('[data-hl]').forEach((b) => (b.onclick = () => { P.hl = b.dataset.hl; renderStyles(); }));
    el.querySelector('#capHl').oninput = (e) => { P.hl = e.target.value; renderStyles(); };
    el.querySelectorAll('#capModel [data-m]').forEach((b) => (b.onclick = () => { P.model = b.dataset.m; el.querySelectorAll('#capModel [data-m]').forEach((x) => x.classList.toggle('on', x === b)); note(); }));
    el.querySelectorAll('#capPos [data-p]').forEach((b) => (b.onclick = () => { P.position = b.dataset.p; el.querySelectorAll('#capPos [data-p]').forEach((x) => x.classList.toggle('on', x === b)); }));
    el.querySelector('#capLang').onchange = (e) => { P.lang = e.target.value; note(); };
    el.querySelector('#capFill').onchange = (e) => { P.fillers = e.target.checked; };
    const note = () => { const m = st0.models && st0.models[P.model]; if (!m) return; const have = P.lang === 'en' ? m.en : m.multi; el.querySelector('#capModelNote').innerHTML = have ? `✓ ${esc(m.label)} speech model installed.` : `First time: Cutroom downloads the <b>${esc(m.label)}</b> speech model (${m.mb} MB, once). It stays on your computer.`; };
    renderStyles(); syncWords(); note();
    const run = el.querySelector('.cap-run'), msg = run.querySelector('.cap-msg'), bar = run.querySelector('.jf-bar div');
    const setP = (t, p) => { run.hidden = false; msg.textContent = t; bar.style.width = Math.round(C.clamp(p, 0, 1) * 100) + '%'; };
    el.querySelector('#capGo').onclick = async () => {
      if (running) return; running = true; const go = el.querySelector('#capGo'); go.disabled = true;
      SS('cutroom.captions', P);
      const list = [...el.querySelectorAll('.cap-src input:checked')].map((i) => C.getClip(i.value)).filter(Boolean);
      if (!list.length) { C.toast('Pick at least one clip to listen to', 'info'); running = false; go.disabled = false; return; }
      try {
        // 1) the speech model (once)
        const m = st0.models && st0.models[P.model];
        if (m && !(P.lang === 'en' ? m.en : m.multi)) {
          progressCb = (p) => { if (p.phase === 'download') setP(`Downloading the ${m.label} speech model… ${fmtMB(p.got)} of ${fmtMB(p.total || m.mb * 1048576)}`, p.total ? p.got / p.total : 0); };
          setP(`Downloading the ${m.label} speech model…`, 0);
          const r = await N.captionsInstall({ model: P.model, language: P.lang, id: 'install' });
          if (!r.ok) throw new Error(r.error || 'Could not download the speech model');
          m[P.lang === 'en' ? 'en' : 'multi'] = true;
        }
        // 2) listen to each clip
        const segs = [];
        for (let i = 0; i < list.length; i++) {
          const c = list[i], media = C.mediaOf(c); const src = media && C.mediaPath(media);
          if (!src) continue;
          job = 'cap' + Date.now(); const label = list.length > 1 ? ` (${i + 1} of ${list.length})` : '';
          progressCb = (p) => { if (p.id === job && p.phase === 'listen') setP(`Listening${label}… ${Math.round(p.p * 100)}%`, (i + p.p) / list.length); };
          setP(`Listening${label}…`, i / list.length);
          const inS = c.freeze ? 0 : c.in || 0, dur = c.duration * (c.speed || 1);
          const r = await N.captionsTranscribe({ path: src, start: inS, dur, language: P.lang, model: P.model, id: job });
          job = null;
          if (r.cancelled) return;
          if (!r.ok) throw new Error(r.error || 'Transcription failed');
          for (const g of r.segments) { const s = c.start + g.start / (c.speed || 1), e = c.start + g.end / (c.speed || 1); if (e <= c.start || s >= C.clipEnd(c)) continue; segs.push({ start: Math.max(c.start, s), end: Math.min(C.clipEnd(c), e), text: g.text }); }
        }
        const words = CP.wordsFromSegments(segs, { fillers: P.fillers });
        if (!words.length) { setP('No speech was found in those clips.', 1); C.toast('No speech found — try another clip or language', 'info', 4000); running = false; go.disabled = false; return; }
        setP(`Making ${words.length} words into captions…`, 1);
        let res;
        C.act('Auto captions', () => { res = CP.build(words, { style: P.style, words: P.words || 0, position: P.position, hl: P.hl, uppercase: P.uppercase }); });
        close();
        C.select(res.clips.slice(0, 1).map((c) => c.id)); C.emit('inspectTab', 'captions');
        C.toast(`✨ ${res.clips.length} captions added (${words.length} words). Change the look any time in the Captions tab.`, 'ok', 4500);
      } catch (e) { setP('⚠ ' + e.message, 1); C.toast(e.message, 'err', 5000); running = false; go.disabled = false; }
    };
    if (opts.autoStart) el.querySelector('#capGo').click();
  };

  // ---------- Captions tab in the inspector ----------
  CP.tab = (body, c, h) => {
    const g = c.caption.group; const list = CP.groupClips(g);
    const s = h.section(body, 'Caption style');
    s.appendChild(C.h(`<p class="hint" style="margin:0 0 8px">Changes here apply to all ${list.length} captions.</p>`));
    s.appendChild(styleGrid(c.caption.style, c.caption.hl, (id) => { C.act('Caption style', () => CP.restyle(g, id, { keepSize: false })); C.inspector.render(true); }));
    const sw = C.h(`<div class="cap-row"><label>Highlight</label><div class="cap-sw">${CP.HL.map((x) => `<button data-hl="${x}" class="${x === c.caption.hl ? 'on' : ''}" style="background:${x}"></button>`).join('')}<input type="color" value="${c.caption.hl}"></div></div>`);
    const setHl = (v) => { C.act('Caption highlight', () => CP.groupClips(g).forEach((x) => { x.caption.hl = v; })); C.inspector.render(true); };
    sw.querySelectorAll('[data-hl]').forEach((b) => (b.onclick = () => setHl(b.dataset.hl))); sw.querySelector('input').onchange = (e) => setHl(e.target.value);
    s.appendChild(sw);
    const ctl = h.section(body, 'Layout');
    h.slider(ctl, 'Words at once', () => c.caption.max || styleOf(c.caption.style).words, (v) => { ctl._max = Math.round(v); }, { min: 1, max: 8, step: 1 });
    const wsl = ctl.querySelector('input[type=range]'); wsl.addEventListener('change', () => { const v = +wsl.value; let made; C.act('Words per caption', () => { made = CP.regroup(g, v); }); if (made && made[0]) C.select([made[0].id]); C.inspector.render(true); });
    h.slider(ctl, 'Size', () => c.text.size, (v) => { for (const x of CP.groupClips(g)) x.text.size = Math.round(v); }, { min: 24, max: 200, step: 1 });
    const pos = C.h(`<div class="cap-row"><label>Position</label><div class="seg">${[['top', 'Top', 0.18], ['middle', 'Middle', 0.5], ['bottom', 'Bottom', 0.8]].map(([k, l, y]) => `<button data-y="${y}" class="${Math.abs(c.t.y - y) < 0.05 ? 'on' : ''}">${l}</button>`).join('')}</div></div>`);
    pos.querySelectorAll('[data-y]').forEach((b) => (b.onclick = () => { C.act('Caption position', () => CP.groupClips(g).forEach((x) => { x.t.y = +b.dataset.y; x.t.x = 0.5; })); C.inspector.render(true); }));
    ctl.appendChild(pos);
    const up = C.h(`<label class="ph-chk" style="margin:6px 0"><input type="checkbox" ${c.text.uppercase ? 'checked' : ''}> ALL CAPS</label>`);
    up.querySelector('input').onchange = (e) => { C.act('Caption caps', () => CP.groupClips(g).forEach((x) => { x.text.uppercase = e.target.checked; })); };
    ctl.appendChild(up);
    const same = C.h(`<button class="btn" style="margin-top:6px">${C.icon('copy')}<span>Use this caption's font & colours for all</span></button>`);
    same.onclick = () => { C.act('Caption look', () => CP.groupClips(g).forEach((x) => { if (x !== c) x.text = Object.assign(C.deep(c.text), { content: x.text.content }); })); C.toast('Applied to all captions', 'ok', 1500); };
    ctl.appendChild(same);
    // transcript
    const tr = h.section(body, `Transcript · ${list.length} captions`);
    tr.appendChild(C.h('<p class="hint" style="margin:0 0 8px">Fix any word — timing adjusts automatically. Click a time to jump there.</p>'));
    const box = C.h('<div class="cap-trans"></div>');
    list.forEach((x) => {
      const row = C.h(`<div class="cap-line ${x.id === c.id ? 'on' : ''}"><button class="cap-t">${C.fmtTC(x.start, C.fps()).slice(3, 8)}</button><input class="text-input" value="${esc(x.text.content.replace(/\n/g, ' '))}"><button class="icon-btn" data-tip="Delete caption">${C.icon('x')}</button></div>`);
      row.querySelector('.cap-t').onclick = () => { C.engine.seek(x.start + 0.01); C.select([x.id]); };
      const inp = row.querySelector('input');
      inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') inp.blur(); });
      inp.onchange = () => { const v = inp.value.trim(); C.act('Edit caption', () => { const r = C.getClip(x.id); if (!r) return; const max = r.caption.max || 4; const ws = v.split(/\s+/).filter(Boolean); r.text.content = lineup(ws.map((w) => ({ w })), max); }); };
      row.querySelector('.icon-btn').onclick = () => { C.act('Delete caption', () => { delete C.project.clips[x.id]; }); C.inspector.render(true); };
      box.appendChild(row);
    });
    tr.appendChild(box);
    const acts = C.h(`<div class="an-btns" style="margin-top:10px"><button class="btn" data-a="early">−0.1s</button><button class="btn" data-a="late">+0.1s</button><button class="btn" data-a="srt">${C.icon('export')}<span>Export .srt</span></button><button class="btn danger" data-a="del">${C.icon('trash')}<span>Remove all</span></button></div>`);
    const shift = (d) => C.act('Shift captions', () => CP.groupClips(g).forEach((x) => { x.start = Math.max(0, +(x.start + d).toFixed(3)); }));
    acts.querySelector('[data-a=early]').onclick = () => shift(-0.1); acts.querySelector('[data-a=late]').onclick = () => shift(0.1);
    acts.querySelector('[data-a=srt]').onclick = async () => { const p = await N.fileSaveDialog({ title: 'Export captions', name: (C.project.name || 'Captions'), ext: 'srt', extName: 'Subtitles' }); if (p) { await N.writeText(p, CP.toSRT(g)); C.toast('Captions saved as .srt', 'ok'); } };
    acts.querySelector('[data-a=del]').onclick = async () => { if (!(await C.confirm('Remove all captions?', `This deletes all ${list.length} captions.`, 'Remove', true))) return; C.act('Remove captions', () => CP.groupClips(g).forEach((x) => delete C.project.clips[x.id])); };
    tr.appendChild(acts);
  };
})(window.C);
