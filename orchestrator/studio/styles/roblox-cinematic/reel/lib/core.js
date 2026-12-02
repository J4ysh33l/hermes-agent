// Core helpers shared by every asset: seeded RNG + noise, a shared material registry, canvas textures,
// and Kit, the static-geometry builder that merges everything it is given into one mesh per material
// (optionally per spatial chunk, so frustum culling still works on big worlds).
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
export { THREE, RoundedBoxGeometry, mergeGeometries };

// ---------- deterministic randomness ----------
export function makeRng(seed = 1) {
  let s = Math.abs(Math.floor(seed)) % 2147483647 || 1;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  r.pick = (a) => a[Math.floor(r() * a.length)];
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => Math.floor(a + (b - a + 1) * r());
  r.sign = () => (r() < 0.5 ? -1 : 1);
  return r;
}
const hash2 = (x, y) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };
export function noise2(x, y) { // value noise, 0..1
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct = 4) { let a = 0, amp = 0.5, f = 1; for (let i = 0; i < oct; i++) { a += amp * noise2(x * f, y * f); f *= 2.03; amp *= 0.5; } return a / (1 - Math.pow(0.5, oct)); }
export const ease = (u) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, u)));
export const clamp01 = (u) => Math.min(1, Math.max(0, u));
export const V3 = (a) => (a && a.isVector3 ? a.clone() : new THREE.Vector3(...(a || [0, 0, 0])));

// ---------- shared uniforms (time drives every shader animation: flags, birds, cloud shadows) ----------
export const U = { time: { value: 0 }, cloudShadow: { value: 0.0 }, windowGlow: { value: 0.25 }, hole: { value: new THREE.Vector4(0, 0, 0, 0) } };

