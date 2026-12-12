/* Cutroom — edit styles: one click turns a set of clips into a short-form edit (beat markers from the music, speed ramps,
   quick transitions and a look whose hits land on the beat). Everything it adds stays editable, and it's one undo step. */
(function (C) {
  const ES = (C.editStyles = {});
  ES.STYLES = [
    { id: 'velocity', name: 'Velocity edit', icon: '⚡', look: 'bp_velocity', ramp: 'velocity', tr: 'zoomIn', trDur: 0.25, every: 1, desc: 'Races in, slow-motion hit, races out — with motion trails, punch-ins and flashes on the beat.' },
    { id: 'phonk', name: 'Phonk edit', icon: '💀', look: 'bp_phonk', ramp: 'slowhit', tr: 'rgbGlitch', trDur: 0.2, every: 1, desc: 'Dark and contrasty, hard shakes, red flashes and RGB hits on every beat.' },
    { id: 'hype', name: 'Hype highlight', icon: '🏆', look: 'bp_hype', ramp: 'timestop', tr: 'whipLeft', trDur: 0.25, every: 2, desc: 'Sports-highlight punch-ins, exposure pops on the big beats and whip pans between clips.' },
    { id: 'amv', name: 'Anime edit', icon: '🌸', look: 'bp_amv', ramp: 'double', tr: 'flash', trDur: 0.2, every: 1, desc: 'Glowing light trails, color jumps and flash cuts that follow the music.' },
    { id: 'vlog', name: 'Soft glow vlog', icon: '☀️', look: 'bp_dreampop', ramp: null, tr: 'dissolve', trDur: 0.35, every: 2, desc: 'Warm glow, gentle pulses on the beat and soft dissolves.' },
  ];
  const visual = (c) => c.kind === 'video' || c.kind === 'image';
  // the clips a style works on: the selected video/image clips, else everything on the main (lowest) video track
  ES.targets = () => {
    const sel = C.selectedClips().filter(visual);
    if (sel.length) return sel.sort((a, b) => a.start - b.start);
    const vids = C.tracks().filter((t) => t.type === 'video' && C.clipsOn(t.id).some(visual));
    const main = vids[vids.length - 1];
    return main ? C.clipsOn(main.id).filter(visual).sort((a, b) => a.start - b.start) : [];
  };
  // the music: the longest clip with sound on an audio track, else the longest video with sound
  ES.music = () => {
    const by = (list) => list.filter((c) => C.hasAudio(c) && !c.muted).sort((a, b) => b.duration - a.duration)[0] || null;
    return by(C.allClips().filter((c) => c.kind === 'audio' && !(c.group && C.allClips().some((v) => v.kind === 'video' && v.group === c.group)))) || by(C.allClips().filter((c) => c.kind === 'audio')) || by(C.allClips().filter((c) => c.kind === 'video'));
  };

  // o = { beats, ramps, transitions, look } (all default on)
  ES.apply = async (id, o = {}) => {
    const st = ES.STYLES.find((s) => s.id === id); if (!st) return null;
    o = Object.assign({ beats: true, ramps: true, transitions: true, look: true }, o);
    const list = ES.targets();
    if (!list.length) { C.toast('Add some video clips first — an edit style works on the selected clips, or on everything on your main video track', 'info', 4200); return null; }
    const ids = list.map((c) => c.id);
    const music = ES.music();
    if (o.beats && music && !C.beats.count()) await C.beats.detect(music, st.every);
    const res = { ramps: 0, transitions: 0, look: null, beats: C.beats.count() };
    C.act('Edit style: ' + st.name, () => {
      const clips = ids.map((i) => C.project.clips[i]).filter(Boolean);
      if (o.ramps && st.ramp) res.ramps = C.speedRamp.apply(clips.filter((c) => c.kind === 'video'), st.ramp, { noUndo: true, quiet: true });
      if (o.transitions && st.tr) {
        const now = ids.map((i) => C.project.clips[i]).filter(Boolean).sort((a, b) => a.start - b.start);
        const cuts = now.filter((c) => { const p = C.prevAdjacent(c); return p && visual(p); });
        C.ops.setTransition(cuts, st.tr, st.trDur); res.transitions = cuts.length;
      }
      if (o.look && st.look) {
        const now = ids.map((i) => C.project.clips[i]).filter(Boolean);
        const a = Math.min(...now.map((c) => c.start)), b = Math.max(...now.map(C.clipEnd));
        const preset = C.fx.BUILTIN_PRESETS.find((p) => p.id === st.look);
        const tid = C.addTrack('video', 0); C.renumberTracks(); C.project.tracks[tid].name = 'Edit style';
        const fx = C.ops.addEffectClip(C.presets.instantiate(preset).effects, a, tid, st.name);
        fx.duration = Math.max(C.frame(), C.snapTime(b - a)); res.look = fx.id;
      }
    });
    C.toast(`${st.icon} ${st.name}: ${[res.beats ? res.beats + ' beats' : 'no beat markers (hits follow 120 BPM)', res.ramps ? res.ramps + ' speed ramps' : '', res.transitions ? res.transitions + ' transitions' : ''].filter(Boolean).join(' · ')} — Ctrl+Z undoes it`, 'ok', 4200);
    return res;
  };

  ES.open = () => {
    const music = ES.music(), n = ES.targets().length, beats = C.beats.count();
    let pick = ES._last || 'velocity';
    const { el, close } = C.modal(`<div class="modal-head"><h2>${C.icon('bolt')} Edit styles</h2><button class="icon-btn" data-close>${C.icon('x')}</button></div>
      <div class="modal-body">
        <p class="hint" style="margin:0 0 12px">Turns ${n ? `<b style="color:var(--text)">${n} clip${n > 1 ? 's' : ''}</b>` : 'your clips'} into a short-form edit in one go. Everything it adds is normal clips, ramps and effects you can change afterwards — and Ctrl+Z takes it all back.</p>
        <div class="es-grid">${ES.STYLES.map((s) => `<button class="es-card ${s.id === pick ? 'on' : ''}" data-s="${s.id}"><span class="es-ico">${s.icon}</span><b>${C.esc(s.name)}</b><span class="hint">${C.esc(s.desc)}</span></button>`).join('')}</div>
        <div class="es-opts">
          <label class="ph-chk"><input type="checkbox" data-o="beats" ${music ? 'checked' : 'disabled'}> ${beats ? `Use the ${beats} beat markers you have` : music ? `Find the beat in “${C.esc(music.name)}”` : 'Find the beat (add some music first)'}</label>
          <label class="ph-chk"><input type="checkbox" data-o="ramps" checked> Speed ramps on the video clips</label>
          <label class="ph-chk"><input type="checkbox" data-o="transitions" checked> Quick transitions between clips</label>
          <label class="ph-chk"><input type="checkbox" data-o="look" checked> The look, with hits on the beat (as an effect clip on top)</label>
        </div>
      </div>
      <div class="modal-foot"><button class="btn" data-close>Cancel</button><button class="btn primary" id="esGo">${C.icon('bolt')}<span>Apply style</span></button></div>`, { cls: 'es-modal' });
    el.querySelectorAll('[data-close]').forEach((b) => (b.onclick = close));
    el.querySelectorAll('.es-card').forEach((b) => (b.onclick = () => { pick = b.dataset.s; el.querySelectorAll('.es-card').forEach((x) => x.classList.toggle('on', x === b)); }));
    el.querySelector('#esGo').onclick = async () => {
      const o = {}; el.querySelectorAll('[data-o]').forEach((i) => (o[i.dataset.o] = i.checked));
      ES._last = pick; close(); await ES.apply(pick, o);
    };
  };
})(window.C);
