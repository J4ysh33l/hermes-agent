// Cast: blocky plastic avatars with 2D decal faces (STYLE_PROMPT 3.1), presets, poses, a dog, and instanced crowds.
import { THREE, RoundedBoxGeometry, mergeGeometries, makeRng, tex, mat, solid, M, ease } from "./core.js";
import { drawMouth } from "../../../tools/lips.js";

// ---------- faces (transparent decals, so one texture works on any skin) ----------
const INK = "#111";
function eyes(g, { lid = 0, y = 210, rx = 24, ry = 36 } = {}) { g.fillStyle = INK; for (const x of [186, 326]) { g.beginPath(); g.ellipse(x, y, rx, ry - lid, 0, 0, 7); g.fill(); g.fillStyle = "rgba(255,255,255,.85)"; g.beginPath(); g.arc(x + 7, y - 12, 6, 0, 7); g.fill(); g.fillStyle = INK; } }
function brows(g, l, r) { g.beginPath(); g.moveTo(...l[0]); g.lineTo(...l[1]); g.moveTo(...r[0]); g.lineTo(...r[1]); g.stroke(); }
function sweat(g) { g.fillStyle = "#4aa7ff"; g.beginPath(); g.moveTo(420, 90); g.quadraticCurveTo(452, 150, 420, 168); g.quadraticCurveTo(390, 150, 420, 90); g.fill(); g.fillStyle = "rgba(255,255,255,.7)"; g.beginPath(); g.arc(414, 145, 6, 0, 7); g.fill(); }
export const FACES = {
  neutral: (g) => { eyes(g); g.beginPath(); g.moveTo(212, 330); g.quadraticCurveTo(256, 352, 300, 330); g.stroke(); },
  smile: (g) => { eyes(g); g.beginPath(); g.arc(256, 292, 74, 0.18 * Math.PI, 0.82 * Math.PI); g.stroke(); },
  grin: (g) => { eyes(g); g.fillStyle = INK; g.beginPath(); g.moveTo(180, 300); g.quadraticCurveTo(256, 410, 332, 300); g.closePath(); g.fill(); g.fillStyle = "#fff"; g.fillRect(196, 300, 120, 18); },
  smug: (g) => {
    g.fillStyle = INK; for (const x of [186, 326]) { g.beginPath(); g.ellipse(x, 222, 24, 22, 0, 0, Math.PI); g.fill(); g.beginPath(); g.moveTo(x - 32, 220); g.lineTo(x + 32, 216); g.stroke(); }
    brows(g, [[150, 168], [220, 160]], [[292, 148], [366, 136]]);
    g.beginPath(); g.moveTo(206, 336); g.quadraticCurveTo(280, 352, 322, 312); g.stroke();
  },
  worried: (g) => { eyes(g, { lid: 4 }); brows(g, [[140, 152], [222, 126]], [[372, 152], [290, 126]]); g.beginPath(); g.moveTo(196, 345); for (let i = 0; i <= 6; i++) g.lineTo(196 + i * 20, 345 + (i % 2 ? -12 : 0)); g.stroke(); sweat(g); },
  shocked: (g) => {
    for (const x of [176, 336]) { g.fillStyle = "#fff"; g.beginPath(); g.ellipse(x, 220, 52, 62, 0, 0, 7); g.fill(); g.lineWidth = 12; g.stroke(); g.fillStyle = INK; g.beginPath(); g.arc(x, 226, 16, 0, 7); g.fill(); }
    g.lineWidth = 12; brows(g, [[120, 140], [218, 112]], [[392, 140], [294, 112]]);
    g.fillStyle = "#c8262e"; g.beginPath(); g.ellipse(256, 362, 38, 50, 0, 0, 7); g.fill(); g.stroke(); sweat(g);
  },
  sad: (g) => { eyes(g, { lid: 6 }); brows(g, [[146, 150], [222, 132]], [[366, 150], [290, 132]]); g.beginPath(); g.arc(256, 380, 60, 1.2 * Math.PI, 1.8 * Math.PI); g.stroke(); g.fillStyle = "#6ac0ff"; g.beginPath(); g.ellipse(176, 262, 10, 16, 0, 0, 7); g.fill(); },
  eyes_closed: (g) => { for (const x of [186, 326]) { g.beginPath(); g.arc(x, 196, 30, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); } g.beginPath(); g.moveTo(222, 334); g.quadraticCurveTo(256, 348, 290, 334); g.stroke(); },
  angry: (g) => {
    eyes(g, { lid: 10, y: 222 }); g.lineWidth = 16; brows(g, [[136, 140], [228, 178]], [[376, 140], [284, 178]]); g.lineWidth = 12;
    g.fillStyle = "#fff"; g.beginPath(); g.roundRect(186, 318, 140, 48, 10); g.fill(); g.stroke(); g.beginPath(); for (const x of [221, 256, 291]) { g.moveTo(x, 318); g.lineTo(x, 366); } g.moveTo(186, 342); g.lineTo(326, 342); g.lineWidth = 6; g.stroke();
  },
  suspicious: (g) => { g.fillStyle = INK; for (const x of [186, 326]) { g.beginPath(); g.ellipse(x + 8, 216, 22, 14, 0, 0, 7); g.fill(); } brows(g, [[146, 168], [226, 178]], [[290, 150], [366, 138]]); g.beginPath(); g.moveTo(216, 336); g.lineTo(300, 330); g.stroke(); },
};
export const FACE_NAMES = Object.keys(FACES);
export function faceTex(name, { freckles = false, old = false, blush = false } = {}, mouth = null) {
  const talk = mouth && mouth !== "X" ? mouth : "";
  return tex(`face:${name}:${freckles}:${old}:${blush}:${talk}`, 512, 512, (g) => {
    g.clearRect(0, 0, 512, 512); g.strokeStyle = INK; g.lineWidth = 14; g.lineCap = "round"; g.lineJoin = "round";
    (FACES[name] || FACES.neutral)(g);
    // talking: the expression's mouth is cleared (a transparent decal) and the spoken shape drawn (tools/lips.js)
    if (talk) { g.clearRect(130, 280, 252, 150); drawMouth(g, talk, (x, y) => [256 + x * 100, 352 - y * 100], 100, { ink: INK, tongue: "#c8262e", line: 0.14 }); g.strokeStyle = INK; g.lineWidth = 14; }
    if (freckles) { g.fillStyle = "rgba(170,90,50,.6)"; for (const [x, y] of [[150, 280], [175, 300], [130, 300], [362, 280], [337, 300], [382, 300]]) { g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); } }
    if (blush) { g.fillStyle = "rgba(255,110,120,.35)"; for (const x of [140, 372]) { g.beginPath(); g.ellipse(x, 290, 34, 18, 0, 0, 7); g.fill(); } }
    if (old) {
      g.fillStyle = "#d8d8d8"; g.strokeStyle = "#9a9a9a"; g.lineWidth = 5;
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(256, 296); g.quadraticCurveTo(256 + s * 60, 280, 256 + s * 104, 316); g.quadraticCurveTo(256 + s * 60, 312, 256, 316); g.closePath(); g.fill(); g.stroke(); }
      g.fillStyle = "rgba(90,90,90,.45)"; for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI, rr = 150 + (i % 3) * 14; g.beginPath(); g.arc(256 + Math.cos(a) * rr * 0.9, 300 + Math.sin(a) * rr * 0.55, 4, 0, 7); g.fill(); }
    }
  }, { repeat: false });
}

