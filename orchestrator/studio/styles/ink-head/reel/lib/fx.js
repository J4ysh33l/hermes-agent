// Effects for ink-head reels, all functions of t. Per shot: "fx": {"gas": {...}, "speedLines": ref | true, "dust": true}.
import * as THREE from "three";
import { rng, clamp01 } from "./core.js";

const puffTex = (() => {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
})();

// creeping gas or smoke along -z → +z: {"from": z where its front starts, "speed": m/s, "width": m, "color": "#9be36a", "x": centre}
export function gas(scene) {
  const r = rng(99);
  const puffs = Array.from({ length: 110 }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: 0x9be36a, transparent: true, opacity: 0.13, depthWrite: false }));
    s.userData = { d: r() * 9, x: r() - 0.5, y: r(), sz: 0.6 + r() * 1.6, ph: r() * 6.28 };
    s.visible = false; scene.add(s); return s;
  });
  return {
    hide() { puffs.forEach((p) => (p.visible = false)); },
    update(t, since, o = {}) {
      const front = (o.from ?? -33) + (o.speed ?? 3.6) * Math.max(0, since), w = o.width ?? 3.8, x0 = o.x ?? 0;
      const col = new THREE.Color(o.color ?? 0x9be36a);
      puffs.forEach((g) => {
        const d = g.userData, z = front - d.d;
        g.visible = z > (o.from ?? -33) - 12;
        const rise = clamp01((z - (o.from ?? -33) - 3) / 8);
        g.position.set(x0 + d.x * w + 0.2 * Math.sin(t * 0.8 + d.ph), 0.25 + d.y * (0.4 + 1.6 * rise) + 0.1 * Math.sin(t * 1.3 + d.ph), z);
        g.scale.setScalar(d.sz * (0.8 + 0.5 * rise)); g.material.color.copy(col);
      });
    },
  };
}

// radial speed lines over the frame (2D, for running and panic)
export function speedLines(ctx, i, k, W, H) {
  const r = rng(1000 + i);
  ctx.save(); ctx.translate(W / 2, H * 0.42); ctx.fillStyle = `rgba(255,255,255,${0.55 * k})`;
  for (let n = 0; n < 46; n++) {
    const a = r() * Math.PI * 2, r1 = 380 + r() * 260, r2 = 1500, w = 0.004 + r() * 0.01;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.lineTo(Math.cos(a - w) * r2, Math.sin(a - w) * r2); ctx.lineTo(Math.cos(a + w) * r2, Math.sin(a + w) * r2); ctx.fill();
  }
  ctx.restore();
}
export const FX = ["gas", "speedLines"];
