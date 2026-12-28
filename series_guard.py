"""Protect saved price history while a collector refreshes it.

guard() wraps a collector's downloader. For each symbol it
  1. drops bars that are not completed sessions (weekend, holiday, still open);
  2. rejects a response that ends before the saved history, or whose shared dates moved
     in a way a split does not explain (the saved series is then retained);
  3. adds back saved dates the provider left out, so one omitted day never erases a close.
A constant ratio across the shared dates is treated as a split and older saved prices are
rescaled by it. Everything done is recorded in `notes`.

promote() copies a staged dataset and sidecar over production only after the hash check,
and keeps the replaced pair in cache/last_good/. A failed replacement restores that pair.
"""
from __future__ import annotations

import math
import os
import shutil
from collections.abc import Mapping
from datetime import datetime, timezone
from statistics import median

import commodity_tracker as ct
import market_calendar as cal

REVISION_LIMIT = 0.02        # a shared close that moved more than 2% counts as materially revised
REVISION_SHARE = 0.01        # more than 1% of shared dates materially revised: refuse


def _finite(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def split_ratio(prev: dict, cand: dict):
    """Constant candidate/saved ratio away from 1, or None."""
    ratios = [cand[d] / prev[d] for d in prev if d in cand and prev[d] > 0 and cand[d] > 0]
    if len(ratios) < 5:
        return None
    mid = median(ratios)
    if abs(mid - 1) < 0.05 or sum(abs(r / mid - 1) < 0.02 for r in ratios) < 0.98 * len(ratios):
        return None
    return mid


def merge(prev: dict, cand: dict):
    """Return (merged, note). Raises ValueError when the candidate must be refused."""
    if not cand:
        raise ValueError("no completed session in the provider response")
    if not prev:
        return dict(cand), ""
    if max(cand) < max(prev):
        raise ValueError("provider ends %s, before the saved %s" % (max(cand), max(prev)))
    note = []
    ratio = split_ratio(prev, cand)
    if ratio is not None:
        prev = {d: p * ratio for d, p in prev.items()}
        note.append("saved prices rescaled by %.4f (split)" % ratio)
    shared = [d for d in prev if d in cand]
    if not shared and min(cand) > max(prev):
        raise ValueError("provider history does not overlap the saved history")
    moved = [d for d in shared if prev[d] and abs(cand[d] / prev[d] - 1) > REVISION_LIMIT]
    if len(moved) > max(3, REVISION_SHARE * len(shared)):
        raise ValueError("%d of %d shared closes moved more than %d%%; price basis may have changed" % (
            len(moved), len(shared), REVISION_LIMIT * 100))
    kept = [d for d in prev if d not in cand]
    if kept:
        note.append("%d saved date(s) absent from the provider were kept (latest %s)" % (len(kept), max(kept)))
    merged = {d: prev[d] for d in kept}
    merged.update(cand)
    return merged, "; ".join(note)


def completed(dates, prices, market, now):
    out, dropped = {}, []
    for d, p in zip(dates, prices):
        day = ct.parse_iso_date(d)
        if day is None or not _finite(p):
            continue
        if cal.is_complete(market, day, now):
            out[d] = float(p)
        elif day.weekday() >= 5 or day >= now.astimezone(timezone.utc).date():
            dropped.append(d)
        else:                       # past weekday the holiday rules exclude, yet the provider priced it
            out[d] = float(p)
    return out, dropped


def guard(downloader, saved: dict, market_of, notes: dict, now: datetime | None = None):
    """saved: symbol -> {date: price}. market_of: symbol -> market name."""
    moment = now or datetime.now(timezone.utc)

    def wrapped(symbols, start, end, **options):
        responses = downloader(symbols, start, end, **options)
        out = {}
        for sym in symbols:
            res = responses.get(sym)
            if not isinstance(res, Mapping) or len(res.get("dates") or []) != len(res.get("prices") or []):
                out[sym] = res
                continue
            cand, dropped = completed(res["dates"], res["prices"], market_of(sym), moment)
            try:
                merged, note = merge(saved.get(sym) or {}, cand)
            except ValueError as exc:
                out[sym] = exc
                continue
            days = sorted(merged)
            if dropped:
                note = "; ".join(x for x in (note, "unfinished bar %s not used" % dropped[-1]) if x)
            if note:
                notes[sym] = note
            out[sym] = {"dates": days, "prices": [merged[d] for d in days], "price_field": res.get("price_field")}
        return out

    return wrapped


def promote(root: str, stage: str, dataset: str, sidecar: str, verify) -> None:
    """Replace production from `stage`. verify(dataset_path, sidecar_path) -> {"status": ...}."""
    staged = [os.path.join(stage, dataset), os.path.join(stage, sidecar)]
    check = verify(*staged)
    if check["status"] != "consistent":
        raise RuntimeError("staged %s failed its hash check: %s" % (dataset, check["status"]))
    live = [os.path.join(root, dataset), os.path.join(root, sidecar)]
    keep = os.path.join(root, "cache", "last_good")
    os.makedirs(keep, exist_ok=True)
    backups = [os.path.join(keep, os.path.basename(p)) for p in live]
    for src, dst in zip(live, backups):
        if os.path.exists(src):
            shutil.copy2(src, dst)
    try:
        for src, dst in zip(staged, live):
            os.replace(src, dst)
        if verify(*live)["status"] != "consistent":
            raise RuntimeError("promoted %s failed its hash check" % dataset)
    except Exception:
        for src, dst in zip(backups, live):
            if os.path.exists(src):
                shutil.copy2(src, dst)
        raise
