// Probe the public PeerJS signalling server: which message sizes / shapes get relayed, and which make it hang up.
const WebSocket = require('ws');
const URL = process.env.SIGNAL || 'wss://0.peerjs.com/peerjs';
const rnd = () => Math.random().toString(36).slice(2, 12);
const open = (id) => new Promise((res, rej) => {
  const ws = new WebSocket(`${URL}?key=peerjs&id=${id}&token=${rnd()}&version=1.5.4`);
  const got = []; let closed = null;
  ws.on('message', (d) => { let m; try { m = JSON.parse(String(d)); } catch (_) { return; } if (m.type === 'OPEN') return res({ ws, got, id, closed: () => closed }); got.push(m); });
  ws.on('close', (c, r) => { closed = `${c} ${String(r)}`; });
  ws.on('error', (e) => rej(e));
  setTimeout(() => rej(new Error('timeout')), 15000);
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const sizes = [500, 2000, 4000, 6000, 8000, 12000, 16000, 32000, 64000];
  for (const type of ['OFFER', 'CANDIDATE']) for (const n of sizes) {
    try {
      const a = await open('cutroom-probe-a-' + rnd()), b = await open('cutroom-probe-b-' + rnd());
      const payload = { box: { iv: 'x'.repeat(16), ct: 'y'.repeat(n) } };
      b.ws.send(JSON.stringify({ type, dst: a.id, payload }));
      await sleep(2500);
      const recv = a.got.find((m) => m.type === type);
      console.log(`PROBE ${type.padEnd(9)} ${String(n).padStart(6)} chars  relayed=${!!recv}  sender-closed=${b.closed() || 'no'}  receiver-closed=${a.closed() || 'no'}`);
      a.ws.close(); b.ws.close();
    } catch (e) { console.log(`PROBE ${type} ${n} error ${e.message}`); }
  }
  // messages to an id that isn't connected yet (are they held for later?)
  try {
    const b = await open('cutroom-probe-b-' + rnd()); const late = 'cutroom-probe-late-' + rnd();
    b.ws.send(JSON.stringify({ type: 'OFFER', dst: late, payload: { box: { iv: 'x', ct: 'y'.repeat(500) } } }));
    await sleep(1500); const a = await open(late); await sleep(2500);
    console.log(`PROBE queued-for-later relayed=${a.got.some((m) => m.type === 'OFFER')}  sender-closed=${b.closed() || 'no'}`);
    a.ws.close(); b.ws.close();
  } catch (e) { console.log('PROBE queued error ' + e.message); }
  process.exit(0);
})();
