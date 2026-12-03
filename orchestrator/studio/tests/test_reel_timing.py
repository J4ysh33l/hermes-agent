"""Path 2 timing: script lines → word refs, the alignment pairing and its fallback, and the data-driven mixer."""

import json
import shutil
import subprocess
from pathlib import Path

import pytest

from orchestrator.studio.reel import words
from orchestrator.studio.reel.paths import STYLES, ReelError
from orchestrator.studio.reel.speak import script_lines

LINES = [{"id": "l1", "text": "He carried a cage."}, {"id": "l2", "text": "It went silent."}]


def test_tokens_carry_line_and_index():
    toks = words.tokens(LINES)
    assert [(t["w"], t["line"], t["i"]) for t in toks][3:5] == [("cage.", "l1", 3), ("It", "l2", 0)]


def test_pair_keeps_script_spelling_and_refuses_other_words():
    heard = [{"w": w, "t": round(n * 0.3, 3), "e": round(n * 0.3 + 0.2, 3)} for n, w in enumerate("he carried a cage it went silent".split())]
    got = words.pair(words.tokens(LINES), heard)
    assert got[3] == {"w": "cage.", "t": 0.9, "e": 1.1, "line": "l1", "i": 3}
    heard[5]["w"] = "was"
    assert words.pair(words.tokens(LINES), heard) is None
    assert words.pair(words.tokens(LINES), heard[:-1]) is None


def test_spread_uses_each_lines_span_else_the_recording():
    got = words.spread(LINES, [(0.0, 2.0), (2.5, 4.0)], 4.0)
    assert [w["line"] for w in got] == ["l1"] * 4 + ["l2"] * 3
    assert got[0]["t"] == 0.0 and got[4]["t"] == 2.5 and got[-1]["e"] == pytest.approx(4.0, abs=0.01)
    assert all(a["t"] <= b["t"] for a, b in zip(got, got[1:]))
    whole = words.spread(LINES, None, 10.0)
    assert whole[0]["t"] == 0.0 and whole[-1]["e"] == pytest.approx(10.0, abs=0.01)


def test_script_lines_are_checked(tmp_path):
    (tmp_path / "script.json").write_text(json.dumps({"lines": [{"id": "a", "text": "x"}, {"id": "a", "text": "y"}]}))
    with pytest.raises(ReelError):
        script_lines(tmp_path)


@pytest.mark.parametrize("style", ["ink-head", "roblox-cinematic"])
def test_every_ref_in_the_committed_reels_resolves(style):
    """Each style's shots.json points only at words its script.json has (cuts, marks and sounds)."""
    if not shutil.which("node"):
        pytest.skip("node is not installed")
    reel = STYLES / style / "reel"
    toks = words.tokens(script_lines(reel))
    fake = [{**t, "t": n * 0.4, "e": n * 0.4 + 0.3} for n, t in enumerate(toks)]
    js = f"""
      import {{ plan }} from '{(STYLES / 'tools/mix.mjs').as_posix()}';
      import {{ refTime }} from '{(STYLES / 'tools/timing.js').as_posix()}';
      const doc = {(reel / 'shots.json').read_text()}, words = {json.dumps(fake)};
      for (const s of doc.shots) if (s.cut) refTime(words, s.cut);
      for (const m of Object.values(doc.marks || {{}})) refTime(words, m);
      console.log(JSON.stringify(plan(doc, words, 60).map((e) => [e.kind, +e.start.toFixed(2), e.d])));"""
    done = subprocess.run(["node", "--input-type=module", "-e", js], capture_output=True, text=True)
    assert done.returncode == 0, done.stderr
    sounds = json.loads(done.stdout)
    assert sounds and all(start >= 0 for _, start, _ in sounds)
