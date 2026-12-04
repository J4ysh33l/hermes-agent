"""Checks a reel's shots.json before any frame is rendered (addendum 2 G idea 2, from OpenMontage's
variation_checker / slideshow_risk; also addendum B's validator for Claude's shots).

    python -m orchestrator.studio reel check <style> [--shots F]

Errors (the plan can't render as meant): a ref to a line or word the script does not have, cuts out of order, a
shot shorter than MIN_SHOT. Warnings (it renders, but tends to look like a slideshow): a shot longer than
MAX_SHOT, the same camera move, world or grade on 3 shots in a row, one move on over half the shots, and the style
kit's camera-angle rules (straight top-down aerials, wide shots without the horizon).
Refs resolve like tools/timing.js: {line, word: index | "the word", nth, offset, edge}.
When the style's page has a vocab.json (tools/vocab.mjs reads it from lib/), every name a shot uses is checked too:
moves, eases, grades, world/giant/vehicle/prop types, cast presets, faces, poses, head angles, sound kinds, and
that shots only point at worlds, cast, giants and vehicles the document defines. Custom sets and props
(reel/custom.py) join the vocabulary once their modules pass the static check. A cast member who is a real person
("who") needs a "likeness": the signature look that makes them recognisable. One set for most of the video is a
warning: each place the script talks about gets its own (a custom one when the library lacks it)."""

from __future__ import annotations

import difflib
import json
from dataclasses import dataclass, field
from itertools import pairwise
from pathlib import Path

from . import custom
from .script import norm as _norm, script_lines, tokens

MIN_SHOT, MAX_SHOT, RUN, SHARE = 0.5, 6.0, 3, 0.5


@dataclass
class Report:
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    def text(self) -> str:
        return "\n".join([*(f"error: {e}" for e in self.errors), *(f"warning: {w}" for w in self.warnings)]) or "ok"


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


def _names(rep: Report, vocab: dict, doc: dict) -> None:
    """Every name in the document against the style's vocabulary (errors: the page would throw or ignore it)."""
    def one(kind: str, value, where: str) -> None:
        have = vocab.get(kind)
        if value is None or have is None or value in have or (kind == "head" and isinstance(value, (int, float))):
            return
        near = difflib.get_close_matches(str(value), have, 1, 0.6)
        rep.errors.append(f'{where}: {kind} "{value}" is not in the library' + (f' (did you mean "{near[0]}"?)' if near
                          else f" (have: {', '.join(have[:14])}{'…' if len(have) > 14 else ''})"))

    def table(key: str) -> dict:
        got = doc.get(key) or {}
        if not isinstance(got, dict):
            rep.errors.append(f'"{key}" must be an object of name → spec')
            return {}
        return got

    worlds = doc.get("worlds") or ({"main": doc["world"]} if doc.get("world") else {})
    for name, spec in worlds.items():
        one("world", spec if isinstance(spec, str) else (spec or {}).get("type"), f"world {name}")
    cast, giants, vehicles = table("cast"), table("giants"), table("vehicles")
    for name, spec in cast.items():
        if spec.get("type") is not None:
            one("cast", spec["type"], f"cast {name}")
        else:
            one("preset", spec.get("preset"), f"cast {name}")
        one("face", spec.get("face"), f"cast {name}")
        for kind in ("costume", "outfit", "hat", "hair", "glasses"):  # the look (and a real person's likeness)
            if spec.get(kind) and kind in vocab:
                one(kind, spec[kind], f"cast {name}")
    for name, spec in giants.items():
        one("giant", spec.get("type"), f"giant {name}")
    for name, spec in vehicles.items():
        one("vehicle", spec.get("type"), f"vehicle {name}")
    one("grade", doc.get("grade"), "top level")
    sounds = list(doc.get("sfx") or [])
    for n, p in enumerate(doc.get("props") or []):
        one("prop", p.get("type"), f"prop {n}")
    for n, s in enumerate(doc.get("shots") or []):
        where = f'shot {n} "{s.get("name") or s.get("id") or n}"'
        for kind in ("move", "ease", "grade", "in"):
            one(kind, s.get(kind), where)
        for k in (s.get("fx") or {}):
            one("fx", k, where)
        if s.get("world") is not None and worlds and s["world"] not in worlds:
            rep.errors.append(f'{where}: world "{s["world"]}" is not one of the document\'s worlds ({", ".join(worlds)})')
        for key, defined in (("actors", cast), ("giants", giants), ("vehicles", vehicles)):
            for name in s.get(key) or {}:
                if name not in defined:
                    rep.errors.append(f'{where}: {key} "{name}" is not defined at the top level ({", ".join(defined) or "none"})')
        for name, a in (s.get("actors") or {}).items():
            for change in [a, *(c for c in a.get("then") or [] if isinstance(c, dict))]:  # "then": timed changes
                for k in ("pose", "poseTo"):
                    one("pose", change.get(k), f"{where} actor {name}")
                for k in ("face", "faceTo"):
                    one("face", change.get(k), f"{where} actor {name}")
                for k in ("head", "headTo"):
                    one("head", change.get(k), f"{where} actor {name}")
            for side, h in (a.get("hold") or {}).items():
                one("prop", h.get("type") if isinstance(h, dict) else h, f"{where} actor {name} hold {side}")
        for m, p in enumerate(s.get("props") or []):
            one("prop", p.get("type"), f"{where} prop {m}")
        sounds += s.get("sfx") or []
    for n, e in enumerate(sounds):
        one("sfx", e.get("kind"), f"sfx {n}")
        if e.get("until") is not None and vocab.get("bed") and e.get("kind") in vocab.get("sfx", []) and e["kind"] not in vocab["bed"]:
            rep.errors.append(f'sfx {n}: "{e["kind"]}" is a one-shot; only {", ".join(vocab["bed"])} take "until"')


