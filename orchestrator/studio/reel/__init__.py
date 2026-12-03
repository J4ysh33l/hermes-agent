"""Path 2: the three.js reel styles (``styles/<style>/reel``), run from Python instead of by hand.

    python -m orchestrator.studio reel demo <style> [--full]      voice → word times → render → mix, one command
    python -m orchestrator.studio reel voice|words|preview|render|stills|mix|segments <style> …

Each style's reel folder is its own project: ``script.json`` (the narration, as lines with ids), ``shots.json``
(cuts, marks and sounds, all pointing at ``{line, word}``), and ``audio/vo.wav`` + ``audio/words.json`` (made
here: word times by forced alignment). The renderer and the mixer are shared: ``styles/tools/render.mjs``,
``stills.mjs``, ``mix.mjs`` and ``timing.js``, with ``three``, ``playwright`` and the caption fonts pinned in
``styles/package.json``.
"""
