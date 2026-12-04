"""The studio queue: notes in, a finished video on Telegram and Drive out, rendered overnight.

A job is a folder ``$HERMES_HOME/studio/queue/<id>/`` with ``job.json`` and everything it made. States:

    writing   the three writing calls (writer.py) and the components' check; ``stage`` says which step:
              script → direction → animation (only with custom scenes) → verify
    ready     the storyboards are saved and checked; waits for the render window (studio.render_window)
    rendered  video (the chosen hook), hook clips, cover and the quality check are done
    done      the preview went to Telegram, and to Drive when the check passed and Drive is signed in
    failed    a step failed; the reason is in job.json and was sent to you

First the researcher adds current facts to your notes (``research.py``). Through the API (Gemini, or
Claude with a key) ``/studio make`` writes the script, direction and components
at once. Through the handoff repo (Claude on your plan) each call is an issue: the queue reads the answer
once Claude closes it, checks it (``rules.py``), and opens the next call's issue or a fix request (the script
once, direction ``studio.direction_retries`` times). Either way, ``verify`` puts every component through
TypeScript and a test render; failures go back once, then are drawn as their fallback scene.

``/studio pick <id> <n>`` re-renders a job with hook n, ``/studio run`` renders now, ``/studio queue`` lists.
The ``studio`` cron (every 5 minutes) moves writing jobs on and renders inside the window; one run at a
time (a lock), and a run never starts a render after the window closes. A run does the quick work first
(every writing job's hand-in collected and its next Claude run opened) and renders after, checking the writing
jobs again between renders, so Claude writes while this machine renders.
"""

from __future__ import annotations

import fcntl
import json
import subprocess
import time
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass, field, replace
from datetime import date, datetime, timedelta
from datetime import time as clock
from pathlib import Path
from typing import Any

from orchestrator import usage
from orchestrator.brief.net import HttpError
from orchestrator.brief.settings import ModelChoice
from orchestrator.handoff import SONNET, Handoff, HandoffError
from orchestrator.notes.errors import NotesError
from orchestrator.notes.telegram import Telegram

from . import audio, brief, cover, custom, direction, drive, handoff, profile, qc, research, rules, steps, storyboard, video, voice, writer
from .reel import job as reel_job
from .reel.paths import ReelError
from .text import said_words, sentences

PROXY_MB = 48  # Telegram bots may upload 50 MB
STEP_ERRORS = (video.VideoError, cover.CoverError, qc.QcError, writer.WriterError, HandoffError, NotesError,
               drive.DriveError, audio.AudioError, storyboard.StoryboardError, profile.ProfileError,
               voice.VoiceError, custom.CustomError, ReelError, subprocess.CalledProcessError, HttpError, OSError, ValueError)


class QueueError(Exception):
    """Shown as it is."""


@dataclass
class Tools:
    """The slow steps (tests replace them)."""
    video: Callable[..., video.Video] = video.make
    cover: Callable[..., Path] = cover.make
    qc: Callable[..., qc.Report] = qc.run
    verify: Callable[..., dict[str, str]] = custom.verify  # components: TypeScript and a test render
    reel: reel_job.Local = field(default_factory=lambda: reel_job.Local())  # Path 2: voice, words, stills, render, mix (made late: reel.job may be half-loaded here)


@dataclass
class Job:
    folder: Path
    data: dict[str, Any] = field(default_factory=dict)

    @property
    def id(self) -> str:
        return self.data["id"]

    @property
    def state(self) -> str:
        return self.data["state"]

    def log(self, line: str, state: str = "") -> None:
        self.data.setdefault("log", []).append(f"{datetime.now():%Y-%m-%d %H:%M} {line}")
        if state:
            self.data["state"] = state
        self.save()

    def save(self) -> None:
        self.folder.joinpath("job.json").write_text(json.dumps(self.data, ensure_ascii=False, indent=1),
                                                    encoding="utf-8")


def root(home: Path) -> Path:
    return home / "studio" / "queue"


def load(home: Path, job_id: str) -> Job:
    folder = root(home) / job_id
    if not job_id.replace("-", "").isalnum() or not folder.joinpath("job.json").is_file():
        raise QueueError(f"No job {job_id!r} (/studio queue lists them)")
    return Job(folder, json.loads(folder.joinpath("job.json").read_text(encoding="utf-8")))


