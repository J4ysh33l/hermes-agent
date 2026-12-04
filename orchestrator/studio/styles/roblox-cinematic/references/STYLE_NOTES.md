# Roblox-cinematic style: notes for the reel engine

These notes come from the reference videos in `references/` (v1 hay town, v2 sky towers, v3 snail convoy) and from rebuilding `demo/scene.js` to match them. Render the demo with `npm i && node render.mjs` (`--stills` gives one still per shot).

## What the first demo got wrong
| Area | First demo | References | Fix in `demo/scene.js` |
|---|---|---|---|
| Lighting | Dim and flat, grey cast | Bright midday sun, saturated colour, soft shadows | Exposure 1.0, sun `0xfff1d6` at 2.7, hemisphere `0xcfe8ff`/`0x4f9f45` at 0.85, environment 0.45, light bloom (0.18) |
| Sky | Flat colour, 3D cloud clumps that read as balloons | Deep blue at the top fading to pale haze at the horizon, soft painted cumulus | Painted 2048×1024 canvas sky on a BackSide sphere (r 2500); no 3D clouds |
| Haze | None or too heavy (washed white) | Light blue aerial haze far away only | Fog `0xcde8ff`, from 700 to 2600 |
| Ground | One green plane | Patchwork fields (greens, yellow, lilac) with darker hedgerow lines and crop rows | Tiles 2.2 smaller than the grid so the dark base shows as hedgerows; stripe texture for rows |
| Elements | Few scattered trees, no horizon | Tree groves, mountain ranges on the horizon, long straight road | 1500 trees in groves of 25; 28 pale lilac mountains at both ends |
| Hero (snail) | Blobby head, smooth shell | Slug-shaped head with a mouth, long eye stalks, glossy skin, spiral shell with growth lines | Stretched head, mouth and lip, clearcoat skin, shell with growth lines and inner seam |
| Angles | Mostly mid-height side views | High 3/4 aerials showing the horizon, low 3/4 hero profiles, worm's-eye shots of the giant, road-level shots next to the vehicles, snap zoom on the reaction | See the `SHOTS` table in `scene.js` |

## Rules for new shots
- Every wide shot shows the horizon line with mountains and sky. Never frame only ground.
- The giant is shot from low (camera height under 2 to 6 units), looking up, so it towers.
- Road-level cameras go on the road shoulder or in the gap between vehicles. Check that a camera never sits inside a vehicle in another lane.
- Aerials are 3/4 views with the road on a diagonal, never straight top-down.
- Reaction shots use a short snap zoom (`snap`) to a face at eye height.

## Code lessons
- Never put a `//` comment in the middle of a line inside an object literal: it swallows the rest of the entry and breaks the page.
- Brightness comes from the sun and the sky colours, not from exposure. Raising exposure plus fog washes everything white.
