// The shared background every outdoor world sits in: rolling patchwork terrain, roads with traffic, farms
// (cottages, barns, silos, windmills), forest clusters, pale lilac snowy mountains on the horizon, birds. Clouds are
// painted in the sky dome (sky.js); 3D cloud layers only on request (o.clouds), since in low shots they read as balloons.
// Worlds call landscape() with their own flat zones and roads; nothing here is specific to one story.
import { THREE, Kit, makeRng } from "../core.js";
import { makeHeight, terrain, mountains, forest, road } from "../terrain.js";
import { cloudLayer } from "../sky.js";
import { cottage, barn, waterTower } from "../buildings.js";
import { PROPS } from "../props.js";
import { birds, traffic, windmills, windmillBase } from "../life.js";

export function landscape(ctx, o = {}) {
  const seed = o.seed ?? 3, r = makeRng(seed + 100);
  const zones = o.zones ?? [];
  const roads = o.roads ?? [];
  const roadZones = roads.flatMap((pts) => pts.slice(0, -1).map((p, i) => { const q = pts[i + 1]; const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 30); return Array.from({ length: n + 1 }, (_, k) => ({ x: p[0] + (q[0] - p[0]) * k / n, z: p[1] + (q[1] - p[1]) * k / n, r: (o.roadWidth ?? 14) * 0.9, h: undefined })); }).flat());
  const flatAt = makeHeight({ seed, zones, amp: o.hills ?? 34, fade: o.fade ?? 140 });
  // roads follow the terrain but are smoothed: sample the hill height along them and flatten a strip there
  const heightRaw = flatAt;
  const roadH = roadZones.map((z) => ({ ...z, h: heightRaw(z.x, z.z) * 0.6 }));
  const heightAt = makeHeight({ seed, zones: [...zones, ...roadH], amp: o.hills ?? 34, fade: o.fade ?? 140 });
  const group = new THREE.Group(); ctx.scene.add(group);
  group.add(terrain({ seed, heightAt, texSpan: o.texSpan ?? 2400 }));
  const inZone = (x, z, pad = 0) => zones.some((zn) => (zn.r ? Math.hypot(x - zn.x, z - zn.z) < zn.r + pad : Math.abs(x - zn.x) < zn.w / 2 + pad && Math.abs(z - zn.z) < zn.d / 2 + pad));
  const nearRoad = (x, z, pad) => roadZones.some((rz) => Math.hypot(x - rz.x, z - rz.z) < pad);

  const kit = new Kit({ chunk: 300 });
  for (const pts of roads) road(kit, pts, { width: o.roadWidth ?? 14, heightAt, y: 0.12 });
  // farms
  const farms = [], life = [], chimneys = [], mills = [];
  const nFarms = o.farms ?? 14;
  for (let i = 0, tries = 0; i < nFarms && tries < 400; tries++) {
    const a = r() * Math.PI * 2, d = r.range(o.farmR?.[0] ?? 260, o.farmR?.[1] ?? 900), x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (inZone(x, z, 60) || nearRoad(x, z, 40) || farms.some((f) => Math.hypot(f[0] - x, f[1] - z) < 90)) continue;
    farms.push([x, z]); i++;
    const y = heightAt(x, z), ry = r() * 6.28;
    const c = cottage(kit, { x, y, z, ry, seed: r.int(1, 999) }); chimneys.push(...c.chimneys);
    if (r() < 0.7) barn(kit, { x: x + Math.cos(ry) * 26, y: heightAt(x + Math.cos(ry) * 26, z - Math.sin(ry) * 26), z: z - Math.sin(ry) * 26, ry: ry + 0.3, color: r.pick([0xc8342e, 0xc8342e, 0x3b6fd1, 0xe8a020]) });
    if (r() < 0.5) { const wx = x - Math.cos(ry) * 30, wz = z + Math.sin(ry) * 28, wy = heightAt(wx, wz); windmillBase(kit, { x: wx, y: wy, z: wz, ry: r() * 6 }); mills.push({ x: wx, y: wy, z: wz, ry: r() * 6 }); }
    for (let k = 0; k < 6; k++) { const px = x + r.range(-30, 30), pz = z + r.range(-30, 30); PROPS[r.pick(["bush", "rock", "crates", "barrel", "hedge", "tree"])](kit, { x: px, y: heightAt(px, pz), z: pz, ry: r() * 6 }); }
  }
  // villages: small clusters of cottages (density in the middle distance)
  for (const v of o.villages ?? []) {
    for (let i = 0, tries = 0; i < (v.n ?? 8) && tries < 200; tries++) {
      const x = v.x + r.range(-1, 1) * (v.r ?? 60), z = v.z + r.range(-1, 1) * (v.r ?? 60);
      if (inZone(x, z, 20) || nearRoad(x, z, 16) || farms.some((f) => Math.hypot(f[0] - x, f[1] - z) < 22)) continue;
      farms.push([x, z]); i++;
      const c = cottage(kit, { x, y: heightAt(x, z), z, ry: r.int(0, 3) * Math.PI / 2 + r.range(-0.2, 0.2), seed: r.int(1, 999), fence: r() < 0.5, w: r.range(8, 12), h: r.range(5, 8) });
      chimneys.push(...c.chimneys);
    }
  }
  if (o.waterTower) waterTower(kit, { x: o.waterTower[0], y: heightAt(o.waterTower[0], o.waterTower[1]), z: o.waterTower[1] });
  kit.build(group);
  if (mills.length) life.push(windmills({ list: mills }));
  // trees: clusters + road-side rows
  const allow = (x, z) => !inZone(x, z, 10) && !nearRoad(x, z, 14) && !farms.some((f) => Math.hypot(f[0] - x, f[1] - z) < 30);
  group.add(forest({ seed: seed + 1, clusters: o.treeClusters ?? 220, perCluster: [6, 18], spread: 36, area: o.treeArea ?? [-1300, 1300, -1300, 1300], allow, heightAt }));
  const rows = [];
  for (const pts of roads) for (let i = 0; i < pts.length - 1; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], L = Math.hypot(x1 - x0, z1 - z0), nx = (z1 - z0) / L, nz = -(x1 - x0) / L; for (let d = 10; d < L; d += 22) for (const s of [-1, 1]) { const x = x0 + (x1 - x0) * d / L + nx * s * 16, z = z0 + (z1 - z0) * d / L + nz * s * 16; if (!inZone(x, z, 6)) rows.push({ x, z, kind: "round" }); } }
  if (rows.length) group.add(forest({ seed: seed + 2, list: rows, heightAt, scale: [0.9, 1.2] }));
  // every wide shot shows the horizon with mountains (kit rule): close enough to read through the far haze (700–2600)
  if (o.mountains !== false) group.add(mountains({ seed: seed + 3, count: o.mountainCount ?? 28, r: o.mountainR ?? [1200, 2100], h: o.mountainH ?? [140, 340] }));
  // 3D clouds (opt-in, o.clouds = { far, mid, high } counts): far horizon bank, mid cumulus, high small puffs
  const cl = o.clouds ?? {};
  if (cl.far) group.add(cloudLayer(ctx.sky, { seed: seed + 4, count: cl.far, r: [2300, 3400], y: [120, 260], s: [110, 200], stretch: 1.8 }));
  if (cl.mid) group.add(cloudLayer(ctx.sky, { seed: seed + 5, count: cl.mid, r: [450, 1900], y: [200, 340], s: [30, 70] }));
  if (cl.high) group.add(cloudLayer(ctx.sky, { seed: seed + 6, count: cl.high, r: [300, 2200], y: [420, 620], s: [20, 40], stretch: 1.4 }));
  if (o.traffic !== false && roads.length) life.push(traffic({ seed: seed + 7, paths: roads, count: o.cars ?? 14, heightAt, speed: 10 }));
  life.push(birds({ seed: seed + 8, count: 12, center: o.birdCenter ?? [0, 70, 0], radius: 110 }));
  for (const l of life) group.add(l.object);
  return { group, heightAt, life, chimneys, inZone };
}
