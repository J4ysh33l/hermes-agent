"""The safe-area check: from a page's probe (tools/probe.js, written by stills.mjs as <sheet>.probe.json), which heads
sit under the captions, are cut by the frame's edge, or fill the frame. Measured, not judged by eye: run 2 hands the
problems to the critic as facts, and the final render's quality report lists them.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ASPECT = 1080 / 1920   # width / height: x is a fraction of the width, y and r of the height
TINY = 0.02            # a head under 2 % of the height across is background, not a subject
CUT = 0.25             # more than a quarter of a head outside the frame is a cut
HUGE = 0.3             # a head radius over 30 % of the height fills the frame like a wall
SIDES = (0.08, 0.92)   # the caption words never reach the outer 8 % of the width


def problems(probes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """[{shot, name, problem}] for each head that breaks the safe area, in shot order."""
    found = []
    for p in probes:
        band = p.get("band")
        for h in p.get("heads") or []:
            x, y, r = float(h["x"]), float(h["y"]), float(h["r"])
            if r < TINY:
                continue
            rx = r / ASPECT
            say = lambda what: found.append({"shot": p["shot"], "name": h["name"], "problem": what})  # noqa: E731
            if r > HUGE:
                say(f"{h['name']}'s head fills the frame ({round(2 * r * 100)} % of the height): pull back or widen the lens")
            elif band and band[0] - r / 2 <= y <= band[1] + r / 2 and SIDES[0] < x < SIDES[1]:
                say(f"{h['name']}'s face is under the captions (at {round(y * 100)} % of the height; the words run "
                    f"{round(band[0] * 100)}-{round(band[1] * 100)} %): raise the camera's look or frame the head higher")
            if r <= HUGE:
                if y - r < -CUT * r:
                    say(f"{h['name']}'s head is cut by the top of the frame")
                if x - rx < -CUT * rx or x + rx > 1 + CUT * rx:
                    say(f"{h['name']}'s head is cut by the {'left' if x < 0.5 else 'right'} edge of the frame")
    return found


def read(path: Path) -> list[dict[str, Any]]:
    """The problems in a probe file ([] when the page wrote none)."""
    try:
        return problems(json.loads(path.read_text(encoding="utf-8")))
    except (OSError, ValueError, KeyError, TypeError):
        return []


def text(found: list[dict[str, Any]]) -> str:
    return "\n".join(f"- shot {f['shot']}: {f['problem']}" for f in found)
