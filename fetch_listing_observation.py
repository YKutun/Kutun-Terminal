"""Fetch one listing with raw and adjusted closes. Does not rewrite equity_data.json."""
import json
import sys
from datetime import datetime, timezone

import yfinance as yf


def bar_rows(frame, field):
    rows = []
    if frame is None or frame.empty or field not in frame.columns:
        return rows
    for stamp, row in frame.iterrows():
        value = row.get(field)
        if value is None:
            continue
        try:
            number = float(value)
        except (TypeError, ValueError):
            continue
        if number != number:
            continue
        rows.append({"date": stamp.strftime("%Y-%m-%d"), "value": round(number, 4)})
    return rows


def one(symbol):
    ticker = yf.Ticker(symbol)
    info = ticker.info or {}
    raw = ticker.history(period="1y", auto_adjust=False, actions=True)
    adjusted = ticker.history(period="1y", auto_adjust=True, actions=False)
    dividends = []
    splits = []
    if raw is not None and not raw.empty:
        if "Dividends" in raw.columns:
            for stamp, row in raw.iterrows():
                amount = float(row.get("Dividends") or 0)
                if amount:
                    dividends.append({"date": stamp.strftime("%Y-%m-%d"), "amount": amount})
        if "Stock Splits" in raw.columns:
            for stamp, row in raw.iterrows():
                ratio = float(row.get("Stock Splits") or 0)
                if ratio:
                    splits.append({"date": stamp.strftime("%Y-%m-%d"), "ratio": ratio})
    return {
        "providerSymbol": symbol,
        "retrievedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "provider": "yfinance",
        "currency": info.get("currency"),
        "exchange": info.get("exchange"),
        "timezone": info.get("exchangeTimezoneName"),
        "longName": info.get("longName"),
        "sharesOutstanding": info.get("sharesOutstanding"),
        "rawClose": bar_rows(raw, "Close"),
        "adjustedClose": bar_rows(adjusted, "Close"),
        "dividendsInWindow": dividends,
        "splitsInWindow": splits,
    }


def main():
    symbols = sys.argv[1:] or ["TNZ.TO", "^GSPTSE", "CADUSD=X"]
    out = {symbol: one(symbol) for symbol in symbols}
    json.dump(out, sys.stdout)
    sys.stdout.write("\n")


if __name__ == "__main__":
    main()
