"""Momentum swing in NSE stocks: the ready-made strategy (no AI writes it). The same rules for the backtest, for the
monthly signals and for the paper portfolio, so what you are told to trade is exactly what was tested.

Rules (the setting that held up in the 2026-12-11 sweep, every variant profitable in 2024-26):
- universe on each rebalance: the ``universe`` most traded stocks by median daily traded value over 120 days (point in
  time, no survivorship bias), series EQ, price ≥ ₹50, ≥ 260 days of history, annual volatility ≥ 12% (ETFs, liquid
  and gold funds trade in series EQ too; with a risk-adjusted score a liquid fund would rank first);
- score: return over ``lookback`` days (skipping the last ``skip``), divided by its volatility when score = risk_adj;
- hold the top ``holdings`` with a positive score, equal rupees, whole shares (a stock priced above its slot is
  skipped); rebalance on the first trading day of each month at the open;
- trend filter: only invested while NIFTY closed above its ``filter`` average (sma100 / sma200) the day before;
  otherwise everything is sold and kept in cash.
Prices: the bhavcopy, with splits and bonuses removed (an overnight jump beyond -30% / +45% of the previous close is a
corporate action, ``store.adjust_splits``). Costs: STT 0.1% each side, stamp 0.015% on buys, NSE + GST, SEBI,
₹15.93 DP per stock sold, slippage 0.1% a side. Before tax (short-term gains are taxed at 20%).
"""

from __future__ import annotations

import math
import re
from dataclasses import asdict, dataclass
from datetime import date, timedelta

import numpy as np
import pandas as pd

from .store import SPLIT_DOWN, SPLIT_UP, Store

BUY_COST = 0.001 + 0.00015 + 0.0000297 * 1.18 + 0.000001 + 0.001
SELL_COST = 0.001 + 0.0000297 * 1.18 + 0.000001 + 0.001
DP = 15.93
FUND = re.compile(r"(BEES|ETF|IETF|LIQUID|CASE)$|^LIQUID|ETF")  # exchange-traded funds trade in series EQ too


@dataclass(frozen=True)
class Params:
    capital: float = 250000
    universe: int = 100
    lookback: int = 252
    skip: int = 0
    holdings: int = 10
    filter: str = "sma200"  # sma100 / sma200 / none
    score: str = "risk_adj"  # risk_adj / raw
    min_price: float = 50
    min_history: int = 260
    value_days: int = 120
    min_vol: float = 0.12  # annual volatility: below it the instrument is an ETF / liquid or gold fund, not a stock

    @classmethod
    def of(cls, raw: dict | None) -> "Params":
        raw = raw or {}
        known = {k: raw[k] for k in cls.__dataclass_fields__ if k in raw}
        p = cls(**known)
        if p.filter not in ("sma100", "sma200", "none") or p.score not in ("risk_adj", "raw"):
            raise ValueError("filter: sma100 / sma200 / none; score: risk_adj / raw")
        if not (1 <= p.holdings <= 30 and 20 <= p.universe <= 500 and 20 <= p.lookback <= 400):
            raise ValueError("holdings 1-30, universe 20-500, lookback 20-400")
        return p


# ------------------------------------------------------------------------------------------------- data
def panel(store: Store, start: date, end: date) -> dict[str, pd.DataFrame]:
    """Day × symbol frames: open, close (raw), gap and intraday returns (split-adjusted), traded value, history."""
    frames = []
    for d in store.bhav_days("cm", start, end):
        df = store.bhav("cm", d)
        df = df[df["series"] == "EQ"][["symbol", "open", "close", "prev_close", "volume"]]
        frames.append(df.assign(day=pd.Timestamp(d)))
    if not frames:
        raise ValueError(f"no cash-market bhavcopy between {start} and {end}")
    df = pd.concat(frames, ignore_index=True)
    piv = {k: df.pivot_table(index="day", columns="symbol", values=k, aggfunc="last") for k in ("open", "close", "prev_close", "volume")}
    gap = (piv["open"] / piv["prev_close"] - 1).where(piv["prev_close"] > 0)
    action = (gap < SPLIT_DOWN) | (gap > SPLIT_UP)
    out = {"open": piv["open"], "close": piv["close"], "action": action,
           "ratio": (piv["open"] / piv["prev_close"]).where(action),
           "gap": gap.mask(action, 0.0), "intraday": (piv["close"] / piv["open"] - 1).where(piv["open"] > 0)}
    out["ret"] = (1 + out["gap"]) * (1 + out["intraday"]) - 1
    out["adj"] = (1 + out["ret"].fillna(0)).cumprod()
    out["value"] = (piv["close"] * piv["volume"]).rolling(120, min_periods=60).median()
    out["hist"] = piv["close"].notna().cumsum()
    return out


