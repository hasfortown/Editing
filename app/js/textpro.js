/* Cutroom — text pro: a font picker that shows every font in its own face (only fonts installed on this PC),
   recent fonts, custom font names, and live previews for the one-click text animations */
(function (C) {
  const F = (C.fonts = {});
  // [family, group] — common Windows, Office and popular free fonts. Only the ones installed are shown.
  F.ALL = [
    ['Segoe UI', 'sans'], ['Segoe UI Variable Display', 'sans'], ['Arial', 'sans'], ['Bahnschrift', 'sans'], ['Calibri', 'sans'], ['Candara', 'sans'], ['Corbel', 'sans'], ['Tahoma', 'sans'], ['Verdana', 'sans'], ['Trebuchet MS', 'sans'], ['Franklin Gothic Medium', 'sans'], ['Century Gothic', 'sans'], ['Gill Sans MT', 'sans'], ['Tw Cen MT', 'sans'], ['Aptos', 'sans'], ['Lucida Sans Unicode', 'sans'], ['Leelawadee UI', 'sans'], ['Nirmala UI', 'sans'], ['Ebrima', 'sans'], ['Gadugi', 'sans'], ['Yu Gothic', 'sans'], ['Microsoft Sans Serif', 'sans'],
    ['Montserrat', 'sans'], ['Poppins', 'sans'], ['Roboto', 'sans'], ['Open Sans', 'sans'], ['Lato', 'sans'], ['Inter', 'sans'], ['Nunito', 'sans'], ['Raleway', 'sans'], ['Ubuntu', 'sans'], ['Source Sans Pro', 'sans'], ['Fira Sans', 'sans'], ['Noto Sans', 'sans'], ['DejaVu Sans', 'sans'], ['Liberation Sans', 'sans'],
    ['Arial Black', 'display'], ['Impact', 'display'], ['Bebas Neue', 'display'], ['Anton', 'display'], ['Oswald', 'display'], ['The Bold Font', 'display'], ['Burbank Big Condensed', 'display'], ['Komika Axis', 'display'], ['Lilita One', 'display'], ['Luckiest Guy', 'display'], ['Bangers', 'display'], ['Montserrat Black', 'display'], ['Rockwell Extra Bold', 'display'], ['Showcard Gothic', 'display'], ['Stencil', 'display'], ['Bauhaus 93', 'display'], ['Broadway', 'display'], ['Cooper Black', 'display'], ['Bernard MT Condensed', 'display'], ['Algerian', 'display'], ['Haettenschweiler', 'display'],
    ['Georgia', 'serif'], ['Times New Roman', 'serif'], ['Cambria', 'serif'], ['Constantia', 'serif'], ['Palatino Linotype', 'serif'], ['Book Antiqua', 'serif'], ['Garamond', 'serif'], ['Bookman Old Style', 'serif'], ['Rockwell', 'serif'], ['Bodoni MT', 'serif'], ['Sitka Banner', 'serif'], ['Sylfaen', 'serif'], ['Playfair Display', 'serif'], ['Merriweather', 'serif'], ['DejaVu Serif', 'serif'], ['Liberation Serif', 'serif'],
    ['Comic Sans MS', 'fun'], ['Segoe Print', 'fun'], ['Segoe Script', 'fun'], ['Ink Free', 'fun'], ['MV Boli', 'fun'], ['Gabriola', 'fun'], ['Lucida Handwriting', 'fun'], ['Brush Script MT', 'fun'], ['Chiller', 'fun'], ['Jokerman', 'fun'], ['Ravie', 'fun'], ['Snap ITC', 'fun'], ['Forte', 'fun'], ['Magneto', 'fun'], ['Old English Text MT', 'fun'], ['Harlow Solid Italic', 'fun'], ['Pacifico', 'fun'], ['Lobster', 'fun'], ['Permanent Marker', 'fun'], ['Caveat', 'fun'],
    ['Consolas', 'mono'], ['Cascadia Code', 'mono'], ['Cascadia Mono', 'mono'], ['Courier New', 'mono'], ['Lucida Console', 'mono'], ['Fira Code', 'mono'], ['JetBrains Mono', 'mono'], ['DejaVu Sans Mono', 'mono'], ['Liberation Mono', 'mono'],
  ];
  F.GROUPS = [['display', 'Bold & display'], ['sans', 'Clean'], ['serif', 'Serif'], ['fun', 'Handwritten & fun'], ['mono', 'Code & mono']];
  // a font is installed if text measured with it differs from every generic fallback
  let det = null; const base = {}; const cache = new Map();
  const probe = 'mmmmmmmmmmlliWW@#ABCabc123';
  F.has = (f) => {
    if (cache.has(f)) return cache.get(f);
    if (!det) { det = document.createElement('canvas').getContext('2d'); for (const b of ['monospace', 'serif', 'sans-serif']) { det.font = `40px ${b}`; base[b] = det.measureText(probe).width; } }
    const ok = ['monospace', 'serif', 'sans-serif'].some((b) => { det.font = `40px "${f.replace(/"/g, '')}", ${b}`; return Math.abs(det.measureText(probe).width - base[b]) > 0.01; });
    cache.set(f, ok); return ok;
  };
  F.installed = () => F.ALL.filter(([n]) => F.has(n));
  const RK = 'cutroom.recentFonts';
  F.recent = () => { try { return JSON.parse(localStorage.getItem(RK) || '[]').slice(0, 6); } catch (_) { return []; } };
  F.remember = (f) => { try { localStorage.setItem(RK, JSON.stringify([f, ...F.recent().filter((x) => x !== f)].slice(0, 6))); } catch (_) {} };

  let open = null;
  C.fontMenu = (anchor, cur, pick) => {
    if (open) { open.close(); return; }
    const pop = C.h(`<div class="fm-pop"><input class="fm-q" placeholder="Search fonts or type any installed font…" spellcheck="false"><div class="fm-list"></div></div>`);
    const q = pop.querySelector('.fm-q'), list = pop.querySelector('.fm-list');
    const inst = F.installed();
    const item = (n, sub) => `<button class="fm-it${n === cur ? ' on' : ''}" data-f="${C.esc(n)}"><span style="font-family:'${C.esc(n).replace(/'/g, '')}', 'Segoe UI', sans-serif">${C.esc(n)}</span><small>${sub || ''}</small></button>`;
    const draw = () => {
      const s = q.value.trim().toLowerCase();
      let html = '';
      if (!s) {
        const rec = F.recent();
        if (rec.length) html += `<div class="fm-h">Recent</div>` + rec.map((n) => item(n)).join('');
        for (const [g, label] of F.GROUPS) { const fs = inst.filter((x) => x[1] === g); if (fs.length) html += `<div class="fm-h">${label}</div>` + fs.map(([n]) => item(n)).join(''); }
      } else {
        const hits = inst.filter(([n]) => n.toLowerCase().includes(s));
        html += hits.map(([n]) => item(n)).join('');
        const typed = q.value.trim();
        if (!hits.some(([n]) => n.toLowerCase() === s)) html += `<div class="fm-h">Not in the list</div>` + item(typed, F.has(typed) ? 'installed ✓' : 'not found on this PC');
      }
      list.innerHTML = html || '<div class="fm-h">No fonts match</div>';
    };
    draw();
    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect();
    const w = 280, h = Math.min(420, innerHeight - 40);
    pop.style.width = w + 'px'; pop.style.maxHeight = h + 'px';
    pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
    const below = r.bottom + 6 + h < innerHeight; pop.style.top = (below ? r.bottom + 6 : Math.max(8, r.top - h - 6)) + 'px';
    q.addEventListener('input', draw);
    q.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); if (e.key === 'Enter') { const b = list.querySelector('.fm-it'); if (b) b.click(); } });
    list.addEventListener('click', (e) => { const b = e.target.closest('.fm-it'); if (!b) return; const f = b.dataset.f; F.remember(f); close(); pick(f); });
    const onDown = (e) => { if (!pop.contains(e.target) && e.target !== anchor && !anchor.contains(e.target)) close(); };
    const close = () => { pop.remove(); removeEventListener('pointerdown', onDown, true); open = null; };
    setTimeout(() => addEventListener('pointerdown', onDown, true));
    open = { close };
    setTimeout(() => { q.focus(); const on = list.querySelector('.fm-it.on'); if (on) on.scrollIntoView({ block: 'center' }); });
  };

  // ---------- previews for the text-animation gallery ----------
  // Each chip shows a still frame, and plays while the pointer is on it (like the effect and transition cards).
  // Playing all of them all the time kept the CPU busy for as long as a text clip was selected.
  const pvs = new Set(); let raf = 0;
  const SPAN = 2.6, STILL = 1.4; // at 1.4 s every motion has brought its text fully in
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
  C.motionPreview = (cv, preset) => {
    const p = { cv, x: cv.getContext('2d'), preset, hot: false, drawn: false };
    pvs.add(p);
    const host = cv.parentElement || cv;
    host.addEventListener('pointerenter', () => { p.hot = true; p.t0 = performance.now(); kick(); });
    host.addEventListener('pointerleave', () => { p.hot = false; p.drawn = false; kick(); });
    kick();
  };
  function draw(p, local, ink, acc) {
    const { cv, x, preset } = p; const W = cv.width, H = cv.height;
    if (!p.clip) p.clip = { id: 'pv', kind: 'text', duration: 99, text: Object.assign(C.defaultText(), { content: 'Make it\n*move*', size: 150, strokeWidth: 0, shadow: 0, lineHeight: 1.05, hlColor: acc }, preset.p, { charOut: 'none' }) };
    p.clip.text.color = ink; p.clip.text.hlColor = acc;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H);
    const ms = C.contentSize(p.clip, 1920, 1080, x); const k = Math.min((W * 0.8) / ms.w, (H * 0.82) / ms.h);
    x.save(); x.translate(W / 2, H / 2); x.scale(k, k); C.textFX.draw(x, p.clip, ms, 1, local); x.restore();
  }
  function loop(now) {
    raf = 0; let hot = 0;
    const st = getComputedStyle(document.documentElement);
    const ink = (st.getPropertyValue('--text') || '#ffffff').trim() || '#ffffff', acc = (st.getPropertyValue('--accent') || '#19d3c5').trim();
    for (const p of pvs) {
      if (!p.cv.isConnected) { pvs.delete(p); continue; }
      if (p.hot) { hot++; draw(p, ((now - p.t0) / 1000) % SPAN, ink, acc); }
      else if (!p.drawn) { draw(p, STILL, ink, acc); p.drawn = true; }
    }
    if (hot) raf = requestAnimationFrame(loop);
  }
})(window.C);
