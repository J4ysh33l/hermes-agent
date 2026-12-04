// Lip sync on the page: words.json's mouth shapes (reel/lips.py puts "m": [[t, shape], ...] on each word) → the shape
// at time t, and the shapes drawn in ink (Rhubarb / Preston Blair: A closed, B teeth, C open, D wide, E rounded,
// F puckered, G teeth on lip, H tongue up, X rest). A page draws them into its own face texture for actors whose shot
// says "talk": true. Words without shapes (an older words.json) get a plain open/close flap over their time.

// every word's cues in time order: [[t, shape], ...]
export function cues(words) {
  const out = [];
  for (const [k, w] of words.entries()) {
    if (w.m?.length) { out.push(...w.m); continue; }
    for (let t = w.t, n = 0; t < w.e - 0.02; t += 0.14, n++) out.push([t, n % 2 ? "B" : "C"]);
    const next = words[k + 1];
    if (!next || next.t - w.e > 0.12) out.push([w.e, "X"]);
  }
  return out;
}

// the shape at voice time t ("X" before the first word and after the last cue)
export function mouthAt(list, t) {
  let lo = 0, hi = list.length - 1, k = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (list[mid][0] <= t) { k = mid; lo = mid + 1; } else hi = mid - 1; }
  return k < 0 ? "X" : list[k][1];
}

// draw a shape centred on the mouth: at(x, y) → canvas pixels for mouth units (x right, y up; 1 = half a wide mouth),
// k = pixels per unit. Returns false for X (keep the face's own mouth).
export function drawMouth(g, shape, at, k, { ink = "#141210", tongue = "#d4474a", teeth = "#fff", line = 0.16 } = {}) {
  if (shape === "X" || !shape) return false;
  const oval = (x, y, rx, ry, fill) => { g.fillStyle = fill; g.beginPath(); g.ellipse(...at(x, y), rx * k, ry * k, 0, 0, 7); g.fill(); };
  const clip = (rx, ry, fn) => { g.save(); g.beginPath(); g.ellipse(...at(0, 0), rx * k, ry * k, 0, 0, 7); g.clip(); fn(); g.restore(); };
  g.save(); g.lineCap = g.lineJoin = "round";
  switch (shape) {
    case "A": { // lips pressed together
      g.strokeStyle = ink; g.lineWidth = line * k; g.beginPath(); g.moveTo(...at(-0.55, 0.02)); g.quadraticCurveTo(...at(0, -0.06), ...at(0.55, 0.02)); g.stroke(); break;
    }
    case "B": oval(0, 0, 0.58, 0.2, ink); clip(0.58, 0.2, () => oval(0, 0.2, 0.6, 0.12, teeth)); break;
    case "C": oval(0, 0, 0.56, 0.36, ink); clip(0.56, 0.36, () => { oval(0, 0.36, 0.5, 0.12, teeth); oval(0, -0.34, 0.36, 0.16, tongue); }); break;
    case "D": oval(0, -0.05, 0.7, 0.58, ink); clip(0.7, 0.58, () => { oval(0, 0.5, 0.62, 0.14, teeth); oval(0, -0.52, 0.46, 0.22, tongue); }); break;
    case "E": oval(0, 0, 0.42, 0.42, ink); clip(0.42, 0.42, () => oval(0, -0.36, 0.3, 0.14, tongue)); break;
    case "F": oval(0, 0, 0.24, 0.28, ink); break;
    case "G": oval(0, -0.02, 0.5, 0.16, ink); oval(0, 0.06, 0.46, 0.1, teeth); break;
    case "H": oval(0, 0, 0.54, 0.4, ink); clip(0.54, 0.4, () => { oval(0, 0.38, 0.48, 0.1, teeth); oval(0, 0.12, 0.3, 0.16, tongue); }); break;
    default: g.restore(); return false;
  }
  g.restore();
  return true;
}
