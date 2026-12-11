"""Who answers each AI step: Claude first (your plan, through the handoff repo: an issue + the routine's
Fire URL), Gemini when Claude can't (handoff not set up, the fire refused, or no answer in time). Gemini
answers at once, through the logged ``orchestrator.llm`` (free tier, models in turn).

An ``ask`` (kept on the job while waiting) records: stage, via, issue, folder, asked (ISO time).
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path

from orchestrator import llm
from orchestrator.brief.net import HttpError
from orchestrator.handoff import HandoffError

from . import prompts, specs
from .engine import checks

HERE = Path(__file__).resolve().parent
URL = re.compile(r"https?://[^\s)\]>\"']+")
CODE = re.compile(r"```(?:python)?\s*\n(.*?)```", re.S)
REPO_TOOLS = {"tools/backtest/check.py": HERE / "repo_check.py", "tools/backtest/specs.py": HERE / "specs.py",
              "tools/backtest/checks.py": HERE / "engine" / "checks.py", "tools/backtest/API.md": HERE / "API.md"}


class StepFailed(Exception):
    """No model could answer this step; shown to you as it is."""


@dataclass
class Answer:
    stage: str
    via: str  # claude / gemini:<model>
    data: dict = field(default_factory=dict)
    problems: list[str] = field(default_factory=list)
    note: str = ""  # why Gemini took over, when it did


def prompt_for(stage: str, job: dict, today: str) -> str:
    if stage == "clarify":
        return prompts.clarify(job)
    if stage == "spec":
        return prompts.spec(job, today)
    if stage == "code":
        return prompts.code(job)
    return prompts.summary(job, job["metrics"] or {})


# ----------------------------------------------------------------------------------------- Claude
def ask_claude(ctx, number: str, job: dict, stage: str) -> dict | None:
    """Open the issue and fire the routine; None when Claude is off, not set up, or the fire failed."""
    if not (ctx.settings.claude and ctx.repo.ready):
        return None
    now = ctx.local
    folder = f"backtest/{number}/{stage}-{now:%Y%m%d-%H%M%S}"
    body = prompts.for_claude(stage, prompt_for(stage, job, now.date().isoformat()), folder, number)
    files = {path: src.read_text(encoding="utf-8") for path, src in REPO_TOOLS.items()}
    try:
        issue = ctx.repo.send(files, f"Backtest {number}: {stage}", body)
    except HandoffError as exc:
        job["steps"].append(f"{stage}: Claude not asked ({exc})")
        return None
    if ctx.repo.fire_error:
        ctx.repo.drop(issue)
        job["steps"].append(f"{stage}: Claude's routine refused ({ctx.repo.fire_error})")
        return None
    return {"stage": stage, "via": "claude", "issue": issue, "folder": folder, "asked": now.isoformat()}


def _wait(ctx, stage: str) -> timedelta:
    minutes = ctx.settings.code_wait_minutes if stage == "code" else ctx.settings.claude_wait_minutes
    return timedelta(minutes=minutes)


def collect_claude(ctx, ask: dict) -> Answer | None:
    """Claude's answer once handed in, None while waiting; a timed-out ask raises TimeoutError."""
    try:
        done = ctx.repo.answered(ask["issue"])
    except HandoffError:
        done = False
    if not done:
        if ctx.local - datetime.fromisoformat(ask["asked"]) > _wait(ctx, ask["stage"]):
            ctx.repo.drop(ask["issue"])
            raise TimeoutError(f"Claude did not answer issue #{ask['issue']} in time")
        return None
    folder, stage = ask["folder"], ask["stage"]
    read = lambda name: ctx.repo.read(f"{folder}/{name}")  # noqa: E731
    if stage == "clarify":
        return _clarify(read("answer.json"), "claude")
    if stage == "spec":
        return _spec(read("research.md") or "", read("spec.json"), "claude", ctx.local.date())
    if stage == "code":
        return _code(read("strategy.py") or "", "claude")
    text = (read("summary.md") or "").strip()
    return Answer(stage, "claude", {"text": text}, [] if text else ["summary.md is missing"])


# ----------------------------------------------------------------------------------------- parsing
def _json(text: str | None) -> dict | None:
    if not text:
        return None
    text = text.strip()
    if text.startswith("```"):
        text = text.strip("`").split("\n", 1)[-1]
    try:
        value = json.loads(text)
    except ValueError:
        found = re.search(r"\{.*\}", text, re.S)
        if not found:
            return None
        try:
            value = json.loads(found.group(0))
        except ValueError:
            return None
    return value if isinstance(value, dict) else None


def _clarify(text: str | None, via: str) -> Answer:
    answer = _json(text)
    if answer is None:
        return Answer("clarify", via, {}, ["the answer was not JSON"])
    return Answer("clarify", via, answer, specs.check_clarify(answer))


