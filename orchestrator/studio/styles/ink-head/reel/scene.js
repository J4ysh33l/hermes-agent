// Director for ink-head reels: builds the worlds, cast and props that shots.json names (no story code here), then
// renders frame i as a pure function of i (window.renderFrame(i) / grabFrame(i)). The library is in lib/ (the kit's
// rig, faces, painted costumes, sets and props from the stickfigure-explainer-kit, ../references/kit-demo/scene.js);
// the shared look (reel/look/toon.js: toon ramp, welded inverted hulls) and post (reel/look/post.js: bloom + optional
// DOF + ACES in one EffectPass); cut times are script-line refs (../../tools/timing.js); captions break as Path 1's.
//
// shots.json (README.md has every option):
//   { "world": "mine" | "worlds": {"mine": "mine", "work": {"type": "office"}},
//     "cast": {"hero": {"preset": "miner", "face": "smile"}, ...},
//     "props": [{"type": "cart", "pos": "cart", "world": "mine"}],
//     "shots": [{ "name", "cut", "world", "grade", "in": "fade", "move": "PUSH_IN", "from", "look", "to", "lookTo", "fov",
//                 "actors": {"hero": {"pos": "mouth", "to": [0,0,-6], "pose": "walk", "face": "smile",
//                                     "hold": {"left": "cage", "right": "pick"},
//                                     "then": [{"at": {"line": "l5", "word": "ran"}, "pose": "panicRun", "to": [...]}]}},
//                 "props": [{"type": "cage", "pos": "hook", "dieAt": {...}}], "fx": {"gas": {...}} }] }
import * as THREE from "three";
import { makePost } from "../../../reel/look/post.js";
import { refTime } from "../../tools/timing.js";
import { pages } from "../../tools/captions.js";
import { V, clamp01, ease } from "./lib/core.js";
import { figure, setFace, POSES, MOVING, HEADS, PRESETS } from "./lib/figure.js";
import { WORLDS } from "./lib/sets.js";
import { PROPS } from "./lib/props.js";
import { cameraPose, MOVES } from "./lib/camera.js";
import { gas as makeGas, speedLines } from "./lib/fx.js";
import { heads, blocking } from "../../tools/probe.js";
import { cues, mouthAt } from "../../tools/lips.js";
import { customOf, guarded, anyAnchor, seeded, canvasOf } from "../../tools/custom.js";
import * as CORE from "./lib/core.js";
import { SET_KIT } from "./lib/sets.js";

const DOC = window.__SHOTS || { shots: [] };
const W = 1080, H = 1920, FPS = 30, VO_OFFSET = DOC.voOffset ?? 0.3, SC = window.__SCALE || 1, RW = Math.round(W * SC), RH = Math.round(H * SC);
const XF = 0.27, WHIP_OUT = 0.1, WHIP_IN = 0.17; // crossfade 8 f, whip-pan 3 f out + 5 f in
const TRANSITIONS = ["cut", "fade", "whip", "flash"];
let DURATION = 15;

// ---------- renderer / post ----------
const glCanvas = document.createElement("canvas");
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(RW, RH, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0c0806);
scene.fog = new THREE.Fog(0x2a1a10, 3, 20);
const camera = new THREE.PerspectiveCamera(45, W / H, 0.05, 900);
const post = makePost(renderer, scene, camera, { exposure: 1.25, bloom: { intensity: 0.5, radius: 0.6, threshold: 1.2 } });
// soft camera-side fill so ink-head characters stay readable in any set (the kit's lesson; its copy never added it)
const fill = new THREE.DirectionalLight(0xd6e2ff, 1.25);
scene.add(fill, fill.target);

