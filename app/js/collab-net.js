/* Cutroom — collaborate over the internet (any Wi-Fi), with just a join code.
   How it works: the two apps meet through a public WebRTC "signalling" server (PeerJS cloud) only long enough to
   exchange connection details — those details are end-to-end encrypted with a secret that's part of the join code,
   so the server can't read them and nobody without the code can join. After that, everything (edits, images, media)
   flows directly between the two computers over an encrypted WebRTC connection. */
(function (C) {
  const N = window.native, K = C.collab;
  const NET = (K.net = { role: null });
  const PROTO = 2; // must match the hub's PROTO (electron/collab.js)
  const VERSION_MSG = (who) => `${who || 'The host'} is using a different version of Cutroom. Both of you need the same version — update Cutroom on both computers.`;
  const deniedErr = (m) => new Error(m.version ? VERSION_MSG(m.hostName) : `${m.hostName || 'The host'} didn't let you in this time`);
  const SIGNAL = () => { try { return localStorage.getItem('cutroom.signal') || 'wss://0.peerjs.com/peerjs'; } catch (_) { return 'wss://0.peerjs.com/peerjs'; } };
  const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' },
    { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turns:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' }];
  const opt = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const dbg = (...a) => { if (opt('cutroom.netDebug')) console.log('[net]', ...a); };

  // ---------- tunnel: when a direct connection is impossible, run the session through the signalling server ----------
  // A drop-in stand-in for an RTCDataChannel; every message is AES-GCM encrypted with the code's key.
  function tunnel(sig, dst, label, key) {
    const ls = { message: [], bufferedamountlow: [] };
    const ch = { label, readyState: 'open', bufferedAmount: 0, bufferedAmountLowThreshold: 0, binaryType: 'arraybuffer', onmessage: null, onclose: null,
      addEventListener: (e, f) => (ls[e] = ls[e] || []).push(f), removeEventListener: (e, f) => { ls[e] = (ls[e] || []).filter((x) => x !== f); },
      send: (d) => { if (ch.readyState !== 'open') return; const bin = typeof d !== 'string'; const raw = bin ? b64(d) : d; ch.bufferedAmount += raw.length;
        out = out.then(async () => { const box = await seal(key, bin ? { b: raw } : { s: raw }); sig.send('CANDIDATE', dst, { tun: label, box }); ch.bufferedAmount -= raw.length; await new Promise((r) => setTimeout(r, 2)); if (ch.bufferedAmount < 1e6) (ls.bufferedamountlow || []).forEach((f) => f()); }).catch((e) => console.warn("tunnel send", e)); },
      close: () => { if (ch.readyState === 'closed') return; ch.readyState = 'closed'; ch.onclose && ch.onclose(); },
      deliver: (box) => { inq = inq.then(async () => { const m = await open(key, box); const data = m.b !== undefined ? unb64(m.b).buffer : m.s; const ev = { data }; ch.onmessage && ch.onmessage(ev); (ls.message || []).forEach((f) => f(ev)); }).catch((e) => console.warn('tunnel', e)); } };
    let out = Promise.resolve(), inq = Promise.resolve();
    return ch;
  }
  const b64buf = (buf) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  const ALPH = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const rnd = (n) => { const a = crypto.getRandomValues(new Uint8Array(n)); return [...a].map((v) => ALPH[v & 31]).join(''); };
  const clean = (code) => String(code || '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  NET.isCode = (code) => clean(code).length === 16;
  const fmt = (c) => c.replace(/(.{4})(?=.)/g, '$1-');
  const hostIdOf = (room) => 'cutroom-' + room.toLowerCase();

  // ---------- end-to-end encryption of the signalling payload (AES-GCM, key from the code's secret) ----------
  async function keyFor(room, secret) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: new TextEncoder().encode('cutroom/' + room), iterations: 150000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  const b64 = (buf) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  async function seal(key, obj) { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(obj))); return { iv: b64(iv), ct: b64(ct) }; }
  async function open(key, box) { const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.ct)); return JSON.parse(new TextDecoder().decode(pt)); }

  // ---------- meeting point: several public MQTT brokers at once ----------
  // Every message goes through all brokers that are connected; copies are dropped and order is restored, so one
  // broker being slow, down or blocked doesn't matter. Payloads are already end-to-end encrypted with the code's key.
  const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt', 'wss://mqtt.eclipseprojects.io/mqtt'];
  const brokers = () => { const o = opt('cutroom.brokers'); return o ? o.split(',').map((x) => x.trim()).filter(Boolean) : BROKERS; };
  const TOPIC = (id) => 'cutroom-sig/v2/' + id;
  NET.brokerState = [];
  function signal(id) {
    const ov = opt('cutroom.signal'); if (ov) return signalPeerJS(id); // tests can point at a PeerJS-protocol stand-in
    return new Promise((resolve, reject) => {
      const list = brokers(), conns = [], seqOut = {}, hist = {}, tails = {}, streams = new Map(), sn = rnd(8); let settled = 0, opened = false, graceT = null;
      // which copy of each peer we're talking to (its own sn), and the first of our messages meant for that copy. Every message
      // carries both, so a receiver meeting us for the first time knows whether to ask for earlier messages or start here.
      const peerSn = {}, firstSeq = {}, oldSn = {};
      const learn = (src, msn) => {
        if (!msn || peerSn[src] === msn) return;
        const old = (oldSn[src] = oldSn[src] || new Set()); if (old.has(msn)) return; // a late message from a copy that has since restarted
        if (peerSn[src]) { old.add(peerSn[src]); firstSeq[src] = (seqOut[src] || 0) + 1; } // it restarted: from now on we're talking to the new copy
        peerSn[src] = msn;
      };
      const addr = (dst) => ({ to: peerSn[dst] || '', from: firstSeq[dst] || 1 });
      const pub = (dst, text) => { for (const c of conns) if (!c.closed) { try { c.publish(TOPIC(dst), text); } catch (_) {} } };
      // keep what was sent to each peer for a while, so a message that every broker lost can be sent again
      const remember = (dst, seq, text) => {
        const h = (hist[dst] = hist[dst] || { m: new Map(), bytes: 0 }); h.m.set(seq, text); h.bytes += text.length;
        while (h.bytes > 24e6 && h.m.size > 200) { const [k, v] = h.m.entries().next().value; h.m.delete(k); h.bytes -= v.length; }
      };
      // shortly after a burst, say how far we got, so even the very last message going missing is noticed
      const tail = (dst) => { clearTimeout(tails[dst]); let n = 0; const go = () => { if (s.closed) return; pub(dst, JSON.stringify({ ctl: 'tail', src: id, sn, last: seqOut[dst], ...addr(dst) })); if (++n < 4) tails[dst] = setTimeout(go, 2500 * n); }; tails[dst] = setTimeout(go, 1200); }; // at 1.2, 3.7, 8.7 and 16.2 s
      const s = { on: null, onclose: null, onloss: null, closed: false, id,
        send: (type, dst, payload) => {
          const seq = (seqOut[dst] = (seqOut[dst] || 0) + 1);
          const text = JSON.stringify({ type, src: id, dst, payload, sn, seq, ...addr(dst) });
          dbg('sig ->', id, type, dst, conns.filter((c) => !c.closed).length + ' brokers');
          remember(dst, seq, text); pub(dst, text); tail(dst);
        },
        close: () => { s.closed = true; clearTimeout(graceT); Object.values(tails).forEach(clearTimeout); streams.forEach((st) => clearTimeout(st.t)); conns.forEach((c) => c.close()); } };
      // put messages from each sender back in order (they can arrive via different brokers), and get lost ones sent again
      const stream = (key) => { let st = streams.get(key); if (!st) { st = { next: 1, buf: new Map(), t: null, tries: 0, hi: 0, fresh: true }; streams.set(key, st); } return st; };
      const missing = (st) => st.buf.size > 0 || st.hi >= st.next;
      const flush = (st) => {
        while (st.buf.has(st.next)) { const x = st.buf.get(st.next); st.buf.delete(st.next); st.next++; st.fresh = false; if (x.type !== 'HEARTBEAT') dbg('sig <-', id, x.type, x.src, x.payload ? Object.keys(x.payload).join(',') : ''); s.on && s.on(x); }
        if (!missing(st)) { clearTimeout(st.t); st.t = null; st.tries = 0; }
      };
      const lowest = (st) => (st.buf.size ? Math.min(...st.buf.keys()) : st.hi + 1);
      const watch = (st, src, msn) => {
        if (st.t || !missing(st)) return;
        const ask = () => {
          st.t = null; if (s.closed || !missing(st)) { st.tries = 0; return; }
          // the start of a stream we only just met: earlier messages were for someone before us (e.g. a restarted host)
          if (st.fresh) { st.fresh = false; st.next = lowest(st); flush(st); return watch(st, src, msn); }
          if (st.gapAt !== st.next) { st.gapAt = st.next; st.tries = 0; } // progress since last time: a new gap, a fresh set of tries
          if (++st.tries > 8) { st.tries = 0; st.next = lowest(st); dbg('sig: gave up on a lost message from', src); s.onloss && s.onloss(src); flush(st); return watch(st, src, msn); }
          // ask for every hole at once
          const top = Math.max(st.hi, st.buf.size ? Math.max(...st.buf.keys()) : 0), ranges = []; let a = null;
          for (let q = st.next; q <= top && ranges.length < 64; q++) { if (!st.buf.has(q)) { if (a === null) a = q; } else if (a !== null) { ranges.push([a, q - 1]); a = null; } }
          if (a !== null && ranges.length < 64) ranges.push([a, top]);
          pub(src, JSON.stringify({ ctl: 'resend', src: id, sn: msn, ranges }));
          st.t = setTimeout(ask, 1500);
        };
        st.t = setTimeout(ask, st.fresh ? 700 : 500);
      };
      // a stream we only just met, from a sender that says where its messages to us began (1.22 and later): no guessing.
      // Its messages are for us if they name us, or name nobody (it hasn't heard from us yet).
      const meant = (st, m) => {
        if (!st.fresh || typeof m.from !== 'number' || m.from < 1 || (m.to && m.to !== sn)) return;
        st.fresh = false; st.next = Math.min(Math.floor(m.from), st.buf.size ? Math.min(...st.buf.keys()) : Infinity);
      };
      const deliver = (m) => {
        learn(m.src, m.sn);
        const st = stream(m.src + '/' + m.sn); meant(st, m);
        if (m.seq < st.next || st.buf.has(m.seq)) return; // a copy from another broker
        st.buf.set(m.seq, m); flush(st); watch(st, m.src, m.sn);
      };
      const control = (m) => {
        if (m.ctl === 'resend' && m.sn === sn && Array.isArray(m.ranges)) { // someone missed some of mine
          const h = hist[m.src]; let gone = 0, n = 0;
          for (const [from, to] of m.ranges.slice(0, 64)) for (let q = +from; q <= +to && n < 5000; q++, n++) { const t = h && h.m.get(q); if (t) pub(m.src, t); else gone = Math.max(gone, q); }
          if (gone) pub(m.src, JSON.stringify({ ctl: 'gone', src: id, sn, upto: gone }));
        } else if (m.ctl === 'tail') { // how far the sender got: notices lost last messages, and even a conversation whose every message was lost
          const key = m.src + '/' + m.sn; let st = streams.get(key);
          if (!st && typeof m.from === 'number' && (!m.to || m.to === sn) && m.last >= m.from) st = stream(key);
          if (st) meant(st, m);
          if (st && !st.fresh && m.last >= st.next) { st.hi = Math.max(st.hi, m.last); watch(st, m.src, m.sn); } }
        else if (m.ctl === 'gone') { const st = streams.get(m.src + '/' + m.sn); if (st && st.next <= m.upto) { // what we already have from before the hole still goes through, in order
          for (const q of [...st.buf.keys()].filter((q) => q <= m.upto).sort((x, y) => x - y)) if (q >= st.next) { st.next = q; flush(st); }
          st.next = Math.max(st.next, m.upto + 1); s.onloss && s.onloss(m.src); flush(st); watch(st, m.src, m.sn); } }
      };
      const done = () => { if (opened) return; opened = true; clearTimeout(graceT); NET.brokerState = conns.map((c) => c.url); resolve(s); };
      const fail = () => { if (!opened && settled === list.length && !conns.length) reject(new Error("couldn't reach the connection servers")); };
      list.forEach(async (url) => {
        try {
          const c = await C.mqtt.connect(url, 'cr-' + rnd(12).toLowerCase(), { timeout: 9000 });
          if (s.closed) { c.close(); return; }
          await c.subscribe(TOPIC(id));
          c.onmessage = (topic, text) => { let m; try { m = JSON.parse(text); } catch (_) { return; } if (!m || s.closed) return; if (m.ctl) { if (m.src && m.sn) control(m); } else if (m.seq) deliver(m); };
          c.onclose = () => { dbg('broker closed', url); if (!s.closed && conns.every((x) => x.closed)) { s.closed = true; s.onclose && s.onclose(); } };
          conns.push(c); dbg('broker ok', url);
          if (!graceT && !opened) graceT = setTimeout(done, 2500); // give the others a moment so both sides share brokers
        } catch (e) { dbg('broker failed', url, e.message); }
        settled++; if (settled === list.length) { if (conns.length) done(); else fail(); }
      });
      setTimeout(() => { if (!opened) { if (conns.length) done(); else { reject(new Error("couldn't reach the connection servers")); s.close(); } } }, 14000);
    });
  }

  NET._signal = signal; // for tests

  // ---------- older meeting point: PeerJS server protocol (kept for tests / self-hosted servers) ----------
  function signalPeerJS(id) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`${SIGNAL()}?key=peerjs&id=${encodeURIComponent(id)}&token=${rnd(10).toLowerCase()}&version=1.5.4`);
      const s = { ws, on: null, send: (type, dst, payload) => { dbg('sig ->', id, type, dst, ws.readyState); if (ws.readyState === 1) ws.send(JSON.stringify({ type, dst, payload })); }, close: () => { clearInterval(s.hb); try { ws.close(); } catch (_) {} } };
      const to = setTimeout(() => { reject(new Error("couldn't reach the connection server")); s.close(); }, 12000);
      ws.onmessage = (e) => {
        let m; try { m = JSON.parse(e.data); } catch (_) { return; }
        if (m.type !== 'HEARTBEAT') dbg('sig <-', id, m.type, m.src || '', m.payload ? Object.keys(m.payload).join(',') : '');
        if (m.type === 'OPEN') { clearTimeout(to); s.hb = setInterval(() => ws.readyState === 1 && ws.send('{"type":"HEARTBEAT"}'), 5000); resolve(s); return; }
        if (m.type === 'ID-TAKEN') { clearTimeout(to); reject(new Error('ID-TAKEN')); return; }
        if (m.type === 'ERROR' || m.type === 'INVALID-KEY') { clearTimeout(to); reject(new Error((m.payload && m.payload.msg) || m.type)); return; }
        s.on && s.on(m);
      };
      ws.onerror = () => { dbg('sig error', id); clearTimeout(to); reject(new Error("couldn't reach the connection server")); };
      ws.onclose = (ev) => { dbg('sig closed', id, ev && ev.code, ev && ev.reason); clearInterval(s.hb); s.closed = true; s.onclose && s.onclose(); };
    });
  }
  const gathered = (pc, ms = 4000) => new Promise((res) => { if (pc.iceGatheringState === 'complete') return res(); const t = setTimeout(res, ms); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } }); });

  // ---------- framed messaging over a data channel (splits big messages, respects back-pressure) ----------
  const CH = 60000;
  function framer(dc, onMsg) {
    let parts = null;
    dc.onmessage = (e) => {
      const d = e.data; if (typeof d !== 'string') return;
      const k = d[0];
      if (k === 'M') onMsg(d.slice(1));
      else if (k === 'S') parts = [];
      else if (k === 'P' && parts) parts.push(d.slice(1));
      else if (k === 'E' && parts) { const full = parts.join(''); parts = null; onMsg(full); }
    };
    let chain = Promise.resolve();
    const drain = () => new Promise((r) => { if (dc.bufferedAmount < 4e6) return r(); dc.bufferedAmountLowThreshold = 1e6; const f = () => { dc.removeEventListener('bufferedamountlow', f); r(); }; dc.addEventListener('bufferedamountlow', f); });
    return (str) => { chain = chain.then(async () => { if (dc.readyState !== 'open') return; if (str.length <= CH) { await drain(); dc.send('M' + str); return; } dc.send('S'); for (let i = 0; i < str.length; i += CH) { await drain(); if (dc.readyState !== 'open') return; dc.send('P' + str.slice(i, i + CH)); } dc.send('E'); }); return chain; };
  }

  // ---------- media streaming (files are read in 512 KB ranges, never fully into memory) ----------
  async function streamFile(dc, header, filePath, onProg) {
    const sctp = dc._pc && dc._pc.sctp; const PIECE = Math.max(16 * 1024, Math.min(192 * 1024, ((sctp && sctp.maxMessageSize) || 65536) - 1024));
    const url = N.mediaUrl(filePath);
    const head = await fetch(url, { headers: { Range: 'bytes=0-0' } }); const total = +((head.headers.get('Content-Range') || '').split('/')[1] || head.headers.get('Content-Length') || 0);
    dc.send(JSON.stringify(Object.assign({}, header, { size: total })));
    for (let off = 0; off < total; off += PIECE) {
      const end = Math.min(total, off + PIECE) - 1; // each read is one data-channel message
      const buf = await (await fetch(url, { headers: { Range: `bytes=${off}-${end}` } })).arrayBuffer();
      while (dc.bufferedAmount > 8e6) await new Promise((r) => setTimeout(r, 15));
      if (dc.readyState !== 'open') throw new Error('connection closed');
      dc.send(buf); onProg && onProg((end + 1) / total);
    }
    dc.send(JSON.stringify({ t: 'end', id: header.id }));
  }
  function receiver(dc, onFile) {
    let cur = null; let q = Promise.resolve();
    dc.binaryType = 'arraybuffer';
    dc.addEventListener('message', (e) => {
      const d = e.data;
      q = q.then(async () => {
        if (typeof d === 'string') {
          const m = JSON.parse(d);
          if (m.t === 'end' && cur) { const c = cur; cur = null; if (c.size && c.got !== c.size) c.bad = true; onFile(c); return; }
          if (m.t === 'file') { if (cur) { const c = cur; cur = null; c.bad = true; onFile(c); } cur = Object.assign({}, m, { got: 0, path: await N.collabRtcCachePath(m.id, m.ext) }); if (!m.size) { const c = cur; cur = null; onFile(c); } return; }
          if (m.t === 'mget' || m.t === 'missing') { NET._onMediaCtl && NET._onMediaCtl(dc, m); return; }
        } else if (cur) { await N.appendBinary(cur.path, d); cur.got += d.byteLength; cur.onProg && cur.onProg(cur.got / (cur.size || 1)); const w = NET._waiters.get(cur.id); if (w && w.prog) w.prog(cur.got / (cur.size || 1)); }
      }).catch((err) => console.warn('media receive', err));
    });
  }
  NET._waiters = new Map();
  const queued = (dc, job) => { const run = (dc._q || Promise.resolve()).then(job); dc._q = run.catch(() => {}); return run; };

  // ================= HOST =================
  const guests = new Map(); // vid -> { pc, ctl, media, send }
  let hostSig = null, hostKey = null, room = null, secret = null;
  NET.startHost = async () => {
    NET.stopHost(); K.netCode = null; K.netError = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      const keep = K.keepCode ? K.keepCode() : true; let saved = null; try { saved = JSON.parse(localStorage.getItem('cutroom.studio') || 'null'); } catch (_) {}
      if (keep && saved && saved.room && saved.secret && attempt === 0) { room = saved.room; secret = saved.secret; } else { room = rnd(6); secret = rnd(10); }
      try { localStorage.setItem('cutroom.studio', JSON.stringify({ room, secret })); } catch (_) {}
      try { hostSig = await signal(hostIdOf(room)); break; } catch (e) { if (e.message !== 'ID-TAKEN' || attempt === 2) throw e; }
    }
    // make sure the service really relays messages on this network (some firewalls/proxies only half-allow it)
    const nonce = rnd(8);
    const echoed = await new Promise((res) => { const t = setTimeout(() => res(false), 6000); hostSig.on = (m) => { if (m.payload && m.payload.ping === nonce) { clearTimeout(t); res(true); } }; hostSig.onclose = () => { clearTimeout(t); res(false); }; hostSig.send('CANDIDATE', hostIdOf(room), { ping: nonce }); });
    if (!echoed) console.warn('collab: relay self-test got no echo — continuing anyway'); dbg('relay self-test echoed:', echoed);
    hostSig.onclose = null;
    hostKey = await keyFor(room, secret); NET.role = 'host';
    K.netCode = fmt(room + secret);
    const tunnels = new Map(); // src -> { ctl, media }
    const attach = (g, ctl, media) => {
      g.ctl = ctl; g.media = media; media._pc = g.pc;
      receiver(media, async (f) => { if (f.t === 'file' && !f.bad) await N.collabRtcMediaSaved(f.id, f.path); });
      const go = async () => {
        if (g.opened) return; g.opened = true;
        const r = await N.collabRtcOpen(g.name, { proto: g.proto, was: g.was });
        if (!r.ok) { if (r.version) { let me = 'The host'; try { me = localStorage.getItem('cutroom.name') || me; } catch (_) {} try { framer(ctl, () => {})(JSON.stringify({ t: 'denied', version: true, hostName: me })); } catch (_) {} } setTimeout(() => { try { g.pc && g.pc.close(); } catch (_) {} }, 800); return; }
        g.vid = r.id; guests.set(g.vid, g); g.send = framer(ctl, (s2) => N.collabRtcIn(g.vid, s2));
        const pre = (early.get(g.vid) || []).concat(g.pendingOut || []); early.delete(g.vid); g.pendingOut = null; pre.forEach((x) => g.send(x));
      };
      ctl.onclose = () => { if (g.vid) { N.collabRtcClose(g.vid); guests.delete(g.vid); } };
      return go;
    };
    hostSig.on = async (m) => {
      if (m.type === 'CANDIDATE' && m.payload && m.payload.tun) {
        const t = tunnels.get(m.src);
        if (m.payload.tun === 'hello') { let h; try { h = await open(hostKey, m.payload.box); } catch (_) { return; }
          if (t) { t.ctl.close(); } const ctl = tunnel(hostSig, m.src, 'ctl', hostKey), media = tunnel(hostSig, m.src, 'media', hostKey);
          const g = { pc: { close: () => { ctl.close(); media.close(); tunnels.delete(m.src); hostSig && hostSig.send('CANDIDATE', m.src, { tun: 'bye' }); } }, name: h.name, proto: h.proto, was: h.was, tunneled: true }; tunnels.set(m.src, { ctl, media, g });
          await attach(g, ctl, media)(); return; }
        if (m.payload.tun === 'bye' && t) { t.ctl.close(); t.media.close(); tunnels.delete(m.src); return; }
        if (t && t[m.payload.tun]) t[m.payload.tun].deliver(m.payload.box);
        return;
      }
      if (m.type !== 'OFFER' || !m.payload || !m.payload.box) return;
      let offer; try { offer = await open(hostKey, m.payload.box); } catch (_) { hostSig.send('ANSWER', m.src, { bad: true }); return; } // wrong secret → tell them, reveal nothing
      if (offer.status) { let me = 'Host'; try { me = localStorage.getItem('cutroom.name') || me; } catch (_) {} hostSig.send('ANSWER', m.src, { st: await seal(hostKey, { host: me, session: C.project.name, peers: K.peers().length + 1, approve: !!(K.approveOn && K.approveOn()) }) }); return; }
      if (offer.probe) return;
      const pc = new RTCPeerConnection({ iceServers: ICE });
      const g = { pc, name: offer.name, proto: offer.proto, was: offer.was };
      const chans = {};
      pc.ondatachannel = (ev) => {
        chans[ev.channel.label] = ev.channel;
        if (chans.ctl && chans.media && !g.wired) { g.wired = true; const go = attach(g, chans.ctl, chans.media); if (chans.ctl.readyState === 'open') go(); else chans.ctl.addEventListener('open', go); }
      };
      pc.onconnectionstatechange = () => { dbg('host pc', pc.connectionState); if (['failed', 'closed'].includes(pc.connectionState) && g.vid) { N.collabRtcClose(g.vid); guests.delete(g.vid); } };
      await pc.setRemoteDescription(offer.sdp); await pc.setLocalDescription(await pc.createAnswer()); await gathered(pc);
      hostSig.send('ANSWER', m.src, { box: await seal(hostKey, { sdp: pc.localDescription }) });
    };
    hostSig.onclose = () => { if (NET.role === 'host' && K.mode === 'host') setTimeout(() => NET.role === 'host' && reconnectHost(), 3000); };
    hostSig.onloss = hostLoss = (src) => { const t = tunnels.get(src); if (t && t.g && t.g.send) t.g.send(JSON.stringify({ t: 'rsplease' })); };
  };
  let hostLoss = null;
  async function reconnectHost() { try { const s = await signal(hostIdOf(room)); const on = hostSig.on; hostSig = s; hostSig.on = on; hostSig.onloss = hostLoss; hostSig.onclose = () => setTimeout(() => NET.role === 'host' && reconnectHost(), 3000); } catch (_) { setTimeout(() => NET.role === 'host' && reconnectHost(), 6000); } }
  // hub → internet guest
  const early = new Map(); // messages for a guest that arrive before we've registered them
  N.onCollab('rtcOut', (vid, s) => { const g = guests.get(vid); if (!g) { if (!early.has(vid)) early.set(vid, []); early.get(vid).push(s); return; } if (g.send) g.send(s); else (g.pendingOut = g.pendingOut || []).push(s); });
  N.onCollab('rtcKill', (vid) => { const g = guests.get(vid); if (g) { setTimeout(() => { try { g.pc.close(); } catch (_) {} }, 400); guests.delete(vid); } });
  // a guest asks for a media file
  NET._onMediaCtl = async (dc, m) => {
    if (m.t !== 'mget') return;
    const p = (await N.collabRtcMediaPath(m.id)) || (C.project.media[m.id] && C.mediaPath(C.project.media[m.id]));
    if (!p || !(await N.exists(p))) { dc.send(JSON.stringify({ t: 'missing', id: m.id })); return; }
    try { await queued(dc, () => streamFile(dc, { t: 'file', id: m.id, ext: m.ext || C.extOf(p) }, p)); } catch (e) { console.warn('send media', e); try { dc.send(JSON.stringify({ t: 'missing', id: m.id })); } catch (_) {} }
  };
  NET.stopHost = () => { if (hostSig) { hostSig.onclose = null; hostSig.close(); } hostSig = null; for (const g of guests.values()) { try { g.pc.close(); } catch (_) {} } guests.clear(); if (NET.role === 'host') NET.role = null; K.netCode = null; };

  // ================= GUEST =================
  let gs = null; // { pc, ctl, media, send }
  NET.isGuest = () => NET.role === 'guest' && !!gs;
  NET.send = (m) => { if (gs && gs.send) gs.send(JSON.stringify(m)); };
  NET.join = async (code, name, o = {}) => {
    const c = clean(code); const rm = c.slice(0, 6), sec = c.slice(6);
    if (!o.rejoin) NET._left = false;
    const hello = { name, proto: PROTO, was: o.was || undefined };
    const key = await keyFor(rm, sec);
    let sig;
    try { sig = await signal('cutroom-g-' + rnd(10).toLowerCase()); } catch (e) { if (!o.rejoin) C.toast('Could not connect to the internet session: ' + e.message, 'err', 6000); return false; }
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const ctl = pc.createDataChannel('ctl', { ordered: true }), media = pc.createDataChannel('media', { ordered: true }); media._pc = pc;
    const g = { pc, ctl, media };
    const welcome = new Promise((res, rej) => {
      let to = setTimeout(() => rej(new Error("the host didn't answer — check the code, and that they still have the session open")), 30000);
      g.onFirst = (m) => { if (m.t === 'welcome') { clearTimeout(to); if (m.proto !== PROTO) { const e = new Error(VERSION_MSG(m.hostName)); e.version = true; rej(e); } else res(m); } };
      g.waitHost = (m) => { clearTimeout(to); to = setTimeout(() => rej(new Error(`${m.hostName || 'The host'} didn't let you in in time`)), 125000); NET.onWaiting && NET.onWaiting(m.hostName || 'The host'); };
      g.fail = (e) => { clearTimeout(to); rej(e); };
    });
    ctl.onopen = () => { g.send = framer(ctl, (s) => { let m; try { m = JSON.parse(s); } catch (_) { return; } if (g.onFirst && m.t === 'waiting') { g.waitHost(m); return; } if (g.onFirst && m.t === 'denied') { const e = deniedErr(m); e.version = !!m.version; g.fail(e); return; } if (g.onFirst && m.t === 'welcome') { const f = g.onFirst; g.onFirst = null; f(m); return; } K.dispatch(m); }); };
    ctl.onclose = () => { if (gs === g) { gs = null; NET.role = null; dropWaiters(); if (K.mode === 'guest') lostHost(c, name); } };
    pc.onconnectionstatechange = () => { dbg('guest pc', pc.connectionState); if (pc.connectionState === 'failed') { g.fail && g.fail(new Error("couldn't connect directly — one of the networks is blocking it")); if (gs === g) ctl.onclose(); } };
    receiver(media, (f) => { const w = NET._waiters.get(f.id); if (w) { NET._waiters.delete(f.id); w.res(f.bad ? null : f.path); } });
    media.addEventListener('message', (e) => { if (typeof e.data === 'string') { const m = JSON.parse(e.data); if (m.t === 'missing') { const w = NET._waiters.get(m.id); if (w) { NET._waiters.delete(m.id); w.res(null); } } } });
    sig.on = async (m) => { if (m.type === 'ANSWER' && m.payload && m.payload.bad) { g.fail && g.fail(new Error("that code isn't right — check it and try again")); return; } if (m.type === 'ANSWER' && m.payload && m.payload.box) { try { const a = await open(key, m.payload.box); await pc.setRemoteDescription(a.sdp); } catch (_) { g.fail && g.fail(new Error('wrong code')); } } else if (m.type === 'EXPIRE') g.fail && g.fail(new Error('no session with that code — check the code')); };
    // plan B: if a direct link isn't up in time, run everything through the (encrypted) signalling server
    const useTunnel = async () => {
      if (g.tunneled || g.direct) return; g.tunneled = true; dbg('guest: using the tunnel'); try { pc.close(); } catch (_) {}
      const tctl = tunnel(sig, hostIdOf(rm), 'ctl', key), tmedia = tunnel(sig, hostIdOf(rm), 'media', key);
      g.ctl = tctl; g.media = tmedia; g.pc = { close: () => { sig.send('CANDIDATE', hostIdOf(rm), { tun: 'bye' }); tctl.close(); tmedia.close(); setTimeout(() => sig.close(), 300); } };
      const prevOn = sig.on; sig.on = (m) => { if (m.type === 'CANDIDATE' && m.payload && m.payload.tun) { if (m.payload.tun === 'bye') { tctl.close(); return; } const ch = m.payload.tun === 'ctl' ? tctl : m.payload.tun === 'media' ? tmedia : null; if (ch) ch.deliver(m.payload.box); return; } prevOn && prevOn(m); };
      sig.onclose = () => tctl.close();
      sig.onloss = () => { if (gs !== g) return; dropWaiters(); K.dispatch({ t: 'rsplease' }); };
      receiver(tmedia, (f) => { const w = NET._waiters.get(f.id); if (w) { NET._waiters.delete(f.id); w.res(f.bad ? null : f.path); } });
      tmedia.addEventListener('message', (e) => { if (typeof e.data === 'string') { const m = JSON.parse(e.data); if (m.t === 'missing') { const w = NET._waiters.get(m.id); if (w) { NET._waiters.delete(m.id); w.res(null); } } } });
      tctl.onclose = () => { if (gs === g) { gs = null; NET.role = null; dropWaiters(); if (K.mode === 'guest') lostHost(c, name); } };
      g.send = framer(tctl, (s2) => { let m; try { m = JSON.parse(s2); } catch (_) { return; } if (g.onFirst && m.t === 'waiting') { g.waitHost(m); return; } if (g.onFirst && m.t === 'denied') { const e = deniedErr(m); e.version = !!m.version; g.fail(e); return; } if (g.onFirst && m.t === 'welcome') { const f = g.onFirst; g.onFirst = null; f(m); return; } K.dispatch(m); });
      sig.send('CANDIDATE', hostIdOf(rm), { tun: 'hello', box: await seal(key, hello) });
    };
    ctl.addEventListener('open', () => { g.direct = true; });
    const origFail = g.fail; g.fail = (e) => { if (/connect directly/.test(e.message)) useTunnel(); else origFail(e); };
    try {
      if (opt('cutroom.forceTunnel')) { sig.send('OFFER', hostIdOf(rm), { box: await seal(key, Object.assign({ probe: true }, hello)) }); }
      else { await pc.setLocalDescription(await pc.createOffer()); await gathered(pc);
        sig.send('OFFER', hostIdOf(rm), { box: await seal(key, Object.assign({ sdp: pc.localDescription }, hello)) }); }
      g.answered = new Promise((r) => { g._ans = r; });
      const t2 = setTimeout(() => useTunnel(), opt('cutroom.forceTunnel') ? 1500 : 10000);
      const w = await welcome; clearTimeout(t2);
      if (!g.tunneled) sig.close();
      gs = g; NET.role = 'guest'; NET.via = g.tunneled ? 'relay' : 'direct'; dbg('joined via', NET.via);
      if (K.saveStudio) K.saveStudio({ code: fmt(c), host: w.hostName, session: w.sessionName || '', last: Date.now() });
      NET._me = w.you;
      if (o.rejoin) { K.dispatch({ t: 'rewelcome', welcome: w }); return true; }
      return K.afterWelcome(w, { hostName: w.hostName, address: 'internet', port: 0, net: true });
    } catch (e) {
      sig.close(); try { pc.close(); } catch (_) {}
      if (o.rejoin) return e.version ? 'version' : false;
      C.toast('Could not join: ' + e.message, 'err', e.version ? 9000 : 6000); return false;
    }
  };
  // files that were on their way when the link dropped: give up on them (they're fetched again after reconnecting)
  function dropWaiters() { for (const w of NET._waiters.values()) { try { w.res(null); } catch (_) {} } NET._waiters.clear(); }
  // the link dropped without the host ending the session (Wi-Fi blip, laptop sleep): keep trying to get back in
  NET.rejoining = () => !!NET._rejoining;
  async function lostHost(code, name) {
    if (NET._rejoining) return; NET._rejoining = true;
    K.dispatch({ t: 'reconnecting' });
    const until = Date.now() + 90000; let n = 0, why = 'lost';
    while (Date.now() < until && K.mode === 'guest' && !NET._left) {
      await new Promise((r) => setTimeout(r, [1500, 3000, 5000, 8000][Math.min(n++, 3)]));
      if (K.mode !== 'guest' || NET._left) break;
      const r = await NET.join(code, name, { rejoin: true, was: NET._me }).catch(() => false);
      if (r === true) { NET._rejoining = false; return; }
      if (r === 'version') { why = 'lost'; break; }
    }
    NET._rejoining = false;
    if (K.mode === 'guest' && !NET._left) K.dispatch({ t: 'end', reason: why });
  }
  NET.status = async (codes, wait = 4000) => {
    const list = codes.map(clean).filter((c) => c.length === 16); if (!list.length) return {};
    let sig; try { sig = await signal('cutroom-p-' + rnd(10).toLowerCase()); } catch (_) { return null; }
    const res = {}, pending = new Map();
    sig.on = async (m) => { if (m.type === 'ANSWER' && m.payload && m.payload.st) { const w = pending.get(m.src); if (!w) return; try { res[w.code] = await open(w.key, m.payload.st); } catch (_) {} } };
    for (const c of list) { const rm = c.slice(0, 6), key = await keyFor(rm, c.slice(6)); pending.set(hostIdOf(rm), { code: fmt(c), key }); sig.send('OFFER', hostIdOf(rm), { box: await seal(key, { status: true }) }); }
    await new Promise((r) => setTimeout(r, wait)); sig.close();
    return res; // code -> { host, session, peers } for studios that are online
  };
  NET.fmt = (c) => fmt(clean(c));
  NET.fetchMedia = (m, onProgress) => new Promise((res) => {
    if (!gs) return res(null);
    NET._waiters.set(m.id, { res, prog: onProgress });
    gs.media.send(JSON.stringify({ t: 'mget', id: m.id, ext: m.ext || C.extOf(m.path || '') }));
  });
  NET.upload = async (id, filePath, ext) => {
    if (!gs) return false;
    try { await queued(gs.media, () => streamFile(gs.media, { t: 'file', id, ext }, filePath)); return true; } catch (e) { console.warn(e); return false; }
  };
  NET.leave = () => { NET._left = true; NET.stopHost(); if (gs) { const g = gs; gs = null; NET.role = null; try { g.pc.close(); } catch (_) {} } };
})(window.C);
