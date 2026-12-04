// 15 s "In this town…" demo — pure three.js, deterministic frame stepping (window.renderFrame(i)).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const W = 1080, H = 1920, FPS = 30, VO_OFFSET = 0.4, TAIL = 1.85; // VO starts 0.4 s in; hold 1.85 s after the last word
let DURATION = 15; // recomputed from audio/words.json on load
const SPEED = 7; // convoy units/s along -z

// ---------- deterministic RNG ----------
let seed = 1337;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = (a) => a[Math.floor(rnd() * a.length)];

// ---------- renderer / post ----------
const glCanvas = document.createElement("canvas");
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;
scene.fog = new THREE.Fog(0xcde8ff, 700, 2600); // light haze only on the far hills/mountains

const camera = new THREE.PerspectiveCamera(55, W / H, 0.3, 3000);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.18, 0.5, 1.6));
composer.addPass(new OutputPass());

// ---------- lights ----------
scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x4f9f45, 0.85));
const sun = new THREE.DirectionalLight(0xfff1d6, 2.7);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.radius = 4;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
function aimSun(target, extent) {
  sun.target.position.copy(target);
  sun.position.copy(target).add(new THREE.Vector3(-90, 160, 70));
  const c = sun.shadow.camera;
  c.left = c.bottom = -extent; c.right = c.top = extent; c.near = 1; c.far = 600;
  c.updateProjectionMatrix();
}

// ---------- helpers ----------
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, ...o });
const box = (w, h, d, mat, r = 0) => {
  const m = new THREE.Mesh(r ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d), mat);
  m.castShadow = m.receiveShadow = true;
  return m;
};
const canvasTex = (w, h, draw) => {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
};

// ---------- sky ----------
const skyTex = canvasTex(2048, 1024, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h / 2); gr.addColorStop(0, "#1a64d0"); gr.addColorStop(0.55, "#3f97f0"); gr.addColorStop(0.85, "#8ccbff"); gr.addColorStop(1, "#d2ecff");
  g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = "#dcf2ff"; g.fillRect(0, h / 2, w, h / 2);
  for (let i = 0; i < 60; i++) { // soft cumulus + wisps, densest near the horizon
    const cx = rnd() * w, cy = h * (0.18 + 0.3 * Math.pow(rnd(), 0.6)), sc = 0.5 + rnd() * 1.2, wisp = rnd() < 0.35;
    for (let k = 0; k < (wisp ? 5 : 10); k++) {
      const x = cx + (rnd() - 0.5) * 140 * sc, y = cy + (rnd() - 0.5) * (wisp ? 8 : 34) * sc;
      const r = (wisp ? 60 : 30 + rnd() * 30) * sc, gg = g.createRadialGradient(x, y, 0, x, y, r);
      gg.addColorStop(0, `rgba(255,255,255,${wisp ? 0.35 : 0.85})`); gg.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gg; g.beginPath(); g.ellipse(x, y, r * (wisp ? 3 : 1.3), r * (wisp ? 0.35 : 0.8), 0, 0, 7); g.fill();
    }
  }
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(2500, 48, 24), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }));
scene.add(sky);

// ---------- ground: patchwork fields (mint / pale yellow / lavender) ----------
const TILE = 46, GRID = 44;
const fieldColors = [0x3dbb45, 0x58cc48, 0x33ad42, 0xc6dc45, 0x9e8ae6, 0x6fd245, 0x48c455];
const base = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), std(0x2f8f3c, { roughness: 0.9 })); // shows between fields = hedgerows
base.rotation.x = -Math.PI / 2; base.position.y = -0.05; base.receiveShadow = true;
scene.add(base);
const rowsTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.fillStyle = "rgba(0,0,0,0.07)"; for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 6, h); });
const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(TILE - 2.2, 0.2, TILE - 2.2), std(0xffffff, { roughness: 0.85, map: rowsTex }), GRID * GRID);
tiles.receiveShadow = true;
{
  const m = new THREE.Matrix4(), col = new THREE.Color();
  let k = 0;
  for (let i = 0; i < GRID; i++) for (let j = 0; j < GRID; j++) {
    const x = (i - GRID / 2) * TILE + TILE / 2, z = (j - GRID / 2) * TILE * 1.4 - 300;
    m.makeScale(1, 1, 1.4); m.setPosition(x, 0, z);
    tiles.setMatrixAt(k, m); tiles.setColorAt(k++, col.setHex(pick(fieldColors)));
  }
}
scene.add(tiles);

