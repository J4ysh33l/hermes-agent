// Sets (worlds) for ink-head reels (the style bible §3). Each builds into its own group (only the shot's world is
// shown) and returns { group, look: "A" | "B", anchors: {name: {pos, rot}}, grades: {name: apply()}, grade, update(t) }.
//   Look A (mine): painterly PBR diorama, painted textures on every surface, outlines only on props near characters.
//   Look B (office, room): everything toon-shaded with ink outlines, flat limited colours, drawn texture lines, one hard
//   key light with graphic shadows, no bloom or DOF.
// Figures face +z at rot 0; an anchor's rot is the facing an actor placed there takes unless the shot gives one.
import * as THREE from "three";
import { toon, std, ink, outlined, OUT, OUT_S, V, rng, canvasTex, paint, look, textTex } from "./core.js";
import { makeNews } from "./news.js";

const fogTo = (scene, [c, near, far]) => { scene.fog.color.setHex(c); scene.fog.near = near; scene.fog.far = far; scene.background.setHex(c); };

// ---------------------------------------------------------------- mine (Look A, the kit's canary story set)
function mine(scene) {
  const group = new THREE.Group(), rnd = rng(4242);
  const TUN_R = 2.6, TUN_Y = 1.2, TUN_LEN = 48;
  const rockTex = canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = "#7a4f34"; g.fillRect(0, 0, w, h);
    paint(g, w, h, 900, ["#8b5a3a", "#6b4129", "#a86e44", "#5a3826", "#b9814f", "#4a2e20", "#93603c"], [30, 110], 0.45, true);
    const r = rng(31); g.strokeStyle = "#2a1a12"; g.lineWidth = 3; g.globalAlpha = 0.55;
    for (let i = 0; i < 45; i++) { let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 50; y += 20 + r() * 50; g.lineTo(x, y); } g.stroke(); }
    g.globalAlpha = 1;
  }, [4, 12]);
  const ballastTex = canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = "#4e3e32"; g.fillRect(0, 0, w, h);
    const r = rng(77), cols = ["#8a7a6a", "#a08f7c", "#6e5c4c", "#b5a28c", "#7a6250", "#9c8a78", "#c09a7a"];
    for (let i = 0; i < 2600; i++) {
      const x = r() * w, y = r() * h, a = 7 + r() * 11, b = a * (0.6 + r() * 0.35), ro = r() * 3;
      g.fillStyle = cols[Math.floor(r() * cols.length)]; g.strokeStyle = "rgba(30,22,16,0.8)"; g.lineWidth = 1.6;
      g.beginPath(); g.ellipse(x, y, a, b, ro, 0, 7); g.fill(); g.stroke();
      g.fillStyle = "rgba(255,240,220,0.35)"; g.beginPath(); g.ellipse(x - a * 0.25, y - b * 0.3, a * 0.35, b * 0.25, ro, 0, 7); g.fill();
    }
  }, [5, 60]);
  const woodTex = canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = "#7a5233"; g.fillRect(0, 0, w, h);
    const r = rng(5); for (let i = 0; i < 70; i++) { g.strokeStyle = r() < 0.5 ? "rgba(60,36,20,0.55)" : "rgba(150,105,70,0.45)"; g.lineWidth = 1 + r() * 2.5; const y = r() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + (r() - 0.5) * 12, w * 0.7, y + (r() - 0.5) * 12, w, y + (r() - 0.5) * 8); g.stroke(); }
    g.strokeStyle = "rgba(30,18,10,0.9)"; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
  });
  {
    const g = new THREE.CylinderGeometry(TUN_R, TUN_R, TUN_LEN, 96, 160, true);
    g.rotateX(Math.PI / 2); g.translate(0, TUN_Y, -TUN_LEN / 2);
    const p = g.attributes.position, col = [];
    const rock = new THREE.Color(0xffffff), dark = new THREE.Color(0x8a7466), coal = new THREE.Color(0x3a302a), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i) - TUN_Y, z = p.getZ(i), a = Math.atan2(y, x);
      const n = 0.22 * Math.sin(z * 0.9 + a * 3) * Math.sin(z * 0.37 + a * 5 + 1) + 0.06 * Math.sin(z * 2.3 + a * 9); // smooth only: per-vertex jitter made chipped facets
      const r = TUN_R + n;
      p.setXYZ(i, Math.cos(a) * r, Math.sin(a) * r + TUN_Y, z);
      const band = Math.sin(a * 2.0 + z * 0.15) > 0.84 ? 1 : 0;
      c.copy(rock).lerp(dark, Math.min(1, Math.max(0, 0.4 - n * 2.5))).lerp(coal, band * 0.8);
      col.push(c.r, c.g, c.b);
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    const tunnel = new THREE.Mesh(g, std(0xffffff, { map: rockTex, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
    tunnel.receiveShadow = tunnel.castShadow = true; group.add(tunnel);
    const cap = new THREE.Mesh(new THREE.CircleGeometry(TUN_R + 0.4, 32), std(0x1a1410)); cap.position.set(0, TUN_Y, -TUN_LEN); group.add(cap);
    // track bed runs out of the mouth onto the grass (no track that just stops)
    const TR0 = 12, TRL = TUN_LEN + TR0;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(5, TRL), std(0xffffff, { map: ballastTex, roughness: 1 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, TR0 - TRL / 2); floor.receiveShadow = true; group.add(floor);
    const steel = std(0x9aa0a8, { metalness: 0.55, roughness: 0.4 }), wood = std(0xffffff, { map: woodTex, roughness: 0.85 });
    for (const x of [-0.45, 0.45]) for (const [w, h, y] of [[0.11, 0.016, 0.078], [0.026, 0.05, 0.11], [0.07, 0.04, 0.155]]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(w, h, TRL), steel); r.position.set(x, y, TR0 - TRL / 2); r.receiveShadow = r.castShadow = true; group.add(r);
    }
    const NS = Math.floor(TRL / 0.6), sl = new THREE.InstancedMesh(new THREE.BoxGeometry(1.3, 0.07, 0.2), wood, NS), m = new THREE.Matrix4();
    for (let i = 0; i < NS; i++) sl.setMatrixAt(i, m.makeTranslation(0, 0.035, TR0 - 0.3 - i * 0.6));
    sl.receiveShadow = sl.castShadow = true; group.add(sl);
    const bd = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.16, 3), std(0xffffff, { map: rockTex, roughness: 0.9 }), 50);
    for (let i = 0; i < 50; i++) { const s = 0.6 + rnd() * 1.4, side = rnd() < 0.5 ? -1 : 1; bd.setMatrixAt(i, m.compose(V(side * (1.85 + rnd() * 0.4), 0.05, -1 - rnd() * 44), new THREE.Quaternion().random(), V(s, s * 0.7, s))); }
    bd.castShadow = bd.receiveShadow = true; group.add(bd);
    const beam = (w, h, d, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; group.add(b); };
    for (let z = -0.3; z > -46; z -= 4) { beam(0.24, 2.8, 0.24, -1.75, 1.4, z); beam(0.24, 2.8, 0.24, 1.75, 1.4, z); beam(3.9, 0.26, 0.28, 0, 2.86, z); }
  }
  // lanterns (warm practicals); none near the mouth: it blew out the walk-in face
  const lanterns = [];
  for (const z of [-10.3, -18.3, -26.3, -34.3]) {
    const x = -0.6;
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.35, 6), ink); chain.position.set(x, 2.55, z); group.add(chain);
    const frame = std(0x2a2420, { metalness: 0.5, roughness: 0.5 });
    for (const yy of [2.39, 2.11]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.04, 12), frame); cap.position.set(x, yy, z); group.add(cap); }
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4, bar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.28, 5), frame); bar.position.set(x + Math.cos(a) * 0.1, 2.25, z + Math.sin(a) * 0.1); group.add(bar); }
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.2, 0.8) })); bulb.position.set(x, 2.25, z); group.add(bulb);
    const L = new THREE.PointLight(0xffa860, 9, 14, 1.5); L.position.set(x, 2.15, z); group.add(L); lanterns.push(L);
  }
  group.add(new THREE.HemisphereLight(0xffd2a8, 0x3a2818, 0.7));
  // the outside world, seen through the mouth
  const outside = new THREE.Group(); group.add(outside);
  {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 200), std(0x8cbf5f, { roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.01, 100); ground.receiveShadow = true; outside.add(ground);
    const skyTex = canvasTex(1024, 512, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h / 2); gr.addColorStop(0, "#2f78d8"); gr.addColorStop(1, "#bfe3ff"); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      const r = rng(12); for (let i = 0; i < 14; i++) { const cx = r() * w, cy = h * (0.3 + r() * 0.15); for (let k = 0; k < 7; k++) { g.fillStyle = k < 2 ? "rgba(205,222,240,0.95)" : "rgba(255,255,255,0.95)"; g.beginPath(); g.ellipse(cx + (k - 3) * 14 + r() * 8, cy - (k % 3) * 6 - r() * 6 + (k < 2 ? 6 : 0), 18 + r() * 16, 10 + r() * 8, 0, 0, 7); g.fill(); } }
    });
    skyTex.wrapT = THREE.ClampToEdgeWrapping;
    outside.add(new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })));
    for (let i = 0; i < 30; i++) {
      const x = (rnd() - 0.5) * 50, z = 8 + rnd() * 60, s = 1 + rnd() * 1.5;
      for (const [, cy, rr, col] of [[0, 1.0, 1.15, 0x2f7a40], [1, 1.9, 0.9, 0x3f8f4c], [2, 2.7, 0.6, 0x52a35a]]) { const t = outlined(new THREE.ConeGeometry(rr * s, 1.5 * s, 14), toon(col), OUT); t.position.set(x, (cy + 0.2) * s, z); outside.add(t); }
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.8, 8), toon(0x6b4a2e)); tr.position.set(x, 0.4, z); outside.add(tr);
    }
    for (const [x, z, r, c] of [[-40, 120, 45, 0x79a868], [35, 140, 55, 0x6c9a60], [0, 190, 70, 0x8fb1a0]]) { const h = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16), toon(c)); h.position.set(x, -r * 0.55, z); outside.add(h); }
  }
  const sun = new THREE.DirectionalLight(0xfff0d6, 3.2);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
  sun.position.set(5, 16, 22); sun.target.position.set(0, 0, -4);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 60 });
  group.add(sun, sun.target);
  return {
    group, look: "A", grade: "lamp",
    post: { bloom: 0.5, exposure: 1.25 },
    anchors: { mouth: { pos: [-0.15, 0, 0.6], rot: Math.PI }, outside: { pos: [0, 0, 5], rot: Math.PI }, gang: { pos: [0, 0, -12], rot: 0 },
      cart: { pos: [0, 0, -13.7], rot: 0 }, hook: { pos: [0.5, 2.03, -22] }, face: { pos: [-1.05, 0, -24.4], rot: -Math.PI / 2 + 0.2 },
      deep: { pos: [0, 0, -32], rot: 0 } },
    grades: { // daylight: the backlit mouth with the world outside; lamp: inside, lanterns and the fill only
      daylight: () => { sun.visible = true; outside.visible = true; fogTo(scene, [0x9aa58c, 18, 160]); },
      lamp: () => { sun.visible = false; outside.visible = false; fogTo(scene, [0x2a1a10, 4, 22]); },
      dark: () => { sun.visible = false; outside.visible = false; fogTo(scene, [0x150d08, 2.5, 14]); },
    },
    update(t) { lanterns.forEach((L, i) => (L.intensity = 9 * (0.92 + 0.08 * Math.sin(t * 9 + i * 2) * Math.sin(t * 13.7 + i)))); },
  };
}

