/* Cutroom — smart editing: remove silences (jump cuts), edit video by editing its transcript, and auto-duck music
   under speech. All of it runs on this computer with FFmpeg (silencedetect + the whisper speech-to-text filter). */
(function (C) {
  const N = window.native, S = (C.smart = {});
  const esc = C.esc, O = () => C.ops;
  const fmtS = (t) => { t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60; return m ? `${m}:${String(Math.floor(s)).padStart(2, '0')}` : `${s.toFixed(1)}s`; };
  const clamp = C.clamp;

  // ---------- intervals ----------
  const merge = (list, gap = 0.01) => { const a = list.filter(([x, y]) => y > x).sort((p, q) => p[0] - q[0]); const out = []; for (const r of a) { const l = out[out.length - 1]; if (l && r[0] <= l[1] + gap) l[1] = Math.max(l[1], r[1]); else out.push([r[0], r[1]]); } return out; };
  const minus = (span, holes) => { let parts = [span]; for (const [a, b] of holes) parts = parts.flatMap(([x, y]) => (b <= x || a >= y ? [[x, y]] : [[x, Math.min(a, y)], [Math.max(b, x), y]].filter(([p, q]) => q - p > 1e-6))); return parts; };
  const total = (list) => list.reduce((a, [x, y]) => a + (y - x), 0);

  // ---------- which clip do we listen to ----------
  const hasSound = (c) => c && (c.kind === 'audio' || (c.kind === 'video' && C.hasAudio(c)));
  // a clip's sound (the linked audio clip if the video's sound was split off)
  S.listenClips = (list) => {
    const ids = new Set(C.expandGroups(list.map((c) => c.id))); const all = [...ids].map(C.getClip).filter(Boolean);
    const out = all.filter((c) => c.kind === 'audio' || (c.kind === 'video' && !c.audioDetached && C.hasAudio(c)));
    return out.length ? out : all.filter(hasSound);
  };
  const srcOf = (c) => { const m = C.mediaOf(c); return m ? (C.voice && C.voice.processedPath && C.voice.processedPath(c)) || C.mediaPath(m) : null; };
  const toTimeline = (c, srcSec) => c.start + srcSec / (c.speed || 1); // srcSec relative to c.in

  // ---------- the cutting engine ----------
  // Remove time ranges (timeline seconds) from `targets` (and their linked clips). Everything later slides left,
  // captions keep their words in sync, markers move with the content. One undo step.
  S.cut = (targets, cuts, label = 'Smart cut') => {
    cuts = merge(cuts.filter(([a, b]) => b - a > 0.03));
    if (!cuts.length) return 0;
    const ids = new Set(C.expandGroups(targets.map((c) => c.id)));
    const removed = total(cuts);
    const remapC = (t) => { let d = 0; for (const [a, b] of cuts) { if (t >= b - 1e-6) d += b - a; else if (t > a) return a - d; else break; } return t - d; };
    const remapN = (t) => { let d = 0; for (const [a, b] of cuts) { if (t >= b - 1e-6) d += b - a; else if (t > a + 1e-6) return null; else break; } return t - d; };
    C.act(label, () => {
      let pieces = [...ids].map(C.getClip).filter(Boolean);
      const origGroup = new Map();
      for (const [a, b] of cuts) for (const edge of [a, b]) {
        const next = [];
        for (const c of pieces) { if (edge > c.start + 1e-3 && edge < C.clipEnd(c) - 1e-3) { const r = O().split(c, edge); next.push(c); if (r) next.push(r); } else next.push(c); }
        pieces = next;
      }
      for (const c of pieces) if (cuts.some(([a, b]) => c.start >= a - 1e-3 && C.clipEnd(c) <= b + 1e-3)) delete C.project.clips[c.id];
      pieces = pieces.filter((c) => C.project.clips[c.id]);
      pieces.forEach((c) => origGroup.set(c.id, c.group));
      for (const c of C.allClips()) if (!c.caption) c.start = +remapC(c.start).toFixed(4);
      // pieces that were linked stay linked pairwise (video piece + its sound piece)
      const gm = new Map();
      for (const c of pieces) { const g = origGroup.get(c.id); if (!g) continue; const key = g + '|' + c.start.toFixed(3); if (!gm.has(key)) gm.set(key, C.uid('g_')); c.group = gm.get(key); }
      if (C.captions) C.captions.remapAll(remapN);
      for (const m of Object.values(C.project.markers || {})) m.t = Math.max(0, remapC(m.t));
    });
    return removed;
  };

  // ---------- pauses (FFmpeg silencedetect) ----------
  const silenceCache = new Map();
  S.speech = async (c, noise) => {
    const src = srcOf(c); if (!src) return [];
    const sp = c.speed || 1, inS = c.freeze ? 0 : c.in || 0, dur = c.duration * sp;
    const key = `${src}|${inS.toFixed(3)}|${dur.toFixed(3)}|${noise}`;
    if (!silenceCache.has(key)) silenceCache.set(key, N.silences({ path: src, start: inS, dur, noise, min: 0.1 }));
    const r = await silenceCache.get(key);
    const quiet = (r.silences || []).map((x) => [toTimeline(c, x.start), Math.min(C.clipEnd(c), toTimeline(c, x.end))]);
    return { span: [c.start, C.clipEnd(c)], quiet };
  };
  // ranges to cut: silent everywhere (across all listened clips), longer than minPause, keeping `pad` either side
  S.pauseCuts = (analyses, minPause, pad) => {
    const spans = merge(analyses.map((a) => a.span));
    const speech = merge(analyses.flatMap((a) => minus(a.span, a.quiet)));
    const silent = spans.flatMap((sp) => minus(sp, speech));
    return silent.filter(([a, b]) => b - a >= minPause).map(([a, b]) => {
      const atStart = spans.some((sp) => Math.abs(sp[0] - a) < 1e-3), atEnd = spans.some((sp) => Math.abs(sp[1] - b) < 1e-3);
      return [atStart ? a : a + pad, atEnd ? b : b - pad];
    }).filter(([a, b]) => b - a > 0.05);
  };

  // a strip showing what will be cut
  function strip(cv, span, keep, cutList) {
    const W = (cv.width = cv.clientWidth * devicePixelRatio || 700), H = (cv.height = 46 * devicePixelRatio); const x = cv.getContext('2d');
    const [a, b] = span; const X = (t) => ((t - a) / Math.max(1e-3, b - a)) * W;
    x.clearRect(0, 0, W, H); x.fillStyle = 'rgba(255,255,255,.06)'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#19d3c5'; for (const [p, q] of keep) x.fillRect(X(p), H * 0.2, Math.max(1, X(q) - X(p)), H * 0.6);
    for (const [p, q] of cutList) { x.fillStyle = 'rgba(255,84,112,.85)'; x.fillRect(X(p), 0, Math.max(2, X(q) - X(p)), H); }
  }

  // ---------- Remove silences ----------
  S.silences = async () => {
    let base = C.selectedClips().filter(hasSound); if (!base.length) base = C.allClips().filter((c) => hasSound(c) && !(C.project.tracks[c.trackId] || {}).muted);
    const listen = S.listenClips(base);
    if (!listen.length) { C.toast('Select a clip with speech first', 'info'); return; }
    const P = Object.assign({ level: 'normal', min: 0.5, pad: 0.12 }, (() => { try { return JSON.parse(localStorage.getItem('cutroom.silences') || '{}'); } catch (_) { return {}; } })());
    const LEVEL = { quiet: -42, normal: -34, noisy: -26 };
    const { el, close } = C.modal(`<div class="modal-head"><h2>✂️ Remove silences</h2><button class="icon-btn" data-close>${C.icon('x')}</button></div>
      <div class="modal-body sm-body">
        <p class="hint" style="margin-top:0">Cuts out the pauses in <b>${esc(listen.map((c) => c.name).join(', '))}</b> — the classic jump-cut edit. Linked video, captions and everything after move along with it.</p>
        <canvas class="sm-strip"></canvas>
        <div class="sm-legend"><span><i style="background:#19d3c5"></i>Speech</span><span><i style="background:#ff5470"></i>Will be cut</span><b id="smStat" style="margin-left:auto">Listening…</b></div>
        <div class="cap-row"><label>Your audio</label><div class="seg" id="smLevel">${[['quiet', 'Quiet room'], ['normal', 'Normal'], ['noisy', 'Noisy']].map(([k, l]) => `<button data-l="${k}" class="${k === P.level ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <div class="cap-row"><label>Cut pauses longer than</label><input type="range" id="smMin" min="0.2" max="2" step="0.05" value="${P.min}"><span class="muted" id="smMinV"></span></div>
        <div class="cap-row"><label>Breathing room</label><input type="range" id="smPad" min="0" max="0.4" step="0.01" value="${P.pad}"><span class="muted" id="smPadV"></span></div>
      </div>
      <div class="modal-foot"><span class="hint">Undo brings everything back (Ctrl+Z).</span><span style="flex:1"></span><button class="btn" data-close>Cancel</button><button class="btn primary" id="smGo" disabled>✂️ Remove pauses</button></div>`, { cls: 'wide' });
    const cv = el.querySelector('.sm-strip'), stat = el.querySelector('#smStat'), go = el.querySelector('#smGo');
    let analyses = null, cuts = [];
    const span = [Math.min(...listen.map((c) => c.start)), Math.max(...listen.map(C.clipEnd))];
    const recompute = () => {
      el.querySelector('#smMinV').textContent = (+P.min).toFixed(2) + 's'; el.querySelector('#smPadV').textContent = (+P.pad).toFixed(2) + 's';
      if (!analyses) return;
      cuts = S.pauseCuts(analyses, +P.min, +P.pad);
      strip(cv, span, merge(analyses.flatMap((a) => minus(a.span, a.quiet))), cuts);
      const t = total(cuts); stat.textContent = cuts.length ? `${cuts.length} pause${cuts.length > 1 ? 's' : ''} · saves ${fmtS(t)}` : 'No pauses that long';
      go.disabled = !cuts.length; go.textContent = cuts.length ? `✂️ Remove ${cuts.length} pause${cuts.length > 1 ? 's' : ''}` : '✂️ Remove pauses';
    };
    const analyse = async () => { analyses = null; stat.textContent = 'Listening…'; go.disabled = true; const lv = LEVEL[P.level]; const r = await Promise.all(listen.map((c) => S.speech(c, lv))); analyses = r.filter((x) => x && x.span); recompute(); };
    el.querySelectorAll('#smLevel [data-l]').forEach((b) => (b.onclick = () => { P.level = b.dataset.l; el.querySelectorAll('#smLevel [data-l]').forEach((x) => x.classList.toggle('on', x === b)); analyse(); }));
    el.querySelector('#smMin').oninput = (e) => { P.min = +e.target.value; recompute(); };
    el.querySelector('#smPad').oninput = (e) => { P.pad = +e.target.value; recompute(); };
    go.onclick = () => { try { localStorage.setItem('cutroom.silences', JSON.stringify(P)); } catch (_) {} const n = cuts.length; const t = S.cut(listen, cuts, 'Remove silences'); close(); C.toast(`✂️ Removed ${n} pauses — ${fmtS(t)} shorter`, 'ok', 3000); };
    recompute(); analyse();
  };

  // ---------- transcripts (shared with Edit by transcript) ----------
  let progressCb = null; N.onCaptionsProgress && N.onCaptionsProgress((p) => progressCb && progressCb(p));
  // words of a clip's speech in timeline seconds; cached on the media so it's only heard once
  S.transcribe = async (c, { lang = 'en', model = 'base' } = {}, onP = () => {}) => {
    const m = C.mediaOf(c); const src = srcOf(c); if (!m || !src) throw new Error('This clip has no media file');
    const sp = c.speed || 1, inS = c.freeze ? 0 : c.in || 0, dur = c.duration * sp;
    const key = `${model}|${lang}|${inS.toFixed(2)}|${dur.toFixed(2)}`;
    let segs = m.transcripts && m.transcripts[key];
    if (!segs) {
      const st = await N.captionsStatus(); if (!st.ok) throw new Error("This copy of FFmpeg can't listen to speech");
      const mm = st.models && st.models[model];
      if (mm && !(lang === 'en' ? mm.en : mm.multi)) {
        progressCb = (p) => { if (p.phase === 'download') onP(`Downloading the ${mm.label} speech model… ${Math.round((p.got / (p.total || 1)) * 100)}%`, p.total ? p.got / p.total : 0); };
        const r = await N.captionsInstall({ model, language: lang, id: 'install' }); if (!r.ok) throw new Error(r.error || 'Could not download the speech model');
      }
      const id = 'tx' + Date.now();
      progressCb = (p) => { if (p.id === id && p.phase === 'listen') onP(`Listening… ${Math.round(p.p * 100)}%`, p.p); };
      onP('Listening…', 0);
      const r = await N.captionsTranscribe({ path: src, start: inS, dur, language: lang, model, id });
      progressCb = null;
      if (r.cancelled) throw new Error('Cancelled');
      if (!r.ok) throw new Error(r.error || 'Transcription failed');
      segs = r.segments.map((g) => ({ start: +g.start.toFixed(3), end: +g.end.toFixed(3), text: g.text }));
      const real = C.project.media[m.id]; if (real) { real.transcripts = Object.assign({}, real.transcripts, { [key]: segs }); }
    }
    const tl = segs.map((g) => ({ start: toTimeline(c, g.start), end: toTimeline(c, g.end), text: g.text }));
    return C.captions.wordsFromSegments(tl, { fillers: true }).filter((w) => w.e > c.start && w.s < C.clipEnd(c));
  };

  // ---------- Edit by transcript ----------
  const FILLER = /^(um+|uh+|uhm+|erm+|hmm+|ah+|eh+|mm+)[,.!?…]*$/i;
  const norm = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, '');
  S.transcriptEditor = async () => {
    const base = C.selectedClips().filter(hasSound);
    const c = S.listenClips(base.length ? base : C.allClips().filter(hasSound))[0];
    if (!c) { C.toast('Select a clip with speech first', 'info'); return; }
    const prefs = (() => { try { return JSON.parse(localStorage.getItem('cutroom.captions') || '{}'); } catch (_) { return {}; } })();
    const lang = prefs.lang || 'en', model = prefs.model || 'base';
    const { el, close } = C.modal(`<div class="modal-head"><h2>📝 Edit by transcript</h2><button class="icon-btn" data-close>${C.icon('x')}</button></div>
      <div class="modal-body tx-body">
        <div class="tx-tools"><button class="btn small" data-a="cut">✂️ Cut selected</button><button class="btn small" data-a="keep">↩ Keep selected</button><button class="btn small" data-a="fill">Remove filler words</button><button class="btn small" data-a="pause">Shorten long pauses</button><button class="btn small" data-a="reset">Reset</button><span class="hint" style="margin-left:auto">Drag across words to select · <b>Delete</b> cuts · click a word to hear it</span></div>
        <div class="tx-doc"><div class="cap-run"><div class="cap-msg">Getting the transcript…</div><div class="jf-bar" style="display:block"><div></div></div></div></div>
      </div>
      <div class="modal-foot"><span class="hint" id="txStat">${esc(c.name)}</span><span style="flex:1"></span><button class="btn" data-close>Cancel</button><button class="btn primary" id="txGo" disabled>✂️ Apply cuts</button></div>`, { cls: 'wide', onClose: () => { C.off('time', follow); progressCb = null; } });
    const doc = el.querySelector('.tx-doc'), stat = el.querySelector('#txStat'), go = el.querySelector('#txGo');
    let words = [], cut = new Set(), cutGaps = new Set(), gaps = [];
    const follow = () => { const t = C.UI.playhead; doc.querySelectorAll('.tx-w.now').forEach((x) => x.classList.remove('now')); const i = words.findIndex((w) => t >= w.s && t < w.e); if (i >= 0) { const n = doc.querySelector(`[data-i="${i}"]`); if (n) n.classList.add('now'); } };
    C.on('time', follow);
    try {
      words = await S.transcribe(c, { lang, model }, (m, p) => { const msg = doc.querySelector('.cap-msg'); if (msg) { msg.textContent = m; doc.querySelector('.jf-bar div').style.width = Math.round(p * 100) + '%'; } });
    } catch (e) { doc.innerHTML = `<div class="jf-err">⚠ ${esc(e.message)}</div>`; return; }
    if (!words.length) { doc.innerHTML = '<div class="hint">No speech found in this clip.</div>'; return; }
    // pauses between words
    for (let i = 0; i < words.length - 1; i++) { const g = words[i + 1].s - words[i].e; if (g >= 0.7) gaps.push({ i, s: words[i].e, e: words[i + 1].s }); }
    const render = () => {
      let html = '<p>'; let gi = 0;
      words.forEach((w, i) => {
        html += `<span class="tx-w ${cut.has(i) ? 'cut' : ''} ${FILLER.test(w.w) ? 'filler' : ''}" data-i="${i}">${esc(w.w)}</span> `;
        const g = gaps[gi]; if (g && g.i === i) { html += `<span class="tx-gap ${cutGaps.has(gi) ? 'cut' : ''}" data-g="${gi}" title="Click to shorten this pause">⏸ ${(g.e - g.s).toFixed(1)}s</span> `; gi++; }
        if (/[.!?…]$/.test(w.w) && (words[i + 1] && words[i + 1].s - w.e > 0.9)) html += '</p><p>';
      });
      doc.innerHTML = html + '</p>';
      update();
    };
    const cuts = () => {
      const bound = (i) => (i <= 0 ? Math.max(c.start, words[0].s - 0.04) : i >= words.length ? Math.min(C.clipEnd(c), words[words.length - 1].e + 0.12) : (words[i - 1].e + words[i].s) / 2);
      const out = []; let i = 0;
      while (i < words.length) { if (!cut.has(i)) { i++; continue; } let j = i; while (j + 1 < words.length && cut.has(j + 1)) j++; out.push([bound(i), bound(j + 1)]); i = j + 1; }
      cutGaps.forEach((gi) => { const g = gaps[gi]; if (g && !cut.has(g.i) && !cut.has(g.i + 1)) out.push([g.s + 0.15, g.e - 0.15]); });
      return merge(out);
    };
    const update = () => { const cs = cuts(); const t = total(cs); stat.textContent = cs.length ? `${cut.size} word${cut.size === 1 ? '' : 's'} and ${cutGaps.size} pause${cutGaps.size === 1 ? '' : 's'} cut · ${fmtS(t)} shorter` : `${words.length} words · select words to cut them`; go.disabled = !cs.length; };
    // selecting words
    let anchor = null, sel = [];
    const paintSel = () => { doc.querySelectorAll('.tx-w.sel').forEach((x) => x.classList.remove('sel')); sel.forEach((i) => { const n = doc.querySelector(`[data-i="${i}"]`); if (n) n.classList.add('sel'); }); };
    const range = (a, b) => { const lo = Math.min(a, b), hi = Math.max(a, b); return Array.from({ length: hi - lo + 1 }, (_, k) => lo + k); };
    doc.addEventListener('pointerdown', (e) => {
      const g = e.target.closest('.tx-gap'); if (g) { const gi = +g.dataset.g; cutGaps.has(gi) ? cutGaps.delete(gi) : cutGaps.add(gi); render(); return; }
      const w = e.target.closest('.tx-w'); if (!w) return; e.preventDefault();
      const i = +w.dataset.i;
      if (e.shiftKey && anchor != null) sel = range(anchor, i); else { anchor = i; sel = [i]; C.engine.seek(words[i].s + 0.01); }
      paintSel();
      const mv = (m) => { const t = document.elementFromPoint(m.clientX, m.clientY); const x = t && t.closest && t.closest('.tx-w'); if (x) { sel = range(anchor, +x.dataset.i); paintSel(); } };
      const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
      addEventListener('pointermove', mv); addEventListener('pointerup', up);
    });
    const doCut = (on) => { if (!sel.length) { C.toast('Select some words first', 'info', 1400); return; } sel.forEach((i) => (on ? cut.add(i) : cut.delete(i))); render(); paintSel(); };
    el.addEventListener('keydown', (e) => { if ((e.key === 'Delete' || e.key === 'Backspace') && sel.length) { e.preventDefault(); e.stopPropagation(); doCut(!sel.every((i) => cut.has(i))); } });
    el.tabIndex = -1; el.focus();
    el.querySelector('[data-a=cut]').onclick = () => doCut(true);
    el.querySelector('[data-a=keep]').onclick = () => doCut(false);
    el.querySelector('[data-a=fill]').onclick = () => { let n = 0; words.forEach((w, i) => { const rep = i > 0 && norm(w.w) && norm(w.w) === norm(words[i - 1].w); if (FILLER.test(w.w) || rep) { if (!cut.has(i)) n++; cut.add(i); } }); render(); C.toast(n ? `Marked ${n} filler and repeated words` : 'No filler words found', 'info', 1800); };
    el.querySelector('[data-a=pause]').onclick = () => { gaps.forEach((g, gi) => cutGaps.add(gi)); render(); };
    el.querySelector('[data-a=reset]').onclick = () => { cut.clear(); cutGaps.clear(); sel = []; render(); };
    go.onclick = () => { const cs = cuts(); const t = S.cut([c], cs, 'Edit by transcript'); close(); C.toast(`✂️ Cut ${fmtS(t)} from ${c.name}`, 'ok', 3000); };
    render();
  };

  // ---------- Auto-duck music ----------
  const isMusic = (c) => { const m = C.mediaOf(c); return c.kind === 'audio' && m && m.kind === 'audio' && !m.parentId && !c.group && c.duration > 6; };
  S.duck = async () => {
    const all = C.allClips().filter((c) => hasSound(c) && !(c.kind === 'video' && c.audioDetached));
    const music = all.filter(isMusic), voice = all.filter((c) => !isMusic(c));
    if (!music.length || !voice.length) { C.toast(!music.length ? 'Add a music track first (an audio file on its own layer)' : 'Add a clip with speech first', 'info', 3500); return; }
    const P = Object.assign({ db: -14, fade: 0.3, hold: 0.8 }, (() => { try { return JSON.parse(localStorage.getItem('cutroom.duck') || '{}'); } catch (_) { return {}; } })());
    const { el, close } = C.modal(`<div class="modal-head"><h2>🎚️ Auto-duck music</h2><button class="icon-btn" data-close>${C.icon('x')}</button></div>
      <div class="modal-body sm-body">
        <p class="hint" style="margin-top:0">Turns the music down whenever someone talks, and back up in the pauses.</p>
        <div class="duck-cols"><div><div class="section-title"><span>Voice</span></div>${voice.map((c) => `<label class="ph-chk"><input type="checkbox" data-v="${c.id}" checked> 🗣 ${esc(c.name)}</label>`).join('')}</div>
        <div><div class="section-title"><span>Music</span></div>${music.map((c) => `<label class="ph-chk"><input type="checkbox" data-m="${c.id}" checked> 🎵 ${esc(c.name)}</label>`).join('')}</div></div>
        <canvas class="sm-strip"></canvas>
        <div class="sm-legend"><span><i style="background:#19d3c5"></i>Speech</span><span><i style="background:#ff5470"></i>Music turned down</span><b id="dkStat" style="margin-left:auto">Listening…</b></div>
        <div class="cap-row"><label>Turn music down by</label><input type="range" id="dkDb" min="-30" max="-4" step="1" value="${P.db}"><span class="muted" id="dkDbV"></span></div>
        <div class="cap-row"><label>Fade</label><input type="range" id="dkFade" min="0.05" max="1" step="0.05" value="${P.fade}"><span class="muted" id="dkFadeV"></span></div>
        <div class="cap-row"><label>Stay down through pauses up to</label><input type="range" id="dkHold" min="0" max="3" step="0.1" value="${P.hold}"><span class="muted" id="dkHoldV"></span></div>
      </div>
      <div class="modal-foot"><span class="hint">Adds volume keyframes you can fine-tune in the Audio tab.</span><span style="flex:1"></span><button class="btn" data-close>Cancel</button><button class="btn primary" id="dkGo" disabled>🎚️ Duck music</button></div>`, { cls: 'wide' });
    const cv = el.querySelector('.sm-strip'), stat = el.querySelector('#dkStat'), go = el.querySelector('#dkGo');
    let speech = null;
    const span = [Math.min(...all.map((c) => c.start)), Math.max(...all.map(C.clipEnd))];
    const ranges = () => merge((speech || []).map((r) => [r[0], r[1]]), +P.hold);
    const show = () => {
      el.querySelector('#dkDbV').textContent = `${P.db} dB`; el.querySelector('#dkFadeV').textContent = `${(+P.fade).toFixed(2)}s`; el.querySelector('#dkHoldV').textContent = `${(+P.hold).toFixed(1)}s`;
      if (!speech) return; const r = ranges(); strip(cv, span, speech, r); stat.textContent = `${r.length} speaking part${r.length === 1 ? '' : 's'}`; go.disabled = !r.length;
    };
    const analyse = async () => {
      speech = null; go.disabled = true; stat.textContent = 'Listening…';
      const vs = voice.filter((c) => el.querySelector(`[data-v="${c.id}"]`).checked);
      const an = await Promise.all(vs.map((c) => S.speech(c, -34)));
      speech = merge(an.filter((a) => a && a.span).flatMap((a) => minus(a.span, a.quiet)).filter(([a, b]) => b - a > 0.12)); show();
    };
    el.querySelectorAll('[data-v]').forEach((i) => (i.onchange = analyse));
    for (const [id, k] of [['#dkDb', 'db'], ['#dkFade', 'fade'], ['#dkHold', 'hold']]) el.querySelector(id).oninput = (e) => { P[k] = +e.target.value; show(); };
    go.onclick = () => {
      try { localStorage.setItem('cutroom.duck', JSON.stringify(P)); } catch (_) {}
      const r = ranges(), fac = Math.pow(10, P.db / 20), f = +P.fade;
      const ms = music.filter((c) => el.querySelector(`[data-m="${c.id}"]`).checked);
      C.act('Auto-duck music', () => {
        for (const m0 of ms) {
          const c = C.getClip(m0.id); const v = c.volume ?? 1, lo = v * fac, pts = [];
          for (const [a, b] of r) {
            const s = a - c.start, e = b - c.start; if (e < -f || s > c.duration + f) continue;
            pts.push([s - f, v], [s, lo], [e, lo], [e + f, v]);
          }
          const clean = []; for (const [t, val] of pts.sort((x, y) => x[0] - y[0])) { const tt = clamp(t, 0, c.duration); const l = clean[clean.length - 1]; if (l && tt <= l.t + 1e-3) { if (val < l.v) l.v = val; continue; } clean.push({ t: +tt.toFixed(3), v: +val.toFixed(4), e: 'linear' }); }
          c.kf = c.kf || {}; if (clean.length) c.kf.volume = clean; else delete c.kf.volume;
        }
      });
      close(); C.toast(`🎚️ Music ducks under ${r.length} speaking parts`, 'ok', 2600);
    };
    show(); analyse();
  };

  // ---------- the Smart panel ----------
  S.TOOLS = [
    { id: 'captions', ico: '✨', name: 'Auto captions', text: 'Speech becomes animated, word-by-word captions', run: () => C.captions.open() },
    { id: 'transcript', ico: '📝', name: 'Edit by transcript', text: 'Delete words in the text to cut them from the video', run: () => S.transcriptEditor() },
    { id: 'silences', ico: '✂️', name: 'Remove silences', text: 'Cut out the pauses — instant jump cuts', run: () => S.silences() },
    { id: 'duck', ico: '🎚️', name: 'Auto-duck music', text: 'Music goes quiet whenever someone talks', run: () => S.duck() },
    { id: 'beats', ico: '🥁', name: 'Cut to the beat', text: 'Find the beats in your music for perfect cuts', run: () => { const c = C.selectedClips().find((x) => C.hasAudio(x)) || C.allClips().find((x) => x.kind === 'audio'); if (c && C.beats) C.beats.detect(c, 4); else C.toast('Select a music clip first', 'info'); } },
  ];
  S.panel = (panel) => {
    panel.appendChild(C.h('<h3>Smart tools</h3>'));
    panel.appendChild(C.h('<p class="hint" style="margin:-4px 2px 12px">Do the tedious parts automatically. Everything runs on your computer.</p>'));
    for (const t of S.TOOLS) {
      const b = C.h(`<button class="cap-card smart-card"><span class="cap-card-ico">${t.ico}</span><span><b>${esc(t.name)}</b><small>${esc(t.text)}</small></span></button>`);
      b.onclick = t.run; panel.appendChild(b);
    }
    panel.appendChild(C.h('<p class="hint" style="margin:10px 2px">Tip: select a clip first to work on just that clip.</p>'));
  };
})(window.C);
