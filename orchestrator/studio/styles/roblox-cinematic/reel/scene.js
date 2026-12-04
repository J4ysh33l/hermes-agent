// Director for the roblox-cinematic reels: builds the world, cast, giants, vehicles and props that shots.json names
// (no story-specific code here), then renders frame i as a pure function of i (window.grabFrame(i)).
//
// shots.json:
//   { "world": "stiltTown" | {"type": "stiltTown", ...options} | "worlds": {"town": {...}, "bus": {"type": "interior", "room": "bus"}},
//     "cast": {"kid": {"preset": "heroKid"}, "dog": {"type": "dog"}, "folk": {"type": "crowd", "count": 80, ...}},
//     "giants": {"eye": {"type": "eye", "pos": [0,300,-520], "radius": 70, "world": "town"}},  // world: only shown there
//     "vehicles": {"bus": {"type": "schoolBus", "pos": [x,y,z], "rot": 0}},
//     "props": [{"type": "bench", "x": 0, "z": 0}],  "emphasis": ["eye", ...],  "tail": 0,
//     "shots": [{ "name", "cut", "offset", "world", "move", "from", "to", "look", "lookTo", "fov", "grade", "dof", "haze",
//                 "shadow", "state": {...world state}, "actors": {"kid": {...}}, "giants": {"eye": {...}},
//                 "vehicles": {"bus": {...}}, "props": [...shot-only props] }] }
// See README.md for every option.
import { THREE, U, Kit, V3, allMaterials, makeRng } from "./lib/core.js";
import { createEngine } from "./lib/engine.js";
import { createSky, applyGrade } from "./lib/sky.js";
import { gradeOf } from "./lib/grades.js";
import { cameraPose, applyCamera } from "./lib/camera.js";
import { createCaptions } from "./lib/captions.js";
import { avatar, applyActor, dog, animateDog, crowd, setFace } from "./lib/cast.js";
import { GIANTS } from "./lib/giants.js";
import { VEHICLES } from "./lib/vehicles.js";
import { PROPS } from "./lib/props.js";
import { BUILDINGS } from "./lib/buildings.js";
import { WORLDS } from "./lib/world/index.js";
import { refTime } from "../../tools/timing.js";
import { heads, blocking } from "../../tools/probe.js";
import { cues, mouthAt } from "../../tools/lips.js";
import { customOf, guarded, anyAnchor, seeded, canvasOf } from "../../tools/custom.js";
import * as CORE from "./lib/core.js";
import { landscape } from "./lib/world/landscape.js";

const DOC = window.__SHOTS || { shots: [] };
const FPS = 30, VO_OFFSET = DOC.voOffset ?? 0.4, TAIL = 1.1;
const engine = createEngine({ scale: window.__SCALE || 1, msaa: DOC.msaa || 0 });
const expFog = engine.scene.fog, linearFog = new THREE.Fog(0xcde8ff, 700, 2600); // per-grade haze (update())
const { W, H, scene, camera } = engine;
const out = document.getElementById("out"); out.width = W; out.height = H;
const ctx2d = out.getContext("2d");
const sky = createSky(engine);
const C = { engine, scene, sky, camera };

// ---------- custom worlds and props (README "Custom sets and props"): shots.json's "custom" modules ----------
// the kit a custom build(kit, o) gets: THREE, the core (Kit, materials M/solid/mat/texMat, signTex, makeRng, …), the
// library's props and buildings (each fn(kit, {x, z, ry, …})), the landscape, the sky/engine context; never document/window
const KIT = { ...CORE, C, scene, PROPS, BUILDINGS, landscape, rand: seeded, canvas: (w, h, draw, rep) => canvasOf(THREE, w, h, draw, rep) };
const ALL_WORLDS = { ...WORLDS }, CUSTOM_PROPS = {};
for (const [name, c] of customOf(DOC, "world")) {
  const fb = WORLDS[c.fallback] ? c.fallback : "plaza";
  ALL_WORLDS[name] = guarded(name, "world", (build, ctx, o) => {
    const group = new THREE.Group(), got = build({ ...KIT, group }, o) || {};
    const g = got.group ?? group;
    if (!g?.isObject3D) throw new Error("build() must return {group, anchors}");
    const anchors = Object.fromEntries(Object.entries(got.anchors || {}).map(([k, a]) => [k, V3(Array.isArray(a) ? a : a.pos)]));
    if (!Object.keys(anchors).length) throw new Error("the world has no anchors");
    if (!g.parent) scene.add(g);
    return { heightAt: () => 0, haze: 0.0004, bloom: 0.2, update() {}, ...got, group: g, anchors };
  }, (ctx, o) => anyAnchor(WORLDS[fb](ctx, o)));
}
for (const [name, c] of customOf(DOC, "prop")) {
  CUSTOM_PROPS[name] = guarded(name, "prop", (build, k, p) => {
    const o = build(KIT, p);
    if (!o?.isObject3D) throw new Error("build() must return an Object3D");
    o.position.set(p.x || 0, p.y || 0, p.z || 0); o.rotation.y = p.ry || 0; if (p.s) o.scale.setScalar(p.s);
    o.traverse((x) => { if (x.isMesh) { x.castShadow = true; x.receiveShadow = true; } });
    return o;
  }, (k, p) => { const f = PROPS[c.fallback] || BUILDINGS[c.fallback]; if (f) f(k, p); return null; });
}

