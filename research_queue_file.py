"""Store research-queue notes in data/private/research-queue.json only.

Reviewed flags and short notes are personal research records. They are not trades.
"""
from __future__ import annotations

import json
import os

SCHEMA = "kutun_research_queue_v1"
RELATIVE = os.path.join("data", "private", "research-queue.json")
ALLOWED = {"TNZ", "SU", "CNQ", "CVE", "LNG", "CCO"}


def empty() -> dict:
    return {"schema": SCHEMA, "updated": "", "items": {}}


def validate(doc) -> list:
    errors = []
    if not isinstance(doc, dict) or doc.get("schema") != SCHEMA:
        return ["missing or unknown schema"]
    items = doc.get("items")
    if not isinstance(items, dict):
        return ["items must be an object"]
    for ident, row in items.items():
        if ident not in ALLOWED:
            errors.append("unknown queue id " + str(ident))
            continue
        if not isinstance(row, dict):
            errors.append(ident + " must be an object")
            continue
        if "reviewed" in row and not isinstance(row.get("reviewed"), bool):
            errors.append(ident + " reviewed must be true or false")
        note = row.get("note", "")
        if not isinstance(note, str) or len(note) > 280:
            errors.append(ident + " note must be text of at most 280 characters")
    return errors


def load(path=RELATIVE) -> dict:
    if not os.path.isfile(path):
        return {"ok": True, "missing": True, "doc": empty()}
    try:
        with open(path, "r", encoding="utf-8") as fh:
            doc = json.loads(fh.read())
    except (OSError, json.JSONDecodeError):
        return {"ok": False, "missing": False, "doc": None, "errors": ["private research-queue file is not readable JSON"]}
    errors = validate(doc)
    return {"ok": not errors, "missing": False, "doc": doc, "errors": errors}


def write_validated(path, doc) -> dict:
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
    return {"ok": True, "written": True, "count": len(doc.get("items") or {})}
