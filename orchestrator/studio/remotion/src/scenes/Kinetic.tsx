import React from "react";
import {interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Arrive} from "../motion";
import {useTheme} from "../theme";
import type {ChapterScene, CountdownScene, EndCardScene, GlitchScene, HighlightScene, NotifyScene, RingScene, StatsScene, SwapScene,
  TypewriterScene} from "../types";

// Scenes ported from reactvideoeditor's free remotion-templates (chapter-title, end-card, countdown-timer,
// glitch-text, typewriter-subtitle, text-highlight, circular-progress), drawn in the profile's colours and fonts
// and timed to the scene's own length instead of fixed frame counts.

const clamp = {extrapolateLeft: "clamp", extrapolateRight: "clamp"} as const;

// "Part 2" / "Chapter 3": the label fades in, the number springs up, a rule draws, the title rises.
export const Chapter: React.FC<{scene: ChapterScene; frames: number}> = ({scene}) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pop = spring({frame, fps, config: {damping: 12, stiffness: 80}});
  return (
    <div style={{display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 18}}>
      <div style={{fontFamily: theme.sans, fontWeight: 600, fontSize: 46, letterSpacing: "0.3em", textTransform: "uppercase",
        color: theme.muted, opacity: interpolate(frame, [5, 20], [0, 1], clamp)}}>{scene.label || "Part"}</div>
      <div style={{fontFamily: theme.sans, fontWeight: 900, fontSize: 320, lineHeight: 0.95, color: theme.accent,
        transform: `scale(${pop})`}}>{scene.number}</div>
      <div style={{height: 8, borderRadius: 4, background: theme.accent, width: interpolate(frame, [10, 40], [0, 240], clamp)}} />
      <div style={{fontFamily: theme.sans, fontWeight: 800, fontSize: scene.title.length > 24 ? 72 : 88, color: theme.text,
        opacity: interpolate(frame, [20, 40], [0, 1], clamp), transform: `translateY(${interpolate(frame, [20, 40], [30, 0], clamp)}px)`}}>
        {scene.title}
      </div>
    </div>
  );
};

// The last card: the line, a sub line and a handle pill that pops; a soft pulse keeps it alive while it holds.
export const EndCard: React.FC<{scene: EndCardScene; frames: number}> = ({scene}) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pill = spring({frame: frame - 14, fps, config: {damping: 10, stiffness: 140}});
  const pulse = 1 + 0.03 * Math.sin((frame / fps) * Math.PI * 2 * 0.8);
  return (
    <div style={{display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 40}}>
      <Arrive style={{fontFamily: theme.sans, fontWeight: 900, fontSize: scene.text.length > 22 ? 96 : 120, lineHeight: 1.05,
        color: theme.text}}>{scene.text}</Arrive>
      {scene.sub ? <Arrive delay={6} style={{fontFamily: theme.sans, fontWeight: 600, fontSize: 52, color: theme.muted}}>{scene.sub}</Arrive> : null}
      {scene.handle ? (
        <div style={{fontFamily: theme.sans, fontWeight: 800, fontSize: 56, color: theme.bg, background: theme.accent,
          padding: "22px 48px", borderRadius: 999, transform: `scale(${pill * pulse})`}}>{scene.handle}</div>
      ) : null}
    </div>
  );
};

// Counts down from `from` to 1 (then `go`, if given) over the scene: each number springs in and fades out.
export const Countdown: React.FC<{scene: CountdownScene; frames: number}> = ({scene, frames}) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const labels = [...Array.from({length: Math.round(scene.from)}, (_, n) => String(Math.round(scene.from) - n)),
    ...(scene.go ? [scene.go] : [])];
  const each = Math.max(6, Math.floor(frames / labels.length));
  const index = Math.min(Math.floor(frame / each), labels.length - 1);
  const local = frame - index * each;
  const last = index === labels.length - 1;
  const scale = spring({frame: local, fps, config: {damping: 12, stiffness: 200, mass: 0.5}});
  const opacity = last ? Math.min(1, local / 5) : interpolate(local, [0, 5, each - 6, each], [0, 1, 1, 0], clamp);
  return (
    <div style={{display: "flex", flexDirection: "column", alignItems: "center", gap: 30}}>
      {scene.label ? <div style={{fontFamily: theme.sans, fontWeight: 700, fontSize: 56, color: theme.muted}}>{scene.label}</div> : null}
      <div style={{fontFamily: theme.sans, fontWeight: 900, fontSize: labels[index].length > 3 ? 220 : 380, lineHeight: 1,
        color: last && scene.go ? theme.accent : theme.text, transform: `scale(${scale})`, opacity}}>{labels[index]}</div>
    </div>
  );
};

