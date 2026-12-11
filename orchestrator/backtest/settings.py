"""The ``backtest:`` section of ``$HERMES_HOME/brief/brief.yaml`` → frozen Settings."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml

from orchestrator.brief.settings import EXAMPLE

UNDERLYINGS = ("NIFTY", "SENSEX", "BANKNIFTY")
TIME_LIMITS = (600, 1800, 3600)


@dataclass(frozen=True)
class Settings:
    claude: bool = True  # Claude (through the handoff repo) first; Gemini when Claude can't
    handoff_repo: str = ""  # "" = notes.handoff_repo
    claude_wait_minutes: int = 20  # no answer by then → Gemini takes that step (questions, research, summary)
    code_wait_minutes: int = 30  # the same for writing the strategy
    models: tuple[str, ...] = ("gemini-3.1-flash-lite", "gemini-3.5-flash-lite", "gemma-4-31b-it")  # free tier, in turn
    search_models: tuple[str, ...] = ("gemini-3.1-flash-lite", "gemini-2.5-flash")  # research with Google Search
    root: str = "/var/lib/hermes-backtest"  # data/ and jobs/
    lib: str = "/opt/hermes-backtest/lib"  # the engine (install.sh copies it there)
    python: str = "/opt/hermes-backtest/venv/bin/python"
    sandbox: bool = True  # off only on a development machine with no secrets
    time_limit: int = 600  # seconds a backtest may run (600, 1800 or 3600)
    max_rounds: int = 3  # rounds of questions before the spec
    max_fixes: int = 2  # times a failing strategy goes back to be fixed
    capital: int = 500000  # rupees, when the strategy does not say
    fyers_symbols: tuple[str, ...] = ("NIFTY", "SENSEX")  # captured daily after the close
    fyers_width: int = 20  # strikes either side of the day's range captured
    keep_stock_options: bool = False  # bhavcopy: stock options are most of the rows; strategies here don't use them
    momentum_capital: int = 250000  # the paper momentum portfolio (/backtest momentum): rupees
    momentum_holdings: int = 10
    momentum_universe: int = 100  # the most traded stocks it picks from
    momentum_lookback: int = 252  # trading days of return behind the score
    momentum_filter: str = "sma200"  # invested only while NIFTY is above its 200-day (sma100: 100-day; none) average


def parse(raw: dict[str, Any]) -> Settings:
    section = raw.get("backtest") or {}
    base = Settings()
    unknown = set(section) - set(Settings.__dataclass_fields__)
    if unknown:
        raise ValueError(f"brief.yaml: unknown key {min(unknown)!r} under backtest")
    limit = int(section.get("time_limit", base.time_limit))
    if limit not in TIME_LIMITS:
        raise ValueError(f"brief.yaml: backtest.time_limit must be one of {TIME_LIMITS}")

    def words(key: str) -> tuple[str, ...]:
        value = section.get(key, getattr(base, key))
        return tuple(str(v) for v in ([value] if isinstance(value, str) else value))

    return Settings(
        claude=bool(section.get("claude", base.claude)),
        handoff_repo=str(section.get("handoff_repo") or (raw.get("notes") or {}).get("handoff_repo") or ""),
        claude_wait_minutes=int(section.get("claude_wait_minutes", base.claude_wait_minutes)),
        code_wait_minutes=int(section.get("code_wait_minutes", base.code_wait_minutes)),
        models=words("models"), search_models=words("search_models"),
        root=str(section.get("root", base.root)), lib=str(section.get("lib", base.lib)),
        python=str(section.get("python", base.python)), sandbox=bool(section.get("sandbox", base.sandbox)),
        time_limit=limit, max_rounds=int(section.get("max_rounds", base.max_rounds)),
        max_fixes=int(section.get("max_fixes", base.max_fixes)), capital=int(section.get("capital", base.capital)),
        fyers_symbols=tuple(s.upper() for s in words("fyers_symbols")),
        fyers_width=int(section.get("fyers_width", base.fyers_width)),
        keep_stock_options=bool(section.get("keep_stock_options", base.keep_stock_options)),
        momentum_capital=int(section.get("momentum_capital", base.momentum_capital)),
        momentum_holdings=int(section.get("momentum_holdings", base.momentum_holdings)),
        momentum_universe=int(section.get("momentum_universe", base.momentum_universe)),
        momentum_lookback=int(section.get("momentum_lookback", base.momentum_lookback)),
        momentum_filter=str(section.get("momentum_filter", base.momentum_filter)),
    )


def load(state_dir: Path) -> Settings:
    """``state_dir`` is ``$HERMES_HOME/brief`` (where brief.yaml lives)."""
    path = state_dir / "brief.yaml"
    raw = yaml.safe_load((path if path.is_file() else EXAMPLE).read_text(encoding="utf-8")) or {}
    return parse(raw)