def _likeness(rep: Report, doc: dict) -> None:
    """A real person ("who": "Jensen Huang") must say how they are recognised: "likeness", at least two traits a
    viewer knows them by (their clothes, hair, glasses), each made with the cast options or a custom prop."""
    for name, spec in (doc.get("cast") or {}).items():
        if not isinstance(spec, dict) or not spec.get("who"):
            continue
        traits = spec.get("likeness")
        if not isinstance(traits, list) or len([t for t in traits if str(t).strip()]) < 2:
            rep.errors.append(f'cast {name} ({spec["who"]}): a real person needs "likeness": at least two signature '
                              'traits a viewer knows them by (e.g. ["black leather jacket", "grey swept-back hair"])')


def _places(rep: Report, doc: dict) -> None:
    """One set type standing in for most of the video (a highway for an export ban, an office for a hearing)."""
    worlds = doc.get("worlds") or ({"main": doc["world"]} if doc.get("world") else {})
    type_of = {n: (w if isinstance(w, str) else (w or {}).get("type")) for n, w in worlds.items()}
    shots = doc.get("shots") or []
    if len(shots) < 6 or not type_of:
        return
    first = next(iter(type_of))
    used = [type_of.get(s.get("world") or first) for s in shots]
    top = max(set(used), key=used.count)
    if used.count(top) > len(used) * SHARE:
        rep.warnings.append(f'the {top} set is on {used.count(top)} of {len(used)} shots: if the script talks about other '
                            'places, give each its own set (a custom one when the library lacks it)')


def _words(reel: Path, voiced: bool = True) -> list[dict]:
    words_file = reel / "audio/words.json"
    words = json.loads(words_file.read_text(encoding="utf-8")) if voiced and words_file.is_file() else []
    if not words or "line" not in words[0]:  # no voice yet: the script's words, a nominal 0.4 s apart
        words = [{**t, "t": n * 0.4, "e": n * 0.4 + 0.3} for n, t in enumerate(tokens(script_lines(reel)))]
    return words


def _end(doc: dict, words: list[dict]) -> float:
    """As the pages: the last word's start + voOffset + 1.1 s + "tail", unless "duration" is given."""
    vo = float(doc.get("voOffset", 0))
    return float(doc["duration"]) if "duration" in doc else (words[-1]["t"] + vo + 1.1 + float(doc.get("tail", 0)) if words else 0.0)


def timeline(reel: Path, shots_file: Path | None = None) -> list[dict]:
    """[{shot, name, start, end, said}] in video seconds, for a plan that passed check() (said: the script words
    spoken while the shot is on screen)."""
    doc = json.loads((shots_file or reel / "shots.json").read_text(encoding="utf-8"))
    words, vo = _words(reel), float(doc.get("voOffset", 0))
    shots = doc.get("shots") or []
    starts = [(s["at"] if "at" in s else resolve(words, s.get("cut"), vo)) + float(s.get("offset", 0)) for s in shots]
    ends = [*starts[1:], _end(doc, words)]
    return [{"shot": n, "name": s.get("name") or s.get("id") or str(n), "start": round(a, 2), "end": round(b, 2),
             "said": " ".join(w["w"] for w in words if a <= w["t"] + vo < b)}
            for n, (s, a, b) in enumerate(zip(shots, starts, ends))]