// ---------- clothing textures (front of torso) ----------
const hex = (c) => "#" + new THREE.Color(c).getHexString();
function outfitTex(outfit, color, o = {}) {
  return tex(`outfit:${outfit}:${hex(color)}:${o.tie ?? ""}:${o.longTie ? "long" : ""}:${o.tee ?? ""}`, 256, 256, (g) => {
    const base = hex(color); g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    const shade = (a) => `rgba(0,0,0,${a})`, light = (a) => `rgba(255,255,255,${a})`;
    if (outfit === "hoodie" || outfit === "patched") {
      g.fillStyle = shade(0.16); g.beginPath(); g.roundRect(56, 146, 144, 76, 14); g.fill(); g.strokeStyle = shade(0.25); g.lineWidth = 4; g.stroke();
      g.fillStyle = shade(0.1); g.beginPath(); g.moveTo(60, 0); g.quadraticCurveTo(128, 70, 196, 0); g.fill();
      g.strokeStyle = light(0.9); g.lineWidth = 6; g.beginPath(); g.moveTo(106, 18); g.lineTo(102, 92); g.moveTo(150, 18); g.lineTo(154, 92); g.stroke();
      g.fillStyle = light(0.9); g.beginPath(); g.arc(102, 96, 6, 0, 7); g.arc(154, 96, 6, 0, 7); g.fill();
      g.fillStyle = shade(0.2); g.fillRect(0, 236, 256, 20);
      if (outfit === "patched") {
        for (const [x, y, w, h, c] of [[30, 40, 40, 34, "#5a6e98"], [180, 120, 46, 40, "#8a9cc4"], [150, 30, 30, 26, "#6a7aa0"]]) { g.fillStyle = c; g.fillRect(x, y, w, h); g.strokeStyle = light(0.6); g.setLineDash([5, 5]); g.lineWidth = 3; g.strokeRect(x + 3, y + 3, w - 6, h - 6); g.setLineDash([]); }
        g.fillStyle = "rgba(90,70,40,.35)"; for (const [x, y, r] of [[80, 120, 10], [200, 60, 7], [60, 200, 9], [170, 220, 6]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
      }
    } else if (outfit === "star") {
      g.fillStyle = "#2a6ad8"; g.beginPath(); g.arc(128, 118, 62, 0, 7); g.fill(); g.fillStyle = "#fff"; g.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? 22 : 50; g.lineTo(128 + Math.cos(a) * rr, 118 + Math.sin(a) * rr); } g.fill();
      g.fillStyle = shade(0.15); g.beginPath(); g.moveTo(90, 0); g.quadraticCurveTo(128, 30, 166, 0); g.fill();
    } else if (outfit === "suit" || outfit === "uniform") {
      if (outfit === "suit") {
        g.fillStyle = "#f4f0e8"; g.beginPath(); g.moveTo(84, 0); g.lineTo(128, 120); g.lineTo(172, 0); g.fill();
        const tl = o.longTie ? 236 : 122; // a long tie hangs past the belt
        g.fillStyle = o.tie ?? "#d8b830"; g.beginPath(); g.moveTo(118, 6); g.lineTo(138, 6); g.lineTo(144, tl - 22); g.lineTo(128, tl); g.lineTo(112, tl - 22); g.fill();
        g.fillStyle = shade(0.25); g.beginPath(); g.moveTo(60, 0); g.lineTo(122, 150); g.lineTo(84, 0); g.fill(); g.beginPath(); g.moveTo(196, 0); g.lineTo(134, 150); g.lineTo(172, 0); g.fill();
        g.fillStyle = "#e8b923"; for (const y of [160, 200]) { g.beginPath(); g.arc(128, y, 7, 0, 7); g.fill(); }
        g.fillStyle = light(0.85); g.fillRect(36, 60, 30, 8);
      } else {
        g.fillStyle = shade(0.2); g.fillRect(40, 70, 56, 46); g.fillRect(160, 70, 56, 46); g.fillStyle = "#e8b923"; g.beginPath(); g.moveTo(186, 36); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? 8 : 18; g.lineTo(186 + Math.cos(a) * rr, 40 + Math.sin(a) * rr); } g.fill();
        g.fillStyle = "#1a1a1a"; g.fillRect(0, 222, 256, 26); g.fillStyle = "#c8c8c8"; g.fillRect(112, 222, 32, 26);
        g.strokeStyle = shade(0.3); g.lineWidth = 3; g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 222); g.stroke();
      }
    } else if (outfit === "leather") { // open leather jacket over a dark tee: collar flaps, zips, sheen
      g.fillStyle = o.tee ?? "#111114"; g.fillRect(84, 0, 88, 256);
      g.fillStyle = shade(0.35); g.beginPath(); g.moveTo(84, 0); g.lineTo(108, 60); g.lineTo(84, 96); g.fill(); g.beginPath(); g.moveTo(172, 0); g.lineTo(148, 60); g.lineTo(172, 96); g.fill();
      g.strokeStyle = "#9aa0a8"; g.lineWidth = 4; g.beginPath(); g.moveTo(86, 96); g.lineTo(86, 256); g.moveTo(170, 96); g.lineTo(170, 256); g.moveTo(30, 150); g.lineTo(62, 140); g.stroke();
      g.fillStyle = light(0.16); for (const [x, y, w, h] of [[16, 30, 12, 120], [214, 40, 10, 110], [40, 170, 30, 8], [190, 180, 26, 8]]) g.fillRect(x, y, w, h);
      g.fillStyle = shade(0.3); g.fillRect(0, 236, 256, 20);
    } else if (outfit === "overalls") {
      g.fillStyle = "#3a5a9a"; g.fillRect(48, 110, 160, 146); g.fillRect(56, 0, 26, 120); g.fillRect(174, 0, 26, 120); g.fillStyle = "#e8b923"; g.beginPath(); g.arc(69, 112, 7, 0, 7); g.arc(187, 112, 7, 0, 7); g.fill(); g.fillStyle = shade(0.2); g.fillRect(96, 140, 64, 44);
    } else if (outfit === "cardigan") {
      g.fillStyle = shade(0.12); g.fillRect(120, 0, 16, 256); g.fillStyle = light(0.9); for (const y of [50, 100, 150, 200]) { g.beginPath(); g.arc(128, y, 7, 0, 7); g.fill(); }
      g.strokeStyle = light(0.25); g.lineWidth = 3; for (let x = 10; x < 256; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
    } else { // tee
      g.fillStyle = shade(0.15); g.beginPath(); g.moveTo(88, 0); g.quadraticCurveTo(128, 34, 168, 0); g.fill();
      if (o.stripe) { g.fillStyle = o.stripe; g.fillRect(0, 100, 256, 36); }
    }
  }, { repeat: false });
}

