"""/backtest against a fake GitHub handoff repo, a fake Claude routine, fake Gemini, fake Telegram and a fake
background runner (the engine itself is tested in test_engine.py).

The promises tested: an idea goes to Claude first (an issue whose body is the whole task, the routine fired);
its questions reach you; your answers bring research and the exact test; your yes starts the data download
and the code; the run's chart and numbers come at once, then the verdict. Gemini takes a step when Claude is
not set up, when the routine refuses (the issue is closed), when Claude does not answer in time, or when its
answer fails the checks. A failing run goes back to be fixed at most max_fixes times. Specs and Claude's
hand-in are checked by the same code; the sandbox refuses to run without its wrapper; Fyers signs in, refreshes
daily with the PIN and asks for a new sign-in after 15 days.

Run: python3 orchestrator/backtest/tests/test_backtest.py   (or orchestrator/run_checks.sh)
"""

from __future__ import annotations

import base64
import json
import os
import subprocess
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "orchestrator/brief/tests"))

from fakes import FakeHttp, http_error

from orchestrator.backtest import chat, sandbox, specs, work
from orchestrator.backtest.fyers import FyersAuth, NeedLogin
from orchestrator.brief.creds import Secrets

NOW = 1_797_000_000.0  # 2026-12-13 IST
GH = "https://api.github.com/repos/me/handoff"
FIRE = "https://api.anthropic.com/v1/claude_code/routines/trig_x/fire"
TG = "https://api.telegram.org/botT"
GEMINI = "https://generativelanguage.googleapis.com/"
SPEC = {"name": "NIFTY 9:20 straddle", "mode": "intraday", "underlying": "NIFTY", "timeframe": "1min",
        "start": "2024-01-01", "end": "2025-06-30", "oos_from": "2025-01-01", "capital": 300000, "lots": 1,
        "params": {"sl_pct": 25}, "min_trades": 30, "rules": "Sell ATM CE+PE at 09:20, 25% stop, exit 15:15."}
CODE = "PARAMS = {'sl_pct': 25}\n\nclass Strategy:\n    def on_bar(self, ctx):\n        pass\n"
CLARIFY = {"summary": "Short ATM straddle at 9:20", "hypothesis": "Sellers earn the variance premium.",
           "fails_when": "Trend days.", "questions": [{"q": "Which expiry?", "default": "nearest weekly"}], "ready": False}
METRICS = {"engine": "1", "metrics": {"all": {"from": "2024-01-01", "to": "2025-06-30", "days": 370, "net_pnl": 41000,
                                              "return_pct": 13.67, "cagr_pct": 9.1, "sharpe": 1.12, "max_drawdown_pct": -8.4,
                                              "trades": 740, "win_rate_pct": 41.2, "profit_factor": 1.1, "charges": 52000,
                                              "benchmark_return_pct": 11.0},
                                      "out_of_sample": {"from": "2025-01-01", "net_pnl": 9000, "sharpe": 0.8,
                                                        "max_drawdown_pct": -5.1, "trades": 250}},
           "warnings": ["the 1-minute bars reach NSE's daily high on 74% …"], "info": {}, "combined": None, "seconds": 4.2}


