// "The Eye" — 30 s "In this town…" reel. Pure three.js, deterministic frame stepping (window.grabFrame(i)).
// Built on the snail-town demo's builders (renderer + bloom, sky, patchwork ground, trees, clouds, blocky avatar
// with canvas-decal faces, caption renderer). Shots live in shots.json (one eased camera move per shot), cut on
// narration words from audio/words.json. Every frame is a pure function of its index, so frames can be rendered
// in any order by several processes and shots can be cached (render.cjs).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const W = 1080, H = 1920, FPS = 30, VO_OFFSET = 0.4, TAIL = 1.1;

// ---------- deterministic RNG ----------
let seed = 4242;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = (a) => a[Math.floor(rnd() * a.length)];

// ---------- renderer / post ----------
const glCanvas = document.createElement("canvas");
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.4;
scene.fog = new THREE.Fog(0xcdeaff, 380, 1600);

const camera = new THREE.PerspectiveCamera(55, W / H, 0.3, 3000);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.35, 0.5, 1.15);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------- lights + act grades ----------
const hemi = new THREE.HemisphereLight(0xbfe3ff, 0x5f9f55, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff4e0, 2.3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.radius = 4;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
const GRADES = {
  day:    { top: 0x2e86f0, mid: 0x7fbaf2, bottom: 0xc6ebff, sun: 0xfff4e0, sunI: 2.3, hemiS: 0xbfe3ff, hemiG: 0x5f9f55, hemiI: 0.9, fog: 0xcdeaff, exp: 1.0, dir: [-90, 160, 70] },
  dusk:   { top: 0x6e66c9, mid: 0xb08ad8, bottom: 0xf4a6b8, sun: 0xffc6b8, sunI: 1.6, hemiS: 0xc0b0ff, hemiG: 0x7a6a8a, hemiI: 0.95, fog: 0xe6b4c8, exp: 1.0, dir: [-120, 90, -60] },
  sunset: { top: 0x3a2a6e, mid: 0xe8543a, bottom: 0xf7a64a, sun: 0xff9a4d, sunI: 2.4, hemiS: 0x8a6ad0, hemiG: 0x7a4a3a, hemiI: 0.75, fog: 0xe9875a, exp: 1.05, dir: [-150, 55, -110] },
};
let gradeDir = GRADES.day.dir;
function aimSun(target, extent) {
  sun.target.position.copy(target);
  sun.position.copy(target).add(new THREE.Vector3(...gradeDir));
  const c = sun.shadow.camera;
  c.left = c.bottom = -extent; c.right = c.top = extent; c.near = 1; c.far = 700;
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
const at = (obj, x, y, z, parent = scene) => { obj.position.set(x, y, z); parent.add(obj); return obj; };

// ---------- sky (three-stop gradient) ----------
const skyU = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bottom: { value: new THREE.Color() } };
scene.add(new THREE.Mesh(
  new THREE.SphereGeometry(2500, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(vP.y*2.2, 0., 1.); vec3 c = mix(bottom, mid, smoothstep(0., .35, h)); c = mix(c, top, smoothstep(.3, 1., h)); gl_FragColor = vec4(c, 1.); }",
  })
));
function setGrade(name) {
  const g = GRADES[name] || GRADES.day;
  skyU.top.value.setHex(g.top); skyU.mid.value.setHex(g.mid); skyU.bottom.value.setHex(g.bottom);
  sun.color.setHex(g.sun); sun.intensity = g.sunI;
  hemi.color.setHex(g.hemiS); hemi.groundColor.setHex(g.hemiG); hemi.intensity = g.hemiI;
  scene.fog.color.setHex(g.fog); renderer.toneMappingExposure = g.exp; gradeDir = g.dir;
}

// ---------- ground: patchwork fields around a town square ----------
const TILE = 46, GRID = 40;
const fieldColors = [0x6bd66b, 0x7fe07a, 0x5fcb64, 0xe9e58a, 0xbdb2f0, 0x8fe08a];
const baseShape = new THREE.Shape().moveTo(-3000, -3000).lineTo(3000, -3000).lineTo(3000, 3000).lineTo(-3000, 3000).lineTo(-3000, -3000);
baseShape.holes.push(new THREE.Path().absarc(-18, -127, 9.4, 0, Math.PI * 2, true)); // where the hole opens (shape y = -world z)
const base = new THREE.Mesh(new THREE.ShapeGeometry(baseShape, 48), std(0x4fb556, { roughness: 0.9 }));
base.rotation.x = -Math.PI / 2; base.position.y = -0.05; base.receiveShadow = true;
scene.add(base);
{
  const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(TILE - 1.6, 0.2, TILE - 1.6), std(0xffffff, { roughness: 0.85 }), GRID * GRID);
  tiles.receiveShadow = true;
  const m = new THREE.Matrix4(), col = new THREE.Color();
  let k = 0;
  for (let i = 0; i < GRID; i++) for (let j = 0; j < GRID; j++) {
    const x = (i - GRID / 2) * TILE + TILE / 2, z = (j - GRID / 2) * TILE + TILE / 2;
    const inTown = Math.abs(x) < 120 && Math.abs(z) < 150;
    m.makeScale(1, 1, 1); m.setPosition(x, inTown ? -40 : 0, z); // the town has its own paving
    tiles.setMatrixAt(k, m); tiles.setColorAt(k++, col.setHex(pick(fieldColors)));
  }
  scene.add(tiles);
}
// paving, leaving a gap where the man's house stands (the hole has to show through)
const pavingMat = std(0x9aa2ad, { roughness: 0.85 });
for (const [x0, x1, z0, z1] of [[-120, -31, -150, 150], [-5, 120, -150, 150], [-31, -5, -150, 114], [-31, -5, 140, 150]]) {
  const p = box(x1 - x0, 0.3, z1 - z0, pavingMat); p.castShadow = false; at(p, (x0 + x1) / 2, 0.05, (z0 + z1) / 2);
}
const lot = new THREE.Mesh(new THREE.RingGeometry(9.4, 30, 40), std(0x9aa2ad, { roughness: 0.85 })); lot.rotation.x = -Math.PI / 2; lot.receiveShadow = true; at(lot, -18, 0.18, 127);