// road along z (x = 0), grey with yellow centre dashes and white edges
const road = new THREE.Mesh(new THREE.BoxGeometry(22, 0.3, 4000), std(0x5f6470, { roughness: 0.8 }));
road.position.set(0, 0.1, -600); road.receiveShadow = true;
scene.add(road);
for (const x of [-10.6, 10.6]) {
  const e = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.32, 4000), std(0xf4f4f4));
  e.position.set(x, 0.11, -600); scene.add(e);
}
const dashes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.6, 0.33, 5), std(0xffd23a), 400);
for (let i = 0; i < 400; i++) dashes.setMatrixAt(i, new THREE.Matrix4().setPosition(0, 0.12, 1200 - i * 10));
scene.add(dashes);

// ---------- trees (lollipop + conifer), mountains, clouds ----------
{
  const N = 1500;
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.7, 4, 6), std(0x8a5a3b), N);
  const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(3.2, 1), std(0xffffff, { flatShading: true, roughness: 0.7 }), N);
  trunk.castShadow = crown.castShadow = true;
  const greens = [0x5cbf4a, 0x79d35a, 0x4aa84a, 0x8ad96a];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    // groves: cluster around seeded centres (refs show clumps along field edges, not an even sprinkle)
    const cxz = [(Math.floor(i / 25) * 977 % 1600) - 800, 400 - (Math.floor(i / 25) * 613 % 2200)];
    let x; do { x = cxz[0] + (rnd() - 0.5) * 70; } while (Math.abs(x) < 22);
    const z = cxz[1] + (rnd() - 0.5) * 70, k = 0.8 + rnd() * 0.9;
    trunk.setMatrixAt(i, m.compose(p.set(x, 2 * k, z), q, s.set(k, k, k)));
    crown.setMatrixAt(i, m.compose(p.set(x, 5.6 * k, z), q, s.set(k, k * 0.9, k)));
    crown.setColorAt(i, c.setHex(pick(greens)));
  }
  scene.add(trunk, crown);

  const rock = std(0xc3c8e6, { flatShading: true, roughness: 0.9 }), snow = std(0xffffff, { flatShading: true });
  for (let i = 0; i < 28; i++) {
    const r = 120 + rnd() * 160, h = 140 + rnd() * 200;
    const g = new THREE.Group();
    const m1 = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7, 1), rock);
    const m2 = new THREE.Mesh(new THREE.ConeGeometry(r * 0.38, h * 0.38, 7, 1), snow);
    m2.position.y = h * 0.31;
    g.add(m1, m2); g.position.set((rnd() - 0.5) * 2200, h / 2 - 10, (i % 2 ? -1 : 1) * (1100 + rnd() * 500) - 300);
    g.rotation.y = rnd() * 6;
    scene.add(g);
  }
}
// clouds live in the painted sky texture: separate 3D cloud clumps read as balloons/moons in low shots

