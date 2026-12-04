// Camera moves for ink-head reels (the style bible §4: the camera never stops; one slow, continuous, eased move per
// shot). A shot names its move and gives "from" + "look"; "to" / "lookTo" are optional: without them the move makes
// its own gentle motion ("amount" scales it). Points may be [x,y,z], an anchor name, {"anchor", "offset"} or
// {"actor": name, "offset": [x,y,z], "part": "head" | "hand" | "feet"} (resolved where the actor is at the cut).
import * as THREE from "three";

export const EASES = {
  sine: (u) => 0.5 - 0.5 * Math.cos(Math.PI * u),
  linear: (u) => u,
  out: (u) => 1 - Math.pow(1 - u, 3),
  in: (u) => u * u * u,
};
const clamp = (u) => Math.min(1, Math.max(0, u));
const rad = (d) => (d * Math.PI) / 180;
const toward = (from, look, k) => from.clone().lerp(look, k);
const side = (from, look) => { const d = look.clone().sub(from); return new THREE.Vector3(-d.z, 0, d.x).normalize(); }; // camera's right

// each: (from, look, s) → { to, lookTo } when the shot gives none
export const MOVES = {
  PUSH_IN: (f, l, s) => ({ to: toward(f, l, 0.18 * (s.amount ?? 1)), lookTo: l }),
  PULL_BACK: (f, l, s) => ({ to: toward(f, l, -0.22 * (s.amount ?? 1)), lookTo: l }),
  DRIFT: (f, l, s) => ({ to: toward(f, l, 0.06 * (s.amount ?? 1)).add(side(f, l).multiplyScalar(0.12 * (s.amount ?? 1))), lookTo: l }),
  TRUCK_LEFT: (f, l, s) => { const o = side(f, l).multiplyScalar(-0.7 * (s.amount ?? 1)); return { to: f.clone().add(o), lookTo: l.clone().add(o) }; },
  TRUCK_RIGHT: (f, l, s) => { const o = side(f, l).multiplyScalar(0.7 * (s.amount ?? 1)); return { to: f.clone().add(o), lookTo: l.clone().add(o) }; },
  ORBIT_LEFT: (f, l, s) => ({ to: f.clone().sub(l).applyAxisAngle(new THREE.Vector3(0, 1, 0), -rad(18 * (s.amount ?? 1))).add(l), lookTo: l }),
  ORBIT_RIGHT: (f, l, s) => ({ to: f.clone().sub(l).applyAxisAngle(new THREE.Vector3(0, 1, 0), rad(18 * (s.amount ?? 1))).add(l), lookTo: l }),
  CRANE_UP: (f, l, s) => ({ to: f.clone().add(new THREE.Vector3(0, 0.9 * (s.amount ?? 1), 0)), lookTo: l.clone().add(new THREE.Vector3(0, 0.45 * (s.amount ?? 1), 0)) }),
  CRANE_DOWN: (f, l, s) => ({ to: f.clone().add(new THREE.Vector3(0, -0.9 * (s.amount ?? 1), 0)), lookTo: l.clone().add(new THREE.Vector3(0, -0.3 * (s.amount ?? 1), 0)) }),
  TILT_UP: (f, l, s) => ({ to: toward(f, l, 0.04), lookTo: l.clone().add(new THREE.Vector3(0, 0.7 * (s.amount ?? 1), 0)) }),
  TILT_DOWN: (f, l, s) => ({ to: toward(f, l, 0.04), lookTo: l.clone().add(new THREE.Vector3(0, -0.7 * (s.amount ?? 1), 0)) }),
  MACRO: (f, l, s) => ({ to: toward(f, l, 0.14 * (s.amount ?? 1)), lookTo: l }),             // close insert; DOF on by default
  TOP_DOWN: (f, l, s) => ({ to: f.clone().add(new THREE.Vector3(0, -0.4 * (s.amount ?? 1), 0)), lookTo: l }), // bird's-eye of a layout
  FOLLOW: (f, l) => ({ to: f, lookTo: l }),                                                   // from/look are offsets from "follow"
};

// the camera for shot s (with from/look/to/lookTo already resolved to vectors) at u (0..1) and lt (seconds since the cut)
export function cameraPose(s, u, lt, t, followAt) {
  const e = (EASES[s.ease] || EASES.sine)(clamp(u));
  const move = MOVES[s.move] || MOVES.PUSH_IN;
  const auto = move(s.from, s.look, s);
  // a shot that gives "to" keeps its look (unless it gives "lookTo"); with neither, the move makes both
  const to = s.to ?? auto.to, lookTo = s.lookTo ?? (s.to ? s.look : auto.lookTo);
  const pos = s.from.clone().lerp(to, e), look = s.look.clone().lerp(lookTo, e);
  if (s.move === "FOLLOW" && followAt) { const b = followAt(t); pos.add(b); look.add(b); }
  let fov = (s.fov ?? 45) + ((s.fovTo ?? s.fov ?? 45) - (s.fov ?? 45)) * e;
  if (s.punch) fov += (s.punch === true ? 6 : s.punch) * Math.exp(-lt * 18); // the quick zoom punch on a punchline face
  if (s.shake) { const k = s.shake === true ? 1 : s.shake; pos.x += k * (0.012 * Math.sin(t * 57) + 0.008 * Math.sin(t * 83)); pos.y += k * 0.01 * Math.sin(t * 71 + 1); }
  return { pos, look, fov, roll: s.roll ?? 0 };
}