def check(reel: Path, shots_file: Path | None = None, page: Path | None = None, voiced: bool = True) -> Report:
    """``reel`` holds script.json, shots.json and audio/ (a style's page dir, or a job's copy); ``page`` is the style's
    page dir when that differs (its vocab.json). ``voiced=False``: the script's words at a nominal 0.4 s, even when
    audio/words.json exists (it may be an older script's, or being written)."""
    rep = Report()
    doc = json.loads((shots_file or reel / "shots.json").read_text(encoding="utf-8"))
    vocab_file = (page or reel) / "vocab.json"
    vocab = json.loads(vocab_file.read_text(encoding="utf-8")) if vocab_file.is_file() else None
    vocab, errors, _ = custom.check(reel, doc, vocab)
    rep.errors += errors
    if vocab is not None:
        _names(rep, vocab, doc)
    _likeness(rep, doc)
    _places(rep, doc)
    words = _words(reel, voiced)
    vo = float(doc.get("voOffset", 0))
    end = _end(doc, words)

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
    for n, s in enumerate(shots):  # script refs inside a shot (an actor's "then", a "dieAt", an fx start)
        for path, ref in _refs(s):
            at(ref, f'shot {n} "{s.get("name") or n}" {path}')
    for n, e in enumerate([*(doc.get("sfx") or []), *(x for s in shots for x in s.get("sfx") or [])]):
        for key in ("at", "until"):
            if e.get(key) not in (None, "end"):
                at(e[key], f"sfx {n} ({e.get('kind')}) {key}")
        if e.get("swell"):
            at(e["swell"].get("at"), f"sfx {n} ({e.get('kind')}) swell")
    known = [(n, t) for n, t in enumerate(starts) if t is not None]
    for (a, ta), (b, tb) in pairwise(known):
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
    if vocab_file.is_file() and "giant" in json.loads(vocab_file.read_text(encoding="utf-8")):
        _angles(rep, shots)  # the roblox kit's rules for open worlds with giants; not for ink-head's sets
    return rep


def _refs(value, path: str = "") -> list[tuple[str, dict]]:
    """Every script ref ({"line": ...}) inside a shot, except its cut and sounds (checked on their own)."""
    if isinstance(value, dict):
        if "line" in value and path:
            return [(path.strip(), value)]
        return [r for k, v in value.items() if not (path == "" and k in ("cut", "sfx")) for r in _refs(v, f"{path} {k}")]
    if isinstance(value, list):
        return [r for n, v in enumerate(value) for r in _refs(v, f"{path} {n}")]
    return []


TOP_DOWN, WIDE_FOV, AERIAL_Y = 70.0, 45.0, 20.0


def _point(v) -> tuple[float, float, float] | None:
    return tuple(float(x) for x in v) if isinstance(v, (list, tuple)) and len(v) == 3 else None


def _angles(rep: Report, shots: list[dict]) -> None:
    """The roblox style kit's angle rules (STYLE_NOTES "Rules for new shots"), as warnings, on shots with explicit
    camera points (from/to + look/lookTo; anchors and follow offsets are skipped): aerials are 3/4 views, never
    straight top-down; every wide shot shows the horizon (its pitch down stays inside half the field of view).
    A shot marked "topDown": true is a deliberate top-down (e.g. down into a pit) and is not checked."""
    import math
    for n, s in enumerate(shots):
        if s.get("topDown"):
            continue
        name = s.get("name") or s.get("id") or str(n)
        ends = [(_point(s.get("from")), _point(s.get("look"))), (_point(s.get("to") or s.get("from")), _point(s.get("lookTo") or s.get("look")))]
        fovs = [float(s.get("fov", 50)), float(s.get("fovTo", s.get("fov", 50)))]
        for (cam, look), fov in zip(ends, fovs):
            if cam is None or look is None:
                continue
            flat = math.hypot(cam[0] - look[0], cam[2] - look[2])
            down = math.degrees(math.atan2(cam[1] - look[1], flat))
            if down > TOP_DOWN:
                rep.warnings.append(f'shot {n} "{name}": camera looks {down:.0f}° down (straight top-down); aerials are '
                                    "3/4 views with the road on a diagonal")
                break
            if cam[1] - look[1] >= AERIAL_Y and fov >= WIDE_FOV and down > fov / 2:
                rep.warnings.append(f'shot {n} "{name}": wide shot without the horizon ({down:.0f}° down, half the fov is '
                                    f"{fov / 2:.0f}°); every wide shot shows the horizon with mountains and sky")
                break
