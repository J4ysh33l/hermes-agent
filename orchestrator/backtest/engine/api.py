"""What a strategy sees: ``ctx``. This file is the contract the AI writes against (``API.md`` explains it
to Claude and Gemini); everything else in the engine is ours. Only data up to the current bar is
reachable, and every order fills later, so a strategy cannot look ahead.

A strategy file defines ``class Strategy`` with ``on_bar(self, ctx)`` and, if it needs them,
``on_start``, ``on_day`` (before the day's first bar; intraday only), ``on_day_end`` (after the last
bar; orders then fill on the next day's first bar) and ``on_end``. ``PARAMS`` (a dict) is optional;
``ctx.params`` holds it, updated with the spec's ``params``.
"""

from __future__ import annotations

from datetime import date
from datetime import time as clock

import numpy as np
import pandas as pd

from .book import Inst
from .sim import Daily, Intraday, StrategyError

RIGHTS = ("CE", "PE")


class _Common:
    def __init__(self, sim) -> None:
        self._s = sim
        self.params: dict = dict(sim.spec.get("params") or {})
        self.capital: float = float(sim.book.capital)

    # ---- orders -------------------------------------------------------------------------------------
    def _units(self, inst: Inst, lots: int) -> int:
        raise NotImplementedError

    def buy(self, inst: Inst, lots: int = 1, tag: str = "") -> None:
        """Market buy, filled at the next bar's open (options: ``lots`` lots; stocks: ``lots`` shares)."""
        self._s.place(inst, self._units(inst, lots), str(tag)[:40])

    def sell(self, inst: Inst, lots: int = 1, tag: str = "") -> None:
        """Market sell (opens a short for options), filled at the next bar's open."""
        self._s.place(inst, -self._units(inst, lots), str(tag)[:40])

    def close(self, inst: Inst, tag: str = "exit") -> None:
        """Close the whole position in ``inst`` at the next bar's open (also cancels its stop)."""
        held = self._s.book.pos.get(inst, 0) + sum(o.units for o in self._s.pending if o.inst == inst)
        if held:
            self._s.place(inst, -held, str(tag)[:40])
        self._s.stops.pop(inst, None)

    def close_all(self, tag: str = "exit") -> None:
        for inst in list(self._s.book.pos):
            self.close(inst, tag)

    def stop(self, inst: Inst, trigger: float, tag: str = "stop") -> None:
        """A stop-loss that closes the position in ``inst`` when a later bar reaches ``trigger`` (a short
        is bought back when the high reaches it; a long is sold when the low reaches it). Replaces the
        previous stop on ``inst``."""
        if not trigger or trigger <= 0:
            raise StrategyError("stop trigger must be a positive price")
        self._s.stops[inst] = (float(trigger), str(tag)[:40], self._s.gbar)

    def cancel_stop(self, inst: Inst) -> None:
        self._s.stops.pop(inst, None)

    # ---- the book -----------------------------------------------------------------------------------
    def position(self, inst: Inst) -> int:
        """Held lots (options) or shares (stocks): + long, - short, 0 flat."""
        units = self._s.book.pos.get(inst, 0)
        return units // self._lot(inst) if units else 0

    def positions(self) -> dict[Inst, int]:
        return {i: u // self._lot(i) for i, u in self._s.book.pos.items()}

    def pending(self) -> int:
        """Orders placed and not filled yet."""
        return len(self._s.pending)

    def entry_price(self, inst: Inst) -> float | None:
        """Average fill price of the open position (slippage included), or None when flat."""
        return self._s.book.avg.get(inst)

    def equity(self) -> float:
        """Cash plus open positions at their last price."""
        return self._s.book.value(self._s.last_price)

    @property
    def cash(self) -> float:
        return self._s.book.cash

    def _lot(self, inst: Inst) -> int:
        return 1

    def log(self, text: str) -> None:
        """A line for the run's log (the first few hundred are kept)."""
        self._s.note(f"{self.date} {text}"[:300])

    @property
    def date(self) -> date:
        return self._s.day


class IntradayContext(_Common):
    """Index options on one underlying, bars of the spec's timeframe."""

    def __init__(self, sim: Intraday) -> None:
        super().__init__(sim)
        self.underlying: str = sim.symbol
        self.lots: int = int(sim.spec.get("lots", 1))

    def _lot(self, inst: Inst) -> int:
        return self._s.lot(inst) if inst.kind == "OPT" else 1

    def _units(self, inst: Inst, lots: int) -> int:
        if inst.kind != "OPT":
            raise StrategyError("intraday strategies trade options: ctx.option(strike, 'CE'/'PE', expiry)")
        lots = int(lots)
        if lots <= 0:
            raise StrategyError("lots must be a positive whole number")
        return lots * self._s.lot(inst)

    # ---- time ---------------------------------------------------------------------------------------
    @property
    def time(self) -> clock:
        """The current bar's start time (09:15 is the first)."""
        return self._s.bar_time(self._s.b).time()

    @property
    def bar(self) -> int:
        """The current bar's number today (0 = first)."""
        return self._s.b

    def bars_left(self) -> int:
        """Bars after this one today."""
        return self._s.nbars - 1 - self._s.b

    # ---- the underlying -----------------------------------------------------------------------------
    def spot(self) -> float:
        """The underlying index's last close (this bar)."""
        p = self._s.spot_s.cf[self._s.b]
        return float(p)

    def spot_bars(self, n: int | None = None) -> pd.DataFrame:
        """Today's index bars up to and including this one (the last ``n``): open, high, low, close."""
        return self._frame(self._s.spot_s, n)

    def daily(self, n: int = 20) -> pd.DataFrame:
        """The underlying's last ``n`` complete days before today: open, high, low, close (index = date)."""
        d = self._s.store.index_daily(self._s.symbol)
        return d[d.index < self._s.day].tail(int(n))

    def prev_close(self) -> float | None:
        d = self.daily(1)
        return float(d["close"].iloc[-1]) if len(d) else None

    # ---- options ------------------------------------------------------------------------------------
    def expiries(self) -> list[date]:
        """Expiries on or after today that have data (nearest first)."""
        return [e for e in self._s.all_expiries if e >= self._s.day]

    def expiry(self, n: int = 0) -> date:
        """The n-th nearest expiry (0 = this week's on a weekly underlying)."""
        found = self.expiries()
        if len(found) <= n:
            raise StrategyError(f"no expiry #{n} with data on {self._s.day}")
        return found[n]

    def days_to_expiry(self, expiry: date | None = None) -> int:
        """Calendar days from today to the expiry (0 on expiry day)."""
        return ((expiry or self.expiry()) - self._s.day).days

    def strikes(self, expiry: date | None = None) -> list[float]:
        """Strikes of that expiry with any bar today, sorted."""
        return sorted({k for k, _ in self._s.chain(expiry or self.expiry())})

    def atm(self, expiry: date | None = None) -> float:
        """The strike closest to the current spot."""
        strikes = self.strikes(expiry)
        if not strikes:
            raise StrategyError(f"no strikes with data for {expiry or self.expiry()} on {self._s.day}")
        spot = self.spot()
        return min(strikes, key=lambda k: (abs(k - spot), k))

    def option(self, strike: float, right: str, expiry: date | None = None) -> Inst:
        right = str(right).upper()
        if right not in RIGHTS:
            raise StrategyError("right must be 'CE' or 'PE'")
        return Inst("OPT", self._s.symbol, expiry or self.expiry(), float(strike), right)

    def lot_size(self, inst: Inst) -> int:
        return self._s.lot(inst)

    # ---- prices -------------------------------------------------------------------------------------
    def price(self, inst: Inst) -> float | None:
        """Last traded close up to this bar (today, or the previous close for a position held
        overnight); None when it has not traded."""
        p = self._s.last_price(inst)
        if p is None:
            self._s.missing += 1
        return p

    def iv(self, inst: Inst) -> float | None:
        """Implied volatility at this bar (annual: 0.15 = 15%), Black-76 on the market's forward; None when the
        option has no IV (not traded yet, or priced at intrinsic)."""
        g = self._s.greeks_of(inst)
        return None if g is None else g["iv"]

    def greeks(self, inst: Inst) -> dict | None:
        """{"iv", "delta", "gamma", "theta", "vega", "fwd"} at this bar, per unit (× lot_size for a lot): theta in ₹ per
        calendar day (negative when long), vega in ₹ per 1 point of IV, fwd = the forward. None when unavailable."""
        return self._s.greeks_of(inst)

    def bars(self, inst: Inst, n: int | None = None) -> pd.DataFrame:
        """That option's bars today up to and including this one: open, high, low, close, volume
        (rows with no trade are NaN)."""
        s = self._s.series(inst)
        if s is None:
            return pd.DataFrame(columns=["open", "high", "low", "close", "volume"])
        return self._frame(s, n)

    def _frame(self, s, n: int | None) -> pd.DataFrame:
        end = self._s.b + 1
        begin = max(0, end - int(n)) if n else 0
        idx = [self._s.bar_time(b).time() for b in range(begin, end)]
        return pd.DataFrame({"open": s.o[begin:end], "high": s.h[begin:end], "low": s.l[begin:end],
                             "close": s.c[begin:end], "volume": s.v[begin:end]}, index=idx)

    def pnl_today(self) -> float:
        """Profit or loss since today's open, charges included (marked at last prices)."""
        return self.equity() - self._s.day_start


class DailyContext(_Common):
    """Stocks, one bar a day (swing). ``lots`` means shares."""

    def __init__(self, sim: Daily) -> None:
        super().__init__(sim)

    def _units(self, inst: Inst, lots: int) -> int:
        if inst.kind != "STK":
            raise StrategyError("daily strategies trade stocks: ctx.stock('RELIANCE')")
        lots = int(lots)
        if lots <= 0:
            raise StrategyError("the number of shares must be a positive whole number")
        return lots

    def universe(self) -> list[str]:
        """Stocks with a bar today."""
        i = self._s.i
        close = self._s.arr["close"][:, i]
        return [s for s, c in self._s.cols.items() if not np.isnan(close[c])]

    def stock(self, symbol: str) -> Inst:
        symbol = str(symbol).upper()
        if symbol not in self._s.cols:
            raise StrategyError(f"no data for {symbol}")
        return Inst("STK", symbol)

    def price(self, inst: Inst) -> float | None:
        """Today's close (the last known close if it did not trade today)."""
        return self._s.last_price(inst)

    def history(self, inst: Inst, n: int = 50) -> pd.DataFrame:
        """The last ``n`` daily bars up to and including today: open, high, low, close, volume."""
        c = self._s.cols.get(inst.symbol)
        if c is None:
            return pd.DataFrame(columns=["open", "high", "low", "close", "volume"])
        end = self._s.i + 1
        begin = max(0, end - int(n))
        a = self._s.arr
        return pd.DataFrame({k: a[k][c, begin:end] for k in ("open", "high", "low", "close", "volume")},
                            index=self._s.days[begin:end])

    def closes(self, n: int = 50) -> pd.DataFrame:
        """Closes of every stock for the last ``n`` days up to today (rows = days, columns = symbols)."""
        end = self._s.i + 1
        begin = max(0, end - int(n))
        return pd.DataFrame(self._s.arr["close"][:, begin:end].T, index=self._s.days[begin:end],
                            columns=list(self._s.cols))

    def spot(self) -> float | None:
        """The benchmark index's close today (NIFTY by default), when the data has it."""
        try:
            d = self._s.store.index_daily(self._s.benchmark)
        except FileNotFoundError:
            return None
        p = d["close"].get(self._s.day)
        return None if p is None else float(p)
