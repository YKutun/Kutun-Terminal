"""Macro and geopolitical news for the Overview and Macro pages.

Writes live_news.json (the file app.js reads). Never opens macro_events.json.

Rolling window: 7 days. Items older than that are removed on every run, including when a
provider fails. A failed provider keeps its own unexpired items and is reported as failed;
a provider that answered but had nothing relevant is reported as empty.

Importance is a sum of published rules, applied to the headline only:
  official source                                        +2
  each matched topic rule (see TOPICS)                   +2 to +5, best rule per topic
  portfolio relevance (see PORTFOLIO)                    +2 to +5, best rule only
  each further independent publisher of the same story   +1, at most +3
  routine or commentary wording (see ROUTINE)            -3
High is 8 or more, Medium 4 to 7, Low below 4. The rules that fired are stored with the item.
A headline that matches no topic is not kept.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from html import unescape

OUT = "live_news.json"
SCHEMA = "kutun_news_v1"
WINDOW_DAYS = 7
TIMEOUT_S = 20
UA = "Mozilla/5.0 (compatible; KutunTerminal/1.0; personal research)"
# Some publishers refuse one agent string and accept another. Every string names this program.
UA_FULL = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) KutunTerminal/1.0"
UA_FOR = {"www.eia.gov": UA_FULL, "www.theguardian.com": "KutunTerminal/1.0 (personal research)"}
CNBC = "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id="

# id, publisher, official, url
SOURCES = [
    ("fed", "Federal Reserve", True, "https://www.federalreserve.gov/feeds/press_all.xml"),
    ("ecb", "European Central Bank", True, "https://www.ecb.europa.eu/rss/press.html"),
    ("boe", "Bank of England", True, "https://www.bankofengland.co.uk/rss/news"),
    ("boc", "Bank of Canada", True, "https://www.bankofcanada.ca/feed/"),
    ("boj", "Bank of Japan", True, "https://www.boj.or.jp/en/rss/whatsnew.xml"),
    ("bls", "US Bureau of Labor Statistics", True, "https://www.bls.gov/feed/bls_latest.rss"),
    ("bea", "US Bureau of Economic Analysis", True, "https://apps.bea.gov/rss/rss.xml"),
    ("eia", "US Energy Information Administration", True, "https://www.eia.gov/rss/todayinenergy.xml"),
    ("eia-press", "US Energy Information Administration", True, "https://www.eia.gov/rss/press_rss.xml"),
    ("wto", "World Trade Organization", True, "https://www.wto.org/library/rss/latest_news_e.xml"),
    ("un", "UN News", True, "https://news.un.org/feed/subscribe/en/news/topic/peace-and-security/feed/rss.xml"),
    ("gac", "Global Affairs Canada", True, "https://api.io.canada.ca/io-server/gc/news/en/v2?dept=departmentofforeignaffairstradeanddevelopment&sort=publishedDate&orderBy=desc&pick=50&format=atom"),
    ("bbc-world", "BBC News", False, "https://feeds.bbci.co.uk/news/world/rss.xml"),
    ("bbc-business", "BBC News", False, "https://feeds.bbci.co.uk/news/business/rss.xml"),
    ("guardian-world", "The Guardian", False, "https://www.theguardian.com/world/rss"),
    ("guardian-economics", "The Guardian", False, "https://www.theguardian.com/business/economics/rss"),
    ("aljazeera", "Al Jazeera", False, "https://www.aljazeera.com/xml/rss/all.xml"),
    ("cnbc-economy", "CNBC", False, CNBC + "20910258"),
    ("cnbc-energy", "CNBC", False, CNBC + "19836768"),
    ("cnbc-world", "CNBC", False, CNBC + "100727362"),
    ("nyt-world", "The New York Times", False, "https://rss.nytimes.com/services/xml/rss/nyt/World.xml"),
    ("nyt-economy", "The New York Times", False, "https://rss.nytimes.com/services/xml/rss/nyt/Economy.xml"),
    ("oilprice", "OilPrice.com", False, "https://oilprice.com/rss/main"),
]

# topic -> [(points, reason, pattern)], strongest first
TOPICS = {
    "Central banks": [
        (5, "Policy rate decision", r"\b(rate (decision|cut|hike|rise|increase)s?|(cuts?|raises?|holds?|hikes?|lowers?|keeps?|leaves?) .{0,30}\brates?|interest rates? (decision|cut|rise)|monetary policy (decision|statement)|fomc (statement|minutes))\b"),
        (3, "Central bank policy", r"\b(federal reserve|the fed|fed|fed's|fomc|ecb|bank of (england|canada|japan)|boj|central banks?|monetary policy|interest rates?|quantitative (easing|tightening)|bond buying|powell|lagarde|schnabel|macklem|ueda)\b"),
    ],
    "Macro data": [
        (4, "Major economic release", r"\b(cpi|inflation|consumer prices?|pce|payrolls?|unemployment|jobless|jobs report|gdp|recession)\b"),
        (3, "Economic or fiscal development", r"\b(econom(y|ic)|retail sales|industrial production|wages?|treasur(y|ies)|bond yields?|debt ceiling|budget|deficit|government shutdown|productivity|personal income|housing starts|dollar|euro|yen|currency|stock market|markets? (fall|slump|rally|tumble)s?)\b"),
    ],
    "Conflict": [
        (4, "Armed conflict or ceasefire", r"\b(wars?|invasions?|invades?|air ?strikes?|missiles?|drones? (attack|strike)s?|ceasefire|truce|troops? (kill|clash|cross|advance|mass|storm|seize)\w*|military (strike|operation|action)s?|shelling|bomb(s|ed|ing|ings)?|strikes on|nuclear (weapon|site|deal|talks|programme|program)s?)\b"),
        (2, "Geopolitical tension", r"\b(nato|ukraine|russian?|kremlin|putin|israeli?|gaza|hamas|hezbollah|iran(ian)?|houthis?|taiwan|north korea|syria|lebanon|red sea|peace (talks|deal|plan)|security council|coup|troops?|peacekeep(ers|ing)|defen[cs]e spending)\b"),
    ],
    "Sanctions and trade": [
        (4, "Sanctions, tariffs or export controls", r"\b(sanction(s|ed|ing)?|tariffs?|export (controls?|bans?|curbs?)|embargo|trade (war|truce|deal|agreement|talks|dispute)|import dut(y|ies)|price cap)\b"),
        (2, "Trade development", r"\b(wto|exports?|imports?|supply chains?|shipping|trade)\b"),
    ],
    "Energy and commodities": [
        (4, "Energy supply or price shock", r"\b(opec\+?|strait of hormuz|hormuz|pipelines?|lng|natural gas|gas prices?|oil prices?|crude|brent|wti|refiner(y|ies)|oil (output|supply|production|tankers?))\b"),
        (2, "Commodity market", r"\b(oil|gas|gold|silver|copper|wheat|corn|soybeans?|cocoa|uranium|lithium|rare earths?|coal|power grid|electricity|energy|mining|metals?|commodit(y|ies))\b"),
    ],
    "Financial stability": [
        (4, "Financial stress", r"\b(bank (failure|run|collapse|rescue)s?|financial (crisis|stability)|sovereign debt|defaults?|bailouts?|credit rating|downgrades?|liquidity|contagion)\b"),
    ],
}
PORTFOLIO = [
    (5, "Names the held company", r"\btenaz\b"),
    (3, "European gas exposure (Tenaz)", r"\b(ttf|dutch|netherlands|north sea|groningen|european? .{0,20}\bgas|eu .{0,20}\bgas|gas storage|lng)\b"),
    (2, "Canadian dollar or energy exposure", r"\b(bank of canada|canad(a|ian).{0,40}\b(econom|rate|inflation|oil|gas|energy|tariff|trade|dollar)|(econom|rate|inflation|oil|gas|energy|tariff|trade|dollar).{0,40}canad(a|ian))"),
]
ROUTINE = (-3, "Routine notice or commentary", r"\b(podcast|opinion|quiz|in pictures|photos?|review:|explainer|appoints?|appointment|vacanc(y|ies)|statistics on|auction results?|liquidity indicators|indicators for|bank of japan accounts|bonds held by|result of|weekly .{0,20}report|enforcement action|termination of|approval of application|working papers?|staff papers?|calendar|webcast|obituary|football|cricket|olympics?|recipe|celebrit(y|ies))\b")
_TOPICS = {t: [(p, why, re.compile(rx, re.I)) for p, why, rx in rules] for t, rules in TOPICS.items()}
_PORTFOLIO = [(p, why, re.compile(rx, re.I)) for p, why, rx in PORTFOLIO]
# Figures of speech that are not armed conflict.
_NOT_WAR = re.compile(r"\b(trade|chip|price|tariff|tech|bidding|culture|currency) (wars?|truce)\b|\bwar (premium|chest)\b", re.I)
_ROUTINE = re.compile(ROUTINE[2], re.I)
_STOP = set("a an the of to in on at for and or as by with from after over amid is are was be its it that this says say said new will has have".split())


# ------------------------------------------------------------------ parsing --

def fetch(url: str) -> bytes:
    import requests
    agent = UA_FOR.get(re.sub(r"^https?://([^/]+).*$", r"\1", url), UA)
    res = requests.get(url, headers={"User-Agent": agent, "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml, */*"}, timeout=TIMEOUT_S)
    res.raise_for_status()
    return res.content


def parse_time(text: str):
    """Return (aware UTC datetime, 'time'|'date') or (None, '')."""
    text = (text or "").strip()
    if not text:
        return None, ""
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", text):
        try:
            return datetime.strptime(text, "%Y-%m-%d").replace(tzinfo=timezone.utc), "date"
        except ValueError:
            return None, ""
    when = None
    try:
        when = datetime.fromisoformat(text.replace("Z", "+00:00"))
    except ValueError:
        try:
            when = parsedate_to_datetime(text)
        except (TypeError, ValueError, IndexError):
            return None, ""
    if when is None:
        return None, ""
    if when.tzinfo is None:
        when = when.replace(tzinfo=timezone.utc)
    return when.astimezone(timezone.utc), "time"


def _local(tag):
    return str(tag).rsplit("}", 1)[-1].lower()


def _clean(text):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", unescape(text or ""))).strip()


def parse_feed(raw: bytes) -> list[dict]:
    """RSS 2.0, RSS 1.0/RDF and Atom. Items without a headline, http(s) link or time are dropped."""
    if b"<!ENTITY" in raw[:4096]:
        raise ValueError("feed declares XML entities")
    root = ET.fromstring(raw.lstrip())
    out = []
    for node in root.iter():
        if _local(node.tag) not in ("item", "entry"):
            continue
        title = link = ""
        stamps = {}
        for child in node:
            name = _local(child.tag)
            if name == "title" and not title:
                title = _clean("".join(child.itertext()))
            elif name == "link" and not link:
                link = (child.attrib.get("href") or child.text or "").strip()
            elif name in ("pubdate", "published", "date", "issued", "updated"):
                stamps.setdefault(name, child.text or "")
        when, precision = None, ""
        for name in ("pubdate", "published", "date", "issued", "updated"):
            when, precision = parse_time(stamps.get(name, ""))
            if when:
                break
        if title and when and re.match(r"https?://", link, re.I):
            out.append({"headline": title, "link": link, "when": when, "precision": precision})
    return out


# ------------------------------------------------------------------ scoring --

def classify(headline: str):
    """Return (topics, [(points, reason)])."""
    topics, hits = [], []
    for topic, rules in _TOPICS.items():
        for points, why, rx in rules:
            if rx.search(_NOT_WAR.sub(" ", headline) if topic == "Conflict" else headline):
                topics.append(topic)
                hits.append((points, why))
                break
    return topics, hits


def score(headline: str, official: bool, other_publishers: int) -> dict:
    topics, hits = classify(headline)
    if official:
        hits.append((2, "Official source"))
    for points, why, rx in _PORTFOLIO:
        if rx.search(headline):
            hits.append((points, why))
            break
    if other_publishers:
        n = min(3, other_publishers)
        hits.append((n, "%d other publisher%s" % (other_publishers, "" if other_publishers == 1 else "s")))
    if _ROUTINE.search(headline):
        hits.append((ROUTINE[0], ROUTINE[1]))
    total = sum(p for p, _ in hits)
    tier = "High" if total >= 8 else "Medium" if total >= 4 else "Low"
    return {"score": total, "tier": tier, "reasons": [{"points": p, "reason": r} for p, r in hits]}


# ------------------------------------------------------------ deduplication --

def _tokens(headline):
    words = re.findall(r"[a-z0-9]+", re.sub(r"\bu\.s\.?", "us", headline.lower()))
    return frozenset(w[:-1] if len(w) > 4 and w.endswith("s") else w for w in words if w not in _STOP)


def same_story(a, b):
    if a["_t"] == b["_t"]:
        return bool(a["_t"])
    if abs((a["_w"] - b["_w"]).total_seconds()) > 48 * 3600:
        return False
    small = min(len(a["_t"]), len(b["_t"]))
    shared = len(a["_t"] & b["_t"])
    return small >= 4 and (shared / len(a["_t"] | b["_t"]) >= 0.6 or (shared >= 5 and shared / small >= 0.8))


def _link_key(link):
    return re.sub(r"[?#].*$", "", link).rstrip("/").lower()


def cluster(rows: list[dict]) -> list[dict]:
    """rows: flat reports. Returns stories; the lead is official first, then the earliest report."""
    seen, flat = set(), []
    for row in rows:
        key = _link_key(row["link"])
        if key in seen:
            continue
        seen.add(key)
        flat.append(dict(row, _t=_tokens(row["headline"]), _w=parse_time(row["published_at"])[0]))
    flat.sort(key=lambda r: (not r["official"], r["_w"]))
    groups = []
    for row in flat:
        for group in groups:
            if same_story(group[0], row):
                group.append(row)
                break
        else:
            groups.append([row])
    out = []
    for group in groups:
        lead = group[0]
        others = {r["publisher"] for r in group} - {lead["publisher"]}
        strip = lambda r: {k: v for k, v in r.items() if not k.startswith("_")}
        story = strip(lead)
        story["id"] = hashlib.sha1(_link_key(lead["link"]).encode()).hexdigest()[:12]
        story["categories"] = classify(lead["headline"])[0]
        story["importance"] = score(lead["headline"], lead["official"], len(others))
        story["alsoReported"] = [strip(r) for r in group[1:]]
        import news_places
        news_places.attach(story)
        out.append(story)
    out.sort(key=lambda s: s["published_at"], reverse=True)
    return out


REPORT_KEYS = ("headline", "publisher", "providerId", "official", "published_at", "time_precision", "link")


def flatten(doc) -> list[dict]:
    """Individual reports from a saved document. The legacy list has no provider and is not carried over."""
    out = []
    for story in (doc.get("items") or []) if isinstance(doc, dict) else []:
        for row in [story] + list(story.get("alsoReported") or []):
            if isinstance(row, dict) and all(k in row for k in REPORT_KEYS) and parse_time(row["published_at"])[0]:
                out.append({k: row[k] for k in REPORT_KEYS})
    return out


# ------------------------------------------------------------------ refresh --

def iso(when):
    return when.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def build(previous, results: dict, now: datetime, sources=SOURCES) -> dict:
    """results: provider id -> list of parsed items, or an Exception."""
    cutoff = now - timedelta(days=WINDOW_DAYS)
    old = [r for r in flatten(previous) if parse_time(r["published_at"])[0] >= cutoff]
    last = {p.get("id"): p.get("lastSuccess") for p in (previous.get("providers") or [])} if isinstance(previous, dict) else {}
    rows, providers = [], []
    for pid, publisher, official, url in sources:
        res = results.get(pid)
        kept = [r for r in old if r["providerId"] == pid]
        info = {"id": pid, "publisher": publisher, "official": official, "url": url, "error": "",
                "received": 0, "expired": 0, "offTopic": 0, "futureDated": 0}
        if res is None or isinstance(res, Exception):
            info["error"] = "%s: %s" % (type(res).__name__, str(res)[:160]) if res is not None else "not requested"
            info["lastSuccess"] = last.get(pid) or ""
            fresh = []
        else:
            info["received"], info["lastSuccess"] = len(res), iso(now)
            fresh = []
            for item in res:
                if item["when"] > now + timedelta(minutes=10):
                    info["futureDated"] += 1
                elif item["when"] < cutoff:
                    info["expired"] += 1
                elif not classify(item["headline"])[0]:
                    info["offTopic"] += 1
                else:
                    fresh.append({"headline": item["headline"], "publisher": publisher, "providerId": pid,
                                  "official": official, "published_at": iso(item["when"]),
                                  "time_precision": item["precision"], "link": item["link"]})
        links = {_link_key(r["link"]) for r in fresh}
        both = fresh + [r for r in kept if _link_key(r["link"]) not in links]
        info["itemCount"] = len(both)
        info["status"] = "failed" if info["error"] else ("ok" if both else "empty")
        providers.append(info)
        rows.extend(both)
    good = sum(p["status"] != "failed" for p in providers)
    return {
        "schema": SCHEMA,
        "fetchedAt": iso(now),
        "lastSuccess": iso(now) if good else (previous.get("lastSuccess") or "" if isinstance(previous, dict) else ""),
        "windowDays": WINDOW_DAYS,
        "status": "failed" if not good else "ok" if good == len(providers) else "partial",
        "method": "Headline rules only. High 8+, Medium 4-7, Low under 4. Each item lists the rules that fired.",
        "providers": providers,
        "items": cluster(rows),
    }


def load(path):
    try:
        with open(path, encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, json.JSONDecodeError):
        return {}


def write_json(path, doc):
    import commodity_tracker as ct
    ct.FileIO().write_atomic(path, (json.dumps(doc, indent=1, ensure_ascii=False, allow_nan=False) + "\n").encode("utf-8"), verify=ct.strict_loads)


def collect(sources=SOURCES, fetcher=fetch) -> dict:
    def one(source):
        try:
            return source[0], parse_feed(fetcher(source[3]))
        except Exception as exc:  # noqa: BLE001 - reported per provider
            return source[0], exc
    with ThreadPoolExecutor(max_workers=8) as pool:
        return dict(pool.map(one, sources))


def refresh(root=".", now=None, fetcher=fetch, sources=SOURCES) -> dict:
    path = os.path.join(root, OUT)
    results = collect(sources, fetcher)
    doc = build(load(path), results, now or datetime.now(timezone.utc), sources)
    write_json(path, doc)
    return doc


# ---------------------------------------------------- company announcements --

COMPANY_OUT = os.path.join("cache", "company_news.json")
COMPANY_DAYS = 120


def yahoo_rss(symbol):
    rows = parse_feed(fetch("https://feeds.finance.yahoo.com/rss/2.0/headline?s=%s&region=US&lang=en-US" % symbol))
    return [{"symbol": symbol, "headline": r["headline"], "publisher": "Yahoo Finance feed", "published_at": iso(r["when"]), "link": r["link"]} for r in rows]


def yahoo_company_news(symbol):
    """The Yahoo news API, or Yahoo's RSS feed when the API is refused."""
    import yfinance as yf
    try:
        listed = yf.Ticker(symbol).news or []
    except Exception:  # noqa: BLE001 - the RSS feed is the second attempt and reports its own error
        return yahoo_rss(symbol)
    out = []
    for item in listed:
        c = item.get("content") or {}
        when, _ = parse_time(c.get("pubDate") or "")
        link = (c.get("canonicalUrl") or {}).get("url") or (c.get("clickThroughUrl") or {}).get("url") or ""
        if c.get("title") and when and re.match(r"https?://", link):
            out.append({"symbol": symbol, "headline": _clean(c["title"]), "publisher": (c.get("provider") or {}).get("displayName") or "Yahoo Finance",
                        "published_at": iso(when), "link": link})
    return out


