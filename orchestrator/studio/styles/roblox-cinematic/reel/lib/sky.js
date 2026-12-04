// Layered sky: gradient dome with sun disc + glow, a painted cumulus layer (the style kit's painted sky: soft clouds
// densest near the horizon, drawn on a canvas), drifting cirrus streaks, stars, a moon; instanced cumulus layers for
// set pieces only (3D cloud clumps in an open sky read as balloons in low shots: kit STYLE_NOTES).
import { THREE, U, makeRng, mergeGeometries } from "./core.js";
export { applyGrade };

const SKY_FRAG = /* glsl */ `
uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 sunCol; uniform vec3 sunDir; uniform vec3 cloudCol;
uniform float sunDisc; uniform float stars; uniform float cirrus; uniform float time; uniform sampler2D paintTex; uniform float painted;
varying vec3 vP;
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0., w = .5; for (int i = 0; i < 4; i++){ a += w*n2(p); p *= 2.07; w *= .5; } return a / .9375; }
void main(){
  vec3 d = normalize(vP); float h = d.y;
  float hh = clamp(h * 2.2, 0., 1.);
  vec3 c = mix(bottom, mid, smoothstep(0., .35, hh)); c = mix(c, top, smoothstep(.3, 1., hh));
  if (h < 0.) c = bottom;
  if (painted > 0. && h > -0.02) {           // painted cumulus: equirect lookup of the canvas (top of canvas = zenith)
    vec2 uv = vec2(atan(d.z, d.x) / 6.2831853 + .5, 1. - acos(clamp(h, -1., 1.)) / 3.1415927);
    vec4 pc = texture2D(paintTex, uv);
    c = mix(c, cloudCol * (.84 + .16 * pc.r), pc.a * painted);
  }
  float sd = max(dot(d, normalize(sunDir)), 0.);
  c += sunCol * (pow(sd, 6.) * .28 + pow(sd, 48.) * .55) * sunDisc;
  c += sunCol * smoothstep(.99935, .99965, sd) * 5. * sunDisc;
  if (cirrus > 0. && h > 0.) {                 // high wispy streaks, stretched along x, drifting
    vec2 p = d.xz / (h + .12) * 1.3;
    float n = fbm(p * vec2(.55, 2.4) + vec2(time * .015, 0.)) * .7 + fbm(p * 1.7 + 3.1) * .3;
    float k = smoothstep(.5, .82, n) * smoothstep(.02, .3, h) * (1. - smoothstep(.75, 1., h)) * cirrus;
    c = mix(c, cloudCol, k * .55);
  }
  if (stars > 0. && h > 0.) { vec2 g = floor(d.xz / (h + .3) * 260.); float s = step(.9965, h21(g)) * h21(g + 7.); c += vec3(s * 2.2 * stars * smoothstep(0., .3, h)); }
  gl_FragColor = vec4(c, 1.);
}`;

export function createSky(engine) {
  const u = {
    top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bottom: { value: new THREE.Color() },
    sunCol: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, cloudCol: { value: new THREE.Color(1, 1, 1) },
    sunDisc: { value: 1 }, stars: { value: 0 }, cirrus: { value: 0.7 }, time: U.time,
    paintTex: { value: paintedClouds() }, painted: { value: 0 },
  };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(6000, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u,
    vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: SKY_FRAG,
  }));
  dome.renderOrder = 10; // last among opaques: only fills pixels nothing covered (depth test, no depth write)
  dome.frustumCulled = false; // (was swallowed by the comment above: the kit's "no // mid-line" lesson)
  engine.scene.add(dome);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(160, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.2, 2.0), fog: false }));
  moon.visible = false; engine.scene.add(moon);
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xd8e6ff, emissiveIntensity: 0.3 });
  cloudMat.onBeforeCompile = (sh) => { // soft rim: clouds lighten toward their silhouette (fake scattering)
    sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>",
      "#include <emissivemap_fragment>\n float rim = 1. - abs(dot(normalize(vViewPosition), normal)); totalEmissiveRadiance += emissive * pow(rim, 2.) * 1.6;");
  };
  return { dome, moon, uniforms: u, cloudMat, update: (cam) => { dome.position.copy(cam.position); } };
}

function applyGrade(engine, sky, g) {
  const u = sky.uniforms;
  u.top.value.setHex(g.sky[0]); u.mid.value.setHex(g.sky[1]); u.bottom.value.setHex(g.sky[2]);
  u.sunCol.value.setHex(g.sun); u.sunDisc.value = g.sunDisc; u.stars.value = g.stars; u.cirrus.value = g.cirrus;
  u.painted.value = g.painted ?? 1; // every outdoor grade paints its clouds (tinted by g.cloud)
  u.cloudCol.value.setHex(g.cloud);
  engine.sunDir.set(...g.sunDir).normalize(); u.sunDir.value.copy(engine.sunDir);
  engine.sun.color.setHex(g.sun); engine.sun.intensity = g.sunI;
  engine.hemi.color.setHex(g.hemi[0]); engine.hemi.groundColor.setHex(g.hemi[1]); engine.hemi.intensity = g.hemi[2];
  engine.scene.fog.color.setHex(g.fog);
  sky.cloudMat.color.setHex(g.cloud); sky.cloudMat.emissive.setHex(g.cloudGlow); sky.cloudMat.emissiveIntensity = g.cloudGlowI;
  sky.moon.visible = !!g.moon;
  U.cloudShadow.value = g.cloudShadow; U.windowGlow.value = g.windows;
  const p = engine.post, gp = g.post;
  p.exposure = g.exp; p.saturation = gp.saturation; p.contrast = gp.contrast; p.vignette = gp.vignette; p.sepia = gp.sepia; p.grain = gp.grain;
  p.tint.setRGB(...gp.tint); p.lift.setRGB(...gp.lift);
}

