"""Which news stories are worth the model's attention: scored by script, before the one model call.

A day brings ~1,500 headlines. They used to be cut to each topic's newest ``per_run`` before the model saw
them, so a 7 am RBI decision could lose its place to six smaller stories filed after it, and a stray site
from a Google News search took a slot as easily as your own papers. Now every headline is grouped into
stories and each story is scored on signals that need no model:

- **Coverage**: how many different outlets ran the same story (grouped by shared words in the headline).
  The strongest single sign of a big story. It counts every outlet Google News and your feeds return,
  not only your papers, so two papers that cover different worlds (ET's markets, BusinessLine's
  economy) each still lift the stories the rest of the press is also running.
- **Editors' picks**: a story in one of your papers' own top-stories lists (``papers:`` with
  ``order: editors``, e.g. ET's Top Stories, The Economist's Leaders) counts as its editors ranked it.
- **Source**: your papers and feeds, and well-known outlets (``trusted_outlets``), count in full; an
  unknown site found by a search counts half, so it needs wider coverage to make the list.
- **Your interests**: the topic's weight, and a lift for a headline with one of its keywords.
- **Freshness**: a gentle fade over the day, never "newest first".

The best ``candidates`` stories go to the model (each topic keeps its best ``per_run``), one headline
per story (from its most trusted outlet), marked with how widely it ran. The model makes the final call.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass, field

from .items import Item
from .settings import Settings

STOP = frozenset("""a an the and or but of to in on for with at by from as is are was were be been has have had
it its this that these those over after before into about up down out new says said say amid vs via will
can could may might not no more most than then so just also how why what who when where which while
live updates update today news report reports set sets get gets make makes top big""".split())
SAME_STORY = 0.4  # share of the smaller headline's words two headlines must share to be one story
MIN_SHARED = 3  # and at least this many words
DISTINCT = 0.01  # a word in at most 1% of the day's headlines (a name, 'encryption'): headlines of one
# story share at least one, so "Viktor raises $100M" and "Mecka raises $126M" stay two stories
NEAR_COPY = 0.8  # headlines sharing this much of their words are one story, however common the words
ANCHORS = 3  # a headline joins a story by matching one of its first few headlines, so one loose match cannot
# chain a story into its neighbours (every "X raises $100M" round into one)
TOPIC_FLOOR = 3  # a topic with no per_run (a followed one) keeps this many candidates
UNTRUSTED = 0.5
EDITORS_PICK = 1.6
KEYWORD = 1.25
DAY = 86400.0


def words(title: str) -> frozenset[str]:
    """Headline words that carry meaning; a two-letter acronym (AI, US, EU) counts, 'in' or 'to' does not."""
    caps = {w.lower() for w in re.findall(r"\b[A-Z]{2}\b", title)}
    return frozenset(w for w in re.findall(r"[a-z0-9]+", title.lower())
                     if (len(w) > 2 or w in caps) and w not in STOP)


def outlet_key(item: Item) -> str:
    return re.sub(r"^(www\.|feeds\.)|\.(com|in|co\.in|org|net|co\.uk)$|[^a-z0-9]", "", item.where.lower())


@dataclass
class Story:
    items: list[Item] = field(default_factory=list)
    words: frozenset[str] = frozenset()  # the first headline's
    members: list[frozenset[str]] = field(default_factory=list)  # every headline's, to match against
    score: float = 0.0
    picked_by: str = ""  # the paper whose editors listed it

    @property
    def outlets(self) -> set[str]:
        return {outlet_key(i) for i in self.items if i.where}

    @property
    def topic(self) -> str:
        """The topic most of its headlines came in under (a gold-price story found by a politics search
        is still a markets story when the markets feeds ran it more)."""
        counts: dict[str, int] = {}
        for i in self.items:
            counts[i.topic] = counts.get(i.topic, 0) + 1
        return max(counts, key=lambda t: counts[t])


@dataclass(frozen=True)
class Rarity:
    weight: dict[str, float]  # log(headlines / headlines with the word)
    cut: float  # the weight of a distinctive word (in at most DISTINCT of the headlines, or in two)


def rarity(items: list[Item]) -> Rarity:
    """How telling each headline word is today: log(headlines / headlines with it). 'Sensex', 'raises',
    'million' are in dozens of the day's headlines and say little; 'encryption' or 'Megaspeed' say a lot."""
    df: dict[str, int] = {}
    for item in items:
        for w in words(item.title):
            df[w] = df.get(w, 0) + 1
    n = max(len(items), 2)
    return Rarity({w: math.log(n / c) for w, c in df.items()}, math.log(n / max(2.0, DISTINCT * n)))


