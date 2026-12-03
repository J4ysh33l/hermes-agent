# Style: ink-head

"Ink-head" explainer shorts: stick figures with big outlined sphere heads and drawn faces, capsule bodies and thin
black limbs, in painterly 3D sets (Look A) or flat cel-shaded sets (Look B). Each video is one micro-story: an absurd
cold-open action, "You see," stakes, a quoted insult, the world proving him wrong twice, a flat catastrophe line, the
mechanism in the last ~10 s, a button line. White 1-3 word captions at 70 % height, SFX on picture, no music.

- `ink-head.prompt.md`: the style bible (script formula, characters, sets, camera and transitions, captions, sound,
  build lessons, checklist). Give it to the writing/direction model first.
- `references/scripts/`: the three reference stories (v2 with VTT timings).
- `references/kit-demo/`: the kit's original 15 s demo code, unchanged (Windows voice, local http server).
- `reel/`: the Hermes build of that demo, deterministic three.js rendered headless over file://.

Profile: `profiles/ink-head.yaml`. Voice: the narrator voice extracted from the Roblox reference video
(`voices/roblox-cinematic.pt`), the same as the roblox-cinematic profile.

## Make the demo
```
cd orchestrator/studio/styles/ink-head/reel
npm i three@0.170.0 @fontsource/montserrat playwright      # once (or symlink node_modules)
node render.cjs . --preview --out preview_silent.mp4         # 540x960 preview for approval (own cache)
node mix.cjs preview_silent.mp4 preview.mp4
node render.cjs . --out silent.mp4 && node mix.cjs silent.mp4 final.mp4   # full 1080x1920, only on the user's word
```
`audio/vo.wav` is the voice (not committed); `audio/words.json` holds `[{w, t}]` with the script's spelling and
punctuation (captions show it as written). `scene.js` cuts on word indices, so the demo script must stay 40 words.
