"""The four AI steps of a backtest job, worded once and used by both Claude (as the handoff issue's
body, with how to hand in) and Gemini (as one call, with JSON or code to return):

1. ``clarify``   restate the idea, a hypothesis (why it could pay, when it fails), questions with defaults
2. ``spec``      what traders and research say about it (with sources), then the exact test (spec.json)
3. ``code``      strategy.py against API.md (also: fixing a failed run, or a change you asked for)
4. ``summary``   the verdict and what the numbers mean, from metrics.json only
"""

from __future__ import annotations

import json
from pathlib import Path

API = (Path(__file__).resolve().parent / "API.md").read_text(encoding="utf-8")

ROLE = """You are a quantitative trading researcher working for one Indian retail trader (NSE/BSE). Focus: index
options (F&O) first; swing trading in stocks only if it doesn't worsen the F&O results. Be direct and
skeptical: most retail strategies lose money after costs; say so when the evidence says so."""

CAN_TEST = """What our backtester can test (be honest about anything else):
- Intraday / positional index options on 1-minute bars: NIFTY weeklies from May 2021, SENSEX weeklies from
  Aug 2023 (BANKNIFTY monthly only). Nearest expiry is complete; far-month contracts are sparse.
- Stocks on daily bars (NSE bhavcopy, series EQ), long and short, for swing trading.
- Not available: futures intraday, order-book depth, Greeks/IV (they can be computed from prices), news.
- Every fill pays Indian costs (brokerage ₹20/order, STT, exchange, SEBI, stamp, GST, slippage) and fills on
  the next bar (no look-ahead). Lot sizes follow the contract (NIFTY 75 → 65 from 31 Dec 2025)."""


def _rounds(job: dict) -> str:
    lines = []
    for i, r in enumerate(job["rounds"], 1):
        ask = r.get("ask") or {}
        qs = "\n".join(f"  Q{j}. {q.get('q')} (default: {q.get('default')})" for j, q in enumerate(ask.get("questions", []), 1))
        lines.append(f"Round {i} — your questions:\n{qs or '  (none)'}\nTheir answer: {r.get('reply') or '(use your defaults)'}")
    return "\n\n".join(lines)


def clarify(job: dict) -> str:
    earlier = _rounds(job)
    return f"""{ROLE}

The trader describes a strategy in their own words:
\"\"\"{job['idea']}\"\"\"
{f"{chr(10)}Earlier rounds:{chr(10)}{earlier}{chr(10)}" if earlier else ""}
{CAN_TEST}

Your job now (no research yet, no code):
1. Restate the strategy in one precise line.
2. Your hypothesis: why it could make money (the edge, and who is on the other side), and when it should fail
   (market regimes, events, costs).
3. Up to 6 questions whose answers change the rules or the test (entry, exit, strikes, expiry, sizing, stop,
   re-entry, timeframe, period, capital). Each with the default you'd use. Ask nothing you can decide well
   yourself, and nothing already answered.
4. If the rules are clear enough to test, ask nothing and set ready to true.

Answer as JSON:
{{"summary": "one line", "hypothesis": "why it could pay (2-4 sentences)", "fails_when": "when it should fail (1-3 sentences)",
 "questions": [{{"q": "…", "default": "…"}}], "ready": false}}"""


def spec(job: dict, today: str) -> str:
    return f"""{ROLE}

The trader's strategy:
\"\"\"{job['idea']}\"\"\"

Questions and answers so far:
{_rounds(job) or '(none)'}
{f"{chr(10)}They asked for this change to the previous spec: {job['change']}{chr(10)}Previous spec: {json.dumps(job['spec'])}{chr(10)}" if job.get('change') and job.get('spec') else ""}
{CAN_TEST}
Today is {today}.

Two parts.

PART 1, research (≤ 350 words, plain text): what traders commonly say about this approach (forums, blogs,
YouTube, Twitter/X), any published research or public backtests, how it has done in Indian markets, and the
usual ways it fails. Note Indian specifics that matter (STT on options rose in Oct 2024; SEBI's Nov 2024 F&O
rules: one weekly expiry per exchange, bigger lots; expiry days moved in Sep 2025). End with "Sources:" and the
links you used. Never invent a source.

PART 2, the test as JSON (spec.json). Keys: name, mode ("intraday" or "daily"), underlying (intraday: NIFTY or
SENSEX), universe (daily: list of symbols), timeframe (intraday: 1min/2min/3min/5min/10min/15min/25min/75min),
start, end (YYYY-MM-DD, inside the data above), oos_from (about the last 30% of the period: tuned before,
judged after), capital (rupees, the trader's if given), lots, params (every number the rules use), min_trades
(30 unless the strategy trades rarely), rules (the exact rules in words: entry, exit, stops, sizing, re-entry,
what happens at expiry), combine_with ("" unless asked).
Use the trader's answers; where they skipped, your defaults."""


