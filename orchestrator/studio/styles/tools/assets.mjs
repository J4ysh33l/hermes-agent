// Build the shared reel asset library: node orchestrator/studio/styles/tools/assets.mjs [--src DIR] [--only pack,…]
//
// Reads orchestrator/studio/reel/lib/packs.json (git repos at pinned commits, the folders to take and their kind),
// clones each pack into --src (default ~/.cache/hermes-assets; nothing there is committed), optimises every glTF
// with gltf-transform (dedup, prune, meshopt geometry, WebP textures ≤ 512 px, resampled animation; skinned
// characters are never simplified) into reel/lib/assets/<pack>/<name>.glb, and writes reel/lib/catalog.json (packs marked inGit, committed with
// their assets) and catalog.local.json (the rest, gitignored like their assets):
//   { "<pack>/<name>": { kind, pack, file, tris, size: [x, y, z], animations: [...], rig?, rigFile? } }
// Characters that share a skeleton ("rig" in packs.json) keep their clips once, in assets/rigs/<rig>.glb.
// catalog.json is what the shots schema's enums and the pages' loader read, so a new pack is one packs.json entry
// and one run of this tool.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/core';
import { prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LIB = path.resolve(HERE, '../../reel/lib');
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const SRC = path.resolve(opt('src', path.join(os.homedir(), '.cache/hermes-assets')));
const ONLY = opt('only', '').split(',').filter(Boolean);
const CLI = path.resolve(HERE, '../node_modules/.bin/gltf-transform');
const { packs } = JSON.parse(fs.readFileSync(path.join(LIB, 'packs.json'), 'utf8'));
// catalog.json (committed) lists the inGit packs; catalog.local.json (gitignored) the ones built locally only
const catalogFile = path.join(LIB, 'catalog.json'), localFile = path.join(LIB, 'catalog.local.json');
const readJson = (f) => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
const catalog = { ...readJson(catalogFile), ...readJson(localFile) };

await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const slug = (s) => s.toLowerCase().replace(/\.(glb|gltf)$/, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

for (const [name, pack] of Object.entries(packs)) {
  if (ONLY.length && !ONLY.includes(name)) continue;
  const dir = path.join(SRC, name);
  if (!fs.existsSync(path.join(dir, '.git'))) {
    fs.mkdirSync(dir, { recursive: true });
    execFileSync('git', ['init', '-q'], { cwd: dir });
    execFileSync('git', ['remote', 'add', 'origin', pack.repo], { cwd: dir });
  }
  const head = (() => { try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dir, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } })();
  if (head !== pack.commit) {
    execFileSync('git', ['fetch', '-q', '--depth', '1', 'origin', pack.commit], { cwd: dir, stdio: 'inherit' });
    execFileSync('git', ['checkout', '-q', 'FETCH_HEAD'], { cwd: dir });
  }
  for (const k of Object.keys(catalog)) if (catalog[k].pack === name) delete catalog[k];
  fs.rmSync(path.join(LIB, 'assets', name), { recursive: true, force: true });
  fs.mkdirSync(path.join(LIB, 'assets', name), { recursive: true });
  for (const take of pack.take) {
    const files = fs.readdirSync(path.join(dir, take.dir)).filter((f) => /\.(glb|gltf)$/i.test(f)).sort();
    for (const f of files) {
      const id = `${name}/${slug(f)}`, out = path.join(LIB, 'assets', name, slug(f) + '.glb');
      const flags = ['--compress', 'meshopt', '--texture-compress', 'webp', '--texture-size', '512', '--flatten', 'false',
        '--join', take.kind === 'character' ? 'false' : 'true', '--simplify', 'false', '--instance', 'false'];
      execFileSync(CLI, ['optimize', path.join(dir, take.dir, f), out, ...flags], { stdio: ['ignore', 'ignore', 'inherit'] });
      const doc = await io.read(out), root = doc.getRoot();
      const b = getBounds(root.getDefaultScene() || root.listScenes()[0]);
      let tris = 0;
      for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
        const n = p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount(); tris += Math.round(n / 3);
      }
      let animations = root.listAnimations().map((a) => a.getName());
      if (take.rig && animations.length) {
        // the clips live once per rig: keep the fullest set in assets/rigs/<rig>.glb, store the character without them
        const rigFile = path.join(LIB, 'assets/rigs', take.rig + '.glb');
        const had = fs.existsSync(rigFile) ? (await io.read(rigFile)).getRoot().listAnimations().length : 0;
        if (animations.length > had) { fs.mkdirSync(path.dirname(rigFile), { recursive: true }); fs.copyFileSync(out, rigFile); }
        for (const a of root.listAnimations()) a.dispose();
        await doc.transform(prune());
        await io.write(out, doc);
        animations = (await io.read(rigFile)).getRoot().listAnimations().map((a) => a.getName());
      }
      catalog[id] = { kind: take.kind, pack: name, file: `assets/${name}/${slug(f)}.glb`, tris,
        size: b.max.map((v, i) => +(v - b.min[i]).toFixed(3)),
        ...(take.rig ? { rig: take.rig, rigFile: `assets/rigs/${take.rig}.glb` } : {}),
        ...(animations.length ? { animations } : {}) };
      process.stdout.write('.');
    }
  }
  const bytes = fs.readdirSync(path.join(LIB, 'assets', name)).reduce((a, f) => a + fs.statSync(path.join(LIB, 'assets', name, f)).size, 0);
  console.log(` ${name}: ${Object.values(catalog).filter((c) => c.pack === name).length} assets, ${(bytes / 1e6).toFixed(2)} MB`);
}
for (const [file, inGit] of [[catalogFile, true], [localFile, false]]) {
  const keys = Object.keys(catalog).filter((k) => !!packs[catalog[k].pack]?.inGit === inGit).sort();
  const part = Object.fromEntries(keys.map((k) => [k, catalog[k]]));
  fs.writeFileSync(file, JSON.stringify(part, null, 0).replace(/\},"/g, '},\n"') + '\n');
  console.log(`catalog: ${keys.length} assets → ${file}`);
}
