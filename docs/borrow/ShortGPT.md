# RayVentura/ShortGPT (commit 3df4e0f)

**Licence:** MIT (as stated in the repo).

## Pipeline in 5 lines
1. A content engine per format (facts short, Reddit story, translation, long video) runs numbered steps.
2. GPT writes the script from prompt templates (YAML); Edge TTS or ElevenLabs voices it.
3. Whisper timestamps → caption blocks split by size and pauses (`editing_utils/captions.py`).
4. Background video/music from an asset database (local files, YouTube links, Pexels).
5. A JSON-described editing engine (`editing_framework/editing_steps/*.json`) composes layers and renders (MoviePy).

## Better than Hermes (orchestration)
- **Resumable steps:** every engine stores `last_completed_step` and each step's outputs in a small document DB;
  a crash resumes at the next step (`abstract_content_engine.py: makeContent`). Hermes' queue has states but the
  reel path has none → idea 4.
- **Editing steps as data:** layers (caption, watermark, image, voice-over, music) are JSON recipes with
  parameters, so a new look is a file, not code. Hermes' Path 1 profiles are similar.
- **Asset database:** named assets with type and source, reused across videos. The reel library's
  `catalog.json` (Phase 2a) is the same idea for 3D.

## Visual designs
- Captions: large centred words, stroke, split by size; Arabic/RTL variants.
- Overlays: watermark, "subscribe" animation, Reddit post card on top. A **post/quote card** already exists in
  Path 1 (`Post`, `Quote`); nothing new to take visually.
