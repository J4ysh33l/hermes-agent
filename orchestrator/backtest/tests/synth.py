"""A small made-up market for the tests: NIFTY 1-minute bars and weekly options in the store's layout,
plus a cash-market bhavcopy. Prices are simple and deterministic, so fills can be checked by hand."""

from __future__ import annotations

import json
from datetime import date, datetime, timedelta
from pathlib import Path

import numpy as np
import pandas as pd

STRIKES = range(19500, 20550, 50)


def trading_days(start: date, n: int) -> list[date]:
    days, d = [], start
    while len(days) < n:
        if d.weekday() < 5:
            days.append(d)
        d += timedelta(days=1)
    return days


def spot_path(day_no: int) -> np.ndarray:
    """375 one-minute closes: a gentle drift and a sine wiggle, 20,000-ish."""
    t = np.arange(375)
    return 20000 + 15 * day_no + 40 * np.sin(t / 60 + day_no)


def write(root: Path, start: date = date(2025, 1, 6), n_days: int = 15, symbol: str = "NIFTY") -> list[date]:
    days = trading_days(start, n_days)
    expiries = sorted({d + timedelta(days=(3 - d.weekday()) % 7) for d in days})  # Thursdays
    idx_rows, opt_rows = [], {e: [] for e in expiries}
    for i, day in enumerate(days):
        closes = spot_path(i)
        opens = np.concatenate([[closes[0] - 2], closes[:-1]])
        ts = [datetime.combine(day, datetime.min.time()) + timedelta(hours=9, minutes=15 + m) for m in range(375)]
        idx_rows.append(pd.DataFrame({"ts": ts, "day": day.isoformat(), "open": opens, "high": np.maximum(opens, closes) + 1,
                                      "low": np.minimum(opens, closes) - 1, "close": closes}))
        for e in expiries:
            if e < day or (e - day).days > 10:
                continue
            left = (e - day).days + 1
            for k in STRIKES:
                for right in ("CE", "PE"):
                    intrinsic = np.maximum(closes - k, 0) if right == "CE" else np.maximum(k - closes, 0)
                    tv = 60 * left / 7 * np.exp(-abs(closes - k) / 400) * (1 - np.arange(375) / 375 / left / 2)
                    c = np.round(intrinsic + tv + 0.05, 2)
                    o = np.concatenate([[c[0]], c[:-1]])
                    opt_rows[e].append(pd.DataFrame({
                        "ts": ts, "day": day.isoformat(), "strike": float(k), "right": right, "open": o,
                        "high": np.maximum(o, c) + 0.5, "low": np.maximum(np.minimum(o, c) - 0.5, 0.05), "close": c,
                        "volume": 650, "oi": 10000}))
    (root / "index").mkdir(parents=True, exist_ok=True)
    pd.concat(idx_rows, ignore_index=True).to_parquet(root / "index" / f"{symbol}.parquet")
    folder = root / "options" / symbol
    folder.mkdir(parents=True, exist_ok=True)
    for e, rows in opt_rows.items():
        if rows:
            pd.concat(rows, ignore_index=True).to_parquet(folder / f"{e.isoformat()}.parquet")
    (folder / "lots.json").write_text(json.dumps({e.isoformat(): 75 for e in expiries}))
    # a cash-market bhavcopy for the swing tests: two stocks, one rising, one falling
    cm = root / "bhav" / "cm"
    cm.mkdir(parents=True, exist_ok=True)
    for i, day in enumerate(days):
        up, down = 100 + 2 * i, 200 - 3 * i
        pd.DataFrame({"symbol": ["UPCO", "DOWNCO"], "series": ["EQ", "EQ"], "open": [up - 1, down + 1],
                      "high": [up + 1, down + 2], "low": [up - 2, down - 1], "close": [up, down], "last": [up, down],
                      "prev_close": [up - 2, down + 3], "volume": [10000, 10000]}).to_parquet(cm / f"{day.isoformat()}.parquet")
    return days
