// Landscape layers: rolling patchwork terrain (mint / pale yellow / lavender fields with hedge lines), low-poly
// snow-capped mountains, clustered forests (lollipop trees, conifers, bushes), roads. All static: merged or instanced.
import { THREE, makeRng, fbm, noise2, tex, withCloudShadow, Kit, M, mat, U } from "./core.js";

// field colours from the style kit (demo/scene.js): greens, pale yellow-green, lilac
const FIELD = ["#3dbb45", "#58cc48", "#33ad42", "#c6dc45", "#9e8ae6", "#6fd245", "#48c455"];
const HEDGE = "#2f8f3c"; // the dark base that shows between fields as hedgerows

// flat zones: [{x, z, w, d, h}] rectangles (h = height, default 0) or [{x, z, r, h}] circles; hills fade in beyond `fade`
export function makeHeight({ seed = 3, zones = [], amp = 34, far = 150, fade = 140, scale = 0.0042 } = {}) {
  const ox = seed * 17.3, oz = seed * 9.1;
  const zoneDist = (x, z) => {
    let best = Infinity, h = 0;
    for (const zn of zones) {
      let d;
      if (zn.r) d = Math.hypot(x - zn.x, z - zn.z) - zn.r;
      else { const dx = Math.max(Math.abs(x - zn.x) - zn.w / 2, 0), dz = Math.max(Math.abs(z - zn.z) - zn.d / 2, 0); d = Math.hypot(dx, dz); }
      if (d < best) { best = d; h = zn.h || 0; }
    }
    return [best, h];
  };
  return (x, z) => {
    const [d, h0] = zones.length ? zoneDist(x, z) : [Infinity, 0];
    const k = zones.length ? THREE.MathUtils.smoothstep(d, 0, fade) : 1;
    const r = Math.hypot(x, z);
    const hills = fbm(x * scale + ox, z * scale + oz, 4) - 0.42;
    const big = (fbm(x * scale * 0.33 + 50, z * scale * 0.33 + 20, 3) - 0.35) * far * THREE.MathUtils.smoothstep(r, 600, 2200);
    return h0 * (1 - k) + k * (hills * amp * (1 + r / 900) + Math.max(0, big));
  };
}

function patchworkTexture(seed, size) {
  return tex(`patchwork:${seed}`, 2048, 2048, (g, w, h) => {
    const r = makeRng(seed);
    g.fillStyle = HEDGE; g.fillRect(0, 0, w, h);
    // fields: rows of rectangles with jittered widths, a few rotated districts
    for (let pass = 0; pass < 2; pass++) {
      g.save();
      if (pass) { g.translate(w / 2, h / 2); g.rotate(0.35); g.translate(-w / 2, -h / 2); g.globalAlpha = 1; }
      let y = pass ? r.range(0, 300) : 0;
      while (y < (pass ? h * 0.6 : h)) {
        const rh = r.range(26, 70); let x = pass ? r.range(400, 900) : 0;
        while (x < (pass ? 1500 : w)) {
          const rw = r.range(30, 110), c = r.pick(FIELD);
          g.fillStyle = c; g.fillRect(x + 1.5, y + 1.5, rw - 3, rh - 3);
          // crop rows on every field (kit: a stripe texture on all tiles), across or along the field
          g.fillStyle = "rgba(0,0,0,.07)";
          if (r() < 0.5) for (let k = x + 3; k < x + rw - 3; k += 5) g.fillRect(k, y + 2, 2, rh - 4);
          else for (let k = y + 3; k < y + rh - 3; k += 5) g.fillRect(x + 2, k, rw - 4, 2);
          if (r() < 0.12) { g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(x + 4, y + 4, rw - 8, rh - 8); }
          x += rw;
        }
        y += rh;
      }
      g.restore();
    }
    // hedge lines + noise speckle
    g.strokeStyle = "rgba(35,105,48,.6)"; g.lineWidth = 2.2;
    for (let i = 0; i < 70; i++) { g.beginPath(); const x0 = r() * w, y0 = r() * h; g.moveTo(x0, y0); g.lineTo(x0 + r.range(-300, 300), y0 + r.range(-40, 40)); g.stroke(); }
    const img = g.getImageData(0, 0, w, h), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = ((((i >> 2) * 2654435761) >>> 0) % 1000 / 1000 - 0.5) * 10; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    g.putImageData(img, 0, 0);
  });
}

