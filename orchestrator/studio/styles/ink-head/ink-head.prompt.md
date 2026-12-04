<!-- Hermes notes (read first):
- Source of truth: stickfigure-explainer-kit (STYLE_PROMPT.md below, merged as-is apart from the reference paths;
  demo/scene.js is kept unchanged in references/kit-demo/). It replaces every earlier copy and note.
- Profile: profiles/ink-head.yaml. Voice: the narrator voice extracted from the Roblox reference video,
  voices/roblox-narrator.pt, read by narrators/ink-narrator (how this voice must sound) until an ink-head clip is cloned.
- Engine: pure three.js in reel/ (no Remotion). The Remotion notes in section 7 describe the kit's recipe; here the
  same rules apply in reel/scene.js: everything is a function of the frame number, seeded randomness, words from
  audio/words.json ([{w, t}], aligned to the script's own spelling and punctuation for captions). Toon ramps and
  welded inverted-hull outlines come from the shared look module (reel/look/toon.js), post from reel/look/post.js.
- Render: python -m orchestrator.studio reel demo ink-head (540x960 preview for approval), then --full (1080x1920)
  only on the user's word.
- References: reference-images/ (the frames the stills critic sees; index in reference-images/README.md),
  references/scripts/ (the v2/v3 stories with VTT timings), references/kit-demo/ (the kit's demo code).
- Stills rubric: critique.md (the kit's "Lessons" are its build checks).
-->

# STYLE PROMPT — "Ink-Head Explainer" shorts (try2)

You are making a 9:16 vertical explainer short (60–65 s, 30 fps). The picture is
**rendered entirely in 3D code** (three.js, ideally inside Remotion through `@remotion/three`). The
voice-over is supplied as a WAV file with word timestamps. Recreate the style below exactly. It is
taken frame by frame from two reference shorts by one channel:

| ref | title | look | voice |
|---|---|---|---|
| v2 | Why Perfect Railroads Don't Work | Look A | human, male, ~199 Hz, brisk storyteller |
| v3 | The Job Nobody Wants in Japan | Look B (cel-shaded toon) | TTS, ~200 Hz, on for 80 % of the runtime |

Full scripts are in `references/scripts/`. Reference frames are in `reference-images/` (picked from the kit's `references/v*/`).

---

## 1. Script formula (the most important part)

Every video is a **single-mystery micro-story** with a science, history or law payoff. Its structure is fixed:

1. **Cold-open action hook (0–4 s).** The first sentence shows a character doing something that
   looks absurd. There is no intro, title or "did you know".
   - v2: *"He sawed gaps into a railroad every 39 feet."*
   - v3: *"It's impossible to get fired in Japan, but companies found something way worse."*
2. **"You see," stakes setup (4–15 s).** One line of world context, with stakes and a rival or
   authority: *"You see, two companies are racing…"*
3. **Ridicule beat.** An authority mocks the protagonist: *"his face goes purple, you're wrecking my railroad"*. Give it one quoted, insulting line of dialogue.
4. **The world proves him wrong, twice (15–45 s).** First a false alarm or a small sign that
   gets more ridicule (a small failure that seems to prove the critics right). The
   protagonist is exiled or isolated. Time skips are signposted: *"Weeks later," "Then summer comes,"
   "Then one Monday," "Then one night,"*.
5. **Catastrophe or reveal (45–55 s).** A one-line disaster, told flat: *"the perfect railroad kicks sideways like a snake right as a train rolls onto it."*
6. **Mechanism explained (55–63 s).** In 2–4 short sentences: the law or mechanism that
   makes it work. This is the only "teaching" part, and it comes last.
7. **Button line.** The final sentence restates the scale or irony, then the video ends. There is no
   CTA, no "follow for more" and no outro card. Example: *"…because nobody can do nothing forever."*

Writing rules:
- Use past tense in 3rd person (v2) or present tense in 2nd person, "imagine your boss…" (v3).
- **Never name** the inventor, engineer or company. Use "he", "his boss", "the other company".
- Sentences are short and concrete, with concrete numbers ("every 39 feet",
  "three years", "until six"). The tone is dry and wry, with no exclamation marks.
- One video has one mechanism. Hold the actual explanation until the last ~10 s.
- Length: 150–175 words for about 62 s (2.5–2.8 words/s).

## 2. Characters — "ink-head" figures

Every character is built from the same kit. The look is Cyanide-&-Happiness-like, but it is a 3D object:

- **Head:** a large sphere, about 40 % of total height. In v2 it is white, and in v3 it is skin-tone or white. Keep it near-white in any light (a lighter toon ramp on the head only).
  Drawn on it, as a texture or decal, is a face that changes with each emotion. The eyes are two black dots or ovals, the
  brows are thick dashes, and the mouth is one line. A grin shows white teeth on black, and shock is a black O. Sweat drops,
  squint lines and an anger-purple face appear when needed. Hair is a flat black/brown cap mesh. Hats are built from simple shapes (striped
  engineer cap, bowler, top hat).
- **Body:** a **bean** (wider at the bottom) that is as wide as the head or a bit narrower. It always wears a **costume
  painted on in ink**: vest with buttons and a bandana, overalls with straps and a bib pocket, suit with lapels, tie and
  watch chain, office shirt with tie and ID badge. A plain coloured capsule looks unfinished. In v3 the head and body
  merge into one tall pill.
- **Limbs:** **thin black lines** (radius ≈ 1.5 % of height) that **bend** at elbows and knees, ending in **small round
  black hands** and small rounded shoes. Arms always read **outside** the body silhouette (they hang slightly away from the
  body, or gesture: hand on head, hand on hip, pointing, holding a cane). A hand or arm must never pass through the body.
- **Outline:** a thick black ink line (inverted-hull outline, ~2–3 % of head size) on
  **every** character mesh. This is non-negotiable in both looks.
- **Shading:** on characters, use toon shading (2–3 band `MeshToonMaterial` with a gradient map). The highlights are soft and
  the shadow side is barely darker. Characters must stay readable as flat cartoons even in a PBR set.
- **Acting:** pose-to-pose with snappy 4–8 frame eases. Squash on landings and a whole-body lean on
  emotion. There is a constant subtle idle bob (±1–2 % of height, about 1 Hz). Faces swap on the word that
  triggers the emotion.
- Crowds (workers, passengers, office staff) are the same figure kit, instanced, with slight random variation in colour, scale and phase.

## 3. World / set looks

### Look A — painterly diorama (v2: use as default)
- The sets are detailed 3D, with **PBR materials and soft painted textures on every surface**: red sandstone canyon
  strata, ballast made of hundreds of individual painted pebbles, wooden sleepers with grain, steel rails with plates
  and bolts, a brick station with a glass roof and clock, a pier with lamp posts. Nothing is a flat untextured colour.
- Proportions are toy-like and slightly exaggerated, with chunky bevelled props. There is no photoreal geometry noise.
- **Light is bright, saturated and motivated:** warm key and cool fill (orange rock against blue sky). Use
  golden-hour sunsets, purple-blue nights, firelight flicker, and god-rays through windows. Even interiors stay bright
  enough to read every texture.
- Post-processing: subtle bloom on lamps, fire and glints. Use **shallow depth of field** on close-ups (bokeh background), a
  mild vignette, and ACES tone mapping. Explosions and dust use soft volumetric sprites.
- For a **cutaway or diagram shot** of the mechanism, use a stylised cross-section: earth strata in saturated pink, purple and teal layers,
  with a glowing crack of light, or a macro of rail joints. It is still 3D and lit.

### Look B — cel-shaded toon (v3)
- **Everything** (sets as well as characters) is toon-shaded with ink outlines. Colours are flat and
  limited, with hand-drawn-looking texture lines (brick seams, tile grout) as dark strokes.
- The palette is cool office blues and greys, sickly green brick for the "punishment room", and one accent
  colour per scene (yellow light shaft, red clock rim).
- Light is a flat ambient plus a single hard key that gives graphic cast shadows. A light shaft is a flat
  translucent yellow quad, not volumetric.
- There is no DOF or bloom. Keep the image crisp.

## 4. Camera & editing grammar

- **Shots run 3–4.5 s on average** (v2: 14 segments, v3: 20 segments over about 65 s). The voice drives
  every change, and new shots start on sentence or clause boundaries.
- **The camera never stops.** Each shot has one slow, continuous move: push-in, lateral truck, orbit of
  10–25°, crane up or down, or a slow tilt. Ease in and out, at 2–6 % of the frame per second.
- Most transitions are **soft or motivated, not hard cuts**:
  - a 6–9 frame **crossfade or dissolve** between scenes (the most common);
  - a **whip-pan** with a 4–6 frame directional motion-blur smear for time or place jumps ("Weeks later,");
  - a match-move, where the camera moves through or past a foreground object into the next set;
  - a hard cut is used only on a shock beat (catastrophe line), sometimes with a 2–3 frame white flash.
- **Shot vocabulary** in order of use:
  - medium two-shot of a character reacting;
  - low-angle hero shot of the mechanism or object;
  - macro insert of the key detail (finger-wide rail gap, ticking clock);
  - top-down or birds-eye of crowds and layouts;
  - wide establishing shot with a slow crane;
  - cross-section or diagram cutaway for the explanation.
- **Panic and comedy accents:** camera shake (2–4 px, 8–12 Hz) for panic, radial speed lines
  overlay for running, and a quick 1.1× zoom-punch on a punchline face.
- Composition is 9:16, with the subject's head in the upper-middle third. **Keep 62–75 % of the height clear** for
  captions, so nothing important sits behind the caption band.

## 5. Captions (burned in, rendered in code)

- The font is a **heavy geometric sans** (Montserrat ExtraBold/Black or Poppins Bold), in **sentence case**
  with the original punctuation kept ("boss's", "run.", "again?").
- The fill is **white `#FFFFFF`**, with a **black stroke** of about 8 % of the font size and a soft drop shadow (0, 3 px, blur 6, 60 %
  black). There is no box or highlight colour.
- Size: cap height is about 3.3 % of the frame height (about 56 px at 1080×1920).
- Position: **horizontally centred, baseline at about 70 % of the frame height**, fixed.
- Chunking is **1–3 words per card**, following the speech (most cards are 1–2 words; "his boss", "the rails").
  Each card appears on its first word's start time and holds until the next card. There is no pop or scale animation,
  so it is an instant swap.
- The captions keep running over every shot, with no gaps longer than a pause in the speech.

## 6. Sound

- The voice-over is the spine. Keep it dry and close, mixed loud (−14 LUFS integrated for the whole mix).
- Music: none, or a very quiet bed. v2 and v3 are almost music-free and rely on SFX.
- SFX are **on-picture, sparse and cartoony**: about 20–27 hits per minute. They are soft
  "ding" or "pop" on reveals and numbers, "click" on mechanical details, a whoosh on whip-pans, a rumble
  and crash on the catastrophe, and a clock tick in office scenes. Place each one on the frame of the visual event.

## 7. Production recipe (Remotion + three.js)

- Build one `<ThreeCanvas>` per scene inside `<Series>` / `<Sequence>`. Crossfades are an
  `opacity` interpolate across overlapping `<Sequence>`s. Whip-pans are a camera yaw over 5 frames plus
  a directional blur pass.
- **All motion comes from `useCurrentFrame()`.** Use no `useFrame` clocks and no `Math.random()`; use seeded RNG only.
- Outline: an inverted hull (back-face mesh, scaled 1.03, black `MeshBasicMaterial`) per character
  part, or drei `<Outlines>`. In Look B, add it to set meshes as well.
- Toon material: `MeshToonMaterial` with a 3-step `gradientMap` (`NearestFilter`).
- Faces: `CanvasTexture` decals on the head sphere, with one canvas per expression and swaps by frame.
- Look A post: `EffectComposer` → `Bloom(threshold ≈ 1.2)` → `DepthOfField` (close-ups only) →
  `Vignette`. Use ACES and sRGB output.
- Captions: a plain React `<AbsoluteFill>` over the canvas, driven by `words.json`
  (`[{w, t}]`), with `-webkit-text-stroke` or a text-shadow stack for the outline.
- Render: `npx remotion render --gl=angle` (or `--gl=swangle` on a GPU-less Linux box).

### Lessons from the demo build (`demo/scene.js`): apply them from the start
- Give each outline material its own `customProgramCacheKey`. Outline materials that differ only in thickness otherwise share one shader, and the outlines vanish.
- Keep head and lamp emissives **below the bloom threshold** (bloom threshold 1.2, and a headlamp glass of about 0.95 instead of 3). Never put a practical light within ~2 m of a face, or the face blows out white.
- Add a soft camera-side fill light (a DirectionalLight following the camera, ~1.1) so the characters stay readable in dark sets. Toon heads also get an emissive of about `0x484848` and a lighter gradient ramp so they stay white.
- Frame close-ups at fov 40–48 from about 3.5 m. Narrower framing turns the head into a wall.
- **Rig (the first demo failed here):** shoulders sit outside the body radius and arms rest spread ≥ 0.2 rad, so hands never sink into the torso and show as black blobs. Use two-segment limbs with a ball at the elbow/knee. Anything held (tool, cage) must stay clear of the body in every pose; a prop that is not in a hand must rest on something, never float.
- **Outlines must not chip:** build the hull from a copy with welded vertices and smooth normals (`mergeVertices` + `computeVertexNormals`). Split normals at hard edges (hat brims, boxes) tear the hull open.
- **No faceted low-poly:** `flatShading` and per-vertex noise on rock/pebbles read as broken geometry. Use smooth geometry and paint the detail into textures (canvas-generated is fine).
- **Costumes and props are painted textures**, not extra meshes: a lathe body with even height spacing keeps UVs undistorted; rotate it so the front is u = 0.5.
- **Small animals:** slim, upright proportions with a thin outline (~0.004); a round body with a big head reads as a rubber duck.
- Make transitions 2D composites. A crossfade renders the outgoing shot, then the incoming one at alpha. A whip-pan adds camera yaw plus about 10 shifted copies of the frame.

## 8. One-shot checklist

- [ ] Line 1 is a strange action and line 2 starts "You see,".
- [ ] There is a mockery beat with a quoted insult, and a time-skip phrase before each escalation.
- [ ] The mechanism is explained only in the last ~10 s, and the video ends on the button line with no CTA.
- [ ] Every character is a sphere head, a bean body with an ink-drawn costume, bending black limbs with small round hands outside the body, a drawn face and a thick outline.
- [ ] No hand, prop or limb passes through a body; nothing floats; no outline gaps; no faceted rocks.
- [ ] Every shot has a slow move and none is static; transitions are mostly dissolves and whip-pans.
- [ ] Captions are white with a black stroke, 1–3 words, centred at 70 %, in sentence case with punctuation.
- [ ] SFX hit on visual events. The video is 60–65 s at 30 fps and 1080×1920.