// ---------- worlds ----------
const worldSpecs = DOC.worlds || { main: DOC.world || "stiltTown" };
const worlds = {};
for (const [name, spec] of Object.entries(worldSpecs)) {
  const o = typeof spec === "string" ? { type: spec } : spec;
  if (!ALL_WORLDS[o.type]) throw new Error(`unknown world type "${o.type}" (have ${Object.keys(ALL_WORLDS).join(", ")})`);
  worlds[name] = ALL_WORLDS[o.type](C, o);
  worlds[name].group.visible = false;
}
const defaultWorld = Object.keys(worlds)[0];

// ---------- cast / giants / vehicles / props ----------
const cast = {};
for (const [name, spec] of Object.entries(DOC.cast || {})) {
  if (spec.type === "dog") cast[name] = { kind: "dog", obj: dog(spec) };
  else if (spec.type === "crowd") cast[name] = { kind: "crowd", c: crowd(spec) };
  else cast[name] = { kind: "avatar", obj: avatar(spec) };
  const o = cast[name].obj || cast[name].c.object; o.visible = false; scene.add(o);
}
const giants = {};
for (const [name, spec] of Object.entries(DOC.giants || {})) giants[name] = { spec, g: GIANTS[spec.type](C, spec) };
const vehicles = {};
for (const [name, spec] of Object.entries(DOC.vehicles || {})) { const v = VEHICLES[spec.type](spec); v.position.set(...(spec.pos || [0, 0, 0])); v.rotation.y = spec.rot || 0; scene.add(v); vehicles[name] = { spec, v }; }
function buildProps(list) {
  const k = new Kit({ chunk: 120 }), extra = [];
  for (const p of list) {
    if (CUSTOM_PROPS[p.type]) { const o = CUSTOM_PROPS[p.type](k, p); if (o) extra.push(o); }
    else if (PROPS[p.type]) PROPS[p.type](k, p); else if (BUILDINGS[p.type]) BUILDINGS[p.type](k, p); else throw new Error(`unknown prop "${p.type}"`);
  }
  const g = k.build(scene);
  for (const o of extra) g.add(o);
  return g;
}
if (DOC.props?.length) buildProps(DOC.props);
let SHOTS = [], LIPS = [];

