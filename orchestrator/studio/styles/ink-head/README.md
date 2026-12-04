# Style: ink-head

"Ink-head" explainer shorts: stick figures with big outlined sphere heads and drawn faces, bean bodies with ink-painted
costumes and thin bending black limbs with small round hands, in painterly 3D sets (Look A) or flat cel-shaded sets (Look B). Each video is one micro-story: an absurd
cold-open action, "You see," stakes, a quoted insult, the world proving him wrong twice, a flat catastrophe line, the
mechanism in the last ~10 s, a button line. White 1-3 word captions at 70 % height, SFX on picture, no music.

- `ink-head.prompt.md`: the style bible (script formula, characters, sets, camera and transitions, captions, sound,
  build lessons, checklist). Give it to the writing/direction model first.
- Source of truth: stickfigure-explainer-kit (it replaces every earlier copy and note).
- `critique.md`: the stills rubric for the critic (run 2), with the kit's build lessons as checks.
- `reference-images/`: 10 reference frames from the kit (index and the critic's three in its README).
- `references/scripts/`: the two reference stories (v2, v3) with VTT timings.
- `references/kit-demo/`: the kit's 15 s demo code, unchanged (Windows voice, local http server); `reel/scene.js`
  follows its rig, outlines, painted costumes and textures.
- `reel/`: the Hermes build of that demo, deterministic three.js rendered headless over file://.

Profile: `profiles/ink-head.yaml`. Voice: the narrator voice extracted from the Roblox reference video
(`voices/roblox-narrator.pt`), read by its own narrator profile `narrators/ink-narrator/` (brisk, deadpan) until an
ink-head reference clip is cloned.

## Make the demo
```
python -m orchestrator.studio reel demo ink-head          # voice → words → 540x960 preview → mix (reel/preview.mp4)
python -m orchestrator.studio reel demo ink-head --full   # full 1080x1920 (reel/final.mp4), only on the user's word
```
`audio/vo.wav` is the voice (not committed); `audio/words.json` holds `[{w, t}]` with the script's spelling and
punctuation (captions show it as written). `scene.js` cuts on word indices, so the demo script must stay 40 words.
