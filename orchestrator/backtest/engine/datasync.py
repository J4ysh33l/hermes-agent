"""Filling the store. Run by Hermes through ``run_data.py`` in the engine's venv (never in the sandbox).

Sources, all free:
- **Hugging Face** ``thetrademarkk/india-index-options-1m`` (CC BY-NC 4.0, personal use): 1-minute NIFTY
  weeklies from May 2021, SENSEX from Aug 2023, index bars. Fetched **on demand**: only the expiries a
  strategy's dates need, once.
- **NSE bhavcopy** (daily, every contract incl. expired; cash market for swing). On demand: the days a
  job needs and that are not stored yet; days NSE has no file for are remembered as closed.
- **Fyers** (free API with a free account): expired contracts can be fetched only 10 a day, so recent
  intraday data is **captured daily** after the close while the contracts are still live (``capture``),
  and the gap before the first capture is filled slowly from the expired-contracts endpoint
  (``expired``, a queue nearest-the-money first).
"""

from __future__ import annotations

import csv
import io
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pandas as pd

from . import greeks, verify
from .store import PRICE, Store, in_session

HF_REPO = "thetrademarkk/india-index-options-1m"
HF_API = f"https://huggingface.co/api/datasets/{HF_REPO}"
HF_FILE = f"https://huggingface.co/datasets/{HF_REPO}/resolve/main/{{path}}"
NSE = "https://nsearchives.nseindia.com"
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) personal-backtest"}
PAUSE = 1.0  # seconds between NSE downloads (be polite; their terms ask for no scraping)
FYERS_DATA = "https://api-t1.fyers.in/data"
FYERS_MASTER = "https://public.fyers.in/sym_details/{exchange}_FO.csv"
FYERS_INDEX = {"NIFTY": "NSE:NIFTY50-INDEX", "BANKNIFTY": "NSE:NIFTYBANK-INDEX", "SENSEX": "BSE:SENSEX-INDEX"}
FYERS_EXCHANGE = {"NIFTY": "NSE", "BANKNIFTY": "NSE", "SENSEX": "BSE"}
STEP = {"NIFTY": 50.0, "BANKNIFTY": 100.0, "SENSEX": 100.0}
EXPIRED_PER_DAY = 10  # Fyers' free plan: expired intraday requests a day
IST = timezone(timedelta(hours=5, minutes=30))
# Weekly expiry weekday (Mon=0) from a date on; a holiday moves it to the trading day before.
# NSE moved NIFTY to Tuesday and BSE moved SENSEX to Thursday from 1 Sep 2025 (as remembered; used only to
# plan which expired contracts to ask Fyers for).
WEEKLY_DAY = {"NIFTY": [(date(2000, 1, 1), 3), (date(2025, 9, 1), 1)],
              "SENSEX": [(date(2000, 1, 1), 1), (date(2025, 9, 1), 3)]}


class SyncError(Exception):
    pass


def _get(url: str, headers: dict | None = None, timeout: int = 90, tries: int = 3) -> bytes | None:
    """The body, or None on 404. Retries network errors."""
    for attempt in range(tries):
        try:
            req = urllib.request.Request(url, headers={**UA, **(headers or {})})
            with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310 - fixed https hosts
                return resp.read()
        except urllib.error.HTTPError as exc:
            if exc.code == 404:
                return None
            if exc.code in (401, 403) and "fyers" in url:
                raise SyncError(f"Fyers refused ({exc.code}): log in again with /backtest fyers login") from None
            if attempt == tries - 1:
                raise SyncError(f"HTTP {exc.code} for {url.split('?')[0]}") from None
        except (urllib.error.URLError, TimeoutError, ConnectionError) as exc:
            if attempt == tries - 1:
                raise SyncError(f"{exc.__class__.__name__} for {url.split('?')[0]}") from None
        time.sleep(2 * (attempt + 1))
    return None


