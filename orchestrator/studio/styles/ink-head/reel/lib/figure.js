// Ink-head figures (the style bible §2): sphere head (~40 % of height) that stays near-white, a face drawn on it that
// swaps with the emotion, a bean body with an ink-painted costume, thin black two-segment limbs that bend, round black
// hands, rounded shoes, a thick ink outline on every mesh. Built from the kit's demo/scene.js.
//   const f = figure(PRESETS.miner);  setFace(f, "shock");  POSES.run(f, {t, lt});
// Rig rules (fixes from the kit's first demo): shoulders sit OUTSIDE the body radius, arms rest abducted >= 0.2 rad,
// elbows/knees bend, hands are separate end caps; nothing held in a hand may cross the torso.
import * as THREE from "three";
import { toon, HEAD_GRAD, ink, outlined, OUT_S, V, clamp01, ease } from "./core.js";
import { drawMouth } from "../../../tools/lips.js";

// ---------- faces (equirect canvas on the head sphere; front of head = u 0.25) ----------
const FW = 2048, FH = 1024, K = FW / (2 * Math.PI), FCX = FW / 4, FCY = FH / 2;
const P = (ax, ay) => [FCX + ax * K, FCY - ay * K];
const E = 0.25, EY = 0.03;
function drawFace(g, kind, skin, mouth = null, glasses = null) {
  const bg = kind === "angry" ? "#d9b8ec" : skin;
  g.fillStyle = bg; g.fillRect(0, 0, FW, FH); // anger-purple face (§2)
  g.fillStyle = g.strokeStyle = "#141210"; g.lineCap = g.lineJoin = "round"; g.lineWidth = 0.05 * K;
  const line = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo : g.moveTo).call(g, ...P(x, y))); g.stroke(); };
  const dot = (x, y, rx, ry) => { g.beginPath(); g.ellipse(...P(x, y), rx * K, ry * K, 0, 0, 7); g.fill(); };
  const eyes = (dx = 0, ry = 0.072) => { dot(-E + dx, EY, 0.05, ry); dot(E + dx, EY, 0.05, ry); };
  const brows = (inner, outer) => { line([[-E - 0.09, outer], [-E + 0.07, inner]]); line([[E - 0.07, inner], [E + 0.09, outer]]); };
  const arc = (cy, r, a0, a1) => { g.beginPath(); g.arc(...P(0, cy), r * K, a0, a1); g.stroke(); };
  const sweat = () => {
    g.fillStyle = "#6fc3ff"; g.beginPath(); const [sx, sy] = P(0.46, 0.2);
    g.moveTo(sx, sy - 0.1 * K); g.quadraticCurveTo(sx + 0.06 * K, sy, sx, sy + 0.04 * K); g.quadraticCurveTo(sx - 0.06 * K, sy, sx, sy - 0.1 * K); g.fill();
    g.fillStyle = "#141210";
  };
  switch (kind) {
    case "smile": eyes(); brows(0.22, 0.2); arc(-0.1, 0.15, 0.22 * Math.PI, 0.78 * Math.PI); break;
    case "smug":
      dot(-E, EY - 0.01, 0.055, 0.035); dot(E, EY - 0.01, 0.055, 0.035); brows(0.06, 0.1);
      g.beginPath(); g.moveTo(...P(-0.17, -0.22)); g.quadraticCurveTo(...P(0.05, -0.27), ...P(0.2, -0.13)); g.stroke(); break;
    case "grin": // laughing: ^ ^ eyes, big open D mouth with teeth
      line([[-E - 0.09, 0], [-E, 0.08], [-E + 0.09, 0]]); line([[E - 0.09, 0], [E, 0.08], [E + 0.09, 0]]);
      g.beginPath(); g.moveTo(...P(-0.26, -0.12)); g.lineTo(...P(0.26, -0.12));
      g.ellipse(...P(0, -0.12), 0.26 * K, 0.24 * K, 0, 0, Math.PI); g.closePath(); g.fill();
      g.fillStyle = "#fff"; g.fillRect(P(-0.2, 0)[0], P(0, -0.135)[1], 0.4 * K, 0.07 * K);
      g.fillStyle = "#d4474a"; g.beginPath(); g.ellipse(...P(0, -0.31), 0.12 * K, 0.05 * K, 0, 0, 7); g.fill(); break;
    case "shock":
      for (const s of [-1, 1]) {
        g.fillStyle = "#fff"; g.beginPath(); g.ellipse(...P(s * E, EY + 0.02), 0.1 * K, 0.12 * K, 0, 0, 7); g.fill(); g.stroke();
        g.fillStyle = "#141210"; dot(s * E, EY + 0.01, 0.028, 0.032);
        line([[s * (E - 0.1), 0.3], [s * E, 0.34], [s * (E + 0.1), 0.31]]);
      }
      dot(0, -0.27, 0.08, 0.11); sweat(); break;
    case "neutral": eyes(); line([[-0.12, -0.18], [0.12, -0.18]]); break;
    case "worried":
      eyes(0, 0.06); brows(0.26, 0.17);
      line([[-0.14, -0.2], [-0.07, -0.17], [0, -0.2], [0.07, -0.17], [0.14, -0.2]]); sweat(); break;
    case "sad": eyes(0, 0.06); brows(0.24, 0.16); arc(-0.32, 0.14, 1.25 * Math.PI, 1.75 * Math.PI); break;
    case "angry": eyes(0, 0.05); brows(0.08, 0.2); arc(-0.32, 0.14, 1.25 * Math.PI, 1.75 * Math.PI); break;
    case "sleepy": line([[-E - 0.07, EY], [-E + 0.07, EY]]); line([[E - 0.07, EY], [E + 0.07, EY]]); arc(-0.12, 0.1, 0.25 * Math.PI, 0.75 * Math.PI); break;
    case "side": dot(-E + 0.07, EY, 0.045, 0.06); dot(E + 0.07, EY, 0.045, 0.06); brows(0.12, 0.14); line([[-0.1, -0.18], [0.14, -0.2]]); break;
    default: throw new Error(`no face "${kind}" (have: ${FACES.join(", ")})`);
  }
  // glasses (a likeness trait): ink frames around the eyes, drawn over any expression
  if (glasses === "rect" || glasses === "round") {
    g.strokeStyle = "#141210"; g.lineWidth = 0.028 * K;
    for (const s of [-1, 1]) {
      g.beginPath();
      if (glasses === "round") g.ellipse(...P(s * E, EY), 0.12 * K, 0.12 * K, 0, 0, 7);
      else { const [x, y] = P(s * E - 0.13, EY + 0.1); g.rect(x, y, 0.26 * K, 0.19 * K); }
      g.stroke();
    }
    line([[-E + (glasses === "round" ? 0.12 : 0.13), EY + 0.03], [E - (glasses === "round" ? 0.12 : 0.13), EY + 0.03]]);
  } else if (glasses === "sun") { for (const s of [-1, 1]) { const [x, y] = P(s * E - 0.14, EY + 0.09); g.fillStyle = "#141210"; g.beginPath(); g.roundRect(x, y, 0.28 * K, 0.16 * K, 0.04 * K); g.fill(); } line([[-E + 0.14, EY + 0.04], [E - 0.14, EY + 0.04]]); }
  // talking: the expression's eyes and brows stay, its mouth is painted over with the spoken shape (tools/lips.js)
  if (mouth && mouth !== "X") {
    const [x0, y0] = P(-0.34, -0.03), [x1, y1] = P(0.34, -0.42);
    g.fillStyle = bg; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    drawMouth(g, mouth, (x, y) => P(x * 0.24, -0.2 + y * 0.24), 0.24 * K);
  }
}
export const FACES = ["neutral", "smile", "smug", "grin", "shock", "worried", "sad", "angry", "sleepy", "side"];

