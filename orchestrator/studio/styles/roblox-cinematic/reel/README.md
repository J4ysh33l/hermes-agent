# roblox-cinematic reel engine + asset library

A vertical (1080×1920) blocky-avatar story reel is **data**: `shots.json` names a world, a cast, giant things,
vehicles, props, camera moves and grades from the library in `lib/`; `scene.js` (the director) builds them and renders
frame *i* as a pure function of *i* (`window.grabFrame(i)`, seeded RNG, no clocks). No external models or images:
every mesh is procedural and every texture is drawn on a canvas.

```bash
# from the repo root; packages come from styles/package.json (linked or installed by `reel` itself)
python -m orchestrator.studio reel demo roblox-cinematic          # voice → words → 540×960 preview → mix
python -m orchestrator.studio reel demo roblox-cinematic --full   # full 1080×1920, only on the user's word
python -m orchestrator.studio reel stills roblox-cinematic        # contact sheet: middle frame of every shot
# the tools directly (T=orchestrator/studio/styles/tools, R=orchestrator/studio/styles/roblox-cinematic/reel):
node $T/render.mjs $R --preview --out preview.mp4 --workers 3    # 540×960 review cut (own cache: cache/preview)
node $T/stills.mjs $R sheet.jpg --preview --only 4,10 --u 0.8    # some shots, later in the shot
node $T/bench.mjs $R [--preview]                                 # ms/frame on fixed frames + draw calls/triangles
node $T/stills.mjs $R lib.jpg --preview --shots $R/demos/showcase.json --cols 5   # every asset, 20 shots
node $T/mix.mjs $R silent.mp4 reel.mp4                           # voice + shots.json's sounds, -14 LUFS
```

- `script.json`: the narration as lines with ids (`{"lines": [{"id": "l1", "text": "…"}]}`). `audio/vo.wav` (not
  committed) is those lines read by the cloned voice; `audio/words.json` holds each script word's time in it
  (`{w, t, e, line, i}`, forced alignment: `reel words`), which drives the cuts, the sounds and the captions.
- **Timing refs:** a cut or a sound points at a script word, `{"line": "l4", "word": "giant"}` (that word in the line, or its index from 0;
  default: the first word), plus optional `"offset"` seconds and `"edge": "end"`. Editing a line's words moves only what
  points into that line, and only by what was said. A shot may instead give `"at": seconds`.
- **Sounds** (`tools/mix.mjs`): top-level `"sfx"` (or `"sfx"` on a shot) lists `{kind, at, offset, gain}`; beds
  (`drone`, `trill`, `rumble`, `roomtone`) also take `"until"` (a ref or `"end"`), the drone a `"swell": {at, gain}`.
  One-shots: `whoosh`, `boom`, `thump`, `hit`, `whip`, `sting`, `clang`. All synthesised by ffmpeg. `"voOffset"` is
  where the voice starts; `"mix": {"lra": 11}` sets loudnorm's range.
- **Shot cache:** `cache/shots/<n>-<key>/` (preview: `cache/preview/`). The key hashes `scene.js`, `index.html`, all of
  `lib/`, `tools/*.js`, the words, the document's top level (worlds/cast/giants/…) and that shot's spec and timing, so editing one
  shot re-renders only it. `--force 3,7` re-renders given shots; `--shots other.json` renders another document.
- **Speed:** static geometry is merged by material per spatial chunk (`Kit`), repeats are instanced (trees, clouds,
  crowds, cars, smoke, birds), materials are shared (vertex-coloured plastic + grayscale detail textures). One HDR
  render, bloom at quarter resolution, one final pass (DOF, ACES, grade, vignette, grain), `antialias: false`,
  PCF shadows (2048, 1024 in preview) fitted to each shot (`"shadow": extent`). Rough surfaces (terrain, trees,
  clouds, smoke, mountains) use Lambert, plastic stays PBR; forests are instanced per 600-unit cell so cells are
  frustum-culled and only cells near the action cast shadows (`forest({cell, castR})`); the terrain draws after the
  props and the sky dome last (less overdraw); clouds use detail-1 puffs with smooth normals; rounded boxes in `Kit`
  use one bevel segment (`rseg` for more). On SwiftShader the cost is mostly triangles, so keep counts down.
