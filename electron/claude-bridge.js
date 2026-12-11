// Cutroom — the bridge that lets Claude (or any MCP app) help edit.
// A tiny web server that only listens on this computer (127.0.0.1) and only answers requests that carry a secret
// token. The token and port are written to a file in Cutroom's own settings folder, where only this Windows user can
// read them. The MCP server (electron/mcp-server.js, run by Claude Desktop / Claude Code) reads that file and forwards
// Claude's tool calls here; Cutroom's window carries them out and every change is one undo step.
const http = require('http');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');

function create({ app, ipcMain, getWin, userDir }) {
  const prefsFile = () => path.join(userDir(), 'claude.json');
  const bridgeFile = () => path.join(userDir(), 'claude-bridge.json');
  const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return d; } };
  let prefs = Object.assign({ enabled: false, mode: 'edit' }, readJSON(prefsFile(), {}));
  const savePrefs = () => { try { fs.writeFileSync(prefsFile(), JSON.stringify(prefs, null, 2)); } catch (_) {} };
  let server = null, port = 0, token = null;
  const pending = new Map(); // call id -> { resolve, timer }
  let seq = 0;
  const clients = new Map(); // client name -> last seen
  const send = (ch, ...a) => { const w = getWin(); if (w && !w.isDestroyed()) w.webContents.send(ch, ...a); };
  // the window's page has to be loaded (and its Claude handlers set up) before calls are passed on
  let rendererReady = false;
  const failPending = (text) => { for (const [, p] of pending) { clearTimeout(p.timer); p.resolve({ isError: true, content: [{ type: 'text', text }] }); } pending.clear(); };
  app.on('browser-window-created', (_e, w) => {
    w.webContents.on('did-start-loading', () => { if (w === getWin()) { rendererReady = false; failPending('Cutroom reloaded its window — try again.'); } });
  });
  ipcMain.on('claude:ready', () => { rendererReady = true; checkKnock(); });
  // Claude is asking the person something: flash Cutroom on the taskbar if they're in another window
  ipcMain.on('claude:flash', () => { const w = getWin(); if (w && !w.isDestroyed() && !w.isFocused()) w.flashFrame(true); });

  function writeBridge(obj) {
    const f = bridgeFile();
    try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', JSON.stringify(obj), { mode: 0o600 }); fs.renameSync(f + '.tmp', f); } catch (e) { console.warn('claude bridge file', e.message); }
  }

  function start() {
    if (server) return Promise.resolve(port);
    token = crypto.randomBytes(32).toString('hex');
    return new Promise((resolve) => {
      const s = http.createServer(handle);
      s.on('error', (e) => { console.warn('claude bridge', e.message); server = null; resolve(0); });
      s.listen(0, '127.0.0.1', () => {
        server = s; port = s.address().port;
        writeBridge({ app: 'Cutroom', version: app.getVersion(), port, token, pid: process.pid, started: Date.now() });
        send('claude:status', { event: 'state' });
        resolve(port);
      });
    });
  }
  function stop() {
    if (server) { try { server.close(); } catch (_) {} }
    server = null; port = 0; token = null;
    // leave a note so Claude can say "turned off in Cutroom" instead of trying to open Cutroom
    writeBridge({ app: 'Cutroom', version: app.getVersion(), disabled: true, pid: process.pid });
    failPending('Claude was turned off in Cutroom.');
    send('claude:status', { event: 'state' });
  }

  const sameToken = (h) => {
    const m = /^Bearer\s+([0-9a-f]{64})$/i.exec(h || ''); if (!m || !token) return false;
    const a = Buffer.from(m[1].toLowerCase()), b = Buffer.from(token);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  };
  // a refused request may still have an unread body on the socket, so never let it be reused
  function reply(res, code, obj) { const body = JSON.stringify(obj); const hd = { 'content-type': 'application/json', 'cache-control': 'no-store' }; if (code >= 400) hd.connection = 'close'; res.writeHead(code, hd); res.end(body); }

  function handle(req, res) {
    // only this computer, only our own address (stops web pages using DNS tricks), only with the token
    const ra = req.socket.remoteAddress || '';
    if (!/^(127\.|::1$|::ffff:127\.)/.test(ra)) return reply(res, 403, { error: 'forbidden' });
    const host = String(req.headers.host || '');
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) return reply(res, 403, { error: 'forbidden' });
    if (req.headers.origin) return reply(res, 403, { error: 'forbidden' });
    if (!sameToken(req.headers.authorization)) return reply(res, 401, { error: 'unauthorized' });
    if (req.method !== 'POST') return reply(res, 405, { error: 'POST only' });
    let body = '';
    req.on('data', (d) => { body += d; if (body.length > 2e6) { req.destroy(); } });
    req.on('end', async () => {
      let msg; try { msg = JSON.parse(body || '{}'); } catch (_) { return reply(res, 400, { error: 'bad json' }); }
      const client = String(msg.client || 'Claude').slice(0, 60);
      if (req.url === '/hello') { clients.set(client, Date.now()); send('claude:status', { event: 'hello', client }); return reply(res, 200, { ok: true, app: 'Cutroom', version: app.getVersion(), mode: prefs.mode }); }
      if (req.url === '/bye') { clients.delete(client); send('claude:status', { event: 'bye', client }); return reply(res, 200, { ok: true }); }
      if (req.url !== '/call') return reply(res, 404, { error: 'not found' });
      const w = getWin();
      if (!w || w.isDestroyed() || !rendererReady) return reply(res, 503, { error: 'Cutroom is still starting — try again in a moment' });
      clients.set(client, Date.now());
      const id = ++seq;
      const result = await new Promise((resolve) => {
        const timer = setTimeout(() => { pending.delete(id); resolve({ isError: true, content: [{ type: 'text', text: 'Cutroom took too long to answer. It may be busy (exporting, or waiting for the person) — try again.' }] }); }, 10 * 60e3);
        pending.set(id, { resolve, timer });
        w.webContents.send('claude:call', { id, tool: String(msg.tool || ''), args: msg.args && typeof msg.args === 'object' ? msg.args : {}, client });
      });
      reply(res, 200, result);
    });
  }

  ipcMain.on('claude:result', (_e, r) => {
    const p = r && pending.get(r.id); if (!p) return;
    pending.delete(r.id); clearTimeout(p.timer);
    p.resolve({ content: Array.isArray(r.content) ? r.content : [{ type: 'text', text: String(r.text || '') }], isError: !!r.isError });
  });

  // ---------- how Claude starts the connector ----------
  function launchSpec() {
    const packaged = app.isPackaged;
    const script = packaged ? path.join(process.resourcesPath, 'mcp', 'cutroom-mcp.js') : path.join(__dirname, 'mcp-server.js');
    const env = { ELECTRON_RUN_AS_NODE: '1', CUTROOM_BRIDGE: bridgeFile() };
    if (!packaged) env.CUTROOM_APP_DIR = app.getAppPath();
    if (process.env.CUTROOM_USER_DATA) env.CUTROOM_USER_DATA = process.env.CUTROOM_USER_DATA;
    return { command: process.execPath, args: [script], env };
  }

  // Claude Desktop's settings file. On Windows it is in %APPDATA%\Claude; the Microsoft Store version of Claude keeps
  // its own copy under %LOCALAPPDATA%\Packages\Claude_…\LocalCache\Roaming\Claude, so both are kept up to date.
  function desktopConfigs() {
    if (process.env.CUTROOM_CLAUDE_CONFIG) return [process.env.CUTROOM_CLAUDE_CONFIG];
    const out = [];
    if (process.platform === 'win32') {
      const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
      out.push(path.join(appData, 'Claude', 'claude_desktop_config.json'));
      const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
      try {
        for (const d of fs.readdirSync(path.join(local, 'Packages'))) if (/^Claude_/i.test(d)) {
          const lc = path.join(local, 'Packages', d, 'LocalCache', 'Roaming', 'Claude');
          if (fs.existsSync(path.join(local, 'Packages', d, 'LocalCache'))) out.push(path.join(lc, 'claude_desktop_config.json'));
        }
      } catch (_) {}
    } else if (process.platform === 'darwin') out.push(path.join(os.homedir(), 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json'));
    else out.push(path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'Claude', 'claude_desktop_config.json'));
    return out;
  }
  function desktopInstalled() {
    if (process.env.CUTROOM_CLAUDE_CONFIG) return true;
    const cfgDirs = desktopConfigs().map((f) => path.dirname(f));
    if (cfgDirs.some((d) => fs.existsSync(d))) return true;
    if (process.platform === 'win32') { const local = process.env.LOCALAPPDATA || ''; return !!local && (fs.existsSync(path.join(local, 'AnthropicClaude')) || fs.existsSync(path.join(local, 'Programs', 'Claude'))); }
    if (process.platform === 'darwin') return fs.existsSync('/Applications/Claude.app');
    return false;
  }
  function desktopStatus() {
    const files = desktopConfigs();
    const s = launchSpec();
    const entries = files.map((f) => { const j = readJSON(f, null); return j && j.mcpServers && j.mcpServers.cutroom; }).filter(Boolean);
    const current = entries.length > 0 && entries.every((e) => e.command === s.command && JSON.stringify(e.args) === JSON.stringify(s.args));
    return { installed: desktopInstalled(), added: entries.length > 0, current, files };
  }
  function writeDesktop(remove = false) {
    const files = desktopConfigs(); const done = [];
    for (const [i, f] of files.entries()) {
      if (i > 0 && !fs.existsSync(path.dirname(f))) continue;
      let j = {};
      if (fs.existsSync(f)) {
        const raw = fs.readFileSync(f, 'utf8');
        if (raw.trim()) { try { j = JSON.parse(raw); } catch (_) { return { ok: false, error: `Claude's settings file has a mistake in it, so Cutroom didn't change it: ${f}` }; } }
        if (!j || typeof j !== 'object' || Array.isArray(j)) return { ok: false, error: `Claude's settings file isn't in the expected format: ${f}` };
        try { fs.copyFileSync(f, f.replace(/\.json$/i, '') + '.before-cutroom.json'); } catch (_) {}
      } else if (remove) continue;
      j.mcpServers = j.mcpServers && typeof j.mcpServers === 'object' ? j.mcpServers : {};
      if (remove) delete j.mcpServers.cutroom; else j.mcpServers.cutroom = launchSpec();
      try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', JSON.stringify(j, null, 2)); fs.renameSync(f + '.tmp', f); done.push(f); }
      catch (e) { return { ok: false, error: `Couldn't write ${f}: ${e.message}` }; }
    }
    return { ok: true, files: done };
  }

  const q = (s) => (/[\s"]/.test(s) ? `"${s.replace(/"/g, '\\"')}"` : s);
  function state() {
    const s = launchSpec();
    const envFlags = Object.entries(s.env).map(([k, v]) => `-e ${k}=${q(v)}`).join(' ');
    return {
      enabled: prefs.enabled, mode: prefs.mode, running: !!server, port, ready: rendererReady,
      clients: [...clients.entries()].map(([name, at]) => ({ name, at })),
      launch: s, desktop: desktopStatus(), platform: process.platform,
      claudeCode: `claude mcp add cutroom --scope user ${envFlags} -- ${q(s.command)} ${q(s.args[0])}`,
      json: JSON.stringify({ mcpServers: { cutroom: s } }, null, 2),
    };
  }

  // Claude asked for Cutroom while it was closed or switched off: the connector leaves a note and opens Cutroom,
  // and Cutroom asks the person whether to let Claude in
  const knockFile = () => path.join(userDir(), 'claude-knock.json');
  function checkKnock() {
    if (!rendererReady) return;
    const k = readJSON(knockFile(), null); if (!k) return;
    try { fs.unlinkSync(knockFile()); } catch (_) {}
    if (!k.at || Math.abs(Date.now() - k.at) > 120000 || server) return;
    const w = getWin();
    if (w && !w.isDestroyed()) { if (w.isMinimized()) w.restore(); w.show(); w.focus(); if (!w.isFocused()) w.flashFrame(true); }
    send('claude:status', { event: 'knock', client: String(k.client || 'Claude').slice(0, 60) });
  }
  app.on('second-instance', () => setTimeout(checkKnock, 100));

  ipcMain.handle('claude:state', () => state());
  ipcMain.handle('claude:setEnabled', async (_e, on) => { prefs.enabled = !!on; savePrefs(); if (on) await start(); else stop(); return state(); });
  ipcMain.handle('claude:setMode', (_e, mode) => { if (['look', 'ask', 'edit'].includes(mode)) { prefs.mode = mode; savePrefs(); } return state(); });
  ipcMain.handle('claude:addToDesktop', async () => { const r = writeDesktop(false); if (r.ok && !prefs.enabled) { prefs.enabled = true; savePrefs(); await start(); } return Object.assign(r, { state: state() }); });
  ipcMain.handle('claude:removeFromDesktop', () => Object.assign(writeDesktop(true), { state: state() }));

  app.whenReady().then(() => { if (prefs.enabled) start(); });
  // on quit the file goes (so Claude knows to open Cutroom next time), unless Claude is turned off (then the note stays)
  app.on('will-quit', () => { if (server) { try { server.close(); } catch (_) {} } if (prefs.enabled) { try { fs.unlinkSync(bridgeFile()); } catch (_) {} } });
  return { start, stop, state, prefs: () => prefs };
}

module.exports = { create };