// ---------- hair / hats (each merged into one mesh) ----------
function hairGeo(style, r) {
  const parts = [], add = (g) => parts.push(g.index ? g.toNonIndexed() : g);
  const cap = (h = 0.45, y = 0.55, ext = 0) => add(new RoundedBoxGeometry(1.42 + ext, h, 1.38 + ext, 2, 0.14).translate(0, y, -0.02));
  if (style === "spiky") { cap(0.34, 0.6); for (let i = 0; i < 12; i++) { const c = new THREE.ConeGeometry(0.2, 0.62, 4); c.rotateX(-0.5 + Math.floor(i / 4) * 0.4 + r() * 0.2); c.rotateZ(((i % 4) - 1.5) * -0.4); c.translate(-0.5 + (i % 4) * 0.33, 0.86, -0.45 + Math.floor(i / 4) * 0.4); add(c); } for (const x of [-0.42, -0.1, 0.22]) add(new THREE.ConeGeometry(0.16, 0.42, 4).rotateX(1.3).rotateZ(-0.3).translate(x, 0.62, 0.66)); }
  if (style === "short") { cap(0.42, 0.56); add(new RoundedBoxGeometry(1.42, 0.3, 0.3, 2, 0.1).translate(0, 0.42, 0.55)); add(new RoundedBoxGeometry(1.44, 0.8, 0.3, 2, 0.1).translate(0, 0.2, -0.6)); }
  if (style === "side") { cap(0.42, 0.56); add(new RoundedBoxGeometry(1.0, 0.34, 0.5, 2, 0.14).rotateZ(0.25).translate(-0.25, 0.62, 0.48)); add(new RoundedBoxGeometry(1.44, 0.8, 0.3, 2, 0.1).translate(0, 0.2, -0.6)); }
  if (style === "curly") { for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; add(new THREE.IcosahedronGeometry(0.3, 1).translate(Math.cos(a) * 0.6, 0.55 + (i % 3) * 0.12, Math.sin(a) * 0.6 - 0.05)); } add(new THREE.IcosahedronGeometry(0.62, 1).scale(1.1, 0.6, 1.1).translate(0, 0.78, -0.05)); }
  if (style === "bun") { cap(0.4, 0.55); add(new THREE.IcosahedronGeometry(0.42, 2).translate(0, 1.05, -0.2)); add(new THREE.IcosahedronGeometry(0.3, 2).translate(0, 1.4, -0.25)); }
  if (style === "long") { cap(0.45, 0.55); add(new RoundedBoxGeometry(1.46, 1.5, 0.4, 2, 0.12).translate(0, -0.05, -0.55)); for (const s of [-1, 1]) add(new RoundedBoxGeometry(0.22, 1.2, 1.0, 2, 0.08).translate(s * 0.72, 0.05, -0.1)); }
  if (style === "swept") { cap(0.4, 0.56); add(new RoundedBoxGeometry(1.36, 0.34, 0.95, 2, 0.15).rotateX(0.3).translate(0, 0.84, 0.18)); add(new RoundedBoxGeometry(1.44, 0.8, 0.3, 2, 0.1).translate(0, 0.2, -0.6)); }
  if (style === "swoop") { cap(0.46, 0.58); add(new RoundedBoxGeometry(1.56, 0.5, 0.86, 2, 0.2).rotateZ(-0.16).rotateX(-0.22).translate(0.12, 0.86, 0.36)); add(new RoundedBoxGeometry(0.4, 0.7, 1.2, 2, 0.14).translate(-0.62, 0.42, -0.05)); add(new RoundedBoxGeometry(1.46, 0.9, 0.34, 2, 0.12).translate(0, 0.25, -0.6)); }
  if (style === "slick") { add(new RoundedBoxGeometry(1.42, 0.36, 1.4, 2, 0.16).translate(0, 0.6, -0.05)); add(new RoundedBoxGeometry(1.2, 0.26, 0.5, 2, 0.12).rotateX(-0.3).translate(0, 0.78, 0.4)); }
  return parts.length ? mergeGeometries(parts.map((p) => { for (const k of Object.keys(p.attributes)) if (!["position", "normal", "uv"].includes(k)) p.deleteAttribute(k); return p; })) : null;
}
function hat(kind, color) {
  const g = new THREE.Group();
  const m = (c, o) => solid(c, o);
  if (kind === "top") {
    g.add(mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.08, 28), m(0x111111, { roughness: 0.3 }), 0, 0.68, 0.04));
    g.add(mesh(new THREE.CylinderGeometry(0.62, 0.66, 1.15, 28), m(0x111111, { roughness: 0.22 }), 0, 1.28, 0.02));
    g.add(mesh(new THREE.CylinderGeometry(0.67, 0.67, 0.2, 28), m(color ?? 0xe8b923, { metalness: color ? 0 : 1, roughness: 0.25 }), 0, 0.84, 0.02));
  } else if (kind === "cap") {
    g.add(mesh(new THREE.SphereGeometry(0.76, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1), m(color ?? 0xd8433a), 0, 0.58, 0));
    g.add(mesh(new THREE.BoxGeometry(1.2, 0.08, 0.7), m(color ?? 0xd8433a), 0, 0.6, 0.85));
  } else if (kind === "police") {
    g.add(mesh(new THREE.CylinderGeometry(0.82, 0.7, 0.5, 20), m(color ?? 0x1c2a4a), 0, 0.82, 0));
    g.add(mesh(new THREE.BoxGeometry(1.2, 0.08, 0.5), m(0x111111, { roughness: 0.2 }), 0, 0.6, 0.72));
    g.add(mesh(new THREE.BoxGeometry(0.3, 0.3, 0.05), M.gold(), 0, 0.85, 0.75));
  } else if (kind === "cowboy") {
    g.add(mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.08, 24).scale(1, 1, 0.85), m(color ?? 0x8a5a2b), 0, 0.66, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.55, 0.7, 0.7, 20), m(color ?? 0x8a5a2b), 0, 1.0, 0));
  } else if (kind === "beanie") {
    g.add(mesh(new THREE.SphereGeometry(0.78, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.9, 1), m(color ?? 0x3b6fd1), 0, 0.5, 0));
    g.add(mesh(new THREE.IcosahedronGeometry(0.2, 1), m(0xffffff), 0, 1.25, 0));
  } else if (kind === "crown") {
    g.add(mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.5, 8, 1, true), M.gold(), 0, 0.9, 0));
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
function mesh(geo, material, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m; }

