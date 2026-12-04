# Studio job $job · reel run 2 of 4: look at the stills ($style)

Hermes rendered your shots.json at 540×960 without bloom or depth of field (the finished render has both), at the
start, middle and end of every shot. They are on $count review sheet(s): $sheets. Each row is two shots, each with
its start, middle and end side by side, and every frame is labelled "shot KK · start/middle/end" (KK = the shot's
index in shots.json). The middle frames are also in `studio/$job/stills/` (`NN-shotKK.jpg`) if one needs a closer
look. **Open all the sheets at once, in one turn** (one Read per sheet in the same message): each turn re-reads
everything before it. Under each shot, the narration was saying:
$said

$measured

Judge them against `studio/$job/critique.md` (the style's rubric)$references. What matters most here:
does each place look like the place (and the time) the line talks about, not the nearest library set; does each real
person look like themselves (the likeness traits below, visible in the picture); and is every shot blocked well from
start to end (rubric: blocking): nothing in front of a face, nobody with their back to us unless the shot means it,
nobody walking through a set piece, no empty or washed-out frame. A custom set or prop that does not match its brief,
looks unfinished, or does not belong in the style is a fix too; its code is in `studio/$job/custom/`, and the fix may
rewrite it. For each shot that fails a point of the rubric, give the point's number, say what is wrong in the picture
(and at which of start/middle/end) and the change to shots.json that fixes it (a camera position, a move, a world,
an actor's position, facing ("rot"), pose or face, a prop, a grade). Hermes keeps only fixes for shots of the plan that
name a rubric point. Things stills can't show (bloom, DOF) are not problems. A plan that is good enough to render is
"ok": ask for a fix only for things a viewer would notice.

Write `studio/$job/critique.json`:
`{"verdict": "ok" | "fix", "shots": [{"shot": KK, "point": N, "problem": "…", "fix": "…"}], "notes": "…"}`
then hand in, in ONE shell command:
    cat > studio/$job/critique.json <<'EOF' … EOF$hand_in
Run nothing else after it.