def jobs(home: Path) -> list[Job]:
    found = sorted(p.parent for p in root(home).glob("*/job.json"))
    return [load(home, p.name) for p in found]


# ---------------------------------------------------------------- adding


def route(ctx: Any, who: str = "") -> str:
    """Who writes: "gemini", "claude-api" or "handoff" (Claude on your plan, asynchronous)."""
    if who == "gemini" or (not who and ctx.settings.writer == "gemini"):
        return "gemini"
    via = ctx.settings.claude_via
    if via == "api" or (via == "auto" and ctx.keys.claude):
        return "claude-api"
    if handoff.repo(ctx.http, ctx.secrets, ctx.settings.handoff_repo).ready:
        return "handoff"
    raise writer.WriterError("Claude needs ANTHROPIC_API_KEY, or the handoff repo (studio.handoff_repo and "
                             "GITHUB_HANDOFF_TOKEN: orchestrator/HANDOFF.md). Or: /studio make gemini <notes>")


def add(ctx: Any, notes: str, who: str = "", seconds: float = 0, look_name: str = "") -> Job:
    """A new job from notes; ``look_name``: a page profile for this job only (default studio.profile)."""
    if len(notes.split()) < 3:
        raise writer.WriterError("Give it something to work from: a topic with a few facts, or a draft script")
    look = profile.load(look_name or ctx.settings.profile, ctx.home)
    reel = look.section("render")
    if reel["engine"] == "reel" and reel_job.usable(look):
        raise QueueError(reel_job.usable(look))
    # a reel style says how Claude writes it (render.claude_via: handoff, through your plan, by default)
    how = "handoff" if reel["engine"] == "reel" and reel["claude_via"] in ("", "handoff") and who != "gemini" \
        and handoff.repo(ctx.http, ctx.secrets, ctx.settings.handoff_repo).ready else route(ctx, who)
    folder = _new_folder(root(ctx.home), f"{datetime.now():%Y%m%d-%H%M%S}")
    with _for(folder.name):
        return _add(ctx, notes, how, seconds, look, folder)


@contextmanager
def _for(job_id: str) -> Iterator[None]:
    """Model calls inside are logged with this job's id (its report adds them up)."""
    token = usage.JOB.set(job_id)
    try:
        yield
    finally:
        usage.JOB.reset(token)


def _add(ctx: Any, notes: str, how: str, seconds: float, look: profile.Profile, folder: Path) -> Job:
    folder.joinpath("asked.txt").write_text(notes, encoding="utf-8")  # yours; notes.txt adds the research
    notes, found = research.add_to(ctx.http, ctx.keys, ctx.settings, notes, brief.seconds_of(look, seconds), folder, how)
    folder.joinpath("notes.txt").write_text(notes, encoding="utf-8")
    job = Job(folder, {"id": folder.name, "created": datetime.now().isoformat(timespec="seconds"),
                       "profile": look.name, "seconds": seconds, "hook": 1, "picked": False, "via": how,
                       "writer": "claude (handoff)" if how == "handoff" else how, "stage": "script", "round": 0, "fixes": 0, "calls": 0, "wishes": [],
                       "state": "writing", "outputs": {}, "research": research.summary(found)})
    job.log(research.summary(found))
    if look.section("render")["engine"] == "reel":  # Path 2: the style's three.js page (reel/job.py)
        if how != "handoff":
            raise writer.WriterError(f"{look.name} renders with the reel engine, written through the handoff repo "
                                     "(studio.handoff_repo and GITHUB_HANDOFF_TOKEN: orchestrator/HANDOFF.md)")
        reel_job.start(job, look, notes, _issuer(ctx, job), ctx.home)
        return job
    if how == "handoff" and not found.facts and ctx.settings.research and research.by_claude(ctx.settings, how):
        _start(ctx, job, look, notes, with_research=True)  # a research subagent inside the writing run
        return job
    if how == "handoff" and not found.facts and ctx.settings.research:  # Gemini could not search: Claude does
        asked = folder.joinpath("asked.txt").read_text(encoding="utf-8")
        job.data.update(stage="research", calls=1)
        job.data["issue"] = _issue(ctx, job, "research", lambda hand: handoff.ask(hand, job.id, "research", research.for_claude(
            asked, brief.seconds_of(look, seconds), date.today(), job.id)))
        job.log(f"research: handoff issue #{job.data['issue']} opened")
        return job
    if how == "handoff":
        _start(ctx, job, look, notes)
        return job
    draft = writer.write(ctx.http, ctx.keys, ctx.settings, look, notes, seconds, folder, how == "claude-api")
    job.data.update(writer=draft.model, calls=draft.rounds, wishes=list(draft.wishes), title=draft.title)
    if rules.component_names(_json(job, "direction.json")):
        job.data["stage"] = "verify"
        job.log(f"written by {draft.model} in {draft.rounds} call(s); custom scenes are checked next")
        return job
    _keep(ctx, job, draft)
    return job


