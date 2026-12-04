# Working rules for Claude in this repo

- **Anything that may take over ~15 seconds runs in the background.** Tests (`orchestrator/run_checks.sh`
  or a single slow suite), installs, downloads, renders, transcriptions, CI waits and any long
  processing run as background commands; keep working (or report) while they run and pick up the
  result when it finishes. Never sit waiting on them in the foreground.
- Run `orchestrator/run_checks.sh` without live `GITHUB_HANDOFF_TOKEN` / `CLAUDE_ROUTINE_*` in the
  shell (`env -u GITHUB_HANDOFF_TOKEN -u CLAUDE_ROUTINE_URL -u CLAUDE_ROUTINE_TOKEN ...`): Hermes reads
  the process environment before `.env`, so live values override the tests' fake ones.
- Merge only on the user's word.

## Cloud sessions

The environment's setup script (`orchestrator/studio/cloud-setup.sh`) installs the studio before the
session starts: `HERMES_HOME=/home/user/faceless-home` (voice env, models, brief.yaml) and Remotion
in `/opt/hermes-setup`. At the start of a studio session:
- `export HERMES_HOME=/home/user/faceless-home`
- link Remotion if `orchestrator/studio/remotion/node_modules` is missing:
  `ln -s /opt/hermes-setup/orchestrator/studio/remotion/node_modules orchestrator/studio/remotion/node_modules`
- the voice files: copy the cloned voices (`me.pt`, `roblox-cinematic.pt`, `roblox-narrator.pt`: the files
  `orchestrator/studio/narrators/*/voice.yaml` name) from the private handoff repo if any is missing:
  `git -C /home/user/hermes-handoffs pull -q && cp -n /home/user/hermes-handoffs/voices/*.pt $HERMES_HOME/studio/voices/`
  (the repo is J4ysh33l/hermes-handoffs; attach it with add_repo if it is not in the session).
- Three.js reel styles (roblox-cinematic, ink-head): `python -m orchestrator.studio reel demo <style>` (no
  HERMES_HOME/NODE_PATH to export, no node_modules to link: it finds the cloud home and links or installs
  `orchestrator/studio/styles/node_modules` itself). Helpers live in `orchestrator/studio/reel/`, never in the scratchpad.
- Custom sets and props made by earlier videos live in the handoff repo (`custom-sets/<style>/`): Hermes pushes
  them after each render and pulls the ones a home lacks when a reel job starts; nothing to copy by hand.
- Tokens come from the environment's variables (`GITHUB_HANDOFF_TOKEN`, `CLAUDE_ROUTINE_URL`,
  `CLAUDE_ROUTINE_TOKEN`); nothing to set up by hand.

## Demo videos
When the user asks for a demo (a video in one or more formats), make it through the studio queue, never by writing the
script, storyboard or shots yourself: the real pipeline must run (the writer and director prompts, the checks, the
critic, the fix run, custom sets, the per-issue token report).
- One job per format: `python -m orchestrator.studio queue add "<topic and facts, with sources>" --profile <p>` with
  `default` (2D original, Remotion), `ink-head` (stick figure) or `roblox-cinematic` (Roblox); `--seconds` for a length.
- Give each job the same facts, never a script: each profile writes its own, by its own kit (hook, beats, narrator,
  humour, sound, length), so the three videos must differ in words as much as in look. The kits: default = PLAYBOOK.md
  (Fireship-style hook in 3 s, ~196 wpm, a dry joke every 2-3 sentences, whoosh/pop/riser/impact, a ducked bed);
  ink-head = styles/ink-head/ink-head.prompt.md §1 and §6 (absurd cold-open action, "You see,", a quoted insult, time
  skips, flat catastrophe, the mechanism last, a button line, nobody named, dry and wry, almost no music, sparse
  cartoony SFX); roblox-cinematic = its prompt.md §2.7 and §3 ("In this town…" rule of the world, first-person
  narrator at the bottom of it, "But one day…", a twist, a deadpan closing joke, a quiet cinematic bed).
- Hermes opens a handoff issue and fires the Claude routine itself (the Fire URL: `CLAUDE_ROUTINE_URL` /
  `CLAUDE_ROUTINE_TOKEN` from the environment's variables), so keep the tokens in the shell for this (unlike run_checks).
- Then `python -m orchestrator.studio queue run --now` in the background, again after each run hands in, until every job
  is delivered; send the user the videos and each job's report.md (timings and tokens per step).

## HR offer letters and certificates in a cloud session

When the user sends offer details ("send them internship offer letters…"), use the `/hr offer` code,
not a one-off script, so every rule applies (unpaid, months, several people, signature, PDF only, cc).
- `export HERMES_HOME=/home/user/brief-test-home` (Outlook login, GEMINI_API_KEY, `hr:` settings incl.
  `cc`). If it is missing, the Outlook login has to be redone (`python -m orchestrator.brief auth microsoft`).
- Templates, saved duties and certificate numbers live in the private repo, folder `hr/`: copy them in first:
  `git -C /home/user/hermes-handoffs pull -q && mkdir -p $HERMES_HOME/hr/templates && cp /home/user/hermes-handoffs/hr/templates/* $HERMES_HOME/hr/templates/ && cp /home/user/hermes-handoffs/hr/*.json $HERMES_HOME/hr/`
- Make: `python -m orchestrator.hr offer internship <the user's lines as sent>` (fte / consultant the same).
  Show the user what it made (names, dates, pay, duties, the PDF). Read the user's format as it is; a
  message the code cannot read goes to Gemma 31B → Gemma 26B → Gemini 3.1 → 3.5 Flash-Lite → 2.5 Flash by itself.
- Send only on the user's word: `offer test` (PDFs to the user only), `offer yes` (each person, from
  hr@medochealth.in, PDF only, `hr.cc` copied on every HR mail).
- After a new position: copy `$HERMES_HOME/hr/duties.json` back to `hermes-handoffs/hr/duties.json`,
  commit and push, so the next session reuses the same duties.
- Experience / completion certificates: `python -m orchestrator.hr certificate <Name/Position/Start/End lines>`
  (Email:, Pronoun: optional). The Ref.No HR/<year>/<month>/<number> is added by itself; after making or
  dropping any, copy `$HERMES_HOME/hr/certificates.json` back to `hermes-handoffs/hr/` and push, or the
  next session reuses numbers. Send only on the user's word (`certificate test` / `certificate yes`).
  The relieving letter (`hr/templates/relieving.docx`, same Ref.No) is made and mailed with it.
- Termination: `python -m orchestrator.hr terminate <Name, last day, personal mail>` (one line per person) makes the letters
  (`hr/templates/termination.docx`) and finds the Microsoft 365 account. Show the user the letter and the account;
  `terminate test` mails it to the user only; `terminate yes`, only on the user's word, sends it and then turns
  the account off (needs `python -m orchestrator.brief auth microsoft-admin` once). Slack is deactivated by the user.
