"""Validate and store research coverage in data/private/coverage.json only.

Coverage records are research states. They are not holdings and not trades.
"""
from __future__ import annotations

import json
import os

SCHEMA = "kutun_coverage_v1"
RELATIVE = os.path.join("data", "private", "coverage.json")
STAGES = ("inbox", "screening", "researching", "decision-ready", "monitoring", "archived", "rejected")


def empty() -> dict:
    return {"schema": SCHEMA, "updated": "", "candidates": [], "previews": []}


def validate(doc) -> list:
    errors = []
    if not isinstance(doc, dict) or doc.get("schema") != SCHEMA:
        return ["missing or unknown schema"]
    rows = doc.get("candidates")
    if not isinstance(rows, list):
        return ["candidates must be a list"]
    seen_ids = set()
    seen_issuers = set()
    for i, row in enumerate(rows):
        if not isinstance(row, dict):
            errors.append("candidates[%s] must be an object" % i)
            continue
        ident = row.get("id")
        issuer = row.get("issuerId")
        if not isinstance(ident, str) or not ident.strip():
            errors.append("candidates[%s] id is required" % i)
        elif ident in seen_ids:
            errors.append("duplicate candidate id " + ident)
        else:
            seen_ids.add(ident)
        if not isinstance(issuer, str) or not issuer.strip():
            errors.append("candidates[%s] issuerId is required" % i)
        elif issuer in seen_issuers:
            errors.append("duplicate issuer " + issuer)
        else:
            seen_issuers.add(issuer)
        if row.get("stage") not in STAGES:
            errors.append("candidates[%s] stage is not a research state" % i)
        listings = row.get("listings")
        if not isinstance(listings, list) or not listings:
            errors.append("candidates[%s] needs at least one listing" % i)
    if not isinstance(doc.get("previews", []), list):
        errors.append("previews must be a list")
    return errors


def load(path=RELATIVE) -> dict:
    if not os.path.isfile(path):
        return {"ok": True, "missing": True, "doc": empty()}
    try:
        with open(path, "r", encoding="utf-8") as fh:
            doc = json.loads(fh.read())
    except (OSError, json.JSONDecodeError):
        return {"ok": False, "missing": False, "doc": None, "errors": ["private coverage file is not readable JSON"]}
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
    return {"ok": True, "written": True, "count": len(doc["candidates"])}


def write_validated(path, doc) -> dict:
    return _write(path, doc)