def _new_folder(parent: Path, stamp: str) -> Path:
    """A short id you can type (/studio pick <id>); -2, -3 … when two jobs start in one second."""
    parent.mkdir(parents=True, exist_ok=True)
    for n in range(1, 100):
        folder = parent / (stamp if n == 1 else f"{stamp}-{n}")
        try:
            folder.mkdir()
            return folder
        except FileExistsError:
            continue
    raise QueueError("too many jobs in one second")


def _keep(ctx: Any, job: Job, draft: writer.Draft) -> None:
    writer.save(draft, job.folder / "storyboard.json", job.data["profile"])
    if draft.wishes:
        writer.remember(draft, ctx.home, job.folder.joinpath("notes.txt").read_text(encoding="utf-8"))
    job.data.update(title=draft.title, words=draft.words(), writer=draft.model)
    job.log(f"written by {draft.model}: {draft.title}", "ready")


# ---------------------------------------------------------------- writing, call by call


def _start(ctx: Any, job: Job, look: profile.Profile, notes: str, with_research: bool = False) -> None:
    """The first issue (script and direction, in one run), with the job's rules and the checker. With
    ``with_research``, a subagent researches first in the same run (part 0)."""
    seconds = brief.seconds_of(look, job.data["seconds"])
    who = researcher_model(ctx.settings) if with_research else ""
    prompt = brief.writing(look, notes, job.data["seconds"], job.id, who)
    task = research.ask(notes, seconds, date.today()) + RESEARCH_REPLY if with_research else ""
    job.data.update(stage="script", round=0, calls=job.data["calls"] + 1, merged=True, researched_in_run=with_research)
    job.data["issue"] = _issue(ctx, job, brief.WRITING + (" (research by " + who + ")" if who else ""), lambda hand: handoff.start(
        hand, job.id, brief.params(look, notes, job.data["seconds"]), prompt, task))
    job.log(f"{brief.WRITING}: handoff issue #{job.data['issue']} opened")


def _hand(ctx: Any) -> Handoff:
    return handoff.repo(ctx.http, ctx.secrets, ctx.settings.handoff_repo)


def _issue(ctx: Any, job: Job, stage: str, send: Callable[[Handoff], int], round_: int = 0) -> int:
    """Opens a handoff issue (``send``) and records it for the job's report."""
    hand = _hand(ctx)
    hand.lane = SONNET if stage in ctx.settings.claude_sonnet_steps else ""
    number = send(hand)
    steps.mark(job.folder, stage, "asked", issue=number, round=round_, session=hand.session, fire_error=hand.fire_error,
               lane=hand.lane_used)
    return number


def _issuer(ctx: Any, job: Job) -> Callable[[str, Callable[[Handoff], int], int], int]:
    return lambda stage, send, round_: _issue(ctx, job, stage, send, round_)


def _json(job: Job, name: str) -> Any:
    return json.loads(job.folder.joinpath(name).read_text(encoding="utf-8"))


@dataclass(frozen=True)
class Writing:
    """What one writing step needs about its job."""
    ctx: Any
    tools: Tools
    job: Job
    look: profile.Profile
    notes: str
    seconds: float

    @property
    def params(self) -> rules.Params:
        return brief.params(self.look, self.notes, self.seconds)


