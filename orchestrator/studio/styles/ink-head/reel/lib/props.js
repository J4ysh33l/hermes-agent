// Props for ink-head reels: placed in a world or a shot ({"type", "pos", "rot", ...}) or held by an actor
// ("hold": {"right": "pick"}). Each factory returns an Object3D whose origin is where it rests (floor) or, for held
// things, where the hand grips it; userData.grip is its turn in the hand, userData.update(t, state) animates it.
// Props near characters get a thin ink outline, like the refs.
import * as THREE from "three";
import { toon, std, ink, outlined, OUT_S, OUT_B, V, Q, ease, clamp01, rng, textTex } from "./core.js";
import { desk, chair } from "./sets.js";

const brass = std(0xc9a040, { metalness: 0.75, roughness: 0.45 });

// a slim, upright songbird (the kit's first demo read as a rubber duck); origin at its feet
function bird() {
  const b = new THREE.Group(), y = toon(0xffd93b), dk = toon(0xe9b318), body = new THREE.Group(); b.add(body);
  const torso = outlined(new THREE.SphereGeometry(0.045, 24, 16), y, OUT_B); torso.scale.set(0.85, 1.25, 1.05); torso.rotation.x = 0.45; torso.position.set(0, 0.065, -0.005); body.add(torso);
  const head = new THREE.Group(); head.position.set(0, 0.125, 0.03); body.add(head);
  head.add(outlined(new THREE.SphereGeometry(0.03, 20, 14), y, OUT_B));
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.026, 10), toon(0xf08a3c)); beak.rotation.x = Math.PI / 2 - 0.15; beak.position.set(0, -0.004, 0.036); head.add(beak);
  const eyes = [], xs = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 8, 6), ink); e.position.set(s * 0.02, 0.006, 0.021); head.add(e); eyes.push(e);
    const xg = new THREE.Group(); xg.position.copy(e.position);
    for (const r of [0.8, -0.8]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.004, 0.004), ink); bar.rotation.z = r; xg.add(bar); }
    xg.visible = false; head.add(xg); xs.push(xg);
    const w = outlined(new THREE.SphereGeometry(0.03, 14, 10), dk, OUT_B); w.scale.set(0.3, 0.75, 1.5); w.rotation.x = 0.6; w.position.set(s * 0.036, 0.06, -0.02); body.add(w);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.03, 4), toon(0xc07a3c)); leg.position.set(s * 0.012, 0.012, 0); body.add(leg);
  }
  const tail = outlined(new THREE.BoxGeometry(0.035, 0.006, 0.085), dk, OUT_B); tail.rotation.x = -0.7; tail.position.set(0, 0.03, -0.07); body.add(tail);
  b.userData = { body, head, eyes, xs };
  return b;
}
const noteTex = (() => {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
  g.font = "bold 100px 'Segoe UI Symbol', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.lineWidth = 10; g.strokeStyle = "#141210"; g.strokeText("♪", 64, 70); g.fillStyle = "#fff6c8"; g.fillText("♪", 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();

// the canary cage: origin at the top hook (hang it from a hand or a hook). Options: bird (default true).
// State: dieAt (seconds): the bird sings (bobbing, music notes) until then, then tips over and drops to the floor.
function cage({ bird: withBird = true } = {}) {
  const c = new THREE.Group(), R = 0.18;
  const ring = (y) => { const t = new THREE.Mesh(new THREE.TorusGeometry(R, 0.008, 6, 40), brass); t.rotation.x = Math.PI / 2; t.position.y = y; c.add(t); };
  ring(-0.1); ring(-0.48);
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * Math.PI * 2; const b = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.38, 4), brass); b.position.set(Math.cos(a) * R, -0.29, Math.sin(a) * R); c.add(b); }
  for (let i = 0; i < 6; i++) { const a = new THREE.Mesh(new THREE.TorusGeometry(R, 0.005, 6, 24, Math.PI), brass); a.rotation.y = i / 6 * Math.PI; a.position.y = -0.1; c.add(a); }
  const base = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.02, R + 0.03, 0.04, 32), std(0xa8823a, { metalness: 0.4, roughness: 0.75 })); base.position.y = -0.5; c.add(base);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.007, 6, 16), brass); hook.position.y = 0.11; c.add(hook);
  const perch = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 6), std(0x6b4a2e)); perch.rotation.z = Math.PI / 2; perch.position.y = -0.33; c.add(perch);
  const b = withBird ? bird() : null;
  if (b) { b.position.y = -0.325; c.add(b); }
  const notes = b ? [0, 1, 2].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: noteTex, transparent: true, depthWrite: false, fog: false })); c.add(s); return s; }) : [];
  c.userData = {
    held: "hang", swing: 0.06,
    update(t, { dieAt = Infinity, notes: showNotes = true } = {}) {
      if (!b) return;
      const bu = b.userData, singing = t < dieAt;
      bu.xs.forEach((x) => (x.visible = !singing)); bu.eyes.forEach((e) => (e.visible = singing));
      if (singing) {
        bu.head.rotation.x = -0.35 + 0.3 * Math.sin(t * 14); bu.body.position.y = 0.008 * Math.abs(Math.sin(t * 14));
        b.rotation.set(0, 0.35, 0); b.position.y = -0.325;
      } else {
        const k = t - dieAt, tip = ease(k / 0.5), drop = clamp01((k - 0.45) / 0.25);
        bu.head.rotation.x = 0.2; bu.body.position.y = 0;
        b.rotation.set(0, 0.35, 1.45 * tip); b.position.y = -0.325 - 0.15 * drop * drop;
      }
      notes.forEach((n, i) => { // in the cage's own space, rising from the bird
        const k = ((t * 0.9 + i / 3) % 1);
        n.visible = singing && showNotes;
        n.position.set(-0.06 - 0.12 * k + 0.03 * Math.sin(t * 6 + i), -0.2 + 0.22 * k, 0.05);
        n.scale.setScalar(0.06 * (0.6 + k)); n.material.opacity = Math.sin(Math.PI * k);
      });
    },
  };
  return c;
}

