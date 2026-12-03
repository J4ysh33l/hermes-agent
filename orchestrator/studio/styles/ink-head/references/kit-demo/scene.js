// 15 s try2-style demo ("ink-head" figures, Look A painterly mine). Pure three.js, deterministic: window.renderFrame(i).
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

const W = 1080, H = 1920, FPS = 30, VO_OFFSET = 0.3, DURATION = 15;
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
renderer.setSize(W, H, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0c0806);
scene.fog = new THREE.Fog(0x2a1a10, 3, 20);
const camera = new THREE.PerspectiveCamera(45, W / H, 0.05, 900);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bokeh = new BokehPass(scene, camera, { focus: 2, aperture: 0.004, maxblur: 0.012 });
composer.addPass(bokeh);
composer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.5, 0.6, 1.2));
composer.addPass(new OutputPass());

// ---------- materials ----------
const grad = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat);
grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
const toon = (color, o = {}) => new THREE.MeshToonMaterial({ color, gradientMap: grad, ...o });
// heads stay near-white in any light (refs): a softer 3-step ramp only for the head
const gradHead = new THREE.DataTexture(new Uint8Array([175, 220, 255]), 3, 1, THREE.RedFormat);
gradHead.minFilter = gradHead.magFilter = THREE.NearestFilter; gradHead.needsUpdate = true;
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
const OUT = outlineMat(0.03), OUT_S = outlineMat(0.008), OUT_B = outlineMat(0.005);
// The hull needs smooth (welded) normals: split normals at hard edges (brims, boxes) tear the shell open = "chipped" outline.
const hullGeo = (geo) => { const g = geo.clone(); g.deleteAttribute("normal"); g.deleteAttribute("uv"); const w = mergeVertices(g, 1e-4); w.computeVertexNormals(); return w; };
const outlined = (geo, mat, o = OUT) => {
  const m = new THREE.Mesh(geo, mat); m.castShadow = true;
  const hull = new THREE.Mesh(hullGeo(geo), o); m.add(hull);
  return m;
};
// canvas texture helper (painted surfaces: Look A sets are textured, never flat colour)
const canvasTex = (w, h, draw, rep = [1, 1]) => {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...rep); t.anisotropy = 8; return t;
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

// ---------- costume (painted on the body: refs always have vest/overalls/collar/buttons in ink) ----------
// Body is a lathe, rotated PI so the front is u = 0.5; v = height fraction (even spacing => undistorted drawing).
const BW = 1024, BH = 512, BODY_H = 0.9;
const bodyR = (h) => (0.265 + 0.035 * (1 - h)) * Math.pow(Math.sin(Math.PI * clamp01(h)), 0.42);
function drawCostume(g, kind, c) {
  const X = (u) => u * BW, Y = (h) => (1 - h) * BH, ink = "#141210";
  const shape = (pts, fill) => { g.beginPath(); pts.forEach(([u, h], i) => (i ? g.lineTo : g.moveTo).call(g, X(u), Y(h))); g.closePath(); g.fillStyle = fill; g.fill(); g.stroke(); };
  const btn = (u, h, r = 9, col = "#e9d9a8") => { g.beginPath(); g.arc(X(u), Y(h), r, 0, 7); g.fillStyle = col; g.fill(); g.stroke(); };
  g.fillStyle = c.base ?? c.shirt; g.fillRect(0, 0, BW, BH);
  g.strokeStyle = ink; g.lineWidth = 7; g.lineJoin = g.lineCap = "round";
  if (kind === "overalls") { // denim overalls: trousers + bib + straps + pocket + 2 buttons
    shape([[0, 0], [1, 0], [1, 0.42], [0, 0.42]], c.over);
    shape([[0.4, 0.42], [0.6, 0.42], [0.59, 0.72], [0.41, 0.72]], c.over);
    shape([[0.45, 0.5], [0.55, 0.5], [0.55, 0.62], [0.45, 0.62]], c.over);
    for (const s of [-1, 1]) { shape([[0.5 + s * 0.085, 0.72], [0.5 + s * 0.11, 0.72], [0.5 + s * 0.2, 1], [0.5 + s * 0.17, 1]], c.over); btn(0.5 + s * 0.072, 0.69); }
    g.lineWidth = 4; g.setLineDash([10, 9]); g.beginPath(); g.moveTo(X(0), Y(0.4)); g.lineTo(X(1), Y(0.4)); g.stroke(); g.setLineDash([]);
  } else if (kind === "vest") { // open vest over a light shirt + bandana
    shape([[0, 0], [1, 0], [1, 1], [0, 1]], c.vest);
    shape([[0.44, 0], [0.56, 0], [0.555, 0.95], [0.445, 0.95]], c.shirt);
    for (let k = 0; k < 4; k++) btn(0.425, 0.25 + k * 0.15, 8);
    shape([[0.36, 0.95], [0.64, 0.95], [0.5, 0.72]], c.scarf);
    g.lineWidth = 4; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(X(0.5 + s * 0.13), Y(0.42)); g.lineTo(X(0.5 + s * 0.2), Y(0.42)); g.stroke(); }
  } else { // jacket: lapels, belt + buckle, pocket
    shape([[0.47, 0.98], [0.5, 0.65], [0.53, 0.98]], c.shirt);
    shape([[0.38, 0.98], [0.47, 0.98], [0.5, 0.65], [0.44, 0.78]], c.lapel); shape([[0.62, 0.98], [0.53, 0.98], [0.5, 0.65], [0.56, 0.78]], c.lapel);
    shape([[0, 0.3], [1, 0.3], [1, 0.37], [0, 0.37]], c.belt);
    g.lineWidth = 6; g.strokeRect(X(0.475), Y(0.38), X(0.05), Y(0.29) - Y(0.38)); g.lineWidth = 7;
    for (let k = 0; k < 2; k++) btn(0.5, 0.48 + k * 0.1, 8);
    shape([[0.58, 0.48], [0.66, 0.48], [0.66, 0.56], [0.58, 0.56]], c.lapel);
  }
}

