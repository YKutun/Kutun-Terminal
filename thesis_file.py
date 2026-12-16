"""Validate and store personal theses in data/private/thesis.json only.

Writes that one file. A migration import is refused when the file already
has theses. A later save replaces the document only after the schema checks.
"""
from __future__ import annotations

import json
import os

SCHEMA = "kutun_thesis_v1"
RELATIVE = os.path.join("data", "private", "thesis.json")


def validate(doc) -> list:
    errors = []
    if not isinstance(doc, dict) or doc.get("schema") != SCHEMA:
        return ["missing or unknown schema"]
    rows = doc.get("theses")
    if not isinstance(rows, list):
        return ["theses must be a list"]
    seen = set()
    for i, row in enumerate(rows):
        if not isinstance(row, dict):
            errors.append("theses[%s] must be an object" % i)
            continue
        ident = row.get("id")
        if not isinstance(ident, str) or not ident.strip():
            errors.append("theses[%s] id is required" % i)
        elif ident in seen:
            errors.append("duplicate thesis id " + ident)
        else:
            seen.add(ident)
    return errors


def load(path=RELATIVE) -> dict:
    if not os.path.isfile(path):
        return {"ok": True, "missing": True, "doc": {"schema": SCHEMA, "theses": []}}
    try:
        with open(path, "r", encoding="utf-8") as fh:
            doc = json.loads(fh.read())
    except (OSError, json.JSONDecodeError):
        return {"ok": False, "missing": False, "doc": None, "errors": ["private thesis file is not readable JSON"]}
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
    return {"ok": True, "written": True, "count": len(doc["theses"])}


def write_if_empty(path, doc) -> dict:
    current = load(path)
    if current.get("ok") and not current.get("missing") and current["doc"].get("theses"):
        return {"ok": False, "written": False, "errors": ["private thesis file already has theses; it was not overwritten"]}
    if current.get("ok") is False and not current.get("missing"):
        return {"ok": False, "written": False, "errors": current.get("errors") or ["existing file is invalid"]}
    return _write(path, doc)


def write_validated(path, doc) -> dict:
    return _write(path, doc)
