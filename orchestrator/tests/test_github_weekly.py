"""The GitHub poller: only the repos named, folders, files from your own repos, one report a change."""

import contextlib
import io
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import github_weekly as script  # noqa: E402


def ago(days: float) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=days)).strftime(script.STAMP)


def repo(name: str, pushed: float, **extra) -> dict:
    return {"full_name": name, "html_url": f"https://github.com/{name}", "pushed_at": ago(pushed), "has_issues": True, **extra}


class Poller(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        home = Path(folder.name)
        (home / "github").mkdir()
        (home / ".env").write_text("GITHUB_POLL_TOKEN=mine\nGITHUB_TOKEN_ORG='org'\n")
        self.repos = home / "github" / "repos.txt"
        self.repos.write_text("me/site\nhttps://github.com/org/app GITHUB_TOKEN_ORG  # work\n")
        for name, value in (("HOME", home), ("REPOS", self.repos), ("FILES", home / "files"), ("STATE", home / "github" / "last_read.json")):
            patch = mock.patch.object(script, name, value)
            patch.start()
            self.addCleanup(patch.stop)
        self.calls = []
        self.raw = {}
        self.answers = {
            "/repos/me/site": repo("me/site", 1, private=True, permissions={"push": True}),
            "/repos/org/app": repo("org/app", 90, permissions={"push": False}),
            "/repos/me/site/releases": [{"tag_name": "v2", "published_at": ago(1)}, {"tag_name": "v1", "published_at": ago(40)}],
            "/repos/me/site/commits": [{"commit": {"message": f"Fix {n}\n\nbody", "author": {"name": "Asha"}}} for n in range(6)],
            "/repos/org/app/issues": [
                {"title": "Login", "created_at": ago(30), "closed_at": ago(1), "user": {"login": "ravi"},
                 "pull_request": {"merged_at": ago(1)}},
                {"title": "Crash", "created_at": ago(2), "user": {"login": "asha"}},
                {"title": "Only a comment", "created_at": ago(50), "user": {"login": "asha"}}],
        }

    def get(self, url_path, token, /, raw=False, **params):
        self.calls.append((url_path, token, params))
        answer = self.raw.get(url_path, b"%PDF-1.7") if raw else self.answers.get(url_path, [])
        if isinstance(answer, Exception):
            raise answer
        return answer

    def run_script(self, *args: str) -> tuple[int, str]:
        out = io.StringIO()
        with mock.patch.object(script, "get", self.get), contextlib.redirect_stdout(out):
            return script.main(list(args)), out.getvalue()

    def test_reports_changes_by_repo_with_each_lines_own_token(self):
        code, text = self.run_script()
        self.assertEqual(code, 0)
        self.assertIn("2 of 2 changed", text)
        self.assertIn("🚀 Releases (1)\n• v2\n🔨 Commits (6)\n• Fix 0 (Asha)", text)
        self.assertIn("+2 more", text)
        self.assertIn("🔀 Pull requests (1)\n• merged: Login (ravi)\n🐞 Issues (1)\n• opened: Crash (asha)", text)
        self.assertNotIn("Only a comment", text)
        self.assertEqual({t for p, t, _ in self.calls if "org" in p}, {"org"})
        self.assertEqual({t for p, t, _ in self.calls if "me/" in p}, {"mine"})

    def test_next_run_starts_at_the_last_good_one_and_a_failed_repo_is_read_again(self):
        self.answers["/repos/org/app/issues"] = script.GitHubError("no answer")
        self.assertIn("⚠️ org/app: no answer", self.run_script()[1])
        self.calls.clear()
        self.run_script()
        since = {p: params["since"] for p, _, params in self.calls if p.endswith("/issues")}
        self.assertGreater(since["/repos/me/site/issues"], ago(1))
        self.assertLess(since["/repos/org/app/issues"], ago(6))

    def test_an_empty_repo_has_no_commits_and_a_bad_token_is_said_plainly(self):
        def fail(code):
            return mock.patch("urllib.request.urlopen", side_effect=script.urllib.error.HTTPError("u", code, "", {}, None))
        with fail(409):
            self.assertEqual(script.get("/repos/me/new/commits", ""), [])
        with fail(401), self.assertRaisesRegex(script.GitHubError, "wrong or expired"):
            script.get("/user", "x")

    def test_a_folder_reports_only_its_files_and_sends_them_from_a_repo_you_can_write_to(self):
        self.repos.write_text("me/site reports send\norg/app reports/ send GITHUB_TOKEN_ORG\n")
        for name in ("me/site", "org/app"):
            self.answers[f"/repos/{name}/commits"] = [{"sha": "b"}, {"sha": "a"}]
            self.answers[f"/repos/{name}/commits/b"] = {"files": [{"filename": "reports/old.pdf", "status": "removed"},
                                                                 {"filename": "src/x.py", "status": "added"}]}
            self.answers[f"/repos/{name}/commits/a"] = {"files": [{"filename": "reports/old.pdf", "status": "added"},
                                                                 {"filename": "reports/Q3 plan.pdf", "status": "added"}]}
        self.answers["/repos/me/site/contents/reports/Q3%20plan.pdf"] = {"size": 4}
        text = self.run_script()[1]
        mine, other = text.split("**[org/app]")
        self.assertIn("📁 reports (2)\n• removed: `old.pdf`\n• added: `Q3 plan.pdf`\nMEDIA:", mine)
        self.assertEqual(mine.count("MEDIA:"), 1)
        self.assertEqual((script.FILES / "me_site_reports_Q3-plan.pdf").read_bytes(), b"%PDF-1.7")
        self.assertNotIn("x.py", text)
        self.assertNotIn("MEDIA:", other)
        self.assertIn("only from repos you can write to", other)

    def test_only_real_pdfs_are_sent(self):
        self.repos.write_text("me/site reports send\n")
        self.answers["/repos/me/site/commits"] = [{"sha": "a"}]
        self.answers["/repos/me/site/commits/a"] = {"files": [{"filename": f"reports/{n}", "status": "added"}
                                                             for n in ("A.PDF", "run.exe", "fake.pdf", "huge.pdf")]}
        for name, size in (("A.PDF", 4), ("fake.pdf", 4), ("huge.pdf", script.MAX_BYTES + 1)):
            self.answers[f"/repos/me/site/contents/reports/{name}"] = {"size": size}
        self.raw["/repos/me/site/contents/reports/fake.pdf"] = b"MZ program"
        text = self.run_script()[1]
        self.assertEqual([p.name for p in script.FILES.iterdir()], ["me_site_reports_A.PDF"])
        self.assertEqual(text.count("MEDIA:"), 1)
        self.assertIn("• added: `run.exe`", text)
        self.assertFalse([p for p, _, _ in self.calls if p.endswith("run.exe")], "never downloaded")
        self.assertIn("Not sent, named .pdf but is not a PDF: `fake.pdf`", text)
        self.assertIn("Not sent, too big for Telegram: `huge.pdf`", text)

    def test_check_names_what_is_wrong_and_a_whole_account_is_refused(self):
        self.repos.write_text("me/site\nmedoc\norg/app GITHUB_TOKEN_OTHER\n")
        code, text = self.run_script("--check")
        self.assertEqual(code, 1)
        self.assertIn("OK me/site (private)", text)
        self.assertIn("PROBLEM medoc: name one repo", text)
        self.assertIn("GITHUB_TOKEN_OTHER is not in .env", text)


if __name__ == "__main__":
    unittest.main()
