// ink-head style demo (the kit's 15 s canary story, Look A painterly mine). Pure three.js, deterministic: window.renderFrame(i).
// Adapted for Hermes: words come from window.__WORDS (render.cjs injects audio/words.json over file://), window.__SCALE
// gives the 540x960 preview, and the duration follows the narration. Kit original: ../references/kit-demo/scene.js.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { refTime } from "../../tools/timing.js";

const DOC = window.__SHOTS || {};
const W = 1080, H = 1920, FPS = 30, VO_OFFSET = DOC.voOffset ?? 0.3, SC = window.__SCALE || 1, RW = Math.round(W * SC), RH = Math.round(H * SC);
let DURATION = 15;
const XF = 0.27, WHIP_OUT = 0.1, WHIP_IN = 0.17; // crossfade 8 f, whip-pan 3 f out + 5 f in

// ---------- deterministic RNG / helpers ----------
const rng = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const rnd = rng(4242);
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const clamp01 = (u) => Math.min(1, Math.max(0, u));
const ease = (u) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(u));
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- renderer / post ----------
const glCanvas = document.createElement("canvas");
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(RW, RH, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0c0806);
scene.fog = new THREE.Fog(0x140d08, 3, 20);
const camera = new THREE.PerspectiveCamera(45, W / H, 0.05, 900);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bokeh = new BokehPass(scene, camera, { focus: 2, aperture: 0.004, maxblur: 0.012 });
composer.addPass(bokeh);
composer.addPass(new UnrealBloomPass(new THREE.Vector2(RW, RH), 0.5, 0.6, 1.2));
composer.addPass(new OutputPass());

// ---------- materials ----------
const grad = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat);
grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
const toon = (color, o = {}) => new THREE.MeshToonMaterial({ color, gradientMap: grad, ...o });
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0, ...o });
const INK = 0x141210;
const ink = new THREE.MeshBasicMaterial({ color: INK });
// inverted-hull outline: push vertices out along normals by a fixed world-ish thickness
const outlineMat = (thick) => {
  const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `vec3 transformed = position + normal * ${thick.toFixed(4)};`); };
  m.customProgramCacheKey = () => "outline" + thick; // distinct thickness => distinct program
  return m;
};
const OUT = outlineMat(0.03), OUT_S = outlineMat(0.008);
const outlined = (geo, mat, o = OUT) => {
  const m = new THREE.Mesh(geo, mat); m.castShadow = true;
  const hull = new THREE.Mesh(geo, o); m.add(hull);
  return m;
};

// ---------- faces (equirect canvas on the head sphere; front of head = u 0.25) ----------
const FW = 2048, FH = 1024, K = FW / (2 * Math.PI), FCX = FW / 4, FCY = FH / 2;
const P = (ax, ay) => [FCX + ax * K, FCY - ay * K];
function drawFace(g, kind, skin) {
  g.fillStyle = skin; g.fillRect(0, 0, FW, FH);
  g.fillStyle = g.strokeStyle = "#141210"; g.lineCap = g.lineJoin = "round"; g.lineWidth = 0.05 * K;
  const line = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo : g.moveTo).call(g, ...P(x, y))); g.stroke(); };
  const dot = (x, y, rx, ry) => { g.beginPath(); g.ellipse(...P(x, y), rx * K, ry * K, 0, 0, 7); g.fill(); };
  const E = 0.25, EY = 0.03;
  if (kind === "smile" || kind === "smug") {
    if (kind === "smile") { dot(-E, EY, 0.05, 0.072); dot(E, EY, 0.05, 0.072); line([[-E - 0.09, 0.2], [-E + 0.07, 0.22]]); line([[E - 0.07, 0.22], [E + 0.09, 0.2]]); }
    else { dot(-E, EY - 0.01, 0.055, 0.035); dot(E, EY - 0.01, 0.055, 0.035); line([[-E - 0.1, 0.1], [-E + 0.08, 0.06]]); line([[E - 0.08, 0.06], [E + 0.1, 0.1]]); }
    g.beginPath();
    if (kind === "smile") g.arc(...P(0, -0.1), 0.15 * K, 0.22 * Math.PI, 0.78 * Math.PI);
    else { g.moveTo(...P(-0.17, -0.22)); g.quadraticCurveTo(...P(0.05, -0.27), ...P(0.2, -0.13)); }
    g.stroke();
  } else if (kind === "grin") { // laughing: ^ ^ eyes, big open D mouth with teeth
    line([[-E - 0.09, -0.0], [-E, 0.08], [-E + 0.09, 0.0]]); line([[E - 0.09, 0.0], [E, 0.08], [E + 0.09, 0.0]]);
    g.beginPath(); g.moveTo(...P(-0.26, -0.12)); g.lineTo(...P(0.26, -0.12));
    g.ellipse(...P(0, -0.12), 0.26 * K, 0.24 * K, 0, 0, Math.PI); g.closePath(); g.fill();
    g.fillStyle = "#fff"; g.fillRect(P(-0.2, 0)[0], P(0, -0.135)[1], 0.4 * K, 0.07 * K);
    g.fillStyle = "#d4474a"; g.beginPath(); g.ellipse(...P(0, -0.31), 0.12 * K, 0.05 * K, 0, 0, 7); g.fill();
  } else if (kind === "shock") {
    for (const s of [-1, 1]) {
      g.fillStyle = "#fff"; g.beginPath(); g.ellipse(...P(s * E, EY + 0.02), 0.1 * K, 0.12 * K, 0, 0, 7); g.fill(); g.stroke();
      g.fillStyle = "#141210"; dot(s * E, EY + 0.01, 0.028, 0.032);
      line([[s * (E - 0.1), 0.3], [s * E, 0.34], [s * (E + 0.1), 0.31]]);
    }
    dot(0, -0.27, 0.08, 0.11);
    g.fillStyle = "#6fc3ff"; g.beginPath(); const [sx, sy] = P(0.46, 0.2);
    g.moveTo(sx, sy - 0.1 * K); g.quadraticCurveTo(sx + 0.06 * K, sy, sx, sy + 0.04 * K); g.quadraticCurveTo(sx - 0.06 * K, sy, sx, sy - 0.1 * K); g.fill();
  }
}

