"""The momentum strategy, ready-made (``engine/momentum.py`` holds the rules): a paper portfolio you can follow, its
monthly orders on Telegram, and backtests of it with your own settings. Paper only: nothing reaches a broker.

- ``/backtest momentum start [capital]``  begin the paper portfolio (default backtest.momentum_capital)
- the ``backtest-momentum`` cron (weekdays 08:40 IST): brings the portfolio up to yesterday's close and, on the first
  trading day of a month, sends the orders for the open (sell / buy / keep, with share counts); silent otherwise
- ``/backtest momentum``  where it stands: value against NIFTY since the start, holdings, the last orders
- ``/backtest momentum test [holdings=10 universe=100 lookback=252 filter=sma200 score=risk_adj from=2020-07-01]``
  the same rules over history, in the background; the chart and the numbers come when it ends
The state lives in ``$HERMES_HOME/backtest/momentum.json``. Data (NSE bhavcopy and index closes) is fetched only for the
days missing; the first time that is ~1.5 years of days (≈ 20-40 minutes).
"""

from __future__ import annotations

import json
import os
import re
import time
from datetime import date, timedelta
from pathlib import Path

from . import procs
from .sandbox import _bare_env

KEYS = {"holdings": int, "universe": int, "lookback": int, "skip": int, "filter": str, "score": str, "capital": float}
ARG = re.compile(r"(\w+)=([\w.\-]+)")


def state_path(ctx) -> Path:
    return ctx.home / "backtest" / "momentum.json"


def params(ctx, overrides: dict | None = None) -> dict:
    s = ctx.settings
    p = {"capital": s.momentum_capital, "holdings": s.momentum_holdings, "universe": s.momentum_universe,
         "lookback": s.momentum_lookback, "filter": s.momentum_filter, "score": "risk_adj"}
    return {**p, **(overrides or {})}


def _load(ctx) -> dict | None:
    path = state_path(ctx)
    return json.loads(path.read_text(encoding="utf-8")) if path.is_file() else None


def _save(ctx, state: dict) -> None:
    path = state_path(ctx)
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(state), encoding="utf-8")
    os.replace(tmp, path)


def rupees(x: float) -> str:
    return f"{'-' if x < 0 else ''}₹{abs(x):,.0f}"


def start(ctx, words: str) -> str:
    if _load(ctx) and "again" not in words:
        return "A paper momentum portfolio is already running: /backtest momentum · start over: /backtest momentum start again"
    found = re.search(r"\d[\d,]*", words.replace("again", ""))
    capital = float(found.group(0).replace(",", "")) if found else float(ctx.settings.momentum_capital)
    if not 20000 <= capital <= 10_000_000:
        return "Capital between ₹20,000 and ₹1 crore."
    today = ctx.local.date()
    state = {"params": params(ctx, {"capital": capital}), "started": today.isoformat(), "cash": capital, "holdings": {},
             "pending": None, "processed": None, "rebalanced": None, "history": [], "trades": []}
    _save(ctx, state)
    first = today if today.day <= 7 and today.weekday() < 5 else (today.replace(day=1) + timedelta(days=32)).replace(day=1)
    return (f"📈 Paper momentum portfolio started with {rupees(capital)}: top {state['params']['holdings']} of the "
            f"{state['params']['universe']} most traded NSE stocks by 12-month risk-adjusted return, monthly, only while NIFTY "
            f"is above its 200-day average. Orders come on the first trading day of each month (next: around {first:%-d %b}), "
            "at 08:40. Paper only: nothing reaches your broker.")


def tick(ctx) -> str:
    """The morning cron: update the paper portfolio; the orders on a rebalance day; "" otherwise."""
    state = _load(ctx)
    if state is None:
        return ""
    today = ctx.local.date()
    if today.weekday() >= 5:
        return ""
    got = ctx.runner.data("momentum-paper", str(state_path(ctx)), env={"TODAY": today.isoformat()}, timeout=5400)
    if not got.get("ok"):
        return f"⚠️ Momentum: the update failed: {got.get('error', '')[:300]}"
    state = _load(ctx)
    return orders(state, got) if got.get("signals") else ""


def orders(state: dict, got: dict) -> str:
    s = got["signals"]
    lines = [f"📈 **Momentum: orders for the open of {s['for']}** (from the closes of {s['based_on']})", s["why"]["market"]]
    if s["sell"]:
        lines.append("SELL: " + " · ".join(f"{x['symbol']} {x['shares']} sh (last ₹{x['last']:,.2f})" for x in s["sell"]))
    if s["buy"]:
        lines.append("BUY: " + " · ".join(f"{x['symbol']} ~{x['approx_shares']} sh (last ₹{x['last']:,.2f})" for x in s["buy"]))
    if s["keep"]:
        lines.append("KEEP: " + ", ".join(s["keep"]))
    if not (s["sell"] or s["buy"]):
        lines.append("No changes this month.")
    lines.append(summary_line(state))
    lines.append("Paper only: nothing was sent to your broker. Share counts are for equal slots at yesterday's close.")
    return "\n".join(lines)


def summary_line(state: dict) -> str:
    h = state.get("history") or []
    cap = state["params"]["capital"]
    if not h:
        return f"Paper portfolio: {rupees(cap)} (no trading days yet)"
    value, n0, n1 = h[-1][1], h[0][2], h[-1][2]
    vs = f"; NIFTY {100 * (n1 / n0 - 1):+.1f}%" if n0 and n1 and n0 == n0 and n1 == n1 else ""
    return f"Paper portfolio: {rupees(value)} ({100 * (value / cap - 1):+.1f}% since {state['started']}{vs})"


