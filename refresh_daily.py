"""The one daily refresh command.

    py refresh_daily.py                 refresh everything
    py refresh_daily.py --only news,fx  refresh part of it

Refreshes news, commodities, FX, market benchmarks, sector ETFs, equities, the Tenaz
observation and company announcements. Each dataset is independent: a failure keeps that
dataset's last-good file and the rest continue. Bars from unfinished sessions are not used.

Never runs macro_engine.py. macro_events.json, data/private/ and the frozen valuation
baselines are hashed before and after; a change is reported as a failure and reverted.

Exit status: 0 all succeeded, 1 something failed or was partial, 2 another refresh is running.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import sys
import tempfile
import time
from datetime import datetime, timezone

import commodity_tracker as ct
import series_guard

STATUS_FILE = os.path.join("cache", "refresh_status.json")
LOCK_FILE = os.path.join("cache", "refresh.lock")
LOCK_STALE_S = 30 * 60

FX_FILE, FX_META = "fx_data.json", "fx_data_meta.json"
FX_MAP = {
    "EUR/USD": "EURUSD=X", "GBP/USD": "GBPUSD=X", "AUD/USD": "AUDUSD=X",
    "USD/CAD": "CAD=X", "USD/JPY": "JPY=X", "USD/CHF": "CHF=X", "USD/CNY": "CNY=X",
    "EUR/CAD": "EURCAD=X", "US Dollar Index": "DX-Y.NYB",
}
BENCH_FILE, BENCH_META = "benchmark_data.json", "benchmark_data_meta.json"
BENCH_MAP = {
    "S&P 500": "^GSPC", "S&P/TSX Composite": "^GSPTSE", "US 10Y Yield": "^TNX", "VIX": "^VIX",
    "TTF Gas (EUR/MWh)": "TTF=F",
}
BENCH_MARKET = {"^GSPTSE": "TSX", "TTF=F": "ICEEU"}
DATASETS = ("news", "commodities", "fx", "benchmarks", "sectors", "equities", "tenaz", "company")
LABELS = {"news": "News", "commodities": "Commodities", "fx": "FX", "benchmarks": "Benchmarks", "sectors": "Sector ETFs",
          "equities": "Equities", "tenaz": "TNZ observation", "company": "Company news"}


def now_utc():
    return datetime.now(timezone.utc)


# --------------------------------------------------------------------- lock --

def _alive(pid):
    if os.name == "nt":
        import ctypes
        kernel = ctypes.windll.kernel32
        handle = kernel.OpenProcess(0x1000, False, int(pid))
        if not handle:
            return False
        code = ctypes.c_ulong()
        kernel.GetExitCodeProcess(handle, ctypes.byref(code))
        kernel.CloseHandle(handle)
        return code.value == 259
    try:
        os.kill(int(pid), 0)
        return True
    except OSError:
        return False


def acquire(root):
    """Create the lock or return the reason it is held. A dead or 30-minute-old holder is cleared."""
    path = os.path.join(root, LOCK_FILE)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for _ in range(2):
        try:
            fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            with os.fdopen(fd, "w") as fh:
                json.dump({"pid": os.getpid(), "started": time.time()}, fh)
            return ""
        except FileExistsError:
            try:
                with open(path, encoding="utf-8") as fh:
                    held = json.load(fh)
                fresh = time.time() - float(held["started"]) < LOCK_STALE_S and _alive(held["pid"])
            except (OSError, ValueError, KeyError, TypeError):
                held = {}
                try:
                    fresh = time.time() - os.path.getmtime(path) < LOCK_STALE_S
                except OSError:
                    continue
            if fresh:
                return "another refresh is running (pid %s)" % held.get("pid", "unknown")
            try:
                os.remove(path)
            except OSError:
                pass
    return "the refresh lock could not be taken"


def release(root):
    try:
        os.remove(os.path.join(root, LOCK_FILE))
    except OSError:
        pass


# ---------------------------------------------------------- protected files --

def protected_blobs(root):
    paths = ["macro_events.json", os.path.join("model", "baseline-stage4.json"), os.path.join("model", "baseline-audit.json")]
    private = os.path.join(root, "data", "private")
    if os.path.isdir(private):
        paths += [os.path.join("data", "private", n) for n in os.listdir(private) if n.endswith(".json")]
    out = {}
    for rel in paths:
        try:
            with open(os.path.join(root, rel), "rb") as fh:
                out[rel] = fh.read()
        except OSError:
            pass
    return out


# The terminal may save private notes while a refresh runs, so only the curated files are reverted.
def check_protected(root, blobs):
    problems = []
    for rel, blob in blobs.items():
        try:
            with open(os.path.join(root, rel), "rb") as fh:
                same = hashlib.sha256(fh.read()).digest() == hashlib.sha256(blob).digest()
        except OSError:
            same = False
        if same:
            continue
        if rel.startswith("data"):
            if not os.path.exists(os.path.join(root, rel)):
                problems.append("%s disappeared during the refresh; see your backup" % rel)
            continue
        ct.FileIO().write_atomic(os.path.join(root, rel), blob)
        problems.append("%s changed during the refresh and was restored" % rel)
    return problems


# ------------------------------------------------------------------ results --

def result(status, latest="", count=0, of=None, unit="instruments", detail=()):
    return {"status": status, "latest": latest, "count": count, "of": of, "unit": unit, "detail": [d for d in detail if d]}


def _series_result(res, notes, cmap):
    inst = {n: r for n, r in res["instruments"].items() if n in cmap}
    good = [r for r in inst.values() if r["status"] == "refreshed"]
    latest = max((r["coverage"]["last"] for r in good), default="")
    detail = []
    for name, rec in inst.items():
        if rec["status"] != "refreshed":
            last = (rec.get("coverage") or {}).get("last")
            why = "; ".join(rec["reasons"]).replace("provider error: ValueError: ", "").replace("response rejected: ", "")
            detail.append("%s not refreshed: %s%s" % (name, why, ". Kept through %s" % last if last else ""))
        elif rec["coverage"]["last"] < latest:
            detail.append("%s ends %s" % (name, rec["coverage"]["last"]))
    if res.get("dataset_error"):
        detail.append(res["dataset_error"])
    status = "failed" if not good or not res["dataset_replaced"] else "success" if len(good) == len(inst) else "partial"
    return result(status, latest, len(good) if status != "failed" else 0, len(inst), detail=detail)


def _staged(root, dataset, sidecar, run, verify):
    """Run a collector in a staging folder that holds copies of the live pair, then promote."""
    base = os.path.join(root, "cache")
    os.makedirs(base, exist_ok=True)
    stage = tempfile.mkdtemp(prefix="stage-", dir=base)
    try:
        for name in (dataset, sidecar):
            if os.path.exists(os.path.join(root, name)):
                shutil.copy2(os.path.join(root, name), stage)
        res = run(stage)
        if res["dataset_replaced"] and res["sidecar_written"]:
            series_guard.promote(root, stage, dataset, sidecar, verify)
        elif res["dataset_replaced"]:
            res["dataset_replaced"] = False
            res["dataset_error"] = "sidecar could not be written, so the dataset was not promoted"
        return res
    finally:
        shutil.rmtree(stage, ignore_errors=True)


def _quiet(*_a, **_k):
    pass


def _refresh_series(root, dataset, sidecar, cmap, market_of, now, downloader, decimals, options=None, collector="refresh_daily.py"):
    status, saved, _raw, why = ct.load_previous(os.path.join(root, dataset))
    if status == "invalid":
        return result("failed", detail=["%s is unreadable (%s) and was left alone. A copy may be in cache/last_good" % (dataset, why)])
    prior = {cmap[n]: ct.check_previous_series(e)[0] or {} for n, e in saved.items() if n in cmap}
    notes = {}
    guarded = series_guard.guard(downloader, prior, market_of, notes, now)
    res = _staged(root, dataset, sidecar, lambda stage: ct.run_refresh(
        guarded, output_dir=stage, dataset_file=dataset, sidecar_file=sidecar, clock=lambda: now, commodity_map=cmap,
        log=_quiet, decimals=decimals, download_options=options, collector=collector), ct.verify_consistency)
    return _series_result(res, notes, cmap)


# ----------------------------------------------------------------- datasets --

def run_news(ctx):
    import news_collector
    doc = news_collector.refresh(ctx["root"], ctx["now"])
    failed = [p for p in doc["providers"] if p["status"] == "failed"]
    empty = [p["id"] for p in doc["providers"] if p["status"] == "empty"]
    detail = ["%s failed: %s" % (p["id"], p["error"]) for p in failed]
    if empty:
        detail.append("answered with nothing relevant this week: %s" % ", ".join(empty))
    latest = max((i["published_at"] for i in doc["items"]), default="")
    status = {"ok": "success", "partial": "partial", "failed": "failed"}[doc["status"]]
    return result(status, latest[:16].replace("T", " ") + (" UTC" if latest else ""), len(doc["items"]), unit="stories", detail=detail)


def run_commodities(ctx):
    return _refresh_series(ctx["root"], ct.DATASET_FILE, ct.SIDECAR_FILE, ct.COMMODITY_MAP, lambda s: "CME", ctx["now"],
                           ctx["download"], 2, collector="commodity_tracker.py")


def run_fx(ctx):
    return _refresh_series(ctx["root"], FX_FILE, FX_META, FX_MAP, lambda s: "FX", ctx["now"], ctx["download"], 5)


def run_benchmarks(ctx):
    return _refresh_series(ctx["root"], BENCH_FILE, BENCH_META, BENCH_MAP, lambda s: BENCH_MARKET.get(s, "NYSE"), ctx["now"],
                           ctx["download"], 3)


def run_sectors(ctx):
    import sector_tracker as st
    root, now = ctx["root"], ctx["now"]
    status, saved, _raw, why = ct.load_previous(os.path.join(root, st.DATASET_FILE))
    if status == "invalid":
        return result("failed", detail=["%s is unreadable (%s) and was left alone" % (st.DATASET_FILE, why)])
    prior = {s: st.check_previous_points(saved[s])[0] or {} for s in st.SECTOR_SYMBOLS if s in saved}
    notes = {}
    guarded = series_guard.guard(ctx["sector_download"], prior, lambda s: "NYSE", notes, now)
    res = _staged(root, st.DATASET_FILE, st.SIDECAR_FILE,
                  lambda stage: st.run_refresh(guarded, stage, clock=lambda: now, log=_quiet), st.verify_consistency)
    return _series_result(res, notes, {s: s for s in st.SECTOR_SYMBOLS})


def yahoo_symbol(ticker, exchange=""):
    ticker = (ticker or "").strip().upper()
    if ticker.startswith("^") or "." in ticker or "=" in ticker:
        return ticker
    suffix = {"TSX": ".TO", "TSXV": ".V", "TSX-V": ".V", "NEO": ".NE", "CSE": ".CN", "LSE": ".L"}
    return ticker + suffix.get((exchange or "").strip().upper(), "")


def position_symbols(root):
    """(held, watched) provider symbols from the private files. Reads only."""
    def read(name):
        try:
            with open(os.path.join(root, "data", "private", name), encoding="utf-8") as fh:
                return json.load(fh)
        except (OSError, json.JSONDecodeError):
            return {}
    held = [yahoo_symbol(r.get("underlying") or r.get("ticker"), r.get("underlying_exchange") or r.get("exchange")) for r in read("holdings.json").get("holdings") or [] if r.get("instrument_type", "equity") == "equity" or r.get("underlying")]
    watched = [yahoo_symbol(r.get("ticker"), r.get("exchange")) for r in read("watchlist.json").get("watchlist") or []]
    held = list(dict.fromkeys(s for s in held if s))
    return held, [s for s in dict.fromkeys(watched) if s and s not in held]


def run_equities(ctx):
    import equity_engine
    held, watched = position_symbols(ctx["root"])
    res = equity_engine.refresh_prices(ctx["root"], held + watched, ctx["download"], ctx["now"])
    detail = ["%s kept from last refresh: %s" % kv for kv in sorted(res["failures"].items())]
    detail.append("Held: %s. Watched: %s" % (", ".join(held) or "none", ", ".join(watched) or "none"))
    return result("partial" if res["failures"] else "success", max(res["latest"].values()), len(res["refreshed"]), res["requested"], detail=detail)


def run_tenaz(ctx):
    import refresh_tenaz_observation as tz
    code = tz.main(quiet=True)
    with open(os.path.join(ctx["root"], tz.OUT), encoding="utf-8") as fh:
        doc = json.load(fh)
    done = [r for r in doc.get("sessions") or [] if r.get("complete")]
    last = done[-1] if done else {}
    line = "Close CAD %.2f" % last["rawClose"] if last else ""
    if code:
        return result("failed", last.get("date", ""), 0, 1, detail=[(doc.get("refresh") or {}).get("error"), "Last-good observation kept"])
    return result("success", last.get("date", ""), 1, 1, detail=[line])


def company_releases(root, items):
    """Filings and press releases whose headline names a held or watched company."""
    out = []
    for name, key in (("holdings.json", "holdings"), ("watchlist.json", "watchlist")):
        try:
            with open(os.path.join(root, "data", "private", name), encoding="utf-8") as fh:
                rows = json.load(fh).get(key) or []
        except (OSError, ValueError, AttributeError):
            continue
        for row in rows:
            company = re.sub(r"\b(corp(oration)?|inc(orporated)?|ltd|limited|company|co|plc)\b\.?|[,.]", "", row.get("company") or "", flags=re.I).strip()
            symbol = yahoo_symbol(row.get("ticker"), row.get("exchange"))
            if len(company) < 4 or not symbol:
                continue
            rx = re.compile(r"\b%s\b" % re.escape(company), re.I)
            for item in items:
                if rx.search(item.get("headline") or "") and re.match(r"https?://", item.get("url") or ""):
                    when = material_time(item.get("time"))
                    if when:
                        out.append({"symbol": symbol, "headline": item["headline"], "publisher": item["publisher"], "published_at": when, "link": item["url"]})
    return out


def material_time(text):
    import news_collector
    when = news_collector.parse_time(text)[0]
    return news_collector.iso(when) if when else ""


def run_company(ctx):
    import material_feed
    import news_collector
    held, watched = position_symbols(ctx["root"])
    filings = material_feed.refresh(ctx["now"])
    extra = company_releases(ctx["root"], filings["items"])
    doc = news_collector.refresh_company(ctx["root"], held + watched, ctx["now"], extra=extra)
    detail = ["%s failed: %s" % (p["symbol"], p["error"]) for p in doc["providers"] if p["status"] == "failed"]
    bad = len(detail)
    for p in filings["providers"]:
        if p["error"]:
            detail.append("%s failed: %s" % (p["name"], p["error"]))
    failures = len(detail)
    total = len(doc["providers"]) + len(filings["providers"])
    latest = max((i["published_at"] for i in doc["items"]), default="")[:10]
    if doc["providers"] and bad == len(doc["providers"]):
        status = "failed"
    else:
        status = "failed" if failures == total else "partial" if failures else "success"
    return result(status, latest, len(doc["items"]), unit="announcements", detail=detail)


RUNNERS = {"news": run_news, "commodities": run_commodities, "fx": run_fx, "benchmarks": run_benchmarks,
           "sectors": run_sectors, "equities": run_equities, "tenaz": run_tenaz, "company": run_company}


def _default_context(root):
    import logging
    import sector_tracker
    logging.getLogger("yfinance").setLevel(logging.CRITICAL)

    def quiet(fn):
        def call(symbols, start, end, **kw):
            # The provider treats `end` as exclusive. Ask one day further; unfinished bars are filtered later.
            from datetime import date, timedelta
            stop = (date.fromisoformat(end) + timedelta(days=1)).isoformat()
            import contextlib
            import io
            with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                return fn(symbols, start, stop, **kw)
        return call
    return {"root": root, "now": now_utc(), "download": quiet(ct.yfinance_downloader), "sector_download": quiet(sector_tracker.yfinance_downloader)}


def refresh(root, names=DATASETS, runners=None, context=None, log=print):
    held = acquire(root)
    if held:
        log("Not started: %s." % held)
        return {"exit": 2, "error": held, "datasets": {}}
    previous_dir = os.getcwd()
    try:
        os.chdir(root)
        blobs = protected_blobs(root)
        ctx = context or _default_context(root)
        status_path = os.path.join(root, STATUS_FILE)
        try:
            with open(status_path, encoding="utf-8") as fh:
                saved = json.load(fh).get("datasets") or {}
        except (OSError, ValueError, AttributeError):
            saved = {}
        out = {}
        for name in names:
            log("  %s ..." % LABELS[name])
            began = time.time()
            try:
                res = (runners or RUNNERS)[name](ctx)
            except Exception as exc:  # noqa: BLE001 - one dataset never stops the others
                res = result("failed", detail=["%s: %s. Last-good data kept" % (type(exc).__name__, str(exc)[:300])])
            res["seconds"] = round(time.time() - began, 1)
            res["at"] = now_utc().strftime("%Y-%m-%dT%H:%M:%SZ")
            res["lastSuccess"] = res["at"] if res["status"] != "failed" else (saved.get(name) or {}).get("lastSuccess", "")
            out[name] = res
        problems = check_protected(root, blobs)
        doc = {"schema": "kutun_refresh_status_v1", "finishedAt": now_utc().strftime("%Y-%m-%dT%H:%M:%SZ"),
               "protected": problems, "labels": LABELS, "datasets": {**saved, **out}}
        ct.FileIO().write_atomic(status_path, json.dumps(doc, indent=1).encode("utf-8"))
        bad = problems or any(r["status"] != "success" for r in out.values())
        return {"exit": 1 if bad else 0, "datasets": out, "protected": problems}
    finally:
        os.chdir(previous_dir)
        release(root)


def report(res, log=print):
    log("")
    log("%-16s %-21s %-17s %s" % ("Dataset", "Latest observation", "Refreshed", "Result"))
    log("-" * 68)
    for name, r in res["datasets"].items():
        count = "%d%s %s" % (r["count"], "/%d" % r["of"] if r["of"] else "", "" if r["of"] else r["unit"])
        log("%-16s %-21s %-17s %s" % (LABELS[name], r["latest"] or "-", count.strip(), r["status"].upper()))
    notes = [(LABELS[n], d) for n, r in res["datasets"].items() if r["status"] != "success" for d in r["detail"]]
    if notes or res.get("protected"):
        log("")
        log("What did not refresh")
        for label, line in notes:
            log("  %s: %s" % (label, line))
        for line in res.get("protected") or []:
            log("  Protected: %s" % line)
    log("")
    log("Reload the browser to see the new data.")


def main(argv=None):
    p = argparse.ArgumentParser(description="Refresh every Kutun Terminal dataset.")
    p.add_argument("--only", default="", help="comma list of: %s" % ", ".join(DATASETS))
    args = p.parse_args(argv)
    names = tuple(n.strip() for n in args.only.split(",") if n.strip()) or DATASETS
    unknown = [n for n in names if n not in DATASETS]
    if unknown:
        print("Unknown dataset: %s. Choose from %s." % (", ".join(unknown), ", ".join(DATASETS)))
        return 2
    print("Kutun Terminal daily refresh")
    res = refresh(os.path.dirname(os.path.abspath(__file__)), names)
    if res["exit"] != 2:
        report(res)
    return res["exit"]


if __name__ == "__main__":
    sys.exit(main())
