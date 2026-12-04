# Style `roblox-cinematic`: Roblox-look 3D story shorts, the replica prompt

> **Source of truth: roblox-style-demo** (STYLE_NOTES.md and demo/scene.js, three reference videos: v1 hay town,
> v2 sky towers, v3 snail convoy). It replaces earlier notes: where this prompt and §2.8 disagree, **§2.8 wins**
> (lighting, sky, haze, ground, scenery, camera angles). Committed frames: `reference-images/*.jpg` (index in
> `reference-images/README.md`); the stills rubric is `critique.md`.

Two reference shorts, both 720×1280, 30 fps, 9:16, one continuous voice-over, no on-screen host:

| | Title | Length | Story |
|---|---|---|---|
| **A** | "The Rich Live Above the Clouds, Part 1" | 1:59.7 | Wealth = altitude. A poor boy at ground level is handed a golden mansion that fell from the sky; the last owner "was pushed". |
| **B** | "Want to make AI Roblox videos like this?" (giant immortal snail city) | 2:35.8 | A town on trucks flees an immortal snail for 100 years; the mayor's secret deal is the reason. |

Committed in `reference-images/`: 10 curated frames (the kit's `v1/v2/v3_full.jpg` and `_hook.jpg`, plus four key
frames from the A/B analysis below); see its README. Local only (not in git) in `reference-images/`: `contact-sheets/` (10 sheets, one frame every 2 s, timestamp in yellow, the burned-in caption
visible), `frames-A-rich-above-clouds/` and `frames-B-snail-city/` (full-size key frames every 4 s, named by second, e.g. `A_t032s.jpg`) and `transcripts/` (both word-for-word). **Look at the sheets together with this prompt**: the prompt says what
to build, the sheets are the ground truth for how it looks.

> What this analysis is and is not. Every 2nd second of both videos was looked at (60 + 78 frames), the captions
> give the spoken word at each frame, and the voice was transcribed. It was **not** looked at frame by frame (about
> 8,300 frames), so camera moves are read from adjacent samples, exact cut times are ±1 s, and music/sound effects
> were not analysed (only the voice). Items marked *(inferred)* are deductions, not things seen. Where a number is
> given it was measured from the sheets or the transcript.

---

## 1. What the style is, in one paragraph

Not literal Roblox footage: a **cinematic, high-fidelity "Roblox look"** built in a real 3D engine. Blocky avatars
(cube head, rectangular torso, box limbs, dot eyes) in a world of simple geometry, but lit and shaded like a modern
animated film: soft shadows, ambient occlusion, glossy plastic and glass, bloom on lights and gold, volumetric puffy
clouds, sky gradients that change with the mood, dust and sparkle particles, shallow depth of field on close-ups and
tilt-shift miniature on wide shots. The camera never sits still. Every 1.5-3 s there is a new shot, and each one is
a *dramatised illustration of the exact sentence being spoken*. A bold yellow-green word-by-word caption sits over
the picture the whole time. The voice (a calm, fast first-person narrator, no music-video energy) carries the story.

## 2. The style bible (what must be identical)

### 2.1 Frame and timing
- 1080×1920 (references are 720×1280), 30 fps, 9:16. Safe area: keep faces and action out of the bottom 18% and
  top 8%; the caption owns the area around **y = 64% (A) / 74% (B)** of the height. Pick **one** and keep it. Default: 70%.
- Length 2-2.6 min as references, but the system should also produce 45-90 s cuts. Pace stays constant: about
  **2.4-3 spoken words per second** (A: 332 words in 120 s = 2.8; B: 430 words in 156 s = 2.8), i.e. about 165-170 wpm,
  read with no pauses longer than ~0.4 s.
- **Cut rate: a new shot about every 1.5-3 s** (A: ≥ 55 distinct shots in 120 s, B: ≥ 70 in 156 s). A shot lasts
  at least 0.8 s and rarely over 4 s. The only longer holds are an extreme close-up on a reaction (≈ 3 s) and a
  slow push-in on an establishing wide (≈ 4 s).
- A cut always lands on a **sentence start or a clause boundary** of the voice; the new shot shows the new noun.
  Within a sentence, the camera is already moving when the shot begins (no static opening frames).

### 2.2 Characters (the Roblox avatar)
- Proportions: head ≈ 1/3 of body height (a cube with softly rounded edges, 4-6% bevel), torso a box, arms and
  legs boxes, mitten hands (no fingers), 7-8 head-heights tall including hat. Joints are hinge-like: arms swing
  from the shoulder box, no elbow bends, legs swing from the hip box. Walk = pendulum arms/legs, small bounce.
- Faces are **flat decals on the head cube** with huge expressive range: two round white eyes with black pupils
  (surprise = pupils tiny/rings; sadness = flat brows + small frown; joy = closed `^ ^` eyes + open smile; fear =
  white eyes + sweat drop + wobbly mouth; "dead inside" = flat line mouth), optional freckles, stubble dots, thick
  brows, moustache. Faces change expression per sentence.
- **Cloth is textured, not flat**: hoodie with drawstrings and a kangaroo pocket, patched/ripped denim, suit with
  lapels and a yellow tie, pink padded jacket. Poor characters: faded blue hoodie + patched jeans + dirt smudges.
  Rich: crisp navy suit, maroon blazer, pink jacket. Hair is a chunky sculpted block (swoosh/spikes/quiff) with
  a darker colour band; hats are separate meshes (top hat with gold band, beanie, black cap).
