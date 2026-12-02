// World: "the richer you are, the higher your house is". A poor district on the ground (dirt, shacks, trash, a
// fence), sky towers of every height rising through a sea of clouds, penthouse decks on top (glass villa, pool,
// palms, basketball court, private elevator). options: towers (count), cloudY (cloud sea height), seed.
// anchors: dump (ground centre), penthouse (top of the hero tower), cloudY.
import { THREE, Kit, M, makeRng, unitGeo } from "../core.js";
import { T, PROPS } from "../props.js";
import { skyTower, shack, apartment } from "../buildings.js";
import { makeHeight, terrain, mountains, forest } from "../terrain.js";
import { cloudLayer } from "../sky.js";
import { birds, smoke, dust } from "../life.js";

function penthouse(kit, { x, y, z, w, seed }) {
  const r = makeRng(seed), s = w * 1.1;
  kit.push({ x, y, z });
  kit.box(s * 2, 1, s * 2, 0xf6f8ff, { y: 0.5, mat: T.tiles(), tile: [3, 3] });
  kit.box(s * 0.9, 0.5, s * 0.7, 0x3fc7f2, { x: -s * 0.4, y: 1.1, z: s * 0.4, mat: M.glossy() });
  kit.box(s * 0.95, 0.6, 0.4, 0xffffff, { x: -s * 0.4, y: 1.2, z: s * 0.4 + s * 0.36 }); kit.box(s * 0.95, 0.6, 0.4, 0xffffff, { x: -s * 0.4, y: 1.2, z: s * 0.4 - s * 0.36 });
  kit.box(s * 0.9, 6, s * 0.7, 0xffffff, { x: s * 0.45, y: 4, z: -s * 0.35 });
  kit.box(s * 0.8, 4, 0.2, 0x2a3d52, { x: s * 0.45, y: 4, z: -s * 0.35 + s * 0.36, mat: M.glass() });
  kit.box(s, 0.6, s * 0.8, 0xe8b923, { x: s * 0.45, y: 7.3, z: -s * 0.35, mat: M.gold() });
  for (let i = 0; i < 3; i++) PROPS.palm(kit, { x: -s * 0.9 + i * s * 0.3, y: 1, z: -s * 0.8 });
  if (r() < 0.5) { kit.box(s * 0.8, 0.1, s * 0.6, 0xd86a3a, { x: s * 0.4, y: 1.06, z: s * 0.5 }); kit.box(0.3, 5, 0.3, 0x333333, { x: s * 0.4, y: 3.5, z: s * 0.78 }); kit.box(1.6, 1.2, 0.1, 0xffffff, { x: s * 0.4, y: 5.8, z: s * 0.7 }); }
  kit.cyl(1.6, 1.6, 7, 0xbfe8ff, { x: -s * 0.9, y: 4.5, z: s * 0.9, mat: M.glass(), seg: 14 });
  for (const yy of [1.2, 4.5, 7.8]) kit.cyl(1.75, 1.75, 0.3, 0xe8b923, { x: -s * 0.9, y: yy, z: s * 0.9, mat: M.gold(), seg: 14 });
  for (let i = 0; i < 4; i++) kit.box(s * 2, 1.1, 0.12, 0xffffff, { y: 1.5, z: (i < 2 ? -1 : 1) * s, ry: i % 2 ? 0 : 0, mat: M.glass() });
  kit.pop();
}

