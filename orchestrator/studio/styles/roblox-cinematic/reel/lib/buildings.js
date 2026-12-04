// Buildings, all static (added to a Kit). Each returns anchors (chimney tops for smoke, flag tops, doors) so the
// world can attach life. BUILDINGS[name] is the registry shots.json uses.
import { THREE, M, makeRng, unitGeo } from "./core.js";
import { T, PROPS } from "./props.js";

const WALLS = [0xeaf3ff, 0xfff0d6, 0xe3f6ea, 0xfde2ee, 0xefe2ff, 0xfff3b8, 0xd8f0ff, 0xffe0c8];
const ROOFS = [0x2f6f6a, 0xb8433a, 0x3a4b8a, 0x6a3b8a, 0xd0633a, 0x2b8a4a, 0x4a6ad0, 0x8a3b5a];
const TRIM = 0xffffff, WOOD = 0x8a5a3b;
export const PALETTE = { WALLS, ROOFS };

function roof(kit, type, w, d, h, color, y) {
  if (type === "gable") {
    kit.gable(w + 1.2, h, d + 1.2, color, { y, mat: T.shingle() });
    kit.box(0.5, 0.4, d + 1.4, color, { y: y + h, shade: 0.7 });
  } else if (type === "flat") {
    kit.box(w + 0.4, 0.5, d + 0.4, color, { y: y + 0.25, shade: 0.8 });
    for (const [sx, sz, ww, dd] of [[0, 1, w + 0.4, 0.4], [0, -1, w + 0.4, 0.4], [1, 0, 0.4, d + 0.4], [-1, 0, 0.4, d + 0.4]]) kit.box(ww, 0.9, dd, TRIM, { x: sx * (w / 2), y: y + 0.9, z: sz * (d / 2) });
  } else kit.pyramid(w + 1.4, h, d + 1.4, color, { y, mat: T.shingle() });
}

