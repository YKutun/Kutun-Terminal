"""End-of-day quotes from Alpha Vantage TIME_SERIES_DAILY.

Documentation: https://www.alphavantage.co/documentation/
That endpoint returns raw daily open, high, low, close, and volume. It is not
TIME_SERIES_DAILY_ADJUSTED. Compact output is a trading date, not a clock time.
The API key is read from ALPHAVANTAGE_API_KEY. It is never written to the cache.

Configured listings, and no others:
- TNZ on the Toronto Stock Exchange maps to TNZ.TRT. Tenaz Energy Corp. states
  that its common shares trade on the Toronto Stock Exchange under TNZ.
  Alpha Vantage documents the TSX suffix .TRT. The demo key refused TNZ.TRT,
  so this mapping is not a verified Tenaz response.
- IBM in the United States maps to IBM. The documentation sample and the demo
  key returned a daily series. The payload has no currency field.

OTC symbols are not accepted. A weekend is not counted as a missed session.
Exchange holidays are not on this calendar, so a holiday close can look stale.
"""
from __future__ import annotations

import json
import os
import re
from datetime import date, datetime, timedelta, timezone
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

OUT = os.path.join("cache", "quotes.json")
ENDPOINT = "https://www.alphavantage.co/query"
DOCS = "https://www.alphavantage.co/documentation/"
UA = "Kutun Terminal personal research desk (local operator)"
TIMEOUT = 20

LISTINGS = {
    ("TNZ", "TSX"): {
        "providerSymbol": "TNZ.TRT",
        "instrument": "Tenaz Energy Corp.",
        "exchange": "Toronto Stock Exchange",
        "listingTicker": "TNZ",
    },
    ("IBM", "US"): {
        "providerSymbol": "IBM",
        "instrument": "IBM",
        "exchange": "United States",
        "listingTicker": "IBM",
    },
}

DATE_KEY = re.compile(r"^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}:\d{2}))?$")


def map_listing(ticker: str, exchange: str) -> dict | None:
    key = ((ticker or "").strip().upper(), (exchange or "").strip().upper())
    row = LISTINGS.get(key)
    return dict(row) if row else None


def previous_weekday(ymd: str) -> str:
    current = date.fromisoformat(ymd)
    current -= timedelta(days=1)
    while current.weekday() >= 5:
        current -= timedelta(days=1)
    return current.isoformat()


def freshness(observed: str, today: str) -> str:
    """available on the same date or the previous weekday; otherwise stale."""
    if not observed or not today:
        return "unavailable"
    if observed == today or observed == previous_weekday(today):
        return "available"
    if observed < today:
        return "stale"
    return "available"


def parse_daily_response(payload: dict, listing: dict) -> dict:
    if not isinstance(payload, dict):
        return {"status": "unavailable", "error": "The provider response was not a document.", "observation": None}
    note = str(payload.get("Note") or "")
    info = str(payload.get("Information") or "")
    blob = (note + " " + info).lower()
    if "frequency" in blob or "rate limit" in blob or ("call" in blob and "minute" in blob):
        return {"status": "rate-limited", "error": "The provider rate limit was reached.", "observation": None}
    if payload.get("Error Message") or (info and "demo" in blob):
        return {"status": "unavailable", "error": "The provider did not return this listing.", "observation": None}
    meta = payload.get("Meta Data") or {}
    symbol = str(meta.get("2. Symbol") or "")
    if symbol != listing["providerSymbol"]:
        return {
            "status": "unavailable",
            "error": "The response symbol did not match the configured listing.",
            "observation": None,
        }
    series = payload.get("Time Series (Daily)") or {}
    bars = []
    for key, row in series.items():
        match = DATE_KEY.match(str(key).strip())
        close = (row or {}).get("4. close") if isinstance(row, dict) else None
        if not match or close in (None, ""):
            continue
        try:
            price = float(close)
        except (TypeError, ValueError):
            continue
        bars.append((match.group(1), match.group(2) or "", price))
    if not bars:
        return {"status": "unavailable", "error": "The daily series had no close.", "observation": None}
    bars.sort(reverse=True)
    observed, clock, price = bars[0]
    return {
        "status": "available",
        "error": "",
        "observation": {
            "providerSymbol": listing["providerSymbol"],
            "instrument": listing["instrument"],
            "listingTicker": listing["listingTicker"],
            "exchange": listing["exchange"],
            "price": price,
            "currency": "",
            "observedDate": observed,
            "observedTime": clock,
            "timeZone": str(meta.get("5. Time Zone") or ""),
            "adjusted": False,
            "adjustmentLabel": "unadjusted close",
            "timing": "end-of-day",
            "source": "Alpha Vantage TIME_SERIES_DAILY",
            "sourceUrl": DOCS,
            "origin": "provider",
        },
    }


