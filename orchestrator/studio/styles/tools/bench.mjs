// ms per frame on a fixed set of frames:  node orchestrator/studio/styles/tools/bench.mjs <page-dir> [--preview] [--frames 10,60,...]
// Prints the mean grabFrame time (render + JPEG encode, as render.cjs pays it) and, when the page exposes
// window.STATS(), its draw calls / triangles on the last frame.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
(async () => {
  const args = process.argv.slice(2), dir = path.resolve(args[0]);
  const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
  const preview = args.includes('--preview'), scale = preview ? 0.5 : 1;
  const frames = (opt('frames', '10,60,120,200,300,400,480,560,650,740,800,870')).split(',').map(Number);
  const b = await chromium.launch({ args: ['--allow-file-access-from-files', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1080 * scale, height: 1920 * scale } });
  p.on('pageerror', (e) => console.error('PAGEERR', e.message));
  const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : 'null');
  await p.addInitScript(`window.__WORDS=${read(dir + '/audio/words.json')}; window.__SHOTS=${read(path.resolve(opt('shots', dir + '/shots.json')))}; window.__SCALE=${scale};`);
  const tl = Date.now();
  await p.goto('file://' + dir + '/index.html'); await p.evaluate('window.ready');
  const load = Date.now() - tl;
  await p.evaluate(() => window.grabFrame(5));
  const times = [];
  for (const f of frames) { const t0 = Date.now(); await p.evaluate((i) => window.grabFrame(i), f); times.push(Date.now() - t0); }
  const stats = await p.evaluate('window.STATS ? JSON.stringify(window.STATS()) : ""');
  const size = await p.evaluate('[document.querySelector("canvas").width, document.querySelector("canvas").height].join("x")');
  console.log(`${size}: ${Math.round(times.reduce((a, b) => a + b, 0) / times.length)} ms/frame (page load ${load} ms) per-frame ${times.join(' ')} ${stats}`);
  await b.close();
})();