// ---------- trees + mountains + clouds ----------
{
  const N = 500;
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.7, 4, 6), std(0x8a5a3b), N);
  const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(3.2, 1), std(0xffffff, { flatShading: true, roughness: 0.7 }), N);
  trunk.castShadow = crown.castShadow = true;
  const greens = [0x5cbf4a, 0x79d35a, 0x4aa84a, 0x8ad96a];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    let x, z; do { x = (rnd() - 0.5) * 1400; z = (rnd() - 0.5) * 1400; } while (Math.abs(x) < 130 && Math.abs(z) < 160);
    const k = 0.9 + rnd() * 0.9;
    trunk.setMatrixAt(i, m.compose(p.set(x, 2 * k, z), q, s.set(k, k, k)));
    crown.setMatrixAt(i, m.compose(p.set(x, 5.6 * k, z), q, s.set(k, k * 0.9, k)));
    crown.setColorAt(i, c.setHex(pick(greens)));
  }
  scene.add(trunk, crown);
  const rock = std(0xb9c3d6, { flatShading: true, roughness: 0.9 }), snow = std(0xffffff, { flatShading: true });
  for (let i = 0; i < 12; i++) {
    const r = 120 + rnd() * 160, h = 140 + rnd() * 200, g = new THREE.Group();
    const m2 = new THREE.Mesh(new THREE.ConeGeometry(r * 0.38, h * 0.38, 7, 1), snow); m2.position.y = h * 0.31;
    g.add(new THREE.Mesh(new THREE.ConeGeometry(r, h, 7, 1), rock), m2);
    const a = rnd() * Math.PI * 2; g.position.set(Math.cos(a) * 1300, h / 2 - 10, Math.sin(a) * 1300 - 300);
    g.rotation.y = rnd() * 6; scene.add(g);
  }
}
const cloudMat = std(0xffffff, { roughness: 1, emissive: 0xffffff, emissiveIntensity: 0.18 });
const stormMat = std(0x5d5f7a, { roughness: 1, emissive: 0x23243a, emissiveIntensity: 0.25 });
function cloud(x, y, z, scale, mat = cloudMat) {
  const g = new THREE.Group(), n = 5 + Math.floor(rnd() * 5);
  for (let j = 0; j < n; j++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(10 + rnd() * 10, 18, 12), mat);
    s.position.set(j * 11 - n * 5.5, rnd() * 6, rnd() * 10); g.add(s);
  }
  g.position.set(x, y, z); g.scale.setScalar(scale); scene.add(g); return g;
}
for (let i = 0; i < 22; i++) cloud((rnd() - 0.5) * 1600, 200 + rnd() * 120, -200 - rnd() * 900, 1 + rnd());

