#!/usr/bin/env python3
"""Weekly GitHub updates of the repos you name, and of no others; can send new PDFs from your own repos.

Read-only on GitHub, no model call, standard library only and no other file of this repo, so it runs
alone as a Hermes cron script.

Which repos: ``$HERMES_HOME/github/repos.txt``, one a line:
  octocat/hello-world                  commits, releases, pull requests and issues
  octocat/hello-world reports/         only files added or changed in that folder ("a folder/" with spaces)
  octocat/hello-world reports/ send    the same, and the PDFs themselves, as Telegram attachments
  octo-org/app GITHUB_TOKEN_ORG        read with another token from .env (any line can end with one)
``send`` works in repos you can write to (yours, your organisation's); for others the files are only named.
Only PDFs are sent, checked by name and content; other files are named.
Token: ``GITHUB_POLL_TOKEN`` in ``$HERMES_HOME/.env``; without one only public repos are read (60 requests
an hour). Fine-grained, read-only: Contents, Issues, Pull requests, Metadata.

  hermes cron create "50 9 * * 6" --timezone Asia/Kolkata --no-agent --script github_weekly.py \\
      --deliver telegram --name github-weekly

Each line is read from its last good run (first time: 7 days). ``--check`` tests every line; ``--all``
shows the last 7 days again and remembers nothing.
"""

from __future__ import annotations

import json
import os
import re
import shlex
import sys
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path

API = "https://api.github.com"
HOME = Path(os.environ.get("HERMES_HOME") or Path.home() / ".hermes")
REPOS = HOME / "github" / "repos.txt"
STATE = HOME / "github" / "last_read.json"
FILES = HOME / "cache" / "documents" / "github"  # a folder Hermes may attach files from
DEFAULT_TOKEN = "GITHUB_POLL_TOKEN"
DAYS = 7
SHOWN = 4  # lines of each kind per repo
MAX_PAGES = 10
MAX_COMMITS = 40  # commits opened to see which files changed in a folder
MAX_FILES = 5
MAX_BYTES = 45_000_000  # Telegram takes 50 MB from a bot
STAMP = "%Y-%m-%dT%H:%M:%SZ"  # GitHub's own format, so stamps compare as text


class GitHubError(Exception):
    pass


@dataclass(frozen=True)
class Line:
    repo: str
    folder: str = ""
    send: bool = False
    token: str = DEFAULT_TOKEN

    @property
    def key(self) -> str:
        return f"{self.repo} {self.folder}".strip()


def tokens() -> dict[str, str]:
    path = HOME / ".env"
    pairs = [line.split("=", 1) for line in (path.read_text(encoding="utf-8").splitlines() if path.is_file() else [])
             if "=" in line and not line.lstrip().startswith("#")]
    return {name.strip(): value.strip().strip("\"'") for name, value in pairs}


def parse(text: str) -> tuple[list[Line], list[str]]:
    """The lines of repos.txt and what is wrong with them. A github.com link works as a repo name."""
    lines, problems = [], []
    for raw in text.splitlines():
        try:
            words = shlex.split(raw, comments=True)
        except ValueError:
            problems.append(f"{raw.strip()}: a quote is not closed")
            continue
        if not words:
            continue
        repo = re.sub(r"^(https?://)?github\.com/", "", words[0]).strip("/").removesuffix(".git")
        if not re.fullmatch(r"[\w.-]+/[\w.-]+", repo):
            problems.append(f"{words[0]}: name one repo, as owner/repo")
            continue
        rest = words[1:]
        token = next((w for w in rest if re.fullmatch(r"[A-Z0-9_]*TOKEN[A-Z0-9_]*", w)), DEFAULT_TOKEN)
        folder = next((w for w in rest if w not in (token, "send")), "").strip("/")
        if "send" in rest and not folder:
            problems.append(f"{repo}: send needs a folder, e.g. {repo} reports/ send")
        lines.append(Line(repo, folder, "send" in rest and bool(folder), token))
    return lines, problems