// pickaxe: origin at the grip, handle along +y. Held up on the shoulder, or swung (the swing pose).
function pick() {
  const p = new THREE.Group();
  const h = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.85, 8), std(0x8a5a32)); h.position.y = 0.22; p.add(h);
  const steel = std(0x7d848c, { metalness: 0.85, roughness: 0.35 });
  for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.3, 8), steel); c.rotation.z = s * -Math.PI / 2 * 0.86; c.position.set(s * 0.15, 0.62, 0); p.add(c); }
  p.traverse((o) => (o.castShadow = true));
  p.userData = { grip: Q(0.3, 0, -0.1), swingGrip: Q(Math.PI / 2 + 0.5, 0, 0), hangGrip: Q(Math.PI, 0.3, 0), lie: [Math.PI / 2, 0.3, 0], floorY: 0.05 };
  return p;
}

// minecart with coal (origin on the rails)
function cart() {
  const c = new THREE.Group();
  const rust = std(0x9a4a26, { metalness: 0.35, roughness: 0.6 });
  const tub = outlined(new THREE.BoxGeometry(1.0, 0.6, 1.3), rust, OUT_S); tub.position.y = 0.57; c.add(tub);
  for (const [x, z] of [[-0.45, 0.4], [0.45, 0.4], [-0.45, -0.4], [0.45, -0.4]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.07, 16), std(0x222222, { metalness: 0.7 })); w.rotation.z = Math.PI / 2; w.position.set(x, 0.22, z); c.add(w); }
  const r = rng(3), m = new THREE.Matrix4();
  const lumps = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.12, 1), std(0x1c1814, { flatShading: true, roughness: 0.35, metalness: 0.3 }), 40);
  for (let i = 0; i < 40; i++) lumps.setMatrixAt(i, m.compose(V((r() - 0.5) * 0.85, 0.88 + r() * 0.12, (r() - 0.5) * 1.1), new THREE.Quaternion().random(), V(1, 1, 1).multiplyScalar(0.7 + r() * 0.6)));
  c.add(lumps);
  c.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  return c;
}

const small = (geo, color, y = 0) => { const m = outlined(geo, toon(color), OUT_S); m.position.y = y; m.castShadow = true; return m; };
// a phone (held to the ear in the phone pose)
function phone() { const g = new THREE.Group(); g.add(small(new THREE.BoxGeometry(0.05, 0.1, 0.012), 0x22262c, 0.03)); g.userData = { grip: Q(0, 0, 0) }; return g; }
function mug({ color = 0xd8433a } = {}) { const g = new THREE.Group(); g.add(small(new THREE.CylinderGeometry(0.05, 0.045, 0.11, 14), color, 0.055)); g.userData = { grip: Q(0, 0, 0) }; return g; }
function briefcase() { const g = new THREE.Group(); g.add(small(new THREE.BoxGeometry(0.42, 0.3, 0.1), 0x5a3a24, -0.17)); g.add(small(new THREE.TorusGeometry(0.05, 0.012, 6, 12, Math.PI), 0x2a1a10, -0.02)); g.userData = { held: "hang" }; return g; }
function box({ color = 0xc49a63 } = {}) { const g = new THREE.Group(); g.add(small(new THREE.BoxGeometry(0.45, 0.32, 0.35), color, 0.16)); g.userData = { grip: Q(0, 0, 0) }; return g; }
function plant() { const g = new THREE.Group(); g.add(small(new THREE.CylinderGeometry(0.14, 0.11, 0.25, 14), 0xb86b3c, 0.125)); const l = small(new THREE.SphereGeometry(0.24, 16, 12), 0x4f9a4c, 0.42); l.scale.y = 1.2; g.add(l); return g; }
// a family photo in a frame (on a desk)
function photo() {
  const g = new THREE.Group(), f = small(new THREE.BoxGeometry(0.18, 0.14, 0.015), 0x3a2a1f, 0.07); f.rotation.x = -0.25; g.add(f);
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.11), new THREE.MeshBasicMaterial({ map: textTex("☺ ☺ ☺", { w: 256, h: 192, bg: "#bfe3ff" }) }));
  pic.position.set(0, 0.07, 0.009); pic.rotation.x = -0.25; g.add(pic); return g;
}
// a sign with text on a post or a wall: {"type": "sign", "text": "CLOSED", "post": true}
function sign({ text = "SIGN", post = false, bg = "#f4efe2", fg = "#141210", w = 1.2 } = {}) {
  const g = new THREE.Group(), h = w * 0.45;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: textTex(text, { bg, fg }) }));
  board.position.y = post ? 1.6 : 0; g.add(board);
  const back = small(new THREE.BoxGeometry(w + 0.04, h + 0.04, 0.03), 0x3a2a1f, post ? 1.6 : 0); back.position.z = -0.02; g.add(back);
  if (post) g.add(small(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 8), 0x6b4a2e, 0.8));
  return g;
}

export const PROPS = {
  cage, bird: () => { const b = bird(); b.userData.update = () => {}; return b; }, pick, cart, phone, mug, briefcase, box, plant, photo, sign,
  desk: (o = {}) => desk(o.look !== "A", o), chair: (o = {}) => chair(o.look !== "A", o.color),
};