// ---------- costumes (painted on the body: the refs always have vest/overalls/collar/buttons in ink) ----------
// Body is a lathe, rotated PI so the front is u = 0.5; v = height fraction (even spacing => undistorted drawing).
const BW = 1024, BH = 512;
export const BODY_H = 0.9;
export const bodyR = (h) => (0.265 + 0.035 * (1 - h)) * Math.pow(Math.sin(Math.PI * clamp01(h)), 0.42);
function drawCostume(g, kind, c) {
  const X = (u) => u * BW, Y = (h) => (1 - h) * BH, inkc = "#141210";
  const shape = (pts, fill) => { g.beginPath(); pts.forEach(([u, h], i) => (i ? g.lineTo : g.moveTo).call(g, X(u), Y(h))); g.closePath(); g.fillStyle = fill; g.fill(); g.stroke(); };
  const btn = (u, h, r = 9, col = "#e9d9a8") => { g.beginPath(); g.arc(X(u), Y(h), r, 0, 7); g.fillStyle = col; g.fill(); g.stroke(); };
  const tie = (col) => { const e = c.longTie ? 0.22 : 0.5; shape([[0.485, 0.93], [0.515, 0.93], [0.525, 0.88], [0.475, 0.88]], col); shape([[0.478, 0.88], [0.522, 0.88], [0.535, e + 0.05], [0.5, e], [0.465, e + 0.05]], col); };
  g.fillStyle = c.base ?? c.shirt; g.fillRect(0, 0, BW, BH);
  g.strokeStyle = inkc; g.lineWidth = 7; g.lineJoin = g.lineCap = "round";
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
  } else if (kind === "jacket") { // work jacket: lapels, belt + buckle, pocket
    shape([[0.47, 0.98], [0.5, 0.65], [0.53, 0.98]], c.shirt);
    shape([[0.38, 0.98], [0.47, 0.98], [0.5, 0.65], [0.44, 0.78]], c.lapel); shape([[0.62, 0.98], [0.53, 0.98], [0.5, 0.65], [0.56, 0.78]], c.lapel);
    shape([[0, 0.3], [1, 0.3], [1, 0.37], [0, 0.37]], c.belt);
    g.lineWidth = 6; g.strokeRect(X(0.475), Y(0.38), X(0.05), Y(0.29) - Y(0.38)); g.lineWidth = 7;
    for (let k = 0; k < 2; k++) btn(0.5, 0.48 + k * 0.1, 8);
    shape([[0.58, 0.48], [0.66, 0.48], [0.66, 0.56], [0.58, 0.56]], c.lapel);
  } else if (kind === "suit") { // suit: shirt V, tie, lapels, two buttons, a watch chain
    shape([[0.44, 0.98], [0.5, 0.5], [0.56, 0.98]], c.shirt); tie(c.tie);
    shape([[0.36, 0.98], [0.44, 0.98], [0.5, 0.5], [0.42, 0.72]], c.lapel); shape([[0.64, 0.98], [0.56, 0.98], [0.5, 0.5], [0.58, 0.72]], c.lapel);
    btn(0.5, 0.42, 9, c.lapel); btn(0.5, 0.3, 9, c.lapel);
    g.strokeStyle = "#e0b84a"; g.lineWidth = 5; g.beginPath(); g.moveTo(X(0.53), Y(0.36)); g.quadraticCurveTo(X(0.58), Y(0.28), X(0.63), Y(0.37)); g.stroke();
    g.strokeStyle = inkc; g.lineWidth = 7;
  } else if (kind === "office") { // office shirt: collar, tie, ID badge on a lanyard, pocket
    shape([[0.42, 0.98], [0.5, 0.9], [0.47, 0.84]], c.shirt); shape([[0.58, 0.98], [0.5, 0.9], [0.53, 0.84]], c.shirt); tie(c.tie);
    g.lineWidth = 4; g.beginPath(); g.moveTo(X(0.43), Y(0.95)); g.lineTo(X(0.58), Y(0.62)); g.moveTo(X(0.57), Y(0.95)); g.lineTo(X(0.6), Y(0.62)); g.stroke();
    g.lineWidth = 6; shape([[0.56, 0.62], [0.64, 0.62], [0.64, 0.47], [0.56, 0.47]], c.badge ?? "#ffffff");
    g.fillStyle = inkc; g.fillRect(X(0.575), Y(0.6), X(0.045), Y(0.56) - Y(0.6));
    g.lineWidth = 7; shape([[0.37, 0.7], [0.43, 0.7], [0.43, 0.62], [0.37, 0.62]], c.shirt);
    g.lineWidth = 4; g.beginPath(); g.moveTo(X(0), Y(0.12)); g.lineTo(X(1), Y(0.12)); g.stroke();
  } else if (kind === "leather") { // open black leather jacket over a black tee: collar flaps, zips, a sheen
    shape([[0.4, 1], [0.6, 1], [0.6, 0], [0.4, 0]], c.tee ?? "#1a1a1c");
    shape([[0.36, 0.99], [0.42, 0.99], [0.44, 0.8], [0.4, 0.72]], c.lapel ?? "#2a2a2e"); shape([[0.64, 0.99], [0.58, 0.99], [0.56, 0.8], [0.6, 0.72]], c.lapel ?? "#2a2a2e");
    g.strokeStyle = "#8a9098"; g.lineWidth = 5; g.beginPath(); g.moveTo(X(0.4), Y(0.72)); g.lineTo(X(0.4), Y(0.02)); g.moveTo(X(0.6), Y(0.72)); g.lineTo(X(0.6), Y(0.02)); g.stroke();
    g.fillStyle = "rgba(255,255,255,0.16)"; for (const [u, h] of [[0.28, 0.75], [0.7, 0.68]]) g.fillRect(X(u), Y(h), X(0.025), Y(0) - Y(0.35));
    g.strokeStyle = inkc; g.lineWidth = 7;
  } else if (kind === "shirt") { // plain shirt + trousers
    shape([[0, 0], [1, 0], [1, 0.32], [0, 0.32]], c.pants ?? "#3a4150");
    shape([[0.42, 0.98], [0.5, 0.9], [0.47, 0.84]], c.shirt); shape([[0.58, 0.98], [0.5, 0.9], [0.53, 0.84]], c.shirt);
    for (let k = 0; k < 3; k++) btn(0.5, 0.45 + k * 0.14, 7, "#f4efe2");
  } else throw new Error(`no costume "${kind}" (have: ${COSTUMES.join(", ")})`);
}
export const COSTUMES = ["overalls", "vest", "jacket", "suit", "office", "shirt", "leather"];
export const HATS = ["hardhat", "cap", "bowler", "top", "none"];
export const HAIR = ["short", "bun", "swept", "swoop", "none"];
export const GLASSES = ["round", "rect", "sun"];
export const HEADS = { down: 0.32, level: 0, up: -0.3 };