def _writing(ctx: Any, tools: Tools, job: Job) -> Writing:
    return Writing(ctx, tools, job, profile.load(job.data["profile"], ctx.home),
                   job.folder.joinpath("notes.txt").read_text(encoding="utf-8"), job.data["seconds"])


def _ask(w: Writing, stage: str, prompt: str) -> None:
    """The next call's issue."""
    w.job.data.update(stage=stage, round=0, calls=w.job.data["calls"] + 1)
    w.job.data["issue"] = _issue(w.ctx, w.job, stage, lambda hand: handoff.ask(hand, w.job.id, stage, prompt))
    w.job.log(f"{stage}: handoff issue #{w.job.data['issue']} opened")


def _retry(w: Writing, stage: str, limit: int, prompt: str, problems: list[str], previous: str) -> None:
    """A fix request for this call, or the job fails once its retries are used."""
    if w.job.data["round"] >= limit:
        raise writer.WriterError(f"Claude's {stage} still failed the checks: " + "; ".join(problems[:3]))
    w.job.data.update(round=w.job.data["round"] + 1, calls=w.job.data["calls"] + 1)
    w.job.data["issue"] = _issue(w.ctx, w.job, stage, lambda hand: handoff.ask(
        hand, w.job.id, stage, brief.fix(stage, w.job.id, prompt, problems, previous), w.job.data["round"]),
        w.job.data["round"])
    w.job.log(f"{stage}: {len(problems)} problem(s), fix request #{w.job.data['issue']}")


def _previous(raw: Any) -> str:
    return json.dumps(raw, ensure_ascii=False, indent=1) if raw is not None else "(no readable answer)"


def _got_research(w: Writing) -> None:
    """Claude's research → added to your notes (none: your notes alone), then the script's issue."""
    found = research.from_claude(_hand(w.ctx).read(f"studio/{w.job.id}/{research.ANSWER}") or "")
    found.save(w.job.folder)
    notes = found.notes(w.job.folder.joinpath("asked.txt").read_text(encoding="utf-8"), date.today())
    w.job.folder.joinpath("notes.txt").write_text(notes, encoding="utf-8")
    w.job.data["research"] = research.summary(found)
    w.job.log(research.summary(found))
    _start(w.ctx, w.job, w.look, notes)


RESEARCH_REPLY = "\nReply with only the fact lines; whoever started you writes them down.\n"


def researcher_model(settings: Any) -> str:
    """The research subagent's model, as the Agent tool names them: haiku when studio.research_claude is a
    Haiku, otherwise sonnet."""
    return "haiku" if "haiku" in settings.research_claude else "sonnet"


def _take_research(w: Writing) -> Writing:
    """The facts the run's research subagent found → research.json and your notes (once)."""
    if not w.job.data.get("researched_in_run") or w.job.data.get("research_taken"):
        return w
    w.job.data["research_taken"] = True
    found = research.from_claude(_hand(w.ctx).read(f"studio/{w.job.id}/{research.ANSWER}") or "")
    found = replace(found, model=f"claude {researcher_model(w.ctx.settings)} (subagent, handoff)") if found.facts else found
    found.save(w.job.folder)
    notes = found.notes(w.job.folder.joinpath("asked.txt").read_text(encoding="utf-8"), date.today())
    w.job.folder.joinpath("notes.txt").write_text(notes, encoding="utf-8")
    w.job.data["research"] = research.summary(found)
    w.job.log(research.summary(found))
    return replace(w, notes=notes)


def _got_script(w: Writing) -> None:
    w = _take_research(w)
    raw, wrong = handoff.answer(_hand(w.ctx), w.job.id, "script")
    problems = [wrong] if wrong else rules.check_script(raw, w.params)
    merged = bool(w.job.data.get("merged"))  # the storyboard came in the same run
    if problems:
        prompt = brief.writing(w.look, w.notes, w.seconds, w.job.id) if merged else \
            brief.script(w.look, w.notes, w.seconds, w.job.id, True)
        _retry(w, brief.WRITING if merged else "script", writer.SCRIPT_RETRIES, prompt, problems, _previous(raw))
        return
    w.job.folder.joinpath("script.json").write_text(_previous(raw), encoding="utf-8")
    w.job.data["title"] = str(raw["title"]).strip()
    if merged:
        w.job.data.update(stage="direction", round=0)
        _got_direction(w)  # its fixes, if any, are direction-only issues
        return
    _ask(w, "direction", brief.direction(w.look, w.notes, raw, w.job.id, True))


