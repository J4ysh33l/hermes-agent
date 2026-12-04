import type {Enter, Exit, Profile, Transition} from "./theme";

// The props video.py writes (props.json). Times are seconds on the voice track; the composition is
// as long as the voice plus a short tail. Every file path is relative to the job folder (--public-dir).

export interface Word {
  text: string;
  start: number;
  end: number;
  emphasis: boolean; // *marked* in the script: accent colour + camera punch
}

export interface Side {
  label: string;
  points: string[];
}

interface SceneBase {
  start: number;
  end: number;
  beats: number[]; // each sentence's start, seconds from the scene's start
  enter: Enter | ""; // "" = the profile's
  exit: Exit | "";
  transition: Transition | ""; // into the next scene; "" = the profile's
  emoji: string; // "" = none; else it pops on the scene's first *emphasised* word (or 0.3 s in)
}

export interface TitleScene extends SceneBase {
  type: "title";
  text: string;
  kicker: string;
}

export interface BulletsScene extends SceneBase {
  type: "bullets";
  title: string;
  items: string[];
}

export interface CodeScene extends SceneBase {
  type: "code";
  title: string;
  code: string;
}

export interface StatScene extends SceneBase {
  type: "stat";
  value: number;
  prefix: string;
  suffix: string;
  label: string;
}

export interface ImageScene extends SceneBase {
  type: "image";
  src: string;
  caption: string;
}

export interface CompareScene extends SceneBase {
  type: "compare";
  left: Side;
  right: Side;
}

export interface TerminalScene extends SceneBase {
  type: "terminal";
  title: string;
  lines: string[]; // "$ cmd" lines type themselves; others print as output
}

export interface ChartScene extends SceneBase {
  type: "chart";
  kind: "bar" | "line";
  title: string;
  labels: string[];
  values: number[];
  suffix: string;
  highlight: number; // index of the bar/point to colour; -1 = the largest
}

export interface DiagramScene extends SceneBase {
  type: "diagram";
  title: string;
  nodes: string[]; // a chain, top to bottom, arrows between
}

export interface QuoteScene extends SceneBase {
  type: "quote";
  text: string;
  author: string;
}

export interface Event {
  when: string;
  what: string;
}

export interface TimelineScene extends SceneBase {
  type: "timeline";
  title: string;
  events: Event[];
}

export interface ClippingScene extends SceneBase {
  type: "clipping";
  source: string;
  date: string;
  headline: string;
  highlight: string; // words in the headline to sweep a highlighter over
}

export interface PostScene extends SceneBase {
  type: "post";
  name: string;
  handle: string;
  text: string;
  likes: string;
}

export interface MemeScene extends SceneBase {
  type: "meme";
  src: string;
  top: string;
  bottom: string;
}

export interface Panel {
  label: string;
  src: string;
}

export interface BeforeAfterScene extends SceneBase {
  type: "beforeafter";
  before: Panel;
  after: Panel;
}

export interface LogoScene extends SceneBase {
  type: "logo";
  name: string;
  src: string;
  tagline: string;
}

export interface MapScene extends SceneBase {
  type: "map";
  title: string;
  focus: string; // country the camera flies to ("" = all highlighted)
  highlight: string[];
  route: string[]; // countries in order; an arc draws between each pair
  labels: boolean;
}

// A scene written for this one video (src/custom.ts). `key` names its component; `props` is whatever
// the component was written to read; `full_bleed` = the component fills the whole 1080×1920 frame.
export interface CustomScene extends SceneBase {
  type: "custom";
  key: string;
  brief: string;
  props: Record<string, unknown>;
  full_bleed: boolean;
}

// The explainer scenes shared with /edit (scenes/Explainer.tsx draws them with edit/Scenes.tsx).
type Tone = "neutral" | "problem" | "solution";
export type ExplainerScene = SceneBase & (
  | {type: "statement"; lines: {text: string; tone: Tone; strike: boolean}[]; sub: string; icon: string}
  | {type: "counter"; value: number; count_from: number; /* the storyboard's "start" (video.py RENAMED) */ prefix: string; suffix: string; label: string; sub: string; tone: Tone}
  | {type: "stack"; title: string; tone: "problem" | "solution"; rows: {text: string; icon: string; mark: "none" | "cross" | "check"}[]}
  | {type: "steps"; title: string; steps: {label: string; icon: string; sub: string}[]}
  | {type: "points"; title: string; items: string[]; numbered: boolean; struck: boolean}
  | {type: "bars"; title: string; bars: {label: string; value: string; size: number; tone: Tone}[]}
  | {type: "balance"; title: string; left: string; right: string; heavy: "left" | "right"; strike: "none" | "left" | "right"}
  | {type: "badge"; icon: string; text: string; badge: string}
);

export interface ChapterScene extends SceneBase { type: "chapter"; label: string; number: string; title: string; }
export interface EndCardScene extends SceneBase { type: "endcard"; text: string; sub: string; handle: string; }
export interface CountdownScene extends SceneBase { type: "countdown"; from: number; label: string; go: string; }
export interface GlitchScene extends SceneBase { type: "glitch"; text: string; sub: string; }
export interface TypewriterScene extends SceneBase { type: "typewriter"; title: string; text: string; }
export interface HighlightScene extends SceneBase { type: "highlight"; text: string; }
export interface RingScene extends SceneBase { type: "ring"; value: number; suffix: string; label: string; }
export interface NotifyScene extends SceneBase { type: "notify"; items: {app: string; title: string; text: string; time: string}[]; }
export interface StatsScene extends SceneBase { type: "stats"; title: string; stats: {value: string; label: string; delta: string}[]; highlight: number; }
export interface SwapScene extends SceneBase { type: "swap"; from: string; to: string; label: string; }
export type KineticScene = ChapterScene | EndCardScene | CountdownScene | GlitchScene | TypewriterScene | HighlightScene | RingScene |
  NotifyScene | StatsScene | SwapScene;

export type Scene = KineticScene | ExplainerScene | MapScene | TitleScene | BulletsScene | CodeScene | StatScene | ImageScene | CompareScene | TerminalScene |
  ChartScene | DiagramScene | QuoteScene | TimelineScene | ClippingScene | PostScene | MemeScene | BeforeAfterScene |
  LogoScene | CustomScene;

export interface ShortProps extends Record<string, unknown> {
  profile: Profile;
  audio: string;
  seconds: number;
  scenes: Scene[];
  words: Word[];
}

// cover.py's props: one scene (start 0, every part already said) and the cover's words.
export type CoverProps = {
  profile: Profile;
  scene: Scene;
  words: string;
};

// custom.py's probe: one scene at its real length (`frames`).
export type ProbeProps = {
  profile: Profile;
  scene: Scene;
  frames: number;
};
