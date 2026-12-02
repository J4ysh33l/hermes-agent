import * as THREE from 'three';
const W = 720, H = 1280, TOP = 50;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const HAZE = new THREE.Color('#f2c9a0');
scene.fog = new THREE.Fog(HAZE, 90, 330);
const cam = new THREE.PerspectiveCamera(52, W / H, 0.5, 700);

// sky: warm gradient dome
const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec3 p;void main(){float h=normalize(p).y;vec3 lo=vec3(.98,.78,.58),mid=vec3(.55,.75,.95),hi=vec3(.18,.38,.78);vec3 c=mix(lo,mid,smoothstep(-.05,.22,h));c=mix(c,hi,smoothstep(.2,.8,h));gl_FragColor=vec4(c,1.);}'}));
scene.add(sky);
scene.add(new THREE.HemisphereLight('#bfdcff', '#e0b98c', 1.0));
const sun = new THREE.DirectionalLight('#ffe2b0', 3.2);
sun.position.set(60, 90, 70); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, {left: -75, right: 75, top: 75, bottom: -75, near: 10, far: 260});
sun.shadow.bias = -0.0006; scene.add(sun);

const mat = (c, o = {}) => new THREE.MeshStandardMaterial({color: c, roughness: 0.55, metalness: 0, ...o});
function box(w, h, d, c, x, y, z, parent = scene, o = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c, o));
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
}
// studs texture for the baseplate
function studs(base, rep) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.arc(64, 64, 26, 0, 7); g.fill();
  g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.arc(68, 69, 26, 0, 7); g.fill();
  g.fillStyle = base; g.beginPath(); g.arc(64, 64, 24, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const grass = new THREE.Mesh(new THREE.BoxGeometry(700, 2, 700), new THREE.MeshStandardMaterial({map: studs('#5fae3e', 175), roughness: .8}));
grass.position.y = -1; grass.receiveShadow = true; scene.add(grass);

// the mountain: five tiers, wider at the bottom
const tierW = [64, 52, 42, 34, 26], tierCol = ['#8a7a68', '#9b8a74', '#b09c82', '#c9b89c', '#ece6da'];
tierW.forEach((w, k) => {
  box(w, 10, w * 0.78, tierCol[k], 0, 10 * k + 5, 0, scene, {roughness: .9});
  box(w + 0.4, 0.6, w * 0.78 + 0.4, k < 3 ? '#5fae3e' : k < 4 ? '#7ab648' : '#f4efe6', 0, 10 * k + 10.3, 0);
});
// wooden / nicer houses
function house(x, y, z, s, kind) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s); scene.add(g);
  const wall = kind === 0 ? '#9a6a3c' : kind === 1 ? '#d9c6a0' : '#f2f2f2';
  box(6, 4, 5, wall, 0, 2, 0, g);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(5.2, 2.6, 4), mat(kind === 0 ? '#5a3a22' : kind === 1 ? '#b0483a' : '#c8a64a'));
  roof.rotation.y = Math.PI / 4; roof.position.y = 5.3; roof.castShadow = true; g.add(roof);
  box(1.4, 2.4, 0.2, '#3a2a1a', 0, 1.2, 2.55, g); box(1.2, 1.2, 0.2, '#9fd3ff', -2, 2.6, 2.55, g); box(1.2, 1.2, 0.2, '#9fd3ff', 2, 2.6, 2.55, g);
  return g;
}
for (let i = 0; i < 9; i++) house(-45 + i * 11 + rnd() * 3, 0, 46 + rnd() * 16, 0.55 + rnd() * 0.15, 0);
for (let i = 0; i < 6; i++) house(-48 + rnd() * 6 - 4, 0, 18 - i * 9, 0.6, 0), house(48 + rnd() * 6, 0, 18 - i * 9, 0.6, 0);
for (let k = 1; k <= 2; k++) for (let i = 0; i < 4; i++) house(-tierW[k - 1] * 0.3 + i * tierW[k - 1] * 0.2, 10 * k + 10.6, tierW[k - 1] * 0.39 - 5, 0.7 + k * 0.3, Math.min(k, 2) - 0 === 0 ? 1 : 1);
// the mansion on top
const M = new THREE.Group(); M.position.set(0, TOP + 0.6, -2); scene.add(M);
box(18, 9, 11, '#f7f3ea', 0, 4.5, 0, M); box(20, 1, 13, '#d9b24a', 0, 9.5, 0, M); box(12, 5, 9, '#f7f3ea', 0, 12, 0, M); box(14, 1, 11, '#d9b24a', 0, 14.5, 0, M);
for (let i = -3; i <= 3; i++) box(1, 8.5, 1, '#ffffff', i * 2.4, 4.3, 6.3, M);
box(5, 6, 0.3, '#ffcf4a', 0, 3.2, 5.6, M, {metalness: .6, roughness: .3});
for (let i = -3; i <= 3; i++) box(1.8, 2.2, 0.2, '#9fd3ff', i * 2.4, 6.5, 5.6, M);
box(16, 0.5, 8, '#3fb7ff', 0, 0.25, 14, M, {roughness: .15, metalness: .1}); // pool
box(17, 0.4, 9, '#ffffff', 0, 0.1, 14, M);
for (const x of [-11, 11]) { box(0.7, 5, 0.7, '#7a4a22', x, 2.5, 8, M); [[0,0],[1.6,0],[-1.6,0],[0,1.6],[0,-1.6]].forEach(([a, b]) => { const l = new THREE.Mesh(new THREE.SphereGeometry(1.5, 8, 6), mat('#2f9a3a')); l.scale.set(1.2, .35, 1.2); l.position.set(x + a, 5.3, 8 + b); l.castShadow = true; M.add(l); }); }
for (let i = 0; i < 3; i++) box(3.4, 1.2, 1.7, '#e63946', -14 + i * 0, 0.8, 18 - 0, M).position.set(-15 + i * 0, 0.8 + 0, -4 + i * 4.2 + 14);
// clouds, a layer around y=30..42 and wisps up top
const cloudMat = new THREE.MeshStandardMaterial({color: '#ffffff', roughness: 1, emissive: '#ffe9d2', emissiveIntensity: .35});
function cloud(x, y, z, s) {
  const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
  for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 9), cloudMat); m.scale.set((3 + rnd() * 3) * s, (1.6 + rnd()) * s, (2.6 + rnd() * 2) * s); m.position.set((i - 3) * 3.2 * s + rnd() * 2, rnd() * 1.2 * s, rnd() * 3 * s); g.add(m); }
}
for (let i = 0; i < 26; i++) cloud(-90 + rnd() * 180, 27 + rnd() * 18, -70 + rnd() * 100, 1.6 + rnd() * 1.6);
for (let i = 0; i < 14; i++) cloud(-120 + rnd() * 240, TOP - 4 + rnd() * 6, -60 + rnd() * 140, 2 + rnd() * 2);