// ---------- painted cumulus (kit demo/scene.js skyTex): 60 soft clouds + wisps on a transparent 2048×1024 canvas,
// densest near the horizon; the shader tints them with the grade's cloud colour ----------
let PAINTED = null;
function paintedClouds() {
  if (PAINTED) return PAINTED;
  const c = document.createElement("canvas"); c.width = 2048; c.height = 1024;
  const g = c.getContext("2d"), w = c.width, h = c.height, rnd = makeRng(4242);
  for (let i = 0; i < 60; i++) {
    const cx = rnd() * w, cy = h * (0.18 + 0.3 * Math.pow(rnd(), 0.6)), sc = 0.5 + rnd() * 1.2, wisp = rnd() < 0.35;
    for (let k = 0; k < (wisp ? 5 : 10); k++) {
      const x = cx + (rnd() - 0.5) * 140 * sc, y = cy + (rnd() - 0.5) * (wisp ? 8 : 34) * sc;
      const r = (wisp ? 60 : 30 + rnd() * 30) * sc, gg = g.createRadialGradient(x, y, 0, x, y, r);
      // r channel: a touch of shade toward each puff's bottom (the shader reads it as light)
      const tone = Math.round(255 - 40 * Math.max(0, (y - cy) / (34 * sc)));
      gg.addColorStop(0, `rgba(${tone},${tone},${tone},${wisp ? 0.35 : 0.85})`); gg.addColorStop(1, `rgba(${tone},${tone},${tone},0)`);
      g.fillStyle = gg; g.beginPath(); g.ellipse(x, y, r * (wisp ? 3 : 1.3), r * (wisp ? 0.35 : 0.8), 0, 0, 7); g.fill();
    }
  }
  PAINTED = new THREE.CanvasTexture(c);
  PAINTED.wrapS = THREE.RepeatWrapping; PAINTED.anisotropy = 4;
  return PAINTED;
}

// ---------- cumulus: puff-cluster geometry variants, instanced in layers ----------
const PUFFS = [];
function puffVariants() {
  if (PUFFS.length) return PUFFS;
  const r = makeRng(9001);
  for (let v = 0; v < 5; v++) {
    const n = 7 + v * 2, geos = [];
    for (let j = 0; j < n; j++) {
      const t = j / (n - 1) - 0.5, rad = (0.55 + 0.45 * Math.cos(t * Math.PI)) * (0.7 + r() * 0.5);
      const s = new THREE.IcosahedronGeometry(rad, 1); // detail 1 + the sphere's own smooth normals: 4× fewer triangles than detail 2, still soft
      s.translate(t * (2.6 + v * 0.35) + (r() - 0.5) * 0.3, rad * 0.35 + r() * 0.25, (r() - 0.5) * 0.9);
      geos.push(s);
      if (r() < 0.6) { const s2 = new THREE.IcosahedronGeometry(rad * 0.7, 1); s2.translate(t * 2.4 + (r() - 0.5), rad * 0.9 + r() * 0.3, (r() - 0.5) * 0.6); geos.push(s2); }
    }
    const g = mergeGeometries(geos.map((x) => x.toNonIndexed()));
    const p = g.attributes.position; // flatten the base
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.05) p.setY(i, 0.05 + (p.getY(i) - 0.05) * 0.15); // keep smooth normals
    PUFFS.push(g);
  }
  return PUFFS;
}
// a layer of clouds. place: "ring" (around center between r0..r1), "box" ({x0,x1,z0,z1}), or explicit list [{x,y,z,s}]
export function cloudLayer(sky, { seed = 7, count = 30, center = [0, 0], r = [800, 2200], y = [220, 360], s = [40, 90], box = null, list = null, stretch = 1, castShadow = false } = {}) {
  const rng = makeRng(seed), vars = puffVariants();
  const per = vars.map(() => []);
  const items = list || Array.from({ length: count }, () => {
    let x, z;
    if (box) { x = rng.range(box[0], box[1]); z = rng.range(box[2], box[3]); }
    else { const a = rng() * Math.PI * 2, d = rng.range(r[0], r[1]); x = center[0] + Math.cos(a) * d; z = center[1] + Math.sin(a) * d; }
    return { x, y: rng.range(y[0], y[1]), z, s: rng.range(s[0], s[1]) };
  });
  items.forEach((it, i) => per[(it.v ?? i) % vars.length].push(it));
  const g = new THREE.Group();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  per.forEach((list2, k) => {
    if (!list2.length) return;
    const im = new THREE.InstancedMesh(vars[k], sky.cloudMat, list2.length);
    list2.forEach((it, i) => {
      q.setFromEuler(e.set(0, it.ry ?? rng() * Math.PI * 2, 0));
      m.compose(new THREE.Vector3(it.x, it.y, it.z), q, new THREE.Vector3(it.s * stretch * (it.sx ?? 1), it.s * (it.sy ?? 0.85), it.s * (it.sz ?? 1)));
      im.setMatrixAt(i, m);
    });
    im.castShadow = castShadow; im.receiveShadow = false; im.computeBoundingSphere();
    g.add(im);
  });
  return g;
}
