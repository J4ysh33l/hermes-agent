"""Implied volatility and Greeks for every option bar, computed once on import and stored next to the prices.

Model: Black-76 on the forward, which is how NSE-style IVs are quoted for index options:
- the forward F for each minute comes from the market itself, by put-call parity at the strike where the call and
  put prices are closest (F = K + (C - P)·e^(rT)), so dividends and the futures basis are built in;
- time to expiry runs in calendar minutes to 15:30 on expiry day; r = 6.5% (the discount over a weekly option's life
  is < 0.2% and barely moves IV);
- IV by bisection (0.5% to 500%); a price at or below intrinsic value has no IV (NaN), so its Greeks are NaN too.

Stored per bar as scaled whole numbers (half the disk of floats): ``iv`` (annual, ×10,000: 1500 = 15%), ``delta``
(×10,000), ``gamma`` (×1,000,000), ``theta`` (paise per unit per calendar day, negative for a long option) and
``vega`` (paise per unit per 1 point of IV). ``fwd`` (the forward, one per minute) goes to a small side file
``options/<SYMBOL>/fwd/<expiry>.parquet``. ``decode`` turns them back into floats; multiply by the lot size for a lot.
"""

from __future__ import annotations

import math
from datetime import date

import numpy as np
import pandas as pd

RATE = 0.065
YEAR_MIN = 365 * 1440
COLUMNS = ("iv", "delta", "gamma", "theta", "vega")
SCALE = {"iv": 1e4, "delta": 1e4, "gamma": 1e6, "theta": 100.0, "vega": 100.0}
VERSION = 2  # bump when the method changes: stored Greeks of an older version are recomputed


def ncdf(x: np.ndarray) -> np.ndarray:
    """Standard normal CDF (Abramowitz & Stegun 7.1.26 erf; error < 1.5e-7)."""
    z = np.abs(x) / math.sqrt(2)
    t = 1 / (1 + 0.3275911 * z)
    erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * np.exp(-z * z)
    return 0.5 * (1 + np.sign(x) * erf)


def npdf(x: np.ndarray) -> np.ndarray:
    return np.exp(-0.5 * x * x) / math.sqrt(2 * math.pi)


def _d1(F, K, T, s):
    v = s * np.sqrt(T)
    return (np.log(F / K) + 0.5 * v * v) / v, v


def price(F, K, T, s, call):
    """Black-76 price (discounted at RATE)."""
    T = np.maximum(T, 1e-10)
    d1, v = _d1(F, K, T, s)
    d2 = d1 - v
    df = np.exp(-RATE * T)
    c = df * (F * ncdf(d1) - K * ncdf(d2))
    return np.where(call, c, c - df * (F - K))


def implied(F, K, T, p, call, iterations: int = 64):
    """IV by bisection; NaN where the price is at or below intrinsic (or the inputs are missing)."""
    F, K, T, p = (np.asarray(x, dtype=float) for x in (F, K, T, p))
    call = np.asarray(call, dtype=bool)
    lo, hi = np.full(F.shape, 0.005), np.full(F.shape, 5.0)
    for _ in range(iterations):
        mid = (lo + hi) / 2
        up = price(F, K, T, mid, call) > p
        hi = np.where(up, mid, hi)
        lo = np.where(up, lo, mid)
    iv = (lo + hi) / 2
    df = np.exp(-RATE * np.maximum(T, 0))
    intrinsic = df * np.where(call, np.maximum(F - K, 0), np.maximum(K - F, 0))
    ok = (p > intrinsic + 0.025) & (T > 0) & np.isfinite(F) & (F > 0) & (iv < 4.99)
    return np.where(ok, iv, np.nan)


def greeks(F, K, T, s, call) -> dict[str, np.ndarray]:
    T = np.maximum(T, 1e-10)
    d1, v = _d1(F, K, T, s)
    df = np.exp(-RATE * T)
    nd1 = npdf(d1)
    delta = df * np.where(call, ncdf(d1), ncdf(d1) - 1)
    gamma = df * nd1 / (F * v)
    vega = df * F * nd1 * np.sqrt(T) / 100
    common = -df * F * nd1 * s / (2 * np.sqrt(T))
    theta_c = common + RATE * price(F, K, T, s, True)
    theta_p = common + RATE * price(F, K, T, s, False)
    theta = np.where(call, theta_c, theta_p) / 365
    return {"delta": delta, "gamma": gamma, "theta": theta, "vega": vega}


