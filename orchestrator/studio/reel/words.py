"""Word times for captions and cuts: Whisper on audio/vo.wav, then each heard word is paired with the script's
own word in order, so captions keep the script's spelling and punctuation (was words.py + a hand step).

Phase 0 keeps the old pairing (by position). It needs as many heard words as script words; a number written as
digits but spoken as words ("300" / "three hundred") is joined back first. Anything else that does not pair up
is refused with both lists, so it is never silently off by one."""

from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path

from .. import chat, voice
from .paths import ReelError

WORKER = Path(__file__).with_name("whisper_worker.py")
NUMBER_WORDS = {"zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven",
                "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
                "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety", "hundred",
                "thousand", "million"}


def whisper(home: Path, mode: str, audio: Path, out: Path) -> list[dict]:
    python, _ = voice._paths(chat.Context(home).settings, home)
    if not python.is_file():
        raise ReelError(f"the studio's voice environment is missing ({python}): run orchestrator/studio/install.sh --omnivoice")
    subprocess.run([str(python), str(WORKER), mode, str(audio), str(out)], check=True, capture_output=True)
    return json.loads(out.read_text(encoding="utf-8"))


def _norm(w: str) -> str:
    return re.sub(r"[^a-z0-9']", "", w.lower())


def pair(script: str, heard: list[dict]) -> list[dict]:
    """[{w: script word, t: heard start}] in order."""
    tokens = script.split()
    if len(heard) != len(tokens):  # e.g. "300" heard as "three hundred": keep the first of the run
        merged, i = [], 0
        for tok in tokens:
            if i >= len(heard):
                break
            merged.append(heard[i])
            i += 1
            if re.fullmatch(r"\d[\d,]*", _norm(tok)) and not re.fullmatch(r"\d[\d,]*", _norm(heard[i - 1]["w"])):
                while i < len(heard) and _norm(heard[i]["w"]) in NUMBER_WORDS:
                    i += 1
        heard = merged if i == len(heard) else heard
    if len(heard) != len(tokens):
        raise ReelError(f"Whisper heard {len(heard)} words, the script has {len(tokens)}:\n heard:  "
                        + " ".join(h["w"] for h in heard) + "\n script: " + " ".join(tokens))
    return [{"w": tok, "t": h["t"]} for tok, h in zip(tokens, heard)]


def make(home: Path, reel: Path) -> list[dict]:
    audio = reel / "audio"
    heard = whisper(home, "words", audio / "vo.wav", audio / "words.whisper.json")
    words = pair((reel / "script.txt").read_text(encoding="utf-8"), heard)
    (audio / "words.json").write_text(json.dumps(words), encoding="utf-8")
    return words