// ---------- ink-head figure ----------
function figure({ shirt, hat, face = "smile", skin = "#f6f2ea" }) {
  const root = new THREE.Group(), upper = new THREE.Group();
  upper.position.y = 0.45; root.add(upper);
  const body = outlined(new THREE.CapsuleGeometry(0.27, 0.4, 8, 24), toon(shirt)); body.position.y = 0.45; upper.add(body);
  const fc = document.createElement("canvas"); fc.width = FW; fc.height = FH;
  const tex = new THREE.CanvasTexture(fc); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const head = outlined(new THREE.SphereGeometry(0.36, 64, 40), toon(0xffffff, { map: tex, emissive: 0x2a2a2a, emissiveMap: tex }));
  head.position.y = 1.17; upper.add(head);
  // hard hat: dome + brim + lamp
  const hatG = new THREE.Group(); hatG.position.set(0, 0.1, -0.02); hatG.rotation.x = -0.16; head.add(hatG);
  hatG.add(outlined(new THREE.SphereGeometry(0.37, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), toon(hat)));
  hatG.add(outlined(new THREE.CylinderGeometry(0.45, 0.45, 0.03, 40), toon(hat)));
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.07, 20), ink);
  lamp.rotation.x = Math.PI / 2; lamp.position.set(0, 0.2, 0.33); hatG.add(lamp);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.05, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 0.9, 0.75) }));
  glass.position.set(0, 0.2, 0.368); hatG.add(glass);
  const limb = (len, r = 0.022) => { const p = new THREE.Group(), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), ink); m.position.y = -len / 2; p.add(m); return p; };
  const arm = (s) => {
    const p = limb(0.55); p.position.set(s * 0.27, 0.78, 0); upper.add(p);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), ink); hand.position.y = -0.55; p.add(hand);
    return p;
  };
  const leg = (s) => {
    const p = limb(0.42, 0.026); p.position.set(s * 0.1, 0.45, 0); root.add(p);
    const shoe = outlined(new THREE.SphereGeometry(0.08, 16, 10), toon(0x3a2a20), OUT_S);
    shoe.scale.set(1, 0.6, 1.5); shoe.position.set(0, -0.42, 0.04); p.add(shoe);
    return p;
  };
  root.userData = { upper, head, armR: arm(-1), armL: arm(1), legR: leg(-1), legL: leg(1), g: fc.getContext("2d"), tex, skin, face: null, hatG };
  setFace(root, face);
  return root;
}
function setFace(f, kind) {
  const u = f.userData; if (u.face === kind) return;
  drawFace(u.g, kind, u.skin); u.tex.needsUpdate = true; u.face = kind;
}
function pose(f, { walk = 0, amp = 0, lean = 0, bob = 0, armR, armL } = {}) {
  const u = f.userData, s = Math.sin(walk);
  u.legL.rotation.x = amp * s; u.legR.rotation.x = -amp * s;
  u.upper.rotation.x = lean; u.upper.position.y = 0.45 + bob;
  const set = (a, v, side) => { a.rotation.set(v ? v[0] : side * 0, 0, v ? v[1] : side * 0.12); };
  set(u.armR, armR ?? [amp * s * 0.8, -0.12], -1); set(u.armL, armL ?? [-amp * s * 0.8, 0.12], 1);
}