// ---------- ink-head figure ----------
// Rig rules (fixes from the first demo): shoulders sit OUTSIDE the body radius, arms rest abducted >= 0.2 rad,
// elbows/knees bend, hands are separate end caps; nothing held in a hand may cross the torso.
const ARM1 = 0.26, ARM2 = 0.25, LEG1 = 0.24, LEG2 = 0.23, LIMB_R = 0.021;
function figure({ costume = "overalls", colors, hat, face = "smile", skin = "#fbf8f2" }) {
  const root = new THREE.Group(), upper = new THREE.Group();
  upper.position.y = 0.47; root.add(upper);
  const prof = []; for (let j = 0; j <= 48; j++) { const h = j / 48; prof.push(new THREE.Vector2(Math.max(1e-4, bodyR(h)), h * BODY_H)); }
  const bc = document.createElement("canvas"); bc.width = BW; bc.height = BH; drawCostume(bc.getContext("2d"), costume, colors);
  const btex = new THREE.CanvasTexture(bc); btex.colorSpace = THREE.SRGBColorSpace; btex.anisotropy = 8;
  const body = outlined(new THREE.LatheGeometry(prof, 48), toon(0xffffff, { map: btex })); body.rotation.y = Math.PI; upper.add(body);
  const fc = document.createElement("canvas"); fc.width = FW; fc.height = FH;
  const tex = new THREE.CanvasTexture(fc); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const head = outlined(new THREE.SphereGeometry(0.36, 64, 40), toon(0xffffff, { map: tex, emissive: 0x484848, emissiveMap: tex, gradientMap: gradHead }));
  head.position.y = 1.15; upper.add(head);
  // hard hat: dome + brim + lamp
  const hatG = new THREE.Group(); hatG.position.set(0, 0.1, -0.02); hatG.rotation.x = -0.16; head.add(hatG);
  hatG.add(outlined(new THREE.SphereGeometry(0.37, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), toon(hat)));
  hatG.add(outlined(new THREE.CylinderGeometry(0.45, 0.45, 0.03, 40), toon(hat)));
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.07, 20), ink);
  lamp.rotation.x = Math.PI / 2; lamp.position.set(0, 0.2, 0.33); hatG.add(lamp);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.05, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 0.9, 0.75) }));
  glass.position.set(0, 0.2, 0.368); hatG.add(glass);
  // two-segment ink limbs with a ball joint so bends stay a clean continuous line
  const seg = (parent, len, r) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), ink); m.position.y = -len / 2; parent.add(m); const j = new THREE.Group(); j.position.y = -len; parent.add(j); j.add(new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), ink)); return j; };
  const limb = (parent, pos, l1, l2, r) => { const p = new THREE.Group(); p.position.copy(pos); parent.add(p); p.add(new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), ink)); const mid = seg(p, l1, r), end = seg(mid, l2, r); return { p, mid, end }; };
  const SH = 0.74 * BODY_H;
  const arm = (s) => {
    const a = limb(upper, V(s * (bodyR(0.74) + 0.03), SH, 0.02), ARM1, ARM2, LIMB_R);
    a.hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 10), ink); a.end.add(a.hand);
    return a;
  };
  const leg = (s) => {
    const l = limb(root, V(s * 0.11, 0.5, 0), LEG1, LEG2, LIMB_R + 0.004);
    const shoe = outlined(new THREE.SphereGeometry(0.075, 16, 10), toon(0x2e241d), OUT_S);
    shoe.scale.set(1, 0.6, 1.55); shoe.position.set(0, -0.01, 0.05); l.end.add(shoe);
    return l;
  };
  root.userData = { upper, head, armR: arm(-1), armL: arm(1), legR: leg(-1), legL: leg(1), g: fc.getContext("2d"), tex, skin, face: null, hatG };
  setFace(root, face);
  return root;
}
function setFace(f, kind) {
  const u = f.userData; if (u.face === kind) return;
  drawFace(u.g, kind, u.skin); u.tex.needsUpdate = true; u.face = kind;
}
// arm = [swing x (neg = forward), spread z (outward), elbow (neg = forearm forward)]
function pose(f, { walk = 0, amp = 0, lean = 0, bob = 0, armR, armL } = {}) {
  const u = f.userData, s = Math.sin(walk), c = Math.cos(walk);
  u.legL.p.rotation.x = -amp * s; u.legR.p.rotation.x = amp * s;
  u.legL.mid.rotation.x = amp * 1.3 * Math.max(0, c); u.legR.mid.rotation.x = amp * 1.3 * Math.max(0, -c); // knee lifts on the forward swing
  u.upper.rotation.x = lean; u.upper.position.y = 0.47 + bob;
  const set = (a, v, side) => {
    const [x, z, el] = v; // z = outward spread; clamped so the arm can never sink into the torso
    a.p.rotation.set(x, 0, side * Math.max(z, 0.2));
    a.mid.rotation.x = el ?? -0.25;
  };
  set(u.armR, armR ?? [amp * s * 0.9, 0.24, -0.35], -1); set(u.armL, armL ?? [-amp * s * 0.9, 0.24, -0.35], 1);
}

