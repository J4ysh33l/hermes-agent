# gyoridavid/short-video-maker (commit 42b6ab0)

**Licence:** MIT (as stated in the repo).

## Pipeline in 5 lines
1. A REST or MCP call posts scenes `[{text, searchTerms}]` + config (voice, music mood, caption position, padding).
2. Per scene: Kokoro TTS → normalised wav → whisper.cpp word captions for that scene.
3. Per scene: a Pexels video matching the search terms and at least as long as the line, excluding clips used
   earlier in the same video; downloaded to a temp file.
4. Music picked by mood tag from a bundled, loudness-normalised library.
5. Remotion renders a portrait or landscape composition; temp files are deleted; status = processing/ready/failed.

## Better than Hermes (orchestration)
- **Per-scene TTS:** each line is its own audio, so a changed line is the only one re-spoken (Hermes speaks the
  whole script every time). Pairs with a per-line cache → idea 1.
- **Status API:** `status(id)` answers processing/ready/failed from the queue and the output file; an MCP router
  exposes create/status to agents. Hermes has `/studio queue` (Telegram) but no per-stage progress → idea 3.
- **Music library normalised offline** (`scripts/normalizeMusic.ts`) so mixing never surprises. Hermes normalises
  at mix time; fine as is.
- **"Exclude used clips"** when fetching stock: a video never repeats a clip. Only relevant if stock becomes a Path 1
  option (G.3).

## Visual designs
- `PortraitVideo.tsx`: full-bleed clip per scene, captions in pages with the spoken word highlighted, caption
  position top/centre/bottom, background colour and highlight colour as config.
- The caption-position option is worth copying into Path 1 profiles (`captions.position`), small.
