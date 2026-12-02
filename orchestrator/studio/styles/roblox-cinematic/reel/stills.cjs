// contact sheet: the middle frame of every shot (or --at t1,t2,...) → <out>
const { chromium } = require('playwright'); const fs = require('node:fs'), path = require('node:path');
(async () => {
const [dir, out, list] = [path.resolve(process.argv[2]), process.argv[3], process.argv[4]];
const b = await chromium.launch({ args: ['--allow-file-access-from-files', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
p.on('pageerror', e => console.error('PAGEERR', e.message)); p.on('console', m => m.type() === 'error' && console.error('CONSOLE', m.text()));
await p.addInitScript(`window.__WORDS=${fs.readFileSync(dir + '/audio/words.json')}; window.__SHOTS=${fs.existsSync(dir + '/shots.json') ? fs.readFileSync(dir + '/shots.json') : 'null'};`);
await p.goto('file://' + dir + '/index.html'); await p.evaluate('window.ready');
const meta = await p.evaluate('window.META');
const times = list ? list.split(',').map(Number) : meta.shots.map(s => (s.start + s.end) / 2);
fs.mkdirSync(out + '.d', { recursive: true });
for (const [k, t] of times.entries()) { const d = await p.evaluate(([i]) => window.grabFrame(i, 0.85), [Math.round(t * meta.fps)]); fs.writeFileSync(`${out}.d/${String(k).padStart(2, '0')}.jpg`, Buffer.from(d.split(',')[1], 'base64')); }
await b.close();
const n = times.length, cols = Math.min(6, n);
require('node:child_process').spawnSync('ffmpeg', ['-y', '-v', 'error', '-pattern_type', 'glob', '-i', `${out}.d/*.jpg`, '-vf', `scale=270:480,tile=${cols}x${Math.ceil(n / cols)}`, '-frames:v', '1', out], { stdio: 'inherit' });
console.log(JSON.stringify(meta.shots.map(s => [s.name.slice(0, 28), +s.start.toFixed(2)])), meta.duration);
})();