def nifty_closes(store: Store, start: date, end: date) -> pd.Series:
    """NIFTY 50 daily closes: NSE's daily index file (bhav/idx), else the stored 1-minute index."""
    days = store.bhav_days("idx", start, end)
    if days:
        vals = {}
        for d in days:
            df = store.bhav("idx", d)
            row = df[df["symbol"].str.upper() == "NIFTY 50"]
            if len(row):
                vals[pd.Timestamp(d)] = float(row["close"].iloc[0])
        if vals:
            return pd.Series(vals).sort_index()
    daily = store.index_daily("NIFTY")
    s = daily["close"]
    s.index = pd.to_datetime(s.index)
    return s[(s.index >= pd.Timestamp(start)) & (s.index <= pd.Timestamp(end))]


# ------------------------------------------------------------------------------------------------- the rules
def scores(P: dict, p: Params) -> pd.DataFrame:
    adj = P["adj"]
    mom = adj.shift(p.skip) / adj.shift(p.skip + p.lookback) - 1
    if p.score == "risk_adj":
        mom = mom / P["ret"].rolling(p.lookback).std()
    return mom


def market_ok(nifty: pd.Series, p: Params, day) -> bool:
    if p.filter == "none":
        return True
    n = int(p.filter[3:])
    upto = nifty[nifty.index <= day]
    if len(upto) < n:
        return False
    return bool(upto.iloc[-1] > upto.iloc[-n:].mean())


def pick(P: dict, sc: pd.DataFrame, nifty: pd.Series, p: Params, as_of, slot: float) -> tuple[list[str], dict]:
    """The stocks to hold after the close of ``as_of`` (a day in the panel), and why."""
    if not market_ok(nifty, p, as_of):
        return [], {"market": "NIFTY below its " + p.filter[3:] + "-day average: cash"}
    value = P["value"].loc[as_of]
    vol = P["ret"].loc[:as_of].tail(p.lookback).std() * math.sqrt(252)
    stock = pd.Series([not FUND.search(str(c)) for c in value.index], index=value.index)
    eligible = value[(P["hist"].loc[as_of] >= p.min_history) & (P["close"].loc[as_of] >= p.min_price) & (vol >= p.min_vol)
                     & stock]
    uni = eligible.nlargest(p.universe).index
    ranked = sc.loc[as_of, uni].dropna().sort_values(ascending=False)
    ranked = ranked[ranked > 0]
    want = []
    for sym in ranked.index:
        if len(want) >= p.holdings:
            break
        if P["close"].at[as_of, sym] <= slot:
            want.append(sym)
    return want, {"market": "NIFTY above its " + p.filter[3:] + "-day average" if p.filter != "none" else "no filter",
                  "scores": {s: round(float(ranked[s]), 3) for s in want}}


def first_days_of_month(days: pd.DatetimeIndex) -> set:
    s = pd.Series(days, index=days)
    return set(s.groupby(s.dt.to_period("M")).min())


