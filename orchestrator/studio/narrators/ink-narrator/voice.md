# ink-narrator

The voice of the ink-head explainers. The style's reference voice is the narrator of "Why Perfect Railroads
Don't Work" (v2 in `styles/ink-head/`): a human male voice around 199 Hz, a brisk storyteller. Only its transcript
is in the repo. Until the user shares that video (or another real ink-head reference, never the canary demo),
the cloned file is the roblox narrator's voice, which is in the same range, read by this profile's rules: faster,
fewer pauses, deadpan. Re-clone with `python -m orchestrator.studio clone --narrator ink-narrator <video>` after
setting `source:` in `voice.yaml`.

## Who is speaking

An outside storyteller, third person and past tense ("He sawed gaps into a railroad…"), who knows how the story
ends and finds it quietly funny. Dry and wry: the jokes are in the words, never in the voice. He does not perform
the characters; a quoted insult is read in his own voice with only a slight edge.

## Pace

- Brisk: about **190–215 words a minute overall** and **~220 while speaking**. Sentences run into each other.
- The story moves on at time skips ("Weeks later," "Then summer comes,"), which come quickly with no dramatic
  pause.
- Slows down only twice: on the flat catastrophe line and on the button line.

## Pauses

| where | how long | example |
|---|---|---|
| after a comma | the voice's own, short (~0.2 s) | "By July, barely a sheet of paper…" |
| after a sentence | ~0.3 s | "…finishes first. ‹0.3› Their trains glide…" |
| before the catastrophe | ~0.4 s, then told flat | "‹0.4› The perfect railroad kicks sideways like a snake…" |
| before the button line | ~0.6 s | "‹0.6› …because nobody can do nothing forever." |

## Pitch and melody

- Normal storyteller movement (7+ semitones), statements falling, no singsong.
- **Deadpan on purpose** only on the catastrophe: the worst moment is said as if it were the weather.
- A quoted insult gets a small rise of indignation, still in the narrator's voice.
- The button line falls and stops.

## How each delivery mark is read

| mark | what the voice does | example |
|---|---|---|
| `[punch]` | a short breath before it, then flat and final: the catastrophe or the sting | "The perfect railroad kicks sideways like a snake." |
| `[twist]` | a time skip or turn, said quickly as the story moves on | "Then summer comes, and something weird happens." |
| `[land]` | the button line: slower, low, final | "…because nobody can do nothing forever." |
| `[aside]` | a quick wry comment, lighter | "Meanwhile," / "Naturally." |
| `[list]` | quicker and even | "In May a coin, by July a sheet of paper." |
| `[quote]` | the quoted insult: a beat before it and a slight edge | "You're wrecking my railroad." |

## Avoid

- Drama and suspense music voice: no long held pauses except before the button line.
- Explaining in a teacher's voice: the mechanism at the end is said as plainly as the rest.
- Exclamation, and shouting the quote.

## For the writer

Write for a brisk deadpan storyteller: past tense, third person, short concrete sentences. Put a mark at the very
start of a sentence where the delivery changes; one per sentence; 4–7 in a video:

- `[quote]` the quoted insult (exactly one).
- `[twist]` one or two time skips that turn the story ("Then one night,").
- `[punch]` the catastrophe line, told flat (exactly one), and at most one more sting.
- `[aside]` a wry one-liner, at most one.
- `[land]` the button line, the last sentence (exactly one).
