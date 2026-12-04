// Contact sheet: the middle frame of every shot → <out>.jpg (frames kept in <out>.d/).
//   node orchestrator/studio/styles/tools/stills.mjs <page-dir> <out.jpg> [--preview] [--only 3,5,9] [--at 1.2,4.5] [--u 0.5] [--cols 6] [--data dir] [--post off]
// --data: shots.json and audio/ from a job's folder (default the page dir). --post off: no post effects (the pages read
// window.__POST_OFF), for quick review stills.
// --preview renders at 540×960 (fast); --u picks the point inside each shot (0 = cut, 1 = end).
// Pages with window.probe (tools/probe.js) also get <out>.probe.json: per still, the caption band and where each head
// is on screen (reel/safe.py judges it). --probe-only writes just that, no pictures.
// Custom sets/props that failed and fell back are listed in <out>.custom.json (none: no file).
// --us 0.12,0.5,0.88: several points inside each shot (start, middle, end). Each frame is labelled with its shot and
// point, its contrast is measured (the probe's "flat": a washed-out frame), and the frames go on review sheets of six
// shots each (<out>-1.jpg, <out>-2.jpg …: a row per two shots, their points side by side) instead of one sheet.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { addCustom, block } from './custom-src.mjs';

// in the page: a frame's label (top left) and its contrast (the luminance's standard deviation, 0-1, on a 54×96 copy)
const label = async ([url, text]) => {
  const img = new Image(); img.src = url; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const sm = document.createElement('canvas'); sm.width = 54; sm.height = 96; const sg = sm.getContext('2d'); sg.drawImage(img, 0, 0, 54, 96);
  const px = sg.getImageData(0, 0, 54, 96).data; let sum = 0, sq = 0;
  for (let i = 0; i < px.length; i += 4) { const l = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255; sum += l; sq += l * l; }
  const n = px.length / 4, sd = Math.sqrt(Math.max(0, sq / n - (sum / n) ** 2));
  const s = Math.round(img.height * 0.03); g.font = `700 ${s}px sans-serif`;
  const w = g.measureText(text).width; g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(0, 0, w + s, s * 1.6);
  g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(text, s / 2, s * 0.8);
  return [c.toDataURL('image/jpeg', 0.88), Math.round(sd * 1000) / 1000];
};
(async () => {
  const args = process.argv.slice(2), dir = path.resolve(args[0]), out = path.resolve(args[1]);
  const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
  const data = path.resolve(opt('data', dir));
  const scale = args.includes('--preview') ? 0.5 : 1, U = +opt('u', 0.5), only = opt('only'), at = opt('at'), cols0 = +opt('cols', 6);
  const b = await chromium.launch({ args: ['--allow-file-access-from-files', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1080 * scale, height: 1920 * scale } });
  p.on('pageerror', (e) => console.error('PAGEERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.error('CONSOLE', m.text()));
  const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : 'null');
  const shotsText = read(path.resolve(opt('shots', data + '/shots.json')));
  await block(p); await addCustom(p, data, shotsText);
  await p.addInitScript(`window.__WORDS=${read(data + '/audio/words.json')}; window.__SHOTS=${shotsText}; window.__SCALE=${scale}; window.__POST_OFF=${opt('post', 'on') === 'off'}; ${opt('init', '')}`);
  await p.goto('file://' + dir + '/index.html'); await p.evaluate('window.ready');
  const meta = await p.evaluate('window.META');
  const US = opt('us') ? opt('us').split(',').map(Number) : null, PT = ['start', 'middle', 'end'];
  let picks = US ? meta.shots.flatMap((s, k) => US.map((u, j) => ({ k, j, t: s.start + (s.end - s.start) * u })))
    : meta.shots.map((s, k) => ({ k, t: s.start + (s.end - s.start) * U }));
  if (only) { const set = new Set(only.split(',').map(Number)); picks = picks.filter((x) => set.has(x.k)); }
  const shotOf = (t) => meta.shots.reduce((a, s, k) => (t >= s.start ? k : a), 0); // --at: the shot each time falls in
  if (at) picks = at.split(',').map((t) => ({ k: shotOf(+t), t: +t }));
  const probeOnly = args.includes('--probe-only'), probes = [];
  if (!probeOnly) { fs.rmSync(out + '.d', { recursive: true, force: true }); fs.mkdirSync(out + '.d', { recursive: true }); }
  for (const [n, { k, j, t }] of picks.entries()) {
    const i = Math.round(t * meta.fps);
    let flat = null;
    if (probeOnly) await p.evaluate(([i]) => window.renderFrame(i), [i]);
    else {
      let d = await p.evaluate(([i]) => window.grabFrame(i, 0.88), [i]);
      if (US) [d, flat] = await p.evaluate(label, [d, `shot ${k} · ${PT[j] ?? US[j]}`]);
      const tag = US ? `-${'abcdefgh'[j]}` : '';
      fs.writeFileSync(`${out}.d/${String(n).padStart(2, '0')}-shot${String(k).padStart(2, '0')}${tag}.jpg`, Buffer.from(d.split(',')[1], 'base64'));
    }
    const pr = await p.evaluate('window.probe ? window.probe() : null');
    if (pr) probes.push({ shot: k, name: meta.shots[k].name, t: +t.toFixed(2), ...(US ? { point: PT[j] ?? String(US[j]) } : {}), ...(flat != null ? { contrast: flat } : {}), ...pr });
  }
  if (probes.length) fs.writeFileSync(out + '.probe.json', JSON.stringify(probes, null, 1) + '\n');
  // custom sets/props that fell back (reel/custom.py reads it; the critic is told)
  const failed = await p.evaluate('window.CUSTOM_FAILED || []');
  if (failed.length) fs.writeFileSync(out + '.custom.json', JSON.stringify(failed, null, 1) + '\n'); else fs.rmSync(out + '.custom.json', { force: true });
  const stats = await p.evaluate('window.STATS ? JSON.stringify(window.STATS()) : ""');
  await b.close();
  if (probeOnly) { console.log(`${probes.length} probe(s) → ${out}.probe.json`); return; }
  if (US) { // review sheets: six shots each, a row per two shots with their points side by side
    const shots = [...new Set(picks.map((x) => x.k))], per = 6, w = US.length * 2;
    for (const old of fs.readdirSync(path.dirname(out)).filter((f) => f.startsWith(path.basename(out, '.jpg') + '-'))) fs.rmSync(path.join(path.dirname(out), old));
    for (let g = 0; g * per < shots.length; g++) {
      const mine = new Set(shots.slice(g * per, g * per + per)), list = path.join(out + '.d', `sheet-${g + 1}.txt`);
      const files = fs.readdirSync(out + '.d').filter((f) => f.endsWith('.jpg') && mine.has(+f.match(/shot(\d+)/)[1])).sort();
      fs.writeFileSync(list, files.map((f) => `file '${path.join(out + '.d', f)}'`).join('\n') + '\n');
      spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-vf', `scale=270:480,tile=${w}x${Math.ceil(files.length / w)}:padding=4:color=white`, '-frames:v', '1', '-q:v', '3', out.replace(/\.jpg$/, `-${g + 1}.jpg`)], { stdio: 'inherit' });
      fs.rmSync(list);
    }
    console.log(`${picks.length} frames of ${shots.length} shots → ${Math.ceil(shots.length / per)} sheet(s)`, stats);
    return;
  }
  const n = picks.length, cols = Math.min(cols0, n);
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-pattern_type', 'glob', '-i', `${out}.d/*.jpg`, '-vf', `scale=270:480,tile=${cols}x${Math.ceil(n / cols)}`, '-frames:v', '1', '-q:v', '3', out], { stdio: 'inherit' });
  console.log(picks.map(({ k, t }) => `${k}:${meta.shots[k].name.slice(0, 30)}@${t.toFixed(2)}`).join(' | '), stats);
})();