export function skyTowers(ctx, o = {}) {
  const seed = o.seed ?? 31, r = makeRng(seed), cloudY = o.cloudY ?? 250;
  const group = new THREE.Group(); ctx.scene.add(group);
  const heightAt = makeHeight({ seed, zones: [{ x: 0, z: 0, r: 520, h: 0 }], amp: 26, fade: 200 });
  group.add(terrain({ seed, heightAt }));
  const kit = new Kit({ chunk: 120 });
  // the dump: dirt, shacks, trash, tires, fence, laundry
  kit.add(unitGeo("disc", () => new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2)), 0x5a3a28, { y: 0.08, s: 70, noShadow: true });
  for (let i = 0; i < 14; i++) { const a = r() * 6.28, d = r.range(8, 50); kit.sphere(r.range(3, 7), r.pick([0x8a7a6a, 0x6a5a4a, 0x9a8a70]), { x: Math.cos(a) * d, y: 0, z: Math.sin(a) * d, sy: 0.45, mat: M.flat(), detail: 1 }); }
  const chimneys = [];
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28 + 0.3, d = r.range(18, 44); const s = shack(kit, { x: Math.cos(a) * d, z: Math.sin(a) * d, ry: -a + Math.PI / 2, seed: i, text: `No. ${i + 1}` }); chimneys.push(...s.chimneys); }
  for (let i = 0; i < 40; i++) { const a = r() * 6.28, d = r.range(5, 62); PROPS[r.pick(["trashBag", "tire", "crates", "barrel", "rock", "trashBag"])](kit, { x: Math.cos(a) * d, z: Math.sin(a) * d, ry: r() * 6 }); }
  for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.28; PROPS.fence(kit, { x: Math.cos(a) * 72, z: Math.sin(a) * 72, ry: -a + Math.PI / 2, len: 19, color: 0x8a7a6a }); }
  // towers: poor apartments near, sky towers further, heights growing with distance from the dump
  const towers = [];
  for (let i = 0; i < (o.towers ?? 46); i++) {
    const a = r() * 6.28, d = r.range(95, 520), x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (towers.some((t) => Math.hypot(t.x - x, t.z - z) < 40)) continue;
    const h = d < 160 ? r.range(30, 70) : r.range(cloudY + 30, cloudY + 380), w = h < 80 ? r.range(14, 20) : r.range(10, 16);
    towers.push({ x, z, h, w });
    if (h < 80) apartment(kit, { x, z, h, w, d: w, ry: r() * 6, color: r.pick([0xf6e8d8, 0xe8f0ff, 0xd8e8f0, 0xf0e0f0]) });
    else { skyTower(kit, { x, z, h, w, round: r() < 0.35, color: r.pick([0xeaf4ff, 0xe0ecff, 0xf4f8ff]) }); penthouse(kit, { x, y: h + 11.2, z, w, seed: i }); }
  }
  // floor numbers painted on the nearest tall towers (1, 2, 3 … every 20 units)
  const hero = towers.filter((t) => t.h > 80).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
  if (hero) for (let f = 1; f * 20 < hero.h; f++) PROPS.shopSign(kit, { x: hero.x, y: f * 20 - 3, z: hero.z + hero.w / 2 + 0.25, w: 3, h: 3, text: String(f), bg: "#ffffff", fg: "#d8a020", border: "#ffffff" });
  kit.build(group);
  group.add(forest({ seed: seed + 1, clusters: 70, area: [-1500, 1500, -1500, 1500], allow: (x, z) => Math.hypot(x, z) > 560, heightAt }));
  group.add(mountains({ seed: seed + 2, count: 16 }));
  // sea of clouds at cloudY (dense, flat) + high puffs
  group.add(cloudLayer(ctx.sky, { seed: seed + 3, count: 150, box: [-700, 700, -700, 700], y: [cloudY - 10, cloudY + 15], s: [26, 48], stretch: 1.3 }));
  group.add(cloudLayer(ctx.sky, { seed: seed + 4, count: 30, r: [800, 2400], y: [cloudY - 40, cloudY + 40], s: [60, 120], stretch: 1.6 }));
  group.add(cloudLayer(ctx.sky, { seed: seed + 5, count: 20, r: [800, 2400], y: [cloudY + 300, cloudY + 500], s: [20, 40] }));
  const life = [smoke({ points: chimneys, perChimney: 4, size: 0.7, rise: 7, color: 0x9a9a9a }), birds({ seed, count: 10, center: [0, cloudY + 60, 0], radius: 160 }), dust({ count: 200, color: 0xe8d8b0 })];
  for (const l of life) group.add(l.object);
  return {
    group, heightAt, haze: 0.00045,
    anchors: { dump: new THREE.Vector3(0, 0, 0), penthouse: hero ? new THREE.Vector3(hero.x, hero.h + 12, hero.z) : null, cloudY },
    update(t, state = {}, c = {}) { for (const l of life) l.update(t, c.camera); },
  };
}
