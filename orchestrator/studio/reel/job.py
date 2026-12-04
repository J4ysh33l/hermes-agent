"""Path 2 in the queue: a job whose profile says ``render: {engine: reel}`` is made by the style's three.js page
(styles/<style>/reel) instead of Remotion. Claude works through the handoff repo, at most RUNS runs per video:

    run 1  reel script    script.json + shots.json (+ custom/*.js: sets and props the library lacks, reel/custom.py), checked by Claude itself with tools/reel_check.py (the same
                          reel/check.py Hermes runs, with the style's vocab.json), at most 2 fix tries in the run
    run 2  reel critique  Hermes voices the script, aligns the words and renders review stills (540×960, no bloom or
                          DOF) into the handoff repo; Claude judges them against the style's critique.md →
                          critique.json {"verdict": "ok" | "fix", "shots": [{shot, point, problem, fix}]}; the gate keeps
                          only fixes for real shots that name a rubric point. The stills' safe-area probe
                          (reel/safe.py: heads under the captions or cut by the frame) goes to the critic as facts
    run 3  reel fix       the critic's fixes and every problem the stills' blocking checks measured (reel/safe.py:
                          a face hidden or crossed, a back to the camera, heads cut, overlapping or under the captions,
                          someone sunk into the floor, a washed-out frame): shots.json again, the script locked
    run 4  reel polish    only if the check after the fix (the stills and their checks again) still finds problems:
                          those problems alone, with the new review sheets

The review stills are the start, middle and end of every shot, labelled, on sheets of six shots (stills.mjs --us).

Hermes checks every answer again. A failed check costs a fix run while runs remain; after the last run a failing
fix falls back to the last plan that passed. Then the job is ``ready`` and renders in the window like any other:
the full 1080×1920 render (the profile's ``render.workers``), the mix (-14 LUFS), the quality check plus the safe
area of the final plan, a cover frame, and the same delivery. The job's folder keeps the reel's own files in ``reel/`` (script, shots, audio, cache).
Every run and every local step is timed in steps.jsonl (steps.py), with the run's tokens from its issue; handoff runs
are your Claude plan's usage, not billed.
"""

from __future__ import annotations

import json
import re
import subprocess
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path
from string import Template
from typing import Any

from .. import brief, handoff, steps
from . import check, custom, run, safe, speak, words
from .paths import STYLES, ReelError, home as default_home, reel_dir

RUNS = 4
SCRIPT, CRITIQUE, FIX, POLISH = "reel script", "reel critique", "reel fix", "reel polish"
STAGES = (SCRIPT, CRITIQUE, FIX, POLISH)
POINTS = ("--us", "0.12,0.5,0.88")  # the review stills: start, middle and end of every shot
HERE = Path(__file__).parent
CHECKER = '''"""Checks a reel's shots.json against its script.json and the style's vocab.json. Written by Hermes; the rules
are tools/reel/check.py (Hermes runs the same file).

    python3 tools/reel_check.py studio/<job>
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from reel.check import check  # noqa: E402

rep = check(Path(sys.argv[1]))
print(rep.text())
sys.exit(1 if rep.errors else 0)
'''


@dataclass
class Local:
    """The slow local steps (tests replace them). Looked up when a Local is made, not when this module loads:
    speak and words import studio.chat → queue → this module, so they may be half-loaded at that point."""
    voice: Callable[..., Any] = field(default_factory=lambda: speak.speak)   # (style, home, data, out) → voice.Speech
    words: Callable[..., list] = field(default_factory=lambda: words.make)   # (home, data) → [{w, t, e, line, i}]
    stills: Callable[..., Path] = field(default_factory=lambda: run.stills)  # (page, out, data=, post=)
    render: Callable[..., Path] = field(default_factory=lambda: run.render)  # (page, out, preview, workers, data=)
    mix: Callable[..., Path] = field(default_factory=lambda: run.mix)        # (page, silent, out, data=)
    probe: Callable[..., Path] = field(default_factory=lambda: run.probe)    # (page, out, data=) → out.probe.json
    times: dict[str, float] = field(default_factory=dict)


def handoff_tools() -> dict[str, str]:
    """tools/reel_check.py and the modules it runs (standard library only), copied as they are."""
    files = {"tools/reel_check.py": CHECKER, "tools/reel/__init__.py": ""}
    files.update({f"tools/reel/{n}": (HERE / n).read_text(encoding="utf-8") for n in ("check.py", "custom.py", "script.py", "paths.py")})
    return files


