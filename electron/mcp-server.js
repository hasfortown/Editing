// Cutroom MCP server — lets Claude (Claude Desktop, Claude Code or any MCP app) help edit in Cutroom.
// Claude starts this file with Cutroom's own program in "Node mode" (ELECTRON_RUN_AS_NODE=1), so nothing else needs
// installing. It speaks MCP over stdin/stdout and forwards each tool call to the open Cutroom window through a bridge
// that only listens on this computer and needs a secret token (see claude-bridge.js). No dependencies on purpose.
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const { spawn } = require('child_process');

const VERSION = (() => { for (const f of [path.join(__dirname, 'version.json'), path.join(__dirname, '..', 'package.json'), path.join(__dirname, '..', 'app.asar', 'package.json')]) { try { return JSON.parse(fs.readFileSync(f, 'utf8')).version; } catch (_) {} } return '0'; })();
const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const log = (...a) => { try { process.stderr.write('[cutroom-mcp] ' + a.join(' ') + '\n'); } catch (_) {} };

// ---------- the tools Claude can use ----------
const num = (description, extra = {}) => Object.assign({ type: 'number', description }, extra);
const str = (description, extra = {}) => Object.assign({ type: 'string', description }, extra);
const ids = (description) => ({ type: 'array', items: { type: 'string' }, description });
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const RO = { readOnlyHint: true, openWorldHint: false };
const ED = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
const PROPS = ['x', 'y', 'scale', 'rotation', 'opacity', 'volume', 'blur', 'text_size'];

