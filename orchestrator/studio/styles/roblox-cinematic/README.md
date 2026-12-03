# Style: roblox-cinematic

Film-lit "Roblox look" 3D story shorts (blocky avatars, towers/trucks/giant creature worlds, one-word yellow-green
captions, a new shot every ~2 s, first-person "In this town…" scripts).

- `roblox-cinematic.prompt.md`: the style bible, writing formula, shot lists of both references, build plan, and the
  master prompt (§7) to give the writing/direction model.
- Source of truth: roblox-style-demo (STYLE_NOTES.md → the prompt's §2.8 and `critique.md`; demo/scene.js → the
  "day" grade, painted sky, field patchwork and shot angles in `reel/lib/`). It replaces every earlier copy and note.
- `critique.md`: the stills rubric for the critic (run 2); the kit's "what went wrong" table is its checks.
- `reference-images/`: 10 committed frames (index and the critic's three in its README); the full local analysis set
  (contact sheets, A/B key frames, transcripts) stays out of git.
- `references/`: the kit's STYLE_NOTES.md and its demo code (`kit-demo/`), unchanged.
- `reel/`: the Hermes engine (`lib/`) and the canary story (`script.json`, `shots.json`).

Each video style gets its own folder under `orchestrator/studio/styles/<style-name>/` with the same layout:
`<style-name>.prompt.md` and `reference-images/`.
