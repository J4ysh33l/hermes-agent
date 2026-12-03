// Shared toon look for the reel styles (from the ink-head kit's demo/scene.js): banded toon shading and
// inverted-hull ink outlines. Pages import it as ../../../reel/look/toon.js (styles/<style>/reel → studio/reel/look).
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

// a stepped light ramp: MeshToonMaterial looks the light level up here, NearestFilter keeps the bands hard
export function gradient(steps = [90, 170, 255]) {
  const t = new THREE.DataTexture(new Uint8Array(steps), steps.length, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}
const GRAD = gradient();
// heads stay near-white in any light (ink-head kit): a softer ramp, passed as toon(c, { gradientMap: HEAD_GRAD })
export const HEAD_GRAD = gradient([175, 220, 255]);
// window.__OUTLINE = "effect" draws outlines with three's OutlineEffect (post.js) instead of hulls: for comparison
export const OUTLINE_MODE = (typeof window !== "undefined" && window.__OUTLINE) || "hull";
export const toon = (color, o = {}) => {
  const m = new THREE.MeshToonMaterial({ color, gradientMap: GRAD, ...o });
  m.userData.outlineParameters = { thickness: 0.004, color: [0.08, 0.07, 0.06], visible: true };
  return m;
};

export const INK = 0x141210;
// inverted hull: the back faces of a copy pushed out along the normals, in ink. One program per thickness/colour.
// (three r170 skins any SkinnedMesh with a basic material, so the same material serves rigged characters.)
const hulls = new Map();
export function outlineMat(thick = 0.03, color = INK, skinned = false) {
  const key = `${thick.toFixed(4)}:${color}:${skinned ? "s" : ""}`;
  if (hulls.has(key)) return hulls.get(key);
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `vec3 transformed = position + normal * ${thick.toFixed(4)};`); };
  m.customProgramCacheKey = () => "outline" + key; // distinct thickness => distinct program
  hulls.set(key, m);
  return m;
}
// The hull needs smooth (welded) normals: split normals at hard edges (hat brims, boxes) tear the shell open and the
// outline "chips" (kit lesson). One welded copy per source geometry.
const welded = new WeakMap();
export function hullGeo(geo) {
  if (welded.has(geo)) return welded.get(geo);
  const g = geo.clone();
  g.deleteAttribute("normal");
  if (g.attributes.uv) g.deleteAttribute("uv");
  for (const k of Object.keys(g.attributes)) if (k !== "position" && !k.startsWith("skin")) g.deleteAttribute(k);
  const w = mergeVertices(g, 1e-4);
  w.computeVertexNormals();
  welded.set(geo, w);
  return w;
}
// a mesh with its hull as a child (on a welded copy of the geometry). outline = false: no hull (OutlineEffect, or none).
export function outlined(geo, mat, outline = outlineMat()) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  if (outline && OUTLINE_MODE === "hull") m.add(new THREE.Mesh(hullGeo(geo), outline));
  return m;
}