def get(url_path: str, token: str, /, raw: bool = False, **params: object):
    url = f"{API}{url_path}" + (f"?{urllib.parse.urlencode(params)}" if params else "")
    headers = {"Accept": f"application/vnd.github{'.raw' if raw else ''}+json", "User-Agent": "github-weekly"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=60 if raw else 25) as reply:
            return reply.read() if raw else json.loads(reply.read())
    except urllib.error.HTTPError as exc:
        if exc.code == 409 and url_path.endswith("/commits"):
            return []  # a repo with no commits yet
        if exc.code in (403, 429) and exc.headers.get("X-RateLimit-Remaining") == "0":
            raise GitHubError("GitHub's hourly limit is used up") from None
        raise GitHubError({401: "the token is wrong or expired", 403: "the token is not allowed to read this",
                           404: "not found, or the token cannot see it"}.get(exc.code, f"HTTP {exc.code}")) from None
    except (OSError, ValueError) as exc:
        raise GitHubError(f"no answer ({exc})") from None


def pages(url_path: str, token: str, /, **params: object) -> list[dict]:
    found: list[dict] = []
    for page in range(1, MAX_PAGES + 1):
        batch = get(url_path, token, per_page=100, page=page, **params)
        found += batch
        if len(batch) < 100:
            break
    return found


def clean(text: str, limit: int = 110) -> str:
    line = (text or "").strip().splitlines()[0] if (text or "").strip() else ""
    return re.sub(r"[*_`\[\]]", "", line)[:limit]


def _listed(label: str, titles: list[str]) -> list[str]:
    if not titles:
        return []
    more = [f"   +{len(titles) - SHOWN} more"] if len(titles) > SHOWN else []
    return [f"{label} ({len(titles)})", *(f"• {t}" for t in titles[:SHOWN]), *more]


def updates(repo: dict, token: str, since: str) -> list[str]:
    """What changed in one repo since ``since``; [] when nothing did."""
    path, out = f"/repos/{repo['full_name']}", []
    if (repo.get("pushed_at") or "") >= since:
        releases = [r for r in get(f"{path}/releases", token, per_page=20) if (r.get("published_at") or "") >= since]
        out += _listed("🚀 Releases", [clean(r.get("name") or r["tag_name"]) for r in releases])
        commits = pages(f"{path}/commits", token, since=since)
        who = [(c.get("author") or {}).get("login") or c["commit"]["author"]["name"] for c in commits]
        out += _listed("🔨 Commits", [f"{clean(c['commit']['message'])} ({clean(w)})" for c, w in zip(commits, who)])
    changed = pages(f"{path}/issues", token, since=since, state="all") if repo.get("has_issues", True) else \
        [p | {"pull_request": p} for p in get(f"{path}/pulls", token, state="all", sort="updated", direction="desc",
                                              per_page=100)]
    for label, is_pull in (("🔀 Pull requests", True), ("🐞 Issues", False)):
        titles = []
        for item in changed:
            if ("pull_request" in item) != is_pull:
                continue
            merged = (item.get("pull_request") or {}).get("merged_at") or ""
            state = ("merged" if merged >= since else "closed" if (item.get("closed_at") or "") >= since else
                     "opened" if item["created_at"] >= since else "")
            if state:
                titles.append(f"{state}: {clean(item['title'])} ({clean(item['user']['login'])})" if item.get("user")
                              else f"{state}: {clean(item['title'])}")
        out += _listed(label, titles)
    return out


def changed_files(repo: dict, line: Line, token: str, since: str) -> list[tuple[str, str]]:
    """(status, path) of files added, modified or removed in the line's folder, newest change first."""
    path = f"/repos/{repo['full_name']}/commits"
    found: dict[str, str] = {}
    for commit in pages(path, token, since=since, path=line.folder)[:MAX_COMMITS]:
        for file in get(f"{path}/{commit['sha']}", token).get("files") or []:
            if file["filename"] == line.folder or file["filename"].startswith(line.folder + "/"):
                found.setdefault(file["filename"], "changed" if file["status"] == "modified" else file["status"])
    return [(status, name) for name, status in found.items()]


def can_send(repo: dict) -> bool:
    return bool((repo.get("permissions") or {}).get("push"))


