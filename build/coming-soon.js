// Keeps the "Coming soon" pre-release on GitHub up to date, so people (and Cutroom itself) can see
// what the next version brings before it is released.
//   node build/coming-soon.js tested   — after the Windows tests pass on a work-in-progress branch
//   node build/coming-soon.js clear    — after a real release is published
// Needs GITHUB_TOKEN (contents: write) and GITHUB_REPOSITORY; GITHUB_SHA is used as the tag's commit.
const fs = require('fs');
const path = require('path');

const mode = process.argv[2] || 'tested';
const repo = process.env.GITHUB_REPOSITORY || 'hasfortown/Editing';
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
const sha = process.env.GITHUB_SHA || '';
const TAG = 'upcoming';
const root = path.join(__dirname, '..');

async function gh(method, url, body) {
  const r = await fetch((process.env.GITHUB_API_URL || 'https://api.github.com') + url, {
    method,
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'cutroom-coming-soon', 'X-GitHub-Api-Version': '2022-11-28', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
  return { status: r.status, ok: r.ok, data };
}
const ver = (v) => String(v || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
const newer = (a, b) => { const x = ver(a), y = ver(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };

async function clear() {
  const r = await gh('GET', `/repos/${repo}/releases/tags/${TAG}`);
  if (r.ok && r.data && r.data.id) { const d = await gh('DELETE', `/repos/${repo}/releases/${r.data.id}`); console.log('removed the Coming soon release', d.status); }
  const t = await gh('DELETE', `/repos/${repo}/git/refs/tags/${TAG}`);
  if (t.status !== 204 && t.status !== 404 && t.status !== 422) console.log('tag cleanup said', t.status);
}

function notesFor(version) {
  const mm = version.split('.').slice(0, 2).join('.');
  const src = fs.readFileSync(path.join(root, 'RELEASE_NOTES.md'), 'utf8');
  const re = new RegExp(`## What's new in ${mm.replace('.', '\\.')}(?:\\.\\d+)?\\b[\\s\\S]*?(?=\\n## |$)`);
  const m = src.match(re);
  return m ? m[0].trim() : `## What's new in ${mm}\n\nThe notes for this version are still being written.`;
}

(async () => {
  if (!token) { console.log('No GitHub token — skipping'); return; }
  if (mode === 'clear') { await clear(); return; }
  const version = require(path.join(root, 'package.json')).version;
  const latest = await gh('GET', `/repos/${repo}/releases/latest`);
  const released = latest.ok && latest.data ? latest.data.tag_name : '0.0.0';
  if (!newer(version, released)) {
    console.log(`Version ${version} is not newer than the released ${released} — nothing is coming soon`);
    await clear();
    return;
  }
  const when = new Date().toISOString();
  const body = [
    `<!-- cutroom-version: ${version} -->`,
    `<!-- cutroom-state: tested -->`,
    `<!-- cutroom-tested: ${when} -->`,
    `## 🧪 Coming soon: Cutroom ${version}`,
    '',
    `This version **passed its Windows tests** and is being finished. It can't be installed yet. When it's ready it appears on this page as a normal release with the installer, and Cutroom tells you on its home screen and in the top bar.`,
    '',
    `You have Cutroom ${released.replace(/^v/i, '')} or older? Nothing to do now — just keep an eye out for the **Update** button.`,
    '',
    `Tested on ${when.slice(0, 10)}${sha ? ` from commit ${sha.slice(0, 7)}` : ''}.`,
    '',
    notesFor(version),
  ].join('\n');
  await clear();
  const c = await gh('POST', `/repos/${repo}/releases`, {
    tag_name: TAG, target_commitish: sha || undefined, name: `Coming soon: Cutroom ${version}`, body, prerelease: true, draft: false, make_latest: 'false',
  });
  if (!c.ok) { console.log('Could not create the Coming soon release:', c.status, JSON.stringify(c.data).slice(0, 400)); process.exitCode = 1; return; }
  console.log(`Coming soon: Cutroom ${version} → ${c.data.html_url}`);
})().catch((e) => { console.log('coming-soon failed:', e.message); process.exitCode = 1; });