// the terrain mesh: a radial-density grid (fine near the centre, coarse far out) displaced by `heightAt`
export function terrain({ seed = 3, size = 9000, seg = 180, heightAt, center = [0, 0], baseColor = 0xffffff, texSpan = 2400 } = {}) {
  const g = new THREE.PlaneGeometry(2, 2, seg, seg); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, uv = g.attributes.uv, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const gx = p.getX(i), gz = p.getZ(i);
    const x = center[0] + Math.sign(gx) * Math.pow(Math.abs(gx), 1.7) * size / 2, z = center[1] + Math.sign(gz) * Math.pow(Math.abs(gz), 1.7) * size / 2;
    const y = heightAt(x, z);
    p.setXYZ(i, x, y, z);
    uv.setXY(i, x / texSpan + 0.5, z / texSpan + 0.5);
    const slope = (heightAt(x + 6, z) - y) / 6, light = 0.94 + Math.max(-0.12, Math.min(0.14, -slope * 0.9)) + (noise2(x * 0.02, z * 0.02) - 0.5) * 0.06;
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = light;
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const t = patchworkTexture(seed, 2048);
  const m = withCloudShadow(new THREE.MeshLambertMaterial({ map: t, vertexColors: true, color: baseColor })) // Lambert: rough ground, ~40% cheaper than PBR on SwiftShader;
  const base = m.onBeforeCompile; // + a circular cut-out (U.hole: x, z, r, on) so a pit can open in the ground
  m.onBeforeCompile = (sh) => { base(sh); sh.uniforms.uHole = U.hole; sh.fragmentShader = sh.fragmentShader.replace("uniform float uCloud;", "uniform float uCloud; uniform vec4 uHole;").replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n if (uHole.w > 0. && distance(vCWorld.xz, uHole.xy) < uHole.z) discard;"); };
  m.customProgramCacheKey = () => "terrain-hole";
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
  mesh.renderOrder = 5; // after the props/buildings that cover it (less overdraw: its centre-sorted z is useless)
  return mesh;
}

// low-poly mountains with snow caps and green feet (one merged flat-shaded mesh)
export function mountains({ seed = 5, count = 14, r = [1500, 2400], h = [260, 620], center = [0, 0], arc = [0, Math.PI * 2], snow = 0.55 } = {}) {
  const rng = makeRng(seed), kit = new Kit({ castShadow: false });
  // pale lilac rock (kit)
  const rock = new THREE.Color(0xc3c8e6), rock2 = new THREE.Color(0xb3b6dc), green = new THREE.Color(0x5cb85a), white = new THREE.Color(0xffffff);
  for (let i = 0; i < count; i++) {
    const a = arc[0] + (arc[1] - arc[0]) * (i + rng() * 0.8) / count, d = rng.range(r[0], r[1]), hh = rng.range(h[0], h[1]), rad = hh * rng.range(1.0, 1.6);
    const geo = new THREE.IcosahedronGeometry(1, 2), p = geo.attributes.position;
    const c = new Float32Array(p.count * 3), seedN = rng() * 100;
    for (let k = 0; k < p.count; k++) {
      let x = p.getX(k), y = p.getY(k), z = p.getZ(k);
      if (y < 0) y *= 0.05;
      const n = noise2(x * 2.3 + seedN, z * 2.3 + y * 1.7) - 0.5;
      x *= 1 + n * 0.35; z *= 1 + n * 0.35; y = Math.max(0, y * (1 + n * 0.5));
      const peak = Math.pow(Math.max(0, y), 1.6);
      p.setXYZ(k, x * rad * (1 - 0.55 * peak), y * hh, z * rad * (1 - 0.55 * peak));
    }
    geo.computeVertexNormals();
    // colour per triangle by height (flat look)
    for (let k = 0; k < p.count; k += 3) {
      const yy = (p.getY(k) + p.getY(k + 1) + p.getY(k + 2)) / 3 / hh, cc = new THREE.Color();
      if (yy > 1 - snow * 0.75 + (rng() - 0.5) * 0.1) cc.copy(white); else if (yy < 0.12) cc.copy(green).lerp(rock, yy / 0.12 * 0.5); else cc.copy(rng() < 0.5 ? rock : rock2);
      for (let j = 0; j < 3; j++) { c[(k + j) * 3] = cc.r; c[(k + j) * 3 + 1] = cc.g; c[(k + j) * 3 + 2] = cc.b; }
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
    geo.translate(center[0] + Math.cos(a) * d, -10, center[1] + Math.sin(a) * d);
    kit.parts.has("m") || kit.parts.set("m", { material: M.flat(), geos: [], noShadow: true });
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(p.count * 2), 2));
    const idx = new Uint32Array(p.count); for (let k = 0; k < p.count; k++) idx[k] = k; geo.setIndex(new THREE.BufferAttribute(idx, 1));
    kit.parts.get("m").geos.push(geo);
  }
  return kit.build();
}