// ---------- blocky avatar with 2D decal face ----------
const FACES = {
  smile: (g) => { eyes(g, 0); g.beginPath(); g.arc(256, 300, 70, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); },
  shocked: (g) => {
    for (const x of [176, 336]) { g.fillStyle = "#fff"; g.beginPath(); g.ellipse(x, 220, 52, 62, 0, 0, 7); g.fill(); g.lineWidth = 12; g.stroke(); g.fillStyle = "#111"; g.beginPath(); g.arc(x, 226, 18, 0, 7); g.fill(); }
    g.lineWidth = 12; for (const [a, b] of [[120, 130], [392, 130]]) { g.beginPath(); g.moveTo(a, b + 12); g.lineTo(a + (a < 256 ? 100 : -100), b - 10); g.stroke(); }
    g.fillStyle = "#c8262e"; g.beginPath(); g.ellipse(256, 360, 40, 50, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = "#4aa7ff"; g.beginPath(); g.moveTo(420, 90); g.quadraticCurveTo(450, 150, 420, 165); g.quadraticCurveTo(392, 150, 420, 90); g.fill(); // sweat drop
  },
};
function eyes(g, lid) { g.fillStyle = "#111"; for (const x of [186, 326]) { g.beginPath(); g.ellipse(x, 210, 24, 36 - lid, 0, 0, 7); g.fill(); } g.lineWidth = 14; g.lineCap = "round"; g.strokeStyle = "#111"; }
const faceTex = (name, skin) => canvasTex(512, 512, (g) => { g.fillStyle = skin; g.fillRect(0, 0, 512, 512); g.strokeStyle = "#111"; g.lineWidth = 14; g.lineCap = "round"; FACES[name](g); });

function makeAvatar({ shirt, pants = 0x22262e, skin = "#f1c9a0", hair = null, face = "smile" }) {
  const root = new THREE.Group();
  const shirtM = std(shirt), pantsM = std(pants), skinM = std(new THREE.Color(skin));
  const torso = box(2, 2, 1, shirtM, 0.1); torso.position.y = 3;
  const hips = new THREE.Group(); hips.add(torso);
  const limb = (x, y, mat, armMat) => {
    const pivot = new THREE.Group(); pivot.position.set(x, y, 0);
    const m = box(1, 2, 1, mat, 0.1); m.position.y = -1; pivot.add(m);
    if (armMat) { const hand = box(0.98, 0.5, 0.98, armMat, 0.1); hand.position.y = -1.76; pivot.add(hand); }
    hips.add(pivot); return pivot;
  };
  const armL = limb(-1.5, 4, shirtM, skinM), armR = limb(1.5, 4, shirtM, skinM);
  const legL = limb(-0.5, 2, pantsM), legR = limb(0.5, 2, pantsM);
  const head = new THREE.Group(); head.position.y = 4.65;
  const skull = box(1.3, 1.25, 1.25, skinM, 0.22); head.add(skull);
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTex(face, skin), roughness: 0.5, transparent: false });
  const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 1.08), faceMat); facePlane.position.z = 0.63; head.add(facePlane);
  if (hair) { // spiky hair: cap + cones
    const hm = std(hair, { roughness: 0.45 });
    const cap = box(1.4, 0.45, 1.36, hm, 0.15); cap.position.set(0, 0.55, -0.02); head.add(cap);
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.85, 5), hm); s.castShadow = true;
      s.position.set(-0.5 + (i % 3) * 0.5, 0.9, -0.45 + Math.floor(i / 3) * 0.45);
      s.rotation.set(-0.35 + Math.floor(i / 3) * 0.3, 0, (i % 3 - 1) * -0.4);
      head.add(s);
    }
  }
  hips.add(head); root.add(hips);
  root.userData = { armL, armR, legL, legR, head, hips, faceMat, skin };
  return root;
}
function setFace(av, name) { av.userData.faceMat.map = faceTex(name, av.userData.skin); av.userData.faceMat.needsUpdate = true; }

