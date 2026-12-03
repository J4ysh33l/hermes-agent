"""The narration in the style's voice (was the scratchpad's say3.py): script.json → audio/vo.wav (+ audio/lines.json).

script.json is {"lines": [{"id": "l1", "text": "…"}, …]}: shots, captions and sounds point at these line ids, so a
line's words can change without touching anything that points at it. The voice comes from the style's profile
(profiles/<style>.yaml: engine, omni_voice, speed). The pause between sentences stays 0.12 s, what every reel so far
was made with (the profile's 0.15 is Path 1's). audio/lines.json keeps the voice's own sentence times, the fallback
for word times when alignment fails (words.py)."""

from __future__ import annotations

import json
from dataclasses import replace
from pathlib import Path

from .. import chat, profile, video, voice
from .paths import ReelError

PAUSE = 0.12


def script_lines(reel: Path) -> list[dict]:
    """[{id, text}] from <reel>/script.json, checked (ids unique, text not empty)."""
    f = reel / "script.json"
    if not f.is_file():
        raise ReelError(f"{f} is missing")
    lines = json.loads(f.read_text(encoding="utf-8")).get("lines") or []
    ids = [ln.get("id") for ln in lines]
    if not lines or any(not i or not str(ln.get("text", "")).strip() for i, ln in zip(ids, lines)) or len(set(ids)) != len(ids):
        raise ReelError(f"{f}: every line needs a unique id and some text")
    return lines


def speak(style: str, home: Path, reel: Path, out: Path, speed: float | None = None, pause: float = PAUSE) -> voice.Speech:
    ctx = chat.Context(home)
    settings = video.voiced(ctx.settings, profile.load(style, home))
    settings = replace(settings, pause=pause, speed=settings.speed if speed is None else speed)
    text = " ".join(ln["text"].strip() for ln in script_lines(reel))
    sp = voice.speak(ctx.http, ctx.key, settings, home, text, out, settings.engine)
    (out.parent / "lines.json").write_text(json.dumps([{"text": t, "start": a, "end": b} for t, a, b in sp.lines]), encoding="utf-8")
    return sp
