// Static props. Every prop is `name(kit, {x, y, z, ry, ...options})` and adds its parts to a Kit, so a whole street of
// props merges into a handful of draw calls. PROPS[name] is the registry shots.json uses ("props": [{"type": "bench", ...}]).
import { THREE, M, mat, tex, Kit, makeRng, signTex, unitGeo } from "./core.js";

// ---------- grayscale detail textures, tinted by vertex colour (one material per texture, any colour) ----------
const gray = (key, w, h, draw, o = {}) => mat("g:" + key, () => {
  const m = new THREE.MeshStandardMaterial({ map: tex("g:" + key, w, h, draw), vertexColors: true, roughness: o.roughness ?? 0.6, metalness: 0 });
  if (o.glow) { m.emissiveMap = tex("g:" + key + ":glow", w, h, o.glow); m.emissive = new THREE.Color(0xffc070); m.userData.windowGlow = o.glowScale ?? 1; }
  return m;
});
export const T = {
  // siding planks + two closed shutters per tile (tile = 6 × 5 units)
  siding: () => gray("siding", 256, 256, (g) => {
    g.fillStyle = "#fff"; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = "rgba(0,0,0,.13)"; g.lineWidth = 3; for (let y = 6; y < 256; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
    g.fillStyle = "rgba(255,255,255,1)"; g.fillRect(0, 0, 8, 256); g.fillRect(0, 246, 256, 10);
    for (const x of [64]) {
      g.fillStyle = "#f4f4f4"; g.fillRect(x - 6, 70, 140, 120);
      g.fillStyle = "#b9b9b9"; g.fillRect(x, 76, 62, 108); g.fillRect(x + 66, 76, 62, 108);
      g.strokeStyle = "rgba(0,0,0,.22)"; g.lineWidth = 3; for (let y = 86; y < 184; y += 12) { g.beginPath(); g.moveTo(x + 4, y); g.lineTo(x + 58, y); g.moveTo(x + 70, y); g.lineTo(x + 124, y); g.stroke(); }
      g.fillStyle = "#8a8a8a"; g.fillRect(x - 10, 190, 148, 10);
    }
  }),
  plainSiding: () => gray("plainsiding", 128, 128, (g) => { g.fillStyle = "#fff"; g.fillRect(0, 0, 128, 128); g.strokeStyle = "rgba(0,0,0,.12)"; g.lineWidth = 2; for (let y = 4; y < 128; y += 10) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); } }),
  shingle: () => gray("shingle", 256, 256, (g) => {
    g.fillStyle = "#e6e6e6"; g.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 16; row++) for (let i = 0; i < 9; i++) {
      const x = i * 32 - (row % 2) * 16, y = row * 16, v = 200 + ((i * 7 + row * 13) % 5) * 11;
      g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x + 1, y, 30, 15); g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(x, y + 13, 32, 3);
    }
  }),
  planks: () => gray("planks", 256, 256, (g) => {
    g.fillStyle = "#fff"; g.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 32) { const v = 215 + ((x / 32) % 3) * 14; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 32, 256); g.fillStyle = "rgba(0,0,0,.28)"; g.fillRect(x, 0, 3, 256); g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(x + 6, ((x * 7) % 200) + 20, 18, 3); g.beginPath(); g.arc(x + 16, (x * 13) % 240 + 8, 3, 0, 7); g.fill(); }
  }, { roughness: 0.75 }),
  cobble: () => gray("cobble", 256, 256, (g) => {
    g.fillStyle = "#8c8c8c"; g.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 8; row++) for (let i = 0; i < 9; i++) {
      const x = i * 32 - (row % 2) * 16, y = row * 32, v = 205 + ((i * 5 + row * 3) % 4) * 12;
      g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.roundRect(x + 2, y + 2, 28, 28, 6); g.fill();
      g.fillStyle = "rgba(255,255,255,.25)"; g.fillRect(x + 6, y + 5, 14, 4);
    }
  }, { roughness: 0.8 }),
  tiles: () => gray("tiles", 128, 128, (g) => { g.fillStyle = "#fff"; g.fillRect(0, 0, 128, 128); g.strokeStyle = "rgba(0,0,0,.16)"; g.lineWidth = 3; g.strokeRect(1.5, 1.5, 61, 61); g.strokeRect(65.5, 1.5, 61, 61); g.strokeRect(1.5, 65.5, 61, 61); g.strokeRect(65.5, 65.5, 61, 61); }, { roughness: 0.7 }),
  corrugated: () => gray("corr", 128, 64, (g) => { for (let x = 0; x < 128; x += 16) { const gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, "#c8c8c8"); gr.addColorStop(0.5, "#ffffff"); gr.addColorStop(1, "#a8a8a8"); g.fillStyle = gr; g.fillRect(x, 0, 16, 64); } }, { roughness: 0.45 }),
  brick: () => gray("brick", 256, 256, (g) => { g.fillStyle = "#bdbdbd"; g.fillRect(0, 0, 256, 256); for (let row = 0; row < 16; row++) for (let i = 0; i < 9; i++) { const x = i * 32 - (row % 2) * 16, v = 220 + ((i * 3 + row * 7) % 4) * 9; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x + 2, row * 16 + 2, 28, 12); } }),
  // tower facade: grid of windows, lit at night (tile = 4 × 4 units)
  facade: () => gray("facade", 128, 128, (g) => {
    g.fillStyle = "#fff"; g.fillRect(0, 0, 128, 128); g.fillStyle = "#7fb6ee"; g.fillRect(14, 16, 100, 92); g.fillStyle = "rgba(255,255,255,.6)"; g.fillRect(14, 16, 100, 8); g.fillStyle = "#e8e8e8"; g.fillRect(60, 16, 8, 92); g.fillStyle = "#cfcfcf"; g.fillRect(8, 108, 112, 8);
  }, { glow: (g) => { g.fillStyle = "#000"; g.fillRect(0, 0, 128, 128); g.fillStyle = "#ffd080"; g.fillRect(14, 16, 46, 92); g.fillRect(68, 16, 46, 92); }, glowScale: 0.5, roughness: 0.35 }),
  // underside of a stilt house: the town's windows face the ground (lit, warm)
  under: () => gray("under", 256, 256, (g) => {
    g.fillStyle = "#6b5a4a"; g.fillRect(0, 0, 256, 256);
    for (const [x, y] of [[40, 40], [148, 40], [40, 148], [148, 148]]) { g.fillStyle = "#f4f4f4"; g.fillRect(x - 6, y - 6, 80, 80); g.fillStyle = "#ffd98a"; g.fillRect(x, y, 68, 68); g.fillStyle = "#f4f4f4"; g.fillRect(x + 31, y, 6, 68); g.fillRect(x, y + 31, 68, 6); g.fillStyle = "rgba(255,255,255,.5)"; g.fillRect(x + 4, y + 4, 22, 8); }
  }, { glow: (g) => { g.fillStyle = "#000"; g.fillRect(0, 0, 256, 256); for (const [x, y] of [[40, 40], [148, 40], [40, 148], [148, 148]]) { g.fillStyle = "#ffb050"; g.fillRect(x, y, 68, 68); } }, glowScale: 1.6 }),
  stripes: (color) => mat("stripes:" + color, () => new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide, map: tex("stripes:" + color, 128, 32, (g) => { for (let x = 0; x < 128; x += 32) { g.fillStyle = color; g.fillRect(x, 0, 16, 32); g.fillStyle = "#f6f2ea"; g.fillRect(x + 16, 0, 16, 32); } }) })),
  sign: (text, o = {}) => mat("signm:" + text + JSON.stringify(o), () => new THREE.MeshStandardMaterial({ map: signTex(text, o), roughness: 0.5, emissive: 0xffffff, emissiveMap: signTex(text, o), emissiveIntensity: 0.12 })),
};

