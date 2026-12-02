// Giant hero assets. Each factory returns { object, update(t, state, u, ctx) }; a shot drives it through
// "giants": { "<name>": { ...state } }. Always frame them with a scale reference (people, houses, a road).
import { THREE, makeRng, tex, solid, M, Kit, ease, V3, U } from "./core.js";
import { cloudLayer } from "./sky.js";
import { lightShafts } from "./life.js";
import { T } from "./props.js";

// ---------- the giant eye in the clouds ----------
function eyeTextures(seed) {
  const r = makeRng(seed);
  const veins = Array.from({ length: 30 }, () => ({ a: r() * Math.PI * 2, f: 3 + r() * 6, ph: r() * 6 }));
  const w = 1024, h = 512, draw = (glow) => (g) => {
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const phi = (x / w) * Math.PI * 2, th = (y / h) * Math.PI;
      const dz = Math.sin(phi) * Math.sin(th), dx = -Math.cos(phi) * Math.sin(th), dy = Math.cos(th);
      const ang = Math.acos(Math.min(1, dz)), around = Math.atan2(dy, dx);
      let R, G, B, e = 0;
      if (ang < 0.16) { R = 8; G = 6; B = 10; }
      else if (ang < 0.42) {
        const k = (ang - 0.16) / 0.26, streak = 0.72 + 0.28 * Math.sin(around * 38 + Math.sin(around * 7) * 2) * (0.7 + 0.3 * Math.sin(around * 11 + k * 9));
        R = (255 - 50 * k) * streak; G = (200 - 125 * k) * streak; B = 40 * streak + 20 * (1 - k);
        if (ang < 0.19) { R *= 0.55; G *= 0.45; } // dark collarette around the pupil
        if (ang > 0.39) { R *= 0.35; G *= 0.3; B *= 0.3; }
        e = (1 - k * 0.6) * streak;
      } else {
        R = 240; G = 234; B = 226;
        for (const v of veins) { const d = Math.abs(Math.sin((around - v.a) + Math.sin(ang * v.f + v.ph) * 0.15)); if (d < 0.022 && ang > 0.46) { const s = 1 - d / 0.022; R = R * (1 - s) + 200 * s; G = G * (1 - s) + 50 * s; B = B * (1 - s) + 55 * s; } }
        const shade = Math.min(1, ang / 2.2); R *= 1 - 0.25 * shade; G *= 1 - 0.3 * shade; B *= 1 - 0.3 * shade;
      }
      const i = (y * w + x) * 4;
      if (glow) { img.data[i] = 255 * e; img.data[i + 1] = 150 * e; img.data[i + 2] = 30 * e; }
      else { img.data[i] = R; img.data[i + 1] = G; img.data[i + 2] = B; }
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  };
  return [tex("eye:col:" + seed, w, h, draw(false), { repeat: false }), tex("eye:glow:" + seed, w, h, draw(true), { repeat: false })];
}
export function giantEye(ctx, { pos = [0, 300, -520], radius = 70, seed = 4242, storm = true, shafts = true, lidColor = 0x6e3e62 } = {}) {
  const R = radius, P = V3(pos), root = new THREE.Group(); root.position.copy(P);
  const ballG = new THREE.Group(); root.add(ballG);
  const [map, emissiveMap] = eyeTextures(seed);
  ballG.add(new THREE.Mesh(new THREE.SphereGeometry(R, 96, 48), new THREE.MeshPhysicalMaterial({ map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 1.6, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.06, fog: false })));
  const lidTex = tex("lidskin", 256, 256, (g) => { g.fillStyle = "#ffffff"; g.fillRect(0, 0, 256, 256); g.strokeStyle = "rgba(0,0,0,.12)"; g.lineWidth = 3; for (let y = 10; y < 256; y += 22) { g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= 256; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + y) * 4); g.stroke(); } });
  const lidMat = new THREE.MeshStandardMaterial({ color: lidColor, map: lidTex, roughness: 0.6, side: THREE.DoubleSide, fog: false, envMapIntensity: 0.3 });
  const lidUp = new THREE.Mesh(new THREE.SphereGeometry(R * 1.06, 72, 24, 0, Math.PI * 2, 0, Math.PI / 2), lidMat);
  const lidDn = new THREE.Mesh(new THREE.SphereGeometry(R * 1.055, 72, 24, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lidMat);
  const lids = new THREE.Group(); lids.add(lidUp, lidDn); ballG.add(lids);
  for (const lid of [lidUp, lidDn]) { const rim = new THREE.Mesh(new THREE.TorusGeometry(R * 1.06, R * 0.046, 10, 96), lidMat); rim.rotation.x = Math.PI / 2; lid.add(rim); }
  const lashM = solid(0x1c1620, { roughness: 0.5, fog: false });
  for (let i = 0; i <= 22; i++) {
    const a = -1.25 + (i / 22) * 2.5, RR = R * 1.08, lash = new THREE.Mesh(new THREE.ConeGeometry(R * 0.023, R * (0.19 + 0.09 * Math.cos(a)), 6), lashM);
    const dir = new THREE.Vector3(Math.sin(a), -0.55, Math.cos(a)).normalize();
    lash.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); lash.position.set(Math.sin(a) * RR, 0, Math.cos(a) * RR).addScaledVector(dir, R * 0.085); lidUp.add(lash);
  }
  const setLids = (c) => { lidUp.rotation.x = THREE.MathUtils.lerp(-0.36, 0.02, c); lidDn.rotation.x = THREE.MathUtils.lerp(0.62, -0.02, c); };
  const glowLight = new THREE.PointLight(0xffa040, 0, R * 30, 0); glowLight.position.set(0, -R * 0.6, R * 1.6); root.add(glowLight);
  // storm ring: dark clouds wrapped around the eye, a brighter outer layer
  let stormMat = null;
  if (storm) {
    stormMat = new THREE.MeshStandardMaterial({ color: 0x4a4a6a, roughness: 1, emissive: 0x2a2a44, emissiveIntensity: 0.35, fog: false });
    const r = makeRng(seed + 1), list = [], list2 = [];
    for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2, rr = R * r.range(1.55, 2.1); list.push({ x: Math.cos(a) * rr * 1.45, y: Math.sin(a) * rr * 0.72, z: -R * 0.5 + r.range(-15, 15), s: R * r.range(0.22, 0.34), v: i }); }
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + 0.2, rr = R * r.range(2.3, 3.0); list2.push({ x: Math.cos(a) * rr * 1.5, y: Math.sin(a) * rr * 0.6 - R * 0.2, z: -R * 0.9 + r.range(-20, 20), s: R * r.range(0.3, 0.45), v: i }); }
    const fakeSky = { cloudMat: stormMat };
    root.add(cloudLayer(fakeSky, { list }), cloudLayer(ctx.sky, { list: list2 }));
  }
  let shaftsObj = null;
  if (shafts) { shaftsObj = lightShafts({ from: [0, -R * 0.5, R * 0.3], aim: [0, -P.y, R * 5], count: 5, length: P.y * 1.5, radius: R * 0.32, spread: 0.3 }); root.add(shaftsObj.object); }
  ctx.scene.add(root);
  const tmp = new THREE.Vector3();
  return {
    object: root, position: P,
    update(t, s = {}, u = 0, c = {}) {
      root.visible = s.hidden !== true;
      let close = s.closed ? 1 : 0;
      if (s.wink) { const w = s.wink; close = u < w[0] ? 0 : u < w[1] ? ease((u - w[0]) / (w[1] - w[0])) : u < w[2] ? 1 : u < w[3] ? 1 - ease((u - w[2]) / (w[3] - w[2])) : 0; }
      if (s.open !== undefined) close = 1 - ease(u / Math.max(0.01, s.open));
      setLids(close);
      const target = s.gaze === "camera" || s.gaze === undefined ? c.camera?.position ?? tmp.set(0, 0, 0) : V3(s.gaze);
      ballG.lookAt(target);
      ballG.rotateX(0.02 * Math.sin(t * 2.1)); ballG.rotateY(0.03 * Math.sin(t * 1.3));
      glowLight.intensity = (s.glow ?? 0.6) * (1 - close) * 3;
      root.scale.setScalar(1 + 0.004 * Math.sin(t * 1.6));
      if (shaftsObj) { shaftsObj.object.visible = (s.shafts ?? 0) > 0; shaftsObj.material.opacity = (s.shafts ?? 0) * (1 - close * 0.7); shaftsObj.object.children.forEach((m) => (m.material.opacity = shaftsObj.material.opacity)); }
      if (stormMat && c.grade) { stormMat.emissive.setHex(c.grade.cloudGlow); stormMat.emissiveIntensity = 0.12; stormMat.color.setHex(0x4a4a6a).lerp(new THREE.Color(c.grade.fog), 0.12); }
    },
  };
}