// ---------- custom sets and props (README "Custom sets and props"): built from shots.json's "custom" modules ----------
// the kit a custom build(kit, o) gets: THREE, the look (toon materials, ink outlines), textures, the set helpers, the
// library props, a seeded random; never document/window (reel/custom.py refuses code that reaches for them)
const KIT = { THREE, scene, ...CORE, ...SET_KIT, PROPS, L: CORE.look(true), rand: seeded, canvas: (w, h, draw, rep) => canvasOf(THREE, w, h, draw, rep) };
const anchorOf = (a) => (Array.isArray(a) ? { pos: a, rot: 0 } : { pos: a.pos, rot: a.rot ?? 0 });
const ALL_WORLDS = { ...WORLDS }, ALL_PROPS = { ...PROPS };
for (const [name, c] of customOf(DOC, "world")) {
  const fb = WORLDS[c.fallback] ? c.fallback : "office";
  ALL_WORLDS[name] = guarded(name, "world", (build, sc, o) => {
    const group = new THREE.Group(), got = build({ ...KIT, group }, o) || {};
    const g = got.group ?? group;
    if (!g?.isObject3D) throw new Error("build() must return {group, anchors}");
    const anchors = Object.fromEntries(Object.entries(got.anchors || {}).map(([k, a]) => [k, anchorOf(a)]));
    if (!Object.keys(anchors).length) throw new Error("the set has no anchors");
    return { group: g, look: "B", anchors, grade: got.grade ?? "office", grades: got.grades ?? SET_KIT.lights(sc, g, got.light || {}),
      post: got.post ?? { bloom: 0, exposure: 1.1 }, update: got.update ?? (() => {}) };
  }, (sc, o) => anyAnchor(WORLDS[fb](sc, o)));
}
for (const [name, c] of customOf(DOC, "prop")) {
  ALL_PROPS[name] = guarded(name, "prop", (build, o) => {
    const got = build(KIT, o);
    if (!got?.isObject3D) throw new Error("build() must return an Object3D");
    got.traverse((x) => { if (x.isMesh) { x.castShadow = true; x.receiveShadow = true; } });
    return got;
  }, (o) => (PROPS[c.fallback] ? PROPS[c.fallback](o) : new THREE.Group()));
}

// ---------- worlds ----------
const worldSpecs = DOC.worlds || { main: DOC.world || "mine" };
const worlds = {};
for (const [name, spec] of Object.entries(worldSpecs)) {
  const o = typeof spec === "string" ? { type: spec } : spec;
  if (!ALL_WORLDS[o.type]) throw new Error(`world ${name}: no world type "${o.type}" (have: ${Object.keys(ALL_WORLDS).join(", ")})`);
  worlds[name] = ALL_WORLDS[o.type](scene, o);
  worlds[name].group.visible = false; scene.add(worlds[name].group);
}
const firstWorld = Object.keys(worlds)[0];
const worldOf = (s) => {
  const n = s.world ?? firstWorld;
  if (!worlds[n]) throw new Error(`shot "${s.name}": world "${n}" is not one of the document's worlds (${Object.keys(worlds).join(", ")})`);
  return worlds[n];
};

// points: [x,y,z] | anchor name | {"anchor", "offset"} | {"actor", "offset", "part"} (actor: where it is at time t)
const PARTS = { head: 1.62, body: 0.95, hand: 1.0, feet: 0.05 };
function point(p, w, actorAt, what) {
  if (p == null) return null;
  if (Array.isArray(p)) return V(...p);
  if (typeof p === "string") p = { anchor: p };
  let base;
  if (p.anchor != null) {
    const a = w.anchors[p.anchor];
    if (!a) throw new Error(`${what}: no anchor "${p.anchor}" in this world (have: ${Object.keys(w.anchors).join(", ")})`);
    base = V(...a.pos);
  } else if (p.actor != null) {
    if (!actorAt) throw new Error(`${what}: an actor point is only allowed in a shot`);
    base = actorAt(p.actor).add(V(0, PARTS[p.part ?? "head"] ?? 0, 0));
  } else throw new Error(`${what}: a point is [x, y, z], an anchor name, {"anchor", "offset"} or {"actor", "offset"}`);
  return p.offset ? base.add(V(...p.offset)) : base;
}

// ---------- cast ----------
const cast = {};
for (const [name, spec] of Object.entries(DOC.cast || {})) {
  if (spec.preset && !PRESETS[spec.preset]) throw new Error(`cast ${name}: no preset "${spec.preset}" (have: ${Object.keys(PRESETS).join(", ")})`);
  const f = figure(spec); f.visible = false; scene.add(f);
  if (spec.scale) f.scale.setScalar(spec.scale);
  cast[name] = { spec, f };
}

