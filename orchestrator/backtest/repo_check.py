"""``python3 tools/backtest/check.py <stage> <folder>`` in the handoff repo: Claude checks its answer
before handing it in. Written there by Hermes with ``specs.py`` and the engine's ``checks.py``; do not
edit. Standard library only. Prints OK, or the problems (exit 1)."""

import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import checks  # noqa: E402
import specs  # noqa: E402


def problems(stage, folder):
    def read(name):
        path = os.path.join(folder, name)
        if not os.path.isfile(path):
            return None
        with open(path, encoding="utf-8") as fh:
            return fh.read()

    if stage == "clarify":
        text = read("answer.json")
        if text is None:
            return ["answer.json is missing"]
        try:
            return specs.check_clarify(json.loads(text))
        except ValueError as exc:
            return [f"answer.json is not JSON: {exc}"]
    if stage == "spec":
        found = []
        research, text = read("research.md"), read("spec.json")
        if not (research or "").strip():
            found.append("research.md is missing or empty")
        if text is None:
            return found + ["spec.json is missing"]
        try:
            spec = json.loads(text)
        except ValueError as exc:
            return found + [f"spec.json is not JSON: {exc}"]
        return found + specs.check_spec(spec)[1]
    if stage == "code":
        text = read("strategy.py")
        return ["strategy.py is missing"] if text is None else checks.static(text)
    if stage == "summary":
        text = read("summary.md") or ""
        return [] if 50 <= len(text.strip()) <= 2500 else ["summary.md: 50 to 2,500 characters"]
    return [f"unknown stage {stage}"]


if __name__ == "__main__":
    found = problems(sys.argv[1], sys.argv[2])
    print("\n".join(found) if found else "OK")
    sys.exit(1 if found else 0)