// ---------- giant snail (voronoi cracked-leather skin, log-spiral shell, eye stalks, sprout) ----------
function voronoiBump(seed, size = 512, n = 70) {
  return tex("voronoi:" + seed, size, size, (g) => {
    const r = makeRng(seed), pts = Array.from({ length: n }, () => [r() * size, r() * size]), img = g.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let d1 = 1e9, d2 = 1e9;
      for (const [px, py] of pts) { let dx = Math.abs(x - px), dy = Math.abs(y - py); if (dx > size / 2) dx = size - dx; if (dy > size / 2) dy = size - dy; const d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
      const e = Math.min(1, (Math.sqrt(d2) - Math.sqrt(d1)) / 6), v = 255 * (0.25 + 0.75 * e), i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  });
}
function shellGeometry() {
  const segs = 260, rad = 28, turns = 2.6, k = 0.16, R0 = 6, pos = [], col = [], idx = [];
  const cream = new THREE.Color(0xf1d9a4), caramel = new THREE.Color(0xc98a45), dark = new THREE.Color(0x8a5a2b), c = new THREE.Color();
  for (let i = 0; i <= segs; i++) {
    const th = (i / segs) * turns * Math.PI * 2, R = R0 * Math.exp(k * th), rho = R * 0.47, cy = R * Math.sin(th), cz = R * Math.cos(th);
    const N = new THREE.Vector3(0, -Math.sin(th), -Math.cos(th));
    for (let j = 0; j <= rad; j++) {
      const ph = (j / rad) * Math.PI * 2;
      pos.push(Math.sin(ph) * rho * 0.95, cy + N.y * Math.cos(ph) * rho, cz + N.z * Math.cos(ph) * rho);
      const band = 0.5 + 0.5 * Math.sin(th * 7.5); c.copy(cream).lerp(caramel, band); if (band > 0.93) c.lerp(dark, 0.6); col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < rad; j++) { const a = i * (rad + 1) + j, b = a + rad + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function giantSnail(ctx, { pos = [0, 0, 0], rot = 0, scale = 1, seed = 77, skin = 0x5e7088 } = {}) {
  const root = new THREE.Group(), snail = new THREE.Group(); root.add(snail); root.position.set(...pos); root.rotation.y = rot; root.scale.setScalar(scale);
  const bump = voronoiBump(seed); bump.repeat.set(5, 3);
  const skinM = new THREE.MeshPhysicalMaterial({ color: skin, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.25, bumpMap: bump, bumpScale: 2.2 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(15, 95, 12, 32).rotateX(Math.PI / 2), skinM); body.scale.set(1.15, 0.62, 1); body.position.set(0, 9, 10); body.castShadow = body.receiveShadow = true; snail.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(17, 40, 28), skinM); head.scale.set(1.05, 1.25, 1); head.position.set(0, 24, -50); head.castShadow = true; snail.add(head);
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 12), solid(0x1a1d26, { roughness: 0.4 })); mouth.scale.set(1.3, 0.35, 0.6); mouth.position.set(0, 17, -66); snail.add(mouth);
  const lip = new THREE.Mesh(new THREE.CapsuleGeometry(1.6, 14, 6, 12).rotateZ(Math.PI / 2), skinM); lip.position.set(0, 20, -66.5); snail.add(lip);
  const stalks = [];
  for (const s of [-1, 1]) {
    const p = new THREE.Group(); p.position.set(s * 6, 36, -52); p.rotation.set(-0.25, 0, s * -0.38);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 3.2, 34, 16), skinM); st.position.y = 17; st.castShadow = true; p.add(st);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(4, 24, 16), new THREE.MeshPhysicalMaterial({ color: 0x14161c, roughness: 0.08, clearcoat: 1 })); ball.position.set(0, 35, 0); p.add(ball);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 2.3, 1.2) })); glint.position.set(0, 36.2, -3.4); p.add(glint);
    snail.add(p); stalks.push(p);
  }
  const shell = new THREE.Mesh(shellGeometry(), new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.35, clearcoat: 0.5 }));
  shell.position.set(0, 52, 38); shell.rotation.x = -0.15; shell.scale.setScalar(0.58); shell.castShadow = true; snail.add(shell);
  const sprout = new THREE.Group(); sprout.position.set(0, 98, 40);
  for (const r of [-0.6, 0.6]) { const leaf = new THREE.Mesh(new THREE.SphereGeometry(3, 12, 8), solid(0x4caf3a)); leaf.scale.set(1, 0.35, 0.6); leaf.position.x = r * 3; leaf.rotation.z = r; sprout.add(leaf); }
  snail.add(sprout);
  ctx.scene.add(root);
  return {
    object: root,
    update(t, s = {}, u = 0) {
      root.visible = s.hidden !== true;
      if (s.pos) root.position.set(...s.pos);
      if (s.rot !== undefined) root.rotation.y = s.rot;
      if (s.crawl) root.position.z -= s.crawl * t; // world units/s along its local forward (-z)
      body.scale.z = 1 + 0.03 * Math.sin(t * 3); head.position.y = 24 + 0.8 * Math.sin(t * 3);
      stalks.forEach((p, i) => { p.rotation.x = -0.25 + 0.08 * Math.sin(t * 1.7 + i); p.rotation.z = (i ? -1 : 1) * 0.38 + 0.05 * Math.sin(t * 1.3 + i * 2); });
    },
  };
}