// ---------- props: top level (in a world, always there), per shot (only in that shot), held (per actor and hand) ----------
const makeProp = (spec, w, what) => {
  if (!ALL_PROPS[spec.type]) throw new Error(`${what}: no prop "${spec.type}" (have: ${Object.keys(ALL_PROPS).join(", ")})`);
  const o = ALL_PROPS[spec.type]({ ...spec, look: w?.look });
  if (spec.chain) { // hung from the ceiling on a chain this long (cages, lamps)
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, spec.chain, 6), new THREE.MeshStandardMaterial({ color: 0xc9a040, metalness: 0.75, roughness: 0.45 }));
    c.position.y = 0.14 + spec.chain / 2; o.add(c);
  }
  if (spec.scale) o.scale.setScalar(spec.scale);
  return o;
};
const place = (o, spec, w, what, actorAt) => {
  const p = point(spec.pos ?? [0, 0, 0], w, actorAt, what); o.position.copy(p);
  o.rotation.y = spec.rot ?? 0;
};
const worldProps = (DOC.props || []).map((spec, n) => {
  const w = worlds[spec.world ?? firstWorld];
  if (!w) throw new Error(`prop ${n}: world "${spec.world}" is not one of the document's worlds`);
  const o = makeProp(spec, w, `prop ${n}`); place(o, spec, w, `prop ${n}`); w.group.add(o);
  return { spec, o };
});
const held = new Map(); // "actor/side/type" → object
const heldObj = (actor, side, type) => {
  const key = `${actor}/${side}/${type}`;
  if (!held.has(key)) { const o = makeProp({ type }, null, `actor ${actor} hold`); o.visible = false; scene.add(o); held.set(key, o); }
  return held.get(key);
};
const gasFx = makeGas(scene);

// ---------- shots ----------
const SHOTS = (DOC.shots || []).map((s, n) => ({ ...s, n, name: s.name || `shot ${n}` }));
let WORDS = [], CHUNKS = [], LIPS = [];
const at = (ref, what) => { try { return refTime(WORDS, ref, VO_OFFSET); } catch (e) { throw new Error(`${what}: ${e.message}`); } };
// a time inside a shot: a script ref, or a number = a fraction of the shot (0..1)
const timeIn = (s, v, what) => (v == null ? null : typeof v === "number" ? s.start + v * (s.end - s.start) : at(v, what));

// an actor's state at t: the shot's spec with each "then" change that has happened applied in order
// (since: when the current pose began, so a swing cycle or a shock jolt starts on its word)
function actorState(s, name, t) {
  const a = s.actors[name];
  let st = { ...a, since: s.start };
  for (const ch of a._then) { if (t < ch.t) break; st = { ...st, ...ch.spec, since: ch.spec.pose ? ch.t : st.since }; }
  return st;
}
// where an actor stands at t (no rig) and which way its path goes: segments from "pos" to "to", then each "then"
// change with a "to" starts a new one from wherever the actor is. A segment takes dist / speed (m/s), else it spans
// the rest of the shot; it starts at the change (or "toAt").
function actorPos(s, name, t) {
  const a = s.actors[name];
  let base = a._pos, from = a._toAt ?? s.start, to = a._to, speed = a.speed;
  const at = (tt) => {
    if (!to) return { p: base.clone(), dir: null, moving: false };
    const dur = speed ? base.distanceTo(to) / speed : Math.max(0.01, s.end - from), k = (tt - from) / dur;
    return { p: base.clone().lerp(to, clamp01(k)), dir: to.clone().sub(base), moving: k > 0 && k < 1 };
  };
  for (const ch of a._then) {
    if (t < ch.t) break;
    if (ch._to === undefined) { speed = ch.spec.speed ?? speed; continue; }
    base = at(ch.t).p; from = ch._toAt ?? ch.t; to = ch._to; speed = ch.spec.speed ?? speed;
  }
  return at(t);
}

