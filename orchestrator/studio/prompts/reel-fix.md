# Studio job $job · reel run 3 of 4: fix the shots ($style)

Your critique of the stills (studio/$job/critique.json) and Hermes' blocking checks ("measured": computed from the
scene, so they are certain) asked for these changes:
$fixes

First read what you need in ONE command (`cat studio/$job/shots.json studio/$job/catalogue.md`) and open the review
sheets of the shots you change (`studio/$job/stills/sheet-N.jpg`, all in one turn): each call re-reads everything
before it. Then make every change, including each measured one: Hermes measures the plan again after this run.

Change `studio/$job/shots.json` (and the custom modules in `studio/$job/custom/` it names) to make them, and nothing
else. A set or prop the library lacks may be built as a custom module (catalogue.md, "Custom sets and props"). The script is locked: script.json stays exactly as
it is (the voice is already recorded), so cuts keep pointing at the same lines and words. The library and its
format are in `studio/$job/catalogue.md`; the vocabulary the check accepts is `studio/$job/vocab.json`.

Write, check and hand in, in ONE shell command:
    <write studio/$job/shots.json and any custom/*.js you change> && python3 tools/reel_check.py studio/$job$hand_in
If the check prints errors, fix exactly those and run the same command again, at most twice. Run nothing else.
