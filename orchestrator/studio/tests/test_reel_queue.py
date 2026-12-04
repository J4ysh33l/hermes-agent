"""Path 2 in the queue (reel/job.py): a profile with render.engine "reel" is written through the handoff repo in at
most 3 Claude runs and rendered by its three.js page; voice, words, stills and the render are stand-ins here (the real
ones: test_reel_timing.py and `reel demo`).

The promises tested: run 1's issue carries the style's bible, catalogue, example, vocabulary and the same checker
Hermes runs (tools/reel/check.py, copied as it is); a plan the check refuses goes back once as a fix run with the
errors; a plan that passes is voiced, aligned and its review stills (post off) are committed for run 2, whose prompt
says what was said under each shot; a "fix" verdict opens run 3 only while runs remain, and a fix that breaks the
check falls back to the plan that passed; the job then renders in the window with the profile's workers and is
delivered like any other; never more than 3 runs.

Run: python3 orchestrator/studio/tests/test_reel_queue.py   (or orchestrator/run_checks.sh)
"""

from __future__ import annotations

import copy
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "orchestrator/brief/tests"))
sys.path.insert(0, str(Path(__file__).parent))

from fakes import FakeHttp
from test_queue import DAY, HAS_FFMPEG, NIGHT, TG, Hub, Stand

from orchestrator.studio import chat, queue
from orchestrator.studio.reel import job as reel_job
from orchestrator.studio.reel.script import tokens

STYLE = ROOT / "orchestrator/studio/styles/roblox-cinematic/reel"
SCRIPT = json.loads((STYLE / "script.json").read_text(encoding="utf-8"))
# what a page's probe says (tools/probe.js): shot 0's hero under the captions, shot 1 fine
PROBE = [{"shot": 0, "name": "a", "t": 1.0, "band": [0.65, 0.74], "heads": [{"name": "hero", "x": 0.5, "y": 0.7, "r": 0.08}]},
         {"shot": 1, "name": "b", "t": 3.0, "band": [0.65, 0.74], "heads": [{"name": "hero", "x": 0.5, "y": 0.4, "r": 0.08}]}]
CLEAN = PROBE[1:]  # nothing for the blocking checks to measure
SHOTS = json.loads((STYLE / "shots.json").read_text(encoding="utf-8"))
NOTES = "A town where nobody may look up, because a giant eye watches from the sky; one kid looks."


class Local:
    """The reel's slow steps: files appear, calls are recorded."""

    def __init__(self) -> None:
        self.calls: list[str] = []
        self.fell_back: list[dict] = []  # custom modules the page "replaced by their fallback"
        self.measured = PROBE  # what the review stills' probe says

    def voice(self, style, _home, data: Path, out: Path):
        self.calls.append(f"voice {style}")
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(b"wav")
        return SimpleNamespace(seconds=40.0)

    def words(self, _home, data: Path) -> list:
        self.calls.append("words")
        found = [{**t, "t": n * 0.4, "e": n * 0.4 + 0.3}
                 for n, t in enumerate(tokens(json.loads((data / "script.json").read_text(encoding="utf-8"))["lines"]))]
        (data / "audio/words.json").write_text(json.dumps(found), encoding="utf-8")
        return found

    def stills(self, page: Path, out: Path, data: Path, post: bool, extra: tuple = ()) -> Path:
        self.calls.append(f"stills post={post}" + (f" {' '.join(extra)}" if extra else ""))
        Path(str(out) + ".d").mkdir(parents=True, exist_ok=True)
        for n in range(2):
            Path(str(out) + f".d/{n:02d}-shot{n:02d}.jpg").write_bytes(b"jpg")
        out.write_bytes(b"sheet")
        Path(str(out) + ".probe.json").write_text(json.dumps(self.measured), encoding="utf-8")
        if self.fell_back:
            Path(str(out) + ".custom.json").write_text(json.dumps(self.fell_back), encoding="utf-8")
        return out

    def probe(self, page: Path, out: Path, data: Path) -> Path:
        self.calls.append("probe")
        out.parent.mkdir(parents=True, exist_ok=True)
        Path(str(out) + ".probe.json").write_text(json.dumps(PROBE[:1]), encoding="utf-8")
        if self.fell_back:
            Path(str(out) + ".custom.json").write_text(json.dumps(self.fell_back), encoding="utf-8")
        return Path(str(out) + ".probe.json")

    def render(self, page: Path, out: Path, preview: bool, workers: int, data: Path) -> Path:
        self.calls.append(f"render preview={preview} workers={workers}")
        out.write_bytes(b"mp4")
        return out

    def mix(self, page: Path, silent: Path, out: Path, data: Path) -> Path:
        self.calls.append("mix")
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "color=c=gray:s=108x192:d=2", "-f", "lavfi",
                        "-i", "sine=f=440:d=2", "-shortest", "-pix_fmt", "yuv420p", str(out)], check=True)
        return out

    def tools(self) -> reel_job.Local:
        return reel_job.Local(voice=self.voice, words=self.words, stills=self.stills, render=self.render, mix=self.mix,
                              probe=self.probe)


