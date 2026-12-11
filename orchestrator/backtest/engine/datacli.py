"""``run_data.py <data dir> <command> …``: the data jobs Hermes starts in the engine's venv. Prints one
JSON object (``{"ok": true, …}`` or ``{"ok": false, "error": "…"}``).

- ``ensure <spec.json>``          what a job's dates need (Hugging Face, bhavcopy, verification), on demand
- ``status``                      what is stored
- ``capture NIFTY SENSEX``        Fyers: today's 1-minute bars of live contracts near the money (daily, after close)
- ``gap NIFTY``                   Fyers: index bars since the stored data ends, and queue the expired contracts
- ``expired``                     Fyers: spend today's 10 expired-contract requests on the queue
- ``greeks NIFTY SENSEX``         IV and Greeks for every stored expiry that lacks them (one-off backfill)
- ``momentum-paper <state.json>`` momentum: bring the paper portfolio up to date; on a month's first weekday, the orders
                                  (fetches the missing stock and index days first; ``TODAY`` sets the day)
- ``momentum-test <job.json>``    momentum: backtest {params, start, end, out} → stats; equity.png and equity.csv in out
Fyers needs ``FYERS_APP_ID`` and ``FYERS_ACCESS_TOKEN`` in the environment (Hermes passes them).
"""

from __future__ import annotations

import json
import os
import sys
from datetime import date
from pathlib import Path

import pandas as pd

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
        elif command in ("momentum-paper", "momentum-test"):
            from datetime import timedelta
            from . import momentum
            today = date.fromisoformat(os.environ["TODAY"]) if os.environ.get("TODAY") else date.today()
            job = json.loads(Path(rest[0]).read_text(encoding="utf-8"))
            if command == "momentum-paper":
                p = momentum.Params.of(job["params"])
                warm = timedelta(days=int((p.lookback + p.value_days + 60) * 1.5))
                fetched = datasync.ensure_stocks(store, today - warm, today - timedelta(days=1)) if os.environ.get("NO_FETCH") != "1" else {}
                result = momentum.paper(store, job, today)
                Path(rest[0]).write_text(json.dumps(job), encoding="utf-8")
                out = {**result, "fetched": {k: v.get("downloaded") for k, v in fetched.items()}}
            else:
                p = momentum.Params.of(job.get("params"))
                start, end = date.fromisoformat(job["start"]), date.fromisoformat(job.get("end") or (today - timedelta(days=1)).isoformat())
                warm = timedelta(days=int((p.lookback + p.value_days + 60) * 1.5))
                if os.environ.get("NO_FETCH") != "1":
                    datasync.ensure_stocks(store, start - warm, end)
                res = momentum.backtest(store, p, start, end)
                folder = Path(job["out"])
                folder.mkdir(parents=True, exist_ok=True)
                frame = pd.DataFrame({"equity": res["equity"], "nifty": res["nifty"]})
                frame.to_csv(folder / "equity.csv", index_label="day")
                from . import report
                chart = pd.DataFrame({"equity": res["equity"], "spot": res["nifty"]})
                chart.index = [x.date() for x in chart.index]
                report.chart(chart, p.capital, f"Momentum: top {p.holdings} of {p.universe}, {p.lookback}d, {p.filter}",
                             folder / "equity.png")
                pd.DataFrame(res["trades"]).to_csv(folder / "trades.csv", index=False)
                out = {"stats": res["stats"], "nifty": res["nifty_stats"]}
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