def status(ctx) -> str:
    state = _load(ctx)
    if state is None:
        return "No paper momentum portfolio yet: /backtest momentum start [capital]"
    lines = [f"📈 **Momentum (paper)** — {summary_line(state)}"]
    if state["holdings"]:
        lines.append("Holding: " + " · ".join(f"{s} {h['shares']} sh since {h['since']}" for s, h in sorted(state["holdings"].items())))
    else:
        lines.append(f"Holding: nothing; cash {rupees(state['cash'])}")
    if state.get("pending"):
        p = state["pending"]
        lines.append(f"Orders waiting for the {p['for']} open: sell {', '.join(p['sell']) or '—'}; buy {', '.join(p['buy']) or '—'}")
    closed = [t for t in state.get("trades", []) if t["side"] == "sell"]
    if closed:
        wins = [t for t in closed if t["pnl"] > 0]
        lines.append(f"Closed trades: {len(closed)}, {100 * len(wins) / len(closed):.0f}% winners, "
                     f"net {rupees(sum(t['pnl'] for t in closed))}")
    lines.append(f"Updated to {state.get('processed') or '—'} · settings: " +
                 ", ".join(f"{k} {v}" for k, v in state["params"].items() if k != "capital"))
    return "\n".join(lines)


def stop(ctx) -> str:
    path = state_path(ctx)
    if not path.is_file():
        return "No paper momentum portfolio is running."
    state = _load(ctx)
    os.replace(path, path.with_name(f"momentum-stopped-{ctx.local:%Y%m%d-%H%M%S}.json"))
    return f"Paper momentum stopped. {summary_line(state)}"


def test(ctx, words: str) -> str:
    """A backtest of the rules with your settings, in the background (the cron sends the result)."""
    overrides, problems = {}, []
    start_day = "2020-07-01"
    for key, value in ARG.findall(words):
        key = key.lower()
        if key == "from":
            start_day = value
        elif key in KEYS:
            try:
                overrides[key] = KEYS[key](value)
            except ValueError:
                problems.append(f"{key}={value}")
        else:
            problems.append(key)
    if problems:
        return f"Unknown or bad: {', '.join(problems)}. Use holdings, universe, lookback, skip, filter, score, capital, from."
    store = ctx.store
    if store.data.get("momentum_test"):
        return "A momentum backtest is already running; you'll get it when it ends."
    folder = ctx.runner.jobs / f"momentum-{ctx.local:%Y%m%d-%H%M%S}"
    folder.mkdir(parents=True, exist_ok=True)
    job = {"params": params(ctx, overrides), "start": start_day, "end": (ctx.local.date() - timedelta(days=1)).isoformat(),
           "out": str(folder / "out")}
    (folder / "job.json").write_text(json.dumps(job), encoding="utf-8")
    pid = procs.start(ctx.runner.data_command("momentum-test", str(folder / "job.json")), folder, "test", _bare_env())
    store.data["momentum_test"] = {"pid": pid, "folder": str(folder), "started": time.time(), "params": job["params"]}
    return ("🧮 Momentum backtest started (" + ", ".join(f"{k} {v}" for k, v in job["params"].items()) +
            f", from {start_day}). Missing stock data is fetched first; you'll get the chart and the numbers.")


def poll_test(ctx) -> str:
    """For the 2-minute tick: the finished momentum backtest, sent as chart + numbers."""
    t = ctx.store.data.get("momentum_test")
    if not t:
        return ""
    folder = Path(t["folder"])
    ended = procs.poll(folder, "test", t["pid"])
    if ended is None:
        return ""
    ctx.store.data.pop("momentum_test")
    code, log = ended
    last = (log.strip().splitlines() or [""])[-1]
    try:
        got = json.loads(last)
    except ValueError:
        got = {"ok": False, "error": log[-400:] or f"exit {code}"}
    if not got.get("ok"):
        return f"❌ Momentum backtest failed: {got.get('error', '')[:400]}"
    from orchestrator.notes.errors import NotesError
    from orchestrator.notes.telegram import Telegram
    note = ""
    png = folder / "out" / "equity.png"
    try:
        Telegram(ctx.http, ctx.secrets).upload("sendPhoto", "photo", png, "Momentum backtest")
    except (NotesError, OSError) as exc:
        note = f"(chart not sent: {exc}; it is at {png})\n"
    s, n = got["stats"], got["nifty"]
    return note + "\n".join([
        f"🧮 **Momentum backtest** {s['from']} → {s['to']} (" + ", ".join(f"{k} {v}" for k, v in t["params"].items()) + ")",
        f"{rupees(s['start'])} → {rupees(s['end'])} · CAGR {s['cagr_pct']}% · Sharpe {s['sharpe']} · max drawdown {s['max_drawdown_pct']}%",
        f"Trades {s['trades']} · win rate {s['win_rate_pct']}% · R:R {s['rr']} · profit factor {s['profit_factor']}",
        f"NIFTY over the same days: CAGR {n['cagr_pct']}% · Sharpe {n['sharpe']} · max drawdown {n['max_drawdown_pct']}%",
        "Before tax: monthly rotation is mostly short-term gains (20%).",
    ])
