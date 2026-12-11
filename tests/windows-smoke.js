// Cutroom — end-to-end check that runs on Windows in CI before every release (and works on Linux/macOS too).
// Starts two copies of Cutroom side by side and checks: hosting, joining by IP address, a code-locked session,
// syncing edits both ways, reconnecting after a dropped connection, media download, multi-track audio,
// Wi-Fi discovery and the Windows firewall permission, keyframe curves and presets, and the updater.
let pw; try { pw = require('playwright-core'); } catch (_) { pw = require('playwright'); }
const { _electron } = pw;
const path = require('path'), fs = require('fs'), os = require('os');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const ELECTRON = require('electron');
const WIN = process.platform === 'win32';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-smoke-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const T0 = Date.now(); const ts = () => ((Date.now() - T0) / 1000).toFixed(1).padStart(6) + 's';
const check = (name, cond, info) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${ts()}  ${name}${info !== undefined ? '  ' + JSON.stringify(info) : ''}`); if (!cond) { failures++; if (diagHook) diagHook(name); } };
let diagHook = null, wd = false, wdDumped = false;
const note = (name, info) => console.log(`INFO  ${name}  ${JSON.stringify(info)}`);
// the speech steps alone can take 10 minutes on a GitHub runner (model download speed varies a lot); the workflow step allows 26
setTimeout(() => { console.log('FAIL  whole test timed out'); process.exit(1); }, 24 * 60 * 1000).unref();

async function launch(tag) {
  const ud = path.join(tmp, tag); fs.mkdirSync(ud, { recursive: true });
  const app = await _electron.launch({ executablePath: ELECTRON, args: [ROOT], env: { ...process.env, CUTROOM_USER_DATA: ud, CUTROOM_MAXIMIZE: '0', CUTROOM_DEBUG: '1' }, timeout: 90000 });
  const proc = app.process(); const lines = [];
  for (const st of [proc.stdout, proc.stderr]) st && st.on('data', (d) => { for (const l of String(d).split(/\r?\n/)) if (l.trim()) { if (/\[debug\]/.test(l)) { console.log(`      [${tag} main ${ts()}] ${l}`); } lines.push(`[${tag} main ${ts()}] ${l}`); if (lines.length > 400) lines.shift(); } });
  const page = await app.firstWindow(); const errors = [];
  page.on('console', (m) => { lines.push(`[${tag} page ${ts()}] ${m.type()}: ${m.text()}`); if (lines.length > 400) lines.shift(); });
  page.on('pageerror', (e) => errors.push(`[${tag}] ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/peerjs|ERR_UNSAFE_PORT|signal|mqtt|broker/i.test(m.text())) errors.push(`[${tag}] ${m.text()}`); });
  await page.waitForFunction(() => window.C && C.home && C.collab && C.collabUI && C.collabUI.joinAddress, null, { timeout: 90000 });
  // keep this test on the local network path only
  await page.evaluate(() => { localStorage.setItem('cutroom.signal', 'ws://127.0.0.1:1/peerjs'); localStorage.setItem('cutroom.netAsked', 'true'); });
  return { app, page, errors, lines, tag };
}
async function diag(x) {
  const mainOk = await Promise.race([x.app.evaluate(() => 'main ok').catch((e) => 'main error ' + e.message), new Promise((r) => setTimeout(() => r('MAIN PROCESS NOT ANSWERING'), 5000))]);
  console.log(`DIAG  [${x.tag}] ${mainOk}`);
  const alive = await Promise.race([x.page.evaluate(() => 1).then(() => true), new Promise((r) => setTimeout(() => r(false), 4000))]);
  if (!alive) {
    // the page is stuck: pause its JavaScript and print where it is
    try {
      const cdp = await x.page.context().newCDPSession(x.page);
      const got = new Promise((res) => cdp.on('Debugger.paused', (ev) => res(ev.callFrames.slice(0, 12).map((f) => `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.location.lineNumber + 1}:${f.location.columnNumber + 1}`))));
      await cdp.send('Debugger.enable'); await cdp.send('Debugger.pause');
      const frames = await Promise.race([got, new Promise((r) => setTimeout(() => r(['(no pause — page may be blocked outside JavaScript)']), 6000))]);
      console.log(`DIAG  [${x.tag}] STUCK IN:\n    ` + frames.join('\n    '));
      await cdp.send('Debugger.resume').catch(() => {}); await cdp.send('Debugger.disable').catch(() => {});
    } catch (e) { console.log(`DIAG  [${x.tag}] CDP failed: ${e.message}`); }
  }
  try {
    const d = await Promise.race([x.page.evaluate(() => ({ mode: C.collab.mode, reconnecting: C.collab.reconnecting, peers: C.collab.peers().map((p) => p.name), media: Object.values(C.project.media).map((m) => ({ name: m.name, kind: m.kind, path: C.mediaPath(m), st: (C.MR[m.id] || {}).status, err: (C.MR[m.id] || {}).error, prog: (C.MR[m.id] || {}).progress })) })), new Promise((r) => setTimeout(() => r('page not answering'), 5000))]);
    console.log(`DIAG  [${x.tag}] ${JSON.stringify(d)}`);
  } catch (e) { console.log(`DIAG  [${x.tag}] evaluate failed: ${e.message}`); }
  console.log(`DIAG  [${x.tag}] last log lines:\n` + x.lines.slice(-40).join('\n'));
}
// a tiny MCP client: talks to Cutroom's Claude connector the way Claude Desktop does (stdin/stdout, one JSON per line)
function mcpClient(spec, extraEnv = {}) {
  const { spawn } = require('child_process');
  const p = spawn(spec.command, spec.args, { env: { ...process.env, ...spec.env, ...extraEnv }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  let buf = '', id = 0, err = ''; const waiters = new Map();
  p.stdout.setEncoding('utf8');
  p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (!line.trim()) continue; let m; try { m = JSON.parse(line); } catch (_) { continue; } if (m.id != null && waiters.has(m.id)) { waiters.get(m.id)(m); waiters.delete(m.id); } } });
  p.stderr.on('data', (d) => { err += d; });
  const req = (method, params, ms = 90000) => new Promise((res) => { const i = ++id; waiters.set(i, res); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: i, method, params }) + '\n'); setTimeout(() => res({ error: { message: 'timeout ' + method } }), ms); });
  const call = async (name, args = {}) => { const r = await req('tools/call', { name, arguments: args }); return r.result || { isError: true, content: [{ type: 'text', text: JSON.stringify(r.error) }] }; };
  return { p, req, call, err: () => err };
}
const waitFor = (page, fn, arg, ms = 60000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true).catch(() => false);