// ---------- vehicles ----------
const wheelGeo = new THREE.CylinderGeometry(1.25, 1.25, 0.9, 18); wheelGeo.rotateZ(Math.PI / 2);
const wheelMat = std(0x1d1f24, { roughness: 0.7 }), hubMat = std(0xd8dde6, { metalness: 0.6, roughness: 0.3 });
const wheels = [];
function addWheels(g, xs, zs) {
  for (const z of zs) for (const x of xs) {
    const w = new THREE.Mesh(wheelGeo, wheelMat); w.castShadow = true; w.position.set(x, 1.25, z);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.95, 8).rotateZ(Math.PI / 2), hubMat); w.add(hub);
    g.add(w); wheels.push(w);
  }
}
const windowTex = (wall, frame, shutter) => canvasTex(256, 256, (g) => {
  g.fillStyle = wall; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "rgba(0,0,0,.08)"; g.lineWidth = 3; for (let y = 8; y < 256; y += 18) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); } // siding
  for (const x of [48, 160]) {
    g.fillStyle = shutter; g.fillRect(x - 22, 70, 14, 100); g.fillRect(x + 56, 70, 14, 100);
    g.fillStyle = frame; g.fillRect(x - 8, 66, 64, 108);
    g.fillStyle = "#5fa8e6"; g.fillRect(x - 2, 72, 52, 96);
    g.fillStyle = frame; g.fillRect(x + 22, 72, 6, 96); g.fillRect(x - 2, 116, 52, 6);
  }
});
function cab(color) {
  const g = new THREE.Group();
  const body = box(7.6, 6, 6, std(color, { roughness: 0.35, metalness: 0.1 }), 0.4); body.position.set(0, 4.2, 0); g.add(body);
  const glass = box(6.4, 2.4, 0.3, std(0x223344, { roughness: 0.1, metalness: 0.4 })); glass.position.set(0, 5.6, -3.05); g.add(glass);
  const grille = box(5, 2, 0.3, std(0xcfd4dc, { metalness: 0.7, roughness: 0.3 })); grille.position.set(0, 2.6, -3.1); g.add(grille);
  for (const x of [-2.9, 2.9]) { const l = box(1, 0.8, 0.2, std(0xffffff, { emissive: 0xfff3c0, emissiveIntensity: 1.5 })); l.position.set(x, 2.5, -3.2); g.add(l); }
  addWheels(g, [-3.6, 3.6], [-1]);
  return g;
}
function houseTruck({ wall, roof, frame = "#ffffff", shutter = "#2fb45a", cabColor }) {
  const g = new THREE.Group();
  const c = cab(cabColor); c.position.z = -18; g.add(c);
  const bed = box(9, 1, 30, std(0x2b2f36)); bed.position.set(0, 2.6, 0); g.add(bed);
  addWheels(g, [-3.8, 3.8], [6, 9, 12]);
  const tex = windowTex(wall, frame, shutter); tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(3, 1);
  const wallM = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
  const house = box(9.2, 11, 28, wallM); house.position.set(0, 8.6, 0); g.add(house);
  const r = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 7.2, 4.2, 4, 1).rotateY(Math.PI / 4), std(roof, { flatShading: true }));
  r.scale.set(0.9, 1, 2.85); r.position.set(0, 16.2, 0); r.castShadow = true; g.add(r);
  const door = box(2.2, 4.2, 0.4, std(0x6b3f22)); door.position.set(-4.7, 5.6, 4); door.rotation.y = Math.PI / 2; g.add(door);
  const porch = box(2, 0.4, 3, std(0x8a5a3b)); porch.position.set(-5.5, 3.3, 4); g.add(porch);
  return g;
}
function schoolBus() {
  const g = new THREE.Group();
  const yellow = std(0xf7c516, { roughness: 0.35, metalness: 0.05 });
  const body = box(8.4, 7, 30, yellow, 0.5); body.position.set(0, 5, 0); g.add(body);
  const nose = box(7.6, 4, 5, yellow, 0.5); nose.position.set(0, 3.5, -17); g.add(nose);
  const winTex = canvasTex(512, 64, (c) => { c.fillStyle = "#f7c516"; c.fillRect(0, 0, 512, 64); c.fillStyle = "#1e2a38"; for (let x = 12; x < 512; x += 56) c.fillRect(x, 8, 44, 48); });
  for (const x of [-4.25, 4.25]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(26, 2.6), new THREE.MeshStandardMaterial({ map: winTex, roughness: 0.3 }));
    strip.position.set(x, 6.6, 1); strip.rotation.y = x > 0 ? Math.PI / 2 : -Math.PI / 2; g.add(strip);
    const stripe = box(0.1, 0.35, 30, std(0x111111)); stripe.position.set(x * 1.01, 4.2, 0); g.add(stripe);
  }
  const glass = box(7, 2.6, 0.3, std(0x223344, { roughness: 0.1, metalness: 0.4 })); glass.position.set(0, 6.4, -15.1); g.add(glass);
  addWheels(g, [-3.7, 3.7], [-13, 10]);
  return g;
}
function hospitalTrailer() {
  const g = houseTruck({ wall: "#f5f7fb", roof: 0xe9edf3, frame: "#d8dde6", shutter: "#d8dde6", cabColor: 0xd23a3a });
  const tex = canvasTex(512, 128, (c) => { c.fillStyle = "#f5f7fb"; c.fillRect(0, 0, 512, 128); c.fillStyle = "#d23a3a"; c.fillRect(0, 18, 512, 12); c.fillRect(238, 50, 36, 70); c.fillRect(221, 67, 70, 36); });
  for (const x of [-4.65, 4.65]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(26, 6.5), new THREE.MeshStandardMaterial({ map: tex })); p.position.set(x, 9, 0); p.rotation.y = x > 0 ? Math.PI / 2 : -Math.PI / 2; g.add(p); }
  return g;
}
function poolTrailer() {
  const g = new THREE.Group();
  const c = cab(0xe94b8a); c.position.z = -18; g.add(c);
  const deck = box(10, 2.2, 30, std(0xc89a62)); deck.position.y = 3.2; g.add(deck);
  addWheels(g, [-4, 4], [6, 9, 12]);
  const water = box(7.6, 0.6, 20, std(0x3fc7f2, { roughness: 0.08, metalness: 0.1, emissive: 0x0b6f9a, emissiveIntensity: 0.25 })); water.position.set(0, 4.1, 1); g.add(water);
  const umb = [0xff5a8a, 0xffd23a, 0x5ad1ff];
  for (let i = 0; i < 3; i++) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 5), std(0xffffff)); pole.position.set(i % 2 ? 4 : -4, 6.5, -8 + i * 8); g.add(pole);
    const top = new THREE.Mesh(new THREE.ConeGeometry(3.2, 1.4, 10), std(umb[i])); top.position.set(pole.position.x, 9.2, pole.position.z); top.castShadow = true; g.add(top);
  }
  return g;
}