// Text with an RGB split that drifts (cyan and magenta copies screened over the white), a jolt every second.
export const Glitch: React.FC<{scene: GlitchScene; frames: number}> = ({scene}) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const jolt = frame % 30 < 3 ? 14 : 0;
  const dy = Math.sin(frame / 10) * 10, dx = Math.sin(frame / 5) * 6 + jolt;
  const size = scene.text.length > 16 ? 110 : 150;
  const layer = (color: string, x: number, y: number): React.CSSProperties => ({position: "absolute", inset: 0, color,
    transform: `translate(${x}px, ${y}px)`, mixBlendMode: "screen"});
  return (
    <div style={{display: "flex", flexDirection: "column", alignItems: "center", gap: 40, textAlign: "center"}}>
      <div style={{position: "relative", fontFamily: theme.monoFamily, fontWeight: 800, fontSize: size, lineHeight: 1.05,
        textTransform: "uppercase"}}>
        <div style={layer("#00e5ff", dx, dy)}>{scene.text}</div>
        <div style={layer("#ff2bd6", -dx, -dy)}>{scene.text}</div>
        <div style={{position: "relative", color: theme.text, opacity: 0.9}}>{scene.text}</div>
      </div>
      {scene.sub ? <Arrive delay={8} style={{fontFamily: theme.sans, fontWeight: 600, fontSize: 52, color: theme.muted}}>{scene.sub}</Arrive> : null}
    </div>
  );
};

// Typed out in the first 60 % of the scene with a blinking block cursor (mono), under an optional title.
export const Typewriter: React.FC<{scene: TypewriterScene; frames: number}> = ({scene, frames}) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const shown = Math.floor(interpolate(frame, [4, Math.max(8, frames * 0.6)], [0, scene.text.length], clamp));
  return (
    <div style={{display: "flex", flexDirection: "column", gap: 40}}>
      {scene.title ? <Arrive style={{fontFamily: theme.sans, fontWeight: 800, fontSize: 64, color: theme.accent}}>{scene.title}</Arrive> : null}
      <div style={{fontFamily: theme.monoFamily, fontWeight: 700, fontSize: scene.text.length > 60 ? 66 : 84, lineHeight: 1.3,
        color: theme.text, whiteSpace: "pre-wrap"}}>
        {scene.text.slice(0, shown)}
        <span style={{color: theme.accent, opacity: frame % 15 < 8 ? 1 : 0}}>▌</span>
      </div>
    </div>
  );
};

// The line, its *starred* words swept with an accent marker one after another over the first half of the scene.
export const Highlight: React.FC<{scene: HighlightScene; frames: number}> = ({scene, frames}) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const words = scene.text.split(/\s+/).filter(Boolean);
  const marked = words.map((w) => /^\*.*\*[^\w]*$/.test(w));
  const order = marked.map((m, n) => (m ? marked.slice(0, n).filter(Boolean).length : -1));
  const count = Math.max(1, marked.filter(Boolean).length);
  const each = Math.max(6, (frames * 0.5) / count);
  return (
    <div style={{display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "10px 22px", textAlign: "center"}}>
      {words.map((w, n) => {
        const sweep = order[n] < 0 ? 0 : interpolate(frame, [6 + order[n] * each, 6 + order[n] * each + each * 0.6], [0, 1], clamp);
        return (
          <Arrive key={n} delay={n * 2} style={{position: "relative", display: "inline-block", padding: "4px 16px",
            fontFamily: theme.sans, fontWeight: 900, fontSize: words.length > 8 ? 84 : 104, lineHeight: 1.15,
            color: order[n] >= 0 && sweep > 0.5 ? theme.bg : theme.text}}>
            <span style={{position: "absolute", left: 0, top: "8%", bottom: "8%", width: `${sweep * 100}%`, background: theme.accent,
              borderRadius: 12, transform: "skewX(-6deg)"}} />
            <span style={{position: "relative"}}>{w.replace(/\*/g, "")}</span>
          </Arrive>
        );
      })}
    </div>
  );
};