// ---------- mine tunnel (Look A: painterly PBR set, no outlines) ----------
const TUN_R = 2.6, TUN_Y = 1.2, TUN_LEN = 48;
{
  const g = new THREE.CylinderGeometry(TUN_R, TUN_R, TUN_LEN, 72, 160, true);
  g.rotateX(Math.PI / 2); g.translate(0, TUN_Y, -TUN_LEN / 2);
  const p = g.attributes.position, col = [];
  const rock = new THREE.Color(0x6e5646), dark = new THREE.Color(0x2b221c), coal = new THREE.Color(0x151210), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i) - TUN_Y, z = p.getZ(i), a = Math.atan2(y, x);
    const n = 0.22 * Math.sin(z * 0.9 + a * 3) * Math.sin(z * 0.37 + a * 5 + 1) + 0.14 * (hash(Math.round(x * 50), Math.round(y * 50), Math.round(z * 50)) - 0.5);
    const r = TUN_R + n;
    p.setXYZ(i, Math.cos(a) * r, Math.sin(a) * r + TUN_Y, z);
    const band = Math.sin(a * 2.0 + z * 0.15) > 0.82 ? 1 : 0;
    c.copy(rock).lerp(dark, clamp01(0.5 - n * 2.5)).lerp(coal, band * 0.85);
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const tunnel = new THREE.Mesh(g, std(0xffffff, { vertexColors: true, flatShading: true, roughness: 0.95, side: THREE.DoubleSide }));
  tunnel.receiveShadow = tunnel.castShadow = true; scene.add(tunnel);
  const cap = new THREE.Mesh(new THREE.CircleGeometry(TUN_R + 0.4, 32), std(0x1a1410)); cap.position.set(0, TUN_Y, -TUN_LEN); scene.add(cap);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(5, TUN_LEN), std(0x4a3a2c, { roughness: 1 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -TUN_LEN / 2); floor.receiveShadow = true; scene.add(floor);
  // rails + sleepers
  const steel = std(0x8a8f96, { metalness: 0.8, roughness: 0.35 }), wood = std(0x6b4a2e, { roughness: 0.85 });
  for (const x of [-0.45, 0.45]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, TUN_LEN), steel); r.position.set(x, 0.1, -TUN_LEN / 2); r.receiveShadow = true; scene.add(r); }
  const sl = new THREE.InstancedMesh(new THREE.BoxGeometry(1.3, 0.07, 0.2), wood, 80), m = new THREE.Matrix4();
  for (let i = 0; i < 80; i++) sl.setMatrixAt(i, m.makeTranslation(0, 0.035, -0.3 - i * 0.6));
  sl.receiveShadow = true; scene.add(sl);
  // pebbles
  const pb = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.06, 0), std(0x5d4b3d, { flatShading: true }), 400);
  for (let i = 0; i < 400; i++) { const s = 0.5 + rnd() * 1.4; pb.setMatrixAt(i, m.compose(V((rnd() - 0.5) * 4.2, 0.02, -rnd() * 46), new THREE.Quaternion().random(), V(s, s * 0.6, s))); }
  scene.add(pb);
  // timber frames every 4 m
  const beam = (w, h, d, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; scene.add(b); };
  for (let z = -0.3; z > -46; z -= 4) { beam(0.24, 2.8, 0.24, -1.75, 1.4, z); beam(0.24, 2.8, 0.24, 1.75, 1.4, z); beam(3.9, 0.26, 0.28, 0, 2.86, z); }
  // minecart with coal
  const cart = new THREE.Group(); cart.position.set(0, 0.12, -13.7); scene.add(cart);
  const rust = std(0x7a3f24, { metalness: 0.5, roughness: 0.6 });
  const tub = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.6, 1.3), rust); tub.position.y = 0.45; tub.castShadow = true; cart.add(tub);
  for (const [x, z] of [[-0.45, 0.4], [0.45, 0.4], [-0.45, -0.4], [0.45, -0.4]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.07, 16), std(0x222222, { metalness: 0.7 })); w.rotation.z = Math.PI / 2; w.position.set(x, 0.1, z); cart.add(w); }
  const lumps = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.12, 0), std(0x16130f, { flatShading: true, roughness: 0.4, metalness: 0.3 }), 40);
  for (let i = 0; i < 40; i++) lumps.setMatrixAt(i, m.compose(V((rnd() - 0.5) * 0.85, 0.76 + rnd() * 0.12, (rnd() - 0.5) * 1.1), new THREE.Quaternion().random(), V(1, 1, 1).multiplyScalar(0.7 + rnd() * 0.6)));
  cart.add(lumps);
}
// lanterns (warm practicals)
const lanterns = [];
for (const z of [-10.3, -18.3, -26.3, -34.3]) { // none near the mouth: it blew out the walk-in face
  const x = -0.6;
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.35, 6), ink); chain.position.set(x, 2.55, z); scene.add(chain);
  const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.26, 8, 1, true), std(0x2a2a2a, { metalness: 0.6, wireframe: true })); cage.position.set(x, 2.25, z); scene.add(cage);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.2, 0.8) })); bulb.position.set(x, 2.25, z); scene.add(bulb);
  const L = new THREE.PointLight(0xffa860, 7, 13, 1.6); L.position.set(x, 2.15, z); scene.add(L); lanterns.push(L);
}
scene.add(new THREE.HemisphereLight(0xffc89a, 0x2a1a10, 0.35));
// soft camera-side fill so ink-head characters stay readable in the dark set
const fill = new THREE.DirectionalLight(0xffe6cc, 1.1); scene.add(fill, fill.target);
// entrance + outside world (only seen through the mouth in shot 1)
const outside = new THREE.Group(); scene.add(outside);
{
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 200), std(0x8cbf5f, { roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.01, 100); ground.receiveShadow = true; outside.add(ground);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.82, 1.2), side: THREE.BackSide, fog: false }));
  outside.add(sky);
  for (let i = 0; i < 30; i++) {
    const x = (rnd() - 0.5) * 50, z = 8 + rnd() * 60, s = 1 + rnd() * 1.5;
    const t = outlined(new THREE.ConeGeometry(1.1 * s, 3 * s, 10), toon(0x3f8a4a), outlineMat(0.05)); t.position.set(x, 1.5 * s + 0.6, z); outside.add(t);
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.8, 8), toon(0x6b4a2e)); tr.position.set(x, 0.4, z); outside.add(tr);
  }
  for (const [x, z, r, c] of [[-40, 120, 45, 0x79a868], [35, 140, 55, 0x6c9a60], [0, 190, 70, 0x8fb1a0]]) { const h = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16), toon(c)); h.position.set(x, -r * 0.55, z); outside.add(h); }
}
const sun = new THREE.DirectionalLight(0xfff0d6, 3.2);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
sun.position.set(5, 16, 22); sun.target.position.set(0, 0, -4);
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 60 });
scene.add(sun, sun.target);

