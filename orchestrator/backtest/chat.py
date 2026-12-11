"""``/backtest`` in Telegram. A new idea starts a job; the job's number then takes your answers, your
yes, a change, a rerun. AI steps go to Claude first, Gemini when Claude can't (``ai``); the engine and
the data are ours (``sandbox``, ``engine``)."""

from __future__ import annotations

import re
from pathlib import Path

from orchestrator.brief.net import Http
from orchestrator.brief.store import default_state_dir

from . import specs, work
from .fyers import FyersAuth, NeedLogin
from .store import run_id

HELP = """**/backtest** — test a trading idea: you describe it, the AI asks, researches and writes the code; our engine runs it
/backtest <your strategy in your own words> — e.g. /backtest sell NIFTY ATM straddle at 9:20, 25% stop on each leg, exit 3:15
  1. You get a restatement, the AI's hypothesis (why it could pay, when it fails) and questions with defaults
  2. /backtest 3 <your answers> (or /backtest 3 go for the defaults) → research (what traders and studies say) + the exact test
  3. /backtest 3 yes (or /backtest 3 change <what>) → the code is written, the data fetched (only what's missing), the test run
  4. You get the chart, the numbers (in-sample vs out-of-sample) and a verdict
/backtest 3 tweak <change> — change the code and run again · /backtest 3 rerun 2023-01-01 2024-12-31 — same code, other dates
/backtest 3 combine 5 — F&O job 3 with swing job 5 on one capital: is the swing worth keeping?
/backtest 3 ask — another round of questions · retry · cancel · show · trades (every trade as a file)
/backtest momentum — the ready-made momentum swing strategy (paper): start [capital] · status · test [holdings=10 lookback=252 …] · stop
  Top 10 of the 100 most traded NSE stocks by 12-month risk-adjusted return, monthly, only while NIFTY is above its 200-day
  average; orders on Telegram on the first trading day of each month (08:40). Paper only: nothing reaches your broker.
/backtest list — your jobs · /backtest data — what data is stored
/backtest fyers login · fyers code <page address> · fyers status · fyers gap — Fyers sign-in (free) for data after Aug 2026
Claude writes (through your handoff repo); Gemini steps in when Claude can't. AI code runs only in the sandbox.
/menu — all your commands"""

DATE = re.compile(r"\d{4}-\d{2}-\d{2}")
YES = {"yes", "y", "ok", "approve", "approved", "go-ahead", "run"}
GO = {"go", "skip", "defaults", "default"}


def _new(ctx: work.Context, idea: str) -> str:
    if len(idea) < 15:
        return "Describe the strategy in a sentence or two, e.g. /backtest sell NIFTY ATM straddle at 9:20 with a 25% stop"
    number = ctx.store.add(idea, ctx.local.isoformat(timespec="seconds"))
    ctx.store.save()
    return work.begin(ctx, number, "clarify")


def _list(ctx: work.Context, _rest: str) -> str:
    if not ctx.store.jobs:
        return "No backtests yet. /backtest <your strategy in your own words>"
    lines = ["**Backtests**"]
    for number, job in list(ctx.store.jobs.items())[-15:]:
        name = (job.get("spec") or {}).get("name") or job["idea"][:60]
        a = ((job.get("metrics") or {}).get("metrics") or {}).get("all", {})
        result = f" · ₹{a['net_pnl']:,.0f}, Sharpe {a.get('sharpe')}" if a.get("net_pnl") is not None else ""
        lines.append(f"{number}. {name} — {job['state']}{result}")
    return "\n".join(lines)


def _show(ctx: work.Context, number: str, job: dict) -> str:
    lines = [f"**Backtest {number}** — {job['state']}", f"Idea: {job['idea']}"]
    if job.get("spec"):
        s = job["spec"]
        lines.append(f"Test: {s.get('name')} · {s.get('start')} → {s.get('end')} · rules: {s.get('rules')}")
    if job.get("metrics"):
        lines.append(work.numbers(number, job, job["metrics"]))
    if job.get("summary"):
        lines.append(job["summary"])
    if job.get("error"):
        lines.append(f"Last problem: {job['error'][-600:]}")
    if job.get("steps"):
        lines.append("Who did what: " + "; ".join(job["steps"][-8:]))
    if job.get("sources"):
        lines.append("Sources: " + " ".join(job["sources"][:8]))
    return "\n".join(lines)


def _trades(ctx: work.Context, number: str, job: dict) -> str:
    from orchestrator.notes.errors import NotesError
    from orchestrator.notes.telegram import Telegram
    path = ctx.runner.jobs / run_id(number) / "report" / "trips.csv"
    if not path.is_file():
        return f"Backtest {number} has no trades file yet."
    try:
        Telegram(ctx.http, ctx.secrets).file(path, f"Backtest {number}: every round trip (open, close, side, P&L, charges)")
    except NotesError as exc:
        return f"Couldn't send it: {exc}. It is at {path}"
    return f"📎 Sent the trades of backtest {number}."


