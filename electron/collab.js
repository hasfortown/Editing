// Cutroom — LAN collaboration (main process)
// Host runs an HTTP + WebSocket hub; guests discover it over UDP broadcast and connect with a PIN.
const http = require('http');
const dgram = require('dgram');
const os = require('os');
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer, WebSocket } = require('ws');

const DISCOVERY_PORT = 47810;
const BASE_PORT = 47811;
const COLORS = ['#ff6b9a', '#ffb547', '#7c8cff', '#3ee08f', '#ff7a45', '#c77dff', '#4dd4ff', '#f5e04b'];

// Virtual / VPN adapters (Hyper-V, WSL, VirtualBox, VMware, Docker, VPNs…) are rarely what a friend can reach.
const VIRTUAL = /vEthernet|Hyper-V|WSL|VirtualBox|VMware|vmnet|vboxnet|Docker|veth|^br-|virbr|Loopback|Npcap|TAP|TUN|Tailscale|ZeroTier|Hamachi|Radmin|WireGuard|OpenVPN|NordLynx|Bluetooth|Teredo|isatap|utun|awdl|llw|Default Switch/i;
let primaryIP = null; // the address this computer uses to reach the router (found by a UDP "connect", no packet is sent)
function refreshPrimary() {
  return new Promise((res) => {
    try {
      const s = dgram.createSocket('udp4'); const done = (v) => { try { s.close(); } catch (_) {} res(v); };
      s.on('error', () => done(null));
      s.connect(53, '8.8.8.8', () => { try { primaryIP = s.address().address; } catch (_) {} done(primaryIP); });
      setTimeout(() => done(null), 1500);
    } catch (_) { res(null); }
  });
}
refreshPrimary();
const kindOf = (name) => (/wi-?fi|wlan|wireless|^wl/i.test(name) ? 'Wi-Fi' : /ethernet|^eth|^en|lan/i.test(name) ? 'Ethernet' : 'Network');
function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family !== 'IPv4' && a.family !== 4) continue; if (a.internal || /^169\.254\./.test(a.address)) continue;
      out.push({ name, address: a.address, netmask: a.netmask, kind: kindOf(name), virtual: VIRTUAL.test(name), primary: a.address === primaryIP });
    }
  }
  const score = (a) => (a.primary ? 100 : 0) + (a.virtual ? -50 : 0) + (/^(192\.168|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address) ? 10 : 0) + (a.kind === 'Wi-Fi' || a.kind === 'Ethernet' ? 5 : 0);
  out.sort((a, b) => score(b) - score(a));
  return out;
}
// every computer in my local network(s) — used to find sessions even when broadcast discovery is blocked
function subnetHosts() {
  const hosts = new Set();
  for (const a of lanAddresses()) {
    if (a.virtual) continue;
    const ip = a.address.split('.').map(Number), mask = (a.netmask || '255.255.255.0').split('.').map(Number);
    const bits = mask.reduce((n, m) => n + (m.toString(2).match(/1/g) || []).length, 0);
    const prefix = Math.max(bits, 22); // scan at most a /22 (1022 addresses)
    const ipN = ((ip[0] << 24) >>> 0) + (ip[1] << 16) + (ip[2] << 8) + ip[3];
    const size = 2 ** (32 - prefix), base = (ipN & (~(size - 1) >>> 0)) >>> 0;
    for (let i = 1; i < size - 1; i++) { const n = base + i; if (n === ipN) continue; hosts.add([n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255].join('.')); }
  }
  return [...hosts];
}
const isPrivate = (a) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.|169\.254\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(a);
const sameSubnet = (addr) => lanAddresses().some((a) => { const m = (a.netmask || '255.255.255.0').split('.').map(Number), x = a.address.split('.').map(Number), y = String(addr).split('.').map(Number); return y.length === 4 && m.every((mm, i) => (x[i] & mm) === (y[i] & mm)); });
// TCP knock: tells "nobody there / blocked" (timeout) apart from "computer there, nothing listening" (refused)
function tcpProbe(address, port, timeout = 3000) {
  return new Promise((res) => {
    const net = require('net'); const t0 = Date.now(); let done = false;
    const s = net.connect({ host: address, port });
    const fin = (r) => { if (done) return; done = true; try { s.destroy(); } catch (_) {} res(Object.assign(r, { ms: Date.now() - t0 })); };
    s.setTimeout(timeout, () => fin({ result: 'timeout' }));
    s.on('connect', () => fin({ result: 'open' }));
    s.on('error', (e) => fin({ result: e.code === 'ECONNREFUSED' ? 'refused' : /EHOSTUNREACH|ENETUNREACH|EADDRNOTAVAIL/.test(e.code) ? 'unreachable' : 'error', code: e.code }));
  });
}

