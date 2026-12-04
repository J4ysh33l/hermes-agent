"""Custom sets and props for the three.js reels (reel/custom.py), real people's likeness and the one-set warning
(reel/check.py), and what the critic is told (reel/job.py).

The promises tested: a module passes the static check only as one `export default function` that reaches for nothing
outside the page (no imports, document, window, network, storage, timers, Math.random, Date, eval); a document's
custom names join the vocabulary once declared with a kind, a brief, a library fallback and a file inside the job; a
cast member who is a real person needs at least two likeness traits; one set on most shots is a warning; the critic
hears the real people, the custom briefs and the modules that fell back; finished modules are saved and offered to
the next video with the sets recent videos used.

Run: python3 orchestrator/studio/tests/test_reel_custom.py   (or orchestrator/run_checks.sh)
"""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))

from orchestrator.studio.reel import check, custom
from orchestrator.studio.reel import job as reel_job

INK = ROOT / "orchestrator/studio/styles/ink-head/reel"
RB = ROOT / "orchestrator/studio/styles/roblox-cinematic/reel"
GOOD = (INK / "custom-examples/senateHearing.js").read_text(encoding="utf-8")


def module(body: str) -> str:
    return "export default function build(kit, o) {\n" + body + "\n}\n"


class StaticCheck(unittest.TestCase):
    def test_the_worked_examples_pass(self):
        self.assertEqual(custom.problems(GOOD), [])
        self.assertEqual(custom.problems((RB / "custom-examples/containerPort.js").read_text(encoding="utf-8")), [])

    def test_anything_reaching_outside_the_page_is_refused(self):
        for body, said in [('import * as T from "three";', "imports"), ('const c = document.createElement("canvas");', "document"),
                           ("window.x = 1;", "window"), ('fetch("http://example.com");', "fetch"),
                           ("const r = Math.random();", "Math.random"), ("const d = Date.now();", "clocks"),
                           ('eval("1");', "eval"), ("const f = [].constructor;", "constructor"),
                           ("setTimeout(() => 0, 1);", "timers"), ('localStorage.setItem("a", 1);', "browser state"),
                           ('new WebSocket("ws://x");', "network")]:
            with self.subTest(body):
                found = custom.problems(module(body))
                self.assertTrue(any(said in p for p in found), found)

    def test_comments_may_say_anything_but_there_is_one_default_export(self):
        self.assertEqual(custom.problems(module("// no window, no document, no fetch here\nreturn {};")), [])
        self.assertIn("exactly one", custom.problems("function build() {}")[0])
        self.assertIn("only the default", custom.problems(module("return 1;") + "export const x = 1;\n")[0])
        self.assertIn("over 40 KB", custom.problems(module("// " + "x" * 41_000))[0])


