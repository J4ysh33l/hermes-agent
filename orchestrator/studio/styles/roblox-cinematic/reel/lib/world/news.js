// News worlds: the places news stories keep needing, so a hearing is a hearing room and an export ban is a port, not
// the nearest office. Interiors (hearing, newsroom, fab, trading) sit at the origin, open toward +z, like interiors.js
// (grade "interior"); port is outdoors (grade day/dusk), street is a city street at ground level (grade night/dusk).
// Options: hearing {names, seal, sealLine, witness}, port {sign, seed}, newsroom {banner, headline, logo},
// street {sign, seed}, trading {ticker: [[sym, "-4.2%"], …]}. Each world's comment lists its anchors.
import { THREE, Kit, M, makeRng, signTex, tex, unitGeo } from "../core.js";
import { T, PROPS } from "../props.js";
import { dust } from "../life.js";
import { landscape } from "./landscape.js";
import { room, picture } from "./interiors.js";

const plane = () => unitGeo("plane", () => new THREE.PlaneGeometry(1, 1));
const sign = (group, text, [w, h], [x, y, z], o = {}) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: signTex(text, o), toneMapped: false }));
  m.position.set(x, y, z); m.rotation.y = o.ry ?? 0; group.add(m); return m;
};
const chart = (up, bg = "#10161f") => (g, w, h) => { // a stock chart on a screen
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = "#2a3646"; g.lineWidth = 2;
  for (let y = 20; y < h; y += 30) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  const r = makeRng(up ? 7 : 11); g.strokeStyle = up ? "#3ddc97" : "#ff5d73"; g.lineWidth = 7; g.beginPath();
  for (let x = 0, y = up ? 130 : 30; x <= w; x += 16) { y += (up ? -1 : 1) * 6 + (r() - 0.5) * 22; g.lineTo(x, Math.max(10, Math.min(h - 10, y))); }
  g.stroke();
};
// an interior's shared end: lights, dust, the world record
function inside(group, kit, lights, anchors, update) {
  kit.build(group);
  const motes = dust({ count: 120, size: 0.05, r: [2, 9] }); group.add(motes.object);
  return { group, heightAt: () => 0, haze: 0, bloom: 0.12, anchors: vec(anchors),
    update(t, s = {}, c = {}) { motes.update(t, c.camera); for (const l of lights) l.visible = group.visible; update?.(t); } };
}
const vec = (a) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, new THREE.Vector3(...v)]));
const pointLights = (group, list) => list.map(([x, y, z, color = 0xffe0b0, i = 60, dist = 40]) => {
  const l = new THREE.PointLight(color, i * 0.5, dist, 1.6); l.position.set(x, y, z); group.add(l); return l;
});