// ---------- props ----------
const brass = std(0xc9a040, { metalness: 0.75, roughness: 0.45 });
function makeCage() { // origin at the top hook
  const c = new THREE.Group(), R = 0.18;
  const ring = (y, r = R) => { const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.008, 6, 40), brass); t.rotation.x = Math.PI / 2; t.position.y = y; c.add(t); };
  ring(-0.1); ring(-0.48);
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * Math.PI * 2; const b = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.38, 4), brass); b.position.set(Math.cos(a) * R, -0.29, Math.sin(a) * R); c.add(b); }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), std(0xc9a040, { metalness: 0.9, roughness: 0.3, wireframe: true })); dome.position.y = -0.1; c.add(dome);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.02, R + 0.03, 0.04, 32), std(0xa8823a, { metalness: 0.4, roughness: 0.75 })); base.position.y = -0.5; c.add(base);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.007, 6, 16), brass); hook.position.y = 0.11; c.add(hook);
  const perch = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 6), std(0x6b4a2e)); perch.rotation.z = Math.PI / 2; perch.position.y = -0.33; c.add(perch);
  return c;
}
function makeBird() { // origin at feet
  const b = new THREE.Group(), y = toon(0xffd21f), body = new THREE.Group(); b.add(body);
  const torso = outlined(new THREE.SphereGeometry(0.06, 24, 16), y, OUT_S); torso.scale.set(0.9, 0.85, 1.15); torso.position.y = 0.06; body.add(torso);
  const head = new THREE.Group(); head.position.set(0, 0.12, 0.035); body.add(head);
  head.add(outlined(new THREE.SphereGeometry(0.042, 20, 14), y, OUT_S));
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.035, 10), toon(0xff8a1e)); beak.rotation.x = Math.PI / 2; beak.position.set(0, -0.005, 0.05); head.add(beak);
  const eyes = [], xs = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), ink); e.position.set(s * 0.024, 0.01, 0.034); head.add(e); eyes.push(e);
    const xg = new THREE.Group(); xg.position.copy(e.position);
    for (const r of [0.8, -0.8]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.005, 0.005), ink); bar.rotation.z = r; xg.add(bar); }
    xg.visible = false; head.add(xg); xs.push(xg);
  }
  for (const s of [-1, 1]) { const w = outlined(new THREE.SphereGeometry(0.035, 12, 8), toon(0xf0b400), OUT_S); w.scale.set(0.35, 0.8, 1.3); w.position.set(s * 0.05, 0.065, -0.01); body.add(w); }
  const tail = outlined(new THREE.ConeGeometry(0.025, 0.07, 8), toon(0xf0b400), OUT_S); tail.rotation.x = -2.2; tail.position.set(0, 0.05, -0.08); body.add(tail);
  b.userData = { body, head, eyes, xs };
  return b;
}
function makePick() { // origin at the grip, handle along +y
  const p = new THREE.Group();
  const h = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.85, 8), std(0x8a5a32)); h.position.y = 0.22; p.add(h);
  const steel = std(0x7d848c, { metalness: 0.85, roughness: 0.35 });
  for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.3, 8), steel); c.rotation.z = s * -Math.PI / 2 * 0.86; c.position.set(s * 0.15, 0.62, 0); p.add(c); }
  p.traverse((o) => (o.castShadow = true));
  return p;
}

