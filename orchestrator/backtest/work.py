"""A backtest job, step by step (the ``backtest`` cron runs ``tick`` every 2 minutes; prints nothing when
nothing changed):

    your idea ─▶ clarify (AI: restatement, hypothesis, questions) ─▶ your answers
      ─▶ spec (AI: research + the exact test) ─▶ your yes (or a change)
      ─▶ code (AI: strategy.py)  ┐ the data the dates need is fetched meanwhile, only what is missing
      ─▶ run (our engine, in the sandbox; a failing strategy goes back to be fixed, at most max_fixes)
      ─▶ chart + numbers to you at once ─▶ summary (AI: verdict and what the numbers mean) ─▶ done

Each AI step goes to Claude first and to Gemini when Claude can't (``ai``). Nothing here runs AI code.
"""

from __future__ import annotations

import fcntl
import json
import time
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import date, datetime
from functools import cached_property
from pathlib import Path
from zoneinfo import ZoneInfo

from orchestrator.brief.creds import Secrets
from orchestrator.brief.net import Http, UrllibHttp
from orchestrator.handoff import Handoff, HandoffError

from . import ai, procs, settings
from .sandbox import Runner, SandboxMissing, _bare_env, stale
from .store import Store, run_id

IST = ZoneInfo("Asia/Kolkata")


@dataclass
class Context:
    home: Path
    http: Http
    now: float

    @cached_property
    def settings(self) -> settings.Settings:
        return settings.load(self.home / "brief")

    @cached_property
    def store(self) -> Store:
        return Store(self.home)

    @cached_property
    def secrets(self) -> Secrets:
        return Secrets(self.home / ".env", self.home / "brief" / "tokens")

    @cached_property
    def repo(self) -> Handoff:
        return Handoff(self.http, self.secrets, self.settings.handoff_repo)

    @cached_property
    def runner(self) -> Runner:
        s = self.settings
        return Runner(Path(s.root), Path(s.lib), Path(s.python), s.sandbox)

    @property
    def gemini_key(self) -> str:
        return self.secrets.get("GEMINI_API_KEY", "GOOGLE_API_KEY")

    @property
    def local(self) -> datetime:
        return datetime.fromtimestamp(self.now, IST)


def context(home: Path, http: Http | None = None, now: float | None = None) -> Context:
    return Context(home, http or UrllibHttp(), time.time() if now is None else now)