// ---------- the convoy (moves along -z) ----------
const convoy = new THREE.Group(); scene.add(convoy);
const place = (obj, x, z) => { obj.position.set(x, 0, z); convoy.add(obj); return obj; };
const heroHouse = place(houseTruck({ wall: "#eaf3ff", roof: 0x2f6f6a, cabColor: 0x2bb4d9 }), -5.4, 0);
place(houseTruck({ wall: "#fff0d6", roof: 0x8a3b2f, shutter: "#3b6fd1", cabColor: 0x9ad23b }), 5.4, -26);
const bus = place(schoolBus(), 5.4, 30);
place(hospitalTrailer(), -5.4, -62);
place(poolTrailer(), -5.4, 58);
place(houseTruck({ wall: "#e9f7ef", roof: 0x3a4b8a, shutter: "#e0485a", cabColor: 0xf08a2b }), 5.4, -70);
place(houseTruck({ wall: "#fdeaf2", roof: 0x6a3b8a, cabColor: 0x2b6cd9 }), -5.4, -104);
place(schoolBus(), 5.4, 76);

// resident waving on the hero house porch, and the hero kid in the doorway (for the final shot)
const resident = makeAvatar({ shirt: 0xf39a2b, pants: 0xe8dcc0, skin: "#e6b48a" });
resident.position.set(-6.2, 3.5, -2.2); resident.rotation.y = -Math.PI / 2; heroHouse.add(resident);
const kid = makeAvatar({ shirt: 0x18a6a0, pants: 0x1c1f26, hair: 0xf26a1b, face: "smile" });
kid.position.set(-6.0, 3.5, 4); kid.rotation.y = -Math.PI / 2; heroHouse.add(kid);