export const PRESETS = {
  miner: { costume: "overalls", shirt: "#e0563b", over: "#3d6fb0", hat: "hardhat", hatColor: "#f2c230" },
  digger: { costume: "vest", shirt: "#f1e6cf", vest: "#2a9d8f", scarf: "#d8433a", hat: "hardhat", hatColor: "#c8432b", face: "grin" },
  foreman: { costume: "jacket", base: "#c8692b", shirt: "#f1e6cf", lapel: "#8a3f16", belt: "#3a2a1f", hat: "hardhat", hatColor: "#e8e4da" },
  boss: { costume: "suit", base: "#2f3a4f", shirt: "#f4f1ea", tie: "#c0392b", lapel: "#222b3b", hat: "none", hair: "short" },
  tycoon: { costume: "suit", base: "#5b2a32", shirt: "#f4f1ea", tie: "#e0b84a", lapel: "#3d1a20", hat: "top", hatColor: "#1d1a18" },
  office: { costume: "office", shirt: "#dfe9f5", tie: "#3b5f9a", hat: "none", hair: "short" },
  clerk: { costume: "office", shirt: "#f2efe6", tie: "#8f2f3f", hat: "none", hair: "bun" },
  worker: { costume: "shirt", shirt: "#9bb7d4", pants: "#3a4150", hat: "cap", hatColor: "#3d6fb0" },
  gent: { costume: "suit", base: "#6b5a46", shirt: "#f4f1ea", tie: "#2a5d4a", lapel: "#4a3d2f", hat: "bowler", hatColor: "#2a2420" },
};