// ---------- the avatar ----------
const GEO = {};
const rbox = (key, w, h, d, r) => (GEO[key] ||= new RoundedBoxGeometry(w, h, d, 2, r));
export const PRESETS = {
  heroKid: { shirt: 0x18a6a0, outfit: "hoodie", pants: 0x1c1f26, hair: "spiky", hairColor: 0xf26a1b, freckles: true, shoes: 0xf4f4f4 },
  poorKid: { shirt: 0x7c96bf, outfit: "patched", pants: 0x4a5a7a, hair: "short", hairColor: 0x5a3a22, shoes: 0x3a2a22 },
  mayor: { shirt: 0x7a1f2b, outfit: "suit", pants: 0x5a1520, hat: "top", hair: "short", hairColor: 0xdddddd, old: true, chain: true, sash: true, skin: "#f1c9a0", tie: "#d8b830" },
  richMan: { shirt: 0x1c2a4a, outfit: "suit", pants: 0x1c2a4a, hair: "slick", hairColor: 0x2a1a12, chain: true, glasses: "sun", tie: "#c83a3a" },
  guard: { shirt: 0x1a1d26, outfit: "uniform", pants: 0x1a1d26, hat: "police", hatColor: 0x1a1d26, skin: "#8a5a3b", shoes: 0x111111 },
  police: { shirt: 0x24407a, outfit: "uniform", pants: 0x1c2a4a, hat: "police", skin: "#e6b48a" },
  townsman: { shirt: 0xf39a2b, outfit: "tee", pants: 0xe8dcc0, skin: "#e6b48a", hat: "cap", hatColor: 0x3a5a8a, hair: "short", hairColor: 0x3b2a1a },
  grandma: { shirt: 0xb8a0e0, outfit: "cardigan", pants: 0x6a5a8a, hair: "bun", hairColor: 0xf0f0f0, old: false, glasses: "round", blush: true },
  farmer: { shirt: 0xd84a3a, outfit: "overalls", pants: 0x3a5a9a, hat: "cowboy", skin: "#c48a5e" },
  starKid: { shirt: 0xffffff, outfit: "star", pants: 0x3b4a6b, hair: "curly", hairColor: 0x2a1a12, skin: "#8a5a3b" },
};
// the options a cast member's look is made of (vocab.json lists them; "likeness" traits are built from these)
export const OUTFITS = ["tee", "hoodie", "patched", "suit", "uniform", "overalls", "cardigan", "star", "leather"];
export const HAIRS = ["spiky", "short", "side", "curly", "bun", "long", "slick", "swept", "swoop", "bald"];
export const HATS = ["top", "cap", "police", "cowboy", "beanie", "crown"];
export const GLASSES = ["round", "sun", "rect"];
export const SKINS = ["#f1c9a0", "#e6b48a", "#c48a5e", "#8a5a3b", "#f5d5b8"];
export function avatar(opts = {}) {
  const o = { ...(PRESETS[opts.preset] || {}), ...opts };
  const skin = o.skin ?? "#f1c9a0";
  const root = new THREE.Group(), hips = new THREE.Group(); root.add(hips);
  const shirtM = solid(o.shirt ?? 0x7c96bf), pantsM = solid(o.pants ?? 0x22262e), skinM = solid(new THREE.Color(skin).getHex());
  const frontM = mat(`front:${o.outfit}:${o.shirt}:${o.tie}:${o.longTie}:${o.tee}`, () => new THREE.MeshStandardMaterial({ map: outfitTex(o.outfit ?? "tee", o.shirt ?? 0x7c96bf, o), roughness: 0.55 }));
  const torso = new THREE.Mesh(rbox("torso", 2, 2, 1, 0.1), [shirtM, shirtM, shirtM, shirtM, frontM, shirtM]);
  torso.position.y = 3; torso.castShadow = torso.receiveShadow = true; hips.add(torso);
  const limb = (x, y, m, handM, shoeM) => {
    const p = new THREE.Group(); p.position.set(x, y, 0);
    p.add(mesh(rbox("limb", 1, 2, 1, 0.1), m, 0, -1, 0));
    if (handM) p.add(mesh(rbox("hand", 0.98, 0.5, 0.98, 0.1), handM, 0, -1.76, 0));
    if (shoeM) p.add(mesh(rbox("shoe", 1.04, 0.36, 1.12, 0.1), shoeM, 0, -1.84, 0.04));
    hips.add(p); return p;
  };
  const armM = o.outfit === "suit" || o.outfit === "uniform" ? shirtM : shirtM;
  const armL = limb(-1.5, 4, armM, skinM), armR = limb(1.5, 4, armM, skinM);
  const shoeM = solid(o.shoes ?? 0x2a2a2a);
  const legL = limb(-0.5, 2, pantsM, null, shoeM), legR = limb(0.5, 2, pantsM, null, shoeM);
  const neck = new THREE.Group(); neck.position.y = 4.05; hips.add(neck);
  const head = new THREE.Group(); head.position.y = 0.62; neck.add(head);
  head.add(mesh(rbox("head", 1.3, 1.25, 1.25, 0.22), skinM));
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTex(o.face ?? "neutral", o), roughness: 0.5, transparent: true, alphaTest: 0.05, depthWrite: false });
  const face = new THREE.Mesh(GEO.facePlane ||= new THREE.PlaneGeometry(1.12, 1.12), faceMat); face.position.z = 0.632; face.renderOrder = 2; head.add(face);
  const r = makeRng(o.seed ?? 7);
  if (o.hair && o.hair !== "bald") { const hg = hairGeo(o.hair, r); if (hg) head.add(mesh(hg, solid(o.hairColor ?? 0x3b2a1a, { roughness: 0.45 }))); }
  if (o.hat) head.add(hat(o.hat, o.hatColor));
  if (o.glasses) {
    const gm = solid(0x111111, { roughness: 0.3 });
    for (const s of [-1, 1]) {
      if (o.glasses === "rect") for (const [w, h, x, y] of [[0.44, 0.05, 0, 0.13], [0.44, 0.05, 0, -0.1], [0.05, 0.28, -0.2, 0.015], [0.05, 0.28, 0.2, 0.015]]) head.add(mesh(new THREE.BoxGeometry(w, h, 0.05), gm, s * 0.27 + x, 0.05 + y, 0.66));
      else head.add(mesh(o.glasses === "sun" ? new THREE.BoxGeometry(0.46, 0.28, 0.05) : new THREE.TorusGeometry(0.19, 0.04, 6, 16), gm, s * 0.27, 0.05, 0.66));
    }
    head.add(mesh(new THREE.BoxGeometry(0.2, 0.05, 0.05), gm, 0, 0.08, 0.66));
  }
  if (o.chain) { // gold bead chain with a red-jewel medallion
    const beads = []; for (let i = 0; i <= 18; i++) { const a = Math.PI * (0.08 + 0.84 * i / 18); beads.push(new THREE.IcosahedronGeometry(0.09, 1).translate(Math.cos(a) * 0.62, 4.0 - Math.sin(a) * 0.75, 0.53)); }
    hips.add(mesh(mergeGeometries(beads), M.gold()));
    hips.add(mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 20).rotateX(Math.PI / 2), M.gold(), 0, 3.2, 0.56));
    hips.add(mesh(new THREE.IcosahedronGeometry(0.12, 1), solid(0xd8202a, { roughness: 0.15, emissive: 0x600000 }), 0, 3.2, 0.62));
  }
  if (o.sash) { const s = mesh(new THREE.BoxGeometry(0.35, 2.5, 0.05), solid(0xc8262e)), z = 0.53; s.rotation.z = 0.7; s.position.set(0.1, 3.05, z); hips.add(s); }
  if (o.backpack) { hips.add(mesh(rbox("pack", 1.6, 1.7, 0.7, 0.18), solid(o.backpack === true ? 0xe8433a : o.backpack), 0, 3.1, -0.85)); for (const s of [-1, 1]) hips.add(mesh(new THREE.BoxGeometry(0.16, 1.9, 0.05), solid(o.backpack === true ? 0xb8302a : o.backpack), s * 0.62, 3.1, 0.52)); }
  let phone = null;
  if (o.phone) { phone = mesh(new THREE.BoxGeometry(0.5, 0.85, 0.08), solid(0x1a1a1a, { roughness: 0.2 })); phone.position.set(0, -2.15, 0.35); armR.add(phone); }
  root.userData = { armL, armR, legL, legR, head, neck, hips, faceMat, face: o.face ?? "neutral", faceOpts: o, phone };
  return root;
}
export function setFace(av, name, mouth = null) {
  const u = av.userData, key = mouth && mouth !== "X" ? name + ":" + mouth : name; if (u.face === key) return;
  u.face = key; u.faceMat.map = faceTex(name, u.faceOpts, mouth); u.faceMat.needsUpdate = true;
}

