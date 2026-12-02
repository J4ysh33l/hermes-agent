# roblox-cinematic: next build (decisions and plan)

Start a fresh session for this; read this file, `reel/README.md`, `reel/scene.js` and the user's
`STYLE_PROMPT.md` (the brief) first. Do not spawn Claude subagents (the user's preference).

## Decided by the user
1. **Reusable asset library**, not new scene code per video. The writer picks a world, cast, giant thing,
   props and camera moves from the library and fills `shots.json`.
2. **Preview before the full render**: a fast 540×960 preview goes to Telegram for approval; the full
   1080×1920 render runs only on the user's word.
3. **Add it to Hermes' creation flow**: the `roblox-cinematic` profile routes a video to this engine
   instead of Remotion (idea → script → cloned voice + Whisper word times → shots → preview → approve →
   full render → mix → qc → queue, as the other studio videos).
4. **Quality: the world is too flat and bare.** Fix before integrating (below).

## Quality pass (match the reference sheets: depth in every shot)
- Terrain: rolling displaced hills carrying the patchwork fields (mint / pale yellow / lavender), mid hills,
  snowy low-poly mountains, haze between layers.
- Three layers per shot: foreground props (fences, mailboxes, bins, crates, bushes, flower beds, lamps),
  midground buildings of varied height/type (shops with signs, clock tower, towers), background skyline/mountains.
- Materials: canvas textures for planks, shingles, window frames with lit interiors, curbs, road markings, grass edges.
- Sky: layered soft clouds of several sizes, sun disc, cloud shadows, light shafts in dramatic shots.
- Life (all a pure function of t): birds, chimney smoke, flags, moving cars, dust motes.
- Finish: depth-of-field on close-ups, a grade pass (+saturation, +contrast, vignette in dark/interior shots).
- Characters: more hair styles, outfits, accessories (backpack, hats, phone); crowds as InstancedMesh.

## Speed (apply to every project from now on)
- Merge all static geometry by material (houses, canopies, props, clouds) and instance repeats; share materials.
- Bloom at quarter resolution (call `bloom.setSize` after `composer.addPass`, which resets it to full size).
- `antialias: false` on the renderer (EffectComposer render targets do not use it anyway), PCF shadows,
  shadow camera fitted to each shot.
- `render.cjs --preview`: half size (540×960) for review; full size once, at the end. Separate cache keys.
- Measure before/after with `bench.cjs` (ms per frame on fixed frames). Baseline on this 4-core, no-GPU
  container: ~1.0–1.3 s per frame at 1080×1920 for "The Eye" (919 frames ≈ 16 min, 3 workers).

## Asset library (first set)
- Worlds: stilt town with roofed streets ("The Eye"), highway + patchwork fields (snail convoy), sky towers
  above clouds (rich/poor), plaza, interiors (bus, mayor's office, bedroom).
- Giants: eye in the clouds, snail, falling mansion; each with a scale reference.
- Cast: hero kid (teal hoodie, orange hair), mayor (burgundy suit, gold chain, top hat), rich man, guard,
  crowd; faces: neutral, smile, smug, worried, shocked, sad, eyes_closed, angry.
- Vehicles: house trucks, school bus, hospital trailer, pool trailer, police car.
- Camera moves: PUSH_IN, PULL_BACK, CRANE_UP_TILT, AERIAL_DRIFT, ORBIT, TRACK_FOLLOW, TOP_DOWN_DESCEND,
  DUTCH_HOLD, SHAKE, SNAP_ZOOM. Grades: day, dusk, sunset, night, sepia flashback.
