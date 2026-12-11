"""Backtests from Telegram (``/backtest``): you describe a strategy in your words; the AI asks, researches
and writes the code; our own engine runs it on Indian market data in a sandbox and reports.

Hermes' side (standard library + PyYAML, like every workflow here):
- ``settings``  the ``backtest:`` section of brief.yaml.
- ``store``     the jobs (``$HERMES_HOME/backtest/jobs.json``).
- ``prompts``   the four AI steps (clarify, spec, code, summary), one wording for Claude and Gemini.
- ``ai``        Claude first through the handoff repo, Gemini when Claude can't; answers checked (``specs``).
- ``work``      the job's steps and the cron's tick; ``procs`` runs the data download and the backtest
                in the background.
- ``sandbox``   the engine's venv, the sandbox wrapper (systemd, no network, no secrets), installing the engine.
- ``fyers``     Fyers sign-in for data (daily refresh with your PIN, a new sign-in every 15 days).
- ``chat``      /backtest; ``cli``: the crons (``run`` every 2 minutes, ``capture`` after the close).

The engine (``engine/``) is separate: numpy/pandas in its own venv, copied to /opt/hermes-backtest/lib.
``API.md`` is the strategy interface the AI writes against. Setup: ``README.md``.
"""
