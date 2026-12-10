/* Cutroom — curve editor: bend how a keyframe moves, pick from curve presets, keep your own curves */
(function (C) {
  const CE = (C.curveEditor = {});
  const KF = C.kf;
  const GROUPS = ['Basic', 'Smooth', 'Slow down', 'Speed up', 'Playful'];
  const css = (name, def) => { try { return (getComputedStyle(document.documentElement).getPropertyValue(name) || '').trim() || def; } catch (_) { return def; } };

  // ---- small SVG picture of a curve (used in menus, lanes and the gallery)
  CE.thumb = (e, w = 46, h = 30) => {
    const n = 30, ys = KF.sample(e, n);
    const lo = Math.min(0, ...ys), hi = Math.max(1, ...ys), pad = 3;
    const sx = (i) => (pad + (i / n) * (w - 2 * pad)).toFixed(1), sy = (v) => (h - pad - ((v - lo) / (hi - lo)) * (h - 2 * pad)).toFixed(1);
    let d = '';
    ys.forEach((v, i) => {
      if (i && (e === 'hold' || e === 'steps')) d += `L${sx(i)},${sy(ys[i - 1])}`; // draw jumps as steps
      d += `${i ? 'L' : 'M'}${sx(i)},${sy(v)}`;
    });
    return `<svg class="cv-thumb" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><path class="cv-ref" d="M${pad},${sy(0)}L${w - pad},${sy(1)}"/><path class="cv-line" d="${d}"/></svg>`;
  };

  // every curve the gallery offers, by group
  CE.groups = () => {
    const g = GROUPS.map((name) => ({ name, items: KF.EASES.filter((x) => x[2] === name).map(([e, label]) => ({ e, label })) }));
    g.push({ name: 'Styles', items: KF.STYLES.map(([label, e]) => ({ e, label })) });
    g.push({ name: 'My curves', mine: true, items: KF.myCurves.map((x) => ({ e: x.e, label: x.name, id: x.id })) });
    return g;
  };

  // quick items for a right-click menu: common curves, your curves, then "Edit curve…"
  CE.QUICK = ['linear', 'sine', 'inout', 'out', 'in', 'back', 'bounce', 'elastic', 'hold'];
  CE.menuItems = (cur, pick, edit) => [
    ...CE.QUICK.map((e) => ({ label: 'Curve: ' + KF.easeLabel(e), icon: cur === e ? 'check' : null, action: () => pick(e) })),
    ...KF.myCurves.slice(0, 6).map((x) => ({ label: 'My curve: ' + x.name, icon: cur === x.e ? 'check' : null, action: () => pick(x.e) })),
    ...(edit ? [{ label: 'Edit curve…', icon: 'curve', action: edit }] : []),
  ];

  /* Build a curve editor inside `host`. o = { e, onChange(e), compact }
     Returns { get(), set(e), destroy() } */
  CE.mount = (host, o = {}) => {
    let e = o.e || 'linear';
    host.classList.add('cv-ed'); if (o.compact) host.classList.add('compact');
    host.innerHTML = `
      <div class="cv-left">
        <div class="cv-plotwrap"><canvas class="cv-plot" width="640" height="${o.compact ? 440 : 560}"></canvas><span class="cv-tag t-end">end value</span><span class="cv-tag t-start">start value</span></div>
        <canvas class="cv-run" width="640" height="96"></canvas>
        <div class="cv-nums">${['Handle 1 time', 'Handle 1 value', 'Handle 2 time', 'Handle 2 value'].map((l, i) => `<label title="${l}">${['X1', 'Y1', 'X2', 'Y2'][i]}<input class="num" data-i="${i}"></label>`).join('')}</div>
        <div class="cv-info"><b class="cv-name"></b><span class="hint cv-hint"></span></div>
      </div>
      <div class="cv-right"><div class="cv-gal"></div></div>`;
    const plot = host.querySelector('.cv-plot'), px = plot.getContext('2d');
    const run = host.querySelector('.cv-run'), rx = run.getContext('2d');
    const W = 640, H = plot.height, M = 34;
    let rg = [0, 1], drag = -1, hover = -1, raf = 0, alive = true;
    const acc = css('--accent', '#19d3c5'), ink = css('--text', '#e8eaf0');
    const bez = () => KF.toBezier(e);
    const fitRange = () => {
      const ys = KF.sample(e, 60), b = bez() || [];
      const lo = Math.min(0, ...ys, b[1] ?? 0, b[3] ?? 0), hi = Math.max(1, ...ys, b[1] ?? 1, b[3] ?? 1);
      rg = [lo - 0.12, hi + 0.12];
    };
    const X = (x) => M + x * (W - 2 * M), Y = (y) => H - M - ((y - rg[0]) / (rg[1] - rg[0])) * (H - 2 * M);
    const ix = (v) => (v - M) / (W - 2 * M), iy = (py) => rg[0] + ((H - M - py) / (H - 2 * M)) * (rg[1] - rg[0]);

    const draw = () => {
      px.clearRect(0, 0, W, H);
      px.fillStyle = 'rgba(0,0,0,.28)'; px.fillRect(0, 0, W, H);
      px.strokeStyle = 'rgba(255,255,255,.06)'; px.lineWidth = 1;
      for (let i = 0; i <= 8; i++) { const x = X(i / 8); px.beginPath(); px.moveTo(x, M / 2); px.lineTo(x, H - M / 2); px.stroke(); }
      px.setLineDash([6, 6]); px.strokeStyle = 'rgba(255,255,255,.22)';
      for (const v of [0, 1]) { px.beginPath(); px.moveTo(M / 2, Y(v)); px.lineTo(W - M / 2, Y(v)); px.stroke(); }
      px.setLineDash([]);
      px.strokeStyle = 'rgba(255,255,255,.12)'; px.beginPath(); px.moveTo(X(0), Y(0)); px.lineTo(X(1), Y(1)); px.stroke();
      const f = KF.ease(e), steps = e === 'hold' || e === 'steps';
      px.strokeStyle = acc; px.lineWidth = 4; px.lineJoin = 'round'; px.beginPath();
      let prev = 0;
      for (let i = 0; i <= 240; i++) {
        const k = i / 240, v = i === 240 ? 1 : f(k);
        if (i && steps && v !== prev) px.lineTo(X(k), Y(prev));
        i ? px.lineTo(X(k), Y(v)) : px.moveTo(X(k), Y(v)); prev = v;
      }
      px.stroke();
      // equal-time dots: close together = slow, far apart = fast
      px.fillStyle = ink;
      for (let i = 1; i < 16; i++) { const k = i / 16; px.beginPath(); px.arc(X(k), Y(f(k)), 3.2, 0, Math.PI * 2); px.fill(); }
      const b = bez();
      if (b) {
        [[0, 0, b[0], b[1]], [1, 1, b[2], b[3]]].forEach(([ax, ay, hx, hy], i) => {
          px.strokeStyle = 'rgba(255,255,255,.55)'; px.lineWidth = 2; px.beginPath(); px.moveTo(X(ax), Y(ay)); px.lineTo(X(hx), Y(hy)); px.stroke();
          px.fillStyle = drag === i || hover === i ? '#fff' : acc; px.strokeStyle = '#0b0c10'; px.lineWidth = 3;
          px.beginPath(); px.arc(X(hx), Y(hy), drag === i || hover === i ? 13 : 11, 0, Math.PI * 2); px.fill(); px.stroke();
        });
      }
      for (const [x, y] of [[0, 0], [1, 1]]) { px.fillStyle = '#ffe066'; px.save(); px.translate(X(x), Y(y)); px.rotate(Math.PI / 4); px.fillRect(-8, -8, 16, 16); px.strokeStyle = '#000'; px.lineWidth = 2; px.strokeRect(-8, -8, 16, 16); px.restore(); }
      host.querySelector('.t-end').style.top = (Y(1) / H) * 100 + '%';
      host.querySelector('.t-start').style.top = (Y(0) / H) * 100 + '%';
    };

    // the little ball that runs with the curve
    const t0 = performance.now();
    const loop = () => {
      if (!alive) return;
      if (!host.isConnected) { alive = false; return; }
      const T = 1.3, P = 0.55, ph = ((performance.now() - t0) / 1000) % (T + P), k = Math.min(1, ph / T);
      const f = KF.ease(e), v = k >= 1 ? 1 : f(k);
      rx.clearRect(0, 0, 640, 96);
      const L = 40, R = 600, x = (q) => L + q * (R - L);
      rx.strokeStyle = 'rgba(255,255,255,.14)'; rx.lineWidth = 4; rx.lineCap = 'round'; rx.beginPath(); rx.moveTo(L, 48); rx.lineTo(R, 48); rx.stroke();
      rx.fillStyle = 'rgba(255,255,255,.28)';
      for (let i = 0; i <= 12; i++) { const q = i === 12 ? 1 : f(i / 12); rx.beginPath(); rx.arc(x(q), 48, 4, 0, Math.PI * 2); rx.fill(); }
      rx.fillStyle = acc; rx.shadowColor = acc; rx.shadowBlur = 18; rx.beginPath(); rx.arc(x(v), 48, 17, 0, Math.PI * 2); rx.fill(); rx.shadowBlur = 0;
      draw();
      px.fillStyle = '#fff'; px.beginPath(); px.arc(X(k), Y(v), 6, 0, Math.PI * 2); px.fill();
      raf = requestAnimationFrame(loop);
    };

    const nums = [...host.querySelectorAll('.cv-nums input')];
    const sync = () => {
      const b = bez();
      nums.forEach((n, i) => { n.disabled = !b; if (document.activeElement !== n) n.value = b ? (+b[i].toFixed(3)).toString() : ''; });
      host.querySelector('.cv-name').textContent = KF.easeLabel(e);
      host.querySelector('.cv-hint').textContent = b ? 'Drag the round handles (Shift snaps). Dots close together = slow, far apart = fast. Double-click resets to linear.' : 'This curve bounces or jumps, so it has no handles. Drag on the graph to turn it into your own smooth curve.';
      host.querySelectorAll('.cv-item').forEach((it) => it.classList.toggle('on', it.dataset.e === e));
    };
    const set = (ne, refit = true, quiet = false) => { e = ne; if (refit) fitRange(); sync(); if (!quiet) o.onChange && o.onChange(e); };

    // ---- gallery
    const gal = host.querySelector('.cv-gal');
    const fillGallery = () => {
      gal.innerHTML = '';
      for (const g of CE.groups()) {
        const sec = C.h(`<div class="cv-group"><div class="cv-gname">${C.esc(g.name)}</div><div class="cv-items"></div></div>`);
        const box = sec.querySelector('.cv-items');
        if (g.mine) {
          const add = C.h(`<button class="cv-item cv-add" title="Keep the curve you have now">${C.icon('plus')}<span>Save this curve</span></button>`);
          add.onclick = () => nameRow(null);
          box.appendChild(add);
        }
        for (const it of g.items) {
          const b = C.h(`<button class="cv-item" data-e="${C.esc(it.e)}" title="${C.esc(it.label)}">${CE.thumb(it.e)}<span>${C.esc(it.label)}</span></button>`);
          b.onclick = () => set(it.e);
          if (it.id) b.oncontextmenu = (ev) => {
            ev.preventDefault();
            C.menu(ev.clientX, ev.clientY, [
              { label: 'Rename', icon: 'pen', action: () => nameRow(it.id) },
              { label: 'Replace with the curve on screen', icon: 'refresh', action: () => { KF.updateCurve(it.id, e); fillGallery(); } },
              { label: 'Delete curve', icon: 'trash', action: () => { KF.removeCurve(it.id); fillGallery(); } },
            ]);
          };
          box.appendChild(b);
        }
        if (g.mine && !g.items.length) box.appendChild(C.h('<div class="hint cv-empty">Curves you save show up here on this computer. Right-click one to rename, update or delete it.</div>'));
        gal.appendChild(sec);
      }
      sync();
    };
    // inline naming (a second dialog would close this one)
    const nameRow = (id) => {
      gal.querySelector('.cv-namerow')?.remove();
      const cur = id ? KF.myCurves.find((x) => x.id === id) : null;
      const row = C.h(`<div class="cv-namerow"><input class="text-input" maxlength="40" placeholder="Curve name" value="${C.esc(cur ? cur.name : 'My curve ' + (KF.myCurves.length + 1))}"><button class="btn primary">${id ? 'Rename' : 'Save'}</button></div>`);
      const inp = row.querySelector('input');
      const ok = () => { const n = inp.value.trim(); if (!n) return; if (id) KF.renameCurve(id, n); else KF.saveCurve(n, e); fillGallery(); C.toast(id ? 'Curve renamed' : `Saved “${C.esc(n)}” to My curves`, 'ok', 1400); };
      row.querySelector('button').onclick = ok;
      inp.onkeydown = (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') ok(); if (ev.key === 'Escape') row.remove(); };
      const mine = [...gal.querySelectorAll('.cv-group')].pop(); mine.insertBefore(row, mine.querySelector('.cv-items'));
      inp.focus(); inp.select();
    };

    // ---- dragging the handles
    const at = (ev) => { const r = plot.getBoundingClientRect(); return [((ev.clientX - r.left) / r.width) * W, ((ev.clientY - r.top) / r.height) * H]; };
    const nearest = (mx, my) => {
      const b = bez(); if (!b) return -1;
      return Math.hypot(X(b[0]) - mx, Y(b[1]) - my) <= Math.hypot(X(b[2]) - mx, Y(b[3]) - my) ? 0 : 1;
    };
    plot.addEventListener('pointermove', (ev) => {
      if (drag >= 0) return;
      const [mx, my] = at(ev), b = bez(), n = nearest(mx, my);
      hover = b && n >= 0 && Math.hypot(X(b[n * 2]) - mx, Y(b[n * 2 + 1]) - my) < 26 ? n : -1;
      plot.style.cursor = hover >= 0 ? 'grab' : 'crosshair';
    });
    plot.addEventListener('pointerleave', () => { hover = -1; });
    plot.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      let b = bez();
      if (!b) { b = KF.toBezier(/-in$/.test(e) ? 'in' : 'out'); e = KF.cb(b); fitRange(); }
      const [mx, my] = at(ev);
      drag = nearest(mx, my); if (drag < 0) return;
      try { plot.setPointerCapture(ev.pointerId); } catch (_) {}
      plot.style.cursor = 'grabbing';
      const lock = rg.slice();
      const mv = (m) => {
        const [x, y] = at(m); rg = lock;
        const p = bez() || b.slice();
        p[drag * 2] = C.clamp(ix(x), 0, 1); p[drag * 2 + 1] = C.clamp(iy(y), -1.5, 2.5);
        if (m.shiftKey) { p[drag * 2] = Math.round(p[drag * 2] * 20) / 20; p[drag * 2 + 1] = Math.round(p[drag * 2 + 1] * 20) / 20; }
        set(KF.cb(p), false);
      };
      const up = () => { plot.removeEventListener('pointermove', mv); plot.removeEventListener('pointerup', up); plot.removeEventListener('pointercancel', up); drag = -1; plot.style.cursor = 'grab'; fitRange(); sync(); };
      plot.addEventListener('pointermove', mv); plot.addEventListener('pointerup', up); plot.addEventListener('pointercancel', up);
      mv(ev);
    });
    plot.addEventListener('dblclick', () => set('linear'));
    nums.forEach((n) => {
      n.onkeydown = (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') n.blur(); };
      n.onchange = () => { const b = bez(); if (!b) return; const v = parseFloat(n.value); if (isNaN(v)) return sync(); b[+n.dataset.i] = v; set(KF.cb(b)); };
    });

    fitRange(); fillGallery(); sync();
    raf = requestAnimationFrame(loop);
    return { get: () => e, set: (ne) => set(ne, true, true), destroy: () => { alive = false; cancelAnimationFrame(raf); } };
  };

  /* The curve editor as a dialog. o = { e, title, scopes: [[id, label]], scope, onPreview(e, scope, revert), play() }
     Resolves { e, scope } when applied, or null when cancelled (onPreview(original, scope, true) is called first). */
  CE.open = (o = {}) => new Promise((resolve) => {
    const start = o.e || 'linear';
    let scope = o.scope || (o.scopes && o.scopes[0] && o.scopes[0][0]) || 'key', done = false, ed = null;
    const scopes = o.scopes || [];
    const { el, close } = C.modal(`
      <div class="modal-head"><h2>${C.icon('curve')} ${C.esc(o.title || 'Keyframe curve')}</h2><button class="icon-btn" data-x>${C.icon('x')}</button></div>
      <div class="modal-body cv-host"></div>
      <div class="modal-foot cv-foot">
        ${scopes.length > 1 ? `<label class="cv-scope">Use on <select class="select compact">${scopes.map(([id, l]) => `<option value="${id}" ${id === scope ? 'selected' : ''}>${C.esc(l)}</option>`).join('')}</select></label>` : ''}
        ${o.play ? `<button class="btn" data-play>${C.icon('play')}<span>Play this part</span></button>` : ''}
        <span style="flex:1"></span>
        <button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Apply curve</button>
      </div>`, { cls: 'wide cv-modal', onClose: () => { ed && ed.destroy(); if (!done) { done = true; o.onPreview && o.onPreview(start, scope, true); resolve(null); } } });
    ed = CE.mount(el.querySelector('.cv-host'), { e: start, onChange: (e) => o.onPreview && o.onPreview(e, scope, false) });
    const sc = el.querySelector('.cv-scope select');
    if (sc) sc.onchange = () => { o.onPreview && o.onPreview(start, scope, true); scope = sc.value; o.onPreview && o.onPreview(ed.get(), scope, false); };
    const pb = el.querySelector('[data-play]'); if (pb) pb.onclick = () => o.play();
    el.querySelectorAll('[data-x]').forEach((b) => (b.onclick = () => close()));
    el.querySelector('[data-ok]').onclick = () => { done = true; const e = ed.get(); close(); resolve({ e, scope }); };
  });

  // Edit the curve of keyframes on a clip as one undo step.
  // scopeMap: { id: { label, keys: [keyframe objects] } }, firstScope: the id selected at the start
  CE.editKeys = async (c, title, scopeMap, firstScope, playRange) => {
    const all = new Set(); for (const id in scopeMap) for (const k of scopeMap[id].keys) all.add(k);
    const before = new Map([...all].map((k) => [k, k.e]));
    const first = scopeMap[firstScope].keys[0];
    C.begin();
    const res = await CE.open({
      e: (first && first.e) || 'linear', title,
      scopes: Object.keys(scopeMap).map((id) => [id, scopeMap[id].label]), scope: firstScope,
      onPreview: (e, scope, revert) => {
        for (const k of all) k.e = before.get(k);
        if (!revert) for (const k of scopeMap[scope].keys) k.e = e;
        C.engine.requestDraw();
      },
      play: playRange ? () => {
        const [a, b] = playRange(); C.engine.seek(a); C.engine.play();
        const stop = () => { if (!C.UI.playing) return; if (C.UI.playhead >= b - 1e-3) { C.engine.pause(); C.engine.seek(b); } else requestAnimationFrame(stop); };
        requestAnimationFrame(stop);
      } : null,
    });
    if (!res) { for (const k of all) k.e = before.get(k); C.commit('Keyframe curve'); return null; }
    C.commit('Keyframe curve: ' + KF.easeLabel(res.e));
    return res;
  };
})(window.C);