const hp = new THREE.Vector3();
const atHand = (obj, hand, q) => {
  hand.updateWorldMatrix(true, false);
  obj.position.setFromMatrixPosition(hand.matrixWorld);
  obj.quaternion.setFromRotationMatrix(hand.matrixWorld); if (q) obj.quaternion.multiply(q);
};
// pose one actor fully at t (rig + face + head), returns its state
function poseActor(s, name, t) {
  const { f, spec } = cast[name], st = actorState(s, name, t), w = worldOf(s);
  const where = actorPos(s, name, t), mv = where.moving;
  f.position.copy(where.p);
  const anchorRot = typeof st.pos === "string" ? w.anchors[st.pos]?.rot : st.pos?.anchor ? w.anchors[st.pos.anchor]?.rot : undefined;
  // facing: given, else along its path (also once arrived), else the anchor's
  f.rotation.y = st.rot ?? (where.dir && where.dir.lengthSq() > 1e-6 ? Math.atan2(where.dir.x, where.dir.z) : anchorRot ?? 0);
  let pose = st.pose ?? (mv ? ((st.speed ?? 0) >= 2.5 ? "run" : "walk") : "idle");
  if (mv && pose === "idle") pose = "walk";
  if (!POSES[pose]) throw new Error(`shot "${s.name}" actor ${name}: no pose "${pose}"`);
  const u = f.userData; u.head.rotation.set(0, 0, 0);
  POSES[pose](f, { t, lt: t - st.since, moving: !!mv });
  if (st.head != null) u.head.rotation.x = typeof st.head === "number" ? st.head : HEADS[st.head] ?? 0;
  if (st.turn != null) u.head.rotation.y = st.turn;
  setFace(f, st.face ?? spec.face ?? "smile", st.talk ? mouthAt(LIPS, t - VO_OFFSET) : null); // "talk": lip sync to the voice
  f.updateMatrixWorld(true);
  return { st, pose };
}

function applyState(t, si, whipYaw = 0) {
  const s = SHOTS[si], lt = t - s.start, u = (t - s.start) / (s.end - s.start), w = worldOf(s);
  CUR = s;
  for (const x of Object.values(worlds)) x.group.visible = x === w;
  const grade = s.grade ?? DOC.grade ?? w.grade;
  if (!w.grades[grade]) throw new Error(`shot "${s.name}": the ${grade} grade is not available in this world (have: ${Object.keys(w.grades).join(", ")})`);
  w.grades[grade](); w.update(t);
  post.bloom.intensity = s.bloom ?? w.post.bloom;
  // cast and what they hold
  for (const { f } of Object.values(cast)) f.visible = false;
  for (const o of held.values()) o.visible = false;
  for (const name of Object.keys(s.actors)) {
    const { f } = cast[name]; f.visible = true;
    const a = s.actors[name];
    const { st, pose } = poseActor(s, name, t);
    for (const [side, h] of Object.entries(st.hold || {})) {
      const type = typeof h === "string" ? h : h.type, o = heldObj(name, side, type), hand = f.userData[side === "left" ? "armL" : "armR"].hand;
      o.visible = true;
      const dropT = a._drop?.[side];
      if (dropT != null && t >= dropT) { // let go: it falls from where the hand was and lies flat
        if (!a._dropAt) a._dropAt = {};
        if (!a._dropAt[side]) { poseActor(s, name, dropT); f.userData[side === "left" ? "armL" : "armR"].hand.getWorldPosition(hp); a._dropAt[side] = hp.clone(); poseActor(s, name, t); }
        const p0 = a._dropAt[side], ft = t - dropT, fall = clamp01(ft / 0.38);
        o.position.set(p0.x, Math.max(o.userData.floorY ?? 0.05, p0.y - 4.3 * ft * ft), p0.z);
        o.rotation.set(Math.PI - (Math.PI / 2) * ease(fall), 0.3, 0);
      } else if (o.userData.held === "hang") { atHand(o, hand); o.quaternion.identity(); o.rotation.z = (o.userData.swing ?? 0.04) * Math.sin(t * 3.6); }
      else atHand(o, hand, pose === "swing" ? o.userData.swingGrip : pose === "shock" || pose === "slump" ? o.userData.hangGrip ?? o.userData.grip : o.userData.grip);
      o.userData.update?.(t, { dieAt: a._holdDie?.[side] });
    }
  }
  // props
  for (const x of SHOTS) for (const p of x._props) p.o.visible = x === s;
  for (const p of s._props) p.o.userData.update?.(t, { dieAt: p.dieAt });
  for (const p of worldProps) p.o.userData.update?.(t, { dieAt: p.dieAt });
  // fx
  if (s.fx?.gas) gasFx.update(t, t - (s._gasAt ?? s.start), s.fx.gas); else gasFx.hide();
  // camera
  const c = cameraPose(s._cam, clamp01(u), lt, t, s._follow);
  camera.position.copy(c.pos);
  const look = c.look.clone().sub(c.pos).applyAxisAngle(V(0, 1, 0), whipYaw).add(c.pos);
  camera.up.set(0, 1, 0); camera.lookAt(look); if (c.roll) camera.rotateZ((c.roll * Math.PI) / 180);
  camera.fov = c.fov; camera.updateProjectionMatrix();
  fill.position.copy(camera.position).add(V(-1.5, 2, 0)); fill.target.position.copy(look);
  // DOF only where a shot asks (MACRO asks by default), never in Look B
  const dof = w.look === "A" && (s.dof ?? s.move === "MACRO");
  post.setDof(!!dof, dof && { focus: camera.position.distanceTo(s._focus ?? look), range: dof.range ?? 2.3, bokeh: (dof.bokeh ?? 3) * SC });
}