// Roblox-style avatar: head, torso, arms, legs with the classic face
function face(extra) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#f5cd2f'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#111'; g.fillRect(34, 40, 10, 22); g.fillRect(84, 40, 10, 22);
  g.lineWidth = 7; g.strokeStyle = '#111'; g.lineCap = 'round'; g.beginPath(); g.arc(64, 70, 28, 0.25, Math.PI - 0.25); g.stroke();
  if (extra === 'shades') { g.fillStyle = '#0a0a0a'; g.fillRect(22, 34, 84, 24); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function avatar(shirt, pants, extra) {
  const g = new THREE.Group(); const skin = '#f5cd2f';
  const faceMat = new THREE.MeshStandardMaterial({map: face(extra), roughness: .5});
  const headMats = [mat(skin), mat(skin), mat(skin), mat(skin), faceMat, mat(skin)];
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), headMats); head.position.y = 4.6; head.castShadow = true; g.add(head);
  box(2, 2, 1, shirt, 0, 3, 0, g);
  const armL = new THREE.Group(), armR = new THREE.Group(); armL.position.set(-1.5, 3.9, 0); armR.position.set(1.5, 3.9, 0);
  box(1, 2, 1, skin, 0, -1, 0, armL); box(1, 2, 1, skin, 0, -1, 0, armR); g.add(armL, armR);
  const legL = new THREE.Group(), legR = new THREE.Group(); legL.position.set(-.5, 2, 0); legR.position.set(.5, 2, 0);
  box(1, 2, 1, pants, 0, -1, 0, legL); box(1, 2, 1, pants, 0, -1, 0, legR); g.add(legL, legR);
  g.userData = {armL, armR, legL, legR, head}; scene.add(g); return g;
}
const poor = avatar('#7a8a96', '#4a4036'); poor.position.set(-5, 0.0, 30); poor.rotation.y = 0.5; poor.scale.setScalar(1.15);
house(-13, 0, 26, 0.8, 0);
const rich = avatar('#16161c', '#16161c', 'shades'); rich.position.set(0, TOP + 0.6, 17); rich.rotation.y = 0; rich.scale.setScalar(1.4);
box(2.3, 0.5, 1.2, '#ffd23a', 0, 4.2, 0.65, rich, {metalness: .7, roughness: .25}); // gold chain
const ground2 = [avatar('#8a6a4a', '#3a3a3a'), avatar('#6a7a5a', '#3a3a3a')]; ground2[0].position.set(-16, 0, 34); ground2[1].position.set(8, 0, 38); ground2.forEach(a => { a.rotation.y = 0.3; a.scale.setScalar(1.1); });