// ---------- canvas textures (cached by key) ----------
const TEX = new Map();
export function canvasTex(w, h, draw, o = {}) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (o.repeat !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
export function tex(key, w, h, draw, o) { if (!TEX.has(key)) TEX.set(key, canvasTex(w, h, draw, o)); return TEX.get(key); }

// ---------- shared materials ----------
// Patch a material with drifting cloud shadows (darkens what lies under the sky's cloud layer; a pure function of U.time).
export function withCloudShadow(m) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.time; sh.uniforms.uCloud = U.cloudShadow;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vCWorld;")
      .replace("#include <project_vertex>", "#include <project_vertex>\n vec4 cwp = vec4(transformed, 1.0);\n #ifdef USE_INSTANCING\n cwp = instanceMatrix * cwp;\n #endif\n vCWorld = (modelMatrix * cwp).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vCWorld; uniform float uTime; uniform float uCloud;
float cHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(cHash(i), cHash(i+vec2(1,0)), f.x), mix(cHash(i+vec2(0,1)), cHash(i+vec2(1,1)), f.x), f.y); }`)
      .replace("#include <lights_fragment_begin>", `#include <lights_fragment_begin>
 if (uCloud > 0.) { vec2 cp = vCWorld.xz * 0.0045 + vec2(uTime * 0.012, uTime * 0.006);
   float cs = cNoise(cp) * 0.65 + cNoise(cp * 2.3) * 0.35; cs = smoothstep(0.52, 0.72, cs);
   directLight.color *= 1. - cs * uCloud; }`);
  };
  m.customProgramCacheKey = () => "cloudshadow";
  return m;
}
const MATS = new Map();
export function mat(key, make) { if (!MATS.has(key)) MATS.set(key, make()); return MATS.get(key); }
export const M = {
  // vertex-coloured plastic: almost every static prop/building part uses this one material, so it merges into one draw
  plastic: () => mat("plastic", () => withCloudShadow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 }))),
  flat: () => mat("flat", () => withCloudShadow(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }))),
  glossy: () => mat("glossy", () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.05 })),
  metal: () => mat("metal", () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.6 })),
  glass: () => mat("glass", () => new THREE.MeshStandardMaterial({ color: 0x2a3d52, roughness: 0.08, metalness: 0.5, envMapIntensity: 1.4 })),
  gold: () => mat("gold", () => new THREE.MeshStandardMaterial({ color: 0xe8b923, metalness: 1, roughness: 0.25, emissive: 0x6a4a00, emissiveIntensity: 0.35 })),
  // emissive: vertex colour × 3 → above the bloom threshold (lamps, lit signs, glints)
  glow: () => mat("glow", () => new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(3, 3, 3) })),
  basic: () => mat("basic", () => new THREE.MeshBasicMaterial({ vertexColors: true })),
  dark: () => mat("dark", () => new THREE.MeshBasicMaterial({ color: 0x050403 })),
};
export const solid = (hex, o = {}) => mat("solid:" + hex + JSON.stringify(o), () => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.5, metalness: 0, ...o }));
// a textured material (canvas texture, world-scale UVs set by Kit), optionally with lit windows via emissiveMap
export function texMat(key, w, h, draw, o = {}) {
  return mat("tex:" + key, () => {
    const t = tex(key, w, h, draw);
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: o.roughness ?? 0.6, metalness: 0 });
    if (o.glowDraw) { m.emissiveMap = tex(key + ":glow", w, h, o.glowDraw); m.emissive = new THREE.Color(o.glowColor ?? 0xffc070); m.userData.windowGlow = o.glowScale ?? 1; }
    if (o.cloudShadow !== false) withCloudShadow(m);
    return m;
  });
}
export const allMaterials = () => [...MATS.values()];

// ---------- Kit: merge static geometry by material (and by chunk) ----------
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3();
const COL = new THREE.Color();
const GEO = new Map(); // shared unit geometries
export const unitGeo = (key, make) => { if (!GEO.has(key)) GEO.set(key, make()); return GEO.get(key); };
export function matrixOf(o = {}) {
  tmpE.set(o.rx || 0, o.ry || 0, o.rz || 0, "YXZ"); tmpQ.setFromEuler(tmpE);
  const s = o.s ?? 1; tmpS.set(o.sx ?? s, o.sy ?? s, o.sz ?? s);
  return new THREE.Matrix4().compose(tmpP.set(o.x || 0, o.y || 0, o.z || 0), tmpQ, tmpS);
}
export class Kit {
  constructor({ chunk = 0, castShadow = true, receiveShadow = true } = {}) {
    this.parts = new Map(); this.stack = [new THREE.Matrix4()]; this.chunk = chunk;
    this.castShadow = castShadow; this.receiveShadow = receiveShadow;
  }
  get base() { return this.stack[this.stack.length - 1]; }
  push(o) { this.stack.push(this.base.clone().multiply(o.isMatrix4 ? o : matrixOf(o))); return this; }
  pop() { this.stack.pop(); return this; }
  // add a geometry (not consumed) with a colour, a transform {x,y,z,rx,ry,rz,s,sx,sy,sz}, and a material (default plastic)
  add(geo, color = 0xffffff, o = {}) {
    const g = geo.clone();
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.index) { const n = g.attributes.position.count, idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i; g.setIndex(new THREE.BufferAttribute(idx, 1)); }
    if (o.uvScale) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * o.uvScale[0], uv.getY(i) * o.uvScale[1]); }
    const m = this.base.clone().multiply(matrixOf(o));
    g.applyMatrix4(m);
    COL.set(color); if (o.shade) COL.multiplyScalar(o.shade);
    const n = g.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { c[i * 3] = COL.r; c[i * 3 + 1] = COL.g; c[i * 3 + 2] = COL.b; }
    g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
    const material = o.mat || M.plastic();
    let key = material.uuid + (o.noShadow ? ":ns" : "");
    if (this.chunk) { g.computeBoundingBox(); const ctr = g.boundingBox.getCenter(tmpP); key += `:${Math.floor(ctr.x / this.chunk)},${Math.floor(ctr.z / this.chunk)}`; }
    if (!this.parts.has(key)) this.parts.set(key, { material, geos: [], noShadow: !!o.noShadow });
    this.parts.get(key).geos.push(g);
    return this;
  }
  // box with world-scale UVs (a texture tile of tileW × tileH units repeats across each face)
  box(w, h, d, color, o = {}) {
    const geo = o.r ? unitGeo(`rbox:${w}:${h}:${d}:${o.r}:${o.rseg ?? 1}`, () => new RoundedBoxGeometry(w, h, d, o.rseg ?? 1, o.r)) : unitGeo("box", () => new THREE.BoxGeometry(1, 1, 1)); // rounded: 1 segment = a soft chamfer (108 tris, not 300)
    if (o.tile) return this.add(tiledBox(w, h, d, o.tile), color, o);
    return this.add(geo, color, o.r ? o : { ...o, sx: w * (o.sx ?? 1), sy: h * (o.sy ?? 1), sz: d * (o.sz ?? 1) });
  }
  cyl(rt, rb, h, color, o = {}) { return this.add(unitGeo(`cyl:${rt}:${rb}:${o.seg || 10}`, () => new THREE.CylinderGeometry(rt, rb, 1, o.seg || 10)), color, { ...o, sy: h }); }
  cone(r, h, color, o = {}) { return this.add(unitGeo(`cone:${o.seg || 8}`, () => new THREE.ConeGeometry(1, 1, o.seg || 8)), color, { ...o, sx: r * (o.sx ?? 1), sz: r * (o.sz ?? 1), sy: h }); }
  sphere(r, color, o = {}) { return this.add(unitGeo(`sph:${o.detail ?? 1}`, () => new THREE.IcosahedronGeometry(1, o.detail ?? 1)), color, { ...o, sx: r * (o.sx ?? 1), sy: r * (o.sy ?? 1), sz: r * (o.sz ?? 1) }); }
  // pitched (gable) roof: a triangular prism along z
  gable(w, h, d, color, o = {}) {
    const geo = unitGeo("gable", () => { const s = new THREE.Shape().moveTo(-0.5, 0).lineTo(0.5, 0).lineTo(0, 1).lineTo(-0.5, 0); const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5); return g; });
    return this.add(geo, color, { ...o, sx: w, sy: h, sz: d });
  }
  pyramid(w, h, d, color, o = {}) { return this.add(unitGeo("pyr", () => new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0)), color, { ...o, sx: w, sy: h, sz: d }); }
  build(parent) {
    const group = new THREE.Group();
    for (const { material, geos, noShadow } of this.parts.values()) {
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = this.castShadow && !noShadow; mesh.receiveShadow = this.receiveShadow;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
    for (const p of this.parts.values()) for (const g of p.geos) g.dispose();
    this.parts.clear();
    if (parent) parent.add(group);
    return group;
  }
}
// a box whose face UVs are in world units / tile size, so textures repeat at a fixed scale whatever the box size
export function tiledBox(w, h, d, [tw, th]) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; // +x -x +y -y +z -z
  for (let i = 0; i < uv.count; i++) { const [fw, fh] = faces[Math.floor(i / 4)]; uv.setXY(i, uv.getX(i) * fw / tw, uv.getY(i) * fh / th); }
  return g;
}
// instanced mesh helper: fills matrices / colours from a list of {x,y,z,rx,ry,rz,s,sx,sy,sz,color}
export function instanced(geo, material, list, o = {}) {
  const im = new THREE.InstancedMesh(geo, material, Math.max(1, list.length));
  list.forEach((it, i) => { im.setMatrixAt(i, matrixOf(it)); if (it.color !== undefined) im.setColorAt(i, COL.set(it.color)); });
  im.count = list.length;
  im.castShadow = o.castShadow ?? true; im.receiveShadow = o.receiveShadow ?? true;
  im.computeBoundingSphere();
  return im;
}
// in-world sign text (chunky block font on a coloured board)
export function signTex(text, { bg = "#d8433a", fg = "#fff6d8", border = "#7a1f1a", w = 512, h = 128, font = "900 84px Fredoka, Arial Black, sans-serif" } = {}) {
  return tex(`sign:${text}:${bg}:${fg}:${w}x${h}`, w, h, (g) => {
    g.fillStyle = border; g.fillRect(0, 0, w, h); g.fillStyle = bg; g.fillRect(8, 8, w - 16, h - 16);
    g.font = font; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "rgba(0,0,0,.25)"; g.fillText(text, w / 2 + 4, h / 2 + 6);
    g.fillStyle = fg; g.fillText(text, w / 2, h / 2 + 2);
  }, { repeat: false });
}
