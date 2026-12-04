# Studio job $job · reel run 1 of 4: the script and the shots ($style)

You write a $seconds-second vertical story reel in the **$style** style: the narration (script.json) and the shot
plan (shots.json) that a three.js engine renders as it is. Nothing is drawn by hand afterwards: every picture comes
from your shots.json, so a shot the engine cannot build does not exist. Read these first, in this order, all in ONE
command (`cat studio/$job/style.md studio/$job/catalogue.md studio/$job/example/script.json studio/$job/example/shots.json`;
each call re-reads everything before it, so one read instead of four saves tokens and loses nothing):

1. `studio/$job/style.md`: the style bible (how these reels look, sound and are cut). Follow it.
2. `studio/$job/catalogue.md`: the engine's shots.json format and everything in its library (worlds, cast,
   giants, vehicles, props, camera moves, grades, sounds) with their options and anchors.
3. `studio/$job/example/script.json` and `example/shots.json`: a finished reel in this style that renders well.
   Use it for the shape and the density of a good plan, not for its story.
4. The notes below: the story is theirs.

## The script (studio/$job/script.json)
`{"title": "…", "lines": [{"id": "l1", "text": "…", "scene": 1}, {"id": "l2", "text": "…", "scene": 1, "delivery": "twist"}, …]}`:
one sentence per line, ids l1, l2, … About $words spoken words ($low–$high) for $seconds s. Language: $language.
- `"scene"`: the story beat the line belongs to (1, 2, 3 … in order; 2–5 lines each, one beat of the bible's
  formula). The voice speaks a whole scene in one take, so it keeps one intonation; the narrator pauses longer
  between scenes.
- `"delivery"` (optional): how the narrator reads this line: `punch`, `twist`, `land`, `aside`, `list` or `quote`.
  Leave it out for a plain read. The narrator's guide below says when to use each; captions never show it.

### This narrator
$delivery
**Write it by the style bible's script formula** (style.md: its hook, its beats in order, its narrator, its humour,
its last line). Each style has its own voice: never write a neutral script and dress it in the style. For this
style: tone: $tone. Humour: $humour. Hook families, in order of preference: $hooks (the bible's own hook rule comes
first). Where this prompt and the bible differ, the bible wins. Shorter than the bible's usual length: keep its
beats in order and shorten each one; don't drop the hook, the turn or the last line. No intro, no sign-off, no call
to action. Facts only from the notes. Write for a text-to-speech voice: numbers as words when they are
spoken ("three hundred"), no abbreviations, no emoji, no brackets.

## The shots (studio/$job/shots.json)
- A new shot every 1.5–3 s, each one a dramatised picture of the exact words being said under it.
- Every cut points at a script word: `"cut": {"line": "l4", "word": "giant"}` (the word as written in that line,
  or its index from 0; default its first word), optional `"offset"` seconds. The first shot's cut is `null`.
  Cuts in script order; no shot under 0.5 s; vary the camera (no move, world or grade 3 times in a row; no move
  on more than half the shots).
- Only names from the library: the vocabulary below is generated from the engine's code, and anything else fails
  the check. Define every world, cast member, giant and vehicle at the top level before a shot uses it.
- Sounds: top-level `"sfx"` with refs into the script, as in the example (beds take `"until"`, one-shots don't),
  by the style bible's sound section: its density, which hit goes on which kind of moment, and a bed or none.
- Captions are drawn by the engine from the voice; `"emphasis"` lists the few words shown in red.
- Keep `"dof"` off unless a close-up needs it (it doubles that shot's render time).
- Angles (the style bible's rules): every wide shot shows the horizon; aerials are 3/4 views, never straight
  top-down (mark a deliberate look down into a pit `"topDown": true`); a giant is shot from low, looking up.

## Places: every place the script talks about looks like that place
Picture each line first, then find the set for it. A Senate hearing is a hearing room with a raised dais, nameplates
and microphones, not the office; an export ban is a port, a border or a customs gate, not a traffic jam; a chip fab
is a clean room. The catalogue has news places (a hearing room, a port with a customs gate, a newsroom, a night
street, a chip fab, a trading floor) next to each style's own; use a library set only when it really is the place.
When the library has no such set or prop, build it (next section). Don't let one set stand in for most of the video, and don't reach again for the sets the last
videos in this style used: $recent.

## Custom sets and props: build what the library lacks
Declare it in shots.json and write its module; then use its name like a library type (a world: `"worlds":
{"senate": "senateHearing"}`; a prop: `{"type": "nameplate", ...}`):
    "custom": {"senateHearing": {"kind": "world", "file": "custom/senateHearing.js", "fallback": "office",
               "brief": "US Senate hearing room: raised curved wooden dais, nameplates, mics, flags, one witness table"}}
- The module is `export default function build(kit, o) { … }` in studio/$job/custom/<name>.js. catalogue.md,
  "Custom sets and props", says what `kit` holds (THREE, the style's materials and outlines, the set helpers, the
  library's props, `kit.rand(seed)`, `kit.canvas(w, h, draw)` for painted textures and signs) and what build
  returns (a world: `{group, anchors}`; a prop: an Object3D). Build it in the style: the same materials, outlines,
  palette and scale as the library, so it belongs next to the cast.
- No imports, no document/window, no Math.random or Date: the check refuses them. `"fallback"` (a library world;
  for a prop, optional) is drawn if the module fails, so the video is never lost.
- Give a world the anchors your shots use (where people stand or sit, with a facing; where the camera looks).
- The brief says what a viewer must recognise; the critic checks the stills against it.
- Custom sets from earlier videos that worked (copy the file into custom/ and declare it to reuse one):
$saved

## Real people: they look like themselves
Anyone the notes name who is real (a CEO, a president, a senator) is a cast member with `"who"` (their name) and
`"likeness"`: the two to four signature traits viewers know them by, e.g. Jensen Huang: `["black leather jacket",
"black tee", "grey swept-back hair"]`; a president known for a dark suit, a long red tie and swept golden hair:
`["navy suit", "long red tie", "swept golden hair"]`. Make every trait with the cast options (outfit or costume,
colours, hair and hair colour, glasses, tie) and, where the library has none, a custom prop. The check refuses a
"who" without a likeness, and the critic fails a real person who does not look like the traits.

## The vocabulary (from the engine's lib/)
$vocab

## The notes
<notes>
$notes
</notes>

## Checking and handing in, in ONE command
Write both files with quoted heredocs (cat > file <<'EOF'), check and hand in, all in ONE shell command:
    <write studio/$job/script.json, studio/$job/shots.json and any studio/$job/custom/*.js> && python3 tools/reel_check.py studio/$job$hand_in
The check prints `error:` lines (fix them) and `warning:` lines (fix them unless the style bible says otherwise).
If it prints errors, fix exactly those and run the same command again, at most twice. Run nothing else: no
reading files back, no listing folders, no git status, no summary.
