"""The market data on disk (``<root>/data``), read by the simulator and written by ``datasync``.

Layout (Parquet, zstd):
- ``options/<SYMBOL>/<YYYY-MM-DD>.parquet``  1-minute bars of every option of that expiry:
  ts (IST, naive), day, strike, right (CE/PE), open, high, low, close, volume (units), oi.
  ``lots.json`` (expiry → lot size, from the bhavcopy) and ``quality.json`` (expiry → check scores).
- ``index/<SYMBOL>.parquet``  1-minute index bars: ts, day, open, high, low, close.
- ``bhav/fo/<YYYY-MM-DD>.parquet`` and ``bhav/cm/<YYYY-MM-DD>.parquet``  NSE's daily bhavcopy, one file
  per trading day (F&O: kind IDO/IDF/STO/STF, symbol, expiry, strike, right, OHLC, last, settle,
  contracts, oi, lot; cash: symbol, series, OHLC, last, prev_close, volume). ``bhav/closed.json`` lists
  days NSE published nothing for (holidays), so they are never fetched again.

Market hours are 09:15-15:29 (375 one-minute bars); bars outside them are dropped on import.
"""

from __future__ import annotations

import json
from datetime import date
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd

OPEN_MINUTE = 9 * 60 + 15
BARS_A_DAY = 375  # 09:15 … 15:29
PRICE = ["open", "high", "low", "close"]


def minute_of(ts: pd.Series) -> pd.Series:
    """Bar number in the session (0 = 09:15) for timestamps."""
    return ts.dt.hour * 60 + ts.dt.minute - OPEN_MINUTE


def in_session(df: pd.DataFrame) -> pd.DataFrame:
    m = minute_of(df["ts"])
    return df[(m >= 0) & (m < BARS_A_DAY)]


SPLIT_DOWN, SPLIT_UP = -0.30, 0.45  # overnight jumps beyond these are corporate actions, not trading


def adjust_splits(df: pd.DataFrame) -> pd.DataFrame:
    """The bhavcopy's previous close is NOT adjusted for splits and bonuses (NESTLEIND's 1:10 split on 2024-01-05 shows
    as -90%). A day whose open is beyond -30% / +45% of the previous close is treated as a corporate action, and every
    earlier bar of that stock is scaled by open ÷ previous close (volume inversely), so returns are continuous."""
    df = df.sort_values(["symbol", "day"]).reset_index(drop=True)
    gap = df["open"] / df["prev_close"] - 1
    action = ((gap < SPLIT_DOWN) | (gap > SPLIT_UP)) & (df["prev_close"] > 0)
    ratio = np.where(action, df["open"] / df["prev_close"], 1.0)
    # factor for a bar = product of the ratios of all LATER actions of the same stock
    later = pd.Series(ratio, index=df.index).groupby(df["symbol"]).transform(lambda r: r[::-1].cumprod()[::-1].shift(-1).fillna(1.0))
    for k in PRICE:
        df[k] = df[k] * later
    df["volume"] = df["volume"] / later
    return df.drop(columns=["prev_close"])