// house on stilts: plank stilts, siding walls with closed shutters, windows on the UNDERSIDE (lit), stairs, chimney
export function stiltHouse(kit, o = {}) {
  const r = makeRng(o.seed ?? 1), w = o.w ?? 14, d = o.d ?? 14, h = o.h ?? 9, lift = o.lift ?? 5;
  const wall = o.wall ?? r.pick(WALLS), roofC = o.roof ?? r.pick(ROOFS), type = o.roofType ?? r.pick(["pyramid", "gable", "gable", "pyramid", "flat"]);
  const out = { chimneys: [], flags: [], door: null };
  kit.push({ x: o.x || 0, y: o.y || 0, z: o.z || 0, ry: o.ry || 0 });
  for (const [x, z] of [[-w / 2 + 1, -d / 2 + 1], [w / 2 - 1, -d / 2 + 1], [-w / 2 + 1, d / 2 - 1], [w / 2 - 1, d / 2 - 1], [0, -d / 2 + 1], [0, d / 2 - 1]]) kit.box(1.1, lift, 1.1, WOOD, { x, y: lift / 2, z, mat: T.planks(), tile: [1.2, 2] });
  kit.box(w + 0.6, 0.6, d + 0.6, 0xd8c8b0, { y: lift + 0.1, mat: T.planks(), tile: [3, 3] }); // floor slab / deck
  kit.box(w, h, d, wall, { y: lift + 0.4 + h / 2, mat: T.siding(), tile: [6, 5] });
  kit.box(w * 0.92, 0.05, d * 0.92, 0xffffff, { y: lift - 0.22, mat: T.under(), tile: [w * 0.92 / 2, d * 0.92 / 2], noShadow: true }); // underside windows
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) kit.box(0.5, h, 0.5, TRIM, { x: sx * w / 2, y: lift + 0.4 + h / 2, z: sz * d / 2 });
  kit.box(w + 0.3, 0.4, d + 0.3, TRIM, { y: lift + 0.4 + h });
  roof(kit, type, w, d, h * 0.5, roofC, lift + 0.6 + h);
  // door + stairs on +z
  kit.box(2.4, 4.4, 0.3, o.doorColor ?? r.pick([0x6b3f22, 0x2f6f6a, 0xb8433a, 0x3a4b8a]), { y: lift + 2.6, z: d / 2 + 0.15 });
  kit.box(2.9, 0.3, 0.35, TRIM, { y: lift + 4.9, z: d / 2 + 0.2 });
  kit.box(4, 0.3, 2.4, 0xc8a878, { y: lift + 0.3, z: d / 2 + 1.4, mat: T.planks(), tile: [1.5, 1.5] });
  for (let i = 0; i < 6; i++) kit.box(2.6, 0.25, 0.9, 0xb08a5a, { y: lift - (i + 0.5) * (lift / 6), z: d / 2 + 2.3 + i * 0.75 });
  for (const s of [-1, 1]) { kit.box(0.14, 0.14, Math.hypot(lift, 4.6), TRIM, { x: s * 1.4, y: lift / 2 + 1.3, z: d / 2 + 4.6, rx: Math.atan2(lift, 4.6) }); kit.box(0.14, 1.4, 0.14, TRIM, { x: s * 1.4, y: 0.7, z: d / 2 + 6.9 }); }
  // flower boxes under two shutters, a vent, a pipe
  if (r() < 0.8) for (const s of [-1, 1]) { kit.box(2.4, 0.5, 0.6, 0xb0703a, { x: s * (w / 4), y: lift + 3.0, z: d / 2 + 0.3 }); for (let k = 0; k < 4; k++) kit.sphere(0.28, r.pick([0xff5a8a, 0xffd23a, 0xffffff, 0xb070ff]), { x: s * (w / 4) - 0.9 + k * 0.6, y: lift + 3.4, z: d / 2 + 0.35, detail: 0, noShadow: true }); }
  kit.cyl(0.18, 0.18, h + lift, 0x9aa2ad, { x: w / 2 + 0.3, y: (h + lift) / 2, z: -d / 2 + 1.5, mat: M.metal() });
  if (type !== "flat" && r() < 0.85) {
    const cx = r.range(-w / 4, w / 4), cz = r.range(-d / 4, d / 4), top = lift + h + h * 0.5 + 1.2;
    kit.box(1.6, h * 0.5 + 2.4, 1.6, 0xb8584a, { x: cx, y: top - (h * 0.5 + 2.4) / 2 + 0.6, z: cz, mat: T.brick(), tile: [1.6, 1.6] });
    kit.box(2.0, 0.4, 2.0, 0x8a4a3a, { x: cx, y: top + 0.6, z: cz });
    out.chimneys.push(new THREE.Vector3(cx, top + 1, cz));
  }
  if (type === "flat") { PROPS.pot(kit, { x: -w / 4, y: lift + h + 0.8, z: 0 }); PROPS.laundry(kit, { a: [-w / 2 + 1, lift + h + 3, -d / 4], b: [w / 2 - 1, lift + h + 3, -d / 4], seed: o.seed }); for (const s of [-1, 1]) kit.box(0.12, 2.6, 0.12, WOOD, { x: s * (w / 2 - 1), y: lift + h + 1.9, z: -d / 4 }); }
  const m = kit.base.clone();
  out.chimneys = out.chimneys.map((v) => v.applyMatrix4(m));
  kit.pop();
  return out;
}

// ground-level cottage / farmhouse with porch and fence
export function cottage(kit, o = {}) {
  const r = makeRng(o.seed ?? 2), w = o.w ?? 10, d = o.d ?? 9, h = o.h ?? 6, wall = o.wall ?? r.pick(WALLS), roofC = o.roof ?? r.pick(ROOFS);
  const out = { chimneys: [] };
  kit.push({ x: o.x || 0, y: o.y || 0, z: o.z || 0, ry: o.ry || 0 });
  kit.box(w + 0.6, 0.6, d + 0.6, 0xc8c0b0, { y: 0.3 });
  kit.box(w, h, d, wall, { y: 0.6 + h / 2, mat: T.siding(), tile: [5, 5] });
  roof(kit, "gable", w, d, h * 0.55, roofC, h + 0.6);
  kit.box(2, 3.4, 0.3, 0x6b3f22, { y: 2.3, z: d / 2 + 0.15 });
  kit.box(w * 0.7, 0.2, 2.4, 0xc8a878, { y: 0.7, z: d / 2 + 1.2, mat: T.planks(), tile: [1.5, 1.5] });
  for (const s of [-1, 1]) kit.box(0.25, 3, 0.25, TRIM, { x: s * w * 0.33, y: 2.2, z: d / 2 + 2.2 });
  kit.box(w * 0.75, 0.25, 2.8, roofC, { y: 3.8, z: d / 2 + 1.3, rx: 0.2 });
  if (r() < 0.8) { kit.box(1.4, 3, 1.4, 0xb8584a, { x: w / 4, y: h + 2.2, z: -d / 5, mat: T.brick(), tile: [1.4, 1.4] }); out.chimneys.push(new THREE.Vector3(w / 4, h + 4, -d / 5).applyMatrix4(kit.base)); }
  if (o.fence !== false) { PROPS.fence(kit, { z: d / 2 + 6, len: w + 6 }); PROPS.fence(kit, { x: -(w / 2 + 3), z: 1.5, len: d + 9, ry: Math.PI / 2 }); PROPS.fence(kit, { x: w / 2 + 3, z: 1.5, len: d + 9, ry: Math.PI / 2 }); }
  PROPS.mailbox(kit, { x: w / 2 + 1, z: d / 2 + 7 });
  kit.pop();
  return out;
}

