"""The backtest engine on a small made-up market (``synth``).

The promises tested: an order fills on a later bar, never the bar it was placed on; slippage and every
charge apply, dated (STT on option sales rose in Oct 2024); a stop fills at its trigger or a worse
open; options left open settle at intrinsic value on expiry day; a strategy only sees data up to the
current bar; the static check refuses imports, file access and private attributes; a full job writes
metrics, trades and the chart, and a broken strategy comes back as a short error; F&O + swing is kept
only when the pool does no worse.

Needs the engine's packages (numpy, pandas, pyarrow, matplotlib, pyyaml): run it with the engine's venv,
e.g. /opt/hermes-backtest/venv/bin/python orchestrator/backtest/tests/test_engine.py. Without them the
tests are skipped (CI installs them).
"""

from __future__ import annotations

import json
import sys
import tempfile
import textwrap
import unittest
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(Path(__file__).resolve().parent))

try:
    import numpy  # noqa: F401
    import pandas as pd
    import yaml  # noqa: F401
    import matplotlib  # noqa: F401
    HAVE = True
except ImportError:
    HAVE = False

if HAVE:
    import synth
    import numpy as np
    from orchestrator.backtest.engine import checks, datasync, greeks, metrics, momentum, run, verify
    from orchestrator.backtest.engine.costs import Costs, Fill
    from orchestrator.backtest.engine.sim import Daily, Intraday
    from orchestrator.backtest.engine.store import Store

SPEC = {"name": "test", "mode": "intraday", "underlying": "NIFTY", "timeframe": "1min", "capital": 500000,
        "start": "2025-01-06", "end": "2025-01-24", "lots": 1}


def strategy(body: str):
    ns: dict = {}
    exec(textwrap.dedent(body), ns)  # the tests' own strategies, not AI code
    return ns["Strategy"]()


