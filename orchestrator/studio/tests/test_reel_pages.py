"""Static checks on the reel pages' JavaScript (styles/*/reel, styles/tools, reel/look, reel/lib).

The roblox style kit's code lesson: a `//` comment in the middle of a line swallows the code after it, so the
statement silently never runs (lib/sky.js had `dome.frustumCulled = false` hidden that way)."""

from __future__ import annotations

import re
from pathlib import Path

STUDIO = Path(__file__).resolve().parents[1]
# code, then a // comment that itself contains `...; name = value` or `...) name = value`: a statement eaten by it
SWALLOWED = re.compile(r"^\s*[^/\s].*?\S\s*//.*?[;)]\s*[A-Za-z_$][\w$.]*\s*\+?=\s*[^=]")


def _pages() -> list[Path]:
    roots = [*STUDIO.glob("styles/*/reel"), STUDIO / "styles/tools", STUDIO / "reel/look", STUDIO / "reel/lib"]
    return [f for r in roots for f in r.rglob("*.*js") if "node_modules" not in f.parts and f.suffix in (".js", ".mjs")]


def test_no_code_swallowed_by_a_comment():
    hits = [f"{f.relative_to(STUDIO)}:{n}: {line.strip()[:120]}" for f in _pages()
            for n, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1) if SWALLOWED.search(line)]
    assert not hits, "code after a // comment never runs:\n" + "\n".join(hits)


def test_the_check_finds_the_old_sky_bug():
    bad = "  dome.renderOrder = 10; // last among opaques (no depth write) dome.frustumCulled = false;"
    assert SWALLOWED.search(bad)
    assert not SWALLOWED.search("  dome.frustumCulled = false; // was swallowed by the comment above")
    assert not SWALLOWED.search("// Body is a lathe, rotated PI so the front is u = 0.5; v = height fraction")


if __name__ == "__main__":  # run_checks.sh runs each test file as a script
    test_no_code_swallowed_by_a_comment()
    test_the_check_finds_the_old_sky_bug()
    print("OK")
