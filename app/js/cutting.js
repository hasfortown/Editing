/* Cutroom — simpler, nicer cutting: Q/W trims, combine clips, remove gaps, selection action bar, blade preview */
(function (C) {
  const O = C.ops, N = window.native;
  const fr = () => C.frame();
  const visual = (c) => c && (c.kind === 'video' || c.kind === 'image');
  const unlocked = (c) => !(C.project.tracks[c.trackId] || {}).locked;
  const targetsAt = (t) => { let s = C.selectedClips().filter((c) => unlocked(c) && t > c.start + fr() / 2 && t < C.clipEnd(c) - fr() / 2); if (!s.length) s = C.allClips().filter((c) => unlocked(c) && t > c.start + fr() / 2 && t < C.clipEnd(c) - fr() / 2); return s; };
  const shiftAfter = (trackId, from, by, skip) => { for (const x of C.clipsOn(trackId)) if (x !== skip && x.start >= from - 1e-4) x.start = Math.max(0, x.start + by); };

  // ---------- Q / W: trim the start or end of a clip to the playhead and close the gap ----------
  O.trimTo = (side) => {
    const t = C.snapTime(C.UI.playhead); const list = targetsAt(t);
    if (!list.length) return C.toast('Put the playhead inside a clip first', 'info');
    C.act(side === 'start' ? 'Trim start' : 'Trim end', () => {
      for (const c of list) {
        if (side === 'start') {
          const d = t - c.start; const oldEnd = C.clipEnd(c);
          C.headMoved(c, d);
          c.duration -= d; C.kf.shift(c, -d); c.start = t; c.transition = null;
          c.fadeIn = Math.min(c.fadeIn || 0, c.duration);
          // ripple: pull the trimmed clip (and everything after it on its track) back over the gap
          c.start -= d; shiftAfter(c.trackId, oldEnd, -d, c);
        } else {
          const oldEnd = C.clipEnd(c), d = oldEnd - t; c.duration -= d; c.fadeOut = Math.min(c.fadeOut || 0, c.duration);
          shiftAfter(c.trackId, oldEnd, -d, c);
        }
      }
    });
    if (side === 'start') C.engine.seek(Math.min(...list.map((c) => c.start)));
    flash(list.map((c) => ({ track: c.trackId, t: side === 'start' ? c.start : C.clipEnd(c) })));
  };

  // ---------- remove gaps on every track (or the selected clips' tracks) ----------
  O.removeGaps = () => {
    const tracks = new Set(C.selectedClips().map((c) => c.trackId)); const all = !tracks.size;
    let n = 0;
    C.act('Remove gaps', () => {
      for (const tr of C.tracks()) {
        if (!all && !tracks.has(tr.id)) continue; if (tr.locked) continue;
        let end = 0; for (const c of C.clipsOn(tr.id).sort((a, b) => a.start - b.start)) { if (c.start > end + 1e-3) { c.start = end; n++; } end = C.clipEnd(c); }
      }
    });
    C.toast(n ? `Closed ${n} gap${n > 1 ? 's' : ''}` : 'No gaps to close', n ? 'ok' : 'info', 1500);
  };

  // ---------- combine clips ----------
  // Pieces of the same video that follow each other are re-joined instantly (no quality loss).
  // Anything else is rendered into one new video file, which then replaces the clips.
  const canStitch = (list) => list.every((c, i) => {
    if (c.kind !== 'video' || c.freeze) return false; if (!i) return true; const p = list[i - 1];
    if (C.isRamped(c) || C.isRamped(p) ? !(C.isRamped(c) && C.isRamped(p) && JSON.stringify(c.ramp.pts) === JSON.stringify(p.ramp.pts) && Math.abs(c.ramp.len - p.ramp.len) < 1e-3 && Math.abs(c.ramp.a - (p.ramp.a + p.duration / p.ramp.len)) < 1e-3) : false) return false;
    return c.mediaId === p.mediaId && c.trackId === p.trackId && Math.abs(c.speed - p.speed) < 1e-6 && Math.abs(c.start - C.clipEnd(p)) < fr() && Math.abs(c.in - (p.in + C.srcSpan(p))) < fr() * 1.5 * p.speed;
  });
  O.combine = async (list) => {
    list = (list || C.selectedClips()).filter(visual).sort((a, b) => a.start - b.start || 0);
    if (list.length < 2) return C.toast('Select two or more video or image clips to combine (Shift+click or drag a box)', 'info', 3500);
    if (list.some((c) => !unlocked(c))) return C.toast('One of those clips is on a locked track', 'info');
    const groups = new Set(list.map((c) => c.group).filter(Boolean));
    const linkedAudio = C.allClips().filter((x) => x.kind === 'audio' && x.group && groups.has(x.group)).sort((a, b) => a.start - b.start);
    const audioStitch = linkedAudio.length > 1 && linkedAudio.every((c, i) => !i || (c.mediaId === linkedAudio[i - 1].mediaId && c.trackId === linkedAudio[i - 1].trackId && Math.abs(c.start - C.clipEnd(linkedAudio[i - 1])) < fr()));
    if (canStitch(list)) {
      C.act('Combine clips', () => {
        if (audioStitch) { const a0 = linkedAudio[0]; for (const c of linkedAudio.slice(1)) { a0.duration += c.duration; a0.fadeOut = c.fadeOut; delete C.project.clips[c.id]; } a0.group = list[0].group; }
        const a = list[0]; let off = a.duration;
        for (const c of list.slice(1)) { for (const p in c.kf || {}) { a.kf = a.kf || {}; a.kf[p] = (a.kf[p] || []).concat(c.kf[p].map((k) => Object.assign({}, k, { t: k.t + off }))); } off += c.duration; a.fadeOut = c.fadeOut; delete C.project.clips[c.id]; }
        a.duration = off; C.select([a.id]);
      });
      flash([{ track: list[0].trackId, t: list[0].start, whole: true }]);
      return C.toast('Combined into one clip', 'ok', 1500);
    }
    // render path
    if (list.some(C.isRamped)) return C.toast('Clips with a speed ramp only re-join with other pieces of the same ramp — remove the ramp first to combine these', 'info', 4200);
    const { W, H } = { W: C.project.settings.width, H: C.project.settings.height };
    const segs = [];
    for (const c of list) {
      const m = C.mediaOf(c); const p = C.mediaPath(m);
      if (!p || !(await N.exists(p))) return C.toast(`“${c.name}” is missing its media file`, 'err');
      segs.push({ path: p, kind: c.kind, in: c.freeze ? c.in : c.in, dur: c.duration, speed: c.freeze ? 1 : c.speed || 1, audio: !!(m.hasAudio && !c.muted), volume: c.volume ?? 1 });
    }
    const { el, close } = C.modal(`<div class="modal-head"><h2>${C.icon('merge')} Combining ${list.length} clips</h2></div><div class="modal-body"><div class="trk-bar"><i></i></div><div class="hint" id="cbStat">Building one video from your clips…</div></div>`, { dismissable: false });
    N.onCombineProgress((v) => { const b = el.querySelector('.trk-bar i'); if (b) b.style.width = Math.round(v * 100) + '%'; });
    const r = await N.combineClips({ segments: segs, width: W, height: H, fps: C.fps(), name: (list[0].name || 'Clip').replace(/\.[^.]+$/, '') + ' combined' });
    if (!r.ok) { close(); return C.toast('Could not combine: ' + r.error, 'err', 6000); }
    el.querySelector('#cbStat').textContent = 'Adding to your timeline…';
    await C.importPaths([r.path]);
    const m = Object.values(C.project.media).find((x) => C.mediaPath(x) === r.path);
    close();
    if (!m || !C.MR[m.id] || C.MR[m.id].status !== 'ready') return C.toast('Combined video saved, but it could not be added: ' + r.path, 'err', 6000);
    const first = list[0];
    C.act('Combine clips', () => {
      for (const c of list.concat(linkedAudio)) delete C.project.clips[c.id];
      const nc = C.addMediaClip(m.id, first.start, first.trackId);
      // keep the first clip's look (position, colour, effects…); cuts are baked into the new file
      for (const k of ['t', 'fx', 'grade', 'styles', 'blend', 'label', 'mblur']) if (first[k] !== undefined) nc[k] = C.deep(first[k]);
      nc.effects = (first.effects || []).map((e) => Object.assign(C.deep(e), { id: C.uid('e_') }));
      nc.name = m.name.replace(/\.[^.]+$/, '');
      C.select([nc.id]);
    });
    const lost = list.slice(1).some((c) => (c.effects && c.effects.length) || c.transition || Object.keys(c.kf || {}).length);
    C.toast(lost ? 'Combined into one clip — the first clip\'s effects were kept (others were baked as plain video)' : 'Combined into one clip', 'ok', 3500);
  };

  // ---------- cut flash (shows where a cut/trim happened) ----------
  let pending = [];
  function flash(list) { pending = list; requestAnimationFrame(() => setTimeout(showFlash, 30)); }
  function showFlash() {
    const pps = C.UI.pps;
    for (const f of pending) {
      const lane = C.$(`.track[data-track="${f.track}"] .track-lane`) || C.$(`[data-track="${f.track}"] .track-lane`); if (!lane) continue;
      const el = C.h(`<div class="cut-flash ${f.whole ? 'whole' : ''}" style="left:${f.t * pps}px"></div>`); lane.appendChild(el); setTimeout(() => el.remove(), 700);
    }
    pending = [];
  }
  const baseSplit = O.split;
  O.split = (c, t) => { const b = baseSplit(c, t); if (b) flash([{ track: c.trackId, t }]); return b; };

  // ---------- selection action bar ----------
  function renderBar() {
    let bar = C.$('#tlSelBar');
    if (!bar) { const tb = C.$('.tl-toolbar'); if (!tb) return; bar = C.h('<div class="tl-selbar" id="tlSelBar"></div>'); tb.insertBefore(bar, tb.children[1]); }
    const sel = C.selectedClips(); const vis = sel.filter(visual);
    if (!sel.length || C.mode !== 'video') { bar.classList.remove('show'); return; }
    const inside = sel.some((c) => C.UI.playhead > c.start && C.UI.playhead < C.clipEnd(c));
    bar.innerHTML = `<span class="sb-count">${sel.length} selected</span>
      <button class="sb-btn" data-a="split" ${inside ? '' : 'disabled'} data-tip="Split at the playhead (S)">${C.icon('split')}<span>Split</span></button>
      <button class="sb-btn" data-a="qs" ${inside ? '' : 'disabled'} data-tip="Cut away everything before the playhead (Q)">${C.icon('prevFrame')}<span>Trim start</span></button>
      <button class="sb-btn" data-a="qe" ${inside ? '' : 'disabled'} data-tip="Cut away everything after the playhead (W)">${C.icon('nextFrame')}<span>Trim end</span></button>
      <button class="sb-btn" data-a="combine" ${vis.length >= 2 ? '' : 'disabled'} data-tip="${vis.length >= 2 ? 'Join the selected clips into one (Ctrl+J)' : 'Select 2+ video clips to combine'}">${C.icon('merge')}<span>Combine</span></button>
      ${sel.some((c) => c.group) ? `<button class="sb-btn" data-a="unlink" data-tip="Separate linked clips so they move on their own (Ctrl+Shift+L)">${C.icon('detach')}<span>Unlink</span></button>` : sel.length >= 2 ? `<button class="sb-btn" data-a="link" data-tip="Link these clips so they move together (Ctrl+L)">${C.icon('link')}<span>Link</span></button>` : ''}
      <button class="sb-btn" data-a="gaps" data-tip="Close the empty spaces on these tracks">${C.icon('magnet')}<span>Remove gaps</span></button>
      <button class="sb-btn danger" data-a="del" data-tip="Delete (Del) · Shift+Del also closes the gap">${C.icon('trash')}<span>Delete</span></button>`;
    const act = { unlink: () => O.unlink(), link: () => O.link(), split: () => O.splitAtPlayhead(), qs: () => O.trimTo('start'), qe: () => O.trimTo('end'), combine: () => O.combine(), gaps: O.removeGaps, del: () => O.deleteSelected(C.UI.ripple) };
    bar.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => act[b.dataset.a]()));
    bar.classList.add('show');
  }
  const renderSoon = C.throttle(renderBar, 80);
  ['select', 'change', 'time', 'modeChanged'].forEach((e) => C.on(e, renderSoon));

  // ---------- blade preview: see exactly where you'll cut ----------
  function bladePreview() {
    const tracks = C.$('#tlBody') || document; let line = null;
    tracks.addEventListener('pointermove', (e) => {
      const clipE = C.UI.tool === 'blade' ? e.target.closest('.clip') : null;
      if (!clipE) { if (line) line.style.display = 'none'; return; }
      const c = C.getClip(clipE.dataset.clip); if (!c) return;
      const t = C.tl.bladeTime(e, c);
      if (!line) { line = C.h('<div class="blade-line"><span></span></div>'); }
      if (line.parentNode !== clipE) clipE.appendChild(line);
      line.classList.toggle('on-ph', !!C.tl.bladeOnPlayhead);
      line.style.display = 'block'; line.style.left = (t - c.start) * C.UI.pps + 'px'; line.querySelector('span').textContent = (C.tl.bladeOnPlayhead ? '⇥ playhead  ' : '') + C.fmtTC(t, C.fps());
    });
    tracks.addEventListener('pointerleave', () => { if (line) line.style.display = 'none'; });
  }

  // ---------- video sound goes on its own audio layer by default (linked, so they still move together) ----------
  C.cutting = { splitAudio: (() => { try { return localStorage.getItem('cutroom.splitAudio') !== '0'; } catch (_) { return true; } })() };
  C.cutting.setSplitAudio = (v) => { C.cutting.splitAudio = v; try { localStorage.setItem('cutroom.splitAudio', v ? '1' : '0'); } catch (_) {} C.toast(v ? 'New video clips put their sound on a separate audio layer' : 'New video clips keep their sound inside the video clip', 'info', 2500); };
  const baseAdd = C.addMediaClip;
  C.addMediaClip = (mediaId, start, trackId = null) => {
    const c = baseAdd(mediaId, start, trackId); if (!c || c.kind !== 'video') return c;
    const m = C.project.media[mediaId]; if (!m || !m.hasAudio) return c;
    const extra = C.audioTracksOf ? C.audioTracksOf(m).filter((k) => C.MR[k.id] && C.MR[k.id].status === 'ready') : [];
    if (!C.cutting.splitAudio && !extra.length) return c;
    const g = c.group || C.uid('g_'); const names = m.audioNames || [];
    const mk = (mid, name) => { const a = C.makeClip({ kind: 'audio', mediaId: mid, name, start: c.start, duration: c.duration, in: c.in, speed: c.speed, volume: c.volume, fadeIn: c.fadeIn, fadeOut: c.fadeOut, muted: c.muted }); a.trackId = C.findSpace('audio', a.start, a.duration); C.project.clips[a.id] = a; a.group = g; return a; };
    if (C.cutting.splitAudio) { mk(mediaId, c.name + (extra.length ? ` · ${names[0] || 'Audio 1'}` : ' (audio)')); c.audioDetached = true; }
    for (const k of extra) mk(k.id, c.name + ` · ${names[k.stream] || 'Audio ' + (k.stream + 1)}`);
    c.group = g;
    return c;
  };
  O.unlinkAudio = (c) => { const g = c && c.group; if (!g) return; C.act('Unlink audio', () => { for (const x of C.allClips()) if (x.group === g) x.group = null; }); C.toast('Video and audio unlinked — move them separately', 'ok', 1800); };
  C.cutting.init = () => { bladePreview(); renderBar(); };
  // keys: Q / W trims, Ctrl+J combine
  document.addEventListener('keydown', (e) => {
    if (C.mode !== 'video' || C.isTyping() || C.modalOpen() || (C.home && C.home.visible())) return;
    const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
    if (!ctrl && !e.altKey && k === 'q') { e.preventDefault(); O.trimTo('start'); }
    else if (!ctrl && !e.altKey && k === 'w') { e.preventDefault(); O.trimTo('end'); }
    else if (ctrl && k === 'j' && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); O.combine(); }
  }, true);
})(window.C);