def forwards(df: pd.DataFrame) -> pd.Series:
    """The forward for each (day, minute) from put-call parity at the strike where call and put prices are closest
    (prices carried forward within the day, so a strike that didn't trade this minute still counts)."""
    out = []
    for day, g in df.groupby("day", sort=False):
        piv = g.pivot_table(index="minute", columns=["right", "strike"], values="close", aggfunc="last")
        piv = piv.reindex(range(int(piv.index.min()), int(piv.index.max()) + 1)).ffill()
        if "CE" not in piv.columns.get_level_values(0) or "PE" not in piv.columns.get_level_values(0):
            continue
        c, p = piv["CE"], piv["PE"]
        strikes = c.columns.intersection(p.columns)
        if not len(strikes):
            continue
        c, p = c[strikes].to_numpy(), p[strikes].to_numpy()
        gap = np.abs(c - p)
        gap[np.isnan(gap)] = np.inf
        j = gap.argmin(axis=1)
        rows = np.arange(len(j))
        k = np.asarray(strikes, dtype=float)[j]
        cp = c[rows, j] - p[rows, j]
        out.append(pd.DataFrame({"day": day, "minute": piv.index.to_numpy(), "k": k, "cp": cp}))
    if not out:
        return pd.Series(dtype=float)
    f = pd.concat(out, ignore_index=True)
    return f.set_index(["day", "minute"])[["k", "cp"]]


def add(df: pd.DataFrame, expiry: date) -> tuple[pd.DataFrame, pd.DataFrame]:
    """(``df`` with the scaled Greeks columns, the forward per day and minute) for one expiry's bars."""
    df = df.drop(columns=[c for c in COLUMNS if c in df], errors="ignore").copy()
    minute = (df["ts"].dt.hour * 60 + df["ts"].dt.minute - 555).astype(int)
    df["minute"] = minute
    fw = forwards(df)
    expiry_ts = pd.Timestamp(expiry) + pd.Timedelta(hours=15, minutes=30)
    T = ((expiry_ts - df["ts"]).dt.total_seconds() / 60 / YEAR_MIN).to_numpy()
    if len(fw):
        joined = fw.reindex(pd.MultiIndex.from_arrays([df["day"], df["minute"]]))
        F = joined["k"].to_numpy() + joined["cp"].to_numpy() * np.exp(RATE * np.maximum(T, 0))
        fwd = fw.reset_index()
        t_f = ((expiry_ts - pd.to_datetime(fwd["day"]) - pd.to_timedelta(555 + fwd["minute"], unit="min"))
               .dt.total_seconds() / 60 / YEAR_MIN).to_numpy()
        fwd = pd.DataFrame({"day": fwd["day"], "minute": fwd["minute"].astype("int16"),
                            "fwd": (fwd["k"] + fwd["cp"] * np.exp(RATE * np.maximum(t_f, 0))).round(2)})
    else:
        F = np.full(len(df), np.nan)
        fwd = pd.DataFrame(columns=["day", "minute", "fwd"])
    K = df["strike"].to_numpy(dtype=float)
    call = (df["right"] == "CE").to_numpy()
    iv = implied(F, K, T, df["close"].to_numpy(dtype=float), call)
    g = greeks(F, K, T, np.where(np.isnan(iv), 0.2, iv), call)
    g["iv"] = iv
    for name in COLUMNS:
        values = np.where(np.isnan(iv), np.nan, g[name]) * SCALE[name]
        df[name] = pd.array(np.round(values), dtype="Int32")
    return df.drop(columns=["minute"]), fwd


def decode(df: pd.DataFrame, name: str) -> np.ndarray:
    """A stored Greeks column as floats (NaN where missing)."""
    return df[name].to_numpy(dtype=float, na_value=np.nan) / SCALE[name]
