"""Validate and store personal holdings in data/private/holdings.json only.

This module does not run shell commands. Import writes that one file, and only
when it is missing or its holdings list is empty.
"""
from __future__ import annotations

import json
import os
import re
from datetime import datetime

SCHEMA = "kutun_holdings_v1"
RELATIVE = os.path.join("data", "private", "holdings.json")
CURRENCIES = re.compile(r"^[A-Z]{3}$")
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
REQUIRED = ("id", "owner", "account", "company", "ticker", "exchange", "quantity", "purchase_date", "entry_price", "currency", "fees", "source")


def cost_before_fees(quantity, entry_price) -> float:
    return round(float(quantity) * float(entry_price) + 1e-9, 2)


def price_change(entry, market):
    entry = float(entry)
    if entry == 0:
        return None
    return (float(market) - entry) / entry


def _date_ok(value) -> bool:
    if not isinstance(value, str) or not DATE.match(value):
        return False
    try:
        datetime.strptime(value, "%Y-%m-%d")
    except ValueError:
        return False
    return True


def validate(doc) -> list:
    errors = []
    if not isinstance(doc, dict) or doc.get("schema") != SCHEMA:
        return ["missing or unknown schema"]
    rows = doc.get("holdings")
    if not isinstance(rows, list):
        return ["holdings must be a list"]
    seen = set()
    for i, row in enumerate(rows):
        where = "holdings[%s]" % i
        if not isinstance(row, dict):
            errors.append(where + " must be an object")
            continue
        for key in REQUIRED:
            if key not in row:
                errors.append(where + " missing " + key)
        if not isinstance(row.get("id"), str) or not row.get("id").strip():
            errors.append(where + " id is required")
        elif row["id"] in seen:
            errors.append("duplicate transaction id " + row["id"])
        else:
            seen.add(row["id"])
        for key in ("owner", "account", "company", "ticker", "exchange", "source"):
            if key in row and not isinstance(row.get(key), str):
                errors.append(where + " " + key + " must be text")
        if isinstance(row.get("ticker"), str) and not row["ticker"].strip():
            errors.append(where + " ticker is required")
        if isinstance(row.get("exchange"), str) and not row["exchange"].strip():
            errors.append(where + " exchange is required")
        qty = row.get("quantity")
        if isinstance(qty, bool) or not isinstance(qty, (int, float)) or qty <= 0:
            errors.append(where + " quantity must be a positive number; a sale is a separate transaction, not a negative quantity")
        if "purchase_date" in row and not _date_ok(row.get("purchase_date")):
            errors.append(where + " purchase_date must be a real YYYY-MM-DD date")
        price = row.get("entry_price")
        if isinstance(price, bool) or not isinstance(price, (int, float)):
            errors.append(where + " entry_price must be a number")
        currency = row.get("currency")
        if not isinstance(currency, str) or not CURRENCIES.match(currency):
            errors.append(where + " currency must be a three-letter code")
        fees = row.get("fees")
        if fees is not None and (isinstance(fees, bool) or not isinstance(fees, (int, float))):
            errors.append(where + " fees must be a number or null")
        side = row.get("side", "buy")
        if side not in ("buy", "sell"):
            errors.append(where + " side must be buy or sell")
        kind = row.get("instrument_type", "equity")
        if kind not in ("equity", "call", "put"):
            errors.append(where + " instrument_type must be equity, call or put")
        if kind in ("call", "put"):
            if not isinstance(row.get("strike"), (int, float)) or isinstance(row.get("strike"), bool):
                errors.append(where + " strike is required for an option")
            if not _date_ok(row.get("expiry")):
                errors.append(where + " expiry must be a real YYYY-MM-DD date")
            multiplier = row.get("multiplier", 100)
            if isinstance(multiplier, bool) or not isinstance(multiplier, (int, float)) or multiplier <= 0:
                errors.append(where + " multiplier must be a positive number")
    return errors


def option_total_cost(row) -> float:
    if row.get("total_paid") is not None:
        return round(float(row["total_paid"]) + 1e-9, 2)
    premium = float(row.get("premium_per_share", row.get("entry_price")))
    multiplier = float(row.get("multiplier", 100))
    fees = 0.0 if row.get("fees") is None else float(row["fees"])
    return round(float(row["quantity"]) * multiplier * premium + fees + 1e-9, 2)


def load(path: str) -> dict:
    if not os.path.exists(path):
        return {"ok": True, "missing": True, "doc": {"schema": SCHEMA, "holdings": []}, "errors": []}
    try:
        with open(path, "r", encoding="utf-8") as fh:
            doc = json.load(fh)
    except (OSError, json.JSONDecodeError) as exc:
        return {"ok": False, "missing": False, "doc": None, "errors": ["unreadable: %s" % exc]}
    errors = validate(doc)
    return {"ok": not errors, "missing": False, "doc": doc, "errors": errors}


def write_if_empty(path: str, doc) -> dict:
    errors = validate(doc)
    if errors:
        return {"ok": False, "error": errors[0], "written": False}
    current = load(path)
    if not current["missing"] and current["doc"] and current["doc"].get("holdings"):
        return {"ok": False, "error": "private file already has holdings; not overwritten", "written": False}
    os.makedirs(os.path.dirname(path), exist_ok=True)
    payload = json.dumps(doc, indent=2) + "\n"
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        fh.write(payload)
    os.replace(tmp, path)
    return {"ok": True, "written": True, "count": len(doc["holdings"])}
