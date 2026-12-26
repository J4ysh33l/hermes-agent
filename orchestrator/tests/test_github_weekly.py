"""The GitHub poller: accounts file, private repos, what counts as an update, one report a change."""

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
        self.accounts = home / "github" / "accounts.txt"
        self.accounts.write_text("me\nhttps://github.com/org GITHUB_TOKEN_ORG  # work\n")
        for name, value in (("HOME", home), ("ACCOUNTS", self.accounts), ("STATE", home / "github" / "last_read.json")):
            patch = mock.patch.object(script, name, value)
            patch.start()
            self.addCleanup(patch.stop)
        self.calls = []
        self.answers = {
            "/users/me": {"type": "User"}, "/users/org": {"type": "Organization"}, "/user": {"login": "Me"},
            "/user/repos": [repo("me/site", 1, private=True), repo("me/old", 90), repo("me/gone", 1, archived=True)],
            "/orgs/org/repos": [repo("org/app", 90)],
            "/repos/me/site/releases": [{"tag_name": "v2", "published_at": ago(1)}, {"tag_name": "v1", "published_at": ago(40)}],
            "/repos/me/site/commits": [{"commit": {"message": f"Fix {n}\n\nbody", "author": {"name": "Asha"}}} for n in range(6)],
            "/repos/org/app/issues": [
                {"title": "Login", "created_at": ago(30), "closed_at": ago(1), "user": {"login": "ravi"},
                 "pull_request": {"merged_at": ago(1)}},
                {"title": "Crash", "created_at": ago(2), "user": {"login": "asha"}},
                {"title": "Only a comment", "created_at": ago(50), "user": {"login": "asha"}}],
        }

    def get(self, path, token, **params):
        self.calls.append((path, token, params))
        answer = self.answers.get(path, [])
        if isinstance(answer, Exception):
            raise answer
        return answer

    def run_script(self, *args: str) -> tuple[int, str]:
        out = io.StringIO()
        with mock.patch.object(script, "get", self.get), contextlib.redirect_stdout(out):
            return script.main(list(args)), out.getvalue()

    def test_reports_changes_by_repo_with_each_accounts_own_token(self):
        code, text = self.run_script()
        self.assertEqual(code, 0)
        self.assertIn("2 of 3 repos changed", text)
        self.assertIn("🚀 Releases (1)\n• v2\n🔨 Commits (6)\n• Fix 0 (Asha)", text)
        self.assertIn("+2 more", text)
        self.assertIn("🔀 Pull requests (1)\n• merged: Login (ravi)\n🐞 Issues (1)\n• opened: Crash (asha)", text)
        self.assertNotIn("Only a comment", text)
        self.assertNotIn("me/gone", text)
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

    def test_check_lists_repos_and_names_a_missing_token(self):
        self.accounts.write_text("me\nother GITHUB_TOKEN_OTHER\n")
        code, text = self.run_script("--check")
        self.assertEqual(code, 1)
        self.assertIn("me/site (private)", text)
        self.assertIn("other: GITHUB_TOKEN_OTHER is not in .env", text)


if __name__ == "__main__":
    unittest.main()
