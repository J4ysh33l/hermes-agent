"""Render, stills and mix for one style's reel (the shared renderer and mixer in styles/tools).

``reel`` is the style's page dir (index.html, scene.js); ``data`` is where shots.json, script.json, audio/ and cache/
live: the page dir itself for `reel demo`, a job's folder for the queue (default: the page dir)."""

from __future__ import annotations

import subprocess
from pathlib import Path

from .paths import TOOLS, ReelError, ensure_node_modules


def _node(script: str, *args: str, cwd: Path) -> None:
    ensure_node_modules()
    subprocess.run(["node", str(TOOLS / script), *args], cwd=cwd, check=True)


def render(reel: Path, out: Path, preview: bool, workers: int = 3, extra: tuple[str, ...] = (), data: Path | None = None,
           post: bool = True) -> Path:
    data = data or reel
    if not (data / "audio/words.json").is_file():
        raise ReelError(f"{data}/audio/words.json is missing: run `reel words` first")
    _node("render.mjs", str(reel), "--out", str(out), "--workers", str(workers), "--data", str(data),
          *(("--preview",) if preview else ()), *(() if post else ("--post", "off")), *extra, cwd=reel)
    return out


def stills(reel: Path, out: Path, extra: tuple[str, ...] = (), data: Path | None = None, post: bool = True) -> Path:
    _node("stills.mjs", str(reel), str(out), "--preview", "--data", str(data or reel), *(() if post else ("--post", "off")),
          *extra, cwd=reel)
    return out


def probe(reel: Path, out: Path, data: Path | None = None) -> Path:
    """The safe-area probe of every shot's middle frame, no pictures (stills.mjs --probe-only) → out.probe.json."""
    out.parent.mkdir(parents=True, exist_ok=True)
    _node("stills.mjs", str(reel), str(out), "--preview", "--post", "off", "--probe-only", "--data", str(data or reel), cwd=reel)
    return Path(str(out) + ".probe.json")


def mix(reel: Path, silent: Path, out: Path, data: Path | None = None) -> Path:
    data = data or reel
    if not (data / "audio/vo.wav").is_file():
        raise ReelError(f"{data}/audio/vo.wav is missing: run `reel voice` first")
    _node("mix.mjs", str(data), str(silent), str(out), cwd=reel)
    return out