def _style_files(style: str, job: str, home: Path | None = None) -> dict[str, str]:
    page = reel_dir(style)
    folder = STYLES / style
    files = {f"studio/{job}/style.md": (folder / f"{style}.prompt.md").read_text(encoding="utf-8"),
             f"studio/{job}/catalogue.md": (page / "README.md").read_text(encoding="utf-8"),
             f"studio/{job}/example/script.json": (page / "script.json").read_text(encoding="utf-8"),
             f"studio/{job}/example/shots.json": (page / "shots.json").read_text(encoding="utf-8")}
    if (page / "vocab.json").is_file():
        files[f"studio/{job}/vocab.json"] = (page / "vocab.json").read_text(encoding="utf-8")
    for f in sorted((page / "custom-examples").glob("*.js")):  # worked custom modules (catalogue.md points at them)
        files[f"studio/{job}/example/custom/{f.name}"] = f.read_text(encoding="utf-8")
    for name, c in custom.saved(home or default_home(), style).items():  # earlier videos' custom sets, to reuse
        files[f"studio/{job}/saved/{name}.js"] = c["src"]
    return files


RECENT = 5  # videos whose sets the writer is told about
SHARED = "custom-sets"  # the handoff repo's copy of every style's saved sets: any session, or a hosted Hermes, has them


def pull_sets(hand: Any, home: Path, style: str) -> list[str]:
    """Bring the handoff repo's saved custom sets for this style into this home (the ones it lacks). Returns the names."""
    folder = f"{SHARED}/{style}"
    names = hand.list(folder)
    if "index.json" not in names:
        return []
    index = json.loads(hand.read(f"{folder}/index.json") or "{}")
    mine = custom.saved(home, style)
    modules = {n: hand.read(f"{folder}/{n}.js") for n in index if n not in mine and f"{n}.js" in names}
    recent = json.loads(hand.read(f"{folder}/recent.json") or "[]") if "recent.json" in names else None
    return custom.merge(home, style, index, {n: t for n, t in modules.items() if t is not None}, recent)


def share_sets(hand: Any, home: Path, style: str) -> int:
    """Commit this style's saved sets (index, recent videos, modules) to the handoff repo, after merging its copy in,
    so no session's sets are lost. Returns the number of files sent (unchanged files cost nothing)."""
    pull_sets(hand, home, style)
    out = custom.saved_dir(home, style)
    files = [f for f in (out / "index.json", out / "recent.json", *sorted(out.glob("*.js"))) if f.is_file()]
    for f in files:
        hand.put(f"{SHARED}/{style}/{f.name}", f.read_text(encoding="utf-8"))
    return len(files)