// ---------- the figure ----------
const ARM1 = 0.26, ARM2 = 0.25, LEG1 = 0.24, LEG2 = 0.23, LIMB_R = 0.021;
export function figure(spec = {}) {
  const o = { ...(PRESETS[spec.preset] || PRESETS.miner), ...spec };
  const colors = o;
  const root = new THREE.Group(), upper = new THREE.Group();
  upper.position.y = 0.47; root.add(upper);
  const prof = []; for (let j = 0; j <= 48; j++) { const h = j / 48; prof.push(new THREE.Vector2(Math.max(1e-4, bodyR(h)), h * BODY_H)); }
  const bc = document.createElement("canvas"); bc.width = BW; bc.height = BH; drawCostume(bc.getContext("2d"), o.costume, colors);
  const btex = new THREE.CanvasTexture(bc); btex.colorSpace = THREE.SRGBColorSpace; btex.anisotropy = 8;
  const body = outlined(new THREE.LatheGeometry(prof, 48), toon(0xffffff, { map: btex })); body.rotation.y = Math.PI; upper.add(body);
  const fc = document.createElement("canvas"); fc.width = FW; fc.height = FH;
  const tex = new THREE.CanvasTexture(fc); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const head = outlined(new THREE.SphereGeometry(0.36, 64, 40), toon(0xffffff, { map: tex, emissive: 0x484848, emissiveMap: tex, gradientMap: HEAD_GRAD }));
  head.position.y = 1.15; upper.add(head);
  const hatColor = new THREE.Color(o.hatColor ?? "#2a2420");
  let lamp = null;
  if (o.hat === "hardhat") { // dome + brim + headlamp
    const g = new THREE.Group(); g.position.set(0, 0.1, -0.02); g.rotation.x = -0.16; head.add(g);
    g.add(outlined(new THREE.SphereGeometry(0.37, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), toon(hatColor)));
    g.add(outlined(new THREE.CylinderGeometry(0.45, 0.45, 0.03, 40), toon(hatColor)));
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.07, 20), ink); l.rotation.x = Math.PI / 2; l.position.set(0, 0.2, 0.33); g.add(l);
    lamp = new THREE.Mesh(new THREE.CircleGeometry(0.05, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 0.9, 0.75) }));
    lamp.position.set(0, 0.2, 0.368); g.add(lamp);
  } else if (o.hat === "cap") {
    const g = new THREE.Group(); g.position.set(0, 0.08, 0); g.rotation.x = -0.1; head.add(g);
    g.add(outlined(new THREE.SphereGeometry(0.368, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), toon(hatColor)));
    const visor = outlined(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 24, 1, false, -Math.PI / 2, Math.PI), toon(hatColor), OUT_S);
    visor.position.set(0, 0.01, 0.3); visor.scale.set(1.2, 1, 1); g.add(visor);
  } else if (o.hat === "bowler" || o.hat === "top") {
    const g = new THREE.Group(); g.position.set(0, 0.26, 0); g.rotation.x = -0.08; head.add(g);
    g.add(outlined(new THREE.CylinderGeometry(0.4, 0.4, 0.025, 40), toon(hatColor)));
    const crown = o.hat === "top" ? outlined(new THREE.CylinderGeometry(0.25, 0.27, 0.42, 32), toon(hatColor))
      : outlined(new THREE.SphereGeometry(0.27, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), toon(hatColor));
    crown.position.y = o.hat === "top" ? 0.21 : 0.01; g.add(crown);
  } else if (o.hat !== "none" && o.hat != null) throw new Error(`no hat "${o.hat}" (have: ${HATS.join(", ")})`);
  if (o.hair && !HAIR.includes(o.hair)) throw new Error(`no hair "${o.hair}" (have: ${HAIR.join(", ")})`);
  if ((o.hat === "none" || o.hat == null) && o.hair !== "none") { // a flat dark hair cap (§2)
    const hc = toon(new THREE.Color(o.hairColor ?? "#2b2420"));
    const cap = outlined(new THREE.SphereGeometry(0.372, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.38), hc, OUT_S);
    cap.rotation.x = -0.35; head.add(cap);
    if (o.hair === "bun") { const b = outlined(new THREE.SphereGeometry(0.11, 16, 12), hc, OUT_S); b.position.set(0, 0.3, -0.24); head.add(b); }
    if (o.hair === "swept") { // a raised front swept back over the crown
      const q = outlined(new THREE.SphereGeometry(0.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), hc, OUT_S); q.scale.set(1.02, 0.42, 1.05); q.position.set(0, 0.25, 0.02); q.rotation.x = -0.25; head.add(q);
    }
    if (o.hair === "swoop") { // a big swoop over the forehead, swept to one side
      const q = outlined(new THREE.SphereGeometry(0.3, 24, 12), hc, OUT_S); q.scale.set(1.25, 0.42, 0.85); q.position.set(0.05, 0.27, 0.12); q.rotation.set(-0.35, 0, -0.18); head.add(q);
      const back = outlined(new THREE.SphereGeometry(0.3, 24, 12), hc, OUT_S); back.scale.set(1.2, 0.5, 1); back.position.set(0, 0.2, -0.12); head.add(back);
    }
  }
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
  root.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  root.userData = { upper, head, armR: arm(-1), armL: arm(1), legR: leg(-1), legL: leg(1), g: fc.getContext("2d"), tex, skin: o.skin ?? "#fbf8f2", glasses: o.glasses ?? null, face: null, lamp };
  setFace(root, o.face ?? "smile");
  return root;
}
// mouth: a spoken shape (tools/lips.js) drawn over the expression's mouth while the actor talks; null or "X" = its own
export function setFace(f, kind, mouth = null) {
  const u = f.userData, key = mouth && mouth !== "X" ? kind + ":" + mouth : kind; if (u.face === key) return;
  drawFace(u.g, kind, u.skin, mouth, u.glasses); u.tex.needsUpdate = true; u.face = key;
}

