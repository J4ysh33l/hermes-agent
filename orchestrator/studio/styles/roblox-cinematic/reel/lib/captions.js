// One-word captions (STYLE_PROMPT 4): lime-yellow #E8FF3A Fredoka 700, thick black stroke under the fill, soft drop
// shadow, pop-in 0.55 → 1.12 → 1.0 over 120 ms (easeOutBack), baseline at 72 % height, emphasis words 1.35×.
// A word wider than 90 % of the frame (stroke included) is drawn smaller to fit, pop and emphasis too.
// A word stays until the next starts; gaps over 0.75 s clear. Drawn on the 2D output canvas after the WebGL frame.
export function createCaptions({ ctx, W, H, words = [], offset = 0.4, emphasis = [], scale = W / 1080, maxHold = 0.75, color = "#E8FF3A" }) {
  const EMPH = new Set(emphasis.map((w) => w.toLowerCase()));
  return function draw(t) {
    const now = t - offset;
    let i = -1; for (let k = 0; k < words.length; k++) if (words[k].t <= now) i = k;
    if (i < 0) return;
    const w = words[i], next = words[i + 1];
    if (now > Math.min(next ? next.t : Infinity, w.t + maxHold)) return;
    const age = now - w.t, u = Math.min(1, age / 0.12);
    const back = 1 + 2.70158 * Math.pow(u - 1, 3) + 1.70158 * Math.pow(u - 1, 2);
    const clean = w.w.replace(/[^\p{L}\p{N}'’-]/gu, "");
    const s = (0.55 + 0.45 * back) * (EMPH.has(clean.toLowerCase()) ? 1.35 : 1) * scale;
    const text = /^\d/.test(clean) || /^[A-Z][a-z]+$/.test(clean) && w.proper ? clean : clean.toLowerCase();
    ctx.save();
    ctx.font = '700 112px "Fredoka"';
    const fit = Math.min(s, (W * 0.9) / (ctx.measureText(text).width + 22));  // a long word shrinks to 90 % of the width
    ctx.translate(W / 2, H * 0.72); ctx.scale(fit, fit);
    ctx.globalAlpha = Math.min(1, age / 0.04);
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    ctx.lineJoin = "round"; ctx.miterLimit = 2;
    ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 8 * scale; ctx.shadowOffsetY = 5 * scale;
    ctx.lineWidth = 22; ctx.strokeStyle = "#000"; ctx.strokeText(text, 0, 0);
    ctx.shadowColor = "transparent"; ctx.fillStyle = color; ctx.fillText(text, 0, 0);
    ctx.restore();
  };
}