const hero = figure({ shirt: 0x3b6fb6, hat: 0xf2c230 });
const minerB = figure({ shirt: 0x2a9d8f, hat: 0xc8432b, face: "grin" });
const minerC = figure({ shirt: 0xb5651d, hat: 0xe8e4da, face: "grin" });
scene.add(hero, minerB, minerC);
minerB.position.set(-0.6, 0, -12.1); minerB.rotation.y = 0.45;
minerC.position.set(0.55, 0, -11.9); minerC.rotation.y = -0.35;
const headlamp = new THREE.SpotLight(0xfff1d0, 9, 12, 0.45, 0.6, 1.5);
headlamp.position.set(0, 0.2, 0.36); headlamp.target.position.set(0, -0.6, 3); headlamp.castShadow = true; headlamp.shadow.mapSize.set(1024, 1024);
hero.userData.hatG.add(headlamp, headlamp.target);

const cage = makeCage(), bird = makeBird(), pick = makePick();
bird.position.y = -0.33 + 0.008; cage.add(bird); scene.add(cage, pick);
const HOOK = V(0.5, 2.03, -22);
const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 2.73 - HOOK.y, 6), brass);
chain.position.set(HOOK.x, (2.73 + HOOK.y) / 2, HOOK.z); scene.add(chain);

// music notes (canvas sprites)
const noteTex = (() => {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
  g.font = "bold 100px 'Segoe UI Symbol', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.lineWidth = 10; g.strokeStyle = "#141210"; g.strokeText("♪", 64, 70); g.fillStyle = "#fff6c8"; g.fillText("♪", 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const notes = [0, 1, 2].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: noteTex, transparent: true, depthWrite: false, fog: false })); scene.add(s); return s; });

// gas (soft green sprites)
const puffTex = (() => {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
})();
const gasR = rng(99);
const gas = Array.from({ length: 110 }, () => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: 0x9be36a, transparent: true, opacity: 0.13, depthWrite: false }));
  s.userData = { d: gasR() * 9, x: (gasR() - 0.5) * 3.8, y: gasR(), sz: 0.6 + gasR() * 1.6, ph: gasR() * 6.28 };
  scene.add(s); return s;
});

// ---------- shots: look and camera here; when each cuts in (and the story marks T) come from shots.json, as
// script-line references ({"line": "l4", "word": 0}) resolved after alignment (../../tools/timing.js) ----------
const SHOTS = [
  { id: "entrance", in: "cut", name: "ENTRANCE backlit walk-in, slow push", fog: [0x9aa58c, 18, 160], sun: true,
    cam: (u) => ({ pos: V(0.55, 1.45, -7.4 + 0.5 * u), look: V(-0.1, 1.25, -1.5), fov: 46 - 6 * u }) },
  { id: "laugh", in: "fade", name: "TWO-SHOT miners laughing, truck left", fog: [0x140d08, 4, 22],
    cam: (u) => ({ pos: V(1.25 - 0.7 * u, 1.5, -9.0 + 0.15 * u), look: V(-0.05, 1.3, -12), fov: 40 }) },
  { id: "canary", in: "whip", name: "MACRO canary in cage, push-in (DOF)", fog: [0x140d08, 3, 20], dof: { aperture: 0.006, maxblur: 0.014 },
    cam: (u) => ({ pos: V(0.72 - 0.08 * u, 1.67, -20.85 - 0.3 * u), look: V(HOOK.x, 1.63, HOOK.z), fov: 34, focus: V(HOOK.x, 1.62, HOOK.z) }) },
  { id: "shock", in: "flash", name: "MCU hero shock -> runs at camera (zoom punch, shake)", fog: [0x140d08, 3, 20], dof: { aperture: 0.003, maxblur: 0.01 },
    cam: (u, lt) => ({ pos: V(0.15, 1.35, -19.4), look: V(-0.45, 1.25, -23.2), fov: 42 + 6 * Math.exp(-lt * 18), shake: 1, focus: hero.position.clone().setY(1.6) }) },
  { id: "gas", in: "fade", name: "LOW crane-up: gas creeps to the cage", fog: [0x18140c, 4, 24],
    cam: (u) => ({ pos: V(1.0 - 0.3 * u, 0.25 + 1.1 * ease(u), -16.8 + 0.4 * u), look: V(0.2, 0.9 + 0.6 * ease(u), -23), fov: 48 }) },
];
const shotAt = (t) => { let s = 0; for (let i = 0; i < SHOTS.length; i++) if (t >= SHOTS[i].start) s = i; return s; };
let WORDS = [], CHUNKS = [], T = {};