def recent_sets(home: Path, style: str) -> str:
    """The set types the last videos in this style used, so the writer does not reach for the same ones again."""
    try:
        got = json.loads((custom.saved_dir(home, style) / "recent.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return "(no earlier videos in this style)"
    counts: dict[str, int] = {}
    for video in got[-RECENT:]:
        for t in video:
            counts[t] = counts.get(t, 0) + 1
    return ", ".join(f"{t} (in {n} of the last {len(got[-RECENT:])} videos)" for t, n in
                     sorted(counts.items(), key=lambda x: -x[1])) or "(none)"


def _remember(home: Path, style: str, doc: dict) -> None:
    worlds = doc.get("worlds") or ({"main": doc["world"]} if doc.get("world") else {})
    types = sorted({w if isinstance(w, str) else str((w or {}).get("type")) for w in worlds.values()})
    f = custom.saved_dir(home, style) / "recent.json"
    try:
        got = json.loads(f.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        got = []
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps([*got, types][-20:]) + "\n", encoding="utf-8")


def saved_text(home: Path, style: str, job: str) -> str:
    got = custom.saved(home, style)
    if not got:
        return "(none yet)"
    return "\n".join(f'- {n} ({c.get("kind", "world")}, fallback {c.get("fallback")}): {c.get("brief", "")} '
                     f"→ studio/{job}/saved/{n}.js" for n, c in sorted(got.items()))


def vocab_text(style: str) -> str:
    f = reel_dir(style) / "vocab.json"
    if not f.is_file():
        return "(this style has no vocab.json yet: use only what catalogue.md and the example show)"
    vocab = json.loads(f.read_text(encoding="utf-8"))
    return "\n".join(f"- {k}: {', '.join(v)}" for k, v in vocab.items())


def shots_prompt(look: Any, notes: str, seconds: float, job: str, home: Path | None = None) -> str:
    home = home or default_home()
    w = look.section("writing")
    secs = brief.seconds_of(look, seconds)
    target = brief.target_words(look, secs)
    return brief._fill("reel-shots", job=job, style=look.name, seconds=round(secs), words=target,
                       delivery=brief.delivery_guide(look) or "No narrator profile: leave \"delivery\" out.",
                       low=round(target * 0.85), high=round(target * 1.1), tone=w["tone"], humour=w["humour"] or "none",
                       language=brief.LANGUAGES[w["language"]], vocab=vocab_text(look.name), notes=notes.strip(),
                       hooks=", ".join(w.get("hooks") or []) or "the bible's", saved=saved_text(home, look.name, job),
                       recent=recent_sets(home, look.name), hand_in=_hand_in(job))


def critique_prompt(look: Any, job: str, said: list[dict], measured: list[dict] | None = None,
                    doc: dict | None = None, fell_back: list[dict] | None = None, sheets: list[str] | None = None) -> str:
    refs = list(look.section("render")["references"])
    found = ("Hermes measured these problems in the stills (the blocking checks: faces hidden or crossed, backs to the "
             "camera, heads cut, overlapping or under the captions, sunk figures, washed-out frames). They go to the fix "
             "run already, so don't list them again; look for what a measurement can't see:\n" + safe.text(measured)) \
        if measured else "Hermes measured no blocking problems (no face hidden or crossed, no back to the camera, no head " \
                         "cut or under the captions, no washed-out frame)."
    found += "\n\n" + _facts(doc or {}, fell_back or [])
    sheets = sheets or ["sheet.jpg"]
    return brief._fill("reel-critique", job=job, style=look.name, hand_in=_hand_in(job), measured=found,
                       sheets=", ".join(f"`studio/{job}/stills/{n}`" for n in sheets), count=len(sheets),
                       said="\n".join(f"- shot {s['shot']} ({s['start']:.1f}-{s['end']:.1f} s): \"{s['said']}\"" for s in said),
                       references=(" and the style's reference frames in `studio/" + job + "/references/`" if refs else ""))


def _facts(doc: dict, fell_back: list[dict]) -> str:
    """What the critic checks the pictures against: the real people and their likeness, the custom sets and props
    with their briefs, and the modules the page could not build (their fallback is in the stills instead)."""
    people = [f'- {n} is {c["who"]}: {", ".join(map(str, c.get("likeness") or []))}' for n, c in (doc.get("cast") or {}).items()
              if isinstance(c, dict) and c.get("who")]
    made = [f'- {n} ({c.get("kind", "world")}): {c.get("brief", "")}' for n, c in custom.entries(doc).items() if isinstance(c, dict)]
    out = [("Real people in the cast, and the likeness each must show (rubric: real people):\n" + "\n".join(people))
           if people else "No real people in the cast."]
    if made:
        out.append("Custom sets and props written for this video, with their briefs (judge each against its brief):\n"
                   + "\n".join(made))
    if fell_back:
        out.append("These custom modules FAILED on the page, so their fallback was drawn instead: fix the module "
                   "(its code is in custom/) or the set is wrong in the video:\n" + custom.text(fell_back))
    return "\n\n".join(out)


def fix_prompt(look: Any, job: str, verdict: dict) -> str:
    fixes = "\n".join(f"- shot {s.get('shot')}" + (" (measured)" if s.get("measured") else
                                                   f" (rubric point {s['point']})" if s.get("point") else "")
                      + f": {s.get('problem', '')} → {s.get('fix', '')}" for s in verdict.get("shots") or [])
    return brief._fill("reel-fix", job=job, style=look.name, fixes=fixes or "- " + str(verdict.get("notes", "")),
                       hand_in=_hand_in(job))


def polish_prompt(look: Any, job: str, measured: list[dict], sheets: list[str]) -> str:
    return brief._fill("reel-polish", job=job, style=look.name, problems=safe.text(measured), hand_in=_hand_in(job),
                       sheets=", ".join(f"`studio/{job}/check/{n}`" for n in sheets) or "(none)")


def _hand_in(job: str) -> str:
    return Template(brief.HAND_IN).substitute(job=job)


def data(job_folder: Path) -> Path:
    return job_folder / "reel"


# ---------------------------------------------------------------- the runs


def usable(look: Any) -> str:
    """Why this profile's reel page cannot make a video from notes ("" when it can)."""
    try:
        page = reel_dir(look.name)
    except ReelError as exc:
        return str(exc)
    if not (page / "vocab.json").is_file():  # the page builds its shots from data, and says from which names
        return (f"{look.name}'s page draws one fixed story; it takes no shot plan yet (no vocab.json), so it cannot "
                "make new videos from notes")
    return ""


def start(job: Any, look: Any, notes: str, issue: Callable[[str, Callable[[Any], int], int], int],
          home: Path | None = None) -> None:
    """Run 1's issue, with the checker, the style's bible, catalogue, example and vocabulary."""
    if usable(look):
        raise ReelError(usable(look))
    data(job.folder).mkdir(exist_ok=True)
    job.data.update(engine="reel", style=look.name, stage=SCRIPT, round=0, runs=1, calls=job.data.get("calls", 0) + 1)

    def send(hand: Any) -> int:
        try:  # the sets earlier videos made in any session, so the writer can reuse them
            got = pull_sets(hand, home or default_home(), look.name)
            if got:
                job.log(f"custom: {', '.join(got)} from the handoff repo")
        except Exception as exc:  # noqa: BLE001 - a read that fails leaves the writer this home's sets
            job.log(f"custom: the handoff repo's saved sets not read ({exc})")
        prompt = shots_prompt(look, notes, job.data["seconds"], job.id, home)
        for path, text in handoff_tools().items():
            hand.put(path, text)
        return hand.send(_style_files(look.name, job.id, home), f"studio {job.id}: {SCRIPT}", prompt)

    job.data["issue"] = issue(SCRIPT, send, 0)
    job.log(f"{SCRIPT}: handoff issue #{job.data['issue']} opened (run 1 of {RUNS})")


def _ask(job: Any, stage: str, prompt: str, issue: Callable, files: dict[str, str | bytes] | None = None) -> None:
    if job.data["runs"] >= RUNS:
        raise ReelError(f"{stage}: no Claude runs left ({RUNS} per video)")
    job.data.update(stage=stage, runs=job.data["runs"] + 1, calls=job.data.get("calls", 0) + 1)
    title = f"studio {job.id}: {stage}" + (f" fix {job.data['round']}" if job.data["round"] else "")
    job.data["issue"] = issue(stage, lambda hand: hand.send(files or {}, title, prompt), job.data["round"])
    job.log(f"{stage}: handoff issue #{job.data['issue']} opened (run {job.data['runs']} of {RUNS})")


def _fetch(hand: Any, job: Any, names: tuple[str, ...]) -> dict[str, str]:
    got = {}
    for name in names:
        text = hand.read(f"studio/{job.id}/{name}")
        if text is None:
            raise ReelError(f"Claude handed in no {name} (studio/{job.id}/{name})")
        got[name] = text
    return got


def _fetch_custom(hand: Any, job: Any, shots_text: str) -> list[str]:
    """The custom modules shots.json names → the job's reel/custom/ (stale ones removed). Returns the problems."""
    d = data(job.folder)
    try:
        names = custom.files(d, json.loads(shots_text))
    except (ValueError, AttributeError):
        return []
    folder = d / "custom"
    for old in folder.glob("*.js") if folder.is_dir() else []:
        old.unlink()
    missing = []
    for rel in names:
        if not rel.startswith("custom/") or ".." in rel:
            continue  # the check says why
        text = hand.read(f"studio/{job.id}/{rel}")
        if text is None:
            missing.append(f"Claude handed in no {rel} (studio/{job.id}/{rel})")
            continue
        folder.mkdir(exist_ok=True)
        (d / rel).write_text(text, encoding="utf-8")
    return missing


def _check(job: Any, style: str, voiced: bool = True) -> check.Report:
    try:
        return check.check(data(job.folder), page=reel_dir(style), voiced=voiced)
    except (ValueError, KeyError, TypeError, ReelError) as exc:  # not JSON, or not the shape the checker reads
        return check.Report(errors=[f"{exc.__class__.__name__}: {exc}"])


def _voice(ctx: Any, job: Any, local: Local) -> None:
    d = data(job.folder)
    with steps.timed(job.folder, "reel voice", "script.json → audio/vo.wav"):
        sp = local.voice(job.data["style"], ctx.home, d, d / "audio/vo.wav")
    with steps.timed(job.folder, "reel words", "forced alignment → audio/words.json"):
        found = local.words(ctx.home, d)
    job.data["voice_seconds"] = round(float(getattr(sp, "seconds", 0) or 0), 2)
    job.data["voice_flat"] = list(getattr(sp, "flat", ()) or ())  # the flatness check (voice.flat_problems)
    if job.data["voice_flat"]:
        job.log("voice: flat: " + "; ".join(job.data["voice_flat"]))
    job.data["words"] = len(found)


def got_script(ctx: Any, job: Any, hand: Any, look: Any, issue: Callable, local: Local) -> None:
    """Run 1 answered: check the shots while the voice is recorded (in parallel), then check them again on the real
    word times, render the review stills and open the critique run."""
    d = data(job.folder)
    d.mkdir(exist_ok=True)
    try:
        got = _fetch(hand, job, ("script.json", "shots.json"))
    except ReelError as exc:
        return _retry(job, look, issue, [str(exc)])
    (d / "script.json").write_text(got["script.json"], encoding="utf-8")
    (d / "shots.json").write_text(got["shots.json"], encoding="utf-8")
    missing = _fetch_custom(hand, job, got["shots.json"])
    if missing:
        return _retry(job, look, issue, missing)
    try:
        job.data["title"] = str(json.loads(got["script.json"]).get("title") or job.data.get("title", "")).strip()
    except ValueError:
        pass
    with ThreadPoolExecutor(1) as pool:
        # the voice (a minute or more) starts at once; its lines are cached, so a fix run that keeps them is free
        voiced = pool.submit(_voice, ctx, job, local)
        rep = _check(job, look.name, voiced=False)  # meanwhile: names, refs and order on the script's words
        if rep.errors:
            voiced.result()
            return _retry(job, look, issue, rep.errors)
        voiced.result()
    rep = _check(job, look.name)  # on the real word times: shot lengths
    if rep.errors:
        return _retry(job, look, issue, rep.errors)
    (d / "shots.good.json").write_text(got["shots.json"], encoding="utf-8")  # the plan to fall back on
    job.log(f"{SCRIPT}: script and shots pass the check" + (f" ({len(rep.warnings)} warning(s))" if rep.warnings else ""))
    _critique(job, look, issue, local)


def _retry(job: Any, look: Any, issue: Callable, problems: list[str]) -> None:
    """Run 1 failed Hermes' check: a fix run while runs remain (the problems and the previous answer)."""
    d = data(job.folder)
    previous = "\n\n".join(f"// {n}\n{(d / n).read_text(encoding='utf-8')}" for n in ("script.json", "shots.json")
                           if (d / n).is_file()) or "(no readable answer)"
    if job.data["runs"] >= 2:  # one try again at most: the critique and the fix need theirs
        raise ReelError(f"{SCRIPT}: Claude's shots still fail the check: " + "; ".join(problems[:3]))
    job.data["round"] += 1
    prompt = brief.fix(SCRIPT, job.id, shots_prompt(look, job.folder.joinpath("notes.txt").read_text(encoding="utf-8"),
                                                    job.data["seconds"], job.id), problems[:20], previous)
    _ask(job, SCRIPT, prompt, issue)


def _review(job: Any, local: Local, folder: str = "stills") -> tuple[dict[str, str | bytes], list[dict], list[dict]]:
    """Review stills of the plan as it is (start, middle and end of every shot, labelled, on sheets of six shots) →
    (the files for the handoff repo, the problems the blocking checks measured, the custom modules that fell back)."""
    d = data(job.folder)
    sheet = d / folder / "sheet.jpg"
    sheet.parent.mkdir(exist_ok=True)
    for old in sheet.parent.glob("sheet-*.jpg"):
        old.unlink()
    step = "reel stills" if folder == "stills" else "reel check"
    with steps.timed(job.folder, step, "540×960, post off: start, middle and end of every shot, with the blocking checks"):
        local.stills(reel_dir(job.data["style"]), sheet, data=d, post=False, extra=POINTS)
    files: dict[str, str | bytes] = {}
    for f in sorted(Path(str(sheet) + ".d").glob("*.jpg")):  # the middle frames, to look closer at one shot
        if not re.search(r"-[ac]\.jpg$", f.name):
            files[f"studio/{job.id}/{folder}/{f.name.replace('-b.jpg', '.jpg')}"] = f.read_bytes()
    sheets = sorted(sheet.parent.glob("sheet-*.jpg")) or ([sheet] if sheet.is_file() else [])
    for f in sheets:
        files[f"studio/{job.id}/{folder}/{f.name}"] = f.read_bytes()
    measured = safe.read(Path(str(sheet) + ".probe.json"))
    (d / f"{folder}.measured.json").write_text(json.dumps(measured, ensure_ascii=False, indent=1), encoding="utf-8")
    return files, measured, custom.failed(Path(str(sheet) + ".custom.json"))


def _critique(job: Any, look: Any, issue: Callable, local: Local) -> None:
    d = data(job.folder)
    files, measured, fell_back = _review(job, local)
    rubric = STYLES.parent / str(look.section("render")["critique"])
    files[f"studio/{job.id}/critique.md"] = rubric.read_text(encoding="utf-8") if rubric.is_file() else \
        "(no rubric for this style yet: judge against style.md)"
    for ref in look.section("render")["references"]:
        f = STYLES.parent / str(ref)
        if f.is_file():
            files[f"studio/{job.id}/references/{f.name}"] = f.read_bytes()
    job.data["round"] = 0
    sheets = sorted(n.rsplit("/", 1)[1] for n in files if re.search(r"/stills/sheet(-\d+)?\.jpg$", n))
    job.log(f"stills: {len(sheets)} review sheet(s) committed to the handoff repo; blocking checks: "
            + (f"{len(measured)} problem(s)" if measured else "ok")
            + (f"; custom modules that fell back: {', '.join(str(f.get('name')) for f in fell_back)}" if fell_back else ""))
    doc = json.loads((d / "shots.json").read_text(encoding="utf-8"))
    _ask(job, CRITIQUE, critique_prompt(look, job.id, check.timeline(d), measured, doc, fell_back, sheets), issue, files)


def _measured(job: Any, folder: str = "stills") -> list[dict]:
    try:
        got = json.loads((data(job.folder) / f"{folder}.measured.json").read_text(encoding="utf-8"))
        return [m for m in got if isinstance(m, dict)]
    except (OSError, ValueError):
        return []


def rubric_points(look: Any) -> int:
    """How many numbered points the style's critique.md has (0: no rubric)."""
    rubric = STYLES.parent / str(look.section("render")["critique"])
    text = rubric.read_text(encoding="utf-8") if rubric.is_file() else ""
    return max((int(n) for n in re.findall(r"^(\d+)\. ", text, re.M)), default=0)


def gate(verdict: Any, shots: int, points: int) -> tuple[dict, list[str]]:
    """The critique gate: a "fix" is spent only on real shots, each naming the rubric point it fails.
    Returns the verdict with only the fixes that pass, and why the others were dropped. A "fix" left with none is "ok"."""
    if not isinstance(verdict, dict):
        return {"verdict": "ok"}, ["the verdict is not a JSON object"]
    said = str(verdict.get("verdict", "ok")).lower()
    if said not in ("ok", "fix"):
        return {**verdict, "verdict": "ok", "shots": []}, [f'verdict "{said}" is neither "ok" nor "fix"']
    kept, dropped = [], []
    for s in verdict.get("shots") or [] if said == "fix" else []:
        k, point = (s.get("shot"), s.get("point")) if isinstance(s, dict) else (None, None)
        if not isinstance(k, int) or not 0 <= k < shots:
            dropped.append(f"shot {k!r} is not a shot of the plan (0-{shots - 1})")
        elif points and (not isinstance(point, int) or not 1 <= point <= points):
            dropped.append(f"shot {k}: rubric point {point!r} is not one of 1-{points}")
        elif not str(s.get("fix", "")).strip():
            dropped.append(f"shot {k}: no fix given")
        else:
            kept.append(s)
    if said == "fix" and not kept:
        dropped.append("no fix left: rendering the plan as it is")
        said = "ok"
    return {**verdict, "verdict": said, "shots": kept}, dropped


def got_critique(ctx: Any, job: Any, hand: Any, look: Any, issue: Callable, local: Local) -> str:
    """Run 2 answered: "ok" → ready; "fix" → run 3 (only fixes that pass the gate). Returns the verdict."""
    d = data(job.folder)
    try:
        verdict = json.loads(_fetch(hand, job, ("critique.json",))["critique.json"])
    except (ReelError, ValueError) as exc:
        job.log(f"{CRITIQUE}: no readable verdict ({exc}); rendering the plan as it is")
        verdict = {"verdict": "ok"}
    d.joinpath("critique.json").write_text(json.dumps(verdict, ensure_ascii=False, indent=1), encoding="utf-8")
    try:
        shots = len(json.loads((d / "shots.json").read_text(encoding="utf-8"))["shots"])
    except (OSError, ValueError, KeyError, TypeError):
        shots = 0
    verdict, dropped = gate(verdict, shots, rubric_points(look))
    if dropped:
        job.log(f"{CRITIQUE}: gate: " + "; ".join(dropped[:5]))
    measured = [m for m in _measured(job) if isinstance(m.get("shot"), int) and 0 <= m["shot"] < max(shots, 1)]
    if measured:  # measured, not judged: each one is a fix whatever the verdict
        verdict = {**verdict, "verdict": "fix", "shots": [*verdict.get("shots", []), *(
            {"shot": m["shot"], "measured": True, "problem": m["problem"], "fix": "make the change it names"} for m in measured)]}
    said = verdict["verdict"]
    job.data["critique"] = said
    if said == "fix" and job.data["runs"] < RUNS:
        job.log(f"{CRITIQUE}: fix asked for {len(verdict.get('shots') or [])} change(s)"
                + (f", {len(measured)} of them measured" if measured else ""))
        _ask(job, FIX, fix_prompt(look, job.id, verdict), issue)
        return said
    job.log(f"{CRITIQUE}: {said}", "ready")
    return said


def _take(job: Any, hand: Any, look: Any, stage: str) -> bool:
    """A fix or polish run answered: its shots if they pass the check (the script must not change), else the last
    plan that passed. True when the new shots were taken."""
    d = data(job.folder)
    try:
        shots = _fetch(hand, job, ("shots.json",))["shots.json"]
        script = hand.read(f"studio/{job.id}/script.json")
    except ReelError as exc:
        job.log(f"{stage}: {exc}; rendering the plan that passed before", "ready")
        return False
    good = (d / "shots.good.json").read_text(encoding="utf-8")
    keep = {f: f.read_text(encoding="utf-8") for f in (d / "custom").glob("*.js")} if (d / "custom").is_dir() else {}
    (d / "shots.json").write_text(shots, encoding="utf-8")
    missing = _fetch_custom(hand, job, shots)
    rep = _check(job, look.name)
    rep.errors = missing + rep.errors
    changed = script is not None and not _same(script, d / "script.json")
    if rep.errors or changed:
        (d / "shots.json").write_text(good, encoding="utf-8")
        for f in (d / "custom").glob("*.js") if (d / "custom").is_dir() else []:
            f.unlink()
        for f, text in keep.items():  # the modules the plan that passed was checked with
            f.write_text(text, encoding="utf-8")
        why = "the script changed" if changed else "; ".join(rep.errors[:3])
        job.log(f"{stage}: the fixed shots fail the check ({why}); rendering the plan that passed before", "ready")
        return False
    (d / "shots.good.json").write_text(shots, encoding="utf-8")
    return True


def got_fix(ctx: Any, job: Any, hand: Any, look: Any, issue: Callable, local: Local) -> None:
    """Run 3 answered: take the fixed shots, then check them again (stills and blocking checks): problems left go
    to a short polish run while one remains; none → ready."""
    if not _take(job, hand, look, FIX):
        return
    files, measured, _ = _review(job, local, "check")
    if not measured:
        job.log(f"{FIX}: fixed shots pass the check; the check after the fix found nothing", "ready")
        return
    if job.data["runs"] >= RUNS:
        job.log(f"{FIX}: fixed shots pass the check; {len(measured)} problem(s) left and no run left: rendering "
                "as it is (the quality report lists them)", "ready")
        return
    job.log(f"{FIX}: fixed shots pass the check; the check after the fix found {len(measured)} problem(s)")
    _ask(job, POLISH, polish_prompt(look, job.id, measured, sorted(n.rsplit("/", 1)[1] for n in files if "/sheet" in n)),
         issue, files)


def got_polish(ctx: Any, job: Any, hand: Any, look: Any, issue: Callable, local: Local) -> None:
    """Run 4 answered: its shots if they pass, else the plan before; ready either way (the render measures again)."""
    if _take(job, hand, look, POLISH):
        job.log(f"{POLISH}: polished shots pass the check", "ready")


def _same(text: str, path: Path) -> bool:
    try:
        return json.loads(text) == json.loads(path.read_text(encoding="utf-8"))
    except ValueError:
        return False


STEPS: dict[str, Callable[..., Any]] = {SCRIPT: got_script, CRITIQUE: got_critique, FIX: got_fix, POLISH: got_polish}


# ---------------------------------------------------------------- render


def render(ctx: Any, job: Any, look: Any, local: Local, qc_run: Callable[..., Any]) -> dict[str, Any]:
    """The full render, the mix, the quality check and a cover frame → the job's outputs (as queue._render's)."""
    d, page = data(job.folder), reel_dir(job.data["style"])
    workers = int(look.section("render")["workers"])
    silent, video_path = d / "silent.mp4", job.folder / "video.mp4"
    with steps.timed(job.folder, "reel render", f"1080×1920, {workers} workers"):
        local.render(page, silent, False, workers, data=d)
    with steps.timed(job.folder, "reel mix", "voice + shots.json's sounds, -14 LUFS"):
        local.mix(page, silent, video_path, data=d)
    with steps.timed(job.folder, "safe area", "the final plan's heads against the caption band and the frame"):
        try:
            unsafe = safe.read(local.probe(page, d / "safe/frames.jpg", data=d))
        except (ReelError, OSError, subprocess.SubprocessError) as exc:
            job.log(f"safe area: not measured ({exc})")
            unsafe = []
    fell_back = custom.failed(d / "safe/frames.jpg.custom.json")
    doc = json.loads((d / "shots.json").read_text(encoding="utf-8"))
    try:  # the sets this video used (the next writer hears of them) and its custom modules that worked, to reuse
        _remember(ctx.home, job.data["style"], doc)
        kept = custom.save(ctx.home, job.data["style"], d, doc, fell_back)
        if kept:
            job.log(f"custom: saved {', '.join(kept)} for later videos")
    except OSError as exc:
        job.log(f"custom: not saved ({exc})")
    try:  # and in the handoff repo, for the next session and a hosted Hermes
        hand = handoff.repo(ctx.http, ctx.secrets, ctx.settings.handoff_repo)
        if hand.ready:
            sent = share_sets(hand, ctx.home, job.data["style"])
            job.log(f"custom: {sent} saved-set file(s) in the handoff repo ({SHARED}/{job.data['style']}/)")
    except Exception as exc:  # noqa: BLE001 - the video is made; sharing its sets must not lose it
        job.log(f"custom: not shared to the handoff repo ({exc})")
    seconds = _duration(video_path)
    shots = check.timeline(d)
    cover = job.folder / "cover.png"
    at = (shots[0]["start"] + shots[0]["end"]) / 2 if shots else 1.0
    with steps.timed(job.folder, "cover", f"frame at {at:.2f} s"):
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", f"{at:.3f}", "-i", str(video_path), "-frames:v", "1",
                        str(cover)], capture_output=True, timeout=120, check=True)
    with steps.timed(job.folder, "quality check"):
        report = qc_run(video_path, seconds, 1.0)
    text = d.joinpath("script.json").read_text(encoding="utf-8")
    job.folder.joinpath("storyboard.txt").write_text(  # what the delivery message quotes
        "\n".join(ln["text"] for ln in json.loads(text)["lines"]), encoding="utf-8")
    job.log(f"reel: {seconds:.1f} s, {len(shots)} shots, critique {job.data.get('critique', '-')}")
    if unsafe:
        job.log("safe area: " + "; ".join(f"shot {f['shot']}: {f['problem']}" for f in unsafe[:5]))
    qc = report.summary() + "".join(f"\n⚠️ flat voice: {p}" for p in job.data.get("voice_flat") or ()) + ("\nsafe area: " + ("ok" if not unsafe else f"{len(unsafe)} problem(s)\n" + safe.text(unsafe)))
    if fell_back:
        job.log("custom: fell back: " + "; ".join(f"{f.get('name')}: {f.get('error')}" for f in fell_back[:5]))
        qc += "\ncustom sets/props that fell back to the library:\n" + custom.text(fell_back)
    return {"video": str(video_path), "seconds": seconds, "notes": [], "hooks": {}, "cover": str(cover),
            "qc": qc, "passed": report.passed}


def _duration(video: Path) -> float:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(video)],
                         capture_output=True, text=True, timeout=60, check=False)
    try:
        return round(float(out.stdout.strip()), 2)
    except ValueError:
        return 0.0
