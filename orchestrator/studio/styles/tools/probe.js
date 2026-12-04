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