const at = (kit, o, fn) => { kit.push({ x: o.x || 0, y: o.y || 0, z: o.z || 0, ry: o.ry || 0, s: o.s ?? 1 }); fn(); kit.pop(); };
const WOOD = 0x9a6a42, DARK = 0x30343c, IRON = 0x4a4f5a;

export const PROPS = {
  lamp: (kit, o = {}) => at(kit, o, () => {
    const h = o.h ?? 7;
    kit.cyl(0.18, 0.24, h, DARK, { y: h / 2, mat: M.metal() });
    kit.box(0.9, 0.3, 0.9, DARK, { y: 0.15, mat: M.metal() });
    kit.box(1.5, 0.18, 0.2, DARK, { y: h - 0.2, x: 0.6, mat: M.metal() });
    kit.box(0.8, 1.0, 0.8, o.glow ?? 0xffe6a0, { y: h - 0.85, x: 1.2, mat: M.glow(), noShadow: true });
    kit.pyramid(1.1, 0.5, 1.1, DARK, { y: h - 0.35, x: 1.2, mat: M.metal() });
  }),
  hangingLamp: (kit, o = {}) => at(kit, o, () => { kit.cyl(0.05, 0.05, o.cord ?? 1.6, DARK, { y: -(o.cord ?? 1.6) / 2 }); kit.sphere(0.45, o.glow ?? 0xffe0a0, { y: -(o.cord ?? 1.6) - 0.3, mat: M.glow(), noShadow: true }); kit.cone(0.6, 0.35, DARK, { y: -(o.cord ?? 1.6) - 0.05, mat: M.metal() }); }),
  bench: (kit, o = {}) => at(kit, o, () => {
    for (const z of [-0.35, 0, 0.35]) kit.box(3.2, 0.14, 0.3, o.color ?? 0xc0783a, { y: 1.0, z, mat: T.planks(), tile: [1, 1] });
    kit.box(3.2, 0.7, 0.14, o.color ?? 0xc0783a, { y: 1.55, z: -0.55, rx: -0.15 });
    for (const x of [-1.3, 1.3]) kit.box(0.16, 1.0, 1.0, IRON, { x, y: 0.5, mat: M.metal() });
  }),
  bin: (kit, o = {}) => at(kit, o, () => { kit.cyl(0.55, 0.48, 1.4, o.color ?? 0x2f8a4a, { y: 0.7, seg: 10 }); kit.cyl(0.62, 0.62, 0.16, o.lid ?? 0x22663a, { y: 1.45, seg: 10 }); }),
  mailbox: (kit, o = {}) => at(kit, o, () => { kit.box(0.2, 1.2, 0.2, WOOD, { y: 0.6 }); kit.box(0.6, 0.55, 1.0, o.color ?? 0x3b6fd1, { y: 1.45, r: 0.1 }); kit.box(0.06, 0.4, 0.12, 0xe0384a, { x: 0.34, y: 1.7, z: 0.2 }); }),
  hydrant: (kit, o = {}) => at(kit, o, () => { kit.cyl(0.32, 0.36, 1.0, o.color ?? 0xe0384a, { y: 0.5 }); kit.sphere(0.34, o.color ?? 0xe0384a, { y: 1.0 }); kit.cyl(0.12, 0.12, 0.9, 0xd8d8d8, { y: 0.65, rz: Math.PI / 2 }); }),
  crate: (kit, o = {}) => at(kit, o, () => { const s = o.size ?? 1.4; kit.box(s, s, s, o.color ?? 0xc89a5a, { y: s / 2, ry: o.rot || 0, mat: T.planks(), tile: [s, s] }); for (const y of [0.08, s - 0.08]) kit.box(s * 1.02, 0.14, s * 1.02, 0x8a5a2b, { y, ry: o.rot || 0 }); }),
  crates: (kit, o = {}) => at(kit, o, () => { const r = makeRng(o.seed ?? 3); PROPS.crate(kit, { x: 0, z: 0, rot: r() * 0.4 }); PROPS.crate(kit, { x: 1.5, z: 0.2, rot: r() * 0.4, color: 0xb98a4a }); PROPS.crate(kit, { x: 0.7, y: 1.4, z: 0.1, size: 1.2, rot: r() }); if (r() < 0.6) PROPS.barrel(kit, { x: -1.4, z: 0.4 }); }),
  barrel: (kit, o = {}) => at(kit, o, () => { kit.cyl(0.6, 0.6, 1.6, o.color ?? 0x9a5a2a, { y: 0.8, seg: 12 }); for (const y of [0.25, 0.8, 1.35]) kit.cyl(0.63, 0.63, 0.1, IRON, { y, seg: 12 }); }),
  bush: (kit, o = {}) => at(kit, o, () => { const s = o.size ?? 1, c = o.color ?? 0x4fae4a; kit.sphere(1.1 * s, c, { y: 0.7 * s, mat: M.flat() }); kit.sphere(0.85 * s, c, { x: 0.9 * s, y: 0.5 * s, shade: 1.1, mat: M.flat() }); kit.sphere(0.8 * s, c, { x: -0.85 * s, y: 0.5 * s, z: 0.3, shade: 0.92, mat: M.flat() }); }),
  hedge: (kit, o = {}) => at(kit, o, () => { kit.box(o.len ?? 6, o.h ?? 1.4, 1.1, o.color ?? 0x4a9e46, { y: (o.h ?? 1.4) / 2, r: 0.3 }); }),
  flowerBed: (kit, o = {}) => at(kit, o, () => {
    const w = o.w ?? 3, d = o.d ?? 1.2, r = makeRng(o.seed ?? 7);
    kit.box(w, 0.5, d, o.box ?? 0xb0703a, { y: 0.25, mat: T.planks(), tile: [1, 1] }); kit.box(w - 0.2, 0.1, d - 0.2, 0x5a3a22, { y: 0.5 });
    const cols = o.colors ?? [0xff5a8a, 0xffd23a, 0xffffff, 0xb070ff, 0xff8a3a];
    for (let i = 0; i < Math.round(w * d * 3.5); i++) { const x = r.range(-w / 2 + 0.3, w / 2 - 0.3), z = r.range(-d / 2 + 0.25, d / 2 - 0.25); kit.cyl(0.04, 0.04, 0.5, 0x3a8a3a, { x, y: 0.75, z, seg: 4, noShadow: true }); kit.sphere(0.2, r.pick(cols), { x, y: 1.05, z, detail: 0, noShadow: true }); }
  }),
  planter: (kit, o = {}) => at(kit, o, () => { kit.box(1.4, 0.9, 1.4, o.color ?? 0xd8d0c0, { y: 0.45, r: 0.12 }); kit.sphere(0.9, 0x4fae4a, { y: 1.4, mat: M.flat() }); }),
  pot: (kit, o = {}) => at(kit, o, () => { kit.cyl(0.4, 0.3, 0.6, o.color ?? 0xc8643a, { y: 0.3 }); kit.sphere(0.5, 0x4fae4a, { y: 0.9, mat: M.flat() }); kit.sphere(0.15, o.flower ?? 0xff5a8a, { y: 1.3, x: 0.2, detail: 0 }); }),
  fence: (kit, o = {}) => at(kit, o, () => {
    const len = o.len ?? 8, c = o.color ?? 0xf6f2ea, n = Math.max(2, Math.round(len / 0.7));
    for (let i = 0; i < n; i++) kit.box(0.24, 1.25, 0.12, c, { x: -len / 2 + (i + 0.5) * len / n, y: 0.62 });
    for (const y of [0.4, 1.0]) kit.box(len, 0.16, 0.08, c, { y, z: -0.08 });
  }),
  picket: (kit, o) => PROPS.fence(kit, o),
  railing: (kit, o = {}) => at(kit, o, () => { const len = o.len ?? 6; kit.box(len, 0.12, 0.12, o.color ?? 0xffffff, { y: 1.1 }); for (let x = -len / 2; x <= len / 2 + 0.01; x += 1) kit.box(0.08, 1.1, 0.08, o.color ?? 0xffffff, { x, y: 0.55 }); }),
  trafficCone: (kit, o = {}) => at(kit, o, () => { kit.box(0.8, 0.08, 0.8, 0xff6a1a, { y: 0.04 }); kit.cone(0.32, 1.0, 0xff6a1a, { y: 0.55 }); kit.cyl(0.22, 0.26, 0.16, 0xffffff, { y: 0.55 }); }),
  trashBag: (kit, o = {}) => at(kit, o, () => { kit.sphere(0.6, o.color ?? 0x2a2d33, { y: 0.5, sy: 0.85, mat: M.glossy() }); kit.cone(0.15, 0.35, o.color ?? 0x2a2d33, { y: 1.05 }); }),
  tire: (kit, o = {}) => at(kit, o, () => { kit.add(unitGeo("torus", () => new THREE.TorusGeometry(0.55, 0.25, 8, 14)), 0x1d1f24, { y: 0.25, rx: Math.PI / 2 }); }),
  rock: (kit, o = {}) => at(kit, o, () => { kit.sphere(o.size ?? 1, o.color ?? 0xa8a4b8, { y: (o.size ?? 1) * 0.3, sy: 0.6, detail: 0, mat: M.flat(), ry: o.ry2 ?? 0.5 }); }),
  signpost: (kit, o = {}) => at(kit, o, () => { kit.box(0.2, 3.2, 0.2, WOOD, { y: 1.6 }); kit.box(2.2, 0.5, 0.12, o.color ?? 0xf6f2ea, { y: 2.8, x: 0.7 }); kit.box(1.8, 0.5, 0.12, o.color2 ?? 0xffd23a, { y: 2.2, x: -0.5, ry: 0.4 }); }),
  well: (kit, o = {}) => at(kit, o, () => { kit.cyl(1.4, 1.5, 1.2, 0xb8b0a0, { y: 0.6, seg: 12, mat: T.brick(), }); kit.cyl(1.1, 1.1, 0.1, 0x2a5aa0, { y: 1.1 }); for (const x of [-1.2, 1.2]) kit.box(0.2, 2.6, 0.2, WOOD, { x, y: 2.2 }); kit.pyramid(3.2, 1, 2.2, 0xb8433a, { y: 3.4 }); }),
  fountain: (kit, o = {}) => at(kit, o, () => {
    kit.cyl(4.2, 4.4, 0.9, 0xd8d0c0, { y: 0.45, seg: 20 }); kit.cyl(3.7, 3.7, 0.1, 0x3fb8e8, { y: 0.82, seg: 20, mat: M.glossy() });
    kit.cyl(0.6, 0.8, 2.6, 0xd8d0c0, { y: 1.8, seg: 10 }); kit.cyl(1.6, 1.4, 0.3, 0xd8d0c0, { y: 3.1, seg: 14 }); kit.sphere(0.5, 0x8fdcff, { y: 3.6, mat: M.glossy() });
  }),
  stall: (kit, o = {}) => at(kit, o, () => {
    const c = o.color ?? "#d8433a", r = makeRng(o.seed ?? 5);
    kit.box(4.2, 1.1, 1.8, 0xc89a5a, { y: 0.55, mat: T.planks(), tile: [1.5, 1.5] });
    for (const [x, z] of [[-2, -0.8], [2, -0.8], [-2, 0.8], [2, 0.8]]) kit.box(0.14, 3.2, 0.14, WOOD, { x, y: 1.6, z });
    kit.box(4.8, 0.12, 2.6, 0xffffff, { y: 3.25, rx: 0.18, mat: T.stripes(c), tile: [1, 1] });
    for (let i = 0; i < 12; i++) kit.sphere(0.26, r.pick([0xff3a3a, 0xffa020, 0xffe040, 0x7ad040, 0xa040c0]), { x: -1.6 + (i % 6) * 0.64, y: 1.32, z: -0.4 + Math.floor(i / 6) * 0.6, detail: 0 });
  }),
  bunting: (kit, o = {}) => { // string of pennants from a to b (world points), sagging
    const [ax, ay, az] = o.a, [bx, by, bz] = o.b, n = o.n ?? Math.max(4, Math.round(Math.hypot(bx - ax, bz - az) / 1.2)), r = makeRng(o.seed ?? 2);
    const cols = o.colors ?? [0xe0384a, 0xffd23a, 0x3b9ae0, 0x5ac85a, 0xff8a3a, 0xb070ff, 0xffffff];
    const ry = Math.atan2(bx - ax, bz - az);
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, sag = Math.sin(u * Math.PI) * (o.sag ?? 1.2);
      const x = ax + (bx - ax) * u, y = ay + (by - ay) * u - sag, z = az + (bz - az) * u;
      kit.add(unitGeo("pennant", () => { const s = new THREE.Shape().moveTo(-0.4, 0).lineTo(0.4, 0).lineTo(0, -0.8).lineTo(-0.4, 0); return new THREE.ShapeGeometry(s); }), r.pick(cols), { x, y, z, ry: ry + Math.PI / 2, mat: M.basic(), noShadow: true });
    }
    const len = Math.hypot(bx - ax, by - ay, bz - az), mid = new THREE.Vector3((ax + bx) / 2, (ay + by) / 2 - (o.sag ?? 1.2) * 0.6, (az + bz) / 2);
    kit.box(0.05, 0.05, len, 0x333333, { x: mid.x, y: mid.y, z: mid.z, ry, noShadow: true });
  },
  policeTape: (kit, o = {}) => at(kit, o, () => {
    const pts = o.pts ?? [[-5, -5], [5, -5], [5, 5], [-5, 5]];
    for (const [x, z] of pts) { kit.box(0.3, 1.4, 0.3, 0xff6a1a, { x, z, y: 0.7 }); kit.box(0.5, 0.1, 0.5, 0x333333, { x, z, y: 0.05 }); }
    for (let i = 0; i < pts.length; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length], len = Math.hypot(x1 - x0, z1 - z0);
      kit.box(0.04, 0.22, len, 0xffd800, { x: (x0 + x1) / 2, z: (z0 + z1) / 2, y: 1.15, ry: Math.atan2(x1 - x0, z1 - z0), mat: M.basic(), noShadow: true });
    }
  }),
  rubble: (kit, o = {}) => { const r = makeRng(o.seed ?? 9); for (let i = 0; i < (o.n ?? 16); i++) { const a = r() * 6.28, d = r.range(o.r0 ?? 9, o.r1 ?? 14); kit.box(r.range(0.6, 1.8), r.range(0.4, 1.2), r.range(0.6, 1.8), r.pick([0x6b4a33, 0x8a6a4a, 0x8a5a3b, 0xd8d0c0]), { x: (o.x || 0) + Math.cos(a) * d, y: 0.4, z: (o.z || 0) + Math.sin(a) * d, rx: r(), ry: r() * 3, rz: r(), mat: T.planks(), tile: [1, 1] }); } },
  bicycle: (kit, o = {}) => at(kit, o, () => { for (const z of [-0.8, 0.8]) kit.add(unitGeo("wheel", () => new THREE.TorusGeometry(0.55, 0.07, 6, 16)), 0x222222, { z, y: 0.6, ry: Math.PI / 2 }); kit.box(0.08, 0.08, 1.6, o.color ?? 0xe0384a, { y: 1.0 }); kit.box(0.08, 0.7, 0.08, o.color ?? 0xe0384a, { y: 0.8, z: -0.2 }); kit.box(0.6, 0.06, 0.08, 0x222222, { y: 1.25, z: 0.75 }); }),
  phoneBooth: (kit, o = {}) => at(kit, o, () => { kit.box(1.6, 3.6, 1.6, o.color ?? 0xd82a2a, { y: 1.8, r: 0.1 }); kit.box(1.2, 2.2, 0.05, 0x9fd0f0, { y: 2.0, z: 0.81, mat: M.glossy() }); }),
  busStop: (kit, o = {}) => at(kit, o, () => { kit.box(4, 0.15, 1.8, 0x3b6fd1, { y: 3 }); for (const x of [-1.8, 1.8]) kit.box(0.15, 3, 0.15, IRON, { x, y: 1.5, z: -0.7 }); kit.box(3.6, 2.4, 0.08, 0xbfe0ff, { y: 1.6, z: -0.8, mat: M.glossy() }); PROPS.bench(kit, { y: 0, z: -0.2 }); }),
  newsBox: (kit, o = {}) => at(kit, o, () => { kit.box(0.9, 1.2, 0.8, o.color ?? 0x2a7ad8, { y: 0.6 }); kit.box(0.7, 0.4, 0.05, 0xffffff, { y: 0.95, z: 0.41 }); }),
  awning: (kit, o = {}) => at(kit, o, () => { kit.box(o.w ?? 5, 0.12, o.d ?? 2, 0xffffff, { y: 0, rx: 0.32, mat: T.stripes(o.color ?? "#d8433a"), tile: [2, 2], noShadow: false }); }),
  shopSign: (kit, o = {}) => at(kit, o, () => {
    const w = o.w ?? 5, h = o.h ?? 1.3;
    kit.box(w + 0.3, h + 0.3, 0.2, o.frame ?? 0x7a1f1a, { z: -0.12 });
    kit.add(unitGeo("plane", () => new THREE.PlaneGeometry(1, 1)), 0xffffff, { sx: w, sy: h, z: 0.0, mat: T.sign(o.text ?? "SHOP", { bg: o.bg ?? "#d8433a", fg: o.fg ?? "#fff6d8", border: o.border ?? "#7a1f1a" }), noShadow: true });
  }),
  tree: (kit, o = {}) => at(kit, o, () => { const s = o.size ?? 1; kit.cyl(0.35 * s, 0.5 * s, 3.4 * s, 0x8a5a3b, { y: 1.7 * s, seg: 6 }); kit.sphere(2.6 * s, o.color ?? 0x5cbf4a, { y: 5.2 * s, mat: M.flat() }); }),
  conifer: (kit, o = {}) => at(kit, o, () => { const s = o.size ?? 1; kit.cyl(0.3 * s, 0.45 * s, 2 * s, 0x8a5a3b, { y: s, seg: 6 }); kit.cone(2.6 * s, 3.6 * s, o.color ?? 0x3f9a48, { y: 3.4 * s, seg: 7, mat: M.flat() }); kit.cone(2.0 * s, 3 * s, o.color ?? 0x3f9a48, { y: 5.2 * s, seg: 7, mat: M.flat() }); kit.cone(1.3 * s, 2.6 * s, o.color ?? 0x3f9a48, { y: 6.9 * s, seg: 7, mat: M.flat() }); }),
  palm: (kit, o = {}) => at(kit, o, () => { kit.box(1.4, 1.1, 1.4, o.pot ?? 0xd8d0c0, { y: 0.55 }); kit.cyl(0.22, 0.32, 6, 0x9a7a4a, { y: 3.5, seg: 6 }); for (let i = 0; i < 7; i++) kit.box(0.8, 0.12, 3.4, 0x3faa4a, { y: 6.4, ry: i / 7 * 6.28, rx: 0.4, z: 0 }); }),
  ladder: (kit, o = {}) => at(kit, o, () => { const h = o.h ?? 6; for (const x of [-0.5, 0.5]) kit.box(0.14, h, 0.14, WOOD, { x, y: h / 2 }); for (let y = 0.5; y < h; y += 0.6) kit.box(1, 0.1, 0.1, WOOD, { y }); }),
  laundry: (kit, o = {}) => { const [ax, ay, az] = o.a, [bx, by, bz] = o.b, r = makeRng(o.seed ?? 4), n = o.n ?? 5; kit.box(0.04, 0.04, Math.hypot(bx - ax, bz - az), 0xeeeeee, { x: (ax + bx) / 2, y: (ay + by) / 2, z: (az + bz) / 2, ry: Math.atan2(bx - ax, bz - az), noShadow: true }); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; kit.box(0.05, r.range(0.8, 1.4), r.range(0.7, 1.2), r.pick([0xff5a8a, 0x5ac8ff, 0xffffff, 0xffd23a, 0x7ad040]), { x: ax + (bx - ax) * u, y: ay + (by - ay) * u - 0.6, z: az + (bz - az) * u, ry: Math.atan2(bx - ax, bz - az), mat: M.basic() }); } },
};
// scatter a mix of street clutter along a line (x0,z0)→(x1,z1), offset to one side
export function streetClutter(kit, { from, to, side = 1, offset = 6, every = 7, seed = 1, mix = ["lamp", "bin", "bench", "crates", "planter", "mailbox", "hydrant", "flowerBed", "barrel", "newsBox", "bicycle", "trashBag", "pot"] } = {}) {
  const r = makeRng(seed), [x0, z0] = from, [x1, z1] = to, len = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / len, dz = (z1 - z0) / len;
  const nx = dz * side, nz = -dx * side, ry = Math.atan2(-nx, -nz);
  for (let d = r.range(1, every); d < len; d += every * r.range(0.6, 1.3)) {
    const type = r.pick(mix), off = offset + r.range(-0.4, 0.4);
    PROPS[type](kit, { x: x0 + dx * d + nx * off, z: z0 + dz * d + nz * off, ry: ry + (type === "lamp" ? Math.PI : 0), seed: r.int(1, 999) });
  }
}
