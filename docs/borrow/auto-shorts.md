# alamshafil/auto-shorts (commit 38a499a)

**Licence:** MIT (as stated in the repo). The author has stopped working on it ("a learning project").

## Pipeline in 5 lines
1. Pick a video type (topic, rank, quiz, "would you rather", text-message story) and a prompt.
2. An LLM (Ollama, OpenAI, Gemini, Claude) writes a typed JSON script for that type (`src/types/*.ts`).
3. TTS per text (ElevenLabs, Neets, or the OS voice via `say`).
4. Images per item (Pexels, a Google image scraper, or Flux) and a background video.
5. whisper.cpp (`smart-whisper`) times the words → SRT; FFCreator composes and renders.

## Better than Hermes (orchestration)
- **One schema per video type:** each type has its own JSON shape and its own renderer, so the LLM fills a form
  instead of free-styling. Hermes' Path 1 does this with scenes; the reels need it for `shots.json` (Phase 2b).
- **Pluggable providers behind small interfaces** (`VoiceGen`, `ImageGen`, `SubtitleGen`). Hermes has the same idea
  in `voice.py` engines.
- Nothing ahead of Hermes on queue, retries, caching or error reporting (no queue, no retries, no cache).

## Visual designs
- Formats as templates: ranking countdown, quiz with reveal, "would you rather" split screen with percentages, a
  text-message chat story. Each is a layout, not a style.
- Captions: plain SRT burned in (one style).
- Worth a Path 1 library scene later: **ranking countdown** and **split-screen choice** layouts.