// A ring that fills to `value` % while the number counts up, the label under it.
export const Ring: React.FC<{scene: RingScene; frames: number}> = ({scene, frames}) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = spring({frame, fps, config: {damping: 30, stiffness: 40}, durationInFrames: Math.min(frames, Math.round(fps * 1.4))});
  const value = Math.max(0, Math.min(100, scene.value));
  const r = 300, c = 2 * Math.PI * r;
  return (
    <div style={{display: "flex", flexDirection: "column", alignItems: "center", gap: 50}}>
      <div style={{position: "relative", width: 2 * r + 60, height: 2 * r + 60}}>
        <svg width={2 * r + 60} height={2 * r + 60} style={{transform: "rotate(-90deg)"}}>
          <circle cx={r + 30} cy={r + 30} r={r} fill="none" stroke={theme.panel} strokeWidth={48} />
          <circle cx={r + 30} cy={r + 30} r={r} fill="none" stroke={theme.accent} strokeWidth={48} strokeLinecap="round"
            strokeDasharray={c} strokeDashoffset={c * (1 - (value / 100) * p)} />
        </svg>
        <div style={{position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center",
          fontFamily: theme.sans, fontWeight: 900, fontSize: 190, color: theme.text}}>
          {Math.round(value * p)}<span style={{fontSize: 110, color: theme.accent}}>{scene.suffix}</span>
        </div>
      </div>
      <Arrive delay={10} style={{fontFamily: theme.sans, fontWeight: 800, fontSize: 66, color: theme.text, textAlign: "center"}}>
        {scene.label}
      </Arrive>
    </div>
  );
};

// ---- Ported from clippkit (toast-card, MIT) and Curvable motion (stats-grid, text-swap, MIT) ----

// Phone notifications sliding in from the top one after another (clippkit's toast card: a spring in, a softer
// spring out), stacked, each under the one before. Each card: app name + time, a bold title, the message.
export const Notify: React.FC<{scene: NotifyScene; frames: number}> = ({scene, frames}) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const n = scene.items.length;
  const each = Math.max(8, Math.floor((frames * 0.55) / Math.max(1, n)));
  return (
    <div style={{display: "flex", flexDirection: "column", gap: 34, width: 900}}>
      {scene.items.map((item, k) => {
        const at = 4 + k * each;
        const p = spring({frame: frame - at, fps, durationInFrames: 20, config: {damping: 25, mass: 0.7, stiffness: 180}});
        return (
          <div key={k} style={{opacity: p, transform: `translateY(${interpolate(p, [0, 1], [-70, 0])}px) scale(${interpolate(p, [0, 1], [0.95, 1])})`,
            background: theme.panel, borderRadius: 44, padding: "34px 40px", boxShadow: "0 18px 50px rgba(0,0,0,0.35)",
            border: `2px solid ${theme.muted}33`, display: "flex", gap: 30, alignItems: "flex-start"}}>
            <div style={{width: 96, height: 96, borderRadius: 26, background: theme.accent, flexShrink: 0, display: "flex",
              alignItems: "center", justifyContent: "center", fontFamily: theme.sans, fontWeight: 900, fontSize: 54, color: theme.bg}}>
              {(item.app || "?").slice(0, 1).toUpperCase()}
            </div>
            <div style={{display: "flex", flexDirection: "column", gap: 8, minWidth: 0, flex: 1}}>
              <div style={{display: "flex", justifyContent: "space-between", fontFamily: theme.sans, fontWeight: 600, fontSize: 34,
                color: theme.muted, textTransform: "uppercase", letterSpacing: "0.06em"}}>
                <span>{item.app}</span><span>{item.time || "now"}</span>
              </div>
              <div style={{fontFamily: theme.sans, fontWeight: 800, fontSize: 50, color: theme.text, lineHeight: 1.15}}>{item.title}</div>
              {item.text ? <div style={{fontFamily: theme.sans, fontWeight: 500, fontSize: 42, color: theme.text, opacity: 0.85,
                lineHeight: 1.25}}>{item.text}</div> : null}
            </div>
          </div>
        );
      })}
    </div>
  );
};

// Curvable's CountUp: the leading number counts up, the rest ("s", "%", "k") stays put.
const CountUp: React.FC<{text: string; progress: number}> = ({text, progress}) => {
  const match = /^([^\d-]*)(-?\d+(?:[.,]\d+)?)(.*)$/.exec(text);
  if (!match) return <>{text}</>;
  const target = parseFloat(match[2].replace(",", "."));
  const places = (match[2].split(/[.,]/)[1] ?? "").length;
  return <>{match[1]}{(target * Math.max(0, Math.min(1, progress))).toFixed(places)}{match[3]}</>;
};