def download(repo: dict, name: str, token: str) -> Path | str:
    """The PDF, saved where Hermes can attach it, or why it is not sent. Checked by content, not only by name,
    before anything is saved. This is not a virus scan."""
    path = f"/repos/{repo['full_name']}/contents/{urllib.parse.quote(name)}"
    if get(path, token).get("size", 0) > MAX_BYTES:
        return "too big for Telegram"
    content = get(path, token, raw=True)
    if not content.startswith(b"%PDF-"):
        return "named .pdf but is not a PDF"
    target = FILES / re.sub(r"[^\w.-]+", "-", f"{repo['full_name']}/{name}".replace("/", "_"))
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(content)
    return target


def folder_updates(repo: dict, line: Line, token: str, since: str) -> list[str]:
    files = changed_files(repo, line, token, since)

    def shown(name: str) -> str:
        return (name.removeprefix(line.folder + "/")).replace("`", "")

    if not files:
        return []
    out = [f"📁 {clean(line.folder)} ({len(files)})",
           *(f"• {status}: `{shown(name)}`" for status, name in files[:20])]
    if len(files) > 20:
        out.append(f"   +{len(files) - 20} more")
    if not line.send:
        return out
    if not can_send(repo):
        return [*out, "PDFs are sent only from repos you can write to."]
    present = [name for status, name in files if status != "removed" and name.lower().endswith(".pdf")]
    for name in present[:MAX_FILES]:
        saved = download(repo, name, token)
        out.append(f"MEDIA:{saved}" if isinstance(saved, Path) else f"⚠️ Not sent, {saved}: `{shown(name)}`")
    if len(present) > MAX_FILES:
        out.append(f"Sent the newest {MAX_FILES} of {len(present)} PDFs.")
    return out


def main(argv: list[str]) -> int:
    if not REPOS.is_file():
        print(f"GitHub updates: list the repos to follow in {REPOS}, one owner/repo a line.")
        return 1
    lines, problems = parse(REPOS.read_text(encoding="utf-8"))
    env = tokens()
    show_all, check = "--all" in argv, "--check" in argv
    now = datetime.now(timezone.utc)
    week_ago, stamp = (now - timedelta(days=DAYS)).strftime(STAMP), now.strftime(STAMP)
    last = json.loads(STATE.read_text(encoding="utf-8")) if STATE.is_file() and not show_all else {}

    def read(line: Line) -> tuple[dict, list[str]] | GitHubError:
        try:
            if line.token != DEFAULT_TOKEN and line.token not in env:
                raise GitHubError(f"{line.token} is not in .env")
            token, since = env.get(line.token, ""), last.get(line.key, week_ago)
            repo = get(f"/repos/{line.repo}", token)
            if check:
                if line.folder:
                    get(f"/repos/{line.repo}/contents/{urllib.parse.quote(line.folder)}", token)
                return repo, []
            return repo, folder_updates(repo, line, token, since) if line.folder else updates(repo, token, since)
        except GitHubError as exc:
            return exc

    with ThreadPoolExecutor(4) as pool:
        results = list(zip(lines, pool.map(read, lines)))
    problems += [f"{line.key}: {result}" for line, result in results if isinstance(result, GitHubError)]
    good = [(line, *result) for line, result in results if not isinstance(result, GitHubError)]
    if check:
        for line, repo, _ in good:
            files = "" if not line.send else ", sends PDFs" if can_send(repo) else ", only names files (you cannot write to it)"
            print(f"OK {line.key}{' (private)' if repo.get('private') else ''}{files}")
        for problem in problems:
            print(f"PROBLEM {problem}")
        return 1 if problems else 0
    changed = [(repo, found) for _, repo, found in good if found]
    out = [f"**🐙 GitHub this week** · {len(changed)} of {len(lines)} changed"]
    for repo, found in changed:
        out += ["", f"**[{repo['full_name']}]({repo['html_url']})**", *found]
    if problems:
        out += ["", *(f"⚠️ {p}" for p in problems)]
    print("\n".join(out))
    if not show_all:
        STATE.write_text(json.dumps(last | {line.key: stamp for line, _, _ in good}, indent=1), encoding="utf-8")
    return 0 if good else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