// ---------- the giant eye in the clouds ----------
const EYE_R = 70, EYE_POS = new THREE.Vector3(0, 300, -520);
function eyeTexture() { // equirect map; the iris sits on +z (u = .25, v = .5 in SphereGeometry's UVs)
  const w = 1024, h = 512, col = document.createElement("canvas"), glow = document.createElement("canvas");
  col.width = glow.width = w; col.height = glow.height = h;
  const g = col.getContext("2d"), gg = glow.getContext("2d"), img = g.createImageData(w, h), gim = gg.createImageData(w, h);
  const veins = Array.from({ length: 26 }, () => ({ a: rnd() * Math.PI * 2, f: 3 + rnd() * 6, ph: rnd() * 6 }));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const phi = (x / w) * Math.PI * 2, th = (y / h) * Math.PI;
    const dz = Math.sin(phi) * Math.sin(th), dx = -Math.cos(phi) * Math.sin(th), dy = Math.cos(th);
    const ang = Math.acos(Math.min(1, dz)), around = Math.atan2(dy, dx);
    let r, gr, b, e = 0;
    if (ang < 0.16) { r = 8; gr = 6; b = 10; }                                    // pupil (vertical slit-ish)
    else if (ang < 0.42) {                                                         // iris: amber → orange, radial streaks
      const k = (ang - 0.16) / 0.26, streak = 0.75 + 0.25 * Math.sin(around * 38 + Math.sin(around * 7) * 2);
      r = (255 - 60 * k) * streak; gr = (196 - 120 * k) * streak; b = 40 * streak;
      if (ang > 0.39) { r *= 0.35; gr *= 0.3; b *= 0.3; }                          // dark limbal ring
      e = (1 - k * 0.6) * streak;
    } else {                                                                        // sclera with red veins
      r = 238; gr = 232; b = 222;
      for (const v of veins) {
        const d = Math.abs(Math.sin((around - v.a) * 0.5 * 2 + Math.sin(ang * v.f + v.ph) * 0.15));
        if (d < 0.02 && ang > 0.46) { const s = 1 - d / 0.02; r = r * (1 - s) + 200 * s; gr = gr * (1 - s) + 50 * s; b = b * (1 - s) + 55 * s; }
      }
      const shade = Math.min(1, ang / 2.2); r *= 1 - 0.25 * shade; gr *= 1 - 0.3 * shade; b *= 1 - 0.3 * shade;
    }
    const i = (y * w + x) * 4;
    img.data[i] = r; img.data[i + 1] = gr; img.data[i + 2] = b; img.data[i + 3] = 255;
    gim.data[i] = 255 * e; gim.data[i + 1] = 150 * e; gim.data[i + 2] = 30 * e; gim.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); gg.putImageData(gim, 0, 0);
  const t = new THREE.CanvasTexture(col), te = new THREE.CanvasTexture(glow);
  t.colorSpace = te.colorSpace = THREE.SRGBColorSpace;
  return [t, te];
}
const eye = new THREE.Group(); eye.position.copy(EYE_POS); scene.add(eye);
const eyeBall = new THREE.Group(); eye.add(eyeBall);
{
  const [map, emissiveMap] = eyeTexture();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(EYE_R, 96, 48),
    new THREE.MeshPhysicalMaterial({ map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 1.6, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, fog: false }));
  eyeBall.add(ball);
}
const lidMat = new THREE.MeshStandardMaterial({ color: 0x5a4660, roughness: 0.62, side: THREE.DoubleSide, fog: false, envMapIntensity: 0.3 });
const lidUp = new THREE.Mesh(new THREE.SphereGeometry(EYE_R * 1.06, 72, 24, 0, Math.PI * 2, 0, Math.PI / 2), lidMat);
const lidDn = new THREE.Mesh(new THREE.SphereGeometry(EYE_R * 1.055, 72, 24, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lidMat);
const lidPivot = new THREE.Group(); lidPivot.add(lidUp, lidDn); eyeBall.add(lidPivot); // lids follow the gaze
const lidRim = []; // thick rims on the lid edges
for (const [lid, sgn] of [[lidUp, 1], [lidDn, -1]]) {
  const rim = new THREE.Mesh(new THREE.TorusGeometry(EYE_R * 1.06, 3.2, 10, 96), lidMat); rim.rotation.x = Math.PI / 2; lid.add(rim); lidRim.push(rim);
}
{ // lashes on the upper lid: they make the shut eye read as an eye
  const lashM = std(0x1c1620, { roughness: 0.5 });
  for (let i = 0; i <= 22; i++) {
    const a = -1.25 + (i / 22) * 2.5, R = EYE_R * 1.08;
    const lash = new THREE.Mesh(new THREE.ConeGeometry(1.6, 13 + 6 * Math.cos(a), 6), lashM);
    const dir = new THREE.Vector3(Math.sin(a), -0.55, Math.cos(a)).normalize();
    lash.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    lash.position.set(Math.sin(a) * R, 0, Math.cos(a) * R).addScaledVector(dir, 6);
    lidUp.add(lash);
  }
}
function setLids(close) { // 0 open (menacing: upper lid over the iris top), 1 shut
  lidUp.rotation.x = THREE.MathUtils.lerp(-0.36, 0.02, close);
  lidDn.rotation.x = THREE.MathUtils.lerp(0.62, -0.02, close);
}
// storm ring around the eye
for (let i = 0; i < 16; i++) {
  const a = (i / 16) * Math.PI * 2, r = EYE_R * (1.7 + rnd() * 0.5);
  cloud(EYE_POS.x + Math.cos(a) * r * 1.4, EYE_POS.y + Math.sin(a) * r * 0.75, EYE_POS.z - 30 + rnd() * 20, 1.4 + rnd() * 0.8, stormMat);
}
const eyeLight = new THREE.PointLight(0xffa040, 0, 2000, 0); eyeLight.position.copy(EYE_POS).add(new THREE.Vector3(0, -40, 110)); scene.add(eyeLight);

// ---------- town: stilt houses (no wall windows: the windows face the ground), roofed streets ----------
const sidingTex = (wall) => canvasTex(256, 256, (g) => {
  g.fillStyle = wall; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "rgba(0,0,0,.09)"; g.lineWidth = 3; for (let y = 8; y < 256; y += 18) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
});
const underTex = canvasTex(256, 256, (g) => { // windows on the underside, lit warm
  g.fillStyle = "#6b5a4a"; g.fillRect(0, 0, 256, 256);
  for (const [x, y] of [[40, 40], [148, 40], [40, 148], [148, 148]]) {
    g.fillStyle = "#f4f4f4"; g.fillRect(x - 6, y - 6, 80, 80);
    g.fillStyle = "#ffd98a"; g.fillRect(x, y, 68, 68);
    g.fillStyle = "#f4f4f4"; g.fillRect(x + 31, y, 6, 68); g.fillRect(x, y + 31, 68, 6);
  }
});
const walls = ["#eaf3ff", "#fff0d6", "#e9f7ef", "#fdeaf2", "#f3e6ff", "#fff7c8"].map(sidingTex);
const roofs = [0x2f6f6a, 0x8a3b2f, 0x3a4b8a, 0x6a3b8a, 0xd0633a, 0x2b8a4a];
const stiltMat = std(0x8a5a3b), doorMat = std(0x6b3f22);
function stiltHouse(w, d, h, k) {
  const g = new THREE.Group(), lift = 5;
  for (const [x, z] of [[-w / 2 + 1, -d / 2 + 1], [w / 2 - 1, -d / 2 + 1], [-w / 2 + 1, d / 2 - 1], [w / 2 - 1, d / 2 - 1]]) at(box(1.2, lift, 1.2, stiltMat), x, lift / 2, z, g);
  const wallM = new THREE.MeshStandardMaterial({ map: walls[k % walls.length], roughness: 0.6 });
  const underM = new THREE.MeshStandardMaterial({ map: underTex, roughness: 0.5, emissive: 0xffb060, emissiveIntensity: 0.25, emissiveMap: underTex });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [wallM, wallM, wallM, underM, wallM, wallM]);
  body.castShadow = body.receiveShadow = true; at(body, 0, lift + h / 2, 0, g);
  const r = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 1, 1, 4, 1).rotateY(Math.PI / 4), std(roofs[k % roofs.length], { flatShading: true }));
  r.scale.set(w * 0.78, h * 0.45, d * 0.78); r.castShadow = true; at(r, 0, lift + h + h * 0.22, 0, g);
  at(box(2.4, 4.4, 0.4, doorMat), 0, lift + 2.2, d / 2 + 0.2, g);
  const stair = box(2.6, 0.5, 5, std(0x8a5a3b)); stair.rotation.x = 0.75; at(stair, 0, 2.4, d / 2 + 2.4, g);
  return g;
}
// streets run along z at x = -60, 0, 60 and along x at z = -75, 0, 75 (12 wide). Houses fill the blocks.
const houses = [];
let hk = 0;
for (const bx of [-90, -30, 30, 90]) for (const bz of [-112, -37, 37, 112]) for (const [ox, oz] of [[-12, -15], [12, -15], [-12, 15], [12, 15]]) {
  const x = bx + ox, z = bz + oz;
  const hh = stiltHouse(16 + rnd() * 3, 16 + rnd() * 3, 9 + rnd() * 3, hk++);
  hh.position.set(x, 0, z); hh.rotation.y = ox < 0 ? Math.PI / 2 : -Math.PI / 2; // doors face the nearer street
  scene.add(hh); houses.push(hh);
}
// the man's house (left of main street, near the plaza) and the hole that replaces it
const MAN_HOUSE = houses.reduce((a, h) => (h.position.distanceTo(new THREE.Vector3(-18, 0, 127)) < a.position.distanceTo(new THREE.Vector3(-18, 0, 127)) ? h : a));
const hole = new THREE.Group(); hole.position.copy(MAN_HOUSE.position); scene.add(hole);
{
  const pit = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 7, 14, 28, 1, true), std(0x2a1d16, { side: THREE.BackSide, roughness: 1 }));
  pit.position.y = -7; hole.add(pit);
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(7, 28), new THREE.MeshBasicMaterial({ color: 0x050403 })); bottom.rotation.x = -Math.PI / 2; bottom.position.y = -13.5; hole.add(bottom);
  const lip = new THREE.Mesh(new THREE.RingGeometry(9.4, 13, 28), std(0x6b4a33, { roughness: 1 })); lip.rotation.x = -Math.PI / 2; lip.position.y = 0.4; lip.receiveShadow = true; hole.add(lip);
  for (let i = 0; i < 18; i++) { const a = rnd() * 6.28, r = 10 + rnd() * 5; const c = box(1 + rnd() * 1.6, 0.8 + rnd(), 1 + rnd() * 1.6, std(pick([0x6b4a33, 0x8a6a4a, 0x8a5a3b]))); c.rotation.set(rnd(), rnd(), rnd()); at(c, Math.cos(a) * r, 0.6, Math.sin(a) * r, hole); }
  for (const [x, z] of [[-11, -11], [11, -11], [-11, 11], [11, 11]]) at(box(1.2, 1.6, 1.2, stiltMat), x * 0.55, 0.8, z * 0.55, hole); // snapped stilts
}
// roofs over every street: posts + a striped pitched canopy
const awningTex = canvasTex(256, 64, (g) => { for (let x = 0; x < 256; x += 32) { g.fillStyle = (x / 32) % 2 ? "#f4f1ea" : "#d8433a"; g.fillRect(x, 0, 32, 64); } });
awningTex.wrapS = THREE.RepeatWrapping;
function canopy(x, z, len, alongZ) {
  const g = new THREE.Group(); g.position.set(x, 0, z); if (!alongZ) g.rotation.y = Math.PI / 2;
  const t = awningTex.clone(); t.needsUpdate = true; t.repeat.set(len / 8, 1);
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const slab = box(7.4, 0.4, len, m); slab.rotation.z = s * 0.32; at(slab, s * 3.4, 10.4, 0, g);
    for (let k = -len / 2 + 3; k <= len / 2 - 3; k += 12) at(box(0.6, 9.4, 0.6, std(0x3a3f4a, { metalness: 0.5, roughness: 0.4 })), s * 6.6, 4.7, k, g);
  }
  at(box(0.8, 0.8, len, std(0x3a3f4a, { metalness: 0.5 })), 0, 11.6, 0, g);
  scene.add(g); return g;
}
for (const x of [-60, 0, 60]) canopy(x, -10, 270, true);
for (const z of [-75, 0, 75]) { canopy(-30, z, 48, false); canopy(30, z, 48, false); canopy(-95, z, 58, false); canopy(95, z, 58, false); }
// open plaza at the north end (z > 140): the only place without a roof
const plaza = box(70, 0.35, 36, std(0xc9c2b4, { roughness: 0.8 })); at(plaza, 0, 0.12, 158);
const lamp = (x, z) => { const g = new THREE.Group(); at(box(0.5, 9, 0.5, std(0x30343c, { metalness: 0.6 })), 0, 4.5, 0, g); at(box(1.6, 0.9, 1.6, std(0xfff2c0, { emissive: 0xffe08a, emissiveIntensity: 1.2 })), 0, 9.2, 0, g); at(g, x, 0, z); };
lamp(-14, 146); lamp(14, 146);