- Skin tones vary widely across crowds; crowd members differ by hair, shirt colour, trouser colour (palette below).
- Hero of A: brown hair, freckles, blue ragged hoodie, patched jeans, small sad face. Hero of B: orange/ginger
  spiky hair, teal hoodie with orange backpack, round-eyed. **Side characters repeat across a video** (consistency
  is the style): dad in navy suit, son in maroon, mom pink/blond; mayor = white moustache, black top hat,
  maroon coat, gold chain with red medallion.
- Crowds: 100s-1000s of instanced avatars standing in a dense ring or herd, tiny at distance, individual heads
  turn to look; they murmur and tremble when something happens.

### 2.3 World and set pieces
Everything is **kit-built from boxes, cylinders, spheres, wedges**, then dressed with detail meshes and textures.
- **Ground level (A)**: dark brown dirt pit, boulders (low-poly rounded rocks), garbage heaps, a wooden shack with
  corrugated metal roof, crates, an "X" of boards across the door, sign "No. 1", broken wooden ladder, street
  lights, a grey road with yellow dashes, a pale pavement. Muddy, desaturated.
- **Mid and high living (A)**: pastel towers (peach, pink, cream, blue) with blue glass window grids; the
  thin **needle towers** (white/pale blue, windows in neat blue grids, gold rings every few floors, a glass
  elevator tube with a gold frame up the face) topped with **floating square platforms** (white slab with
  ceiling light dots, palm trees, glass-sided pools, basketball hoops, loungers). Billionaire levels: above cloud
  layer, through dark-blue sky, to **outer space** (star field, huge grey moon sphere, golden domed palace on a planet).
- **The golden mansion (A)**: gold wall panels with white diamond windows, white columns, gold domes/spires with
  a green copper dome, glowing hallway, red carpet, white tile floor, gold chandelier rings, a wall-sized
  monitor.
- **Moving city (B)**: a highway across a patchwork-quilt countryside (hexagonal/square fields in greens,
  yellow, lavender, tan); snow mountains; the **whole town on trailers**, houses/clock tower/hospital with a
  red cross/school bus/pink diner/pool deck all driven by trucks; a yellow pole with a **camera/gimbal** monitoring
  the snail; police SUV; cars; a school-bus interior (desks, grey wall, windows); the mayor's red-and-gold office
  (curtains, green desk, framed sepia photograph, spiral wood ornament).
- **The giant snail (B, hero prop)**: ~20× avatar height; spiral shell (cream/amber with dark spiral lines, a
  small tree on top), blue-grey or black body with a **cracked-glass / hex-scale skin**, two long eye stalks with
  glossy black bulbs and a yellow highlight, one small mouth slot. It is always slow: gliding, never hurried.
  Its look changes with the time of day (silver-blue by day, black at night, glittery grey in snow, near-black
  at sunset), but silhouette is identical.
- Sets are **never empty**: every shot has foreground, midground, background and at least one small ambient
  motion (cloud drift, flag/curtain sway, particles, a tiny walker, a spinning pool ring).

### 2.4 Materials, lighting, atmosphere
- Materials: smooth plastic for avatars, painted wood, glossy glass with transparency and a faint blue tint,
  brushed gold (high metalness, bloom), matte dirt, white tile with soft reflections, rubber. Everything has a
  gentle normal/bump detail so close-ups never look flat (the hoodie fabric, hex scales on the snail, dirt noise).
- Lighting: a key sun with soft shadows, strong hemisphere fill (sky colour above, ground colour below), ambient
  occlusion in creases, point lights for lamps/chandeliers/headlights with bloom, rim light on faces in close-ups.
- **Sky is storytelling**: clear blue (rich/comfortable), lilac→pink→orange dusk (poor/danger/secret, used for most
  of the plot beats), deep navy with stars (space, night), grey-white overcast (snow). Always painted as a smooth
  gradient with **soft painted cumulus** in the sky itself (soft white, slightly pink-lit at dusk; no 3D cloud clumps
  in an open sky, they read as balloons). Light blue haze **far away only** to separate depth planes (§2.8).
- **Altitude grade (A)**: as the camera rises, colour goes sky-blue → deep blue → black with stars, within one
  continuous move (0:24-0:28).
- Post: bloom on gold/lights, subtle vignette, mild chromatic edge, slight filmic grain, ACES-style tonemap,
  depth of field in close-ups (blur background, sharp eyes), **tilt-shift/miniature** on aerial shots of the road
  and town (B 0:18, 0:50), speed blur on fast moves, dust puffs (soft pale clusters) and sparkle stars (✕-shaped
  glints on collectables like the golden key).
- **Flashback look (B 1:41-1:58)**: the sepia photo (paper grain, scratches, vignette) then a 3D scene with warm
  desaturation, soft bloom and floating pollen/sparkle, ending with a push through the snail body back into colour.

### 2.5 Camera language (the signature)
The camera is a character. Move classes seen, with their purpose:
1. **Worm's-eye up-tilt** at towers/sky/falling object: wonder, scale, power. (A 0:00, 0:02, 1:00, 1:08)
2. **High 3/4 crane / aerial** over a lot, a road, a crowd: map-like clarity, the road on a diagonal and the horizon in
   frame, never straight top-down (§2.8). (A 0:04, 0:30; B 0:00, 0:18, 0:50)
