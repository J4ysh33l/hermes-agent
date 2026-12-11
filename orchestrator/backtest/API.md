# Writing a strategy for the Hermes backtester

You write **one file, `strategy.py`**. Our engine loads the data, fills orders, charges Indian costs
(brokerage, STT, exchange, SEBI, stamp, GST, slippage), settles options at expiry and scores the run.
You never do any of that yourself.

```python
PARAMS = {"sl_pct": 25, "entry": "09:20", "exit": "15:15"}   # optional; the spec's params override it

class Strategy:
    def on_bar(self, ctx):          # required: once per bar
        ...
    # optional: on_start(self, ctx), on_day(self, ctx) [intraday, before the first bar],
    #           on_day_end(self, ctx) [after the last bar; orders fill next day], on_end(self, ctx)
```

Keep state on `self` (e.g. `self.legs = []` in `on_start`). Only these imports: math, statistics,
datetime, collections, itertools, functools, dataclasses, typing, enum, bisect, heapq, operator,
decimal, numpy, pandas (compute indicators with pandas/numpy). No files, network, `open`, `eval`, `exec`, `getattr`, `type`, globals,
or attributes starting with `_`, and no module, file or system access through other names
(`.os`, `.io`, `.read_csv`, `.to_csv`, `.save`, `.load`… are refused). Don't name a variable `open`, `type` or `dir`. Top level: only imports,
constants, functions and classes. Max 600 lines.

**No look-ahead is possible:** on each bar you see closes up to and including that bar; every order
fills later: market orders at the **next bar's open** (if that strike has no trade, the next bar with
one, up to 5 bars, else dropped); stops at the trigger or a worse open on a later bar.

## Intraday mode (`mode: intraday`): index options on one underlying

Bars are the spec's `timeframe` (1min, 2min, 3min, 5min, 10min, 15min, 25min, 75min); the day runs
09:15-15:29. Positions may be held overnight; an option still open at the end of its expiry day is
settled at intrinsic value against the index close.

| `ctx.` | What it gives |
|---|---|
| `date`, `time`, `bar`, `bars_left()` | today's date, this bar's start time (`datetime.time`), bar number today, bars after this one |
| `underlying`, `lots`, `params`, `capital` | e.g. "NIFTY"; the spec's lot count; parameters; starting capital (₹) |
| `spot()` | index close now |
| `spot_bars(n=None)` | today's index bars so far: DataFrame open, high, low, close, volume (index = time) |
| `daily(n=20)`, `prev_close()` | the index's last n complete days before today; yesterday's close |
| `expiries()`, `expiry(n=0)` | expiries from today with data (nearest first); the n-th nearest |
| `days_to_expiry(expiry=None)` | calendar days to that expiry (0 on expiry day) |
| `strikes(expiry=None)`, `atm(expiry=None)` | strikes trading today; the strike nearest the spot |
| `option(strike, "CE"/"PE", expiry=None)` | the instrument (default expiry: the nearest) |
| `lot_size(inst)` | units per lot for that contract |
| `price(inst)` | last traded price up to now, or None if it has not traded |
| `bars(inst, n=None)` | that option's bars today so far (NaN rows = no trade in that bar) |
| `iv(inst)` | implied volatility now (0.15 = 15%), or None |
| `greeks(inst)` | `{"iv", "delta", "gamma", "theta", "vega", "fwd"}` now, per unit (× `lot_size` for a lot): theta ₹/calendar day (negative = you lose it when long), vega ₹ per 1 IV point, fwd = the market's forward; or None |
| `buy(inst, lots=1, tag="")`, `sell(inst, lots=1, tag="")` | market orders, next bar's open; selling opens a short |
| `stop(inst, trigger, tag="stop")` | stop-loss on the open position: a short is bought back when a later bar's high reaches `trigger`, a long sold when its low does; replaces the previous stop on `inst` |
| `cancel_stop(inst)`, `close(inst, tag)`, `close_all(tag)` | cancel a stop; close one position / all at the next bar's open |
| `position(inst)`, `positions()`, `pending()` | lots held (+ long, − short); every open position; orders not filled yet |
| `entry_price(inst)` | average fill price of the open position (slippage included) |
| `equity()`, `cash`, `pnl_today()` | account value at last prices; cash; P&L since today's open |
| `log(text)` | a line in the run's log |

IV and Greeks are stored with the data (Black-76 on the forward from put-call parity, r = 6.5%, time in calendar
minutes to 15:30 on expiry day). Expected decay over a hold of h minutes ≈ −theta × h / 1440 per unit; as a share
of the premium: that ÷ `price(leg)`.

Typical intraday shape: enter at a time (`ctx.time.strftime("%H:%M") == "09:20"`), protect with
`ctx.stop(...)`, exit with `ctx.close_all()` at a time, or let the engine settle at expiry.
A stop placed right after a `sell` works: it starts checking from the bar after it was placed, once
the position exists. `ctx.price(leg)` before the fill is the last trade, not your fill price; use
`ctx.entry_price(leg)` once `ctx.position(leg) != 0`.

## Daily mode (`mode: daily`): stocks, swing

One bar a day from NSE's bhavcopy (series EQ); `lots` means **shares**; orders fill at the next day's open.

| `ctx.` | What it gives |
|---|---|
| `date`, `params`, `capital` | today; parameters; starting capital |
| `universe()` | stocks with a bar today |
| `stock("RELIANCE")` | the instrument |
| `price(inst)` | today's close (last known close if it did not trade) |
| `history(inst, n=50)` | last n daily bars up to today: open, high, low, close, volume (index = date) |
| `closes(n=50)` | closes of every stock, rows = days, columns = symbols |
| `spot()` | the benchmark index's close today (NIFTY), or None |
| `buy`, `sell`, `stop`, `close`, `close_all`, `position`, `positions`, `entry_price`, `equity`, `cash`, `log` | as above |

Size positions from `ctx.equity()` or `ctx.capital` (e.g. 10 stocks × 10% each); the engine does not
stop you from using more money than you have, so do it yourself.

## The spec (written before the code; Hermes passes it as `spec.json`)

```yaml
name: NIFTY 9:20 short straddle, 25% stop per leg
mode: intraday            # or daily
underlying: NIFTY         # intraday: NIFTY (NSE weekly, 1-min from May 2021) or SENSEX (BSE weekly, from Aug 2023)
universe: [RELIANCE, TCS] # daily: a list of NSE symbols, up to 600
timeframe: 1min           # intraday bar size; daily mode is always day
start: 2022-01-01
end: 2026-07-31
oos_from: 2025-07-01      # out-of-sample from this date: tuned on before, judged after
capital: 300000
lots: 1
params: {sl_pct: 25}
min_trades: 30
rules: |                  # the exact rules in words, for the person reading the report
  Sell the ATM CE and PE of the nearest weekly expiry at 09:20 …
combine_with: ""          # daily mode: the number of an F&O job to test this swing strategy beside
```
