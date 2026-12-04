# ink-head reel engine + library

A vertical (1080×1920) ink-head explainer reel is **data**: `shots.json` names worlds (sets), a cast of ink-head
figures, props, camera moves, transitions and effects from the library in `lib/`; `scene.js` (the director) builds them
and renders frame *i* as a pure function of *i* (`window.grabFrame(i)`). No story code in the page: the kit's canary
demo (`shots.json`) and the office demo (`demos/office.json`) are both just documents. The look is the style kit's
(stickfigure-explainer-kit, `../references/kit-demo/`): sphere heads that stay white, bean bodies with ink-painted
costumes, bending ink limbs, thick outlines, painted sets (Look A) or flat toon sets (Look B).

```bash
# from the repo root
python -m orchestrator.studio reel demo ink-head                   # voice → words → 540×960 preview → mix
python -m orchestrator.studio reel stills ink-head                 # contact sheet: middle frame of every shot
python -m orchestrator.studio reel stills ink-head --shots orchestrator/studio/styles/ink-head/reel/demos/office.json
python -m orchestrator.studio reel check ink-head                  # names, refs and timing, as Claude's runs check
node orchestrator/studio/styles/tools/vocab.mjs orchestrator/studio/styles/ink-head/reel   # after adding to lib/
```

- **Safe area:** the stills also write `<sheet>.probe.json` (`window.probe`, `../../tools/probe.js`): where each head
  lands on screen. `reel/safe.py` flags a head under the captions (65–72 % of the height), cut by the frame or filling
  it; run 2's critic gets those as facts, and the final render's quality report lists them.
- `script.json`: the narration as lines with ids; `audio/words.json` holds each script word's time (forced alignment).
- **Timing refs:** a cut, a timed change or a sound points at a script word, `{"line": "l4", "word": "silent"}` (that
  word in the line, or its index from 0; default the first word), optional `"offset"` seconds. A shot may instead give
  `"at": seconds`. Inside a shot, a time may also be a number from 0 to 1: that fraction of the shot.
- **Sounds:** top-level `"sfx"`: `{kind, at, offset, gain}`; beds (`drone`, `trill`, `rumble`, `roomtone`) take
  `"until"` (a ref or `"end"`). One-shots: `whoosh`, `boom`, `thump`, `hit`, `whip`, `sting`, `clang`.

## shots.json

```json
{
  "voOffset": 0.3, "tail": 0.3,
  "worlds": {"mine": "mine", "work": {"type": "office"}},
  "cast": {"hero": {"preset": "miner"}, "boss": {"preset": "boss", "face": "grin"}},
  "props": [{"type": "cart", "pos": "cart", "world": "mine"}],
  "emphasis": ["canary", "ran"],
  "shots": [
    {"name": "walk-in", "cut": null, "world": "mine", "grade": "daylight", "in": "cut", "move": "PUSH_IN",
     "from": [0.55, 1.45, -7.4], "look": [-0.1, 1.25, -1.5], "fov": 46,
     "actors": {"hero": {"pos": "mouth", "to": [-0.15, 0, -14], "speed": 1.15, "hold": {"left": "cage", "right": "pick"}}}},
    {"name": "shock, then he runs", "cut": {"line": "l5"}, "in": "flash", "move": "DRIFT", "punch": true, "shake": true,
     "from": [0.15, 1.35, -19.4], "look": {"actor": "hero"}, "fov": 42,
     "actors": {"hero": {"pos": [-0.45, 0, -23.2], "pose": "shock", "face": "shock",
                         "hold": {"right": {"type": "pick", "dropAt": {"line": "l5", "word": "dropped"}}},
                         "then": [{"at": {"line": "l5", "word": "ran"}, "pose": "panicRun", "to": [-1.2, 0, -9], "speed": 4.6}]}},
     "fx": {"speedLines": {"line": "l5", "word": "ran"}}}
  ]
}
```

