"""Word times for captions, cuts and sounds: audio/vo.wav + script.json → audio/words.json.

Each entry is {w, t, e, line, i}: the script's own word (spelling and punctuation kept), its start and end in the
voice (seconds), the script line it belongs to and its index in that line. Shots and sounds point at {line, word},
never at a global word number, so editing one line moves only what is said, not every reference after it.

Times come from forced alignment of the script text against the voice (stable-ts on the faster-whisper "small"
model, CPU). If that fails, or gives back different words, the words are spread over each line's span by their
length (the voice's own sentence times, audio/lines.json; else the whole recording), and a warning says so:
the video still comes out, with cuts a little less exact."""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

from .. import chat, voice
from .paths import ReelError
from .speak import script_lines

WORKER = Path(__file__).with_name("whisper_worker.py")


def whisper(home: Path, mode: str, audio: Path, out: Path, *extra: str) -> list[dict]:
    python, _ = voice._paths(chat.Context(home).settings, home)
    if not python.is_file():
        raise ReelError(f"the studio's voice environment is missing ({python}): run orchestrator/studio/install.sh --omnivoice")
    done = subprocess.run([str(python), str(WORKER), mode, str(audio), str(out), *extra], capture_output=True, text=True,
                          cwd=WORKER.parent)
    if done.returncode:
        raise ReelError(f"whisper {mode} failed: " + ((done.stderr or "").strip().splitlines() or ["no error text"])[-1])
    return json.loads(out.read_text(encoding="utf-8"))


def _norm(w: str) -> str:
    return re.sub(r"[^a-z0-9']", "", w.lower())


def tokens(lines: list[dict]) -> list[dict]:
    """The script's words in order: [{w, line, i}]."""
    return [{"w": w, "line": ln["id"], "i": i} for ln in lines for i, w in enumerate(ln["text"].split())]


def pair(toks: list[dict], heard: list[dict]) -> list[dict] | None:
    """Aligned words onto the script's words, or None when they are not the same words."""
    if len(heard) != len(toks) or any(_norm(a["w"]) != _norm(h["w"]) for a, h in zip(toks, heard)):
        return None
    return [{"w": a["w"], "t": h["t"], "e": h["e"], "line": a["line"], "i": a["i"]} for a, h in zip(toks, heard)]


def spread(lines: list[dict], spans: list[tuple[float, float]] | None, seconds: float) -> list[dict]:
    """Fallback: each line over its span (or all lines over the recording by length), words by their length."""
    if not spans or len(spans) != len(lines):
        sizes = [len(ln["text"]) for ln in lines]
        total, at, spans = sum(sizes) or 1, 0.0, []
        for n in sizes:
            spans.append((at, at + seconds * n / total))
            at += seconds * n / total
    out = []
    for ln, (a, b) in zip(lines, spans):
        ws = ln["text"].split()
        sizes = [len(w) + 1 for w in ws]
        total, at = sum(sizes), a
        for i, (w, n) in enumerate(zip(ws, sizes)):
            d = (b - a) * n / total
            out.append({"w": w, "t": round(at, 3), "e": round(at + d, 3), "line": ln["id"], "i": i})
            at += d
    return out


def _seconds(audio: Path) -> float:
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(audio)],
                                capture_output=True, text=True, check=True).stdout)


def make(home: Path, reel: Path) -> list[dict]:
    audio, lines = reel / "audio", script_lines(reel)
    toks = tokens(lines)
    text = audio / "script.align.txt"
    text.write_text("\n".join(ln["text"].strip() for ln in lines), encoding="utf-8")
    words, why = None, ""
    try:
        words = pair(toks, whisper(home, "align", audio / "vo.wav", audio / "words.aligned.json", str(text)))
        why = "" if words else "the aligned words are not the script's words"
    except (ReelError, OSError, ValueError) as exc:
        why = str(exc)
    if words is None:
        spans = None
        if (audio / "lines.json").is_file():
            spans = [(x["start"], x["end"]) for x in json.loads((audio / "lines.json").read_text(encoding="utf-8"))]
        words = spread(lines, spans, _seconds(audio / "vo.wav"))
        print(f"⚠️ alignment did not work ({why}): word times spread over "
              + ("each line's span" if spans and len(spans) == len(lines) else "the recording") + " by length", file=sys.stderr)
    (audio / "words.json").write_text(json.dumps(words), encoding="utf-8")
    return words
