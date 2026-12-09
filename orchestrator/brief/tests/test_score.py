"""Story scoring: coverage, trust, editors' picks, topic floors and the "From your papers" lines."""

from __future__ import annotations

from orchestrator.brief import score
from orchestrator.brief.items import Item
from orchestrator.brief.settings import Paper, Settings, Topic
from orchestrator.brief.sources import news

NOW = 1_800_000_000.0


def item(title: str, where: str, topic: str = "Markets", age_h: float = 1, uid: str = "") -> Item:
    return Item(uid=uid or f"news:{where}:{title}", source="news", title=title, ts=NOW - age_h * 3600,
                where=where, topic=topic)


def settings(**kw) -> Settings:
    base = {"topics": (Topic("Markets", per_run=1), Topic("Politics", per_run=1)), "candidates": 3}
    return Settings(**{**base, **kw})


RBI = "RBI holds repo rate at 5.5% as inflation cools"


def test_a_story_many_outlets_ran_beats_a_newer_one_only_one_ran():
    day = [item("Small packaging firm opens new plant in Pune", "Reuters", age_h=0.1)]
    day += [item(RBI, w, age_h=8) for w in ("Reuters", "Mint", "Business Standard", "NDTV")]
    picks, stories = score.pick(day, settings(candidates=1), NOW)
    assert picks[0].title == RBI
    assert picks[0].snippet.startswith("[4 outlets]")
    assert len(stories) == 2


def test_reworded_headlines_of_one_story_are_grouped():
    stories = score.group([item(RBI, "Mint"), item("RBI holds repo rate steady, inflation cools", "NDTV"),
                           item("Sensex falls 800 points on global selloff", "Mint")])
    assert [len(s.items) for s in stories] == [2, 1]


def test_an_unknown_site_counts_half():
    known = score.group([item("Tata Motors posts record quarterly profit", "Reuters")])
    unknown = score.group([item("Tata Motors posts record quarterly profit", "Trading App Daily")])
    score.score(known, settings(), NOW)
    score.score(unknown, settings(), NOW)
    assert unknown[0].score == known[0].score / 2


def test_an_editors_pick_lifts_the_story_and_is_named():
    day = [item(RBI, "Mint"), item("Sensex falls 800 points on global selloff", "Mint")]
    editors = [item("Sensex falls 800 points as global selloff deepens", "ET", uid="et:1")]
    picks, _ = score.pick(day, settings(candidates=1, topics=(Topic("Markets", per_run=0),)), NOW, editors)
    assert picks[0].title.startswith("Sensex")
    assert "in ET's top stories" in picks[0].snippet


def test_every_topic_keeps_its_best_per_run():
    day = [item(f"Big markets story number {n} about bonds and yields", w, age_h=1)
           for n in range(3) for w in ("Reuters", "Mint", "NDTV")]
    day.append(item("Assembly passes the new land bill after debate", "The Hindu", topic="Politics"))
    picks, _ = score.pick(day, settings(candidates=2), NOW)
    assert any(p.topic == "Politics" for p in picks)


def test_copies_from_different_outlets_survive_the_feed_dedupe():
    kept = news._dedupe_titles([item(RBI, "Mint"), item(RBI, "NDTV"), item(RBI, "Mint", uid="news:again")])
    assert [i.where for i in kept] == ["Mint", "NDTV"]


def test_papers_section_keeps_editors_order_and_skips_the_headlines_already_shown():
    s = settings(papers=(Paper("ET", "https://x/et", count=2, order="editors"),))
    et = [item(RBI, "ET"), item("Adani wins airport bid in Navi Mumbai", "ET"),
          item("Infosys signs deal with European bank worth crores", "ET")]
    lines = score.from_papers({"ET": et}, s, [], skip=[item("RBI holds repo rate at 5.5%, inflation cools", "Mint")])
    assert [i.title for i in lines] == [et[1].title, et[2].title]


def test_papers_section_orders_a_latest_feed_by_coverage():
    s = settings(papers=(Paper("BusinessLine", "https://x/bl", count=1, order="coverage"),))
    stories = score.group([item(RBI, w) for w in ("Reuters", "Mint", "NDTV")])
    bl = [item("Coffee exports rise in Karnataka this season", "BusinessLine", age_h=0.1),
          item("RBI holds repo rate at 5.5% as inflation eases", "BusinessLine", age_h=5)]
    lines = score.from_papers({"BusinessLine": bl}, s, stories, skip=[])
    assert lines[0].title.startswith("RBI")


def test_papers_parse_from_yaml():
    from orchestrator.brief.settings import Prefs, parse
    got = parse({"papers": [{"name": "ET", "feed": "https://x", "count": 2}],
                 "ranking": {"candidates": 40}}, Prefs())
    assert got.papers == (Paper("ET", "https://x", 2, "editors", 1.0),)
    assert got.candidates == 40 and got.top_items == 12


def test_two_funding_rounds_stay_two_stories_on_a_busy_day():
    filler = [item(f"Filler headline {n} about raises million series market", "Mint") for n in range(150)]
    day = filler + [item("Viktor raises $100 million in Series B round", "Reuters"),
                    item("Mecka raises $126 million in Series C round", "TechCrunch"),
                    item("Viktor raises $100 million Series B funding", "Inc42")]
    stories = score.group(day, score.rarity(day))
    viktor = [s for s in stories if any("Viktor" in i.title for i in s.items)]
    assert len(viktor) == 1 and len(viktor[0].items) == 2