// ---------- falling golden mansion (with an impact dust ring) ----------
export function fallingMansion(ctx, { pos = [0, 0, 0], rot = 0, scale = 1, from = 400 } = {}) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); root.position.set(...pos); root.rotation.y = rot; root.scale.setScalar(scale);
  const k = new Kit(), gold = M.gold(), white = 0xfff8e8;
  k.box(40, 1.5, 28, white, { y: 0.75 });
  k.box(34, 14, 22, 0xe8b923, { y: 8.5, mat: gold });
  for (let i = 0; i < 9; i++) { k.cyl(0.8, 0.9, 12, white, { x: -16 + i * 4, y: 7.5, z: 12, seg: 10 }); }
  for (let i = 0; i < 8; i++) k.box(2.2, 3.4, 0.3, 0xbfe8ff, { x: -14 + i * 4, y: 9, z: 11.1, mat: M.glow(), noShadow: true });
  k.box(38, 1.2, 26, white, { y: 15.6 });
  for (let i = 0; i < 19; i++) k.box(0.3, 1.6, 0.3, white, { x: -18 + i * 2, y: 17, z: 12.6 });
  k.box(38, 0.3, 0.3, white, { y: 17.8, z: 12.6 });
  for (const [x, z] of [[-17, -11], [17, -11], [-17, 11], [17, 11]]) { k.cyl(2.2, 2.4, 22, 0xe8b923, { x, y: 11, z, mat: gold, seg: 12 }); k.cone(2.8, 6, 0xe8b923, { x, y: 25, z, mat: gold, seg: 12 }); k.sphere(0.6, 0xfff6d8, { x, y: 28.4, z, mat: M.glow(), noShadow: true }); }
  k.cyl(7, 7, 4, 0xe8b923, { y: 18, mat: gold, seg: 20 }); k.sphere(7, 0x3a8a4a, { y: 20, sy: 0.85, mat: M.glossy(), detail: 2 });
  k.build(body);
  // dust ring + debris chunks (shown after impact)
  const dustM = new THREE.MeshStandardMaterial({ color: 0xd8c8b0, roughness: 1, transparent: true, opacity: 0.9, depthWrite: false });
  const dustRing = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), dustM, 28); root.add(dustRing);
  const r = makeRng(5), puffs = Array.from({ length: 28 }, (_, i) => ({ a: (i / 28) * 6.28 + r() * 0.2, s: r.range(3, 6), v: r.range(0.8, 1.2) }));
  ctx.scene.add(root);
  const mm = new THREE.Matrix4(), q = new THREE.Quaternion();
  return {
    object: root,
    update(t, s = {}, u = 0) {
      root.visible = s.hidden !== true && !!(s.fall || s.landed); // only in shots that name it (fall or landed)
      // fall: [u0, u1] of the shot; before → up high, after → landed
      const f = s.fall ? Math.min(1, Math.max(0, (u - s.fall[0]) / (s.fall[1] - s.fall[0]))) : s.landed ? 1 : 0;
      const fy = (s.from ?? from) * (1 - f * f);
      body.position.y = s.fall || s.landed ? fy : 0;
      body.rotation.set((1 - f) * 0.5 * Math.sin(t * 1.3), (1 - f) * t * 0.4, (1 - f) * 0.35);
      const after = s.fall ? Math.max(0, (u - s.fall[1]) * (s.dur ?? 2)) : s.landed ? 2 : 0;
      dustRing.visible = after > 0;
      puffs.forEach((p, i) => { const d = 22 + after * 14 * p.v, sc = p.s * (0.6 + after * 0.8) * Math.max(0, 1 - after / 3); dustRing.setMatrixAt(i, mm.compose(new THREE.Vector3(Math.cos(p.a) * d, 2 + after * 1.5, Math.sin(p.a) * d), q, new THREE.Vector3(sc, sc * 0.7, sc))); });
      dustRing.instanceMatrix.needsUpdate = true;
    },
  };
}

export const GIANTS = { eye: giantEye, snail: giantSnail, fallingMansion };
