"""The narration in the style's voice (was the scratchpad's say3.py): script.txt → audio/vo.wav.

The voice comes from the style's profile (profiles/<style>.yaml: engine, omni_voice, speed). The pause between
sentences stays 0.12 s, what every reel so far was made with (the profile's 0.15 is Path 1's)."""

from __future__ import annotations

from dataclasses import replace
from pathlib import Path

from .. import chat, profile, video, voice

PAUSE = 0.12


def speak(style: str, home: Path, script: Path, out: Path, speed: float | None = None, pause: float = PAUSE) -> voice.Speech:
    ctx = chat.Context(home)
    settings = video.voiced(ctx.settings, profile.load(style, home))
    settings = replace(settings, pause=pause, speed=settings.speed if speed is None else speed)
    return voice.speak(ctx.http, ctx.key, settings, home, script.read_text(encoding="utf-8").strip(), out, settings.engine)
