# Backtests (`/backtest`)

You describe a strategy in your own words on Telegram. The AI asks what it needs, says why the idea
could pay and when it should fail, researches what traders and studies say, and writes the exact
test for your yes. Then it writes the strategy code. **Our engine runs it, not the AI**: it fills the
orders, charges Indian costs, settles options at expiry and scores the result, inside a sandbox on
the server. You get the chart and the numbers at once, then a verdict.

Cost: ₹0. Claude runs on your plan through the handoff repo; Gemini, the fallback, is on the free tier.
The data is free: Hugging Face's 1-minute options, NSE's bhavcopy, and Fyers' free API for recent days.

## The flow

```
/backtest <idea> ──▶ clarify: restatement, hypothesis, "fails when", ≤6 questions with defaults
/backtest 3 <answers> (or "go") ──▶ spec: research (opinions, studies, failure modes, sources) + the exact test
/backtest 3 yes (or "change <what>") ──▶ code: strategy.py            ┐ meanwhile the data the dates need is
                                                                      ┘ fetched (only what's missing)
   ──▶ run in the sandbox (a failing strategy goes back to be fixed, at most max_fixes times)
   ──▶ chart + numbers (from the engine, no model) ──▶ summary: ✅ / ⚠️ / ❌ and what the numbers mean
```

- Each AI step goes to **Claude first**: Hermes opens an issue in the handoff repo (the body is the whole task)
  and fires the routine (`CLAUDE_ROUTINE_URL`, `CLAUDE_ROUTINE_TOKEN`, as for the studio; `orchestrator/HANDOFF.md`).
  Claude's research is done by a Sonnet subagent. Claude checks its own answer with `tools/backtest/check.py`,
  the same checks Hermes runs.
- **Gemini takes the step** when the handoff is not set up, the routine refuses the fire, Claude doesn't answer
  in `claude_wait_minutes` (code: `code_wait_minutes`), or Claude's answer fails the checks. Its issue is closed.
  Every Gemini call is logged (`/usage`); prompts stay under ~12k tokens for the free Gemma fallback.
- Where each step ran is kept on the job (`/backtest 3 show`).
- Later: `/backtest 3 tweak <change>` (AI edits the code, runs again), `/backtest 3 rerun <start> <end>`
  (same code, other dates, no AI), `/backtest 3 combine 5` (the F&O job 3 beside swing job 5 on one capital:
  the swing stays only if return, Sharpe and drawdown are no worse), `/backtest 3 trades` (every round trip).

This bends the workflow rule "one model call per job": a backtest needs up to five AI steps (clarify,
research, spec, code, summary), each one call (or one handoff run), only when you ask.

## The ready-made momentum strategy (`/backtest momentum`)

No AI writes this one: `engine/momentum.py` holds the rules, and the same code runs the backtest, the monthly orders
and the paper portfolio, so you're told to trade exactly what was tested.

- **Universe:** the 100 most traded NSE stocks over 120 days, chosen point in time (no survivorship bias). Price ≥ ₹50,
  ≥ 260 days of history, annual volatility ≥ 12%, and no ETFs or liquid funds.
- **Ranking and holdings:** 12-month return ÷ volatility. Hold the top 10 in equal rupees and whole shares, and
  rebalance at the open on the first trading day of each month.
- **Trend filter:** only invested while NIFTY closed above its 200-day average the day before.
- **Prices and costs:** the bhavcopy, split- and bonus-adjusted. Delivery costs: STT, stamp, NSE, SEBI, DP charge and
  0.1% slippage. Before tax.
- **Sweep (2026-12-11, 1,728 settings):**
  - 2020-07 → 2023: CAGR ≈ 25–27%, Sharpe ≈ 1.1, max drawdown −25%.
  - 2024 → 2026-12: CAGR ≈ 25%, Sharpe ≈ 1.2, max drawdown −15%.
  - NIFTY over 2024 → 2026-12: CAGR 5.9%, Sharpe 0.49.
  - The family was chosen after seeing 2024-26, so expect less.
- **Commands:**
  - `/backtest momentum start [capital]` begins the paper portfolio.
  - The `backtest-momentum` cron (weekdays 08:40) keeps it up to date and sends the orders on rebalance days.
  - `/backtest momentum` shows where it stands.
  - `/backtest momentum test holdings=15 lookback=126 …` backtests other settings, with a chart.

## What the AI writes, and what it can't do

One file, `strategy.py`, against `API.md`: `class Strategy` with `on_bar(self, ctx)`. Data loading, fills,
costs, settlement and scoring are ours, so a strategy can't make itself look better:

