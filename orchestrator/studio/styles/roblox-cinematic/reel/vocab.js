// What shots.json may name, read from lib/ itself: tools/vocab.mjs writes it to vocab.json, which the shot checker
// (reel/check.py) and Claude's shot brief (prompts/shots.md) use. Add a move, world, prop… to lib/ and rerun
// `node tools/vocab.mjs roblox-cinematic/reel`; nothing is listed by hand here.
import { MOVES, EASES } from "./lib/camera.js";
import { GRADES } from "./lib/grades.js";
import { WORLDS } from "./lib/world/index.js";
import { GIANTS } from "./lib/giants.js";
import { VEHICLES } from "./lib/vehicles.js";
import { PROPS } from "./lib/props.js";
import { BUILDINGS } from "./lib/buildings.js";
import { FACES, PRESETS, POSES, HEADS, OUTFITS, HAIRS, HATS, GLASSES } from "./lib/cast.js";

export const VOCAB = {
  move: Object.keys(MOVES), ease: Object.keys(EASES), grade: Object.keys(GRADES), world: Object.keys(WORLDS),
  giant: Object.keys(GIANTS), vehicle: Object.keys(VEHICLES), prop: [...Object.keys(PROPS), ...Object.keys(BUILDINGS)],
  face: Object.keys(FACES), preset: Object.keys(PRESETS), pose: POSES, head: HEADS,
  outfit: OUTFITS, hair: HAIRS, hat: HATS, glasses: GLASSES,
  cast: ["dog", "crowd"], // cast "type"s besides an avatar (preset)
};