// arm = [swing x (neg = forward), spread z (outward), elbow (neg = forearm forward)]
export function rig(f, { walk = 0, amp = 0, lean = 0, bob = 0, armR, armL, hip, knee, drop = 0 } = {}) {
  const u = f.userData, s = Math.sin(walk), c = Math.cos(walk);
  u.legL.p.rotation.x = hip ?? -amp * s; u.legR.p.rotation.x = hip ?? amp * s;
  u.legL.mid.rotation.x = knee ?? amp * 1.3 * Math.max(0, c); u.legR.mid.rotation.x = knee ?? amp * 1.3 * Math.max(0, -c); // knee lifts on the forward swing
  u.upper.rotation.x = lean; u.upper.position.y = 0.47 + bob - drop;
  u.legL.p.position.y = u.legR.p.position.y = 0.5 - drop;
  const set = (a, v, side) => {
    const [x, z, el] = v; // z = outward spread; clamped so the arm can never sink into the torso
    a.p.rotation.set(x, 0, side * Math.max(z, 0.2));
    a.mid.rotation.x = el ?? -0.25;
  };
  set(u.armR, armR ?? [amp * s * 0.9, 0.24, -0.35], -1); set(u.armL, armL ?? [-amp * s * 0.9, 0.24, -0.35], 1);
}