def _answer(ctx: work.Context, number: str, job: dict, text: str) -> str:
    """Your answers to the questions (or "go": the defaults) → research + spec."""
    if job["state"] != "answer":
        return f"Backtest {number} is not waiting for answers ({job['state']}). /backtest {number} show"
    job["rounds"][-1]["reply"] = "" if text.lower() in GO else text
    return work.begin(ctx, number, "spec")


def _yes(ctx: work.Context, number: str, job: dict) -> str:
    if job["state"] != "approve" or not job.get("spec"):
        return f"Backtest {number} has no test waiting for your yes ({job['state']})."
    spec, problems = specs.check_spec(job["spec"], work.today(ctx))
    if problems:
        return f"The test can't run as written: {'; '.join(problems)}. /backtest {number} change <what>"
    job["spec"] = spec
    note = work.start_data(ctx, number)
    reply = work.begin(ctx, number, "code")
    return (f"⚠️ {note}\n" if note else "📥 Fetching the data it needs (only what's missing).\n") + reply


def _change(ctx: work.Context, number: str, job: dict, text: str) -> str:
    if not text:
        return f"What should change? /backtest {number} change <what>"
    if job["state"] not in ("approve", "answer", "failed", "done"):
        return f"Backtest {number} is busy ({job['state']}); try again when it waits for you."
    job["change"] = text
    return work.begin(ctx, number, "spec")


def _tweak(ctx: work.Context, number: str, job: dict, text: str) -> str:
    if not job.get("strategy") or job["state"] not in ("done", "failed"):
        return f"Backtest {number} has no finished code to tweak ({job['state']})."
    if not text:
        return f"What should change in the code? /backtest {number} tweak <what>"
    job.update(change=text, error="", fixes=0, metrics=None, summary="")
    note = work.start_data(ctx, number)
    return (f"⚠️ {note}\n" if note else "") + work.begin(ctx, number, "code")


def _rerun(ctx: work.Context, number: str, job: dict, text: str) -> str:
    if not job.get("strategy") or job["state"] not in ("done", "failed"):
        return f"Backtest {number} has no finished code to rerun ({job['state']})."
    found = DATE.findall(text)
    spec = dict(job["spec"])
    if len(found) == 2:
        spec["start"], spec["end"] = found
        if spec.get("oos_from") and not (found[0] < spec["oos_from"] < found[1]):
            spec.pop("oos_from")
    elif found:
        return f"Give both dates: /backtest {number} rerun 2023-01-01 2024-12-31"
    spec, problems = specs.check_spec(spec, work.today(ctx))
    if problems:
        return f"Can't run that: {'; '.join(problems)}"
    job.update(spec=spec, state="run", error="", fixes=0, metrics=None, summary="", proc=None)
    note = work.start_data(ctx, number)
    return (f"⚠️ {note}" if note else f"🔁 Backtest {number}: same code, {spec['start']} → {spec['end']}. "
            "Fetching what's missing, then running; you'll get the chart.")


def _combine(ctx: work.Context, number: str, job: dict, text: str) -> str:
    other_no = text.strip().lstrip("#")
    other = ctx.store.get(other_no)
    if other is None or other_no == number:
        return f"Which swing job? /backtest {number} combine <its number>"
    if job["state"] != "done" or other["state"] != "done":
        return "Both jobs must have finished first."
    if not (ctx.runner.jobs / run_id(other_no) / "report" / "daily.csv").is_file():
        return f"Backtest {other_no} has no daily results to combine."
    job.update(combine_with=other_no, state="run", error="", metrics=None, summary="", proc=None)
    job["data"] = {"state": "done"}
    return f"🔗 Backtest {number}: running again beside job {other_no} on one capital; you'll get the verdict."


def _cancel(ctx: work.Context, number: str, job: dict) -> str:
    if job.get("ask") and job["ask"].get("issue"):
        ctx.repo.drop(job["ask"]["issue"])
    job.update(state="cancelled", ask=None)
    return f"Backtest {number} cancelled."


def _retry(ctx: work.Context, number: str, job: dict) -> str:
    """Pick up where it stopped: the step that failed, or the data and the run."""
    stuck = job["state"] in ("clarify", "spec", "code", "run", "summary") and not job.get("ask") and not job.get("proc")
    if job["state"] != "failed" and not stuck:
        return f"Backtest {number} is {job['state']}: nothing to retry. /backtest {number} show"
    job["error"] = job["error"] if job.get("strategy") and job["error"].startswith("strategy") else ""
    if not job["rounds"]:
        return work.begin(ctx, number, "clarify")
    if not job.get("spec"):
        return work.begin(ctx, number, "spec")
    if not job.get("strategy"):
        work.start_data(ctx, number)
        return work.begin(ctx, number, "code")
    if not job.get("metrics"):
        job.update(state="run", proc=None, fixes=0)
        if (job.get("data") or {}).get("state") != "done":
            work.start_data(ctx, number)
        return f"🔁 Backtest {number}: fetching what's missing and running again."
    return work.begin(ctx, number, "summary")


def _ask_more(ctx: work.Context, number: str, job: dict) -> str:
    if job["state"] not in ("answer", "approve"):
        return f"Backtest {number} is {job['state']}."
    if len(job["rounds"]) >= ctx.settings.max_rounds:
        return f"That's {len(job['rounds'])} rounds already. /backtest {number} go"
    return work.begin(ctx, number, "clarify")


