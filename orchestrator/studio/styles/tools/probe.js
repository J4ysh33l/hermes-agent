// Where each character's head lands on screen in the frame just rendered (the safe-area check, reel/safe.py).
// A page exposes window.probe = () => ({ band: [top, bottom] | null, heads: heads(camera, [{name, head, r}]) }):
// band = the caption text's rows as fractions of the height (null when the reel has no captions); head = the head's
// Object3D (centred on the head), r = its radius in the head's own units. Returns, per head on screen:
// {name, x, y, r}: x as a fraction of the width, y and r as fractions of the height (0 = top).
import * as THREE from "three";

const c = new THREE.Vector3(), e = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(), v = new THREE.Vector3();
const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
const r3 = (n) => Math.round(n * 1000) / 1000;

export function heads(camera, list) {
  camera.updateMatrixWorld();
  up.setFromMatrixColumn(camera.matrixWorld, 1); // the camera's up, so the radius is measured on screen
  const out = [];
  for (const { name, head, r } of list) {
    if (!head || !shown(head)) continue;
    head.updateWorldMatrix(true, false);
    head.getWorldPosition(c); head.getWorldScale(s);
    v.copy(c).applyMatrix4(camera.matrixWorldInverse);
    if (v.z > -camera.near) continue; // behind the camera
    e.copy(c).addScaledVector(up, r * s.y).project(camera); c.project(camera);
    const x = (c.x + 1) / 2, y = (1 - c.y) / 2, ry = Math.abs(e.y - c.y) / 2, rx = ry / camera.aspect;
    if (x + rx < 0 || x - rx > 1 || y + ry < 0 || y - ry > 1) continue; // off screen
    out.push({ name, x: r3(x), y: r3(y), r: r3(ry) });
  }
  return out;
}

// The blocking checks for the frame just rendered (reel/safe.py judges them), per actor on screen:
//   hidden: the share of rays from the camera to the head (centre and four points on its rim) that hit something else
//           first (a pole, a wall, a prop); chest: the ray to the upper chest is blocked (a desk in front is fine);
//   away:   the actor has their back to the camera (facing more than ~110° away), unless the shot says "back": true;
//   sunk:   the actor's feet are below the ground under them (the world's heightAt) by more than a hand.
// list items: {name, head, r, root, back, ground}: root = the actor's top Object3D (faces +z at rot 0), ground = the
// floor height under the root (omit for 0).
const ray = new THREE.Raycaster(), d = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3(), f = new THREE.Vector3(), rt = new THREE.Vector3();
const solid = (o) => (o.isMesh || o.isInstancedMesh) && !o.isSprite && o.geometry
  && ![].concat(o.material).some((m) => !m || m.visible === false || (m.transparent && (m.opacity ?? 1) < 0.6) || m.depthWrite === false);
function occluders(scene, skip) {
  const out = [];
  scene.traverseVisible((o) => { if (solid(o) && !skip.has(o)) out.push(o); });
  return out;
}
function blocked(camera, target, objects, margin, inside) {
  camera.getWorldPosition(p); d.copy(target).sub(p); const dist = d.length();
  ray.set(p, d.normalize()); ray.near = camera.near; ray.far = Math.max(0, dist - margin);
  // a hit inside the head's own box is something the head pokes into (a sign behind it), not in front of the face
  return ray.intersectObjects(objects, false).find((h) => !inside?.containsPoint(h.point)) || null;
}
// what a hit is, in words the writer can act on: its size in metres, how far in front of the actor
const what = (hit) => {
  const o = hit.object; o.geometry.computeBoundingBox?.();
  const bb = new THREE.Box3().setFromObject(o), sz = bb.getSize(new THREE.Vector3());
  const big = sz.x > 20 || sz.z > 20 || sz.y > 20;
  return big ? `part of the set (hit ${hit.distance.toFixed(1)} m from the camera)`
    : `an object ${sz.x.toFixed(1)}×${sz.y.toFixed(1)}×${sz.z.toFixed(1)} m at [${hit.point.toArray().map((n) => n.toFixed(1)).join(", ")}]`;
};
export function blocking(camera, scene, list) {
  camera.updateMatrixWorld(); scene.updateMatrixWorld();
  up.setFromMatrixColumn(camera.matrixWorld, 1);
  const side = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const mine = new Set();
  for (const a of list) a.root?.traverse((o) => mine.add(o));
  const objects = occluders(scene, mine), out = [];
  for (const a of list) {
    const { name, head, r, root } = a;
    if (!head || !shown(head)) continue;
    head.getWorldPosition(c); head.getWorldScale(s);
    v.copy(c).applyMatrix4(camera.matrixWorldInverse);
    if (v.z > -camera.near) continue;
    q.copy(c).project(camera);
    if (q.x < -1.1 || q.x > 1.1 || q.y < -1.1 || q.y > 1.1) continue; // off screen
    const rr = r * s.y, pts = [c.clone(), c.clone().addScaledVector(up, rr * 0.7), c.clone().addScaledVector(up, -rr * 0.7),
      c.clone().addScaledVector(side, rr * 0.7), c.clone().addScaledVector(side, -rr * 0.7)];
    // stop each ray at the face's front (a sign or wall the head merely pokes into is not in front of the face)
    const box = new THREE.Box3().setFromObject(head);
    const all = pts.map((t) => blocked(camera, t, objects, rr, box)), hits = all.filter(Boolean);
    // face: the rays to the centre, the brow and both cheeks (not the chin: a desk edge in front of a sitter is fine)
    const item = { name, hidden: r3(hits.length / pts.length), face: [0, 1, 3, 4].filter((k) => all[k]).length };
    if (hits.length) {
      item.by = what(hits[0]);
      camera.getWorldPosition(p);
      item.near = r3(Math.min(...hits.map((h) => h.distance)) / p.distanceTo(c)); // 0.2 = a fifth of the way to the face
    }
    if (root) {
      root.getWorldPosition(rt);
      const chest = rt.clone().lerp(c, 0.8); // the upper chest, just under the head
      item.chest = !!blocked(camera, chest, objects, rr * 0.3, box);
      f.set(0, 0, 1).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion())); f.y = 0;
      camera.getWorldPosition(p); d.copy(p).sub(rt); d.y = 0;
      if (f.lengthSq() > 1e-6 && d.lengthSq() > 1e-6 && !a.back) item.away = f.normalize().dot(d.normalize()) < -0.35;
      const g = typeof a.ground === "number" ? a.ground : null;
      if (g != null) item.sunk = rt.y < g - rr * 0.8;
    }
    out.push(item);
  }
  return out;
}