// bump when the live-edit messages change shape: peers on different versions can't edit together
const PROTO = 2;

function create({ send, userDir, version = '' }) {
  let hub = null;      // when hosting
  let client = null;   // when joined as guest
  let discovery = null;
  const sessions = new Map();

  // ---------------- HOST ----------------
  async function host({ name, sessionName, open = true, approve = false }) {
    await leave(); await refreshPrimary();
    const sessionId = crypto.randomBytes(6).toString('hex');
    const pin = String(crypto.randomInt(100000, 999999));
    const cacheDir = path.join(userDir, 'collab', sessionId);
    await fsp.mkdir(cacheDir, { recursive: true });
    const h = {
      sessionId, pin, name, sessionName, cacheDir, open: open !== false, approve: !!approve, approvals: new Map(),
      clients: new Map(), // id -> {ws, name, color, ready, queue}
      media: new Map(),   // mediaId -> local path
      pendingState: new Map(),
      colorIdx: 1,
      server: null, wss: null, beacon: null, port: 0,
    };
    const server = http.createServer((req, res) => handleHttp(h, req, res));
    const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 * 1024 });
    server.on('upgrade', (req, socket, head) => {
      const u = new URL(req.url, 'http://x');
      // with "open" on, anyone on the network who can reach this computer joins without a code
      const pinOk = u.searchParams.get('pin') === h.pin;
      if (u.pathname !== '/ws' || (!pinOk && !h.open)) { socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); socket.destroy(); return; }
      if (+u.searchParams.get('proto') !== PROTO) { socket.write('HTTP/1.1 426 Upgrade Required\r\n\r\n'); socket.destroy(); return; }
      // a friend reconnecting after a drop: drop the ghost of their old connection first (no "Alex 2")
      const was = u.searchParams.get('was'); const ghost = was && h.clients.get(was);
      if (ghost && pinOk) { ghost.silent = true; h.clients.delete(was); try { ghost.ws.terminate(); } catch (_) {} const m = { t: 'left', id: was, name: ghost.name, quiet: true }; broadcast(h, m); send('collab:message', m); }
      wss.handleUpgrade(req, socket, head, (ws) => onGuest(h, ws, u.searchParams.get('name') || 'Guest', pinOk));
    });
    let port = BASE_PORT;
    for (; port < BASE_PORT + 20; port++) {
      const ok = await new Promise((res) => { server.once('error', () => res(false)); server.listen(port, '0.0.0.0', () => res(true)); });
      if (ok) break;
    }
    if (!server.listening) throw new Error('Could not open a network port for the session');
    h.server = server; h.wss = wss; h.port = port;
    // UDP beacon
    try {
      const b = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      b.bind(() => { try { b.setBroadcast(true); } catch (_) {} });
      const msg = () => Buffer.from(JSON.stringify({ app: 'cutroom', v: 1, id: sessionId, port, host: name, session: sessionName, computer: os.hostname(), peers: h.clients.size, open: h.open, version }));
      const tick = () => {
        const m = msg();
        try { b.send(m, DISCOVERY_PORT, '255.255.255.255'); } catch (_) {}
        for (const a of lanAddresses()) { // directed broadcast per interface (more reliable on Windows)
          const parts = a.address.split('.'); parts[3] = '255';
          try { b.send(m, DISCOVERY_PORT, parts.join('.')); } catch (_) {}
        }
      };
      let n = 0; tick(); h.beaconTimer = setInterval(() => { tick(); if (++n % 20 === 0) refreshPrimary(); }, 1500); h.beacon = b;
    } catch (_) {}
    hub = h;
    return { ok: true, port, pin, sessionId, open: h.open, addresses: lanAddresses() };
  }
  function setOpen(v) { if (hub) hub.open = !!v; return !!(hub && hub.open); }
  function setApprove(v) { if (hub) hub.approve = !!v; return !!(hub && hub.approve); }
  function approve(id, ok) { const f = hub && hub.approvals.get(id); if (f) f(!!ok); return !!f; }
  function kick(id) {
    const c = hub && hub.clients.get(id); if (!c) return false;
    try { c.ws.send(JSON.stringify({ t: 'end', reason: 'kicked' })); } catch (_) {}
    setTimeout(() => { try { c.ws.close(); } catch (_) {} }, 250);
    setTimeout(() => { if (hub && hub.clients.get(id) === c) { try { c.ws.terminate(); } catch (_) {} } }, 2500); // they didn't hang up: cut them off
    return true;
  }

  function broadcast(h, msg, exceptId = null) {
    const s = JSON.stringify(msg);
    for (const [id, c] of h.clients) {
      if (id === exceptId || c.pending) continue; // people waiting to be let in see nothing yet
      if (!c.ready) { c.queue.push(s); continue; }
      if (c.ws.readyState === WebSocket.OPEN) c.ws.send(s);
    }
  }
  // message from any participant (host renderer uses id 'host')
  function hubIncoming(h, fromId, msg) {
    if (msg.t === 'op') {
      const out = { t: 'op', from: fromId, seq: msg.seq, diff: msg.diff };
      broadcast(h, out);               // to guests (including sender for ordering)
      send('collab:message', out);     // to host renderer
    } else if (msg.t === 'presence') {
      const c = fromId === 'host' ? { name: h.name, color: COLORS[0] } : h.clients.get(fromId);
      const out = { t: 'presence', from: fromId, name: c ? c.name : 'Guest', color: c ? c.color : '#fff', playhead: msg.playhead, selection: msg.selection, mode: msg.mode };
      broadcast(h, out, fromId);
      if (fromId !== 'host') send('collab:message', out);
    } else if (['pl', 'pd', 'preq', 'pc'].includes(msg.t)) {
      // photo-editor collaboration. Layer + structure updates are echoed to everyone (sender included) so all
      // copies apply them in the same hub order and converge; cursors / requests go to everyone else.
      const c = fromId === 'host' ? { name: h.name, color: COLORS[0] } : h.clients.get(fromId);
      const out = Object.assign({}, msg, { from: fromId, name: c ? c.name : 'Guest', color: c ? c.color : '#fff' });
      const echo = msg.t === 'pl' || msg.t === 'pd';
      broadcast(h, out, echo ? null : fromId);
      if (echo || fromId !== 'host') send('collab:message', out);
    } else if (msg.t === 'chat') {
      const c = fromId === 'host' ? { name: h.name, color: COLORS[0] } : h.clients.get(fromId);
      const out = { t: 'chat', from: fromId, name: c ? c.name : 'Guest', color: c ? c.color : '#fff', text: String(msg.text || '').slice(0, 500), at: Date.now() };
      broadcast(h, out, fromId);
      if (fromId !== 'host') send('collab:message', out);
    } else if (msg.t === 'rss' && msg.to && msg.to !== 'host') {
      // a full re-sync is big: only the guest who asked gets it
      const c = h.clients.get(msg.to); const out = Object.assign({}, msg, { from: fromId });
      if (c && c.ready && c.ws.readyState === WebSocket.OPEN) c.ws.send(JSON.stringify(out));
    } else if (['cur', 'react', 'hash', 'rsq', 'rss', 'ping', 'pong'].includes(msg.t)) {
      // live cursors, emoji reactions, consistency checks and re-sync — relayed with the sender's name & colour
      const c = fromId === 'host' ? { name: h.name, color: COLORS[0] } : h.clients.get(fromId);
      const out = Object.assign({}, msg, { from: fromId, name: c ? c.name : 'Guest', color: c ? c.color : '#fff' });
      broadcast(h, out, fromId);
      if (fromId !== 'host') send('collab:message', out);
    }
  }

  function onGuest(h, ws, name, trusted = false) {
    const id = crypto.randomBytes(4).toString('hex');
    const color = COLORS[h.colorIdx++ % COLORS.length];
    let nm = String(name || 'Guest').slice(0, 40).trim() || 'Guest';
    const taken = new Set([String(h.name).toLowerCase(), ...[...h.clients.values()].map((x) => x.name.toLowerCase())]);
    if (taken.has(nm.toLowerCase())) { let i = 2; while (taken.has(`${nm} ${i}`.toLowerCase())) i++; nm = `${nm} ${i}`; }
    const c = { ws, name: nm, color, ready: false, queue: [], pending: !!h.approve && !trusted }; // reconnecting friends (they hold the session token) skip the lobby
    h.clients.set(id, c);
    const admit = () => {
      c.pending = false; c.queue = []; (h.known || (h.known = new Set())).add(id);
      // ask the host renderer for the current state
      const reqId = crypto.randomBytes(4).toString('hex');
      h.pendingState.set(reqId, (state) => {
        const peers = [{ id: 'host', name: h.name, color: COLORS[0] }, ...[...h.clients].filter(([k, v]) => k !== id && !v.pending).map(([k, v]) => ({ id: k, name: v.name, color: v.color }))];
        ws.send(JSON.stringify({ t: 'welcome', you: id, yourName: c.name, color, sessionId: h.sessionId, state, peers, hostName: h.name, token: h.pin, version, proto: PROTO, open: h.open, sessionName: h.sessionName }));
        c.ready = true;
        for (const q of c.queue) ws.send(q);
        c.queue = [];
      });
      send('collab:stateRequest', reqId);
      const joinMsg = { t: 'join', id, name: c.name, color };
      broadcast(h, joinMsg, id);
      send('collab:message', joinMsg);
    };
    if (c.pending) {
      // "Ask me before someone joins": the guest waits in the lobby until the host lets them in
      setImmediate(() => { try { if (h.clients.has(id)) ws.send(JSON.stringify({ t: 'waiting', hostName: h.name })); } catch (_) {} }); // next tick: internet guests' bridge id is assigned after onGuest returns
      const decide = (ok) => {
        if (!h.approvals.has(id)) return; h.approvals.delete(id); clearTimeout(c.lobbyT);
        if (!h.clients.has(id)) return;
        if (ok) admit(); else { try { ws.send(JSON.stringify({ t: 'denied', hostName: h.name })); } catch (_) {} setTimeout(() => { try { ws.close(); } catch (_) {} }, 250); }
      };
      h.approvals.set(id, decide);
      c.lobbyT = setTimeout(() => decide(false), 120000);
      send('collab:approveReq', id, nm);
    } else admit();
    ws.on('message', (data) => { c.missed = 0; if (c.pending) return; let m; try { m = JSON.parse(data.toString()); } catch (_) { return; } hubIncoming(h, id, m); });
    // heartbeat: a guest whose Wi-Fi died without saying goodbye is removed after ~15 s (no ghosts in the people list)
    if (typeof ws.ping === 'function') { c.missed = 0; ws.on('pong', () => { c.missed = 0; }); c.ka = setInterval(() => { if (++c.missed > 3) { try { ws.terminate(); } catch (_) {} return; } try { ws.ping(); } catch (_) {} }, 5000); }
    ws.on('close', () => {
      clearInterval(c.ka);
      if (c.silent) return;
      if (h.clients.get(id) !== c) return;
      h.clients.delete(id);
      if (c.pending) { h.approvals.delete(id); clearTimeout(c.lobbyT); send('collab:approveGone', id); return; }
      const m = { t: 'left', id, name: c.name };
      broadcast(h, m); send('collab:message', m);
    });
    ws.on('error', () => {});
    return id;
  }

  async function handleHttp(h, req, res) {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/info') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({ app: 'cutroom', session: h.sessionName, host: h.name, computer: os.hostname(), peers: h.clients.size + 1, open: h.open, version, port: h.port }));
    }
    if (u.searchParams.get('pin') !== h.pin) { res.writeHead(401); return res.end(); }
    const m = /^\/media\/([\w-]+)$/.exec(u.pathname);
    if (!m) { res.writeHead(404); return res.end(); }
    const id = m[1];
    if (req.method === 'GET') {
      const p = h.media.get(id);
      if (!p) { res.writeHead(404); return res.end(); }
      try {
        const st = await fsp.stat(p);
        const rg = /^bytes=(\d+)-$/.exec(req.headers.range || '');
        const from = rg ? Math.min(+rg[1], st.size) : 0;
        if (from > 0) res.writeHead(206, { 'Content-Length': st.size - from, 'Content-Range': `bytes ${from}-${st.size - 1}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Type': 'application/octet-stream' });
        else res.writeHead(200, { 'Content-Length': st.size, 'Accept-Ranges': 'bytes', 'Content-Type': 'application/octet-stream' });
        const rs = fs.createReadStream(p, { start: from }); rs.on('error', () => res.destroy()); rs.pipe(res);
      } catch (_) { res.writeHead(410); res.end(); } // we know this clip but the file is gone on the host
    } else if (req.method === 'PUT' || req.method === 'POST') {
      const ext = (u.searchParams.get('ext') || 'bin').replace(/[^\w]/g, '').slice(0, 8);
      const dest = path.join(h.cacheDir, `${id}.${ext}`);
      const tmp = dest + '.part';
      const out = fs.createWriteStream(tmp);
      const want = parseInt(req.headers['content-length'] || '0', 10); let got = 0;
      req.on('data', (d) => { got += d.length; });
      req.on('aborted', () => { out.destroy(); fsp.rm(tmp, { force: true }).catch(() => {}); });
      req.pipe(out);
      out.on('finish', async () => {
        if (want && got !== want) { fsp.rm(tmp, { force: true }).catch(() => {}); res.writeHead(400); return res.end('incomplete'); }
        await fsp.rename(tmp, dest).catch(() => {});
        h.media.set(id, dest);
        res.writeHead(200); res.end('ok');
        send('collab:mediaArrived', id, dest);
        broadcast(h, { t: 'media', id });
      });
      out.on('error', () => { res.writeHead(500); res.end(); });
    } else { res.writeHead(405); res.end(); }
  }

  // ---------------- GUEST ----------------
  const hostPart = (a) => (String(a).includes(':') && !String(a).startsWith('[') ? `[${a}]` : a);
  // ask a computer whether it's running a Cutroom session (and how fast it answers)
  function httpInfo(address, port, timeout = 1500) {
    return new Promise((resolve) => {
      const t0 = Date.now(); let s = '';
      const req = http.get({ host: String(address).replace(/^\[|\]$/g, ''), port, path: '/info', timeout }, (res) => {
        if (res.statusCode !== 200) { res.resume(); return resolve(null); }
        res.on('data', (d) => { s += d; if (s.length > 20000) req.destroy(); });
        res.on('end', () => { try { const j = JSON.parse(s); resolve(j && j.app === 'cutroom' ? Object.assign(j, { address, port: j.port || port, ms: Date.now() - t0 }) : null); } catch (_) { resolve(null); } });
      });
      req.on('timeout', () => { req.destroy(); resolve(null); });
      req.on('error', () => resolve(null));
    });
  }
  async function findServer(address, port) {
    // a busy computer can be slow to answer: ask twice before giving up
    if (port) return (await httpInfo(address, port, 5000)) || httpInfo(address, port, 8000);
    const first = (await httpInfo(address, BASE_PORT, 5000)) || (await httpInfo(address, BASE_PORT, 8000)); if (first) return first;
    const rest = await Promise.all(Array.from({ length: 19 }, (_, i) => httpInfo(address, BASE_PORT + 1 + i, 2000)));
    return rest.find(Boolean) || null;
  }
  // look for sessions on every computer in my network (works even when broadcasts are blocked)
  let scanning = null;
  function scan() {
    if (scanning) return scanning;
    scanning = (async () => {
      const list = subnetHosts(), found = []; let i = 0;
      const worker = async () => { while (i < list.length) { const a = list[i++]; const r = await httpInfo(a, BASE_PORT, 900); if (r && !(hub && r.port === hub.port && lanAddresses().some((x) => x.address === a))) found.push(r); } };
      await Promise.all(Array.from({ length: 96 }, worker));
      return found;
    })().finally(() => setTimeout(() => { scanning = null; }, 0));
    return scanning;
  }
  // why can't I reach that address?
  async function diagnose(address, port) {
    const a = String(address).trim(); const p = +port || BASE_PORT;
    const ipv4 = /^(\d{1,3}\.){3}\d{1,3}$/.test(a);
    const mine = lanAddresses();
    const out = { address: a, port: p, ipv4, mine: mine.map((x) => ({ address: x.address, name: x.name, kind: x.kind, virtual: x.virtual })), isPublic: ipv4 && !isPrivate(a), sameSubnet: ipv4 ? sameSubnet(a) : null, isSelf: mine.some((x) => x.address === a) || /^127\./.test(a) || /^localhost$/i.test(a) };
    out.probe = await tcpProbe(a, p, 3500);
    if (out.probe.result === 'open') { const info = await httpInfo(a, p, 4000); out.cutroom = !!info; out.info = info; }
    return out;
  }

  function connectWs({ address, port, pin, name, was }) {
    return new Promise((resolve) => {
      const url = `ws://${hostPart(address)}:${port}/ws?pin=${encodeURIComponent(pin || '')}&name=${encodeURIComponent(name)}&proto=${PROTO}${was ? '&was=' + encodeURIComponent(was) : ''}`;
      let ws; try { ws = new WebSocket(url, { handshakeTimeout: 15000, maxPayload: 256 * 1024 * 1024 }); } catch (e) { return resolve({ ok: false, error: 'Bad address: ' + e.message }); }
      let settled = false, sink = null; const early = [];
      let to = setTimeout(() => fail({ ok: false, error: 'The host did not answer in time' }), 45000);
      const fail = (r) => { if (settled) return; settled = true; clearTimeout(to); try { ws.terminate(); } catch (_) {} resolve(r); };
      ws.on('unexpected-response', (_q, res) => fail(res.statusCode === 401 ? { ok: false, needPin: true, error: 'This session needs a join code' } : res.statusCode === 426 ? { ok: false, version: true, error: 'The host is using a different version of Cutroom. Both of you need the same version — update Cutroom on both computers.' } : { ok: false, error: 'The host refused the connection (' + res.statusCode + ')' }));
      ws.on('error', (e) => fail({ ok: false, error: 'Could not reach the host (' + (e.code || e.message) + ')' }));
      ws.on('close', () => fail({ ok: false, error: 'The host closed the connection' }));
      ws.on('message', (data) => {
        let m; try { m = JSON.parse(data.toString()); } catch (_) { return; }
        if (!settled) {
          if (m.t === 'waiting') { clearTimeout(to); to = setTimeout(() => fail({ ok: false, error: 'The host didn’t answer in time' }), 125000); send('collab:joinWaiting', m.hostName || 'The host'); return; }
          if (m.t === 'denied') { fail({ ok: false, denied: true, error: `${m.hostName || 'The host'} didn’t let you in this time` }); return; }
          if (m.t === 'welcome' && m.proto !== PROTO) { fail({ ok: false, version: true, error: `${m.hostName || 'The host'} is using a different version of Cutroom (${m.version || 'older'}). Both of you need the same version — update Cutroom on both computers.` }); return; }
          if (m.t === 'welcome') { settled = true; clearTimeout(to); ws.setSink = (f) => { sink = f; early.splice(0).forEach(f); }; resolve({ ok: true, ws, welcome: m }); } return;
        }
        if (sink) sink(m); else early.push(m);
      });
    });
  }
  function attach(cl) {
    const ws = cl.ws; ws.removeAllListeners('close'); ws.removeAllListeners('error'); ws.on('error', () => {});
    ws.setSink((m) => { if (m.t === 'end') cl.ended = true; send('collab:message', m); });
    // heartbeat: notice a dead Wi-Fi link within a few seconds instead of minutes
    // any traffic from the host counts as alive; only ~16 s of total silence means the link is dead
    cl.missed = 0; const alive = () => { cl.missed = 0; }; ws.on('pong', alive); ws.on('message', alive);
    clearInterval(cl.ka); cl.ka = setInterval(() => { if (++cl.missed > 4) { try { ws.terminate(); } catch (_) {} return; } try { ws.ping(); } catch (_) {} }, 4000);
    ws.on('close', () => {
      clearInterval(cl.ka); if (client !== cl || cl.ws !== ws) return;
      if (cl.leaving) return;
      if (cl.ended) { client = null; return; }
      reconnect(cl);
    });
  }
  async function reconnect(cl) {
    send('collab:message', { t: 'reconnecting' });
    const until = Date.now() + 90000;
    while (Date.now() < until && client === cl && !cl.leaving) {
      await new Promise((s) => setTimeout(s, 1500));
      if (client !== cl || cl.leaving) return;
      const info = await httpInfo(cl.address, cl.port, 5000); if (!info) continue;
      const r = await connectWs({ address: cl.address, port: cl.port, pin: cl.pin, name: cl.name, was: cl.id });
      if (client !== cl || cl.leaving) { if (r.ok) try { r.ws.close(); } catch (_) {} return; }
      if (r.ok) { cl.id = r.welcome.you; cl.ws = r.ws; cl.ended = false; cl.pin = r.welcome.token || cl.pin; attach(cl); send('collab:message', { t: 'rewelcome', welcome: r.welcome }); return; }
      if (r.needPin || r.version) break;
    }
    if (client === cl && !cl.leaving) { client = null; send('collab:message', { t: 'end', reason: 'lost' }); }
  }
  async function join({ address, port, pin, name }) {
    await leave();
    address = String(address || '').trim(); if (!address) return { ok: false, error: 'Enter the host’s address' };
    const info = await findServer(address, port ? +port : 0);
    if (!info) return { ok: false, unreachable: true, error: `No Cutroom session found at ${address}${port ? ':' + port : ''}` };
    if (!info.open && !pin) return { ok: false, needPin: true, info, error: 'This session needs a join code' };
    const r = await connectWs({ address, port: info.port, pin, name });
    if (!r.ok) return Object.assign(r, { info });
    const cl = { ws: r.ws, id: r.welcome.you, address, port: info.port, pin: r.welcome.token || pin, name: r.welcome.yourName || name, sessionId: r.welcome.sessionId, cacheDir: path.join(userDir, 'collab', r.welcome.sessionId) };
    fs.mkdirSync(cl.cacheDir, { recursive: true });
    client = cl; attach(cl);
    return { ok: true, welcome: r.welcome, info };
  }
  const debugDrop = () => { if (client) try { client.ws.terminate(); } catch (_) {} return !!client; };

  function fetchMedia({ id, ext }) {
    if (!client) return Promise.resolve({ ok: false, error: 'Not connected' });
    const dest = path.join(client.cacheDir, `${id}.${(ext || 'bin').replace(/[^\w]/g, '')}`);
    if (fs.existsSync(dest)) return Promise.resolve({ ok: true, path: dest });
    const tmp = dest + '.part';
    const deadline = Date.now() + 10 * 60 * 1000;
    let lastProg = 0;
    // one try: resumes a half-finished download, gives up on a stalled link after 30 s, and checks the size
    const attempt = () => new Promise((resolve) => {
      const cl = client; if (!cl) return resolve({ ok: false, error: 'Disconnected' });
      let have = 0; try { have = fs.statSync(tmp).size; } catch (_) {}
      let done = false; const fin = (r) => { if (!done) { done = true; resolve(r); } };
      const req = http.get({ host: cl.address, port: cl.port, path: `/media/${id}?pin=${cl.pin}`, headers: have ? { Range: `bytes=${have}-` } : {} }, (res) => {
        if (res.statusCode === 410) { res.resume(); return fin({ ok: false, missing: true, error: 'The host doesn’t have this file any more' }); }
        if (res.statusCode !== 200 && res.statusCode !== 206) { res.resume(); return fin({ retry: true }); }
        const resumed = res.statusCode === 206; if (!resumed) have = 0;
        const total = resumed ? parseInt((/\/(\d+)$/.exec(res.headers['content-range'] || '') || [])[1] || '0', 10) : parseInt(res.headers['content-length'] || '0', 10);
        let got = have;
        const out = fs.createWriteStream(tmp, { flags: resumed ? 'a' : 'w' });
        res.on('data', (d) => { got += d.length; const now = Date.now(); if (total && now - lastProg > 150) { lastProg = now; send('collab:fetchProgress', id, got / total); } });
        res.on('aborted', () => { out.end(); fin({ retry: true }); });
        res.on('error', () => { out.end(); fin({ retry: true }); });
        res.pipe(out);
        out.on('finish', () => {
          if (done) return;
          if (total && got < total) return fin({ retry: true });
          fs.rename(tmp, dest, (e) => fin(e ? { ok: false, error: String(e) } : { ok: true, path: dest }));
        });
        out.on('error', (e) => fin({ ok: false, error: String(e) }));
      });
      req.setTimeout(30000, () => { req.destroy(); fin({ retry: true }); });
      req.on('error', () => fin({ retry: true }));
    });
    return (async () => {
      while (Date.now() < deadline) {
        if (!client) return { ok: false, error: 'Disconnected' };
        const r = await attempt();
        if (!r.retry) return r;
        await new Promise((s) => setTimeout(s, 2000));
      }
      return { ok: false, error: 'Timed out' };
    })();
  }

  function upload({ id, filePath, ext }) {
    if (!client) return Promise.resolve(false);
    return new Promise((resolve) => {
      let size = 0; try { size = fs.statSync(filePath).size; } catch (_) { return resolve(false); }
      let done = false; const fin = (v) => { if (!done) { done = true; resolve(v); } };
      const req = http.request({ host: client.address, port: client.port, method: 'PUT', path: `/media/${id}?pin=${client.pin}&ext=${encodeURIComponent(ext || 'bin')}`, headers: { 'Content-Length': size } }, (res) => { res.resume(); fin(res.statusCode === 200); });
      req.setTimeout(60000, () => { req.destroy(); fin(false); });
      req.on('error', () => fin(false));
      let sentB = 0, lastP = 0; const rs = fs.createReadStream(filePath);
      rs.on('data', (d) => { sentB += d.length; const now = Date.now(); if (now - lastP > 200) { lastP = now; send('collab:uploadProgress', id, sentB / size); } });
      rs.on('error', () => { req.destroy(); fin(false); });
      rs.pipe(req);
    });
  }

  function sendMsg(msg) {
    if (hub) hubIncoming(hub, 'host', msg);
    else if (client && client.ws.readyState === WebSocket.OPEN) client.ws.send(JSON.stringify(msg));
  }

  async function leave() {
    if (hub) {
      const h = hub; hub = null;
      clearInterval(h.beaconTimer);
      try { h.beacon && h.beacon.close(); } catch (_) {}
      for (const c of h.clients.values()) { try { c.ws.send(JSON.stringify({ t: 'end' })); c.ws.close(); } catch (_) {} }
      for (const c of h.clients.values()) clearInterval(c.ka);
      try { h.wss.close(); } catch (_) {}
      // a download in progress must not keep "End session" waiting
      setTimeout(() => { for (const c of h.clients.values()) { try { c.ws.terminate(); } catch (_) {} } try { h.server.closeAllConnections(); } catch (_) {} }, 400);
      await Promise.race([new Promise((r) => h.server.close(() => r())), new Promise((r) => setTimeout(r, 1500))]);
    }
    if (client) { const c = client; c.leaving = true; clearInterval(c.ka); client = null; try { c.ws.close(); } catch (_) {} }
    return true;
  }

  // ---------------- DISCOVERY ----------------
  function discoverStart() {
    if (discovery) return true;
    sessions.clear();
    const s = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    s.on('message', (buf, rinfo) => {
      let m; try { m = JSON.parse(buf.toString()); } catch (_) { return; }
      if (m.app !== 'cutroom') return;
      if (hub && m.id === hub.sessionId) return;
      sessions.set(m.id, { ...m, address: rinfo.address, seen: Date.now() });
      emitSessions();
    });
    s.on('error', () => {});
    try { s.bind(DISCOVERY_PORT, () => { try { s.setBroadcast(true); } catch (_) {} }); } catch (_) {}
    const prune = setInterval(() => { const now = Date.now(); let ch = false; for (const [k, v] of sessions) if (now - v.seen > 5000) { sessions.delete(k); ch = true; } if (ch) emitSessions(); }, 2000);
    discovery = { s, prune };
    return true;
  }
  function emitSessions() { send('collab:sessions', [...sessions.values()]); }
  function discoverStop() { if (!discovery) return; clearInterval(discovery.prune); try { discovery.s.close(); } catch (_) {} discovery = null; }

  // ---------------- INTERNET GUESTS (WebRTC, bridged by the host's window) ----------------
  // An internet guest is a "virtual" client of the hub: same welcome / ordering / broadcast logic as LAN guests.
  const EventEmitter = require('events');
  const virt = new Map();
  function rtcOpen(name, o = {}) {
    if (!hub) return { ok: false, error: 'Not hosting' };
    if (+o.proto !== PROTO) return { ok: false, version: true, error: 'different version' };
    const was = o.was ? String(o.was) : '', ghost = was && hub.clients.get(was);
    if (ghost) { ghost.silent = true; hub.clients.delete(was); try { ghost.ws.terminate(); } catch (_) {} const m = { t: 'left', id: was, name: ghost.name, quiet: true }; broadcast(hub, m); send('collab:message', m); }
    const ee = new EventEmitter(); let vid = null;
    const ws = { readyState: 1, send: (s) => { if (vid && ws.readyState === 1) send('collab:rtcOut', vid, String(s)); }, close: () => { if (ws.readyState === 3) return; ws.readyState = 3; if (vid) { send('collab:rtcKill', vid); if (virt.delete(vid)) ee.emit('close'); } }, terminate: () => ws.close(), on: (e, f) => ee.on(e, f) };
    vid = onGuest(hub, ws, String(name || 'Guest'), !!(was && hub.known && hub.known.has(was)));
    virt.set(vid, ee);
    return { ok: true, id: vid };
  }
  const rtcIn = (vid, data) => { const ee = virt.get(vid); if (ee) ee.emit('message', String(data)); };
  const rtcClose = (vid) => { const ee = virt.get(vid); if (ee) { virt.delete(vid); ee.emit('close'); } };
  const rtcMediaPath = (id) => (hub && hub.media.get(id)) || null;
  async function rtcCachePath(id, ext) {
    const dir = hub ? hub.cacheDir : path.join(userDir, 'collab', 'net'); await fsp.mkdir(dir, { recursive: true });
    const p = path.join(dir, `${String(id).replace(/[^\w-]/g, '')}.${String(ext || 'bin').replace(/[^\w]/g, '').slice(0, 8)}`);
    await fsp.writeFile(p, Buffer.alloc(0)); return p;
  }
  function rtcMediaSaved(id, p) { if (!hub) return; hub.media.set(id, p); send('collab:mediaArrived', id, p); broadcast(hub, { t: 'media', id }); }

  return {
    rtcOpen, rtcIn, rtcClose, rtcMediaPath, rtcCachePath, rtcMediaSaved,
    host, join, leave, sendMsg, fetchMedia, upload, discoverStart, discoverStop, setOpen, setApprove, approve, kick, debugDrop, scan, diagnose,
    addresses: async () => { await refreshPrimary(); return lanAddresses(); },
    ping: (address, port) => findServer(address, port ? +port : 0),
    provideState: (reqId, state) => { if (!hub) return; const f = hub.pendingState.get(reqId); if (f) { hub.pendingState.delete(reqId); f(state); } },
    registerMedia: (id, p) => { if (!hub || !p) return; const old = hub.media.get(id); hub.media.set(id, p); if (old && old !== p) broadcast(hub, { t: 'media', id }); },
    info: () => ({ hosting: !!hub, joined: !!client, port: hub ? hub.port : null, pin: hub ? hub.pin : null, open: hub ? hub.open : null, addresses: lanAddresses(), peers: hub ? hub.clients.size : null, reconnecting: false }),
  };
}

module.exports = { create };
