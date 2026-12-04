// Shared helpers for the ink-head library: deterministic randomness, easing, materials, painted canvas textures.
// Toon ramp, head ramp and welded inverted-hull outlines come from the shared look (reel/look/toon.js).
import * as THREE from "three";
import { toon, outlineMat, outlined as hull, INK, HEAD_GRAD } from "../../../../reel/look/toon.js";

export { toon, INK, HEAD_GRAD };
export const rng = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
export const clamp01 = (u) => Math.min(1, Math.max(0, u));
export const ease = (u) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(u));
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const Q = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));

export const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0, ...o });
export const ink = new THREE.MeshBasicMaterial({ color: INK });
export const OUT = outlineMat(0.03), OUT_S = outlineMat(0.008), OUT_B = outlineMat(0.005), OUT_SET = outlineMat(0.02);
export const outlined = (geo, mat, o = OUT) => hull(geo, mat, o);

// Look B sets: everything toon + outlined (flat colours, ink lines); Look A sets: painted PBR, outlines only on props
export const look = (B) => ({
  mat: (color, o = {}) => (B ? toon(color, o) : std(color, o)),
  mesh: (geo, mat, o = OUT_SET) => {
    const m = B ? outlined(geo, mat, o) : new THREE.Mesh(geo, mat);
    m.traverse((x) => { if (x.isMesh) { x.castShadow = true; x.receiveShadow = true; } });
    return m;
  },
});

// canvas texture helper (painted surfaces: Look A sets are textured, never flat colour)
export const canvasTex = (w, h, draw, rep = [1, 1]) => {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...rep); t.anisotropy = 8; return t;
};
// hand-painted dabs (strata, pebbles, grain)
export const paint = (g, w, h, n, cols, sz, alpha, vert) => {
  const r = rng(7 + n);
  for (let i = 0; i < n; i++) {
    g.globalAlpha = alpha; g.fillStyle = cols[Math.floor(r() * cols.length)]; g.beginPath();
    const a = sz[0] + r() * sz[1], b = a * (0.18 + r() * 0.3);
    g.ellipse(r() * w, r() * h, vert ? b : a, vert ? a : b, (r() - 0.5) * 0.5, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
};
// a text label on a canvas (signs, screens): auto-sized to fit
export const textTex = (text, { w = 512, h = 256, bg = "#f4efe2", fg = "#141210", font = "800 {s}px Montserrat, sans-serif" } = {}) =>
  canvasTex(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    let s = h * 0.5; g.font = font.replace("{s}", s);
    while (g.measureText(text).width > w * 0.86 && s > 10) { s -= 2; g.font = font.replace("{s}", s); }
    g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, w / 2, h / 2);
    g.strokeStyle = fg; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
  });
