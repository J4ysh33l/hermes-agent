"""Render, stills and mix for one style's reel (the shared renderer and mixer in styles/tools)."""

from __future__ import annotations

import subprocess
from pathlib import Path

from .paths import TOOLS, ReelError, ensure_node_modules


def _node(script: str, *args: str, cwd: Path) -> None:
    ensure_node_modules()
    subprocess.run(["node", str(TOOLS / script), *args], cwd=cwd, check=True)


def render(reel: Path, out: Path, preview: bool, workers: int = 3, extra: tuple[str, ...] = ()) -> Path:
    if not (reel / "audio/words.json").is_file():
        raise ReelError(f"{reel}/audio/words.json is missing: run `reel words` first")
    _node("render.mjs", str(reel), "--out", str(out), "--workers", str(workers), *(("--preview",) if preview else ()),
          *extra, cwd=reel)
    return out


def stills(reel: Path, out: Path, extra: tuple[str, ...] = ()) -> Path:
    _node("stills.mjs", str(reel), str(out), "--preview", *extra, cwd=reel)
    return out


def mix(reel: Path, silent: Path, out: Path) -> Path:
    if not (reel / "audio/vo.wav").is_file():
        raise ReelError(f"{reel}/audio/vo.wav is missing: run `reel voice` first")
    _node("mix.mjs", str(reel), str(silent), str(out), cwd=reel)
    return out
