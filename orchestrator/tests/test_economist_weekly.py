"""The Economist script: new articles once, by section, from economist.com links only."""

import contextlib
import io
import sys
import tempfile
import time
import unittest
from email.utils import formatdate
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import economist_weekly as script  # noqa: E402


def feed(*articles: tuple[str, float]) -> bytes:
    items = "".join(f"<item><title>{link}</title><link>https://www.economist.com/{link}</link><description>About {link}"
                    f"</description><pubDate>{formatdate(time.time() - days * 86400)}</pubDate></item>"
                    for link, days in articles)
    return f"<rss><channel>{items}</channel></rss>".encode()


class Weekly(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        patch = mock.patch.object(script, "STATE", Path(folder.name) / "e" / "seen.json")
        patch.start()
        self.addCleanup(patch.stop)

    def run_script(self, fetch, *args: str) -> tuple[int, str]:
        out = io.StringIO()
        with mock.patch.object(script, "fetch", fetch), contextlib.redirect_stdout(out):
            return script.main(list(args)), out.getvalue()

    def test_shows_the_week_once_and_an_article_in_two_sections_once(self):
        def fetch(slug):
            return feed(("a", 1), ("old", 9)) if slug in ("business", "asia") else feed()
        code, text = self.run_script(fetch)
        self.assertEqual((code, text.count("(https://www.economist.com/a)")), (0, 1))
        self.assertIn("**Business**\n• [a](https://www.economist.com/a): About a", text)
        self.assertNotIn("old", text)
        self.assertEqual(self.run_script(fetch), (0, ""), "nothing new: silent")
        self.assertIn("/a)", self.run_script(fetch, "--all")[1])

    def test_a_failed_section_is_named_and_all_failing_is_an_error(self):
        def some(slug):
            if slug == "asia":
                raise OSError("down")
            return feed(("a", 1))
        self.assertIn("Could not read: Asia", self.run_script(some)[1])
        self.assertEqual(self.run_script(mock.Mock(side_effect=OSError("down")))[0], 1)


if __name__ == "__main__":
    unittest.main()
