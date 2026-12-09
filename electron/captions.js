// Cutroom — automatic captions with FFmpeg's built-in speech-to-text (the `whisper` audio filter, FFmpeg 8+).
// Everything runs on this computer: FFmpeg listens to the audio with a Whisper model that is downloaded once from
// Hugging Face (whisper.cpp's official model files). Nothing is uploaded anywhere.
const path = require('path');
const fs = require('fs');
const fsp = require('fs/promises');
const { spawn } = require('child_process');
const { Readable } = require('stream');

const HF = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/';
const MODELS = {
  tiny: { label: 'Fast', file: 'ggml-tiny', mb: 75, note: 'Quickest, least accurate' },
  base: { label: 'Balanced', file: 'ggml-base', mb: 142, note: 'Good accuracy, fast — recommended' },
  small: { label: 'Accurate', file: 'ggml-small', mb: 466, note: 'Best accuracy, slower' },
};
const VAD = { file: 'ggml-silero-v5.1.2.bin', url: 'https://huggingface.co/ggml-org/whisper-vad/resolve/main/ggml-silero-v5.1.2.bin' };
const fileFor = (key, lang) => MODELS[key].file + (lang === 'en' ? '.en' : '') + '.bin';

function create({ app, send, ffmpeg, userDir }) {
  const dir = () => path.join(userDir(), 'models');
  let whisperOk = null;
  const jobs = new Map(), cancelled = new Set();

  // does this FFmpeg have the whisper filter?
  function hasWhisper() {
    if (whisperOk !== null) return Promise.resolve(whisperOk);
    return new Promise((res) => {
      let out = '';
      const p = spawn(ffmpeg(), ['-hide_banner', '-filters'], { windowsHide: true });
      p.stdout.on('data', (d) => { out += d; }); p.on('error', () => res((whisperOk = false)));
      p.on('close', () => res((whisperOk = /\bwhisper\b/.test(out))));
    });
  }
  const exists = (p) => fsp.stat(p).then((s) => s.size > 100000 || p.endsWith(VAD.file)).catch(() => false);

  async function status() {
    const models = {};
    for (const k of Object.keys(MODELS)) models[k] = { ...MODELS[k], en: await exists(path.join(dir(), fileFor(k, 'en'))), multi: await exists(path.join(dir(), fileFor(k, 'multi'))) };
    if (process.env.CUTROOM_FAKE_TRANSCRIBE) return { ok: true, fake: true, models: Object.fromEntries(Object.entries(models).map(([k, v]) => [k, { ...v, en: true, multi: true }])) };
    return { ok: await hasWhisper(), models, vad: await exists(path.join(dir(), VAD.file)) };
  }

  // download a file with progress; verifies it's a real ggml model (magic "lmgg")
  async function download(url, dest, id) {
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    const { net } = require('electron');
    const res = await net.fetch(url, { redirect: 'follow' });
    if (!res.ok) throw new Error(`download failed (${res.status})`);
    const total = +res.headers.get('content-length') || 0; let got = 0;
    const tmp = dest + '.part';
    await new Promise((resolve, reject) => {
      const out = fs.createWriteStream(tmp);
      const src = Readable.fromWeb(res.body);
      let last = 0;
      src.on('data', (d) => { got += d.length; const now = Date.now(); if (now - last > 150) { last = now; send('captions:progress', { id, phase: 'download', got, total }); } });
      src.on('error', reject); out.on('error', reject); out.on('finish', resolve);
      src.pipe(out);
    });
    const fd = await fsp.open(tmp, 'r'); const b = Buffer.alloc(4); await fd.read(b, 0, 4, 0); await fd.close();
    if (b.toString('latin1') !== 'lmgg' || (total && got < total)) { await fsp.unlink(tmp).catch(() => {}); throw new Error('the model file looks damaged — try again'); }
    await fsp.rename(tmp, dest);
    send('captions:progress', { id, phase: 'download', got, total: total || got, done: true });
  }
  async function install({ model = 'base', language = 'en', id = 'install' } = {}) {
    if (!MODELS[model]) return { ok: false, error: 'Unknown model' };
    try {
      const f = fileFor(model, language === 'en' ? 'en' : 'multi');
      if (!(await exists(path.join(dir(), f)))) await download(HF + f, path.join(dir(), f), id);
      if (!(await exists(path.join(dir(), VAD.file)))) await download(VAD.url, path.join(dir(), VAD.file), id).catch(() => {}); // optional
      return { ok: true };
    } catch (e) { return { ok: false, error: e.message }; }
  }

  // run FFmpeg's whisper filter over [start, start+dur) of a media file; returns [{start, end, text}] in seconds
  function run(args, cwd, id, dur) {
    return new Promise((resolve) => {
      const p = spawn(ffmpeg(), args, { cwd, windowsHide: true });
      jobs.set(id, p); let err = '';
      p.stderr.on('data', (d) => { err += d; if (err.length > 20000) err = err.slice(-10000); });
      p.stdout.on('data', (d) => { const m = /out_time_ms=(\d+)/g; let x, last = null; const s = String(d); while ((x = m.exec(s))) last = x; if (last && dur) send('captions:progress', { id, phase: 'listen', p: Math.min(1, +last[1] / 1e6 / dur) }); });
      p.on('error', (e) => resolve({ code: -1, err: String(e) }));
      p.on('close', (code) => { jobs.delete(id); resolve({ code, err, cancelled: cancelled.has(id) }); });
    });
  }
  async function transcribe({ path: src, start = 0, dur = 0, language = 'en', model = 'base', id = 'job' } = {}) {
    if (process.env.CUTROOM_FAKE_TRANSCRIBE) { // tests on machines whose FFmpeg has no whisper
      const all = JSON.parse(await fsp.readFile(process.env.CUTROOM_FAKE_TRANSCRIBE, 'utf8'));
      send('captions:progress', { id, phase: 'listen', p: 1 });
      return { ok: true, segments: all.filter((s) => s.end > start && (!dur || s.start < start + dur)).map((s) => ({ ...s, start: s.start - start, end: s.end - start })) };
    }
    if (!(await hasWhisper())) return { ok: false, error: "This copy of FFmpeg can't transcribe (it needs the whisper filter)." };
    const lang = language === 'auto' ? 'auto' : language;
    const mf = fileFor(model, lang === 'en' ? 'en' : 'multi');
    if (!(await exists(path.join(dir(), mf)))) return { ok: false, needInstall: true, error: 'The speech model is not installed yet' };
    const out = `job-${String(id).replace(/[^\w-]/g, '')}.json`;
    await fsp.unlink(path.join(dir(), out)).catch(() => {});
    const vad = (await exists(path.join(dir(), VAD.file))) ? `:vad_model=${VAD.file}:vad_threshold=0.5:vad_min_silence_duration=0.35` : '';
    const base = ['-hide_banner', '-nostdin', '-y'];
    const inp = [...(start > 0 ? ['-ss', String(start)] : []), ...(dur > 0 ? ['-t', String(dur)] : []), '-i', src, '-vn', '-sn', '-dn'];
    const filt = (v, q) => `whisper=model=${mf}:language=${lang}:queue=${q}:destination=${out}:format=json${v}`;
    let r = await run([...base, ...inp, '-af', filt(vad, vad ? 20 : 10), '-f', 'null', '-', '-progress', 'pipe:1', '-nostats'], dir(), id, dur);
    if (r.code !== 0 && vad && !r.cancelled) r = await run([...base, ...inp, '-af', filt('', 10), '-f', 'null', '-', '-progress', 'pipe:1', '-nostats'], dir(), id, dur);
    if (r.cancelled) { cancelled.delete(id); return { ok: false, cancelled: true }; }
    let text = ''; try { text = await fsp.readFile(path.join(dir(), out), 'utf8'); } catch (_) {}
    await fsp.unlink(path.join(dir(), out)).catch(() => {});
    if (r.code !== 0 && !text) return { ok: false, error: 'FFmpeg could not transcribe this audio', detail: r.err.slice(-600) };
    const segments = [];
    for (const line of text.split(/\r?\n/)) { const l = line.trim(); if (!l) continue; try { const j = JSON.parse(l); if (j.text != null) segments.push({ start: (+j.start || 0) / 1000, end: (+j.end || 0) / 1000, text: String(j.text).trim(), language: j.language }); } catch (_) {} }
    return { ok: true, segments };
  }
  function cancel(id) { cancelled.add(id); const p = jobs.get(id); if (p) { try { p.kill(); } catch (_) {} } return true; }
  async function remove(model) { for (const l of ['en', 'multi']) await fsp.unlink(path.join(dir(), fileFor(model, l))).catch(() => {}); return status(); }

  return { status, install, transcribe, cancel, remove, MODELS };
}
module.exports = { create };