def _data(ctx: work.Context, _rest: str) -> str:
    try:
        status = ctx.runner.data("status", timeout=120)
    except OSError as exc:
        return f"The engine is not installed ({exc}): run orchestrator/backtest/install.sh"
    if not status.get("ok"):
        return f"Couldn't read the data store: {status.get('error')}"
    lines = [f"**Backtest data** ({status.get('size_mb')} MB in {status.get('root')})"]
    for key, value in status.items():
        if isinstance(value, dict):
            lines.append(f"{key}: " + ", ".join(f"{k} {v}" for k, v in value.items()))
    lines.append(FyersAuth(ctx.http, ctx.secrets).status(work.today(ctx)))
    note = work.engine_note(ctx)
    return "\n".join(lines + ([note] if note else []))


def _fyers(ctx: work.Context, rest: str) -> str:
    word, _, more = rest.strip().partition(" ")
    auth = FyersAuth(ctx.http, ctx.secrets)
    today = work.today(ctx)
    if word == "login":
        if not auth.ready:
            return "First put FYERS_APP_ID and FYERS_SECRET_ID (and FYERS_PIN) in $HERMES_HOME/.env on the server."
        return ("1. Open this and sign in to Fyers:\n" + auth.login_url() + "\n2. Fyers then opens a page whose address "
                "has auth_code=…; send it here: /backtest fyers code <that page address>\n"
                "(The code works once, for a few minutes; it isn't a password.)")
    if word == "code":
        try:
            auth.exchange(more, today)
        except NeedLogin as exc:
            return f"❌ {exc}"
        return "✅ Fyers signed in. The daily capture runs after the close; /backtest fyers gap fills Aug 2026 → today."
    if word == "gap":
        try:
            token = auth.token(today)
        except NeedLogin as exc:
            return f"❌ {exc}"
        env = {"FYERS_APP_ID": auth.app_id, "FYERS_ACCESS_TOKEN": token}
        out = ctx.runner.data("gap", *ctx.settings.fyers_symbols, env=env, timeout=1800)
        if not out.get("ok"):
            return f"❌ {out.get('error')}"
        return "\n".join(f"{g['symbol']}: index bars +{g['index_bars']}, gap {g['gap']}: {g['expiries']} expiries, "
                         f"{g['queued']} contracts queued (≈{g['days_to_fill']} days at 10 a day, nearest the money first)"
                         for g in out["gap"])
    return auth.status(today)


def _job(ctx: work.Context, number: str, rest: str) -> str:
    job = ctx.store.get(number)
    if job is None:
        return f"No backtest {number}. /backtest list"
    word, _, more = rest.strip().partition(" ")
    low = word.lower()
    if not low:
        return _show(ctx, number, job)
    if low in YES:
        return _yes(ctx, number, job)
    simple = {"show": _show, "trades": _trades, "cancel": _cancel, "retry": _retry, "ask": _ask_more}
    if low in simple:
        return simple[low](ctx, number, job)
    if low == "change":
        return _change(ctx, number, job, more.strip())
    if low == "tweak":
        return _tweak(ctx, number, job, more.strip())
    if low == "rerun":
        return _rerun(ctx, number, job, more)
    if low == "combine":
        return _combine(ctx, number, job, more)
    if job["state"] == "answer":
        return _answer(ctx, number, job, rest.strip())
    if job["state"] == "approve":
        return f"Reply /backtest {number} yes, or /backtest {number} change <what>."
    return f"Backtest {number} is {job['state']}. /backtest {number} show"


def _momentum(ctx: work.Context, rest: str) -> str:
    from . import paper
    word, _, more = rest.strip().partition(" ")
    word = word.lower()
    if word in ("", "status", "show"):
        return paper.status(ctx)
    if word == "start":
        return paper.start(ctx, more)
    if word == "test":
        return paper.test(ctx, more)
    if word == "stop":
        return paper.stop(ctx)
    if word == "now":
        return paper.tick(ctx) or paper.status(ctx)
    return "/backtest momentum · momentum start [capital] · momentum test [holdings=10 …] · momentum now · momentum stop"


STEPS = {"list": _list, "jobs": _list, "data": _data, "fyers": _fyers, "momentum": _momentum}
HELP_WORDS = {"help", "-help", "--help", "-h", "?"}


def handle(raw: str, home: Path | None = None, http: Http | None = None, now: float | None = None) -> str:
    text = (raw or "").strip()
    word, _, rest = text.partition(" ")
    if not text or word.lower() in HELP_WORDS:
        return HELP
    ctx = work.context(home or default_state_dir().parent, http, now)
    with work.one_at_a_time(ctx.home) as mine:
        if not mine:
            return "The backtester is busy for a moment; try again in a minute."
        number = word.lstrip("#")
        if number.isdigit():
            reply = _job(ctx, number, rest)
        elif word.lower() in STEPS:
            reply = STEPS[word.lower()](ctx, rest)
        else:
            reply = _new(ctx, text)
        ctx.store.save()
        return reply