// ---------- poses (pure functions of t) ----------
export function pose(av, name = "idle", t = 0, k = {}) {
  const u = av.userData;
  for (const l of [u.armL, u.armR, u.legL, u.legR]) l.rotation.set(0, 0, 0);
  u.hips.position.set(0, 0.03 * Math.sin(t * 3.8), 0); u.hips.rotation.set(0, 0, 0);
  const s = (rate) => Math.sin(t * rate * Math.PI * 2);
  switch (name) {
    case "walk": { const w = s(k.rate ?? 1.8), a = k.amp ?? 0.6; u.legL.rotation.x = w * a; u.legR.rotation.x = -w * a; u.armL.rotation.x = -w * a * 0.8; u.armR.rotation.x = w * a * 0.8; u.hips.position.y = Math.abs(w) * 0.12; break; }
    case "run": { const w = s(k.rate ?? 3), a = k.amp ?? 1.0; u.legL.rotation.x = w * a; u.legR.rotation.x = -w * a; u.armL.rotation.x = -w * a; u.armR.rotation.x = w * a; u.hips.position.y = Math.abs(w) * 0.3; u.hips.rotation.x = 0.15; break; }
    case "wave": u.armR.rotation.z = 2.6 + 0.4 * s(1.4); u.armR.rotation.x = 0.1; break;
    case "point": u.armR.rotation.x = -1.5; u.armR.rotation.z = 0.1; break;
    case "flail": u.armL.rotation.z = -0.6; u.armR.rotation.z = 0.6; u.armL.rotation.x = u.armR.rotation.x = -2.4 + 0.3 * s(2.2); u.hips.position.y = Math.abs(s(2.2)) * 0.2; break;
    case "armsUp": u.armL.rotation.z = -2.7; u.armR.rotation.z = 2.7; break;
    case "shrug": u.armL.rotation.z = -0.7; u.armR.rotation.z = 0.7; u.armL.rotation.x = u.armR.rotation.x = -0.6; break;
    case "crouch": u.hips.position.y = -1.1; u.legL.rotation.x = u.legR.rotation.x = -1.2; u.hips.rotation.x = 0.35; u.armL.rotation.x = u.armR.rotation.x = -0.9; break;
    case "sit": u.hips.position.y = -1.0; u.legL.rotation.x = u.legR.rotation.x = -1.57; break;
    case "phone": u.armR.rotation.x = -1.9; u.armR.rotation.z = 0.35; break;
    case "handsHips": u.armL.rotation.z = -0.5; u.armR.rotation.z = 0.5; u.armL.rotation.x = u.armR.rotation.x = 0.4; break;
    case "slam": u.armL.rotation.x = u.armR.rotation.x = -1.3 + 0.4 * Math.max(0, Math.sin(t * 6)); break;
    case "hide": u.hips.position.y = -1.2; u.legL.rotation.x = u.legR.rotation.x = -1.3; u.hips.rotation.x = 0.6; u.armL.rotation.x = u.armR.rotation.x = -2.6; u.armL.rotation.z = -0.3; u.armR.rotation.z = 0.3; break;
    default: break;
  }
  if (u.phone) u.phone.visible = name === "phone" || !!k.phone;
}
const LOOK = { down: 0.55, level: 0, up: -0.95, upish: -0.45 };
// the names pose() and headAngle() take (vocab.js lists them for the shot checker)
export const POSES = ["idle", "walk", "run", "wave", "point", "flail", "armsUp", "shrug", "crouch", "sit", "phone", "handsHips", "slam", "hide"];
export const HEADS = Object.keys(LOOK);
export const headAngle = (v) => (typeof v === "number" ? v : LOOK[v ?? "level"] ?? 0);
// apply a shot's actor spec: {pos, rot, pose, head, headTo, headAt, headDur, turn, face, faceTo, faceAt, walk, rate}
export function applyActor(av, spec, t, u) {
  if (!spec) { av.visible = false; return; }
  av.visible = true;
  av.position.set(spec.pos[0], spec.pos[1] || 0, spec.pos[2]);
  av.rotation.y = spec.rot || 0;
  pose(av, spec.pose || (spec.walk ? "walk" : "idle"), t, spec);
  const ud = av.userData;
  ud.neck.rotation.x = THREE.MathUtils.lerp(headAngle(spec.head), headAngle(spec.headTo ?? spec.head), ease((u - (spec.headAt || 0)) / (spec.headDur || 0.6)));
  ud.neck.rotation.y = spec.turn || 0;
  setFace(av, spec.faceTo && u >= (spec.faceAt ?? 0.5) ? spec.faceTo : spec.face || "neutral");
  if (spec.walk) { const dx = Math.sin(av.rotation.y), dz = Math.cos(av.rotation.y); av.position.x += dx * spec.walk * u * (spec.dur || 1); av.position.z += dz * spec.walk * u * (spec.dur || 1); }
}