// ---------- the giant snail ----------
function voronoiBump(size = 512, n = 70) {
  const pts = Array.from({ length: n }, () => [rnd() * size, rnd() * size]);
  return canvasTex(size, size, (g) => {
    const img = g.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let d1 = 1e9, d2 = 1e9;
      for (const [px, py] of pts) for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
        const dx = x - px - ox, dy = y - py - oy, d = dx * dx + dy * dy;
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
      const e = Math.min(1, (Math.sqrt(d2) - Math.sqrt(d1)) / 6);
      const v = 255 * (0.25 + 0.75 * e);
      const i = (y * size + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  });
}
function shellGeometry() { // log-spiral tube with growing radius, coiled in the y-z plane
  const segs = 260, rad = 28, turns = 2.6, k = 0.16, R0 = 6;
  const pos = [], col = [], idx = [];
  const cream = new THREE.Color(0xf1d9a4), caramel = new THREE.Color(0xc98a45), dark = new THREE.Color(0x8a5a2b), c = new THREE.Color();
  for (let i = 0; i <= segs; i++) {
    const th = (i / segs) * turns * Math.PI * 2, R = R0 * Math.exp(k * th), rho = R * 0.4; // thinner tube => the spiral groove reads
    const cy = R * Math.sin(th), cz = R * Math.cos(th);
    const N = new THREE.Vector3(0, -Math.sin(th), -Math.cos(th)); // toward the coil centre
    for (let j = 0; j <= rad; j++) {
      const ph = (j / rad) * Math.PI * 2;
      pos.push(Math.sin(ph) * rho * 0.95, cy + N.y * Math.cos(ph) * rho, cz + N.z * Math.cos(ph) * rho);
      const band = 0.5 + 0.5 * Math.sin(th * 22); // fine growth lines across the tube
      c.copy(cream).lerp(caramel, 0.35 + 0.4 * band);
      if (Math.cos(ph) > 0.75) c.lerp(dark, 0.7); // dark seam along the inner coil
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < rad; j++) {
    const a = i * (rad + 1) + j, b = a + rad + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const snail = new THREE.Group(); convoy.add(snail);
const SNAIL_Z = 250;
snail.position.set(0, 0, SNAIL_Z);
const bump = voronoiBump(); bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.repeat.set(5, 3);
const skin = new THREE.MeshPhysicalMaterial({ color: 0x6a7f9c, roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.45, bumpMap: bump, bumpScale: 2.2 });
const snailBody = new THREE.Mesh(new THREE.CapsuleGeometry(15, 95, 12, 32).rotateX(Math.PI / 2), skin);
snailBody.scale.set(1.15, 0.62, 1); snailBody.position.set(0, 9, 10); snailBody.castShadow = snailBody.receiveShadow = true;
snail.add(snailBody);
const headM = new THREE.Mesh(new THREE.SphereGeometry(17, 40, 28), skin);
headM.scale.set(1.0, 1.0, 1.7); headM.rotation.x = -0.3; headM.position.set(0, 16, -58); headM.castShadow = true; snail.add(headM);
const mouth = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 12), std(0x1a1d26, { roughness: 0.4 }));
mouth.scale.set(0.9, 0.3, 0.5); mouth.position.set(0, 8, -84); snail.add(mouth);
const lip = new THREE.Mesh(new THREE.CapsuleGeometry(1.4, 14, 6, 12).rotateX(Math.PI / 2), skin); lip.rotation.y = 0.25; lip.position.set(4, 9.5, -86); snail.add(lip); // the little nose feeler the refs have
const stalks = [];
for (const s of [-1, 1]) {
  const pivot = new THREE.Group(); pivot.position.set(s * 6, 28, -66); pivot.rotation.set(-0.35, 0, s * -0.3);
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 3.2, 34, 16), skin); stalk.position.y = 17; stalk.castShadow = true; pivot.add(stalk);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(4, 24, 16), new THREE.MeshPhysicalMaterial({ color: 0x14161c, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.3 })); eye.position.y = 35; pivot.add(eye);
  const glint = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffe27a })); glint.position.set(0, 36.2, -3.4); pivot.add(glint);
  snail.add(pivot); stalks.push(pivot);
}
const shell = new THREE.Mesh(shellGeometry(), new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, clearcoat: 0.2, clearcoatRoughness: 0.5 }));
shell.position.set(0, 52, 38); shell.rotation.x = -0.15; shell.scale.setScalar(0.58); shell.castShadow = true;
snail.add(shell);
const sprout = new THREE.Group(); sprout.position.set(0, 98, 40);
for (const r of [-0.6, 0.6]) { const leaf = new THREE.Mesh(new THREE.SphereGeometry(3, 12, 8), std(0x4caf3a)); leaf.scale.set(1, 0.35, 0.6); leaf.position.x = r * 3; leaf.rotation.z = r; sprout.add(leaf); }
snail.add(sprout);

