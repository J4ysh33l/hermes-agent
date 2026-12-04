// Interior worlds: { "type": "interior", "room": "bus" | "office" | "bedroom" }. Rooms sit at the origin, floor y = 0,
// the open side toward +z (put the camera there). Lit by warm point lights + the grade's hemisphere; use grade
// "interior" (vignette) and "sepia_interior" for flashbacks. anchors: desk, photo, bed, seat, board, door.
import { THREE, Kit, M, tex, mat, makeRng, unitGeo } from "../core.js";
import { T, PROPS } from "../props.js";
import { dust } from "../life.js";

const plane = () => unitGeo("plane", () => new THREE.PlaneGeometry(1, 1));
export const picture = (key, w, h, draw) => mat("pic:" + key, () => new THREE.MeshStandardMaterial({ map: tex("pic:" + key, w, h, draw, { repeat: false }), roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.05, emissiveMap: tex("pic:" + key, w, h, draw, { repeat: false }) }));
// the evidence photo: a sepia snapshot of a man in a top hat beside a giant snail (drawn, not loaded)
export const PHOTO_DRAW = (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#efe2c4"); gr.addColorStop(1, "#c9b48a"); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = "#a8916a"; g.fillRect(0, h * 0.7, w, h * 0.3);
  g.fillStyle = "#7a6a52"; g.beginPath(); g.ellipse(w * 0.55, h * 0.66, w * 0.33, h * 0.1, 0, 0, 7); g.fill(); // snail body
  g.fillStyle = "#b89a6a"; g.beginPath(); g.arc(w * 0.62, h * 0.4, h * 0.24, 0, 7); g.fill(); g.strokeStyle = "#7a6040"; g.lineWidth = 6; for (let k = 1; k < 5; k++) { g.beginPath(); g.arc(w * 0.62 - k * 4, h * 0.4, h * 0.24 * (1 - k * 0.2), 0, 7); g.stroke(); }
  g.strokeStyle = "#5a4a3a"; g.lineWidth = 7; g.beginPath(); g.moveTo(w * 0.27, h * 0.6); g.lineTo(w * 0.2, h * 0.32); g.moveTo(w * 0.31, h * 0.6); g.lineTo(w * 0.3, h * 0.3); g.stroke();
  g.fillStyle = "#3a2e22"; g.beginPath(); g.arc(w * 0.2, h * 0.31, 9, 0, 7); g.arc(w * 0.3, h * 0.29, 9, 0, 7); g.fill();
  g.fillStyle = "#4a3a2e"; g.fillRect(w * 0.12, h * 0.5, w * 0.08, h * 0.28); g.fillStyle = "#d8c8a8"; g.fillRect(w * 0.125, h * 0.42, w * 0.07, h * 0.08); g.fillStyle = "#2a2018"; g.fillRect(w * 0.115, h * 0.33, w * 0.09, h * 0.09); g.fillRect(w * 0.1, h * 0.41, w * 0.12, h * 0.02);
  g.fillStyle = "rgba(60,40,20,.25)"; for (let i = 0; i < 400; i++) g.fillRect((i * 97) % w, (i * 53) % h, 2, 2);
  const v = g.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, h * 0.8); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(60,40,20,.5)"); g.fillStyle = v; g.fillRect(0, 0, w, h);
};

export function room(kit, { w, d, h, wall, floor, ceiling = 0xf4efe6, wallMat, floorMat, openFront = true }) {
  kit.box(w, 0.3, d, floor, { y: -0.15, mat: floorMat ?? T.planks(), tile: [3, 3] });
  kit.box(w, 0.3, d, ceiling, { y: h + 0.15 });
  kit.box(0.3, h, d, wall, { x: -w / 2 - 0.15, y: h / 2, mat: wallMat, tile: wallMat ? [4, 4] : undefined });
  kit.box(0.3, h, d, wall, { x: w / 2 + 0.15, y: h / 2, mat: wallMat, tile: wallMat ? [4, 4] : undefined });
  kit.box(w, h, 0.3, wall, { z: -d / 2 - 0.15, y: h / 2, mat: wallMat, tile: wallMat ? [4, 4] : undefined });
  if (!openFront) kit.box(w, h, 0.3, wall, { z: d / 2 + 0.15, y: h / 2, mat: wallMat, tile: wallMat ? [4, 4] : undefined });
}

