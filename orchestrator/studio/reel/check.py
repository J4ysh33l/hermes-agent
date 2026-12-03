"""Checks a reel's shots.json before any frame is rendered (addendum 2 G idea 2, from OpenMontage's
variation_checker / slideshow_risk; also addendum B's validator for Claude's shots).

    python -m orchestrator.studio reel check <style> [--shots F]

Errors (the plan can't render as meant): a ref to a line or word the script does not have, cuts out of order, a
shot shorter than MIN_SHOT. Warnings (it renders, but tends to look like a slideshow): a shot longer than
MAX_SHOT, the same camera move, world or grade on 3 shots in a row, one move on over half the shots.
Refs resolve like tools/timing.js: {line, word: index | "the word", nth, offset, edge}."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from pathlib import Path

from .speak import script_lines
from .words import tokens

MIN_SHOT, MAX_SHOT, RUN, SHARE = 0.5, 6.0, 3, 0.5


@dataclass
class Report:
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    def text(self) -> str:
        return "\n".join([*(f"error: {e}" for e in self.errors), *(f"warning: {w}" for w in self.warnings)]) or "ok"


def _norm(w) -> str:
    return re.sub(r"[^a-z0-9']", "", str(w).lower())


def resolve(words: list[dict], ref, vo: float = 0.0) -> float:
    """Video seconds of a ref (as tools/timing.js); ValueError when it points at nothing."""
    if ref is None:
        return 0.0
    if isinstance(ref, (int, float)):
        return float(ref)
    line, word = ref.get("line"), ref.get("word", 0)
    if isinstance(word, str):
        same = [w for w in words if w["line"] == line and _norm(w["w"]) == _norm(word)]
        hit = same[ref.get("nth", 1) - 1] if len(same) >= ref.get("nth", 1) else None
    else:
        hit = next((w for w in words if w["line"] == line and w["i"] == word), None)
    if hit is None:
        said = " ".join(w["w"] for w in words if w["line"] == line)
        raise ValueError(f'no word {word!r} in line "{line}"' + (f": {said}" if said else " (no such line)"))
    at = hit.get("e", hit["t"]) if ref.get("edge") == "end" else hit["t"]
    return at + vo + float(ref.get("offset", 0))


def check(reel: Path, shots_file: Path | None = None) -> Report:
    rep = Report()
    doc = json.loads((shots_file or reel / "shots.json").read_text(encoding="utf-8"))
    words_file = reel / "audio/words.json"
    words = json.loads(words_file.read_text(encoding="utf-8")) if words_file.is_file() else []
    if not words or "line" not in words[0]:  # no voice yet: the script's words, a nominal 0.4 s apart
        words = [{**t, "t": n * 0.4, "e": n * 0.4 + 0.3} for n, t in enumerate(tokens(script_lines(reel)))]
    vo = float(doc.get("voOffset", 0))
    # as the pages: the last word's start + voOffset + 1.1 s + "tail", unless "duration" is given
    end = float(doc["duration"]) if "duration" in doc else (words[-1]["t"] + vo + 1.1 + float(doc.get("tail", 0)) if words else 0.0)

    def at(ref, what: str) -> float | None:
        try:
            return resolve(words, ref, vo)
        except (ValueError, TypeError, AttributeError) as exc:
            rep.errors.append(f"{what}: {exc}")
            return None

    shots = doc.get("shots") or []
    starts = []
    for n, s in enumerate(shots):
        name = s.get("name") or s.get("id") or str(n)
        if isinstance(s.get("cut"), str):
            rep.errors.append(f'shot {n} "{name}": cut "{s["cut"]}" is a phrase; cuts are {{"line": id, "word": …}}')
            starts.append(None)
            continue
        t = s["at"] if "at" in s else at(s.get("cut"), f'shot {n} "{name}" cut')
        starts.append(None if t is None else t + float(s.get("offset", 0)))
    for k, mark in (doc.get("marks") or {}).items():
        at(mark, f"mark {k}")
    for n, e in enumerate([*(doc.get("sfx") or []), *(x for s in shots for x in s.get("sfx") or [])]):
        for key in ("at", "until"):
            if e.get(key) not in (None, "end"):
                at(e[key], f"sfx {n} ({e.get('kind')}) {key}")
        if e.get("swell"):
            at(e["swell"].get("at"), f"sfx {n} ({e.get('kind')}) swell")
    known = [(n, t) for n, t in enumerate(starts) if t is not None]
    for (a, ta), (b, tb) in zip(known, known[1:]):
        if tb <= ta:
            rep.errors.append(f"shot {b} starts at {tb:.2f} s, not after shot {a} ({ta:.2f} s)")
    for i, (n, t) in enumerate(known):
        length = (known[i + 1][1] if i + 1 < len(known) else end) - t
        if 0 < length < MIN_SHOT:
            rep.errors.append(f"shot {n} lasts {length:.2f} s (under {MIN_SHOT} s)")
        elif length > MAX_SHOT:
            rep.warnings.append(f"shot {n} holds {length:.1f} s (over {MAX_SHOT:.0f} s): cut it or move inside it")
    for key in ("move", "world", "grade"):
        seq = [s.get(key) for s in shots]
        run = 1
        for n in range(1, len(seq)):
            run = run + 1 if seq[n] is not None and seq[n] == seq[n - 1] else 1
            if run == RUN:
                rep.warnings.append(f"shots {n - RUN + 1}-{n}: the same {key} ({seq[n]}) {RUN} times in a row")
    moves = [s.get("move") for s in shots if s.get("move")]
    if len(moves) >= 6:
        top = max(set(moves), key=moves.count)
        if moves.count(top) / len(moves) > SHARE:
            rep.warnings.append(f"{top} on {moves.count(top)} of {len(moves)} shots: vary the camera")
    return rep