// hearing: a Senate hearing room. Raised wooden dais with five seats, nameplates and mics, the seal and two flags
// behind; one witness table facing it; gallery chairs. anchors: chair (the chairman's seat), senL, senR, seat0..4,
// witness (sit there facing the dais: rot π), table, dais, gallery, aisle.
export function hearing(ctx, o = {}) {
  const group = new THREE.Group(); ctx.scene.add(group);
  const kit = new Kit(), anchors = {}, w = 22, d = 22, h = 9, D = -7.5;
  room(kit, { w, d, h, wall: 0x8a5a36, floor: 0x3f5d8a, wallMat: T.planks(), floorMat: T.tiles() });
  kit.box(19, 1.4, 4, 0x6b4426, { y: 0.7, z: D - 1, mat: T.planks(), tile: [2, 2] });   // the platform
  kit.box(19, 2.8, 0.4, 0x9a6a40, { y: 1.4 + 1.0, z: D + 1.1 });                          // the bench front
  kit.box(19.4, 0.2, 1.6, 0x5a3820, { y: 3.9, z: D + 0.6 });                               // its top
  const names = o.names ?? ["SEN. KANE", "SEN. ORTIZ", "CHAIR", "SEN. WU", "SEN. BELL"];
  names.forEach((name, i) => {
    const x = (i - 2) * 3.6;
    kit.box(2.2, 3.4, 0.6, 0x7a1f2b, { x, y: 1.4 + 1.7, z: D - 1.9, r: 0.2 }); kit.box(2.2, 0.6, 2, 0x7a1f2b, { x, y: 1.4 + 1.0, z: D - 1.0, r: 0.2 }); // high-back chairs
    kit.cyl(0.04, 0.04, 0.9, 0x222222, { x: x + 0.7, y: 4.3, z: D + 0.4, rx: 0.4 });
    sign(group, name, [2.2, 0.55], [x, 3.4, D + 1.32], { bg: "#f4efe2", fg: "#141210", border: "#5a3820" });
    anchors[`seat${i}`] = [x, 1.4, D - 1.2];
  });
  Object.assign(anchors, { chair: anchors.seat2, senL: anchors.seat1, senR: anchors.seat3 });
  kit.add(plane(), 0xffffff, { y: 6.6, z: -d / 2 + 0.2, sx: 3.2, sy: 3.2, noShadow: true, mat: picture("seal:" + (o.seal ?? "U.S."), 256, 256, (g) => {
    g.fillStyle = "#8a5a36"; g.fillRect(0, 0, 256, 256); g.fillStyle = "#1f3a6b"; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill(); g.strokeStyle = "#e0b84a"; g.lineWidth = 12; g.stroke();
    g.fillStyle = "#e0b84a"; g.font = "900 40px Fredoka, Arial Black, sans-serif"; g.textAlign = "center"; g.fillText(o.seal ?? "U.S.", 128, 118); g.fillText(o.sealLine ?? "SENATE", 128, 162);
  }) });
  for (const x of [-6, 6]) {
    kit.cyl(0.08, 0.08, 6.5, 0xe8b923, { x, y: 3.25, z: -d / 2 + 1, mat: M.gold() });
    kit.add(plane(), 0xffffff, { x: x + 1.1, y: 5.6, z: -d / 2 + 1, sx: 2.2, sy: 1.4, noShadow: true, mat: picture("flagUS", 192, 128, (g) => {
      for (let k = 0; k < 7; k++) { g.fillStyle = k % 2 ? "#f4efe2" : "#b8262e"; g.fillRect(0, k * 128 / 7, 192, 128 / 7 + 1); } g.fillStyle = "#1f3a6b"; g.fillRect(0, 0, 80, 64);
    }) });
  }
  // the witness table (green baize), its chair facing the dais, and the gallery behind
  kit.box(4.4, 0.2, 1.8, 0x5a3820, { y: 2.5, z: -2.2 }); kit.box(4.4, 2.4, 0.1, 0x3a5a3a, { y: 1.2, z: -3.05 });
  kit.cyl(0.04, 0.04, 0.8, 0x222222, { x: 0.6, y: 2.9, z: -2.6, rx: -0.4 });
  sign(group, o.witness ?? "WITNESS", [1.8, 0.45], [0, 2.85, -3.1], { ry: Math.PI, bg: "#f4efe2", fg: "#141210", border: "#5a3820" });
  const seat = (x, z, color) => { kit.box(1.6, 0.4, 1.6, color, { x, y: 1.4, z, r: 0.1 }); kit.box(1.6, 2.0, 0.3, color, { x, y: 2.4, z: z + 0.75, r: 0.1 }); for (const [a, b] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) kit.box(0.15, 1.2, 0.15, 0x222222, { x: x + a, y: 0.6, z: z + b }); };
  seat(0, -0.8, 0x3b4a5e);
  for (let row = 0; row < 2; row++) for (let k = -3; k <= 3; k++) if (k) seat(k * 2.6, 2.4 + row * 3, 0x6a6458);
  Object.assign(anchors, { witness: [0, 0, -0.9], table: [0, 2.6, -2.2], dais: [0, 4, D], gallery: [2.6, 0, 2.4], aisle: [0, 0, -4.6] });
  const lights = pointLights(group, [[0, h - 1, -4, 0xfff4e0, 80, 30], [0, h - 1, 4, 0xfff4e0, 50, 30]]);
  return inside(group, kit, lights, anchors);
}

