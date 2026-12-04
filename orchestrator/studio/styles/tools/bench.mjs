// ms per frame on a fixed set of frames:
//   node orchestrator/studio/styles/tools/bench.mjs <page-dir> [--preview] [--frames 10,60,...] [--passes]
// Prints the mean grabFrame time (render + JPEG encode, as render.mjs pays it) and, when the page exposes
// window.STATS(), its draw calls / triangles on the last frame. Frames default to 12 spread over the reel.
// --passes also splits each frame by post pass, timed from outside (no page changes): every pass's render() is
// wrapped with a 1×1 readPixels before and after (a real sync; gl.finish() is not one here), so SwiftShader's work is billed to the pass that queued it.
//   render  the scene into the HDR target (RenderPass, or the engine's own renderer.render)
//   bokeh   BokehPass (only on shots with DOF)      bloom   UnrealBloomPass
//   output  OutputPass, or the engine's final full-screen pass (roblox: DOF + grade + tone map in one)
//   effects pmndrs EffectPass (reel/look/post.js: bloom + DOF + grade + vignette + tone mapping in one)
//   rest    everything else: scene update, captions, copy to the 2D canvas, JPEG encode
// --init 'window.__OUTLINE="effect"' runs before the page (switches for comparisons).
// --skip bloom,bokeh turns those passes into no-ops (for a cross-check by subtraction; the frames look wrong).
// The syncs cost a little themselves, so the --passes total runs a few % over the plain mean.
import { chromium } from 'playwright';
import { addCustom, block } from './custom-src.mjs';
import fs from 'node:fs';
import path from 'node:path';

const PASSES = async (skip) => {
  const P = 'three/addons/postprocessing/';
  const [THREE, ...mods] = await Promise.all(['three', P + 'RenderPass.js', P + 'BokehPass.js', P + 'UnrealBloomPass.js',
    P + 'OutputPass.js', P + 'Pass.js'].map((m) => import(m)));
  const [{ RenderPass }, { BokehPass }, { UnrealBloomPass }, { OutputPass }, { FullScreenQuad }] = mods;
  const sums = (window.PASS_MS = {});
  let depth = 0, gl = null;
  const px = new Uint8Array(4);
  const sync = () => { // a 1×1 read waits for every queued command (gl.finish() does not, under Chromium + SwiftShader)
    const fb = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  };
  const wrap = (proto, label) => {
    const f = proto.render;
    proto.render = function (...a) {
      if (!gl) { const r = this.getContext ? this : a[0]; gl = r?.getContext?.(); }
      if (!depth && skip.includes(label)) return;
      if (depth++ || !gl) { try { return f.apply(this, a); } finally { depth--; } }
      sync();
      const t0 = performance.now();
      try { return f.apply(this, a); } finally { sync(); sums[label] = (sums[label] || 0) + performance.now() - t0; depth--; }
    };
  };
  // WebGLRenderer sets render() per instance, so the page's own renderer is wrapped where it exposes one
  const own = window.ENGINE?.renderer || window.RENDERER;
  if (own) { gl = own.getContext(); wrap(own, 'render'); }
  wrap(RenderPass.prototype, 'render');
  wrap(BokehPass.prototype, 'bokeh');
  wrap(UnrealBloomPass.prototype, 'bloom');
  wrap(OutputPass.prototype, 'output');
  wrap(FullScreenQuad.prototype, 'output');
  // pmndrs/postprocessing (reel/look/post.js): the scene render, then one EffectPass for all the effects
  try {
    const pp = await import('postprocessing');
    wrap(pp.RenderPass.prototype, 'render');
    wrap(pp.EffectPass.prototype, 'effects');
  } catch { /* the page has no postprocessing in its import map */ }
};

(async () => {
  const args = process.argv.slice(2), dir = path.resolve(args[0]);
  const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
  const preview = args.includes('--preview'), scale = preview ? 0.5 : 1, passes = args.includes('--passes');
  const b = await chromium.launch({ args: ['--allow-file-access-from-files', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1080 * scale, height: 1920 * scale } });
  p.on('pageerror', (e) => console.error('PAGEERR', e.message));
  const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : 'null');
  const shotsText = read(path.resolve(opt('shots', dir + '/shots.json')));
  await block(p); await addCustom(p, dir, shotsText);
  await p.addInitScript(`window.__WORDS=${read(dir + '/audio/words.json')}; window.__SHOTS=${shotsText}; window.__SCALE=${scale}; ${opt('init', '')}`);
  const tl = Date.now();
  await p.goto('file://' + dir + '/index.html'); await p.evaluate('window.ready');
  const load = Date.now() - tl;
  const total = await p.evaluate('window.FRAMES || 0');
  const frames = opt('frames') ? opt('frames').split(',').map(Number)
    : Array.from({ length: 12 }, (_, k) => Math.round(((k + 0.5) / 12) * ((total || 900) - 1)));
  await p.evaluate(() => window.grabFrame(5));
  const skip = (opt('skip', '') || '').split(',').filter(Boolean);
  if (passes || skip.length) await p.evaluate(PASSES, skip);
  const times = [];
  for (const f of frames) { const t0 = Date.now(); await p.evaluate((i) => window.grabFrame(i), f); times.push(Date.now() - t0); }
  const stats = await p.evaluate('window.STATS ? JSON.stringify(window.STATS()) : ""');
  const size = await p.evaluate('[document.querySelector("canvas").width, document.querySelector("canvas").height].join("x")');
  const mean = times.reduce((a, b) => a + b, 0) / times.length;
  console.log(`${size}: ${Math.round(mean)} ms/frame (page load ${load} ms) frames ${frames.join(',')} per-frame ${times.join(' ')} ${stats}`);
  if (passes) {
    const ms = await p.evaluate('window.PASS_MS'), n = frames.length, known = Object.values(ms).reduce((a, b) => a + b, 0) / n;
    const row = { ...Object.fromEntries(Object.entries(ms).map(([k, v]) => [k, v / n])), rest: mean - known };
    console.log('passes ms/frame: ' + Object.entries(row).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(' · '));
    console.log('PASSJSON ' + JSON.stringify({ size, mean, ...row }));
  }
  await b.close();
})();
