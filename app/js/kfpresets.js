/* Cutroom — animation preset editor: make your own presets or customize a copy of a built-in one */
(function (C) {
  const KT = C.kfTemplates, CE = C.curveEditor;
  const PE = (C.kfPresetEditor = {});
  const PROPS = [['t.x', 'Position X', 'add'], ['t.y', 'Position Y', 'add'], ['t.scale', 'Scale', 'mul'], ['t.rotation', 'Rotation', 'add'], ['t.opacity', 'Opacity', 'mul'], ['fx.blur', 'Blur', 'abs'], ['volume', 'Volume', 'mul']];
  const MODES = [['mul', '× of where it is'], ['add', '+ added to where it is'], ['abs', '= exact value']];
  // how a value is shown: [factor, unit] per property and mode
  const unit = (path, mode) => {
    if (path === 't.x' || path === 't.y') return mode === 'mul' ? [100, '%'] : [100, path === 't.x' ? '% of width' : '% of height'];
    if (path === 't.rotation') return mode === 'mul' ? [100, '%'] : [1, '°'];
    if (path === 'fx.blur') return mode === 'mul' ? [100, '%'] : [1, 'px'];
    return [100, '%'];
  };
  const neutral = (mode, path) => (mode === 'mul' ? 1 : mode === 'abs' ? (KT.DEF[path] ?? 0) : 0);
  const name = (p) => (PROPS.find((x) => x[0] === p) || [p, p])[1];
  const r4 = (n) => Math.round(n * 10000) / 10000;

  PE.open = (tpl, o = {}) => {
    const t = C.deep(tpl);
    t.keys = t.keys || {}; t.dur = t.dur || 0.6; t.place = KT.place(t); t.icon = t.icon || '⭐';
    for (const p in t.keys) t.keys[p].sort((a, b) => a[0] - b[0]);
    let selP = Object.keys(t.keys)[0] || null, selI = 0, playing = true, p0 = performance.now(), scrub = null, raf = 0, curve = null;
    const audioOnly = () => Object.keys(t.keys).length > 0 && Object.keys(t.keys).every((p) => p === 'volume');
    const { el, close } = C.modal(`
      <div class="modal-head"><h2>${o.isNew ? 'New animation preset' : 'Edit animation preset'}</h2><button class="icon-btn" data-close>${C.icon('x')}</button></div>
      <div class="modal-body kp-ed">
        <div class="kp-left">
          <div class="kp-stagewrap"><canvas class="kp-stage" width="640" height="380"></canvas><button class="icon-btn kp-play" data-tip="Play / pause">${C.icon('pause')}</button></div>
          <div class="kp-scrub"><div class="kp-prog"></div></div>
          <div class="kp-form">
            <label>Name<input class="text-input" data-f="name" maxlength="40"></label>
            <label class="kp-icon">Icon<input class="text-input" data-f="icon" maxlength="4"></label>
            <label>Goes<select class="select" data-f="place">${KT.PLACES.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
            <label>Length<span class="kp-len"><input type="range" min="0.1" max="5" step="0.05" data-f="dur"><input class="num" data-f="durN"> s</span></label>
          </div>
        </div>
        <div class="kp-right">
          <div class="kp-props"></div>
          <div class="kp-addrow"><select class="select compact kp-addsel"><option value="">+ Animate another property…</option></select></div>
          <div class="kp-key"></div>
          <div class="kp-curve"></div>
        </div>
      </div>
      <div class="modal-foot">
        ${!o.isNew && t.id ? `<button class="btn danger" data-a="del">${C.icon('trash')}<span>Delete</span></button>` : ''}
        <span style="flex:1"></span>
        <button class="btn" data-close>Cancel</button>
        <button class="btn" data-a="save">Save preset</button>
        ${o.clip ? `<button class="btn primary" data-a="saveAdd">Save & add to clip</button>` : ''}
      </div>`, { cls: 'wide kp-modal', onClose: () => { cancelAnimationFrame(raf); curve && curve.destroy(); } });

    // ---- form
    const f = (k) => el.querySelector(`[data-f=${k}]`);
    f('name').value = t.name || ''; f('icon').value = t.icon; f('place').value = t.place;
    const showDur = () => { f('dur').value = t.dur; f('durN').value = (+t.dur).toFixed(2); C.setRangeFill && C.setRangeFill(f('dur')); };
    showDur();
    [f('name'), f('icon'), f('durN')].forEach((i) => i.addEventListener('keydown', (e) => e.stopPropagation()));
    f('name').oninput = () => { t.name = f('name').value; };
    f('icon').oninput = () => { t.icon = f('icon').value.trim() || '⭐'; };
    f('place').onchange = () => { t.place = f('place').value; restart(); };
    f('dur').oninput = () => { t.dur = +f('dur').value; showDur(); restart(); };
    f('durN').onchange = () => { const v = parseFloat(f('durN').value); if (v > 0) t.dur = C.clamp(v, 0.05, 30); showDur(); restart(); };

    // ---- preview stage
    const cv = el.querySelector('.kp-stage'), g = cv.getContext('2d');
    const acc = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#19d3c5';
    const restart = () => { p0 = performance.now(); scrub = null; };
    const progress = () => {
      if (scrub != null) return scrub;
      const s = (performance.now() - p0) / 1000, d = Math.max(0.05, t.dur);
      if (t.place === 'Loop') return (s / d) % 1;
      return Math.min(1, (s % (d + 0.8)) / d);
    };
    const draw = () => {
      const p = playing ? progress() : scrub ?? progress();
      const q = KT.pose(t, p);
      const W = 640, H = 380, fw = 448, fh = 252, fx = (W - fw) / 2, fy = (H - fh) / 2;
      g.clearRect(0, 0, W, H); g.fillStyle = '#0b0c10'; g.fillRect(0, 0, W, H);
      if (audioOnly()) {
        const v = q.volume;
        g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(fx, fy, fw, fh);
        for (let i = 0; i < 48; i++) { const h = (0.25 + 0.75 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6))) * fh * 0.8 * Math.min(1.5, v); g.fillStyle = acc; g.fillRect(fx + 8 + i * 9, H / 2 - h / 2, 5, h); }
        g.fillStyle = '#fff'; g.font = '600 22px Segoe UI, sans-serif'; g.fillText(`Volume ${Math.round(v * 100)}%`, fx + 12, fy + 30);
      } else {
        g.save();
        g.translate(fx + fw / 2 + q['t.x'] * fw, fy + fh / 2 + q['t.y'] * fh);
        g.rotate((q['t.rotation'] * Math.PI) / 180); g.scale(q['t.scale'], q['t.scale']);
        g.globalAlpha = C.clamp(q['t.opacity'], 0, 1);
        if (q['fx.blur'] > 0.3) g.filter = `blur(${Math.min(30, q['fx.blur'] / 3)}px)`;
        const grd = g.createLinearGradient(-fw / 2, -fh / 2, fw / 2, fh / 2); grd.addColorStop(0, acc); grd.addColorStop(1, '#6b5bff');
        g.fillStyle = grd; g.beginPath(); g.roundRect ? g.roundRect(-fw / 2, -fh / 2, fw, fh, 10) : g.rect(-fw / 2, -fh / 2, fw, fh); g.fill();
        g.fillStyle = 'rgba(255,255,255,.92)'; g.font = '700 72px Segoe UI, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t.icon || 'Aa', 0, 4);
        g.restore();
        // outside the frame is dimmed, so you can see things fly in from off-screen
        g.fillStyle = 'rgba(11,12,16,.72)';
        g.fillRect(0, 0, W, fy); g.fillRect(0, fy + fh, W, H - fy - fh); g.fillRect(0, fy, fx, fh); g.fillRect(fx + fw, fy, W - fx - fw, fh);
        g.strokeStyle = 'rgba(255,255,255,.35)'; g.setLineDash([6, 6]); g.strokeRect(fx, fy, fw, fh); g.setLineDash([]);
      }
      el.querySelector('.kp-prog').style.width = p * 100 + '%';
      raf = requestAnimationFrame(draw);
    };
    el.querySelector('.kp-play').onclick = (e) => { playing = !playing; if (playing) restart(); else scrub = progress(); e.currentTarget.innerHTML = C.icon(playing ? 'pause' : 'play'); };
    const sb = el.querySelector('.kp-scrub');
    sb.addEventListener('pointerdown', (e) => {
      playing = false; el.querySelector('.kp-play').innerHTML = C.icon('play');
      const r = sb.getBoundingClientRect(); const mv = (m) => { scrub = C.clamp((m.clientX - r.left) / r.width, 0, 1); };
      mv(e); const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
      addEventListener('pointermove', mv); addEventListener('pointerup', up);
    });

    // ---- properties & keys
    const propsBox = el.querySelector('.kp-props'), keyBox = el.querySelector('.kp-key'), curveBox = el.querySelector('.kp-curve');
    const addSel = el.querySelector('.kp-addsel');
    const renderAdd = () => { addSel.innerHTML = '<option value="">+ Animate another property…</option>' + PROPS.filter(([p]) => !t.keys[p]).map(([p, l]) => `<option value="${p}">${l}</option>`).join(''); };
    addSel.onchange = () => {
      const p = addSel.value; if (!p) return;
      const def = PROPS.find((x) => x[0] === p); const m = def[2], n = neutral(m, p);
      t.keys[p] = [[0, m === 'mul' ? (p === 't.opacity' || p === 'volume' ? 0 : 0.8) : p === 'fx.blur' ? 20 : p === 't.rotation' ? -15 : 0.1, m, 'out'], [1, n, m]];
      selP = p; selI = 0; renderProps();
    };
    const renderProps = () => {
      propsBox.innerHTML = '';
      const paths = Object.keys(t.keys);
      if (!paths.length) propsBox.appendChild(C.h('<p class="hint">Nothing is animated yet — pick a property below.</p>'));
      for (const p of paths) {
        const keys = t.keys[p], mode = keys[0][2] || 'abs';
        const row = C.h(`<div class="kp-prop ${p === selP ? 'on' : ''}">
          <div class="kp-phead"><b>${C.esc(name(p))}</b><select class="select compact">${MODES.map(([v, l]) => `<option value="${v}" ${v === mode ? 'selected' : ''}>${l}</option>`).join('')}</select><button class="icon-btn" data-tip="Stop animating ${C.esc(name(p))}">${C.icon('x')}</button></div>
          <div class="kp-lane" title="Drag keyframes · double-click to add one · right-click to remove"></div></div>`);
        const lane = row.querySelector('.kp-lane');
        keys.forEach((k, i) => {
          const d = C.h(`<span class="kl-d k-${C.kf.easeKind(k[3])} ${p === selP && i === selI ? 'on' : ''}" style="left:${k[0] * 100}%"></span>`);
          d.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            e.preventDefault(); e.stopPropagation(); selP = p; selI = i;
            const r = lane.getBoundingClientRect();
            const mv = (m) => { k[0] = r4(C.clamp(Math.round(((m.clientX - r.left) / r.width) * 100) / 100, 0, 1)); d.style.left = k[0] * 100 + '%'; scrub = k[0]; };
            const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); keys.sort((a, b) => a[0] - b[0]); selI = keys.indexOf(k); scrub = null; renderProps(); };
            addEventListener('pointermove', mv); addEventListener('pointerup', up);
          });
          d.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            C.menu(e.clientX, e.clientY, [{ label: 'Delete keyframe', icon: 'trash', disabled: keys.length < 2, action: () => { keys.splice(i, 1); selI = Math.max(0, Math.min(selI, keys.length - 1)); renderProps(); } }]);
          });
          lane.appendChild(d);
        });
        lane.addEventListener('dblclick', (e) => {
          const r = lane.getBoundingClientRect(); const fr = r4(C.clamp((e.clientX - r.left) / r.width, 0, 1));
          if (keys.some((k) => Math.abs(k[0] - fr) < 0.01)) return;
          const v = C.kf.value({ kf: { p: keys.map(([a, b, , e2]) => ({ t: a, v: b, e: e2 || 'linear' })) } }, 'p', fr);
          const prev = [...keys].reverse().find((k) => k[0] < fr);
          keys.push([fr, r4(v), mode, prev ? prev[3] || 'linear' : 'linear']); keys.sort((a, b) => a[0] - b[0]);
          selP = p; selI = keys.findIndex((k) => k[0] === fr); renderProps();
        });
        lane.addEventListener('pointerdown', (e) => { if (e.target === lane && selP !== p) { selP = p; selI = 0; renderProps(); } });
        row.querySelector('select').onchange = (e) => {
          // switching how values are read: convert so the motion looks the same on a "typical" clip
          const nm = e.target.value, base = KT.DEF[p] ?? (p === 't.x' || p === 't.y' ? 0.5 : 0);
          for (const k of keys) { const abs = KT.val(base, k[1], k[2] || mode); k[1] = r4(nm === 'mul' ? (Math.abs(base) > 1e-6 ? abs / base : abs) : nm === 'add' ? abs - base : abs); k[2] = nm; }
          renderProps();
        };
        row.querySelector('.icon-btn').onclick = () => { delete t.keys[p]; if (selP === p) { selP = Object.keys(t.keys)[0] || null; selI = 0; } renderProps(); };
        row.querySelector('.kp-phead b').onclick = () => { selP = p; selI = 0; renderProps(); };
        propsBox.appendChild(row);
      }
      renderAdd(); renderKey();
    };
    const renderKey = () => {
      keyBox.innerHTML = '';
      const keys = selP && t.keys[selP]; const k = keys && keys[selI];
      if (!k) { curve && curve.destroy(); curve = null; curveBox.innerHTML = ''; return; }
      const mode = k[2] || 'abs', [fac, u] = unit(selP, mode);
      const last = selI === keys.length - 1;
      const row = C.h(`<div class="kp-keyrow"><b>${C.esc(name(selP))} · keyframe ${selI + 1}</b>
        <label>At<input class="num" data-k="f" value="${Math.round(k[0] * 100)}">%</label>
        <label>Value<input class="num" data-k="v" value="${+(k[1] * fac).toFixed(2)}">${C.esc(u)}</label></div>`);
      row.querySelectorAll('input').forEach((i) => {
        i.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') i.blur(); };
        i.onchange = () => {
          const v = parseFloat(i.value); if (isNaN(v)) return renderKey();
          if (i.dataset.k === 'f') { k[0] = r4(C.clamp(v / 100, 0, 1)); keys.sort((a, b) => a[0] - b[0]); selI = keys.indexOf(k); renderProps(); }
          else { k[1] = r4(v / fac); }
        };
      });
      keyBox.appendChild(row);
      if (last) {
        curve && curve.destroy(); curve = null;
        curveBox.innerHTML = '<p class="hint kp-lasthint">This is the last keyframe of this property — its curve has nothing to lead into. Pick an earlier keyframe to shape the move.</p>';
      } else {
        if (!curve || !curveBox.querySelector('.cv-plot')) { curveBox.innerHTML = ''; curve = CE.mount(curveBox, { e: k[3] || 'linear', compact: true, onChange: (e) => { const kk = t.keys[selP] && t.keys[selP][selI]; if (kk) { kk[3] = e; const d = propsBox.querySelector('.kp-prop.on .kl-d.on'); if (d) d.className = `kl-d k-${C.kf.easeKind(e)} on`; } } }); }
        else curve.set(k[3] || 'linear');
      }
    };

    // ---- save
    const collect = () => {
      const out = C.deep(t);
      out.name = (out.name || '').trim() || 'My animation';
      for (const p of Object.keys(out.keys)) { if (!out.keys[p].length) delete out.keys[p]; else out.keys[p].sort((a, b) => a[0] - b[0]); }
      if (!Object.keys(out.keys).length) { C.toast('Animate at least one property first', 'info'); return null; }
      return out;
    };
    const done = (addToClip) => {
      const out = collect(); if (!out) return;
      const saved = KT.save(out);
      close();
      if (addToClip && o.clip) {
        const c = C.getClip(o.clip.id) || o.clip;
        C.act('Animation: ' + saved.name, () => KT.apply(c, saved, { len: C.kfEditor.len, str: C.kfEditor.str }));
        C.tl.render();
      }
      C.kfEditor.group = 'Mine';
      C.inspector && C.inspector.render(true);
      C.toast(`Saved “${C.esc(saved.name)}” to My presets`, 'ok', 1600);
    };
    el.querySelector('[data-a=save]').onclick = () => done(false);
    const sa = el.querySelector('[data-a=saveAdd]'); if (sa) sa.onclick = () => done(true);
    const del = el.querySelector('[data-a=del]');
    if (del) del.onclick = () => { KT.remove(t.id); close(); C.inspector && C.inspector.render(true); C.toast('Preset deleted', 'info', 1200); };

    renderProps();
    raf = requestAnimationFrame(draw);
  };
})(window.C);
