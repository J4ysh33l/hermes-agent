"""Checking a spec (the exact test you approve) and the clarify answer. Standard library only: the same
file is copied to the handoff repo (``tools/backtest/specs.py``) so Claude checks its answer before
handing it in, and Hermes checks Gemini's the same way."""

from __future__ import annotations

from datetime import date

MODES = ("intraday", "daily")
UNDERLYINGS = ("NIFTY", "SENSEX", "BANKNIFTY")
TIMEFRAMES = ("1min", "2min", "3min", "5min", "10min", "15min", "25min", "75min")
FIRST_DAY = {"NIFTY": date(2021, 5, 24), "SENSEX": date(2023, 8, 1), "BANKNIFTY": date(2021, 5, 24)}
TEXT_KEYS = ("name", "rules")


def _day(value, key: str, problems: list[str]) -> date | None:
    try:
        return date.fromisoformat(str(value))
    except (TypeError, ValueError):
        problems.append(f"{key}: a date as YYYY-MM-DD")
        return None


def check_spec(spec: dict, today: date | None = None) -> tuple[dict, list[str]]:
    """(the spec, cleaned), problems ([] when it can run)."""
    problems: list[str] = []
    if not isinstance(spec, dict):
        return {}, ["the spec must be a JSON object"]
    s = dict(spec)
    for key in TEXT_KEYS:
        if not str(s.get(key) or "").strip():
            problems.append(f"{key}: missing")
    mode = str(s.get("mode", "intraday")).lower()
    s["mode"] = mode
    if mode not in MODES:
        problems.append(f"mode: one of {', '.join(MODES)}")
    start = _day(s.get("start"), "start", problems)
    end = _day(s.get("end"), "end", problems)
    oos = _day(s["oos_from"], "oos_from", problems) if s.get("oos_from") else None
    if start and end:
        if start >= end:
            problems.append("start must be before end")
        if end > (today or date.today()):
            problems.append("end is in the future")
        if oos and not (start < oos < end):
            problems.append("oos_from must fall between start and end")
    if mode == "intraday":
        u = str(s.get("underlying", "")).upper()
        s["underlying"] = u
        if u not in UNDERLYINGS:
            problems.append(f"underlying: one of {', '.join(UNDERLYINGS)}")
        elif start and start < FIRST_DAY[u]:
            problems.append(f"start: {u} 1-minute data begins {FIRST_DAY[u]}")
        tf = str(s.get("timeframe", "1min"))
        s["timeframe"] = tf
        if tf not in TIMEFRAMES:
            problems.append(f"timeframe: one of {', '.join(TIMEFRAMES)}")
    elif mode == "daily":
        u = s.get("universe")
        if u not in ("all", ["all"]) and (not isinstance(u, list) or not u or len(u) > 600):
            problems.append('universe: a list of NSE symbols (up to 600) or "all"')
    for key, low, high in (("capital", 10000, 1e10), ("lots", 1, 1000), ("min_trades", 1, 100000)):
        if key in s:
            try:
                value = float(s[key])
            except (TypeError, ValueError):
                problems.append(f"{key}: a number")
                continue
            if not low <= value <= high:
                problems.append(f"{key}: between {low:g} and {high:g}")
    if not isinstance(s.get("params", {}), dict):
        problems.append("params: an object of names to numbers or text")
    return s, problems


def check_clarify(answer: dict) -> list[str]:
    problems = []
    if not isinstance(answer, dict):
        return ["the answer must be a JSON object"]
    for key in ("summary", "hypothesis"):
        if not str(answer.get(key) or "").strip():
            problems.append(f"{key}: missing")
    qs = answer.get("questions", [])
    if not isinstance(qs, list) or len(qs) > 6:
        problems.append("questions: a list of at most 6")
    elif any(not isinstance(q, dict) or not str(q.get("q") or "").strip() for q in qs):
        problems.append('each question: {"q": "…", "default": "…"}')
    if not qs and not answer.get("ready"):
        problems.append("no questions: set ready to true")
    return problems