// ---------- blocky avatar with 2D decal face ----------
function eyes(g, lid) { g.fillStyle = "#111"; for (const x of [186, 326]) { g.beginPath(); g.ellipse(x, 210, 24, 36 - lid, 0, 0, 7); g.fill(); } g.lineWidth = 14; g.lineCap = "round"; g.strokeStyle = "#111"; }
const FACES = {
  smile: (g) => { eyes(g, 0); g.beginPath(); g.arc(256, 300, 70, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); },
  neutral: (g) => { eyes(g, 0); g.beginPath(); g.moveTo(206, 330); g.quadraticCurveTo(256, 350, 306, 330); g.stroke(); },
  worried: (g) => {
    eyes(g, 4);
    g.beginPath(); g.moveTo(140, 150); g.lineTo(220, 128); g.moveTo(372, 150); g.lineTo(292, 128); g.stroke();
    g.beginPath(); g.moveTo(196, 345); for (let i = 0; i <= 6; i++) g.lineTo(196 + i * 20, 345 + (i % 2 ? -12 : 0)); g.stroke();
    g.fillStyle = "#4aa7ff"; g.beginPath(); g.moveTo(420, 90); g.quadraticCurveTo(450, 150, 420, 165); g.quadraticCurveTo(392, 150, 420, 90); g.fill();
  },
  shocked: (g) => {
    for (const x of [176, 336]) { g.fillStyle = "#fff"; g.beginPath(); g.ellipse(x, 220, 52, 62, 0, 0, 7); g.fill(); g.lineWidth = 12; g.stroke(); g.fillStyle = "#111"; g.beginPath(); g.arc(x, 226, 18, 0, 7); g.fill(); }
    g.lineWidth = 12; for (const [a, b] of [[120, 130], [392, 130]]) { g.beginPath(); g.moveTo(a, b + 12); g.lineTo(a + (a < 256 ? 100 : -100), b - 10); g.stroke(); }
    g.fillStyle = "#c8262e"; g.beginPath(); g.ellipse(256, 360, 40, 50, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = "#4aa7ff"; g.beginPath(); g.moveTo(420, 90); g.quadraticCurveTo(450, 150, 420, 165); g.quadraticCurveTo(392, 150, 420, 90); g.fill();
  },
};
const faceCache = new Map();
const faceTex = (name, skin, freckles) => {
  const key = name + skin + freckles;
  if (!faceCache.has(key)) faceCache.set(key, canvasTex(512, 512, (g) => {
    g.fillStyle = skin; g.fillRect(0, 0, 512, 512); g.strokeStyle = "#111"; g.lineWidth = 14; g.lineCap = "round"; FACES[name](g);
    if (freckles) { g.fillStyle = "rgba(170,90,50,.55)"; for (const [x, y] of [[150, 280], [175, 300], [130, 300], [362, 280], [337, 300], [382, 300]]) { g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); } }
  }));
  return faceCache.get(key);
};
const hoodieTex = (color) => canvasTex(256, 256, (g) => { // front: hood strings + pocket
  g.fillStyle = color; g.fillRect(0, 0, 256, 256);
  g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(58, 150, 140, 70);
  g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 6; g.beginPath(); g.moveTo(108, 0); g.lineTo(104, 80); g.moveTo(148, 0); g.lineTo(152, 80); g.stroke();
});
function makeAvatar({ shirt, pants = 0x22262e, skin = "#f1c9a0", hair = null, hat = null, face = "neutral", hoodie = false, freckles = false }) {
  const root = new THREE.Group();
  const shirtM = std(shirt), pantsM = std(pants), skinM = std(new THREE.Color(skin));
  const torsoMats = hoodie ? [shirtM, shirtM, shirtM, shirtM, new THREE.MeshStandardMaterial({ map: hoodieTex("#" + new THREE.Color(shirt).getHexString()), roughness: 0.6 }), shirtM] : shirtM;
  const torso = new THREE.Mesh(new RoundedBoxGeometry(2, 2, 1, 3, 0.1), torsoMats); torso.castShadow = true; torso.position.y = 3;
  const hips = new THREE.Group(); hips.add(torso);
  const limb = (x, y, mat, armMat) => {
    const pivot = new THREE.Group(); pivot.position.set(x, y, 0);
    const m = box(1, 2, 1, mat, 0.1); m.position.y = -1; pivot.add(m);
    if (armMat) { const hand = box(0.98, 0.5, 0.98, armMat, 0.1); hand.position.y = -1.76; pivot.add(hand); }
    hips.add(pivot); return pivot;
  };
  const armL = limb(-1.5, 4, shirtM, skinM), armR = limb(1.5, 4, shirtM, skinM);
  const legL = limb(-0.5, 2, pantsM), legR = limb(0.5, 2, pantsM);
  const neck = new THREE.Group(); neck.position.y = 4.05; // head pivots at the neck
  const head = new THREE.Group(); head.position.y = 0.6; neck.add(head);
  head.add(box(1.3, 1.25, 1.25, skinM, 0.22));
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTex(face, skin, freckles), roughness: 0.5 });
  const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 1.08), faceMat); facePlane.position.z = 0.63; head.add(facePlane);
  if (hair) {
    const hm = std(hair, { roughness: 0.45 });
    const cap = box(1.4, 0.45, 1.36, hm, 0.15); cap.position.set(0, 0.55, -0.02); head.add(cap);
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.85, 5), hm); s.castShadow = true;
      s.position.set(-0.5 + (i % 3) * 0.5, 0.9, -0.45 + Math.floor(i / 3) * 0.45);
      s.rotation.set(-0.35 + Math.floor(i / 3) * 0.3, 0, (i % 3 - 1) * -0.4); head.add(s);
    }
  }
  if (hat) { const hm = std(hat, { roughness: 0.5 }); at(box(1.5, 0.15, 1.6, hm), 0, 0.68, 0.1, head); at(box(1.38, 0.5, 1.3, hm, 0.12), 0, 0.88, 0, head); }
  hips.add(neck); root.add(hips);
  root.userData = { armL, armR, legL, legR, head, neck, hips, faceMat, skin, freckles, face };
  scene.add(root);
  return root;
}
function setFace(av, name) { const u = av.userData; if (u.face === name) return; u.face = name; u.faceMat.map = faceTex(name, u.skin, u.freckles); u.faceMat.needsUpdate = true; }
const walkPose = (av, t, rate = 2, amp = 0.55) => { const u = av.userData, s = Math.sin(t * rate * Math.PI * 2); u.legL.rotation.x = s * amp; u.legR.rotation.x = -s * amp; u.armL.rotation.x = -s * amp * 0.8; u.armR.rotation.x = s * amp * 0.8; u.hips.position.y = Math.abs(s) * 0.12; };
const idlePose = (av, t) => { const u = av.userData; u.legL.rotation.x = u.legR.rotation.x = u.armL.rotation.x = u.armR.rotation.x = 0; u.armL.rotation.z = u.armR.rotation.z = 0; u.hips.position.y = 0.03 * Math.sin(t * 3.8); };

