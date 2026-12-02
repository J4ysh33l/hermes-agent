// Light life in the world. Every element is { object, update(t) } and a pure function of t (no clocks), so frames
// can be rendered in any order by any process. U.time drives the shader-side motion (flags, wing flaps).
import { THREE, U, makeRng, mergeGeometries, Kit, M } from "./core.js";

// ---------- birds: a flock circling, wings flapping in the vertex shader ----------
export function birds({ seed = 1, count = 14, center = [0, 60, 0], radius = 80, speed = 0.12, size = 1.6, color = 0x2a2a35, spread = 18 } = {}) {
  const body = new THREE.BoxGeometry(0.5, 0.25, 1.1), wl = new THREE.BoxGeometry(1.6, 0.06, 0.6).translate(-1.05, 0, 0), wr = new THREE.BoxGeometry(1.6, 0.06, 0.6).translate(1.05, 0, 0);
  const geo = mergeGeometries([body, wl, wr]);
  const m = new THREE.MeshBasicMaterial({ color });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.time;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.21; transformed.y += sin(uTime * 11. + ph) * abs(transformed.x) * 0.55;");
  };
  const im = new THREE.InstancedMesh(geo, m, count); im.castShadow = false; im.frustumCulled = false;
  const r = makeRng(seed), birdsP = Array.from({ length: count }, () => ({ a: r() * 6.28, dr: r.range(-spread, spread), dy: r.range(-spread * 0.4, spread * 0.4), v: speed * r.range(0.85, 1.15), s: size * r.range(0.8, 1.2) }));
  const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  return {
    object: im,
    update(t) {
      birdsP.forEach((b, i) => {
        const a = b.a + t * b.v, rr = radius + b.dr;
        const x = center[0] + Math.cos(a) * rr, z = center[2] + Math.sin(a) * rr, y = center[1] + b.dy + Math.sin(t * 0.7 + i) * 2;
        q.setFromEuler(e.set(0, -a + Math.PI, Math.sin(t + i) * 0.2));
        im.setMatrixAt(i, mm.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(b.s, b.s, b.s)));
      });
      im.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---------- chimney smoke: puffs rising, growing and drifting ----------
export function smoke({ points = [], perChimney = 6, rate = 0.22, rise = 12, drift = [3, 0, 1.5], size = 1.2, color = 0xe8e8ee, opacity = 0.85 } = {}) {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const m = new THREE.MeshLambertMaterial({ color, transparent: opacity < 1, opacity, depthWrite: false, emissive: color, emissiveIntensity: 0.15 });
  const n = Math.max(1, points.length * perChimney), im = new THREE.InstancedMesh(geo, m, n);
  im.castShadow = false; im.frustumCulled = false;
  const mm = new THREE.Matrix4(), q = new THREE.Quaternion();
  return {
    object: im,
    update(t) {
      let k = 0;
      points.forEach((p, ci) => {
        for (let i = 0; i < perChimney; i++) {
          const u = ((t * rate + i / perChimney + ci * 0.137) % 1 + 1) % 1;
          const s = size * (0.5 + u * 2.2) * (1 - THREE.MathUtils.smoothstep(u, 0.75, 1));
          im.setMatrixAt(k++, mm.compose(new THREE.Vector3(p.x + drift[0] * u * u * 2 + Math.sin(u * 6 + ci) * 0.4, p.y + rise * u, p.z + drift[2] * u * u * 2), q, new THREE.Vector3(s, s * 0.9, s)));
        }
      });
      im.count = k; im.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---------- flags on poles: waving cloth in the vertex shader ----------
const flagTex = new Map();
function flagMaterial(colors) {
  const key = colors.join(",");
  if (!flagTex.has(key)) {
    const c = document.createElement("canvas"); c.width = 128; c.height = 80; const g = c.getContext("2d");
    const n = colors.length; colors.forEach((col, i) => { g.fillStyle = col; g.fillRect(0, (i * 80) / n, 128, 80 / n + 1); });
    g.fillStyle = "#ffffff"; g.beginPath(); g.ellipse(40, 40, 20, 12, 0, 0, 7); g.fill(); g.fillStyle = "#222"; g.beginPath(); g.arc(40, 40, 7, 0, 7); g.fill(); // the town's eye emblem
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.7 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = U.time;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n float fx = position.x + 1.; transformed.z += sin(fx * 2.2 - uTime * 7.) * 0.22 * fx; transformed.y += sin(fx * 1.7 - uTime * 5.) * 0.06 * fx;");
    };
    flagTex.set(key, m);
  }
  return flagTex.get(key);
}
export function flags({ points = [], colors = [["#d8433a", "#ffffff"], ["#2f6f6a", "#ffd23a"], ["#3b6fd1", "#ffffff"]], size = 3, poles = false } = {}) {
  const g = new THREE.Group(), geo = new THREE.PlaneGeometry(2, 1.25, 12, 2).translate(1, -0.62, 0);
  points.forEach((p, i) => {
    const f = new THREE.Mesh(geo, flagMaterial(colors[i % colors.length])); f.position.copy(p); f.scale.setScalar(size); f.rotation.y = 0.6 + i * 0.4; f.castShadow = true; g.add(f);
    if (poles) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, poles), M.metal()); pole.position.set(p.x, p.y - poles / 2 + 0.3, p.z); g.add(pole); }
  });
  return { object: g, update() {} };
}

