"""The chart: equity against the benchmark (both rebased to the capital), drawdown underneath, and the
out-of-sample start marked."""

from __future__ import annotations

from datetime import date
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import pandas as pd  # noqa: E402


def chart(daily: pd.DataFrame, capital: float, title: str, out: Path, oos_from: date | None = None,
          benchmark: str = "NIFTY") -> Path:
    eq = daily["equity"]
    x = pd.to_datetime(pd.Index(daily.index))
    fig, (top, bottom) = plt.subplots(2, 1, figsize=(10, 6.2), sharex=True,
                                      gridspec_kw={"height_ratios": [3, 1]}, dpi=110)
    top.plot(x, eq.values / 1e5, color="#1f6feb", lw=1.6, label="Strategy")
    spot = daily["spot"].astype(float)
    if spot.notna().sum() > 1:
        first = spot.dropna().iloc[0]
        top.plot(x, (capital * spot / first).values / 1e5, color="#8b949e", lw=1.1, label=f"{benchmark} (same capital)")
    top.axhline(capital / 1e5, color="#d0d7de", lw=0.8)
    top.set_ylabel("₹ lakh")
    top.set_title(title[:90], fontsize=11)
    top.legend(loc="upper left", fontsize=8, frameon=False)
    dd = 100 * (eq / eq.cummax().clip(lower=capital) - 1)
    bottom.fill_between(x, dd.values, 0, color="#cf222e", alpha=0.35, lw=0)
    bottom.set_ylabel("Drawdown %")
    if oos_from is not None:
        for ax in (top, bottom):
            ax.axvline(pd.Timestamp(oos_from), color="#9a6700", ls="--", lw=1)
        top.text(pd.Timestamp(oos_from), top.get_ylim()[1], " out-of-sample →", va="top", fontsize=8, color="#9a6700")
    for ax in (top, bottom):
        ax.grid(alpha=0.25)
        ax.spines[["top", "right"]].set_visible(False)
    fig.tight_layout()
    fig.savefig(out)
    plt.close(fig)
    return out
