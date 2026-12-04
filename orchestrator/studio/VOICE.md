# Voice notes

Everything the studio knows about the voice, in one place. The sources are named, and the code holds the
same values. The writer's prompt gets these rules for every script; the voice and the checks enforce the
numbers.

## Narrators: one profile per voice (2026-12-04)

How a voice must sound lives in its own folder, `narrators/<name>/`, apart from the page profiles that use it:

| narrator | page profile | voice file | cloned from |
|---|---|---|---|
| `me` | default | `voices/me.pt` | your recording (2026-11-25); its audio is not in the repo |
| `roblox-narrator` | roblox-cinematic | `voices/roblox-cinematic.pt` (your pick) | the first clone of "The Rich Live Above the Clouds (Part 1)". The re-clone (21.5–33.4 s, music separated, pauses kept) is `voices/roblox-narrator.pt`: you preferred the first one's voice with the new pace and pauses |
| `ink-narrator` | ink-head | `voices/roblox-cinematic.pt` for now | no ink-head clip yet (v2 "Perfect Railroads" is only a transcript); never the canary demo |

- `voice.md`: the voice in words (who is speaking, pace, pauses, pitch, each delivery mark, examples from the
  reference with measured pauses, what to avoid). Its "For the writer" section goes into the script prompt.
- `voice.yaml`: the same in numbers: the voice file and the clip recipe, the pace, the pauses after a sentence,
  a question and a scene, what each delivery mark does, and the flatness limits.
- A page picks one with `voice: narrator: <name>`. Re-clone: `python -m orchestrator.studio clone --narrator
  <name> <clip>` (the stretch, words and music separation come from `voice.yaml`; the clip's pauses are kept,
  up to 1 s, so the clone learns how the narrator pauses).

Why (the 2026-12-04 demos): every pause came out 0.13–0.22 s and the default voice's pitch moved 3 semitones,
with 62 % of its seconds flat. The causes: the clone's reference clip had every pause cut to 0.2 s, each line's
silence was trimmed and one fixed gap put back, 45-word chunks were cut by word count and held to a fixed pace
(±12 %), and the script had nothing but `[beat]` to steer the delivery. The roblox reference narrator moves 19
semitones, pauses ~0.31 s at a comma, ~0.48 s after a sentence and up to 0.9 s before a twist, and speaks 212
words a minute while speaking (168 with pauses); the reels were held to 170.

What the voice does now:
- **One take per scene.** A scene (a storyboard scene; a reel's `"scene"` number) is spoken in one call, so it
  keeps one intonation. A line with an `alone` mark (punch, twist, land, quote) is its own take, so it lands. A
  scene of a few words joins the one before; one over ~90 words is split at a sentence.
- **The narrator's pauses**: after a sentence, a question and a scene, each varied ±20 %, never two alike; a
  mark's "before" and "after" are the least gap around it. Commas pause inside the voice's own take.
- **The narrator's pace**: `speaking_wpm` within `slack` (±20 %), so lines may breathe.
- **Delivery marks** (`direction.py`): `[punch] [twist] [land] [aside] [list] [quote]`, at the start of a
  sentence; the narrator's `voice.yaml` says what each does.
- **Flatness check** (word-alarm's `Pitch.kt`, the same rule): pitch every 0.1 s; a second whose pitch spread is
  under 1 semitone is flat; 3 flat seconds in a row are a monotone stretch. A take over the narrator's
  `max_share` flat seconds is spoken again (new seed) and the liveliest kept; the finished voice's range, flat
  share and monotone stretches go into the QC report as warnings. `python -m orchestrator.studio flat <wav>
  [narrator]` checks any file.

## Pace

| | Value | Where it lives |
|---|---|---|
| Target | **190–220 words a minute**, no pause over 0.5 s in the final cut | PLAYBOOK § 1 rule 2: Fireship reads at a median 211 wpm, Code Report at 225 |
| Your pick | **~196 wpm**. 217 (Fireship's pace) was too fast for you; 167 was too slow | PLAYBOOK § 8 |
| Default voice | Kokoro `speed 1.15`, `pause 0.10` s between sentences | `profiles/default.yaml` → `voice:` |
| Why 1.15 | Plain sentences at 1.0 measured 196, but a real 55 s short with voice directions came out at 167. Directions and pauses cost about 15% | measured 2026-11-24 |
| Word budget | `brief.WPM = 170` at speed 1.0, scaled by the page's speed: about 196 at 1.15, so a 45 s video gets ~147 words | `brief.py` |
| Numbers | counted as the voice reads them: 1887 is three words ("eighteen eighty-seven"), 2.5 million is four. A script full of years ran 53 s instead of 45 before this | `text.said_words` |
| Silence | each line's own leading and trailing silence is trimmed, so only `pause` sets the gap; dead air over max(1.2 s, the longest scripted pause + 0.5 s) is flagged by QC | `voice.py`, `qc.py` |
| Loudness | the mix is brought to **-14 LUFS**, true peak under -1.5 dBTP; music sits ~15 dB under the voice and ducks while words are spoken | `audio.py`, `sound.py` |

A page can set its own pace in its profile (`voice: speed:` and `voice: pause:`). The writer's word budget
follows that speed automatically.

## Directions in the script

Written inside the narration, obeyed by the voice, never shown in the captions (`direction.py`):

    And the winner is [beat] India.          a 0.4 s pause at that point
    [pause 1.2] Three years later...         an exact pause (0 to 3 s), here before the sentence
    [slow] This is the part that matters.    the rest of the sentence at 0.9× the page's speed
    [fast] Faster, cheaper, smaller.         the rest at 1.1×

- Use 1–4 per video, where a human narrator would pause or lean in, never as decoration.
- Punctuation directs too: "?" lifts the voice, "..." hesitates, "—" breaks.
- **Never in a hook's first sentence:** the first seconds have no dead air (`rules.hook_problems` refuses it).
- Captions show a word only once it is said, even inside a directed sentence: each part keeps its own time.

## Writing for the ear

These are in the script writer's prompt (`prompts/script.md`, from PLAYBOOK § 1–3):

- **The first words are the topic or the claim.** No intro, no greeting, never "in this video".
- **Hook:** first sentence 6–9 words; the whole hook scene at most 2 sentences and 16 words (~5 s). There are
  3 hooks from 3 different families; hooks 2 and 3 come as clips for you to pick from.
- One idea per sentence; sentences under 24 words; spoken English (contractions, plain words).
- Wrap 1–2 key words per scene in `*asterisks*`: the caption colours them and the camera punches in. The
  voice never hears the asterisks.
- A scene says at most ~6 s (20 words) unless it has parts (list items, bars, events): then one sentence per
  part, in order, so each part appears as it is said.
- Numbers, quotes and headlines come only from your notes.

## Engines

- **Kokoro** (default, on your server, no network): `voice_en` / `voice_hi` per profile.
- **Edge TTS** (Microsoft, online): `engine: edge`, `edge_voice_en` / `edge_voice_hi`.
- Hinglish written in Latin script is turned into Devanagari before the Hindi voice reads it; the
  captions keep your Latin spelling.
