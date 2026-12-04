# Studio job $job · reel run 3 of 3: fix the shots ($style)

Your critique of the stills (studio/$job/critique.json) asked for these changes:
$fixes

Change `studio/$job/shots.json` (and the custom modules in `studio/$job/custom/` it names) to make them, and nothing
else. A set or prop the library lacks may be built as a custom module (catalogue.md, "Custom sets and props"). The script is locked: script.json stays exactly as
it is (the voice is already recorded), so cuts keep pointing at the same lines and words. The library and its
format are in `studio/$job/catalogue.md`; the vocabulary the check accepts is `studio/$job/vocab.json`.

Write, check and hand in, in ONE shell command:
    <write studio/$job/shots.json and any custom/*.js you change> && python3 tools/reel_check.py studio/$job$hand_in
If the check prints errors, fix exactly those and run the same command again, at most twice. Run nothing else.