// ---------- trees ----------
const treeGeos = {};
function treeGeo(kind) {
  if (treeGeos[kind]) return treeGeos[kind];
  const k = new Kit(); const geos = {};
  if (kind === "lollipop") { geos.trunk = new THREE.CylinderGeometry(0.35, 0.5, 3.4, 6).translate(0, 1.7, 0); geos.crown = new THREE.IcosahedronGeometry(2.6, 1).scale(1, 0.92, 1).translate(0, 5.2, 0); }
  if (kind === "round") { geos.trunk = new THREE.CylinderGeometry(0.35, 0.5, 2.6, 6).translate(0, 1.3, 0); geos.crown = new THREE.IcosahedronGeometry(2.1, 1).translate(0, 4.4, 0); }
  if (kind === "conifer") {
    geos.trunk = new THREE.CylinderGeometry(0.3, 0.45, 2.0, 6).translate(0, 1, 0);
    const a = new THREE.ConeGeometry(2.6, 3.6, 7).translate(0, 3.4, 0), b = new THREE.ConeGeometry(2.0, 3.0, 7).translate(0, 5.2, 0), c = new THREE.ConeGeometry(1.3, 2.6, 7).translate(0, 6.9, 0);
    geos.crown = mergeAll([a, b, c]);
  }
  if (kind === "bush") { geos.trunk = null; geos.crown = mergeAll([new THREE.IcosahedronGeometry(1.2, 1).translate(0, 0.8, 0), new THREE.IcosahedronGeometry(0.9, 1).translate(0.9, 0.6, 0.2), new THREE.IcosahedronGeometry(0.85, 1).translate(-0.8, 0.55, -0.2)]); }
  if (kind === "palm") {
    geos.trunk = new THREE.CylinderGeometry(0.22, 0.35, 6, 6).translate(0, 3, 0);
    const leaves = []; for (let i = 0; i < 7; i++) { const l = new THREE.BoxGeometry(0.9, 0.12, 3.6).translate(0, 0, 1.8).rotateX(0.35).rotateY(i / 7 * Math.PI * 2).translate(0, 6, 0); leaves.push(l); }
    geos.crown = mergeAll(leaves);
  }
  treeGeos[kind] = geos; return geos;
}
function mergeAll(list) {
  const nonIdx = list.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of nonIdx) for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
  const pos = [], nor = [], uvs = [];
  for (const g of nonIdx) { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uvs.push(...g.attributes.uv.array); }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  return out;
}
const GREENS = [0x5cbf4a, 0x79d35a, 0x4aa84a, 0x8ad96a, 0x3f9a48, 0x9be070];
// a forest: clusters of trees placed where `allow(x, z)` is true, on the terrain height
export function forest({ seed = 11, clusters = 60, perCluster = [4, 14], spread = 40, area = [-1500, 1500, -1500, 1500], allow = () => true, heightAt = () => 0, kinds = { lollipop: 0.5, round: 0.2, conifer: 0.3 }, scale = [0.9, 1.8], greens = GREENS, cell = 600, castR = 700, list = null } = {}) {
  const rng = makeRng(seed), byKind = {};
  const kindList = Object.entries(kinds);
  const pickKind = () => { let x = rng(), acc = 0; for (const [k, w] of kindList) { acc += w; if (x <= acc) return k; } return kindList[0][0]; };
  const add = (k, x, z, s) => { (byKind[k] ||= []).push({ x, y: heightAt(x, z) - 0.2, z, s, ry: rng() * 6.28, color: rng.pick(greens) }); };
  if (list) for (const it of list) add(it.kind || pickKind(), it.x, it.z, it.s ?? rng.range(scale[0], scale[1]));
  else for (let c = 0; c < clusters; c++) {
    const cx = rng.range(area[0], area[1]), cz = rng.range(area[2], area[3]), n = rng.int(perCluster[0], perCluster[1]), k0 = pickKind();
    for (let i = 0; i < n; i++) {
      const x = cx + rng.range(-1, 1) * spread, z = cz + rng.range(-1, 1) * spread;
      if (!allow(x, z)) continue;
      add(rng() < 0.75 ? k0 : pickKind(), x, z, rng.range(scale[0], scale[1]));
    }
  }
  const group = new THREE.Group();
  const trunkMat = mat("trunk", () => withCloudShadow(new THREE.MeshLambertMaterial({ color: 0x8a5a3b })));
  const crownMat = mat("crown", () => withCloudShadow(new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true })));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  // instances are bucketed into cells (`cell` units) so each InstancedMesh gets a tight bounding sphere and is
  // frustum-culled; only cells within `castR` of the origin cast shadows (the shadow box never reaches further).
  const cellOf = (it) => `${Math.floor(it.x / cell)},${Math.floor(it.z / cell)}`;
  for (const [k, all] of Object.entries(byKind)) {
    const geos = treeGeo(k), cells = new Map();
    for (const it of all) { const key = cellOf(it); if (!cells.has(key)) cells.set(key, []); cells.get(key).push(it); }
    for (const list2 of cells.values()) {
      const cx = list2.reduce((a, it) => a + it.x, 0) / list2.length, cz = list2.reduce((a, it) => a + it.z, 0) / list2.length;
      const cast = Math.hypot(cx, cz) < castR;
      for (const part of ["trunk", "crown"]) {
        if (!geos[part]) continue;
        const im = new THREE.InstancedMesh(geos[part], part === "trunk" ? trunkMat : crownMat, list2.length);
        list2.forEach((it, i) => {
          q.setFromEuler(e.set(0, it.ry, 0));
          im.setMatrixAt(i, m4.compose(new THREE.Vector3(it.x, it.y, it.z), q, new THREE.Vector3(it.s, it.s * (k === "conifer" ? 1.15 : 1), it.s)));
          if (part === "crown") im.setColorAt(i, c.set(k === "palm" ? 0x3faa4a : it.color));
        });
        im.castShadow = cast; im.receiveShadow = part === "crown"; im.computeBoundingSphere();
        group.add(im);
      }
    }
  }
  return group;
}

