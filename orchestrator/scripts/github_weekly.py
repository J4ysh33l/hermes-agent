#!/usr/bin/env python3
"""Weekly GitHub updates for any accounts you list: commits, releases, pull requests and issues, by repo.

Read-only, no model call, standard library only and no other file of this repo, so it runs alone as a
Hermes cron script. It reports what changed; it does not download files.

Which accounts: ``$HERMES_HOME/github/accounts.txt``, one a line:
  octocat                      every repo of a person or an organisation
  octo-org GITHUB_TOKEN_ORG    the same, read with another token from .env
  octocat/hello-world          one repo
Token: ``GITHUB_POLL_TOKEN`` in ``$HERMES_HOME/.env``; without one only public repos are read (60 requests
an hour). Fine-grained, read-only: Contents, Issues, Pull requests, Metadata.

  hermes cron create "50 9 * * 6" --timezone Asia/Kolkata --no-agent --script github_weekly.py \\
      --deliver telegram --name github-weekly

Each repo is read from its last good run (first time: 7 days). ``--check`` lists the repos it can see;
``--all`` shows the last 7 days again and remembers nothing.
"""

from __future__ import annotations

import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

API = "https://api.github.com"
HOME = Path(os.environ.get("HERMES_HOME") or Path.home() / ".hermes")
ACCOUNTS = HOME / "github" / "accounts.txt"
STATE = HOME / "github" / "last_read.json"
DEFAULT_TOKEN = "GITHUB_POLL_TOKEN"
DAYS = 7
SHOWN = 4  # lines of each kind per repo
MAX_PAGES = 10
STAMP = "%Y-%m-%dT%H:%M:%SZ"  # GitHub's own format, so stamps compare as text


class GitHubError(Exception):
    pass


def tokens() -> dict[str, str]:
    path = HOME / ".env"
    pairs = [line.split("=", 1) for line in (path.read_text(encoding="utf-8").splitlines() if path.is_file() else [])
             if "=" in line and not line.lstrip().startswith("#")]
    return {name.strip(): value.strip().strip("\"'") for name, value in pairs}


def accounts(text: str) -> list[tuple[str, str]]:
    """(owner or owner/repo, token name) for each line; # starts a comment. A github.com link works too."""
    out = []
    for raw in text.splitlines():
        words = raw.split("#")[0].split()
        if words:
            name = re.sub(r"^(https?://)?github\.com/", "", words[0]).strip("/").removesuffix(".git")
            out.append((name, words[1] if len(words) > 1 else DEFAULT_TOKEN))
    return out


def get(path: str, token: str, **params: object):
    url = f"{API}{path}" + (f"?{urllib.parse.urlencode(params)}" if params else "")
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "github-weekly"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=25) as reply:
            return json.loads(reply.read())
    except urllib.error.HTTPError as exc:
        if exc.code == 409 and path.endswith("/commits"):
            return []  # a repo with no commits yet
        if exc.code in (403, 429) and exc.headers.get("X-RateLimit-Remaining") == "0":
            raise GitHubError("GitHub's hourly limit is used up") from None
        raise GitHubError({401: "the token is wrong or expired", 403: "the token is not allowed to read this",
                           404: "not found, or the token cannot see it"}.get(exc.code, f"HTTP {exc.code}")) from None
    except (OSError, ValueError) as exc:
        raise GitHubError(f"no answer ({exc})") from None


def pages(path: str, token: str, **params: object) -> list[dict]:
    found: list[dict] = []
    for page in range(1, MAX_PAGES + 1):
        batch = get(path, token, per_page=100, page=page, **params)
        found += batch
        if len(batch) < 100:
            break
    return found


def repos(name: str, token: str) -> list[dict]:
    """The repos behind one line of accounts.txt; private ones when the token can see them."""
    if "/" in name:
        return [get(f"/repos/{name}", token)]
    kind = get(f"/users/{name}", token).get("type")
    if kind == "Organization":
        found = pages(f"/orgs/{name}/repos", token, type="all")
    elif token and get("/user", token).get("login", "").lower() == name.lower():
        found = pages("/user/repos", token, affiliation="owner")
    else:
        found = pages(f"/users/{name}/repos", token)
    return [r for r in found if not r.get("archived")]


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


def find_repos(env: dict[str, str]) -> tuple[list[tuple[dict, str]], list[str]]:
    found: dict[str, tuple[dict, str]] = {}
    problems = []
    for name, token_name in accounts(ACCOUNTS.read_text(encoding="utf-8")):
        if token_name not in env and token_name != DEFAULT_TOKEN:
            problems.append(f"{name}: {token_name} is not in .env")
            continue
        token = env.get(token_name, "")
        try:
            for repo in repos(name, token):
                found.setdefault(repo["full_name"], (repo, token))
        except GitHubError as exc:
            problems.append(f"{name}: {exc}")
    return list(found.values()), problems


def main(argv: list[str]) -> int:
    if not ACCOUNTS.is_file():
        print(f"GitHub updates: list the accounts to read in {ACCOUNTS}, one a line.")
        return 1
    found, problems = find_repos(tokens())
    if "--check" in argv:
        print("\n".join([*(f"{r['full_name']}{' (private)' if r.get('private') else ''}" for r, _ in found),
                         f"{len(found)} repos", *(f"⚠️ {p}" for p in problems)]))
        return 1 if problems else 0
    now = datetime.now(timezone.utc)
    week_ago, stamp = (now - timedelta(days=DAYS)).strftime(STAMP), now.strftime(STAMP)
    last = json.loads(STATE.read_text(encoding="utf-8")) if STATE.is_file() and "--all" not in argv else {}

    def read(entry: tuple[dict, str]) -> list[str] | GitHubError:
        repo, token = entry
        try:
            return updates(repo, token, last.get(repo["full_name"], week_ago))
        except GitHubError as exc:
            return exc

    with ThreadPoolExecutor(4) as pool:
        results = list(zip((r for r, _ in found), pool.map(read, found)))
    changed = [(repo, lines) for repo, lines in results if lines and not isinstance(lines, GitHubError)]
    problems += [f"{repo['full_name']}: {exc}" for repo, exc in results if isinstance(exc, GitHubError)]
    out = [f"**🐙 GitHub this week** · {len(changed)} of {len(found)} repos changed"]
    for repo, lines in sorted(changed, key=lambda e: e[0].get("pushed_at") or "", reverse=True):
        out += ["", f"**[{repo['full_name']}]({repo['html_url']})**", *lines]
    if problems:
        out += ["", *(f"⚠️ {p}" for p in problems)]
    print("\n".join(out))
    if "--all" not in argv:
        read_ok = {repo["full_name"]: stamp for repo, lines in results if not isinstance(lines, GitHubError)}
        STATE.write_text(json.dumps(last | read_ok, indent=1), encoding="utf-8")
    return 0 if found else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