const TOOLS = [
  { name: 'get_project', title: 'Look at the project', annotations: RO,
    description: 'Overview of the project open in Cutroom: canvas size, frame rate and length; every track with its clips (id, kind, name, start/end in seconds, text, effects, animation, linked sound); imported media files; markers; the playhead and the selected clips. Call this first, and again after big changes.',
    inputSchema: obj({}) },
  { name: 'get_clip', title: 'Look at one clip', annotations: RO,
    description: 'Everything about one clip: position, size, rotation, opacity, volume, speed, fades, text and its style, effects with their settings, filter, transition, entrance/exit animation and keyframes (times are seconds from the start of the clip).',
    inputSchema: obj({ clip_id: str('Clip id from get_project') }, ['clip_id']) },
  { name: 'look_at_frame', title: 'See a frame of the video', annotations: RO,
    description: 'Renders one frame of the edit exactly as it will be exported (video, text, effects, animation) and returns it as an image, so you can see what the person sees. Use it to check placement, readability and style after making changes.',
    inputSchema: obj({ time: num('Timeline time in seconds. Default: the playhead.'), size: num('Longest side of the image in pixels, 320-1280. Default 768.') }) },
  { name: 'get_transcript', title: 'Hear what is said', annotations: RO,
    description: "The words spoken in a video or audio clip, each with its start and end on the timeline (seconds). Uses Cutroom's own speech-to-text on this computer (nothing is uploaded). The first time can take a while (the speech model may need downloading, then Cutroom listens); if it isn't ready yet you are told how far along it is — call again a little later. Great for cutting filler words or mistakes with cut_ranges, or placing titles on cue.",
    inputSchema: obj({ clip_id: str('A video or audio clip with speech'), language: str('Language code like en, es, fr, de, or auto. Default en.') }, ['clip_id']) },
  { name: 'find_pauses', title: 'Find pauses in speech', annotations: RO,
    description: 'Finds the silent pauses in speech clips (timeline seconds). Pass the result to cut_ranges to make a tight jump-cut edit.',
    inputSchema: obj({ clip_ids: ids('Clips with speech. Default: the selected clips, or every clip with sound.'), min_pause: num('Only pauses at least this long, in seconds. Default 0.5.'), keep: num('Seconds of quiet to keep either side of a cut so speech is not clipped. Default 0.12.'), room: str('How noisy the recording is.', { enum: ['quiet', 'normal', 'noisy'] }) }) },
  { name: 'list_options', title: 'List what is available', annotations: RO,
    description: 'Lists names you can use: animation_presets (for animate_clip), curves (keyframe curves), clip_animations (entrance/exit animations for update_clip), text_styles (for add_text), filters (for apply_filter), effects (for add_effect, with their settings), transitions (for set_transition), fonts, speed_ramps (for update_clip speed_ramp), edit_styles (for apply_edit_style).',
    inputSchema: obj({ kind: str('What to list', { enum: ['animation_presets', 'curves', 'clip_animations', 'text_styles', 'filters', 'effects', 'transitions', 'fonts', 'speed_ramps', 'edit_styles'] }) }, ['kind']) },
  { name: 'import_media', title: 'Import files', annotations: ED,
    description: 'Imports video, audio or image files from this computer into the project (full paths). Optionally puts them on the timeline one after another.',
    inputSchema: obj({ paths: { type: 'array', items: { type: 'string' }, description: 'Full file paths' }, add_to_timeline: { type: 'boolean', description: 'Also place them on the timeline. Default false.' }, at: num('Timeline time to place them at. Default: the playhead.') }, ['paths']) },
  { name: 'add_to_timeline', title: 'Put media on the timeline', annotations: ED,
    description: 'Places an imported media file (id from get_project) on the timeline. Video gets its sound on a linked audio layer. Finds a free track if the spot is taken.',
    inputSchema: obj({ media_id: str('Media id from get_project'), start: num('Timeline time in seconds. Default: the playhead.'), track_id: str('Preferred track id') }, ['media_id']) },
  { name: 'add_text', title: 'Add text', annotations: ED,
    description: 'Adds a text clip (title, caption, label or call-to-action) on a layer above the video.',
    inputSchema: obj({ text: str('The words. Use \\n for a new line.'), start: num('Timeline seconds. Default: the playhead.'), duration: num('Seconds. Default 4.'), style: str('A text style name from list_options text_styles'),
      size: num('Font size in pixels on a 1080p canvas (title ~120, subtitle ~64).'), color: str('Text colour, like #ffffff'), font: str('Font name, e.g. Segoe UI, Arial, Impact'), x: num('Horizontal centre, 0 (left) to 1 (right). Default 0.5.'), y: num('Vertical centre, 0 (top) to 1 (bottom). Default 0.5.'),
      animation_in: str('Entrance animation id from list_options clip_animations'), animation_out: str('Exit animation id') }, ['text']) },
  { name: 'update_clip', title: 'Change a clip', annotations: ED,
    description: 'Changes one clip. Only the settings you pass change. Settings: start, duration, track_id, source_in (seconds into the source file), speed, speed_ramp (a curve from list_options speed_ramps, e.g. velocity; "none" removes it; keeps the same footage so the clip length changes), volume (1 = normal, 0-2), muted, opacity (0-1), x, y (centre, 0-1 of the frame), scale (1 = fit), rotation (degrees), flip_h, flip_v, fade_in, fade_out (seconds), animation_in, animation_out, animation_length, name, label_color; for text clips: text, font, size, color, bold, italic, align (left/center/right), outline_color, outline_width, background_color, background_opacity, uppercase, line_height, letter_spacing; for colour clips: color.',
    inputSchema: obj({ clip_id: str('Clip id'), changes: { type: 'object', description: 'Settings to change, e.g. {"start": 2.5, "volume": 0.6, "text": "Hello"}' } }, ['clip_id', 'changes']) },
  { name: 'split_clip', title: 'Split a clip', annotations: ED,
    description: 'Splits a clip in two at a timeline time (its linked sound too). Returns the id of the new second part.',
    inputSchema: obj({ clip_id: str('Clip id'), time: num('Timeline seconds, inside the clip') }, ['clip_id', 'time']) },
  { name: 'delete_clips', title: 'Delete clips', annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    description: 'Removes clips from the timeline (the person can undo). With close_gaps, later clips on the same tracks slide left to fill the space.',
    inputSchema: obj({ clip_ids: ids('Clip ids'), close_gaps: { type: 'boolean', description: 'Slide later clips left. Default false.' } }, ['clip_ids']) },
  { name: 'cut_ranges', title: 'Cut out stretches of time', annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    description: 'Removes stretches of time from clips — pauses, mistakes, filler words. Everything after slides left; linked sound, captions and markers stay in sync. Pass the speech clips in clip_ids (music on other layers then just moves along). One undo step.',
    inputSchema: obj({ ranges: { type: 'array', items: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 }, description: 'List of [start, end] in timeline seconds' }, clip_ids: ids('Clips to cut. Default: every video/audio clip the ranges touch.') }, ['ranges']) },
  { name: 'animate_clip', title: 'Animate with a preset', annotations: ED,
    description: 'Adds a ready-made keyframe animation to a clip (e.g. Pop, Zoom in, Ken Burns drift, Camera shake, Fade audio out). Names from list_options animation_presets.',
    inputSchema: obj({ clip_id: str('Clip id'), preset: str('Preset name or id'), length: num('Speed: 0.25 (fast) to 3 (slow). Default 1.'), strength: num('0 to 2. Default 1.') }, ['clip_id', 'preset']) },
  { name: 'set_keyframes', title: 'Set keyframes', annotations: ED,
    description: 'Animates one property of a clip with keyframes, replacing any it had. Times are seconds from the start of the clip. Each keyframe can have a curve (how it moves to the next one): linear, sine, inout, out, in, back, bounce, elastic, spring, hold… (list_options curves) or a custom "cb:x1,y1,x2,y2" bezier. An empty list removes the animation.',
    inputSchema: obj({ clip_id: str('Clip id'), property: str('What to animate', { enum: PROPS }), keyframes: { type: 'array', items: obj({ time: num('Seconds from the clip start'), value: num('x/y 0-1, scale 1 = fit, rotation degrees, opacity 0-1, volume 0-2, blur 0-100, text_size pixels'), curve: str('Curve to the next keyframe') }, ['time', 'value']) } }, ['clip_id', 'property', 'keyframes']) },
  { name: 'apply_edit_style', title: 'Apply an edit style', annotations: ED,
    description: 'Turns clips into a short-form edit in one undo step: finds the beat in the music (beat markers), puts speed ramps on the video clips, quick transitions between them, and adds an effect clip on top whose hits land on the beat. Styles from list_options edit_styles (velocity, phonk, hype, amv, vlog). Without clip_ids it styles everything on the main video track.',
    inputSchema: obj({ style: str('Edit style id or name'), clip_ids: { type: 'array', items: { type: 'string' }, description: 'Video clips to style. Default: the main video track.' }, find_beats: { type: 'boolean', description: 'Find the beat in the music first (default true; skipped if beat markers exist).' }, speed_ramps: { type: 'boolean', description: 'Default true.' }, transitions: { type: 'boolean', description: 'Default true.' }, look: { type: 'boolean', description: 'Add the look + beat hits as an effect clip. Default true.' } }, ['style']) },
  { name: 'set_transition', title: 'Set a transition', annotations: ED,
    description: 'Sets the transition at the START of a clip (from whatever is before it). Use type "none" to remove. Names from list_options transitions.',
    inputSchema: obj({ clip_id: str('Clip id'), type: str('Transition id or name, or none'), duration: num('Seconds. Default 0.6.') }, ['clip_id', 'type']) },
  { name: 'apply_filter', title: 'Apply a colour filter', annotations: ED,
    description: 'Applies a colour look (e.g. Vivid, Warm, Cinematic, B&W) to clips. Use "none" for the original colours.',
    inputSchema: obj({ clip_ids: ids('Clip ids'), filter: str('Filter id or name') }, ['clip_ids', 'filter']) },
  { name: 'add_effect', title: 'Add an effect', annotations: ED,
    description: 'Adds an effect (glow, blur, shake, VHS, vignette, …) to a clip. Names and settings from list_options effects. If the clip already has that effect, its settings are updated instead.',
    inputSchema: obj({ clip_id: str('Clip id'), effect: str('Effect id or name'), settings: { type: 'object', description: 'Optional settings, e.g. {"amount": 40}' } }, ['clip_id', 'effect']) },
  { name: 'remove_effect', title: 'Remove an effect', annotations: ED,
    description: 'Removes an effect from a clip (by effect id or name).',
    inputSchema: obj({ clip_id: str('Clip id'), effect: str('Effect id or name') }, ['clip_id', 'effect']) },
  { name: 'add_marker', title: 'Add a marker', annotations: ED,
    description: 'Adds a marker on the timeline — handy to point the person at a moment ("check this cut").',
    inputSchema: obj({ time: num('Timeline seconds'), label: str('Short note'), color: str('Colour like #ffb547') }, ['time']) },
  { name: 'set_playhead', title: 'Move the playhead', annotations: ED,
    description: "Moves Cutroom's playhead so the person sees that moment in the player.",
    inputSchema: obj({ time: num('Timeline seconds') }, ['time']) },
  { name: 'select_clips', title: 'Select clips', annotations: ED,
    description: 'Selects clips in Cutroom so the person can see which ones you mean (empty list clears the selection).',
    inputSchema: obj({ clip_ids: ids('Clip ids') }, ['clip_ids']) },
  { name: 'undo', title: 'Undo', annotations: ED,
    description: 'Undoes the last change(s) in Cutroom, just like Ctrl+Z.',
    inputSchema: obj({ steps: num('How many steps. Default 1.') }) },
  { name: 'redo', title: 'Redo', annotations: ED,
    description: 'Redoes undone change(s), like Ctrl+Y.',
    inputSchema: obj({ steps: num('How many steps. Default 1.') }) },
  { name: 'save_project', title: 'Save the project', annotations: ED,
    description: "Saves the project (Ctrl+S). If it has never been saved, Cutroom asks the person where to save it.",
    inputSchema: obj({}) },
  { name: 'open_export', title: 'Open the Export window', annotations: ED,
    description: 'Opens the Export window so the person can choose a format and export the video. (Exporting itself is left to the person.)',
    inputSchema: obj({}) },
];
const NAMES = new Set(TOOLS.map((t) => t.name));

