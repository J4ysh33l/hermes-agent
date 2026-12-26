"""Voice notes through Gemini: one call, the next model on failure, plain errors. No network."""

import base64
import contextlib
import io
import os
import sys
import tempfile
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from orchestrator import usage, voicenote  # noqa: E402
from orchestrator.brief.tests.fakes import FakeHttp, http_error  # noqa: E402

GEMINI = "https://generativelanguage.googleapis.com/v1beta/models/"
FIRST, SECOND = (GEMINI + m for m in voicenote.MODELS)


def answer(text):
    return {"candidates": [{"content": {"parts": [{"text": text}]}}],
            "usageMetadata": {"promptTokenCount": 300, "candidatesTokenCount": 12}}


class VoiceNote(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.home = Path(tmp.name)
        (self.home / ".env").write_text("GOOGLE_API_KEY=k-1\n", encoding="utf-8")
        self.note = self.home / "note.ogg"
        self.note.write_bytes(b"OggS-audio")
        self.out = self.home / "out.txt"
        env = mock.patch.dict(os.environ, {"HERMES_HOME": str(self.home)}, clear=True)
        env.start()
        self.addCleanup(env.stop)

    def run_it(self, http, note=None):
        err = io.StringIO()
        with contextlib.redirect_stderr(err):
            code = voicenote.main([str(note or self.note), str(self.out)], http)
        return code, err.getvalue()

    def test_one_call_carries_the_audio_and_writes_the_words(self):
        http = FakeHttp().on("POST", FIRST, answer("kal ka plan kya hai?\n"))
        self.assertEqual(self.run_it(http), (0, ""))
        self.assertEqual(self.out.read_text(encoding="utf-8"), "kal ka plan kya hai?\n")
        self.assertEqual(len(http.calls), 1)
        self.assertEqual(http.calls[0].headers["x-goog-api-key"], "k-1")
        sent = http.calls[0].json_body["contents"][0]["parts"][0]["inline_data"]
        self.assertEqual((sent["mime_type"], base64.b64decode(sent["data"])), ("audio/ogg", b"OggS-audio"))
        logged = usage.read_calls(datetime.now().astimezone() - timedelta(minutes=5))
        self.assertEqual([(c.workflow, c.step, c.input) for c in logged], [("voicenote", "transcribe", 300)])

    def test_next_model_when_the_first_is_out_of_quota(self):
        http = FakeHttp().on("POST", FIRST, http_error(429, "quota")).on("POST", SECOND, answer("hello"))
        self.assertEqual(self.run_it(http)[0], 0)
        self.assertEqual(self.out.read_text(encoding="utf-8"), "hello\n")

    def test_every_model_failing_is_an_error_that_never_shows_the_key(self):
        http = FakeHttp().on("POST", FIRST, http_error(429, "quota")).on("POST", SECOND, http_error(503, "busy"))
        code, err = self.run_it(http)
        self.assertEqual(code, 1)
        self.assertIn("429", err)
        self.assertIn("503", err)
        self.assertNotIn("k-1", err)
        self.assertFalse(self.out.exists())

    def test_silence_is_said_not_passed_on_as_words(self):
        code, err = self.run_it(FakeHttp().on("POST", FIRST, answer("[no speech]")))
        self.assertEqual((code, err.strip()), (1, "no speech heard in the voice note"))
        self.assertFalse(self.out.exists())

    def test_no_call_without_a_key_or_for_a_file_it_cannot_send(self):
        http = FakeHttp()
        odd = self.home / "note.xyz"
        odd.write_bytes(b"x")
        self.assertIn("cannot read .xyz", self.run_it(http, odd)[1])
        with mock.patch.object(voicenote, "MAX_BYTES", 3):
            self.assertIn("over", self.run_it(http)[1])
        (self.home / ".env").write_text("", encoding="utf-8")
        self.assertIn("GEMINI_API_KEY", self.run_it(http)[1])
        self.assertEqual(http.calls, [])


if __name__ == "__main__":
    unittest.main()
