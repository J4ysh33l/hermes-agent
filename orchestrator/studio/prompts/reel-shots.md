# Studio job $job · reel run 1 of 3: the script and the shots ($style)

You write a $seconds-second vertical story reel in the **$style** style: the narration (script.json) and the shot
plan (shots.json) that a three.js engine renders as it is. Nothing is drawn by hand afterwards: every picture comes
from your shots.json, so a shot the engine cannot build does not exist. Read these first, in this order:

1. `studio/$job/style.md`: the style bible (how these reels look, sound and are cut). Follow it.
2. `studio/$job/catalogue.md`: the engine's shots.json format and everything in its library (worlds, cast,
   giants, vehicles, props, camera moves, grades, sounds) with their options and anchors.
3. `studio/$job/example/script.json` and `example/shots.json`: a finished reel in this style that renders well.
   Use it for the shape and the density of a good plan, not for its story.
4. The notes below: the story is theirs.

## The script (studio/$job/script.json)
`{"title": "…", "lines": [{"id": "l1", "text": "…"}, …]}`: one sentence per line, ids l1, l2, … About $words
spoken words ($low–$high) for $seconds s. Tone: $tone. Humour: $humour. Language: $language.
The first line is the hook: the claim or the strange thing, no intro. The last line lands and stops: no sign-off,
no call to action. Facts only from the notes. Write for a text-to-speech voice: numbers as words when they are
spoken ("three hundred"), no abbreviations, no emoji, no brackets.

## The shots (studio/$job/shots.json)
- A new shot every 1.5–3 s, each one a dramatised picture of the exact words being said under it.
- Every cut points at a script word: `"cut": {"line": "l4", "word": "giant"}` (the word as written in that line,
  or its index from 0; default its first word), optional `"offset"` seconds. The first shot's cut is `null`.
  Cuts in script order; no shot under 0.5 s; vary the camera (no move, world or grade 3 times in a row; no move
  on more than half the shots).
- Only names from the library: the vocabulary below is generated from the engine's code, and anything else fails
  the check. Define every world, cast member, giant and vehicle at the top level before a shot uses it.
- Sounds: top-level `"sfx"` with refs into the script, as in the example (beds take `"until"`, one-shots don't).
- Captions are drawn by the engine from the voice; `"emphasis"` lists the few words shown in red.
- Keep `"dof"` off unless a close-up needs it (it doubles that shot's render time).
- Angles (the style bible's rules): every wide shot shows the horizon; aerials are 3/4 views, never straight
  top-down (mark a deliberate look down into a pit `"topDown": true`); a giant is shot from low, looking up.

## The vocabulary (from the engine's lib/)
$vocab

## The notes
<notes>
$notes
</notes>

## Checking and handing in, in ONE command
Write both files with quoted heredocs (cat > file <<'EOF'), check and hand in, all in ONE shell command:
    <write studio/$job/script.json and studio/$job/shots.json> && python3 tools/reel_check.py studio/$job$hand_in
The check prints `error:` lines (fix them) and `warning:` lines (fix them unless the style bible says otherwise).
If it prints errors, fix exactly those and run the same command again, at most twice. Run nothing else: no
reading files back, no listing folders, no git status, no summary.