3. **Fast orbit or dolly past** a prop with a parallax foreground: the "reveal" of a landmark. (A 1:32 mansion)
4. **Over-the-shoulder / behind-the-back low follow**: the hero looking at something huge. (A 0:36)
5. **Extreme close-up on the face** with shallow DOF: the emotional beat of the sentence. (A 0:54, 1:52; B 1:00, 2:00)
6. **Push-in/pull-out (zoom) on a sign or screen**: the plot information. (A 1:36-1:50 screens)
7. **Tracking shot along a vehicle/road** with the target in frame (B 0:30-0:46).
8. **Whip/foreground wipe**: an object passes lens (a cloud, a hand, the bus side) hiding the cut.
9. **Slow-motion hero moments** on impact (falling mansion, the hand touching).
Rules: at least one of these on every shot, FOV 40-70° (wide for scale, 28° for close-ups), subtle handheld
shake on tense beats, speed ramps (fast in, ease-out). Never a locked-off frame, never the same move twice in a row.

### 2.6 Captions (the other signature)
- **One word at a time**, centred, appearing exactly as it is spoken (word timing from the voice), disappearing
  when the next appears. No lines, no karaoke.
- Font: heavy rounded display sans (Lilita One / Luckiest Guy / Baloo-like, very bold, slightly squashed), fill
  **acid yellow-green `#E8FF1E`-ish**, thick black outline (≈ 8% of cap height) plus a soft dark drop shadow.
- Size varies by word: **emphasis words (nouns, numbers, verbs of drama) 1.35-1.6×**, filler/function words
  0.7× ("literally", "basically", "happened" were small, "billionaires", "driving", "entire", "golden" were large).
- Pop-in 3-frame scale (80% → 108% → 100%); no fade. Lowercase as spoken; punctuation is dropped.
- Diegetic text is separate and in-world: signs ("No. 1", "FLOOR 200"), monitor UI ("SCANNING…",
  "NEW OWNER IDENTIFIED", the dark-red "THE PREVIOUS OWNER DID NOT FALL. WARNING" panel).

