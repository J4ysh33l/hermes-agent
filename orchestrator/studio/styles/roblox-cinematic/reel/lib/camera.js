// Camera moves (shot-director vocabulary). A shot names its move ("move": "ORBIT") and gives that move's parameters;
// every move is ONE eased motion over the shot, a pure function of u (0..1 through the shot) and t (seconds).
//
// Shared fields: from, to (camera positions), look, lookTo (targets), fov, fovTo, roll (deg), ease ("sine"|"linear"|"out").
// Modifiers on any move: shake (amplitude, decays over 0.4 s), snap (target fov reached in 0.15 s), handheld (sway amplitude).
import { THREE, V3 } from "./core.js";

export const EASES = {
  sine: (u) => 0.5 - 0.5 * Math.cos(Math.PI * u),
  linear: (u) => u,
  out: (u) => 1 - Math.pow(1 - u, 3),
  in: (u) => u * u * u,
};
const clamp = (u) => Math.min(1, Math.max(0, u));
const rad = (d) => (d * Math.PI) / 180;

// helpers to derive from/to when a shot gives a target instead of explicit positions
function polar(target, dist, azDeg, elDeg) {
  const a = rad(azDeg), e = rad(elDeg);
  return new THREE.Vector3(target.x + Math.sin(a) * Math.cos(e) * dist, target.y + Math.sin(e) * dist, target.z + Math.cos(a) * Math.cos(e) * dist);
}
function lerpPose(s, e) {
  const pos = V3(s.from).lerp(V3(s.to ?? s.from), e);
  const look = V3(s.look).lerp(V3(s.lookTo ?? s.look), e);
  return { pos, look };
}

export const MOVES = {
  // slow dolly toward the subject. Either from/to/look, or target + dist [d0, d1] + az + el
  PUSH_IN(s, e) {
    if (s.target) { const tg = V3(s.target), d = s.dist ?? [14, 10]; return { pos: polar(tg, d[0] + (d[1] - d[0]) * e, s.az ?? 0, s.el ?? 5), look: tg }; }
    return lerpPose(s, e);
  },
  // reveal of scale: the reverse dolly (same parameters as PUSH_IN, distances growing)
  PULL_BACK(s, e) { if (s.target) { const d = s.dist ?? [10, 16]; return MOVES.PUSH_IN({ ...s, dist: d }, e); } return lerpPose(s, e); },
  // camera rises while the aim tilts up (look → lookTo): worm's-eye up a tower, plaza up to the sky
  CRANE_UP_TILT(s, e) { return lerpPose(s, e); },
  // high god's-eye drifting forward over the world
  AERIAL_DRIFT(s, e) { return lerpPose(s, e); },
  // arc around a target: target, radius, height, az [a0, a1] degrees (10–25° typical). Or from/to around look.
  ORBIT(s, e) {
    const tg = V3(s.target ?? s.look);
    if (s.az) { const a = rad(s.az[0] + (s.az[1] - s.az[0]) * e), r = s.radius ?? 12, h = s.height ?? 2; return { pos: new THREE.Vector3(tg.x + Math.sin(a) * r, tg.y + h, tg.z + Math.cos(a) * r), look: tg }; }
    const p0 = V3(s.from).sub(tg), p1 = V3(s.to ?? s.from).sub(tg);
    const a0 = Math.atan2(p0.x, p0.z), a1 = Math.atan2(p1.x, p1.z), r0 = Math.hypot(p0.x, p0.z), r1 = Math.hypot(p1.x, p1.z);
    let da = a1 - a0; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
    const a = a0 + da * e, r = r0 + (r1 - r0) * e;
    return { pos: new THREE.Vector3(tg.x + Math.sin(a) * r, tg.y + p0.y + (p1.y - p0.y) * e, tg.z + Math.cos(a) * r), look: tg };
  },
  // follow a moving subject: offset (from → to) relative to ctx.follow(name) position; look at the subject + lookOffset
  TRACK_FOLLOW(s, e, ctx, t) {
    const base = ctx.follow ? ctx.follow(s.follow, t) : new THREE.Vector3();
    const off = V3(s.from).lerp(V3(s.to ?? s.from), e);
    return { pos: base.clone().add(off), look: base.clone().add(V3(s.lookOffset ?? [0, 2, 0])) };
  },
  // a plain eased track along from → to (alias of the dolly, named for intent)
  TRACK(s, e) { return lerpPose(s, e); },
  // straight down onto a district, slowly descending (from high → to lower); a tiny tilt avoids the lookAt pole
  TOP_DOWN_DESCEND(s, e) { const p = lerpPose(s, e); if (Math.abs(p.pos.x - p.look.x) + Math.abs(p.pos.z - p.look.z) < 0.01) p.pos.z += 0.05; return p; },
  // held unease: a roll (default 10°) with a slight push
  DUTCH_HOLD(s, e) { const p = lerpPose(s, e); p.roll = s.roll ?? 10; return p; },
  // impact: any pose + strong shake (see modifiers); defaults to a hold
  SHAKE(s, e) { const p = lerpPose(s, e); p.shake = s.shake ?? 0.6; return p; },
  // fast fov punch on a shock face (fov → snap in 0.15 s) over a nearly static pose
  SNAP_ZOOM(s, e) { const p = lerpPose(s, e); p.snap = s.snap ?? Math.max(12, (s.fov ?? 40) * 0.6); return p; },
};
export const MOVE_NAMES = Object.keys(MOVES);

// resolve the camera for shot s at local time tl (seconds since the cut), u = tl / shot length
export function cameraPose(s, u, tl, ctx = {}, t = 0) {
  const e = (EASES[s.ease] || EASES.sine)(clamp(u));
  const name = (s.move || guessMove(s.name)).toUpperCase();
  const p = (MOVES[name] || MOVES.PUSH_IN)(s, e, ctx, t);
  let fov = (s.fov ?? 50) + ((s.fovTo ?? s.fov ?? 50) - (s.fov ?? 50)) * e;
  const snap = p.snap ?? s.snap;
  if (snap) fov = fov + (snap - fov) * EASES.out(clamp(tl / 0.15));
  const shake = p.shake ?? s.shake;
  if (shake) { const k = shake * Math.exp(-tl / 0.4 * 2.5) + (s.shakeHold ?? 0); p.pos.x += k * (Math.sin(t * 63) + 0.5 * Math.sin(t * 97 + 1)); p.pos.y += k * (Math.sin(t * 71 + 1) + 0.5 * Math.sin(t * 89)); }
  if (s.handheld) { const h = s.handheld; p.look.x += h * Math.sin(t * 1.7) * 0.6; p.look.y += h * Math.sin(t * 2.3 + 1) * 0.4; }
  return { pos: p.pos, look: p.look, fov, roll: p.roll ?? s.roll ?? 0 };
}
// shots written before "move" existed carry the move name at the start of "name"
function guessMove(name = "") { const m = String(name).toUpperCase().match(/^[A-Z_]+/); return m && MOVES[m[0]] ? m[0] : "PUSH_IN"; }

export function applyCamera(cam, pose) {
  cam.position.copy(pose.pos);
  cam.up.set(0, 1, 0);
  cam.lookAt(pose.look);
  if (pose.roll) cam.rotateZ(rad(pose.roll));
  cam.fov = pose.fov;
  cam.updateProjectionMatrix();
}