def _got_direction(w: Writing) -> None:
    script = _json(w.job, "script.json")
    raw, wrong = handoff.answer(_hand(w.ctx), w.job.id, "direction")
    board, wishes = rules.take_wishes(raw)
    problems = [wrong] if wrong else rules.check_direction(board, script, w.params)
    if problems:
        _retry(w, "direction", w.ctx.settings.direction_retries,
               brief.direction(w.look, w.notes, script, w.job.id, True), problems, _previous(raw))
        return
    writer.keep(w.job.folder, script, board)
    w.job.data["wishes"] = wishes
    if rules.component_names(board):
        _ask(w, "animation", brief.animation(w.look.with_theme(board.get("theme")), board, script["title"], w.job.id, True))
        return
    _keep(w.ctx, w.job, _finish(w.job))


def _got_animation(w: Writing) -> None:
    board = _json(w.job, "direction.json")
    wanted = w.job.data.get("fixing") or list(rules.component_names(board).values())
    codes = handoff.components(_hand(w.ctx), w.job.id, wanted)
    written = writer.save_components(w.job.folder, codes, wanted)
    w.job.log(f"animation: {len(written)} of {len(wanted)} component(s) collected")
    _verify(w)


def _finish(job: Job) -> writer.Draft:
    return writer.finish(job.folder, job.data["writer"], job.data["calls"], job.data["wishes"])


def _verify(w: Writing) -> None:
    """Every component through TypeScript and a test render; failures go back once, then fall back."""
    board, job = _json(w.job, "direction.json"), w.job
    look = w.look.with_theme(board.get("theme"))  # the director's colours, as the render will use them
    names = list(rules.component_names(board).values())
    draft = _finish(job)
    boards = [storyboard.parse(draft.storyboard(n, job.data["profile"]), job.folder) for n in range(len(draft.hooks))]
    with steps.timed(job.folder, "check custom scenes", f"{len(names)} component(s): TypeScript + test render"):
        failed = w.tools.verify(w.ctx.settings, look, boards, job.folder)
    failed.update({n: "missing, or refused by the static check" for n in names if not job.folder.joinpath(n).is_file()})
    if failed and job.data["fixes"] < writer.COMPONENT_FIXES:
        job.data["fixes"] += 1
        title = job.data.get("title") or draft.title
        if job.data["via"] == "handoff":
            prompt = brief.animation(look, board, title, job.id, True, set(failed))
            previous = "\n\n".join(f"// file: {n}\n{job.folder.joinpath(n).read_text(encoding='utf-8')}"
                                    for n in failed if job.folder.joinpath(n).is_file())
            job.data.update(stage="animation", fixing=sorted(failed), calls=job.data["calls"] + 1)
            job.data["issue"] = _issue(w.ctx, job, "animation", lambda hand: handoff.ask(hand, job.id, "animation", brief.fix(
                "animation", job.id, prompt, [f"{n}: {p[:1500]}" for n, p in failed.items()], previous or "(none)"),
                job.data["fixes"]), job.data["fixes"])
            job.log(f"animation: {len(failed)} component(s) failed, fix request #{job.data['issue']}")
            return
        model = writer.Model(w.ctx.http, w.ctx.keys, w.ctx.settings, (ModelChoice(job.data["writer"]),))
        writer.animate(model, look, board, title, job.folder, {n: p[:1500] for n, p in failed.items()})
        job.data["calls"] += model.calls
        job.log(f"animation: {len(failed)} component(s) failed, asked {job.data['writer']} to fix them")
        _verify(w)
        return
    for name, problem in sorted(failed.items()):
        job.folder.joinpath(name).unlink(missing_ok=True)
        job.log(f"{name}: drawn as its fallback ({custom.headline(problem)})")
    _keep(w.ctx, job, _finish(job))