// port: a container port on blue water. Stacks of shipping containers, two gantry cranes, a customs gate (booth,
// striped barrier, sign gantry) across the road in; the landscape beyond. anchors: gate, booth, barrier, road,
// stacks, quay, crane.
export function port(ctx, o = {}) {
  const r = makeRng(o.seed ?? 5);
  const land = landscape(ctx, { seed: o.seed ?? 5, zones: [{ x: 0, z: -40, r: 200, h: 0 }], roads: [[[10, 40], [10, 600], [300, 1200]]], farms: 8, farmR: [400, 900] });
  const { group } = land, kit = new Kit({ chunk: 100 });
  kit.box(260, 1, 200, 0xb8b4aa, { y: -0.5, z: -40, mat: T.tiles(), tile: [6, 6], noShadow: true });
  kit.box(700, 0.4, 500, 0x3a8ad0, { y: -1.0, z: -400, mat: M.glossy(), noShadow: true });
  kit.box(10, 0.1, 120, 0x50545c, { x: 10, y: 0.05, z: 40, noShadow: true });
  const COLS = [0xd8433a, 0x2b6fd1, 0x2b9a4a, 0xe8a23a, 0x7a3b8a, 0xd0d0d0];
  for (let row = 0; row < 6; row++) for (let col = 0; col < 8; col++) {
    const n = 1 + Math.floor(r() * 4), x = -50 + col * 13, z = -24 - row * 6;
    for (let y = 0; y < n; y++) kit.box(12, 2.6, 5.2, COLS[Math.floor(r() * COLS.length)], { x, y: 1.3 + y * 2.6, z, mat: T.corrugated(), tile: [2, 2] });
  }
  for (const x of [-30, 30]) { // gantry cranes over the water's edge
    for (const s of [-1, 1]) kit.box(1.6, 40, 1.6, 0xe8b923, { x: x + s * 9, y: 20, z: -100 });
    kit.box(22, 2.4, 2.4, 0xe8b923, { x, y: 40, z: -100 }); kit.box(2.4, 2.4, 50, 0xe8b923, { x, y: 41, z: -115 }); kit.box(3, 4, 3, 0x30343c, { x, y: 36, z: -110 });
  }
  kit.box(4, 3.2, 4, 0xf4f4f4, { x: 0, y: 1.6, z: 10 }); kit.box(4.4, 0.4, 4.4, 0x2b6fd1, { x: 0, y: 3.4, z: 10 }); // booth
  kit.add(plane(), 0x9fd8ff, { x: 0, y: 2, z: 12.02, sx: 2.6, sy: 1.2, mat: M.glow(), noShadow: true });
  for (let i = 0; i < 6; i++) kit.box(1.6, 0.4, 0.4, i % 2 ? 0xffffff : 0xd8433a, { x: 5.5 + i * 1.6, y: 1.6, z: 10 });
  kit.box(0.5, 1.6, 0.5, 0x30343c, { x: 4.6, y: 0.8, z: 10 });
  for (const x of [3, 17]) kit.box(0.5, 8, 0.5, 0x30343c, { x, y: 4, z: 9 });
  PROPS.trafficCone(kit, { x: 7, z: 13 }); PROPS.trafficCone(kit, { x: 13, z: 13 });
  kit.build(group);
  sign(group, o.sign ?? "CUSTOMS", [14, 2.4], [10, 7.4, 9.3]);
  return { group, heightAt: land.heightAt, haze: 0.0004,
    anchors: vec({ gate: [10, 0, 16], booth: [0, 0, 13], barrier: [10, 1.6, 10], road: [10, 0, 30], stacks: [0, 6, -40], quay: [0, 0, -60], crane: [30, 30, -100] }),
    update(t, s = {}, c = {}) { for (const l of land.life) l.update(t, c.camera); } };
}