// cast
const kid = makeAvatar({ shirt: 0x18a6a0, pants: 0x1c1f26, hair: 0xf26a1b, face: "neutral", hoodie: true, freckles: true });
const man = makeAvatar({ shirt: 0xf39a2b, pants: 0xe8dcc0, skin: "#e6b48a", hat: 0x3a5a8a, face: "neutral" });
const walkers = [];
{
  const shirts = [0x7c96bf, 0xe0485a, 0x9ad23b, 0xf7c516, 0x6a3b8a, 0xe94b8a, 0x2bb4d9, 0xffffff];
  const skins = ["#f1c9a0", "#8a5a3b", "#e6b48a", "#c48a5e"];
  for (let i = 0; i < 14; i++) {
    const a = makeAvatar({ shirt: shirts[i % shirts.length], pants: pick([0x22262e, 0x3b4a6b, 0x4a3b2b]), skin: pick(skins), hair: rnd() < 0.4 ? pick([0x3b2a1a, 0x111111, 0xd9a441]) : null, hat: rnd() < 0.25 ? pick([0x3a5a8a, 0x8a3b2f]) : null, face: "worried" });
    a.userData.lane = (i % 2 ? 2.2 : -2.2) + (rnd() - 0.5); a.userData.z0 = -120 + rnd() * 240; a.userData.dir = rnd() < 0.5 ? 1 : -1; a.userData.v = 2.6 + rnd() * 1.2; a.userData.ph = rnd();
    a.userData.street = pick([0, 0, 0, -60, 60]);
    walkers.push(a);
  }
}
// the dog with a tiny top hat
const dog = new THREE.Group(); scene.add(dog);
const dogParts = {};
{
  const fur = std(0xd9a066, { roughness: 0.6 }), dark = std(0x8a5a2b);
  at(box(1.6, 1.4, 3, fur, 0.2), 0, 2, 0, dog);
  const head = new THREE.Group(); at(head, 0, 3, 1.7, dog); dogParts.head = head;
  head.add(box(1.5, 1.3, 1.3, fur, 0.22));
  const faceM = new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (g) => { g.fillStyle = "#d9a066"; g.fillRect(0, 0, 256, 256); g.fillStyle = "#111"; for (const x of [80, 176]) { g.beginPath(); g.ellipse(x, 100, 16, 24, 0, 0, 7); g.fill(); } g.beginPath(); g.ellipse(128, 160, 26, 18, 0, 0, 7); g.fill(); g.strokeStyle = "#111"; g.lineWidth = 8; g.beginPath(); g.arc(128, 175, 28, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke(); g.fillStyle = "#e0606a"; g.beginPath(); g.ellipse(128, 215, 14, 18, 0, 0, 7); g.fill(); }), roughness: 0.5 });
  const fp = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.2), faceM); fp.position.z = 0.66; head.add(fp);
  for (const s of [-1, 1]) { const ear = box(0.4, 0.9, 0.5, dark, 0.1); ear.rotation.z = s * 0.3; at(ear, s * 0.75, 0.2, -0.1, head); }
  const hat = new THREE.Group(); at(hat, 0, 0.72, 0, head); hat.rotation.z = -0.15;
  hat.add(new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 24), std(0x111111, { roughness: 0.3 })));
  at(new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.4, 0.75, 24), std(0x111111, { roughness: 0.25, clearcoat: 1 })), 0, 0.4, 0, hat);
  at(new THREE.Mesh(new THREE.CylinderGeometry(0.405, 0.405, 0.14, 24), std(0xe8b923, { metalness: 1, roughness: 0.25 })), 0, 0.12, 0, hat);
  for (const [x, z] of [[-0.5, -1], [0.5, -1], [-0.5, 1], [0.5, 1]]) { const p = new THREE.Group(); at(box(0.5, 1.4, 0.5, fur, 0.1), 0, -0.7, 0, p); at(p, x, 1.3, z, dog); (dogParts.legs ||= []).push(p); }
  const tail = new THREE.Group(); at(box(0.3, 0.3, 1.2, fur, 0.1), 0, 0, -0.6, tail); tail.rotation.x = 0.6; at(tail, 0, 2.5, -1.5, dog); dogParts.tail = tail;
}