// ---------- per-frame ----------
const glowMats = () => allMaterials().filter((m) => m.userData?.windowGlow);
let GLOW = [];
const tmp = new THREE.Vector3();
function update(t, i) {
  const si = SHOTS.reduce((a, s, k) => (t >= s.start - 1e-9 ? k : a), 0), shot = SHOTS[si];
  const tl = t - shot.start, u = tl / (shot.end - shot.start);
  U.time.value = t;
  const grade = gradeOf(shot.grade || DOC.grade || "day", shot.gradeOverride);
  applyGrade(engine, sky, grade);
  for (const m of GLOW) m.emissiveIntensity = U.windowGlow.value * m.userData.windowGlow;

  const wname = shot.world || defaultWorld;
  for (const [n, w] of Object.entries(worlds)) w.group.visible = n === wname;
  const world = worlds[wname];
  for (const [k, p] of Object.entries(shotProps)) p.visible = +k === si;

  // actors first (cameras may follow them)
  const pos = {};
  for (const [name, a] of Object.entries(cast)) {
    const spec = shot.actors?.[name];
    if (a.kind === "crowd") { a.c.object.visible = !!spec; if (spec) { a.c.object.position.set(...(spec.offset || [0, 0, 0])); a.c.update(t, spec); } continue; }
    if (a.kind === "dog") { a.obj.visible = !!spec; if (spec) { a.obj.position.set(...spec.pos); a.obj.rotation.y = spec.rot || 0; if (spec.walk) a.obj.position.z += spec.walk * tl; animateDog(a.obj, t, spec); pos[name] = a.obj.position; } continue; }
    applyActor(a.obj, spec ? { ...spec, dur: shot.end - shot.start } : null, t, u);
    if (spec?.talk) setFace(a.obj, spec.faceTo && u >= (spec.faceAt ?? 0.5) ? spec.faceTo : spec.face || "neutral", mouthAt(LIPS, t - VO_OFFSET)); // lip sync
    if (spec) pos[name] = a.obj.position;
  }
  for (const [name, { spec, v }] of Object.entries(vehicles)) {
    const s = shot.vehicles?.[name] ?? {};
    v.visible = s.hidden !== true && (spec.always !== false || !!shot.vehicles?.[name]);
    if (s.pos || spec.pos) v.position.set(...(s.pos || spec.pos)); v.rotation.y = s.rot ?? spec.rot ?? 0;
    const speed = s.speed ?? spec.speed ?? 0;
    if (speed) v.position.add(tmp.set(-Math.sin(v.rotation.y), 0, -Math.cos(v.rotation.y)).multiplyScalar(speed * t));
    v.userData.update?.(t, { speed }); pos[name] = v.position;
  }
  const follow = (name) => (pos[name] ? pos[name].clone() : world.follow ? world.follow(name) : new THREE.Vector3());
  const pose = cameraPose(shot, u, tl, { follow }, t);
  applyCamera(camera, pose);
  sky.update(camera);
  for (const [name, { spec, g }] of Object.entries(giants)) {
    const s = shot.giants?.[name], here = !!s || (spec.world ? (Array.isArray(spec.world) ? spec.world.includes(wname) : spec.world === wname) : true);
    g.update(t, { ...(s ?? {}), dur: shot.end - shot.start, hidden: s?.hidden === true || !here }, u, { camera, grade });
  }
  world.update(t, { ...(shot.state || {}), noWalkers: shot.noWalkers || shot.state?.noWalkers }, { camera, shot, u });

  // haze, shadows, depth of field
  const dist = pose.pos.distanceTo(pose.look);
  // haze: a grade with fogRange (day: the kit's 700–2600) uses linear fog, far away only; others the world's exp haze
  const hz = (grade.haze ?? 1) * (shot.haze ?? 1);
  if (grade.fogRange && world.haze !== 0) {
    if (scene.fog !== linearFog) scene.fog = linearFog;
    linearFog.color.setHex(grade.fog); linearFog.near = grade.fogRange[0] / hz; linearFog.far = grade.fogRange[1] / hz;
  } else {
    if (scene.fog !== expFog) scene.fog = expFog;
    expFog.color.setHex(grade.fog);
    expFog.density = (world.haze ?? 0.0008) * hz;
  }
  const ext = shot.shadow ?? THREE.MathUtils.clamp(dist * 0.9, 14, 260);
  engine.fitShadow(tmp.copy(pose.look).setY(world.heightAt ? world.heightAt(pose.look.x, pose.look.z) : 0), ext);
  const dof = shot.dof ?? (pose.fov <= 42 && dist < 30);
  if (dof) { engine.post.focus = typeof dof === "object" && dof.focus ? (Array.isArray(dof.focus) ? pose.pos.distanceTo(V3(dof.focus)) : dof.focus) : dist; engine.post.aperture = typeof dof === "object" ? dof.aperture ?? 0.9 : 0.9; }
  else engine.post.aperture = 0;
  engine.bloom.strength = shot.bloom ?? world.bloom ?? grade.bloom?.[0] ?? 0.32;
  engine.bloom.threshold = grade.bloom?.[1] ?? 0.92;
  camera.near = dist < 20 ? 0.2 : 0.5; camera.far = 9000; camera.updateProjectionMatrix();
  engine.setSeed(i);
  CUR = { shot, world };
}
let CUR = null; // the shot and world on screen (the probe's blocking checks)

