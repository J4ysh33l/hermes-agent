// Vehicles (from the snail-town demo, rebuilt on Kit: each body merges into ~3 draw calls, wheels spin).
// Each factory returns a Group whose userData.update(t, {speed}) spins the wheels and bobs the body.
// Front is -z. VEHICLES[name] is the registry shots.json uses ("vehicles": {"bus": {"type": "schoolBus", ...}}).
import { THREE, Kit, M, tex, mat, unitGeo, makeRng } from "./core.js";
import { T, PROPS } from "./props.js";

const wheelGeo = () => unitGeo("vwheel", () => { const k = new Kit(); k.cyl(1.25, 1.25, 0.9, 0x1d1f24, { rz: Math.PI / 2, seg: 18 }); k.cyl(0.55, 0.55, 0.95, 0xd8dde6, { rz: Math.PI / 2, seg: 8 }); for (let i = 0; i < 4; i++) k.box(0.96, 0.18, 1.5, 0xb8bec8, { rx: (i * Math.PI) / 4 }); return k.build().children[0].geometry; });
function finish(g, kit, wheelPos, r = 1.25) {
  const body = kit.build(); g.add(body);
  const wheels = wheelPos.map(([x, z, s = 1]) => { const w = new THREE.Mesh(wheelGeo(), M.plastic()); w.position.set(x, r * s, z); w.scale.setScalar(s); w.castShadow = true; g.add(w); return w; });
  g.userData.update = (t, { speed = 0 } = {}) => { for (const w of wheels) w.rotation.x = -speed * t / (r * w.scale.x); body.position.y = speed ? 0.06 * Math.sin(t * 7.3) : 0; };
  return g;
}
const winTex = (wall, frame, shutter) => mat(`vwin:${wall}:${frame}:${shutter}`, () => new THREE.MeshStandardMaterial({ roughness: 0.6, map: tex(`vwin:${wall}:${frame}:${shutter}`, 256, 256, (g) => {
  g.fillStyle = wall; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "rgba(0,0,0,.08)"; g.lineWidth = 3; for (let y = 8; y < 256; y += 18) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  for (const x of [48, 160]) { g.fillStyle = shutter; g.fillRect(x - 22, 70, 14, 100); g.fillRect(x + 56, 70, 14, 100); g.fillStyle = frame; g.fillRect(x - 8, 66, 64, 108); g.fillStyle = "#5fa8e6"; g.fillRect(x - 2, 72, 52, 96); g.fillStyle = "rgba(255,255,255,.4)"; g.fillRect(x, 74, 20, 30); g.fillStyle = frame; g.fillRect(x + 22, 72, 6, 96); g.fillRect(x - 2, 116, 52, 6); }
}) }));
function cab(kit, color, z) {
  kit.push({ z });
  kit.box(7.6, 6, 6, color, { y: 4.2, r: 0.4, mat: M.glossy() });
  kit.box(6.4, 2.4, 0.3, 0x223344, { y: 5.6, z: -3.05, mat: M.glass() });
  for (const s of [-1, 1]) kit.box(0.3, 2.0, 3.4, 0x223344, { x: s * 3.82, y: 5.6, z: -0.6, mat: M.glass() });
  kit.box(5, 2, 0.3, 0xcfd4dc, { y: 2.6, z: -3.1, mat: M.metal() });
  for (const x of [-2.9, 2.9]) kit.box(1, 0.8, 0.2, 0xfff3c0, { x, y: 2.5, z: -3.2, mat: M.glow(), noShadow: true });
  kit.box(8, 0.6, 1.0, 0x30343c, { y: 1.5, z: -3.2, mat: M.metal() });
  for (const s of [-1, 1]) kit.box(0.4, 0.3, 1, 0x30343c, { x: s * 4.2, y: 5.8, z: -2.6 });
  kit.pop();
}
export function houseTruck({ wall = "#eaf3ff", roof = 0x2f6f6a, frame = "#ffffff", shutter = "#2fb45a", cabColor = 0x2bb4d9, seed = 1 } = {}) {
  const g = new THREE.Group(), k = new Kit(), r = makeRng(seed);
  cab(k, cabColor, -18);
  k.box(9, 1, 30, 0x2b2f36, { y: 2.6, mat: M.metal() });
  const wm = winTex(wall, frame, shutter); wm.map.wrapS = THREE.RepeatWrapping; wm.map.repeat.set(1, 1);
  k.box(9.2, 11, 28, 0xffffff, { y: 8.6, mat: wm, tile: [9.3, 11] });
  k.pyramid(9.6, 4.2, 28.8, roof, { y: 14.1, mat: T.shingle() });
  k.box(2.2, 4.2, 0.4, 0x6b3f22, { x: -4.7, y: 5.6, z: 4, ry: Math.PI / 2 });
  k.box(2, 0.4, 3, 0x8a5a3b, { x: -5.5, y: 3.3, z: 4, mat: T.planks(), tile: [1, 1] });
  PROPS.pot(k, { x: -5.6, y: 3.5, z: 2.9 });
  k.box(1.6, 3, 1.6, 0xb8584a, { x: 2, y: 15.5, z: 8, mat: T.brick(), tile: [1.6, 1.6] });
  for (const s of [-1, 1]) k.box(0.2, 0.6, 28, 0xffffff, { x: s * 4.65, y: 3.3 });
  g.userData.chimney = new THREE.Vector3(2, 17.2, 8);
  return finish(g, k, [[-3.6, -19], [3.6, -19], ...[6, 9, 12].flatMap((z) => [[-3.8, z], [3.8, z]])]);
}
export function schoolBus() {
  const g = new THREE.Group(), k = new Kit(), Y = 0xf7c516;
  k.box(8.4, 7, 30, Y, { y: 5, r: 0.5, mat: M.glossy() });
  k.box(7.6, 4, 5, Y, { y: 3.5, z: -17, r: 0.5, mat: M.glossy() });
  const wm = mat("buswin", () => new THREE.MeshStandardMaterial({ roughness: 0.3, map: tex("buswin", 512, 64, (c) => { c.fillStyle = "#f7c516"; c.fillRect(0, 0, 512, 64); for (let x = 12; x < 512; x += 56) { c.fillStyle = "#1e2a38"; c.fillRect(x, 8, 44, 48); c.fillStyle = "rgba(255,255,255,.25)"; c.fillRect(x + 4, 12, 14, 20); } }) }));
  for (const x of [-4.25, 4.25]) {
    k.add(unitGeo("plane", () => new THREE.PlaneGeometry(1, 1)), 0xffffff, { x: x * 1.005, y: 6.6, z: 1, ry: x > 0 ? Math.PI / 2 : -Math.PI / 2, sx: 26, sy: 2.6, mat: wm, noShadow: true });
    k.box(0.1, 0.35, 30, 0x111111, { x: x * 1.01, y: 4.2 }); k.box(0.1, 0.35, 30, 0x111111, { x: x * 1.01, y: 3.2 });
  }
  k.box(7, 2.6, 0.3, 0x223344, { y: 6.4, z: -15.1, mat: M.glass() });
  PROPS.shopSign(k, { y: 9.2, z: -15.2, w: 5, h: 0.9, text: "SCHOOL BUS", bg: "#f7c516", fg: "#111111", border: "#111111", ry: Math.PI });
  for (const x of [-2.9, 2.9]) k.box(1, 0.8, 0.2, 0xfff3c0, { x, y: 2.5, z: -19.6, mat: M.glow(), noShadow: true });
  k.box(8, 0.8, 0.8, 0x30343c, { y: 1.6, z: -19.6, mat: M.metal() }); k.box(8.6, 0.8, 0.6, 0x30343c, { y: 1.6, z: 15.2, mat: M.metal() });
  k.box(1.2, 1.2, 0.2, 0xd8262e, { x: -4.4, y: 6, z: -12, ry: Math.PI / 2 });
  return finish(g, k, [[-3.7, -13], [3.7, -13], [-3.7, 10], [3.7, 10]]);
}
export function hospitalTrailer() {
  const g = houseTruck({ wall: "#f5f7fb", roof: 0xe9edf3, frame: "#d8dde6", shutter: "#d8dde6", cabColor: 0xd23a3a });
  const m = mat("hospside", () => new THREE.MeshStandardMaterial({ map: tex("hospside", 512, 128, (c) => { c.fillStyle = "#f5f7fb"; c.fillRect(0, 0, 512, 128); c.fillStyle = "#d23a3a"; c.fillRect(0, 18, 512, 12); c.fillRect(238, 50, 36, 70); c.fillRect(221, 67, 70, 36); c.font = "900 22px Arial"; c.fillText("HOSPITAL", 30, 60); }) }));
  for (const x of [-4.65, 4.65]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(26, 6.5), m); p.position.set(x, 9, 0); p.rotation.y = x > 0 ? Math.PI / 2 : -Math.PI / 2; g.add(p); }
  return g;
}
export function poolTrailer({ seed = 2 } = {}) {
  const g = new THREE.Group(), k = new Kit(), r = makeRng(seed);
  cab(k, 0xe94b8a, -18);
  k.box(10, 2.2, 30, 0xc89a62, { y: 3.2, mat: T.planks(), tile: [2, 2] });
  k.box(7.6, 0.6, 20, 0x3fc7f2, { y: 4.1, z: 1, mat: M.glossy() });
  for (const s of [-1, 1]) k.box(0.4, 0.8, 21, 0xffffff, { x: s * 4, y: 4.4, z: 1 });
  const umb = [0xff5a8a, 0xffd23a, 0x5ad1ff];
  for (let i = 0; i < 3; i++) { const x = i % 2 ? 4 : -4, z = -8 + i * 8; k.cyl(0.12, 0.12, 5, 0xffffff, { x, y: 6.5, z }); k.cone(3.2, 1.4, umb[i], { x, y: 9.2, z, seg: 10 }); }
  for (let i = 0; i < 3; i++) k.add(unitGeo("torus", () => new THREE.TorusGeometry(0.55, 0.25, 8, 14)), r.pick([0xff5a8a, 0xffd23a, 0x5ad1ff]), { x: r.range(-2.5, 2.5), y: 4.45, z: r.range(-6, 8), rx: Math.PI / 2, s: 1.6 });
  k.box(1.6, 0.4, 3, 0xffffff, { x: 0, y: 4.5, z: 12.5 });
  return finish(g, k, [[-3.6, -19], [3.6, -19], ...[6, 9, 12].flatMap((z) => [[-4, z], [4, z]])]);
}
export function policeCar() {
  const g = new THREE.Group(), k = new Kit();
  k.box(4.6, 1.9, 9, 0x1a1d26, { y: 1.9, r: 0.45, mat: M.glossy() });
  for (const s of [-1, 1]) k.box(0.1, 1.0, 5, 0xffffff, { x: s * 2.31, y: 2.0, z: 0.4 });
  k.box(4.0, 1.6, 4.4, 0xffffff, { y: 3.5, z: 0.6, r: 0.35, mat: M.glossy() });
  k.box(3.8, 1.1, 4.5, 0x223344, { y: 3.6, z: 0.6, mat: M.glass() });
  k.box(1.1, 0.5, 0.8, 0xff2a2a, { x: -0.65, y: 4.5, z: 0.6, mat: M.glow(), noShadow: true }); k.box(1.1, 0.5, 0.8, 0x2a5aff, { x: 0.65, y: 4.5, z: 0.6, mat: M.glow(), noShadow: true });
  for (const x of [-1.6, 1.6]) k.box(0.9, 0.5, 0.2, 0xfff3c0, { x, y: 2.1, z: -4.55, mat: M.glow(), noShadow: true });
  k.box(4.2, 0.6, 0.5, 0x30343c, { y: 1.2, z: -4.6, mat: M.metal() });
  PROPS.shopSign(k, { y: 2.2, z: 0.3, x: 2.36, w: 2.6, h: 0.6, text: "POLICE", bg: "#ffffff", fg: "#1a1d26", border: "#ffffff", ry: Math.PI / 2 });
  return finish(g, k, [[-2.1, -3], [2.1, -3], [-2.1, 3], [2.1, 3]], 0.85);
}
export function car({ color = 0x9a5ad8 } = {}) {
  const g = new THREE.Group(), k = new Kit();
  k.box(4.4, 1.8, 8, color, { y: 1.8, r: 0.5, mat: M.glossy() });
  k.box(3.8, 1.6, 4.0, color, { y: 3.3, z: 0.4, r: 0.45, mat: M.glossy() });
  k.box(3.86, 1.1, 4.1, 0x223344, { y: 3.3, z: 0.4, mat: M.glass() });
  for (const x of [-1.5, 1.5]) k.box(0.9, 0.5, 0.2, 0xfff3c0, { x, y: 2.0, z: -4.05, mat: M.glow(), noShadow: true });
  return finish(g, k, [[-2.0, -2.6], [2.0, -2.6], [-2.0, 2.6], [2.0, 2.6]], 0.85);
}
export function pickup({ color = 0x8a5a33 } = {}) { // the "broken car" to hide behind
  const g = new THREE.Group(), k = new Kit();
  k.box(4.6, 2.0, 10, color, { y: 2.0, r: 0.3, mat: M.glossy() });
  k.box(4.2, 1.8, 3.6, color, { y: 3.8, z: -1.6, r: 0.3, mat: M.glossy() });
  k.box(4.26, 1.2, 3.7, 0x223344, { y: 3.9, z: -1.6, mat: M.glass() });
  k.box(4.4, 1.4, 4.6, 0x3a2a1a, { y: 3.4, z: 2.4, mat: T.planks(), tile: [1, 1] });
  return finish(g, k, [[-2.1, -3.2], [2.1, -3.2], [-2.1, 3.2], [2.1, 3.2]], 0.9);
}
export const VEHICLES = { houseTruck, schoolBus, hospitalTrailer, poolTrailer, policeCar, car, pickup };