// ---------- floating dust near the camera ----------
const dust = new THREE.Points(
  new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(Array.from({ length: 260 }, () => { const v = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(8 + rnd() * 30); return [v.x, v.y, v.z]; }).flat(), 3)),
  new THREE.PointsMaterial({ color: 0xfff6d0, size: 0.12, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })
);
scene.add(dust);

// ---------- captions (one word, lime-yellow, pop-in, 72 % height) ----------
const out = document.getElementById("out");
const ctx = out.getContext("2d");
const EMPHASIS = new Set(["nobody", "up", "300", "giant", "eye", "watching", "roofs", "ground", "hats", "one", "hole", "asleep", "looked", "winked", "me", "ever"]);
let WORDS = [];
function drawCaption(t) {
  const now = t - VO_OFFSET;
  let i = -1; for (let k = 0; k < WORDS.length; k++) if (WORDS[k].t <= now) i = k;
  if (i < 0) return;
  const w = WORDS[i], next = WORDS[i + 1];
  if (now > Math.min(next ? next.t : Infinity, w.t + 0.75)) return;
  const age = now - w.t, u = Math.min(1, age / 0.12);
  const back = 1 + 2.70158 * Math.pow(u - 1, 3) + 1.70158 * Math.pow(u - 1, 2);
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

// ---------- shots (shots.json): one eased move each ----------
const ease = (u) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, u)));
const V3 = (a) => new THREE.Vector3(...a);
let SHOTS = [];
const shotAt = (t) => { let s = 0; for (let i = 0; i < SHOTS.length; i++) if (t >= SHOTS[i].start) s = i; return s; };
const ACTORS = { kid, man };
function poseActor(av, spec, t, u) {
  if (!spec) { av.visible = false; return; }
  av.visible = true;
  av.position.set(spec.pos[0], spec.pos[1] || 0, spec.pos[2]);
  av.rotation.y = spec.rot || 0;
  idlePose(av, t);
  const ud = av.userData;
  const look = { down: 0.55, level: 0, up: -0.9 };
  const from = look[spec.head || "level"], to = look[spec.headTo || spec.head || "level"];
  ud.neck.rotation.x = THREE.MathUtils.lerp(from, to, ease((u - (spec.headAt || 0)) / (spec.headDur || 0.6)));
  setFace(av, spec.faceTo && u >= (spec.faceAt ?? 0.5) ? spec.faceTo : spec.face || "neutral");
  if (spec.walk) { walkPose(av, t); av.position.z += spec.walk * t; }
  if (spec.flail) { ud.armL.rotation.z = -0.6; ud.armR.rotation.z = 0.6; ud.armL.rotation.x = ud.armR.rotation.x = -2.4 + 0.25 * Math.sin(t * 14); }
}