// newsroom: a TV news studio. Anchor desk with the channel logo, a video wall with BREAKING NEWS and a headline, two
// studio cameras with red tally lights. anchors: anchor (sit at the desk), desk, wall, floor, camera.
export function newsroom(ctx, o = {}) {
  const group = new THREE.Group(); ctx.scene.add(group);
  const kit = new Kit(), w = 20, d = 18, h = 8;
  room(kit, { w, d, h, wall: 0x1f2a44, floor: 0x2a2f3a, ceiling: 0x1c2028, floorMat: T.tiles() });
  kit.add(plane(), 0xffffff, { y: 4.4, z: -d / 2 + 0.2, sx: 15, sy: 6.4, noShadow: true, mat: picture("newswall:" + (o.headline ?? ""), 700, 300, (g, W, H) => {
    g.fillStyle = "#0e2a5a"; g.fillRect(0, 0, W, H); g.fillStyle = "#16407e"; for (let x = 0; x < W; x += 70) g.fillRect(x, 0, 3, H);
    g.fillStyle = "#c8262e"; g.fillRect(0, H - 90, W, 60); g.fillStyle = "#fff"; g.font = "900 40px Fredoka, Arial Black, sans-serif"; g.textAlign = "center";
    g.fillText(o.banner ?? "BREAKING NEWS", W / 2, H - 46); g.font = "900 64px Fredoka, Arial Black, sans-serif"; g.fillText(o.headline ?? "", W / 2, 120);
  }) });
  kit.box(7.6, 2.4, 2.2, 0xe8e8ee, { y: 1.2, z: -4.5, r: 0.2 }); kit.box(8, 0.2, 2.4, 0x1f3a6b, { y: 2.5, z: -4.5 });
  kit.box(2.2, 0.5, 2, 0x22262e, { y: 1.4, z: -6.2, r: 0.1 }); kit.box(2.2, 2.6, 0.3, 0x22262e, { y: 2.6, z: -7.1, r: 0.1 });
  for (const x of [-5, 5]) { // studio cameras on pedestals, aimed at the desk
    kit.push({ x, z: 2, ry: Math.atan2(x, 6.5) });
    kit.cyl(0.6, 0.9, 0.3, 0x22262e, { y: 0.15 }); kit.cyl(0.18, 0.18, 3.4, 0x30343c, { y: 1.8 });
    kit.box(1.2, 1.2, 2, 0x30343c, { y: 3.8 }); kit.cyl(0.4, 0.4, 0.6, 0x111111, { y: 3.8, z: -1.3, rx: Math.PI / 2 });
    kit.sphere(0.12, 0xff3030, { y: 4.5, z: -0.8, mat: M.glow(), noShadow: true }); kit.pop();
  }
  for (const x of [-6, 0, 6]) kit.box(1.4, 0.5, 0.8, 0xfff3c8, { x, y: h - 0.4, z: -2, mat: M.glow(), noShadow: true });
  sign(group, o.logo ?? "NEWS 24", [6, 1.2], [0, 1.3, -3.38], { bg: "#1f3a6b", fg: "#ffffff", border: "#0e1e3a" });
  const lights = pointLights(group, [[0, h - 1, -2, 0xf4f8ff, 80, 30], [-5, h - 1, 4, 0xfff4e0, 40, 30]]);
  return inside(group, kit, lights, { anchor: [0, 1.6, -6.2], desk: [0, 2.6, -4.5], wall: [0, 4.4, -d / 2], floor: [-4, 0, -1], camera: [5, 3.8, 2] });
}