- **No look-ahead**: on a bar it sees closes up to that bar; market orders fill at the next bar's open, stops at
  the trigger or a worse open on a later bar.
- **Costs on every fill** (`engine/costs.yaml`, dated): brokerage ₹20/order, STT (option sales 0.0625% → 0.1% from
  1 Oct 2024; exercise 0.125%), NSE charges, SEBI fee, stamp duty, GST, slippage (0.5% of premium a side, at least
  5 paise). Lot sizes per contract from the bhavcopy (`lots.yaml` is the fallback).
- **The static check** (`engine/checks.py`) refuses imports beyond math/datetime/numpy/pandas and the like, file
  and network access, `eval`/`exec`/`getattr`, and attributes starting with `_` (the engine's internals).
- **Warnings next to the numbers**: too few trades, no out-of-sample period or a collapse in it, charges eating
  most of the profit, dropped orders, margin above capital, and the data's own weaknesses (below).

## The sandbox

AI-written code never runs in Hermes' process or as Hermes' user. `install.sh` sets up:

| What | Where |
|---|---|
| System user `hermes-bt` (no login, no home) | runs every strategy |
| The engine, root-owned | `/opt/hermes-backtest/lib` (`btengine` + `run_job.py`, `run_data.py`, `probe.py`) |
| Its venv (numpy, pandas, pyarrow, matplotlib, PyYAML) | `/opt/hermes-backtest/venv` |
| Data (written by Hermes' data jobs, read-only to strategies) | `/var/lib/hermes-backtest/data` |
| Jobs: spec.json, strategy.py, out/ | `/var/lib/hermes-backtest/jobs/bt-<n>` |
| The wrapper, root-owned | `/usr/local/sbin/hermes-backtest-run <job> <seconds>` |
| One sudoers line: Hermes' user may run the wrapper, nothing else | `/etc/sudoers.d/hermes-backtest` |

The wrapper starts each run with `systemd-run` as `hermes-bt`:
- **No network**: PrivateNetwork, no address families but Unix, IPAddressDeny.
- **No secrets**: Hermes' home is hidden (ProtectHome) and the environment is empty.
- **Read-only system**: everything is read-only except the job's `out/` (ProtectSystem=strict), with a private
  /tmp and no devices.
- **No privileges**: no new privileges, no capabilities, a syscall filter.
- **Limits**: MemoryMax 2G, CPUQuota 150%, TasksMax 64, RuntimeMaxSec, and low CPU and IO priority, so the
  brief, HR and Telegram never starve.

`install.sh` ends with a **self-test**: a probe tries the network, reads `.env` files, writes the data folder
and looks for secret variables, and every line must say BLOCKED (`sudo orchestrator/backtest/install.sh --selftest`
reruns it). Without the wrapper, Hermes refuses to run a strategy. `backtest.sandbox: false` exists only for a
development machine holding no secrets.

## The data (all free; fetched when a job needs it)

| Source | What | When it's fetched |
|---|---|---|
| Hugging Face `thetrademarkk/india-index-options-1m` (CC BY-NC 4.0, personal use) | 1-minute bars of every NIFTY weekly option May 2021 → Aug 2026, SENSEX from Aug 2023, BANKNIFTY monthly; 1-minute index bars | on demand: the expiries a job's dates need, once |
| NSE bhavcopy (F&O and cash, both of NSE's formats) | every contract's daily OHLC, OI and lot size, expired ones too; stocks for swing | on demand: the missing days (1 s apart, politely); holidays are remembered |
| Fyers free API (free account) | 1-minute bars after Aug 2026 | **daily** after the close (`backtest-capture` cron): live contracts near the money; expired contracts can only be fetched 10 a day, so recent days must be captured while live |
| Fyers expired-contracts endpoint | the Aug 2026 → today gap | once queued (`/backtest fyers gap`), 10 contracts a day, nearest the money first |

The on-demand rule ("download only when I ask for a strategy") holds for Hugging Face and the bhavcopy. Fyers is the
exception you asked for: it is captured daily, because after expiry only 10 contracts a day can be fetched.

**IV and Greeks, stored once.** Every option bar gets `fwd`, `iv`, `delta`, `gamma`, `theta`, `vega` on import
(`engine/greeks.py`: Black-76 on the market's forward from put-call parity, r = 6.5%, calendar minutes to 15:30 on
expiry). Imports and the daily Fyers capture add them as files arrive; `run_data.py <data> greeks NIFTY SENSEX` backfills
what is already stored. Strategies read them with `ctx.iv(leg)` / `ctx.greeks(leg)`, never recomputing. No free source
publishes historical IV (it is always computed from prices with a model); once Fyers is connected, its Greeks
(expired-contracts endpoint, `include_greeks=1`) can be compared with ours on a sample.

**How far the 1-minute options can be trusted.** Each expiry is checked against NSE's bhavcopy on the days it
is the nearest expiry (`engine/verify.py`, scores in `options/<SYMBOL>/quality.json`). On real NIFTY data
(May-Sep 2025):
- **What matches:** all traded strikes near the money are present; the last bar matches NSE's last price on
  ~88-95% of contract-days; volumes match exactly (in units: lots × lot size).
- **What is weaker:** NSE's daily high is reached on ~74% of near-the-money contract-days and the low on ~90%
  (median gap 0.5%, the worst tenth 4.5% or more).
- **The opening print:** the 09:15 bar often misses NSE's opening trade.

Brief spikes are therefore partly missing. **Stop-losses on short options trigger less often here than they
would live**, so option-selling results lean optimistic. Every report says so when it applies, and strategies
that act in the first minutes get a warning of their own.

Storage: about 4-5 MB a NIFTY weekly expiry plus ~0.3 MB a bhavcopy day; 3 months of NIFTY took 88 MB and
3.6 minutes to fetch the first time (peak RAM 540 MB). A 3-month 1-minute run of a 9:20 straddle took 5 s and
660 MB peak.

## Setup on the server (once)

1. `sudo HERMES_USER=<the user Hermes runs as> orchestrator/backtest/install.sh`. This needs systemd and does the
   sandbox, the venv, the folders and the cron launchers, then the self-test. Rerun it after pulling a new
   version: `/backtest data` says when the installed engine is out of date.
2. The crons (as Hermes' user):
   ```
   hermes cron create "*/2 * * * *" --timezone Asia/Kolkata --no-agent --script backtest.py --deliver telegram --name backtest
   hermes cron create "20 16 * * 1-5" --timezone Asia/Kolkata --no-agent --script backtest_capture.py --deliver telegram --name backtest-capture
   ```
3. Claude: nothing new. The studio's handoff repo, `GITHUB_HANDOFF_TOKEN` and the routine's Fire URL are reused
   (`notes.handoff_repo`, or `backtest.handoff_repo`). The routine needs web access for the research step.
4. Fyers (for data after Aug 2026):
   - At myapi.fyers.in create an app (redirect URL: `https://trade.fyers.in/api-login/redirect-uri/index.html`).
   - In `$HERMES_HOME/.env`: `FYERS_APP_ID`, `FYERS_SECRET_ID` and `FYERS_PIN` (your login PIN, for the daily
     token refresh).
   - Then `/backtest fyers login`: sign in, and send back the page address with `/backtest fyers code <address>`.
   - Then `/backtest fyers gap` queues Aug 2026 → today.
   - The sign-in lasts 15 days; the daily capture tells you when to sign in again.
5. Optional: `backtest:` in `brief.yaml` (models, waits, time limit, capital; `brief.example.yaml`).

## Files

| File | What |
|---|---|
| `chat.py`, `cli.py` | `/backtest`; the crons (`run` every 2 min, `capture` after the close), `install-lib` |
| `work.py`, `store.py`, `procs.py` | the job's steps, the jobs file, background processes (data download, run) |
| `ai.py`, `prompts.py`, `specs.py`, `repo_check.py` | Claude-first / Gemini-fallback steps, their wording, the answer checks (also in the handoff repo) |
| `sandbox.py`, `install.sh`, `launcher.py.template`, `requirements.txt` | the engine's install, the sandbox wrapper and self-test |
| `fyers.py` | Fyers sign-in (daily refresh with the PIN, 15-day sign-in) |
| `API.md` | the strategy interface the AI writes against |
| `engine/` | the engine (numpy/pandas, its own venv): `store`, `bars`, `book`, `sim`, `api`, `costs` (+ yaml), `metrics`, `report`, `checks`, `run`, `datasync`, `verify`, `greeks`, `datacli` |
| `tests/test_backtest.py` | the flow with fake GitHub, Claude routine, Gemini, Telegram and runs |
| `tests/test_engine.py`, `tests/synth.py` | the engine on a made-up market (needs the engine's packages; CI installs them) |

## Not done yet

- Live or paper trading (Zerodha Kite for execution later).
- Intraday futures.
- BANKNIFTY weeklies (not in the free data).
- NSE index membership history for swing universes, so a universe of today's NIFTY 50 carries survivorship bias.
  Name the stocks, or accept the warning.
