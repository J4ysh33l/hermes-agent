"""Cash, positions, fills and round trips: the accounting both simulators share."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime
from typing import NamedTuple

from .costs import Costs, Fill


class Inst(NamedTuple):
    """An instrument: kind OPT (index option), STK (stock) or IDX (index, price only)."""
    kind: str
    symbol: str
    expiry: date | None = None
    strike: float | None = None
    right: str | None = None  # CE / PE

    def __str__(self) -> str:
        if self.kind == "OPT":
            return f"{self.symbol} {self.expiry:%d%b%y} {self.strike:g} {self.right}"
        return self.symbol


@dataclass
class Trip:
    """One round trip in an instrument: from flat to flat."""
    inst: Inst
    opened: datetime
    side: int  # +1 long, -1 short
    max_units: int = 0
    cash: float = 0.0  # money in and out, charges included
    charges: float = 0.0
    tags: set = field(default_factory=set)


class Book:
    def __init__(self, capital: float, costs: Costs) -> None:
        self.capital = float(capital)
        self.cash = float(capital)
        self.costs = costs
        self.pos: dict[Inst, int] = {}
        self.avg: dict[Inst, float] = {}
        self.fills: list[dict] = []
        self.trips: list[dict] = []
        self.open_trips: dict[Inst, Trip] = {}
        self.charges_total = 0.0

    def fill(self, inst: Inst, units: int, price: float, when: datetime, tag: str, *, slip: bool = True,
             settle: bool = False, exercise_stt: float = 0.0) -> None:
        """Execute ``units`` (+ buy, - sell) at ``price``; slippage and charges are applied here."""
        if units == 0:
            return
        kind = "OPT" if inst.kind == "OPT" else inst.kind
        exec_price = price + (self.costs.slip(kind, price) if units > 0 else -self.costs.slip(kind, price)) \
            if slip else price
        exec_price = max(exec_price, 0.0)
        charges = exercise_stt if settle else self.costs.charges(Fill(kind, units, exec_price, when.date()))
        self.cash -= units * exec_price + charges
        self.charges_total += charges
        before = self.pos.get(inst, 0)
        after = before + units
        if before and after and (before > 0) != (after > 0):
            raise ValueError("a fill may not flip a position; close it first")  # the simulators split orders
        if before == 0 or (before > 0) == (units > 0):  # opening or adding
            total = abs(before) + abs(units)
            self.avg[inst] = (self.avg.get(inst, 0.0) * abs(before) + exec_price * abs(units)) / total
        self.pos[inst] = after
        if after == 0:
            self.pos.pop(inst)
            self.avg.pop(inst, None)
        self.fills.append({"time": when.isoformat(sep=" "), "inst": str(inst), "units": units, "price": round(price, 4),
                           "exec_price": round(exec_price, 4), "charges": round(charges, 4), "tag": tag})
        trip = self.open_trips.get(inst)
        if trip is None:
            trip = self.open_trips[inst] = Trip(inst, when, 1 if units > 0 else -1)
        trip.cash -= units * exec_price + charges
        trip.charges += charges
        trip.max_units = max(trip.max_units, abs(after))
        if tag:
            trip.tags.add(tag)
        if after == 0:
            self.trips.append({"inst": str(inst), "opened": trip.opened.isoformat(sep=" "),
                               "closed": when.isoformat(sep=" "), "side": "long" if trip.side > 0 else "short",
                               "units": trip.max_units, "pnl": round(trip.cash, 2), "charges": round(trip.charges, 2),
                               "tags": ",".join(sorted(trip.tags))})
            del self.open_trips[inst]

    def value(self, price_of) -> float:
        """Cash plus positions at ``price_of(inst)`` (the last known price)."""
        total = self.cash
        for inst, units in self.pos.items():
            p = price_of(inst)
            total += units * (p if p is not None else self.avg.get(inst, 0.0))
        return total