// ---------------------------------------------------------------- Look B helpers
// drawn-line textures: tile grout, brick seams, carpet grid (dark strokes on a flat colour, §3 Look B)
const tiles = (bg, line, n = 8, rep = [1, 1]) => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = line; g.lineWidth = 5;
  for (let i = 0; i <= n; i++) { const p = (i / n) * w; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); }
}, rep);
const bricks = (bg, line, rep) => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = line; g.lineWidth = 5; const rows = 10, bw = w / 4;
  for (let r = 0; r <= rows; r++) {
    const y = (r / rows) * h; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
    for (let k = 0; k <= 4; k++) { const x = k * bw + (r % 2) * bw / 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + h / rows); g.stroke(); }
  }
}, rep);
function room(group, B, { w, d, h, floor, wall, ceiling }) { // a box room open towards +z (the camera side)
  const L = look(B);
  const fl = L.mesh(new THREE.BoxGeometry(w, 0.1, d), L.mat(0xffffff, { map: floor })); fl.position.set(0, -0.05, -d / 2 + 1); group.add(fl);
  const back = L.mesh(new THREE.BoxGeometry(w, h, 0.2), L.mat(0xffffff, { map: wall })); back.position.set(0, h / 2, -d + 0.9); group.add(back);
  for (const s of [-1, 1]) { const side = L.mesh(new THREE.BoxGeometry(0.2, h, d), L.mat(0xffffff, { map: wall })); side.position.set(s * w / 2, h / 2, -d / 2 + 1); group.add(side); }
  // a plane facing down: seen from inside, invisible to a bird's-eye camera above the set
  const ce = new THREE.Mesh(new THREE.PlaneGeometry(w, d), toon(ceiling)); ce.rotation.x = Math.PI / 2; ce.position.set(0, h, -d / 2 + 1); group.add(ce);
}
function keyLight(group, pos, target, color = 0xfff4e0, intensity = 2.6, extent = 8) {
  const k = new THREE.DirectionalLight(color, intensity); k.position.set(...pos); k.target.position.set(...target);
  k.castShadow = true; k.shadow.mapSize.set(2048, 2048); k.shadow.bias = -0.0006; k.shadow.normalBias = 0.03;
  Object.assign(k.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, near: 0.5, far: 40 });
  group.add(k, k.target); return k;
}
export function desk(B, { monitor = true, clutter = 0, seed = 1 } = {}) { // origin: floor under the desk front edge, faces +z
  const L = look(B), g = new THREE.Group(), r = rng(seed);
  const top = L.mesh(new THREE.BoxGeometry(1.4, 0.06, 0.75), L.mat(0xd9cfbd)); top.position.set(0, 0.74, -0.38); g.add(top);
  for (const x of [-0.65, 0.65]) { const leg = L.mesh(new THREE.BoxGeometry(0.06, 0.72, 0.7), L.mat(0x8c96a3), OUT_S); leg.position.set(x, 0.36, -0.38); g.add(leg); }
  if (monitor) {
    const scr = L.mesh(new THREE.BoxGeometry(0.62, 0.4, 0.04), L.mat(0x2b2f36), OUT_S); scr.position.set(0, 1.05, -0.62); g.add(scr);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.34), new THREE.MeshBasicMaterial({ color: 0x9fd0ff })); glow.position.set(0, 1.05, -0.597); g.add(glow);
    const st = L.mesh(new THREE.BoxGeometry(0.06, 0.25, 0.06), L.mat(0x2b2f36), OUT_S); st.position.set(0, 0.86, -0.64); g.add(st);
  }
  for (let i = 0; i < clutter; i++) {
    const kind = Math.floor(r() * 3), x = (r() - 0.5) * 1.1, z = -0.2 - r() * 0.35;
    if (kind === 0) { const mug = L.mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.11, 14), L.mat(r() < 0.5 ? 0xd8433a : 0xf2c230), OUT_S); mug.position.set(x, 0.825, z); g.add(mug); }
    else if (kind === 1) { const pp = L.mesh(new THREE.BoxGeometry(0.3, 0.03 + r() * 0.06, 0.22), L.mat(0xf4f1ea), OUT_S); pp.position.set(x, 0.79, z); pp.rotation.y = r() - 0.5; g.add(pp); }
    else { const pot = L.mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.12, 12), L.mat(0xb86b3c), OUT_S); pot.position.set(x, 0.83, z); g.add(pot); const pl = L.mesh(new THREE.SphereGeometry(0.11, 14, 10), L.mat(0x4f9a4c), OUT_S); pl.position.set(x, 0.98, z); g.add(pl); }
  }
  return g;
}
export function chair(B, color = 0x3b4a5e) { // origin: floor under the seat centre, faces +z (sit facing +z)
  const L = look(B), g = new THREE.Group();
  const seat = L.mesh(new THREE.BoxGeometry(0.5, 0.08, 0.48), L.mat(color), OUT_S); seat.position.y = 0.45; g.add(seat);
  const back = L.mesh(new THREE.BoxGeometry(0.5, 0.55, 0.07), L.mat(color), OUT_S); back.position.set(0, 0.78, -0.25); g.add(back);
  const post = L.mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 8), L.mat(0x2b2f36), OUT_S); post.position.y = 0.22; g.add(post);
  const base = L.mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.04, 16), L.mat(0x2b2f36), OUT_S); base.position.y = 0.03; g.add(base);
  return g;
}

