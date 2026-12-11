"""One-minute arrays → bars of k minutes, and the arrays a day of one instrument needs."""

from __future__ import annotations

import numpy as np

from .store import BARS_A_DAY

TIMEFRAMES = {"1min": 1, "2min": 2, "3min": 3, "5min": 5, "10min": 10, "15min": 15, "25min": 25, "75min": 75}


def _first(x: np.ndarray) -> np.ndarray:
    ok = ~np.isnan(x)
    i = ok.argmax(axis=-1)
    out = np.take_along_axis(x, i[..., None], axis=-1)[..., 0]
    return np.where(ok.any(axis=-1), out, np.nan)


def _last(x: np.ndarray) -> np.ndarray:
    return _first(x[..., ::-1])


def bucket(o: np.ndarray, h: np.ndarray, l: np.ndarray, c: np.ndarray, v: np.ndarray, k: int):
    """Arrays shaped (..., 375) → (..., ceil(375/k)) bars: first open, max high, min low, last close, sum volume."""
    if k == 1:
        return o, h, l, c, v
    n = -(-BARS_A_DAY // k)
    pad = n * k - BARS_A_DAY

    def shaped(x):
        x = np.concatenate([x, np.full(x.shape[:-1] + (pad,), np.nan)], axis=-1) if pad else x
        return x.reshape(x.shape[:-1] + (n, k))

    with np.errstate(all="ignore"), _quiet():
        return (_first(shaped(o)), np.nanmax(shaped(h), axis=-1), np.nanmin(shaped(l), axis=-1),
                _last(shaped(c)), np.nansum(shaped(v), axis=-1))


def ffill(x: np.ndarray) -> np.ndarray:
    """Forward-fill NaNs along the last axis (a price is known from its last trade)."""
    ok = ~np.isnan(x)
    idx = np.where(ok, np.arange(x.shape[-1]), 0)
    np.maximum.accumulate(idx, axis=-1, out=idx)
    out = np.take_along_axis(x, idx, axis=-1)
    seen = np.maximum.accumulate(ok, axis=-1)
    return np.where(seen, out, np.nan)


class _quiet:
    """Silences numpy's all-NaN warnings while bucketing (an empty bar is expected, not an error)."""

    def __enter__(self):
        import warnings
        self._w = warnings.catch_warnings()
        self._w.__enter__()
        warnings.simplefilter("ignore", RuntimeWarning)

    def __exit__(self, *exc):
        self._w.__exit__(*exc)


class Series:
    """One instrument's bars for one day (or one instrument's daily bars): o, h, l, c, v and the
    forward-filled close."""

    __slots__ = ("o", "h", "l", "c", "v", "cf")

    def __init__(self, o, h, l, c, v) -> None:
        self.o, self.h, self.l, self.c, self.v = o, h, l, c, v
        self.cf = ffill(c)
