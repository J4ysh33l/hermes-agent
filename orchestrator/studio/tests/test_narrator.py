"""Narrator profiles (narrators/<name>/), delivery marks, and how the voice plan uses them: scenes, marks and
pauses measured from the reference narrator."""

import sys
import unittest
from dataclasses import replace
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))

from orchestrator.studio import brief, direction, narrator, profile, settings, voice
from orchestrator.studio.reel import speak


class Narrators(unittest.TestCase):
    def test_every_narrator_loads_with_a_guide_for_the_writer(self):
        self.assertEqual(narrator.names(), ["ink-narrator", "me", "roblox-narrator"])
        for name in narrator.names():
            found = narrator.load(name)
            self.assertTrue(found.file.startswith("voices/"), name)
            self.assertIn("[land]", found.writer_guide(), name)
            self.assertTrue(set(found.delivery) == set(narrator.MARKS) == set(direction.MARKS), name)
        roblox = narrator.load("roblox-narrator")
        self.assertEqual((roblox.wpm, roblox.speaking_wpm, roblox.source["start"]), (168, 212, 21.5))
        self.assertTrue(roblox.source["separate"])

    def test_a_wrong_mark_or_number_is_named(self):
        with self.assertRaisesRegex(narrator.NarratorError, "unknown delivery mark 'shout'"):
            narrator.parse("x", {"delivery": {"shout": {}}})
        with self.assertRaisesRegex(narrator.NarratorError, "pauses.scene must be a number"):
            narrator.parse("x", {"pauses": {"scene": 5}})
        with self.assertRaisesRegex(narrator.NarratorError, "no narrator 'nobody'"):
            narrator.load("nobody")

    def test_pages_pick_their_narrator(self):
        for page, who in (("default", "me"), ("ink-head", "ink-narrator"), ("roblox-cinematic", "roblox-narrator")):
            look = profile.load(page, Path("/nonexistent"))
            self.assertEqual(look.section("voice")["narrator"], who)
        look = profile.load("roblox-cinematic", Path("/nonexistent"))
        self.assertEqual(brief.wpm(look), 168)
        self.assertIn("[twist]", brief.delivery_guide(look))


class Marks(unittest.TestCase):
    def test_a_mark_starts_its_sentence_and_is_never_shown(self):
        d = direction.parse("[punch] He was [beat] pushed.")
        self.assertEqual((d.mark, d.text, d.parts[0].pause), ("punch", "He was pushed.", 0.4))
        self.assertEqual(direction.strip("[twist] But one day, boom."), "But one day, boom.")
        self.assertEqual(direction.problems("A. [land] B."), [])
        self.assertEqual(direction.problems("He [punch] was."), ["[punch] goes at the very start of its sentence"])
        self.assertIn("is not a direction", direction.problems("[shout] Hey.")[0])


class Plan(unittest.TestCase):
    def test_scenes_marks_and_the_narrators_pauses(self):
        st = settings.Settings(narrator="roblox-narrator")
        text = "In this town, the rich live high. You see, I live low.\n[twist] But one day, boom.\nAnd me? [land] This is my house."
        lines, _ = voice.plan(None, "", st, text)
        self.assertEqual([ln.scene for ln in lines], [0, 0, 1, 2, 2])
        self.assertEqual([ln.alone for ln in lines], [False, False, True, False, True])
        self.assertEqual([ln.speed for ln in lines], [1.0, 1.0, 0.96, 1.0, 0.92])
        gaps = [ln.gap for ln in lines]
        self.assertTrue(0.36 <= gaps[0] <= 0.54)  # a sentence: ~0.45 s ± 20 %
        self.assertGreaterEqual(gaps[1], 0.7)  # the twist's breath before it (at least 0.7 s)
        self.assertGreaterEqual(gaps[3], 0.6)  # before the last line
        self.assertEqual(len(set(gaps)), len(gaps))  # no two gaps alike
        again, _ = voice.plan(None, "", st, text)
        self.assertEqual([ln.gap for ln in again], gaps)  # but the same every time for the same script

    def test_without_a_narrator_the_old_pause_rule_holds(self):
        lines, _ = voice.plan(None, "", settings.Settings(), "One. Two.\n[punch] Three.")
        self.assertEqual({ln.gap for ln in lines}, {-1.0})
        self.assertEqual([ln.speed for ln in lines], [1.0, 1.0, 1.0])

    def test_reel_lines_become_scenes_with_their_marks(self):
        lines = [{"id": "l1", "text": "In this town, money is height.", "scene": 1},
                 {"id": "l2", "text": "The poor live down here.", "scene": 1},
                 {"id": "l3", "text": "But one day, a mansion fell.", "scene": 2, "delivery": "twist"},
                 {"id": "l4", "text": "He was pushed.", "scene": 2, "delivery": "punch"}]
        self.assertEqual(speak.voice_text(lines), "In this town, money is height. The poor live down here.\n"
                                                  "[twist] But one day, a mansion fell. [punch] He was pushed.")
        self.assertEqual(speak.voice_text([{"id": "a", "text": "One."}, {"id": "b", "text": "Two."}]), "One. Two.")


if __name__ == "__main__":
    unittest.main()