// ---------- per-frame update ----------
const tmp = new THREE.Vector3();
function update(t) {
  const si = shotAt(t), shot = SHOTS[si], u = (t - shot.start) / (shot.end - shot.start), e = ease(u);
  setGrade(shot.grade || "day");

  // the eye: lids, gaze, glow
  let close = shot.eyeClosed ? 1 : 0;
  if (shot.wink) { const w = shot.wink; close = u < w[0] ? 0 : u < w[1] ? ease((u - w[0]) / (w[1] - w[0])) : u < w[2] ? 1 : u < w[3] ? 1 - ease((u - w[2]) / (w[3] - w[2])) : 0; }
  if (shot.eyeOpen) close = 1 - ease(u / shot.eyeOpen);
  setLids(close);
  const camPos = V3(shot.from).lerp(V3(shot.to), e);
  eyeBall.lookAt(shot.gaze === "camera" ? camPos : V3(shot.gaze || [0, 0, 60]));
  eyeBall.rotateX(0.02 * Math.sin(t * 2.1)); eyeBall.rotateY(0.03 * Math.sin(t * 1.3)); // restless darting
  eyeLight.intensity = (shot.eyeGlow ?? 0.6) * (1 - close);
  eye.scale.setScalar(1 + 0.004 * Math.sin(t * 1.6));

  // town
  MAN_HOUSE.visible = !shot.houseGone; hole.visible = !!shot.houseGone;
  for (const k in ACTORS) poseActor(ACTORS[k], shot.actors?.[k], t, u);
  dog.visible = !!shot.dog;
  if (shot.dog) { dog.position.set(...shot.dog); dog.rotation.y = shot.dogRot || 0; dogParts.tail.rotation.y = 0.5 * Math.sin(t * 14); dogParts.head.rotation.x = 0.35 + 0.05 * Math.sin(t * 3); }
  walkers.forEach((a) => {
    const ud = a.userData, span = 260;
    let z = ((ud.z0 + ud.dir * ud.v * t + 130) % span + span) % span - 130;
    a.position.set(ud.street + ud.lane, 0, z); a.rotation.y = ud.dir > 0 ? 0 : Math.PI;
    walkPose(a, t + ud.ph, 1.7, 0.5); ud.neck.rotation.x = 0.55; a.visible = !shot.noWalkers;
  });

  // camera: eased move + optional dutch roll, shake, snap zoom
  camera.position.copy(V3(shot.from)).lerp(V3(shot.to), e);
  const look = V3(shot.look); if (shot.lookTo) look.lerp(V3(shot.lookTo), e);
  if (shot.shake) { const k = shot.shake * Math.exp(-3 * (t - shot.start)); camera.position.x += k * Math.sin(t * 63); camera.position.y += k * Math.sin(t * 71 + 1); }
  camera.up.set(0, 1, 0); camera.lookAt(look);
  if (shot.roll) camera.rotateZ(shot.roll);
  camera.fov = shot.snap ? shot.fov + (shot.snap - shot.fov) * Math.min(1, (t - shot.start) / 0.15) : shot.fov;
  camera.updateProjectionMatrix();
  aimSun(look.clone().setY(0), shot.shadow || 80);
  dust.position.copy(camera.position); dust.rotation.y = t * 0.05;
}

