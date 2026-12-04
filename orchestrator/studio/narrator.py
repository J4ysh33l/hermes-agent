"""Narrator profiles: how one voice must sound, kept apart from the page profiles that use it.

Each narrator is a folder ``narrators/<name>/`` with:

- ``voice.md``: the voice described for people and for the script writer: who is speaking, pace, pauses,
  pitch, how each delivery mark is read, examples from the reference clip, and what to avoid. The writer's
  prompt gets its "For the writer" section, so scripts are written for this voice's delivery.
- ``voice.yaml``: the same voice in numbers, which the voice, the clone and the flatness check obey:
  the cloned voice file and the reference clip it came from, the pace, the pauses after a sentence and
  a scene, what each delivery mark does, and the flatness limits (measured on the reference clip).

A page profile picks its narrator with ``voice: narrator: <name>``.
"""

from __future__ import annotations

import random
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Mapping

import yaml

FOLDER = Path(__file__).with_name("narrators")
MARKS = ("punch", "twist", "land", "aside", "list", "quote")  # the delivery marks a script may use


class NarratorError(Exception):
    """A narrator folder that is missing or wrong; the message says which key."""


@dataclass(frozen=True)
class Delivery:
    """What one delivery mark does to a sentence."""
    before: float = 0.0  # extra silence before the sentence, seconds
    after: float = 0.0  # extra silence after it
    speed: float = 1.0  # × the page's speed for the whole sentence
    alone: bool = False  # spoken in its own call, so it gets its own intonation (a punchline lands, falls)


@dataclass(frozen=True)
class Flat:
    """When a voice counts as flat (word-alarm's monotone rule, per 1 s block of voiced speech)."""
    min_range: float = 6.0  # semitones between the 5th and 95th percentile of pitch, over the whole voice
    max_share: float = 0.35  # at most this share of voiced seconds may move less than ``block`` semitones
    block: float = 1.0  # a second whose pitch spread (standard deviation) is under this is flat
    stretch: float = 3.0  # this many flat seconds in a row is a monotone stretch, named in the report
    retries: int = 1  # a flat scene is spoken again (new seed) this many times; the liveliest take is kept


@dataclass(frozen=True)
class Narrator:
    name: str
    description: str
    file: str  # the cloned voice, relative to $HERMES_HOME/studio ("" = the studio's omni_voice)
    wpm: int  # words a minute with pauses (what the writer's word budget uses)
    speaking_wpm: int  # words a minute while speaking (OmniVoice's pace at speed 1.0)
    slack: float  # a scene this far off the speaking pace is spoken again
    sentence: float  # silence after a sentence inside a scene
    question: float  # after a question
    scene: float  # after the last sentence of a scene
    jitter: float  # each pause varies by up to ± this share, so no two gaps are the same length
    delivery: Mapping[str, Delivery]
    flat: Flat
    source: Mapping[str, Any] = field(default_factory=dict)  # the reference clip the voice file was cloned from
    reference: Mapping[str, Any] = field(default_factory=dict)  # what the reference clip measured
    guide: str = ""  # voice.md
    clone_to: str = ""  # where clone --narrator writes ("" = file): a re-clone that does not replace the voice in use

    def writer_guide(self) -> str:
        """voice.md's "For the writer" section: how to write for this voice and when to use each mark."""
        match = re.search(r"^## For the writer\s*\n(.*?)(?=^## |\Z)", self.guide, re.MULTILINE | re.DOTALL)
        return (match.group(1) if match else "").strip()

    def pause_after(self, text: str, last_in_scene: bool, seed: int) -> float:
        """The silence after a sentence: by how it ends and where it is, varied a little."""
        base = self.scene if last_in_scene else self.question if text.rstrip().endswith("?") else self.sentence
        rng = random.Random(seed)
        return round(max(0.0, base * (1 + rng.uniform(-self.jitter, self.jitter))), 3)


def _num(raw: Mapping[str, Any], key: str, default: float, low: float, high: float, where: str) -> float:
    value = raw.get(key, default)
    if not isinstance(value, (int, float)) or isinstance(value, bool) or not low <= float(value) <= high:
        raise NarratorError(f"{where}.{key} must be a number from {low:g} to {high:g}")
    return float(value)


def parse(name: str, raw: Mapping[str, Any], guide: str = "") -> Narrator:
    where = f"narrators/{name}/voice.yaml"
    pace = raw.get("pace") or {}
    pauses = raw.get("pauses") or {}
    flat = raw.get("flat") or {}
    marks = raw.get("delivery") or {}
    unknown = set(marks) - set(MARKS)
    if unknown:
        raise NarratorError(f"{where}: unknown delivery mark {min(unknown)!r} (marks: {', '.join(MARKS)})")
    delivery = {}
    for mark in MARKS:
        m = marks.get(mark) or {}
        delivery[mark] = Delivery(_num(m, "before", 0, 0, 2, f"{where} delivery.{mark}"),
                                  _num(m, "after", 0, 0, 2, f"{where} delivery.{mark}"),
                                  _num(m, "speed", 1, 0.7, 1.3, f"{where} delivery.{mark}"), bool(m.get("alone", False)))
    return Narrator(
        name=name, description=str(raw.get("description", "")).strip(), file=str(raw.get("file", "")),
        wpm=int(_num(pace, "wpm", 180, 100, 260, f"{where} pace")),
        speaking_wpm=int(_num(pace, "speaking_wpm", 210, 100, 300, f"{where} pace")),
        slack=_num(pace, "slack", 0.2, 0.05, 0.5, f"{where} pace"),
        sentence=_num(pauses, "sentence", 0.45, 0, 2, f"{where} pauses"),
        question=_num(pauses, "question", 0.5, 0, 2, f"{where} pauses"),
        scene=_num(pauses, "scene", 0.65, 0, 2, f"{where} pauses"),
        jitter=_num(pauses, "jitter", 0.15, 0, 0.5, f"{where} pauses"),
        delivery=delivery,
        flat=Flat(_num(flat, "min_range", 6, 0, 30, f"{where} flat"), _num(flat, "max_share", 0.35, 0, 1, f"{where} flat"),
                  _num(flat, "block", 1.0, 0.2, 4, f"{where} flat"), _num(flat, "stretch", 3, 1, 20, f"{where} flat"),
                  int(_num(flat, "retries", 1, 0, 4, f"{where} flat"))),
        source=dict(raw.get("source") or {}), reference=dict(raw.get("reference") or {}), guide=guide,
        clone_to=str(raw.get("clone_to", "")))


def names(folder: Path = FOLDER) -> list[str]:
    return sorted(p.parent.name for p in folder.glob("*/voice.yaml"))


def load(name: str, folder: Path = FOLDER) -> Narrator:
    where = folder / name
    if not name or not (where / "voice.yaml").is_file():
        raise NarratorError(f"no narrator {name!r} (narrators: {', '.join(names(folder)) or 'none'})")
    raw = yaml.safe_load((where / "voice.yaml").read_text(encoding="utf-8")) or {}
    guide = (where / "voice.md").read_text(encoding="utf-8") if (where / "voice.md").is_file() else ""
    return parse(name, raw, guide)
