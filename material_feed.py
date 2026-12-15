"""Refresh Material News from official or publisher feeds.

Writes cache/material_feed.json. Does not write theses, prices, or credentials.
Run from the inner project folder:

    py material_feed.py

Sources:
- SEC latest filings Atom (acceptance time, not the issuer's press time)
  https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&owner=include&start=0&count=40&output=atom
- GlobeNewswire Canada RSS (publication time; Canadian distribution, not SEDAR+)
  https://www.globenewswire.com/RssFeed/country/Canada/feedTitle/GlobeNewswire%20-%20News%20about%20Canada

SEDAR+ did not return a public filings feed. Quotes are not fetched here.
"""
from __future__ import annotations

import json
import os
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from urllib.request import Request, urlopen

UA = "Kutun Terminal personal research desk (local operator)"
OUT = os.path.join("cache", "material_feed.json")
SEC_URL = "https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&owner=include&start=0&count=40&output=atom"
GLOBE_URL = "https://www.globenewswire.com/RssFeed/country/Canada/feedTitle/GlobeNewswire%20-%20News%20about%20Canada"
ATOM = "{http://www.w3.org/2005/Atom}"


def fetch(url: str) -> bytes:
    req = Request(url, headers={"User-Agent": UA, "Accept": "application/atom+xml,application/rss+xml,application/xml,text/xml,*/*"})
    with urlopen(req, timeout=25) as res:
        return res.read()


def classify(text: str, form: str = "") -> list[str]:
    blob = f"{form} {text}".lower()
    found = []
    rules = [
        ("earnings", ("earnings", "10-k", "10-q", "20-f", "40-f", "item 2.02")),
        ("guidance", ("guidance", "outlook")),
        ("financing", ("offering", "prospectus", "s-1", "s-3", "f-1", "f-3", "424b", "bought deal")),
        ("m&a", ("merger", "acquisition", "arrangement", "sc to", "425", "defm")),
        ("regulation", ("regulation", "regulatory", "commission", "court")),
        ("operations", ("8-k", "operations", "production", "drilling", "outage", "contract")),
        ("macro", ("cpi", "payroll", "interest rate", "opec", "inventory")),
    ]
    for name, keys in rules:
        if any(k in blob for k in keys):
            found.append(name)
    return found


def tickers_from(text: str) -> list[str]:
    return sorted(set(re.findall(r"\(([A-Z]{1,5}(?:\.[A-Z]{1,2})?)\)", text or "")))


def sec_items(raw: bytes) -> list[dict]:
    root = ET.fromstring(raw)
    items = []
    for entry in root.findall(f"{ATOM}entry"):
        title = (entry.findtext(f"{ATOM}title") or "").strip()
        updated = (entry.findtext(f"{ATOM}updated") or "").strip()
        link = ""
        for node in entry.findall(f"{ATOM}link"):
            href = node.attrib.get("href") or ""
            if href:
                link = href
                break
        form = ""
        for cat in entry.findall(f"{ATOM}category"):
            form = cat.attrib.get("term") or form
        cats = classify(title, form)
        items.append({
            "id": (entry.findtext(f"{ATOM}id") or link or title)[:180],
            "provider": "sec-edgar",
            "headline": title,
            "publisher": "SEC EDGAR",
            "time": updated,
            "timeBasis": "SEC acceptance time, not the issuer's publication time",
            "url": link,
            "tickers": tickers_from(title),
            "categories": cats,
            "form": form,
            "matchReason": ("Form " + form) if form else "Latest SEC filings feed",
        })
    return items


def globe_items(raw: bytes) -> list[dict]:
    root = ET.fromstring(raw)
    items = []
    for item in root.findall("./channel/item"):
        title = (item.findtext("title") or "").strip()
        link = (item.findtext("link") or "").strip()
        pub = (item.findtext("pubDate") or "").strip()
        try:
            when = parsedate_to_datetime(pub).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        except (TypeError, ValueError, IndexError):
            when = ""
        cats = classify(title)
        items.append({
            "id": (link or title)[:180],
            "provider": "globenewswire-canada",
            "headline": title,
            "publisher": "GlobeNewswire",
            "time": when,
            "timeBasis": "Publisher publication time",
            "url": link,
            "tickers": tickers_from(title),
            "categories": cats,
            "form": "",
            "matchReason": "GlobeNewswire Canada RSS",
        })
    return items


def dedupe(items: list[dict]) -> list[dict]:
    seen = set()
    out = []
    for item in items:
        key = (item.get("url") or "").strip().lower() + "|" + (item.get("headline") or "").strip().lower()
        if key in seen:
            continue
        seen.add(key)
        out.append(item)
    return out


def main() -> None:
    providers = []
    items: list[dict] = []
    jobs = [
        ("sec-edgar", "SEC EDGAR latest filings", "US filings, plus Canadian issuers that file with the SEC. Not a SEDAR+ feed. The feed date is acceptance time.", SEC_URL, sec_items),
        ("globenewswire-canada", "GlobeNewswire Canada", "Canadian-distributed press releases from this publisher. Not every Canadian issuer and not SEDAR+ filings.", GLOBE_URL, globe_items),
    ]
    for pid, name, coverage, url, parser in jobs:
        try:
            parsed = parser(fetch(url))
            items.extend(parsed)
            providers.append({"id": pid, "name": name, "status": "ok", "coverage": coverage, "itemCount": len(parsed), "error": ""})
        except Exception as exc:  # noqa: BLE001 — record the provider failure, keep the other feed
            providers.append({"id": pid, "name": name, "status": "unavailable", "coverage": coverage, "itemCount": 0, "error": f"{type(exc).__name__}: {exc}"})
    items = dedupe(items)
    items.sort(key=lambda row: row.get("time") or "", reverse=True)
    doc = {
        "schema": 1,
        "kind": "kutun-material-feed",
        "fetchedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "providers": providers,
        "items": items[:120],
    }
    os.makedirs("cache", exist_ok=True)
    tmp = OUT + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, indent=2)
    os.replace(tmp, OUT)
    print(f"wrote {OUT} items={len(doc['items'])} providers={[(p['id'], p['status']) for p in providers]}")


if __name__ == "__main__":
    main()