// ---------------------------------------------------------------- office (Look B: cool blues and greys, open plan)
function office(scene) {
  const group = new THREE.Group(), B = true, L = look(B);
  room(group, B, { w: 9, d: 14, h: 3.2, floor: tiles("#8fa3b8", "#6f8399", 6, [4, 6]), wall: tiles("#c9d6e2", "#a9b8c7", 3, [3, 1]), ceiling: 0xe8eef3 });
  // windows on the back wall: pale panes with ink frames
  for (const x of [-3, 0, 3]) {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.5), new THREE.MeshBasicMaterial({ color: 0xd9f0ff })); pane.position.set(x, 1.8, -12.98); group.add(pane);
    for (const [w, h, px, py] of [[2.3, 0.08, 0, 0.75], [2.3, 0.08, 0, -0.75], [0.08, 1.58, -1.12, 0], [0.08, 1.58, 1.12, 0], [0.06, 1.5, 0, 0]]) {
      const f = L.mesh(new THREE.BoxGeometry(w, h, 0.08), L.mat(0x2b2f36), OUT_S); f.position.set(x + px, 1.8 + py, -12.95); group.add(f);
    }
  }
  // ceiling light panels
  for (const z of [-2, -6, -10]) for (const x of [-2.2, 2.2]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.6), new THREE.MeshBasicMaterial({ color: 0xffffff })); p.rotation.x = Math.PI / 2; p.position.set(x, 3.14, z); group.add(p); }
  // rows of desks; the anchors are the chairs (an actor placed there sits facing its monitor)
  const anchors = {};
  let n = 0;
  for (const z of [-2.5, -5.5, -8.5]) for (const x of [-2.2, 2.2]) {
    n += 1;
    // desk top towards -z, monitor facing +z; the chair in front of it, its sitter facing the screen (-z)
    const d = desk(B, { clutter: 2 + (n % 3), seed: n }); d.position.set(x, 0, z); group.add(d);
    const c = chair(B); c.position.set(x, 0, z + 0.42); c.rotation.y = Math.PI; group.add(c);
    anchors[`desk${n}`] = { pos: [x, 0, z + 0.42], rot: Math.PI };
  }
  anchors.desk = anchors.desk1;
  // the boss's door at the end of the aisle, with a sign
  const door = L.mesh(new THREE.BoxGeometry(1.1, 2.2, 0.08), L.mat(0x7a5233)); door.position.set(0, 1.1, -12.85); group.add(door);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.25), new THREE.MeshBasicMaterial({ map: textTex("MANAGER") })); sign.position.set(0, 1.75, -12.8); group.add(sign);
  Object.assign(anchors, { aisle: { pos: [0, 0, -4], rot: 0 }, door: { pos: [0, 0, -12.2], rot: 0 }, front: { pos: [0, 0, 0.5], rot: Math.PI },
    window: { pos: [-3, 1.8, -12.9] }, bossDoor: { pos: [0, 1.6, -12.8] } });
  group.add(new THREE.HemisphereLight(0xeef4ff, 0x8090a0, 1.5));
  const key = keyLight(group, [-4, 9, 3], [0, 0, -5], 0xfff4e0, 2.4, 10);
  return {
    group, look: "B", grade: "office", anchors, post: { bloom: 0, exposure: 1.1 },
    grades: {
      office: () => { key.intensity = 2.4; key.color.setHex(0xfff4e0); fogTo(scene, [0xc9d6e2, 30, 90]); },
      gloom: () => { key.intensity = 1.2; key.color.setHex(0xcfe0c8); fogTo(scene, [0x8c9a8a, 12, 40]); },
      night: () => { key.intensity = 0.8; key.color.setHex(0x9fb4ff); fogTo(scene, [0x1c2238, 10, 40]); },
    },
    update() {},
  };
}