def _spec(research: str, spec_text: str | None, via: str, today, sources: list | None = None) -> Answer:
    spec = _json(spec_text)
    if spec is None:
        return Answer("spec", via, {"research": research}, ["spec.json was not JSON"])
    cleaned, problems = specs.check_spec(spec, today)
    links = sources if sources is not None else list(dict.fromkeys(URL.findall(research)))
    return Answer("spec", via, {"research": research.strip(), "spec": cleaned, "sources": links}, problems)


def _code(text: str, via: str) -> Answer:
    found = CODE.search(text)
    source = (found.group(1) if found else text).strip() + "\n"
    return Answer("code", via, {"strategy": source}, checks.static(source))


# ----------------------------------------------------------------------------------------- Gemini
def _gemini(ctx, prompt: str, step: str, *, json_mode: bool = False, max_tokens: int = 1500) -> tuple[str, str]:
    errors = []
    for model in ctx.settings.models:
        try:
            text = llm.gemini(ctx.http, ctx.gemini_key, model, prompt, workflow="backtest", step=step,
                              json_mode=json_mode, max_output_tokens=max_tokens)
        except (HttpError, OSError, ValueError, KeyError) as exc:
            errors.append(f"{model}: {exc}"[:120])
            continue
        if text.strip():
            return text, model
        errors.append(f"{model}: empty answer")
    raise StepFailed(f"no Gemini model answered {step}: " + "; ".join(errors))


def gemini(ctx, job: dict, stage: str) -> Answer:
    if not ctx.gemini_key:
        raise StepFailed("GEMINI_API_KEY is not set, and Claude did not answer")
    today = ctx.local.date()
    prompt = prompt_for(stage, job, today.isoformat())
    if stage == "clarify":
        text, model = _gemini(ctx, prompt, "clarify", json_mode=True)
        return _clarify(text, f"gemini:{model}")
    if stage == "spec":
        research, sources, rmodel = "", [], ""
        for model in ctx.settings.search_models:
            try:
                research, found = llm.gemini_search(ctx.http, ctx.gemini_key, model,
                                                    prompt + "\n\nWrite PART 1 only now.", workflow="backtest",
                                                    step="research", max_output_tokens=2500)
                sources = [link for _title, link in found]
                rmodel = model
                break
            except (HttpError, OSError, ValueError, KeyError):
                continue
        text, model = _gemini(ctx, prompt + f"\n\nPART 1 is done:\n{research[:3000]}\n\nAnswer with PART 2 only: "
                                            "the spec JSON.", "spec", json_mode=True, max_tokens=2000)
        answer = _spec(research or "(no research: Gemini search was unavailable)", text,
                       f"gemini:{model}", today, sources)
        answer.via += f" (research: {rmodel or 'none'})"
        return answer
    if stage == "code":
        ask = prompt + "\n\nAnswer with the complete strategy.py in one ```python block, nothing else."
        text, model = _gemini(ctx, ask, "code", max_tokens=8000)
        answer = _code(text, f"gemini:{model}")
        if answer.problems:  # one more try with the check's words
            text, model = _gemini(ctx, ask + "\n\nYour previous answer failed the checks:\n- "
                                  + "\n- ".join(answer.problems) + f"\n\n{answer.data['strategy']}", "code-fix",
                                  max_tokens=8000)
            answer = _code(text, f"gemini:{model}")
        return answer
    text, model = _gemini(ctx, prompt, "summary", max_tokens=900)
    return Answer("summary", f"gemini:{model}", {"text": text.strip()})


# ----------------------------------------------------------------------------------------- one step
def start(ctx, number: str, job: dict, stage: str) -> Answer | None:
    """Begin a step: Claude's ask goes on the job (returns None); otherwise Gemini answers now."""
    ask = ask_claude(ctx, number, job, stage)
    if ask:
        job["ask"] = ask
        return None
    job["ask"] = None
    answer = gemini(ctx, job, stage)
    answer.note = "Claude was not available" if ctx.settings.claude else ""
    return answer


def collect(ctx, number: str, job: dict) -> Answer | None:
    """The waiting step's answer when there is one (Gemini takes over when Claude timed out or
    handed in something that fails the checks)."""
    ask = job.get("ask")
    if not ask:
        return None
    try:
        answer = collect_claude(ctx, ask)
    except TimeoutError as exc:
        job["ask"] = None
        job["steps"].append(f"{ask['stage']}: {exc}")
        answer = gemini(ctx, job, ask["stage"])
        answer.note = str(exc)
        return answer
    if answer is None:
        return None
    job["ask"] = None
    if answer.problems:
        job["steps"].append(f"{ask['stage']}: Claude's answer failed the checks ({'; '.join(answer.problems)[:200]})")
        fallback = gemini(ctx, job, ask["stage"])
        fallback.note = "Claude's answer failed the checks"
        return fallback
    return answer