export function interior(ctx, o = {}) {
  const kind = o.room ?? "bedroom", r = makeRng(o.seed ?? 5);
  const group = new THREE.Group(); ctx.scene.add(group);
  const kit = new Kit(), lights = [], anchors = {};
  const point = (x, y, z, color = 0xffe0b0, i = 60, dist = 40) => { const l = new THREE.PointLight(color, i * 0.5, dist, 1.6); l.position.set(x, y, z); group.add(l); lights.push(l); };
  if (kind === "bus") {
    const w = 8, d = 30, h = 6.4;
    room(kit, { w, d, h, wall: 0xf2d24a, floor: 0x5a5a62, floorMat: T.corrugated(), openFront: false });
    for (const s of [-1, 1]) for (let z = -12; z <= 12; z += 4.2) { // windows (bright sky) + seats
      kit.add(plane(), 0x9fd8ff, { x: s * (w / 2 - 0.02), y: 4.0, z, ry: -s * Math.PI / 2, sx: 3.2, sy: 2.0, mat: M.glow(), noShadow: true });
      kit.box(0.1, 2.3, 3.5, 0xd8d8d8, { x: s * (w / 2 - 0.05), y: 4.0, z, mat: M.metal() });
      kit.box(2.6, 1.2, 1.6, 0x2f7a4a, { x: s * 2.2, y: 1.2, z: z + 1, r: 0.2 }); kit.box(2.6, 2.4, 0.5, 0x2f7a4a, { x: s * 2.2, y: 2.4, z: z + 1.9, r: 0.2 });
    }
    for (let z = -12; z <= 12; z += 6) kit.box(0.6, 0.15, 4, 0xffffff, { y: h - 0.1, z, mat: M.glow(), noShadow: true });
    kit.add(plane(), 0xffffff, { z: -d / 2 + 0.2, y: 3.8, sx: 6, sy: 2.6, mat: picture("chalk", 512, 220, (g, W, H) => { g.fillStyle = "#26402e"; g.fillRect(0, 0, W, H); g.strokeStyle = "#f4f4f4"; g.lineWidth = 6; g.beginPath(); g.moveTo(30, 170); g.lineTo(130, 90); g.lineTo(220, 140); g.lineTo(330, 50); g.lineTo(480, 120); g.stroke(); g.font = "bold 36px Arial"; g.fillStyle = "#f4f4f4"; g.fillText("SNAIL DISTANCE", 30, 44); }) });
    for (let z = -6; z <= 10; z += 4) PROPS.crate(kit, { x: 0, z, size: 0.01 });
    point(0, 5.6, -6, 0xf4f8ff, 40); point(0, 5.6, 8, 0xf4f8ff, 40);
    Object.assign(anchors, { board: [0, 3.8, -d / 2], seat: [2.2, 0, 4], door: [-w / 2, 0, -12] });
  } else if (kind === "office") {
    const w = 18, d = 16, h = 9;
    room(kit, { w, d, h, wall: 0x8a1f2b, floor: 0x7a4a2a, ceiling: 0x6a1820 });
    kit.box(w - 2, 0.05, d - 3, 0xc8262e, { y: 0.03, z: -0.5, noShadow: true }); // red carpet
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) kit.box(1.4, h - 1, 0.6, 0xb8202e, { x: s * (w / 2 - 0.5), y: (h - 1) / 2, z: -d / 2 + 2 + i * 4.5, r: 0.3 }); // curtains
    for (const y of [0.5, h - 0.6]) for (const [x, z, ww, dd] of [[0, -d / 2 + 0.05, w, 0.2], [-w / 2 + 0.05, 0, 0.2, d], [w / 2 - 0.05, 0, 0.2, d]]) kit.box(ww, 0.3, dd, 0xe8b923, { x, y, z, mat: M.gold() });
    // desk: wood with a green felt top, gold trim
    kit.box(7, 2.6, 3, 0x6a3a1e, { y: 1.3, z: -3, mat: T.planks(), tile: [2, 2] }); kit.box(6.6, 0.08, 2.6, 0x2f7a4a, { y: 2.64, z: -3 }); kit.box(7.2, 0.15, 3.2, 0xe8b923, { y: 2.6, z: -3, mat: M.gold() });
    for (let i = 0; i < 3; i++) kit.box(1.2, 0.05, 1.6, 0xffffff, { x: 1.5 + i * 0.3, y: 2.7 + i * 0.02, z: -2.6, ry: i * 0.3 });
    // framed photo on the desk (the evidence)
    kit.box(2.0, 1.5, 0.15, 0xe8b923, { x: -2.2, y: 3.45, z: -3.4, rx: -0.15, mat: M.gold() });
    kit.add(plane(), 0xffffff, { x: -2.2, y: 3.46, z: -3.3, rx: -0.15, sx: 1.7, sy: 1.2, mat: picture("photo", 512, 360, PHOTO_DRAW), noShadow: true });
    // throne chair, bookshelf, globe, chandelier, window with sky
    kit.box(3, 6, 1, 0x7a1f2b, { y: 3, z: -6, r: 0.3 }); kit.box(3.4, 0.4, 1.2, 0xe8b923, { y: 6.1, z: -6, mat: M.gold() }); kit.box(3, 1.4, 2.6, 0x7a1f2b, { y: 1.4, z: -5, r: 0.3 });
    kit.box(4, 7, 1.4, 0x5a3a1e, { x: 6, y: 3.5, z: -7.2, mat: T.planks(), tile: [2, 2] });
    for (let i = 0; i < 18; i++) kit.box(0.35, 1.3, 1, r.pick([0xd8433a, 0x2f6f6a, 0x3b6fd1, 0xe8a020, 0x8a3b8a]), { x: 4.5 + (i % 6) * 0.55, y: 1.2 + Math.floor(i / 6) * 2.2, z: -7, rz: r.range(-0.1, 0.1) });
    kit.cyl(0.1, 0.1, 2.4, 0x5a3a1e, { x: -6.5, y: 1.2, z: -6 }); kit.sphere(1, 0x3b8ad8, { x: -6.5, y: 3, z: -6, detail: 2, mat: M.glossy() });
    kit.cyl(0.05, 0.05, 2, 0xe8b923, { y: h - 1, mat: M.gold() }); kit.cyl(1.5, 0.6, 0.5, 0xe8b923, { y: h - 2.2, mat: M.gold() });
    for (let i = 0; i < 6; i++) kit.sphere(0.25, 0xfff2c0, { x: Math.cos(i) * 1.5, y: h - 1.8, z: Math.sin(i) * 1.5, mat: M.glow(), noShadow: true });
    kit.add(plane(), 0x9fd8ff, { x: 0, y: 5.5, z: -d / 2 + 0.2, sx: 5, sy: 3.4, mat: M.glow(), noShadow: true }); kit.box(5.6, 0.3, 0.3, 0xe8b923, { y: 3.7, z: -d / 2 + 0.25, mat: M.gold() });
    point(0, h - 2.5, 0, 0xffd8a0, 80, 30); point(-2.2, 5, 0, 0xffe8c0, 25, 12);
    Object.assign(anchors, { desk: [0, 2.6, -3], photo: [-2.2, 3.45, -3.3], chair: [0, 0, -5] });
  } else { // bedroom: plank walls, bed, pendant lamp, window, rug, desk, posters
    const w = 12, d = 11, h = 7;
    room(kit, { w, d, h, wall: 0xb07a4a, floor: 0x8a5a33, wallMat: T.planks() });
    kit.box(4.4, 1.2, 7, 0xd8d0c0, { x: -3, y: 0.6, z: -1.5 }); kit.box(4.4, 0.4, 5.4, 0x5a6ad8, { x: -3, y: 1.4, z: -0.6, r: 0.15 }); kit.box(3.2, 0.6, 1.4, 0xffffff, { x: -3, y: 1.5, z: -4.2, r: 0.25 }); kit.box(4.6, 2.6, 0.4, 0x8a5a33, { x: -3, y: 1.3, z: -5.1, mat: T.planks(), tile: [1, 1] });
    kit.cyl(2.4, 2.4, 0.06, 0xd8433a, { x: 2, y: 0.03, z: 1, seg: 24 });
    kit.box(3, 0.2, 1.6, 0x8a5a33, { x: 3.5, y: 2.2, z: -4.4 }); for (const [x, z] of [[2.2, -3.8], [4.8, -3.8], [2.2, -5], [4.8, -5]]) kit.box(0.2, 2.2, 0.2, 0x6a4a2a, { x, y: 1.1, z });
    kit.add(plane(), 0x9fd8ff, { x: 3.5, y: 4.6, z: -d / 2 + 0.2, sx: 2.6, sy: 2, mat: M.glow(), noShadow: true }); kit.box(3, 0.25, 0.3, 0xffffff, { x: 3.5, y: 3.5, z: -d / 2 + 0.3 });
    kit.add(plane(), 0xffffff, { x: -w / 2 + 0.2, y: 4.4, z: 1, ry: Math.PI / 2, sx: 2, sy: 2.6, mat: picture("poster1", 200, 260, (g, W, H) => { g.fillStyle = "#2a6ad8"; g.fillRect(0, 0, W, H); g.fillStyle = "#ffd23a"; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? 30 : 70; g.lineTo(100 + Math.cos(a) * rr, 120 + Math.sin(a) * rr); } g.fill(); }) });
    kit.cyl(0.03, 0.03, 1.6, 0x222222, { x: 0, y: h - 0.8 }); kit.cone(0.8, 0.6, 0xf4f4f4, { y: h - 1.8 }); kit.sphere(0.3, 0xfff2c0, { y: h - 2.1, mat: M.glow(), noShadow: true });
    point(0, h - 2.4, 0, 0xffe0b0, 50, 25);
    Object.assign(anchors, { bed: [-3, 1.4, -1], desk: [3.5, 2.2, -4.4] });
  }
  kit.build(group);
  const motes = dust({ count: 160, size: 0.05, r: [2, 9] }); group.add(motes.object);
  return {
    group, heightAt: () => 0, haze: 0.0, bloom: 0.12, anchors,
    update(t, state = {}, c = {}) { motes.update(t, c.camera); for (const l of lights) l.visible = group.visible; },
  };
}
