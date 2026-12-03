# roblox-cinematic: plan, done and left

Read this file, `reel/README.md` (engine + full asset catalogue) and the user's `STYLE_PROMPT.md` first. Do not spawn
Claude subagents (the user's preference).

## Decided by the user
1. **Reusable asset library**, not new scene code per video. The writer picks a world, cast, giant thing,
   props and camera moves from the library and fills `shots.json`.
2. **Preview before the full render**: a fast 540×960 preview goes to Telegram for approval; the full
   1080×1920 render runs only on the user's word.
3. **Add it to Hermes' creation flow**: the `roblox-cinematic` profile routes a video to this engine
   instead of Remotion (idea → script → cloned voice + Whisper word times → shots → preview → approve →
   full render → mix → qc → queue, as the other studio videos).
4. **Quality: the world was too flat and bare.** Fixed before integrating (below).

## Done (library build)
- **Asset library** in `reel/lib/` (ES modules, factories with options, shared materials, static parts merged by
  material per chunk, repeats instanced). `shots.json` picks everything by name; `scene.js` holds no story code.
  - Worlds: `stiltTown`, `highway` (convoy), `skyTowers` (dump → towers → cloud sea → penthouses), `plaza`,
    `interior` (`bus`, `office`, `bedroom`); shared `landscape` (rolling patchwork terrain, roads, farms, villages,
    forests, mountains, three cloud layers, traffic, birds, windmills).
  - Giants: `eye` (lids, wink/open/closed, gaze, storm ring, light shafts), `snail` (cracked skin, spiral shell,
    stalks, crawl), `fallingMansion` (fall + dust ring).
  - Cast: 10 presets (heroKid, poorKid, mayor, richMan, guard, police, townsman, grandma, farmer, starKid),
    8 outfits, 7 hair styles, 6 hats, accessories; 10 faces; 13 poses; head tilts; dog with top hat; instanced crowds.
  - Vehicles: houseTruck, schoolBus, hospitalTrailer, poolTrailer, policeCar, car, pickup.
  - 10 buildings, ~40 props, street clutter, canvas detail textures.
  - Camera moves: PUSH_IN, PULL_BACK, CRANE_UP_TILT, AERIAL_DRIFT, ORBIT, TRACK_FOLLOW, TOP_DOWN_DESCEND,
    DUTCH_HOLD, SHAKE, SNAP_ZOOM (+ shake/snap/handheld/roll modifiers).
  - Grades: day, morning, dusk, sunset, night, storm, snow, interior, sepia, sepia_interior.
  - `demos/showcase.json`: 20 shots using every world, giant, vehicle, preset, face and grade.
- **Quality pass**: foreground clutter / midground buildings / background hills, mountains and clouds in every
  outdoor shot; rolling terrain; layered sky with cirrus, sun disc, cloud shadows; exp² haze per world × grade × shot;
  birds, smoke, flags, traffic, dust; auto DOF on close-ups; final grade pass.
- **Speed**: one HDR render + quarter-res bloom + one final pass (no EffectComposer), antialias off, PCF 2048
  shadows fitted per shot, merged/instanced geometry. `tools/render.mjs --preview` (540×960, own cache), `--shots`,
  cache key covers all of `lib/`. `tools/bench.mjs` for ms/frame. Numbers ("The Eye", same 12 frames, 4-core no-GPU):

  | "The Eye", ms/frame (render + JPEG, frames 10,60,…,870 jumping across shots) | before | after |
  |---|---|---|
  | full 1080×1920 | 1329 | 1547 |
  | preview 540×960 | 424 (old engine, resized) | 702 |
  | preview, consecutive frames (as render.mjs runs) | – | ~400–530 |

  The scene now carries ~320k–700k triangles and up to ~450 draw calls per frame (old: a flat ground, few props),
  so it is still slower per frame than the bare old scene; the speed work (merging, instancing, culling cells,
  Lambert on rough surfaces, quarter-res bloom, fewer cloud/bevel triangles, smaller preview shadow map, overdraw
  order) took the rich scene from 2002 → 1547 ms (full) and 877 → 702 ms (preview). SwiftShader cost is dominated by
  triangles and draw calls, not shading.
- **"The Eye" rebuilt** on the library (same script, words and beats, 18 shots).

## Left
- Integrate into Hermes' creation flow (decision 3): profile routing, shots.json writing from the script, preview to
  Telegram, approval, full render, mix, qc, queue. Not started (no studio Python touched in this build).
- `mix.sh` event times are still hand-written for "The Eye"; derive them from shots.json (cuts, `sfx` per shot).
- Look gaps versus the reference sheets: lighting is still flatter (no GI/AO; consider a cheap SSAO or baked
  vertex AO in `Kit`), foliage and terrain read as low-poly, crowds are rigid, faces are decals only (no mouth
  animation / lip-sync), the snail shell and mansion are simple. Interior rooms are small sets, best for close shots.
- The skyTowers cloud sea fills wide frames with white; frame towers against the sky.
- Speed: the 22 street walkers are separate avatars (~18 draw calls each; street shots reach ~450 calls): make them
  an instanced walking crowd. Merge each avatar's static parts. Consider LOD for far trees/houses.
- Full-size render of "The Eye" only on the user's word.
