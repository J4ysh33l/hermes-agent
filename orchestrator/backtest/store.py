"""The backtest jobs: ``$HERMES_HOME/backtest/jobs.json`` (0600). Each job, under its number: your idea,
the questions and your answers, the research, the spec, the strategy code, where each AI step ran
(Claude or Gemini), the run's numbers and Claude's/Gemini's summary. The run's files live in
``<backtest.root>/jobs/bt-<number>/``."""

from __future__ import annotations

import json
import os
from pathlib import Path

STATES = ("clarify", "answer", "spec", "approve", "code", "run", "summary", "done", "failed", "cancelled")
OPEN = ("clarify", "answer", "spec", "approve", "code", "run", "summary")


class Store:
    def __init__(self, home: Path) -> None:
        self.path = home / "backtest" / "jobs.json"
        self.data = json.loads(self.path.read_text(encoding="utf-8")) if self.path.is_file() else {}
        self.jobs: dict[str, dict] = self.data.setdefault("jobs", {})

    def save(self) -> None:
        self.path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        tmp = self.path.with_suffix(".tmp")
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump(self.data, fh, ensure_ascii=False, indent=1)
        tmp.replace(self.path)

    def add(self, idea: str, now: str) -> str:
        number = str(self.data.get("next", 1))
        self.data["next"] = int(number) + 1
        self.jobs[number] = {"idea": idea, "created": now, "state": "clarify", "rounds": [], "research": "",
                             "sources": [], "spec": None, "strategy": "", "fixes": 0, "ask": None, "proc": None,
                             "data": None, "metrics": None, "summary": "", "steps": [], "error": "",
                             "change": "", "combine_with": ""}
        return number

    def get(self, number: str) -> dict | None:
        return self.jobs.get(str(number).strip().lstrip("#"))

    def open_jobs(self) -> list[tuple[str, dict]]:
        return [(n, j) for n, j in self.jobs.items() if j["state"] in OPEN]


def run_id(number: str) -> str:
    """The job's folder name under ``<root>/jobs`` (what the sandbox wrapper accepts)."""
    return f"bt-{int(number)}"
