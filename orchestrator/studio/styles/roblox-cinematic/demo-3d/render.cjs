(async () => {
const { chromium } = require('playwright');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const [,, url, out, fps = '30'] = process.argv;
const b = await chromium.launch({ args: ['--allow-file-access-from-files', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 720, height: 1280 } });
p.on('pageerror', e => console.error('PAGEERR', e.message)); p.on('console', m => m.type() === 'error' && console.error('CONSOLE', m.text()));
await p.addInitScript(`window.__TIMING=${fs.readFileSync(__dirname + '/timing.json')}`);
await p.goto(url); await p.waitForFunction('window.READY === true', null, { timeout: 60000 });
const dur = await p.evaluate('window.DURATION'); const n = Math.ceil(dur * +fps);
const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', fps, '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '17', out], { stdio: ['pipe', 'inherit', 'inherit'] });
const t0 = Date.now();
for (let i = 0; i < n; i++) { await p.evaluate(t => window.setT(t), i / +fps); const buf = await p.screenshot({ type: 'jpeg', quality: 92 }); if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r)); if (i % 30 === 0) console.log(`frame ${i}/${n} ${(Date.now() - t0) / 1000 | 0}s`); }
ff.stdin.end(); await new Promise(r => ff.on('close', r)); await b.close(); console.log('done', n);

})();