// ---------- floating dust / sparkle particles near the camera ----------
const dust = new THREE.Points(
  new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(Array.from({ length: 250 }, () => { const v = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(10 + rnd() * 30); return [v.x, v.y, v.z]; }).flat(), 3)),
  new THREE.PointsMaterial({ color: 0xfff6d0, size: 0.12, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })
);
scene.add(dust);

// ---------- shots (camera coordinates are convoy-local; one eased move per shot) ----------
const ease = (u) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, u)));
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const SNOUT = SNAIL_Z - 86;
const SHOTS = [
  { at: null, name: "AERIAL 3/4 convoy on a diagonal road, horizon + mountains in frame", from: V(95, 62, 150), to: V(82, 55, 115), look: V(0, 0, -70), fov: 52, shadow: 170 },
  { at: 8, name: "LOW 3/4 snail profile: head, shell spiral, stalks against sky", from: V(95, 5, SNOUT - 75), to: V(84, 6, SNOUT - 60), look: V(0, 34, SNOUT + 30), fov: 56, shadow: 140 },
  { at: 15, name: "AERIAL looking back: convoy + snail", from: V(-75, 45, -170), to: V(-66, 40, -140), look: V(0, 12, 110), fov: 50, shadow: 220 },
  { at: 20, name: "ROAD-LEVEL track alongside house truck, wide", from: V(-23, 3, 20), to: V(-20.5, 3.4, 8), look: V(-5, 9, -8), fov: 60, shadow: 60 },
  { at: 24, name: "ROAD-LEVEL low 3/4 school bus, wide", from: V(10.3, 1.6, -4), to: V(10.1, 2, 2), look: V(4, 5.5, 28), fov: 60, shadow: 60 }, // camera on the road shoulder, in the gap between truck and bus
  { at: 29, name: "WORM'S-EYE 3/4 snail face towering", from: V(34, 1.5, SNOUT - 60), to: V(27, 2, SNOUT - 44), look: V(0, 32, SNOUT + 10), fov: 64, shadow: 140 },
  { at: 35, name: "SNAP_ZOOM kid shocked", from: V(-24, 8.4, 6), to: V(-22.5, 8.4, 5.6), look: V(-11.4, 8.4, 4), fov: 40, snap: 28, shadow: 30 },
];
// `at` = index of the narration word the shot cuts in on (story.json words: 8 "Because", 15 "us", 20 "Our", 24 "Our", 29 "And", 35 "dead")
const shotAt = (t) => { let s = 0; for (let i = 0; i < SHOTS.length; i++) if (t >= SHOTS[i].start) s = i; return s; };

// ---------- captions ----------
const out = document.getElementById("out");
const ctx = out.getContext("2d");
const EMPHASIS = new Set(["giant", "snail", "100", "never", "moving", "trucks", "bus", "dead"]);
let WORDS = [];
function drawCaption(t) {
  const now = t - VO_OFFSET;
  let i = -1; for (let k = 0; k < WORDS.length; k++) if (WORDS[k].t <= now) i = k;
  if (i < 0) return;
  const w = WORDS[i], next = WORDS[i + 1];
  if (now > Math.min(next ? next.t : Infinity, w.t + 0.75)) return;
  const age = now - w.t, u = Math.min(1, age / 0.12);
  const back = 1 + 2.70158 * Math.pow(u - 1, 3) + 1.70158 * Math.pow(u - 1, 2); // easeOutBack
  const s = (0.55 + 0.45 * back) * (EMPHASIS.has(w.w.toLowerCase()) ? 1.35 : 1);
  const text = /^\d/.test(w.w) ? w.w : w.w.toLowerCase();
  ctx.save();
  ctx.translate(W / 2, H * 0.72); ctx.scale(s, s);
  ctx.globalAlpha = Math.min(1, age / 0.04);
  ctx.font = '700 112px "Fredoka"'; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  ctx.lineJoin = "round"; ctx.miterLimit = 2;
  ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 5;
  ctx.lineWidth = 22; ctx.strokeStyle = "#000"; ctx.strokeText(text, 0, 0);
  ctx.shadowColor = "transparent"; ctx.fillStyle = "#E8FF3A"; ctx.fillText(text, 0, 0);
  ctx.restore();
}