# ------------------------------------------------------------------------------------------------- backtest
def backtest(store: Store, p: Params, start: date, end: date) -> dict:
    """The rules over history: daily equity, trades, and the numbers (with NIFTY over the same days)."""
    warm = timedelta(days=int((p.lookback + p.value_days + 60) * 1.5))
    P = panel(store, start - warm, end)
    nifty = nifty_closes(store, start - warm, end)
    sc = scores(P, p)
    days = P["close"].index
    rb = {d for d in first_days_of_month(days) if d >= pd.Timestamp(start)}  # a mid-month start waits for the next 1st
    cash, hold, cost_of, trades, eq = p.capital, {}, {}, [], []
    gap, intra, op = P["gap"], P["intraday"], P["open"]
    for i, d in enumerate(days):
        if d < pd.Timestamp(start):
            continue
        for sym in hold:
            g = gap.at[d, sym]
            hold[sym] *= 1 + (0 if pd.isna(g) else g)
        if d in rb and i:
            total = cash + sum(hold.values())
            want, _ = pick(P, sc, nifty, p, days[i - 1], total / p.holdings)
            for sym in [s for s in hold if s not in want]:
                v = hold.pop(sym)
                cash += v * (1 - SELL_COST) - DP
                trades.append({"day": d.date().isoformat(), "symbol": sym, "pnl": v * (1 - SELL_COST) - DP - cost_of.pop(sym)})
            new = [s for s in want if s not in hold and not pd.isna(op.at[d, s])]
            if new:
                slot = min((cash + sum(hold.values())) / p.holdings, cash / len(new))
                for sym in new:
                    px = op.at[d, sym]
                    shares = math.floor(slot / (px * (1 + BUY_COST)))
                    if shares > 0:
                        cash -= shares * px * (1 + BUY_COST)
                        hold[sym], cost_of[sym] = shares * px, shares * px * (1 + BUY_COST)
        for sym in hold:
            r = intra.at[d, sym]
            hold[sym] *= 1 + (0 if pd.isna(r) else r)
        eq.append((d, cash + sum(hold.values())))
    equity = pd.Series(dict(eq))
    n = nifty.reindex(equity.index).ffill()
    return {"equity": equity, "nifty": n, "trades": trades, "stats": stats(equity, trades), "nifty_stats": stats(n * p.capital / n.iloc[0], [])}


def stats(equity: pd.Series, trades: list[dict]) -> dict:
    r = equity.pct_change().dropna()
    yrs = max((equity.index[-1] - equity.index[0]).days / 365.25, 1 / 365)
    t = np.array([x["pnl"] for x in trades])
    w, lo = t[t > 0], t[t <= 0]
    return {"from": str(equity.index[0].date()), "to": str(equity.index[-1].date()), "start": round(float(equity.iloc[0])),
            "end": round(float(equity.iloc[-1])), "cagr_pct": round(100 * ((equity.iloc[-1] / equity.iloc[0]) ** (1 / yrs) - 1), 2),
            "sharpe": round(float(r.mean() / r.std() * math.sqrt(252)), 2) if r.std() > 0 else None,
            "max_drawdown_pct": round(float(100 * (equity / equity.cummax() - 1).min()), 2), "trades": int(len(t)),
            "win_rate_pct": round(100 * len(w) / len(t), 1) if len(t) else None,
            "rr": round(float(w.mean() / -lo.mean()), 2) if len(w) and len(lo) and lo.mean() < 0 else None,
            "profit_factor": round(float(w.sum() / -lo.sum()), 2) if len(lo) and lo.sum() < 0 else None}


# ------------------------------------------------------------------------------------------------- paper portfolio
def new_state(p: Params, today: date) -> dict:
    return {"params": asdict(p), "started": today.isoformat(), "cash": p.capital, "holdings": {}, "pending": None,
            "processed": None, "rebalanced": None, "history": [], "trades": []}