class Backtest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.root = self.home / "bt"
        mock.patch.dict("os.environ", {"HERMES_HOME": str(self.home)}).start()  # restored by stopall
        for name in ("GITHUB_HANDOFF_TOKEN", "CLAUDE_ROUTINE_URL", "CLAUDE_ROUTINE_TOKEN", "GEMINI_API_KEY",
                     "GOOGLE_API_KEY", "TELEGRAM_BOT_TOKEN", "TELEGRAM_HOME_CHANNEL"):
            os.environ.pop(name, None)  # the shell's live values would win over the test's .env
        (self.home / "brief").mkdir()
        self.write_env(fire=True)
        self.config()
        self.github: dict[str, dict] = {}
        self.issues: list[dict] = []
        self.state: dict[int, str] = {}
        self.fired: list[dict] = []
        self.gemini_prompts: list[str] = []
        self.photos: list[bytes] = []
        self.run_result = "ok"
        self.http = FakeHttp()
        self.http.on("PUT", GH + "/contents/", self._put)
        self.http.on("GET", GH + "/contents/", self._get)
        self.http.on("POST", GH + "/issues", self._issue)
        self.http.on("POST", GH + "/labels", {})
        self.http.on("GET", GH + "/issues/", self._issue_get)
        self.http.on("PATCH", GH + "/issues/", self._issue_patch)
        self.http.on("POST", FIRE, self._fire)
        self.http.on("POST", GEMINI, self._gemini)
        self.http.on("POST", TG + "/sendPhoto", self._photo)
        self.http.on("POST", TG + "/sendMessage", {})
        self.procs = mock.patch("orchestrator.backtest.procs.start", self._fake_start)
        self.procs.start()

    def tearDown(self):
        mock.patch.stopall()
        self.tmp.cleanup()

    # ---- fakes ---------------------------------------------------------------------------------------
    def write_env(self, fire: bool = True, repo_token: bool = True) -> None:
        lines = ["GEMINI_API_KEY=g", "TELEGRAM_BOT_TOKEN=T", "TELEGRAM_HOME_CHANNEL=42"]
        if repo_token:
            lines.append("GITHUB_HANDOFF_TOKEN=gh")
        if fire:
            lines += [f"CLAUDE_ROUTINE_URL={FIRE}", "CLAUDE_ROUTINE_TOKEN=rt"]
        (self.home / ".env").write_text("\n".join(lines) + "\n", encoding="utf-8")

    def config(self, **extra):
        section = {"handoff_repo": "me/handoff", "root": str(self.root), "lib": str(self.home / "lib"),
                   "python": sys.executable, "sandbox": False, **extra}
        (self.home / "brief" / "brief.yaml").write_text(json.dumps({"backtest": section}), encoding="utf-8")

    def _put(self, call):
        self.github[call.url.split("/contents/", 1)[1]] = call.json_body
        return {}

    def _get(self, call):
        path = call.url.split("/contents/", 1)[1].split("?")[0]
        if path not in self.github:
            return http_error(404)(call)
        return self.github[path]

    def _issue(self, call):
        self.issues.append(call.json_body)
        self.state[len(self.issues)] = "open"
        return {"number": len(self.issues)}

    def _issue_get(self, call):
        tail = call.url.split("/issues/", 1)[1]
        number = int(tail.split("/")[0].split("?")[0])
        if "/comments" in tail:
            return []
        return {"state": self.state.get(number, "open"), "created_at": "", "closed_at": ""}

    def _issue_patch(self, call):
        number = int(call.url.split("/issues/", 1)[1])
        self.state[number] = call.json_body["state"]
        return {}

    def _fire(self, call):
        self.fired.append(call.json_body)
        return {"claude_code_session_id": "s1"}

    def _gemini(self, call):
        prompt = call.json_body["contents"][0]["parts"][-1]["text"]
        self.gemini_prompts.append(prompt)
        if "Write PART 1 only now" in prompt:
            text = "Traders say short straddles win often and lose big. Sources: https://example.org/straddle"
            return {"candidates": [{"content": {"parts": [{"text": text}]},
                                    "groundingMetadata": {"groundingChunks": [{"web": {"title": "x", "uri": "https://example.org/s"}}]}}]}
        if "Answer with PART 2 only" in prompt:
            text = json.dumps(SPEC)
        elif '"questions": [{"q"' in prompt:
            text = json.dumps(CLARIFY)
        elif "complete strategy.py" in prompt:
            text = f"```python\n{CODE}```"
        else:
            text = "⚠️ mixed: it pays most weeks, but costs eat 55% of the gross."
        return {"candidates": [{"content": {"parts": [{"text": text}]}}], "usageMetadata": {"promptTokenCount": 10}}

    def _photo(self, call):
        self.photos.append(call.data)
        return {}

    def _fake_start(self, cmd, folder, name, env=None):
        folder.mkdir(parents=True, exist_ok=True)
        if name == "data":
            (folder / "data.log").write_text(json.dumps({"ok": True, "coverage": {"index_days": 370}}) + "\n")
            (folder / "data.done").write_text("0")
        else:
            out = folder / "out"
            out.mkdir(exist_ok=True)
            if self.run_result == "ok":
                (out / "metrics.json").write_text(json.dumps(METRICS))
                (out / "equity.png").write_bytes(b"\x89PNG fake")
                (out / "daily.csv").write_text("day,equity,pnl,charges,spot\n2025-01-02,300100,100,40,24000\n")
                (folder / "run.done").write_text("0")
            else:
                (out / "error.txt").write_text("Traceback …\nStrategyError: right must be 'CE' or 'PE'")
                (folder / "run.done").write_text("1")
            (folder / "run.log").write_text("")
        return 999_999_999  # no such process: poll reads the .done file

    def claude_writes(self, files: dict[str, str]) -> None:
        issue = len(self.issues)
        folder = self.issue_folder(issue)
        for name, text in files.items():
            self.github[f"{folder}/{name}"] = {"content": base64.b64encode(text.encode()).decode()}
        self.state[issue] = "closed"

    def issue_folder(self, issue: int) -> str:
        body = self.issues[issue - 1]["body"]
        return body.split("python3 tools/backtest/check.py ", 1)[1].split(" ", 2)[1]

    def bt(self, words: str, at: float = NOW) -> str:
        return chat.handle(words, self.home, self.http, at)

    def tick(self, at: float) -> str:
        return work.tick(work.context(self.home, self.http, at))

    def job(self, number: str = "1") -> dict:
        return json.loads((self.home / "backtest" / "jobs.json").read_text())["jobs"][number]

    # ---- tests ---------------------------------------------------------------------------------------
    def test_the_whole_flow_through_claude(self):
        first = self.bt("sell the NIFTY ATM straddle at 9:20 with a 25% stop on each leg, exit 3:15")
        self.assertIn("Claude is reading your idea", first)
        self.assertEqual(len(self.issues), 1)
        self.assertEqual(self.issues[0]["labels"], ["hermes"])
        body = self.issues[0]["body"]
        for needed in ("9:20", "Answer as JSON", "tools/backtest/check.py clarify", "sh tools/close.sh", "hypothesis"):
            self.assertIn(needed, body)
        self.assertIn("tools/backtest/API.md", self.github)  # the interface and the checks travel with the request
        self.assertIn("tools/backtest/checks.py", self.github)
        self.assertEqual(len(self.fired), 1)
        self.assertEqual(self.tick(NOW + 60), "")  # still waiting
        self.claude_writes({"answer.json": json.dumps(CLARIFY)})
        questions = self.tick(NOW + 300)
        self.assertIn("Hypothesis: Sellers earn the variance premium.", questions)
        self.assertIn("1. Which expiry? (default: nearest weekly)", questions)
        self.assertIn("(Claude)", questions)

        researching = self.bt("1 nearest weekly, capital 3 lakh", NOW + 400)
        self.assertIn("Claude is researching", researching)
        self.assertIn("nearest weekly, capital 3 lakh", self.issues[1]["body"])
        self.assertIn("Sonnet subagent", self.issues[1]["body"])
        self.claude_writes({"research.md": "Common view: wins often, loses big on trend days. Sources: https://x.org/a",
                            "spec.json": json.dumps(SPEC)})
        shown = self.tick(NOW + 900)
        self.assertIn("📋 **The test: NIFTY 9:20 straddle**", shown)
        self.assertIn("/backtest 1 yes", shown)
        self.assertEqual(self.job()["sources"], ["https://x.org/a"])

        coding = self.bt("1 yes", NOW + 1000)
        self.assertIn("Fetching the data it needs", coding)
        self.assertIn("Claude is writing the strategy code", coding)
        self.assertIn('"sl_pct": 25', self.issues[2]["body"])
        self.assertTrue((self.root / "jobs" / "bt-1" / "spec.json").is_file())
        self.claude_writes({"strategy.py": CODE})
        ran = self.tick(NOW + 1300)
        self.assertIn("strategy written (Claude)", ran)
        self.assertIn("▶️ Running the backtest.", ran)
        result = self.tick(NOW + 1420)
        self.assertEqual(len(self.photos), 1)
        self.assertIn("📊 **Backtest 1: NIFTY 9:20 straddle**", result)
        self.assertIn("Net P&L ₹41,000", result)
        self.assertIn("Out-of-sample (from 2025-01-01)", result)
        self.assertIn("⚠️ the 1-minute bars", result)
        self.assertIn("Claude is writing the summary", result)
        self.assertIn('"net_pnl": 41000', self.issues[3]["body"])
        self.claude_writes({"summary.md": "⚠️ mixed: the edge is real but thin after costs; try a 30% stop next."})
        done = self.tick(NOW + 1700)
        self.assertIn("📝 **Backtest 1** (Claude)", done)
        self.assertEqual(self.job()["state"], "done")
        self.assertIn("done", self.bt("list", NOW + 1800))

    def test_gemini_answers_when_claude_is_not_set_up(self):
        self.write_env(fire=False, repo_token=False)
        reply = self.bt("buy NIFTY ATM call when the 15-minute high breaks, stop at the low")
        self.assertIn("(Gemini gemini-3.1-flash-lite — Claude was not available)", reply)
        self.assertEqual(self.issues, [])
        spec = self.bt("1 go", NOW + 60)
        self.assertIn("📋 **The test", spec)
        self.assertIn("research: gemini-3.1-flash-lite", self.job()["steps"][-1])
        code = self.bt("1 yes", NOW + 120)
        self.assertIn("strategy written (Gemini", code)
        self.assertIn("▶️ Running the backtest.", self.tick(NOW + 200))  # the data download ended: the run starts
        out = self.tick(NOW + 300)
        self.assertIn("Net P&L", out)
        self.assertIn("📝 **Backtest 1** (Gemini", out)

    def test_a_refused_fire_hands_the_step_to_gemini_and_closes_the_issue(self):
        self.http.on("POST", FIRE, http_error(429))
        reply = self.bt("sell 1% OTM strangles on NIFTY every Monday and hold to expiry")
        self.assertIn("Hypothesis", reply)
        self.assertEqual(self.state[1], "closed")
        self.assertIn("refused", " ".join(self.job()["steps"]))

    def test_claude_too_slow_or_wrong_means_gemini(self):
        self.bt("sell 1% OTM strangles on NIFTY every Monday and hold to expiry")
        late = self.tick(NOW + 21 * 60)
        self.assertIn("Claude did not answer issue #1 in time", late)
        self.assertEqual(self.state[1], "closed")
        self.bt("1 go", NOW + 22 * 60)
        self.claude_writes({"research.md": "x", "spec.json": json.dumps({**SPEC, "end": "2031-01-01"})})
        fixed = self.tick(NOW + 30 * 60)
        self.assertIn("📋 **The test", fixed)
        self.assertIn("Claude's answer failed the checks (end is in the future)", " ".join(self.job()["steps"]))

    def test_a_failing_run_goes_back_to_be_fixed_then_stops(self):
        self.write_env(fire=False, repo_token=False)
        self.config(max_fixes=1)
        self.bt("sell NIFTY ATM straddle at 9:20 with a 25% stop on each leg")
        self.bt("1 go", NOW + 10)
        self.run_result = "fail"
        self.bt("1 yes", NOW + 20)
        self.tick(NOW + 50)
        first = self.tick(NOW + 100)
        self.assertIn("sent back to be fixed (1/1)", first)
        self.assertIn("right must be 'CE' or 'PE'", self.gemini_prompts[-1])
        second = self.tick(NOW + 200)
        self.assertIn("still fails after 1 fixes", second)
        self.assertEqual(self.job()["state"], "failed")
        self.run_result = "ok"
        self.config(max_fixes=2)
        self.assertIn("running again", self.bt("1 retry", NOW + 300))
        self.tick(NOW + 350)
        self.assertIn("Net P&L", self.tick(NOW + 400))

    def test_rerun_tweak_combine_cancel_and_show(self):
        self.write_env(fire=False, repo_token=False)
        for n in ("1", "2"):
            self.bt("sell NIFTY ATM straddle at 9:20 with a 25% stop on each leg", NOW)
            self.bt(f"{n} go", NOW + 10)
            self.bt(f"{n} yes", NOW + 20)
            self.tick(NOW + 30)
            self.tick(NOW + 35)
        self.assertEqual(self.job("2")["state"], "done")
        self.assertIn("Give both dates", self.bt("1 rerun 2024-01-01", NOW + 40))
        self.assertIn("same code, 2024-03-01 → 2024-12-31", self.bt("1 rerun 2024-03-01 2024-12-31", NOW + 50))
        self.tick(NOW + 55)
        self.assertIn("Net P&L", self.tick(NOW + 60))
        self.assertIn("Out-of-sample", self.bt("1 show", NOW + 70))
        self.assertIn("running again beside job 2", self.bt("1 combine 2", NOW + 80))
        self.tick(NOW + 85)
        self.assertIn("Net P&L", self.tick(NOW + 90))
        self.assertIn("2025-01-02,300100", (self.root / "jobs" / "bt-1" / "combine" / "daily.csv").read_text())
        self.assertIn("strategy written", self.bt("1 tweak use a 30% stop", NOW + 100))
        self.assertIn("use a 30% stop", self.gemini_prompts[-1])
        self.bt("sell 1% OTM strangles on NIFTY every Monday and hold", NOW + 110)
        self.assertIn("cancelled", self.bt("3 cancel", NOW + 120))
        self.assertIn("No backtest 9", self.bt("9", NOW))
        self.assertIn("Describe the strategy", self.bt("buy low"))
        self.assertIn("/backtest 3 tweak", chat.HELP)

    def test_specs_and_claudes_hand_in_are_checked_by_the_same_code(self):
        today = date(2026, 12, 13)
        self.assertEqual(specs.check_spec(SPEC, today)[1], [])
        bad = {**SPEC, "underlying": "FINNIFTY", "start": "2019-01-01", "oos_from": "2030-01-01", "timeframe": "7min"}
        problems = " ".join(specs.check_spec(bad, today)[1])
        for word in ("underlying", "oos_from", "timeframe"):
            self.assertIn(word, problems)
        self.assertIn("1-minute data begins", " ".join(specs.check_spec({**SPEC, "start": "2019-01-01"}, today)[1]))
        daily = {**SPEC, "mode": "daily", "universe": []}
        self.assertIn("universe", " ".join(specs.check_spec(daily, today)[1]))
        self.assertIn("too many", " ".join(specs.check_spec({**daily, "universe": "all"}, today)[1]))
        self.assertIn("no questions: set ready to true", specs.check_clarify({**CLARIFY, "questions": []}))
        with tempfile.TemporaryDirectory() as tmp:
            repo = Path(tmp)
            tools = repo / "tools" / "backtest"
            tools.mkdir(parents=True)
            from orchestrator.backtest import ai
            for path, src in ai.REPO_TOOLS.items():
                (repo / path).write_text(src.read_text())
            folder = repo / "backtest" / "1" / "code-1"
            folder.mkdir(parents=True)
            (folder / "strategy.py").write_text("import os\nclass Strategy:\n    def on_bar(self, ctx): pass\n")
            out = subprocess.run([sys.executable, str(tools / "check.py"), "code", str(folder)], capture_output=True, text=True)
            self.assertEqual(out.returncode, 1)
            self.assertIn("import os is not allowed", out.stdout)
            (folder / "strategy.py").write_text(CODE)
            ok = subprocess.run([sys.executable, str(tools / "check.py"), "code", str(folder)], capture_output=True, text=True)
            self.assertEqual(ok.stdout.strip(), "OK")

    def test_the_sandbox_is_required_and_locked_down(self):
        runner = sandbox.Runner(self.root, self.home / "lib", Path(sys.executable), sandbox=True)
        runner.prepare("bt-1", SPEC, CODE)
        with mock.patch("orchestrator.backtest.sandbox.Path.is_file", return_value=False):
            with self.assertRaises(sandbox.SandboxMissing):
                runner.backtest_command("bt-1", 600)
        for needed in ("PrivateNetwork=yes", "ProtectHome=yes", "ProtectSystem=strict", "User=hermes-bt",
                       "MemoryMax=2G", "RuntimeMaxSec", "NoNewPrivileges=yes", "ReadWritePaths=$JOB/out",
                       'case "$id" in ""|*[!a-z0-9-]*)'):
            self.assertIn(needed, sandbox.WRAPPER_SCRIPT)
        self.assertNotIn("TOKEN", json.dumps(sandbox._bare_env()))
        with self.assertRaises(ValueError):
            runner.job_dir("../etc")
        lib = sandbox.install_lib(self.home / "lib")
        for name in ("run_job.py", "run_data.py", "probe.py", "btengine/api.py", "btengine/costs.yaml"):
            self.assertTrue((lib / name).is_file(), name)
        self.assertFalse(sandbox.stale(lib))

    def test_hermes_never_follows_a_link_or_reads_an_old_file_from_the_sandbox(self):
        runner = sandbox.Runner(self.root, self.home / "lib", Path(sys.executable), sandbox=False)
        folder = runner.prepare("bt-7", SPEC, CODE)
        secret = self.home / ".env"
        out = folder / "out"
        out.mkdir()
        (out / "error.txt").symlink_to(secret)  # what a strategy could plant inside the sandbox
        (out / "equity.png").symlink_to(secret)
        got = runner.outcome("bt-7", 1, "boom")
        self.assertNotIn("TELEGRAM_BOT_TOKEN", got.error)
        self.assertFalse((folder / "report" / "equity.png").exists())
        (out / "error.txt").unlink()
        (out / "error.txt").write_text("old traceback")
        import os as _os, time as _time
        _os.utime(out / "error.txt", (_time.time() - 3600, _time.time() - 3600))
        stale = runner.outcome("bt-7", 1, "sudo: a password is required", since=_time.time())
        self.assertIn("sudo", stale.error)
        self.assertNotIn("old traceback", stale.error)

    def test_a_data_job_that_hangs_or_cannot_start_is_a_clear_error(self):
        def hang(*a, **k):
            raise subprocess.TimeoutExpired(a[0], k.get("timeout"))
        runner = sandbox.Runner(self.root, self.home / "lib", Path(sys.executable), sandbox=False, runner=hang)
        self.assertIn("took longer than", runner.data("gap", "NIFTY", timeout=120)["error"])
        def missing(*a, **k):
            raise FileNotFoundError("no python")
        runner = sandbox.Runner(self.root, self.home / "lib", Path("/nope/python"), sandbox=False, runner=missing)
        self.assertIn("install.sh", runner.data("status")["error"])

    def test_a_step_cut_off_by_the_network_is_started_again(self):
        self.write_env(fire=False, repo_token=False)
        self.http.on("POST", GEMINI, lambda c: (_ for _ in ()).throw(ConnectionResetError("reset")))
        self.bt("sell NIFTY ATM straddle at 9:20 with a 25% stop on each leg")
        self.assertEqual(self.job()["state"], "failed")  # every model failed: StepFailed, said once
        self.http.on("POST", GEMINI, self._gemini)
        self.assertIn("Hypothesis", self.bt("1 retry", NOW + 60))
        state = json.loads((self.home / "backtest" / "jobs.json").read_text())
        state["jobs"]["1"].update(state="spec", ask=None)  # as if the network died right after the state changed
        (self.home / "backtest" / "jobs.json").write_text(json.dumps(state))
        self.assertIn("📋 **The test", self.tick(NOW + 120))

    def test_the_momentum_paper_portfolio_on_telegram(self):
        self.assertIn("No paper momentum portfolio yet", self.bt("momentum"))
        started = self.bt("momentum start 2,00,000")
        self.assertIn("started with ₹200,000", started)
        self.assertIn("Paper only", started)
        self.assertIn("already running", self.bt("momentum start"))
        path = self.home / "backtest" / "momentum.json"
        signals = {"ok": True, "value": 200000, "as_of": "2026-11-30", "signals": {
            "for": "2026-12-01", "based_on": "2026-11-30", "why": {"market": "NIFTY above its 200-day average"},
            "sell": [{"symbol": "BSE", "shares": 6, "last": 2345.5}],
            "buy": [{"symbol": "CUPID", "approx_shares": 72, "last": 342.1}], "keep": ["MCX"]}}
        calls = []

        def fake_data(*args, env=None, timeout=0):
            calls.append((args, env))
            state = json.loads(path.read_text())
            state["history"] = [["2026-11-28", 200000, 25000.0], ["2026-11-30", 212000, 25500.0]]
            path.write_text(json.dumps(state))
            return signals

        with mock.patch("orchestrator.backtest.sandbox.Runner.data", side_effect=fake_data):
            out = work.context(self.home, self.http, NOW)
            from orchestrator.backtest import paper
            text = paper.tick(out)
        self.assertEqual(calls[0][0][0], "momentum-paper")
        self.assertIn("TODAY", calls[0][1])
        for needed in ("orders for the open of 2026-12-01", "SELL: BSE 6 sh", "BUY: CUPID ~72 sh", "KEEP: MCX",
                       "₹212,000 (+6.0% since", "NIFTY +2.0%", "nothing was sent to your broker"):
            self.assertIn(needed, text)
        self.assertIn("Holding: nothing", self.bt("momentum"))
        self.assertIn("Unknown or bad: banana", self.bt("momentum test banana=1"))
        started = self.bt("momentum test holdings=15 lookback=126 from=2021-01-01")
        self.assertIn("holdings 15", started)
        self.assertIn("lookback 126", started)
        self.assertIn("already running", self.bt("momentum test"))
        job = json.loads((self.home / "backtest" / "jobs.json").read_text())["momentum_test"]
        folder = Path(job["folder"])
        (folder / "out").mkdir(parents=True, exist_ok=True)
        (folder / "out" / "equity.png").write_bytes(b"\x89PNG")
        stats = {"from": "2021-01-01", "to": "2026-12-10", "start": 250000, "end": 700000, "cagr_pct": 19.1, "sharpe": 1.02,
                 "max_drawdown_pct": -21.0, "trades": 300, "win_rate_pct": 55.0, "rr": 2.1, "profit_factor": 2.5}
        (folder / "test.log").write_text(json.dumps({"ok": True, "stats": stats, "nifty": {**stats, "cagr_pct": 11.0}}) + "\n")
        (folder / "test.done").write_text("0")
        done = self.tick(NOW + 300)
        self.assertIn("Momentum backtest** 2021-01-01 → 2026-12-10", done)
        self.assertIn("CAGR 19.1%", done)
        self.assertIn("NIFTY over the same days: CAGR 11.0%", done)
        self.assertEqual(len(self.photos), 1)
        self.assertIn("Paper momentum stopped", self.bt("momentum stop"))
        self.assertIn("No paper momentum portfolio yet", self.bt("momentum"))

    def test_fyers_sign_in_daily_refresh_and_the_15_day_limit(self):
        (self.home / ".env").write_text("FYERS_APP_ID=ABC-100\nFYERS_SECRET_ID=s\nFYERS_PIN=1234\n", encoding="utf-8")
        secrets = Secrets(self.home / ".env", self.home / "brief" / "tokens")
        http = FakeHttp()
        sent = []

        def token(call):
            sent.append(call.json_body)
            return {"s": "ok", "access_token": f"a{len(sent)}", "refresh_token": "r1"}

        http.on("POST", "https://api-t1.fyers.in/api/v3/validate-authcode", token)
        http.on("POST", "https://api-t1.fyers.in/api/v3/validate-refresh-token", token)
        auth = FyersAuth(http, secrets)
        self.assertIn("client_id=ABC-100", auth.login_url())
        with self.assertRaises(NeedLogin):
            auth.token(date(2026, 12, 11))
        auth.exchange("https://trade.fyers.in/api-login/redirect-uri/index.html?s=ok&auth_code=CODE1&state=hermes",
                      date(2026, 12, 11))
        self.assertEqual(sent[0]["code"], "CODE1")
        self.assertEqual(len(sent[0]["appIdHash"]), 64)
        self.assertEqual(auth.token(date(2026, 12, 11)), "a1")  # same day: no call
        self.assertEqual(auth.token(date(2026, 12, 12)), "a2")  # next day: refreshed with the PIN
        self.assertEqual(sent[1]["pin"], "1234")
        with self.assertRaises(NeedLogin):
            auth.token(date(2026, 12, 27))
        self.assertIn("signed in on 2026-12-11", auth.status(date(2026, 12, 12)))


if __name__ == "__main__":
    unittest.main()
