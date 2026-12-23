"""Validate and store daily reviews in data/private/reviews.json only.

A saved review snapshot is append-only. An existing review id is not rewritten.
"""
from __future__ import annotations

import json
import os

SCHEMA = "kutun_reviews_v1"
RELATIVE = os.path.join("data", "private", "reviews.json")


def empty() -> dict:
    return {
        "schema": SCHEMA,
        "updated": "",
        "preferences": {
            "investableCapital": None,
            "cash": None,
            "maxPosition": None,
            "maxSector": None,
            "liquidityReserve": None,
            "reviewHorizon": None,
            "scenarioLossTolerance": None,
        },
        "reviews": [],
        "attribution": {"notes": "", "explanations": "", "evidenceNeeded": "", "manual": []},
        "catalystDates": {},
    }


def validate(doc) -> list:
    errors = []
    if not isinstance(doc, dict) or doc.get("schema") != SCHEMA:
        return ["missing or unknown schema"]
    if not isinstance(doc.get("reviews"), list):
        return ["reviews must be a list"]
    seen = set()
    for i, row in enumerate(doc["reviews"]):
        if not isinstance(row, dict):
            errors.append("reviews[%s] must be an object" % i)
            continue
        ident = row.get("id")
        if not isinstance(ident, str) or not ident.strip():
            errors.append("reviews[%s] id is required" % i)
        elif ident in seen:
            errors.append("duplicate review id " + ident)
        else:
            seen.add(ident)
        if not isinstance(row.get("observation"), dict):
            errors.append("reviews[%s] observation is required" % i)
    return errors


def load(path=RELATIVE) -> dict:
    if not os.path.isfile(path):
        return {"ok": True, "missing": True, "doc": empty()}
    try:
        with open(path, "r", encoding="utf-8") as fh:
            doc = json.loads(fh.read())
    except (OSError, json.JSONDecodeError):
        return {"ok": False, "missing": False, "doc": None, "errors": ["private review file is not readable JSON"]}
    errors = validate(doc)
    return {"ok": not errors, "missing": False, "doc": doc, "errors": errors}


def _write(path, doc) -> dict:
    errors = validate(doc)
    if errors:
        return {"ok": False, "written": False, "errors": errors}
    folder = os.path.dirname(path)
    if folder:
        os.makedirs(folder, exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, indent=2)
        fh.write("\n")
    os.replace(tmp, path)
    return {"ok": True, "written": True, "count": len(doc["reviews"])}


def write_validated(path, doc) -> dict:
    current = load(path)
    if current.get("ok") and not current.get("missing"):
        old = {row["id"]: row for row in current["doc"].get("reviews") or []}
        for row in doc.get("reviews") or []:
            prior = old.get(row.get("id"))
            if prior and prior != row:
                return {"ok": False, "written": False, "errors": ["saved review " + row["id"] + " is immutable"]}
        missing = [ident for ident in old if ident not in {row.get("id") for row in doc.get("reviews") or []}]
        if missing:
            return {"ok": False, "written": False, "errors": ["a saved review cannot be removed by this save"]}
    return _write(path, doc)