// street: a city street at ground level, lit windows, street lamps with pools of light, a 24H shop sign and a parked
// van with its back open (deals, leaks, smuggling, a phone call at night). Grade night or dusk.
// anchors: pavement, lamp, van, door, road, far.
export function street(ctx, o = {}) {
  const r = makeRng(o.seed ?? 9), group = new THREE.Group(); ctx.scene.add(group);
  const kit = new Kit({ chunk: 60 });
  kit.box(16, 0.2, 260, 0x3a3e46, { y: -0.1, z: -80, noShadow: true });
  for (const x of [-11, 11]) kit.box(6, 0.5, 260, 0x8a8a8a, { x, y: 0.25, z: -80, mat: T.tiles(), tile: [2, 2], noShadow: true });
  for (let z = 10; z > -200; z -= 8) kit.box(0.3, 0.05, 3.2, 0xf4f1ea, { y: 0.03, z, noShadow: true });
  for (const s of [-1, 1]) for (let k = 0; k < 12; k++) {
    const hgt = 14 + Math.floor(r() * 24), z = 6 - k * 18;
    kit.box(14, hgt, 16, r.pick([0x4a3a5a, 0x3a4a5a, 0x5a4a3a, 0x3a3e46]), { x: s * 21, y: hgt / 2, z, mat: T.facade(), tile: [4, 4] });
  }
  for (const [x, z] of [[-8.6, 2], [8.6, -16], [-8.6, -34], [8.6, -52], [-8.6, -70]]) {
    PROPS.lamp(kit, { x, y: 0.5, z, ry: x < 0 ? Math.PI / 2 : -Math.PI / 2 });
    kit.cyl(3.4, 3.4, 0.02, 0xffd98a, { x: x * 0.8, y: 0.53, z, seg: 24, mat: M.glow(), noShadow: true });
  }
  PROPS.phoneBooth(kit, { x: -12, y: 0.5, z: -20 }); PROPS.bin(kit, { x: 9.5, y: 0.5, z: 4 }); PROPS.newsBox(kit, { x: -9.5, y: 0.5, z: -4 });
  kit.push({ x: 4, z: -8 }); // the van
  kit.box(4, 4, 9, 0xe8e8ee, { y: 2.5, r: 0.3 }); kit.box(3.8, 1.8, 2.4, 0x9fd0ff, { y: 3.6, z: 4.2, mat: M.glossy() });
  for (const [x, z] of [[-2, 3], [2, 3], [-2, -3], [2, -3]]) kit.cyl(0.8, 0.8, 0.6, 0x141210, { x, y: 0.8, z, rz: Math.PI / 2, seg: 16 });
  kit.pop();
  kit.build(group);
  sign(group, o.sign ?? "24H", [6, 1.6], [-13.9, 6, -4], { ry: Math.PI / 2, bg: "#141210", fg: "#ff5d73", border: "#ff5d73" });
  const lights = pointLights(group, [[-6.5, 7, 2, 0xffd98a, 70, 22], [6.5, 7, -16, 0xffd98a, 70, 22], [-6.5, 7, -34, 0xffd98a, 70, 22]]);
  return { group, heightAt: () => 0, haze: 0.002, bloom: 0.3,
    anchors: vec({ pavement: [-10, 0.5, 4], lamp: [-9, 0.5, 2], van: [4, 0, -2], door: [-13, 0.5, -4], road: [0, 0, 6], far: [0, 6, -150] }),
    update() { for (const l of lights) l.visible = group.visible; } };
}

// fab: a chip clean room in yellow lithography light. Rows of tools with screens and status lights along both
// walls, an overhead rail with a wafer pod riding it, a wafer on a stand. anchors: aisle, wafer, tool, end, door.
export function fab(ctx, o = {}) {
  const group = new THREE.Group(); ctx.scene.add(group);
  const kit = new Kit(), w = 18, d = 28, h = 8;
  room(kit, { w, d, h, wall: 0xf6e69a, floor: 0xefe4b0, ceiling: 0xffe680, floorMat: T.tiles() });
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) {
    const z = 8 - k * 5;
    kit.box(3.4, 5, 4.2, 0xeee6c0, { x: s * 6.8, y: 2.5, z, r: 0.15 }); kit.box(3.42, 0.6, 4.22, 0x2b6fd1, { x: s * 6.8, y: 4.6, z });
    kit.add(plane(), 0xffffff, { x: s * 5.08, y: 3, z, ry: -s * Math.PI / 2, sx: 1.6, sy: 1, noShadow: true, mat: picture("fabscreen", 140, 90, (g) => { g.fillStyle = "#10161f"; g.fillRect(0, 0, 140, 90); g.fillStyle = "#3ddc97"; g.fillRect(12, 60, 80, 10); g.fillRect(12, 40, 50, 10); }) });
    kit.sphere(0.15, k % 3 ? 0x3ddc97 : 0xf2c230, { x: s * 5.1, y: 4.4, z: z + 1.6, mat: M.glow(), noShadow: true });
  }
  for (const x of [-2.4, 2.4]) kit.box(0.25, 0.25, d - 1, 0xb8bcc6, { x, y: h - 0.8, mat: M.metal() });
  kit.box(1.8, 0.1, 1.8, 0x9fd0ff, { y: 2.2, z: -4 }); kit.cyl(0.9, 0.9, 0.04, 0x9aa3b8, { y: 2.28, z: -4, seg: 32, mat: M.metal() }); kit.box(0.8, 2.2, 0.8, 0xeee6c0, { y: 1.1, z: -4 });
  kit.build(group);
  const pod = new THREE.Mesh(new THREE.BoxGeometry(1, 0.9, 1), new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.4 })); pod.position.set(2.4, h - 1.4, 0); pod.castShadow = true; group.add(pod);
  const lights = pointLights(group, [[0, h - 1, 4, 0xffe27a, 80, 30], [0, h - 1, -8, 0xffe27a, 80, 30]]);
  return inside(group, kit, lights, { aisle: [0, 0, 6], wafer: [0, 2.3, -4], tool: [-4.4, 0, 3], end: [0, 0, -11], door: [0, 0, 13] },
    (t) => { pod.position.z = 12 - ((t * 2) % 24); });
}