// ---------- traffic: little cars driving along polylines (instanced, one colour per car) ----------
let carGeo;
function carGeometry() {
  if (carGeo) return carGeo;
  const k = new Kit({ castShadow: true });
  k.box(2.4, 1.1, 4.6, 0xffffff, { y: 0.95, r: 0.3 }); k.box(2.1, 0.9, 2.4, 0xffffff, { y: 1.85, z: -0.2, r: 0.25 });
  k.box(2.15, 0.62, 2.0, 0x8ab4d8, { y: 1.9, z: -0.2, shade: 0.6 });
  for (const [x, z] of [[-1.1, -1.4], [1.1, -1.4], [-1.1, 1.5], [1.1, 1.5]]) k.cyl(0.48, 0.48, 0.45, 0x222222, { x, y: 0.48, z, rz: Math.PI / 2, seg: 10 });
  k.box(0.5, 0.3, 0.1, 0xfff6d0, { x: -0.7, y: 1.0, z: 2.32 }); k.box(0.5, 0.3, 0.1, 0xfff6d0, { x: 0.7, y: 1.0, z: 2.32 });
  const grp = k.build(); carGeo = mergeGeometries(grp.children.map((c) => c.geometry)); return carGeo;
}
export function traffic({ seed = 3, paths = [], count = 10, speed = 9, scale = 1, colors = [0xe0384a, 0x3b6fd1, 0xffd23a, 0x5ac85a, 0xffffff, 0xa040c0, 0xff8a3a], heightAt = () => 0, lane = 1.8 } = {}) {
  const r = makeRng(seed), im = new THREE.InstancedMesh(carGeometry(), M.glossy(), Math.max(1, count));
  im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
  const segs = paths.map((pts) => { const L = []; let tot = 0; for (let i = 0; i < pts.length - 1; i++) { const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); L.push(l); tot += l; } return { pts, L, tot }; });
  const cars = Array.from({ length: count }, (_, i) => ({ p: i % Math.max(1, segs.length), off: r() * 1000, dir: r() < 0.5 ? 1 : -1, v: speed * r.range(0.8, 1.2) }));
  cars.forEach((c, i) => im.setColorAt(i, new THREE.Color(r.pick(colors))));
  const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), S = new THREE.Vector3(scale, scale, scale);
  return {
    object: im,
    update(t) {
      if (!segs.length) { im.count = 0; return; }
      cars.forEach((c, i) => {
        const s = segs[c.p]; let d = ((c.off + c.v * t * c.dir) % s.tot + s.tot) % s.tot, k = 0;
        while (k < s.L.length - 1 && d > s.L[k]) { d -= s.L[k]; k++; }
        const [x0, z0] = s.pts[k], [x1, z1] = s.pts[k + 1], u = d / s.L[k], dx = (x1 - x0) / s.L[k], dz = (z1 - z0) / s.L[k];
        const x = x0 + (x1 - x0) * u + dz * lane * c.dir, z = z0 + (z1 - z0) * u - dx * lane * c.dir;
        q.setFromEuler(e.set(0, Math.atan2(dx * c.dir, dz * c.dir), 0));
        im.setMatrixAt(i, mm.compose(new THREE.Vector3(x, heightAt(x, z) + 0.2, z), q, S));
      });
      im.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---------- windmill blades (the tower is static: build it with windmillBase into a Kit) ----------
export function windmillBase(kit, o) {
  kit.push({ x: o.x, y: o.y || 0, z: o.z, ry: o.ry || 0 });
  kit.cyl(2.2, 3.6, 16, 0xf6f2ea, { y: 8, seg: 8 }); kit.cone(3.2, 4, 0xb8433a, { y: 18, seg: 8 }); kit.box(1.6, 2.6, 0.3, 0x6b3f22, { y: 1.3, z: 3.4 });
  kit.pop();
}
export function windmills({ list = [], rate = 0.35 } = {}) {
  const g = new THREE.Group(), k = new Kit();
  for (let i = 0; i < 4; i++) { k.push({ rz: (i * Math.PI) / 2 }); k.box(0.4, 9, 0.2, 0x8a5a3b, { y: 4.5 }); k.box(1.8, 7, 0.1, 0xf6f2ea, { y: 5.2, x: 1.0 }); k.pop(); }
  const bladeGroup = k.build(), blades = [];
  for (const o of list) { const b = bladeGroup.clone(); const holder = new THREE.Group(); holder.position.set(o.x, (o.y || 0) + 16, o.z); holder.rotation.y = o.ry || 0; b.position.z = 3.3; holder.add(b); g.add(holder); blades.push({ b, ph: (o.x * 0.13) % 6 }); }
  return { object: g, update(t) { for (const { b, ph } of blades) b.rotation.z = ph + t * rate * 2 * Math.PI * 0.3; } };
}

// ---------- dust motes / sparkle around the camera ----------
export function dust({ seed = 5, count = 260, color = 0xfff6d0, size = 0.12, r = [6, 30] } = {}) {
  const rng = makeRng(seed);
  const pts = new THREE.Points(
    new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(Array.from({ length: count }, () => { const v = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize().multiplyScalar(rng.range(r[0], r[1])); return [v.x, v.y, v.z]; }).flat(), 3)),
    new THREE.PointsMaterial({ color, size, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
  pts.frustumCulled = false;
  return { object: pts, update(t, cam) { if (cam) pts.position.copy(cam.position); pts.rotation.y = t * 0.05; pts.position.y += Math.sin(t * 0.4) * 0.3; } };
}

// ---------- light shafts: additive soft cones from a source toward the ground ----------
export function lightShafts({ from = [0, 300, -500], count = 5, length = 420, radius = 26, color = 0xffd8a0, seed = 4, spread = 0.5, aim = [0, 0, 0] } = {}) {
  const r = makeRng(seed), g = new THREE.Group();
  const geo = new THREE.CylinderGeometry(radius * 0.3, radius, length, 16, 1, true).translate(0, -length / 2, 0);
  const tx = document.createElement("canvas"); tx.width = 4; tx.height = 128; const c = tx.getContext("2d");
  const gr = c.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, "rgba(255,255,255,0.0)"); gr.addColorStop(0.15, "rgba(255,255,255,0.5)"); gr.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = gr; c.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(tx);
  const m = new THREE.MeshBasicMaterial({ color, map: t, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide, fog: false });
  const dir0 = new THREE.Vector3(...aim).sub(new THREE.Vector3(...from)).normalize();
  for (let i = 0; i < count; i++) {
    const s = new THREE.Mesh(geo, m); s.position.set(...from);
    const d = dir0.clone().add(new THREE.Vector3(r.range(-spread, spread), r.range(-spread * 0.3, spread * 0.3), r.range(-spread, spread))).normalize();
    s.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d); s.scale.set(r.range(0.6, 1.3), r.range(0.8, 1.2), r.range(0.6, 1.3));
    g.add(s);
  }
  return { object: g, material: m, update(t) { m.opacity = m.userData.base ?? 0.18; g.children.forEach((s, i) => { s.material.opacity = m.opacity; s.rotation.y += 0; }); } };
}
