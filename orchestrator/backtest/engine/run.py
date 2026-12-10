"""One backtest job, run inside the sandbox: ``run_job.py <job dir> <data dir>``.

Reads ``spec.json`` and ``strategy.py`` (and ``combine/daily.csv`` + ``combine/spec.json`` when the spec
says ``combine_with``); writes ``out/``: ``metrics.json`` (what Hermes and the AI read), ``daily.csv``,
``trips.csv``, ``fills.csv``, ``equity.png``, ``log.txt``; on failure ``error.txt`` (the trimmed
traceback the AI gets back to fix) and exit code 1.
"""

from __future__ import annotations

import importlib.util
import json
import sys
import time
import traceback
from datetime import date
from pathlib import Path

import pandas as pd

from . import VERSION, checks, metrics, report
from .costs import Costs
from .sim import Daily, Intraday, StrategyError
from .store import Store

QUALITY_FLOOR = 0.75  # an expiry whose checked days match the bhavcopy less than this is flagged
EXTREMES_FLOOR = 0.85  # below this share of matching daily highs/lows, stop-loss results are flagged


def load_strategy(path: Path):
    problems = checks.static(path.read_text(encoding="utf-8"))
    if problems:
        raise StrategyError("strategy.py failed the checks:\n- " + "\n- ".join(problems))
    spec = importlib.util.spec_from_file_location("strategy", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _day(value) -> date | None:
    return date.fromisoformat(str(value)) if value else None


def data_warnings(store: Store, spec: dict, start: date, end: date) -> list[str]:
    if spec.get("mode", "intraday") != "intraday":
        return []
    symbol = str(spec["underlying"]).upper()
    quality = store.quality(symbol)
    low = [e for e, q in quality.items() if start.isoformat() <= e <= end.isoformat()
           and q.get("score") is not None and q["score"] < QUALITY_FLOOR]
    out = [f"{len(low)} expiries scored under {QUALITY_FLOOR:.0%} against the bhavcopy: {', '.join(sorted(low)[:6])}"] if low else []
    opens = [q["open"] for e, q in quality.items() if start.isoformat() <= e <= end.isoformat() and q.get("open") is not None]
    checked = [q for e, q in quality.items() if start.isoformat() <= e <= end.isoformat() and q.get("high") is not None]
    if checked:
        high = sum(q["high"] for q in checked) / len(checked)
        low = sum(q["low"] for q in checked) / len(checked)
        if min(high, low) < EXTREMES_FLOOR:
            out.append(f"the 1-minute bars reach NSE's daily high on {100 * high:.0f}% and its low on {100 * low:.0f}% of "
                       "near-the-money contract-days: brief price spikes are partly missing, so stop-losses on short options "
                       "trigger less often here than live (results lean optimistic for option sellers)")
    if opens and sum(opens) / len(opens) < 0.8 and str(spec.get("timeframe", "1min")) in ("1min", "2min", "3min"):
        out.append(f"the 09:15 bar matches NSE's opening price on only {100 * sum(opens) / len(opens):.0f}% of contract-days: "
                   "entries or stops in the first minutes are less reliable than later ones")
    return out


def run(job: Path, data: Path) -> dict:
    started = time.monotonic()
    spec = json.loads((job / "spec.json").read_text(encoding="utf-8"))
    module = load_strategy(job / "strategy.py")
    params = {**getattr(module, "PARAMS", {}), **(spec.get("params") or {})}
    spec = {**spec, "params": params}
    store, costs = Store(data), Costs()
    start, end = _day(spec["start"]), _day(spec["end"])
    oos = _day(spec.get("oos_from"))
    mode = spec.get("mode", "intraday")
    sim_class = {"intraday": Intraday, "daily": Daily}.get(mode)
    if sim_class is None:
        raise StrategyError(f"mode {mode!r}: intraday or daily")
    result = sim_class(spec, store, costs, module.Strategy()).run(start, end)
    capital = float(spec.get("capital", 500000))
    numbers = metrics.split(result.daily, result.trips, capital, oos)
    result.info["data_warnings"] = data_warnings(store, spec, start, end)
    out = job / "out"
    out.mkdir(exist_ok=True)
    combo = None
    other = job / "combine" / "daily.csv"
    if other.is_file():
        o = pd.read_csv(other, index_col="day", parse_dates=False)
        o.index = [date.fromisoformat(d) for d in o.index]
        o_spec = json.loads((job / "combine" / "spec.json").read_text(encoding="utf-8"))
        combo = metrics.combined(result.daily, o, capital, float(o_spec.get("capital", capital)))
    warnings = checks.after(numbers, result.info, spec)
    payload = {"engine": VERSION, "name": spec.get("name", ""), "mode": mode, "spec": spec, "metrics": numbers,
               "warnings": warnings, "info": result.info, "combined": combo,
               "seconds": round(time.monotonic() - started, 1)}
    (out / "metrics.json").write_text(json.dumps(payload, indent=1, default=str), encoding="utf-8")
    result.daily.to_csv(out / "daily.csv", index_label="day")
    pd.DataFrame(result.trips).to_csv(out / "trips.csv", index=False)
    pd.DataFrame(result.fills).to_csv(out / "fills.csv", index=False)
    (out / "log.txt").write_text("\n".join(result.log), encoding="utf-8")
    report.chart(result.daily, capital, spec.get("name") or "Backtest", out / "equity.png", oos,
                 str(spec.get("benchmark", "NIFTY")))
    return payload


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    job, data = Path(args[0]), Path(args[1])
    out = job / "out"
    out.mkdir(exist_ok=True)
    try:
        run(job, data)
    except Exception as exc:  # noqa: BLE001 - every failure goes back to the AI as text
        lines = traceback.format_exception(exc)
        text = "".join(lines)
        if len(text) > 4000:
            text = text[:1000] + "\n…\n" + text[-3000:]
        (out / "error.txt").write_text(text, encoding="utf-8")
        print(text, file=sys.stderr)
        return 1
    return 0
