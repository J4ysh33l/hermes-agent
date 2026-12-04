# Studio job $job · reel run 4 of 4: the last blocking problems ($style)

Hermes rendered the fixed plan again (start, middle and end of every shot) and its blocking checks still measure
these problems. They are computed from the scene (a ray from the camera to each face, each actor's facing, the
frame's edges and the caption band), so they are certain:
$problems

The review sheets of the plan as it is now: $sheets (each frame is labelled "shot KK · start/middle/end"). Open them
in one turn if you need to see a shot.

Change `studio/$job/shots.json` to fix exactly these, and nothing else: move the actor, the camera or the look, turn
the actor with "rot" (0 faces +z; add "back": true only if the shot is about their back), or pick another anchor. The
script is locked. Read it first in ONE command (`cat studio/$job/shots.json`), then write, check and hand in, in ONE
shell command:
    <write studio/$job/shots.json> && python3 tools/reel_check.py studio/$job$hand_in
If the check prints errors, fix exactly those and run the same command again, at most twice. Run nothing else.
