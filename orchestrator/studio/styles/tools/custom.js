// Custom sets and props on the page: things a reel needs that the library does not have, written for one video
// (shots.json "custom", checked by reel/custom.py, loaded by tools/custom-src.mjs into window.__CUSTOM_BUILD before
// the page runs). Each is `export default function build(kit, o)`:
//   world → { group, anchors: {name: [x, y, z] | {pos, rot}}, ... the style's optional world fields }
//   prop  → an Object3D (origin on the floor, facing +z)
// A module that did not load, throws or returns the wrong shape is replaced by its "fallback" (a library type) and
// listed in window.CUSTOM_FAILED, which the stills and the render report: the video is never lost.

export const CUSTOM_FAILED = (window.CUSTOM_FAILED = []);

const fail = (name, kind, error) => {
  CUSTOM_FAILED.push({ name, kind, error: String(error?.message ?? error).slice(0, 300) });
  console.error(`custom ${kind} "${name}" failed (${String(error?.message ?? error)}): using its fallback`);
};

// [name, spec] of the document's custom entries of one kind
export const customOf = (doc, kind) => Object.entries(doc.custom || {}).filter(([, c]) => (c.kind ?? "world") === kind);

// wrap a custom builder: make(build, ...args) → its result, or fallback(...args) when anything goes wrong
export function guarded(name, kind, make, fallback) {
  return (...args) => {
    const build = window.__CUSTOM_BUILD?.[name];
    if (typeof build !== "function") { fail(name, kind, "the module did not load (a syntax error, or no `export default function`)"); return fallback(...args); }
    try { return make(build, ...args); } catch (e) { fail(name, kind, e); return fallback(...args); }
  };
}

// a fallback world keeps answering for the custom set's anchors: an anchor it lacks is its first one
export function anyAnchor(world) {
  const first = Object.values(world.anchors || {})[0];
  if (first) world.anchors = new Proxy(world.anchors, { get: (a, k) => (k in a ? a[k] : typeof k === "string" ? first : undefined) });
  return world;
}

// a seeded random (custom code may not use Math.random: frames must be the same on every render)
export const seeded = (s = 1) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

// a canvas texture without touching the document (custom code may not use document/window)
export function canvasOf(THREE, w, h, draw, rep = [1, 1]) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...rep); t.anisotropy = 8; return t;
}