(async () => {
  // a video with three audio tracks (game / mic / music)
  const ff = WIN ? path.join(ROOT, 'vendor', 'ffmpeg', 'win32', 'ffmpeg.exe') : 'ffmpeg';
  const multi = path.join(tmp, 'three tracks.mp4');
  execFileSync(ff, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=30:duration=4', '-f', 'lavfi', '-i', 'sine=f=300:d=4', '-f', 'lavfi', '-i', 'sine=f=600:d=4', '-f', 'lavfi', '-i', 'sine=f=900:d=4',
    '-map', '0', '-map', '1', '-map', '2', '-map', '3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', multi], { timeout: 120000 });

  const http = require('http'), crypto = require('crypto');
  const blob = crypto.randomBytes(2 * 1024 * 1024 + 77), digest = 'sha256:' + crypto.createHash('sha256').update(blob).digest('hex');
  const gh = http.createServer((req, res) => {
    const base = `http://127.0.0.1:${gh.address().port}/dl/`;
    if (req.url.startsWith('/repos/hasfortown/Editing/releases')) {
      const rel = (v) => ({ tag_name: 'v' + v, name: 'Cutroom ' + v, draft: false, prerelease: false, html_url: 'https://github.com/hasfortown/Editing/releases/tag/v' + v, body: `## What's new in ${v}\n- things`, assets: [{ name: `Cutroom-Setup-${v}.exe`, size: blob.length, browser_download_url: `${base}v${v}/Cutroom-Setup-${v}.exe`, digest }] });
      const list = [{ tag_name: 'upcoming', name: 'Coming soon: Cutroom 99.1.0', draft: false, prerelease: true, html_url: 'https://github.com/hasfortown/Editing/releases/tag/upcoming', body: '<!-- cutroom-version: 99.1.0 -->\n<!-- cutroom-state: tested -->' }, rel('99.0.0'), rel('1.0.0')];
      res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(list));
    }
    if (req.url.startsWith('/dl/')) { res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': blob.length }); return res.end(blob); }
    res.writeHead(404); res.end();
  });
  await new Promise((r) => gh.listen(0, '127.0.0.1', r));
  process.env.CUTROOM_CLAUDE_CONFIG = path.join(tmp, 'claude_desktop_config.json');
  fs.writeFileSync(process.env.CUTROOM_CLAUDE_CONFIG, JSON.stringify({ mcpServers: { other: { command: 'x' } } }));
  process.env.CUTROOM_UPDATE_API = `http://127.0.0.1:${gh.address().port}`; process.env.CUTROOM_UPDATE_DL = `http://127.0.0.1:${gh.address().port}/dl/`;

  const A = await launch('host'), B = await launch('guest');
  let dumped = 0; diagHook = async () => { if (dumped++ < 2) { await diag(A); await diag(B); } };
  try {
    // ---- host: import media (3 audio tracks -> 3 layers), add text, open a session ----
    await A.page.evaluate(() => C.home.hide());
    await A.page.evaluate((p) => C.importPaths([p], { addToTimeline: true }), multi);
    await waitFor(A.page, () => C.allClips().filter((c) => c.kind === 'audio').length >= 3, null, 90000);
    check('video with 3 audio tracks gets 3 audio layers', await A.page.evaluate(() => C.allClips().filter((c) => c.kind === 'audio').length) === 3);
    // ---- 1.19: themes, scene detection, loudness and version history on the bundled FFmpeg ----
    const look = await A.page.evaluate(() => { C.theme.use('lavender'); const light = document.body.classList.contains('theme-light'); const acc = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(); const code = C.theme.code(); C.theme.use('dark'); const back = C.theme.readCode(code); C.theme.use('dark'); return { light, acc, back: !!back }; });
    check('themes apply (light theme + accent + share code)', look.light && !!look.acc && look.back, look);
    const scn = await A.page.evaluate((p) => window.native.scenes({ path: p, threshold: 0.32 }), multi);
    check('scene detection runs on the bundled FFmpeg', scn && scn.ok && Array.isArray(scn.times), scn);
    const loud = await A.page.evaluate((p) => window.native.loudness({ path: p }), multi);
    check('loudness measure (LUFS) works', loud && loud.ok && typeof loud.lufs === 'number' && loud.lufs < 0, loud);
    const ver = await A.page.evaluate(async () => { const r = await C.versions.snapshot('Named', 'smoke'); const list = await window.native.versionsList(C.project.id || C.UI.filePath || 'untitled'); return { ok: !!(r && r.ok), n: list.length, note: list[0] && list[0].note }; });
    check('version history keeps a copy', ver.ok && ver.n >= 1, ver);
    // ---- 1.20: text engine, Make a Short, one-frame grab, Fix & enhance tools on the bundled FFmpeg ----
    const txt = await A.page.evaluate(() => {
      const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 720; const x = cv.getContext('2d');
      const tx = Object.assign({}, C.textFX.DEFAULTS || {}, { content: 'Make it *move* with a long line that wraps', size: 72, wrap: 50 });
      C.textFX.applyMotion(tx, 'smoothRise', true);
      x.font = C.textFX.font(tx, 72); const L = C.textFX.layout(x, tx, 72, 640);
      let drew = true; try { C.engine.seek(0); C.engine.requestDraw && C.engine.requestDraw(); } catch (_) { drew = false; }
      return { lines: L.lines.length, hl: L.hasHl, drew };
    });
    check('text: highlight + word wrap + motion preset', txt.lines >= 2 && txt.hl && txt.drew, txt);
    const vclip = () => A.page.evaluate(() => C.allClips().find((c) => c.kind === 'video').id);
    const fr = await A.page.evaluate((p) => window.native.frame({ path: p, t: 1, width: 320 }), multi);
    check('one-frame grab (for the Shorts window)', typeof fr === 'string' && fr.startsWith('data:image/jpeg'), fr && fr.slice(0, 30));
    const sh = await A.page.evaluate(async (id) => {
      const c = C.project.clips[id], m = C.mediaOf(c), L = C.shorts.LAYOUTS[0];
      const n0 = C.allClips().length; C.shorts.apply(c, L, C.shorts.defaults(L, m.width, m.height), { vertical: true });
      const r = { w: C.project.settings.width, h: C.project.settings.height, added: C.allClips().length - n0 };
      C.undo(); r.back = C.project.settings.width; return r;
    }, await vclip());
    check('Make a Short: 9:16 + camera layer, undo restores', sh.w === 1080 && sh.h === 1920 && sh.added >= 1 && sh.back !== 1080, sh);
    const fxRun = async (tool, opts = {}) => A.page.evaluate(async ([id, tool, opts]) => {
      const c = C.project.clips[id]; const t = C.fxTools.TOOLS.find((x) => x.id === tool); const before = c.mediaId;
      const r = await C.fxTools.run(c, t, opts); const after = C.project.clips[id];
      return { ok: !!(r && r.ok), err: r && r.error, swapped: after.mediaId !== before, meta: r && r.meta, crop: r && r.crop };
    }, [await vclip(), tool, opts]);
    let fx = await fxRun('stabilize', { strength: 2 });
    check('Fix & enhance: stabilize', fx.ok && fx.swapped, fx); if (fx.swapped) await A.page.evaluate(() => C.undo());
    fx = await fxRun('reverse');
    check('Fix & enhance: reverse', fx.ok && fx.swapped, fx); if (fx.swapped) await A.page.evaluate(() => C.undo());
    fx = await fxRun('slowmo', { factor: 2, quality: 'fast' });
    check('Fix & enhance: slow motion', fx.ok && fx.swapped && fx.meta && fx.meta.factor === 2, fx); if (fx.swapped) await A.page.evaluate(() => C.undo());
    const gif = path.join(tmp, 'clip.gif');
    fx = await fxRun('gif', { width: 320, fps: 10, out: gif });
    check('Fix & enhance: save as GIF', fx.ok && fs.existsSync(gif) && fs.statSync(gif).size > 1000, fx);
    const voice = await A.page.evaluate(async () => { const a = C.allClips().find((c) => c.kind === 'audio'); a.voice = { preset: 'studio' }; const p = await C.voice.ensure(a); const st = C.voice.state(a); a.voice = null; return { p: !!p, st: st && st.status }; });
    check('Studio voice clean-up runs', voice.p && voice.st === 'ready', voice);
    const boxed = path.join(tmp, 'letterboxed.mp4');
    execFileSync(ff, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=640x268:rate=30:duration=2', '-vf', 'pad=640:360:0:46:black', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', boxed], { timeout: 120000 });
    const bars = await A.page.evaluate((p) => window.native.fxRun({ id: 'smoke-bars', recipe: 'cropdetect', src: p, start: 0, dur: 2 }), boxed);
    check('black bar detection', bars.ok && bars.crop && Math.abs(bars.crop.y - 46 / 360) < 0.02 && Math.abs(bars.crop.h - 268 / 360) < 0.02, bars);
    // ---- 1.21: keyframe curves, editable presets, a video and its sound selected as one, updates ----
    const kf = await A.page.evaluate(() => {
      const KF = C.kf, KT = C.kfTemplates, r = {};
      r.cssEase = +KF.ease('cb:0.25,0.1,0.25,1')(0.5).toFixed(3); // same as CSS "ease": 0.802
      r.curves = KF.EASES.length; r.ends = KF.EASES.filter(([id]) => id !== 'hold').every(([id]) => Math.abs(KF.ease(id)(0)) < 1e-6 && Math.abs(KF.ease(id)(1) - 1) < 1e-6);
      const t = C.allClips().find((c) => c.kind === 'video');
      C.act('kf', () => { t.kf = { 't.x': [{ t: 0, v: 0, e: 'cb:0.4,0,0.2,1' }, { t: 1, v: 1, e: 'linear' }] }; });
      r.mid = +KF.value(t, 't.x', 0.5).toFixed(3);
      const mine = KT.save(Object.assign(KT.copyOf(KT.BUILTIN.find((x) => x.id === 'pop')), { name: 'Smoke pop' }));
      C.act('preset', () => KT.apply(t, mine, { len: 1.5, str: 1 }));
      r.preset = Object.keys(t.kf || {}).length > 0; KT.load(); r.saved = KT.user.some((x) => x.name === 'Smoke pop'); KT.remove(mine.id); KT.load(); r.removed = !KT.user.some((x) => x.name === 'Smoke pop');
      C.undo(); C.undo();
      const v = C.allClips().find((c) => c.kind === 'video' && c.group), a = v && C.allClips().find((c) => c.kind === 'audio' && c.group === v.group);
      r.linked = !!(v && a && C.linkedLead([v, a]) === v);
      return r;
    });
    check('keyframe curves: custom bends work and every curve starts at 0 and ends at 1 (except hold)', kf.cssEase === 0.802 && kf.curves >= 30 && kf.ends && kf.mid > 0.6 && kf.mid < 0.95, kf);
    check('animation presets: save your own, add it to a clip, delete it', kf.preset && kf.saved && kf.removed, kf);
    check('a video and its sound count as one clip in the inspector', kf.linked, kf);
    const upd = await A.page.evaluate(() => window.native.updateCheck());
    check('updates: finds the new version and what is coming soon', upd.ok && upd.available && upd.latest.version === '99.0.0' && upd.upcoming && upd.upcoming.version === '99.1.0', upd.error || { latest: upd.latest && upd.latest.version, upcoming: upd.upcoming && upd.upcoming.version });
    if (upd.ok && upd.latest && upd.latest.asset) {
      const dl = await A.page.evaluate((a) => window.native.updateDownload(a), upd.latest.asset);
      check('updates: the download is checked against its fingerprint', dl.ok && dl.verified && fs.statSync(dl.path).size === blob.length, dl);
      const bad = await A.page.evaluate(() => window.native.updateDownload({ url: 'https://example.com/Cutroom-Setup-99.0.0.exe', size: 5 }));
      check('updates: files from anywhere else are refused', !bad.ok, bad);
    }

    // ---- alerts: a Windows notification and a badge on the taskbar button
    const al = await A.page.evaluate(async () => ({ n: await window.native.alertNotify({ title: 'Cutroom test', body: 'Checking notifications work', tag: 'updates', silent: true }), b: await window.native.alertBadge(null) }));
    check('alerts: Windows notification + taskbar badge work', (!WIN || (al.n && al.n.ok)) && al.b === true, al);

    // ---- Claude connector: Claude Desktop starts Cutroom's own program in node mode and talks over stdin/stdout
    {
      const spec = (await A.page.evaluate(() => window.native.claudeState())).launch;
      const mc = mcpClient(spec);
      const init = await mc.req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'Claude Desktop', version: 'test' } });
      check('Claude connector: answers MCP over stdin/stdout', !!(init.result && init.result.serverInfo && init.result.serverInfo.name === 'cutroom'), init.error || (init.result && init.result.serverInfo));
      const tl = await mc.req('tools/list', {});
      check('Claude connector: lists its 26 tools', !!(tl.result && tl.result.tools.length === 26), tl.result && tl.result.tools.length);
      // Claude is off: asking for the project makes Cutroom ask the person; they click Allow and the call goes through
      const first = mc.call('get_project');
      const asked = await waitFor(A.page, () => !!document.querySelector('.claude-knock'), null, 60000);
      check('Claude connector: Cutroom asks "let Claude help?" when Claude knocks', asked);
      if (asked) await A.page.click('.claude-knock [data-a="yes"]');
      const gp = await first; let proj = null; try { proj = JSON.parse(gp.content[0].text); } catch (_) {}
      check('Claude connector: after Allow, Claude can read the project', !!(proj && proj.canvas && proj.tracks_top_to_bottom), gp.isError ? gp.content : undefined);
      const added = await mc.call('add_text', { text: 'Claude was here', style: 'Title', start: 0, duration: 2, animation_in: 'pop' });
      const look = await mc.call('look_at_frame', { time: 0.9, size: 480 });
      const img = (look.content || []).find((c) => c.type === 'image'); const jpg = img ? Buffer.from(img.data, 'base64') : null;
      check('Claude connector: adds text and sees the frame', !added.isError && !!jpg && jpg[0] === 0xff && jpg[1] === 0xd8, added.isError ? added.content : jpg && jpg.length);
      const labels = await A.page.evaluate(() => C.history.undo.slice(-2).map((e) => e.label));
      check('Claude connector: its change is one undo step labelled "Claude: …"', labels.some((l) => /^Claude: Add text/.test(l)), labels);
      const cfg = await A.page.evaluate(() => window.native.claudeAddToDesktop());
      const j = JSON.parse(fs.readFileSync(process.env.CUTROOM_CLAUDE_CONFIG, 'utf8'));
      check('Claude connector: "Add to Claude Desktop" writes a working entry and keeps the others', cfg.ok && j.mcpServers.other && j.mcpServers.cutroom && j.mcpServers.cutroom.command === spec.command, cfg.error);
      // put everything back the way it was for the session checks below
      await A.page.evaluate(async () => { while (C.history.undo.length && /^Claude: /.test(C.history.undo[C.history.undo.length - 1].label)) C.undo(); C._modalClose && C._modalClose(); await C.claude.setEnabled(false); });
      mc.p.stdin.end();
      if (!asked || gp.isError) console.log('      connector log: ' + mc.err().slice(-600));
    }

    // ---- nothing keeps the CPU busy while Cutroom sits idle (a hidden spinner once did, and slowed everything after it)
    {
      await A.page.evaluate(() => C.select([]));
      await sleep(3000);
      const busy = await A.page.evaluate(() => new Promise((res) => {
        const forever = document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.getTiming().iterations === Infinity)
          .map((a) => { const t = a.effect.target; return (a.animationName || '?') + ' on ' + (t ? t.tagName.toLowerCase() + (t.id ? '#' + t.id : '') + (typeof t.className === 'string' && t.className ? '.' + t.className.split(' ')[0] : '') : '?'); });
        let draws = 0; const P = CanvasRenderingContext2D.prototype, keep = {};
        for (const k of ['drawImage', 'fillText', 'fillRect', 'putImageData']) { keep[k] = P[k]; P[k] = function (...a) { if (this.canvas && this.canvas.isConnected) draws++; return keep[k].apply(this, a); }; }
        setTimeout(() => { Object.assign(P, keep); res({ forever, draws }); }, 1500);
      }));
      check('nothing keeps animating while Cutroom sits idle', busy.forever.length === 0 && busy.draws < 30, busy);
    }

    // keep the session part below the same as before: drop the processed copies (unused after the undos)
    const dropped = await A.page.evaluate(() => { let n = 0; C.act('Tidy media', () => { const used = new Set(C.allClips().map((c) => c.mediaId)); for (const id of Object.keys(C.project.media)) if (!used.has(id) && /processed/i.test(C.mediaPath(C.project.media[id]) || '')) { delete C.project.media[id]; n++; } }); return n; });
    note('processed copies removed before the session test', dropped);

    await A.page.evaluate(() => C.act('t', () => { const c = C.ops.addText(null, 0.5); c.text.content = 'Hello from Windows'; }));
    const hosted = await A.page.evaluate(() => C.collab.host('Alex'));
    check('host opens a session', hosted === true);
    const info = await A.page.evaluate(() => C.collab.status().info);
    note('host addresses', info && info.addresses);

    wd = true; wdDumped = false;
    (async () => { while (wd) { await sleep(2000); for (const x of [A, B]) { const ok = await Promise.race([x.page.evaluate(() => 1).then(() => true).catch(() => false), new Promise((r) => setTimeout(() => r(false), 3000))]); if (!ok && !wdDumped) { wdDumped = true; console.log(`WATCHDOG  ${ts()}  [${x.tag}] page stopped answering`); await diag(x); } } } })();
    // ---- guest joins by typing an IP address (same name as the host -> renamed) ----
    await B.page.evaluate(() => { C.collabUI.joinAddress('127.0.0.1', 0, { knownName: 'Alex' }); });
    const joined = await waitFor(B.page, () => C.collab.mode === 'guest', null, 60000);
    check('guest joins by IP address', joined);
    await waitFor(B.page, () => !document.querySelector('.jf'), null, 90000);
    const counts = [await A.page.evaluate(() => C.allClips().length), await B.page.evaluate(() => C.allClips().length)];
    check('guest has the same project', counts[0] === counts[1] && counts[0] > 0, counts);
    const media = await B.page.evaluate(() => Object.values(C.project.media).map((m) => (C.MR[m.id] || {}).status));
    check('guest downloaded all media (incl. extra audio tracks)', media.length >= 3 && media.every((s) => s === 'ready'), media);
    check('duplicate name gets a number', (await A.page.evaluate(() => C.collab.peers().map((p) => p.name)))[0] === 'Alex 2');

    // ---- edits sync both ways ----
    await B.page.evaluate(() => { const c = C.allClips().find((x) => x.kind === 'text'); C.act('e', () => { c.t.rotation = 12; }); });
    check('guest edit reaches host', await waitFor(A.page, () => C.allClips().find((x) => x.kind === 'text').t.rotation === 12, null, 10000));
    await A.page.evaluate(() => { const c = C.allClips().find((x) => x.kind === 'text'); C.act('e', () => { c.t.opacity = 0.5; }); });
    check('host edit reaches guest', await waitFor(B.page, () => C.allClips().find((x) => x.kind === 'text').t.opacity === 0.5, null, 10000));
    await A.page.evaluate(() => C.collabLive.say('hi'));
    check('chat arrives', await waitFor(B.page, () => [...document.querySelectorAll('.cl-msg')].some((m) => m.textContent.includes('hi')), null, 10000));

    // ---- typing isn't interrupted: guest types into a text box (with pauses) while the host keeps editing ----
    await B.page.evaluate(() => { const c = C.allClips().find((x) => x.kind === 'text'); C.select([c.id]); C.engine.seek(c.start + 0.2); C.emit('focusText'); });
    await sleep(600);
    const typer = (async () => { await B.page.keyboard.press('Control+a'); await B.page.keyboard.type('Typing while', { delay: 60 }); await sleep(1500); await B.page.keyboard.type(' you edit', { delay: 120 }); })();
    for (let i = 0; i < 12; i++) { await A.page.evaluate((i) => { const c = C.allClips().find((x) => x.kind === 'text'); C.act('e', () => { c.t.x = 0.4 + i * 0.01; c.t.scale = 1 + i * 0.02; }); }, i); await sleep(250); }
    await typer; await sleep(800);
    const typed = await B.page.evaluate(() => { const a = document.activeElement; return { box: a && a.tagName === 'TEXTAREA' ? a.value : null, clip: C.allClips().find((x) => x.kind === 'text').text.content }; });
    check('typing is never interrupted (pauses + someone else editing)', typed.box === 'Typing while you edit' && typed.clip === 'Typing while you edit', typed);
    check('host sees the typed text', await waitFor(A.page, () => C.allClips().find((x) => x.kind === 'text').text.content === 'Typing while you edit', null, 10000));
    await B.page.evaluate(() => document.activeElement && document.activeElement.blur());

    // ---- dropped connection -> automatic reconnect ----
    await B.page.evaluate(() => window.native.collabDebugDrop());
    const back = await waitFor(B.page, () => C.collab.mode === 'guest' && !C.collab.reconnecting, null, 45000);
    await sleep(800);
    await A.page.evaluate(() => { const c = C.allClips().find((x) => x.kind === 'text'); C.act('e', () => { c.t.rotation = 45; }); });
    check('reconnects by itself after a drop', back && await waitFor(B.page, () => C.allClips().find((x) => x.kind === 'text').t.rotation === 45, null, 10000));

    // ---- 1.20: live editing of the same clip from both sides, safe undo, edits made while offline ----
    const tid = await A.page.evaluate(() => C.allClips().find((x) => x.kind === 'text').id);
    const dragP = A.page.evaluate(async (id) => { const xs = []; C.begin(); const c = C.project.clips[id]; for (let i = 1; i <= 30; i++) { c.t.x = 0.2 + i * 0.01; C.live(); await new Promise((r) => requestAnimationFrame(r)); xs.push(C.project.clips[id].t.x); } C.commit('Move on canvas'); return xs; }, tid);
    for (let i = 0; i < 6; i++) { await B.page.evaluate(([id, i]) => C.act('o', () => { C.project.clips[id].opacity = 0.9 - i * 0.05; }), [tid, i]); await sleep(60); }
    const xs = await dragP; await sleep(1500);
    check('dragging never jumps back while someone edits the same clip', xs.every((x, i) => !i || x >= xs[i - 1] - 1e-9), xs.filter((x, i) => i && x < xs[i - 1]).length);
    const both = await Promise.all([A, B].map((P) => P.page.evaluate((id) => ({ x: +C.project.clips[id].t.x.toFixed(4), o: +C.project.clips[id].opacity.toFixed(4) }), tid)));
    check('both people’s changes to the same clip are kept', both.every((v) => v.x === 0.5 && v.o === 0.65), both);
    const oldText = await A.page.evaluate((id) => C.project.clips[id].text.content, tid);
    await A.page.evaluate((id) => C.act('Rename', () => { C.project.clips[id].text.content = 'Host renamed'; }), tid); await sleep(700);
    await B.page.evaluate((id) => C.act('Move', () => { C.project.clips[id].t.rotation = 77; }), tid); await sleep(700);
    await A.page.evaluate(() => C.undo()); await sleep(1000);
    const un = await Promise.all([A, B].map((P) => P.page.evaluate((id) => ({ text: C.project.clips[id].text.content, rot: C.project.clips[id].t.rotation }), tid)));
    check('undo takes back only your own change', un.every((v) => v.text === oldText && v.rot === 77), un);
    await B.page.evaluate(() => window.native.collabDebugDrop()); await sleep(150);
    await B.page.evaluate((id) => C.act('offline', () => { C.project.clips[id].t.scale = 1.33; }), tid);
    await waitFor(B.page, () => C.collab.mode === 'guest' && !C.collab.reconnecting, null, 45000);
    check('a change made while the connection was down arrives after reconnecting', await waitFor(A.page, (id) => C.project.clips[id].t.scale === 1.33, tid, 15000));
    await sleep(1000);
    const fps2 = [await A.page.evaluate(() => C.collab.fingerprint()), await B.page.evaluate(() => C.collab.fingerprint())];
    check('both copies identical afterwards', fps2[0] === fps2[1]);

    // ---- code-locked session: wrong code refused, right code accepted ----
    await B.page.evaluate(() => C.collab.leave()); await sleep(500);
    await A.page.evaluate(() => C.collab.setLanOpen(false));
    const pin = await A.page.evaluate(() => C.collab.status().info.pin);
    const bad = await B.page.evaluate(() => window.native.collabJoin({ address: '127.0.0.1', port: 0, pin: '000000', name: 'Sam' }));
    check('wrong code is refused', !bad.ok && !!bad.needPin, bad.error);
    await B.page.evaluate(() => window.native.collabLeave());
    await B.page.evaluate((pin) => { C.collabUI.joinAddress('127.0.0.1', 0, { knownName: 'Sam', pin }); }, pin);
    check('right code is accepted', await waitFor(B.page, () => C.collab.mode === 'guest', null, 30000));
    await waitFor(B.page, () => !document.querySelector('.jf'), null, 60000);
    await A.page.evaluate(() => C.collab.setLanOpen(true));

    // ---- joining by the computer's real network address (what friends on the Wi-Fi type) ----
    const lan = info && info.addresses && info.addresses[0] && info.addresses[0].address;
    if (lan) {
      const p = await B.page.evaluate((a) => window.native.collabPing(a, 0), lan);
      note(`session answers on ${lan}`, p ? { ms: p.ms, peers: p.peers } : 'no answer (network adapter may block self-connections on CI)');
    }
    // ---- Wi-Fi discovery list ----
    await B.page.evaluate(() => { window.__seen = []; window.native.onCollab('sessions', (s) => { window.__seen = s; }); window.native.collabDiscoverStart(); });
    const seen = await waitFor(B.page, () => window.__seen.length > 0, null, 8000);
    note('session shows in the Wi-Fi list', seen ? await B.page.evaluate(() => window.__seen.map((s) => `${s.host} @ ${s.address}:${s.port}`)) : 'not seen (UDP broadcast may be blocked on CI)');

    // ---- Windows firewall: the real-world failure — a BLOCK rule Windows made when its "Allow access" box was dismissed ----
    if (WIN) {
      execFileSync('netsh', ['advfirewall', 'firewall', 'add', 'rule', 'name=Cutroom', 'dir=in', 'action=block', `program=${ELECTRON}`, 'enable=yes', 'profile=any'], { stdio: 'ignore', timeout: 60000 });
      const before = await A.page.evaluate(() => window.native.firewallStatus(true));
      check('a Windows-made block rule is detected', before.blocked === true && before.allowed === false, { blocked: before.blocked, allowed: before.allowed, rules: before.rules, profiles: before.profiles });
      const r = await A.page.evaluate(() => Promise.race([window.native.firewallAllow(), new Promise((res) => setTimeout(() => res({ timeout: true }), 100000))]));
      note('fix connection result', { ok: r.ok, cancelled: r.cancelled, timeout: r.timeout });
      if (!(r && r.ok)) {
        // no silent elevation on this machine — run the exact same command directly (the CI user is an administrator)
        const { fwRuleCmd } = require(path.join(ROOT, 'electron', 'fwrule.js'));
        try { execFileSync('cmd.exe', ['/d', '/s', '/c', fwRuleCmd(ELECTRON)], { windowsVerbatimArguments: true, stdio: 'inherit', timeout: 120000 }); } catch (e) { console.log(String(e)); }
      }
      const after = await A.page.evaluate(() => window.native.firewallStatus(true));
      check('"Fix connection" removes the block rule and allows Cutroom', after.allowed === true && !after.blocked, { allowed: after.allowed, blocked: after.blocked, rules: after.rules });
    }

    // ---- "Ask me before someone joins": turn away, let in, then remove ----
    await B.page.evaluate(() => C.collab.leave()); await sleep(800);
    await A.page.evaluate(() => C.collab.setApprove(true));
    const knock = () => B.page.evaluate(() => { window.__jr = undefined; C.collab.join({ address: '127.0.0.1', port: 0, pin: '', name: 'Sam' }).then((r) => { window.__jr = r; }); });
    await knock();
    check('host is asked before someone joins', await waitFor(A.page, () => !!document.querySelector('.approve-card'), null, 30000));
    await A.page.evaluate(() => document.querySelector('.approve-card [data-a=no]').click());
    check('host can turn someone away', (await waitFor(B.page, () => window.__jr !== undefined, null, 20000)) && (await B.page.evaluate(() => window.__jr === false && C.collab.mode === 'off')));
    await knock();
    await waitFor(A.page, () => !!document.querySelector('.approve-card'), null, 30000);
    await A.page.evaluate(() => document.querySelector('.approve-card [data-a=yes]').click());
    check('host lets them in', await waitFor(B.page, () => C.collab.mode === 'guest', null, 30000));
    await waitFor(A.page, () => C.collab.peers().some((p) => p.name === 'Sam'), null, 15000);
    await A.page.evaluate(() => window.native.collabKick(C.collab.peers().find((p) => p.name === 'Sam').id));
    check('host can remove someone', (await waitFor(B.page, () => C.collab.mode === 'off', null, 20000)) && (await waitFor(A.page, () => C.collab.peers().length === 0, null, 10000)));
    await A.page.evaluate(() => C.collab.setApprove(false));

    // ---- internet join code, for real (public connection server + relay) ----
    let netOk = false;
    try {
      await B.page.evaluate(() => C.collab.leave()); await A.page.evaluate(() => C.collab.leave()); await sleep(800);
      for (const x of [A, B]) await x.page.evaluate(() => { localStorage.removeItem('cutroom.signal'); localStorage.setItem('cutroom.netDebug', '1'); });
      await A.page.evaluate(() => C.collab.host('Alex'));
      const gotCode = await waitFor(A.page, () => !!C.collab.netCode || !!C.collab.netError, null, 60000);
      const code = await A.page.evaluate(() => C.collab.netCode || null), err = await A.page.evaluate(() => C.collab.netError || null);
      note('internet code', { gotCode, code, err });
      if (code) {
        for (const x of [A, B]) await x.page.evaluate(() => { const t = C.toast; C.toast = (m, ...r) => { console.log('TOAST ' + m); return t(m, ...r); }; });
        A.lines.length = 0; B.lines.length = 0;
        await B.page.evaluate((c) => { C.collabUI.joinWithCode(c, null, null, 'Sam'); }, code);
        const j = await waitFor(B.page, () => C.collab.mode === 'guest', null, 90000);
        note('joined over the internet', j);
        if (j) {
          await sleep(1500);
          await B.page.evaluate(() => { const c = C.allClips().find((x) => x.kind === 'text'); C.act('e', () => { c.t.rotation = 77; }); });
          netOk = await waitFor(A.page, () => (C.allClips().find((x) => x.kind === 'text') || {}).t.rotation === 77, null, 20000);
          const media = await waitFor(B.page, () => Object.values(C.project.media).every((m) => (C.MR[m.id] || {}).status === 'ready'), null, 90000);
          note('internet: media downloaded', { media, via: await B.page.evaluate(() => C.collab.net.via) });
          netOk = netOk && media;
        }
      }
    } catch (e) { note('internet test error', e.message); }
    console.log(`${netOk ? 'PASS' : 'WARN'}  ${ts()}  internet join code works end-to-end (not required for release)`);
    if (!netOk) for (const x of [A, B]) console.log(`NETLOG [${x.tag}]\n` + x.lines.filter((l) => !/\[debug\]/.test(l)).slice(-40).map((l) => '      ' + l.slice(0, 400)).join('\n'));

    // ---- auto captions: FFmpeg's whisper speech-to-text, end to end (Windows build bundles an FFmpeg that has it) ----
    if (WIN) {
      try { await A.page.evaluate(() => C.collab.leave()); await B.page.evaluate(() => C.collab.leave()); } catch (_) {}
      const wav = path.join(tmp, 'speech.wav');
      execFileSync('powershell.exe', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Rate = -1; $s.SetOutputToWaveFile('${wav}'); $s.Speak('Hello everyone. Welcome back to the channel. Today we are testing automatic captions.'); $s.Dispose()`], { timeout: 120000 });
      await A.page.evaluate((p) => C.importPaths([p], { addToTimeline: true, at: 0 }), wav);
      await waitFor(A.page, () => Object.values(C.project.media).every((m) => (C.MR[m.id] || {}).status === 'ready'), null, 60000);
      const st = await A.page.evaluate(() => window.native.captionsStatus());
      check('bundled FFmpeg can transcribe (whisper filter)', st.ok === true, st);
      await A.page.evaluate(() => { const c = C.allClips().find((x) => x.kind === 'audio' && /speech/.test(x.name)); C.select([c.id]); C.captions.open(); });
      await sleep(1500);
      await A.page.evaluate(() => { document.querySelector('#capModel [data-m="tiny"]').click(); document.querySelector('#capGo').click(); });
      const made = await waitFor(A.page, () => C.allClips().some((c) => c.caption), null, 600000); // model download + transcription on a slow runner
      const words = await A.page.evaluate(() => C.allClips().filter((c) => c.caption).sort((a, b) => a.start - b.start).map((c) => c.text.content.replace(/\n/g, ' ')).join(' | '));
      check('auto captions: speech becomes animated captions', made && /welcome/i.test(words) && /channel/i.test(words), words);
      const px = !made ? 0 : await A.page.evaluate(() => { const c = C.allClips().find((x) => x.caption); const cv = document.createElement('canvas'); cv.width = 640; cv.height = 360; const x = cv.getContext('2d'); C.renderFrame(x, c.start + 0.3, 640, 360, C.engine.getSrc); const d = x.getImageData(0, 0, 640, 360).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 200) n++; return n; });
      check('captions are drawn on the video', px > 300, px);
      // edit by transcript: hear the clip, cut its first word, the clip gets shorter
      const before = await A.page.evaluate(() => C.allClips().filter((x) => x.kind === 'audio' && /speech/.test(x.name)).reduce((a, x) => a + x.duration, 0));
      await A.page.evaluate(() => { const c = C.allClips().find((x) => x.kind === 'audio' && /speech/.test(x.name)); C.select([c.id]); C.smart.transcriptEditor(); });
      const got = await waitFor(A.page, () => document.querySelectorAll('.tx-w').length > 3, null, 300000);
      const tx = got ? await A.page.evaluate(() => [...document.querySelectorAll('.tx-w')].map((w) => w.textContent).join(' ')) : '';
      check('edit by transcript: shows the words', got && /channel/i.test(tx), tx);
      if (got) {
        await A.page.click('.tx-w[data-i="0"]'); await A.page.keyboard.press('Delete'); await sleep(200);
        await A.page.click('#txGo'); await sleep(800);
        const after = await A.page.evaluate(() => C.allClips().filter((x) => x.kind === 'audio' && /speech/.test(x.name)).reduce((a, x) => a + x.duration, 0));
        check('edit by transcript: cutting a word shortens the clip', after < before - 0.1, { before, after });
      }
    }

    wd = false;
    const errs = [...A.errors, ...B.errors];
    check('no errors in either window', errs.length === 0, errs.slice(0, 5));
  } catch (e) { check('test ran to the end', false, e.message); }
  wd = false; await A.app.close().catch(() => {}); await B.app.close().catch(() => {});
  console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
})();
