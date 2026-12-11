// Cutroom — internet relay check: runs the real meeting-point code (app/js/collab-net.js) against fake brokers that
// drop a quarter of all messages and shuffle the rest, and checks that everything still arrives, in order, exactly once.
// Run: node tests/relay-check.js
const fs = require('fs'), vm = require('vm');
const src = fs.readFileSync(require('path').join(__dirname, '..', 'app', 'js', 'collab-net.js'), 'utf8');

let dropRate = 0.25, dropFn = null, lastSn = null;
const brokers = new Map(); // url -> Map(topic -> Set(conn))
function fakeMqtt() {
  return {
    connect: async (url) => {
      if (!brokers.has(url)) brokers.set(url, new Map());
      const b = brokers.get(url);
      const conn = { url, closed: false, onmessage: null, onclose: null, topics: [],
        subscribe: async (t) => { if (!b.has(t)) b.set(t, new Set()); b.get(t).add(conn); conn.topics.push(t); },
        publish: (t, text) => { try { const mm = JSON.parse(text); if (mm.sn && mm.src === 'peer-c2') lastSn = mm.sn; } catch (_) {}
          for (const c of b.get(t) || []) {
            if (dropFn ? dropFn(text, url) : Math.random() < dropRate) continue;
            setTimeout(() => { if (!c.closed && c.onmessage) c.onmessage(t, text); }, Math.random() * 40);
          }
        },
        close: () => { conn.closed = true; for (const t of conn.topics) b.get(t).delete(conn); } };
      return conn;
    } };
}
const store = { 'cutroom.brokers': 'wss://a,wss://b' };
const C = { collab: {}, mqtt: fakeMqtt(), toast() {}, extOf: () => '' };
const ctx = { window: { C, native: { onCollab() {} } }, localStorage: { getItem: (k) => store[k] ?? null, setItem() {} }, console, setTimeout, clearTimeout, setInterval, clearInterval,
  crypto: globalThis.crypto || require('crypto').webcrypto, TextEncoder, TextDecoder, btoa, atob, fetch: () => { throw new Error('no'); }, Promise, Uint8Array, JSON, Math, Date, Map, Set, Object, Array, String, Error };
ctx.window.window = ctx.window; vm.createContext(ctx);
vm.runInContext(src, ctx);
const NET = C.collab.net;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const check = (name, ok, info = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (info ? ' ' + info : '')); if (!ok) fails++; };

