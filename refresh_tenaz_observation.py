"""Refresh the Tenaz market observation. On failure the last-good file is kept.

  py refresh_tenaz_observation.py

A daily bar is complete only after 16:00 America/Toronto on a session date.
Weekends have no session. Listed TSX holidays are treated as closed. Other
holidays are not encoded and are disclosed as a calendar limitation.
"""
from __future__ import annotations

import json
import os
import sys
from datetime import datetime, time, timezone
from zoneinfo import ZoneInfo

import fetch_listing_observation as listing

OUT = os.path.join("model", "tnz-market.json")
TZ = ZoneInfo("America/Toronto")
# TSX closures known for this window. Not a full exchange calendar.
HOLIDAYS = {"2026-12-25", "2026-12-28", "2027-01-01"}
EARLY_CLOSE = {"2026-12-24": time(13, 0)}


def session_complete(date_str, now):
    day = datetime.strptime(date_str, "%Y-%m-%d").date()
    if day.weekday() >= 5 or date_str in HOLIDAYS:
        return False
    if day < now.date():
        return True
    if day > now.date():
        return False
    close_at = EARLY_CLOSE.get(date_str, time(16, 0))
    return now.timetz().replace(tzinfo=None) >= close_at


def build(raw, bench, energy, news, now):
    sessions = []
    adj = {row["date"]: row["value"] for row in raw.get("adjustedClose") or []}
    for row in raw.get("rawClose") or []:
        sessions.append({
            "date": row["date"],
            "rawClose": row["value"],
            "adjustedClose": adj.get(row["date"]),
            "complete": session_complete(row["date"], now),
        })
    incomplete = [row for row in sessions if not row["complete"]]
    last_incomplete = incomplete[-1] if incomplete else None
    dividends = raw.get("dividendsInWindow") or []
    splits = raw.get("splitsInWindow") or []
    same = all(
        row["adjustedClose"] is None or abs(row["adjustedClose"] - row["rawClose"]) < 0.001
        for row in sessions
    )
    return {
        "schema": "kutun_market_observation_v1",
        "instrument": "tsx:TNZ",
        "providerSymbol": "TNZ.TO",
        "provider": "yfinance",
        "currency": raw.get("currency"),
        "exchange": "Toronto Stock Exchange",
        "exchangeCode": raw.get("exchange"),
        "timezone": raw.get("timezone") or "America/Toronto",
        "sessionCloseLocal": "16:00",
        "retrievedAt": raw.get("retrievedAt"),
        "pricePrecision": "daily bar, date only, not a timestamped print",
        "calendarNote": "Weekends are closed. Encoded: 2026-12-24 closes at 13:00, 2026-12-25 and 2026-12-28 and 2027-01-01 are closed. Other TSX holidays are not in this list.",
        "corroborated": None,
        "adjustment": {
            "rawField": "Close with auto_adjust false",
            "adjustedField": "Close with auto_adjust true",
            "dividendsInRetrievedYear": dividends,
            "splitsInRetrievedYear": splits,
            "rawEqualsAdjusted": same,
            "note": "Position value uses the raw close. The adjusted series is stored separately and is not the holding price.",
        },
        "incomplete": None if not last_incomplete else {
            "date": last_incomplete["date"],
            "rawClose": last_incomplete["rawClose"],
            "reason": "The bar is not a completed session at retrieval time in America/Toronto.",
        },
        "benchmarks": {
            "tsx": _last_complete(bench, now),
            "energy": _last_complete(energy, now),
        },
        "news": news,
        "sessions": sessions[-15:],
        "sharesVendor": raw.get("sharesOutstanding"),
        "refresh": {"ok": True, "at": raw.get("retrievedAt")},
        "adjustedHistory": [{"date": row["date"], "adjustedClose": row["adjustedClose"]} for row in sessions[-15:]],
    }


