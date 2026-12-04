// Parallel, shot-cached frame renderer for the three.js reels.
//
//   node orchestrator/studio/styles/tools/render.mjs <page-dir> --out silent.mp4 [--workers 3] [--force 2,5] [--quality 0.93] [--preview] [--shots file.json] [--data dir]
//
// --post off: no bloom and no DOF (pages read window.__POST_OFF): the quick review tier; it has its own cache key.
// --data: a job's own folder (shots.json, audio/words.json, cache/) rendered with the style's page; default the page dir.
//
// --preview renders 540×960 (half size, ~4× faster) into its own cache (cache/preview/), for review/approval;
// the full 1080×1920 render (cache/shots/) runs once, at the end, on the user's word.
//
// The page (index.html + scene.js in <page-dir>) must expose:
//   window.__WORDS / window.__SHOTS   injected from <page-dir>/audio/words.json and <page-dir>/shots.json (if present)
//   window.ready  -> promise; then window.META = { fps, duration, shots: [{ name, start, end, ...spec }] }
//   window.grabFrame(i, q) -> JPEG data URL of frame i (a pure function of i: no clocks, seeded randomness)
//
// Speed:
//  * frames are split across --workers headless Chromium processes (each its own GPU/SwiftShader process);
//  * every shot is cached under <page-dir>/cache/shots/<key>/, where key = hash(page code + words + the shot's
//    own spec and timing + frame size). A rerun only renders the shots whose key changed; the rest are reused.
//    Editing one shot in shots.json re-renders that shot only; editing scene.js / index.html / words re-renders all.
// Shared by every style (styles/<style>/reel); packages come from styles/package.json (npm ci), no NODE_PATH.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { customScripts, block } from './custom-src.mjs';

const args = process.argv.slice(2);
const dir = path.resolve(args[0] || '.');
const opt = (name, dflt) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : dflt; };
const OUT = path.resolve(opt('out', path.join(dir, 'silent.mp4')));
const WORKERS = Math.max(1, +opt('workers', 3));
const FORCE = new Set((opt('force', '') || '').split(',').filter(Boolean).map(Number));
const PREVIEW = args.includes('--preview'), SCALE = PREVIEW ? 0.5 : 1;
const POST_OFF = opt('post', 'on') === 'off';
const Q = +opt('quality', PREVIEW ? 0.9 : 0.93);
const DATA = path.resolve(opt('data', dir));
const SHOTS_FILE = path.resolve(opt('shots', path.join(DATA, 'shots.json')));
const LAUNCH = { args: ['--allow-file-access-from-files', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
const sha = (s) => crypto.createHash('sha1').update(s).digest('hex');
const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '');

const words = read(path.join(DATA, 'audio/words.json')) || '[]';
const shotsJson = read(SHOTS_FILE) || 'null';
// everything but shots.json (page + the whole lib/ tree): a change here can affect every frame
const codeFiles = (d, rel = '') => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? (['node_modules', 'cache', 'audio', 'examples', 'custom-examples'].includes(e.name) || e.name.startsWith('.') ? [] : codeFiles(path.join(d, e.name), rel + e.name + '/'))
    : /\.(js|html|css)$/.test(e.name) && !/\.[cm]js$/.test(e.name) ? [rel + e.name] : []);
// …and shots.json's top level (world, cast, giants, vehicles, props): shared by every shot
// …and the custom sets/props it names (their code, like the page's, is in every shot it shows)
const CUSTOM = customScripts(DATA, shotsJson);
const docTop = (() => { try { const d = JSON.parse(shotsJson); delete d.shots; return JSON.stringify(d); } catch { return ''; } })();
// the shared code the pages import counts as page code too: tools/*.js (timing.js), reel/look/ and reel/lib/
// (toon, post, the asset loader and catalog.json)
const TOOLS_DIR = path.dirname(new URL(import.meta.url).pathname), REEL = path.resolve(TOOLS_DIR, '../../reel');
const shared = [...fs.readdirSync(TOOLS_DIR).filter((f) => /\.js$/.test(f)).map((f) => path.join(TOOLS_DIR, f)),
  ...['look', 'lib'].flatMap((d) => fs.existsSync(path.join(REEL, d))
    ? fs.readdirSync(path.join(REEL, d)).filter((f) => /\.(js|json)$/.test(f)).map((f) => path.join(REEL, d, f)) : [])].sort();
const pageHash = sha(codeFiles(dir).sort().map((f) => f + read(path.join(dir, f))).join('\n')
  + shared.map((f) => f + read(f)).join('\n') + words + docTop + CUSTOM.map((c) => c.name + c.src).join('\n'));

