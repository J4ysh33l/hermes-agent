// World: a town square for speeches, crowds and arrivals — town hall with a balcony (anchor "balcony"), fountain,
// clock tower, a ring of shops with awnings, market stalls, lamps with bunting, trees, flags; farms and hills beyond.
// options: seed, shops (sign texts). anchors: centre, balcony, fountain.
import { THREE, Kit, makeRng } from "../core.js";
import { T, PROPS } from "../props.js";
import { shop, clockTower, townHall, cottage } from "../buildings.js";
import { smoke, flags, dust } from "../life.js";
import { landscape } from "./landscape.js";

export function plaza(ctx, o = {}) {
  const r = makeRng(o.seed ?? 8);
  const land = landscape(ctx, { seed: o.seed ?? 8, zones: [{ x: 0, z: 0, r: 150, h: 0 }], roads: [[[0, -150], [0, -600], [200, -1200]], [[150, 0], [700, 40], [1400, -100]]], farms: 18, farmR: [260, 900], villages: [{ x: -260, z: -200, n: 9 }, { x: 260, z: 230, n: 8 }] });
  const { group, heightAt } = land;
  const kit = new Kit({ chunk: 100 });
  kit.box(150, 0.3, 150, 0xc8bca8, { y: 0.15, mat: T.tiles(), tile: [3, 3], noShadow: true });
  kit.box(60, 0.32, 60, 0xb8a890, { y: 0.16, mat: T.cobble(), tile: [2.5, 2.5], noShadow: true });
  PROPS.fountain(kit, { x: 0, z: 0 });
  const fl = [];
  const th = townHall(kit, { x: 0, z: -48, w: 40, text: o.hallSign ?? "TOWN HALL" }); fl.push(...th.flags);
  kit.box(10, 0.6, 4, 0xffffff, { y: 9, z: -48 + 9 + 2 + 3.2 }); PROPS.railing(kit, { y: 9.3, z: -48 + 9 + 2 + 5, len: 10 }); // balcony
  const ct = clockTower(kit, { x: -42, z: -30, h: 34 }); fl.push(...ct.flags);
  const names = o.shops ?? ["BAKERY", "CAFE", "TOYS", "BOOKS", "HATS", "PIZZA", "PETS", "SHOES"];
  const chimneys = [];
  names.forEach((text, i) => { const side = i < 4 ? -1 : 1, k = i % 4; shop(kit, { x: side * 58, z: -24 + k * 18, ry: -side * Math.PI / 2, w: 14, d: 10, h: r.range(6, 9), text, seed: i }); });
  for (let i = 0; i < 6; i++) { const c = cottage(kit, { x: -45 + i * 18, z: 62, ry: Math.PI, fence: false, seed: 30 + i }); chimneys.push(...c.chimneys); }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; PROPS.lamp(kit, { x: Math.cos(a) * 26, z: Math.sin(a) * 26, ry: -a }); }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, b = ((i + 1) / 8) * Math.PI * 2; PROPS.bunting(kit, { a: [Math.cos(a) * 26 + 1.2, 6.6, Math.sin(a) * 26], b: [Math.cos(b) * 26 + 1.2, 6.6, Math.sin(b) * 26], seed: i }); }
  for (let i = 0; i < 6; i++) PROPS.stall(kit, { x: -20 + i * 8, z: 38, ry: Math.PI, seed: i, color: ["#d8433a", "#2f8a8a", "#e8a020", "#3b6fd1", "#8a3b8a", "#5ac85a"][i] });
  for (const [x, z] of [[-34, 20], [34, 20], [-34, -14], [34, -14], [-20, 48], [20, 48]]) { kit.box(3, 0.8, 3, 0xd8d0c0, { x, y: 0.4, z }); PROPS.tree(kit, { x, y: 0.6, z, size: 1 }); }
  for (let i = 0; i < 6; i++) PROPS.bench(kit, { x: Math.cos(i) * 14, z: Math.sin(i) * 14, ry: -i + Math.PI / 2 });
  for (let i = 0; i < 10; i++) PROPS.flowerBed(kit, { x: -30 + i * 6.6, z: -24, w: 4.5, seed: i });
  kit.build(group);
  const life = [smoke({ points: [...chimneys, ...land.chimneys] }), flags({ points: fl, size: 2.4 }), dust({ count: 200 })];
  for (const l of life) group.add(l.object);
  return {
    group, heightAt, haze: 0.0004,
    anchors: { centre: new THREE.Vector3(0, 0, 0), balcony: new THREE.Vector3(0, 9.3, -48 + 15), fountain: new THREE.Vector3(0, 0, 0) },
    update(t, state = {}, c = {}) { for (const l of [...life, ...land.life]) l.update(t, c.camera); },
  };
}