// ---------------------------------------------------------------- room (Look B: the "punishment room")
function smallRoom(scene) {
  const group = new THREE.Group(), B = true, L = look(B);
  room(group, B, { w: 5, d: 6, h: 3, floor: tiles("#9a9a92", "#76766e", 6, [2, 2]), wall: bricks("#9fb57a", "#6d8250", [2, 1.2]), ceiling: 0xd8dccf });
  // window on the left wall with a flat yellow light shaft (a translucent quad, not volumetric)
  const WZ = -3.3; // the window sits behind the corner chair, so its shaft falls behind whoever sits there
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.0), new THREE.MeshBasicMaterial({ color: 0xfff3b0 })); win.rotation.y = Math.PI / 2; win.position.set(-2.38, 1.9, WZ); group.add(win);
  for (const [w, h, py, pz] of [[0.08, 0.08, 0.5, 0], [0.08, 0.08, -0.5, 0]]) { const f = L.mesh(new THREE.BoxGeometry(w, h, 1.3), L.mat(0x2b2f36), OUT_S); f.position.set(-2.36, 1.9 + py, WZ + pz); group.add(f); }
  // a slanted band from the window down to the floor, facing the camera side (+z)
  const shaft = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.1), new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }));
  shaft.position.set(-0.9, 0.95, WZ); shaft.rotation.z = -0.62; group.add(shaft);
  // clock with a red rim, its second hand ticking once a second
  const clock = new THREE.Group(); clock.position.set(0.6, 2.2, -5.0); group.add(clock);
  clock.add(L.mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 32).rotateX(Math.PI / 2), L.mat(0xd8433a), OUT_S));
  const faceM = new THREE.Mesh(new THREE.CircleGeometry(0.27, 32), new THREE.MeshBasicMaterial({ color: 0xfaf6ea })); faceM.position.z = 0.035; clock.add(faceM);
  for (let k = 0; k < 12; k++) { const tk = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.01), ink); const a = k / 12 * Math.PI * 2; tk.position.set(Math.sin(a) * 0.23, Math.cos(a) * 0.23, 0.04); tk.rotation.z = -a; clock.add(tk); }
  const hand = (len, wdt) => { const p = new THREE.Group(); p.position.z = 0.045; const m = new THREE.Mesh(new THREE.BoxGeometry(wdt, len, 0.01), ink); m.position.y = len / 2; p.add(m); clock.add(p); return p; };
  const hourH = hand(0.13, 0.025), minH = hand(0.2, 0.018), secH = hand(0.22, 0.008);
  hourH.rotation.z = -2.1; minH.rotation.z = -0.5;
  // two bare desks and chairs (no computers: no work), the corner one by the window
  // the sitter faces +z (the camera side) across a bare desk; the corner chair faces +x with a low box for feet up
  const d1 = desk(B, { monitor: false, seed: 3 }); d1.position.set(0.6, 0, -3.73); d1.rotation.y = Math.PI; group.add(d1);
  const c1 = chair(B, 0x5e5a4f); c1.position.set(0.6, 0, -4.15); group.add(c1);
  const c2 = chair(B, 0x5e5a4f); c2.position.set(-1.95, 0, -2.4); c2.rotation.y = Math.PI / 2; group.add(c2);
  const box = L.mesh(new THREE.BoxGeometry(0.5, 0.42, 0.45), L.mat(0xc49a63), OUT_S); box.position.set(-1.15, 0.21, -2.4); group.add(box);
  const door = L.mesh(new THREE.BoxGeometry(0.08, 2.1, 1.0), L.mat(0x7a7468)); door.position.set(2.38, 1.05, -1.2); group.add(door);
  group.add(new THREE.HemisphereLight(0xf2f6e6, 0x707a60, 1.4));
  const key = keyLight(group, [-6, 6, -1.5], [0.5, 0, -3], 0xfff0c0, 2.4, 6);
  return {
    group, look: "B", grade: "gloom", post: { bloom: 0, exposure: 1.1 },
    anchors: { chair: { pos: [0.6, 0, -4.15], rot: 0 }, corner: { pos: [-1.95, 0, -2.4], rot: Math.PI / 2 }, clock: { pos: [0.6, 2.2, -5.0] },
      door: { pos: [1.8, 0, -1.2], rot: -Math.PI / 2 }, window: { pos: [-2.38, 1.9, -3.3] }, centre: { pos: [0, 0, -2.2], rot: 0 } },
    grades: {
      gloom: () => { key.intensity = 2.4; fogTo(scene, [0x9fb57a, 14, 40]); },
      office: () => { key.intensity = 2.8; fogTo(scene, [0xc9d6e2, 20, 60]); },
      night: () => { key.intensity = 0.7; key.color.setHex(0x9fb4ff); fogTo(scene, [0x1c2238, 8, 30]); },
    },
    update(t) { secH.rotation.z = -Math.floor(t) / 60 * Math.PI * 2; },
  };
}

