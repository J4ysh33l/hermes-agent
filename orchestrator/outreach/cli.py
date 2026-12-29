"""``python -m orchestrator.outreach draft <words>``.

What Hermes' agent runs for "tell Priya…" / "set up 1:1s…" / "#dev-logs: <text>": saves a plan and
prints it. There is no command that sends, because the agent can run this one without asking you;
you approve in Telegram with /slack yes or /meet yes.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from . import chat


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m orchestrator.outreach")
    parser.add_argument("--state-dir", type=Path, default=None, help="default: $HERMES_HOME/brief")
    parser.add_argument("command", choices=["draft"])
    parser.add_argument("words", nargs="+")
    args = parser.parse_args(argv)
    print(chat.draft(" ".join(args.words), args.state_dir))
    return 0


if __name__ == "__main__":
    sys.exit(main())