STEPS: dict[str, Callable[[Writing], None]] = {"research": _got_research, "script": _got_script, "direction": _got_direction,
                                               "animation": _got_animation}


def _collect(ctx: Any, job: Job, tools: Tools) -> bool:
    """One step of writing; False while Claude has not answered."""
    if job.data.get("engine") == "reel":
        if not _hand(ctx).answered(job.data["issue"]):
            return False
        steps.mark(job.folder, job.data["stage"], "answered", issue=job.data["issue"])
        reel_job.STEPS[job.data["stage"]](ctx, job, _hand(ctx), profile.load(job.data["profile"], ctx.home),
                                          _issuer(ctx, job), tools.reel)
        return True
    w = _writing(ctx, tools, job)
    if job.data["stage"] == "verify":
        _verify(w)
        return True
    if not _hand(ctx).answered(job.data["issue"]):
        return False
    steps.mark(job.folder, job.data["stage"], "answered", issue=job.data["issue"])
    STEPS[job.data["stage"]](w)
    return True


def longest_pause(board: storyboard.Storyboard) -> float:
    pauses = [0.0]
    for scene in board.scenes:
        for sentence in sentences(scene.say):
            d = direction.parse(sentence)
            pauses += [d.lead, *(p.pause for p in d.parts)]
    return max(pauses)


def _board(job: Job, hook: int) -> storyboard.Storyboard:
    name = "storyboard.json" if hook == 1 else f"storyboard.hook{hook}.json"
    return storyboard.load(job.folder / name)


def _pace(board: storyboard.Storyboard, made: video.Video) -> str:
    words = sum(said_words(scene.say) for scene in board.scenes)  # as spoken (numbers read out)
    return (f"{made.seconds:.1f} s, {words} words = {words / max(made.seconds, 1) * 60:.0f} wpm · voice "
            f"{made.voice_took:.0f} s · render {made.render_took:.0f} s · {made.job.name}")


def _clips(ctx: Any, job: Job, tools: Tools) -> dict[str, str]:
    """Hooks 2 and 3 as clips of the opening alone, to pick from (not once a hook was picked)."""
    if not ctx.settings.hook_clips or job.data["picked"]:
        return {}
    out = {}
    for n in (2, 3):
        clip = _board(job, n)
        clip = replace(clip, scenes=clip.scenes[:1])
        done = tools.video(ctx.http, ctx.keys, ctx.settings, ctx.home, clip, job.folder / f"hook{n}.mp4",
                           job.data["profile"])
        job.log(f"hook {n} clip: {_pace(clip, done)}")
        out[str(n)] = str(done.path)
    return out


def _render(ctx: Any, job: Job, tools: Tools) -> None:
    if job.data.get("engine") == "reel":
        job.data["outputs"] = reel_job.render(ctx, job, profile.load(job.data["profile"], ctx.home), tools.reel, tools.qc)
        job.log(job.data["outputs"]["qc"].replace("\n", " · "), "rendered")
        return
    board = _board(job, job.data["hook"])
    with steps.timed(job.folder, f"video (hook {job.data['hook']})", "voice + render"):
        made = tools.video(ctx.http, ctx.keys, ctx.settings, ctx.home, board, job.folder / "video.mp4", job.data["profile"])
    job.log(f"video (hook {job.data['hook']}): {_pace(board, made)}")
    for note in made.notes:
        job.log(f"  {note}")
    with steps.timed(job.folder, "other hooks' clips"):
        clips = _clips(ctx, job, tools)
    out = {"video": str(made.path), "seconds": made.seconds, "notes": list(made.notes), "hooks": clips}
    pick = json.loads((job.folder / "storyboard.cover.json").read_text(encoding="utf-8"))
    started = time.monotonic()
    with steps.timed(job.folder, "cover"):
        out["cover"] = str(tools.cover(ctx.http, ctx.keys, ctx.settings, ctx.home, board, job.folder / "cover.png",
                                       pick["scene"], pick["words"], job.data["profile"]))
    job.log(f"cover: scene {pick['scene']}, \"{pick['words']}\" · {time.monotonic() - started:.0f} s")
    with steps.timed(job.folder, "quality check"):
        report = tools.qc(made.path, made.seconds, longest_pause(board))
    flat = video.flat_report(made.notes)  # a warning, like dead air: the video still goes out
    out.update(qc=report.summary() + (f"\n{flat}" if flat else ""), passed=report.passed)
    job.data["outputs"] = out
    job.log(report.summary().replace("\n", " · "), "rendered")


