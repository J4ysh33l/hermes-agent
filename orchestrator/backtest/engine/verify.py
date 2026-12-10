"""How far imported 1-minute option data can be trusted: each contract-day rolled up to a daily bar and
compared with NSE's bhavcopy. Checked on 2026-12-10 for NIFTY (Dec 2024, Jun 2025, Jul 2026):
highs/lows/opens matched 95-99%, the last bar's close matched NSE's last traded price 94-100%, volumes
matched exactly (in units = lots × lot size) and the 41 strikes nearest the money were all there for
the nearest expiry.

NSE's F&O "close" is a last-half-hour average, so the check uses its last traded price instead.
Found on real data (Jun 2025): the 09:15 bar often misses NSE's opening print (NSE's high or low is then
its open; gaps of a few percent near the money). The rest of the day matches; ``open`` is reported on its
own, and strategies that act in the first minute are warned (``checks.after``).
"""

from __future__ import annotations

from datetime import date

import numpy as np
import pandas as pd

from .store import Store

NEAR_STRIKES = 20  # strikes either side of the money that intraday strategies use
NEAREST_DAYS = 7  # a contract is scored on the days it is the nearest weekly expiry (far months are sparse)


def _tol(a: pd.Series, b: pd.Series) -> np.ndarray:
    return ((a - b).abs() <= 0.05 + 0.005 * b.abs()).to_numpy()


def expiry(store: Store, symbol: str, exp: date, step: float = 50.0) -> dict:
    """Scores for one expiry file, on the days it is the nearest expiry: coverage of traded contracts (all,
    and the strikes near the money), the share of near-the-money contract-days whose high, low, open and
    last price match the bhavcopy, and the lot size NSE gives."""
    df = pd.read_parquet(store.options_path(symbol, exp))
    df = df.sort_values("ts")
    agg = df.groupby(["day", "strike", "right"]).agg(o=("open", "first"), h=("high", "max"), l=("low", "min"),
                                                     c=("close", "last")).reset_index()
    days, rows, lots = sorted(agg["day"].unique()), [], set()
    for d in days:
        if (exp - date.fromisoformat(d)).days > NEAREST_DAYS:
            continue
        b = store.bhav("fo", date.fromisoformat(d))
        if b is None:
            continue
        b = b[(b["symbol"] == symbol) & (b["kind"] == "IDO") & (b["expiry"] == exp.isoformat())]
        if "lot" in b and b["lot"].notna().any():
            lots.update(int(x) for x in b["lot"].dropna().unique())
        traded = b[b["contracts"] > 0]
        if traded.empty:
            continue
        mine = agg[agg["day"] == d]
        atm = float(traded.loc[traded["contracts"].idxmax(), "strike"])
        near = traded[(traded["strike"] - atm).abs() <= NEAR_STRIKES * step]
        m = near.merge(mine, on=["strike", "right"], how="left")
        hit = m.dropna(subset=["c"])
        found_all = traded.merge(mine, on=["strike", "right"]).shape[0]
        # NSE's day often opens with a print the 1-minute bars miss (its high or low is then the open):
        # judged apart, as the opening print, so the rest of the day is scored on its own
        spike_h = (hit["high"] == hit["open"]).to_numpy()
        spike_l = (hit["low"] == hit["open"]).to_numpy()
        rows.append({"day": d, "traded": len(traded), "found": found_all, "near": len(near), "near_found": len(hit),
                     "high": (_tol(hit["h"], hit["high"]) | spike_h).sum(), "low": (_tol(hit["l"], hit["low"]) | spike_l).sum(),
                     "open": _tol(hit["o"], hit["open"]).sum(), "last": _tol(hit["c"], hit["last"]).sum()})
    if not rows:
        return {"score": None, "checked_days": 0, "why": "no bhavcopy for its days (BSE contracts are not checked)"}
    t = pd.DataFrame(rows)
    found = max(int(t["near_found"].sum()), 1)  # price checks: the strikes near the money
    out = {
        "checked_days": len(t), "days": len(days),
        "coverage": round(t["found"].sum() / max(t["traded"].sum(), 1), 3),
        "near_coverage": round(t["near_found"].sum() / max(t["near"].sum(), 1), 3),
        "high": round(t["high"].sum() / found, 3), "low": round(t["low"].sum() / found, 3),
        "open": round(t["open"].sum() / found, 3), "last": round(t["last"].sum() / found, 3),
    }
    out["score"] = round(min(out["near_coverage"], (out["high"] + out["low"] + out["last"]) / 3), 3)
    if len(lots) == 1:
        out["lot"] = lots.pop()
    return out
