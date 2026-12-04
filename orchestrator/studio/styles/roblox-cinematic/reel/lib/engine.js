// Renderer + post for every reel. One HDR scene render (with a depth texture), bloom at quarter resolution, then
// ONE full-screen pass that does depth-of-field, exposure + ACES tone mapping, sRGB, and the grade (saturation,
// contrast, tint, sepia, vignette, grain). No EffectComposer: fewer full-size passes, nothing resets the bloom size.
// Speed rules baked in: antialias off, PCF (not soft) shadows fitted to each shot, merged static geometry (core.Kit).
import { THREE } from "./core.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const FINAL_FRAG = /* glsl */ `
#include <packing>
uniform sampler2D tColor; uniform sampler2D tDepth; uniform vec2 res; uniform float near; uniform float far;
uniform float exposure; uniform float saturation; uniform float contrast; uniform vec3 tint; uniform vec3 lift;
uniform float sepia; uniform float vignette; uniform float grain; uniform float seed;
uniform float focus; uniform float aperture; uniform float maxBlur;
varying vec2 vUv;
float viewZ(vec2 uv){ return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, near, far); }
float coc(float z){ return clamp(abs(1.0/focus - 1.0/z) * aperture * focus, 0.0, 1.0); }
vec3 RRTAndODTFit(vec3 v){ vec3 a = v*(v+0.0245786)-0.000090537; vec3 b = v*(0.983729*v+0.4329510)+0.238081; return a/b; }
vec3 aces(vec3 c){
  const mat3 I = mat3(vec3(0.59719,0.07600,0.02840), vec3(0.35458,0.90834,0.13383), vec3(0.04823,0.01566,0.83777));
  const mat3 O = mat3(vec3(1.60475,-0.10208,-0.00327), vec3(-0.53108,1.10813,-0.07276), vec3(-0.07367,-0.00605,1.07602));
  c = I * (c / 0.6); c = RRTAndODTFit(c); return clamp(O * c, 0.0, 1.0); }
vec3 toSRGB(vec3 c){ return mix(pow(c, vec3(1.0/2.4))*1.055-0.055, c*12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }
float h12(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec3 col = texture2D(tColor, vUv).rgb;
  if (aperture > 0.0) {
    float z = viewZ(vUv), c0 = coc(z);
    vec3 acc = col; float wsum = 1.0;
    for (int i = 0; i < 16; i++) {
      float fi = float(i) + 0.5, r = sqrt(fi / 16.0), a = fi * 2.39996;
      vec2 off = vec2(cos(a), sin(a)) * r * maxBlur / res;
      vec2 uv = vUv + off * max(c0, 0.0);
      float ct = coc(viewZ(uv));
      float w = smoothstep(r - 0.15, r, ct);              // a tap counts if its own blur reaches this pixel (keeps sharp subjects sharp)
      acc += texture2D(tColor, uv).rgb * w; wsum += w;
    }
    col = mix(col, acc / wsum, smoothstep(0.02, 0.15, c0));
  }
  col = toSRGB(aces(col * exposure));
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, saturation);
  col = (col - 0.5) * contrast + 0.5;
  col = mix(col, vec3(l * 1.08 + 0.04, l * 0.95 + 0.02, l * 0.74) * vec3(1.0, 0.97, 0.9), sepia);
  col = col * tint + lift;
  vec2 q = (vUv - 0.5) * vec2(1.0, 1.25);
  col *= mix(1.0, smoothstep(0.95, 0.25, length(q)), vignette);
  col += (h12(vUv * res + seed) - 0.5) * grain;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

export function createEngine({ scale = 1, msaa = 0 } = {}) {
  const W = Math.round(1080 * scale), H = Math.round(1920 * scale);
  const glCanvas = document.createElement("canvas");
  const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping; // tone mapping happens in the final pass

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;
  scene.fog = new THREE.FogExp2(0xcdeaff, 0.0007);

  const camera = new THREE.PerspectiveCamera(55, W / H, 0.3, 8000);
  const depth = new THREE.DepthTexture(W, H); depth.type = THREE.UnsignedIntType;
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthTexture: depth, samples: msaa });

  // bloom: UnrealBloomPass used directly; setSize(W/2, H/2) puts its first mip at quarter resolution
  const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.32, 0.55, 0.92);
  bloom.setSize(Math.round(W / 2), Math.round(H / 2));

  const post = {
    exposure: 1, saturation: 1.12, contrast: 1.05, tint: new THREE.Color(1, 1, 1), lift: new THREE.Color(0, 0, 0),
    sepia: 0, vignette: 0, grain: 0, focus: 10, aperture: 0, maxBlur: 14,
  };
  const uniforms = {
    tColor: { value: rt.texture }, tDepth: { value: depth }, res: { value: new THREE.Vector2(W, H) },
    near: { value: 0.3 }, far: { value: 8000 }, seed: { value: 0 },
  };
  for (const k of Object.keys(post)) uniforms[k] = { value: post[k] };
  const quad = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: FINAL_FRAG,
  }));

  // lights (grades set colours/intensities)
  const hemi = new THREE.HemisphereLight(0xbfe3ff, 0x7fbf6a, 1.1);
  const sun = new THREE.DirectionalLight(0xfff4e0, 3.0);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(scale < 1 ? 1024 : 2048); // the preview needs no more texels than it has pixels
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.05;
  scene.add(hemi, sun, sun.target);
  const sunDir = new THREE.Vector3(-0.45, 0.8, 0.4).normalize();

  // fit the shadow camera to the shot: a box of half-size `extent` around `center` (the look target on the ground)
  function fitShadow(center, extent) {
    sun.target.position.copy(center);
    sun.position.copy(center).addScaledVector(sunDir, Math.max(300, extent * 3));
    const c = sun.shadow.camera;
    c.left = c.bottom = -extent; c.right = c.top = extent; c.near = 1; c.far = Math.max(700, extent * 6);
    c.updateProjectionMatrix();
    sun.shadow.needsUpdate = true;
  }

  let frameSeed = 0;
  const OFF = typeof window !== "undefined" && window.__POST_OFF; // review stills: no bloom, no DOF (grade and tone stay)
  function render() {
    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);
    api.lastInfo = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
    if (bloom.strength > 0 && !OFF) bloom.render(renderer, null, rt, 0, false);
    for (const k of Object.keys(post)) uniforms[k].value = post[k];
    uniforms.near.value = camera.near; uniforms.far.value = camera.far; uniforms.seed.value = (frameSeed++ % 97) * 1.37;
    uniforms.maxBlur.value = OFF ? 0 : post.maxBlur * scale;
    renderer.setRenderTarget(null);
    quad.render(renderer);
  }
  const setSeed = (s) => { frameSeed = s; };
  const api = { W, H, scale, renderer, scene, camera, bloom, post, hemi, sun, sunDir, fitShadow, render, setSeed, glCanvas, lastInfo: {} };
  return api;
}