def same(a: frozenset[str], b: frozenset[str], rare: Rarity | None = None) -> bool:
    """Two headlines about the same thing: at least MIN_SHARED shared words, and the shared words carry
    SAME_STORY of the shorter headline's weight (each word weighted by its rarity today, when known)."""
    shared = a & b
    if len(shared) < MIN_SHARED:
        return False
    near_copy = len(shared) >= NEAR_COPY * min(len(a), len(b))  # syndicated or barely reworded
    if rare and not near_copy and not any(rare.weight.get(w, rare.cut) >= rare.cut and not w.isdigit() for w in shared):
        return False
    weight = (lambda w: rare.weight.get(w, 1.0)) if rare else (lambda w: 1.0)
    return sum(map(weight, shared)) >= SAME_STORY * min(sum(map(weight, a)), sum(map(weight, b)))


def group(items: list[Item], rare: Rarity | None = None) -> list[Story]:
    """Headlines about the same thing, together. Greedy, in the order given: a headline joins the first
    story it shares enough words with (an index by word keeps this fast for a day's 1,500)."""
    stories: list[Story] = []
    index: dict[str, list[int]] = {}
    for item in items:
        mine = words(item.title)
        if not mine:
            continue
        seen: set[int] = set()
        home = None
        for w in mine:
            for n in index.get(w, ()):
                if n not in seen:
                    seen.add(n)
                    if any(same(mine, m, rare) for m in stories[n].members[:ANCHORS]):
                        home = n
                        break
            if home is not None:
                break
        if home is None:
            stories.append(Story([item], mine, [mine]))
            home = len(stories) - 1
        else:
            stories[home].items.append(item)
            stories[home].members.append(mine)
        for w in mine:
            if home not in index.setdefault(w, []):
                index[w].append(home)
    return stories


def _trusted(settings: Settings) -> set[str]:
    names = {re.sub(r"[^a-z0-9]", "", n.lower()) for n in settings.trusted_outlets}
    sites = {re.sub(r"^(www\.|feeds\.)|\.(com|in|co\.in|org|net|co\.uk)$|[^a-z0-9]", "",
                    f.split("/")[2].lower()) for t in settings.all_topics() for f in t.feeds if f.count("/") >= 2}
    papers = {re.sub(r"[^a-z0-9]", "", p.name.lower()) for p in settings.papers}
    return {n for n in names | sites | papers if n}


def score(stories: list[Story], settings: Settings, now: float, editors: list[Item] | None = None,
          rare: Rarity | None = None) -> None:
    """Fills each story's score (and picked_by). ``editors``: the headlines in your papers' own
    top-stories lists (``where`` is the paper); a story with the same headline words is their pick."""
    picks = [(words(i.title), i.where) for i in editors or ()]
    trusted = _trusted(settings)
    weights = {t.name: t.weight for t in settings.all_topics()}
    keywords = {t.name: {k.lower() for k in t.keywords} for t in settings.all_topics()}
    for story in stories:
        outlets = story.outlets or {""}
        trust = 1.0 if any(o in trusted or any(t in o or o in t for t in trusted if len(t) > 4) for o in outlets) \
            else UNTRUSTED
        newest = max(i.ts for i in story.items) or now
        fresh = max(0.4, 1 - 0.5 * max(0.0, now - newest) / DAY)
        topic = story.topic
        lift = KEYWORD if keywords.get(topic) and story.words & keywords[topic] else 1.0
        story.picked_by = next((paper for w, paper in picks if any(same(m, w, rare) for m in story.members)), "")
        pick = EDITORS_PICK if story.picked_by else 1.0
        story.score = round(weights.get(topic, 1.0) * (1 + math.log2(len(outlets))) * trust * fresh * lift * pick, 4)


