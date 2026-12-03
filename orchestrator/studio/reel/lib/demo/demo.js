// The asset library on show (tools/render.mjs and stills.mjs drive it like any reel page):
//   node orchestrator/studio/styles/tools/stills.mjs orchestrator/studio/reel/lib/demo sheet.jpg --preview
// shots.json: [{ name, ids: [asset ids], anim, look: "toon" | "", outline, seconds }]: each shot lines the assets
// up on a floor and turns the camera round them; characters play `anim` (AnimationMixer.setTime, deterministic).
import * as THREE from "three";
import { Library } from "../assets.js";
import { makePost } from "../../look/post.js";

let done, fail; window.ready = new Promise((r, j) => { done = r; fail = j; });
window.addEventListener("unhandledrejection", (e) => fail(e.reason)); // e.g. no catalog.json: fail, don't hang
const DOC = window.__SHOTS || {}, FPS = 30, SC = window.__SCALE || 1, W = Math.round(1080 * SC), H = Math.round(1920 * SC);
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);
const camera = new THREE.PerspectiveCamera(35, W / H, 0.1, 200);
const lib = await Library.open();
const shots = [];
let at = 0;
for (const spec of DOC.shots || []) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(spec.sky ?? 0xbfd8ee);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a66, 1.4));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.6); sun.position.set(4, 8, 5); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(1024); Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
  scene.add(sun);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshLambertMaterial({ color: spec.floor ?? 0xd9cdb8 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const items = [];
  let x = 0, maxH = 0;
  for (const id of spec.ids) {
    const o = await lib.add(id, { look: spec.look ?? "toon", outline: spec.outline ?? 0 });
    const size = lib.catalog[id].size, w = Math.max(size[0], size[2], 0.4);
    o.position.x = x + w / 2; x += w + 0.25; maxH = Math.max(maxH, size[1]);
    scene.add(o); items.push(o);
  }
  for (const o of items) o.position.x -= x / 2;
  const dist = Math.max(x * 0.95, maxH * 3.2, 3);
  const post = makePost(renderer, scene, camera, { exposure: 1, bloom: { intensity: 0.25, threshold: 1.1 }, vignette: { darkness: 0.35 } });
  const seconds = spec.seconds ?? 2;
  shots.push({ name: spec.name, start: at, end: at + seconds, scene, items, post, dist, maxH, spec });
  at += seconds;
}
const shotAt = (t) => shots.findLast((s) => s.start <= t) ?? shots[0];
window.renderFrame = (i) => {
  const t = i / FPS, s = shotAt(t), lt = t - s.start, a = -0.35 + 0.7 * (lt / (s.end - s.start));
  for (const o of s.items) if (s.spec.anim && o.userData.animations?.includes(s.spec.anim)) o.pose(s.spec.anim, lt);
  camera.position.set(Math.sin(a) * s.dist, s.maxH * 0.9 + 0.4, Math.cos(a) * s.dist);
  camera.lookAt(0, s.maxH * 0.5, 0);
  s.post.render();
};
window.grabFrame = (i, q = 0.93) => { window.renderFrame(i); return renderer.domElement.toDataURL("image/jpeg", q); };
window.META = { fps: FPS, duration: at, shots: shots.map(({ name, start, end, spec }) => ({ name, start, end, ...spec })) };
window.FRAMES = Math.round(at * FPS);
done();
