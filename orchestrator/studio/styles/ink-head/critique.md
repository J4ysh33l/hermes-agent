# ink-head: the stills rubric (run 2)

Judge each still (the middle frame of a shot, 540×960, no bloom or DOF) against what the narration says under it
and against the reference frames (`v2_full_2.jpg` Look A, `v2_hook.jpg`, `v3_full_13.jpg` Look B).
From the style bible (ink-head.prompt.md §2-§4, §7 "Lessons", §8). One line each, so a verdict can name the point it fails.

## The picture
1. **The sentence is the picture.** With the sound off, the action in the line is clear: who does what to what.
2. **Composition for 9:16.** The subject's head sits in the upper-middle third; nothing important in the caption band
   (62–75 % of the height); figures not cut at the joints by the frame edge.
3. **One look per video.** Look A (painterly PBR set, toon characters) or Look B (everything toon + outlined, flat
   colours, no bloom); never mixed in one video.
4. **Escalation.** Each shot is bigger, closer or stranger than the one before it on the way to the catastrophe;
   the mechanism shot (last ~10 s) shows the thing that explains it plainly.

## The figures (§2)
5. **Ink-head kit.** Sphere head (~40 % of height) that stays near-white in any light, with a drawn face that fits
   the line (dots, dashes, one-line mouth; grin = teeth on black, shock = black O).
6. **Bean body with a painted costume.** Vest with buttons and bandana, overalls with straps and bib pocket, suit
   with lapels, office shirt with tie and badge. A plain coloured capsule fails.
7. **Limbs.** Thin black lines that bend at elbows and knees, small round black hands, small rounded shoes; arms read
   outside the body silhouette (hanging slightly away or gesturing).
8. **Outlines everywhere on characters.** A thick, unbroken ink line on every character mesh; Look B sets too.

## Build checks (the kit's "Lessons from the demo build")
9. **Outlines don't vanish or chip.** No character part missing its outline (one program per thickness); no torn or
   gapped hull at hat brims, boxes or other hard edges.
10. **No blown-out faces.** No white-hot head or lamp from bloom; no practical light within ~2 m of a face.
11. **Readable in dark sets.** A camera-side fill keeps characters readable; heads stay white, not grey.
12. **Close-up framing.** Close-ups read like fov 40–48 from about 3.5 m; a head that fills the frame like a wall fails.
13. **Rig.** Hands never sink into the torso or show as black blobs on it; elbows and knees bend as a continuous line;
    anything held (tool, cage) stays clear of the body; a prop not in a hand rests on something, never floats.
14. **No faceted low-poly.** Rock, pebbles and props are smooth with the detail painted into textures; flat-shaded
    facets or per-vertex noise read as broken geometry.
15. **Painted surfaces (Look A).** Costumes, props and every set surface carry painted texture (strata, pebbles,
    wood grain); nothing is a flat untextured colour.
16. **Small animals.** Slim and upright with a thin outline; a round body with a big head (rubber duck) fails.

## Places and people (every story)
17. **The place is the place.** The set is the place the line talks about, recognisable with the sound off: a hearing
    room has the dais, nameplates and mics; a port has cranes and containers. The nearest library set standing in
    for it (an office for a hearing, a traffic jam for an export ban) fails: build it as a custom set.
    It fits the time too: a story set in 1847 shows no modern signs, neon, cars or office furniture.
18. **Real people look like themselves.** Each cast member with a "who" shows their likeness traits (the jacket, the
    suit and tie, the hair colour and shape, the glasses), so a viewer knows who it is before the caption says it.
19. **Custom sets and props belong.** A custom module matches its brief, looks finished (no gaps, floating parts or
    untextured blocks) and is built in this style (the same materials, outlines, palette and scale as the cast).

20. **Blocking.** Nothing stands between the camera and a face (a pole, post, wall, sign or prop in front of it,
    or a foreground object crossing it); nobody shows their back to the camera unless the shot is about that; heads
    don't overlap; nobody is sunk into the floor or walking through a set piece; no frame is empty or washed out
    (fog, snow or a blank wall filling it). Check the start and the end of each shot, not only the middle.

## Nothing broken
21. No figure intersecting the set or floating, no camera inside geometry, no hull showing through a face, nothing
    too dark to read at phone brightness.

Not judged on stills: camera motion, cut timing, crossfades and whip-pans (2D composites), bloom, depth of field, captions.
