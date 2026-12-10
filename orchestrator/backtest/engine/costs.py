"""Charges, slippage, lot sizes and rough margin, from ``costs.yaml`` / ``lots.yaml`` (dated values)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any

import yaml

HERE = Path(__file__).resolve().parent


def _as_date(value: Any) -> date:
    return value if isinstance(value, date) else date.fromisoformat(str(value))


def dated(entries: Any, when: date) -> float:
    """The value in force on ``when`` from ``[{from, value}, ...]`` (a plain number is always in force)."""
    if not isinstance(entries, list):
        return float(entries)
    found = None
    for entry in sorted(entries, key=lambda e: _as_date(e["from"])):
        if _as_date(entry["from"]) <= when:
            found = entry["value"]
    if found is None:
        raise ValueError(f"no value in force on {when}")
    return float(found)


@dataclass(frozen=True)
class Fill:
    """One executed order, before charges: ``kind`` is OPT, FUT or STK; ``qty`` units (signed: + buy)."""
    kind: str
    qty: int
    price: float
    when: date


class Costs:
    def __init__(self, table: dict[str, Any] | None = None, lots: dict[str, Any] | None = None) -> None:
        self.t = table or yaml.safe_load((HERE / "costs.yaml").read_text(encoding="utf-8"))
        self.lots = lots if lots is not None else yaml.safe_load((HERE / "lots.yaml").read_text(encoding="utf-8"))

    def lot_size(self, symbol: str, expiry: date, known: dict[str, int] | None = None) -> int:
        """``known``: lots recorded from the data per expiry (ISO date → lot), which win over the table."""
        if known and expiry.isoformat() in known:
            return int(known[expiry.isoformat()])
        if symbol not in self.lots:
            raise ValueError(f"no lot size for {symbol}; add it to lots.yaml")
        return int(dated(self.lots[symbol], expiry))

    def slip(self, kind: str, price: float) -> float:
        """Rupees a unit lost to slippage on one side."""
        s = self.t["slippage"][{"OPT": "options", "FUT": "futures"}.get(kind, "equity")]
        return max(float(s["min"]), abs(price) * float(s["pct"]) / 100)

    def charges(self, fill: Fill) -> float:
        """Every charge on one fill, in rupees (brokerage, STT, exchange, SEBI, stamp, GST, DP)."""
        t, d = self.t, fill.when
        turnover = abs(fill.qty) * fill.price
        buy = fill.qty > 0
        if fill.kind == "OPT":
            brokerage = dated(t["brokerage"]["options"], d)
            stt = 0.0 if buy else turnover * dated(t["stt"]["option_sell_premium"], d)
            exchange = turnover * dated(t["exchange"]["options_premium"], d)
            stamp = turnover * dated(t["stamp_buy"]["options"], d) if buy else 0.0
            dp = 0.0
        elif fill.kind == "FUT":
            brokerage = dated(t["brokerage"]["futures"], d)
            stt = 0.0 if buy else turnover * dated(t["stt"]["futures_sell"], d)
            exchange = turnover * dated(t["exchange"]["futures"], d)
            stamp = turnover * dated(t["stamp_buy"]["futures"], d) if buy else 0.0
            dp = 0.0
        else:  # STK: delivery (swing)
            brokerage = dated(t["brokerage"]["equity_delivery"], d)
            stt = turnover * dated(t["stt"]["equity_delivery"], d)
            exchange = turnover * dated(t["exchange"]["equity"], d)
            stamp = turnover * dated(t["stamp_buy"]["equity_delivery"], d) if buy else 0.0
            dp = 0.0 if buy else dated(t["dp_charge_per_sell"], d)
        sebi = turnover * dated(t["sebi_per_crore"], d) / 1e7
        gst = (brokerage + exchange + sebi) * dated(t["gst"], d)
        return round(brokerage + stt + exchange + sebi + stamp + gst + dp, 4)

    def exercise_stt(self, intrinsic_value: float, when: date) -> float:
        """STT on a long in-the-money option settled at expiry (on its intrinsic value)."""
        return intrinsic_value * dated(self.t["stt"]["option_exercise_intrinsic"], when)

    def margin(self, kind: str, qty: int, price: float, underlying: float) -> float:
        """Rough blocked margin: short options and futures by notional, long options by premium."""
        m = self.t["margin"]
        if kind == "OPT":
            return abs(qty) * underlying * float(m["short_option_pct_of_notional"]) if qty < 0 else abs(qty) * price
        if kind == "FUT":
            return abs(qty) * price * float(m["futures_pct_of_notional"])
        return abs(qty) * price