class Store:
    def __init__(self, root: Path) -> None:
        self.root = Path(root)

    # ---------------------------------------------------------------- paths
    def options_dir(self, symbol: str) -> Path:
        return self.root / "options" / symbol.upper()

    def options_path(self, symbol: str, expiry: date) -> Path:
        return self.options_dir(symbol) / f"{expiry.isoformat()}.parquet"

    def index_path(self, symbol: str) -> Path:
        return self.root / "index" / f"{symbol.upper()}.parquet"

    def bhav_path(self, segment: str, day: date) -> Path:
        return self.root / "bhav" / segment / f"{day.isoformat()}.parquet"

    def _json(self, path: Path) -> dict:
        return json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}

    def lots(self, symbol: str) -> dict[str, int]:
        return self._json(self.options_dir(symbol) / "lots.json")

    def quality(self, symbol: str) -> dict[str, dict]:
        return self._json(self.options_dir(symbol) / "quality.json")

    def closed_days(self) -> set[str]:
        return set(self._json(self.root / "bhav" / "closed.json").get("days", []))

    # ---------------------------------------------------------------- options
    def expiries(self, symbol: str) -> list[date]:
        folder = self.options_dir(symbol)
        if not folder.is_dir():
            return []
        return sorted(date.fromisoformat(p.stem) for p in folder.glob("*.parquet"))

    @lru_cache(maxsize=6)
    def _expiry_frame(self, symbol: str, expiry: date) -> pd.DataFrame:
        df = pd.read_parquet(self.options_path(symbol, expiry))
        df["minute"] = minute_of(df["ts"]).astype("int16")
        return df

    @lru_cache(maxsize=6)
    def _fwd_frame(self, symbol: str, expiry: date) -> pd.DataFrame | None:
        path = self.options_dir(symbol) / "fwd" / f"{expiry.isoformat()}.parquet"
        return pd.read_parquet(path) if path.is_file() else None

    def forward_day(self, symbol: str, expiry: date, day: date) -> pd.DataFrame | None:
        """The forward per minute on ``day`` (minute, fwd), when Greeks are stored."""
        f = self._fwd_frame(symbol, expiry)
        return None if f is None else f[f["day"] == day.isoformat()]

    def options_day(self, symbol: str, expiry: date, day: date) -> pd.DataFrame:
        """That expiry's bars on ``day`` (empty when none)."""
        path = self.options_path(symbol, expiry)
        if not path.is_file():
            return pd.DataFrame(columns=["ts", "day", "strike", "right", *PRICE, "volume", "oi", "minute"])
        df = self._expiry_frame(symbol, expiry)
        return df[df["day"] == day.isoformat()]

    # ---------------------------------------------------------------- index
    @lru_cache(maxsize=4)
    def index(self, symbol: str) -> pd.DataFrame:
        path = self.index_path(symbol)
        if not path.is_file():
            raise FileNotFoundError(f"no 1-minute index data for {symbol} ({path})")
        df = pd.read_parquet(path)
        df["minute"] = minute_of(df["ts"]).astype("int16")
        return df

    def index_days(self, symbol: str, start: date, end: date) -> list[date]:
        days = self.index(symbol)["day"].unique()
        return sorted(date.fromisoformat(d) for d in days if start.isoformat() <= d <= end.isoformat())

    def index_day(self, symbol: str, day: date) -> pd.DataFrame:
        df = self.index(symbol)
        return df[df["day"] == day.isoformat()]

    @lru_cache(maxsize=4)
    def index_daily(self, symbol: str) -> pd.DataFrame:
        """Daily bars built from the 1-minute bars: day (date) → open, high, low, close."""
        g = self.index(symbol).groupby("day")
        out = pd.DataFrame({"open": g["open"].first(), "high": g["high"].max(), "low": g["low"].min(),
                            "close": g["close"].last()})
        out.index = [date.fromisoformat(d) for d in out.index]
        return out

    # ---------------------------------------------------------------- bhavcopy
    def bhav(self, segment: str, day: date) -> pd.DataFrame | None:
        path = self.bhav_path(segment, day)
        return pd.read_parquet(path) if path.is_file() else None

    def bhav_days(self, segment: str, start: date, end: date) -> list[date]:
        folder = self.root / "bhav" / segment
        if not folder.is_dir():
            return []
        days = (date.fromisoformat(p.stem) for p in folder.glob("*.parquet"))
        return sorted(d for d in days if start <= d <= end)

    def stocks_daily(self, start: date, end: date, symbols: list[str] | None = None) -> pd.DataFrame:
        """Cash-market daily bars (series EQ) between two days: day, symbol, open, high, low, close, volume,
        back-adjusted for splits and bonuses (``adjust_splits``)."""
        frames = []
        for day in self.bhav_days("cm", start, end):
            df = self.bhav("cm", day)
            df = df[df["series"] == "EQ"]
            if symbols:
                df = df[df["symbol"].isin(symbols)]
            frames.append(df.assign(day=day)[["day", "symbol", *PRICE, "prev_close", "volume"]])
        if not frames:
            return pd.DataFrame(columns=["day", "symbol", *PRICE, "volume"])
        return adjust_splits(pd.concat(frames, ignore_index=True))
