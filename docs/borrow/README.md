# Borrowing from open-source short-video pipelines (addendum 2, G)

One file per repo: its licence as the repo states it, its pipeline in 5 lines, what it does better than Hermes in
orchestration, and its visual designs. Read at the commits below (shallow clones, 2026-12-03).

| repo | commit | licence (as stated) | file |
|---|---|---|---|
| alamshafil/auto-shorts | 38a499a | MIT | [auto-shorts.md](auto-shorts.md) |
| gyoridavid/short-video-maker | 42b6ab0 | MIT | [short-video-maker.md](short-video-maker.md) |
| RayVentura/ShortGPT | 3df4e0f | MIT | [ShortGPT.md](ShortGPT.md) |
| OpenMontageInc/OpenMontage | ba0f204 | AGPL-3.0 | [OpenMontage.md](OpenMontage.md) |
| dazzlerabhi30800/nextjs-ai-shorts-generator | 5945381 | none in the repo | [nextjs-ai-shorts-generator.md](nextjs-ai-shorts-generator.md) |

## The five ideas to implement (value ÷ effort, in this order; one PR each)
1. **Voice cache per line** (OpenMontage `asset_cache.py` + short-video-maker's per-scene TTS). Key each spoken
   line by (text, voice file hash, engine, speed); keep its wav; re-speak only lines that changed. The Phase 1 edit
   test re-voiced all 6 lines (≈85 s, 390 s for roblox) to change 3 words. → `voice.py`.
2. **Shot-plan variation check before stills** (OpenMontage `variation_checker.py` / `slideshow_risk.py`):
   flag the same move, world, framing or grade on consecutive shots, too-long holds, and shots with no subject.
   Cheap, deterministic, catches Claude's repetitive `shots.json` before any frame renders. → `tools/check.py`.
3. **Job event log with stage timings** (OpenMontage `events.py`, short-video-maker's status endpoint): an
   append-only `events.jsonl` per job (stage, start, end, outcome, runs/tokens) that `/studio queue` reads. Also
   covers addendum B's per-job log. → `queue.py`.
4. **Resume from the last finished stage** (ShortGPT's step database, OpenMontage `checkpoint.py`): each reel
   stage writes its output and a done-marker; a crashed or restarted job skips finished stages. → the reel DAG.
5. **Progress bar and end tag overlays** (OpenMontage `ProgressBar.tsx`, `EndTag.tsx`): Path 1 profile options,
   one sample render each. → `remotion/src`.

Not taken: stock-footage search with "exclude used clips" (short-video-maker, auto-shorts) stays a possible Path 1
profile option only (G.3); music by mood already exists (`sound.py`); paid TTS/image providers (no new paid
services).
