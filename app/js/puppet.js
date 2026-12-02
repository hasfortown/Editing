/* Cutroom — Puppet tool (pins that bend images, video, text & shapes) + image rigs with presets.
   Deformation: moving-least-squares rigid (Schaefer et al. 2006) — parts stay natural, like After Effects' Puppet pin. */
(function (C) {
  const PP = (C.puppet = {});
  const NS = 'http://www.w3.org/2000/svg';
  let svg = null, scratch = null;
  const pinsOf = (c) => (c && c.puppet && c.puppet.pins ? Object.entries(c.puppet.pins) : []);
  PP.active = (c) => !!(c && c.puppet && c.puppet.on !== false && pinsOf(c).some(([, p]) => Math.abs(p.dx || 0) > 1e-5 || Math.abs(p.dy || 0) > 1e-5));

  // ---------- deformation: (u,v) in 0..1 rest space -> deformed (u,v) ----------
  PP.mapper = (pup, w, h) => {
    const P = pinsOf({ puppet: pup }).map(([, p]) => ({ px: p.x * w, py: p.y * h, qx: (p.x + (p.dx || 0)) * w, qy: (p.y + (p.dy || 0)) * h }));
    const stiff = pup.stiff ?? 1;
    return (u, v) => {
      const vx = u * w, vy = v * h; let sw = 0, psx = 0, psy = 0, qsx = 0, qsy = 0; const ws = [];
      for (const p of P) { const d2 = (p.px - vx) ** 2 + (p.py - vy) ** 2; if (d2 < 1e-6) return [p.qx / w, p.qy / h]; const wi = 1 / Math.pow(d2, stiff); ws.push(wi); sw += wi; psx += wi * p.px; psy += wi * p.py; qsx += wi * p.qx; qsy += wi * p.qy; }
      psx /= sw; psy /= sw; qsx /= sw; qsy /= sw;
      const dx = vx - psx, dy = vy - psy; let fx = 0, fy = 0;
      P.forEach((p, i) => { const wi = ws[i]; const ax = p.px - psx, ay = p.py - psy, bx = p.qx - qsx, by = p.qy - qsy;
        const A00 = wi * (ax * dx + ay * dy), A01 = wi * (ax * dy - ay * dx), A10 = -A01, A11 = A00; fx += bx * A00 + by * A10; fy += bx * A01 + by * A11; });
      const fl = Math.hypot(fx, fy), dl = Math.hypot(dx, dy);
      if (fl < 1e-9) return [(dx + qsx) / w, (dy + qsy) / h];
      return [((fx / fl) * dl + qsx) / w, ((fy / fl) * dl + qsy) / h];
    };
  };

  // ---------- geometry helpers between the player and the clip's content ----------
  const geo = () => { const W = C.project.settings.width, H = C.project.settings.height; return { W, H, k: C.$('#canvasWrap').clientWidth / W }; };
  const evalNow = (c) => C.evalClip(c, C.UI.playhead - c.start);
  const rot = (x, y, deg) => { const a = (deg * Math.PI) / 180, cs = Math.cos(a), sn = Math.sin(a); return [x * cs - y * sn, x * sn + y * cs]; };
  function boxOf(c) { const ev = evalNow(c); const { W, H } = geo(); const b = C.clipBox(scratch, ev, W, H); return { b, fx: ev.t.flipH ? -1 : 1, fy: ev.t.flipV ? -1 : 1, ev }; }
  PP.toScreen = (c, u, v) => { const { b, fx, fy } = boxOf(c); const { k } = geo(); const [x, y] = rot((u - 0.5) * b.w * fx, (v - 0.5) * b.h * fy, b.rot); return [(b.cx + x) * k, (b.cy + y) * k]; };
  PP.fromEvent = (c, e) => { const r = C.$('#canvasWrap').getBoundingClientRect(); const { W, H } = geo(); const px = ((e.clientX - r.left) / r.width) * W, py = ((e.clientY - r.top) / r.height) * H; const { b, fx, fy } = boxOf(c); const [x, y] = rot(px - b.cx, py - b.cy, -b.rot); return [x / (b.w * fx) + 0.5, y / (b.h * fy) + 0.5]; };
  // deformed point -> rest point (a few fixed-point steps; the mapping is smooth)
  function restOf(ev, w, h, u, v) { if (!PP.active(ev)) return [u, v]; const m = PP.mapper(ev.puppet, w, h); let a = u, b = v; for (let i = 0; i < 12; i++) { const [mu, mv] = m(a, b); a += u - mu; b += v - mv; } return [a, b]; }

  // ---------- keyframe-aware pin edits ----------
  const path = (id, k) => `puppet.pins.${id}.${k}`;
  function writePin(c, id, dx, dy) {
    const local = C.UI.playhead - c.start; const auto = c.puppet.autoKey !== false;
    for (const [k, v] of [['dx', dx], ['dy', dy]]) {
      const p = path(id, k);
      if (C.kf.has(c, p)) C.kf.setParam(c, p, v, local);
      else if (auto && local > C.frame()) { const base = c.puppet.pins[id][k] || 0; c.kf = c.kf || {}; c.kf[p] = [{ t: 0, v: base, e: 'inout' }, { t: +local.toFixed(4), v, e: 'inout' }]; }
      else c.puppet.pins[id][k] = v;
    }
  }

  // ---------- rig presets: pins + motion you can put an image into ----------
  // pins: [name, x, y]  ·  motion(t, amount) -> { pinName: [dx, dy] }  (t in cycles)
  const S = (t) => Math.sin(t * Math.PI * 2);
  PP.RIGS = [
    { id: 'humanoid', name: 'Person (full body)', icon: '🧍', pins: [['head', 0.5, 0.12], ['chest', 0.5, 0.35], ['hips', 0.5, 0.55], ['lhand', 0.18, 0.5], ['rhand', 0.82, 0.5], ['lfoot', 0.4, 0.95], ['rfoot', 0.6, 0.95]], motions: {
      wave: (t, a) => ({ rhand: [0.05 * a * S(t), -0.22 * a - 0.04 * a * S(t * 2)], head: [0.01 * a * S(t), 0] }),
      walk: (t, a) => ({ lfoot: [0.06 * a * S(t), -0.03 * a * Math.max(0, S(t))], rfoot: [-0.06 * a * S(t), -0.03 * a * Math.max(0, -S(t))], lhand: [-0.04 * a * S(t), 0], rhand: [0.04 * a * S(t), 0], head: [0, -0.012 * a * Math.abs(S(t))], chest: [0, -0.01 * a * Math.abs(S(t))] }),
      dance: (t, a) => ({ lhand: [0.03 * a * S(t), -0.18 * a * Math.max(0, S(t))], rhand: [-0.03 * a * S(t), -0.18 * a * Math.max(0, -S(t))], hips: [0.04 * a * S(t), 0], head: [0.03 * a * S(t + 0.25), 0] }),
      idle: (t, a) => ({ head: [0.006 * a * S(t), 0.004 * a * S(t * 2)], chest: [0, -0.006 * a * S(t)], lhand: [0, 0.006 * a * S(t)], rhand: [0, 0.006 * a * S(t)] }) } },
    { id: 'arm', name: 'Waving arm', icon: '👋', pins: [['base', 0.5, 0.92], ['body', 0.5, 0.55], ['hand', 0.82, 0.25]], motions: { wave: (t, a) => ({ hand: [0.08 * a * S(t), 0.02 * a * Math.abs(S(t))] }) } },
    { id: 'head', name: 'Head nod / bob', icon: '🙂', pins: [['l', 0.25, 0.95], ['r', 0.75, 0.95], ['head', 0.5, 0.2]], motions: { nod: (t, a) => ({ head: [0, 0.05 * a * Math.max(0, S(t))] }), bob: (t, a) => ({ head: [0.05 * a * S(t), 0.015 * a * Math.abs(S(t))] }), tilt: (t, a) => ({ head: [0.07 * a * S(t * 0.5), 0] }) } },
    { id: 'tail', name: 'Tail wag', icon: '🐕', pins: [['a', 0.25, 0.5], ['b', 0.55, 0.5], ['tip', 0.92, 0.45]], motions: { wag: (t, a) => ({ tip: [0, 0.16 * a * S(t)] }) } },
    { id: 'flag', name: 'Flag / cloth', icon: '🏳️', pins: [['top', 0.03, 0.08], ['bottom', 0.03, 0.92], ['mid', 0.5, 0.5], ['tr', 0.97, 0.15], ['br', 0.97, 0.85]], motions: { wave: (t, a) => ({ mid: [0, 0.035 * a * S(t)], tr: [-0.02 * a * Math.abs(S(t)), 0.06 * a * S(t - 0.25)], br: [-0.02 * a * Math.abs(S(t)), 0.06 * a * S(t - 0.25)] }) } },
    { id: 'breathe', name: 'Breathing', icon: '🫁', pins: [['l', 0.2, 0.98], ['r', 0.8, 0.98], ['top', 0.5, 0.08], ['cl', 0.28, 0.45], ['cr', 0.72, 0.45]], motions: { breathe: (t, a) => ({ cl: [-0.02 * a * (S(t) + 1) / 2, 0], cr: [0.02 * a * (S(t) + 1) / 2, 0], top: [0, -0.015 * a * (S(t) + 1) / 2] }) } },
    { id: 'jelly', name: 'Squash & stretch', icon: '🍮', pins: [['l', 0.15, 1], ['r', 0.85, 1], ['top', 0.5, 0.02], ['sl', 0.05, 0.55], ['sr', 0.95, 0.55]], motions: { bounce: (t, a) => { const s = S(t); return { top: [0, 0.12 * a * s], sl: [-0.05 * a * Math.max(0, s), 0], sr: [0.05 * a * Math.max(0, s), 0] }; } } },
    { id: 'plant', name: 'Sway (plant, hair, tree)', icon: '🌿', pins: [['l', 0.35, 1], ['r', 0.65, 1], ['mid', 0.5, 0.55], ['top', 0.5, 0.05]], motions: { sway: (t, a) => ({ top: [0.1 * a * S(t), 0.01 * a * Math.abs(S(t))], mid: [0.03 * a * S(t - 0.08), 0] }) } },
  ];
  PP.applyRig = (c, rigId, motion, opts = {}) => {
    const rig = PP.RIGS.find((r) => r.id === rigId); if (!rig) return;
    const mot = motion || Object.keys(rig.motions)[0]; const speed = opts.speed ?? 1, amount = opts.amount ?? 1;
    C.act('Apply rig', () => {
      const keepPins = opts.keepPins && c.puppet && c.puppet.rig && c.puppet.rig.id === rigId ? c.puppet.pins : null;
      for (const k of Object.keys(c.kf || {})) if (k.startsWith('puppet.')) delete c.kf[k];
      const pins = {};
      for (const [name, x, y] of rig.pins) { const old = keepPins && Object.values(keepPins).find((p) => p.name === name); pins['p_' + name] = { name, x: old ? old.x : x, y: old ? old.y : y, dx: 0, dy: 0 }; }
      c.puppet = { on: true, pins, stiff: (c.puppet && c.puppet.stiff) ?? 1, autoKey: true, rig: { id: rigId, motion: mot, speed, amount } };
      // key the motion across the clip: 8 keys per cycle, cycles ~1s at speed 1
      const dur = c.duration, cyc = 1 / speed, n = Math.max(2, Math.ceil((dur / cyc) * 8));
      c.kf = c.kf || {};
      for (let i = 0; i <= n; i++) {
        const t = Math.min(dur, (i / n) * dur); const off = rig.motions[mot](t / cyc, amount);
        for (const [id, p] of Object.entries(pins)) { const d = off[p.name] || [0, 0]; for (const [k, v] of [['dx', d[0]], ['dy', d[1]]]) { const pa = path(id, k); (c.kf[pa] = c.kf[pa] || []).push({ t: +t.toFixed(4), v: +v.toFixed(5), e: 'linear' }); } }
      }
      for (const k of Object.keys(c.kf)) if (k.startsWith('puppet.') && c.kf[k].every((q) => Math.abs(q.v) < 1e-6)) delete c.kf[k];
    });
    if (!opts.keepPins) C.toast(`${rig.name} rig applied — drag the pins to fit your image`, 'ok', 2600);
  };

  // ---------- inspector tab ----------
  PP.tab = (body, c, h) => {
    const pins = pinsOf(c); const rig = c.puppet && c.puppet.rig;
    const s = h.section(body, 'Puppet pins');
    s.appendChild(C.h(`<p class="hint" style="margin:0 0 8px">Click on the clip in the player to add pins (like After Effects' Puppet tool). Drag a pin to bend the image — the other pins hold their place. Moving a pin on a later frame keyframes it, so it animates. <b>Alt+drag</b> repositions a pin without bending · <b>double-click</b> deletes it.</p>`));
    const row = C.h(`<div class="pp-row"><label class="ph-chk"><input type="checkbox" data-k="on" ${!c.puppet || c.puppet.on !== false ? 'checked' : ''}> Puppet on</label><label class="ph-chk"><input type="checkbox" data-k="auto" ${!c.puppet || c.puppet.autoKey !== false ? 'checked' : ''}> Auto keyframe</label><span class="muted" style="margin-left:auto;font-size:12px">${pins.length} pin${pins.length === 1 ? '' : 's'}</span></div>`);
    row.querySelector('[data-k=on]').onchange = (e) => C.act('Puppet on/off', () => { c.puppet = c.puppet || { pins: {} }; c.puppet.on = e.target.checked; });
    row.querySelector('[data-k=auto]').onchange = (e) => C.act('Puppet auto key', () => { c.puppet = c.puppet || { pins: {} }; c.puppet.autoKey = e.target.checked; });
    s.appendChild(row);
    h.slider(s, 'Stiffness', () => (c.puppet && c.puppet.stiff) ?? 1, (v) => { c.puppet = c.puppet || { pins: {} }; c.puppet.stiff = v; }, { min: 0.5, max: 3, step: 0.05, def: 1 });
    const acts = C.h(`<div class="an-btns"><button class="btn" data-a="rest">${C.icon('refresh')}<span>Rest pose</span></button><button class="btn" data-a="clear">${C.icon('x')}<span>Remove pins</span></button></div>`);
    acts.querySelector('[data-a=rest]').onclick = () => C.act('Puppet rest pose', () => { for (const k of Object.keys(c.kf || {})) if (k.startsWith('puppet.')) delete c.kf[k]; for (const [, p] of pinsOf(c)) { p.dx = 0; p.dy = 0; } });
    acts.querySelector('[data-a=clear]').onclick = () => C.act('Remove pins', () => { for (const k of Object.keys(c.kf || {})) if (k.startsWith('puppet.')) delete c.kf[k]; c.puppet = null; });
    s.appendChild(acts);
    const r = h.section(body, 'Rig presets');
    r.appendChild(C.h('<p class="hint" style="margin:0 0 8px">Put your image into a ready-made rig. It places pins and animates them — then drag the pins to match your picture, or change the motion below.</p>'));
    const grid = C.h(`<div class="rig-grid">${PP.RIGS.map((x) => `<button class="rig-card ${rig && rig.id === x.id ? 'on' : ''}" data-r="${x.id}"><span>${x.icon}</span><small>${x.name}</small></button>`).join('')}</div>`);
    grid.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => { PP.applyRig(c, b.dataset.r); C.inspector.render(true); }));
    r.appendChild(grid);
    if (rig) {
      const R = PP.RIGS.find((x) => x.id === rig.id);
      const m = C.h(`<div class="form-row" style="margin-top:10px"><label>Motion</label><div class="seg">${Object.keys(R.motions).map((k) => `<button data-m="${k}" class="${rig.motion === k ? 'on' : ''}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}<button data-m="none" class="">Still</button></div></div>`);
      m.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => { if (b.dataset.m === 'none') C.act('Still rig', () => { for (const k of Object.keys(c.kf || {})) if (k.startsWith('puppet.')) delete c.kf[k]; }); else PP.applyRig(c, rig.id, b.dataset.m, { speed: rig.speed, amount: rig.amount, keepPins: true }); C.inspector.render(true); }));
      r.appendChild(m);
      const re = (k) => (v) => { rig[k] = v; clearTimeout(PP._t); PP._t = setTimeout(() => PP.applyRig(c, rig.id, rig.motion, { speed: rig.speed, amount: rig.amount, keepPins: true }), 250); };
      h.slider(r, 'Speed', () => rig.speed, re('speed'), { min: 0.2, max: 4, step: 0.05, def: 1 });
      h.slider(r, 'Strength', () => rig.amount, re('amount'), { min: 0.1, max: 3, step: 0.05, def: 1 });
    }
  };

  // ---------- player overlay: pins you can click, drag and keyframe ----------
  function ctx() {
    if (C.UI.playing || !C.inspector || !C.inspector.isTab('puppet')) return null;
    const c = C.selectedClips()[0]; if (!c || c.kind === 'audio' || c.kind === 'effect') return null;
    if (C.UI.playhead < c.start || C.UI.playhead >= C.clipEnd(c)) return null;
    return c;
  }
  PP.render = () => {
    if (!svg) return; const c = ctx(); svg.classList.toggle('active', !!c); if (!c) { svg.innerHTML = ''; return; }
    const ev = evalNow(c); const { b } = boxOf(c); const m = PP.active(ev) ? PP.mapper(ev.puppet, b.w, b.h) : null;
    let html = '';
    for (const [id, p] of pinsOf(ev)) {
      const [u, v] = m ? m(p.x, p.y) : [p.x + (p.dx || 0), p.y + (p.dy || 0)]; const [x, y] = PP.toScreen(c, u, v);
      const keyed = C.kf.has(c, path(id, 'dx')) || C.kf.has(c, path(id, 'dy'));
      html += `<g class="pp-pin ${keyed ? 'keyed' : ''}" data-id="${id}"><circle cx="${x}" cy="${y}" r="9" class="pp-halo"/><circle cx="${x}" cy="${y}" r="5.5" class="pp-dot"/>${p.name ? `<text x="${x + 10}" y="${y - 9}" class="pp-name">${C.esc(p.name)}</text>` : ''}</g>`;
    }
    html += `<text x="12" y="22" class="pen-tip">Puppet: click to add a pin · drag to bend${C.UI.playhead - c.start > C.frame() ? ' (auto-keyframes at this time)' : ''} · Alt+drag repositions · double-click deletes</text>`;
    svg.innerHTML = html;
  };
  function onDown(e) {
    const c = ctx(); if (!c) return; e.preventDefault(); e.stopPropagation();
    const g = e.target.closest('.pp-pin');
    const ev = evalNow(c); const { b } = boxOf(c);
    const real = C.getClip(c.id);
    if (!g) { // add a pin where you clicked (in the image's rest position)
      const [u, v] = PP.fromEvent(c, e); if (u < -0.1 || u > 1.1 || v < -0.1 || v > 1.1) return;
      const [ru, rv] = restOf(ev, b.w, b.h, u, v);
      const id = C.uid('pin_'); C.act('Add pin', () => { real.puppet = real.puppet || { on: true, pins: {}, autoKey: true, stiff: 1 }; real.puppet.pins = real.puppet.pins || {}; real.puppet.pins[id] = { x: +ru.toFixed(4), y: +rv.toFixed(4), dx: 0, dy: 0, name: '' }; }); C.inspector.render(true);
      return;
    }
    const id = g.dataset.id; const p0 = ev.puppet.pins[id]; const start = [p0.dx || 0, p0.dy || 0]; const r0 = [p0.x, p0.y];
    const [su, sv] = PP.fromEvent(c, e); C.begin(); let moved = false;
    const mv = (m) => {
      moved = true; const [u, v] = PP.fromEvent(c, m); const du = u - su, dv = v - sv; const pin = real.puppet.pins[id];
      if (m.altKey) { pin.x = r0[0] + du; pin.y = r0[1] + dv; } else writePin(real, id, +(start[0] + du).toFixed(5), +(start[1] + dv).toFixed(5));
      C.live(); PP.render();
    };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (moved) C.commit('Move pin'); else C._txn = null; };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  }
  function onDbl(e) {
    const c = ctx(); if (!c) return; const g = e.target.closest('.pp-pin'); if (!g) return; const id = g.dataset.id;
    C.act('Delete pin', () => { const real = C.getClip(c.id); delete real.puppet.pins[id]; for (const k of Object.keys(real.kf || {})) if (k.startsWith(`puppet.pins.${id}.`)) delete real.kf[k]; }); C.inspector.render(true);
  }
  PP.init = () => {
    scratch = document.createElement('canvas').getContext('2d');
    svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'pp-svg'); C.$('#overlay').appendChild(svg);
    svg.addEventListener('pointerdown', onDown); svg.addEventListener('dblclick', onDbl);
    ['drawn', 'change', 'select', 'inspectorRendered'].forEach((ev) => C.on(ev, () => PP.render()));
  };
})(window.C);