def _last_complete(doc, now):
    if not doc:
        return None
    rows = []
    for row in doc.get("rawClose") or []:
        if session_complete(row["date"], now):
            rows.append(row)
    if not rows:
        return {"symbol": doc.get("providerSymbol"), "status": "no completed session"}
    last = rows[-1]
    return {
        "symbol": doc.get("providerSymbol"),
        "currency": doc.get("currency"),
        "date": last["date"],
        "rawClose": last["value"],
        "status": "completed session",
    }


def missing_session(doc):
    """Yahoo omitted 2026-12-22. stockanalysis.com, citing S&P Global, shows CAD 48.54.
    The prior close 47.47 matches Yahoo's 21 Dec bar. This is a secondary close, not a Yahoo bar.
    """
    dates = {row["date"] for row in doc.get("sessions") or []}
    prior = [row for row in doc.get("sessions") or [] if row["date"] == "2026-12-21" and row.get("complete")]
    if "2026-12-22" in dates or not prior or abs(prior[0]["rawClose"] - 47.47) > 0.001:
        return None
    return {
        "date": "2026-12-22",
        "rawClose": 48.54,
        "adjustedClose": 48.54,
        "currency": "CAD",
        "complete": True,
        "source": "stockanalysis.com history, S&P Global Market Intelligence, close CAD 48.54 on 2026-12-22. Yahoo TNZ.TO omitted that session. The 21 Dec close of 47.47 matches Yahoo.",
        "url": "https://stockanalysis.com/quote/tsx/TNZ/history/",
        "basis": "raw close, secondary page",
    }


def news_for(symbol):
    try:
        import yfinance as yf
        items = yf.Ticker(symbol).news or []
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "error": str(exc), "items": []}
    out = []
    seen = set()
    for item in items:
        content = item.get("content") if isinstance(item, dict) else None
        title = (content or {}).get("title") or item.get("title")
        link = ((content or {}).get("canonicalUrl") or {}).get("url") or item.get("link")
        published = (content or {}).get("pubDate") or item.get("providerPublishTime")
        key = (title or "") + "|" + (link or "")
        if not title or key in seen:
            continue
        seen.add(key)
        out.append({
            "title": title,
            "url": link,
            "published": published,
            "retrievedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "match": "Yahoo news for TNZ.TO",
        })
    return {"ok": True, "items": out}


def main():
    now = datetime.now(TZ)
    previous = None
    if os.path.isfile(OUT):
        with open(OUT, encoding="utf-8") as fh:
            previous = json.load(fh)
    try:
        raw = listing.one("TNZ.TO")
        if raw.get("currency") != "CAD" or not raw.get("rawClose"):
            raise RuntimeError("TNZ.TO did not return a CAD close")
        bench = listing.one("^GSPTSE")
        energy = listing.one("XEG.TO")
        news = news_for("TNZ.TO")
        doc = build(raw, bench, energy, news, now)
        doc["corroborated"] = missing_session(doc)
        if previous:
            if previous.get("beta"):
                doc["beta"] = previous["beta"]
            if previous.get("filedFallback"):
                doc["filedFallback"] = previous["filedFallback"]
    except Exception as exc:  # noqa: BLE001
        if previous:
            previous["refresh"] = {"ok": False, "error": str(exc), "preserved": True}
            _write(previous)
            print("refresh failed; last-good observation kept:", exc)
            return 1
        print("refresh failed and no last-good file:", exc)
        return 1
    _write(doc)
    complete = [row for row in doc["sessions"] if row["complete"]]
    last = complete[-1] if complete else None
    print(json.dumps({"ok": True, "yahooLastComplete": last, "corroborated": doc.get("corroborated"), "incomplete": doc["incomplete"], "news": len((doc["news"] or {}).get("items") or [])}))
    return 0


def _write(doc):
    tmp = OUT + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, indent=2)
        fh.write("\n")
    os.replace(tmp, OUT)


if __name__ == "__main__":
    sys.exit(main())
