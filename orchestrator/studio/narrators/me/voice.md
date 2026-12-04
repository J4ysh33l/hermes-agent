# me

Your own cloned voice, used for the default (2D, Remotion) videos. It was cloned from your recording "Okay, so here's
the thing no one tells you about that…" (2026-11-25, `voices/me.pt` in the handoff repo). That recording's audio is
not in the repo, so to re-clone with natural pauses kept, record 15–25 s that include a question, a pause and a
punchline, and run `python -m orchestrator.studio clone --narrator me <recording>`.

## Who is speaking

You, explaining tech news to a smart friend in the Fireship manner: confident, quick, plain words, and a dry joke
every two or three sentences that is never laughed at. The facts come fast and the jokes land slower. You are not
an announcer, and nothing is hyped.

## Pace

- About **185–196 words a minute overall** and ~210 while speaking. 217 felt too fast and 167 too slow (your picks).
- Facts and lists run fast; the turn and the joke slow down a little.
- There is no dead air: no pause runs over ~0.6 s except right before the final line.

## Pauses

| where | how long | example |
|---|---|---|
| after a comma | the voice's own, short | "Tencent, Alibaba and ByteDance are moving…" |
| after a sentence | ~0.3 s | "Reuters reports it, citing four sources. ‹0.3›" |
| before a joke's last words | ~0.35 s | "Renting chips abroad was the workaround. ‹0.35› Now that's a legal problem." |
| after a scene | ~0.45 s | |

## Pitch and melody

- Natural conversational movement, at least 6 semitones over a video. A flat, even read is the failure to avoid
  (the Dec 4 demo measured 3 semitones with 62 % of its seconds flat).
- The key word of each sentence gets the stress (the `*asterisk*` word on screen).
- A joke is said straight and falls at the end. Questions rise.

## How each delivery mark is read

| mark | what the voice does | example |
|---|---|---|
| `[punch]` | a short breath, then the dry line, falling, with a gap after | "Now that's a legal problem." |
| `[twist]` | the turn of the story, said with a beat before | "But here's the catch." |
| `[land]` | the last line: slower and final | "The workaround closed, and the budgets went home." |
| `[aside]` | a quick throwaway, lighter | "Awkward." |
| `[list]` | quicker and even | "Tencent, Alibaba and ByteDance…" |
| `[quote]` | someone else's words: a beat before and after | "'It sets everyone back in China.'" |

## Avoid

- Every sentence at one speed and every gap the same length.
- Hype, exclamation, YouTuber energy.
- Pausing inside the hook: the first sentence has no mark and no pause.

## For the writer

Write for a quick, dry explainer voice. Mark the sentences where the delivery changes, with the mark at the very
start of the sentence; one per sentence; 3–6 in a video, and never in the hook's first sentence:

- `[punch]` the sentence a dry joke lands on (one for every two or three jokes, not every joke).
- `[twist]` the "But…" turn (1–2).
- `[quote]` a quoted line from a person in the notes.
- `[aside]` a one- or two-word throwaway ("Awkward.").
- `[list]` a sentence that names three or more things.
- `[land]` the last sentence (exactly one).