// ---------- per-shot world state ----------
const hp = new THREE.Vector3(), hq = new THREE.Quaternion();
const atHand = (obj, hand, localQ) => {
  hand.updateWorldMatrix(true, false);
  obj.position.setFromMatrixPosition(hand.matrixWorld);
  obj.quaternion.setFromRotationMatrix(hand.matrixWorld); if (localQ) obj.quaternion.multiply(localQ);
};
const Q = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
const PICK_UP = Q(0.3, 0, -0.1), PICK_SWING = Q(Math.PI / 2 + 0.5, 0, 0);
const handOf = (f, side) => f.userData[side].children[1];

function applyState(t, si, whipYaw = 0) {
  const s = SHOTS[si], lt = t - s.start, u = (t - s.start) / (s.end - s.start);
  scene.fog.color.setHex(s.fog[0]); scene.fog.near = s.fog[1]; scene.fog.far = s.fog[2];
  scene.background.setHex(s.fog[0]);
  sun.visible = !!s.sun; outside.visible = si === 0;
  // laughing miners (only framed in shot 2)
  for (const [f, k] of [[minerB, 0], [minerC, 1]]) {
    const ph = t * 13 + k * 1.7;
    const point = k === 1 && t >= T.bring;
    pose(f, { lean: -0.16 + 0.04 * Math.sin(ph), bob: 0.03 * Math.abs(Math.sin(ph)),
      armR: point ? [-1.45, -0.1] : [-0.7, 0.55], armL: [-0.7, -0.55] });
    f.userData.head.rotation.x = -0.18 + 0.06 * Math.sin(ph);
    setFace(f, point ? "smug" : "grin");
  }
  // hero
  hero.visible = si !== 1 && si !== 4;
  const hu = hero.userData; hu.head.rotation.set(0, 0, 0);
  if (si === 0) {
    hero.position.set(-0.15, 0, 0.6 - 1.15 * t); hero.rotation.y = Math.PI;
    const ph = t * 7.2; setFace(hero, "smile");
    pose(hero, { walk: ph, amp: 0.45, bob: 0.03 * Math.abs(Math.sin(ph)), armL: [-0.35, 0.1], armR: [0.25 * Math.sin(ph), -0.12] });
    hu.head.rotation.y = 0.15 * Math.sin(t * 1.3);
  } else if (si === 2) {
    hero.position.set(-1.05, 0, -24.4); hero.rotation.y = -Math.PI / 2 + 0.2;
    const sw = (lt * 0.9) % 1, strike = sw < 0.7 ? ease(sw / 0.7) : 1 - ease((sw - 0.7) / 0.3);
    setFace(hero, "smile");
    pose(hero, { armR: [-2.7 + 2.0 * strike, -0.1], armL: [-2.7 + 2.0 * strike, 0.1], lean: 0.15 * strike });
  } else if (si === 3) {
    hero.position.set(-0.45, 0, -23.2); hero.rotation.y = 0.1; setFace(hero, "shock");
    if (t < T.drop) pose(hero, { bob: 0.008 * Math.sin(t * 60) });
    else if (t < T.ran) pose(hero, { armR: [0, -2.5 - 0.3 * Math.sin(t * 22)], armL: [0, 2.5 + 0.3 * Math.sin(t * 22 + 1)], bob: 0.03 * Math.abs(Math.sin(t * 20)) });
    else {
      const rt = t - T.ran; hero.position.z += 4.6 * rt; hero.position.x -= 0.25 * rt;
      pose(hero, { walk: rt * 17, amp: 0.9, lean: 0.28, bob: 0.06 * Math.abs(Math.sin(rt * 17)), armR: [0, -2.6 - 0.5 * Math.sin(rt * 25)], armL: [0, 2.6 + 0.5 * Math.sin(rt * 25 + 1.5)] });
    }
  }
  hero.updateMatrixWorld(true);
  // cage: in hero's left hand on the walk-in, otherwise on its hook
  chain.visible = si !== 0;
  if (si === 0) { atHand(cage, handOf(hero, "armL")); cage.quaternion.identity(); cage.rotation.z = 0.06 * Math.sin(t * 3.6); }
  else { cage.position.copy(HOOK); cage.quaternion.identity(); cage.rotation.z = 0.015 * Math.sin(t * 1.1); }
  // pickaxe
  pick.visible = si !== 1;
  if (si === 0) atHand(pick, handOf(hero, "armR"), PICK_UP);
  else if (si === 2) atHand(pick, handOf(hero, "armR"), PICK_SWING);
  else { // shot 3/4: hangs by his side, then falls and stays on the floor
    const p0 = V(-0.45 - 0.33, 0.62, -23.2 + 0.05);
    const ft = Math.max(0, t - T.drop), fall = clamp01(ft / 0.38);
    pick.position.set(p0.x - 0.15 * fall, Math.max(0.06, p0.y - 4.3 * ft * ft), p0.z + 0.1 * fall);
    pick.rotation.set(0, 0.3, Math.PI * 0.5 * ease(fall) + (t < T.drop ? 0.05 : 0));
  }
  // bird: sings until "silent", then tips over and drops to the cage floor
  const bu = bird.userData, singing = t < T.silent;
  bu.xs.forEach((x) => (x.visible = !singing)); bu.eyes.forEach((e) => (e.visible = singing));
  if (singing) {
    bu.head.rotation.x = -0.35 + 0.3 * Math.sin(t * 14); bu.body.position.y = 0.008 * Math.abs(Math.sin(t * 14));
    bird.rotation.set(0, 0.5, 0); bird.position.y = -0.325;
  } else {
    const k = t - T.silent, tip = ease(k / 0.5), drop = clamp01((k - 0.45) / 0.25);
    bu.head.rotation.x = 0.2; bu.body.position.y = 0;
    bird.rotation.set(0, 0.5, 1.45 * tip); bird.position.y = -0.325 - 0.15 * drop * drop;
  }
  cage.updateMatrixWorld(true);
  bird.getWorldPosition(hp);
  notes.forEach((n, i) => {
    const c = ((t * 0.9 + i / 3) % 1);
    n.visible = singing && si !== 4;
    n.position.set(hp.x - 0.06 - 0.12 * c + 0.03 * Math.sin(t * 6 + i), hp.y + 0.12 + 0.22 * c, hp.z + 0.05);
    n.scale.setScalar(0.06 * (0.6 + c)); n.material.opacity = Math.sin(Math.PI * c);
  });
  // gas creeps from deep in the tunnel toward the cage (shot 5 only)
  const front = -33 + 3.6 * Math.max(0, t - SHOTS[4].start);
  gas.forEach((g) => {
    const d = g.userData, z = front - d.d;
    g.visible = si === 4 && z > -45;
    const rise = clamp01((z + 30) / 8);
    g.position.set(d.x + 0.2 * Math.sin(t * 0.8 + d.ph), 0.25 + d.y * (0.4 + 1.6 * rise) + 0.1 * Math.sin(t * 1.3 + d.ph), z);
    g.scale.setScalar(d.sz * (0.8 + 0.5 * rise));
  });
  // lantern flicker
  lanterns.forEach((L, i) => (L.intensity = 7 * (0.92 + 0.08 * Math.sin(t * 9 + i * 2) * Math.sin(t * 13.7 + i))));
  // camera
  const c = s.cam(clamp01(u), lt);
  camera.position.copy(c.pos);
  if (c.shake) camera.position.add(V(0.012 * Math.sin(t * 57) + 0.008 * Math.sin(t * 83), 0.01 * Math.sin(t * 71 + 1), 0));
  const look = c.look.clone().sub(c.pos).applyAxisAngle(V(0, 1, 0), whipYaw).add(c.pos);
  camera.lookAt(look); camera.fov = c.fov;
  fill.position.copy(camera.position).add(V(-1.5, 2, 0)); fill.target.position.copy(look); camera.updateProjectionMatrix();
  bokeh.enabled = !!s.dof;
  if (s.dof) {
    bokeh.uniforms.focus.value = camera.position.distanceTo(c.focus || look);
    bokeh.uniforms.aperture.value = s.dof.aperture; bokeh.uniforms.maxblur.value = s.dof.maxblur;
  }
}