// camera shots over the narration
const ease = t => t * t * (3 - 2 * t);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const SHOTS = [ // [sentence, from, to fractions, camA, lookA, camB, lookB, fov]
  [0, 0, .5, V(-6, 3, 72), V(0, 20, 0), V(0, 4, 60), V(0, 26, 0), 55],
  [0, .5, 1, V(26, 8, 52), V(0, 14, 10), V(14, 44, 44), V(0, TOP - 4, 0), 58],
  [1, 0, .5, V(5, 3.4, 52), V(-6, 4.2, 30), V(1, 3.0, 46), V(-6, 4.4, 30), 50],
  [1, .5, 1, V(-9, 3.2, 44), V(2, 20, 0), V(-9, 3.6, 41), V(2, 34, -2), 62],
  [2, 0, .5, V(-6, TOP + 6, 84), V(0, TOP + 12, 0), V(0, TOP + 10, 56), V(0, TOP + 12, 0), 56],
  [2, .5, 1, V(30, TOP + 12, 34), V(0, TOP + 7, 2), V(-26, TOP + 10, 32), V(0, TOP + 7, 2), 54],
  [3, 0, .5, V(-4, TOP + 8, 36), V(0, TOP + 5.5, 17), V(-2.5, TOP + 8, 31), V(0, TOP + 5.8, 17), 46],
  [3, .5, 1, V(6, TOP + 9, 30), V(0, TOP - 4, 36), V(16, TOP + 45, 95), V(0, 22, 20), 60],
];
let TIMING = null;
const params = new URLSearchParams(location.search);
async function load() { TIMING = window.__TIMING; window.DURATION = TIMING.seconds; window.READY = true; }
load();
const capEl = document.getElementById('cap');
function captions(t) {
  let word = '', born = 0;
  for (const [text, a, b] of TIMING.lines) {
    if (t < a || t > b + 0.25) continue;
    const ws = text.replace(/[,.?!]/g, m => m).split(/\s+/), tot = ws.reduce((s, w) => s + w.length + 2, 0); let c = a;
    for (const w of ws) { const d = (b - a) * (w.length + 2) / tot; if (t >= c && t < c + d + 0.001) { word = w.replace(/[,.?!]$/, ''); born = c; } c += d; }
  }
  capEl.textContent = word; const k = Math.min(1, (t - born) / 0.12); capEl.style.transform = `scale(${0.82 + 0.18 * (1 - Math.pow(1 - k, 3))})`;
}
window.setT = (t) => {
  const s = TIMING.lines; let shot = SHOTS[0], u = 0;
  for (const sh of SHOTS) { const [a, b] = [s[sh[0]][1], s[sh[0]][2]], len = (sh[0] === 3 ? b - a + 0.6 : b - a); const t0 = a + len * sh[1], t1 = a + len * sh[2]; if (t >= t0) { shot = sh; u = Math.min(1, (t - t0) / (t1 - t0)); } }
  const e = ease(u); cam.position.lerpVectors(shot[3], shot[5], e); const look = new THREE.Vector3().lerpVectors(shot[4], shot[6], e);
  cam.position.x += Math.sin(t * 1.3) * 0.12; cam.position.y += Math.sin(t * 1.7) * 0.1;
  cam.fov = shot[7]; cam.updateProjectionMatrix(); cam.lookAt(look);
  poor.userData.head.rotation.x = -0.15 - 0.1 * Math.sin(t * 1.5); poor.userData.armR.rotation.x = -0.2 * Math.sin(t * 2);
  rich.userData.armL.rotation.x = 0; rich.userData.armR.rotation.z = -0.1 + 0.05 * Math.sin(t * 2);
  ground2.forEach((a, i) => { a.position.z += 0; a.userData.legL.rotation.x = Math.sin(t * 5 + i) * 0.5; a.userData.legR.rotation.x = -Math.sin(t * 5 + i) * 0.5; });
  captions(t); renderer.render(scene, cam);
};