// A grid of 2-4 stat cards (Curvable's stats grid, flattened for 9:16): each card rises in turn, its number
// counts up, the label under it and an optional delta pill (+47 % in green, -12 % in red).
export const Stats: React.FC<{scene: StatsScene; frames: number}> = ({scene, frames}) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const cards = scene.stats;
  const wide = cards.length === 3;  // three: the first spans the row
  return (
    <div style={{display: "flex", flexDirection: "column", gap: 44, width: 920}}>
      {scene.title ? <Arrive style={{fontFamily: theme.sans, fontWeight: 800, fontSize: 70, color: theme.text, textAlign: "center"}}>
        {scene.title}</Arrive> : null}
      <div style={{display: "grid", gridTemplateColumns: "1fr 1fr", gap: 30}}>
        {cards.map((c, k) => {
          const at = 6 + k * 6;
          const p = spring({frame: frame - at, fps, config: {damping: 18, stiffness: 120}});
          const count = interpolate(frame, [at + 4, at + Math.min(40, frames * 0.45)], [0, 1], clamp);
          const eased = 1 - Math.pow(1 - count, 3);
          const down = /^[-−]/.test(c.delta);
          return (
            <div key={k} style={{gridColumn: wide && k === 0 ? "1 / span 2" : undefined, background: theme.panel, borderRadius: 40,
              padding: "40px 40px 44px", border: `3px solid ${k === scene.highlight ? theme.accent : theme.muted + "33"}`,
              opacity: p, transform: `translateY(${interpolate(p, [0, 1], [60, 0])}px)`, display: "flex", flexDirection: "column", gap: 12}}>
              <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16}}>
                <span style={{fontFamily: theme.sans, fontWeight: 700, fontSize: 38, color: theme.muted}}>{c.label}</span>
                {c.delta ? <span style={{fontFamily: theme.sans, fontWeight: 800, fontSize: 32, padding: "6px 18px", borderRadius: 999,
                  color: down ? theme.bad : theme.good, background: (down ? theme.bad : theme.good) + "22",
                  opacity: interpolate(frame, [at + 24, at + 32], [0, 1], clamp)}}>{c.delta}</span> : null}
              </div>
              <div style={{fontFamily: theme.sans, fontWeight: 900, fontSize: wide && k === 0 ? 170 : c.value.length > 5 ? 96 : 124,
                lineHeight: 1, color: k === scene.highlight ? theme.accent : theme.text, fontVariantNumeric: "tabular-nums"}}>
                <CountUp text={c.value} progress={eased} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// Curvable's text swap: the first word loses its letters in random pairs (each flashes the accent colour, with a
// glow, just before it goes) while the second word's letters drop into the gaps they leave. Deterministic: the
// order comes from a seed hashed from both words. Starts at 30 % of the scene and takes 0.9 s.
const mulberry32 = (seed: number) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const hashString = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const shuffled = (n: number, rng: () => number) => {
  const a = Array.from({length: n}, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
type Rect = {x: number; w: number};
const layout = (text: string, font: string): Rect[] => {
  const ctx = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  const widths = Array.from(text).map((ch) => { if (!ctx) return 0.6; ctx.font = font; return ctx.measureText(ch).width; });
  const total = widths.reduce((a, b) => a + b, 0);
  let x = -total / 2;
  return widths.map((w) => { const r = {x, w}; x += w; return r; });
};
const overlap = (a: Rect, b: Rect) => a.x + a.w > b.x + 0.5 && b.x + b.w > a.x + 0.5;

function swapSchedule(t1: string, t2: string, r1: Rect[], r2: Rect[], start: number, end: number, flash: number) {
  const rng = mulberry32(1 + hashString(t1) + hashString(t2));
  const removeOrder = shuffled(r1.length, rng), queue = shuffled(r2.length, rng);
  const removal = (end - start) * 0.85, fillStart = start + removal * 0.5;
  const pairs = Math.ceil(r1.length / 2);
  type Ev = {frame: number; kind: "highlight" | "remove" | "fill"; idx: number[]};
  const events: Ev[] = [];
  for (let e = 0; e < pairs; e++) {
    const idx = [removeOrder[e * 2], removeOrder[e * 2 + 1]].filter((i) => i !== undefined);
    const at = pairs === 1 ? start : start + (e * (removal - flash)) / (pairs - 1);
    events.push({frame: at, kind: "highlight", idx}, {frame: at + flash, kind: "remove", idx});
  }
  const fills = Math.max(Math.ceil(r2.length / 2), pairs);
  for (let e = 0; e < fills; e++) events.push({frame: fillStart + ((end - fillStart) * (e + 1)) / fills, kind: "fill", idx: []});
  events.sort((a, b) => a.frame - b.frame);
  const highlight: number[] = [], remove: number[] = [], placed: number[] = [];
  const visible = new Set(r1.map((_, i) => i));
  for (const ev of events) {
    if (ev.kind === "highlight") ev.idx.forEach((i) => { highlight[i] = ev.frame; });
    else if (ev.kind === "remove") ev.idx.forEach((i) => { visible.delete(i); remove[i] = ev.frame; });
    else {
      let n = 0, q = 0;
      while (n < 2 && q < queue.length) {
        const c = queue[q];
        if ([...visible].some((j) => overlap(r1[j], r2[c]))) { q++; continue; }
        placed[c] = ev.frame; queue.splice(q, 1); n++;
      }
    }
  }
  queue.forEach((c) => { placed[c] = end; });
  return {highlight, remove, placed};
}

const Letter: React.FC<{ch: string; phase: "hidden" | "solid" | "flash"; text: string; accent: string}> = ({ch, phase, text, accent}) => (
  <span style={{position: "relative", display: "inline-block"}}>
    {phase === "flash" ? [{o: 1, s: 0.98, b: 10}, {o: 0.32, s: 1.45, b: 26}].map((g, i) => (
      <span key={i} style={{position: "absolute", left: "50%", top: "50%", transform: `translate(-50%, -50%) scale(${g.s})`, color: accent,
        opacity: g.o, filter: `blur(${g.b}px)`, whiteSpace: "pre", lineHeight: 1}}>{ch}</span>)) : null}
    <span style={{position: "relative", visibility: phase === "hidden" ? "hidden" : "visible", color: phase === "flash" ? accent : text}}>{ch}</span>
  </span>
);

export const Swap: React.FC<{scene: SwapScene; frames: number}> = ({scene, frames}) => {
  const theme = useTheme();
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const longest = Math.max(scene.from.length, scene.to.length);
  const size = Math.min(200, Math.floor(1500 / Math.max(4, longest)));
  const font = `900 ${size}px ${theme.sans}`;
  const start = Math.round(frames * 0.3), end = start + Math.round(fps * 0.9), flash = Math.max(1, Math.round(fps * 0.08));
  const plan = React.useMemo(() => {
    const r1 = layout(scene.from, font), r2 = layout(scene.to, font);
    return swapSchedule(scene.from, scene.to, r1, r2, start, end, flash);
  }, [scene.from, scene.to, font, start, end, flash]);
  const word: React.CSSProperties = {position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", display: "flex",
    whiteSpace: "pre", fontFamily: theme.sans, fontWeight: 900, fontSize: size, lineHeight: 1};
  return (
    <div style={{display: "flex", flexDirection: "column", alignItems: "center", gap: 70, width: 1000}}>
      {scene.label ? <Arrive style={{fontFamily: theme.sans, fontWeight: 700, fontSize: 52, color: theme.muted, textTransform: "uppercase",
        letterSpacing: "0.12em"}}>{scene.label}</Arrive> : null}
      <div style={{position: "relative", width: 1000, height: size * 1.3}}>
        <div style={word}>{Array.from(scene.from).map((ch, i) => (
          <Letter key={i} ch={ch} text={theme.text} accent={theme.accent}
            phase={frame >= (plan.remove[i] ?? Infinity) ? "hidden" : frame >= (plan.highlight[i] ?? Infinity) ? "flash" : "solid"} />))}
        </div>
        <div style={word}>{Array.from(scene.to).map((ch, i) => (
          <Letter key={i} ch={ch} text={theme.accent} accent={theme.text}
            phase={frame < (plan.placed[i] ?? Infinity) ? "hidden" : frame < (plan.placed[i] ?? 0) + flash ? "flash" : "solid"} />))}
        </div>
      </div>
    </div>
  );
};
