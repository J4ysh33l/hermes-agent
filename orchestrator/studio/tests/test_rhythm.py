"""The music's rhythm (rhythm.py, rhythm_worker.py) and where it changes a video (sound.mix, video.py).

The promises tested: the bed starts at the track's fullest part, on a beat, and only when the track is long
enough to have one; cuts move back onto a beat (never later, never closer than MIN_SCENE to the cut
before), and a moved scene's sentence times move with it; the music ends on a beat near the end; a track is
analysed once (cached), and no librosa means the video goes out as before, with a note; the mix really
plays the track from that point; a scene whose words can't be read in time gets a note. With librosa in
the studio environment, a click track at 120 BPM is heard at 120.

Run: python3 orchestrator/studio/tests/test_rhythm.py   (or orchestrator/run_checks.sh)
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))

from hermes_platform.resolver import locate_command
from orchestrator.studio import rhythm, sound, video

HAS_FFMPEG = locate_command("ffmpeg").found
STUDIO_PY = Path(os.environ.get("HERMES_HOME", str(Path.home() / ".hermes"))) / "venvs/studio/bin/python"


def has_librosa() -> bool:
    if not STUDIO_PY.is_file():
        return False
    return subprocess.run([str(STUDIO_PY), "-c", "import librosa"], capture_output=True, check=False).returncode == 0


def grid(seconds: float, tempo: float = 120.0, loud: tuple[float, float] = (0.0, 0.0)) -> rhythm.Grid:
    """Beats every 60/tempo s; energy 0.3, and 0.9 between ``loud``."""
    step = 60 / tempo
    beats = tuple(round(n * step, 3) for n in range(int(seconds / step)))
    energy = tuple(0.9 if loud[0] <= n * 0.25 < loud[1] else 0.3 for n in range(int(seconds / 0.25)))
    return rhythm.Grid(seconds, tempo, beats, 0.25, energy)


PROPS = {"seconds": 6.0, "scenes": [
    {"start": 0.0, "end": 2.1, "beats": [0.0]},
    {"start": 2.1, "end": 4.05, "beats": [0.0, 0.9]},
    {"start": 4.05, "end": 6.0, "beats": [0.0]},
]}


class GridTest(unittest.TestCase):
    def test_the_bed_starts_on_a_beat_at_the_fullest_part(self):
        g = grid(120, loud=(60, 80))  # the drop at 1:00
        start = rhythm.best_start(g, 20)
        self.assertIn(start, g.beats)
        self.assertTrue(56 <= start <= 60, start)  # a phrase start that takes in the drop
        self.assertEqual(rhythm.best_start(grid(120), 20), 0.0)  # even all through: from the top
        self.assertEqual(rhythm.best_start(grid(22, loud=(10, 20)), 20), 0.0)  # too short to choose: it loops

    def test_beats_in_video_time_follow_the_start_and_the_loop(self):
        g = grid(4.0)  # beats at 0, .5 … 3.5
        self.assertEqual(rhythm.video_beats(g, 1.0, 3.0), [0.0, 0.5, 1.0, 1.5, 2.0, 2.5])
        self.assertIn(3.0, rhythm.video_beats(g, 0.0, 6.0))  # the loop's first beat

    def test_cuts_move_back_onto_a_beat_and_their_items_with_them(self):
        made, moved = rhythm.on_beat(PROPS, [0.0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5])
        self.assertEqual(moved, 2)
        second, third = made["scenes"][1], made["scenes"][2]
        self.assertEqual((made["scenes"][0]["end"], second["start"]), (2.0, 2.0))
        self.assertEqual(second["beats"], [0.1, 1.0])  # the same moments in the video as before
        self.assertEqual((second["end"], third["start"], third["beats"]), (4.0, 4.0, [0.05]))
        self.assertEqual(PROPS["scenes"][1]["start"], 2.1)  # the original is left alone

    def test_a_cut_never_moves_later_nor_too_far_nor_too_close(self):
        self.assertEqual(rhythm.on_beat(PROPS, [2.2, 4.2])[1], 0)  # only later beats: stays
        self.assertEqual(rhythm.on_beat(PROPS, [1.5, 3.5])[1], 0)  # over EARLY before: stays
        tight = {"scenes": [{"start": 0.0, "end": 0.9, "beats": [0]}, {"start": 0.9, "end": 2, "beats": [0]}]}
        self.assertEqual(rhythm.on_beat(tight, [0.75])[1], 0)  # would leave the first under MIN_SCENE

    def test_the_music_ends_on_a_beat_near_the_end(self):
        self.assertEqual(rhythm.last_beat([5.0, 5.5, 6.5], 6.0), 5.5)
        self.assertEqual(rhythm.last_beat([3.0], 6.0), 6.0)


class CacheTest(unittest.TestCase):
    def setUp(self):
        self.dir = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.dir)
        self.track = self.dir / "song.mp3"
        self.track.write_bytes(b"x" * 100)

    def test_no_studio_environment_means_no_rhythm_and_a_note(self):
        found, why = rhythm.grid(self.track, self.dir / "no-python")
        self.assertIsNone(found)
        self.assertIn("rhythm: off", why)

    def test_a_track_is_analysed_once(self):
        fake = self.dir / "python"
        log = self.dir / "calls"
        fake.write_text("#!/bin/sh\ncat >/dev/null\necho x >> " + str(log) + "\n"
                        'echo \'{"seconds": 30, "tempo": 100, "beats": [0.6, 1.2], "hop": 0.25, "energy": [0.5]}\'\n')
        fake.chmod(0o755)
        first, _ = rhythm.grid(self.track, fake)
        second, _ = rhythm.grid(self.track, fake)
        self.assertEqual(first, second)
        self.assertEqual(first.tempo, 100.0)
        self.assertEqual(len(log.read_text().split()), 1)
        self.track.write_bytes(b"y" * 200)  # a new file under the same name: heard again
        rhythm.grid(self.track, fake)
        self.assertEqual(len(log.read_text().split()), 2)


class ReadingTest(unittest.TestCase):
    def test_a_scene_whose_words_cant_be_read_in_time_is_noted(self):
        made = {"scenes": [
            {"type": "title", "text": "Rust is *fast*", "start": 0.0, "end": 2.0, "transition": "push"},
            {"type": "bullets", "title": "Why people switch to it now",
             "items": ["No garbage collector at all", "Zero-cost abstractions everywhere", "Fearless concurrency"],
             "start": 2.0, "end": 4.0, "beats": [0.0]},
        ]}
        notes = video.reading_notes(made)
        self.assertEqual(len(notes), 1)
        self.assertIn("scene 2 (bullets)", notes[0])
        custom = {"scenes": [{"type": "custom", "brief": "A long description of the drawing " * 10, "props": {"year": 1997},
                              "fallback": {"type": "stat", "label": "a fallback label that is never drawn here"},
                              "component": "scene02.tsx", "start": 0.0, "end": 2.0}]}
        self.assertEqual(video.reading_notes(custom), ())  # only what is drawn counts


@unittest.skipUnless(HAS_FFMPEG, "ffmpeg not installed")
class MixTest(unittest.TestCase):
    def setUp(self):
        self.home = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.home)
        self.track = self.home / "two-parts.wav"  # 440 Hz for 4 s, then 330 Hz for 4 s
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i",
                        "aevalsrc='0.5*sin(2*PI*(440*lt(t,4)+330*gte(t,4))*t)':s=48000:d=8", "-ac", "2",
                        str(self.track)], check=True)
        self.voice = self.home / "voice.wav"
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", "3",
                        str(self.voice)], check=True)

    def _level(self, path: Path, hz: int) -> float:
        done = subprocess.run(["ffmpeg", "-v", "info", "-ss", "1", "-t", "1", "-i", str(path), "-af",
                               f"bandpass=f={hz}:width_type=q:w=10,volumedetect", "-f", "null", "-"],
                              capture_output=True, text=True, check=False)
        return float(done.stderr.split("mean_volume:")[1].split("dB")[0])

    def test_the_bed_plays_from_where_the_plan_starts_it(self):
        track = sound.Track(self.track, "CC0", "test", ())
        top = sound.mix(self.home, self.voice, sound.Plan((), track, ()), 3.0, self.home / "top.wav")
        later = sound.mix(self.home, self.voice, sound.Plan((), track, (), start=4.0), 3.0, self.home / "later.wav")
        self.assertGreater(self._level(top, 440), self._level(top, 330) + 10)
        self.assertGreater(self._level(later, 330), self._level(later, 440) + 10)


@unittest.skipUnless(HAS_FFMPEG and has_librosa(), "librosa not in the studio environment")
class LibrosaTest(unittest.TestCase):
    def test_a_click_track_at_120_bpm_is_heard_at_120(self):
        with tempfile.TemporaryDirectory() as tmp:
            clicks = Path(tmp) / "clicks.wav"
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i",
                            "aevalsrc='sin(2*PI*1000*t)*lt(mod(t,0.5),0.03)':s=22050:d=20", str(clicks)], check=True)
            found, why = rhythm.grid(clicks, STUDIO_PY)
            self.assertIsNotNone(found, why)
            self.assertAlmostEqual(found.tempo, 120, delta=3)
            gaps = [b - a for a, b in zip(found.beats, found.beats[1:])]
            self.assertAlmostEqual(sum(gaps) / len(gaps), 0.5, delta=0.02)
            self.assertTrue(json.loads((Path(tmp) / ".rhythm/clicks.wav.json").read_text())["beats"])


if __name__ == "__main__":
    unittest.main()