// ---------- dog (with an optional tiny top hat) ----------
export function dog({ fur = 0xd9a066, ear = 0x8a5a2b, hatOn = true } = {}) {
  const g = new THREE.Group(), parts = { legs: [] };
  const furM = solid(fur, { roughness: 0.6 }), darkM = solid(ear);
  g.add(mesh(rbox("dogbody", 1.6, 1.4, 3, 0.2), furM, 0, 2, 0));
  const head = new THREE.Group(); head.position.set(0, 3, 1.7); g.add(head); parts.head = head;
  head.add(mesh(rbox("doghead", 1.5, 1.3, 1.3, 0.22), furM));
  head.add(mesh(rbox("dogsnout", 0.8, 0.55, 0.5, 0.15), solid(0xf0c890), 0, -0.25, 0.75));
  const faceM = new THREE.MeshStandardMaterial({ map: tex("dogface", 256, 256, (c) => { c.clearRect(0, 0, 256, 256); c.fillStyle = "#111"; for (const x of [76, 180]) { c.beginPath(); c.ellipse(x, 96, 16, 24, 0, 0, 7); c.fill(); c.fillStyle = "#fff"; c.beginPath(); c.arc(x + 5, 86, 5, 0, 7); c.fill(); c.fillStyle = "#111"; } }, { repeat: false }), transparent: true, alphaTest: 0.05, depthWrite: false });
  const fp = mesh(new THREE.PlaneGeometry(1.3, 1.2), faceM, 0, 0, 0.66); head.add(fp);
  head.add(mesh(new THREE.IcosahedronGeometry(0.17, 1), solid(0x111111, { roughness: 0.2 }), 0, -0.1, 1.02));
  const tongue = mesh(new THREE.BoxGeometry(0.3, 0.05, 0.35), solid(0xe0606a), 0, -0.5, 0.95); tongue.rotation.x = 0.6; head.add(tongue);
  for (const s of [-1, 1]) { const e = mesh(rbox("dogear", 0.4, 0.9, 0.5, 0.1), darkM, s * 0.75, 0.2, -0.1); e.rotation.z = s * 0.3; head.add(e); }
  if (hatOn) { const h = new THREE.Group(); h.position.set(0.05, 0.72, 0); h.rotation.z = -0.15; h.scale.setScalar(0.7); const top = hat("top"); top.position.y = -0.62; h.add(top); head.add(h); }
  for (const [x, z] of [[-0.5, -1], [0.5, -1], [-0.5, 1], [0.5, 1]]) { const p = new THREE.Group(); p.position.set(x, 1.3, z); p.add(mesh(rbox("dogleg", 0.5, 1.4, 0.5, 0.1), furM, 0, -0.7, 0)); g.add(p); parts.legs.push(p); }
  const tail = new THREE.Group(); tail.position.set(0, 2.5, -1.5); tail.rotation.x = 0.6; tail.add(mesh(rbox("dogtail", 0.3, 0.3, 1.2, 0.1), furM, 0, 0, -0.6)); g.add(tail); parts.tail = tail;
  g.userData = parts;
  return g;
}
export function animateDog(d, t, { walk = 0 } = {}) {
  const p = d.userData; p.tail.rotation.y = 0.5 * Math.sin(t * 14); p.head.rotation.x = 0.1 + 0.05 * Math.sin(t * 3); p.head.rotation.y = 0.1 * Math.sin(t * 1.3);
  p.legs.forEach((l, i) => { l.rotation.x = walk ? Math.sin(t * 9 + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI : 0)) * 0.5 : 0; });
}

