# "The Eye": 30 s roblox-cinematic reel

Built on the snail-town demo (`scene.js` builders: renderer + bloom, sky, patchwork ground, blocky avatars with
decal faces, captions). Shots are data in `shots.json`; each cuts in on a narration phrase (`cut`).

```bash
npm i three@0.170.0 @fontsource/fredoka          # once, in this folder
node render.cjs . --out silent.mp4 --workers 3    # parallel; reuses cached shots
./mix.sh silent.mp4 reel.mp4                       # drone + SFX + voice, -14 LUFS
node stills.cjs . sheet.jpg                        # contact sheet: middle frame of every shot
```

- `audio/vo.wav` (not committed): `script.txt` read by the cloned `roblox-cinematic` voice; `audio/words.json`
  holds its word times (Whisper), which drive the cuts and captions.
- **Parallel:** `--workers N` renders frames in N headless Chromium processes from one shared queue.
- **Shot cache:** each shot's frames are kept in `cache/shots/<n>-<key>/`. The key hashes the page code, the
  words and that shot's own spec and timing, so after editing one shot in `shots.json` only that shot re-renders.
  Editing `scene.js`/`index.html` or the narration re-renders everything. `--force 3,7` re-renders given shots.