def lead(story: Story, trusted: set[str]) -> Item:
    """The headline that stands for the story: from a trusted outlet if it has one, the newest among them."""
    good = [i for i in story.items if outlet_key(i) in trusted] or story.items
    return max(good, key=lambda i: i.ts)


def marked(story: Story, item: Item) -> Item:
    """The item as the model sees it: how widely it ran, first in its detail."""
    count = len(story.outlets)
    if count < 2 and not story.picked_by:
        return item
    parts = [f"{count} outlets"] if count > 1 else []
    parts += [f"in {story.picked_by}'s top stories"] if story.picked_by else []
    note = "[" + ", ".join(parts) + "] "
    return Item(**{**item.__dict__, "snippet": (note + item.snippet)[:240]})


def pick(news: list[Item], settings: Settings, now: float,
         editors: list[Item] | None = None) -> tuple[list[Item], list[Story]]:
    """(the candidates for the model, best first; every story, scored and sorted). Each topic's best
    ``per_run`` go first so no topic disappears, then the best of the rest
    up to ``settings.candidates``."""
    rare = rarity(news)
    stories = group(news, rare)
    score(stories, settings, now, editors, rare)
    stories.sort(key=lambda s: s.score, reverse=True)
    trusted = _trusted(settings)
    floors = {t.name: t.per_run for t in settings.all_topics()}
    chosen: list[Story] = []
    by_topic: dict[str, int] = {}
    for story in stories:
        if by_topic.get(story.topic, 0) < floors.get(story.topic, TOPIC_FLOOR):
            chosen.append(story)
            by_topic[story.topic] = by_topic.get(story.topic, 0) + 1
    taken = set(map(id, chosen))
    for story in stories:
        if len(chosen) >= settings.candidates:
            break
        if id(story) not in taken:
            chosen.append(story)
    chosen.sort(key=lambda s: s.score, reverse=True)
    return [marked(s, lead(s, trusted).with_topic(s.topic)) for s in chosen], stories


def from_papers(papers: dict[str, list[Item]], settings: Settings, stories: list[Story],
                skip: list[Item]) -> list[Item]:
    """The "From your papers" lines: each paper's top ``count`` stories, leaving out any already among the
    headlines (``skip``). An editors' list keeps the paper's own order; a latest-news feed is ordered by
    how many outlets ran each story (then newest)."""
    rare = rarity([i for s in stories for i in s.items]) if stories else None
    shown_ids = {i.uid for i in skip}
    taken = [words(i.title) for i in skip]
    taken += [m for s in stories if any(i.uid in shown_ids for i in s.items) for m in s.members]
    out: list[Item] = []
    for paper in settings.papers:
        items = [i for i in papers.get(paper.name, []) if not any(same(words(i.title), w, rare) for w in taken)]
        if paper.order == "coverage":
            def reach(item: Item) -> int:
                mine = words(item.title)
                return max((len(s.outlets) for s in stories if any(same(mine, m, rare) for m in s.members)),
                           default=1)
            items.sort(key=lambda i: (reach(i), i.ts), reverse=True)
        shown: list[Item] = []
        for item in items:
            if len(shown) >= paper.count:
                break
            if not any(same(words(item.title), words(s.title), rare) for s in shown):
                shown.append(item)
        taken += [words(i.title) for i in shown]
        out += shown
    return out
