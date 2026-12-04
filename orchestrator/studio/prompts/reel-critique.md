# Studio job $job · reel run 2 of 3: look at the stills ($style)

Hermes rendered your shots.json at 540×960 without bloom or depth of field (the finished render has both). The
middle frame of every shot is in `studio/$job/stills/` (`NN-shotKK.jpg`, KK = the shot's index in shots.json),
the contact sheet is `studio/$job/stills/sheet.jpg`. Under each shot, the narration was saying:
$said

$measured

Judge them against `studio/$job/critique.md` (the style's rubric)$references. Two points matter most here:
does each place look like the place the line talks about (a hearing room, a port, a fab; not the nearest library
set), and does each real person look like themselves (the likeness traits below, visible in the picture)? A custom
set or prop that does not match its brief, looks unfinished, or does not belong in the style is a fix too; its code
is in `studio/$job/custom/`, and the fix may rewrite it. Look at every still. For each shot
that fails a point of the rubric, give the point's number, say what is wrong in the picture and the change to
shots.json that fixes it (a camera position, a move, a world, an actor's pose or face, a prop, a grade). Hermes
keeps only fixes for shots of the plan that name a rubric point; a "fix" with none left renders as it is. Things
the stills can't show (motion, bloom, DOF) are not problems. A plan that is good enough to render is "ok": ask for a fix only for
things a viewer would notice.

Write `studio/$job/critique.json`:
`{"verdict": "ok" | "fix", "shots": [{"shot": KK, "point": N, "problem": "…", "fix": "…"}], "notes": "…"}`
then hand in, in ONE shell command:
    cat > studio/$job/critique.json <<'EOF' … EOF$hand_in
Run nothing else after it.