// ---------- mine tunnel (Look A: painterly PBR set, no outlines) ----------
const TUN_R = 2.6, TUN_Y = 1.2, TUN_LEN = 48;
// painted textures (refs: every surface carries hand-painted detail; flat colour + faceted low-poly read as cheap/"chipped")
const paint = (g, w, h, n, cols, sz, alpha, vert) => { const r = rng(7 + n); for (let i = 0; i < n; i++) { g.globalAlpha = alpha; g.fillStyle = cols[Math.floor(r() * cols.length)]; g.beginPath(); const a = sz[0] + r() * sz[1], b = a * (0.18 + r() * 0.3); g.ellipse(r() * w, r() * h, vert ? b : a, vert ? a : b, (r() - 0.5) * 0.5, 0, 7); g.fill(); } g.globalAlpha = 1; };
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
  for (let i = 0; i < 2600; i++) { const x = r() * w, y = r() * h, a = 7 + r() * 11, b = a * (0.6 + r() * 0.35), ro = r() * 3;
    g.fillStyle = cols[Math.floor(r() * cols.length)]; g.strokeStyle = "rgba(30,22,16,0.8)"; g.lineWidth = 1.6;
    g.beginPath(); g.ellipse(x, y, a, b, ro, 0, 7); g.fill(); g.stroke();
    g.fillStyle = "rgba(255,240,220,0.35)"; g.beginPath(); g.ellipse(x - a * 0.25, y - b * 0.3, a * 0.35, b * 0.25, ro, 0, 7); g.fill(); }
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
    c.copy(rock).lerp(dark, clamp01(0.4 - n * 2.5)).lerp(coal, band * 0.8);
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const tunnel = new THREE.Mesh(g, std(0xffffff, { map: rockTex, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
  tunnel.receiveShadow = tunnel.castShadow = true; scene.add(tunnel);
  const cap = new THREE.Mesh(new THREE.CircleGeometry(TUN_R + 0.4, 32), std(0x1a1410)); cap.position.set(0, TUN_Y, -TUN_LEN); scene.add(cap);
  // track bed runs out of the mouth onto the grass (no track that just stops)
  const TR0 = 12, TRL = TUN_LEN + TR0;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(5, TRL), std(0xffffff, { map: ballastTex, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, TR0 - TRL / 2); floor.receiveShadow = true; scene.add(floor);
  const steel = std(0x9aa0a8, { metalness: 0.55, roughness: 0.4 }), wood = std(0xffffff, { map: woodTex, roughness: 0.85 });
  for (const x of [-0.45, 0.45]) for (const [w, h, y] of [[0.11, 0.016, 0.078], [0.026, 0.05, 0.11], [0.07, 0.04, 0.155]]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(w, h, TRL), steel); r.position.set(x, y, TR0 - TRL / 2); r.receiveShadow = r.castShadow = true; scene.add(r);
  }
  const NS = Math.floor(TRL / 0.6), sl = new THREE.InstancedMesh(new THREE.BoxGeometry(1.3, 0.07, 0.2), wood, NS), m = new THREE.Matrix4();
  for (let i = 0; i < NS; i++) sl.setMatrixAt(i, m.makeTranslation(0, 0.035, TR0 - 0.3 - i * 0.6));
  sl.receiveShadow = sl.castShadow = true; scene.add(sl);
  // a few smooth boulders against the walls
  const bd = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.16, 3), std(0xffffff, { map: rockTex, roughness: 0.9 }), 50);
  for (let i = 0; i < 50; i++) { const s = 0.6 + rnd() * 1.4, side = rnd() < 0.5 ? -1 : 1; bd.setMatrixAt(i, m.compose(V(side * (1.85 + rnd() * 0.4), 0.05, -1 - rnd() * 44), new THREE.Quaternion().random(), V(s, s * 0.7, s))); }
  bd.castShadow = bd.receiveShadow = true; scene.add(bd);
  // timber frames every 4 m
  const beam = (w, h, d, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; scene.add(b); };
  for (let z = -0.3; z > -46; z -= 4) { beam(0.24, 2.8, 0.24, -1.75, 1.4, z); beam(0.24, 2.8, 0.24, 1.75, 1.4, z); beam(3.9, 0.26, 0.28, 0, 2.86, z); }
  // minecart with coal (props near characters get a thin ink outline, like the refs)
  const cart = new THREE.Group(); cart.position.set(0, 0.12, -13.7); scene.add(cart);
  const rust = std(0x9a4a26, { metalness: 0.35, roughness: 0.6 });
  const tub = outlined(new THREE.BoxGeometry(1.0, 0.6, 1.3), rust, OUT_S); tub.position.y = 0.45; cart.add(tub);
  for (const [x, z] of [[-0.45, 0.4], [0.45, 0.4], [-0.45, -0.4], [0.45, -0.4]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.07, 16), std(0x222222, { metalness: 0.7 })); w.rotation.z = Math.PI / 2; w.position.set(x, 0.1, z); cart.add(w); }
  const lumps = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.12, 1), std(0x1c1814, { flatShading: true, roughness: 0.35, metalness: 0.3 }), 40);
  for (let i = 0; i < 40; i++) lumps.setMatrixAt(i, m.compose(V((rnd() - 0.5) * 0.85, 0.76 + rnd() * 0.12, (rnd() - 0.5) * 1.1), new THREE.Quaternion().random(), V(1, 1, 1).multiplyScalar(0.7 + rnd() * 0.6)));
  cart.add(lumps);
}
// lanterns (warm practicals)
const lanterns = [];
for (const z of [-10.3, -18.3, -26.3, -34.3]) { // none near the mouth: it blew out the walk-in face
  const x = -0.6;
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.35, 6), ink); chain.position.set(x, 2.55, z); scene.add(chain);
  const frame = std(0x2a2420, { metalness: 0.5, roughness: 0.5 });
  for (const yy of [2.39, 2.11]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.04, 12), frame); cap.position.set(x, yy, z); scene.add(cap); }
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4, bar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.28, 5), frame); bar.position.set(x + Math.cos(a) * 0.1, 2.25, z + Math.sin(a) * 0.1); scene.add(bar); }
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.2, 0.8) })); bulb.position.set(x, 2.25, z); scene.add(bulb);
  const L = new THREE.PointLight(0xffa860, 9, 14, 1.5); L.position.set(x, 2.15, z); scene.add(L); lanterns.push(L);
}
scene.add(new THREE.HemisphereLight(0xffd2a8, 0x3a2818, 0.7));
// soft camera-side fill so ink-head characters stay readable in the dark set
const fill = new THREE.DirectionalLight(0xd6e2ff, 1.25); // cool fill vs warm lanterns = the refs' orange/blue contrast scene.add(fill, fill.target);
// entrance + outside world (only seen through the mouth in shot 1)
const outside = new THREE.Group(); scene.add(outside);
{
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 200), std(0x8cbf5f, { roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.01, 100); ground.receiveShadow = true; outside.add(ground);
  const skyTex = canvasTex(1024, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h / 2); gr.addColorStop(0, "#2f78d8"); gr.addColorStop(1, "#bfe3ff"); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const r = rng(12); for (let i = 0; i < 14; i++) { const cx = r() * w, cy = h * (0.3 + r() * 0.15); for (let k = 0; k < 7; k++) { g.fillStyle = k < 2 ? "rgba(205,222,240,0.95)" : "rgba(255,255,255,0.95)"; g.beginPath(); g.ellipse(cx + (k - 3) * 14 + r() * 8, cy - (k % 3) * 6 - r() * 6 + (k < 2 ? 6 : 0), 18 + r() * 16, 10 + r() * 8, 0, 0, 7); g.fill(); } }
  });
  skyTex.wrapT = THREE.ClampToEdgeWrapping;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }));
  outside.add(sky);
  for (let i = 0; i < 30; i++) {
    const x = (rnd() - 0.5) * 50, z = 8 + rnd() * 60, s = 1 + rnd() * 1.5;
    for (const [k, cy, rr, col] of [[0, 1.0, 1.15, 0x2f7a40], [1, 1.9, 0.9, 0x3f8f4c], [2, 2.7, 0.6, 0x52a35a]]) { const t = outlined(new THREE.ConeGeometry(rr * s, 1.5 * s, 14), toon(col), OUT); t.position.set(x, (cy + 0.2) * s, z); outside.add(t); }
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
  for (let i = 0; i < 6; i++) { const a = new THREE.Mesh(new THREE.TorusGeometry(R, 0.005, 6, 24, Math.PI), brass); a.rotation.y = i / 6 * Math.PI; a.position.y = -0.1; c.add(a); }
  const base = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.02, R + 0.03, 0.04, 32), std(0xa8823a, { metalness: 0.4, roughness: 0.75 })); base.position.y = -0.5; c.add(base);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.007, 6, 16), brass); hook.position.y = 0.11; c.add(hook);
  const perch = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 6), std(0x6b4a2e)); perch.rotation.z = Math.PI / 2; perch.position.y = -0.33; c.add(perch);
  return c;
}
function makeBird() { // origin at feet. Slim, upright songbird (the first demo read as a rubber duck)
  const b = new THREE.Group(), y = toon(0xffd93b), dk = toon(0xe9b318), body = new THREE.Group(), OUT_S = OUT_B; b.add(body);
  const torso = outlined(new THREE.SphereGeometry(0.045, 24, 16), y, OUT_S); torso.scale.set(0.85, 1.25, 1.05); torso.rotation.x = 0.45; torso.position.set(0, 0.065, -0.005); body.add(torso);
  const head = new THREE.Group(); head.position.set(0, 0.125, 0.03); body.add(head);
  head.add(outlined(new THREE.SphereGeometry(0.03, 20, 14), y, OUT_S));
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.026, 10), toon(0xf08a3c)); beak.rotation.x = Math.PI / 2 - 0.15; beak.position.set(0, -0.004, 0.036); head.add(beak);
  const eyes = [], xs = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 8, 6), ink); e.position.set(s * 0.02, 0.006, 0.021); head.add(e); eyes.push(e);
    const xg = new THREE.Group(); xg.position.copy(e.position);
    for (const r of [0.8, -0.8]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.004, 0.004), ink); bar.rotation.z = r; xg.add(bar); }
    xg.visible = false; head.add(xg); xs.push(xg);
    const w = outlined(new THREE.SphereGeometry(0.03, 14, 10), dk, OUT_S); w.scale.set(0.3, 0.75, 1.5); w.rotation.x = 0.6; w.position.set(s * 0.036, 0.06, -0.02); body.add(w);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.03, 4), toon(0xc07a3c)); leg.position.set(s * 0.012, 0.012, 0); body.add(leg);
  }
  const tail = outlined(new THREE.BoxGeometry(0.035, 0.006, 0.085), dk, OUT_S); tail.rotation.x = -0.7; tail.position.set(0, 0.03, -0.07); body.add(tail);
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