def refresh_company(root, symbols, now=None, fetcher=yahoo_company_news, extra=()) -> dict:
    now = now or datetime.now(timezone.utc)
    path = os.path.join(root, COMPANY_OUT)
    old = load(path)
    old = old if isinstance(old, dict) else {}
    cutoff = iso(now - timedelta(days=COMPANY_DAYS))
    items, providers = {}, []
    for row in old.get("items") or []:
        if row.get("published_at", "") >= cutoff:
            items[_link_key(row["link"]) + row["symbol"]] = row
    for sym in symbols:
        try:
            rows = fetcher(sym)
            for row in rows:
                if cutoff <= row["published_at"] <= iso(now):
                    items[_link_key(row["link"]) + sym] = row
            providers.append({"symbol": sym, "status": "ok" if rows else "empty", "received": len(rows), "error": ""})
        except Exception as exc:  # noqa: BLE001
            providers.append({"symbol": sym, "status": "failed", "received": 0, "error": "%s: %s" % (type(exc).__name__, str(exc)[:160])})
    for row in extra:
        if cutoff <= row["published_at"] <= iso(now):
            items[_link_key(row["link"]) + row["symbol"]] = row
    doc = {"schema": "kutun_company_news_v1", "fetchedAt": iso(now), "providers": providers,
           "items": sorted(items.values(), key=lambda r: r["published_at"], reverse=True)}
    os.makedirs(os.path.dirname(path), exist_ok=True)
    write_json(path, doc)
    return doc


if __name__ == "__main__":
    result = refresh()
    print("%s: %d stories" % (result["status"], len(result["items"])))
    for p in result["providers"]:
        print("  %-20s %-7s %3d kept of %3d  %s" % (p["id"], p["status"], p["itemCount"], p["received"], p["error"]))