const INSTRUCTIONS = `Cutroom is a video editor open on the person's computer. These tools let you see and edit their project live.
- Start with get_project. Times are in seconds on the timeline; ids come from get_project.
- Use look_at_frame to see the result, and get_transcript / find_pauses to work with speech.
- For TikTok / Reels / Shorts style edits: apply_edit_style does beats, speed ramps, transitions and a beat-synced look in one go; update_clip speed_ramp adds a velocity curve to one clip.
- Every change you make is a single undo step labelled "Claude: …" that the person can undo with Ctrl+Z, and they see it happen.
- Make focused changes, check them with look_at_frame, and tell the person what you changed.
- If a tool says Claude is set to "look only" or the person declined, respect it.`;

// ---------- finding and talking to Cutroom ----------
function userDataDir() {
  if (process.env.CUTROOM_USER_DATA) return process.env.CUTROOM_USER_DATA;
  if (process.platform === 'win32') return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Cutroom');
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support', 'Cutroom');
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'Cutroom');
}
const bridgePath = () => process.env.CUTROOM_BRIDGE || path.join(userDataDir(), 'claude-bridge.json');
const readBridge = () => { try { return JSON.parse(fs.readFileSync(bridgePath(), 'utf8')); } catch (_) { return null; } };

let clientName = 'Claude';
function post(b, route, body, timeout = 600000) {
  return new Promise((resolve) => {
    const data = JSON.stringify(Object.assign({ client: clientName }, body));
    const req = http.request({ host: '127.0.0.1', port: b.port, path: route, method: 'POST', timeout,
      headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data), authorization: 'Bearer ' + b.token } }, (res) => {
      let out = ''; res.setEncoding('utf8'); res.on('data', (d) => { out += d; });
      res.on('end', () => { let j = null; try { j = JSON.parse(out); } catch (_) {} resolve({ status: res.statusCode, body: j }); });
    });
    req.on('timeout', () => { req.destroy(new Error('timeout')); });
    req.on('error', (e) => resolve({ status: 0, error: e.code || e.message }));
    req.end(data);
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let launched = 0;
function launchCutroom() {
  if (Date.now() - launched < 60000) return; launched = Date.now();
  const exe = process.env.CUTROOM_EXE || process.execPath;
  const env = Object.assign({}, process.env); delete env.ELECTRON_RUN_AS_NODE; delete env.CUTROOM_BRIDGE; delete env.CUTROOM_APP_DIR; delete env.CUTROOM_EXE;
  try {
    if (process.platform === 'win32' && !process.env.CUTROOM_APP_DIR && !process.env.CUTROOM_USER_DATA) {
      // started through Windows Explorer so Cutroom isn't tied to Claude's process (it stays open if Claude quits)
      spawn('explorer.exe', [exe], { detached: true, stdio: 'ignore', windowsHide: false }).unref();
    } else {
      spawn(exe, process.env.CUTROOM_APP_DIR ? [process.env.CUTROOM_APP_DIR] : [], { detached: true, stdio: 'ignore', env }).unref();
    }
    log('opening Cutroom:', exe);
  } catch (e) { log('could not open Cutroom:', e.message); }
}

const textResult = (text, isError = false) => ({ content: [{ type: 'text', text }], isError });
const OFF = 'Claude is switched off in Cutroom, and the person did not allow it just now. Ask them to click "Allow" when Cutroom asks, or to open Help → Claude… in Cutroom and switch on "Let Claude help". Then try again.';
const NOT_OPEN = 'Cutroom did not open in time. Ask the person to open Cutroom (and to click "Allow" if it asks about Claude), then try again.';

// leave a note for Cutroom: "Claude would like to help" — Cutroom then asks the person (it never turns itself on)
function knock() {
  try { const f = path.join(path.dirname(bridgePath()), 'claude-knock.json'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify({ at: Date.now(), client: clientName })); } catch (_) {}
}

// get a working bridge: use the open Cutroom, or open it (and let the person allow Claude) and wait for it
const WAIT = +process.env.CUTROOM_MCP_WAIT || 55000; // how long to wait for Cutroom to open / the person to allow Claude
async function bridge(allowLaunch, waitMs = WAIT) {
  const until = Date.now() + waitMs;
  let tried = false, wasOff = false;
  for (;;) {
    const b = readBridge();
    if (b && b.disabled) wasOff = true;
    if (b && b.port && b.token && !b.disabled) {
      const r = await post(b, '/hello', {}, 4000);
      if (r.status === 200) return { b };
    }
    if (!allowLaunch) return { error: wasOff ? OFF : 'Cutroom is not open.' };
    if (!tried) { tried = true; knock(); launchCutroom(); }
    if (Date.now() > until) return { error: wasOff ? OFF : NOT_OPEN };
    await sleep(600);
  }
}

async function callTool(name, args, onWait) {
  if (!NAMES.has(name)) return textResult(`Unknown tool: ${name}`, true);
  const got = await bridge(true);
  if (got.error) return textResult(got.error, true);
  for (let attempt = 0; attempt < 30; attempt++) {
    const r = await post(got.b, '/call', { tool: name, args: args && typeof args === 'object' ? args : {} });
    if (r.status === 200 && r.body && Array.isArray(r.body.content)) return { content: r.body.content, isError: !!r.body.isError };
    if (r.status === 503) { if (onWait) onWait(); await sleep(1000); continue; } // Cutroom's window is still loading
    if (r.status === 401) { const again = await bridge(true, Math.min(WAIT, 15000)); if (again.error) return textResult(again.error, true); got.b = again.b; continue; } // Cutroom restarted (new key)
    if (r.status === 0) {
      // Cutroom was closed or restarted: find it again once
      const again = await bridge(true, Math.min(WAIT, 30000)); if (again.error) return textResult('Lost the connection to Cutroom (' + r.error + '). ' + again.error, true);
      got.b = again.b; continue;
    }
    return textResult('Cutroom answered with an error: ' + ((r.body && r.body.error) || r.status), true);
  }
  return textResult('Cutroom is still starting up — try again in a few seconds.', true);
}

// ---------- MCP over stdio (one JSON-RPC message per line) ----------
const write = (msg) => { process.stdout.write(JSON.stringify(msg) + '\n'); };
const result = (id, r) => write({ jsonrpc: '2.0', id, result: r });
const fail = (id, code, message) => write({ jsonrpc: '2.0', id, error: { code, message } });

async function handleMessage(m) {
  if (!m || typeof m !== 'object') return;
  const { id, method, params } = m;
  const isRequest = id !== undefined && id !== null && typeof method === 'string';
  try {
    switch (method) {
      case 'initialize': {
        if (params && params.clientInfo && params.clientInfo.name) clientName = String(params.clientInfo.name).slice(0, 60);
        const want = params && params.protocolVersion;
        result(id, { protocolVersion: PROTOCOLS.includes(want) ? want : PROTOCOLS[0], capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'cutroom', title: 'Cutroom video editor', version: VERSION }, instructions: INSTRUCTIONS });
        // let Cutroom show "Claude connected" if it's open (never opens Cutroom by itself here)
        bridge(false).then((g) => { if (g.b) log('connected to Cutroom on port', g.b.port); }).catch(() => {});
        return;
      }
      case 'ping': if (isRequest) result(id, {}); return;
      case 'tools/list': result(id, { tools: TOOLS }); return;
      case 'tools/call': {
        // keep the request alive in apps that wait for progress (the person may be answering an "Allow?" question)
        const token = params && params._meta && params._meta.progressToken;
        let n = 0; const tick = token !== undefined && token !== null ? setInterval(() => write({ jsonrpc: '2.0', method: 'notifications/progress', params: { progressToken: token, progress: ++n, message: 'Working in Cutroom…' } }), 8000) : null;
        try { result(id, await callTool(params && params.name, params && params.arguments)); } finally { if (tick) clearInterval(tick); }
        return;
      }
      case 'resources/list': result(id, { resources: [] }); return;
      case 'resources/templates/list': result(id, { resourceTemplates: [] }); return;
      case 'prompts/list': result(id, { prompts: [] }); return;
      default:
        if (isRequest) fail(id, -32601, 'Method not found: ' + method);
    }
  } catch (e) {
    log('error', e && e.stack || e);
    if (isRequest) fail(id, -32603, String(e && e.message || e));
  }
}

function serve() {
let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buf += chunk;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).replace(/\r$/, ''); buf = buf.slice(i + 1);
    if (!line.trim()) continue;
    let msg; try { msg = JSON.parse(line); } catch (_) { write({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); continue; }
    if (Array.isArray(msg)) msg.forEach(handleMessage); else handleMessage(msg);
  }
});
process.stdin.on('end', () => {
  const b = readBridge();
  const done = () => process.exit(0);
  if (b && b.port && b.token) post(b, '/bye', {}, 1500).then(done, done); else done();
});
process.on('uncaughtException', (e) => log('uncaught', e && e.stack || e));
log('ready (bridge file: ' + bridgePath() + ')');
}

if (require.main === module) serve();
module.exports = { TOOLS, INSTRUCTIONS };