@unittest.skipUnless(HAVE, "engine packages not installed (numpy, pandas, pyarrow, matplotlib, pyyaml)")
class Engine(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.data = Path(cls.tmp.name) / "data"
        cls.days = synth.write(cls.data)
        cls.store = Store(cls.data)

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def run_intraday(self, body: str, **spec):
        s = {**SPEC, **spec}
        return Intraday(s, self.store, Costs(), strategy(body)).run(date.fromisoformat(s["start"]),
                                                                     date.fromisoformat(s["end"]))

    def test_charges_are_dated_and_complete(self):
        c = Costs()
        before = c.charges(Fill("OPT", -75, 100.0, date(2024, 9, 30)))
        after = c.charges(Fill("OPT", -75, 100.0, date(2024, 10, 2)))
        self.assertGreater(after, before)  # STT on option sales 0.0625% → 0.1%
        buy = c.charges(Fill("OPT", 75, 100.0, date(2025, 1, 2)))
        self.assertAlmostEqual(buy, 20 + 7500 * 0.0003503 + 7500 * 10 / 1e7 + 7500 * 0.00003
                               + (20 + 7500 * 0.0003503 + 7500 * 10 / 1e7) * 0.18, places=3)
        self.assertEqual(c.lot_size("NIFTY", date(2025, 6, 12)), 75)
        self.assertEqual(c.lot_size("NIFTY", date(2026, 7, 28)), 65)
        self.assertEqual(c.lot_size("NIFTY", date(2026, 7, 28), {"2026-07-28": 70}), 70)

    def test_orders_fill_on_the_next_bar_with_slippage(self):
        result = self.run_intraday("""
            class Strategy:
                def on_bar(self, ctx):
                    if ctx.date.isoformat() == "2025-01-06" and ctx.bar == 0:
                        ctx.buy(ctx.option(20000, "CE"), 1, "in")
                    if ctx.date.isoformat() == "2025-01-06" and ctx.bar == 10:
                        ctx.close_all()
            """, end="2025-01-06")
        first = result.fills[0]
        self.assertEqual(first["time"], "2025-01-06 09:16:00")  # placed on 09:15, filled at 09:16's open
        series = pd.read_parquet(self.data / "options/NIFTY/2025-01-09.parquet")
        bar = series[(series["strike"] == 20000) & (series["right"] == "CE")].iloc[1]
        self.assertEqual(first["price"], round(bar["open"], 4))
        self.assertGreater(first["exec_price"], first["price"])  # slippage against us
        self.assertEqual(first["units"], 75)
        self.assertEqual(result.fills[1]["time"], "2025-01-06 09:26:00")
        self.assertEqual(len(result.trips), 1)
        self.assertLess(result.trips[0]["charges"], 0 + 200)
        self.assertGreater(result.trips[0]["charges"], 0)

    def test_a_strategy_sees_nothing_after_the_current_bar(self):
        seen = []
        s = strategy("""
            class Strategy:
                def on_bar(self, ctx):
                    self.seen.append((ctx.bar, len(ctx.spot_bars()), ctx.spot(), float(ctx.spot_bars()['close'].iloc[-1])))
            """)
        s.seen = seen
        Intraday({**SPEC, "end": "2025-01-06"}, self.store, Costs(), s).run(date(2025, 1, 6), date(2025, 1, 6))
        for bar, rows, spot, last in seen:
            self.assertEqual(rows, bar + 1)
            self.assertEqual(spot, last)

    def test_a_short_straddle_with_stops_settles_and_scores(self):
        result = self.run_intraday("""
            class Strategy:
                def on_bar(self, ctx):
                    if ctx.time.strftime('%H:%M') == '09:20':
                        k = ctx.atm()
                        for right in ('CE', 'PE'):
                            leg = ctx.option(k, right)
                            ctx.sell(leg, ctx.lots, 'entry')
                            ctx.stop(leg, ctx.price(leg) * 1.25)
                    if ctx.time.strftime('%H:%M') == '15:15':
                        ctx.close_all('eod')
            """, timeframe="5min")
        self.assertGreater(len(result.trips), 10)
        self.assertTrue(all(t["side"] == "short" for t in result.trips))
        numbers = metrics.split(result.daily, result.trips, 500000, date(2025, 1, 20))
        self.assertIn("out_of_sample", numbers)
        self.assertEqual(numbers["all"]["trades"], len(result.trips))
        self.assertGreater(numbers["all"]["charges"], 0)

    def test_options_held_to_expiry_settle_at_intrinsic(self):
        result = self.run_intraday("""
            class Strategy:
                def on_bar(self, ctx):
                    if ctx.date.isoformat() == '2025-01-08' and ctx.bar == 0:
                        ctx.buy(ctx.option(19500, 'CE'), 1)
            """, end="2025-01-10")
        settle = [f for f in result.fills if f["tag"] == "expiry"]
        self.assertEqual(len(settle), 1)
        self.assertEqual(settle[0]["time"], "2025-01-09 15:30:00")
        spot = synth.spot_path(3)[-1]  # 9 Jan is the 4th trading day
        self.assertAlmostEqual(settle[0]["price"], round(spot - 19500, 4), places=2)
        self.assertGreater(settle[0]["charges"], 0)  # STT on exercise

    def test_stops_fill_at_the_trigger(self):
        result = self.run_intraday("""
            class Strategy:
                def on_bar(self, ctx):
                    if ctx.date.isoformat() == '2025-01-06' and ctx.bar == 0:
                        leg = ctx.option(20000, 'CE')
                        ctx.sell(leg, 1)
                        self.leg = leg
                    if ctx.date.isoformat() == '2025-01-06' and ctx.bar == 1:
                        ctx.stop(self.leg, ctx.entry_price(self.leg) + 1)
            """, end="2025-01-06")
        stop = [f for f in result.fills if f["tag"] == "stop"]
        self.assertEqual(len(stop), 1)
        self.assertGreaterEqual(stop[0]["price"], result.fills[0]["exec_price"] + 1 - 1e-6)

    def test_a_stop_placed_with_its_entry_survives_until_the_entry_fills(self):
        gap = self.data / "options/NIFTY/2025-01-09.parquet"
        original = gap.read_bytes()
        df = pd.read_parquet(gap)
        # 20000 CE has no trade at 09:16-09:17 on 6 Jan: the entry waits two bars
        drop = (df["day"] == "2025-01-06") & (df["strike"] == 20000) & (df["right"] == "CE") \
            & df["ts"].dt.strftime("%H:%M").isin(["09:16", "09:17"])
        df[~drop].to_parquet(gap)
        self.store._expiry_frame.cache_clear()
        try:
            result = self.run_intraday("""
                class Strategy:
                    def on_bar(self, ctx):
                        if ctx.date.isoformat() == '2025-01-06' and ctx.bar == 0:
                            leg = ctx.option(20000, 'CE')
                            ctx.sell(leg, 1)
                            ctx.stop(leg, 0.06)  # always reached: the stop must still be there after the late fill
                """, end="2025-01-06")
        finally:
            gap.write_bytes(original)
            self.store._expiry_frame.cache_clear()
        self.assertEqual(result.fills[0]["time"], "2025-01-06 09:18:00")
        self.assertEqual([f["tag"] for f in result.fills], ["", "stop"])

    def test_orders_placed_after_the_close_fill_at_the_next_open(self):
        result = self.run_intraday("""
            class Strategy:
                def on_bar(self, ctx):
                    pass
                def on_day_end(self, ctx):
                    if ctx.date.isoformat() == '2025-01-06':
                        ctx.buy(ctx.option(20000, 'CE', ctx.expiry()), 1, 'overnight')
            """, end="2025-01-07")
        self.assertEqual(result.fills[0]["time"], "2025-01-07 09:15:00")

    def test_swing_on_daily_bars(self):
        spec = {"name": "swing", "mode": "daily", "universe": ["UPCO", "DOWNCO"], "capital": 100000,
                "start": "2025-01-06", "end": "2025-01-24", "warmup_days": 0}
        s = strategy("""
            class Strategy:
                def on_bar(self, ctx):
                    up = ctx.stock('UPCO')
                    if ctx.position(up) == 0 and len(ctx.history(up, 3)) >= 2:
                        ctx.buy(up, 100)
            """)
        result = Daily(spec, self.store, Costs(), s).run(date(2025, 1, 6), date(2025, 1, 24))
        self.assertEqual(result.fills[0]["time"][:10], "2025-01-08")  # signal on the 7th, filled next open
        self.assertGreater(result.daily["equity"].iloc[-1], 100000)

    def test_a_split_is_not_a_crash(self):
        with tempfile.TemporaryDirectory() as tmp:
            store = Store(Path(tmp))
            folder = Path(tmp) / "bhav" / "cm"
            folder.mkdir(parents=True)
            rows = [("2024-01-02", 2000, 2010, 1990, 2005, 2000), ("2024-01-03", 2006, 2030, 2000, 2020, 2005),
                    ("2024-01-04", 203, 206, 201, 204, 2020), ("2024-01-05", 204, 208, 203, 207, 204)]  # 1:10 split
            for d, o, h, l, c, pc in rows:
                pd.DataFrame({"symbol": ["SPLITCO"], "series": ["EQ"], "open": [o], "high": [h], "low": [l], "close": [c],
                              "last": [c], "prev_close": [pc], "volume": [1000]}).to_parquet(folder / f"{d}.parquet")
            df = store.stocks_daily(date(2024, 1, 1), date(2024, 1, 31))
            closes = df.set_index("day")["close"]
            self.assertAlmostEqual(closes[date(2024, 1, 2)], 2005 * 203 / 2020, places=6)  # scaled to after the split
            daily = closes.pct_change().dropna()
            self.assertTrue((daily.abs() < 0.05).all(), daily)  # no fake -90% day
            self.assertEqual(df.set_index("day")["volume"][date(2024, 1, 5)], 1000)

    def test_the_static_check(self):
        good = "import numpy as np\nPARAMS = {'a': 1}\nclass Strategy:\n    def on_bar(self, ctx):\n        pass\n"
        self.assertEqual(checks.static(good), [])
        for bad, why in [("import os\n", "import os"), ("x = open('f')\n", "open"),
                         ("class Strategy:\n    def on_bar(self, ctx):\n        ctx._s.book.cash = 9\n", "._s"),
                         ("import subprocess\n", "subprocess"), ("class S:\n    pass\n", "no `class Strategy`"),
                         ("print('hi')\n", "top level"),
                         ("import pandas as pd\nclass Strategy:\n    def on_bar(self, ctx):\n        pd.io.common.os.symlink('a', 'b')\n", ".os"),
                         ("import pandas as pd\nclass Strategy:\n    def on_bar(self, ctx):\n        pd.read_csv('/etc/x')\n", ".read_csv")]:
            self.assertTrue(any(why in p for p in checks.static(bad)), (bad, checks.static(bad)))

    def test_a_job_writes_its_files_and_a_broken_one_a_short_error(self):
        with tempfile.TemporaryDirectory() as tmp:
            job = Path(tmp)
            (job / "spec.json").write_text(json.dumps({**SPEC, "timeframe": "15min", "oos_from": "2025-01-20",
                                                       "min_trades": 5}))
            (job / "strategy.py").write_text(textwrap.dedent("""
                PARAMS = {"sl": 1.3}
                class Strategy:
                    def on_bar(self, ctx):
                        if ctx.bar == 1:
                            leg = ctx.option(ctx.atm(), 'PE')
                            ctx.sell(leg, 1)
                            ctx.stop(leg, ctx.price(leg) * ctx.params['sl'])
                        if ctx.bars_left() == 1:
                            ctx.close_all()
                """))
            self.assertEqual(run.main([str(job), str(self.data)]), 0)
            out = json.loads((job / "out/metrics.json").read_text())
            self.assertEqual(out["spec"]["params"], {"sl": 1.3})
            self.assertIn("out_of_sample", out["metrics"])
            for name in ("daily.csv", "trips.csv", "fills.csv", "equity.png", "log.txt"):
                self.assertTrue((job / "out" / name).is_file(), name)
            (job / "strategy.py").write_text("class Strategy:\n    def on_bar(self, ctx):\n        ctx.option(1, 'XX')\n")
            self.assertEqual(run.main([str(job), str(self.data)]), 1)
            self.assertIn("right must be 'CE' or 'PE'", (job / "out/error.txt").read_text())
            (job / "strategy.py").write_text("import os\nclass Strategy:\n    def on_bar(self, ctx):\n        pass\n")
            self.assertEqual(run.main([str(job), str(self.data)]), 1)
            self.assertIn("import os is not allowed", (job / "out/error.txt").read_text())

    def test_swing_is_kept_only_if_the_pool_does_no_worse(self):
        days = pd.Index([date(2025, 1, d) for d in (6, 7, 8, 9, 10)])
        fno = pd.DataFrame({"pnl": [1000, -500, 800, 300, 400], "spot": 1.0}, index=days)
        good = pd.DataFrame({"pnl": [200, 100, 150, 120, 90]}, index=days)
        bad = pd.DataFrame({"pnl": [-3000, -2000, 100, -500, -900]}, index=days)
        self.assertTrue(metrics.combined(fno, good, 500000, 100000)["keep_second"])
        self.assertFalse(metrics.combined(fno, bad, 500000, 100000)["keep_second"])
        flat = pd.DataFrame({"pnl": [100, -100, 100, -100, 0], "spot": 1.0}, index=days)
        evens = pd.DataFrame({"pnl": [-100, 100, -100, 100, 0]}, index=days)
        alone_negative = pd.DataFrame({"pnl": [-300, -100, 100, -200, 100], "spot": 1.0}, index=days)
        lift = pd.DataFrame({"pnl": [310, -90, -90, 190, -100]}, index=days)  # the pool does better than F&O alone
        self.assertTrue(metrics.combined(alone_negative, lift, 500000, 100000)["keep_second"])
        self.assertIsNotNone(metrics.combined(flat, evens, 500000, 100000))


@unittest.skipUnless(HAVE, "engine packages not installed")
class DataSync(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.store = Store(Path(self.tmp.name))

    def tearDown(self):
        self.tmp.cleanup()

    def test_hugging_face_bars_are_normalized_to_ist_market_hours(self):
        raw = pd.DataFrame({"timestamp": pd.to_datetime(["2025-06-02 09:07", "2025-06-02 09:15", "2025-06-02 15:42"])
                            .tz_localize("Asia/Kolkata"), "open": [1.0, 2, 3], "high": [1.0, 2, 3], "low": [1.0, 2, 3],
                            "close": [1.0, 2, 3], "volume": [0, 75, 0], "open_interest": [1, 2, 3],
                            "strike": [22250] * 3, "option_type": ["CE"] * 3})
        out = datasync.normalize_options(pd.concat([raw, raw]))  # the older files repeat every row
        self.assertEqual(list(out["ts"].dt.strftime("%H:%M")), ["09:15"])
        self.assertEqual((out["right"].iloc[0], out["strike"].iloc[0], out["day"].iloc[0]), ("CE", 22250.0, "2025-06-02"))
        added = datasync.merge_options(self.store, "NIFTY", date(2025, 6, 12), out)
        self.assertEqual(added, 1)
        self.assertEqual(datasync.merge_options(self.store, "NIFTY", date(2025, 6, 12), out), 0)  # no duplicates

    def test_both_bhavcopy_formats(self):
        udiff = pd.DataFrame({"TradDt": ["2025-06-05"], "FinInstrmTp": ["IDO"], "TckrSymb": ["NIFTY"],
                              "XpryDt": ["2025-06-12"], "StrkPric": [24000.0], "OptnTp": ["CE"], "OpnPric": [100.0],
                              "HghPric": [120.0], "LwPric": [90.0], "ClsPric": [110.0], "LastPric": [111.0],
                              "SttlmPric": [110.0], "TtlTradgVol": [5000], "OpnIntrst": [100], "NewBrdLotQty": [75]})
        fo = datasync.normalize_bhav("fo", udiff)
        self.assertEqual((fo["kind"][0], fo["expiry"][0], fo["lot"][0], fo["last"][0]), ("IDO", "2025-06-12", 75, 111.0))
        old = pd.DataFrame({"INSTRUMENT": ["OPTIDX", "OPTSTK"], "SYMBOL": ["NIFTY", "INFY"], "EXPIRY_DT": ["27-Jan-2022"] * 2,
                            "STRIKE_PR": [17000, 1800], "OPTION_TYP": ["PE", "CE"], "OPEN": [1, 1], "HIGH": [2, 2],
                            "LOW": [1, 1], "CLOSE": [2, 2], "SETTLE_PR": [2, 2], "CONTRACTS": [10, 1], "OPEN_INT": [5, 1]})
        fo = datasync.normalize_bhav("fo", old)
        self.assertEqual(list(fo["symbol"]), ["NIFTY"])  # stock options dropped by default
        self.assertEqual(fo["expiry"][0], "2022-01-27")
        cm = datasync.normalize_bhav("cm", pd.DataFrame({"SYMBOL": ["INFY"], "SERIES": ["EQ"], "OPEN": [1], "HIGH": [2],
                                                        "LOW": [1], "CLOSE": [2], "LAST": [2], "PREVCLOSE": [1],
                                                        "TOTTRDQTY": [9]}))
        self.assertEqual((cm["series"][0], cm["volume"][0]), ("EQ", 9))

    def test_verification_scores_against_the_bhavcopy_and_records_the_lot(self):
        synth.write(self.store.root, n_days=5)
        exp = date(2025, 1, 9)
        df = pd.read_parquet(self.store.options_path("NIFTY", exp))
        for day, g in df.groupby("day"):
            agg = g.sort_values("ts").groupby(["strike", "right"]).agg(open=("open", "first"), high=("high", "max"),
                                                                     low=("low", "min"), last=("close", "last")).reset_index()
            agg = agg.assign(kind="IDO", symbol="NIFTY", expiry=exp.isoformat(), close=agg["last"], settle=agg["last"],
                             contracts=10, oi=1, lot=75)
            if day == "2025-01-07":
                agg.loc[agg.index[:5], "high"] += 50  # five wrong highs
            datasync._write(agg, self.store.bhav_path("fo", date.fromisoformat(day)))
        q = verify.expiry(self.store, "NIFTY", exp)
        self.assertEqual(q["near_coverage"], 1.0)
        self.assertEqual(q["lot"], 75)
        self.assertLess(q["high"], 1.0)
        self.assertGreater(q["score"], 0.9)

    def test_fyers_tickers_candles_and_expiry_days(self):
        self.assertEqual(datasync.expired_ticker("NIFTY", date(2025, 3, 27), 23000, "CE", True), "NSE:NIFTY25MAR23000CE")
        self.assertEqual(datasync.expired_ticker("NIFTY", date(2025, 10, 7), 24500, "PE", False), "NSE:NIFTY25O0724500PE")
        self.assertEqual(datasync.expired_ticker("SENSEX", date(2026, 8, 6), 81000, "CE", False), "BSE:SENSEX2680681000CE")
        epoch = int(pd.Timestamp("2026-08-04 09:15", tz="Asia/Kolkata").timestamp())
        frame = datasync.candles_frame([[epoch, 1, 2, 0.5, 1.5, 650, 10]])
        self.assertEqual((str(frame["ts"].iloc[0]), frame["oi"].iloc[0]), ("2026-08-04 09:15:00", 10))
        tuesdays = datasync.weekly_expiries(self.store, "NIFTY", date(2026, 8, 1), date(2026, 8, 31))
        self.assertEqual([d.day for d in tuesdays], [4, 11, 18, 25])
        thursdays = datasync.weekly_expiries(self.store, "NIFTY", date(2025, 1, 1), date(2025, 1, 10))
        self.assertEqual([d.day for d in thursdays], [2, 9])

    def test_expired_contracts_are_queued_nearest_the_money_and_spent_ten_a_day(self):
        synth.write(self.store.root, n_days=5)
        n = datasync.plan_expired(self.store, "NIFTY", date(2025, 1, 20), date(2025, 1, 30), [date(2025, 1, 23)], width=2)
        self.assertEqual(n, 10)  # ATM and two steps either side, calls and puts
        todo = json.loads((self.store.root / "fyers_queue.json").read_text())["todo"]
        self.assertEqual(todo[0]["rank"], 0)

        class FakeFyers:
            calls = 0

            def expired(self, ticker, start, end):
                FakeFyers.calls += 1
                epoch = int(pd.Timestamp("2025-01-15 09:15", tz="Asia/Kolkata").timestamp())
                return ["timestamp", "open", "high", "low", "close", "volume", "open_interest"], [[epoch, 5, 6, 4, 5, 75, 1]]

        done = datasync.fill_expired(self.store, FakeFyers(), budget=4)
        self.assertEqual((done["fetched"], done["waiting"], FakeFyers.calls), (4, 6, 4))
        again = datasync.fill_expired(self.store, FakeFyers(), budget=4)
        self.assertEqual(again["fetched"], 0)  # today's budget is spent
        self.assertTrue(self.store.options_path("NIFTY", date(2025, 1, 23)).is_file())


@unittest.skipUnless(HAVE, "engine packages not installed")
class Greeks(unittest.TestCase):
    def test_black_76_matches_the_textbook_and_round_trips(self):
        F, K, T, s = np.array([100.0]), np.array([100.0]), np.array([1.0]), np.array([0.2])
        call = greeks.price(F, K, T, s, np.array([True]))[0]
        put = greeks.price(F, K, T, s, np.array([False]))[0]
        self.assertAlmostEqual(call, 7.9656 * np.exp(-greeks.RATE), places=3)  # Hull's ATM example, discounted
        self.assertAlmostEqual(call - put, 0.0, places=6)  # put-call parity at the forward
        Fs = np.array([24000.0, 24000, 24000, 24000])
        Ks = np.array([23800.0, 24000, 24200, 24400])
        Ts = np.array([2, 2, 2, 0.2]) / 365
        rights = np.array([True, False, True, False])
        true = np.array([0.12, 0.15, 0.18, 0.30])
        p = greeks.price(Fs, Ks, Ts, true, rights)
        self.assertTrue(np.allclose(greeks.implied(Fs, Ks, Ts, p, rights), true, atol=1e-4))
        g = greeks.greeks(Fs, Ks, Ts, true, rights)
        self.assertTrue(0 < g["delta"][0] < 1 and -1 < g["delta"][1] < 0)
        self.assertTrue((g["theta"] < 0).all() and (g["vega"] > 0).all() and (g["gamma"] > 0).all())
        self.assertTrue(np.isnan(greeks.implied(np.array([24000.0]), np.array([23000.0]), np.array([0.01]),
                                                np.array([999.0]), np.array([True])))[0])  # below intrinsic: no IV

    def test_the_forward_comes_from_put_call_parity(self):
        ts = pd.to_datetime(["2025-06-10 10:00"] * 4)
        df = pd.DataFrame({"ts": ts, "day": "2025-06-10", "strike": [24000.0, 24000, 24100, 24100],
                           "right": ["CE", "PE", "CE", "PE"], "close": [150.0, 110, 100, 160]})
        out, fwd = greeks.add(df, date(2025, 6, 12))
        self.assertAlmostEqual(float(fwd["fwd"].iloc[0]), 24040, delta=1)  # 24000 + (150 - 110), barely discounted
        self.assertTrue(out["iv"].notna().all())
        self.assertEqual(str(out["iv"].dtype), "Int32")  # stored scaled, decoded on read
        self.assertTrue((greeks.decode(out, "iv") > 0.05).all())

    def test_strategies_read_the_stored_greeks_up_to_the_current_bar(self):
        with tempfile.TemporaryDirectory() as tmp:
            data = Path(tmp)
            synth.write(data, n_days=3)
            store = Store(data)
            self.assertEqual(datasync.greeks_all(store, "NIFTY")["greeks_added"], len(store.expiries("NIFTY")))
            self.assertEqual(datasync.greeks_all(store, "NIFTY")["greeks_added"], 0)  # stored once
            seen = []
            s = strategy("""
                class Strategy:
                    def on_bar(self, ctx):
                        if ctx.bar in (0, 200):
                            ce, pe = ctx.option(ctx.atm(), 'CE'), ctx.option(ctx.atm(), 'PE')
                            self.seen.append((ctx.iv(ce), ctx.greeks(ce), ctx.greeks(pe)))
                """)
            s.seen = seen
            Intraday({**SPEC, "end": "2025-01-06"}, store, Costs(), s).run(date(2025, 1, 6), date(2025, 1, 6))
            iv, gc, gp = seen[0]
            self.assertGreater(iv, 0.01)
            self.assertTrue(0 < gc["delta"] < 1 and -1 < gp["delta"] < 0 and gc["theta"] < 0)
            self.assertNotEqual(seen[0][1]["iv"], seen[1][1]["iv"])  # moves with the bar
            self.assertGreater(seen[0][1]["fwd"], 19000)


def stock_market(root: Path, n_days: int = 330, nifty_trend: float = 0.0008, crash_from: int | None = None,
                 split: tuple[str, int] | None = None) -> list:
    """30 stocks with steady trends of different strength (S00 weakest … S29 strongest), a liquid fund, and NIFTY."""
    days = synth.trading_days(date(2023, 1, 2), n_days)
    (root / "bhav" / "cm").mkdir(parents=True, exist_ok=True)
    (root / "bhav" / "idx").mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(7)
    prices = {f"S{i:02d}": 100.0 + 10 * i for i in range(30)}
    prices["LIQUIDCASE"] = 1000.0
    nifty = 20000.0
    for t, d in enumerate(days):
        rows = []
        for sym in prices:
            prev = prices[sym]
            if sym == "LIQUIDCASE":
                drift, noise = 0.00025, 0.00002
            else:
                i = int(sym[1:])
                drift, noise = (i - 10) * 0.0002, 0.015
            new = prev * (1 + drift + noise * rng.standard_normal())
            prev_close = prev
            if split and sym == split[0] and t == split[1]:
                new, prev_close = new / 10, prev  # 1:10 split: the bhavcopy's previous close is NOT adjusted
                prices[sym] = new
                rows.append({"symbol": sym, "series": "EQ", "open": new, "high": new * 1.01, "low": new * 0.99, "close": new,
                             "last": new, "prev_close": prev_close, "volume": 50000})
                continue
            prices[sym] = new
            rows.append({"symbol": sym, "series": "EQ", "open": prev * (1 + drift), "high": max(prev, new) * 1.01,
                         "low": min(prev, new) * 0.99, "close": new, "last": new, "prev_close": prev_close,
                         "volume": 50000 + 1000 * (i if sym != "LIQUIDCASE" else 100)})
        pd.DataFrame(rows).to_parquet(root / "bhav" / "cm" / f"{d.isoformat()}.parquet")
        nifty *= 1 + (-0.004 if crash_from is not None and t >= crash_from else nifty_trend)
        pd.DataFrame({"symbol": ["Nifty 50"], "open": [nifty], "high": [nifty], "low": [nifty],
                      "close": [nifty]}).to_parquet(root / "bhav" / "idx" / f"{d.isoformat()}.parquet")
    return days


def cron_days(start, end):
    """The mornings that matter: the first 3 weekdays of each month and every Monday (the portfolio catches up the rest)."""
    d = start
    while d <= end:
        if d.weekday() < 5 and (d.day <= 5 or d.weekday() == 0):
            yield d
        d += timedelta(days=1)


@unittest.skipUnless(HAVE, "engine packages not installed")
class Momentum(unittest.TestCase):
    P = {"capital": 300000, "universe": 25, "lookback": 120, "holdings": 5, "filter": "sma100", "min_history": 130,
         "value_days": 60}

    def test_it_holds_the_strongest_stocks_never_a_fund_and_paper_matches_the_backtest(self):
        with tempfile.TemporaryDirectory() as tmp:
            days = stock_market(Path(tmp))
            store = Store(Path(tmp))
            p = momentum.Params.of(self.P)
            start = days[150]
            res = momentum.backtest(store, p, start, days[-1])
            bought = {t["symbol"] for t in res["trades"]}
            state = momentum.new_state(p, start)
            orders = []
            for d in cron_days(start, days[-1] + timedelta(days=1)):
                out = momentum.paper(store, state, d)
                if out["signals"]:
                    orders.append(out["signals"])
            held = set(state["holdings"])
            self.assertTrue(held and all(int(s[1:]) >= 20 for s in held), held)  # the strongest trends
            self.assertNotIn("LIQUIDCASE", held | bought | {b["symbol"] for o in orders for b in o["buy"]})
            first = date.fromisoformat(orders[0]["for"])
            self.assertTrue(first > start and not [x for x in days if x.month == first.month and x.year == first.year and x < first])
            last_day, last_value, _ = state["history"][-1]
            same_day = float(res["equity"][pd.Timestamp(last_day)])
            self.assertAlmostEqual(last_value, same_day, delta=1.0)  # same rules, same money, every day

    def test_cash_below_the_trend_filter_and_a_split_keeps_its_value(self):
        with tempfile.TemporaryDirectory() as tmp:
            days = stock_market(Path(tmp), crash_from=260, split=("S29", 230))
            store = Store(Path(tmp))
            p = momentum.Params.of(self.P)
            state = momentum.new_state(p, days[150])
            for d in cron_days(days[150], days[-1] + timedelta(days=1)):
                out = momentum.paper(store, state, d)
                if out["signals"] and days.index(max(x for x in days if x < d)) > 290:
                    self.assertIn("below", out["signals"]["why"]["market"])
                    self.assertEqual(out["signals"]["buy"], [])
            values = [v for _, v, _ in state["history"]]
            jumps = np.abs(np.diff(values)) / np.array(values[:-1])
            self.assertLess(jumps.max(), 0.2)  # the 1:10 split never shows as a crash
            self.assertEqual(state["holdings"], {})  # all in cash after the filter turned


if __name__ == "__main__":
    unittest.main()