// asphalt road strip along a polyline of [x,z] points, with white edges and yellow centre dashes
export function road(kit, pts, { width = 14, y = 0.06, heightAt = () => 0, dashes = true, edges = true, color = 0x5f6470, piece = 24 } = {}) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], L = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / piece));
    for (let k = 0; k < n; k++) { // short pieces that follow the ground, pitched to the slope
      const a = k / n, b = (k + 1) / n, len = L / n;
      const ax = x0 + (x1 - x0) * a, az = z0 + (z1 - z0) * a, bx = x0 + (x1 - x0) * b, bz = z0 + (z1 - z0) * b;
      const ha = heightAt(ax, az), hb = heightAt(bx, bz);
      kit.push({ x: (ax + bx) / 2, y: (ha + hb) / 2 + y, z: (az + bz) / 2, ry, rx: -Math.atan2(hb - ha, len) });
      kit.box(width, 0.3, len + 0.6, color, { noShadow: true });
      if (edges) for (const s of [-1, 1]) kit.box(0.45, 0.32, len + 0.6, 0xf2f2f2, { x: s * (width / 2 - 0.8), y: 0.01, noShadow: true });
      if (dashes) kit.box(0.45, 0.32, Math.min(4.2, len * 0.45), 0xffd23a, { y: 0.012, noShadow: true });
      kit.pop();
    }
  }
}
