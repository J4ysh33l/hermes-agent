# demo-3d: standalone three.js Roblox-look demo

Not part of the studio's Remotion scenes. `scene.js` is a deterministic three.js scene (`window.setT(t)`),
`render.cjs` screenshots it frame by frame with Playwright's Chromium into ffmpeg, then the narration is mixed in.

```bash
npm i three@0.170.0
NODE_PATH=<dir with playwright> node render.cjs "file://$PWD/index.html" silent.mp4 30
ffmpeg -i silent.mp4 -i voice.wav -c:v copy -c:a aac -shortest demo.mp4
```
`timing.json` holds the sentence times of the narration (made with the `roblox-cinematic` cloned voice).