class Checker(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.reel = Path(self.tmp.name)
        (self.reel / "script.json").write_text(json.dumps({"lines": [{"id": "l1", "text": "Nvidia's boss was grilled by "
                                                                      "Congress for eleven hours, and the senators kept going."}]}), encoding="utf-8")
        (self.reel / "custom").mkdir()
        (self.reel / "custom/senateHearing.js").write_text(GOOD, encoding="utf-8")
        self.doc = {
            "custom": {"senateHearing": {"kind": "world", "file": "custom/senateHearing.js", "fallback": "room",
                                         "brief": "a Senate hearing room with a dais, nameplates and mics"}},
            "worlds": {"senate": "senateHearing"},
            "cast": {"boss": {"preset": "boss", "costume": "leather", "hair": "swept", "who": "Jensen Huang",
                              "likeness": ["black leather jacket", "grey swept-back hair"]}},
            "shots": [{"name": "seat", "cut": None, "world": "senate", "move": "PUSH_IN", "from": [0, 1.5, 2], "look": [0, 1, -2],
                       "actors": {"boss": {"pos": "witness", "pose": "sit"}}},
                      {"name": "dais", "cut": {"line": "l1", "word": "senators"}, "world": "senate", "move": "DRIFT",
                       "from": [0, 1.5, 0], "look": [0, 1.5, -6]}]}

    def tearDown(self):
        self.tmp.cleanup()

    def run_check(self, doc=None) -> check.Report:
        (self.reel / "shots.json").write_text(json.dumps(doc or self.doc), encoding="utf-8")
        return check.check(self.reel, page=INK, voiced=False)

    def test_a_declared_custom_set_is_a_world_like_any_other(self):
        self.assertEqual(self.run_check().errors, [])

    def test_what_the_check_refuses(self):
        cases = [
            (("custom", "senateHearing", "fallback"), "nowhere", '"fallback" must be a library world'),
            (("custom", "senateHearing", "brief"), "", 'needs a "brief"'),
            (("custom", "senateHearing", "file"), "../x.js", "custom/<name>.js inside"),
            (("custom", "senateHearing", "file"), "custom/missing.js", "no file custom/missing.js"),
            (("custom", "senateHearing", "kind"), "giant", 'kind "giant"'),
        ]
        for (a, b, key), value, said in cases:
            with self.subTest(key=key, value=value):
                doc = json.loads(json.dumps(self.doc))
                doc[a][b][key] = value
                self.assertTrue(any(said in e for e in self.run_check(doc).errors), self.run_check(doc).errors)
        doc = json.loads(json.dumps(self.doc))
        doc["custom"]["office"] = doc["custom"].pop("senateHearing")  # a library name
        self.assertTrue(any('already has a world "office"' in e for e in self.run_check(doc).errors))
        (self.reel / "custom/senateHearing.js").write_text(module('fetch("http://x"); return {};'), encoding="utf-8")
        self.assertTrue(any("uses fetch" in e for e in self.run_check().errors))

    def test_an_undeclared_custom_name_is_not_in_the_library(self):
        doc = json.loads(json.dumps(self.doc))
        del doc["custom"]
        self.assertTrue(any('world "senateHearing" is not in the library' in e for e in self.run_check(doc).errors))

    def test_a_real_person_needs_a_likeness_and_the_look_options_are_checked(self):
        doc = json.loads(json.dumps(self.doc))
        doc["cast"]["boss"]["likeness"] = ["a jacket"]
        self.assertTrue(any("Jensen Huang" in e and "likeness" in e for e in self.run_check(doc).errors))
        doc["cast"]["boss"].update(likeness=["black leather jacket", "grey hair"], hair="mohawk")
        self.assertTrue(any('hair "mohawk" is not in the library' in e for e in self.run_check(doc).errors))

    def test_one_set_on_most_shots_is_a_warning(self):
        doc = json.loads(json.dumps(self.doc))
        doc["worlds"]["work"] = "office"
        shot = {"move": "DRIFT", "from": [0, 1.5, 2], "look": [0, 1, -2]}
        words = ["Nvidia's", "boss", "was", "grilled", "by", "Congress", "for"]
        doc["shots"] = [{"name": f"s{n}", "cut": None if n == 0 else {"line": "l1", "word": w}, "world": "work" if n else "senate", **shot}
                        for n, w in enumerate(words)]
        self.assertTrue(any("the office set is on 6 of 7 shots" in w for w in self.run_check(doc).warnings))


class CriticAndLibrary(unittest.TestCase):
    def test_the_critic_hears_the_real_people_the_briefs_and_what_fell_back(self):
        doc = {"cast": {"boss": {"who": "Jensen Huang", "likeness": ["black leather jacket", "black tee"]}, "kid": {"preset": "miner"}},
               "custom": {"senateHearing": {"kind": "world", "brief": "a hearing room with a dais"}}}
        said = reel_job._facts(doc, [{"name": "senateHearing", "kind": "world", "error": "boom"}])
        self.assertIn("- boss is Jensen Huang: black leather jacket, black tee", said)
        self.assertIn("- senateHearing (world): a hearing room with a dais", said)
        self.assertIn('custom world "senateHearing": boom (its fallback was drawn)', said)
        self.assertIn("No real people", reel_job._facts({}, []))

    def test_finished_modules_are_saved_and_offered_with_the_recent_sets(self):
        with tempfile.TemporaryDirectory() as h, tempfile.TemporaryDirectory() as r:
            home, reel = Path(h), Path(r)
            (reel / "custom").mkdir()
            (reel / "custom/senateHearing.js").write_text(GOOD, encoding="utf-8")
            (reel / "custom/broken.js").write_text(module("throw 1;"), encoding="utf-8")
            doc = {"custom": {"senateHearing": {"kind": "world", "fallback": "room", "brief": "a hearing room"},
                              "broken": {"kind": "prop", "brief": "a thing that fell back"}},
                   "worlds": {"senate": "senateHearing", "work": "office"}}
            kept = custom.save(home, "ink-head", reel, doc, [{"name": "broken"}])
            self.assertEqual(kept, ["senateHearing"])
            self.assertEqual(set(custom.saved(home, "ink-head")), {"senateHearing"})
            files = reel_job._style_files("ink-head", "j1", home)
            self.assertEqual(files["studio/j1/saved/senateHearing.js"], GOOD)
            self.assertIn("studio/j1/example/custom/senateHearing.js", files)
            for _ in range(2):
                reel_job._remember(home, "ink-head", doc)
            self.assertIn("office (in 2 of the last 2 videos)", reel_job.recent_sets(home, "ink-head"))
            self.assertIn("senateHearing (world, fallback room): a hearing room → studio/j1/saved/senateHearing.js",
                          reel_job.saved_text(home, "ink-head", "j1"))


NEWS = {"hearing": ("chair", "witness", "senL"), "port": ("gate", "booth", "stacks"), "newsroom": ("anchor", "desk", "wall"),
        "street": ("lamp", "van", "pavement"), "fab": ("aisle", "wafer", "tool"), "trading": ("desk0", "aisle", "board")}


class NewsSets(unittest.TestCase):
    """The places news stories keep needing are library worlds in both styles, documented with their anchors."""

    def test_both_styles_have_the_news_worlds_in_vocab_and_readme(self):
        for reel in (INK, RB):
            vocab = json.loads((reel / "vocab.json").read_text(encoding="utf-8"))
            readme = (reel / "README.md").read_text(encoding="utf-8")
            for world, anchors in NEWS.items():
                with self.subTest(style=reel.parent.name, world=world):
                    self.assertIn(world, vocab["world"])
                    row = next((l for l in readme.splitlines() if l.startswith(f"| `{world}` |")), "")
                    self.assertTrue(row, f"no catalogue row for {world}")
                    for a in anchors:
                        self.assertIn(f"`{a}`", row)


if __name__ == "__main__":
    unittest.main()
