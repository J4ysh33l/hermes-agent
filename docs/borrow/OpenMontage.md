# OpenMontageInc/OpenMontage (commit ba0f204)

**Licence:** AGPL-3.0 (as stated in the repo). `ink-theater/` credits an MIT technique and has its own notices.

## Pipeline in 5 lines
1. An AI coding agent is the orchestrator: a pipeline YAML (`pipeline_defs/*.yaml`, 13 kinds) names stages,
   skills, budgets (`budget_default_usd`, `max_revisions_per_stage: 3`, `max_wall_time_minutes`) and human gates.
2. Each stage writes a checked checkpoint (`lib/checkpoint.py`, JSON schemas in `schemas/`); the agent resumes from
   them and stops at approval stages.
3. Providers (image, video, TTS, music) are chosen by a scoring engine (`lib/scoring.py`) and every paid call goes
   through a content-addressed cache (`lib/asset_cache.py`).
4. Plans are linted before money is spent: `variation_checker.py`, `slideshow_risk.py`, `delivery_promise.py`,
   `verify_scene_pacing.py`.
5. Remotion (`remotion-composer/`) or HyperFrames renders; a Backlot board reads an append-only event log.

## Better than Hermes (orchestration)
- **Content-addressed cache** for deterministic tool outputs, keyed by the inputs that decide the output, with a
  size cap → idea 1 (voice per line; Hermes re-speaks everything).
- **Plan linting before rendering:** repetition of layouts/backgrounds/scene grammar, weak motion, shots with no
  reason, text-heavy plans, each scored 0–5 → idea 2 (a cheap gate on `shots.json`).
- **Event log** (`lib/events.py`): append-only, never breaks the job, feeds a live board → idea 3.
- **Checkpoints with validation and human gates** → idea 4 (the reel DAG), and the "stop and ask, don't silently
  downgrade" rule (`delivery_promise.py`): Hermes' Path 1 silently draws a fallback scene when a custom scene fails
  its check; it should say so in the delivery message (small, folded into idea 3).
- Budgets and wall-time caps per pipeline: Hermes counts calls (max 3 runs per video, addendum B), same spirit.

## Visual designs
- `remotion-composer/src/components`: `TextCard`, `HeroTitle`, `StatCard`, `CalloutBox` (info/warning/tip/quote),
  `ComparisonCard`, bar/line/pie charts, `KPIGrid`, **`ProgressBar`**, `AnimeScene` (stills + particles + light
  sweep), `TerminalScene`, `ScreenshotScene` (scripted cursor/clicks over a screenshot), overlays `SectionTitle`,
  `StatReveal`, **`EndTag`**, `ParticleOverlay`, `CaptionOverlay`.
- Path 1 already has Stat, Compare, Chart, Quote, Terminal, Title. New and worth taking: **ProgressBar** and
  **EndTag** overlays (idea 5), **ScreenshotScene** (synthetic UI demo), **ParticleOverlay**, **CalloutBox**.
- `ink-theater/`: a deterministic hand-drawn ink engine (boil lines, closed-form springs, 2D IK mascot,
  contraption parts). Close to the ink-head style's spirit; its closed-form `springEase` and seeded "boil" could
  serve the reels' 2D overlays later.