**Top level:** `world` (a type name) or `worlds` (name → type or `{"type"}`), `cast`, `props` (always there, in their
`world`, default the first), `grade`, `emphasis` (caption words in red), `captions` (`false` = none), `voOffset`,
`tail` (seconds held after the last word), `duration` (instead of the voice's length), `sfx`.

**Shot fields:** `name`, `cut` | `at`, `offset`, `world`, `grade`, `in` (the transition into this shot: `fade`, the
default, an 8-frame crossfade; `whip`, a whip-pan with a motion smear for a jump in time or place; `cut`; `flash`, a
hard cut with a white flash for the shock beat), `move` + `from`, `look`, optional `to`, `lookTo`, `amount`, `fov`,
`fovTo`, `ease` (`sine` | `linear` | `out` | `in`), `roll`, `punch` (a quick zoom punch at the cut, `true` or degrees),
`shake` (panic shake, `true` or a multiplier), `dof` (`true` | `{"range": metres}`; Look A only; `MACRO` turns it on),
`focus` (a point), `bloom`, `actors`, `props` (only in this shot), `fx`.

**Points** (`from`, `look`, `to`, `lookTo`, `focus`, an actor's or a prop's `pos`): `[x, y, z]` metres, an anchor
name of the shot's world, `{"anchor": name, "offset": [x, y, z]}`, or in a camera point `{"actor": name, "offset":
[x, y, z], "part": "head" | "body" | "hand" | "feet"}` (where that actor stands at the cut; default its head). A figure is
about 1.9 m tall (head centre at 1.62 m); +z is towards the camera side of every set.

## Catalogue

### Worlds (`lib/sets.js`)
| type | look | what | anchors | grades |
|---|---|---|---|---|
| `mine` | A | the kit's coal mine: a painted rock tunnel 48 m deep along −z, ballast, rails and sleepers, timber frames every 4 m, boulders, warm lanterns from z −10; the mouth at z 0 opens onto grass, pines, hills and a painted sky | `mouth` (just inside, facing in), `outside`, `gang` (z −12), `cart` (z −13.7), `hook` (a ceiling hook at [0.5, 2.03, −22]), `face` (the rock face where he digs, z −24.4), `deep` (z −32) | `lamp` (default), `daylight` (the backlit mouth and the world outside), `dark` |
| `office` | B | open-plan office: blue-grey carpet tiles, pale walls, three windows on the back wall (z −13), ceiling light panels, six desks with monitors and clutter in two rows (x ±2.2, z −2.5 / −5.5 / −8.5), the manager's door with a sign at the end of the aisle | `desk1`…`desk6` (the chairs: an actor there sits facing its monitor, −z), `desk` (= desk1), `aisle`, `door`, `front`, `window`, `bossDoor` | `office` (default), `gloom`, `night` |
| `room` | B | the "punishment room": sickly green brick, grey tiles, a window on the left wall with a flat yellow light shaft, a red-rimmed clock (its second hand ticks), a bare desk with a chair facing +z, a corner chair facing +x with a box for feet, a door on the right | `chair` (sits facing +z, the camera side), `corner` (faces +x), `clock`, `door`, `window`, `centre` | `gloom` (default), `office`, `night` |

Look B sets are toon-shaded with ink outlines, one hard key light, no bloom and no DOF (the bible §3).

### Cast (`lib/figure.js`): `"cast": {"name": {"preset", ...options}}`
- **Presets:** `miner` (red shirt, blue overalls, yellow hard hat with lamp), `digger` (vest, bandana, red hard hat),
  `foreman` (work jacket, belt, white hard hat), `boss` (navy suit, red tie, hair), `tycoon` (burgundy suit, gold tie,
  top hat), `office` (light-blue office shirt, tie, ID badge), `clerk` (cream shirt, red tie, hair in a bun), `worker`
  (plain shirt, cap), `gent` (brown suit, bowler).
- **Options** (override any preset): `costume` (`overalls`, `vest`, `jacket`, `suit`, `office`, `shirt`), the costume's
  colours (`shirt`, `over`, `vest`, `scarf`, `base`, `lapel`, `belt`, `tie`, `badge`, `pants`), `hat` (`hardhat`, `cap`,
  `bowler`, `top`, `none`), `hatColor`, `hair` (`short`, `bun`, `none`; shown without a hat), `hairColor`, `skin` (the head
  colour, default near-white), `face` (the default face), `scale`.
- **Faces:** `neutral`, `smile`, `smug`, `grin` (laughing, teeth), `shock` (black O, sweat drop), `worried` (sweat
  drop), `sad`, `angry` (the face turns purple), `sleepy`, `side` (a sideways look).
- **Poses:** `idle`, `walk`, `run`, `panicRun` (arms flailing up), `laugh`, `point`, `shock` (stiff, trembling), `flail`,
  `swing` (a pickaxe swing cycle), `wave`, `cheer`, `shrug`, `handsHips`, `think` (hand to chin), `phone` (hand to ear),
  `carry`, `slump`, `sit`, `type` (sitting, typing), `feetUp` (sitting back, legs out). Sitting poses go on a chair anchor.
- **Per-shot actor:** `pos` (a point), `rot` (radians; default: along its path, else the anchor's facing), `to` (walks
  there: over the shot, or at `speed` m/s; `walk` is automatic, `run` from 2.5 m/s), `toAt` (when it sets off), `pose`,
  `face`, `head` (`down`, `level`, `up` or radians), `turn` (head yaw, radians), `talk` (`true`: the mouth follows the
  voice shape by shape, for a character who says the line; leave it off while a narrator speaks; a `then` change can
  start or stop it), `hold` (`{"left" | "right": prop}` or
  `{"type", "dropAt": time}`: it falls and lies on the floor), `then` (changes at times: `[{"at": time, "pose", "face",
  "head", "turn", "talk", "to", "speed", "hold"}]`), shorthands `faceTo` + `faceAt`, `poseTo` + `poseAt` (default at 0.5).

### Props (`lib/props.js`): `{"type", "pos", "rot", "scale", ...}`
`cage` (a canary cage hung from its top hook; `"bird": false` for an empty one; `"dieAt": time`: the bird sings with
music notes until then, then tips over and drops; `"chain": metres` hangs it from the ceiling), `bird`, `pick`
(pickaxe), `cart` (minecart with coal), `desk` (`monitor`, `clutter`), `chair`, `phone`, `mug`, `briefcase`, `box`,
`plant`, `photo` (a family photo in a frame), `sign` (`text`, `post`, `bg`, `fg`, `w`). Held: `pick`, `cage`,
`phone`, `mug`, `briefcase`, `box`, `sign`.

### Camera moves (`lib/camera.js`): one slow eased move per shot; the camera never stops
`PUSH_IN`, `PULL_BACK`, `DRIFT` (a slight push and slide), `TRUCK_LEFT`, `TRUCK_RIGHT`, `ORBIT_LEFT`, `ORBIT_RIGHT`
(18°), `CRANE_UP`, `CRANE_DOWN`, `TILT_UP`, `TILT_DOWN`, `MACRO` (a close insert, DOF on), `TOP_DOWN` (bird's-eye of
a layout or a crowd), `FOLLOW` (`"follow": actor`; `from` and `look` are offsets from where that actor is). Without
`to` / `lookTo` each move makes its own gentle motion (`amount` scales it, default 1).

### Effects (`lib/fx.js`): `"fx": {...}` on a shot
`gas` (`{"from": z, "speed": m/s, "width", "x", "color", "at": time}`: a soft cloud creeping along +z), `speedLines`
(`true` or a time: radial lines over the frame, for running and panic).