@contextmanager
def one_at_a_time(home: Path, name: str = ".lock"):
    """One tick or command at a time; the daily Fyers capture takes its own lock (``.capture-lock``)."""
    path = home / "backtest" / name
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with path.open("w") as fh:
        try:
            fcntl.flock(fh, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            yield False
            return
        try:
            yield True
        finally:
            fcntl.flock(fh, fcntl.LOCK_UN)


def _via(answer: ai.Answer) -> str:
    who = "Claude" if answer.via == "claude" else answer.via.replace("gemini:", "Gemini ")
    return who + (f" — {answer.note}" if answer.note else "")


# ------------------------------------------------------------------------------------------- steps
def begin(ctx: Context, number: str, stage: str) -> str:
    """Start an AI step; the message for you (Gemini's answer is applied at once)."""
    job = ctx.store.jobs[number]
    job["state"] = stage
    try:
        answer = ai.start(ctx, number, job, stage)
    except ai.StepFailed as exc:
        job["state"], job["error"] = "failed", str(exc)
        return f"❌ Backtest {number}: {exc}. /backtest {number} retry"
    if answer is None:
        return {"clarify": f"🧪 Backtest {number}: Claude is reading your idea; questions in a few minutes.",
                "spec": f"🔎 Backtest {number}: Claude is researching it and writing the exact test.",
                "code": f"⌨️ Backtest {number}: Claude is writing the strategy code.",
                "summary": f"📝 Backtest {number}: Claude is writing the summary."}[stage]
    return apply(ctx, number, answer)


def apply(ctx: Context, number: str, answer: ai.Answer) -> str:
    job = ctx.store.jobs[number]
    job["steps"].append(f"{answer.stage}: {_via(answer)}")
    stage = answer.stage
    if stage == "clarify":
        if answer.problems:
            return _fail(job, number, f"the questions came back unusable ({'; '.join(answer.problems)})")
        job["rounds"].append({"ask": answer.data, "reply": None})
        if answer.data.get("ready") or not answer.data.get("questions"):
            return _questions(number, answer.data, answer) + "\n\n" + begin(ctx, number, "spec")
        job["state"] = "answer"
        return _questions(number, answer.data, answer)
    if stage == "spec":
        if answer.problems:
            return _fail(job, number, f"the spec failed the checks ({'; '.join(answer.problems)})")
        job.update(research=answer.data["research"], sources=answer.data["sources"], spec=answer.data["spec"],
                   state="approve", change="")
        return show_spec(number, job, answer)
    if stage == "code":
        if answer.problems:
            return _retry_code(ctx, number, "strategy.py failed the checks:\n- " + "\n- ".join(answer.problems))
        job.update(strategy=answer.data["strategy"], error="", change="", state="run")
        return f"⌨️ Backtest {number}: strategy written ({_via(answer)}). " + (start_run(ctx, number) or "")
    job.update(summary=answer.data["text"], state="done")
    return f"📝 **Backtest {number}** ({_via(answer)})\n{answer.data['text']}\n\n" \
           f"/backtest {number} tweak <change> · /backtest {number} rerun <start> <end> · /backtest {number} show"


def _fail(job: dict, number: str, why: str) -> str:
    job["state"], job["error"] = "failed", why
    return f"❌ Backtest {number}: {why}. /backtest {number} retry"


def _questions(number: str, a: dict, answer: ai.Answer) -> str:
    lines = [f"🧪 **Backtest {number}** — {a.get('summary', '')}", f"Hypothesis: {a.get('hypothesis', '')}"]
    if a.get("fails_when"):
        lines.append(f"Fails when: {a['fails_when']}")
    qs = a.get("questions") or []
    if qs:
        lines.append("Questions:")
        lines += [f"{i}. {q.get('q')} (default: {q.get('default', '—')})" for i, q in enumerate(qs, 1)]
        lines.append(f"Answer: /backtest {number} <your answers> · /backtest {number} go (use the defaults)")
    lines.append(f"({_via(answer)})")
    return "\n".join(lines)


def show_spec(number: str, job: dict, answer: ai.Answer | None = None) -> str:
    s = job["spec"]
    research = job["research"]
    if len(research) > 1800:
        research = research[:1800].rsplit(" ", 1)[0] + " …"
    where = s.get("underlying") or ", ".join(s.get("universe") or []) if s.get("mode") == "intraday" else \
        (", ".join(s.get("universe")[:8]) if isinstance(s.get("universe"), list) else "all stocks")
    lines = [f"🔎 **Backtest {number} — research**", research, "",
             f"📋 **The test: {s.get('name')}**",
             f"{s.get('mode')} · {where} · {s.get('timeframe', 'day') if s.get('mode') == 'intraday' else 'daily'} · "
             f"{s.get('start')} → {s.get('end')} (out-of-sample from {s.get('oos_from', '—')})",
             f"Capital ₹{float(s.get('capital', 0) or 0):,.0f} · lots {s.get('lots', 1)} · params {json.dumps(s.get('params', {}))}",
             f"Rules: {s.get('rules')}", "",
             f"/backtest {number} yes · /backtest {number} change <what> · /backtest {number} cancel"]
    if answer:
        lines.append(f"({_via(answer)})")
    return "\n".join(lines)


def _retry_code(ctx: Context, number: str, error: str) -> str:
    job = ctx.store.jobs[number]
    if job["fixes"] >= ctx.settings.max_fixes:
        return _fail(job, number, f"the strategy still fails after {job['fixes']} fixes:\n{error[-800:]}")
    job["fixes"] += 1
    job["error"] = error
    return f"🔧 Backtest {number}: sent back to be fixed ({job['fixes']}/{ctx.settings.max_fixes}).\n" + \
        begin(ctx, number, "code")


# ------------------------------------------------------------------------------------------- data + run
def full_spec(ctx: Context, job: dict) -> dict:
    return {"capital": ctx.settings.capital, "lots": 1, "min_trades": 30, **job["spec"]}


def start_data(ctx: Context, number: str) -> str:
    """Fetch what the job's dates need (only what is missing) in the background."""
    job = ctx.store.jobs[number]
    folder = ctx.runner.jobs / run_id(number)
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "spec.json").write_text(json.dumps(full_spec(ctx, job), indent=1), encoding="utf-8")
    env = {**_bare_env(), **({"KEEP_STOCK_OPTIONS": "1"} if ctx.settings.keep_stock_options else {})}
    cmd = ctx.runner.data_command("ensure", str(folder / "spec.json"))
    try:
        pid = procs.start(cmd, folder, "data", env)
    except OSError as exc:
        job["data"] = {"state": "failed", "error": f"could not start the data job: {exc}"}
        return job["data"]["error"]
    job["data"] = {"state": "running", "pid": pid, "started": ctx.local.isoformat()}
    return ""