window.renderFrame = (i) => {
  const t = i / FPS;
  update(t);
  composer.render();
  ctx.drawImage(glCanvas, 0, 0, W, H);
  drawCaption(t);
  const fade = (t - (window.META.duration - 0.25)) / 0.25; // hard cut to black on the last beat
  if (fade > 0) { ctx.fillStyle = `rgba(0,0,0,${Math.min(1, fade)})`; ctx.fillRect(0, 0, W, H); }
};
window.grabFrame = (i, q = 0.93) => { window.renderFrame(i); return out.toDataURL("image/jpeg", q); };

window.ready = (async () => {
  WORDS = window.__WORDS;
  SHOTS = window.__SHOTS.shots.map((s) => ({ ...s }));
  // a shot cuts in on the first narration word of its `cut` phrase, searched forward from the previous cut
  const norm = (w) => w.toLowerCase().replace(/[^a-z0-9']/g, "");
  let from = 0;
  SHOTS.forEach((s, i) => {
    if (!s.cut) { s.start = 0; return; }
    const want = s.cut.split(/\s+/).map(norm);
    let k = from;
    for (; k < WORDS.length; k++) if (want.every((w, j) => norm(WORDS[k + j]?.w || "") === w)) break;
    if (k >= WORDS.length) throw new Error(`shot ${i} "${s.name}": cut phrase "${s.cut}" not found after word ${from}`);
    s.start = WORDS[k].t + VO_OFFSET + (s.offset || 0); from = k + 1;
  });
  const duration = WORDS.at(-1).t + VO_OFFSET + TAIL + (window.__SHOTS.tail || 0);
  SHOTS.forEach((s, i) => { s.end = SHOTS[i + 1] ? SHOTS[i + 1].start : duration; });
  window.META = { fps: FPS, duration, voOffset: VO_OFFSET, shots: SHOTS };
  window.FRAMES = Math.round(duration * FPS);
  await document.fonts.load('700 112px "Fredoka"');
  window.renderFrame(0);
  const gl = renderer.getContext(), dbg = gl.getExtension("WEBGL_debug_renderer_info");
  return dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : "unknown";
})();