def _small(path: Path) -> Path:
    """A copy Telegram accepts (bots upload at most 50 MB)."""
    if path.stat().st_size <= PROXY_MB * 1_000_000:
        return path
    small = path.with_name(path.stem + "-preview.mp4")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(path), "-vf", "scale=720:-2", "-c:v", "libx264",
                    "-crf", "28", "-preset", "veryfast", "-c:a", "aac", "-b:a", "128k", str(small)],
                   capture_output=True, timeout=900, check=True)
    return small


def _deliver(ctx: Any, job: Job) -> None:
    with steps.timed(job.folder, "delivery", "Telegram" + (" + Drive" if drive.ready(ctx.secrets) else "")):
        message = _send(ctx, job)
    full = report(ctx, job)
    tg = Telegram(ctx.http, ctx.secrets)
    tg.file(job.folder / steps.REPORT, f"Step-by-step report · job {job.id}")
    tg.text(message.replace("\n\n", f"\n{steps.short(full)}\n\n", 1))
    job.log("delivered", "done")


def _try_delivery(ctx: Any, job: Job) -> str:
    """Sending is not making: a video that failed to reach Telegram or Drive stays rendered (made, waiting to
    be sent), and every run tries again. The reason is logged and told once, not on every run."""
    title = job.data.get("title", job.id)
    try:
        _deliver(ctx, job)
    except STEP_ERRORS as exc:
        why = (str(exc).splitlines() or [""])[0][:200]  # no HTML error pages
        if job.data.get("delivery_error") == why:
            return ""
        job.data["delivery_error"] = why
        job.log(f"not sent yet (retried each run): {why}")
        return f"🎞 {title}: made but not sent yet (job {job.id}): {why}. The video: {job.data['outputs']['video']}"
    job.data.pop("delivery_error", None)
    job.save()
    return f"🎬 {title}: delivered (job {job.id})"


def report(ctx: Any, job: Job) -> str:
    """Every step with its time and tokens (steps.py); saved as report.md in the job's folder."""
    issues = sorted({int(r["issue"]) for r in steps.read(job.folder) if r.get("event") == "asked" and r.get("issue")})
    claude = steps.claude_usage(job.folder, _hand(ctx) if issues else None, issues)
    since = datetime.now(usage.TZ) - timedelta(days=30)
    calls = [c for c in usage.read_calls(since) if c.job == job.id]
    text = steps.build(job.data, job.folder, calls, claude)
    job.folder.joinpath(steps.REPORT).write_text(text, encoding="utf-8")
    return text


def _send(ctx: Any, job: Job) -> str:
    """Uploads the video, cover and hook clips (and to Drive); returns the message that goes with them."""
    out = job.data["outputs"]
    tg = Telegram(ctx.http, ctx.secrets)
    title = job.data.get("title", job.id)
    tg.upload("sendVideo", "video", _small(Path(out["video"])),
              f"🎬 {title} · {out['seconds']:.1f} s · hook {job.data['hook']} · job {job.id}")
    tg.upload("sendPhoto", "photo", Path(out["cover"]), f"Cover · {title}")
    for n, clip in sorted(out.get("hooks", {}).items()):
        tg.upload("sendVideo", "video", Path(clip), f"Hook {n} · /studio pick {job.id} {n}")
    if out["passed"] and drive.ready(ctx.secrets):
        out["drive"] = {"video": drive.upload(ctx.http, ctx.secrets, Path(out["video"]), f"{title} ({job.id}).mp4"),
                        "cover": drive.upload(ctx.http, ctx.secrets, Path(out["cover"]), f"{title} ({job.id}) cover.png",
                                              "image/png")}
    lines = [out["qc"], *out.get("notes", [])]
    sites = research.Findings.load(job.folder).sites()
    if sites:
        lines.append(f"Facts researched from: {', '.join(sites[:8])}")
    if out.get("drive"):
        lines.append(f"Drive: {out['drive']['video']}")
    elif out["passed"]:
        lines.append(f"Drive: not signed in ({drive.LOGIN})")
    script = job.folder.joinpath("storyboard.txt").read_text(encoding="utf-8")
    return "\n".join([f"🎬 {title} (job {job.id})", *lines, "", script])


