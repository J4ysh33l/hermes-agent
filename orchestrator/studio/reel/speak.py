"""The narration in the style's voice (was the scratchpad's say3.py): script.json → audio/vo.wav (+ audio/lines.json).

script.json is {"lines": [{"id": "l1", "text": "…", "scene": 1, "delivery": "twist"}, …]}: shots, captions and sounds
point at these line ids, so a line's words can change without touching anything that points at it. The voice comes
from the style's profile (profiles/<style>.yaml: engine, speed, narrator). With a narrator (narrators/<name>), the
lines of one "scene" are spoken in one take, a line's "delivery" mark (punch, twist, land, aside, list, quote) is
read the narrator's way, and the narrator sets every pause. Without one, the pause between sentences stays 0.12 s.
audio/lines.json keeps the voice's own sentence times, the fallback for word times when alignment fails (words.py)."""

from __future__ import annotations

import json
from dataclasses import replace
from pathlib import Path

from .. import chat, direction, profile, video, voice
from .script import script_lines  # also re-exported: tests and cli use speak.script_lines

PAUSE = 0.12


def voice_text(lines: list[dict]) -> str:
    """The lines as the voice reads them: a line per scene (lines without "scene" all in one), each line's
    delivery mark in front of it. The captions keep the plain text."""
    scenes: list[list[str]] = []
    last = object()
    for ln in lines:
        mark = str(ln.get("delivery") or "").strip().lower()
        said = (f"[{mark}] " if mark in direction.MARKS else "") + ln["text"].strip().replace("\n", " ")
        if ln.get("scene", None) != last or not scenes:
            scenes.append([])
        scenes[-1].append(said)
        last = ln.get("scene", None)
    return "\n".join(" ".join(s) for s in scenes)


def speak(style: str, home: Path, reel: Path, out: Path, speed: float | None = None, pause: float = PAUSE) -> voice.Speech:
    ctx = chat.Context(home)
    settings = video.voiced(ctx.settings, profile.load(style, home))
    settings = replace(settings, pause=pause, speed=settings.speed if speed is None else speed)
    text = voice_text(script_lines(reel))
    sp = voice.speak(ctx.http, ctx.key, settings, home, text, out, settings.engine)
    (out.parent / "lines.json").write_text(json.dumps([{"text": t, "start": a, "end": b} for t, a, b in sp.lines]), encoding="utf-8")
    return sp