// Poses: a function of the figure and time (t: video seconds, lt: seconds since the pose began). Every pose keeps
// the constant idle bob (§2 acting). `moving`: the director moves the figure (walk/run cycle the legs only then).
const bob1 = (t) => 0.012 * Math.sin(t * Math.PI * 2);
const SEAT = 0.03; // how far a sitting figure's hips drop (seat height ~0.47)
export const POSES = {
  idle: (f, { t }) => rig(f, { bob: bob1(t), armR: [0.02, 0.24, -0.3], armL: [0.02, 0.24, -0.3] }),
  walk: (f, { t }) => { const ph = t * 7.2; rig(f, { walk: ph, amp: 0.45, bob: 0.03 * Math.abs(Math.sin(ph)) }); },
  run: (f, { t }) => { const ph = t * 14; rig(f, { walk: ph, amp: 0.9, lean: 0.25, bob: 0.06 * Math.abs(Math.sin(ph)), armR: [0.9 * Math.sin(ph), 0.3, -1.3], armL: [-0.9 * Math.sin(ph), 0.3, -1.3] }); },
  panicRun: (f, { t }) => { const ph = t * 17; rig(f, { walk: ph, amp: 0.9, lean: 0.28, bob: 0.06 * Math.abs(Math.sin(ph)), armR: [0, 2.6 + 0.5 * Math.sin(t * 25), -0.4], armL: [0, 2.6 + 0.5 * Math.sin(t * 25 + 1.5), -0.4] }); },
  laugh: (f, { t }) => { const ph = t * 13; rig(f, { lean: -0.16 + 0.04 * Math.sin(ph), bob: 0.03 * Math.abs(Math.sin(ph)), armR: [-0.4, 0.35, -1.2], armL: [-0.4, 0.35, -1.2] }); f.userData.head.rotation.x = -0.18 + 0.06 * Math.sin(ph); },
  point: (f, { t }) => rig(f, { bob: bob1(t), armR: [-1.45, 0.25, -0.1], armL: [0.02, 0.24, -0.3] }),
  shock: (f, { t, lt }) => rig(f, { bob: 0.008 * Math.sin(t * 60), lean: -0.08 * ease(lt / 0.15), armR: [-0.35, 0.55, -0.6], armL: [-0.35, 0.55, -0.6] }),
  flail: (f, { t }) => rig(f, { bob: 0.03 * Math.abs(Math.sin(t * 20)), armR: [0, 2.5 + 0.3 * Math.sin(t * 22), -0.3], armL: [0, 2.5 + 0.3 * Math.sin(t * 22 + 1), -0.3] }),
  swing: (f, { lt }) => { const sw = (lt * 0.9) % 1, k = sw < 0.7 ? ease(sw / 0.7) : 1 - ease((sw - 0.7) / 0.3); rig(f, { armR: [-2.7 + 2.0 * k, 0.2, -0.2], armL: [-2.7 + 2.0 * k, 0.2, -0.2], lean: 0.15 * k }); },
  wave: (f, { t }) => rig(f, { bob: bob1(t), armR: [0, 2.3, -0.5 + 0.45 * Math.sin(t * 10)], armL: [0.02, 0.24, -0.3] }),
  cheer: (f, { t }) => rig(f, { bob: 0.04 * Math.abs(Math.sin(t * 8)), armR: [0, 2.6, -0.2], armL: [0, 2.6, -0.2] }),
  shrug: (f, { t }) => rig(f, { bob: bob1(t), armR: [-0.2, 0.75, -1.9], armL: [-0.2, 0.75, -1.9] }),
  handsHips: (f, { t }) => rig(f, { bob: bob1(t), armR: [0.35, 0.95, -1.7], armL: [0.35, 0.95, -1.7] }),
  think: (f, { t }) => rig(f, { bob: bob1(t), armR: [-0.85, 0.4, -2.25], armL: [-0.2, 0.5, -1.4] }),
  phone: (f, { t }) => rig(f, { bob: bob1(t), armR: [-0.35, 0.75, -2.6], armL: [0.02, 0.24, -0.3] }),
  carry: (f, { t }) => rig(f, { bob: bob1(t), armR: [-1.1, 0.28, -0.5], armL: [-1.1, 0.28, -0.5] }),
  slump: (f, { t }) => { rig(f, { bob: bob1(t) * 0.5, lean: 0.28, armR: [0.05, 0.2, -0.1], armL: [0.05, 0.2, -0.1] }); f.userData.head.rotation.x = 0.3; },
  sit: (f, { t }) => rig(f, { bob: bob1(t) * 0.5, drop: SEAT, hip: -1.5, knee: 1.5, armR: [-0.7, 0.3, -0.9], armL: [-0.7, 0.3, -0.9] }),
  type: (f, { t }) => rig(f, { drop: SEAT, hip: -1.5, knee: 1.5, lean: 0.08, armR: [-1.15, 0.3, -0.55 + 0.08 * Math.sin(t * 19)], armL: [-1.15, 0.3, -0.55 + 0.08 * Math.sin(t * 17 + 1)] }),
  feetUp: (f, { t }) => rig(f, { bob: bob1(t) * 0.4, drop: SEAT, hip: -1.75, knee: 0.15, lean: -0.3, armR: [-0.6, 0.4, -1.3], armL: [-0.6, 0.4, -1.3] }),
};
export const MOVING = { walk: 1, run: 1, panicRun: 1 };