// trading: a trading floor. Twelve desks with two screens each (red or green charts), a big falling chart and a
// scrolling ticker on the far wall. anchors: desk0..11 (sit facing the screens), desk, aisle, board, front.
export function trading(ctx, o = {}) {
  const group = new THREE.Group(); ctx.scene.add(group);
  const kit = new Kit(), w = 24, d = 26, h = 8, anchors = {};
  room(kit, { w, d, h, wall: 0x2a2f3a, floor: 0x4a4f5c, ceiling: 0x3a3f4a, floorMat: T.tiles() });
  let n = 0;
  for (let row = 0; row < 3; row++) for (const x of [-7.5, -2.5, 2.5, 7.5]) {
    const z = 4 - row * 6;
    kit.box(4, 0.2, 2, 0xd8d0c0, { x, y: 2.4, z }); for (const a of [-1.8, 1.8]) kit.box(0.2, 2.4, 1.8, 0x5a5e66, { x: x + a, y: 1.2, z });
    for (const s of [-1, 1]) {
      kit.box(1.5, 1.0, 0.12, 0x2b2f36, { x: x + s * 0.85, y: 3.2, z: z - 0.7 });
      kit.add(plane(), 0xffffff, { x: x + s * 0.85, y: 3.2, z: z - 0.63, sx: 1.36, sy: 0.86, noShadow: true, mat: picture("chart" + ((n + s) % 3 !== 0), 256, 160, chart((n + s) % 3 !== 0)) });
    }
    anchors[`desk${n}`] = [x, 0, z + 1.8]; n++;
  }
  anchors.desk = anchors.desk1;
  kit.add(plane(), 0xffffff, { y: 3.6, z: -d / 2 + 0.2, sx: 10, sy: 4.4, noShadow: true, mat: picture("bigchart", 256, 160, chart(false, "#0a0d14")) });
  kit.build(group);
  const items = o.ticker ?? [["NVDA", "-4.2%"], ["SPX", "-1.1%"], ["AMD", "-2.7%"], ["TSM", "-3.0%"], ["INTC", "+0.8%"]];
  const ticker = tex("ticker:" + JSON.stringify(items), 1024, 96, (g, W, H) => {
    g.fillStyle = "#0a0d14"; g.fillRect(0, 0, W, H); g.font = "900 52px Fredoka, Arial Black, sans-serif"; g.textBaseline = "middle"; let x = 20;
    for (const [t, v] of items) { g.fillStyle = "#f5f7fb"; g.fillText(t, x, H / 2); x += g.measureText(t).width + 16; g.fillStyle = v.startsWith("-") ? "#ff5d73" : "#3ddc97"; g.fillText(v, x, H / 2); x += g.measureText(v).width + 50; }
  });
  const band = new THREE.Mesh(new THREE.PlaneGeometry(22, 1.6), new THREE.MeshBasicMaterial({ map: ticker, toneMapped: false })); band.position.set(0, 6.8, -d / 2 + 0.25); group.add(band);
  const lights = pointLights(group, [[0, h - 1, 0, 0xf4f8ff, 80, 30], [0, h - 1, -8, 0xf4f8ff, 60, 30]]);
  Object.assign(anchors, { aisle: [0, 0, 7], board: [0, 4, -d / 2], front: [0, 0, 11] });
  return inside(group, kit, lights, anchors, (t) => { ticker.offset.x = (t * 0.06) % 1; });
}

export const NEWS = { hearing, port, newsroom, street, fab, trading };
