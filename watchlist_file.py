"""Validate and store the watchlist in data/private/watchlist.json. A watched name is not a position."""
from __future__ import annotations

import json
import os
import re

SCHEMA = "kutun_watchlist_v1"
RELATIVE = os.path.join("data", "private", "watchlist.json")
TICKER = re.compile(r"^[A-Z0-9][A-Z0-9.\-=^]{0,14}$")


def validate(doc) -> list:
    if not isinstance(doc, dict) or doc.get("schema") != SCHEMA:
        return ["missing or unknown schema"]
    rows = doc.get("watchlist")
    if not isinstance(rows, list) or len(rows) > 200:
        return ["watchlist must be a list of at most 200 names"]
    errors, seen = [], set()
    for i, row in enumerate(rows):
        if not isinstance(row, dict) or not isinstance(row.get("ticker"), str) or not TICKER.match(row["ticker"]):
            errors.append("watchlist[%s] ticker is not valid" % i)
            continue
        for key in ("exchange", "company"):
            if not isinstance(row.get(key, ""), str) or len(row.get(key, "")) > 120:
                errors.append("watchlist[%s] %s must be short text" % (i, key))
        key = (row["ticker"], row.get("exchange", ""))
        if key in seen:
            errors.append("duplicate %s" % row["ticker"])
        seen.add(key)
    return errors


def write_validated(path, doc) -> dict:
    errors = validate(doc)
    if errors:
        return {"ok": False, "error": errors[0], "errors": errors}
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, indent=2)
        fh.write("\n")
    os.replace(tmp, path)
    return {"ok": True, "count": len(doc["watchlist"])}