def code(job: dict) -> str:
    extra = ""
    if job.get("error"):
        extra = f"""
The previous strategy.py failed. Fix it (keep the rules the same):
--- strategy.py ---
{job['strategy']}
--- what went wrong ---
{job['error'][-2500:]}
"""
    elif job.get("change") and job.get("strategy"):
        extra = f"""
The trader asked for this change: {job['change']}
--- current strategy.py ---
{job['strategy']}
"""
    return f"""You write strategy files for our backtest engine. Follow this interface exactly:

{API}

The approved spec (its params are passed as ctx.params):
{json.dumps(job['spec'], indent=1)}
{extra}
Write the complete strategy.py for this spec: every rule in `rules`, numbers from `ctx.params` (give the same
defaults in PARAMS), nothing the spec doesn't say. Guard against missing prices (`ctx.price` can be None) and
days without data. Short comments only where a rule is implemented."""


def summary(job: dict, metrics: dict) -> str:
    keep = {k: metrics.get(k) for k in ("metrics", "warnings", "combined", "info", "seconds")}
    if keep.get("info"):
        keep["info"] = {k: v for k, v in keep["info"].items() if k != "lot_sizes"}
    return f"""{ROLE}

A backtest just finished. The strategy:
{job['spec'].get('name')}: {job['spec'].get('rules', '')}

Hypothesis before the test: {(job['rounds'][-1].get('ask') or {}).get('hypothesis', '') if job['rounds'] else ''}
What research said (start): {job.get('research', '')[:700]}

The engine's numbers (₹; all = whole period; in_sample / out_of_sample split at {job['spec'].get('oos_from')}):
{json.dumps(keep, indent=1, default=str)[:6000]}

Write the report the trader reads on Telegram, plain text, at most 1,300 characters:
- First line: ✅ promising / ⚠️ mixed / ❌ not worth trading, and why in a few words.
- 5-8 short lines with the numbers that matter (net P&L, CAGR, Sharpe, max drawdown, win rate, trades,
  charges, out-of-sample vs in-sample, against NIFTY), each with what it means.
- What the warnings mean for trusting it.
- Did it behave as the hypothesis and the research expected?
- 2-3 concrete next tests (a parameter, a filter, a period), each one line.
Use only numbers from the JSON; never invent one."""


# ---------------------------------------------------------------------------------- Claude's hand-in
FINISH = """
## How to hand in

Write the files with quoted heredocs (cat > file <<'EOF'), check and hand in, all in ONE shell command:
    mkdir -p {folder} && {files} && python3 tools/backtest/check.py {stage} {folder} && git add {folder} && git commit -qm "backtest {number}: {stage}" && sh tools/close.sh
If the check prints problems, fix exactly those and run the same command again. Run nothing else: no reading
files back, no listing folders, no git status, no summary."""

FILES = {
    "clarify": "<write {folder}/answer.json: the JSON above>",
    "spec": "<write {folder}/research.md: part 1> && <write {folder}/spec.json: part 2>",
    "code": "<write {folder}/strategy.py>",
    "summary": "<write {folder}/summary.md: the report>",
}

CLAUDE_NOTES = {
    "clarify": "",
    "spec": "\nDo the web research for part 1 with a Sonnet subagent (Agent tool), so the long search results stay out of\n"
            "your context; give it the strategy and ask for opinions, research and failure modes with links.\n",
    "code": "\n`tools/backtest/API.md` is the same interface; `tools/backtest/check.py code <folder>` runs the engine's own\n"
            "static check on your file. You cannot run the backtest here (no data); Hermes runs it and sends back any error.\n",
    "summary": "",
}


def for_claude(stage: str, text: str, folder: str, number: str) -> str:
    files = FILES[stage].format(folder=folder)
    return (f"# Backtest {number}: {stage}\n\n{text}\n{CLAUDE_NOTES[stage]}"
            + FINISH.format(folder=folder, files=files, stage=stage, number=number))
