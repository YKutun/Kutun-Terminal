"""Refresh Material News from official or publisher feeds.

Writes cache/material_feed.json. Does not write theses, prices, or credentials.
Keeps 120 days and at most 400 items per provider. A failed provider keeps its last
successful items and is labeled stale. Coverage dates use America/Toronto.
Run from the inner project folder:

    py material_feed.py
    py material_feed.py --serve 8765

The second command serves this inner folder at http://127.0.0.1:8765/ and accepts
refresh and private-save requests from this machine only. The regular data refresh is
`py refresh_daily.py`; POST /refresh-daily starts the same job.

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
from zoneinfo import ZoneInfo
from email.utils import parsedate_to_datetime
from urllib.request import Request, urlopen

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) KutunTerminal/1.0"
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


RETENTION_DAYS = 120
MAX_PER_PROVIDER = 400


def item_key(item: dict) -> str:
    return (item.get("url") or "").strip().lower() + "|" + (item.get("headline") or "").strip().lower()


def parse_time(value: str):
    text = (value or "").strip()
    if not text:
        return None
    try:
        return datetime.fromisoformat(text.replace("Z", "+00:00"))
    except ValueError:
        return None


def coverage_dates(items: list[dict]) -> tuple[str, str]:
    days = []
    for item in items:
        when = parse_time(item.get("time") or "")
        if when:
            days.append(when.astimezone(ZoneInfo("America/Toronto")).date().isoformat())
    if not days:
        return "", ""
    return min(days), max(days)


def merge_provider(old_items: list[dict], new_items: list[dict], now: datetime) -> list[dict]:
    """Keep prior observations and add new ones. Drop duplicates and items older than RETENTION_DAYS."""
    cutoff = now.timestamp() - RETENTION_DAYS * 86400
    seen = set()
    kept = []
    for item in list(new_items) + list(old_items):
        key = item_key(item)
        if not key.strip("|") or key in seen:
            continue
        seen.add(key)
        when = parse_time(item.get("time") or "")
        if when is not None and when.timestamp() < cutoff:
            continue
        kept.append(item)
    kept.sort(key=lambda row: row.get("time") or "", reverse=True)
    return kept[:MAX_PER_PROVIDER]


def load_cache() -> dict:
    if not os.path.exists(OUT):
        return {"schema": 1, "kind": "kutun-material-feed", "providers": [], "items": []}
    try:
        with open(OUT, encoding="utf-8") as fh:
            doc = json.load(fh)
    except (OSError, json.JSONDecodeError):
        return {"schema": 1, "kind": "kutun-material-feed", "providers": [], "items": []}
    if not isinstance(doc, dict):
        return {"schema": 1, "kind": "kutun-material-feed", "providers": [], "items": []}
    doc.setdefault("providers", [])
    doc.setdefault("items", [])
    return doc


def build_document(previous: dict, results: list[dict], now: datetime) -> dict:
    """results entries: id, name, coverage, items (success) or error (failure)."""
    prev_items: dict[str, list[dict]] = {}
    for item in previous.get("items") or []:
        prev_items.setdefault(item.get("provider") or "", []).append(item)
    prev_meta = {row.get("id"): row for row in (previous.get("providers") or [])}
    providers = []
    items: list[dict] = []
    now_iso = now.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    for result in results:
        pid = result["id"]
        old = prev_items.get(pid, [])
        if result.get("error"):
            status = "stale" if old else "unavailable"
            kept = old
            last = (prev_meta.get(pid) or {}).get("lastSuccess") or ""
            error = result["error"]
        else:
            kept = merge_provider(old, result.get("items") or [], now)
            status = "empty" if not kept else "ok"
            last = now_iso
            error = ""
        start, end = coverage_dates(kept)
        providers.append({
            "id": pid,
            "name": result["name"],
            "status": status,
            "coverage": result["coverage"],
            "itemCount": len(kept),
            "error": error,
            "lastSuccess": last,
            "coverageStart": start,
            "coverageEnd": end,
        })
        items.extend(kept)
    items.sort(key=lambda row: row.get("time") or "", reverse=True)
    statuses = {row["status"] for row in providers}
    if not statuses or statuses <= {"unavailable"}:
        overall = "unavailable"
    elif "stale" in statuses or "unavailable" in statuses:
        overall = "partial"
    else:
        overall = "ok"
    return {
        "schema": 1,
        "kind": "kutun-material-feed",
        "fetchedAt": now_iso,
        "retentionDays": RETENTION_DAYS,
        "status": overall,
        "providers": providers,
        "items": items,
    }


def write_cache(doc: dict) -> None:
    os.makedirs("cache", exist_ok=True)
    tmp = OUT + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, indent=2)
        fh.write("\n")
    os.replace(tmp, OUT)


def refresh(now: datetime | None = None) -> dict:
    previous = load_cache()
    moment = now or datetime.now(timezone.utc)
    results = []
    jobs = [
        ("sec-edgar", "SEC EDGAR latest filings", "US filings, plus Canadian issuers that file with the SEC. Acceptance time, not a SEDAR+ filing and not the issuer's press time.", SEC_URL, sec_items),
        ("globenewswire-canada", "GlobeNewswire Canada", "Canadian-distributed press releases from this publisher. Publication time. Not SEDAR+ and not every Canadian issuer.", GLOBE_URL, globe_items),
    ]
    for pid, name, coverage, url, parser in jobs:
        try:
            results.append({"id": pid, "name": name, "coverage": coverage, "items": parser(fetch(url))})
        except Exception as exc:  # noqa: BLE001 — keep the other provider and label this one stale
            results.append({"id": pid, "name": name, "coverage": coverage, "error": f"{type(exc).__name__}: {exc}"})
    doc = build_document(previous, results, moment)
    write_cache(doc)
    return doc


def serve(port: int) -> None:
    """Serve this folder and POST /refresh-news on loopback only."""
    import threading
    from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

    news_lock = threading.Lock()
    quote_lock = threading.Lock()
    market_lock = threading.Lock()
    market_state = {"running": False, "last": None}

    class Handler(SimpleHTTPRequestHandler):
        def end_headers(self):
            self.send_header("Cache-Control", "no-store")
            super().end_headers()

        def _json(self, code: int, payload: dict) -> None:
            body = json.dumps(payload).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _read_json(self) -> dict:
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0 or length > 400:
                return {}
            raw = self.rfile.read(length)
            try:
                parsed = json.loads(raw.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError):
                return {}
            return parsed if isinstance(parsed, dict) else {}

        def do_GET(self):
            path = self.path.split("?", 1)[0]
            if path == "/refresh-daily":
                host = (self.client_address or ("", 0))[0]
                if host not in ("127.0.0.1", "::1"):
                    self.send_error(403, "refresh is loopback only")
                    return
                self._json(200, {"ok": True, "running": market_state["running"], "last": market_state["last"]})
                return
            super().do_GET()

        def do_POST(self):
            host = (self.client_address or ("", 0))[0]
            if host not in ("127.0.0.1", "::1"):
                self.send_error(403, "refresh is loopback only")
                return
            origin = self.headers.get("Origin")
            if origin and origin not in ("http://127.0.0.1:%d" % port, "http://localhost:%d" % port):
                self.send_error(403, "requests from other sites are refused")
                return
            path = self.path.split("?", 1)[0]
            if path == "/refresh-news":
                if not news_lock.acquire(blocking=False):
                    self._json(429, {"ok": False, "error": "refresh already running"})
                    return
                try:
                    doc = refresh()
                    self._json(200, {"ok": True, "status": doc.get("status"), "fetchedAt": doc.get("fetchedAt")})
                finally:
                    news_lock.release()
                return
            if path == "/refresh-quote":
                if not quote_lock.acquire(blocking=False):
                    self._json(429, {"ok": False, "error": "quote refresh already running"})
                    return
                try:
                    import quote_feed
                    body = self._read_json()
                    result = quote_feed.refresh_quote(str(body.get("ticker") or ""), str(body.get("exchange") or ""))
                    self._json(200, {"ok": True, "status": result["entry"].get("status"), "error": result["entry"].get("error") or ""})
                finally:
                    quote_lock.release()
                return
            if path == "/refresh-daily":
                if not market_lock.acquire(blocking=False):
                    self._json(429, {"ok": False, "error": "a refresh is already running"})
                    return
                market_state["running"] = True

                def work():
                    try:
                        import refresh_daily
                        res = refresh_daily.refresh(os.getcwd(), log=lambda *_: None)
                        market_state["last"] = {"exit": res["exit"], "error": res.get("error", "")}
                    except Exception as exc:  # noqa: BLE001 - report the failure and keep the last datasets
                        market_state["last"] = {"exit": 1, "error": "%s: %s" % (type(exc).__name__, exc)}
                    finally:
                        market_state["running"] = False
                        market_lock.release()

                threading.Thread(target=work, daemon=True).start()
                self._json(202, {"ok": True, "started": True})
                return
            if path == "/save-private-watchlist":
                length = int(self.headers.get("Content-Length") or 0)
                if length <= 0 or length > 100000:
                    self._json(400, {"ok": False, "error": "watchlist body is empty or too large"})
                    return
                try:
                    doc = json.loads(self.rfile.read(length).decode("utf-8"))
                except (UnicodeDecodeError, json.JSONDecodeError):
                    self._json(400, {"ok": False, "error": "watchlist body is not JSON"})
                    return
                import watchlist_file
                result = watchlist_file.write_validated(watchlist_file.RELATIVE, doc)
                self._json(200 if result["ok"] else 409, result)
                return
            if path == "/import-private-holdings":
                length = int(self.headers.get("Content-Length") or 0)
                if length <= 0 or length > 200000:
                    self._json(400, {"ok": False, "error": "holdings body is empty or too large"})
                    return
                try:
                    doc = json.loads(self.rfile.read(length).decode("utf-8"))
                except (UnicodeDecodeError, json.JSONDecodeError):
                    self._json(400, {"ok": False, "error": "holdings body is not JSON"})
                    return
                import holdings_file
                result = holdings_file.write_if_empty(holdings_file.RELATIVE, doc)
                self._json(200 if result["ok"] else 409, result)
                return
            if path in ("/import-private-thesis", "/save-private-thesis"):
                length = int(self.headers.get("Content-Length") or 0)
                if length <= 0 or length > 2000000:
                    self._json(400, {"ok": False, "error": "thesis body is empty or too large"})
                    return
                try:
                    doc = json.loads(self.rfile.read(length).decode("utf-8"))
                except (UnicodeDecodeError, json.JSONDecodeError):
                    self._json(400, {"ok": False, "error": "thesis body is not JSON"})
                    return
                import thesis_file
                result = thesis_file.write_if_empty(thesis_file.RELATIVE, doc) if path == "/import-private-thesis" else thesis_file.write_validated(thesis_file.RELATIVE, doc)
                self._json(200 if result["ok"] else 409, result)
                return
            if path == "/save-private-coverage":
                length = int(self.headers.get("Content-Length") or 0)
                if length <= 0 or length > 2000000:
                    self._json(400, {"ok": False, "error": "coverage body is empty or too large"})
                    return
                try:
                    doc = json.loads(self.rfile.read(length).decode("utf-8"))
                except (UnicodeDecodeError, json.JSONDecodeError):
                    self._json(400, {"ok": False, "error": "coverage body is not JSON"})
                    return
                import coverage_file
                result = coverage_file.write_validated(coverage_file.RELATIVE, doc)
                self._json(200 if result["ok"] else 409, result)
                return
            if path == "/save-private-research-queue":
                length = int(self.headers.get("Content-Length") or 0)
                if length <= 0 or length > 100000:
                    self._json(400, {"ok": False, "error": "research-queue body is empty or too large"})
                    return
                try:
                    doc = json.loads(self.rfile.read(length).decode("utf-8"))
                except (UnicodeDecodeError, json.JSONDecodeError):
                    self._json(400, {"ok": False, "error": "research-queue body is not JSON"})
                    return
                import research_queue_file
                result = research_queue_file.write_validated(research_queue_file.RELATIVE, doc)
                self._json(200 if result["ok"] else 409, result)
                return
            if path == "/save-private-reviews":
                length = int(self.headers.get("Content-Length") or 0)
                if length <= 0 or length > 2000000:
                    self._json(400, {"ok": False, "error": "review body is empty or too large"})
                    return
                try:
                    doc = json.loads(self.rfile.read(length).decode("utf-8"))
                except (UnicodeDecodeError, json.JSONDecodeError):
                    self._json(400, {"ok": False, "error": "review body is not JSON"})
                    return
                import review_file
                result = review_file.write_validated(review_file.RELATIVE, doc)
                self._json(200 if result["ok"] else 409, result)
                return
            if path == "/refresh-tenaz-observation":
                import refresh_tenaz_observation
                code = refresh_tenaz_observation.main()
                self._json(200 if code == 0 else 500, {"ok": code == 0, "error": "" if code == 0 else "refresh failed; last-good observation kept"})
                return
            self.send_error(404, "unknown refresh")

    class Server(ThreadingHTTPServer):
        # On Windows address reuse lets a second copy share the port, and either copy may answer.
        allow_reuse_address = os.name != "nt"

    try:
        httpd = Server(("127.0.0.1", port), Handler)
    except OSError as exc:
        raise SystemExit(f"Port {port} is in use. Another Kutun Terminal window may be open: close it, or pass another port. ({exc})")
    print(f"Kutun Terminal at http://127.0.0.1:{port}/  (Ctrl+C stops it)", flush=True)
    httpd.serve_forever()


def main() -> None:
    import sys
    if len(sys.argv) >= 3 and sys.argv[1] == "--serve":
        serve(int(sys.argv[2]))
        return
    doc = refresh()
    print(f"wrote {OUT} items={len(doc['items'])} status={doc['status']} providers={[(p['id'], p['status'], p['itemCount']) for p in doc['providers']]}")


if __name__ == "__main__":
    main()
