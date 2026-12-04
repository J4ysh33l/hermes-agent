// The names a style's shots.json may use, read from its lib/ (the page's vocab.js exports VOCAB) → <reel>/vocab.json,
// with the mixer's sound kinds added. reel/check.py checks shots against it; the shot brief lists it for Claude.
//   node orchestrator/studio/styles/tools/vocab.mjs <reel-dir>
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { KINDS, BEDS } from './mix.mjs';

const dir = path.resolve(process.argv[2] || '.');
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
for (const k of Object.keys(map.imports)) map.imports[k] = new URL(map.imports[k], pathToFileURL(dir + '/')).href;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vocab-'));
fs.writeFileSync(path.join(tmp, 'v.html'), `<script type="importmap">${JSON.stringify(map)}</script>
<script type="module">import { VOCAB } from ${JSON.stringify(pathToFileURL(path.join(dir, 'vocab.js')).href)}; window.VOCAB = VOCAB;</script>`);
const b = await chromium.launch({ args: ['--allow-file-access-from-files', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(pathToFileURL(path.join(tmp, 'v.html')).href);
const vocab = await p.waitForFunction('window.VOCAB', null, { timeout: 30000 }).then((h) => h.jsonValue()).catch(() => null);
await b.close(); fs.rmSync(tmp, { recursive: true, force: true });
if (!vocab) { console.error('no VOCAB from ' + dir + '/vocab.js: ' + errs.join('; ')); process.exit(1); }
vocab.sfx = Object.keys(KINDS); vocab.bed = [...BEDS];
fs.writeFileSync(path.join(dir, 'vocab.json'), JSON.stringify(vocab, null, 1) + '\n');
console.log(Object.entries(vocab).map(([k, v]) => `${k} ${v.length}`).join(' · ') + ' → ' + path.join(dir, 'vocab.json'));
