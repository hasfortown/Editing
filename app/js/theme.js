/* Cutroom — Appearance studio: 20+ themes, build-your-own theme, "surprise me", follow Windows light/dark, your own
   wallpaper, gradient accents, timeline clip colours, interface size & density, fonts, glow and motion, shareable
   theme codes & files. It opens as a side drawer so you watch the whole app change as you go. */
(function (C) {
  const TH = (C.theme = {});
  const N = window.native || {};
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- colour helpers ----------
  const hexToRgb = (h) => { h = String(h || '#000').replace('#', ''); if (h.length === 3) h = h.split('').map((x) => x + x).join(''); const n = parseInt(h.slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const toHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
  const rgba = (h, a) => { const [r, g, b] = hexToRgb(h); return `rgba(${r},${g},${b},${a})`; };
  const lum = (h) => { const [r, g, b] = hexToRgb(h); return (r * 0.299 + g * 0.587 + b * 0.114) / 255; };
  const shade = (h, k) => { const [r, g, b] = hexToRgb(h); return toHex(r * k, g * k, b * k); };
  const mix = (a, b, t) => { const x = hexToRgb(a), y = hexToRgb(b); return toHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t); };
  const hsl = (h, s, l) => { h = ((h % 360) + 360) % 360; s = clamp(s, 0, 100) / 100; l = clamp(l, 0, 100) / 100; const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l); const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)); return toHex(f(0) * 255, f(8) * 255, f(4) * 255); };
  const hueOf = (hex) => { const [r, g, b] = hexToRgb(hex).map((v) => v / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return 0; let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360; };
  TH.util = { rgba, lum, shade, mix, hsl, hueOf };

  // a whole interface palette from one hue: surfaces get a whisper of the hue, text stays neutral
  TH.build = (hue, sat = 40, scheme = 'dark') => scheme === 'light'
    ? { bg: hsl(hue, sat * 0.42, 94), bg2: hsl(hue, sat * 0.3, 99.4), panel: hsl(hue, sat * 0.35, 99), panel2: hsl(hue, sat * 0.4, 96.2), panel3: hsl(hue, sat * 0.42, 90.5), line: hsl(hue, sat * 0.35, 88.5), line2: hsl(hue, sat * 0.3, 80.5), text: hsl(hue, sat * 0.35, 10), text2: hsl(hue, sat * 0.22, 28), muted: hsl(hue, sat * 0.16, 46), scheme: 'light' }
    : { bg: hsl(hue, sat * 0.5, 5.2), bg2: hsl(hue, sat * 0.46, 7.2), panel: hsl(hue, sat * 0.44, 9.2), panel2: hsl(hue, sat * 0.4, 12.2), panel3: hsl(hue, sat * 0.38, 16.2), line: hsl(hue, sat * 0.36, 14.8), line2: hsl(hue, sat * 0.33, 20), text: hsl(hue, sat * 0.18, 93), text2: hsl(hue, sat * 0.14, 74), muted: hsl(hue, sat * 0.12, 54), scheme: 'dark' };

  const DARK = { bg: '#0d0e12', bg2: '#121318', panel: '#16171d', panel2: '#1c1d24', panel3: '#23252e', line: '#262832', line2: '#30333e', text: '#e9eaf0', text2: '#b4b7c3', muted: '#7d8191', scheme: 'dark' };
  const LIGHT = { bg: '#eef0f4', bg2: '#ffffff', panel: '#ffffff', panel2: '#f2f3f7', panel3: '#e4e6ec', line: '#e1e3ea', line2: '#cfd3dc', text: '#14161c', text2: '#3d4250', muted: '#717789', scheme: 'light' };
  const tint = (base, over) => Object.assign({}, base, over);
  // neutral greys, no colour cast: the standard look of pro editors. Three brightness levels.
  const GRAPHITE = { bg: '#1b1b1b', bg2: '#191919', panel: '#242424', panel2: '#2b2b2b', panel3: '#373737', line: '#333333', line2: '#414141', text: '#e8e8e8', text2: '#c4c4c4', muted: '#959595', scheme: 'dark' };
  const CHARCOAL = { bg: '#0e0e0e', bg2: '#111111', panel: '#181818', panel2: '#1f1f1f', panel3: '#2b2b2b', line: '#292929', line2: '#373737', text: '#e6e6e6', text2: '#c0c0c0', muted: '#8e8e8e', scheme: 'dark' };
  const SILVER = { bg: '#c9c9c9', bg2: '#f4f4f4', panel: '#e4e4e4', panel2: '#dadada', panel3: '#c6c6c6', line: '#cdcdcd', line2: '#b3b3b3', text: '#1b1b1b', text2: '#3a3a3a', muted: '#636363', scheme: 'light' };
  TH.PRESETS = [
    { id: 'graphite', name: 'Graphite', base: GRAPHITE, accent: '#19d3c5', clips: 'studio', flat: true },
    { id: 'charcoal', name: 'Charcoal', base: CHARCOAL, accent: '#19d3c5', clips: 'studio', flat: true },
    { id: 'dark', name: 'Classic dark', base: DARK, accent: '#19d3c5' },
    { id: 'midnight', name: 'Midnight', base: tint(DARK, { bg: '#0a0f1f', bg2: '#0e1428', panel: '#111933', panel2: '#17213f', panel3: '#1f2b52', line: '#1d2747', line2: '#2a3762' }), accent: '#5b8cff' },
    { id: 'neon', name: 'Neon', base: tint(TH.build(280, 30), { bg: '#07060b', bg2: '#0b0a12' }), accent: '#00e5ff', accent2: '#ff2bd6', clips: 'neon' },
    { id: 'synth', name: 'Synthwave', base: TH.build(268, 75), accent: '#ff4fd8', accent2: '#7a5cff', clips: 'sunset' },
    { id: 'deepsea', name: 'Deep sea', base: TH.build(200, 60), accent: '#2ec4f1', accent2: '#3ddc97', clips: 'ocean' },
    { id: 'forest', name: 'Forest', base: tint(DARK, { bg: '#0b120e', bg2: '#0f1813', panel: '#132019', panel2: '#192a21', panel3: '#21362a', line: '#1f3127', line2: '#2a4234' }), accent: '#4ade80' },
    { id: 'sunset', name: 'Sunset', base: tint(DARK, { bg: '#160c14', bg2: '#1d1019', panel: '#22131e', panel2: '#2c1827', panel3: '#3a2033', line: '#33192c', line2: '#47253e' }), accent: '#ff7a45', accent2: '#ff3d77' },
    { id: 'ember', name: 'Ember', base: TH.build(22, 38), accent: '#ff9f1c', accent2: '#ff4d2e', clips: 'sunset' },
    { id: 'coffee', name: 'Coffee', base: TH.build(28, 26), accent: '#d9a066' },
    { id: 'slate', name: 'Slate', base: TH.build(222, 20), accent: '#7aa2f7' },
    { id: 'mono', name: 'Mono', base: tint(DARK, { bg: '#101010', bg2: '#151515', panel: '#1a1a1a', panel2: '#222222', panel3: '#2c2c2c', line: '#2a2a2a', line2: '#383838' }), accent: '#e5e5e5', clips: 'mono' },
    { id: 'contrast', name: 'High contrast', base: { bg: '#000000', bg2: '#000000', panel: '#050505', panel2: '#121212', panel3: '#262626', line: '#5c5c5c', line2: '#8a8a8a', text: '#ffffff', text2: '#f0f0f0', muted: '#cfcfcf', scheme: 'dark' }, accent: '#ffd400', clips: 'vivid' },
    { id: 'silver', name: 'Silver', base: SILVER, accent: '#0b8f85', clips: 'studio', flat: true },
    { id: 'light', name: 'Light', base: LIGHT, accent: '#0fa89c' },
    { id: 'paper', name: 'Paper', base: tint(LIGHT, { bg: '#f4efe6', bg2: '#fffdf8', panel: '#fffdf8', panel2: '#f7f1e6', panel3: '#ece3d3', line: '#e6dccb', line2: '#d8cab3', text: '#2a241b' }), accent: '#c2410c' },
    { id: 'rose', name: 'Rose', base: tint(LIGHT, { bg: '#fbeef3', panel2: '#fdf3f6', panel3: '#f6dfe8', line: '#f0d6e0', line2: '#e6c0cf' }), accent: '#e8457c', accent2: '#ff8a5c' },
    { id: 'lavender', name: 'Lavender', base: TH.build(262, 70, 'light'), accent: '#7c5cff', accent2: '#c56cf0' },
    { id: 'glacier', name: 'Glacier', base: TH.build(205, 70, 'light'), accent: '#2b7fff', accent2: '#00c2c7', clips: 'ocean' },
    { id: 'matcha', name: 'Matcha', base: TH.build(105, 40, 'light'), accent: '#3c9a5f' },
    { id: 'sand', name: 'Sand', base: TH.build(42, 60, 'light'), accent: '#e07a00', accent2: '#e8457c', clips: 'sunset' },
  ];
  TH.GRADIENTS = [
    ['none', 'Plain', null],
    ['aurora', 'Aurora', ['#0f2027', '#203a43', '#2c5364']],
    ['ocean', 'Ocean', ['#1a2a6c', '#2a5298', '#11998e']],
    ['dusk', 'Dusk', ['#2b1055', '#7597de', '#d4418e']],
    ['night', 'Night city', ['#0f0c29', '#302b63', '#24243e']],
    ['nebula', 'Nebula', ['#120c2e', '#5b2a86', '#c2337a']],
    ['lagoon', 'Lagoon', ['#03313e', '#06727a', '#2bb3a3']],
    ['sunrise', 'Sunrise', ['#ff512f', '#f09819', '#dd2476']],
    ['candy', 'Candy', ['#ff9a9e', '#fad0c4', '#a18cd1']],
    ['mint', 'Mint', ['#a8ff78', '#78ffd6', '#00c9ff']],
    ['peach', 'Peach', ['#ffecd2', '#fcb69f', '#ff9a9e']],
  ];
  // timeline clip colours: video, image, audio, text, colour
  TH.CLIPS = {
    studio: ['Studio', ['#3f68c2', '#7458c2', '#2b8a67', '#c27a36', '#a24a80']],
    classic: ['Classic', ['#2f5fd8', '#7a4ee0', '#1f9d6b', '#d9822b', '#b8418f']],
    vivid: ['Vivid', ['#3b6cff', '#9b5cff', '#12b886', '#ff8a00', '#e64980']],
    pastel: ['Pastel', ['#6f8fe6', '#a98cf5', '#4fb48c', '#e3a45a', '#e07fb0']],
    neon: ['Neon', ['#0a84ff', '#bf2cff', '#00c27a', '#ff6a00', '#ff2d95']],
    ocean: ['Ocean', ['#1e6fd9', '#4553d6', '#0f9bb5', '#2fa898', '#6b7fe0']],
    sunset: ['Sunset', ['#d9483b', '#b8307a', '#d98324', '#e0a426', '#8f3fbf']],
    mono: ['Mono', ['#4b5160', '#5d6372', '#3f6b5b', '#6e6a5c', '#5c4f63']],
    accent: ['Match accent', null],
  };
  TH.FONTS = {
    default: ['Default', '"Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif'],
    display: ['Display', '"Segoe UI Variable Display", "Segoe UI Semibold", "Segoe UI", system-ui, sans-serif'],
    geo: ['Geometric', 'Bahnschrift, "DIN Alternate", "Segoe UI", system-ui, sans-serif'],
    friendly: ['Friendly', '"Trebuchet MS", "Segoe UI", system-ui, sans-serif'],
    techy: ['Techy', '"Cascadia Code", "Cascadia Mono", Consolas, ui-monospace, monospace'],
  };
  const ACCENTS = ['#19d3c5', '#2ec4f1', '#5b8cff', '#7c5cff', '#c56cf0', '#ff4fd8', '#e8457c', '#ff5d5d', '#ff7a45', '#ffb020', '#f5d90a', '#4ade80', '#3ddc97', '#ffffff'];
  const LOOK_KEYS = ['preset', 'accent', 'accent2', 'gradient', 'glass', 'radius', 'clips', 'custom', 'font', 'glow', 'density'];

  const DEF = { v: 2, preset: 'graphite', accent: null, accent2: null, gradient: 'none', wall: null, wallBlur: 14, wallDim: 0.45, glass: 0.82, radius: 6, scale: 1, density: 'cozy', font: 'default', clips: 'theme', motion: 'full', glow: false, follow: false, lightPreset: 'silver', darkPreset: 'graphite', custom: { hue: 200, sat: 45, scheme: 'dark', name: 'My theme' } };
  const cfg = (TH.cfg = JSON.parse(JSON.stringify(DEF)));
  let stored = null; try { stored = JSON.parse(localStorage.getItem('cutroom.theme') || 'null'); if (stored && typeof stored === 'object') Object.assign(cfg, stored); else stored = null; } catch (_) {}
  if (!cfg.custom || typeof cfg.custom !== 'object') cfg.custom = Object.assign({}, DEF.custom);
  // 1.24: the main theme became Graphite (neutral grey). Anyone still on the old default moves over once;
  // the old colours stay available as "Classic dark".
  if (stored && !stored.v) {
    if (cfg.preset === 'dark') { cfg.preset = 'graphite'; if (+cfg.radius === 10) cfg.radius = 6; TH.migrated = true; }
    if (cfg.darkPreset === 'dark') cfg.darkPreset = 'graphite';
    if (cfg.lightPreset === 'light') cfg.lightPreset = 'silver';
    cfg.v = 2;
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches && !localStorage.getItem('cutroom.theme')) cfg.motion = 'reduced';

  const sysDark = () => { try { return matchMedia('(prefers-color-scheme: dark)').matches; } catch (_) { return true; } };
  const presetId = () => (cfg.follow ? (sysDark() ? cfg.darkPreset : cfg.lightPreset) : cfg.preset);
  TH.palette = () => {
    const id = presetId();
    if (id === 'custom') { const k = cfg.custom; return { id, name: k.name || 'My theme', base: TH.build(k.hue, k.sat, k.scheme), accent: k.accent || hsl(k.hue + 170, 85, k.scheme === 'light' ? 44 : 60), accent2: k.accent2 || null, clips: k.clips }; }
    return TH.PRESETS.find((p) => p.id === id) || TH.PRESETS[0];
  };
  // what a saved look looks like, without switching to it
  const previewOf = (t) => {
    const L = t.look || {}; let pal;
    if (L.preset === 'custom' && L.custom) { const k = L.custom; pal = { base: TH.build(k.hue, k.sat, k.scheme), accent: k.accent || hsl(k.hue + 170, 85, k.scheme === 'light' ? 44 : 60), accent2: k.accent2 }; }
    else pal = TH.PRESETS.find((p) => p.id === L.preset) || TH.PRESETS[0];
    return { name: t.name, base: pal.base, accent: L.accent && L.accent !== 'none' ? accOf(L.accent, pal.accent) : pal.accent, accent2: L.accent2 === 'none' ? null : L.accent2 || pal.accent2 };
  };
  TH.currentName = () => TH.palette().name + (cfg.follow ? ' · follows Windows' : '');
  const clipCols = (key, acc) => {
    if (key === 'accent') { const h = hueOf(acc); return [hsl(h, 70, 48), hsl(h + 40, 62, 52), hsl(h - 50, 55, 38), hsl(h + 160, 70, 50), hsl(h + 100, 55, 48)]; }
    return (TH.CLIPS[key] || TH.CLIPS.classic)[1];
  };

  // ---------- wallpaper: blurred & darkened once on a canvas (no live CSS blur — easy on the graphics card) ----------
  let wallKey = '', wallUrl = '';
  const bakeWall = (path, blur, dim) => new Promise((res) => {
    const key = `${path}|${blur}|${dim}`; if (key === wallKey && wallUrl) return res(wallUrl);
    const img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = () => {
      const W = Math.min(1920, img.naturalWidth || 1920), H = Math.round(W * (img.naturalHeight / img.naturalWidth || 9 / 16));
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
      const pad = blur * 3; x.filter = `blur(${blur}px)`; x.drawImage(img, -pad, -pad, W + pad * 2, H + pad * 2); x.filter = 'none';
      x.fillStyle = `rgba(0,0,0,${dim})`; x.fillRect(0, 0, W, H);
      try { wallUrl = cv.toDataURL('image/jpeg', 0.86); wallKey = key; res(wallUrl); } catch (_) { res(null); }
    };
    img.onerror = () => res(null);
    img.src = N.mediaUrl ? N.mediaUrl(path) : path;
  });

  let colorsCache = null;
  TH.colors = () => colorsCache || (colorsCache = (() => { const s = getComputedStyle(document.documentElement); const g = (k, d) => (s.getPropertyValue(k) || '').trim() || d; return { tick: g('--ruler-tick', '#3a3d4a'), text: g('--ruler-text', '#8b8f9e'), accent: g('--accent', '#19d3c5'), wave: g('--wave', 'rgba(160,255,214,.85)'), waveBg: g('--wave-bg', 'rgba(8,40,30,.9)') }; })());

  let lastZoom = null, lastClipsKey = '';
  // 'system' = the accent colour chosen in Windows Settings → Personalisation → Colours (follows it when it changes)
  TH.sysAccent = null;
  const accOf = (a, fallback) => (a === 'system' ? TH.sysAccent || fallback : a || fallback);
  TH.accOf = accOf;
  TH.apply = () => {
    const pr = TH.palette(), b = pr.base;
    const acc = accOf(cfg.accent, pr.accent);
    const acc2 = cfg.accent2 === 'none' ? null : cfg.accent2 || pr.accent2 || null;
    const grad = cfg.gradient === 'picture' ? (cfg.wall ? 'picture' : null) : (TH.GRADIENTS.find((g) => g[0] === cfg.gradient && g[2]) || null);
    const glass = grad ? cfg.glass : 1;
    const root = document.documentElement.style, set = (k, v) => root.setProperty(k, v);
    set('--bg', grad ? 'transparent' : b.bg);
    set('--bg-2', b.bg2);
    set('--panel', glass < 1 ? rgba(b.panel, glass) : b.panel);
    set('--panel-2', glass < 1 ? rgba(b.panel2, Math.min(1, glass + 0.06)) : b.panel2);
    set('--panel-solid', b.panel); set('--panel-2-solid', b.panel2);
    set('--panel-3', b.panel3); set('--line', b.line); set('--line-2', b.line2);
    set('--text', b.text); set('--text-2', b.text2); set('--muted', b.muted);
    set('--accent', acc); set('--accent-2', shade(acc, 0.85)); set('--accent-soft', rgba(acc, b.scheme === 'light' ? 0.14 : 0.16));
    set('--accent-2nd', acc2 || acc);
    set('--accent-grad', `linear-gradient(135deg, ${acc}, ${acc2 || acc})`);
    set('--accent-glow', rgba(acc, b.scheme === 'light' ? 0.35 : 0.5));
    set('--accent-ink', lum(acc2 ? mix(acc, acc2, 0.5) : acc) > 0.6 ? '#0b0c10' : '#ffffff');
    const rad = cfg.radius ?? 6; set('--radius', rad + 'px'); set('--radius-sm', Math.max(3, Math.round(rad * 0.7)) + 'px');
    set('--shadow', pr.flat ? 'none' : b.scheme === 'light' ? '0 1px 2px rgba(20,24,40,.06), 0 8px 24px rgba(20,24,40,.07)' : '0 1px 0 rgba(255,255,255,.03) inset, 0 10px 30px rgba(0,0,0,.22)');
    set('--ruler-tick', b.line2); set('--ruler-text', b.muted);
    set('color-scheme', b.scheme);
    // clip colours
    const cp = clipCols(cfg.clips === 'theme' ? pr.clips || 'classic' : cfg.clips || 'classic', acc);
    ['--clip-video', '--clip-image', '--clip-audio', '--clip-text', '--clip-color'].forEach((k, i) => set(k, cp[i]));
    set('--clip-audio-bg', shade(cp[2], 0.62)); set('--wave', rgba(mix(cp[2], '#ffffff', 0.62), 0.88)); set('--wave-bg', rgba(shade(cp[2], 0.24), 0.92));
    // type, density, effects
    set('--font', (TH.FONTS[cfg.font] || TH.FONTS.default)[1]);
    set('--track-h', { compact: '48px', cozy: '58px', roomy: '70px' }[cfg.density] || '58px');
    const bd = document.body.classList;
    bd.toggle('theme-light', b.scheme === 'light');
    bd.toggle('ui-flat', !!pr.flat && !grad);
    bd.toggle('dens-compact', cfg.density === 'compact'); bd.toggle('dens-roomy', cfg.density === 'roomy');
    bd.toggle('fx-glow', !!cfg.glow); bd.toggle('fx-grad', !!acc2);
    bd.toggle('reduce-motion', cfg.motion === 'reduced');
    bd.toggle('has-wall', grad === 'picture'); bd.toggle('has-bg', !!grad);
    // background
    document.body.style.backgroundAttachment = 'fixed';
    if (grad === 'picture') {
      document.body.style.background = b.bg;
      bakeWall(cfg.wall, cfg.wallBlur, cfg.wallDim).then((u) => { if (u && cfg.gradient === 'picture') { document.body.style.background = `#000 url("${u}") center / cover no-repeat fixed`; } });
    } else document.body.style.background = grad ? `linear-gradient(135deg, ${grad[2].join(', ')})` : b.bg;
    // interface size
    const z = clamp(+cfg.scale || 1, 0.75, 1.4);
    if (z !== lastZoom && N.setZoom) { lastZoom = z; N.setZoom(z); }
    try { localStorage.setItem('cutroom.theme', JSON.stringify(cfg)); } catch (_) {}
    if (N.setTitleBar) N.setTitleBar({ color: grad && grad !== 'picture' ? grad[2][0] : b.bg, symbol: b.text });
    colorsCache = null;
    const ck = cp.join() + b.scheme; if (ck !== lastClipsKey) { lastClipsKey = ck; if (C.tl && C.tl.render && C.project) requestAnimationFrame(() => { try { C.tl.render(); } catch (_) {} }); }
    if (C.tl && C.tl.drawRuler) try { C.tl.drawRuler(); } catch (_) {}
    C.emit('theme');
  };
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => cfg.follow && TH.apply()); } catch (_) {}

  // ---------- presets, my themes, codes ----------
  TH.use = (id) => { cfg.preset = id; cfg.accent = null; cfg.accent2 = null; cfg.follow = false; TH.apply(); };
  TH.look = () => { const o = {}; for (const k of LOOK_KEYS) o[k] = JSON.parse(JSON.stringify(cfg[k] ?? null)); return o; };
  TH.setLook = (o) => {
    if (!o || typeof o !== 'object') return false;
    for (const k of LOOK_KEYS) if (k in o) {
      const v = o[k];
      if (k === 'custom') { if (v && typeof v === 'object') cfg.custom = { hue: +v.hue || 0, sat: clamp(+v.sat || 0, 0, 100), scheme: v.scheme === 'light' ? 'light' : 'dark', name: String(v.name || 'Shared theme').slice(0, 40), accent: /^#[0-9a-f]{6}$/i.test(v.accent) ? v.accent : undefined, accent2: /^#[0-9a-f]{6}$/i.test(v.accent2) ? v.accent2 : undefined }; }
      else if (k === 'accent' || k === 'accent2') cfg[k] = v === 'none' ? 'none' : /^#[0-9a-f]{6}$/i.test(v) ? v : null;
      else if (k === 'preset') cfg.preset = v === 'custom' || TH.PRESETS.some((p) => p.id === v) ? v : 'graphite';
      else if (k === 'gradient') cfg.gradient = TH.GRADIENTS.some((g) => g[0] === v) ? v : 'none';
      else if (k === 'glass') cfg.glass = clamp(+v || 0.82, 0.45, 1);
      else if (k === 'radius') cfg.radius = clamp(Number.isFinite(+v) ? +v : 6, 0, 20);
      else if (k === 'clips') cfg.clips = v === 'theme' || TH.CLIPS[v] ? v : 'theme';
      else if (k === 'font') cfg.font = TH.FONTS[v] ? v : 'default';
      else if (k === 'density') cfg.density = ['compact', 'cozy', 'roomy'].includes(v) ? v : 'cozy';
      else if (k === 'glow') cfg.glow = !!v;
    }
    cfg.follow = false; TH.apply(); return true;
  };
  TH.code = () => 'CUTROOM-THEME:' + btoa(unescape(encodeURIComponent(JSON.stringify(Object.assign({ n: TH.palette().name }, TH.look())))));
  TH.readCode = (s) => { const m = /CUTROOM-THEME:([A-Za-z0-9+/=]+)/.exec(String(s || '')); if (!m) return null; try { return JSON.parse(decodeURIComponent(escape(atob(m[1])))); } catch (_) { return null; } };
  const mine = () => { try { return JSON.parse(localStorage.getItem('cutroom.myThemes') || '[]'); } catch (_) { return []; } };
  const saveMine = (l) => { try { localStorage.setItem('cutroom.myThemes', JSON.stringify(l.slice(0, 24))); } catch (_) {} };
  TH.mine = mine;

  TH.zoomBy = (d) => { cfg.scale = d ? Math.round(clamp((+cfg.scale || 1) + d, 0.8, 1.3) * 100) / 100 : 1; TH.apply(); C.toast(`Interface size ${Math.round(cfg.scale * 100)}%`, 'info', 900); };

  // ---------- surprise me ----------
  const HUE_NAMES = ['Ruby', 'Ember', 'Amber', 'Citrus', 'Lime', 'Jade', 'Mint', 'Lagoon', 'Sky', 'Cobalt', 'Indigo', 'Violet', 'Orchid', 'Flamingo'];
  const MOODS = ['Night', 'Dusk', 'Glow', 'Haze', 'Wave', 'Dream', 'Pop', 'Mist', 'Rush', 'Bloom', 'Drift', 'Spark'];
  TH.surprise = () => {
    const r = Math.random, hue = Math.floor(r() * 360), scheme = r() < 0.72 ? 'dark' : 'light';
    const ah = hue + [150, 180, 210, 30, -30, 0][Math.floor(r() * 6)];
    const accent = hsl(ah, 80 + r() * 15, scheme === 'light' ? 44 : 58 + r() * 6);
    const accent2 = r() < 0.55 ? hsl(ah + (r() < 0.5 ? 45 : -45), 85, scheme === 'light' ? 50 : 62) : undefined;
    const name = `${HUE_NAMES[Math.floor((((ah % 360) + 360) % 360) / (360 / HUE_NAMES.length))]} ${MOODS[Math.floor(r() * MOODS.length)]}`;
    cfg.custom = { hue, sat: Math.round(25 + r() * 55), scheme, name, accent, accent2 };
    cfg.preset = 'custom'; cfg.accent = null; cfg.accent2 = null; cfg.follow = false;
    cfg.clips = ['accent', 'vivid', 'neon', 'pastel', 'ocean', 'sunset'][Math.floor(r() * 6)];
    TH.apply(); return name;
  };

  // ---------- the drawer ----------
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const card = (p, on, extra = '') => { const b = p.base, a2 = p.accent2; return `<button class="ap-card ${on ? 'on' : ''}" ${extra}><span class="ap-prev" style="background:${b.bg}"><i class="apv-rail" style="background:${b.panel};border-color:${b.line2}"></i><i class="apv-main" style="background:${b.panel};border-color:${b.line2}"><i class="apv-bar" style="background:${a2 ? `linear-gradient(90deg, ${p.accent}, ${a2})` : p.accent}"></i><i class="apv-line" style="background:${b.line2}"></i><i class="apv-line s" style="background:${b.line2}"></i></i></span><b>${esc(p.name)}</b></button>`; };
  TH.open = () => {
    let d = document.getElementById('appearance'); if (d) { d.classList.add('closing'); setTimeout(() => d.remove(), 160); return; }
    d = C.h(`<aside id="appearance" class="ap-drawer" role="dialog" aria-label="Appearance">
      <div class="ap-head"><span class="ap-logo">${C.icon('sparkles')}</span><div class="ap-title"><b>Appearance</b><small id="apName"></small></div><button class="icon-btn" data-x data-tip="Close (Esc)">${C.icon('x')}</button></div>
      <div class="ap-tabs">${[['themes', '🎨 Themes'], ['colours', '🖌️ Colours'], ['layout', '📐 Layout'], ['share', '🔗 Share']].map(([k, l]) => `<button data-t="${k}">${l}</button>`).join('')}</div>
      <div class="ap-body"></div></aside>`);
    document.body.appendChild(d);
    const body = d.querySelector('.ap-body');
    let tab = TH._tab || 'themes';
    const close = () => { d.classList.add('closing'); setTimeout(() => d.remove(), 160); document.removeEventListener('keydown', onKey, true); };
    const onKey = (e) => { if (e.key === 'Escape' && document.getElementById('appearance') === d && !document.querySelector('.modal-backdrop.show')) { e.stopPropagation(); close(); } };
    document.addEventListener('keydown', onKey, true);
    d.querySelector('[data-x]').onclick = close;
    d.querySelectorAll('.ap-tabs button').forEach((b) => (b.onclick = () => { tab = TH._tab = b.dataset.t; draw(); }));
    const set = (patch, redraw = true) => { Object.assign(cfg, patch); TH.apply(); if (redraw) draw(); else d.querySelector('#apName').textContent = TH.currentName(); };
    const sec = (title, html, cls = '') => `<section class="ap-sec ${cls}"><h4>${title}</h4>${html}</section>`;
    const seg = (key, opts) => `<div class="seg ap-seg" data-seg="${key}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(cfg[key]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    const wire = () => {
      body.querySelectorAll('[data-seg]').forEach((s) => s.querySelectorAll('button').forEach((b) => (b.onclick = () => { const k = s.dataset.seg, raw = b.dataset.v; set({ [k]: isNaN(+raw) ? raw : +raw }); })));
      body.querySelectorAll('input[type=range]').forEach((r) => C.setRangeFill && C.setRangeFill(r));
    };

    const tabs = {
      themes() {
        const id = presetId();
        const my = mine();
        body.innerHTML = `<div class="ap-actions"><button class="btn primary" id="apSurprise">🎲 Surprise me</button><button class="btn" id="apSaveMine">★ Save as my theme</button></div>
          ${my.length ? sec('My themes', `<div class="ap-grid" id="apMine">${my.map((t, i) => card(previewOf(t), false, `data-mine="${i}"`).replace('</button>', `<span class="ap-del" data-del="${i}" data-tip="Delete">×</span></button>`)).join('')}</div>`) : ''}
          ${sec('Dark', `<div class="ap-grid">${TH.PRESETS.filter((p) => p.base.scheme === 'dark').map((p) => card(p, id === p.id, `data-p="${p.id}"`)).join('')}</div>`)}
          ${sec('Light', `<div class="ap-grid">${TH.PRESETS.filter((p) => p.base.scheme === 'light').map((p) => card(p, id === p.id, `data-p="${p.id}"`)).join('')}</div>`)}
          ${sec('Follow Windows', `<label class="ph-chk"><input type="checkbox" id="apFollow" ${cfg.follow ? 'checked' : ''}> Switch between a light and a dark theme with Windows</label>
            <div class="ap-follow" ${cfg.follow ? '' : 'hidden'}><label>☀️ Day<select class="select compact" id="apLight">${TH.PRESETS.filter((p) => p.base.scheme === 'light').map((p) => `<option value="${p.id}" ${cfg.lightPreset === p.id ? 'selected' : ''}>${p.name}</option>`).join('')}</select></label>
            <label>🌙 Night<select class="select compact" id="apDark">${TH.PRESETS.filter((p) => p.base.scheme === 'dark').map((p) => `<option value="${p.id}" ${cfg.darkPreset === p.id ? 'selected' : ''}>${p.name}</option>`).join('')}</select></label></div>`)}`;
        body.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => { TH.use(b.dataset.p); draw(); }));
        body.querySelector('#apSurprise').onclick = () => { const n = TH.surprise(); draw(); C.toast(`🎲 ${n}`, 'ok', 1600); };
        body.querySelector('#apSaveMine').onclick = async () => { const n = await C.prompt('Save as my theme', 'Name', TH.palette().name, 'Save'); if (!n) return; saveMine([{ name: n.slice(0, 30), look: TH.look() }, ...mine()]); draw(); C.toast('★ Saved to My themes', 'ok', 1400); };
        body.querySelectorAll('[data-mine]').forEach((b) => (b.onclick = (e) => { const i = +b.dataset.mine; if (e.target.closest('[data-del]')) { e.stopPropagation(); const l = mine(); l.splice(i, 1); saveMine(l); draw(); return; } TH.setLook(mine()[i].look); draw(); }));
        body.querySelector('#apFollow').onchange = (e) => set({ follow: e.target.checked, lightPreset: cfg.lightPreset, darkPreset: cfg.darkPreset });
        const ls = body.querySelector('#apLight'), ds = body.querySelector('#apDark');
        ls.onchange = () => set({ lightPreset: ls.value }); ds.onchange = () => set({ darkPreset: ds.value });
      },
      colours() {
        const pr = TH.palette(), acc = accOf(cfg.accent, pr.accent), acc2 = cfg.accent2 === 'none' ? null : cfg.accent2 || pr.accent2 || null;
        const k = cfg.custom;
        body.innerHTML = `${sec('Accent colour', `<div class="ap-swatches" id="apAcc">${TH.sysAccent ? `<button class="sw-dot sw-sys ${cfg.accent === 'system' ? 'on' : ''}" data-c="system" data-tip="${N.platform === 'darwin' ? 'macOS' : 'Windows'} accent colour — changes when you change it in ${N.platform === 'darwin' ? 'System Settings' : 'Windows Settings'}" style="background:${TH.sysAccent}"><i></i></button>` : ''}${ACCENTS.map((c) => `<button class="sw-dot ${c === acc ? 'on' : ''}" data-c="${c}" style="background:${c}"></button>`).join('')}<label class="sw-dot sw-pick" data-tip="Any colour" style="background:conic-gradient(red,yellow,lime,cyan,blue,magenta,red)"><input type="color" id="apAccPick" value="${acc}"></label></div>
              <button class="reset-btn" id="apAccR" ${cfg.accent ? '' : 'hidden'}>Use the theme's colour</button>`)}
          ${sec('Gradient accent <small>buttons, playhead & highlights blend two colours</small>', `<div class="ap-swatches" id="apAcc2"><button class="sw-dot sw-none ${acc2 ? '' : 'on'}" data-c="none" data-tip="One colour">∅</button>${ACCENTS.filter((c) => c !== '#ffffff').map((c) => `<button class="sw-dot ${c === acc2 ? 'on' : ''}" data-c="${c}" style="background:linear-gradient(135deg, ${acc}, ${c})"></button>`).join('')}<label class="sw-dot sw-pick" style="background:conic-gradient(red,yellow,lime,cyan,blue,magenta,red)"><input type="color" id="apAcc2Pick" value="${acc2 || acc}"></label></div>`)}
          ${sec('Build your own theme', `<div class="ap-build"><div class="ap-row"><label>Colour</label><input type="range" class="ap-hue" id="apHue" min="0" max="359" step="1" value="${k.hue}"></div>
              <div class="ap-row"><label>Richness</label><input type="range" id="apSat" min="0" max="100" step="1" value="${k.sat}"></div>
              <div class="ap-row"><label>Mode</label><div class="seg ap-seg" id="apScheme"><button data-v="dark" class="${k.scheme === 'dark' ? 'on' : ''}">🌙 Dark</button><button data-v="light" class="${k.scheme === 'light' ? 'on' : ''}">☀️ Light</button></div></div></div>`)}
          ${sec('Background', `<div class="ap-grid bg">${TH.GRADIENTS.map(([id, name, cols]) => `<button class="ap-card bgc ${cfg.gradient === id ? 'on' : ''}" data-g="${id}"><span class="ap-prev" style="background:${cols ? `linear-gradient(135deg, ${cols.join(',')})` : 'var(--panel-3)'}"></span><b>${name}</b></button>`).join('')}
              <button class="ap-card bgc ${cfg.gradient === 'picture' ? 'on' : ''}" data-g="picture"><span class="ap-prev ap-pic">${cfg.wall ? `<img src="${N.mediaUrl(cfg.wall)}" alt="">` : '🖼️'}</span><b>My picture</b></button></div>
            <div class="ap-wall" ${cfg.gradient === 'picture' ? '' : 'hidden'}><button class="btn small" id="apWall">${C.icon('photo')}<span>${cfg.wall ? 'Change picture…' : 'Choose a picture…'}</span></button>
              <div class="ap-row"><label>Blur</label><input type="range" id="apBlur" min="0" max="40" step="1" value="${cfg.wallBlur}"></div>
              <div class="ap-row"><label>Darken</label><input type="range" id="apDim" min="0" max="0.85" step="0.05" value="${cfg.wallDim}"></div></div>
            <div class="ap-row" ${cfg.gradient === 'none' ? 'hidden' : ''}><label>See-through panels</label><input type="range" id="apGlass" min="0.45" max="1" step="0.01" value="${cfg.glass}"></div>`)}
          ${sec('Timeline clip colours', `<div class="ap-clips">${[['theme', 'Theme’s own', clipCols(pr.clips || 'classic', acc)], ...Object.entries(TH.CLIPS).map(([id, [n, c]]) => [id, n, c || clipCols('accent', acc)])].map(([id, n, cols]) => `<button class="ap-clip ${cfg.clips === id ? 'on' : ''}" data-cl="${id}"><span>${cols.map((c) => `<i style="background:${c}"></i>`).join('')}</span><b>${n}</b></button>`).join('')}</div>`)}`;
        body.querySelectorAll('#apAcc [data-c]').forEach((b) => (b.onclick = () => set({ accent: b.dataset.c })));
        const ap = body.querySelector('#apAccPick'); ap.oninput = () => set({ accent: ap.value }, false); ap.onchange = () => draw();
        body.querySelector('#apAccR').onclick = () => set({ accent: null });
        body.querySelectorAll('#apAcc2 [data-c]').forEach((b) => (b.onclick = () => set({ accent2: b.dataset.c })));
        const ap2 = body.querySelector('#apAcc2Pick'); ap2.oninput = () => set({ accent2: ap2.value }, false); ap2.onchange = () => draw();
        const toCustom = (patch) => { cfg.custom = Object.assign({}, cfg.custom, patch); if (presetId() !== 'custom') { cfg.custom.name = cfg.custom.name && !/^My theme/.test(cfg.custom.name) ? cfg.custom.name : 'My theme'; } cfg.preset = 'custom'; cfg.follow = false; };
        const hue = body.querySelector('#apHue'), sat = body.querySelector('#apSat');
        hue.oninput = () => { toCustom({ hue: +hue.value, name: 'My theme' }); set({}, false); };
        sat.oninput = () => { toCustom({ sat: +sat.value, name: 'My theme' }); set({}, false); C.setRangeFill && C.setRangeFill(sat); };
        body.querySelectorAll('#apScheme button').forEach((b) => (b.onclick = () => { toCustom({ scheme: b.dataset.v, name: 'My theme' }); set({}); }));
        body.querySelectorAll('[data-g]').forEach((b) => (b.onclick = async () => {
          if (b.dataset.g === 'picture' && !cfg.wall) { const f = await pickWall(); if (!f) return; cfg.wall = f; }
          set({ gradient: b.dataset.g });
        }));
        const pickWall = () => N.fileOpenDialog({ title: 'Choose a wallpaper', exts: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'], extName: 'Pictures' });
        body.querySelector('#apWall').onclick = async () => { const f = await pickWall(); if (f) set({ wall: f, gradient: 'picture' }); };
        const bl = body.querySelector('#apBlur'), dm = body.querySelector('#apDim'), gl = body.querySelector('#apGlass');
        bl.onchange = () => set({ wallBlur: +bl.value }, false); dm.onchange = () => set({ wallDim: +dm.value }, false);
        bl.oninput = dm.oninput = (e) => C.setRangeFill && C.setRangeFill(e.target);
        gl.oninput = () => { set({ glass: +gl.value }, false); C.setRangeFill && C.setRangeFill(gl); };
        body.querySelectorAll('[data-cl]').forEach((b) => (b.onclick = () => set({ clips: b.dataset.cl })));
      },
      layout() {
        body.innerHTML = `${sec('Interface size', `<div class="ap-row"><span class="ap-a small">A</span><input type="range" id="apScale" min="0.8" max="1.3" step="0.05" value="${cfg.scale}"><span class="ap-a big">A</span><b class="ap-val" id="apScaleV">${Math.round(cfg.scale * 100)}%</b></div><p class="hint">Bigger for a large screen or comfy reading, smaller to fit more on a laptop.</p>`)}
          ${sec('Density', seg('density', [['compact', 'Compact'], ['cozy', 'Cozy'], ['roomy', 'Roomy']]) + '<p class="hint">Compact fits more tracks and tools on screen.</p>')}
          ${sec('Corners', seg('radius', [[2, 'Sharp'], [6, 'Standard'], [10, 'Rounded'], [16, 'Soft']]))}
          ${sec('Font', `<div class="ap-fonts">${Object.entries(TH.FONTS).map(([id, [n, f]]) => `<button class="${cfg.font === id ? 'on' : ''}" data-f="${id}" style="font-family:${f.replace(/"/g, '&quot;')}"><b>Aa</b><span>${n}</span></button>`).join('')}</div>`)}
          ${sec('Effects', `<label class="ph-chk"><input type="checkbox" id="apGlow" ${cfg.glow ? 'checked' : ''}> ✨ Accent glow — buttons, playhead and the selected clip softly light up</label>`)}
          ${sec('Animations', seg('motion', [['full', 'Full'], ['reduced', 'Reduced']]) + '<p class="hint">Reduced keeps everything still — calmer, and lighter on older computers.</p>')}`;
        const sc = body.querySelector('#apScale'), sv = body.querySelector('#apScaleV');
        sc.oninput = () => { sv.textContent = Math.round(+sc.value * 100) + '%'; C.setRangeFill && C.setRangeFill(sc); };
        sc.onchange = () => set({ scale: +sc.value });
        body.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => set({ font: b.dataset.f })));
        body.querySelector('#apGlow').onchange = (e) => set({ glow: e.target.checked }, false);
      },
      share() {
        body.innerHTML = `${sec('Theme code', `<p class="hint">Send this to a friend — they paste it here to get exactly your look.</p><textarea class="textarea ap-code" readonly id="apCode">${esc(TH.code())}</textarea><button class="btn primary small" id="apCopy">📋 Copy theme code</button>`)}
          ${sec('Use a friend’s theme', `<div style="display:flex;gap:8px"><input class="text-input" id="apPaste" placeholder="Paste a CUTROOM-THEME code" spellcheck="false"><button class="btn" id="apApply">Apply</button></div>`)}
          ${sec('Theme files', `<div class="ap-actions"><button class="btn" id="apSaveFile">💾 Save theme file…</button><button class="btn" id="apOpenFile">📂 Open theme file…</button></div>`)}
          ${sec('Start over', `<button class="btn" id="apReset">↺ Reset appearance to default</button>`)}`;
        body.querySelector('#apCopy').onclick = async () => { try { await navigator.clipboard.writeText(TH.code()); C.toast('Theme code copied', 'ok', 1400); } catch (_) { body.querySelector('#apCode').select(); } };
        const inp = body.querySelector('#apPaste'); inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') body.querySelector('#apApply').click(); });
        body.querySelector('#apApply').onclick = () => { const o = TH.readCode(inp.value); if (!o) { C.toast('That isn’t a Cutroom theme code', 'err', 2200); return; } TH.setLook(o); draw(); C.toast(`🎨 ${o.n || 'Theme'} applied`, 'ok', 1600); };
        body.querySelector('#apSaveFile').onclick = async () => { const name = TH.palette().name; const p = await N.fileSaveDialog({ title: 'Save theme', name, ext: 'cuttheme', extName: 'Cutroom theme' }); if (!p) return; await N.writeText(p, JSON.stringify({ app: 'cutroom-theme', v: 1, name, look: TH.look() }, null, 2)); C.toast('Theme saved', 'ok', 1400); };
        body.querySelector('#apOpenFile').onclick = async () => { const p = await N.fileOpenDialog({ title: 'Open theme', exts: ['cuttheme', 'json'], extName: 'Cutroom theme' }); if (!p) return; try { const o = JSON.parse(await N.readText(p)); if (!TH.setLook(o.look || o)) throw new Error('not a theme'); draw(); C.toast(`🎨 ${o.name || 'Theme'} applied`, 'ok', 1600); } catch (_) { C.toast('That file isn’t a Cutroom theme', 'err', 2200); } };
        body.querySelector('#apReset').onclick = () => { const keepMine = mine(); Object.keys(cfg).forEach((k) => delete cfg[k]); Object.assign(cfg, JSON.parse(JSON.stringify(DEF))); saveMine(keepMine); TH.apply(); draw(); };
      },
    };
    const draw = () => {
      d.querySelectorAll('.ap-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
      const st = body.scrollTop; tabs[tab](); wire(); body.scrollTop = st;
      d.querySelector('#apName').textContent = TH.currentName();
      body.querySelectorAll('input.text-input, textarea').forEach((i) => i.addEventListener('keydown', (e) => e.stopPropagation()));
    };
    draw();
  };

  TH.apply();
  if (N.systemAccent) {
    N.systemAccent().then((c) => { if (c) { TH.sysAccent = c; if (cfg.accent === 'system') TH.apply(); } }).catch(() => {});
    N.onSystemAccent && N.onSystemAccent((c) => { TH.sysAccent = c; if (cfg.accent === 'system') TH.apply(); });
  }
})(window.C);