- **Profiling:** `tools/bench.mjs` (ms/frame), `window.STATS()` (calls/triangles), `window.TIMING` (set it to
  `{update:0,render:0,blit:0,caption:0,n:0}` and read per-stage sums), `window.ENGINE` / `window.SCENE` / `window.THREE`.

## shots.json

```json
{
  "worlds": { "town": { "type": "stiltTown", "seed": 7 }, "bus": { "type": "interior", "room": "bus" } },
  "cast": {
    "kid": { "preset": "heroKid", "backpack": true },
    "man": { "preset": "townsman", "phone": true },
    "dog": { "type": "dog" },
    "folk": { "type": "crowd", "count": 60, "box": [-40, 40, 140, 190], "face": "worried", "heads": "down" }
  },
  "giants": { "eye": { "type": "eye", "pos": [0, 300, -520], "radius": 72, "world": "town" } },
  "vehicles": { "cop": { "type": "policeCar", "pos": [-5, 0.3, -300], "speed": 9, "always": false } },
  "props": [{ "type": "bench", "x": 4, "z": 150 }],
  "emphasis": ["eye", "never"],
  "shots": [
    { "name": "plaza up to the eye", "cut": {"line": "l4"}, "world": "town", "move": "CRANE_UP_TILT",
      "from": [2, 2.6, 192], "to": [1, 22, 204], "look": [0, 6, 120], "lookTo": [0, 300, -520], "fov": 62,
      "shadow": 90, "actors": { "folk": { "heads": "down" } }, "giants": { "eye": { "shafts": 0.18 } } },
    { "name": "kid shocked", "cut": {"line": "l12", "word": "winked"}, "move": "SNAP_ZOOM", "snap": 30, "grade": "sunset",
      "from": { "anchor": "plaza", "offset": [-7, 4.4, -16] }, "look": [-7, 4.4, 156],
      "actors": { "kid": { "pos": [-7, 0.36, 156], "rot": 3.14, "face": "worried", "faceTo": "shocked", "faceAt": 0.2 } } }
  ]
}
```

Shot fields: `name`, `cut` (`{line, word}`) | `at`, `offset`, `world`, `move` + its fields, `fov`, `fovTo`, `roll`, `ease`
(`sine` | `linear` | `out` | `in`), `shake`, `shakeHold`, `snap`, `handheld`, `grade`, `gradeOverride` (any grade field),
`haze` (multiplier), `shadow` (extent), `dof` (`true` | `false` | `{"focus": [x,y,z] | metres, "aperture": 0.9}`; auto on
when fov ≤ 42 and the subject is under 30 m), `bloom`, `state` (world state), `noWalkers`, `actors`, `giants`,
`vehicles`, `props` (shot-only). Top level: `world` | `worlds`, `cast`, `giants`, `vehicles`, `props`, `grade`,
`emphasis` (caption words in red), `captions: false`, `duration`, `tail`, `voOffset`, `sfx`, `mix`. Any `from`/`to`/`look`/`lookTo`/`target`/actor
`pos` may be a world anchor name or `{"anchor": name, "offset": [x,y,z]}`.

## Custom sets and props
When no world or prop in the library is the place or thing the line talks about (a container port, a Senate hearing,
a chip fab), write one for this video. Declare it at the top level and use its name like a library type:

