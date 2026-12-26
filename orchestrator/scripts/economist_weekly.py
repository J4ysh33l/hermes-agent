#!/usr/bin/env python3
"""What The Economist published since the last run, by section: headline, one-line summary, link.

Reads the public RSS feeds on economist.com (headlines and summaries; articles need a subscription).
Standard library only and no other file of this repo, so it runs alone as a Hermes cron script:

  hermes cron create "45 8 * * 5" --timezone Asia/Kolkata --no-agent --script economist_weekly.py \\
      --deliver telegram --name economist

Prints nothing when nothing is new. ``--all`` shows the last 7 days again and remembers nothing.
"""

from __future__ import annotations

import html
import json
import os
import re
import sys
import time
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from email.utils import parsedate_to_datetime
from pathlib import Path

SECTIONS = {
    "Leaders": "leaders", "Briefing": "briefing", "Business": "business",
    "Finance and economics": "finance-and-economics", "Science and technology": "science-and-technology",
    "The world this week": "the-world-this-week", "International": "international", "Asia": "asia",
    "China": "china", "United States": "united-states", "Europe": "europe", "Britain": "britain",
    "Middle East and Africa": "middle-east-and-africa", "The Americas": "the-americas",
    "Culture": "culture", "Graphic detail": "graphic-detail", "Obituary": "obituary",
}
DAYS = 7
KEEP_SEEN_DAYS = 60
STATE = Path(os.environ.get("HERMES_HOME") or Path.home() / ".hermes") / "economist" / "seen.json"


def clean(text: str, limit: int = 140) -> str:
    text = " ".join(html.unescape(re.sub(r"<[^>]+>", " ", text or "")).split())
    return re.sub(r"[*_`\[\]]", "", text)[:limit]


def parse(xml: bytes, since: float) -> list[dict]:
    """Articles newer than ``since``, newest first."""
    found = []
    for node in ET.fromstring(xml).iter("item"):
        link = (node.findtext("link") or "").strip()
        try:
            ts = parsedate_to_datetime((node.findtext("pubDate") or "").strip()).timestamp()
        except (TypeError, ValueError):
            continue
        if link.startswith("https://www.economist.com/") and ts >= since:
            found.append({"ts": ts, "link": link, "title": clean(node.findtext("title") or ""),
                          "summary": clean(node.findtext("description") or "")})
    return sorted(found, key=lambda a: -a["ts"])


def fetch(slug: str) -> bytes:
    request = urllib.request.Request(f"https://www.economist.com/{slug}/rss.xml", headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(request, timeout=20) as reply:
        return reply.read()


def message(sections: dict[str, list[dict]], failed: list[str]) -> str:
    count = sum(len(articles) for articles in sections.values())
    out = [f"**📕 The Economist** · {count} new"]
    for name, articles in sections.items():
        if articles:
            out += ["", f"**{name}**"]
            out += [f"• [{a['title']}]({a['link']})" + (f": {a['summary']}" if a["summary"] else "") for a in articles]
    if failed:
        out += ["", "⚠️ Could not read: " + ", ".join(failed)]
    return "\n".join(out)


def main(argv: list[str]) -> int:
    now, show_all = time.time(), "--all" in argv
    seen = json.loads(STATE.read_text(encoding="utf-8")) if STATE.is_file() else {}

    def read(section: tuple[str, str]) -> list[dict] | None:
        try:
            return parse(fetch(section[1]), now - DAYS * 86400)
        except (OSError, ET.ParseError):
            return None

    with ThreadPoolExecutor(4) as pool:
        results = dict(zip(SECTIONS, pool.map(read, SECTIONS.items())))
    failed = [name for name, articles in results.items() if articles is None]
    if len(failed) == len(SECTIONS):
        print("The Economist's feeds could not be read; the next run tries again.")
        return 1
    shown: set[str] = set() if show_all else set(seen)
    sections: dict[str, list[dict]] = {}
    for name, articles in results.items():  # an article filed under two sections is shown once
        sections[name] = [a for a in articles or [] if a["link"] not in shown]
        shown |= {a["link"] for a in sections[name]}
    fresh = [a for articles in sections.values() for a in articles]
    if fresh:
        print(message(sections, failed))
    if fresh and not show_all:
        seen = {link: ts for link, ts in seen.items() if ts >= now - KEEP_SEEN_DAYS * 86400}
        STATE.parent.mkdir(parents=True, exist_ok=True)
        STATE.write_text(json.dumps(seen | {a["link"]: a["ts"] for a in fresh}), encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
