"""``python -m orchestrator.backtest run`` (the ``backtest`` cron, every 2 minutes): collects the AI's answers,
the data downloads and the runs; prints nothing when nothing changed, so the cron sends nothing.
``python -m orchestrator.backtest capture`` (the ``backtest-capture`` cron, weekdays after the close):
Fyers' 1-minute bars of today's live contracts, then today's 10 expired-contract requests on the queue;
silent when it worked. ``python -m orchestrator.backtest momentum`` (the ``backtest-momentum`` cron, weekdays 08:40):
the paper momentum portfolio, with the orders on a month's first trading day. ``install-lib <dir>`` copies the engine (install.sh). Anything else is /backtest."""

from __future__ import annotations

import sys
from pathlib import Path

from orchestrator.brief.store import default_state_dir

from . import chat, work
from .fyers import FyersAuth, NeedLogin
from .sandbox import install_lib


def capture(ctx: work.Context) -> str:
    auth = FyersAuth(ctx.http, ctx.secrets)
    if not auth.ready:
        return ""  # Fyers not set up: nothing to capture, nothing to say
    today = work.today(ctx)
    if today.weekday() >= 5:
        return ""
    try:
        token = auth.token(today)
    except NeedLogin as exc:
        return f"⚠️ Backtest data: today's Fyers capture was skipped: {exc}"
    env = {"FYERS_APP_ID": auth.app_id, "FYERS_ACCESS_TOKEN": token, "FYERS_WIDTH": str(ctx.settings.fyers_width)}
    out = []
    got = ctx.runner.data("capture", *ctx.settings.fyers_symbols, env=env, timeout=3600)
    if not got.get("ok"):
        out.append(f"⚠️ Backtest data: the Fyers capture failed: {got.get('error')}")
    filled = ctx.runner.data("expired", env=env, timeout=1800)
    if not filled.get("ok"):
        out.append(f"⚠️ Backtest data: the expired-contract fill failed: {filled.get('error')}")
    elif filled.get("fetched") and filled.get("waiting") == 0:
        out.append("✅ Backtest data: the Aug 2026 → today gap is filled from Fyers.")
    return "\n".join(out)


def main(argv: list[str] | None = None) -> int:
    words = sys.argv[1:] if argv is None else argv
    if words[:1] == ["install-lib"]:
        print(install_lib(Path(words[1])))
        return 0
    home = default_state_dir().parent
    if words in (["run"], ["capture"], ["momentum"]):
        from . import paper
        ctx = work.context(home)
        lock = {"run": ".lock", "capture": ".capture-lock", "momentum": ".momentum-lock"}[words[0]]  # long jobs never block /backtest
        job = {"run": work.tick, "capture": capture, "momentum": paper.tick}[words[0]]
        with work.one_at_a_time(home, lock) as mine:
            text = job(ctx) if mine else ""
    else:
        text = chat.handle(" ".join(words), home)
    if text:
        print(text)
    return 0