```json
"custom": {"containerPort": {"kind": "world", "file": "custom/containerPort.js", "fallback": "highway",
           "brief": "a container port: quay, stacked shipping containers, gantry cranes, a customs gate with a barrier"}},
"worlds": {"port": {"type": "containerPort", "sign": "NO CHIPS TO CHINA"}}
```
(The library now has a `port` world: this example only shows a module's shape. Write one when no library set fits.)
A prop is `"kind": "prop"` (optional `"fallback"`: a library prop or building), placed like any prop (`{"type": name, "x",
"z", "ry", "s"}`). The module (`custom/<name>.js`) is one function, with no imports and no `document`, `window`,
`Math.random` or `Date` (reel/custom.py refuses them; the page runs with no network):

```js
export default function build(kit, o) {   // o: the world's or prop's spec from shots.json
  const { THREE, Kit, group, solid, signTex, rand } = kit;
  const k = new Kit({ chunk: 0 }), r = rand(o.seed ?? 5);
  k.box(260, 1, 200, 0xb8b4aa, { y: -0.5 });                       // blocky parts, merged into a few meshes
  k.box(12, 2.6, 5.2, 0xd8433a, { x: 0, y: 1.3, z: -20, r: 0.08 });  // r: rounded edges
  k.build(group);
  return { anchors: { gate: [8, 0, 14], quay: [0, 0, -10] } };      // a world; a prop returns an Object3D
}
```
**kit:** `THREE`; `group` (a world's own group, already in the scene); `Kit` (`box(w, h, d, color, {x, y, z, rx, ry, rz,
r, mat, tile})`, `cyl`, `cone`, `sphere`, `gable`, `pyramid`, `push`/`pop` transforms, `build(parent)`); materials `M`
(`M.plastic()`, `M.gold()`, `M.glow()`, …), `solid(color, opts)`, `mat`, `texMat`; textures `canvas(w, h, draw, repeat)`,
`signTex(text, {bg, fg, border})`; `PROPS` and `BUILDINGS` (each `fn(kit, {x, z, ry, …})` into a `Kit`), `landscape(...)`
(the patchwork hills, lib/world/landscape.js), `makeRng`, `rand(seed)`, `C` (engine, scene, sky, camera).
**A world returns** `{anchors}` (required: `{name: [x, y, z]}`), and optionally `heightAt(x, z)`, `haze` (fog density,
default 0.0004), `bloom`, `update(t, state, c)`. The sky, sun and grade are the engine's, as in every world. Build it in the
style: bright plastic blocks with rounded edges, saturated colours, the scale of the avatars (an avatar is about 5 units
tall), a horizon in the wide shots.
If the module fails on the page, its `fallback` is drawn and the critic is told; the check refuses one it can see is wrong.
A worked example: `example/custom/containerPort.js` (next to this file in the job). Modules of finished videos are saved and offered to the next writer.

## Catalogue

### Worlds (`lib/world/`) — `{"type": name, ...options}`
| type | what | options | state (per shot) | anchors |
|---|---|---|---|---|
| `stiltTown` | "The Eye" town: stilt houses with windows on the underside, striped canopies over every street, street clutter, plaza (fountain, clock tower, town hall, lamps, benches, "EYES DOWN" signs), the man's house / hole, walkers, smoke, flags, dust, farms + hills + mountains around | `seed`, `shops`, `walkers`, `hole` | `houseGone`, `noWalkers`, `hideWalkersNear` [x,z], `hideWalkersR`, `headsUp` | `plaza`, `hole`, `manHouse` |
| `highway` | straight road through patchwork fields; a convoy (house trucks, school bus, hospital + pool trailers, police car) driving to −z | `seed`, `convoy`, `speed` | `convoyStopped` | follow target `convoy` (TRACK_FOLLOW) |
| `skyTowers` | rich/poor: a dump with shacks, trash and fence on the ground; apartments, then sky towers rising through a cloud sea; penthouse decks (pool, palms, court, glass lift); floor numbers on the hero tower | `seed`, `towers`, `cloudY` | – | `dump`, `penthouse`, `cloudY` |
| `plaza` | town square: town hall with balcony, fountain, clock tower, shops with awnings, market stalls, lamps with bunting, trees, flower beds, cottages | `seed`, `shops`, `hallSign` | – | `centre`, `balcony`, `fountain` |
| `interior` | `room`: `bus` (seats, windows, ceiling lights, "SNAIL DISTANCE" board), `office` (mayor: red/gold, desk, evidence photo, throne, bookshelf, chandelier), `bedroom` (bed, desk, window, poster, pendant lamp) | `room`, `seed` | – | bus: `board`, `seat`, `door`; office: `desk`, `photo`, `chair`; bedroom: `bed`, `desk` |
| `hearing` | Senate hearing room (`lib/world/news.js`): wood walls, blue tiles, raised dais with five red high-back seats, nameplates and mics, the seal and two flags; a witness table with green baize and a mic; gallery seats. Grade `interior` | `names`, `seal`, `sealLine`, `witness` | – | `chair` (chairman), `senL`, `senR`, `seat0`…`seat4`, `witness` (stand/sit there facing the dais, rot π), `table`, `dais`, `gallery`, `aisle` |
| `port` | container port: quay, the sea, stacks of shipping containers, two gantry cranes, a customs gate (booth, striped barrier, sign gantry), the landscape beyond. Grade `day`/`dusk` | `sign` (default "CUSTOMS"), `seed` | – | `gate`, `booth`, `barrier`, `road`, `stacks`, `quay`, `crane` |
| `newsroom` | TV news studio: video wall with BREAKING NEWS and a headline, anchor desk with the logo, two studio cameras with tally lights. Grade `interior` | `banner`, `headline`, `logo` | – | `anchor`, `desk`, `wall`, `floor`, `camera` |
| `street` | city street at ground level: façades with lit windows, lamps with pools of light, phone booth, news box, a "24H" sign, a parked van. Grade `night` or `dusk` | `sign`, `seed` | – | `pavement`, `lamp`, `van`, `door`, `road`, `far` |
| `fab` | chip clean room in yellow light: rows of tools with screens and status lights, overhead rail with a moving wafer pod, a wafer on a stand. Grade `interior` | – | – | `aisle`, `wafer`, `tool`, `end`, `door` |
| `trading` | trading floor: twelve desks with red/green chart screens, a big falling chart, a scrolling ticker. Grade `interior` | `ticker` (`[["NVDA", "-4.2%"], …]`) | – | `desk0`…`desk11`, `desk`, `aisle`, `board`, `front` |

All outdoor worlds share `landscape()` (rolling displaced terrain with patchwork fields, roads, farms with barns,
villages, a water tower, forests of mixed trees, low-poly snowy mountains, three cloud layers, traffic, birds,
windmills). Options: `zones`, `roads`, `farms`, `farmR`, `villages`, `treeClusters`, `treeArea`, `mountains`,
`mountainCount`, `mountainH`, `mountainR`, `clouds`, `traffic`, `cars`, `waterTower`, `birdCenter`, `texSpan`, `hills`, `fade`.

### Giants (`lib/giants.js`) — `"giants": {"name": {"type", ...}}`; per shot `"giants": {"name": {...state}}`
| type | options | state |
|---|---|---|
| `eye` | `pos`, `radius`, `seed`, `storm` (dark cloud ring), `shafts` (light shafts), `lidColor` | `hidden`, `closed`, `open` (opens over u 0..v), `wink` [u0,u1,u2,u3], `gaze` [x,y,z] or `"camera"`, `glow`, `shafts` (opacity) |
| `snail` | `pos`, `rot`, `scale`, `seed`, `skin` | `hidden`, `pos`, `rot`, `crawl` (units/s) |
| `fallingMansion` | `pos`, `rot`, `scale`, `from` (drop height) | `fall` [u0,u1] (falls, lands with a dust ring), `landed`, `from`, `hidden` |

Any giant may set `"world"` (name or list): it is then only shown in those worlds' shots unless a shot names it.

### Cast (`lib/cast.js`) — `"cast": {"name": {"preset", ...}}`
- **Presets:** `heroKid` (teal hoodie, orange spiky hair, freckles), `poorKid` (patched), `mayor` (burgundy suit, gold
  chain, sash, top hat), `richMan` (navy suit, chain, sunglasses), `guard` (black uniform, cap), `police`, `townsman`,
  `grandma`, `farmer`, `starKid`.
- **Avatar options** (override any preset): `shirt`, `pants`, `shoes`, `skin`, `outfit` (`hoodie`, `patched`, `star`,
  `suit`, `uniform`, `overalls`, `cardigan`, `tee`, `leather`: an open leather jacket over a tee, `tee` its colour), `hair`
  (`spiky`, `short`, `side`, `curly`, `bun`, `long`, `slick`, `swept`: raised and swept back, `swoop`: a big swoop over
  the forehead, `bald`), `hairColor`, `hat` (`top`, `cap`, `police`, `cowboy`, `beanie`, `crown`), `hatColor`, `tie`,
  `longTie` (past the belt), `chain`, `sash`, `backpack`, `phone`, `glasses` (`round`, `sun`, `rect`), `freckles`, `old`,
  `blush`. A preset's extras stay unless turned off (`"chain": false, "glasses": false`).
- **Real people** (`"who": "Jensen Huang"`, `"likeness": ["black leather jacket", "black tee", "grey swept-back hair"]`):
  build every trait from the options, e.g. `{"outfit": "leather", "shirt": 1776413, "pants": 1776413, "hair": "swept",
  "hairColor": 7237230}` (colours as numbers or "#rrggbb"); a navy suit, long red tie and golden swoop: `{"outfit":
  "suit", "tie": "#c8262e", "longTie": true, "hair": "swoop", "hairColor": "#e8c25a"}`. Pale hair washes out in the sun:
  keep grey at #6e6e6e or darker. The check refuses a `who` without at least two likeness traits.
- **Faces:** `neutral`, `smile`, `grin`, `smug`, `worried`, `shocked`, `sad`, `eyes_closed`, `angry`, `suspicious`.
- **Per-shot actor:** `pos`, `rot`, `pose` (`walk`, `run`, `wave`, `point`, `flail`, `armsUp`, `shrug`, `crouch`, `sit`,
  `phone`, `handsHips`, `slam`, `hide`), `walk` (speed), `rate`, `head` / `headTo` (`down`, `level`, `upish`, `up` or
  radians), `headAt`, `headDur`, `turn`, `face`, `faceTo`, `faceAt`, `talk` (`true`: the mouth follows the voice, shape by
  shape, for a character who says the line; leave it off while a narrator speaks).
- **Dog:** `{"type": "dog", "fur", "ear", "hatOn"}` (tiny top hat); per shot `pos`, `rot`, `walk`.
- **Crowd:** `{"type": "crowd", "seed", "count", "place": "ring", "center", "r": [r0,r1], "box": [x0,x1,z0,z1], "list",
  "face", "look", "heads", "jitter", "scale"}` — one instanced mesh per body part; per shot `heads`, `arms`
  (`up`, `down`), `face`, `offset`.

### Vehicles (`lib/vehicles.js`) — `"vehicles": {"name": {"type", "pos", "rot", "speed", "always", ...}}`
`houseTruck` (`wall`, `roof`, `frame`, `shutter`, `cabColor`, `seed`), `schoolBus`, `hospitalTrailer`, `poolTrailer`
(`seed`), `policeCar` (flashing lights), `car` (`color`), `pickup` (`color`). Wheels turn with `speed`. `always: false`
shows it only in shots that list it; per shot `pos`, `rot`, `speed`, `hidden`.

### Buildings and props (`lib/buildings.js`, `lib/props.js`) — `"props": [{"type", "x", "z", "ry", ...}]`
- Buildings: `stiltHouse`, `cottage`, `shop` (`text`, awning), `clockTower`, `townHall` (`text`, dome), `waterTower`,
  `barn`, `shack` (`text`), `skyTower` (`h`, `w`, `round`), `apartment`. Common: `x`, `y`, `z`, `ry`, `w`, `d`, `h`,
  `wall`, `roof`, `roofType`, `trim`, `doorColor`, `seed`.
- Props: `lamp`, `hangingLamp`, `bench`, `bin`, `mailbox`, `hydrant`, `crate`, `crates`, `barrel`, `bush`, `hedge`,
  `flowerBed`, `planter`, `pot`, `fence`, `picket`, `railing`, `trafficCone`, `trashBag`, `tire`, `rock`, `signpost`,
  `well`, `fountain`, `stall`, `bunting`, `policeTape`, `rubble`, `bicycle`, `phoneBooth`, `busStop`, `newsBox`,
  `awning`, `shopSign` (`text`, `bg`, `fg`), `tree`, `conifer`, `palm`, `ladder`, `laundry`.
  `streetClutter(kit, {from, to, side, offset, every, seed, mix})` lines a street with a seeded mix.
- Textures (`T`): `siding`, `plainSiding`, `shingle`, `planks`, `cobble`, `tiles`, `corrugated`, `brick`, `facade`,
  `under` (lit windows), `stripes(color)`, `sign(text)`.

### Life (`lib/life.js`, all functions of t)
`birds` (flapping flock), `smoke` (chimney puffs), `flags` (waving, optional eye emblem), `traffic` (instanced cars on
paths), `windmills`, `dust` (motes around the camera), `lightShafts`.

### Camera moves (`lib/camera.js`) — `"move": name`
| move | fields |
|---|---|
| `PUSH_IN` / `PULL_BACK` | `from`, `to`, `look` (`lookTo`) — or `target`, `dist` [d0,d1], `az`, `el` |
| `CRANE_UP_TILT` | `from` low, `to` high, `look` → `lookTo` (tilts up to the reveal) |
| `AERIAL_DRIFT` | `from`, `to`, `look` (high, slow) |
| `ORBIT` | `target`, `radius`, `height`, `az` [deg0, deg1] |
| `TRACK_FOLLOW` (`TRACK`) | `follow` (actor / vehicle / `convoy`), `from`, `to` as offsets, `lookOffset` |
| `TOP_DOWN_DESCEND` | `from` high, `to` lower, `look` below |
| `DUTCH_HOLD` | any pose + `roll` (default 10°) |
| `SHAKE` | any pose + `shake` (decays over 0.4 s), `shakeHold` |
| `SNAP_ZOOM` | near-static pose, `fov` → `snap` in 0.15 s |

Modifiers on any move: `shake`, `snap`, `handheld`, `roll`, `fovTo`, `ease`.

### Grades (`lib/grades.js`) — `"grade": name`, tweak with `"gradeOverride": {...}`
`day`, `morning` (pink-lilac), `dusk`, `sunset`, `night` (moon, stars, lit windows), `storm`, `snow`, `interior`
(warm, vignette), `sepia` and `sepia_interior` (flashback: desaturate, tint, grain, vignette). Each sets the sky
gradient, sun, hemisphere fill, fog colour and haze, cloud tint, window glow, cloud shadows and the final colour grade.

## Files
`scene.js` director · `index.html` page · `lib/core.js` (THREE, Kit merger, materials, RNG, noise) · `lib/engine.js`
(renderer, bloom, final pass, shadows) · `lib/sky.js` · `lib/terrain.js` · `lib/props.js` · `lib/buildings.js` ·
`lib/life.js` · `lib/cast.js` · `lib/giants.js` · `lib/vehicles.js` · `lib/camera.js` · `lib/captions.js` · `lib/grades.js`
· `lib/world/*.js` · `shots.json` ("The Eye") · `demos/showcase.json` · `../../tools/render.mjs` · `stills.mjs` · `bench.mjs` · `mix.mjs` · `timing.js`.
