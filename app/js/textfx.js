/* Cutroom — text effects: letter / word / line animations (smooth slide-ups, masked reveals, blur, tracking…), loops,
   gradient, glow, 3D, curved text, *highlighted words*, auto-wrap, case and weight */
(function (C) {
  const T = (C.textFX = {});
  T.CHAR_IN = [['none', 'None'], ['slideUp', 'Smooth slide up'], ['maskUp', 'Reveal up (masked)'], ['slideDown', 'Smooth slide down'], ['maskDown', 'Reveal down (masked)'], ['fromRight', 'Slide in from right'], ['fromLeft', 'Slide in from left'], ['blurIn', 'Blur in'], ['grow', 'Grow'], ['tracking', 'Tracking in'], ['stretch', 'Stretch up'], ['pop', 'Pop'], ['rise', 'Rise'], ['drop', 'Drop'], ['fade', 'Fade'], ['zoom', 'Zoom'], ['spin', 'Spin'], ['flip', 'Flip'], ['slide', 'Slide'], ['wave', 'Wave'], ['elastic', 'Elastic'], ['blur', 'Soft glow in'], ['scramble', 'Scramble / decode'], ['type', 'Typewriter']];
  T.CHAR_OUT = [['none', 'None'], ['slideUp', 'Smooth slide up'], ['slideDown', 'Smooth slide down'], ['maskUp', 'Hide up (masked)'], ['maskDown', 'Hide down (masked)'], ['blurOut', 'Blur out'], ['tracking', 'Tracking out'], ['toRight', 'Slide out to right'], ['fade', 'Fade'], ['pop', 'Shrink'], ['fall', 'Fall'], ['rise', 'Rise'], ['spin', 'Spin'], ['scramble', 'Scramble'], ['slide', 'Slide']];
  T.CHAR_LOOP = [['none', 'None'], ['wave', 'Wave'], ['bounce', 'Bounce'], ['float', 'Float'], ['jiggle', 'Jiggle'], ['pulse', 'Pulse'], ['rainbow', 'Rainbow'], ['flicker', 'Neon flicker'], ['shake', 'Shake'], ['glow', 'Glow pulse']];
  T.UNITS = [['char', 'Letter'], ['word', 'Word'], ['line', 'Line']];
  T.EASINGS = [['smooth', 'Smooth'], ['soft', 'Soft'], ['snappy', 'Snappy'], ['bouncy', 'Bouncy'], ['elastic', 'Elastic'], ['linear', 'Linear']];
  T.CASES = [['none', 'Aa', 'As typed'], ['upper', 'AA', 'ALL CAPS'], ['lower', 'aa', 'lower case'], ['title', 'Tt', 'Title Case']];
  T.WEIGHTS = [[300, 'Light'], [400, 'Regular'], [600, 'Semibold'], [700, 'Bold'], [900, 'Black']];
  T.DEFAULTS = { fill: 'solid', grad1: '#ffd84d', grad2: '#ff4f9a', gradAngle: 90, glow: 0, glowColor: '#19d3c5', extrude: 0, extrudeColor: '#7c2d12', extrudeAngle: 135, curve: 0, stroke2Width: 0, stroke2Color: '#ffffff', charIn: 'none', charOut: 'none', charLoop: 'none', stagger: 0.04, charDur: 0.45, loopSpeed: 1, bgStyle: 'box', shadowColor: '#000000',
    unit: 'char', easing: 'smooth', weight: 0, textCase: '', wrap: 0, hlColor: '#ffd84d', hlStyle: 'color', shadowBlur: 18, shadowDist: 5, shadowAngle: 90, bgPad: 35, bgRadius: 22 };
  // one-click text animations
  T.MOTION = [
    { id: 'smoothRise', name: 'Smooth rise', p: { charIn: 'slideUp', unit: 'line', stagger: 0.12, charDur: 0.75, easing: 'smooth' } },
    { id: 'lineReveal', name: 'Line reveal', p: { charIn: 'maskUp', unit: 'line', stagger: 0.14, charDur: 0.8, easing: 'smooth' } },
    { id: 'wordRise', name: 'Word by word', p: { charIn: 'slideUp', unit: 'word', stagger: 0.08, charDur: 0.6, easing: 'smooth' } },
    { id: 'wordReveal', name: 'Word reveal', p: { charIn: 'maskUp', unit: 'word', stagger: 0.07, charDur: 0.65, easing: 'smooth' } },
    { id: 'cascade', name: 'Letter cascade', p: { charIn: 'maskUp', unit: 'char', stagger: 0.025, charDur: 0.6, easing: 'smooth' } },
    { id: 'wordPop', name: 'Word pop', p: { charIn: 'pop', unit: 'word', stagger: 0.1, charDur: 0.45, easing: 'bouncy' } },
    { id: 'blur', name: 'Cinematic blur', p: { charIn: 'blurIn', unit: 'word', stagger: 0.09, charDur: 0.8, easing: 'smooth' } },
    { id: 'tracking', name: 'Tracking in', p: { charIn: 'tracking', unit: 'char', stagger: 0, charDur: 1.1, easing: 'smooth' } },
    { id: 'grow', name: 'Grow', p: { charIn: 'grow', unit: 'word', stagger: 0.07, charDur: 0.55, easing: 'bouncy' } },
    { id: 'slideIn', name: 'Slide in', p: { charIn: 'fromRight', unit: 'word', stagger: 0.06, charDur: 0.7, easing: 'smooth' } },
    { id: 'stretch', name: 'Stretch up', p: { charIn: 'stretch', unit: 'char', stagger: 0.03, charDur: 0.55, easing: 'bouncy' } },
    { id: 'drop', name: 'Bounce drop', p: { charIn: 'drop', unit: 'char', stagger: 0.04, charDur: 0.6 } },
    { id: 'type', name: 'Typewriter', p: { charIn: 'type', unit: 'char', stagger: 0.05, charDur: 0.05 } },
    { id: 'decode', name: 'Decode', p: { charIn: 'scramble', unit: 'char', stagger: 0.05, charDur: 0.5 } },
  ];
  // the exit that mirrors each entrance (used by "animate out too")
  T.OUT_PAIR = { slideUp: 'slideUp', maskUp: 'maskUp', slideDown: 'slideDown', maskDown: 'maskDown', blurIn: 'blurOut', tracking: 'tracking', fromRight: 'toRight', fromLeft: 'slide', grow: 'pop', pop: 'pop', stretch: 'pop', drop: 'fall', type: 'fade', scramble: 'scramble', fade: 'fade', rise: 'rise' };
  T.applyMotion = (tx, id, withOut) => {
    const m = T.MOTION.find((x) => x.id === id); if (!m) return;
    Object.assign(tx, m.p);
    if (withOut) tx.charOut = T.OUT_PAIR[m.p.charIn] || 'fade';
  };
  T.motionId = (tx) => (T.MOTION.find((x) => Object.entries(x.p).every(([k, v]) => tx[k] === v)) || {}).id || null;

  const SCR = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&@*+=?!';
  const rnd = (n) => { const x = Math.sin(n * 91.17 + 7.3) * 43758.5453; return x - Math.floor(x); };
  const ease = (k, e) => (C.kf.isCurve(e) ? C.kf.ease(e) : C.kf.easeFn.out)(C.clamp(k, 0, 1));
  const backE = (k) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };
  const EZ = {
    smooth: (k) => 1 - Math.pow(1 - k, 5),
    soft: (k) => 1 - Math.pow(1 - k, 3),
    snappy: (k) => (k >= 1 ? 1 : 1 - Math.pow(2, -11 * k)),
    bouncy: backE,
    elastic: (k) => (k <= 0 ? 0 : k >= 1 ? 1 : Math.pow(2, -10 * k) * Math.sin((k * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
    linear: (k) => k,
  };
  const ez = (tx, k) => (EZ[tx.easing] || EZ.smooth)(C.clamp(k, 0, 1));

  T.weight = (tx) => (tx.weight > 0 ? tx.weight : tx.bold ? 700 : 400);
  T.font = (tx, px) => `${tx.italic ? 'italic ' : ''}${T.weight(tx)} ${px}px "${tx.font}", "Segoe UI Emoji", "Segoe UI", Arial, sans-serif`;
  const font = T.font;
  const needsChars = (tx, chars) => chars < 1 || tx.charIn !== 'none' || tx.charOut !== 'none' || tx.charLoop !== 'none' || Math.abs(tx.curve || 0) > 0.5;

  // ---------- layout: case, *highlight* markup and auto-wrap ----------
  const titleCase = (s) => s.toLowerCase().replace(/(^|[\s\-"“(\[*/])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
  T.caseOf = (tx) => tx.textCase || (tx.uppercase ? 'upper' : 'none');
  T.caseText = (tx, s) => { const cs = T.caseOf(tx); return cs === 'upper' ? s.toUpperCase() : cs === 'lower' ? s.toLowerCase() : cs === 'title' ? titleCase(s) : s; };
  const HL = /\*([^*\n]+)\*/g;
  // ctx must already carry the text's font + letter spacing. Returns { lines: [string], rich: [[{t, hl}]], hasHl }
  T.layout = (ctx, tx, px, maxW) => {
    const src = T.caseText(tx, String(tx.content ?? ''));
    let hasHl = false;
    const rows = src.split('\n').map((line) => {
      const cs = []; let last = 0, m; HL.lastIndex = 0;
      const add = (s, hl) => { for (const ch of Array.from(s)) cs.push({ ch, hl }); };
      while ((m = HL.exec(line))) { add(line.slice(last, m.index), false); add(m[1], true); hasHl = true; last = HL.lastIndex; }
      add(line.slice(last), false);
      return cs;
    });
    let out = rows;
    if (maxW > 0) {
      out = [];
      const str = (a) => a.map((c) => c.ch).join('');
      const trimEnd = (a) => { let n = a.length; while (n && /\s/.test(a[n - 1].ch)) n--; return a.slice(0, n); };
      for (const cs of rows) {
        const words = []; let w = [];
        for (const c of cs) { w.push(c); if (/\s/.test(c.ch)) { words.push(w); w = []; } }
        if (w.length) words.push(w);
        let line = [];
        for (const wd of words) {
          const test = line.concat(wd);
          if (line.length && ctx.measureText(str(trimEnd(test))).width > maxW) { out.push(trimEnd(line)); line = wd.slice(); } else line = test;
        }
        out.push(trimEnd(line));
      }
    }
    const rich = out.map((cs) => { const segs = []; for (const c of cs) { const l = segs[segs.length - 1]; if (l && l.hl === c.hl) l.t += c.ch; else segs.push({ t: c.ch, hl: c.hl }); } if (!segs.length) segs.push({ t: '', hl: false }); return segs; });
    return { rich, lines: rich.map((s) => s.map((x) => x.t).join('')), hasHl };
  };
  const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  const graphemes = (s) => (segmenter ? Array.from(segmenter.segment(s), (x) => x.segment) : Array.from(s));

  function fillFor(ctx, tx, w, h) {
    if (tx.fill !== 'gradient') return tx.color;
    const a = ((tx.gradAngle || 90) * Math.PI) / 180, r = Math.hypot(w, h) / 2;
    const g = ctx.createLinearGradient(-Math.sin(a) * r, Math.cos(a) * -r, Math.sin(a) * r, Math.cos(a) * r);
    g.addColorStop(0, tx.grad1); g.addColorStop(1, tx.grad2); return g;
  }

  // Draw a string (or single char) at x,y with all layered styles
  function paint(ctx, tx, s, x, y, px, fill, extra = {}) {
    const a0 = ctx.globalAlpha;
    if (extra.blur > 0.3) {
      // fast blur: draw the text far away and let its (blurred) shadow land exactly where the text belongs
      const m = ctx.getTransform(), D = 100000, col = extra.color || (typeof fill === 'string' ? fill : tx.grad1 || tx.color);
      ctx.shadowColor = col; ctx.shadowBlur = extra.blur * 2 * Math.hypot(m.a, m.b); ctx.shadowOffsetX = m.a * D; ctx.shadowOffsetY = m.b * D;
      ctx.fillStyle = col;
      if (tx.strokeWidth > 0) { ctx.shadowColor = tx.strokeColor; ctx.strokeStyle = tx.strokeColor; ctx.lineJoin = 'round'; ctx.lineWidth = (tx.strokeWidth * px) / 50; ctx.strokeText(s, x - D, y); ctx.shadowColor = col; }
      ctx.fillText(s, x - D, y);
      ctx.shadowColor = 'transparent'; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
      return;
    }
    if (tx.extrude > 0) {
      const ang = ((tx.extrudeAngle || 135) * Math.PI) / 180, d = (tx.extrude * px) / 100, n = Math.max(2, Math.ceil(d / Math.max(1, px / 60)));
      ctx.fillStyle = tx.extrudeColor;
      for (let i = n; i >= 1; i--) ctx.fillText(s, x + Math.cos(ang) * d * (i / n), y + Math.sin(ang) * d * (i / n));
    }
    if (tx.shadow > 0) {
      const ang = ((tx.shadowAngle ?? 90) * Math.PI) / 180, d = ((tx.shadowDist ?? 5) * px) / 100;
      ctx.shadowColor = hexA(tx.shadowColor || '#000000', tx.shadow); ctx.shadowBlur = ((tx.shadowBlur ?? 18) * px) / 100; ctx.shadowOffsetX = Math.cos(ang) * d; ctx.shadowOffsetY = Math.sin(ang) * d;
    }
    const glow = (tx.glow || 0) * (extra.glowMul ?? 1);
    if (glow > 0) {
      ctx.save(); ctx.shadowColor = tx.glowColor; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
      for (const k of [0.6, 0.3]) { ctx.shadowBlur = (glow / 100) * px * k * 1.6; ctx.fillStyle = tx.glowColor; ctx.globalAlpha = a0 * Math.min(1, glow / 60); ctx.fillText(s, x, y); }
      ctx.restore();
    }
    ctx.lineJoin = 'round'; ctx.miterLimit = 2;
    if (tx.stroke2Width > 0) { ctx.strokeStyle = tx.stroke2Color; ctx.lineWidth = ((tx.strokeWidth || 0) + tx.stroke2Width) * px / 25; ctx.strokeText(s, x, y); ctx.shadowColor = 'transparent'; }
    if (tx.strokeWidth > 0) { ctx.strokeStyle = tx.strokeColor; ctx.lineWidth = (tx.strokeWidth * px) / 50; ctx.strokeText(s, x, y); ctx.shadowColor = 'transparent'; }
    ctx.fillStyle = extra.color || fill; ctx.fillText(s, x, y);
    ctx.shadowColor = 'transparent';
  }
  const hexA = (hex, a) => { const n = parseInt((hex || '#000000').slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };

  // per-piece animation state (a piece is a letter, a word or a line). g = { lh, band, off }
  function charState(tx, i, n, local, dur, px, g = { lh: px, band: px * 1.3, off: 0 }) {
    const s = { dx: 0, dy: 0, sc: 1, scx: 1, scy: 1, rot: 0, a: 1, ch: null, color: null, glowMul: 1, blur: 0, mask: false };
    const cd = Math.max(0.05, tx.charDur || 0.45), st = tx.stagger ?? 0.04;
    if (tx.charIn && tx.charIn !== 'none') {
      const k = (local - i * st) / cd; const e = C.clamp(k, 0, 1); const z = ez(tx, e);
      switch (tx.charIn) {
        case 'slideUp': s.dy += (1 - z) * g.lh * 0.9; s.a *= C.clamp(z * 1.6, 0, 1); break;
        case 'slideDown': s.dy -= (1 - z) * g.lh * 0.9; s.a *= C.clamp(z * 1.6, 0, 1); break;
        case 'maskUp': s.dy += (1 - z) * g.band; s.mask = k < 1; break;
        case 'maskDown': s.dy -= (1 - z) * g.band; s.mask = k < 1; break;
        case 'fromRight': s.dx += (1 - z) * px * 1.6; s.a *= C.clamp(z * 1.6, 0, 1); break;
        case 'fromLeft': s.dx -= (1 - z) * px * 1.6; s.a *= C.clamp(z * 1.6, 0, 1); break;
        case 'blurIn': s.blur = (1 - z) * px * 0.22; s.a *= C.clamp(z * 1.3, 0, 1); s.sc *= 1 + (1 - z) * 0.08; break;
        case 'grow': s.sc *= Math.max(0.01, 0.2 + 0.8 * z); s.a *= C.clamp(e * 3, 0, 1); break;
        case 'tracking': s.dx += (1 - z) * g.off * 1.4; s.a *= C.clamp(z * 1.2, 0, 1); break;
        case 'stretch': s.scy *= Math.max(0.01, z); s.dy += (1 - Math.min(1, z)) * px * 0.35; s.a *= C.clamp(e * 4, 0, 1); break;
        case 'pop': s.sc *= ease(e, 'back'); s.a *= C.clamp(k * 3, 0, 1); break;
        case 'rise': s.dy += (1 - ease(e, 'out')) * px * 0.8; s.a *= e; break;
        case 'drop': s.dy -= (1 - ease(e, 'bounce')) * px * 1.4; s.a *= C.clamp(k * 4, 0, 1); break;
        case 'fade': s.a *= ease(e, 'inout'); break;
        case 'zoom': s.sc *= 1 + (1 - ease(e, 'out')) * 2.5; s.a *= e; break;
        case 'spin': s.rot += (1 - ease(e, 'out')) * -Math.PI; s.sc *= ease(e, 'out'); break;
        case 'flip': s.scx *= Math.cos((1 - ease(e, 'out')) * Math.PI * 0.5); s.a *= C.clamp(k * 2, 0, 1); break;
        case 'slide': s.dx -= (1 - ease(e, 'out')) * px * 1.2; s.a *= e; break;
        case 'wave': s.dy += Math.sin(e * Math.PI) * -px * 0.35 + (1 - ease(e, 'out')) * px * 0.6; s.a *= C.clamp(k * 2, 0, 1); break;
        case 'elastic': s.sc *= ease(e, 'elastic'); break;
        case 'blur': s.a *= e; s.sc *= 1 + (1 - e) * 0.4; s.glowMul = 1 + (1 - e) * 3; break;
        case 'scramble': if (k < 1) { s.ch = k < 0 ? ' ' : SCR[Math.floor(rnd(Math.floor(local * 24) * 13 + i) * SCR.length)]; } break;
        case 'type': if (k < 0) s.a = 0; break;
      }
      if (k < 0 && tx.charIn !== 'scramble') s.a = 0;
    }
    if (tx.charOut && tx.charOut !== 'none') {
      const k = (dur - local - (n - 1 - i) * st) / cd; const e = C.clamp(k, 0, 1); const z = ez(tx, e);
      if (k < 1) switch (tx.charOut) {
        case 'slideUp': s.dy -= (1 - z) * g.lh * 0.9; s.a *= C.clamp(z * 1.6, 0, 1); break;
        case 'slideDown': s.dy += (1 - z) * g.lh * 0.9; s.a *= C.clamp(z * 1.6, 0, 1); break;
        case 'maskUp': s.dy -= (1 - z) * g.band; s.mask = true; break;
        case 'maskDown': s.dy += (1 - z) * g.band; s.mask = true; break;
        case 'blurOut': s.blur = Math.max(s.blur, (1 - z) * px * 0.22); s.a *= C.clamp(z * 1.3, 0, 1); break;
        case 'tracking': s.dx += (1 - z) * g.off * 1.4; s.a *= C.clamp(z * 1.2, 0, 1); break;
        case 'toRight': s.dx += (1 - z) * px * 1.6; s.a *= C.clamp(z * 1.6, 0, 1); break;
        case 'fade': s.a *= e; break;
        case 'pop': s.sc *= ease(e, 'out'); break;
        case 'fall': s.dy += (1 - e) * (1 - e) * px * 2; s.rot += (1 - e) * 0.6; s.a *= e; break;
        case 'rise': s.dy -= (1 - ease(e, 'out')) * px; s.a *= e; break;
        case 'spin': s.rot += (1 - e) * Math.PI; s.sc *= e; break;
        case 'scramble': if (k < 0.8) s.ch = k <= 0 ? ' ' : SCR[Math.floor(rnd(Math.floor(local * 24) * 7 + i) * SCR.length)]; break;
        case 'slide': s.dx += (1 - ease(e, 'out')) * px * 1.2; s.a *= e; break;
      }
    }
    if (tx.charLoop && tx.charLoop !== 'none') {
      const ph = local * (tx.loopSpeed || 1);
      switch (tx.charLoop) {
        case 'wave': s.dy += Math.sin(ph * 5 - i * 0.55) * px * 0.14; break;
        case 'bounce': s.dy -= Math.abs(Math.sin(ph * 4 - i * 0.45)) * px * 0.25; break;
        case 'float': s.dy += Math.sin(ph * 1.6) * px * 0.08; s.rot += Math.sin(ph * 1.1 + 1) * 0.02; break;
        case 'jiggle': s.rot += Math.sin(ph * 11 + i * 2.1) * 0.12; break;
        case 'pulse': s.sc *= 1 + Math.sin(ph * 5 - i * 0.4) * 0.1; break;
        case 'rainbow': s.color = `hsl(${(ph * 140 + i * 28) % 360},95%,62%)`; break;
        case 'flicker': { const f = rnd(Math.floor(ph * 18) + i * 3.7); s.a *= f > 0.92 ? 0.25 : f > 0.85 ? 0.7 : 1; s.glowMul = f > 0.92 ? 0.2 : 1; break; }
        case 'shake': s.dx += (rnd(Math.floor(ph * 30) + i) - 0.5) * px * 0.08; s.dy += (rnd(Math.floor(ph * 30) * 3 + i) - 0.5) * px * 0.08; break;
        case 'glow': s.glowMul = 0.4 + 0.9 * (0.5 + 0.5 * Math.sin(ph * 4)); break;
      }
    }
    return s;
  }
  T.charState = charState;

  T.draw = (ctx, c, ms, chars, local) => {
    const tx = Object.assign({}, T.DEFAULTS, c.text);
    const { px, lines, pad } = ms;
    const rich = ms.rich || lines.map((l) => [{ t: l, hl: false }]);
    ctx.font = font(tx, px);
    ctx.textBaseline = 'middle';
    const lh = px * tx.lineHeight;
    const sp = (tx.letterSpacing * px) / 100;
    // background
    if (tx.bgOpacity > 0) {
      ctx.save(); ctx.globalAlpha *= tx.bgOpacity; ctx.fillStyle = tx.bg;
      if (tx.bgStyle === 'line') {
        try { ctx.letterSpacing = sp + 'px'; } catch (_) {}
        const lp = px * ((tx.bgPad ?? 35) / 100) * 0.72;
        lines.forEach((l, i) => { const w = ctx.measureText(l || ' ').width + lp * 2; const y = -ms.h / 2 + pad + lh * i; const x = tx.align === 'left' ? -ms.w / 2 + pad - lp : tx.align === 'right' ? ms.w / 2 - pad - w + lp : -w / 2; ctx.beginPath(); ctx.roundRect(x, y + lh * 0.06, w, lh * 0.94, px * ((tx.bgRadius ?? 22) / 100) * 0.64); ctx.fill(); });
      } else { const r = tx.bgStyle === 'pill' ? ms.h / 2 : px * ((tx.bgRadius ?? 22) / 100); ctx.beginPath(); ctx.roundRect(-ms.w / 2, -ms.h / 2, ms.w, ms.h, Math.min(r, ms.h / 2, ms.w / 2)); ctx.fill(); }
      ctx.restore();
    }
    const fill = fillFor(ctx, tx, ms.w, ms.h);
    if (c.caption && C.captions) return drawCaption(ctx, c, ms, local, tx, fill);
    const animated = needsChars(tx, chars);
    if (!animated && !ms.hasHl) {
      try { ctx.letterSpacing = sp + 'px'; } catch (_) {}
      ctx.textAlign = tx.align;
      const x0 = tx.align === 'left' ? -ms.w / 2 + pad : tx.align === 'right' ? ms.w / 2 - pad : 0;
      lines.forEach((l, i) => paint(ctx, tx, l, x0, -ms.h / 2 + pad + lh * (i + 0.5), px, fill));
      return;
    }
    // pieces: letters, words or lines (each animates as one)
    try { ctx.letterSpacing = sp + 'px'; } catch (_) {}
    ctx.textAlign = 'center';
    const unit = animated ? tx.unit || 'char' : 'line';
    const curve = ((tx.curve || 0) / 100) * Math.PI;
    const perGlyph = unit === 'char' || Math.abs(curve) > 1e-3 || (tx.charLoop && tx.charLoop !== 'none') || /^(scramble|type)$/.test(tx.charIn) || tx.charOut === 'scramble' || chars < 1;
    let ci = 0, wc = -1;
    const rowsP = rich.map((segs, li) => {
      const gl = []; let prevSpace = true;
      for (const sg of segs) for (const g of graphemes(sg.t)) { const space = /^\s+$/.test(g); if (!space && prevSpace) wc++; prevSpace = space; gl.push({ t: g, hl: sg.hl, ci: ci++, wi: Math.max(0, wc), li }); }
      const ps = [];
      for (const g of gl) {
        const last = ps[ps.length - 1];
        if (!perGlyph && last && last.hl === g.hl && (unit === 'line' || last.wi === g.wi)) last.t += g.t; else ps.push(Object.assign({}, g));
      }
      for (const p of ps) p.w = ctx.measureText(p.t).width;
      return ps;
    });
    const nGlyph = ci;
    const nUnits = unit === 'line' ? rich.length : unit === 'word' ? wc + 1 : nGlyph;
    const visible = chars >= 1 ? Infinity : Math.floor(nGlyph * chars);
    const dur = c.duration;
    const baseA = ctx.globalAlpha;
    const band = Math.max(lh, px * 1.3);
    const hlFill = tx.hlStyle === 'box' ? (lum(tx.hlColor) > 0.6 ? '#111111' : '#ffffff') : tx.hlColor;
    rowsP.forEach((ps, li) => {
      const lw = ps.reduce((a, p) => a + p.w, 0) - (ps.length ? sp : 0);
      let x = tx.align === 'left' ? -ms.w / 2 + pad : tx.align === 'right' ? ms.w / 2 - pad - lw : -lw / 2;
      const mid = x + lw / 2;
      const y = -ms.h / 2 + pad + lh * (li + 0.5);
      const R = Math.abs(curve) > 1e-3 ? lw / Math.abs(curve) : 0;
      const placed = ps.map((p) => { const cx = x + p.w / 2; x += p.w; const idx = unit === 'line' ? p.li : unit === 'word' ? p.wi : p.ci; return { p, cx, st: charState(tx, idx, nUnits, local, dur, px, { lh, band, off: cx - mid }) }; });
      // highlight boxes behind runs of *highlighted* words (they move with the run's first piece)
      if (tx.hlStyle === 'box' && ms.hasHl) {
        for (let i = 0; i < placed.length; i++) {
          if (!placed[i].p.hl) continue;
          let j = i; while (j + 1 < placed.length && placed[j + 1].p.hl) j++;
          const a = placed[i], b = placed[j], st = a.st;
          if (st.a > 0.003 && (visible === Infinity || a.p.ci < visible)) {
            ctx.save();
            if (st.mask) { ctx.beginPath(); ctx.rect(-ms.w * 4 - px * 10, y - band / 2, ms.w * 8 + px * 20, band); ctx.clip(); }
            ctx.globalAlpha = baseA * st.a; ctx.fillStyle = tx.hlColor;
            const x1 = a.cx - a.p.w / 2 - px * 0.12, x2 = b.cx + b.p.w / 2 - sp + px * 0.12;
            ctx.translate(st.dx + (x1 + x2) / 2, st.dy + y); ctx.scale(st.sc * st.scx, st.sc * st.scy);
            ctx.beginPath(); ctx.roundRect(-(x2 - x1) / 2, -lh * 0.47, x2 - x1, lh * 0.94, px * 0.16); ctx.fill();
            ctx.restore();
          }
          i = j;
        }
      }
      for (const { p, cx, st } of placed) {
        if (visible !== Infinity && p.ci >= visible) continue;
        if (st.a <= 0.003 || !p.t.trim()) continue;
        let px2 = cx, py2 = y, rot = 0;
        if (R) { const theta = (cx - mid) / R; const sg = Math.sign(curve); px2 = mid + R * Math.sin(theta); py2 = y + sg * (R - R * Math.cos(theta)); rot = sg * theta; }
        ctx.save();
        if (st.mask) { ctx.beginPath(); ctx.rect(-ms.w * 4 - px * 10, y - band / 2, ms.w * 8 + px * 20, band); ctx.clip(); }
        ctx.globalAlpha = baseA * st.a;
        ctx.translate(px2 + st.dx, py2 + st.dy);
        ctx.rotate(rot + st.rot);
        ctx.scale(st.sc * st.scx, st.sc * st.scy);
        paint(ctx, tx, st.ch || p.t, 0, 0, px, p.hl ? hlFill : fill, { color: st.color, glowMul: st.glowMul, blur: st.blur * st.sc });
        ctx.restore();
      }
    });
  };

  // ---------- animated captions: every word knows when it's spoken ----------
  const easeOutBack = (k) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };
  const lum = (hex) => { const n = parseInt((hex || '#ffffff').slice(1), 16); return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
  function wordLook(anim, w, local, px, hl, isLast, dur) {
    const s = { a: 1, sc: 1, dy: 0, color: null, glowMul: 1 };
    const end = isLast ? Math.max(w.e, dur) : w.e;
    const k = local - w.s, active = local >= w.s && local < end, future = local < w.s, past = local >= end;
    const bump = active ? C.clamp(k / 0.09, 0, 1) * C.clamp((end - local) / 0.09, 0, 1) : 0;
    switch (anim) {
      case 'pop': if (future) { s.a = 0; break; } s.sc = easeOutBack(C.clamp(k / 0.16, 0, 1)) * (1 + 0.1 * bump); s.a = C.clamp(k / 0.06, 0, 1); if (active) s.color = hl; break;
      case 'karaoke': if (!future) s.color = hl; else s.a = 0.6; break;
      case 'box': if (active) s.color = lum(hl) > 0.6 ? '#111111' : '#ffffff'; break;
      case 'bounce': if (active) { s.color = hl; s.dy = -Math.sin(Math.PI * C.clamp(k / 0.28, 0, 1)) * px * 0.2; } break;
      case 'typewriter': if (future) s.a = 0; else s.a = C.clamp(k / 0.05, 0, 1); break;
      case 'glow': if (active) { s.color = '#ffffff'; s.glowMul = 2.2; } else s.a = 0.55; break;
      case 'underline': if (active) s.color = hl; break;
      case 'rise': if (future) { s.a = 0; break; } { const e = C.clamp(k / 0.22, 0, 1); s.dy = (1 - (1 - Math.pow(1 - e, 3))) * px * 0.45; s.a = C.clamp(k / 0.15, 0, 1); } if (active) s.color = hl; break;
      case 'zoom': if (active) { s.color = hl; s.sc = 1 + 0.22 * bump; } else if (future) s.a = 0.85; break;
      default: break; // classic
    }
    return s;
  }
  function drawCaption(ctx, c, ms, local, tx, fill) {
    const cap = c.caption, anim = cap.anim || 'pop', hl = cap.hl || '#ffe14d';
    const { px, lines, pad } = ms; const lh = px * tx.lineHeight;
    try { ctx.letterSpacing = (tx.letterSpacing * px) / 100 + 'px'; } catch (_) {}
    ctx.textAlign = 'center';
    const words = C.captions.wordsFor(c);
    const sp = ctx.measureText(' ').width;
    // layout every word first (boxes and underlines slide between them)
    const lay = []; let wi = 0;
    lines.forEach((line, li) => {
      const toks = line.split(/\s+/).filter(Boolean); const ws = toks.map((t) => ctx.measureText(t).width);
      const lw = ws.reduce((a, b) => a + b, 0) + sp * Math.max(0, toks.length - 1);
      let x = tx.align === 'left' ? -ms.w / 2 + pad : tx.align === 'right' ? ms.w / 2 - pad - lw : -lw / 2;
      const y = -ms.h / 2 + pad + lh * (li + 0.5);
      toks.forEach((t, ti) => { lay.push({ t, cx: x + ws[ti] / 2, y, w: ws[ti], word: words[wi] || { s: 0, e: c.duration } }); wi++; x += ws[ti] + sp; });
    });
    // whole caption: a quick, soft entrance
    ctx.save();
    const ent = C.clamp(local / 0.12, 0, 1); const baseA = ctx.globalAlpha;
    if (anim !== 'pop' && anim !== 'typewriter' && anim !== 'rise') { ctx.globalAlpha = baseA * ent; ctx.scale(0.94 + 0.06 * ent, 0.94 + 0.06 * ent); }
    // sliding highlight box / underline
    if ((anim === 'box' || anim === 'underline') && lay.length) {
      let i = lay.findIndex((L, j) => local >= L.word.s && (j === lay.length - 1 || local < lay[j + 1].word.s)); if (i < 0) i = local < lay[0].word.s ? -1 : lay.length - 1;
      if (i >= 0) {
        const cur = lay[i], prev = lay[Math.max(0, i - 1)], k = i > 0 ? 1 - Math.pow(1 - C.clamp((local - cur.word.s) / 0.12, 0, 1), 3) : 1;
        const lerp = (a, b) => a + (b - a) * k;
        const cx = lerp(prev.cx, cur.cx), w = lerp(prev.w, cur.w), y = lerp(prev.y, cur.y);
        ctx.save(); ctx.fillStyle = hl; ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = px * 0.12;
        ctx.beginPath();
        if (anim === 'box') ctx.roundRect(cx - w / 2 - px * 0.16, y - px * 0.6, w + px * 0.32, px * 1.16, px * 0.2);
        else ctx.roundRect(cx - w / 2, y + px * 0.5, w, Math.max(3, px * 0.12), px * 0.06);
        ctx.fill(); ctx.restore();
      }
    }
    lay.forEach((L, i) => {
      const st = wordLook(anim, L.word, local, px, hl, i === lay.length - 1, c.duration);
      if (st.a <= 0.003) return;
      ctx.save(); ctx.globalAlpha = ctx.globalAlpha * st.a;
      ctx.translate(L.cx, L.y + st.dy); if (st.sc !== 1) ctx.scale(st.sc, st.sc);
      const t2 = anim === 'box' && st.color ? Object.assign({}, tx, { strokeWidth: 0, stroke2Width: 0, shadow: 0 }) : anim === 'glow' && st.glowMul > 1 ? Object.assign({}, tx, { glow: Math.max(40, tx.glow || 0), glowColor: hl }) : tx;
      paint(ctx, t2, L.t, 0, 0, px, fill, { color: st.color, glowMul: st.glowMul });
      ctx.restore();
    });
    ctx.restore();
  }
  T.drawCaption = drawCaption;

  // Text style presets (for the Text library)
  T.STYLES = [
    { name: 'Smooth rise', css: 'font-weight:800;color:#fff;letter-spacing:.5px', text: { content: 'Smooth\nslide up', size: 120, weight: 800, bold: true, charIn: 'slideUp', unit: 'line', stagger: 0.12, charDur: 0.75, easing: 'smooth', shadow: 0.45, strokeWidth: 0 } },
    { name: 'Line reveal', css: 'font-weight:900;color:#fff;letter-spacing:2px', text: { content: 'REVEAL\nEACH LINE', size: 120, weight: 900, bold: true, charIn: 'maskUp', charOut: 'maskUp', unit: 'line', stagger: 0.14, charDur: 0.8, easing: 'smooth', letterSpacing: 4, shadow: 0, strokeWidth: 0 } },
    { name: 'Shorts pop', css: 'font-family:Impact;color:#fff;-webkit-text-stroke:1px #000;text-shadow:0 2px 0 #000', text: { content: 'THIS IS *INSANE*', font: 'Arial Black', size: 110, color: '#ffffff', strokeWidth: 9, strokeColor: '#000000', hlColor: '#ffd84d', charIn: 'pop', unit: 'word', stagger: 0.1, charDur: 0.4, easing: 'bouncy', wrap: 80, shadow: 0.5 } },
    { name: 'Highlight box', css: 'font-weight:800;color:#fff', text: { content: 'Make it *pop*', size: 100, weight: 800, bold: true, hlStyle: 'box', hlColor: '#ffd84d', charIn: 'slideUp', unit: 'word', stagger: 0.08, charDur: 0.6, easing: 'smooth', strokeWidth: 0, shadow: 0.35 } },
    { name: 'Cinematic', css: 'font-family:Georgia;color:#f5e9d6;letter-spacing:4px', text: { content: 'A NEW STORY', font: 'Georgia', size: 90, weight: 400, bold: false, color: '#f5e9d6', letterSpacing: 18, charIn: 'blurIn', charOut: 'blurOut', unit: 'word', stagger: 0.12, charDur: 1, easing: 'smooth', strokeWidth: 0, shadow: 0.3 } },
    { name: 'Neon glow', css: 'color:#b9fffa;text-shadow:0 0 6px #19d3c5,0 0 14px #19d3c5;font-weight:700', text: { content: 'NEON', color: '#e8fffd', glow: 80, glowColor: '#19d3c5', shadow: 0, charLoop: 'flicker', font: 'Bahnschrift' } },
    { name: 'Gradient pop', css: 'background:linear-gradient(90deg,#ffd84d,#ff4f9a);-webkit-background-clip:text;color:transparent;font-weight:900', text: { content: 'POP!', fill: 'gradient', grad1: '#ffd84d', grad2: '#ff4f9a', size: 150, font: 'Arial Black', strokeWidth: 4, strokeColor: '#1b0b2e', charIn: 'pop' } },
    { name: 'Retro 3D', css: 'color:#ffe14d;text-shadow:2px 2px 0 #e8590c,4px 4px 0 #7c2d12;font-weight:900', text: { content: 'RETRO', color: '#ffe14d', extrude: 22, extrudeColor: '#c2410c', size: 150, font: 'Arial Black', strokeWidth: 3, strokeColor: '#3b0a00', charIn: 'drop' } },
    { name: 'Comic', css: 'font-family:Impact;color:#fff;-webkit-text-stroke:1.5px #000;text-shadow:3px 3px 0 #000', text: { content: 'KAPOW!', font: 'Impact', bold: false, size: 160, color: '#ffffff', strokeWidth: 8, stroke2Width: 6, stroke2Color: '#ff2d55', extrude: 10, extrudeColor: '#000000', charIn: 'elastic' } },
    { name: 'Wave title', css: 'font-weight:800;color:#7ffcf0', text: { content: 'Making waves', color: '#7ffcf0', size: 110, charIn: 'wave', charLoop: 'wave', shadow: 0.5 } },
    { name: 'Decode', css: 'font-family:Consolas;color:#3ee08f', text: { content: 'ACCESS GRANTED', font: 'Consolas', color: '#3ee08f', size: 80, glow: 45, glowColor: '#3ee08f', charIn: 'scramble', stagger: 0.06, charDur: 0.5 } },
    { name: 'Bouncy', css: 'font-weight:900;color:#ff6b9a', text: { content: 'Bouncy!', color: '#ff6b9a', size: 130, strokeWidth: 6, strokeColor: '#ffffff', charIn: 'pop', charLoop: 'bounce', font: 'Arial Black' } },
    { name: 'Rainbow', css: 'background:linear-gradient(90deg,#f55,#fd5,#5f8,#5af,#c5f);-webkit-background-clip:text;color:transparent;font-weight:900', text: { content: 'RAINBOW', size: 130, font: 'Arial Black', charLoop: 'rainbow', strokeWidth: 4, strokeColor: '#111111' } },
    { name: 'Curved', css: 'font-weight:700;color:#fff;letter-spacing:2px', text: { content: 'CURVED TEXT', size: 90, curve: 45, letterSpacing: 8, shadow: 0.6 } },
    { name: 'Highlighter', css: 'background:#ffe14d;color:#111;padding:0 6px;font-weight:700', text: { content: 'Highlight this\nline by line', color: '#111111', bg: '#ffe14d', bgOpacity: 1, bgStyle: 'line', size: 70, shadow: 0, align: 'center' } },
    { name: 'Fire', css: 'background:linear-gradient(0deg,#ff3d00,#ffd54d);-webkit-background-clip:text;color:transparent;font-weight:900', text: { content: 'ON FIRE', fill: 'gradient', grad1: '#ffe066', grad2: '#ff3d00', gradAngle: 0, glow: 60, glowColor: '#ff6a00', size: 140, font: 'Impact', bold: false, charLoop: 'jiggle' } },
    { name: 'Ice', css: 'background:linear-gradient(0deg,#4dd4ff,#ffffff);-webkit-background-clip:text;color:transparent;font-weight:900', text: { content: 'FROZEN', fill: 'gradient', grad1: '#ffffff', grad2: '#4dd4ff', gradAngle: 0, glow: 40, glowColor: '#9be7ff', stroke2Width: 3, stroke2Color: '#0b3d5c', size: 140, font: 'Bahnschrift', charIn: 'blur' } },
    { name: 'Spin in', css: 'font-weight:800;color:#c77dff', text: { content: 'Spin it', color: '#c77dff', size: 120, charIn: 'spin', stagger: 0.07, strokeWidth: 3, strokeColor: '#1a0730' } },
    { name: 'Subtitle pill', css: 'background:#000c;color:#fff;border-radius:20px;padding:2px 10px', text: { content: 'Clean subtitle', size: 56, bg: '#000000', bgOpacity: 0.7, bgStyle: 'pill', shadow: 0, bold: false }, t: { y: 0.86 } },
  ];
})(window.C);