def _write(df: pd.DataFrame, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(f".{os.getpid()}.tmp")  # per process: a capture and a download may overlap
    df.to_parquet(tmp, compression="zstd", index=False)
    os.replace(tmp, path)


def _save_json(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(f".{os.getpid()}.tmp")
    tmp.write_text(json.dumps(data, indent=1, sort_keys=True), encoding="utf-8")
    os.replace(tmp, path)


def _naive_ist(ts: pd.Series) -> pd.Series:
    ts = pd.to_datetime(ts)
    if ts.dt.tz is not None:
        ts = ts.dt.tz_convert("Asia/Kolkata").dt.tz_localize(None)
    return ts.astype("datetime64[ns]")


# ------------------------------------------------------------------------------------- Hugging Face
def hf_files() -> list[str]:
    body = _get(HF_API)
    if body is None:
        raise SyncError("the Hugging Face dataset is gone")
    return [s["rfilename"] for s in json.loads(body).get("siblings", [])]


def normalize_options(df: pd.DataFrame) -> pd.DataFrame:
    out = pd.DataFrame({"ts": _naive_ist(df["timestamp"] if "timestamp" in df else df["ts"])})
    out["day"] = out["ts"].dt.strftime("%Y-%m-%d")
    out["strike"] = df["strike"].astype(float).to_numpy()
    out["right"] = df["option_type" if "option_type" in df else "right"].astype(str).str.upper().to_numpy()
    for k in PRICE:
        out[k] = df[k].astype(float).to_numpy()
    out["volume"] = df["volume"].fillna(0).astype("int64").to_numpy()
    out["oi"] = df["open_interest" if "open_interest" in df else "oi"].fillna(0).astype("int64").to_numpy()
    out = out.drop_duplicates(["ts", "strike", "right"], keep="first")  # older files repeat each row (seen 2021-2023)
    return in_session(out).sort_values(["strike", "right", "ts"]).reset_index(drop=True)


def merge_options(store: Store, symbol: str, expiry: date, new: pd.DataFrame) -> int:
    """Add bars to an expiry file (bars already there win); the number of new bars."""
    path = store.options_path(symbol, expiry)
    if path.is_file():
        old = pd.read_parquet(path)
        both = pd.concat([old, new], ignore_index=True).drop_duplicates(["ts", "strike", "right"], keep="first")
        added = len(both) - len(old)
    else:
        both, added = new, len(new)
    if added:
        _write(both.sort_values(["strike", "right", "ts"]).reset_index(drop=True), path)
    return added


def add_greeks(store: Store, symbol: str, expiry: date, force: bool = False) -> bool:
    """Compute and store IV and Greeks for one expiry file when they are missing, out of date, or ``force``
    (new bars were merged in). True when the file was rewritten."""
    path = store.options_path(symbol, expiry)
    if not path.is_file():
        return False
    done_path = store.options_dir(symbol) / "greeks.json"
    done = json.loads(done_path.read_text()) if done_path.is_file() else {}
    if not force and done.get(expiry.isoformat()) == greeks.VERSION:
        return False
    df = pd.read_parquet(path).drop(columns=["fwd", *greeks.COLUMNS], errors="ignore")
    df = df.drop_duplicates(["ts", "strike", "right"], keep="first")
    bars, fwd = greeks.add(df, expiry)
    _write(bars, path)
    _write(fwd, store.options_dir(symbol) / "fwd" / f"{expiry.isoformat()}.parquet")
    done[expiry.isoformat()] = greeks.VERSION
    _save_json(done_path, done)
    store._expiry_frame.cache_clear()
    return True


def greeks_all(store: Store, symbol: str, start: date | None = None, end: date | None = None) -> dict:
    """Backfill: every stored expiry (in the range) that lacks current Greeks."""
    did = [e for e in store.expiries(symbol) if (start is None or e >= start) and (end is None or e <= end)
           and add_greeks(store, symbol, e)]
    return {"symbol": symbol, "greeks_added": len(did)}


def hf_import(store: Store, symbol: str, start: date, end: date, files: list[str] | None = None) -> dict:
    """Download the expiries between start and end (+ 40 days, for contracts held over) that are not stored."""
    files = files if files is not None else hf_files()
    symbol = symbol.upper()
    prefix = f"options/{symbol}/"
    wanted = []
    for name in files:
        if not (name.startswith(prefix) and name.endswith(".parquet")):
            continue
        try:
            exp = date.fromisoformat(name[len(prefix):-8])
        except ValueError:
            continue
        if start <= exp <= end + timedelta(days=40) and not store.options_path(symbol, exp).is_file():
            wanted.append((exp, name))
    added = 0
    for exp, name in sorted(wanted):
        body = _get(HF_FILE.format(path=name), timeout=300)
        if body is None:
            continue
        added += merge_options(store, symbol, exp, normalize_options(pd.read_parquet(io.BytesIO(body))))
        add_greeks(store, symbol, exp, force=True)
    index_note = hf_index(store, symbol, end, files)
    return {"expiries_downloaded": len(wanted), "bars": added, "index": index_note}


def hf_index(store: Store, symbol: str, end: date, files: list[str]) -> str:
    name = f"index/{symbol}.parquet"
    if name not in files:
        return f"no index file for {symbol} on Hugging Face"
    path = store.index_path(symbol)
    if path.is_file():
        have = pd.read_parquet(path, columns=["day"])["day"].max()
        fresh = time.time() - path.stat().st_mtime < 7 * 86400
        if have >= end.isoformat() or fresh:
            return f"index up to {have}"
    body = _get(HF_FILE.format(path=name), timeout=300)
    if body is None:
        raise SyncError(f"the Hugging Face index file for {symbol} is listed but missing (404)")
    df = pd.read_parquet(io.BytesIO(body))
    new = pd.DataFrame({"ts": _naive_ist(df["timestamp"])})
    new["day"] = new["ts"].dt.strftime("%Y-%m-%d")
    for k in PRICE:
        new[k] = df[k].astype(float).to_numpy()
    merge_index(store, symbol, in_session(new))
    return f"index up to {new['day'].max()}"


def merge_index(store: Store, symbol: str, new: pd.DataFrame) -> int:
    path = store.index_path(symbol)
    old = pd.read_parquet(path) if path.is_file() else new.iloc[0:0]
    both = pd.concat([old, new], ignore_index=True).drop_duplicates(["ts"], keep="first").sort_values("ts")
    added = len(both) - len(old)
    if added:
        _write(both.reset_index(drop=True), path)
    store.index.cache_clear()
    store.index_daily.cache_clear()
    return added


# ------------------------------------------------------------------------------------- NSE bhavcopy
def _udiff_url(segment: str, d: date) -> str:
    seg = "FO" if segment == "fo" else "CM"
    return f"{NSE}/content/{segment}/BhavCopy_NSE_{seg}_0_0_0_{d:%Y%m%d}_F_0000.csv.zip"


def _old_url(segment: str, d: date) -> str:
    mon = d.strftime("%b").upper()
    if segment == "fo":
        return f"{NSE}/content/historical/DERIVATIVES/{d:%Y}/{mon}/fo{d:%d}{mon}{d:%Y}bhav.csv.zip"
    return f"{NSE}/content/historical/EQUITIES/{d:%Y}/{mon}/cm{d:%d}{mon}{d:%Y}bhav.csv.zip"


def _csv(body: bytes) -> pd.DataFrame:
    with zipfile.ZipFile(io.BytesIO(body)) as z:
        return pd.read_csv(z.open(z.namelist()[0]), low_memory=False)


def normalize_bhav(segment: str, raw: pd.DataFrame, keep_stock_options: bool = False) -> pd.DataFrame:
    raw.columns = [c.strip() for c in raw.columns]
    if "TckrSymb" in raw:  # UDiFF (NSE's format since July 2024; older days exist in it too)
        if segment == "fo":
            out = pd.DataFrame({"kind": raw["FinInstrmTp"], "symbol": raw["TckrSymb"],
                                "expiry": pd.to_datetime(raw["XpryDt"]).dt.strftime("%Y-%m-%d"),
                                "strike": pd.to_numeric(raw["StrkPric"], errors="coerce"), "right": raw["OptnTp"],
                                "open": raw["OpnPric"], "high": raw["HghPric"], "low": raw["LwPric"],
                                "close": raw["ClsPric"], "last": raw["LastPric"], "settle": raw["SttlmPric"],
                                "contracts": raw["TtlTradgVol"], "oi": raw["OpnIntrst"],
                                "lot": raw.get("NewBrdLotQty")})
        else:
            out = pd.DataFrame({"symbol": raw["TckrSymb"], "series": raw["SctySrs"], "open": raw["OpnPric"],
                                "high": raw["HghPric"], "low": raw["LwPric"], "close": raw["ClsPric"],
                                "last": raw["LastPric"], "prev_close": raw["PrvsClsgPric"], "volume": raw["TtlTradgVol"]})
    elif segment == "fo":  # the old F&O format
        kind = raw["INSTRUMENT"].map({"OPTIDX": "IDO", "FUTIDX": "IDF", "OPTSTK": "STO", "FUTSTK": "STF"})
        contracts = raw["CONTRACTS"]
        out = pd.DataFrame({"kind": kind, "symbol": raw["SYMBOL"],
                            "expiry": pd.to_datetime(raw["EXPIRY_DT"], format="%d-%b-%Y").dt.strftime("%Y-%m-%d"),
                            "strike": pd.to_numeric(raw["STRIKE_PR"], errors="coerce"),
                            "right": raw["OPTION_TYP"].where(raw["OPTION_TYP"].isin(["CE", "PE"])),
                            "open": raw["OPEN"], "high": raw["HIGH"], "low": raw["LOW"], "close": raw["CLOSE"],
                            "last": raw["CLOSE"], "settle": raw["SETTLE_PR"], "contracts": contracts,
                            "oi": raw["OPEN_INT"], "lot": None})
    else:  # the old cash format
        out = pd.DataFrame({"symbol": raw["SYMBOL"], "series": raw["SERIES"], "open": raw["OPEN"], "high": raw["HIGH"],
                            "low": raw["LOW"], "close": raw["CLOSE"], "last": raw["LAST"],
                            "prev_close": raw["PREVCLOSE"], "volume": raw["TOTTRDQTY"]})
    if segment == "fo":
        if not keep_stock_options:
            out = out[out["kind"] != "STO"]
        out["lot"] = pd.to_numeric(out["lot"], errors="coerce")
    for k in ("symbol",) + (("series",) if segment == "cm" else ("kind", "right")):
        out[k] = out[k].astype("string").str.strip()
    return out.reset_index(drop=True)


def _idx_url(d: date) -> str:
    return f"{NSE}/content/indices/ind_close_all_{d:%d%m%Y}.csv"


def normalize_idx(raw: pd.DataFrame) -> pd.DataFrame:
    """NSE's daily index file (every NSE index's open, high, low, close) → symbol, open, high, low, close."""
    raw.columns = [c.strip() for c in raw.columns]
    num = lambda c: pd.to_numeric(raw[c], errors="coerce")  # noqa: E731
    return pd.DataFrame({"symbol": raw["Index Name"].astype("string").str.strip(), "open": num("Open Index Value"),
                         "high": num("High Index Value"), "low": num("Low Index Value"), "close": num("Closing Index Value")})


def bhav_fetch(store: Store, segment: str, days: list[date], keep_stock_options: bool = False) -> dict:
    """Download the days not stored yet. A day with no file in either format (a holiday or a day NSE
    has not published yet) is remembered as closed when it is in the past."""
    closed_path = store.root / "bhav" / "closed.json"
    closed = set(json.loads(closed_path.read_text())["days"]) if closed_path.is_file() else set()
    got, missing = 0, []
    today = date.today()
    for d in days:
        if d.weekday() >= 5 or d.isoformat() in closed or store.bhav_path(segment, d).is_file() or d >= today:
            continue
        if segment == "idx":
            body = _get(_idx_url(d))
        else:
            body = _get(_udiff_url(segment, d))
            if body is None:
                body = _get(_old_url(segment, d))
        time.sleep(PAUSE)
        if body is None:
            missing.append(d.isoformat())
            if d < today - timedelta(days=3):
                closed.add(d.isoformat())
            continue
        frame = normalize_idx(pd.read_csv(io.BytesIO(body))) if segment == "idx" else \
            normalize_bhav(segment, _csv(body), keep_stock_options)
        _write(frame, store.bhav_path(segment, d))
        got += 1
    if missing:
        _save_json(closed_path, {"days": sorted(closed)})
    return {"segment": segment, "downloaded": got, "no_file": missing[:20]}


# ------------------------------------------------------------------------------------- verification
def verify_new(store: Store, symbol: str, expiries: list[date]) -> dict:
    quality = store.quality(symbol)
    lots = store.lots(symbol)
    for exp in expiries:
        if exp.isoformat() in quality and quality[exp.isoformat()].get("score") is not None:
            continue
        result = verify.expiry(store, symbol, exp, STEP.get(symbol, 50.0))
        quality[exp.isoformat()] = result
        if result.get("lot"):
            lots[exp.isoformat()] = int(result["lot"])
    _save_json(store.options_dir(symbol) / "quality.json", quality)
    _save_json(store.options_dir(symbol) / "lots.json", lots)
    return {e: quality[e.isoformat()].get("score") for e in expiries}


# ------------------------------------------------------------------------------------- on demand
def weekdays(start: date, end: date) -> list[date]:
    out, d = [], start
    while d <= end:
        if d.weekday() < 5:
            out.append(d)
        d += timedelta(days=1)
    return out


def ensure(store: Store, spec: dict, keep_stock_options: bool = False) -> dict:
    """Everything a job's dates need, fetched only if missing (the on-demand rule)."""
    start, end = date.fromisoformat(spec["start"]), date.fromisoformat(spec["end"])
    report: dict = {}
    if spec.get("mode", "intraday") == "intraday":
        symbol = str(spec["underlying"]).upper()
        report["hf"] = hf_import(store, symbol, start, end)
        store.index.cache_clear()
        expiries = [e for e in store.expiries(symbol) if start <= e <= end + timedelta(days=40)]
        report["greeks"] = greeks_all(store, symbol, start, end + timedelta(days=40))
        if FYERS_EXCHANGE.get(symbol) == "NSE":
            need = set()
            for exp in expiries:
                if exp.isoformat() in store.quality(symbol):
                    continue
                days = pd.read_parquet(store.options_path(symbol, exp), columns=["day"])["day"].unique()
                need.update(date.fromisoformat(d) for d in days)
            report["bhav"] = bhav_fetch(store, "fo", sorted(need), keep_stock_options)
            report["verified"] = {k.isoformat(): v for k, v in verify_new(store, symbol, expiries).items()}
        index_days = store.index_days(symbol, start, end) if store.index_path(symbol).is_file() else []
        report["coverage"] = {"index_days": len(index_days), "expiries": len(expiries),
                              "first": str(index_days[0]) if index_days else None,
                              "last": str(index_days[-1]) if index_days else None}
    else:
        warm = int(spec.get("warmup_days", 250))
        report["bhav"] = bhav_fetch(store, "cm", weekdays(start - timedelta(days=int(warm * 1.5)), end))
        bench = str(spec.get("benchmark", "NIFTY")).upper()
        try:  # the benchmark line on the chart
            report["benchmark"] = hf_index(store, bench, end, hf_files())
        except SyncError as exc:
            report["benchmark"] = f"no {bench} index: {exc}"
        report["coverage"] = {"cm_days": len(store.bhav_days("cm", start, end))}
    return report


def ensure_stocks(store: Store, start: date, end: date) -> dict:
    """The cash-market bhavcopy and NSE's index closes for a date range, fetched only where missing (momentum)."""
    days = weekdays(start, end)
    return {"stocks": bhav_fetch(store, "cm", days), "indices": bhav_fetch(store, "idx", days)}


def status(store: Store) -> dict:
    out: dict = {"root": str(store.root)}
    for folder in sorted((store.root / "options").glob("*")) if (store.root / "options").is_dir() else []:
        exps = store.expiries(folder.name)
        out[folder.name] = {"expiries": len(exps), "first": str(exps[0]) if exps else None,
                            "last": str(exps[-1]) if exps else None}
    for folder in sorted((store.root / "index").glob("*.parquet")) if (store.root / "index").is_dir() else []:
        days = pd.read_parquet(folder, columns=["day"])["day"]
        out[f"index {folder.stem}"] = {"first": days.min(), "last": days.max()}
    for seg in ("fo", "cm", "idx"):
        days = store.bhav_days(seg, date(2000, 1, 1), date(2100, 1, 1))
        out[f"bhav {seg}"] = {"days": len(days), "first": str(days[0]) if days else None,
                              "last": str(days[-1]) if days else None}
    size = sum(p.stat().st_size for p in store.root.rglob("*") if p.is_file()) if store.root.is_dir() else 0
    out["size_mb"] = round(size / 1e6, 1)
    queue = store.root / "fyers_queue.json"
    if queue.is_file():
        q = json.loads(queue.read_text())
        out["fyers"] = {"captured_until": q.get("captured_until"), "expired_waiting": len(q.get("todo", [])),
                        "expired_done": q.get("done", 0)}
    return out


# ------------------------------------------------------------------------------------- Fyers
class Fyers:
    """Fyers' data API with a ready access token (Hermes logs in and refreshes it; see ``fyers.py``)."""

    def __init__(self, app_id: str, token: str) -> None:
        if not (app_id and token):
            raise SyncError("Fyers is not logged in: /backtest fyers login")
        self.auth = {"Authorization": f"{app_id}:{token}"}
        self.calls = 0

    def _json(self, path: str, params: dict) -> dict:
        self.calls += 1
        time.sleep(1.3)  # under 50 a minute
        body = _get(f"{FYERS_DATA}{path}?{urllib.parse.urlencode(params)}", self.auth)
        data = json.loads(body or b"{}")
        if data.get("s") == "error":
            raise SyncError(f"Fyers: {data.get('message') or data}")
        return data

    def history(self, ticker: str, start: date, end: date, oi: bool = True) -> list[list]:
        data = self._json("/history", {"symbol": ticker, "resolution": "1", "date_format": "1",
                                       "range_from": start.isoformat(), "range_to": end.isoformat(),
                                       "cont_flag": "1", "oi_flag": "1" if oi else "0"})
        return data.get("candles") or []

    def expired(self, ticker: str, start: date, end: date) -> tuple[list[str], list[list]]:
        data = self._json("/history/fno/expired/historical-data",
                          {"symbol": ticker, "resolution": "1", "date_format": "1", "range_from": start.isoformat(),
                           "range_to": end.isoformat(), "include_oi": "1"})
        return data.get("columns") or [], data.get("candles") or []


def candles_frame(candles: list[list], columns: list[str] | None = None) -> pd.DataFrame:
    if not candles:
        return pd.DataFrame(columns=["ts", "day", *PRICE, "volume", "oi"])
    cols = columns or ["timestamp", "open", "high", "low", "close", "volume", "open_interest"][: len(candles[0])]
    df = pd.DataFrame(candles, columns=cols[: len(candles[0])])
    out = pd.DataFrame({"ts": pd.to_datetime(df["timestamp"], unit="s", utc=True).dt.tz_convert("Asia/Kolkata")
                        .dt.tz_localize(None).astype("datetime64[ns]")})
    out["day"] = out["ts"].dt.strftime("%Y-%m-%d")
    for k in PRICE:
        out[k] = df[k].astype(float).to_numpy()
    out["volume"] = df["volume"].fillna(0).astype("int64").to_numpy() if "volume" in df else 0
    oi = "open_interest" if "open_interest" in df else ("oi" if "oi" in df else None)
    out["oi"] = df[oi].fillna(0).astype("int64").to_numpy() if oi else 0
    return in_session(out)


def master(symbol: str) -> pd.DataFrame:
    """Live option contracts from Fyers' public symbol master: expiry, strike, right, ticker, lot."""
    body = _get(FYERS_MASTER.format(exchange=FYERS_EXCHANGE[symbol]))
    if body is None:
        raise SyncError("Fyers symbol master not found")
    rows = []
    for r in csv.reader(io.StringIO(body.decode("utf-8", "replace"))):
        # Fytoken, details, instrument type, lot, tick, ISIN, session, updated, expiry (epoch), ticker,
        # exchange, segment, scrip code, underlying, underlying code, strike, option type, …
        if len(r) < 17 or r[13] != symbol or r[16] not in ("CE", "PE"):
            continue
        try:
            exp = datetime.fromtimestamp(int(r[8]), tz=IST).date()
            rows.append({"expiry": exp, "strike": float(r[15]), "right": r[16], "ticker": r[9], "lot": int(float(r[3]))})
        except ValueError:
            continue
    if not rows:
        raise SyncError(f"no {symbol} options in Fyers' symbol master (its columns may have changed)")
    return pd.DataFrame(rows)


def capture(store: Store, fyers: Fyers, symbol: str, day: date, expiries_ahead: int = 2, width: int = 20) -> dict:
    """After the close: today's (and any missed days') 1-minute bars of the index and the options near
    the money of the next ``expiries_ahead`` expiries, while they are still live."""
    queue = _queue(store)
    since = date.fromisoformat(queue.get("captured_until", {}).get(symbol, (day - timedelta(days=1)).isoformat())) \
        + timedelta(days=1)
    since = max(since, day - timedelta(days=30))
    idx = candles_frame(fyers.history(FYERS_INDEX[symbol], since, day, oi=False))
    merge_index(store, symbol, idx[["ts", "day", *PRICE]])
    if idx.empty:
        return {"symbol": symbol, "note": f"no index bars {since}..{day} (holiday?)", "calls": fyers.calls}
    contracts = master(symbol)
    contracts = contracts[contracts["expiry"] >= day]
    expiries = sorted(contracts["expiry"].unique())[:expiries_ahead]
    lo, hi = float(idx["low"].min()), float(idx["high"].max())
    step = STEP.get(symbol, 50.0)
    pick = contracts[contracts["expiry"].isin(expiries) & (contracts["strike"] >= lo - width * step)
                     & (contracts["strike"] <= hi + width * step)]
    added = 0
    touched: set = set()
    lots = store.lots(symbol)
    for row in pick.itertuples():
        bars = candles_frame(fyers.history(row.ticker, since, day))
        if bars.empty:
            continue
        bars.insert(2, "strike", row.strike)
        bars.insert(3, "right", row.right)
        if merge_options(store, symbol, row.expiry, bars[["ts", "day", "strike", "right", *PRICE, "volume", "oi"]]):
            added += 1
            touched.add(row.expiry)
        lots[row.expiry.isoformat()] = row.lot
    _save_json(store.options_dir(symbol) / "lots.json", lots)
    for exp in touched:
        add_greeks(store, symbol, exp, force=True)
    queue.setdefault("captured_until", {})[symbol] = day.isoformat()
    queue.setdefault("first_capture", {}).setdefault(symbol, since.isoformat())
    _save_queue(store, queue)
    return {"symbol": symbol, "days": f"{since}..{day}", "contracts": len(pick), "contracts_with_new_bars": added,
            "calls": fyers.calls}


def expired_ticker(symbol: str, expiry: date, strike: float, right: str, monthly: bool) -> str:
    """Fyers' ticker for an expired option: NSE:NIFTY25MAR23000CE (monthly) or NSE:NIFTY2531323000CE (weekly:
    year, month 1-9/O/N/D, day)."""
    ex = FYERS_EXCHANGE[symbol]
    k = f"{strike:g}"
    if monthly:
        return f"{ex}:{symbol}{expiry:%y}{expiry.strftime('%b').upper()}{k}{right}"
    m = "123456789OND"[expiry.month - 1]
    return f"{ex}:{symbol}{expiry:%y}{m}{expiry:%d}{k}{right}"


def _queue(store: Store) -> dict:
    path = store.root / "fyers_queue.json"
    return json.loads(path.read_text()) if path.is_file() else {}


def _save_queue(store: Store, q: dict) -> None:
    _save_json(store.root / "fyers_queue.json", q)


def plan_expired(store: Store, symbol: str, gap_from: date, gap_to: date, expiries: list[date], width: int = 6) -> int:
    """Queue the contracts of expiries in the gap that the store lacks, nearest the money first."""
    q = _queue(store)
    todo = q.setdefault("todo", [])
    have = {(t["expiry"], t["strike"], t["right"]) for t in todo}
    daily = store.index_daily(symbol) if store.index_path(symbol).is_file() else None
    step = STEP.get(symbol, 50.0)
    added = 0
    months = {}
    for e in expiries:
        months[(e.year, e.month)] = max(months.get((e.year, e.month), e), e)
    for exp in expiries:
        if not (gap_from <= exp <= gap_to) or store.options_path(symbol, exp).is_file():
            continue
        spot = None
        if daily is not None:
            before = daily[daily.index <= exp]
            spot = float(before["close"].iloc[-1]) if len(before) else None
        if spot is None:
            continue
        atm = round(spot / step) * step
        for dist in range(width + 1):
            for strike in sorted({atm - dist * step, atm + dist * step}):
                for right in ("CE", "PE"):
                    key = (exp.isoformat(), strike, right)
                    if key in have:
                        continue
                    todo.append({"symbol": symbol, "expiry": exp.isoformat(), "strike": strike, "right": right,
                                 "monthly": months[(exp.year, exp.month)] == exp, "rank": dist})
                    have.add(key)
                    added += 1
    todo.sort(key=lambda t: (t["rank"], t["expiry"]))
    _save_queue(store, q)
    return added


def fill_expired(store: Store, fyers: Fyers, budget: int = EXPIRED_PER_DAY) -> dict:
    """Spend today's expired-contract requests on the queue (nearest the money first)."""
    q = _queue(store)
    today = date.today().isoformat()
    used = q.get("used", {}).get(today, 0)
    todo = q.get("todo", [])
    done, bars, failed = 0, 0, []
    while todo and used < budget:
        t = todo.pop(0)
        exp = date.fromisoformat(t["expiry"])
        ticker = expired_ticker(t["symbol"], exp, float(t["strike"]), t["right"], bool(t["monthly"]))
        used += 1
        try:
            cols, candles = fyers.expired(ticker, exp - timedelta(days=12), exp)
        except SyncError as exc:
            failed.append(f"{ticker}: {exc}")
            continue
        frame = candles_frame(candles, cols)
        if not frame.empty:
            frame.insert(2, "strike", float(t["strike"]))
            frame.insert(3, "right", t["right"])
            new = merge_options(store, t["symbol"], exp, frame[["ts", "day", "strike", "right", *PRICE, "volume", "oi"]])
            bars += new
            if new:
                add_greeks(store, t["symbol"], exp, force=True)
        done += 1
    q["todo"] = todo
    q["used"] = {today: used}
    q["done"] = q.get("done", 0) + done
    _save_queue(store, q)
    return {"fetched": done, "bars": bars, "waiting": len(todo), "used_today": used, "failed": failed[:5]}


def weekly_expiries(store: Store, symbol: str, start: date, end: date) -> list[date]:
    """Weekly expiry days between two dates, moved to the trading day before when the index did not trade."""
    traded = set(store.index_days(symbol, start - timedelta(days=7), end)) if store.index_path(symbol).is_file() else set()
    rules = WEEKLY_DAY.get(symbol, [(date(2000, 1, 1), 3)])
    out, d = [], start
    while d <= end:
        weekday = [w for since, w in rules if since <= d][-1]
        if d.weekday() == weekday:
            e = d
            while traded and e not in traded and e > d - timedelta(days=5):
                e -= timedelta(days=1)
            out.append(e)
        d += timedelta(days=1)
    return out


def fyers_gap(store: Store, fyers: Fyers, symbol: str, until: date, width: int = 6) -> dict:
    """Once, when Fyers is first set up: the index's 1-minute bars from where the stored data ends to
    ``until`` (live index history, no daily cap), then the expired contracts of that gap are queued."""
    path = store.index_path(symbol)
    last = date.fromisoformat(pd.read_parquet(path, columns=["day"])["day"].max()) if path.is_file() else until - timedelta(days=365)
    start, added = last + timedelta(days=1), 0
    while start <= until:
        chunk_end = min(start + timedelta(days=90), until)
        idx = candles_frame(fyers.history(FYERS_INDEX[symbol], start, chunk_end, oi=False))
        if not idx.empty:
            added += merge_index(store, symbol, idx[["ts", "day", *PRICE]])
        start = chunk_end + timedelta(days=1)
    have = store.expiries(symbol)
    gap_from = (have[-1] + timedelta(days=1)) if have else last
    expiries = weekly_expiries(store, symbol, gap_from, until - timedelta(days=1))
    queued = plan_expired(store, symbol, gap_from, until, expiries, width)
    return {"symbol": symbol, "index_bars": added, "gap": f"{gap_from}..{until}", "expiries": len(expiries),
            "queued": queued, "days_to_fill": -(-len(_queue(store).get("todo", [])) // EXPIRED_PER_DAY)}