def _poll_data(ctx: Context, number: str, job: dict) -> str:
    d = job.get("data") or {}
    if d.get("state") != "running":
        return ""
    folder = ctx.runner.jobs / run_id(number)
    ended = procs.poll(folder, "data", d["pid"])
    if ended is None:
        return ""
    code, log = ended
    last = (log.strip().splitlines() or [""])[-1]
    try:
        result = json.loads(last)
    except ValueError:
        result = {"ok": False, "error": log[-500:] or f"exit {code}"}
    if result.get("ok"):
        job["data"] = {"state": "done", "report": {k: v for k, v in result.items() if k != "ok"}}
        return ""
    job["data"] = {"state": "failed", "error": result.get("error", "")}
    return f"⚠️ Backtest {number}: getting the data failed: {result.get('error', '')[:400]}. /backtest {number} retry"


def start_run(ctx: Context, number: str) -> str:
    """Run the strategy once its code is in and its data is ready; "" or a message."""
    job = ctx.store.jobs[number]
    if job.get("proc") or job["state"] != "run" or not job["strategy"]:
        return ""
    d = job.get("data") or {}
    if d.get("state") == "running":
        return "Waiting for the data download to finish."
    if d.get("state") == "failed":
        return _fail(job, number, f"no data: {d.get('error', '')[:300]}")
    combine = None
    if job.get("combine_with"):
        other = ctx.store.get(job["combine_with"])
        daily = ctx.runner.jobs / run_id(job["combine_with"]) / "report" / "daily.csv"
        if other and daily.is_file():
            combine = (daily.read_text(encoding="utf-8"), full_spec(ctx, other))
    rid = run_id(number)
    try:
        ctx.runner.prepare(rid, full_spec(ctx, job), job["strategy"], combine)
        cmd = ctx.runner.backtest_command(rid, ctx.settings.time_limit)
    except SandboxMissing as exc:
        return _fail(job, number, str(exc))
    try:
        pid = procs.start(cmd, ctx.runner.jobs / rid, "run", _bare_env())
    except OSError as exc:
        return _fail(job, number, f"the run could not start: {exc}")
    job["proc"] = {"pid": pid, "started": ctx.local.isoformat(), "t0": time.time()}
    return "▶️ Running the backtest."


def _poll_run(ctx: Context, number: str, job: dict) -> str:
    p = job.get("proc")
    if not p:
        return ""
    rid = run_id(number)
    ended = procs.poll(ctx.runner.jobs / rid, "run", p["pid"])
    if ended is None:
        return ""
    job["proc"] = None
    outcome = ctx.runner.outcome(rid, ended[0], ended[1], since=float(p.get("t0", 0.0)))
    if outcome.timed_out:
        return _fail(job, number, f"the run took longer than {ctx.settings.time_limit} s: try a shorter period or a "
                                  "bigger timeframe")
    if not outcome.ok:
        return _retry_code(ctx, number, outcome.error)
    metrics = json.loads((ctx.runner.jobs / rid / "report" / "metrics.json").read_text(encoding="utf-8"))
    job.update(metrics=metrics, error="", state="summary")  # saved before anything else can fail: never rerun
    note = send_chart(ctx, number, job, metrics)
    return (note + "\n" if note else "") + numbers(number, job, metrics) + "\n\n" + begin(ctx, number, "summary")


AI_STEPS = ("clarify", "spec", "code", "summary")
STUCK_LIMIT = 5  # ticks in a row a step may fail on GitHub or the network before the job is failed


def _resume_step(ctx: Context, number: str, job: dict) -> str:
    """A step whose start was cut off (a network error after the state changed): start it again."""
    reply = begin(ctx, number, job["state"])
    job["stuck"] = 0
    return reply