def paper(store: Store, state: dict, today: date) -> dict:
    """Bring the paper portfolio up to the last stored day and, on the first weekday of a new month, give the orders
    for today's open. Returns {"signals": [...] or None, "note": ..., "value": ...}; ``state`` is updated in place.

    Fills are recorded once the day's bhavcopy (its open) is stored: an order given for a day fills at that day's open,
    or the next trading day's when the exchange was closed."""
    p = Params.of(state["params"])
    warm = timedelta(days=int((p.lookback + p.value_days + 60) * 1.5))
    yday = today - timedelta(days=1)  # never today's prices: the orders are for today's open
    P = panel(store, today - warm, yday)
    nifty = nifty_closes(store, today - warm, yday)
    days = P["close"].index
    last = days[-1]
    since = pd.Timestamp(state["processed"]) if state["processed"] else pd.Timestamp(state["started"]) - timedelta(days=1)
    for d in days[days > since]:
        pend = state["pending"]
        if pend and pd.Timestamp(pend["for"]) <= d:
            _fill(state, P, d, pend)
            state["pending"] = None
        for sym, h in state["holdings"].items():  # splits and bonuses: more shares, same value
            if bool(P["action"].at[d, sym]) if sym in P["action"].columns else False:
                ratio = float(P["ratio"].at[d, sym])
                h["shares"] = round(h["shares"] / ratio)
        value = state["cash"] + sum(h["shares"] * _close(P, d, s) for s, h in state["holdings"].items())
        state["history"].append([d.date().isoformat(), round(value, 2), float(nifty.get(d, np.nan))])
        state["processed"] = d.date().isoformat()
    out = {"signals": None, "value": _value(state, P, last), "as_of": last.date().isoformat()}
    month = today.strftime("%Y-%m")
    new_month = last.strftime("%Y-%m") < month  # yesterday's close was last month: today is the month's first trading day
    due = state["rebalanced"] != month and (new_month or state["rebalanced"] is not None)  # a fresh start waits for a 1st
    if today.weekday() < 5 and due and today > last.date() and not state["pending"]:
        total = _value(state, P, last)
        want, why = pick(P, scores(P, p), nifty, p, last, total / p.holdings)
        sells = [s for s in state["holdings"] if s not in want]
        buys = [s for s in want if s not in state["holdings"]]
        slot = total / p.holdings
        plan = {"for": today.isoformat(), "sell": sells, "buy": buys, "slot": round(slot, 2)}
        state["pending"], state["rebalanced"] = plan, month
        out["signals"] = {"for": today.isoformat(), "based_on": last.date().isoformat(), "why": why,
                          "sell": [{"symbol": s, "shares": state["holdings"][s]["shares"],
                                    "last": _close(P, last, s)} for s in sells],
                          "buy": [{"symbol": s, "approx_shares": math.floor(slot / (_close(P, last, s) * (1 + BUY_COST))),
                                   "last": _close(P, last, s)} for s in buys],
                          "keep": [s for s in want if s in state["holdings"]]}
    return out


def _close(P, d, sym) -> float:
    s = P["close"][sym].loc[:d].dropna() if sym in P["close"].columns else pd.Series(dtype=float)
    return float(s.iloc[-1]) if len(s) else 0.0


def _open(P, d, sym) -> float:
    if sym in P["open"].columns and not pd.isna(P["open"].at[d, sym]):
        return float(P["open"].at[d, sym])
    return _close(P, d, sym)


def _value(state, P, d) -> float:
    return round(state["cash"] + sum(h["shares"] * _close(P, d, s) for s, h in state["holdings"].items()), 2)


def _fill(state, P, d, plan) -> None:
    for sym in plan["sell"]:
        h = state["holdings"].pop(sym, None)
        if h is None:
            continue
        px = P["open"].at[d, sym] if sym in P["open"].columns and not pd.isna(P["open"].at[d, sym]) else _close(P, d, sym)
        got = h["shares"] * px * (1 - SELL_COST) - DP
        state["cash"] += got
        state["trades"].append({"day": d.date().isoformat(), "symbol": sym, "side": "sell", "shares": h["shares"],
                                "price": round(float(px), 2), "pnl": round(got - h["cost"], 2)})
    room = [s for s in plan["buy"] if s in P["open"].columns and not pd.isna(P["open"].at[d, s])]
    if not room:
        return
    # equal slots of the portfolio's value at this open (as the backtest sizes them)
    at_open = state["cash"] + sum(h["shares"] * _open(P, d, s) for s, h in state["holdings"].items())
    slot = min(at_open / Params.of(state["params"]).holdings, state["cash"] / len(room))
    for sym in room:
        px = float(P["open"].at[d, sym])
        shares = math.floor(slot / (px * (1 + BUY_COST)))
        if shares <= 0:
            continue
        cost = shares * px * (1 + BUY_COST)
        state["cash"] -= cost
        state["holdings"][sym] = {"shares": shares, "cost": round(cost, 2), "since": d.date().isoformat()}
        state["trades"].append({"day": d.date().isoformat(), "symbol": sym, "side": "buy", "shares": shares,
                                "price": round(px, 2)})
