"""Numbers from a run: returns, risk, trades, in-sample vs out-of-sample, and the combined-with check."""

from __future__ import annotations

import math
from datetime import date

import numpy as np
import pandas as pd

TRADING_DAYS = 252


def _r(x: float, n: int = 2) -> float | None:
    return None if x is None or (isinstance(x, float) and (math.isnan(x) or math.isinf(x))) else round(float(x), n)


def summary(daily: pd.DataFrame, trips: list[dict], capital: float) -> dict:
    """``daily``: index day, columns equity, pnl, charges (cumulative), spot."""
    if daily.empty:
        return {"days": 0}
    equity = pd.concat([pd.Series([capital]), daily["equity"].reset_index(drop=True)])
    rets = equity.pct_change().dropna()
    peak = equity.cummax()
    dd = equity / peak - 1
    dd_rupees = (equity - peak).min()
    under = (dd < 0).astype(int)
    longest = int(under.groupby((under == 0).cumsum()).sum().max()) if len(under) else 0
    first, last = daily.index[0], daily.index[-1]
    years = max((pd.Timestamp(last) - pd.Timestamp(first)).days / 365.25, 1 / 365.25)
    end_value = float(daily["equity"].iloc[-1])
    total = end_value - capital
    cagr = (end_value / capital) ** (1 / years) - 1 if end_value > 0 else -1.0
    std = rets.std()
    downside = rets[rets < 0].std()
    pnl = [t["pnl"] for t in trips]
    wins = [p for p in pnl if p > 0]
    losses = [p for p in pnl if p <= 0]
    spot = daily["spot"].dropna()
    charges = float(daily["charges"].iloc[-1])  # cumulative since the period's start
    gross = total + charges
    return {
        "from": str(first), "to": str(last), "days": int(len(daily)),
        "start_capital": _r(capital, 0), "end_equity": _r(end_value, 0), "net_pnl": _r(total, 0),
        "return_pct": _r(100 * total / capital), "cagr_pct": _r(100 * cagr),
        "sharpe": _r(math.sqrt(TRADING_DAYS) * rets.mean() / std) if std and std > 0 else None,
        "sortino": _r(math.sqrt(TRADING_DAYS) * rets.mean() / downside) if downside and downside > 0 else None,
        "max_drawdown_pct": _r(100 * dd.min()), "max_drawdown_rupees": _r(dd_rupees, 0),
        "longest_drawdown_days": longest,
        "trades": len(pnl), "win_rate_pct": _r(100 * len(wins) / len(pnl)) if pnl else None,
        "avg_win": _r(np.mean(wins), 0) if wins else None, "avg_loss": _r(np.mean(losses), 0) if losses else None,
        "profit_factor": _r(sum(wins) / -sum(losses)) if losses and sum(losses) < 0 else None,
        "expectancy_per_trade": _r(np.mean(pnl), 0) if pnl else None,
        "winning_days_pct": _r(100 * (daily["pnl"] > 0).mean()),
        "best_day": _r(daily["pnl"].max(), 0), "worst_day": _r(daily["pnl"].min(), 0),
        "charges": _r(charges, 0), "charges_pct_of_gross": _r(100 * charges / gross) if gross > 0 else None,
        "benchmark_return_pct": _r(100 * (spot.iloc[-1] / spot.iloc[0] - 1)) if len(spot) > 1 else None,
    }


def split(daily: pd.DataFrame, trips: list[dict], capital: float, oos_from: date | None) -> dict:
    """The whole run, and in-sample / out-of-sample when ``oos_from`` cuts it."""
    out = {"all": summary(daily, trips, capital)}
    if oos_from is None:
        return out
    cut = pd.Index(daily.index) >= oos_from
    if cut.all() or not cut.any():
        return out
    before, after = daily[~cut], daily[cut]
    start_after = float(before["equity"].iloc[-1])
    after = after.assign(charges=after["charges"] - float(before["charges"].iloc[-1]))
    t_in = [t for t in trips if t["closed"][:10] < oos_from.isoformat()]
    t_out = [t for t in trips if t["closed"][:10] >= oos_from.isoformat()]
    out["in_sample"] = summary(before, t_in, capital)
    out["out_of_sample"] = summary(after, t_out, start_after)
    return out


def combined(main: pd.DataFrame, other: pd.DataFrame, capital_main: float, capital_other: float) -> dict:
    """Two strategies on one capital pool (e.g. F&O + swing): keep the second only if the pool does no
    worse than the first alone on return, Sharpe and drawdown."""
    days = main.index.union(other.index)
    pnl = main["pnl"].reindex(days, fill_value=0.0) + other["pnl"].reindex(days, fill_value=0.0)
    cap = capital_main + capital_other
    pool = pd.DataFrame({"pnl": pnl, "equity": cap + pnl.cumsum(), "charges": 0.0,
                         "spot": main["spot"].reindex(days)}, index=days)
    alone = pd.DataFrame({"pnl": main["pnl"], "equity": cap + main["pnl"].cumsum(), "charges": 0.0,
                          "spot": main["spot"]}, index=main.index)
    a, c = summary(alone, [], cap), summary(pool, [], cap)
    def v(x, missing):
        return missing if x is None else x

    keep = (v(c["return_pct"], 0) >= v(a["return_pct"], 0) and v(c["sharpe"], -9) >= v(a["sharpe"], -9)
            and v(c["max_drawdown_pct"], 0) >= v(a["max_drawdown_pct"], 0))
    return {"alone": a, "combined": c, "keep_second": bool(keep),
            "rule": "the second strategy stays only if return, Sharpe and max drawdown are no worse on the same capital"}