export function shop(kit, o = {}) { // single-storey shop with striped awning, sign and crates out front
  const r = makeRng(o.seed ?? 3), w = o.w ?? 10, d = o.d ?? 8, h = o.h ?? 6, wall = o.wall ?? r.pick(WALLS);
  kit.push({ x: o.x || 0, y: o.y || 0, z: o.z || 0, ry: o.ry || 0 });
  kit.box(w, h, d, wall, { y: h / 2, mat: T.plainSiding(), tile: [3, 3] });
  kit.box(w + 0.4, 0.8, d + 0.4, o.trim ?? 0xffffff, { y: h + 0.4 });
  kit.box(3, 3.6, 0.3, 0x6b3f22, { y: 1.8, z: d / 2 + 0.15 });
  kit.box(w - 4.6, 2.6, 0.2, 0x9fd0f0, { x: 0, y: 2.2, z: d / 2 + 0.1, mat: M.glossy(), sx: 1 });
  PROPS.awning(kit, { y: 4.4, z: d / 2 + 1.0, w: w + 0.4, d: 2.4, color: o.awning ?? r.pick(["#d8433a", "#2f8a8a", "#3b6fd1", "#e8a020", "#8a3b8a"]) });
  PROPS.shopSign(kit, { y: h + 1.4, z: d / 2 + 0.3, w: Math.min(w - 1, 7), h: 1.4, text: o.text ?? "SHOP", bg: o.bg, fg: o.fg, border: o.border });
  PROPS.crates(kit, { x: -w / 2 + 1.5, z: d / 2 + 2.5, seed: o.seed });
  kit.pop();
}

export function clockTower(kit, o = {}) {
  const h = o.h ?? 34, out = { flags: [] };
  kit.push({ x: o.x || 0, y: o.y || 0, z: o.z || 0, ry: o.ry || 0 });
  kit.box(9, 1, 9, 0xd8d0c0, { y: 0.5 });
  kit.box(7, h, 7, o.wall ?? 0xf0e0c8, { y: h / 2 + 1, mat: T.brick(), tile: [3, 3] });
  for (const y of [h * 0.35, h * 0.7]) kit.box(7.6, 0.8, 7.6, 0xffffff, { y });
  kit.box(8, 7, 8, 0xffffff, { y: h + 4.5 });
  for (let k = 0; k < 4; k++) { kit.push({ ry: k * Math.PI / 2 }); kit.cyl(2.7, 2.7, 0.3, 0xfff8e8, { y: h + 4.5, z: 4.05, rx: Math.PI / 2, seg: 24 }); kit.cyl(3.0, 3.0, 0.2, 0x3a3020, { y: h + 4.5, z: 4.0, rx: Math.PI / 2, seg: 24 }); kit.box(0.25, 1.9, 0.12, 0x222222, { y: h + 5.3, z: 4.25 }); kit.box(1.4, 0.25, 0.12, 0x222222, { y: h + 4.5, x: 0.6, z: 4.25 }); kit.pop(); }
  kit.pyramid(9.5, 8, 9.5, o.roof ?? 0x3a4b8a, { y: h + 8, mat: T.shingle() });
  kit.cyl(0.12, 0.12, 5, 0x888888, { y: h + 18.5 });
  out.flags.push(new THREE.Vector3(0, h + 20.5, 0).applyMatrix4(kit.base));
  kit.pop();
  return out;
}

