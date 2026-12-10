"""The backtest engine: our own fixed code that runs a strategy someone (Claude or Gemini) wrote.

It needs numpy, pandas, pyarrow, matplotlib and pyyaml, so it runs in its own venv
(``/opt/hermes-backtest/venv``), never inside Hermes' process. Nothing here imports ``orchestrator``:
the folder is copied as the package ``btengine`` next to two launchers (``run_job.py``, ``run_data.py``)
and AI-written code is run through ``run_job.py`` inside the sandbox (``orchestrator/backtest/sandbox.py``).

Modules:
- ``costs``    Indian charges (``costs.yaml``, dated) and lot sizes (``lots.yaml``), slippage, margin.
- ``store``    the market data on disk: 1-minute index options and index bars, NSE bhavcopy per day.
- ``api``      what a strategy sees (``ctx``): prices up to now only, orders filled on the next bar.
- ``sim``      the simulator: intraday (options, 1-15 minute bars) or daily (stocks, swing).
- ``metrics``  CAGR, Sharpe, drawdown, trades, in-sample / out-of-sample, the combined-with check.
- ``report``   the chart (equity vs NIFTY, drawdown) and the files Hermes reads.
- ``checks``   the strategy file's import check (before running) and the result checks (after).
- ``run``      one job: spec.json + strategy.py → out/metrics.json, trades.csv, daily.csv, equity.png.
- ``datasync`` filling the store: Hugging Face 1-minute options, NSE bhavcopy, Fyers (daily capture,
               expired contracts); ``verify`` scores imported data against the bhavcopy.
"""

VERSION = "1"  # bump when the strategy interface (api.py) or the output files change