(async () => {
  // 1) heavy random loss + reordering, both directions
  const A = await NET._signal('peer-a'), B = await NET._signal('peer-b');
  const gotB = [], gotA = []; B.on = (m) => gotB.push(m.payload.n); A.on = (m) => gotA.push(m.payload.n);
  let lossA = 0, lossB = 0; A.onloss = () => lossA++; B.onloss = () => lossB++;
  for (let i = 1; i <= 400; i++) { A.send('CANDIDATE', 'peer-b', { n: i }); if (i % 2) B.send('CANDIDATE', 'peer-a', { n: i }); if (i % 50 === 0) await sleep(20); }
  const t0 = Date.now(); for (let t = 0; t < 120 && (gotB.length < 400 || gotA.length < 200); t++) await sleep(250); console.log(`  (recovered in ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  const inOrder = (arr, n, step = 1) => arr.length === n && arr.every((v, i) => v === 1 + i * step);
  check('every message arrives, in order, once (25% lost per broker, reordered)', inOrder(gotB, 400), `(got ${gotB.length}/400)`);
  check('the other direction too', inOrder(gotA, 200, 2), `(got ${gotA.length}/200)`);
  check('nothing was given up on', lossA === 0 && lossB === 0, `(${lossA}, ${lossB})`);

  // 1b) the very first messages of a brand-new conversation lost on every broker: asked for again, not skipped
  { dropRate = 0; let gone = 0; dropFn = (text) => { try { const m = JSON.parse(text); if (m.payload && (m.payload.n === 1 || m.payload.n === 2) && m.dst === 'peer-g' && gone < 4) { gone++; return true; } } catch (_) {} return false; };
    const F = await NET._signal('peer-f'), G = await NET._signal('peer-g'); const gotG = []; let lossG = 0; G.on = (m) => gotG.push(m.payload.n); G.onloss = () => lossG++;
    F.send('CANDIDATE', 'peer-g', { n: 1 }); F.send('CANDIDATE', 'peer-g', { n: 2 }); F.send('CANDIDATE', 'peer-g', { n: 3 });
    for (let t = 0; t < 40 && gotG.length < 3; t++) await sleep(250);
    check('the first messages of a new conversation, lost everywhere, are sent again', gotG.join() === '1,2,3' && lossG === 0 && gone === 4, `(${gotG.join()}; lost ${gone}; loss events ${lossG})`);
    F.close(); G.close(); dropFn = null; }

  // 1c) a conversation whose only message was lost on every broker: the "how far I got" note still brings it
  { let gone = 0; dropFn = (text) => { try { const m = JSON.parse(text); if (m.payload && m.payload.n === 77 && gone < 2) { gone++; return true; } } catch (_) {} return false; };
    const F = await NET._signal('peer-f2'), G = await NET._signal('peer-g2'); const gotG = []; G.on = (m) => gotG.push(m.payload.n);
    F.send('CANDIDATE', 'peer-g2', { n: 77 });
    for (let t = 0; t < 40 && !gotG.length; t++) await sleep(250);
    check('a lone message lost everywhere still arrives', gotG.join() === '77' && gone === 2, `(${gotG.join()}; lost ${gone})`);
    F.close(); G.close(); dropFn = null; }

  // 2) the very last message lost on every broker: noticed through the "how far I got" note and sent again
  dropRate = 0; let dropped = 0;
  dropFn = (text) => { try { const m = JSON.parse(text); if (m.payload && m.payload.n === 999 && dropped < 2) { dropped++; return true; } } catch (_) {} return false; };
  A.send('CANDIDATE', 'peer-b', { n: 401 }); A.send('CANDIDATE', 'peer-b', { n: 999 });
  for (let t = 0; t < 40 && gotB[gotB.length - 1] !== 999; t++) await sleep(250);
  check('a lost last message is recovered', gotB.slice(-2).join() === '401,999' && dropped === 2, `(${gotB.slice(-3).join()}; dropped ${dropped})`);

  // 3) a brand-new receiver joining a stream midway (e.g. a restarted host) starts from where it joins, without replaying old messages
  await sleep(300); // copies still on their way to the old receiver land first (a restart can't be told apart from them)
  const B2gets = []; B.close(); const B2 = await NET._signal('peer-b'); B2.on = (m) => B2gets.push(m.payload.n);
  dropFn = null; dropRate = 0;
  A.send('CANDIDATE', 'peer-b', { n: 5000 }); A.send('CANDIDATE', 'peer-b', { n: 5001 });
  await sleep(2500);
  check('a restarted receiver gets only new messages', B2gets.join() === '5000,5001', `(${B2gets.join()})`);

  // 3b) once the restarted receiver has spoken, the sender addresses it directly: even a lost first message is sent again
  { const B3 = await NET._signal('peer-b'); B2.close(); const B3gets = []; B3.on = (m) => B3gets.push(m.payload.n); const Agets = []; A.on = (m) => Agets.push(m.payload.n);
    B3.send('CANDIDATE', 'peer-a', { n: 1 }); for (let t = 0; t < 20 && !Agets.length; t++) await sleep(100);
    let gone = 0; dropFn = (text) => { try { const m = JSON.parse(text); if (m.payload && m.payload.n === 7000 && gone < 2) { gone++; return true; } } catch (_) {} return false; };
    A.send('CANDIDATE', 'peer-b', { n: 7000 }); A.send('CANDIDATE', 'peer-b', { n: 7001 });
    for (let t = 0; t < 40 && B3gets.length < 2; t++) await sleep(250);
    check('a restarted receiver that has spoken gets a lost first message again, and nothing older', B3gets.join() === '7000,7001' && gone === 2, `(${B3gets.join()}; lost ${gone})`);
    dropFn = null; B3.close(); }

  // 4) a message nobody can send again any more: skipped, and the session is told so it can re-sync
  const C1 = await NET._signal('peer-c'), D1 = await NET._signal('peer-d'); const gotD = []; let lossD = 0; D1.on = (m) => gotD.push(m.payload.n); D1.onloss = () => lossD++;
  C1.send('CANDIDATE', 'peer-d', { n: 1 }); await sleep(300);
  dropFn = (text) => { try { const m = JSON.parse(text); return !!(m.payload && m.payload.n === 2); } catch (_) { return false; } }; // lost forever (resends lost too)
  C1.send('CANDIDATE', 'peer-d', { n: 2 }); C1.send('CANDIDATE', 'peer-d', { n: 3 });
  for (let t = 0; t < 80 && gotD.length < 2; t++) await sleep(250);
  check('an unrecoverable gap is skipped and reported', gotD.join() === '1,3' && lossD === 1, `(${gotD.join()}; loss events ${lossD})`);

  // 4b) the sender no longer has a lost message: what arrived after the hole is delivered straight away
  dropFn = null; const C2 = await NET._signal('peer-c2'), D2 = await NET._signal('peer-d2'); const gotD2 = []; let lossD2 = 0; D2.on = (m) => gotD2.push(m.payload.n); D2.onloss = () => lossD2++;
  C2.send('CANDIDATE', 'peer-d2', { n: 1 }); await sleep(300);
  dropFn = (text) => { try { const m = JSON.parse(text); return !!(m.payload && m.payload.n === 2) || m.ctl === 'resend'; } catch (_) { return false; } };
  C2.send('CANDIDATE', 'peer-d2', { n: 2 }); C2.send('CANDIDATE', 'peer-d2', { n: 3 }); await sleep(200);
  for (const c of brokers.get('wss://a').get('cutroom-sig/v2/peer-d2')) c.onmessage('t', JSON.stringify({ ctl: 'gone', src: 'peer-c2', sn: lastSn, upto: 2 }));
  await sleep(100);
  check('a hole the sender cannot fill is skipped at once and reported', gotD2.join() === '1,3' && lossD2 === 1, `(${gotD2.join()}; loss ${lossD2})`);

  // 5) messages from an older Cutroom (no resend support) still get through
  dropFn = null; const E = await NET._signal('peer-e'); const gotE = []; E.on = (m) => gotE.push(m.payload.n);
  const b = brokers.get('wss://a'); for (const c of b.get('cutroom-sig/v2/peer-e')) c.onmessage('t', JSON.stringify({ type: 'CANDIDATE', src: 'old', dst: 'peer-e', payload: { n: 1 }, sn: 'zz', seq: 1 }));
  await sleep(100); check('older senders still work', gotE.join() === '1');

  [A, B2, C1, D1, C2, D2, E].forEach((x) => x.close());
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