let drawCaption = () => {};
const shotProps = {};
window.renderFrame = (i) => {
  const t = i / FPS, T = window.TIMING, n = performance.now.bind(performance), t0 = n();
  update(t, i); const t1 = n();
  engine.render(); const t2 = n();
  ctx2d.drawImage(engine.glCanvas, 0, 0, W, H); const t3 = n();
  drawCaption(t); const t4 = n();
  if (T) { T.update += t1 - t0; T.render += t2 - t1; T.blit += t3 - t2; T.caption += t4 - t3; T.n++; }
  const fade = (t - (window.META.duration - 0.25)) / 0.25;
  if (fade > 0) { ctx2d.fillStyle = `rgba(0,0,0,${Math.min(1, fade)})`; ctx2d.fillRect(0, 0, W, H); }
};
window.grabFrame = (i, q = 0.93) => { window.renderFrame(i); return out.toDataURL("image/jpeg", q); };
// the safe-area probe for the frame just rendered: caption text rows (word centred at 0.72, up to 150 px) and each avatar's head
window.probe = () => ({ band: DOC.captions === false ? null : [0.65, 0.74],
  heads: heads(camera, Object.entries(cast).filter(([, a]) => a.kind === "avatar").map(([name, a]) => ({ name, head: a.obj.userData.head, r: 0.65 }))),
  blocking: blocking(camera, scene, Object.entries(cast).filter(([n, a]) => a.kind === "avatar" && CUR?.shot.actors?.[n]).map(([name, a]) => {
    const w = CUR.world, o = a.obj.position;
    return { name, head: a.obj.userData.head, r: 0.65, root: a.obj, back: !!CUR.shot.actors[name].back,
      ground: w.heightAt ? w.heightAt(o.x, o.z) : undefined };
  })) });
window.ENGINE = engine; window.SCENE = scene; window.THREE = THREE; // for bench/profiling scripts
window.STATS = () => ({ ...engine.lastInfo, size: `${W}x${H}` });

window.ready = (async () => {
  const WORDS = window.__WORDS || [];
  LIPS = cues(WORDS);
  SHOTS = DOC.shots.map((s) => ({ ...s }));
  // a cut names a script line (+ word in it): {"line": "l4", "word": 5}; see ../../tools/timing.js. "at": seconds.
  SHOTS.forEach((s, i) => {
    if (s.at !== undefined) { s.start = s.at; return; }
    if (typeof s.cut === "string") throw new Error(`shot ${i} "${s.name}": cut "${s.cut}" is a phrase; cuts are {"line": id, "word": n}`);
    try { s.start = s.cut ? refTime(WORDS, { ...s.cut, offset: (s.cut.offset ?? 0) + (s.offset || 0) }, VO_OFFSET) : 0; }
    catch (e) { throw new Error(`shot ${i} "${s.name}": ${e.message}`); }
  });
  const duration = DOC.duration ?? (WORDS.length ? WORDS.at(-1).t + VO_OFFSET + TAIL + (DOC.tail || 0) : SHOTS.length * 2);
  SHOTS.forEach((s, i) => { s.end = SHOTS[i + 1] ? SHOTS[i + 1].start : duration; });
  // anchors: any camera point (or actor pos) may name a world anchor ("plaza") or {"anchor": "plaza", "offset": [x,y,z]}
  SHOTS.forEach((s) => {
    const w = worlds[s.world || defaultWorld];
    const res = (v) => { if (v == null || Array.isArray(v) || typeof v === "number") return v; const a = w.anchors?.[typeof v === "string" ? v : v.anchor]; if (!a) throw new Error(`shot "${s.name}": unknown anchor ${JSON.stringify(v)}`); const o = v.offset || [0, 0, 0]; return [a.x + o[0], a.y + o[1], a.z + o[2]]; };
    for (const k of ["from", "to", "look", "lookTo", "target"]) s[k] = res(s[k]);
    for (const a of Object.values(s.actors || {})) if (a.pos) a.pos = res(a.pos);
  });
  SHOTS.forEach((s, i) => { if (s.props?.length) { shotProps[i] = buildProps(s.props); shotProps[i].visible = false; } });
  window.META = { fps: FPS, duration, voOffset: VO_OFFSET, shots: SHOTS, size: [W, H] };
  window.FRAMES = Math.round(duration * FPS);
  if (DOC.captions !== false) drawCaption = createCaptions({ ctx: ctx2d, W, H, words: WORDS, offset: VO_OFFSET, emphasis: DOC.emphasis || [] });
  await document.fonts.load('700 112px "Fredoka"');
  GLOW = glowMats();
  window.renderFrame(0);
  GLOW = glowMats();
  const gl = engine.renderer.getContext(), dbg = gl.getExtension("WEBGL_debug_renderer_info");
  return dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : "unknown";
})();
