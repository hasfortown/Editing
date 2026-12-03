/* Cutroom — a tiny MQTT 3.1.1 client over WebSocket (publish/subscribe, QoS 0). Public MQTT brokers are used as
   the meeting point for internet sessions: two apps exchange (end-to-end encrypted) connection details through them.
   Works in the app (browser WebSocket) and in Node tests (pass the `ws` package as WS). */
(function (root) {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const str = (s) => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  const varint = (n) => { const out = []; do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; out.push(d); } while (n > 0); return out; };
  const packet = (type, body) => { const b = body instanceof Uint8Array ? body : Uint8Array.from(body); const head = Uint8Array.from([type, ...varint(b.length)]); const out = new Uint8Array(head.length + b.length); out.set(head); out.set(b, head.length); return out; };

  // connect(url, clientId) -> Promise<{ subscribe(topic), publish(topic, string), close(), onmessage(topic, string), onclose() }>
  function connect(url, clientId, { WS = root.WebSocket, timeout = 10000, keepalive = 30 } = {}) {
    return new Promise((resolve, reject) => {
      let ws; try { ws = new WS(url, ['mqtt']); } catch (e) { return reject(e); }
      ws.binaryType = 'arraybuffer';
      let buf = new Uint8Array(0), pid = 1, ready = false, ping = null;
      const subs = new Map();
      const api = {
        url, onmessage: null, onclose: null, closed: false,
        subscribe: (topic) => new Promise((res, rej) => { const id = pid++ & 0xffff || pid++; subs.set(id, { res, rej }); send(packet(0x82, [id >> 8, id & 255, ...str(topic), 0])); setTimeout(() => { if (subs.has(id)) { subs.delete(id); rej(new Error('subscribe timed out')); } }, timeout); }),
        publish: (topic, text) => { const t = str(topic), p = enc.encode(text); const body = new Uint8Array(t.length + p.length); body.set(t); body.set(p, t.length); send(packet(0x30, body)); },
        close: () => { if (api.closed) return; api.closed = true; clearInterval(ping); try { send(Uint8Array.from([0xe0, 0])); } catch (_) {} try { ws.close(); } catch (_) {} },
      };
      const send = (bytes) => { if (ws.readyState === 1) ws.send(bytes); };
      const to = setTimeout(() => { reject(new Error('broker timed out')); api.close(); }, timeout);
      ws.onopen = () => {
        const body = [...str('MQTT'), 4, 0x02, keepalive >> 8, keepalive & 255, ...str(clientId)];
        send(packet(0x10, body));
      };
      ws.onerror = () => { if (!ready) { clearTimeout(to); reject(new Error('broker unreachable')); } };
      ws.onclose = () => { clearInterval(ping); const was = api.closed; api.closed = true; if (!ready) { clearTimeout(to); reject(new Error('broker closed')); } else if (!was && api.onclose) api.onclose(); };
      ws.onmessage = (ev) => {
        const chunk = new Uint8Array(ev.data instanceof ArrayBuffer ? ev.data : ev.data.buffer ? ev.data.buffer.slice(ev.data.byteOffset, ev.data.byteOffset + ev.data.byteLength) : ev.data);
        const nb = new Uint8Array(buf.length + chunk.length); nb.set(buf); nb.set(chunk, buf.length); buf = nb;
        for (;;) {
          if (buf.length < 2) break;
          let mul = 1, len = 0, i = 1, d;
          do { if (i >= buf.length) return; d = buf[i++]; len += (d & 127) * mul; mul *= 128; } while (d & 128);
          if (buf.length < i + len) break;
          const type = buf[0] >> 4, flags = buf[0] & 15, body = buf.subarray(i, i + len); buf = buf.slice(i + len);
          if (type === 2) { // CONNACK
            if (body[1] !== 0) { clearTimeout(to); reject(new Error('broker refused (' + body[1] + ')')); api.close(); return; }
            ready = true; clearTimeout(to); ping = setInterval(() => send(Uint8Array.from([0xc0, 0])), (keepalive * 1000) / 2); resolve(api);
          } else if (type === 9) { const id = (body[0] << 8) | body[1]; const s = subs.get(id); if (s) { subs.delete(id); body[2] === 0x80 ? s.rej(new Error('subscribe refused')) : s.res(); } }
          else if (type === 3) { // PUBLISH
            const tl = (body[0] << 8) | body[1]; const topic = dec.decode(body.subarray(2, 2 + tl)); let off = 2 + tl;
            const qos = (flags >> 1) & 3; if (qos > 0) { const id = [body[off], body[off + 1]]; off += 2; if (qos === 1) send(Uint8Array.from([0x40, 2, ...id])); }
            if (api.onmessage) { try { api.onmessage(topic, dec.decode(body.subarray(off))); } catch (e) { console.warn('mqtt handler', e); } }
          }
        }
      };
    });
  }
  const M = { connect };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else (root.C = root.C || {}).mqtt = M;
})(typeof window !== 'undefined' ? window : globalThis);