// ---------- 2D overlays ----------
const out = document.getElementById("out"), ctx = out.getContext("2d");
out.width = RW; out.height = RH; // 2D overlays draw in 1080x1920 space (setTransform below)
function drawShot(t, si, { alpha = 1, whipYaw = 0, smear = 0 } = {}) {
  applyState(t, si, whipYaw);
  composer.render();
  ctx.save(); ctx.globalAlpha = alpha;
  if (smear > 0) { // directional motion blur: running average of shifted copies
    const N = 10, span = 320 * smear;
    for (let k = 0; k < N; k++) { ctx.globalAlpha = alpha / (k + 1); ctx.drawImage(glCanvas, (k / (N - 1) - 0.5) * span, 0, W, H); }
  } else ctx.drawImage(glCanvas, 0, 0, W, H);
  ctx.restore();
}
function speedLines(i, k) {
  const r = rng(1000 + i);
  ctx.save(); ctx.translate(W / 2, H * 0.42); ctx.fillStyle = `rgba(255,255,255,${0.55 * k})`;
  for (let n = 0; n < 46; n++) {
    const a = r() * Math.PI * 2, r1 = 380 + r() * 260, r2 = 1500, w = 0.004 + r() * 0.01;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.lineTo(Math.cos(a - w) * r2, Math.sin(a - w) * r2); ctx.lineTo(Math.cos(a + w) * r2, Math.sin(a + w) * r2); ctx.fill();
  }
  ctx.restore();
}
function vignette() {
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.62);
  g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.38)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