async function openPage(browser) {
  const p = await browser.newPage({ viewport: { width: 1080 * SCALE, height: 1920 * SCALE } });
  p.on('pageerror', (e) => console.error('PAGEERR', e.message));
  p.on('console', (m) => m.type() === 'error' && console.error('CONSOLE', m.text()));
  await block(p);
  await p.addInitScript(`window.__WORDS=${words}; window.__SHOTS=${shotsJson}; window.__SCALE=${SCALE}; window.__POST_OFF=${POST_OFF};`);
  for (const c of CUSTOM) await p.addInitScript(c.script);
  await p.goto('file://' + path.join(dir, 'index.html'));
  await p.evaluate('window.ready');
  return p;
}

(async () => {
  const t0 = Date.now();
  const browsers = await Promise.all(Array.from({ length: WORKERS }, () => chromium.launch(LAUNCH)));
  const pages = await Promise.all(browsers.map(openPage));
  const meta = await pages[0].evaluate('window.META');
  const failed = await pages[0].evaluate('window.CUSTOM_FAILED || []');
  for (const f of failed) console.log(`custom ${f.kind} "${f.name}" failed: ${f.error} (its fallback is used)`);
  const fps = meta.fps, frames = Math.round(meta.duration * fps);
  const size = await pages[0].evaluate('[document.querySelector("canvas").width, document.querySelector("canvas").height]');

  // frame i belongs to the last shot whose start <= i / fps (the page's own rule)
  const owner = (i) => { let s = 0; meta.shots.forEach((sh, k) => { if (i / fps >= sh.start - 1e-9) s = k; }); return s; };
  const shots = meta.shots.map((sh, k) => ({ ...sh, k, frames: [] }));
  for (let i = 0; i < frames; i++) shots[owner(i)].frames.push(i);
  for (const s of shots) {
    const { frames: _f, k: _k, ...spec } = s;
    s.key = sha(pageHash + JSON.stringify(spec) + JSON.stringify([s.frames[0], s.frames.at(-1), size, Q, ...(POST_OFF ? ['post off'] : [])])).slice(0, 16);
    s.dir = path.join(DATA, PREVIEW ? 'cache/preview' : 'cache/shots', `${String(s.k).padStart(2, '0')}-${s.key}`);
    s.cached = !FORCE.has(s.k) && fs.existsSync(path.join(s.dir, '.done'));
  }
  const todo = shots.filter((s) => !s.cached && s.frames.length);
  console.log(`${frames} frames, ${shots.length} shots: ${shots.length - todo.length} cached, ${todo.length} to render` +
    (todo.length ? ` (${todo.map((s) => s.k).join(', ')})` : '') + `, ${WORKERS} workers`);

  // a shared queue of small chunks keeps all workers busy until the end
  const queue = [];
  for (const s of todo) {
    fs.rmSync(s.dir, { recursive: true, force: true }); fs.mkdirSync(s.dir, { recursive: true });
    for (let a = 0; a < s.frames.length; a += 8) queue.push({ s, list: s.frames.slice(a, a + 8) });
  }
  const total = todo.reduce((n, s) => n + s.frames.length, 0);
  let done = 0;
  await Promise.all(pages.map(async (p) => {
    for (let job; (job = queue.shift());) {
      for (const i of job.list) {
        const d = await p.evaluate(([i, q]) => window.grabFrame(i, q), [i, Q]);
        fs.writeFileSync(path.join(job.s.dir, `${String(i).padStart(5, '0')}.jpg`), Buffer.from(d.split(',')[1], 'base64'));
        if (++done % 30 === 0) console.log(`frame ${done}/${total} ${((Date.now() - t0) / 1000) | 0}s`);
      }
      if (job.s.frames.every((i) => fs.existsSync(path.join(job.s.dir, `${String(i).padStart(5, '0')}.jpg`))))
        fs.writeFileSync(path.join(job.s.dir, '.done'), JSON.stringify({ name: job.s.name, frames: job.s.frames.length }));
    }
  }));
  await Promise.all(browsers.map((b) => b.close()));

  // assemble: one numbered symlink per frame, then encode
  const seq = path.join(DATA, PREVIEW ? 'cache/seq-preview' : 'cache/seq');
  fs.rmSync(seq, { recursive: true, force: true }); fs.mkdirSync(seq, { recursive: true });
  for (const s of shots) for (const i of s.frames)
    fs.symlinkSync(path.join(s.dir, `${String(i).padStart(5, '0')}.jpg`), path.join(seq, `${String(i).padStart(5, '0')}.jpg`));
  const ff = spawnSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(fps), '-i', path.join(seq, '%05d.jpg'),
    '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', PREVIEW ? '20' : '16', OUT], { stdio: 'inherit' });
  if (ff.status) process.exit(ff.status);
  console.log(`done ${OUT}: ${frames} frames (${total} rendered) in ${((Date.now() - t0) / 1000) | 0}s`);
})();
