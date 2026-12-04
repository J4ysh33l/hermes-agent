// What shots.json may name, read from lib/ itself: tools/vocab.mjs writes it to vocab.json, which the shot checker
// (reel/check.py) and Claude's shot brief (prompts/reel-shots.md) use. Add a pose, set, prop… to lib/ and rerun
// `node orchestrator/studio/styles/tools/vocab.mjs orchestrator/studio/styles/ink-head/reel`; nothing is listed by hand here.
import { MOVES, EASES } from "./lib/camera.js";
import { WORLDS, GRADES } from "./lib/sets.js";
import { PROPS } from "./lib/props.js";
import { FACES, POSES, PRESETS, COSTUMES, HATS, HAIR, GLASSES, HEADS } from "./lib/figure.js";
import { FX } from "./lib/fx.js";

export const VOCAB = {
  move: Object.keys(MOVES), ease: Object.keys(EASES), grade: GRADES, world: Object.keys(WORLDS), in: ["cut", "fade", "whip", "flash"],
  preset: Object.keys(PRESETS), costume: COSTUMES, hat: HATS, hair: HAIR, glasses: GLASSES, face: FACES, pose: Object.keys(POSES), head: Object.keys(HEADS),
  prop: Object.keys(PROPS), fx: FX,
};
