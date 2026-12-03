// Check each public MQTT broker Cutroom uses to start internet sessions: connect, relay, latency and big messages.
const M = require('../app/js/mqtt-lite.js'); const WS = require('ws');
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt', 'wss://mqtt.eclipseprojects.io:443/mqtt'];
const rnd = () => Math.random().toString(36).slice(2, 12);
(async () => {
  let ok = 0;
  for (const url of BROKERS) {
    try {
      const t0 = Date.now();
      const a = await M.connect(url, 'cr-probe-a-' + rnd(), { WS }), b = await M.connect(url, 'cr-probe-b-' + rnd(), { WS });
      const topic = 'cutroom-sig/v2/probe-' + rnd(); await a.subscribe(topic);
      const got = []; a.onmessage = (t, m) => got.push(m.length);
      const t1 = Date.now(); b.publish(topic, 'hello');
      for (let i = 0; i < 40 && !got.length; i++) await new Promise((r) => setTimeout(r, 100));
      const lat = Date.now() - t1; b.publish(topic, 'x'.repeat(100000));
      await new Promise((r) => setTimeout(r, 2000));
      console.log(`BROKER ${url}  connect ${t1 - t0}ms  relay ${got.length ? lat + 'ms' : 'FAILED'}  100KB ${got.includes(100000) ? 'ok' : 'dropped'}`);
      if (got.length) ok++;
      a.close(); b.close();
    } catch (e) { console.log(`BROKER ${url}  ERROR ${e.message}`); }
  }
  console.log(`BROKER ${ok}/${BROKERS.length} usable`);
  process.exit(0);
})();