def apply_result(previous: dict | None, parsed: dict, now_iso: str, today: str) -> dict:
    if parsed.get("status") == "available" and parsed.get("observation"):
        observation = dict(parsed["observation"])
        observation["retrievedAt"] = now_iso
        status = freshness(observation["observedDate"], today)
        return {
            "status": status,
            "error": "" if status == "available" else "The latest close is older than the previous weekday. Holidays are not on this calendar.",
            "observation": observation,
            "lastSuccess": now_iso,
        }
    if previous and previous.get("observation"):
        kept = dict(previous)
        kept["status"] = parsed.get("status") or "unavailable"
        kept["error"] = parsed.get("error") or "The refresh failed. The last observation is unchanged."
        kept["observation"] = dict(previous["observation"])
        kept["lastSuccess"] = previous.get("lastSuccess") or ""
        return kept
    return {
        "status": parsed.get("status") or "unavailable",
        "error": parsed.get("error") or "No quote is available.",
        "observation": None,
        "lastSuccess": "",
    }


def load_cache() -> dict:
    if not os.path.exists(OUT):
        return {"schema": 1, "kind": "kutun-quotes", "quotes": {}}
    try:
        with open(OUT, encoding="utf-8") as fh:
            doc = json.load(fh)
    except (OSError, json.JSONDecodeError):
        return {"schema": 1, "kind": "kutun-quotes", "quotes": {}}
    if not isinstance(doc, dict):
        return {"schema": 1, "kind": "kutun-quotes", "quotes": {}}
    doc.setdefault("schema", 1)
    doc.setdefault("kind", "kutun-quotes")
    doc.setdefault("quotes", {})
    return doc


def write_cache(doc: dict) -> None:
    os.makedirs("cache", exist_ok=True)
    tmp = OUT + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, indent=2)
        fh.write("\n")
    os.replace(tmp, OUT)


def _get(url: str) -> dict:
    request = Request(url, headers={"User-Agent": UA})
    with urlopen(request, timeout=TIMEOUT) as response:
        return json.loads(response.read().decode("utf-8"))


def fetch_daily(provider_symbol: str, api_key: str) -> dict:
    url = ENDPOINT + "?function=TIME_SERIES_DAILY&symbol=" + provider_symbol + "&outputsize=compact&apikey=" + api_key
    try:
        return _get(url)
    except (TimeoutError, URLError, HTTPError, json.JSONDecodeError):
        return _get(url)


def refresh_quote(ticker: str, exchange: str, now: datetime | None = None) -> dict:
    clean_ticker = (ticker or "").strip().upper()
    clean_exchange = (exchange or "").strip().upper()
    if not re.fullmatch(r"[A-Z0-9.]{1,12}", clean_ticker) or clean_exchange not in ("TSX", "US"):
        return {
            "ok": False,
            "key": "",
            "entry": {"status": "unavailable", "error": "The ticker or exchange was not accepted.", "observation": None, "lastSuccess": ""},
        }
    listing = map_listing(clean_ticker, clean_exchange)
    moment = now or datetime.now(timezone.utc)
    today = moment.astimezone(ZoneInfo("America/Toronto")).date().isoformat()
    now_iso = moment.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    cache = load_cache()
    key = clean_ticker + "|" + clean_exchange
    previous = (cache.get("quotes") or {}).get(key)
    if listing is None:
        parsed = {
            "status": "unavailable",
            "error": "That ticker and exchange are not a configured listing. TNZ on TSX and IBM in the United States are configured. An OTC symbol is not accepted.",
            "observation": None,
        }
    else:
        api_key = os.environ.get("ALPHAVANTAGE_API_KEY") or ""
        if not api_key:
            parsed = {
                "status": "unavailable",
                "error": "ALPHAVANTAGE_API_KEY is not set. Automated coverage is unverified. Restart the server after setting it, or record a manual observation.",
                "observation": None,
            }
        else:
            try:
                payload = fetch_daily(listing["providerSymbol"], api_key)
                parsed = parse_daily_response(payload, listing)
            except (TimeoutError, URLError, HTTPError, json.JSONDecodeError, OSError) as exc:
                parsed = {"status": "unavailable", "error": f"{type(exc).__name__}: the provider request failed.", "observation": None}
    entry = apply_result(previous if isinstance(previous, dict) else None, parsed, now_iso, today)
    cache["quotes"][key] = entry
    write_cache(cache)
    return {"ok": entry.get("observation") is not None or entry.get("status") == "available", "key": key, "entry": entry}
