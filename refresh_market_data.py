"""Refresh market datasets without touching curated events, personal records, or the valuation model.

Commands, from the project folder:

  py material_feed.py --serve 8765
      Start the app at http://127.0.0.1:8765/

  py refresh_market_data.py --validate-only
      Check commodity and sector sidecars. No download and no replacement.

  py refresh_market_data.py
      Refresh commodities and equities in place through their own collectors.
      Stage sector ETFs, compare them, and leave the current sector file in place.
      Does not run macro_engine.py.

  py material_feed.py
      Refresh the news cache only.

Tenaz in the equity collector is the Toronto listing, Yahoo symbol TNZ.TO,
canonical id tsx:TNZ. There is no FX history collector. Commodity files are not FX.
Holdings quotes use POST /refresh-quote, not this command.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import tempfile
from datetime import datetime, timezone

PROTECTED = (
    "macro_events.json",
    os.path.join("model", "baseline-stage4.json"),
    os.path.join("model", "baseline-audit.json"),
)

DATASETS = ("commodities", "sectors", "equities")


def _sha(path: str) -> str:
    if not os.path.exists(path):
        return ""
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def _snapshot(root: str) -> dict:
    return {name: _sha(os.path.join(root, name)) for name in PROTECTED}


def _restore(root: str, before: dict, blobs: dict) -> list:
    changed = []
    for name, digest in before.items():
        path = os.path.join(root, name)
        if _sha(path) != digest and name in blobs:
            with open(path, "wb") as fh:
                fh.write(blobs[name])
            changed.append(name)
    return changed


def _read_blobs(root: str) -> dict:
    blobs = {}
    for name in PROTECTED:
        path = os.path.join(root, name)
        if os.path.exists(path):
            with open(path, "rb") as fh:
                blobs[name] = fh.read()
    return blobs


def validate_only(root: str) -> dict:
    import commodity_tracker
    import sector_tracker
    lines = []
    ok = True
    for label, module, data, side in (
        ("commodities", commodity_tracker, "commodities_data.json", "commodities_data_meta.json"),
        ("sectors", sector_tracker, "sector_historical.json", "sector_historical_meta.json"),
    ):
        res = module.verify_consistency(os.path.join(root, data), os.path.join(root, side))
        lines.append("%s %s: %s" % (label, res.get("status"), res.get("detail")))
        if res.get("status") != "consistent":
            ok = False
    equity = os.path.join(root, "equity_data.json")
    try:
        with open(equity, "r", encoding="utf-8") as fh:
            json.load(fh)
        lines.append("equities readable. Provider symbol for Tenaz is TNZ.TO (tsx:TNZ), not an OTC symbol.")
    except (OSError, json.JSONDecodeError) as exc:
        ok = False
        lines.append("equities unreadable: %s" % exc)
    lines.append("fx: no collector. Commodity history is not an FX history.")
    lines.append("news and holdings quotes are separate commands.")
    lines.append("macro_events.json was not opened for writing.")
    return {"ok": ok, "lines": lines, "exit": 0 if ok else 1}


def run_refresh(root: str, datasets: tuple, runners: dict | None = None) -> dict:
    before = _snapshot(root)
    blobs = _read_blobs(root)
    lines = []
    failures = []
    runners = runners or {}
    lock_path = os.path.join(root, "cache", "refresh.lock")
    os.makedirs(os.path.dirname(lock_path), exist_ok=True)
    if os.path.exists(lock_path):
        return {"ok": False, "lines": ["A refresh lock is already present. Nothing was replaced."], "exit": 2}
    with open(lock_path, "w", encoding="utf-8") as fh:
        fh.write(datetime.now(timezone.utc).isoformat())
    try:
        if "commodities" in datasets:
            code = (runners.get("commodities") or _run_commodities)(root)
            lines.append("commodities exit %s. The collector keeps the prior file when its own validation fails." % code)
            if code not in (0, None):
                failures.append("commodities")
        if "equities" in datasets:
            code = (runners.get("equities") or _run_equities)(root)
            lines.append("equities exit %s. TNZ.TO is the Toronto symbol. The candidate is not copied over a rejected refresh." % code)
            if code not in (0, None):
                failures.append("equities")
        if "sectors" in datasets:
            code, note = (runners.get("sectors") or _run_sectors)(root)
            lines.append(note)
            if code not in (0, None):
                failures.append("sectors")
        lines.append("fx: not refreshed. No FX collector is installed.")
        restored = _restore(root, before, blobs)
        if restored:
            failures.append("protected")
            lines.append("Restored protected files after a collector touched them: %s." % ", ".join(restored))
        else:
            lines.append("Curated events and frozen valuation baselines were unchanged.")
    finally:
        if os.path.exists(lock_path):
            os.remove(lock_path)
    return {"ok": not failures, "lines": lines, "exit": 0 if not failures else 1, "failures": failures}


def _run_commodities(root: str) -> int:
    import commodity_tracker
    return int(commodity_tracker.main(["--output-dir", root]))


def _run_equities(root: str) -> int:
    import equity_engine
    previous = os.getcwd()
    try:
        os.chdir(root)
        equity_engine.fetch_equity_data()
        return 0
    except SystemExit as exc:
        return int(exc.code or 0)
    finally:
        os.chdir(previous)


def _run_sectors(root: str):
    """Stage outside the app, compare, and do not promote."""
    import sector_tracker
    stage = tempfile.mkdtemp(prefix="kutun-sector-")
    code = int(sector_tracker.main(["--output-dir", stage]))
    if code != 0:
        return code, "sectors staged in %s and were not promoted. Collector exit %s." % (stage, code)
    import sector_candidate_compare
    out = os.path.join(stage, "compare.json")
    compare_code = sector_candidate_compare.main([
        "--production", os.path.join(root, "sector_historical.json"),
        "--candidate", os.path.join(stage, "sector_historical.json"),
        "--out-json", out,
    ])
    return 0, "sectors compared (exit %s). Production sector file was not replaced. Review %s before any manual copy." % (compare_code, out)


def main(argv=None) -> int:
    p = argparse.ArgumentParser(description="Refresh Kutun market datasets.")
    p.add_argument("--validate-only", action="store_true")
    p.add_argument("--datasets", default=",".join(DATASETS))
    p.add_argument("--root", default=".")
    args = p.parse_args(argv)
    root = os.path.abspath(args.root)
    if args.validate_only:
        result = validate_only(root)
    else:
        names = tuple(x.strip() for x in args.datasets.split(",") if x.strip())
        unknown = [n for n in names if n not in DATASETS]
        if unknown:
            print("Unknown dataset: %s" % ", ".join(unknown))
            return 2
        result = run_refresh(root, names)
    print("\n".join(result["lines"]))
    return int(result["exit"])


if __name__ == "__main__":
    sys.exit(main())