@unittest.skipUnless(HAS_FFMPEG, "ffmpeg makes the stand-in video")
class ReelQueue(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.env = mock.patch.dict("os.environ", {"HERMES_HOME": str(self.home), "PATH": os.environ["PATH"]}, clear=True)
        self.env.start()
        (self.home / "brief").mkdir()
        (self.home / "studio/profiles").mkdir(parents=True)
        (self.home / "brief/brief.yaml").write_text(
            "studio:\n  profile: roblox-cinematic\n  handoff_repo: me/hand\n  research: false\n", encoding="utf-8")
        (self.home / ".env").write_text("TELEGRAM_BOT_TOKEN=t\nTELEGRAM_HOME_CHANNEL=42\nGOOGLE_CLIENT_ID=c\n"
                                        "GOOGLE_CLIENT_SECRET=s\nGITHUB_HANDOFF_TOKEN=g\nANTHROPIC_API_KEY=a\n", encoding="utf-8")
        self.http = FakeHttp()
        for method in ("sendVideo", "sendPhoto", "sendMessage", "sendDocument"):
            self.http.on("POST", TG + method, {"ok": True})
        self.hub = Hub(self.http)
        self.local = Local()
        self.stand = Stand()

    def tearDown(self):
        self.env.stop()
        self.tmp.cleanup()

    def run_queue(self, at=DAY) -> str:
        return queue.run(chat.Context(self.home, self.http), at, False,
                         queue.Tools(video=self.stand.video, cover=self.stand.cover, qc=self.stand.qc,
                                     verify=self.stand.verify, reel=self.local.tools()))

    def answer(self, number: int, **files) -> None:
        self.hub.answer(number, {f"{self.folder}/{name}": json.dumps(v) if not isinstance(v, str) else v
                                 for name, v in files.items()})

    def make(self) -> queue.Job:
        reply = chat.handle("make " + NOTES, self.home, self.http)
        self.assertIn("issue #1", reply)  # through the handoff even with an API key: the profile says so
        job = queue.jobs(self.home)[0]
        self.folder = f"studio/{job.id}"
        return job

    def test_four_runs_at_most_a_failed_check_goes_back_once_and_the_reel_renders_and_is_delivered(self):
        job = self.make()
        ask = self.hub.issues[1]
        self.assertEqual(ask["title"], f"studio {job.id}: reel script")
        self.assertIn("reel run 1 of 4", ask["body"])
        self.assertIn(NOTES, ask["body"])
        self.assertIn(f"python3 tools/reel_check.py {self.folder} && git add {self.folder} && git commit", ask["body"])
        self.assertNotIn("$job", ask["body"])
        self.assertIn("- move: PUSH_IN, PULL_BACK", ask["body"])  # the vocabulary, from lib/ (vocab.json)
        reel_dir = ROOT / "orchestrator/studio/reel"
        self.assertEqual(self.hub.files["tools/reel/check.py"], (reel_dir / "check.py").read_text(encoding="utf-8"))
        self.assertEqual(self.hub.files["tools/reel/custom.py"], (reel_dir / "custom.py").read_text(encoding="utf-8"))
        for name in ("style.md", "catalogue.md", "vocab.json", "example/shots.json", "example/script.json"):
            self.assertIn(f"{self.folder}/{name}", self.hub.files)
        self.assertEqual(self.run_queue(), "")  # not answered yet

        bad = copy.deepcopy(SHOTS)
        bad["shots"][2]["move"] = "PUSH_INN"
        self.answer(1, **{"script.json": SCRIPT, "shots.json": bad})
        self.run_queue()
        fix = self.hub.issues[2]
        self.assertEqual(fix["title"], f"studio {job.id}: reel script fix 1")
        self.assertIn('move "PUSH_INN" is not in the library (did you mean "PUSH_IN"?)', fix["body"])
        self.assertEqual(self.local.calls, ["voice roblox-cinematic", "words"])  # recorded while the check ran

        self.answer(2, **{"script.json": SCRIPT, "shots.json": SHOTS})
        self.run_queue()
        critique = self.hub.issues[3]
        self.assertEqual(critique["title"], f"studio {job.id}: reel critique")
        self.assertIn("stills post=False --us 0.12,0.5,0.88", self.local.calls)  # review stills: 540×960, no bloom or DOF
        self.assertIn(f"{self.folder}/stills/00-shot00.jpg", self.hub.files)
        self.assertIn(f"{self.folder}/critique.md", self.hub.files)
        self.assertIn('- shot 1 (', critique["body"])
        self.assertIn('"nobody is allowed to look up."', critique["body"])
        self.assertIn("- shot 0: hero's face is under the captions", critique["body"])  # measured, handed to the critic

        self.answer(3, **{"critique.json": {"verdict": "fix", "shots": [{"shot": 2, "point": 11, "problem": "dark", "fix": "day grade"}]}})
        self.run_queue()
        fix = self.hub.issues[4]  # run 4: the critic's fix and the measured one
        self.assertIn("shot 2 (rubric point 11): dark → day grade", fix["body"])
        self.assertIn("shot 0 (measured): hero's face is under the captions", fix["body"])
        self.answer(4, **{"shots.json": SHOTS})
        self.run_queue()  # the check after the fix still measures shot 0, but no run is left: it renders as it is
        job = queue.load(self.home, job.id)
        self.assertEqual((job.state, job.data["runs"], len(self.hub.issues)), ("ready", 4, 4))
        self.assertIn("no run left", job.data["log"][-1])

        said = self.run_queue(NIGHT)
        self.assertIn("delivered", said)
        self.assertIn("render preview=False workers=4", self.local.calls)
        self.assertIn("mix", self.local.calls)
        self.assertIn("probe", self.local.calls)
        job = queue.load(self.home, job.id)
        self.assertTrue(job.folder.joinpath("cover.png").is_file())
        report = job.folder.joinpath("report.md").read_text(encoding="utf-8")
        for step in ("reel script", "reel voice", "reel words", "reel stills", "reel critique", "reel render", "reel mix"):
            self.assertIn(step, report)
        self.assertIn("no charge", report)  # handoff runs are your plan's usage
        self.assertIn("safe area: 1 problem(s)", job.data["outputs"]["qc"])

    def test_the_checker_runs_in_the_handoff_repo_as_claude_runs_it(self):
        job = self.make()
        bad = copy.deepcopy(SHOTS)
        bad["shots"][3]["actors"] = {"ghost": {"pose": "dab"}}
        with tempfile.TemporaryDirectory() as repo:
            for path, text in {**self.hub.files, f"{self.folder}/script.json": json.dumps(SCRIPT),
                               f"{self.folder}/shots.json": json.dumps(bad)}.items():
                Path(repo, path).parent.mkdir(parents=True, exist_ok=True)
                Path(repo, path).write_text(text, encoding="utf-8")
            done = subprocess.run([sys.executable, "-I", "tools/reel_check.py", self.folder], cwd=repo,
                                  capture_output=True, text=True, check=False)
        self.assertEqual(done.returncode, 1, done.stderr)
        self.assertIn('actors "ghost" is not defined at the top level', done.stdout)
        self.assertIn('pose "dab" is not in the library', done.stdout)

    def test_a_fix_verdict_gets_run_3_and_a_fix_that_breaks_the_check_falls_back(self):
        job = self.make()
        self.answer(1, **{"script.json": SCRIPT, "shots.json": SHOTS})
        self.run_queue()
        self.answer(2, **{"critique.json": {"verdict": "fix", "shots": [{"shot": 4, "point": 11, "problem": "too dark", "fix": "grade day"},
                                                             {"shot": 40, "point": 11, "problem": "x", "fix": "y"},
                                                             {"shot": 1, "problem": "vague", "fix": "better"}]}})
        self.run_queue()
        run3 = self.hub.issues[3]
        self.assertEqual(run3["title"], f"studio {job.id}: reel fix")
        self.assertIn("shot 4 (rubric point 11): too dark → grade day", run3["body"])
        self.assertNotIn("vague", run3["body"])  # the gate: no rubric point
        self.assertIn("shot 40 is not a shot of the plan", " ".join(queue.load(self.home, job.id).data["log"]))
        broken = copy.deepcopy(SHOTS)
        broken["shots"][4]["grade"] = "daylight"
        self.answer(3, **{"shots.json": broken})
        self.run_queue()
        job = queue.load(self.home, job.id)
        self.assertEqual(job.state, "ready")
        self.assertIn("rendering the plan that passed before", job.data["log"][-1])
        kept = json.loads(job.folder.joinpath("reel/shots.json").read_text(encoding="utf-8"))
        self.assertEqual(kept, SHOTS)

    def test_custom_modules_are_fetched_checked_shown_to_the_critic_and_saved_for_the_next_video(self):
        self.local.measured = CLEAN
        port = (STYLE / "custom-examples/containerPort.js").read_text(encoding="utf-8")
        shots = copy.deepcopy(SHOTS)
        shots["custom"] = {"containerPort": {"kind": "world", "fallback": "highway", "brief": "a container port with cranes"},
                           "chipCrate": {"kind": "prop", "brief": "a crate of chips"}}
        shots["worlds"] = {"town": shots.pop("world"), "port": "containerPort"}
        shots["shots"][3]["world"] = "port"
        shots["cast"]["man"].update(who="Jensen Huang", likeness=["black leather jacket", "grey swept-back hair"])
        job = self.make()
        self.assertIn(f"{self.folder}/example/custom/containerPort.js", self.hub.files)
        self.assertIn("## Custom sets and props", self.hub.issues[1]["body"])
        self.answer(1, **{"script.json": SCRIPT, "shots.json": shots, "custom/containerPort.js": port})
        self.run_queue()  # custom/crate.js is missing: back to Claude
        self.assertIn("Claude handed in no custom/chipCrate.js", self.hub.issues[2]["body"])
        self.local.fell_back = [{"name": "chipCrate", "kind": "prop", "error": "boom"}]
        self.answer(2, **{"script.json": SCRIPT, "shots.json": shots, "custom/containerPort.js": port,
                          "custom/chipCrate.js": "export default function build(kit, o) {\n  throw new Error('boom');\n}\n"})
        self.run_queue()
        job = queue.load(self.home, job.id)
        self.assertEqual(job.folder.joinpath("reel/custom/containerPort.js").read_text(encoding="utf-8"), port)
        critique = self.hub.issues[3]["body"]
        self.assertIn("- man is Jensen Huang: black leather jacket, grey swept-back hair", critique)
        self.assertIn("- containerPort (world): a container port with cranes", critique)
        self.assertIn('custom prop "chipCrate": boom (its fallback was drawn)', critique)
        self.assertIn("custom modules that fell back: chipCrate", " ".join(job.data["log"]))
        self.answer(3, **{"critique.json": {"verdict": "ok"}})
        self.run_queue()
        self.run_queue(NIGHT)
        self.assertIn('custom sets/props that fell back to the library:\n- custom prop "chipCrate"',
                      queue.load(self.home, job.id).data["outputs"]["qc"])
        saved = self.home / "studio/custom-sets/roblox-cinematic"
        self.assertTrue((saved / "containerPort.js").is_file())
        self.assertFalse((saved / "chipCrate.js").exists())  # it fell back in the final render too: not kept
        self.assertIn("containerPort", json.loads(self.hub.files["custom-sets/roblox-cinematic/index.json"]))
        self.assertEqual(self.hub.files["custom-sets/roblox-cinematic/containerPort.js"], port)  # for any session
        self.assertNotIn("custom-sets/roblox-cinematic/chipCrate.js", self.hub.files)
        # the next video's writer gets it, and hears which sets the last video used
        chat.handle("make another one about ports", self.home, self.http)
        nxt = max(self.hub.issues)
        self.assertIn("containerPort (world, fallback highway): a container port with cranes", self.hub.issues[nxt]["body"])
        self.assertIn("containerPort (in 1 of the last 1 videos)", self.hub.issues[nxt]["body"])

    def test_a_new_home_gets_the_saved_sets_from_the_handoff_repo_and_keeps_its_own(self):
        port = (STYLE / "custom-examples/containerPort.js").read_text(encoding="utf-8")
        self.hub.files.update({
            "custom-sets/roblox-cinematic/index.json": json.dumps({
                "containerPort": {"kind": "world", "brief": "a container port", "fallback": "highway"},
                "mine": {"kind": "world", "brief": "the repo's copy", "fallback": "town"},
                "broken": {"kind": "prop", "brief": "fails the check"}}),
            "custom-sets/roblox-cinematic/containerPort.js": port,
            "custom-sets/roblox-cinematic/mine.js": port,
            "custom-sets/roblox-cinematic/broken.js": "fetch('http://x')",
            "custom-sets/roblox-cinematic/recent.json": json.dumps([["town"], ["containerPort"]])})
        own = self.home / "studio/custom-sets/roblox-cinematic"
        own.mkdir(parents=True)
        (own / "index.json").write_text(json.dumps({"mine": {"kind": "world", "brief": "this home's", "fallback": "town"}}))
        (own / "mine.js").write_text(port.replace("container", "my container"))
        self.make()
        ask = self.hub.issues[1]["body"]
        self.assertIn("containerPort (world, fallback highway): a container port", ask)
        self.assertIn("mine (world, fallback town): this home's", ask)  # this home's own wins
        self.assertNotIn("broken", ask)
        self.assertIn("containerPort (in 1 of the last 2 videos)", ask)
        self.assertEqual((own / "containerPort.js").read_text(encoding="utf-8"), port)
        self.assertIn(f"{self.folder}/saved/containerPort.js", self.hub.files)

    def test_a_style_whose_page_takes_no_shot_plan_is_refused_with_the_reason(self):
        with tempfile.TemporaryDirectory() as page, mock.patch.object(reel_job, "reel_dir", lambda name: Path(page)):
            reply = chat.handle("make " + NOTES, self.home, self.http)  # a page with no vocab.json
        self.assertIn("draws one fixed story", reply)
        self.assertEqual(self.hub.issues, {})

    def test_a_fix_with_no_fix_left_after_the_gate_renders_as_it_is(self):
        self.local.measured = CLEAN
        job = self.make()
        self.answer(1, **{"script.json": SCRIPT, "shots.json": SHOTS})
        self.run_queue()
        self.answer(2, **{"critique.json": {"verdict": "fix", "shots": [{"shot": 1, "point": 99, "problem": "p", "fix": "f"}]}})
        self.run_queue()
        job = queue.load(self.home, job.id)
        self.assertEqual((job.state, job.data["runs"], job.data["critique"], len(self.hub.issues)), ("ready", 2, "ok", 2))
        self.assertIn("rubric point 99 is not one of 1-", " ".join(job.data["log"]))

    def test_an_ok_verdict_is_ready_after_two_runs(self):
        self.local.measured = CLEAN
        job = self.make()
        self.answer(1, **{"script.json": SCRIPT, "shots.json": SHOTS})
        self.run_queue()
        self.answer(2, **{"critique.json": {"verdict": "ok", "shots": []}})
        self.assertIn("written, renders in", self.run_queue())
        job = queue.load(self.home, job.id)
        self.assertEqual((job.state, job.data["runs"], job.data["critique"]), ("ready", 2, "ok"))

    def test_a_measured_problem_is_fixed_whatever_the_verdict_and_checked_again_with_a_polish_run_if_it_stays(self):
        job = self.make()
        self.answer(1, **{"script.json": SCRIPT, "shots.json": SHOTS})
        self.run_queue()
        self.assertIn("stills post=False --us 0.12,0.5,0.88", self.local.calls)  # start, middle and end of each shot
        self.answer(2, **{"critique.json": {"verdict": "ok"}})
        self.run_queue()
        fix = self.hub.issues[3]
        self.assertEqual(fix["title"], f"studio {job.id}: reel fix")
        self.assertIn("reel run 3 of 4", fix["body"])
        self.assertIn("shot 0 (measured): hero's face is under the captions", fix["body"])
        self.answer(3, **{"shots.json": SHOTS})
        self.run_queue()  # the check after the fix measures the same problem: a polish run
        polish = self.hub.issues[4]
        self.assertEqual(polish["title"], f"studio {job.id}: reel polish")
        self.assertIn("reel run 4 of 4", polish["body"])
        self.assertIn("hero's face is under the captions", polish["body"])
        self.assertIn(f"{self.folder}/check/sheet.jpg", self.hub.files)
        self.assertIn("reel check", job.folder.joinpath("steps.jsonl").read_text(encoding="utf-8"))
        self.answer(4, **{"shots.json": SHOTS})
        self.run_queue()
        job = queue.load(self.home, job.id)
        self.assertEqual((job.state, job.data["runs"]), ("ready", 4))
        self.assertIn("polished shots pass the check", job.data["log"][-1])

    def test_a_fix_the_check_finds_clean_is_ready_without_a_polish_run(self):
        job = self.make()
        self.answer(1, **{"script.json": SCRIPT, "shots.json": SHOTS})
        self.run_queue()
        self.answer(2, **{"critique.json": {"verdict": "ok"}})
        self.run_queue()
        self.local.measured = CLEAN  # the fix moved the hero up
        self.answer(3, **{"shots.json": SHOTS})
        self.run_queue()
        job = queue.load(self.home, job.id)
        self.assertEqual((job.state, job.data["runs"], len(self.hub.issues)), ("ready", 3, 3))
        self.assertIn("found nothing", job.data["log"][-1])


class SafeArea(unittest.TestCase):
    def test_each_rule(self):
        from orchestrator.studio.reel import safe
        head = lambda **k: [{"shot": 3, "band": k.pop("band", [0.65, 0.74]), "heads": [{"name": "you", **k}]}]  # noqa: E731
        said = lambda **k: [f["problem"] for f in safe.problems(head(**k))]  # noqa: E731
        self.assertEqual(said(x=0.5, y=0.4, r=0.1), [])                       # upper middle: fine
        self.assertIn("under the captions", said(x=0.5, y=0.69, r=0.1)[0])
        self.assertEqual(said(x=0.5, y=0.69, r=0.1, band=None), [])          # no captions in this reel
        self.assertEqual(said(x=0.04, y=0.69, r=0.02), [])                    # beside the words, and tiny
        self.assertEqual(said(x=0.5, y=0.69, r=0.01), [])                     # a far figure is background
        self.assertIn("top of the frame", said(x=0.5, y=0.05, r=0.1)[0])
        self.assertIn("right edge", said(x=0.98, y=0.4, r=0.05)[0])
        self.assertIn("fills the frame", said(x=0.5, y=0.5, r=0.4)[0])
        self.assertEqual(len(said(x=0.5, y=0.5, r=0.4)), 1)                  # an extreme close-up is one problem

    def test_blocking_overlap_and_washed_out_frames(self):
        from orchestrator.studio.reel import safe
        hero = {"name": "hero", "x": 0.5, "y": 0.4, "r": 0.06}
        frame = lambda point="middle", **k: {"shot": 2, "point": point, "heads": [hero], **k}  # noqa: E731
        said = lambda *frames: [f["problem"] for f in safe.problems(list(frames))]  # noqa: E731
        block = lambda **k: [{"name": "hero", "hidden": 0, "face": 0, "by": "part of the set", **k}]  # noqa: E731
        self.assertEqual(said(frame(blocking=block(), contrast=0.2)), [])
        self.assertIn("hero's face is hidden (behind a pole)", said(frame(blocking=block(hidden=0.6, by="a pole")))[0])
        self.assertIn("something crosses hero's face", said(frame(blocking=block(hidden=0.2, face=1)))[0])
        self.assertEqual(said(frame(blocking=block(hidden=0.2))), [])        # a rim ray clipped, the face clear
        self.assertIn("back to the camera", said(frame(blocking=block(away=True)))[0])
        self.assertIn("sunk into the ground", said(frame(blocking=block(sunk=True)))[0])
        self.assertIn("washed out", said(frame(contrast=0.03))[0])
        two = frame(heads=[hero, {"name": "kid", "x": 0.52, "y": 0.41, "r": 0.06}])
        self.assertEqual(said(two), ["hero and kid overlap on screen (one face in front of the other): space them "
                                     "apart or move the camera"])
        # one problem per shot, saying where in the shot it was seen when not everywhere
        start = frame("start", blocking=block(hidden=0.6, by="a pole 0.2×3×0.2 m at [1, 0, 2]"))
        end = frame("end", blocking=block(hidden=0.8, by="a pole 0.2×3×0.2 m at [1, 0, 2.5]"))
        found = said(start, frame(blocking=block()), end)
        self.assertEqual(len(found), 1)
        self.assertTrue(found[0].endswith("(at the start and end of the shot)"), found[0])
        self.assertFalse(said(start, end)[0].endswith("of the shot)"))  # seen at every point probed


if __name__ == "__main__":
    unittest.main()