export function townHall(kit, o = {}) {
  const w = o.w ?? 34, d = o.d ?? 18, h = o.h ?? 16, out = { flags: [] };
  kit.push({ x: o.x || 0, y: o.y || 0, z: o.z || 0, ry: o.ry || 0 });
  for (let i = 0; i < 4; i++) kit.box(w + 8 - i * 1.6, 0.6, 8 - i * 1.4, 0xe8e0d0, { y: 0.3 + i * 0.6, z: d / 2 + 4 - i * 0.7 });
  kit.box(w, h, d, o.wall ?? 0xf6ecd8, { y: h / 2 + 0.4, mat: T.brick(), tile: [4, 4] });
  for (let i = 0; i < 6; i++) kit.cyl(0.9, 1.0, h - 2, 0xffffff, { x: -w / 2 + 3 + i * (w - 6) / 5, y: (h - 2) / 2 + 2.4, z: d / 2 + 2, seg: 12 });
  kit.box(w + 2, 2, 6, 0xffffff, { y: h + 0.4, z: d / 2 });
  kit.gable(w + 2, 5, 6, 0xffffff, { y: h + 1.4, z: d / 2 + 0.5 });
  kit.box(w + 1, 1.2, d + 1, o.roof ?? 0x2f6f6a, { y: h + 1 });
  kit.cyl(6, 6, 4, 0xffffff, { y: h + 3.4, seg: 16 });
  kit.add(unitGeo("dome", () => new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)), o.dome ?? 0x2f8a7a, { y: h + 5.4, s: 6, mat: M.glossy() });
  kit.box(4, 6, 0.4, 0x6b3f22, { y: 5.4, z: d / 2 + 0.2 });
  PROPS.shopSign(kit, { y: h - 2.5, z: d / 2 + 3.2, w: 12, h: 1.8, text: o.text ?? "TOWN HALL", bg: "#2f6f6a", border: "#e8b923" });
  kit.cyl(0.15, 0.15, 8, 0x888888, { y: h + 15 });
  out.flags.push(new THREE.Vector3(0, h + 18.5, 0).applyMatrix4(kit.base));
  kit.pop();
  return out;
}

export function waterTower(kit, o = {}) {
  kit.push({ x: o.x || 0, y: o.y || 0, z: o.z || 0 });
  for (const [x, z] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) kit.box(0.6, 18, 0.6, 0x8a8f9a, { x, y: 9, z, mat: M.metal() });
  for (const y of [6, 12]) { kit.box(6.6, 0.3, 0.3, 0x8a8f9a, { y, z: 3 }); kit.box(6.6, 0.3, 0.3, 0x8a8f9a, { y, z: -3 }); }
  kit.cyl(5, 5, 7, o.color ?? 0x6ac0e8, { y: 21.5, seg: 16, mat: T.plainSiding() });
  kit.cone(5.6, 3, o.roof ?? 0xd8433a, { y: 26.5, seg: 16 });
  kit.pop();
}

export function barn(kit, o = {}) {
  kit.push({ x: o.x || 0, y: o.y || 0, z: o.z || 0, ry: o.ry || 0 });
  kit.box(14, 9, 20, o.color ?? 0xc8342e, { y: 4.5, mat: T.planks(), tile: [4, 4] });
  kit.gable(15, 6, 21, 0x7a4a3a, { y: 9, mat: T.shingle() });
  kit.box(6, 6, 0.3, 0xffffff, { y: 3, z: 10.1 }); kit.box(5.4, 5.4, 0.35, o.color ?? 0xc8342e, { y: 3, z: 10.12 });
  kit.box(0.4, 7.4, 0.4, 0xffffff, { y: 3, z: 10.3, rz: 0.78 }); kit.box(0.4, 7.4, 0.4, 0xffffff, { y: 3, z: 10.3, rz: -0.78 });
  kit.cyl(3.4, 3.4, 16, 0xd8dce4, { x: 10, y: 8, z: -4, seg: 14, mat: M.metal() }); kit.add(unitGeo("dome", () => new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)), 0xc8342e, { x: 10, y: 16, z: -4, s: 3.4 });
  for (let i = 0; i < 4; i++) kit.cyl(1.2, 1.2, 2.2, 0xe8d070, { x: -10 + (i % 2) * 2.6, y: 1.1, z: 6 - Math.floor(i / 2) * 2.6, rz: Math.PI / 2, seg: 10 });
  kit.pop();
}