const hero = figure({ costume: "overalls", colors: { shirt: "#e0563b", over: "#3d6fb0" }, hat: 0xf2c230 });
const minerB = figure({ costume: "vest", colors: { shirt: "#f1e6cf", vest: "#2a9d8f", scarf: "#d8433a" }, hat: 0xc8432b, face: "grin" });
const minerC = figure({ costume: "jacket", colors: { base: "#c8692b", shirt: "#f1e6cf", lapel: "#8a3f16", belt: "#3a2a1f" }, hat: 0xe8e4da, face: "grin" });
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

// ---------- shots (word index = cut point; times filled from words.json) ----------
const SHOTS = [
  { at: 0, in: "cut", name: "ENTRANCE backlit walk-in, slow push", fog: [0x9aa58c, 18, 160], sun: true,
    cam: (u) => ({ pos: V(0.55, 1.45, -7.4 + 0.5 * u), look: V(-0.1, 1.25, -1.5), fov: 46 - 6 * u }) },
  { at: 11, in: "fade", name: "TWO-SHOT miners laughing, truck left", fog: [0x2a1a10, 4, 22],
    cam: (u) => ({ pos: V(1.1 - 0.6 * u, 1.55, -8.2 + 0.15 * u), look: V(-0.05, 1.35, -12), fov: 46 }) },
  { at: 19, in: "whip", name: "MACRO canary in cage, push-in (DOF)", fog: [0x2a1a10, 3, 20], dof: { aperture: 0.006, maxblur: 0.014 },
    cam: (u) => ({ pos: V(0.72 - 0.08 * u, 1.67, -20.85 - 0.3 * u), look: V(HOOK.x, 1.63, HOOK.z), fov: 38, focus: V(HOOK.x, 1.62, HOOK.z) }) },
  { at: 26, in: "flash", name: "MCU hero shock -> runs at camera (zoom punch, shake)", fog: [0x2a1a10, 3, 20], dof: { aperture: 0.003, maxblur: 0.01 },
    cam: (u, lt) => ({ pos: V(0.15, 1.35, -19.4), look: V(-0.45, 1.25, -23.2), fov: 42 + 6 * Math.exp(-lt * 18), shake: 1, focus: hero.position.clone().setY(1.6) }) },
  { at: 31, in: "fade", name: "LOW crane-up: gas creeps to the cage", fog: [0x2c2012, 4, 24],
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
const PICK_UP = Q(0.3, 0, -0.1), PICK_SWING = Q(Math.PI / 2 + 0.5, 0, 0), PICK_ARM = [0, 0.3, -0.05], PICK_P0 = new THREE.Vector3();
const handOf = (f, side) => f.userData[side].hand;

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
      armR: point ? [-1.45, 0.25, -0.1] : [-0.4, 0.35, -1.2], armL: [-0.4, 0.35, -1.2] });
    f.userData.head.rotation.x = -0.18 + 0.06 * Math.sin(ph);
    setFace(f, point ? "smug" : "grin");
  }
  // hero
  hero.visible = si !== 1 && si !== 4;
  const hu = hero.userData; hu.head.rotation.set(0, 0, 0);
  if (si === 0) {
    hero.position.set(-0.15, 0, 0.6 - 1.15 * t); hero.rotation.y = Math.PI;
    const ph = t * 7.2; setFace(hero, "smile");
    pose(hero, { walk: ph, amp: 0.45, bob: 0.03 * Math.abs(Math.sin(ph)), armL: [-0.12, 0.42, -0.1], armR: [-0.2 + 0.15 * Math.sin(ph), 0.3, -0.5] });
    hu.head.rotation.y = 0.15 * Math.sin(t * 1.3);
  } else if (si === 2) {
    hero.position.set(-1.05, 0, -24.4); hero.rotation.y = -Math.PI / 2 + 0.2;
    const sw = (lt * 0.9) % 1, strike = sw < 0.7 ? ease(sw / 0.7) : 1 - ease((sw - 0.7) / 0.3);
    setFace(hero, "smile");
    pose(hero, { armR: [-2.7 + 2.0 * strike, 0.2, -0.2], armL: [-2.7 + 2.0 * strike, 0.2, -0.2], lean: 0.15 * strike });
  } else if (si === 3) {
    hero.position.set(-0.45, 0, -23.2); hero.rotation.y = 0.1; setFace(hero, "shock");
    if (t < T.drop) pose(hero, { bob: 0.008 * Math.sin(t * 60), armR: PICK_ARM });
    else if (t < T.ran) pose(hero, { armR: [0, 2.5 + 0.3 * Math.sin(t * 22), -0.3], armL: [0, 2.5 + 0.3 * Math.sin(t * 22 + 1), -0.3], bob: 0.03 * Math.abs(Math.sin(t * 20)) });
    else {
      const rt = t - T.ran; hero.position.z += 4.6 * rt; hero.position.x -= 0.25 * rt;
      pose(hero, { walk: rt * 17, amp: 0.9, lean: 0.28, bob: 0.06 * Math.abs(Math.sin(rt * 17)), armR: [0, 2.6 + 0.5 * Math.sin(rt * 25), -0.4], armL: [0, 2.6 + 0.5 * Math.sin(rt * 25 + 1.5), -0.4] });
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
  else { // shot 3/4: hangs head-down from his right hand, then he lets go: it drops and lies flat
    const ft = Math.max(0, t - T.drop), fall = clamp01(ft / 0.38);
    pick.position.set(PICK_P0.x, Math.max(0.05, PICK_P0.y - 4.3 * ft * ft), PICK_P0.z);
    pick.rotation.set(Math.PI - (Math.PI / 2) * ease(fall), 0.3, 0);
  }
  // bird: sings until "silent", then tips over and drops to the cage floor
  const bu = bird.userData, singing = t < T.silent;
  bu.xs.forEach((x) => (x.visible = !singing)); bu.eyes.forEach((e) => (e.visible = singing));
  if (singing) {
    bu.head.rotation.x = -0.35 + 0.3 * Math.sin(t * 14); bu.body.position.y = 0.008 * Math.abs(Math.sin(t * 14));
    bird.rotation.set(0, 0.35, 0); bird.position.y = -0.325;
  } else {
    const k = t - T.silent, tip = ease(k / 0.5), drop = clamp01((k - 0.45) / 0.25);
    bu.head.rotation.x = 0.2; bu.body.position.y = 0;
    bird.rotation.set(0, 0.35, 1.45 * tip); bird.position.y = -0.325 - 0.15 * drop * drop;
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
  lanterns.forEach((L, i) => (L.intensity = 9 * (0.92 + 0.08 * Math.sin(t * 9 + i * 2) * Math.sin(t * 13.7 + i))));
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
  WORDS = await (await fetch("./audio/words.json")).json();
  if (WORDS.length !== 40) throw new Error(`audio/words.json has ${WORDS.length} words; the shot list expects 40 (story.json). Update SHOTS "at" indices.`);
  const at = (k) => WORDS[k].t + VO_OFFSET;
  SHOTS.forEach((s) => (s.start = s.at ? at(s.at) : 0));
  SHOTS.forEach((s, i) => (s.end = SHOTS[i + 1] ? SHOTS[i + 1].start : DURATION));
  T = { bring: at(14), silent: at(25) + 0.25, drop: at(27) + 0.1, ran: at(30) };
  CHUNKS = chunk(WORDS);
  // where his right hand is while holding the pick in shot 4 (deterministic, any frame can render first)
  hero.position.set(-0.45, 0, -23.2); hero.rotation.y = 0.1; pose(hero, { armR: PICK_ARM }); hero.updateMatrixWorld(true); handOf(hero, "armR").getWorldPosition(PICK_P0);
  window.FRAMES = Math.round(DURATION * FPS);
  window.META = { fps: FPS, duration: DURATION, T, chunks: CHUNKS.map((c) => c.text), shots: SHOTS.map(({ name, start, end }) => ({ name, start, end })) };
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
