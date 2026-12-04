"""Path 2 timing: script lines → word refs, the alignment pairing and its fallback, and the data-driven mixer."""

import json
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))  # run_checks runs this file directly from its folder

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


@pytest.mark.parametrize("style", ["ink-head", "roblox-cinematic"])
def test_vocab_json_is_what_lib_exports(style):
    """vocab.json (what check.py and Claude's brief allow) is regenerated from the page's lib/, not edited by hand."""
    reel = STYLES / style / "reel"
    if not shutil.which("node") or not (STYLES / "node_modules/three").is_dir():
        pytest.skip("node or the styles' node_modules is missing")
    before = (reel / "vocab.json").read_text()
    try:
        done = subprocess.run(["node", str(STYLES / "tools/vocab.mjs"), str(reel)], capture_output=True, text=True, timeout=120)
        assert done.returncode == 0, done.stderr
        assert (reel / "vocab.json").read_text() == before, f"rerun tools/vocab.mjs on {style}: lib/ changed"
    finally:
        (reel / "vocab.json").write_text(before)


def test_lips_turn_each_word_into_mouth_shapes_over_its_time():
    from orchestrator.studio.reel import lips
    assert lips.codes("Silent.") == "BdHcBB"                                     # S AY L AH N T; lowercase = vowel
    assert lips.codes("Quorbix")[:3] == "BFe"                                   # not in the dictionary: spelling rules
    assert lips.codes("miner's")[-1] == "B" and lips.codes("42")[0] == "G"
    got = lips.shapes("mob", 1.0, 1.4)                                         # M → closed, AA → wide, B → closed
    assert [m for _, m in got] == ["A", "D", "A"] and got[0][0] == 1.0
    assert got[1][0] == pytest.approx(1.1) and got[2][0] == pytest.approx(1.3)  # the vowel held twice as long
    words = lips.add([{"w": "He", "t": 0.1, "e": 0.3}, {"w": "ran.", "t": 0.32, "e": 0.6}, {"w": "Gone", "t": 1.5, "e": 1.8}])
    assert words[0]["m"][-1][1] != "X"                                          # no pause: the mouth runs on
    assert words[1]["m"][-1] == [0.6, "X"] and words[2]["m"][-1] == [1.8, "X"]  # a pause and the end: rest
    assert all(m in "ABCDEFGHX" for w in words for _, m in w["m"])


def test_node_modules_must_hold_every_pin_at_its_version(tmp_path, monkeypatch):
    from orchestrator.studio.reel import paths
    styles = tmp_path / "styles"
    (styles / "node_modules/three").mkdir(parents=True)
    (styles / "package.json").write_text(json.dumps({"dependencies": {"three": "0.170.0", "postprocessing": "6.39.6"}}))
    (styles / "node_modules/three/package.json").write_text(json.dumps({"version": "0.170.0"}))
    monkeypatch.setattr(paths, "STYLES", styles)
    assert not paths._has_pins(styles / "node_modules")  # postprocessing missing (an older setup copy)
    (styles / "node_modules/postprocessing").mkdir()
    (styles / "node_modules/postprocessing/package.json").write_text(json.dumps({"version": "6.39.5"}))
    assert not paths._has_pins(styles / "node_modules")  # wrong version
    (styles / "node_modules/postprocessing/package.json").write_text(json.dumps({"version": "6.39.6"}))
    assert paths._has_pins(styles / "node_modules")


def test_check_finds_broken_refs_order_and_repeats(tmp_path):
    from orchestrator.studio.reel import check
    (tmp_path / "script.json").write_text(json.dumps({"lines": LINES}))
    shots = [{"name": "a", "cut": None, "move": "PUSH_IN"}, {"name": "b", "cut": {"line": "l1", "word": "cage"}, "move": "PUSH_IN"},
             {"name": "c", "cut": {"line": "l2", "word": "silent"}, "move": "PUSH_IN"}]
    (tmp_path / "shots.json").write_text(json.dumps({"shots": shots}))
    rep = check.check(tmp_path)
    assert not rep.errors and any("3 times in a row" in w for w in rep.warnings)
    shots[2]["cut"] = {"line": "l2", "word": "loud"}  # reworded away
    shots.append({"name": "d", "cut": {"line": "l1"}})  # back in time
    (tmp_path / "shots.json").write_text(json.dumps({"shots": shots, "sfx": [{"kind": "boom", "at": {"line": "l9"}}]}))
    rep = check.check(tmp_path)
    assert any('no word \'loud\' in line "l2"' in e for e in rep.errors)
    assert any("not after shot" in e for e in rep.errors)
    assert any("l9" in e and "no such line" in e for e in rep.errors)


def test_reel_captions_keep_path_1s_paging_rules():
    """tools/captions.js is a copy of remotion/src/Captions.tsx's paging: same constants, weak words and costs."""
    import re
    js = (STYLES / "tools/captions.js").read_text()
    tsx = (STYLES.parent / "remotion/src/Captions.tsx").read_text()
    grab = lambda src, pat: re.search(pat, src, re.S).group(1)  # noqa: E731
    for pat in (r"const GAP = ([\d.]+)", r"const HARD = (/.+?/);", r"const SOFT = (/.+?/);"):
        assert grab(js, pat) == grab(tsx, pat), pat
    words = lambda src: set(re.findall(r'"(\w+)"', grab(src, r"const WEAK = new Set\(\[(.+?)\]\)")))  # noqa: E731
    assert words(js) == words(tsx)
    cost = lambda src: re.sub(r"\s+|\.text|\.w|: Word\[\]|: number", "", grab(src, r"return (1 \+ .+?);"))  # noqa: E731
    assert cost(js) == cost(tsx)


if __name__ == "__main__":
    sys.exit(pytest.main([__file__, "-q", "-p", "no:cacheprovider"]))
