import React from "react";
import {interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {Arrive} from "../motion";
import {useTheme} from "../theme";
import type {ChapterScene, CountdownScene, EndCardScene, GlitchScene, HighlightScene, RingScene, TypewriterScene} from "../types";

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
