"""Path 2: the three.js reel styles (``styles/<style>/reel``), run from Python instead of by hand.

    python -m orchestrator.studio reel demo <style> [--full]      voice → word times → render → mix, one command
    python -m orchestrator.studio reel voice|words|preview|render|stills|mix|segments <style> …

Each style's reel folder is its own project: ``script.txt`` (the narration), ``shots.json`` (style A) or cut
points in ``scene.js`` (style B), ``audio/vo.wav`` + ``audio/words.json`` (made here), and a mixer
(``mix.sh`` / ``mix.mjs``). The renderer is shared: ``styles/tools/render.mjs`` and ``stills.mjs``, with
``three``, ``playwright`` and the caption fonts pinned in ``styles/package.json``.
"""