// Look B lighting for any set (custom sets use it): a hemisphere fill and one hard key light with shadows; returns the
// grades every Look B set answers to (office: bright, gloom: grey-green, night: blue and dim, daylight: warm).
function lights(scene, group, { key = [-5, 9, 4], target = [0, 0, -3], extent = 10, fog = 0xc9d6e2 } = {}) {
  group.add(new THREE.HemisphereLight(0xeef4ff, 0x8090a0, 1.5));
  const k = keyLight(group, key, target, 0xfff4e0, 2.4, extent);
  const set = (i, c, f) => { k.intensity = i; k.color.setHex(c); fogTo(scene, f); };
  return {
    office: () => set(2.4, 0xfff4e0, [fog, 30, 90]),
    daylight: () => set(2.8, 0xffe8c0, [0xd8e6f0, 30, 90]),
    gloom: () => set(1.2, 0xcfe0c8, [0x8c9a8a, 12, 40]),
    night: () => set(0.8, 0x9fb4ff, [0x1c2238, 10, 40]),
  };
}

export const WORLDS = { mine, office, room: smallRoom, ...makeNews({ room, tiles, bricks, lights, desk, chair, fogTo }) };
// what a custom set's build(kit, o) gets besides THREE (tools/custom.js; README "Custom sets and props")
export const SET_KIT = { room, tiles, bricks, keyLight, lights, fogTo, desk, chair };
export const GRADES = ["daylight", "lamp", "dark", "office", "gloom", "night", "fab"];