export function shack(kit, o = {}) { // poor wooden box: planks, crossed boards, "No. 1", chimney pipe
  const r = makeRng(o.seed ?? 4), w = o.w ?? 7, d = o.d ?? 6, h = o.h ?? 5.5;
  kit.push({ x: o.x || 0, y: o.y || 0, z: o.z || 0, ry: o.ry || 0 });
  kit.box(w, h, d, o.color ?? 0x8a5a33, { y: h / 2, mat: T.planks(), tile: [2.5, 2.5] });
  kit.box(w + 1, 0.4, d + 1.2, 0x8a8f9a, { y: h + 0.2, rx: 0.06, mat: T.corrugated(), tile: [1.5, 1.5] });
  kit.box(2, 3.4, 0.2, 0x5a3a22, { y: 1.7, z: d / 2 + 0.1, mat: T.planks(), tile: [1, 1] });
  kit.box(0.4, 4.6, 0.15, 0x6a4a2a, { x: 2.1, y: 2.8, z: d / 2 + 0.2, rz: 0.7 }); kit.box(0.4, 4.6, 0.15, 0x6a4a2a, { x: 2.1, y: 2.8, z: d / 2 + 0.2, rz: -0.7 });
  PROPS.shopSign(kit, { x: -1.6, y: h - 0.7, z: d / 2 + 0.2, w: 1.6, h: 0.7, text: o.text ?? "No. 1", bg: "#f6f2ea", fg: "#222222", border: "#5a3a22" });
  kit.cyl(0.3, 0.3, 3, 0x6a6f7a, { x: -w / 3, y: h + 1.4, z: -d / 4, mat: M.metal() });
  PROPS.trashBag(kit, { x: w / 2 + 1, z: d / 2 }); PROPS.tire(kit, { x: -w / 2 - 1.2, z: d / 2 - 1 });
  kit.pop();
  return { chimneys: [new THREE.Vector3(-w / 3, h + 3, -d / 4).applyMatrix4(matrixAt(o))] };
}
const matrixAt = (o) => new THREE.Matrix4().makeRotationY(o.ry || 0).setPosition(o.x || 0, o.y || 0, o.z || 0);

// sky tower (rich/poor world): tall tapered tower with window facade, gold trims, rooftop pad with lights
export function skyTower(kit, o = {}) {
  const h = o.h ?? 160, w = o.w ?? 14, out = { pads: [] };
  kit.push({ x: o.x || 0, y: o.y || 0, z: o.z || 0, ry: o.ry || 0 });
  if (o.round) kit.cyl(w / 2, w / 2 * 1.08, h, o.color ?? 0xeaf4ff, { y: h / 2, seg: 16, mat: T.facade(), uvScale: [w * 3.14 / 4, h / 4] });
  else kit.box(w, h, w, o.color ?? 0xeaf4ff, { y: h / 2, mat: T.facade(), tile: [4, 4] });
  for (let y = 20; y < h; y += 20) kit.box(w + 0.6, 0.6, w + 0.6, 0xe8b923, { y, mat: M.gold() });
  if (o.pad !== false) {
    kit.cyl(0.8, 1.2, 10, 0xeaf4ff, { y: h + 5 });
    kit.box(w * 2.2, 1.2, w * 2.2, 0xf6f8ff, { y: h + 10.6 });
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) kit.sphere(0.8, 0xfff6d8, { x: x * w, y: h + 11.6, z: z * w, mat: M.glow(), noShadow: true });
    out.pads.push(new THREE.Vector3(0, h + 11.2, 0).applyMatrix4(kit.base));
  }
  kit.pop();
  return out;
}
export function apartment(kit, o = {}) {
  const h = o.h ?? 40, w = o.w ?? 16, d = o.d ?? 14;
  kit.push({ x: o.x || 0, y: o.y || 0, z: o.z || 0, ry: o.ry || 0 });
  kit.box(w, h, d, o.color ?? 0xf6e8d8, { y: h / 2, mat: T.facade(), tile: [4, 4] });
  kit.box(w + 0.6, 1, d + 0.6, 0xffffff, { y: h + 0.5 });
  for (let y = 4; y < h - 2; y += 8) kit.box(4, 0.3, 1.6, 0xffffff, { y, z: d / 2 + 0.8, x: (y % 16 ? -1 : 1) * w / 4 });
  kit.box(2, 2, 2, 0x9aa2ad, { y: h + 2, x: w / 4, mat: M.metal() });
  kit.pop();
}

export const BUILDINGS = { stiltHouse, cottage, shop, clockTower, townHall, waterTower, barn, shack, skyTower, apartment };
