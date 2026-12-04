"""A reel's narration (script.json) and its words, standard library only: the shot checker uses it, here and in the
handoff repo (tools/reel/, where Claude checks its own shots.json before handing it in)."""

from __future__ import annotations

import json
import re
from pathlib import Path

from .paths import ReelError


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


def norm(w) -> str:
    return re.sub(r"[^a-z0-9']", "", str(w).lower())


def tokens(lines: list[dict]) -> list[dict]:
    """The script's words in order: [{w, line, i}]."""
    return [{"w": w, "line": ln["id"], "i": i} for ln in lines for i, w in enumerate(ln["text"].split())]