// ---------- 2D overlays ----------
const out = document.getElementById("out"), ctx = out.getContext("2d");
out.width = RW; out.height = RH; // 2D overlays draw in 1080x1920 space (setTransform below)
function drawShot(t, si, { alpha = 1, whipYaw = 0, smear = 0 } = {}) {
  applyState(t, si, whipYaw);
  post.render();
  ctx.save(); ctx.globalAlpha = alpha;
  if (smear > 0) { // directional motion blur: running average of shifted copies
    const N = 10, span = 320 * smear;
    for (let k = 0; k < N; k++) { ctx.globalAlpha = alpha / (k + 1); ctx.drawImage(glCanvas, (k / (N - 1) - 0.5) * span, 0, W, H); }
  } else ctx.drawImage(glCanvas, 0, 0, W, H);
  ctx.restore();
}
function vignette() {
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.62);
  g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.38)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
// captions: 1–3 word cards, instant swap, white + black stroke, centred at 70 % height; "emphasis" words in red.
// The words on each card follow Path 1's rules (tools/captions.js `pages`), so both paths break alike.
const EMPH = new Set((DOC.emphasis || []).map((w) => String(w).toLowerCase()));
const norm = (w) => w.toLowerCase().replace(/[^a-z0-9']/g, "");
const chunk = (words) => pages(words, DOC.captions?.words ?? 3).map((p) => ({ words: p.map((w) => w.w), t: p[0].t }));
// a card wider than the safe width (90 % of the frame) is drawn smaller to fit: no word ever runs off the screen
const captionFit = (width) => Math.min(1, (W * 0.9) / width);
function drawCaption(t) {
  if (DOC.captions === false) return;
  const now = t - VO_OFFSET; let c = null;
  for (const k of CHUNKS) if (k.t <= now) c = k;
  if (!c) return;
  ctx.save(); ctx.font = '800 92px "Montserrat"'; ctx.textBaseline = "alphabetic"; ctx.lineJoin = "round";
  const gap = ctx.measureText(" ").width, widths = c.words.map((w) => ctx.measureText(w).width);
  const line = widths.reduce((a, b) => a + b, 0) + gap * (c.words.length - 1);
  const fit = captionFit(line + 15);  // the stroke reaches past the letters on both sides
  ctx.translate(W / 2, H * 0.7); ctx.scale(fit, fit);
  let x = -line / 2;
  c.words.forEach((word, k) => {
    ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = 10; ctx.shadowOffsetY = 5;
    ctx.lineWidth = 15; ctx.strokeStyle = "#000"; ctx.strokeText(word, x, 0);
    ctx.shadowColor = "transparent"; ctx.fillStyle = EMPH.has(norm(word)) ? "#ff4d3d" : "#fff"; ctx.fillText(word, x, 0);
    x += widths[k] + gap;
  });
  ctx.restore();
}

window.renderFrame = (i) => {
  const t = i / FPS, si = shotAt(t), s = SHOTS[si], lt = t - s.start, next = SHOTS[si + 1];
  ctx.setTransform(SC, 0, 0, SC, 0, 0); ctx.clearRect(0, 0, W, H);
  const tin = s.in ?? "fade";
  if (si > 0 && tin === "fade" && lt < XF) { drawShot(t, si - 1); drawShot(t, si, { alpha: ease(lt / XF) }); }
  else if (tin === "whip" && lt < WHIP_IN) { const k = 1 - lt / WHIP_IN; drawShot(t, si, { whipYaw: 0.7 * k * k, smear: k }); }
  else if (next && next.in === "whip" && next.start - t < WHIP_OUT) { const k = 1 - (next.start - t) / WHIP_OUT; drawShot(t, si, { whipYaw: -0.7 * k * k, smear: k }); }
  else drawShot(t, si);
  if (s._lines != null && t >= s._lines) speedLines(ctx, i, clamp01((t - s._lines) / 0.1), W, H);
  vignette();
  if (tin === "flash" && lt < 3 / FPS) { ctx.fillStyle = `rgba(255,255,255,${0.85 - lt * FPS * 0.3})`; ctx.fillRect(0, 0, W, H); }
  drawCaption(t);
};
window.grabFrame = (i, q = 0.93) => { window.renderFrame(i); return out.toDataURL("image/jpeg", q); };
// the safe-area probe for the frame just rendered: caption text rows (baseline 0.70, 92 px) and each head on screen
// and the blocking checks (hidden heads, backs to the camera) for the actors of the shot on screen
let CUR = null;
window.probe = () => ({ band: DOC.captions === false ? null : [0.65, 0.72],
  heads: heads(camera, Object.entries(cast).map(([name, { f }]) => ({ name, head: f.userData.head, r: 0.36 }))),
  blocking: blocking(camera, scene, Object.entries(cast).filter(([n]) => CUR?.actors?.[n]).map(([name, { f }]) =>
    ({ name, head: f.userData.head, r: 0.36, root: f, back: !!CUR.actors[name].back }))) });
const shotAt = (t) => { let k = 0; for (let i = 0; i < SHOTS.length; i++) if (t >= SHOTS[i].start) k = i; return k; };

// resolve every time, point and prop once the words are known
function prepare() {
  SHOTS.forEach((s) => { s.start = (s.at ?? at(s.cut, `shot ${s.n} "${s.name}" cut`)) + (s.offset ?? 0); });
  SHOTS.forEach((s, i) => (s.end = SHOTS[i + 1] ? SHOTS[i + 1].start : DURATION));
  for (const s of SHOTS) {
    const w = worldOf(s), what = `shot ${s.n} "${s.name}"`;
    if (s.in != null && !TRANSITIONS.includes(s.in)) throw new Error(`${what}: no transition "${s.in}" (have: ${TRANSITIONS.join(", ")})`);
    if (s.move != null && !MOVES[s.move]) throw new Error(`${what}: no move "${s.move}" (have: ${Object.keys(MOVES).join(", ")})`);
    s.actors = s.actors || {};
    for (const [name, a] of Object.entries(s.actors)) {
      if (!cast[name]) throw new Error(`${what}: actor "${name}" is not in the cast (${Object.keys(cast).join(", ") || "none"})`);
      const aw = `${what} actor ${name}`;
      a._pos = point(a.pos ?? [0, 0, 0], w, null, aw); a._to = a.to ? point(a.to, w, null, aw) : null;
      a._toAt = a.toAt != null ? timeIn(s, a.toAt, `${aw} toAt`) : null;
      const then = [...(a.then || [])];
      if (a.faceTo) then.push({ at: a.faceAt ?? 0.5, face: a.faceTo });
      if (a.poseTo) then.push({ at: a.poseAt ?? 0.5, pose: a.poseTo });
      a._then = then.map((ch, k) => {
        const { at: when, ...spec } = ch, t = timeIn(s, when ?? 0, `${aw} then ${k}`);
        return { t, spec, _to: spec.to ? point(spec.to, w, null, `${aw} then ${k}`) : undefined, _toAt: spec.toAt != null ? timeIn(s, spec.toAt, `${aw} then ${k} toAt`) : null };
      }).sort((x, y) => x.t - y.t);
      for (const [side, h] of Object.entries(a.hold || {})) {
        if (!["left", "right"].includes(side)) throw new Error(`${aw}: hold is {"left" | "right": prop}`);
        const type = typeof h === "string" ? h : h.type;
        if (!PROPS[type]) throw new Error(`${aw}: no prop "${type}" to hold (have: ${Object.keys(PROPS).join(", ")})`);
        if (h.dropAt != null) (a._drop ??= {})[side] = timeIn(s, h.dropAt, `${aw} hold ${side} dropAt`);
        if (h.dieAt != null) (a._holdDie ??= {})[side] = timeIn(s, h.dieAt, `${aw} hold ${side} dieAt`);
      }
    }
    const actorAt = (name) => { if (!s.actors[name]) throw new Error(`${what}: camera points at actor "${name}", who is not in this shot`); return actorPos(s, name, s.start).p; };
    s._props = (s.props || []).map((spec, k) => {
      const o = makeProp(spec, w, `${what} prop ${k}`); place(o, spec, w, `${what} prop ${k}`, actorAt); o.visible = false; scene.add(o);
      return { spec, o, dieAt: spec.dieAt != null ? timeIn(s, spec.dieAt, `${what} prop ${k} dieAt`) : undefined };
    });
    // the camera: FOLLOW's from/look are offsets from the followed actor
    const follow = s.move === "FOLLOW";
    if (follow && !s.actors[s.follow]) throw new Error(`${what}: FOLLOW needs "follow": an actor in this shot`);
    const P = (p, k) => (p == null ? null : follow ? V(...p) : point(p, w, actorAt, `${what} ${k}`));
    if (s.from == null || s.look == null) throw new Error(`${what}: the camera needs "from" and "look"`);
    s._cam = { ...s, from: P(s.from, "from"), look: P(s.look, "look"), to: P(s.to, "to"), lookTo: P(s.lookTo, "lookTo") };
    s._follow = follow ? (t) => actorPos(s, s.follow, t).p : null;
    s._focus = s.focus ? point(s.focus, w, actorAt, `${what} focus`) : null;
    s._gasAt = s.fx?.gas?.at != null ? timeIn(s, s.fx.gas.at, `${what} fx gas at`) : null;
    s._lines = s.fx?.speedLines == null ? null : s.fx.speedLines === true ? s.start : timeIn(s, s.fx.speedLines, `${what} fx speedLines`);
  }
  for (const p of worldProps) if (p.spec.dieAt != null) p.dieAt = at(p.spec.dieAt, "prop dieAt");
}

window.ready = (async () => {
  WORDS = window.__WORDS || await (await fetch("./audio/words.json")).json();
  LIPS = cues(WORDS);
  if (!SHOTS.length) throw new Error("shots.json has no shots");
  const last = WORDS.at(-1);
  DURATION = DOC.duration ?? (last ? last.t + VO_OFFSET + 1.1 + (DOC.tail ?? 0) : 5); // as reel/check.py
  prepare();
  CHUNKS = chunk(WORDS);
  window.FRAMES = Math.round(DURATION * FPS);
  window.META = { fps: FPS, duration: DURATION, chunks: CHUNKS.map((c) => c.words.join(" ")),
    shots: (DOC.shots || []).map((spec, k) => ({ ...spec, name: SHOTS[k].name, start: SHOTS[k].start, end: SHOTS[k].end })) };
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