// captions: 1–3 word cards, instant swap, white + black stroke, centred at 70 % height
const SHORT = new Set(["a", "an", "the", "to", "into", "of", "in", "on", "and", "your", "so", "them", "one"]);
function chunk(words) {
  const res = []; let cur = [];
  const flush = () => { if (cur.length) res.push({ text: cur.map((w) => w.w).join(" "), t: cur[0].t }); cur = []; };
  for (const w of words) {
    const allShort = cur.every((c) => SHORT.has(c.w.toLowerCase()));
    if (cur.length && (cur.length >= (allShort ? 3 : 2) || (SHORT.has(w.w.toLowerCase()) && !allShort))) flush();
    cur.push(w); if (/[.,?!]$/.test(w.w)) flush();
  }
  flush(); return res;
}
function drawCaption(t) {
  const now = t - VO_OFFSET; let c = null;
  for (const k of CHUNKS) if (k.t <= now) c = k;
  if (!c) return;
  ctx.save(); ctx.font = '800 92px "Montserrat"'; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = 10; ctx.shadowOffsetY = 5;
  ctx.lineWidth = 15; ctx.strokeStyle = "#000"; ctx.strokeText(c.text, W / 2, H * 0.7);
  ctx.shadowColor = "transparent"; ctx.fillStyle = "#fff"; ctx.fillText(c.text, W / 2, H * 0.7);
  ctx.restore();
}

window.renderFrame = (i) => {
  const t = i / FPS, si = shotAt(t), s = SHOTS[si], lt = t - s.start, next = SHOTS[si + 1];
  ctx.setTransform(SC, 0, 0, SC, 0, 0); ctx.clearRect(0, 0, W, H);
  if (s.in === "fade" && lt < XF) { drawShot(t, si - 1); drawShot(t, si, { alpha: ease(lt / XF) }); }
  else if (s.in === "whip" && lt < WHIP_IN) { const k = 1 - lt / WHIP_IN; drawShot(t, si, { whipYaw: 0.7 * k * k, smear: k }); }
  else if (next && next.in === "whip" && next.start - t < WHIP_OUT) { const k = 1 - (next.start - t) / WHIP_OUT; drawShot(t, si, { whipYaw: -0.7 * k * k, smear: k }); }
  else drawShot(t, si);
  if (si === 3 && t >= T.ran) speedLines(i, clamp01((t - T.ran) / 0.1));
  vignette();
  if (s.in === "flash" && lt < 3 / FPS) { ctx.fillStyle = `rgba(255,255,255,${0.85 - lt * FPS * 0.3})`; ctx.fillRect(0, 0, W, H); }
  drawCaption(t);
};
window.grabFrame = (i, q = 0.93) => { window.renderFrame(i); return out.toDataURL("image/jpeg", q); };

window.ready = (async () => {
  WORDS = window.__WORDS || await (await fetch("./audio/words.json")).json();
  const at = (ref, what) => { try { return refTime(WORDS, ref, VO_OFFSET); } catch (e) { throw new Error(`${what}: ${e.message}`); } };
  const cuts = Object.fromEntries((DOC.shots || []).map((s) => [s.id, s.cut]));
  for (const s of SHOTS) if (!(s.id in cuts)) throw new Error(`shots.json has no shot "${s.id}"`);
  DURATION = Math.max(15, WORDS.at(-1).t + VO_OFFSET + 1.4); // the last line plays out, then a beat of hold
  SHOTS.forEach((s) => (s.start = at(cuts[s.id], `shot "${s.id}"`)));
  SHOTS.forEach((s, i) => (s.end = SHOTS[i + 1] ? SHOTS[i + 1].start : DURATION));
  T = Object.fromEntries(Object.entries(DOC.marks || {}).map(([k, ref]) => [k, at(ref, `mark "${k}"`)]));
  for (const k of ["bring", "silent", "drop", "ran"]) if (!(k in T)) throw new Error(`shots.json marks need "${k}"`);
  CHUNKS = chunk(WORDS);
  window.FRAMES = Math.round(DURATION * FPS);
  window.META = { fps: FPS, duration: DURATION, T, chunks: CHUNKS.map((c) => c.text), shots: SHOTS.map(({ id, name, start, end }) => ({ id, name, start, end })) };
  await document.fonts.load('800 92px "Montserrat"');
  window.renderFrame(0);
  if (!navigator.webdriver) {
    const t0 = performance.now();
    const loop = () => { window.renderFrame(Math.floor(((performance.now() - t0) / 1000 % DURATION) * FPS)); requestAnimationFrame(loop); };
    loop();
  }
  const gl = renderer.getContext(), dbg = gl.getExtension("WEBGL_debug_renderer_info");
  return dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : "unknown";
})();