def numbers(number: str, job: dict, m: dict) -> str:
    """The run's key numbers, from the engine only (no model)."""
    a = m["metrics"].get("all", {})
    o = m["metrics"].get("out_of_sample")

    def r(x, pre="", post=""):
        if x is None:
            return "—"
        if pre == "₹":
            return f"{'-' if x < 0 else ''}₹{abs(x):,.0f}"
        return f"{x:,}{post}" if isinstance(x, int) else f"{x:,.2f}{post}"

    lines = [f"📊 **Backtest {number}: {job['spec'].get('name')}** ({a.get('from')} → {a.get('to')}, {a.get('days')} days)",
             f"Net P&L {r(a.get('net_pnl'), '₹')} ({r(a.get('return_pct'), '', '%')}) · CAGR {r(a.get('cagr_pct'), '', '%')} "
             f"· Sharpe {r(a.get('sharpe'))} · max drawdown {r(a.get('max_drawdown_pct'), '', '%')}",
             f"Trades {a.get('trades')} · win rate {r(a.get('win_rate_pct'), '', '%')} · profit factor {r(a.get('profit_factor'))} "
             f"· charges {r(a.get('charges'), '₹')}",
             f"NIFTY over the same days: {r(a.get('benchmark_return_pct'), '', '%')}"]
    if o:
        lines.append(f"Out-of-sample (from {o.get('from')}): {r(o.get('net_pnl'), '₹')} · Sharpe {r(o.get('sharpe'))} "
                     f"· max drawdown {r(o.get('max_drawdown_pct'), '', '%')} · {o.get('trades')} trades")
    if m.get("combined"):
        c = m["combined"]
        verdict = "keep the swing strategy" if c["keep_second"] else "drop the swing strategy"
        lines.append(f"With job {job.get('combine_with')} on the same capital: Sharpe {r(c['combined'].get('sharpe'))} vs "
                     f"{r(c['alone'].get('sharpe'))} alone, drawdown {r(c['combined'].get('max_drawdown_pct'), '', '%')} vs "
                     f"{r(c['alone'].get('max_drawdown_pct'), '', '%')} → {verdict}")
    lines += [f"⚠️ {w}" for w in m.get("warnings", [])]
    lines.append(f"Ran in {m.get('seconds')} s · every trade: /backtest {number} trades")
    return "\n".join(lines)


def send_chart(ctx: Context, number: str, job: dict, metrics: dict) -> str:
    """The chart as a Telegram photo (Hermes' bot); "" or why it was not sent."""
    from orchestrator.notes.errors import NotesError
    from orchestrator.notes.telegram import Telegram
    png = ctx.runner.jobs / run_id(number) / "report" / "equity.png"
    if not png.is_file():
        return "(no chart was made)"
    try:
        Telegram(ctx.http, ctx.secrets).upload("sendPhoto", "photo", png, f"Backtest {number}: {job['spec'].get('name')}")
    except (NotesError, OSError) as exc:
        return f"(chart not sent: {exc}; it is at {png})"
    return ""


# ------------------------------------------------------------------------------------------- the cron
def tick(ctx: Context) -> str:
    out = []
    for number, job in ctx.store.open_jobs():
        try:
            if job.get("ask"):
                answer = ai.collect(ctx, number, job)
                if answer is not None:
                    out.append(apply(ctx, number, answer))
            out.append(_poll_data(ctx, number, job))
            out.append(_poll_run(ctx, number, job))
            if job["state"] == "run" and not job.get("proc"):
                started = start_run(ctx, number)
                if started and not started.startswith("Waiting"):
                    out.append(f"Backtest {number}: {started}" if not started.startswith(("❌",)) else started)
            elif job["state"] in AI_STEPS and not job.get("ask"):
                out.append(_resume_step(ctx, number, job))
        except ai.StepFailed as exc:
            out.append(_fail(job, number, str(exc)))
        except (HandoffError, OSError) as exc:  # GitHub or the network is down: the next tick tries again
            job["stuck"] = job.get("stuck", 0) + 1
            if job["stuck"] >= STUCK_LIMIT:
                out.append(_fail(job, number, f"GitHub or the network kept failing ({exc.__class__.__name__}: {exc})"[:300]))
    try:
        from . import paper
        out.append(paper.poll_test(ctx))
    except OSError as exc:
        out.append(f"⚠️ Momentum backtest: {exc}")
    ctx.store.save()
    return "\n\n".join(m for m in out if m)


def engine_note(ctx: Context) -> str:
    """A line when the installed engine is older than this checkout (rerun install.sh)."""
    lib = Path(ctx.settings.lib)
    return "⚠️ The installed backtest engine is out of date: run orchestrator/backtest/install.sh" if stale(lib) else ""


def today(ctx: Context) -> date:
    return ctx.local.date()

