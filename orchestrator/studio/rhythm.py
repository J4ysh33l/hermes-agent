"""The music's rhythm, so the picture and the track meet: where the track is strongest, where its beats are.

``rhythm_worker.py`` listens to a track once with librosa (in the studio environment) and the result is kept
next to the music in ``studio/music/.rhythm/<file>.json``, so a track is analysed only the first time it is
used. Everything here only reads that result; any failure means the video simply goes out without it.

- **The strongest part** (``best_start``): a short does not start the song from its intro. The bed starts on
  a beat at the start of the window, as long as the video, where the music is fullest (four-beat phrase
  starts preferred), so the build and the drop happen under the video, not after it.
- **Cuts on the beat** (``on_beat``): a scene change moves to a beat at most ``EARLY`` seconds before it (never
  later, so the picture never lags the words that bring it). Scenes of the same video keep their order and
  at least ``MIN_SCENE`` seconds each.
- **Ending on a beat** (``last_beat``): the music fades out to a beat close to the end, not mid-bar.
"""

from __future__ import annotations

import json
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Any

TIMEOUT = 180
EARLY = 0.18  # a cut may come this much before its sentence: the picture leading the voice reads as tight
MIN_SCENE = 0.8
END_WINDOW = 1.0  # the music may end this much before the video does, to end on a beat
LIMIT = 420.0


@dataclass(frozen=True)
class Grid:
    seconds: float
    tempo: float
    beats: tuple[float, ...]
    hop: float
    energy: tuple[float, ...]


def _cache(track: Path) -> Path:
    return track.parent / ".rhythm" / (track.name + ".json")


def grid(track: Path, python: Path) -> tuple[Grid | None, str]:
    """The track's beats and energy (from the cache, else the worker). (None, why) when it can't be had."""
    cache = _cache(track)
    stamp = f"{track.stat().st_size}:{int(track.stat().st_mtime)}" if track.is_file() else ""
    data: dict[str, Any] | None = None
    if cache.is_file():
        try:
            data = json.loads(cache.read_text(encoding="utf-8"))
            data = data if data.get("stamp") == stamp else None
        except (OSError, ValueError):
            data = None
    if data is None:
        if not python.is_file():
            return None, "rhythm: off (no studio environment: orchestrator/studio/install.sh)"
        worker = Path(__file__).with_name("rhythm_worker.py")
        try:
            done = subprocess.run([str(python), "-I", str(worker)], input=json.dumps({"file": str(track), "limit": LIMIT}),
                                  capture_output=True, text=True, timeout=TIMEOUT, check=False)
            data = json.loads(done.stdout.strip().splitlines()[-1]) if done.stdout.strip() else {"error": done.stderr[-200:]}
        except (OSError, subprocess.TimeoutExpired, ValueError) as exc:
            return None, f"rhythm: off ({exc})"
        if "error" in data:
            return None, f"rhythm: off ({data['error'][:120]}; pip install librosa in the studio environment)"
        data["stamp"] = stamp
        try:
            cache.parent.mkdir(parents=True, exist_ok=True)
            cache.write_text(json.dumps(data), encoding="utf-8")
        except OSError:
            pass  # not kept: analysed again next time
    return Grid(float(data["seconds"]), float(data["tempo"]), tuple(data["beats"]), float(data["hop"]),
                tuple(data["energy"])), ""


def best_start(g: Grid, seconds: float) -> float:
    """Where the bed starts: the beat that opens the fullest ``seconds`` of the track. 0 when the track is
    not much longer than the video (it loops from the top instead), or has no beats."""
    if not g.beats or not g.energy or g.seconds < seconds + 4:
        return 0.0
    span = max(1, round(seconds / g.hop))

    def fullness(start: float) -> float:
        i = int(start / g.hop)
        window = g.energy[i:i + span]
        return sum(window) / span if window else 0.0

    candidates = [b for n, b in enumerate(g.beats) if b + seconds <= g.seconds - 0.5 and n % 4 == 0] or \
                 [b for b in g.beats if b + seconds <= g.seconds - 0.5]
    if not candidates:
        return 0.0
    best = max(candidates, key=lambda b: (round(fullness(b), 2), -b))  # among equals, the earlier
    return round(best, 3) if fullness(best) > fullness(0.0) + 0.02 else 0.0


def video_beats(g: Grid, start: float, seconds: float) -> list[float]:
    """The track's beats in video time, when the bed starts ``start`` seconds into the track (looping)."""
    if not g.beats:
        return []
    out, offset = [], -start
    while offset < seconds:
        out += [round(b + offset, 3) for b in g.beats if 0 <= b + offset < seconds]
        offset += g.seconds
        if g.seconds <= 0:
            break
    return sorted(out)


def on_beat(props: dict[str, Any], beats: list[float]) -> tuple[dict[str, Any], int]:
    """props with each scene change (after the first) moved back to a beat up to EARLY seconds before it.
    A scene's sentence times ("beats", from its start) move with it so its items still land on their words.
    (props, how many cuts moved)."""
    if not beats:
        return props, 0
    scenes = [dict(s) for s in props["scenes"]]
    moved = 0
    for n in range(1, len(scenes)):
        cut = scenes[n]["start"]
        near = [b for b in beats if cut - EARLY <= b <= cut]
        if not near:
            continue
        new = max(near)
        floor = scenes[n - 1]["start"] + MIN_SCENE
        if new < floor or new == cut:
            continue
        shift = round(cut - new, 3)
        scenes[n]["start"] = round(new, 3)
        scenes[n]["beats"] = [round(b + shift, 3) for b in scenes[n].get("beats") or []]
        scenes[n - 1]["end"] = round(new, 3)
        moved += 1
    return {**props, "scenes": scenes}, moved


def last_beat(beats: list[float], seconds: float) -> float:
    """Where the music should finish: the last beat within END_WINDOW of the end, else the end itself."""
    near = [b for b in beats if seconds - END_WINDOW <= b <= seconds]
    return max(near) if near else seconds
