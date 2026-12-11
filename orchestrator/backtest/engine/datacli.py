"""``run_data.py <data dir> <command> …``: the data jobs Hermes starts in the engine's venv. Prints one
JSON object (``{"ok": true, …}`` or ``{"ok": false, "error": "…"}``).

- ``ensure <spec.json>``          what a job's dates need (Hugging Face, bhavcopy, verification), on demand
- ``status``                      what is stored
- ``capture NIFTY SENSEX``        Fyers: today's 1-minute bars of live contracts near the money (daily, after close)
- ``gap NIFTY``                   Fyers: index bars since the stored data ends, and queue the expired contracts
- ``expired``                     Fyers: spend today's 10 expired-contract requests on the queue
- ``greeks NIFTY SENSEX``         IV and Greeks for every stored expiry that lacks them (one-off backfill)
Fyers needs ``FYERS_APP_ID`` and ``FYERS_ACCESS_TOKEN`` in the environment (Hermes passes them).
"""

from __future__ import annotations

import json
import os
import sys
from datetime import date
from pathlib import Path

from . import datasync
from .store import Store


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    store, command, rest = Store(Path(args[0])), args[1], args[2:]
    store.root.mkdir(parents=True, exist_ok=True)
    try:
        if command == "ensure":
            spec = json.loads(Path(rest[0]).read_text(encoding="utf-8"))
            out = datasync.ensure(store, spec, keep_stock_options=os.environ.get("KEEP_STOCK_OPTIONS") == "1")
        elif command == "status":
            out = datasync.status(store)
        elif command == "greeks":
            out = {"greeks": [datasync.greeks_all(store, s.upper()) for s in rest]}
        elif command in ("capture", "gap", "expired"):
            fy = datasync.Fyers(os.environ.get("FYERS_APP_ID", ""), os.environ.get("FYERS_ACCESS_TOKEN", ""))
            today = date.fromisoformat(os.environ["TODAY"]) if os.environ.get("TODAY") else date.today()
            if command == "capture":
                width = int(os.environ.get("FYERS_WIDTH", "20"))
                out = {"captured": [datasync.capture(store, fy, s.upper(), today, width=width) for s in rest]}
            elif command == "gap":
                out = {"gap": [datasync.fyers_gap(store, fy, s.upper(), today) for s in rest]}
            else:
                out = datasync.fill_expired(store, fy)
        else:
            raise datasync.SyncError(f"unknown command {command}")
    except (datasync.SyncError, OSError, ValueError, KeyError) as exc:
        print(json.dumps({"ok": False, "error": f"{exc.__class__.__name__}: {exc}"[:600]}))
        return 1
    print(json.dumps({"ok": True, **out}, default=str))
    return 0