# ---------------------------------------------------------------- running


def in_window(window: str, now: datetime) -> bool:
    start, end = (clock.fromisoformat(t) for t in window.split("-"))
    at = now.time()
    return start <= at < end if start < end else at >= start or at < end


@contextmanager
def _lock(home: Path) -> Iterator[bool]:
    root(home).mkdir(parents=True, exist_ok=True)
    with root(home).joinpath(".lock").open("w") as f:
        try:
            fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            yield False
            return
        try:
            yield True
        finally:
            fcntl.flock(f, fcntl.LOCK_UN)


def _advance(ctx: Any, job: Job, tools: Tools, render: bool) -> str:
    if job.state == "writing" and not _collect(ctx, job, tools):
        return ""
    if job.state == "ready" and render:
        _render(ctx, job, tools)
    if job.state == "rendered":
        return _try_delivery(ctx, job)
    return f"✍️ {job.data.get('title', job.id)}: written, renders in {ctx.settings.render_window}" \
        if job.state == "ready" and not render else ""


def run(ctx: Any, now: datetime | None = None, force: bool = False, tools: Tools | None = None) -> str:
    """One pass over the queue. Returns what to tell you ("" when there was nothing new).

    The quick work comes first: every writing job's answer is collected, checked and its next Claude run opened
    (Claude then writes while this machine renders). Renders follow one at a time, the whole machine each, and
    the writing jobs are looked at again between renders, so a hand-in never waits behind more than one render."""
    tools = tools or Tools()
    said: list[str] = []
    with _lock(ctx.home) as mine:
        if not mine:
            return "A studio run is already going." if force else ""
        found = [j for j in jobs(ctx.home) if j.state not in ("done", "failed")]

        def step(job: Job, do: Callable[[], str]) -> None:
            try:
                with _for(job.id):
                    said.append(do())
            except STEP_ERRORS as exc:
                job.data["error"] = str(exc)[:500]
                job.log(f"failed: {(str(exc).splitlines() or [''])[0][:200]}", "failed")  # no HTML error pages
                said.append(f"⚠️ studio job {job.id} failed: {str(exc)[:300]}")

        def writing() -> None:
            for job in found:
                if job.state == "writing":
                    step(job, lambda job=job: (_collect(ctx, job, tools), "")[1])

        writing()
        for job in found:
            if job.state in ("ready", "rendered"):
                render = force or in_window(ctx.settings.render_window, now or datetime.now())
                step(job, lambda job=job, render=render: _advance(ctx, job, tools, render))
                if render:
                    writing()
    return "\n".join(s for s in said if s)


def pick(ctx: Any, job_id: str, hook: int) -> Job:
    job = load(ctx.home, job_id)
    if not 1 <= hook <= 3 or job.state not in ("rendered", "done", "ready", "failed"):
        raise QueueError(f"Hook 1, 2 or 3 of a written job; {job_id} is {job.state}")
    # the same hook again on a failed job is a retry: the other hooks' clips are still wanted
    retry = job.state == "failed" and hook == job.data["hook"] and not job.data["picked"]
    job.data.update(hook=hook, picked=not retry, outputs={})
    job.data.pop("error", None)
    job.log(f"hook {hook} picked" if not retry else "retry", "ready")
    return job


def status(ctx: Any, last: int = 10) -> str:
    found = jobs(ctx.home)[-last:]
    if not found:
        return "No studio jobs yet. /studio make <notes>"
    marks = {"writing": "✍️", "ready": "⏳", "rendered": "🎞", "done": "✅", "failed": "⚠️"}
    return "\n".join(f"{marks.get(j.state, '·')} {j.id} {j.state}"
                     + (f" ({j.data.get('stage', '')})" if j.state == "writing" else "") + f": {j.data.get('title', '')}"
                     + (f" ({j.data['error'][:80]})" if j.state == "failed" else "") for j in found)
