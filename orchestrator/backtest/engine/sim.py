"""The simulators. A strategy never sees the future: on bar b it sees closes up to b, and every order
it places fills on a later bar (market: the next bar with a trade, at its open; stop: the first later
bar whose range reaches the trigger, at the trigger or a worse open). Slippage and every charge apply
to each fill. Options still open at the end of their expiry day settle at intrinsic value (index close).

- ``Intraday``: one underlying (NIFTY, SENSEX…), its index options, bars of 1-75 minutes; positions
  may be held overnight (positional) or closed the same day.
- ``Daily``: stocks from the bhavcopy, one bar a day (swing); orders fill at the next day's open.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
from typing import Any

import numpy as np
import pandas as pd

from .bars import TIMEFRAMES, Series, bucket, ffill
from .book import Book, Inst
from .costs import Costs
from .greeks import decode
from .store import BARS_A_DAY, OPEN_MINUTE, Store

GREEKS = ("iv", "delta", "gamma", "theta", "vega", "fwd")
WAIT_BARS = 5  # a market order with no trade in this many bars is dropped (illiquid strike)
MAX_LOG = 400  # strategy log lines kept


class StrategyError(Exception):
    """The strategy broke a rule (bad instrument, bad size); shown to the AI that wrote it."""


@dataclass
class Order:
    inst: Inst
    units: int
    tag: str
    placed: int  # bar number (global) when placed
    waited: int = 0


@dataclass
class Result:
    daily: pd.DataFrame  # day → equity, pnl, charges, margin, benchmark
    fills: list[dict]
    trips: list[dict]
    log: list[str]
    info: dict[str, Any] = field(default_factory=dict)


class _Base:
    def __init__(self, spec: dict, store: Store, costs: Costs, strategy: Any) -> None:
        self.spec, self.store, self.costs, self.strategy = spec, store, costs, strategy
        self.book = Book(float(spec.get("capital", 500000)), costs)
        self.pending: list[Order] = []
        self.stops: dict[Inst, tuple[float, str, int]] = {}
        self.logs: list[str] = []
        self.gbar = 0  # bars seen across days (an order fills on a bar after the one it was placed on)
        self.margin_peak = 0.0
        self.dropped = 0  # market orders dropped for lack of trades
        self.missing = 0  # prices asked for that had no data

    # ---- shared order handling -----------------------------------------------------------------
    def series(self, inst: Inst) -> Series | None:
        raise NotImplementedError

    def bar_time(self, b: int) -> datetime:
        raise NotImplementedError

    def place(self, inst: Inst, units: int, tag: str) -> None:
        if units:
            self.pending.append(Order(inst, int(units), tag, self.gbar))

    def _split(self, inst: Inst, units: int) -> list[int]:
        """An order that would flip a position becomes close + open."""
        held = self.book.pos.get(inst, 0)
        if held and units and (held > 0) != (units > 0) and abs(units) > abs(held):
            return [-held, units + held]
        return [units]

    def execute_orders(self, b: int) -> None:
        keep = []
        for order in self.pending:
            if order.placed >= self.gbar:
                keep.append(order)
                continue
            s = self.series(order.inst)
            price = None if s is None else s.o[b]
            if price is None or np.isnan(price):
                order.waited += 1
                if order.waited >= WAIT_BARS or s is None:
                    self.dropped += 1
                    self.note(f"order dropped, no trades: {order.inst} {order.units:+d}")
                else:
                    keep.append(order)
                continue
            for part in self._split(order.inst, order.units):
                self.book.fill(order.inst, part, float(price), self.bar_time(b), order.tag)
        self.pending = keep

    def check_stops(self, b: int) -> None:
        for inst, (trigger, tag, placed) in list(self.stops.items()):
            held = self.book.pos.get(inst, 0)
            if not held:
                if not any(o.inst == inst for o in self.pending):  # the entry may still be waiting to fill
                    del self.stops[inst]
                continue
            if placed >= self.gbar:
                continue
            s = self.series(inst)
            if s is None or np.isnan(s.h[b]):
                continue
            o = s.o[b] if not np.isnan(s.o[b]) else trigger
            if held < 0 and s.h[b] >= trigger:
                self.book.fill(inst, -held, max(o, trigger), self.bar_time(b), tag or "stop")
                del self.stops[inst]
            elif held > 0 and s.l[b] <= trigger:
                self.book.fill(inst, -held, min(o, trigger), self.bar_time(b), tag or "stop")
                del self.stops[inst]

    def note(self, text: str) -> None:
        if len(self.logs) < MAX_LOG:
            self.logs.append(text)

    def call(self, name: str, ctx) -> None:
        hook = getattr(self.strategy, name, None)
        if hook is not None:
            hook(ctx)


class Intraday(_Base):
    def __init__(self, spec: dict, store: Store, costs: Costs, strategy: Any) -> None:
        super().__init__(spec, store, costs, strategy)
        self.symbol = str(spec["underlying"]).upper()
        tf = str(spec.get("timeframe", "1min"))
        if tf not in TIMEFRAMES:
            raise StrategyError(f"timeframe {tf!r}: use one of {', '.join(TIMEFRAMES)}")
        self.k = TIMEFRAMES[tf]
        self.nbars = -(-BARS_A_DAY // self.k)
        self.lots_known = store.lots(self.symbol)
        self.all_expiries = store.expiries(self.symbol)
        self.day: date | None = None
        self.b = 0
        self.spot_s: Series | None = None
        self.chains: dict[date, dict[tuple[float, str], Series]] = {}
        self.greeks: dict[date, dict[tuple[float, str], dict]] = {}
        self.carry: dict[Inst, float] = {}  # last price of positions held overnight (marking)
        self.day_start = self.book.capital

    # ---- data for the current day ----------------------------------------------------------------
    def _load_day(self, day: date) -> None:
        idx = self.store.index_day(self.symbol, day)
        arr = {k: np.full(BARS_A_DAY, np.nan) for k in ("open", "high", "low", "close", "volume")}
        m = idx["minute"].to_numpy()
        for k in arr:
            if k in idx:
                arr[k][m] = idx[k].to_numpy(dtype=float)
        self.spot_s = Series(*bucket(arr["open"], arr["high"], arr["low"], arr["close"], arr["volume"], self.k))
        self.chains = {}
        self.greeks = {}

    def chain(self, expiry: date) -> dict[tuple[float, str], Series]:
        if expiry in self.chains:
            return self.chains[expiry]
        df = self.store.options_day(self.symbol, expiry, self.day)
        out: dict[tuple[float, str], Series] = {}
        if len(df):
            codes = pd.MultiIndex.from_frame(df[["strike", "right"]])
            keys = codes.unique()
            row = keys.get_indexer(codes)
            minute = df["minute"].to_numpy()
            fields = {}
            for k in ("open", "high", "low", "close", "volume"):
                a = np.full((len(keys), BARS_A_DAY), np.nan)
                a[row, minute] = df[k].to_numpy(dtype=float)
                fields[k] = a
            o, h, l, c, v = bucket(fields["open"], fields["high"], fields["low"], fields["close"], fields["volume"], self.k)
            for i, (strike, right) in enumerate(keys):
                out[(float(strike), str(right))] = Series(o[i], h[i], l[i], c[i], v[i])
            if "iv" in df:  # stored IV/Greeks: each bar keeps the last value, carried forward
                greek = {}
                for name in GREEKS[:-1]:
                    a = np.full((len(keys), BARS_A_DAY), np.nan)
                    a[row, minute] = decode(df, name)
                    greek[name] = ffill(bucket(a, a, a, a, a, self.k)[3])
                f = np.full(BARS_A_DAY, np.nan)
                fw = self.store.forward_day(self.symbol, expiry, self.day)
                if fw is not None and len(fw):
                    f[fw["minute"].to_numpy(dtype=int)] = fw["fwd"].to_numpy(dtype=float)
                greek["fwd"] = np.broadcast_to(ffill(bucket(f, f, f, f, f, self.k)[3]), (len(keys), self.nbars))
                self.greeks[expiry] = {(float(k), str(r)): {n: greek[n][i] for n in GREEKS}
                                       for i, (k, r) in enumerate(keys)}
        self.chains[expiry] = out
        return out

    def greeks_of(self, inst: Inst) -> dict | None:
        """IV and Greeks of an option at the current bar (the last stored values), or None."""
        if inst.kind != "OPT" or inst.expiry is None:
            return None
        self.chain(inst.expiry)
        g = self.greeks.get(inst.expiry, {}).get((float(inst.strike), inst.right))
        if g is None or np.isnan(g["iv"][self.b]):
            return None
        return {n: float(g[n][self.b]) for n in GREEKS}

    def series(self, inst: Inst) -> Series | None:
        if inst.kind == "IDX":
            return self.spot_s
        if inst.kind != "OPT" or inst.expiry is None:
            return None
        return self.chain(inst.expiry).get((float(inst.strike), inst.right))

    def bar_time(self, b: int) -> datetime:
        minute = OPEN_MINUTE + b * self.k
        return datetime.combine(self.day, time(minute // 60, minute % 60))

    def lot(self, inst: Inst) -> int:
        return self.costs.lot_size(inst.symbol, inst.expiry, self.lots_known)

    def last_price(self, inst: Inst) -> float | None:
        s = self.series(inst)
        if s is not None:
            p = s.cf[self.b]
            if not np.isnan(p):
                return float(p)
        return self.carry.get(inst)

    # ---- the run ------------------------------------------------------------------------------------
    def run(self, start: date, end: date) -> Result:
        from .api import IntradayContext
        ctx = IntradayContext(self)
        days = self.store.index_days(self.symbol, start, end)
        if not days:
            raise StrategyError(f"no {self.symbol} 1-minute data between {start} and {end}")
        rows = []
        self.call("on_start", ctx)
        for day in days:
            self.day = day
            self._load_day(day)
            start_value = self.day_start = self.book.value(self.carry.get)
            self.b = 0
            self.call("on_day", ctx)
            for b in range(self.nbars):
                self.b = b
                self.execute_orders(b)
                self.check_stops(b)
                if not np.isnan(self.spot_s.c[b]):
                    self.strategy.on_bar(ctx)
                self.gbar += 1
                self._track_margin()
            self.b = self.nbars - 1
            self.call("on_day_end", ctx)
            self.gbar += 1  # orders placed after the last bar fill on the next day's first bar
            self._settle_expiring(day)
            self.carry = {inst: p for inst in self.book.pos if (p := self.last_price(inst)) is not None}
            value = self.book.value(self.carry.get)
            rows.append({"day": day, "equity": value, "pnl": value - start_value,
                         "charges": self.book.charges_total, "spot": _nan_last(self.spot_s.c)})
        self.call("on_end", ctx)
        daily = pd.DataFrame(rows).set_index("day")
        return Result(daily, self.book.fills, self.book.trips, self.logs,
                      {"dropped_orders": self.dropped, "margin_peak": round(self.margin_peak, 2),
                       "open_at_end": [str(i) for i in self.book.pos], "lot_sizes": self.lots_known,
                       "days": len(days), "missing_prices": self.missing})

    def _settle_expiring(self, day: date) -> None:
        spot = _nan_last(self.spot_s.c)
        self.pending = [o for o in self.pending if not (o.inst.kind == "OPT" and o.inst.expiry <= day)]
        for inst, units in list(self.book.pos.items()):
            if inst.kind != "OPT" or inst.expiry > day:
                continue
            intrinsic = max(0.0, spot - inst.strike) if inst.right == "CE" else max(0.0, inst.strike - spot)
            stt = self.costs.exercise_stt(intrinsic * units, day) if units > 0 and intrinsic > 0 else 0.0
            self.book.fill(inst, -units, intrinsic, datetime.combine(day, time(15, 30)), "expiry",
                           slip=False, settle=True, exercise_stt=stt)
            self.stops.pop(inst, None)

    def _track_margin(self) -> None:
        """Rough margin: short calls and short puts offset each other (only the larger side is margined,
        as for a straddle or strangle), long options cost their premium."""
        spot = self.spot_s.cf[self.b]
        if np.isnan(spot):
            return
        short = {"CE": 0, "PE": 0}
        longs = 0.0
        for inst, units in self.book.pos.items():
            if units < 0:
                short[inst.right] += -units
            else:
                longs += units * (self.last_price(inst) or 0.0)
        total = self.costs.margin("OPT", -max(short.values()), 0.0, float(spot)) + longs
        self.margin_peak = max(self.margin_peak, total)


class Daily(_Base):
    def __init__(self, spec: dict, store: Store, costs: Costs, strategy: Any) -> None:
        super().__init__(spec, store, costs, strategy)
        self.benchmark = str(spec.get("benchmark", "NIFTY")).upper()
        self.days: list[date] = []
        self.i = 0
        self.cols: dict[str, int] = {}
        self.arr: dict[str, np.ndarray] = {}
        self.day: date | None = None

    def _load(self, start: date, end: date) -> None:
        universe = self.spec.get("universe") or []
        symbols = None if universe in ("all", ["all"]) else [str(s).upper() for s in universe]
        warmup = int(self.spec.get("warmup_days", 250))
        df = self.store.stocks_daily(start - timedelta(days=int(warmup * 1.5)), end, symbols)
        if df.empty:
            raise StrategyError(f"no cash-market bhavcopy between {start} and {end}")
        all_days = sorted(df["day"].unique())
        self.days = all_days
        self.first = next((i for i, d in enumerate(all_days) if d >= start), len(all_days))
        names = sorted(df["symbol"].unique())
        if len(names) > 600:
            raise StrategyError(f"{len(names)} stocks: keep the universe under 600")
        self.cols = {s: i for i, s in enumerate(names)}
        r = pd.Index(all_days).get_indexer(df["day"])
        c = df["symbol"].map(self.cols).to_numpy()
        for k in ("open", "high", "low", "close", "volume"):
            a = np.full((len(names), len(all_days)), np.nan)
            a[c, r] = df[k].to_numpy(dtype=float)
            self.arr[k] = a
        from .bars import ffill
        self.arr["cf"] = ffill(self.arr["close"])

    def series(self, inst: Inst) -> Series | None:
        i = self.cols.get(inst.symbol)
        if i is None:
            return None
        s = Series.__new__(Series)
        s.o, s.h, s.l, s.c, s.v = (self.arr[k][i] for k in ("open", "high", "low", "close", "volume"))
        s.cf = self.arr["cf"][i]
        return s

    def bar_time(self, b: int) -> datetime:
        return datetime.combine(self.days[b], time(9, 15))

    def last_price(self, inst: Inst) -> float | None:
        i = self.cols.get(inst.symbol)
        if i is None:
            return None
        p = self.arr["cf"][i][self.i]
        return None if np.isnan(p) else float(p)

    def run(self, start: date, end: date) -> Result:
        from .api import DailyContext
        self._load(start, end)
        ctx = DailyContext(self)
        bench = None
        try:
            bench = self.store.index_daily(self.benchmark)
        except FileNotFoundError:
            pass
        rows = []
        self.call("on_start", ctx)
        prev = self.book.value(lambda _i: None)
        for i in range(self.first, len(self.days)):
            self.i, self.day = i, self.days[i]
            self.execute_orders(i)
            self.check_stops(i)
            self.strategy.on_bar(ctx)
            self.gbar += 1
            value = self.book.value(self.last_price)
            self.margin_peak = max(self.margin_peak, sum(abs(u) * (self.last_price(k) or 0) for k, u in self.book.pos.items()))
            rows.append({"day": self.day, "equity": value, "pnl": value - prev, "charges": self.book.charges_total,
                         "spot": float(bench["close"].get(self.day, np.nan)) if bench is not None else np.nan})
            prev = value
        self.call("on_end", ctx)
        if not rows:
            raise StrategyError(f"no trading days between {start} and {end}")
        daily = pd.DataFrame(rows).set_index("day")
        return Result(daily, self.book.fills, self.book.trips, self.logs,
                      {"dropped_orders": self.dropped, "margin_peak": round(self.margin_peak, 2),
                       "open_at_end": [str(i) for i in self.book.pos], "days": len(rows),
                       "stocks": len(self.cols)})


def _nan_last(x: np.ndarray) -> float:
    ok = x[~np.isnan(x)]
    return float(ok[-1]) if len(ok) else float("nan")
