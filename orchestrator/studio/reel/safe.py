"""The safe-area and blocking checks: from a page's probe (tools/probe.js, written by stills.mjs as <sheet>.probe.json),
which heads sit under the captions, are cut by the frame's edge or fill the frame; which faces are hidden behind the
set or crossed by something in the foreground, who has their back to the camera, who is sunk into the ground, whose
heads overlap, and which frames are washed out. Measured, not judged by eye: every problem is a required fix (the
fix run gets them with the critic's), the check after the fix measures again, and the quality report lists what is left.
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
HIDDEN = 0.4           # two of the five rays to a face blocked: the face is hidden
OVERLAP = 0.5          # head centres closer than half their radii summed: one face is in front of the other
FLAT = 0.08            # a frame whose brightness varies less than this is washed out (fog, snow, a blank wall)


def _frame(p: dict[str, Any]) -> list[tuple[str, str]]:
    """(name, problem) for one probed frame."""
    out: list[tuple[str, str]] = []
    band = p.get("band")
    shown = []
    for h in p.get("heads") or []:
        x, y, r = float(h["x"]), float(h["y"]), float(h["r"])
        if r < TINY:
            continue
        shown.append((h["name"], x, y, r))
        rx = r / ASPECT
        say = lambda what: out.append((h["name"], what))  # noqa: E731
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
    for i, (a, ax, ay, ar) in enumerate(shown):
        for b, bx, by, br in shown[i + 1:]:
            if ((ax - bx) * ASPECT) ** 2 + (ay - by) ** 2 < (OVERLAP * (ar + br)) ** 2:
                out.append((f"{a}+{b}", f"{a} and {b} overlap on screen (one face in front of the other): space them apart "
                                        "or move the camera"))
    for b in p.get("blocking") or []:
        n, hidden, by = b["name"], float(b.get("hidden") or 0), b.get("by", "something")
        if hidden >= HIDDEN:
            out.append((n, f"{n}'s face is hidden (behind {by}): move {n} or the camera so nothing stands between them"))
        elif int(b.get("face") or 0) >= 1:
            out.append((n, f"something crosses {n}'s face ({by}): move {n}, the camera or the object so the face is clear"))
        if b.get("away"):
            out.append((n, f'{n} has their back to the camera: turn them with "rot" (0 faces +z), or add "back": true '
                           "to the actor if the shot means it"))
        if b.get("sunk"):
            out.append((n, f"{n} is sunk into the ground: raise them onto the floor (the world's ground height there)"))
    c = p.get("contrast")
    if c is not None and float(c) < FLAT:
        out.append(("", "the frame is washed out: fog, snow or a blank surface fills it; bring "
                        "the subject closer, give it a darker background, or change the grade"))
    return out


def problems(probes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """[{shot, name, problem}] for each problem, in shot order; one per shot and problem, with the points of the shot
    it was seen at when it was not all of them ("at the start")."""
    seen: dict[tuple[int, str], dict[str, Any]] = {}
    points: dict[int, set[str]] = {}
    for p in probes:
        shot, point = p["shot"], p.get("point", "")
        points.setdefault(shot, set()).add(point)
        for name, what in _frame(p):
            kind = what.split(":")[0].split(" (")[0]  # the same problem at another point may name other numbers
            f = seen.setdefault((shot, f"{name}|{kind}"), {"shot": shot, "name": name, "problem": what, "at": []})
            if point and point not in f["at"]:
                f["at"].append(point)
    found = []
    for (shot, _), f in sorted(seen.items(), key=lambda kv: kv[0][0]):
        at = f.pop("at")
        if at and set(at) != points[shot]:
            f["problem"] += f" (at the {' and '.join(at)} of the shot)"
        found.append(f)
    return found


def read(path: Path) -> list[dict[str, Any]]:
    """The problems in a probe file ([] when the page wrote none)."""
    try:
        return problems(json.loads(path.read_text(encoding="utf-8")))
    except (OSError, ValueError, KeyError, TypeError):
        return []


def text(found: list[dict[str, Any]]) -> str:
    return "\n".join(f"- shot {f['shot']}: {f['problem']}" for f in found)