// ---------- per-frame update ----------
let lastShot = -1;
function update(t) {
  convoy.position.z = -SPEED * t;
  for (const w of wheels) w.rotation.x = -SPEED * t / 1.25;
  // snail crawl: body ripple + stalk sway
  snailBody.scale.z = 1 + 0.03 * Math.sin(t * 3);
  stalks.forEach((p, i) => { p.rotation.x = -0.35 + 0.08 * Math.sin(t * 1.7 + i); p.rotation.z = (i ? -1 : 1) * 0.3 + 0.05 * Math.sin(t * 1.3 + i * 2); });
  headM.position.y = 16 + 0.8 * Math.sin(t * 3);
  // resident waves, kid idles
  const ud = resident.userData; ud.armR.rotation.z = 2.6 + 0.45 * Math.sin(t * 9); ud.armR.rotation.x = 0.2;
  ud.hips.position.y = 0.05 * Math.sin(t * 4);
  const k = kid.userData; k.hips.position.y = 0.04 * Math.sin(t * 3.5);

  const si = shotAt(t), shot = SHOTS[si], start = shot.start;
  if (si !== lastShot) { // expression swaps on the cut
    setFace(kid, si === 6 ? "shocked" : "smile");
    if (si === 6) { k.armL.rotation.z = -0.5; k.armR.rotation.z = 0.5; k.armL.rotation.x = k.armR.rotation.x = -2.2; }
    lastShot = si;
  }
  const u = (t - start) / (shot.end - start);
  const cp = shot.from.clone().lerp(shot.to, ease(u));
  camera.position.copy(cp).add(convoy.position);
  camera.lookAt(shot.look.clone().add(convoy.position));
  camera.fov = shot.snap ? shot.fov + (shot.snap - shot.fov) * Math.min(1, (t - start) / 0.15) : shot.fov;
  camera.updateProjectionMatrix();
  aimSun(shot.look.clone().add(convoy.position), shot.shadow);
  dust.position.copy(camera.position); dust.rotation.y = t * 0.05;
}

window.renderFrame = (i) => {
  const t = i / FPS;
  update(t);
  composer.render();
  ctx.drawImage(glCanvas, 0, 0, W, H);
  drawCaption(t);
};
window.grabFrame = (i, q = 0.93) => { window.renderFrame(i); return out.toDataURL("image/jpeg", q); };

window.ready = (async () => {
  WORDS = await (await fetch("./audio/words.json")).json();
  if (WORDS.length !== 36) throw new Error(`audio/words.json has ${WORDS.length} words; the shot list expects 36. Re-run TTS for story.json or update the SHOTS "at" indices.`);
  SHOTS.forEach((s, i) => { s.start = s.at == null ? 0 : WORDS[s.at].t + VO_OFFSET; });
  DURATION = WORDS.at(-1).t + VO_OFFSET + TAIL;
  SHOTS.forEach((s, i) => { s.end = SHOTS[i + 1] ? SHOTS[i + 1].start : DURATION; });
  window.FRAMES = Math.round(DURATION * FPS);
  window.META = { fps: FPS, duration: DURATION, voOffset: VO_OFFSET, shots: SHOTS.map(({ name, start, end }) => ({ name, start, end })) };
  await document.fonts.load('700 112px "Fredoka"');
  window.renderFrame(0);
  if (!navigator.webdriver) { // live preview when opened in a normal browser
    const t0 = performance.now();
    const loop = () => { window.renderFrame(Math.floor(((performance.now() - t0) / 1000 % DURATION) * FPS)); requestAnimationFrame(loop); };
    loop();
  }
  const gl = renderer.getContext(), dbg = gl.getExtension("WEBGL_debug_renderer_info");
  return dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : "unknown";
})();