// ---------- crowd: instanced avatars (torso, legs, arms, head, face decal, hair), jittering in place ----------
const SHIRTS = [0x7c96bf, 0xe0485a, 0x9ad23b, 0xf7c516, 0x6a3b8a, 0xe94b8a, 0x2bb4d9, 0xffffff, 0xf39a2b, 0x18a6a0, 0x3b6fd1, 0x5ac85a];
const PANTS = [0x22262e, 0x3b4a6b, 0x4a3b2b, 0x2a3a5a, 0x5a5a5a];
export function crowd({ seed = 21, count = 120, place = "ring", center = [0, 0, 0], r = [10, 30], box = null, list = null, face = "worried", faceTo = null, look = null, heads = "level", jitter = 1, scale = 1 } = {}) {
  const rng = makeRng(seed);
  const people = list ? list.map((p) => ({ ...p })) : Array.from({ length: count }, () => {
    let x, z;
    if (box) { x = rng.range(box[0], box[1]); z = rng.range(box[2], box[3]); }
    else { const a = rng() * Math.PI * 2, d = Math.sqrt(rng.range(r[0] * r[0], r[1] * r[1])); x = center[0] + Math.cos(a) * d; z = center[2] + Math.sin(a) * d; }
    return { x, z };
  });
  for (const p of people) {
    p.y = center[1] || 0; p.ph = rng() * 10; p.s = scale * rng.range(0.92, 1.06);
    p.ry = look ? Math.atan2(look[0] - p.x, look[2] - p.z) + rng.range(-0.3, 0.3) : rng() * 6.28;
    p.shirt = rng.pick(SHIRTS); p.pants = rng.pick(PANTS); p.skin = rng.pick(SKINS); p.hair = rng() < 0.75 ? rng.pick([0x3b2a1a, 0x111111, 0xd9a441, 0x8a4a2a, 0xf26a1b, 0xdddddd]) : null;
  }
  const n = people.length, g = new THREE.Group();
  const std = mat("crowdStd", () => new THREE.MeshStandardMaterial({ roughness: 0.55 }));
  const mk = (geo, m) => { const im = new THREE.InstancedMesh(geo, m, n); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; g.add(im); return im; };
  const torso = mk(rbox("torso", 2, 2, 1, 0.1), std), legs = mk(new RoundedBoxGeometry(2, 2, 1, 1, 0.1), std), arms = mk(mergeGeometries([new RoundedBoxGeometry(1, 2.4, 1, 1, 0.1).translate(-1.5, -0.95, 0), new RoundedBoxGeometry(1, 2.4, 1, 1, 0.1).translate(1.5, -0.95, 0)]), std);
  const headGeo = rbox("head", 1.3, 1.25, 1.25, 0.22), head = mk(headGeo, std), hair = mk(new RoundedBoxGeometry(1.42, 0.45, 1.38, 1, 0.14).translate(0, 0.55, -0.02), std);
  const faceM = (name) => mat("crowdFace:" + name, () => new THREE.MeshStandardMaterial({ map: faceTex(name), transparent: true, alphaTest: 0.05, depthWrite: false, roughness: 0.5 }));
  const faces = mk(new THREE.PlaneGeometry(1.12, 1.12).translate(0, 0, 0.632), faceM(face)); faces.castShadow = false;
  const c = new THREE.Color();
  people.forEach((p, i) => {
    torso.setColorAt(i, c.set(p.shirt)); arms.setColorAt(i, c.set(p.shirt)); legs.setColorAt(i, c.set(p.pants)); head.setColorAt(i, c.set(p.skin)); hair.setColorAt(i, c.set(p.hair ?? 0x000000));
  });
  const M4 = new THREE.Matrix4(), base = new THREE.Matrix4(), local = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), S = new THREE.Vector3(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), ZERO = new THREE.Vector3(0, 0, 0);
  let curFace = face;
  return {
    object: g,
    setFace(name) { if (name !== curFace) { faces.material = faceM(name); curFace = name; } },
    update(t, state = {}) {
      const headX = headAngle(state.heads ?? heads);
      people.forEach((p, i) => {
        const bob = Math.abs(Math.sin(t * 3 + p.ph)) * 0.15 * jitter, sway = Math.sin(t * 1.3 + p.ph) * 0.08 * jitter;
        base.compose(P.set(p.x, p.y + bob, p.z), q.setFromEuler(e.set(0, p.ry + sway, 0)), S.set(p.s, p.s, p.s));
        torso.setMatrixAt(i, M4.copy(base).multiply(local.makeTranslation(0, 3, 0)));
        legs.setMatrixAt(i, M4.copy(base).multiply(local.makeTranslation(0, 1, 0)));
        const armUp = state.arms === "up" ? -2.6 + Math.sin(t * 6 + p.ph) * 0.3 : Math.sin(t * 2 + p.ph) * 0.12 * jitter;
        arms.setMatrixAt(i, M4.copy(base).multiply(local.makeTranslation(0, 4, 0)).multiply(new THREE.Matrix4().makeRotationX(armUp)));
        const hm = M4.copy(base).multiply(local.makeTranslation(0, 4.05, 0)).multiply(new THREE.Matrix4().makeRotationFromEuler(e.set(headX + Math.sin(t * 0.9 + p.ph) * 0.05, Math.sin(t * 0.7 + p.ph * 2) * 0.3 * jitter, 0))).multiply(local.makeTranslation(0, 0.62, 0));
        head.setMatrixAt(i, hm); faces.setMatrixAt(i, hm);
        hair.setMatrixAt(i, p.hair ? hm : M4.compose(ZERO, q.identity(), S.set(0, 0, 0)));
      });
      for (const im of [torso, legs, arms, head, faces, hair]) im.instanceMatrix.needsUpdate = true;
      if (state.face) this.setFace(state.face);
    },
  };
}