### 2.7 Voice and sound *(only the pace and transcript were measured; the voice itself was not listened to, and music/SFX were not analysed)*
- One narrator, first person, quick and matter-of-fact by the transcript's phrasing (about 2.8 words/s) ("My best friend lives on floor 200").
  The studio voice for this style is cloned from the reference narrator (narrator `roblox-narrator`: narrators/roblox-narrator/voice.md, voice file `voices/roblox-narrator.pt`). Emotion by emphasis, not shouting. Quoted speech (robot voice "New owner identified", the driver "The snail is
  coming!") is read in the same voice, only a little louder or flatter.
- Ambient/music/SFX are not analysed. Build in: soft low pad or light cinematic bed (-24 LUFS under voice),
  whooshes on hard camera moves, thump on impacts (mansion, snail footstep), sparkle on the key, door/click,
  rumble for earthquakes, wind in altitude shots. Final loudness about -14 LUFS (the studio's `qc.py` check).

---

### 2.8 Lighting, sky, haze, ground, scenery and camera angles (style kit: these win)
From roblox-style-demo's STYLE_NOTES.md and demo/scene.js, rebuilt against the three reference videos (v1 hay town,
v2 sky towers, v3 snail convoy). In the Hermes engine the "day" grade (`reel/lib/grades.js`) carries these values.

**What the first demo got wrong, and the fix** (each row is a check in `critique.md`):

| Area | Wrong | References | Fix (demo/scene.js) |
|---|---|---|---|
| Lighting | Dim and flat, grey cast | Bright midday sun, saturated colour, soft shadows | Exposure 1.0, sun `0xfff1d6` at 2.7, hemisphere `0xcfe8ff`/`0x4f9f45` at 0.85, environment 0.45, light bloom (0.18, threshold 1.6) |
| Sky | Flat colour; 3D cloud clumps that read as balloons | Deep blue at the top fading to pale haze at the horizon, soft painted cumulus | Painted 2048×1024 sky (gradient `#1a64d0` → `#3f97f0` → `#8ccbff` → `#d2ecff`, 60 soft clouds and wisps densest near the horizon); no 3D clouds |
| Haze | None, or so heavy it washes everything white | Light blue aerial haze far away only | Fog `0xcde8ff`, linear from 700 to 2600 |
| Ground | One green plane | Patchwork fields (greens, yellow, lilac) with darker hedgerow lines and crop rows | Fields a little smaller than the grid so the dark base (`0x2f8f3c`) shows as hedgerows; a stripe texture for rows; colours `0x3dbb45 0x58cc48 0x33ad42 0xc6dc45 0x9e8ae6 0x6fd245 0x48c455` |
| Elements | Few scattered trees, no horizon | Tree groves, mountain ranges on the horizon, a long straight road | Trees in groves of ~25; 28 pale lilac (`0xc3c8e6`) snow-capped mountains at both ends |
| Hero (snail) | Blobby head, smooth shell | Slug-shaped head with a mouth, long eye stalks, glossy skin, spiral shell with growth lines | Stretched head, mouth and lip, clearcoat skin, shell with growth lines and an inner seam |
| Angles | Mostly mid-height side views | High 3/4 aerials showing the horizon, low 3/4 hero profiles, worm's-eye shots of the giant, road-level shots next to the vehicles, a snap zoom on the reaction | The shot table below |

**Rules for new shots** (`reel check` warns on the first two):
- Every wide shot shows the horizon line with mountains and sky. Never frame only ground.
- Aerials are 3/4 views with the road on a diagonal, never straight top-down (a deliberate look down into a pit is
  marked `"topDown": true`).
- The giant is shot from low (camera height under 2 to 6 units), looking up, so it towers.
- Road-level cameras go on the road shoulder or in the gap between vehicles. A camera never sits inside a vehicle in
  another lane.
- Reaction shots use a short snap zoom (`SNAP_ZOOM`) to a face at eye height.

**The demo's shots** (convoy-local coordinates; one eased move per shot):

| Shot | Camera (from → to) | Look at | FOV |
|---|---|---|---|
| Aerial 3/4: convoy on a diagonal road, horizon and mountains in frame | (95, 62, 150) → (82, 55, 115) | (0, 0, −70) | 52 |
| Low 3/4 snail profile: head, shell spiral, stalks against the sky | (95, 5, snout−75) → (84, 6, snout−60) | (0, 34, snout+30) | 56 |
| Aerial looking back: convoy and snail | (−75, 45, −170) → (−66, 40, −140) | (0, 12, 110) | 50 |
| Road level: track alongside a house truck, wide | (−23, 3, 20) → (−20.5, 3.4, 8) | (−5, 9, −8) | 60 |
| Road level: low 3/4 school bus, from the shoulder in the gap between truck and bus | (10.3, 1.6, −4) → (10.1, 2, 2) | (4, 5.5, 28) | 60 |
| Worm's-eye 3/4: the snail's face towering | (34, 1.5, snout−60) → (27, 2, snout−44) | (0, 32, snout+10) | 64 |
| Snap zoom: the kid shocked (fov 40 → 28 in 0.15 s) | (−24, 8.4, 6) → (−22.5, 8.4, 5.6) | (−11.4, 8.4, 4) | 40 |

**Code lessons:**
- Never put a `//` comment in the middle of a line (inside an object literal or after a statement): it swallows the
  rest of the line and breaks the page (`tests/test_reel_pages.py` checks every reel page for it).
- Brightness comes from the sun and the sky colours, not from exposure. Raising exposure on top of fog washes
  everything white.

## 3. How these stories are written

### 3.1 Formula (identical in A and B)
1. **Hook, first sentence, 0-4 s**: states the *rule of the world* in one flat sentence, naming the town. "In this
   town, the richer you are, the higher your house is." / "In this town, we can never stop moving, because a
   giant immortal snail has been chasing us for over 100 years." No greeting, no title card.
2. **World tour, 4-30 s**: 6-9 rapid sentences of "levels" or "rules" that show the absurd world through
   comparisons and escalation (tiny wooden houses → towers → hundreds of floors → outer space; houses on trucks →
   school bus → hospital → pool).
3. **Narrator inserts themself at the bottom of the system, ~30 s**: "And me? Well, this is my house."
   Personal injustice, specific humiliating detail (kicked out by the guard because of clothes).
4. **Inciting incident at ~60 s**: "But everything changed one morning." / "But one day, my school bus suddenly broke
   down." A sudden physical event (earthquake, breakdown).
5. **Discovery + object ~85 s**: a small magic item or a strange fact (golden key, the snail ignoring me).
6. **Twist at ~105-115 s**: one line that recontextualises everything ("The previous owner did not fall. He was
   pushed." / "He hadn't aged a day… he'd made a deal").
7. **Close**: A ends on a cliffhanger (every mansion moves toward me; "Part 1"). B closes the loop and adds a
   dry joke ("Although our school bus driver still refuses to park.").
- Sentence length 5-14 words, present or simple past, concrete nouns, **numbers as hooks** (100 years, floor 200,
  10 floors, 20 rooms, 10 miles), repeated structural words ("But…", "Then…", "And suddenly…").
- Rule: **every sentence is one visual**. If a sentence cannot be drawn in one shot, split it.
- Part structure: end Part 1 on the twist line + an incoming-threat shot, so a Part 2 is a continuation.

### 3.2 Beat map by timestamp (identical rhythm in both)
`0-4 hook · 4-30 world · 30-60 me/injustice · 60-90 incident · 90-110 discovery · 110-end twist/close`
Number of distinct locations: A ≈ 9, B ≈ 8. A recurring "home base" location is returned to 3-4 times (A: the shack
at 0:32, 0:58, 1:02, 1:26; B: the highway/snail rear view at 0:00, 0:18, 0:50, 2:12).

---

## 4. Reference A: shot by shot (from the sheets; time = sampled second)

| t | Voice (nearest words) | Shot |
|---|---|---|
| 0:00 | "In this town…" | Worm's-eye up between pastel towers (peach/blue, window grid), puffy clouds, green ground. Slow tilt up |
| 0:02 | "the richer you are, the higher…" | Looking up thin needle towers (gold rings) crowned by floating white platforms with lights/palms; clouds below |
| 0:04 | "poor people live all the way down here" | **Top-down** dark dirt lot, crate shack, boulder, ladder, tiny figures; slow descent |
| 0:06 | "…tiny wooden houses" | Low-angle med of hoodie guy waving beside a shack, towers behind |
| 0:08 | "…small towers" | Ground to up-tilt along a tower, people on balconies, two kids walking on grass |
| 0:10 | "maybe 10 floors" | Grey ten-floor block, person at the bottom |
| 0:12-0:16 | "Then, you have the rich families" | Dad (navy suit/yellow tie) + son (maroon) + blond mom (pink) beside turquoise pool, white-and-yellow mansion; subtle push-in |
| 0:16 | "hundreds of floors above the ground" | Straight-down over the platform edge to the tiny green world far below (vertigo) |
| 0:18 | "giant pools, basketball courts" | Pool deck, bubbles in the glass wall, hoop |
| 0:20 | "private elevators" | Glass elevator tube with gold frame sliding up the tower face |
| 0:22 | "billionaires" | Looking up at a floating slab from under it, sky |
| 0:24-0:28 | "so high they reach outer space" | **Continuous rise**: tower top → deep blue sky → stars, huge moon, floating pool beside it, golden domed palace on a planet |
| 0:30 | "And me?" | **Top-down** of the poor lot (pit with shack) from the sky, then falls |
| 0:32 | "Well, this is my house" | **Hero first appears**: brown hair, sad face, hoodie, at shack "No. 1" with board X, dusk |
| 0:36 | "Every morning, I watch…" | Over-the-shoulder low, towers rising, ladder |
| 0:38 | "private elevators to school" | Tower close, elevator glass |
| 0:40 | "I have to climb a broken ladder" | Hero climbing an angled ladder against a dirt wall |
| 0:42 | "…reach the sidewalk" | Hero pulling over the ledge, grey pavement |
| 0:44 | "My best friend lives on floor 200" | Tower through clouds |
| 0:46-0:50 | "basketball court, giant pool, a pet dinosaur" | Friend shooting hoops; pool with yellow ring and pink ball; friend beside a green blocky dinosaur |
| 0:52 | "Last week he invited me over" | Looking into a glass elevator, a boy reflected in the glass |
| 0:54 | "…kicked me out" | **Extreme close-up of hero's face**, sad, freckles, drawstrings |
| 0:56 | "FLOOR 200" | Wide on a glass booth, guard, palms, cloud floor |
| 0:58-0:60 | "ground level people aren't allowed" | Hero sat against the shack, defeated |
| 1:00-1:02 | "But everything changed" | Sky/cloud up-tilt, then dusk shack |
| 1:04 | "…a massive earthquake" | **Interior of the shack**: hero in bed hugging pillow, shocked eyes |
| 1:06 | "The ground was shaking" | Shack exterior, clouds of dust puff out of the ground |
| 1:08 | "…boom!" | Up-tilt, a box falls through pink clouds |
| 1:10-1:12 | "A gigantic golden mansion fell straight…" | Slow-mo of the object falling; clouds part |
| 1:14 | "…right into the empty lot" | The golden mansion landed, dust ring, rocks, tiny figures |
| 1:16 | "Golden walls, diamond windows" | Extreme close of the gold wall/diamond window and white pillar |
| 1:18 | "…a swimming pool bigger than my entire neighborhood" | Low pan to the rooftop pool beside the lot |
| 1:20-1:22 | "Thousands of people gathered" | Mansion from above with a crescent crowd; **crowd of hundreds** |
| 1:24 | "…nobody dared to go inside" | Eye-level crowd faces, brown pavement, sunset |
| 1:26 | "Then, I noticed something strange" | Hero in front of the shack, door behind him |
| 1:28-1:30 | "A little golden key" | Key on a wooden box with a yellow halo ring, ✕ sparkles; the door behind |
| 1:32-1:34 | "I picked it up, and the doors opened" | Hero holding the key at the mansion; doors begin to open, columns |
| 1:36 | "A giant screen turned on" | Interior: gold walls, red carpet, white tile, big black monitor "SCANNING…" |
| 1:38 | "…a robotic voice said" | Hero walking in, key in hand |
| 1:40 | "New owner identified" | Hero from behind, his face on the monitor, caption "NEW OWNER IDENTIFIED" |
| 1:42 | "My face appeared on every screen" | Billboard with the hero's face above the city |
| 1:44 | "…the billionaires in space" | A top-hatted billionaire in space looks at the same screen |
| 1:46 | "Then the voice said something…" | Back inside, the key on the carpet |
| 1:48 | "…made everyone freeze" | Crowd closeups, mouths open |
| 1:50 | "Warning!" | Dark-red monitor "THE PREVIOUS OWNER DID NOT FALL. WARNING" |
| 1:52 | "…he was pushed" | **Extreme close-up**, hero terrified, sweat drop |
| 1:54-1:56 | "every mansion above the clouds started moving" | Needle towers with platforms in dusk, glowing under-lights, tilting |
| 1:58 | "…straight toward me" | Crowd + billboard "WARNING… HE WAS PUSHED." at the street. End |

## 5. Reference B: shot by shot

| t | Voice | Shot |
|---|---|---|
| 0:00 | "In this town, we can never stop moving" | **High aerial** over a patchwork field, convoy of houses/buses on trailers on the road; tilt-shift |
| 0:02-0:04 | "…a giant immortal snail" | Pull back: tiny convoy, snail at the far end of the road; the snail looks small and slow |
| 0:06 | "…chasing us for 100 years" | Snail front, low angle: stalks, glossy bulbs, cracked-glass skin |
| 0:08 | "It's slow" | Extreme close of the skin and shell spiral |
| 0:10 | "never stops, never sleeps" | **Night**: snail silhouette, moon, glowing stalk lights |
| 0:12 | "never needs a break" | **Snow**: snail through falling snow, mountains |
| 0:14 | "Nobody knows why…" | Two avatars standing on a trailer step beside a house; close |
| 0:16 | "…if it catches us we're dead" | Snail low-angle with a distant sky |
| 0:18-0:20 | "our entire city lives on wheels" | High aerial of the convoy, tilt-shift |
| 0:22 | "Our houses are giant trucks" | Side wall of a trailer house, green shutters, a kid at the door |
| 0:24 | "…a moving bus" | Yellow bus, clock tower and building behind |
| 0:26 | "…ambulance with 20 rooms" | Hospital trailer, red cross, long |
| 0:28-0:30 | "Even our swimming pool drives down the highway" | Pool on a flatbed with umbrellas and loungers, tracking move |
| 0:32-0:38 | "a guy dropped his phone…" | The man at the trailer door, tackled back inside; the shots alternate with the door |
| 0:40 | "…forbidden" | A road with a sign plate, the yellow monitoring pole ahead |
| 0:42 | "police unit" | Police SUV head-on |
| 0:44 | "…driving too slow" | Police pursuing a small purple car, mountains |
| 0:46 | "giant cameras" | Gimbal camera on a truck |
| 0:48 | "how close the snail is" | Snail from the front, road center |
| 0:50-0:52 | "about 10 miles behind us" | Very high aerial: a long road, the convoy, snail a dot in the distance |
| 0:54 | "my school bus suddenly broke down" | **Sunset orange**: bus smoking, town house in the dark |
| 0:56-0:58 | "Everyone started panicking" | School-bus interior corridor; kid shocked; the driver screaming |
| 1:00 | "The snail is coming!" | Driver extreme close-up (black cap, tiny moustache, sweat) |
| 1:02-1:04 | "…into another bus, but I was still grabbing my backpack" | Road with two buses; the hero in the empty bus |
| 1:06-1:08 | "When I finally got outside, everyone was gone" | Hero by the bus, then empty road, a car in distance |
| 1:10-1:12 | "the giant snail coming straight toward me" | Hero small in the lower frame, snail huge behind |
| 1:14-1:16 | "I hid behind a broken car" | Mountain, road; hero crouched behind a brown car |
| 1:18-1:22 | "…until it was right beside me" | The snail body filling the frame, the hero beside, belly skin close |
| 1:24-1:26 | "…straight past me" | The snail passes; the hero looking after it |
| 1:28 | "chasing someone else" | Hero facing the road at dusk |
| 1:30-1:32 | "I stole an abandoned motorcycle" | Hero on a bike, then beside the city; a mansion-like clock building on a trailer |
| 1:34 | "…went straight to the mayor" | Town hall |
| 1:36-1:38 | "The snail doesn't want us!" | **Mayor** in his office: top hat, gold chain, shocked; hero concern |
| 1:40-1:44 | "An old photograph on his desk" | Framed sepia photo: the mayor beside the snail |
| 1:46-1:48 | "…I demanded the truth" | Wide of the office (curtains, desk), hero leaning across |
| 1:50 | "He confessed" | Mayor sunk in chair, guilty |
| 1:52-1:58 | "A hundred years ago, he'd made a deal… live forever" | **Flashback**: warm-washed 3D, mayor with a paper, pollen/sparkle, the snail behind him, camera crossing into the snail |
| 2:00 | "And if it ever touched him, he would die" | Mayor close-up, sweat |
| 2:02-2:08 | "…an entire moving city to keep himself safe" | The tilt-shift convoy, town hall; mayor sad close |
| 2:10-2:14 | "I grabbed the microphone…" | Town-hall balcony, hero with microphone; the convoy stopping; crowd |
| 2:16-2:20 | "…the mayor tried to escape, nobody would drive him" | Mayor with police and crowd |
| 2:22 | "Slowly, the giant snail arrived" | Mayor under the snail, stalk overhead |
| 2:24-2:26 | "It touched his hand. The mayor turned into dust" | Hand extended; **dust-cloud puff leaving his top hat on the ground** |
| 2:28-2:34 | "…the next morning we finally started building real houses" | Pink sunrise, the snail in the distance, timber frames on grass, the yellow school bus still circling; end |

---

## 6. Build it as code (three.js, deterministic, headless)

Everything above is procedural, so the whole system can be written as code. It plugs into this studio: scripts
go through `storyboard.py`/`writer.py`, the voice comes from `voice.py`, word times from the same sentence timings
that drive `Captions.tsx`, the render from Remotion, and QC from `qc.py`. The 3D part is a new `scene3d` type that
renders a three.js scene frame-by-frame with `@remotion/three` (`<ThreeCanvas>` driven by `useCurrentFrame()`, so
every frame is deterministic). Use the installed skills while building: `threejs-fundamentals`,
`-geometry`, `-materials`, `-lighting`, `-shaders`, `-animation`, `-postprocessing`, `-performance`, and
`shot-director` for the camera plan; `webapp-testing` for headless screenshots; `watch` to review the output.

### 6.1 Modules
```
roblox3d/
  kit/avatar.ts        parametric blocky avatar (skin, hair, outfit, hat, face decal, expression), pose system
  kit/crowd.ts         instanced avatars (InstancedMesh), per-instance colour, idle/look-at/tremble
  kit/props.ts         tower, needle tower, floating platform, pool, elevator tube, shack, crates, rocks,
                       truck+trailer house, bus, hospital, clock tower, gold mansion, key, monitor, mayor's office
  kit/creature.ts      giant snail (spiral shell lathe, hex-scale normal map, eye stalks, spring tail)
  kit/sky.ts           gradient sky dome (day/dusk/night/space/snow), painted cumulus, stars (3D puffs only as set pieces)
  kit/fx.ts            dust puffs, sparkle (X glints), snow, pollen, speed lines, shake
  world/*.ts           the sets: ground-slum, rich-towers, space, highway-valley, school-bus, mayor-office, flashback
  camera/rig.ts        shot DSL → camera path (see 6.3), handheld noise, speed ramp, DOF target
  post/stack.ts        bloom, ACES tonemap, vignette, grain, tilt-shift, DOF, chroma edge (postprocessing)
  captions/word.tsx    one-word captions (2.6)
  director/plan.ts     script → beats → shots (6.4)
  render/render.ts     Remotion composition + ffmpeg mux with the voice
```
Performance rules: instanced meshes for crowds/windows/clouds, merged geometry for towers, baked window grid
texture (no per-window mesh), LOD for distant towers, 1 shadow-casting sun, bake what does not move.

### 6.2 Avatar spec
Parametric JSON per character: `{skin, hair:{shape,colour}, face:{eyes,brows,mouth,freckles,stubble}, top:{kind,colour,patches}, bottom:{...}, hat:{kind,...}, scale}`.
Expressions are texture-atlas decals swapped per frame (`neutral, sad, shock, scream, smile, closedHappy, fear, sweat`).
Skeleton = 6 rigid parts (head, torso, 2 arms, 2 legs) with named poses (idle, walk, run, climb, wave, shoot,
crouch, tackle, point, kneel, sit, fall) and a blend of two poses for transitions.

### 6.3 Shot DSL (one line per shot, produced by the director)
```
shot { id, start_word, end_word, set, subject, move, lens_fov, height, dof_focus, post:{tiltshift?,grade?}, fx:[...], sky, time_of_day }
move ∈ { worm_up, topdown_descend, crane_up, orbit, dolly_past, follow_low_ots, push_in, pull_out,
         track_vehicle, whip_wipe, handheld_close, slowmo_fall, rise_to_space }
```
Camera path = start pose + end pose + easing + shake; always a non-zero velocity.

### 6.4 From script to shots (what the director step does)
1. Split the script into sentences (the writer already does). Voice → word times.
2. For each sentence: pick **one** noun-phrase to show, choose a `set`, a `subject` and a `move` that was not
   used by the previous shot, and an expression for any avatar on screen. Sentences longer than 3 s get 2 shots.
3. Enforce the style limits: shot length 0.8-4 s, avg 2.0-2.4 s, location changes ≤ 1 per 8 s except in the
   world-tour block, home-base shot returns every 25-30 s, hook shot is a worm's-eye or high aerial.
4. Emit the shot list (JSON) → verified by a checker (cut lands on a word boundary, no repeated move, FOV range,
   caption position safe, no empty frame).

### 6.5 Render and QC
`npx remotion render` at 1080×1920/30, `--gl=angle` or swiftshader headless; then `qc.py`. Add checks: shot
length histogram, repeat-move count, caption/face overlap, loudness -14 LUFS. Test each set with `webapp-testing`
screenshots at 5 camera poses before a full render.

---

## 7. The master prompt (paste this into the writing/direction model)

```
You make vertical (9:16, 1080×1920, 30 fps) 3D story shorts in the exact style of the references (a high-fidelity,
film-lit "Roblox look": blocky avatars with flat expressive face decals, a world built from boxes/cylinders/spheres
and lit like an animated feature). Every output is (a) a first-person SCRIPT, (b) a SHOT LIST in the shot DSL,
(c) captions timing. Obey every rule below. Do not invent a different style.

WORLD RULES
- One premise stated as a flat rule of the world in sentence 1, naming "this town": e.g. "In this town, the richer you
  are, the higher your house is." / "In this town, we can never stop moving, because a giant immortal snail has been
  chasing us for over 100 years." No greeting, no title card, no "welcome".
- The narrator is a poor/ordinary teenager at the bottom of that system, first person, past tense after 0:30.
- Absurd rule + hard numbers (100 years, floor 200, 20 rooms, 10 miles) + visual escalation (a ladder of levels).

SCRIPT STRUCTURE (target 130-430 words, 2.8 words/second)
0-4s hook rule · 4-30s world tour in 6-9 short sentences escalating to an extreme · ~30s "And me? Well, this is my
house." with a specific humiliation · ~60s "But everything changed one morning." with a physical event (earthquake,
breakdown) · ~85s a small object or strange fact (key / the monster ignoring me) · 105-115s ONE twist line that
re-explains the world ("The previous owner did not fall. He was pushed." / the mayor made a deal) · end: either a
cliffhanger with a threat arriving ("every mansion above the clouds started moving, straight toward me", mark
"Part 1") or a closing joke that loops back to the opening.
Sentences 5-14 words, concrete nouns, simple verbs, "But…/Then…/And suddenly…". Every sentence must be drawable as
ONE shot. Quotes are short (≤ 6 words) and read flat.

LOOK (apply to every shot)
- Avatars: cube head, box body, mitten hands, no elbow bends; dot eyes with strong expression; textured clothes
  (hoodie with drawstrings, patched jeans, suit with yellow tie, pink padded jacket); ginger/brown/blond blocky hair;
  top hat + gold chain mayor; repeating characters keep the same outfit.
- Materials: glossy plastic, glass with blue tint, brushed gold with bloom, matte dirt, white tile; fabric/skin bump.
- Lighting: soft sun shadows, AO, hemisphere fill, point-light glow with bloom, rim light on faces.
- Sky is mood: blue = comfort/wealth; lilac-pink-orange dusk = plot, danger, secret, poverty; navy + stars = space/
  night; grey-white snow. Soft painted cumulus in the sky (no 3D cloud clumps in an open sky). Light haze far away
  only. Bright midday sun, saturated colour from the sun and sky, not from exposure. Patchwork fields with dark
  hedgerows and crop rows, tree groves, pale lilac mountains on every horizon. Dust-puff clusters and ✕-sparkles as FX.
- Post: bloom, vignette, light grain, tilt-shift on high aerials of towns/roads, depth of field on close-ups.
- Flashbacks: sepia photo (grain, scratches) → warm desaturated 3D with floating pollen.
- Giant things (towers, the snail) are shown from worm's-eye, never from eye level.

CAMERA (never static)
Use these moves, never the same one twice in a row: worm's-eye up-tilt, high 3/4 aerial (never straight top-down),
crane up, orbit/dolly past a
landmark, low over-the-shoulder follow, extreme close-up on a face (shallow DOF), push-in/pull-out on a screen or
sign, tracking along a vehicle, whip/foreground wipe, slow-motion on impacts, continuous rise to space.
FOV 40-70 (28 for close-ups). A new shot every 1.5-3 s (never <0.8, rarely >4). Cuts land on sentence starts or
clause breaks; the new shot shows the new noun. Return to a "home base" shot every 25-30 s. Open on a worm's-eye or
high aerial. Reaction close-up on every emotional line.

CAPTIONS
One word at a time at the spoken instant, centred at 70% height, heavy rounded display font, acid yellow-green fill,
thick black stroke + soft shadow, emphasis words ×1.5 (nouns, numbers, drama verbs), filler words ×0.7, pop-in 3
frames, no punctuation. In-world text only on signs and screens (e.g. "FLOOR 200", "SCANNING…", "NEW OWNER
IDENTIFIED", dark-red "THE PREVIOUS OWNER DID NOT FALL. WARNING").

VOICE/SOUND
Young male narrator, calm, quick (~170 wpm), flat; no pauses over 0.4 s. Low bed music, whooshes on hard moves,
impact hits, wind in altitude, sparkle on the key. Final -14 LUFS.

OUTPUT FORMAT
1) Title + one-line premise. 2) Script, one sentence per line with start second. 3) Shot list as JSON in the shot DSL
(id, start_word, end_word, set, subject, move, fov, sky, post, fx, expression). 4) A checklist table confirming each rule
(hook, numbers, escalation, "And me?", inciting event, twist, ending type, avg shot length, no repeated move,
home-base return, caption position). Fix any failed row before answering.
```

## 8. Acceptance checklist (a render is "one of one" only when all hold)
- [ ] First sentence is the world rule, no greeting; hook shot is a worm's-eye or high aerial.
- [ ] Avatar silhouettes, face decals, clothing textures match §2.2 and stay consistent across the video.
- [ ] Lighting, sky, haze, ground and scenery as §2.8: bright sun, painted sky with no 3D cloud clumps, far haze only,
      patchwork fields with hedgerows, groves, mountains on every horizon.
- [ ] Angles as §2.8: wide shots show the horizon; aerials are 3/4, never straight top-down; the giant from low;
      road-level cameras on the shoulder or between vehicles; snap zoom on reactions.
- [ ] Average shot length 2.0-2.4 s; none <0.8 s; none static; no move repeated back-to-back.
- [ ] Cuts land on sentence/clause starts; every sentence has its own visual.
- [ ] Sky/time-of-day follows the mood map; the ascent to space is one continuous shot (if the story uses it).
- [ ] Words: one at a time, yellow-green, thick black stroke, emphasis scaling, position fixed.
- [ ] 4+ locations, a recurring home base, one flashback or sepia insert, crowd scene ≥ 300 avatars if used.
- [ ] Twist line around 85-95% of the runtime, last shot sets up Part 2 or closes the loop with a joke.
- [ ] Loudness -14 LUFS ±1, no clipping, no dead air (`qc.py`).

## 9. What to check next
1. Look at the sheets and key frames next to §4/§5, and correct any shot I got wrong (I could only see every 2nd second).
2. Decide the engine: `@remotion/three` inside this studio (recommended; reuses captions, voice, QC), or a
   standalone three.js + Playwright frame-capture renderer.
3. Give me the real music/SFX reference if you want that matched too; only the voice was analysed.
