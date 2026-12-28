"""Daily refresh: calendar, history guard, promotion, lock, failure preservation, news. No network."""
import json
import os
import sys
import tempfile
import time
import unittest
from datetime import date, datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import commodity_tracker as ct
import market_calendar as cal
import news_collector as nc
import refresh_daily as rd
import refresh_tenaz_observation as tz
import series_guard as sg
import watchlist_file as wf

NOW = datetime(2026, 12, 28, 1, 0, tzinfo=timezone.utc)


def write(path, text):
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(text)


def read(path):
    with open(path, encoding="utf-8") as fh:
        return fh.read()


class CalendarTests(unittest.TestCase):
    def test_known_holidays(self):
        self.assertEqual(cal.easter(2026), date(2026, 4, 5))
        for day in (date(2026, 1, 1), date(2026, 4, 3), date(2026, 7, 3), date(2026, 11, 26), date(2026, 12, 25)):
            self.assertFalse(cal.is_session("NYSE", day), day)
        for day in (date(2026, 5, 18), date(2026, 7, 1), date(2026, 12, 25), date(2026, 12, 28)):
            self.assertFalse(cal.is_session("TSX", day), day)
        self.assertTrue(cal.is_session("NYSE", date(2026, 12, 28)))
        self.assertTrue(cal.is_session("NYSE", date(2021, 12, 31)))     # Saturday New Year is not observed
        self.assertFalse(cal.is_session("TSX", date(2021, 12, 27)))
        self.assertFalse(cal.is_session("TSX", date(2021, 12, 28)))

    def test_open_session_and_early_close(self):
        day = date(2026, 12, 24)
        self.assertFalse(cal.is_complete("TSX", day, datetime(2026, 12, 24, 17, 59, tzinfo=timezone.utc)))
        self.assertTrue(cal.is_complete("TSX", day, datetime(2026, 12, 24, 18, 0, tzinfo=timezone.utc)))
        usual = date(2026, 12, 22)
        self.assertFalse(cal.is_complete("NYSE", usual, datetime(2026, 12, 22, 20, 59, tzinfo=timezone.utc)))
        self.assertTrue(cal.is_complete("NYSE", usual, datetime(2026, 12, 22, 21, 0, tzinfo=timezone.utc)))
        self.assertEqual(cal.latest_complete("TSX", NOW), day)


class GuardTests(unittest.TestCase):
    prev = {"2026-12-%02d" % d: 10.0 + d for d in range(1, 12)}

    def test_omitted_saved_date_is_kept(self):
        cand = {d: p for d, p in self.prev.items() if d != "2026-12-04"}
        cand["2026-12-14"] = 25.0
        merged, note = sg.merge(self.prev, cand)
        self.assertEqual(merged["2026-12-04"], 14.0)
        self.assertEqual(merged["2026-12-14"], 25.0)
        self.assertIn("kept", note)

    def test_refusals(self):
        with self.assertRaisesRegex(ValueError, "before the saved"):
            sg.merge(self.prev, {"2026-12-01": 11.0})
        with self.assertRaisesRegex(ValueError, "overlap"):
            sg.merge(self.prev, {"2026-12-20": 11.0})
        with self.assertRaisesRegex(ValueError, "price basis"):
            sg.merge(self.prev, {d: p * (1.1 if i % 2 else 1) for i, (d, p) in enumerate(self.prev.items())})
        with self.assertRaisesRegex(ValueError, "no completed"):
            sg.merge(self.prev, {})

    def test_split_rescales_kept_dates(self):
        cand = {d: p / 2 for d, p in self.prev.items() if d != "2026-12-04"}
        merged, note = sg.merge(self.prev, cand)
        self.assertAlmostEqual(merged["2026-12-04"], 7.0)
        self.assertIn("split", note)

    def test_unfinished_and_weekend_bars_are_dropped(self):
        now = datetime(2026, 12, 22, 18, 0, tzinfo=timezone.utc)
        out, dropped = sg.completed(["2026-12-19", "2026-12-21", "2026-12-22"], [1.0, 2.0, 3.0], "NYSE", now)
        self.assertEqual(out, {"2026-12-21": 2.0})
        self.assertEqual(dropped, ["2026-12-19", "2026-12-22"])


class PipelineTests(unittest.TestCase):
    """The FX path end to end with a fake provider."""
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = self.tmp.name
        self.now = datetime(2026, 12, 19, 12, 0, tzinfo=timezone.utc)
        day, self.days = date(2024, 1, 2), []
        while day <= date(2026, 12, 18):
            if day.weekday() < 5:
                self.days.append(day.isoformat())
            day += timedelta(days=1)

    def tearDown(self):
        self.tmp.cleanup()

    def provider(self, days, level=1.1, fail=()):
        def download(symbols, start, end, **_kw):
            out = {}
            for s in symbols:
                out[s] = RuntimeError("provider down") if s in fail else {
                    "dates": list(days), "prices": [level + i * 1e-5 for i in range(len(days))], "price_field": "Close"}
            return out
        return download

    def run_fx(self, download):
        return rd.run_fx({"root": self.root, "now": self.now, "download": download})

    def test_first_run_then_total_failure_keeps_file(self):
        res = self.run_fx(self.provider(self.days))
        self.assertEqual((res["status"], res["count"], res["latest"]), ("success", 9, "2026-12-18"), res)
        self.assertEqual(ct.verify_consistency(os.path.join(self.root, rd.FX_FILE), os.path.join(self.root, rd.FX_META))["status"], "consistent")
        before = read(os.path.join(self.root, rd.FX_FILE))
        res = self.run_fx(self.provider(self.days, fail=set(rd.FX_MAP.values())))
        self.assertEqual(res["status"], "failed")
        self.assertEqual(read(os.path.join(self.root, rd.FX_FILE)), before)
        self.assertFalse([n for n in os.listdir(os.path.join(self.root, "cache")) if n.startswith("stage-")])

    def test_one_failed_instrument_is_partial_and_retained(self):
        self.run_fx(self.provider(self.days[:-1]))
        res = self.run_fx(self.provider(self.days, fail={"EURUSD=X"}))
        self.assertEqual((res["status"], res["count"]), ("partial", 8), res)
        saved = json.loads(read(os.path.join(self.root, rd.FX_FILE)))
        self.assertEqual(saved["EUR/USD"]["labels"][-1], "2026-12-17")
        self.assertEqual(saved["GBP/USD"]["labels"][-1], "2026-12-18")
        self.assertTrue(any("EUR/USD" in d and "Kept through 2026-12-17" in d for d in res["detail"]), res["detail"])

    def test_truncated_history_does_not_erase_dates(self):
        self.run_fx(self.provider(self.days))
        self.run_fx(self.provider(self.days[1:]))      # same levels shifted by one step, well inside 2%
        saved = json.loads(read(os.path.join(self.root, rd.FX_FILE)))
        self.assertEqual(saved["EUR/USD"]["labels"][0], self.days[0])
        self.assertEqual(len(saved["EUR/USD"]["labels"]), len(self.days))

    def test_unreadable_saved_file_is_left_alone(self):
        path = os.path.join(self.root, rd.FX_FILE)
        write(path, "{broken")
        self.assertEqual(self.run_fx(self.provider(self.days))["status"], "failed")
        self.assertEqual(read(path), "{broken")

    def test_failed_promotion_restores_the_pair(self):
        self.run_fx(self.provider(self.days[:-1]))
        live = [os.path.join(self.root, n) for n in (rd.FX_FILE, rd.FX_META)]
        before = [read(p) for p in live]
        stage = os.path.join(self.root, "stage")
        write(os.path.join(stage, rd.FX_FILE), "new data")
        write(os.path.join(stage, rd.FX_META), "new meta")
        answers = iter(["consistent", "hash mismatch"])
        with self.assertRaises(RuntimeError):
            sg.promote(self.root, stage, rd.FX_FILE, rd.FX_META, lambda *_: {"status": next(answers)})
        self.assertEqual([read(p) for p in live], before)


class OrchestratorTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = self.tmp.name
        self.quiet = lambda *_: None

    def tearDown(self):
        self.tmp.cleanup()

    def go(self, runners, names):
        return rd.refresh(self.root, names, runners=runners, context={"root": self.root, "now": NOW}, log=self.quiet)

    def test_one_failure_does_not_stop_the_rest(self):
        def boom(_ctx):
            raise RuntimeError("no route")
        res = self.go({"news": boom, "fx": lambda c: rd.result("success", "2026-12-24", 9, 9)}, ("news", "fx"))
        self.assertEqual(res["exit"], 1)
        status = json.loads(read(os.path.join(self.root, rd.STATUS_FILE)))["datasets"]
        self.assertEqual((status["news"]["status"], status["fx"]["status"]), ("failed", "success"))
        self.assertIn("no route", status["news"]["detail"][0])
        self.assertEqual(status["news"]["lastSuccess"], "")
        self.assertFalse(os.path.exists(os.path.join(self.root, rd.LOCK_FILE)))
        res = self.go({"news": lambda c: rd.result("success")}, ("news",))
        self.assertEqual(res["exit"], 0)
        self.assertIn("fx", json.loads(read(os.path.join(self.root, rd.STATUS_FILE)))["datasets"])

    def test_live_lock_blocks_and_dead_lock_clears(self):
        lock = os.path.join(self.root, rd.LOCK_FILE)
        write(lock, json.dumps({"pid": os.getpid(), "started": time.time()}))
        self.assertEqual(self.go({"news": lambda c: rd.result("success")}, ("news",))["exit"], 2)
        self.assertTrue(os.path.exists(lock))
        write(lock, "busy")
        self.assertEqual(self.go({"news": lambda c: rd.result("success")}, ("news",))["exit"], 2)
        write(lock, json.dumps({"pid": os.getpid(), "started": time.time() - rd.LOCK_STALE_S - 1}))
        self.assertEqual(self.go({"news": lambda c: rd.result("success")}, ("news",))["exit"], 0)
        write(lock, json.dumps({"pid": 999999999, "started": time.time()}))
        self.assertEqual(self.go({"news": lambda c: rd.result("success")}, ("news",))["exit"], 0)

    def test_curated_files_are_restored(self):
        path = os.path.join(self.root, "macro_events.json")
        write(path, "keep")

        def touch(_ctx):
            write(path, "changed")
            return rd.result("success")
        res = self.go({"news": touch}, ("news",))
        self.assertEqual(read(path), "keep")
        self.assertEqual(res["exit"], 1)
        self.assertIn("restored", res["protected"][0])

    def test_never_uses_the_macro_engine(self):
        for name in ("refresh_daily.py", "news_collector.py", "material_feed.py"):
            self.assertNotRegex(read(os.path.join(ROOT, name)), r"(?m)^\s*(import|from) macro_engine")

    def test_symbols(self):
        self.assertEqual(rd.yahoo_symbol("tnz", "TSX"), "TNZ.TO")
        self.assertEqual(rd.yahoo_symbol("AAPL", "NASDAQ"), "AAPL")
        self.assertEqual(rd.yahoo_symbol("VET.TO", "TSX"), "VET.TO")
        write(os.path.join(self.root, "data", "private", "holdings.json"), json.dumps({"holdings": [{"ticker": "TNZ", "exchange": "TSX", "company": "Tenaz Energy Corp."}]}))
        write(os.path.join(self.root, "data", "private", "watchlist.json"), json.dumps({"watchlist": [{"ticker": "VET", "exchange": "TSX"}, {"ticker": "TNZ", "exchange": "TSX"}]}))
        self.assertEqual(rd.position_symbols(self.root), (["TNZ.TO"], ["VET.TO"]))
        rows = rd.company_releases(self.root, [
            {"headline": "Tenaz Energy Announces Results", "publisher": "GlobeNewswire", "time": "2026-12-20T12:00:00Z", "url": "https://x.test/a"},
            {"headline": "Another Energy Announces Results", "publisher": "GlobeNewswire", "time": "2026-12-20T12:00:00Z", "url": "https://x.test/b"}])
        self.assertEqual([r["link"] for r in rows], ["https://x.test/a"])


class TenazSessionTests(unittest.TestCase):
    def test_saved_close_survives_a_provider_gap(self):
        old = [{"date": "2026-12-21", "rawClose": 47.47, "complete": True}, {"date": "2026-12-22", "rawClose": 48.54, "complete": True}]
        new = [{"date": "2026-12-21", "rawClose": 47.47, "complete": True}, {"date": "2026-12-23", "rawClose": 48.41, "complete": True}]
        merged = tz.merge_sessions({"sessions": old}, new)
        self.assertEqual([(s["date"], s["rawClose"]) for s in merged], [("2026-12-21", 47.47), ("2026-12-22", 48.54), ("2026-12-23", 48.41)])


SOURCES = [("a", "Alpha", False, "https://a.test/f"), ("b", "Beta", False, "https://b.test/f"), ("cb", "Central Bank", True, "https://cb.test/f")]


def item(headline, hours, link):
    return {"headline": headline, "link": link, "when": NOW - timedelta(hours=hours), "precision": "time"}


class NewsTests(unittest.TestCase):
    def test_parses_rss_and_atom_and_drops_unusable_items(self):
        rss = b"""<rss><channel>
          <item><title>OPEC &amp;amp; allies cut <![CDATA[<b>output</b>]]></title><link>https://a.test/1</link><pubDate>Sun, 27 Dec 2026 12:00:00 +0200</pubDate></item>
          <item><title>No time</title><link>https://a.test/2</link></item>
          <item><title>Bad link</title><link>javascript:alert(1)</link><pubDate>Sun, 27 Dec 2026 12:00:00 GMT</pubDate></item></channel></rss>"""
        rows = nc.parse_feed(rss)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["headline"], "OPEC & allies cut output")
        self.assertEqual(nc.iso(rows[0]["when"]), "2026-12-27T10:00:00Z")
        atom = b'<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>T</title><link href="https://a.test/3"/><updated>2026-12-27T10:00:00Z</updated></entry></feed>'
        self.assertEqual(nc.parse_feed(atom)[0]["link"], "https://a.test/3")
        with self.assertRaises(ValueError):
            nc.parse_feed(b'<!DOCTYPE x [<!ENTITY a "b">]><rss/>')

    def test_expiry_future_offtopic_and_empty_versus_failed(self):
        first = nc.build({}, {
            "a": [item("Oil prices jump after OPEC cut", 1, "https://a.test/1"), item("Oil prices fall", 24 * 7 + 1, "https://a.test/old"),
                  item("Gold rallies", -5, "https://a.test/future"), item("Local bakery opens", 2, "https://a.test/off")],
            "b": [], "cb": RuntimeError("503")}, NOW, SOURCES)
        by = {p["id"]: p for p in first["providers"]}
        self.assertEqual([i["link"] for i in first["items"]], ["https://a.test/1"])
        self.assertEqual((by["a"]["expired"], by["a"]["futureDated"], by["a"]["offTopic"]), (1, 1, 1))
        self.assertEqual([by[k]["status"] for k in ("a", "b", "cb")], ["ok", "empty", "failed"])
        self.assertEqual(first["status"], "partial")
        # A provider failure keeps its unexpired items; the same item expires on its own seven days later.
        later = nc.build(first, {"a": RuntimeError("x"), "b": [], "cb": []}, NOW + timedelta(days=3), SOURCES)
        self.assertEqual(len(later["items"]), 1)
        self.assertEqual({p["id"]: p["lastSuccess"] for p in later["providers"]}["a"], first["fetchedAt"])
        gone = nc.build(later, {k: RuntimeError("x") for k in ("a", "b", "cb")}, NOW + timedelta(days=8), SOURCES)
        self.assertEqual((gone["items"], gone["status"]), ([], "failed"))
        self.assertEqual(gone["lastSuccess"], later["fetchedAt"])

    def test_syndicated_story_is_one_item(self):
        doc = nc.build({}, {
            "a": [item("U.S. and China Extend Trade Truce to July", 5, "https://a.test/1?utm=x"), item("US and China extend trade truce to July", 5, "https://a.test/1")],
            "b": [item("US and China agree to extend trade truce by six months", 4, "https://b.test/9"), item("Bank of Canada holds rates", 4, "https://b.test/8")],
            "cb": []}, NOW, SOURCES)
        self.assertEqual(len(doc["items"]), 2)
        story = [i for i in doc["items"] if "Truce" in i["headline"]][0]
        self.assertEqual([r["publisher"] for r in story["alsoReported"]], ["Beta"])
        self.assertIn("1 other publisher", [r["reason"] for r in story["importance"]["reasons"]])
        self.assertEqual(story["categories"], ["Sanctions and trade"])

    def test_scores_add_up_and_name_their_rules(self):
        s = nc.score("Bank of Canada holds rates as inflation slows", True, 0)
        self.assertEqual(s["score"], sum(r["points"] for r in s["reasons"]))
        self.assertEqual(s["tier"], "High")
        self.assertNotIn("Armed conflict or ceasefire", [r["reason"] for r in nc.score("Chip war widens as China weighs export ban", False, 0)["reasons"]])

    def test_legacy_list_is_replaced_not_carried(self):
        self.assertEqual(nc.flatten([{"headline": "March item", "published_at": "2026-03-15"}]), [])

    def test_company_failure_keeps_saved_rows(self):
        with tempfile.TemporaryDirectory() as tmp:
            row = {"symbol": "TNZ.TO", "headline": "h", "publisher": "p", "published_at": "2026-12-20T00:00:00Z", "link": "https://x.test/1"}
            self.assertEqual(len(nc.refresh_company(tmp, ["TNZ.TO"], NOW, lambda s: [row])["items"]), 1)

            def down(_s):
                raise RuntimeError("down")
            doc = nc.refresh_company(tmp, ["TNZ.TO"], NOW, down)
            self.assertEqual((len(doc["items"]), doc["providers"][0]["status"]), (1, "failed"))


class WatchlistFileTests(unittest.TestCase):
    def test_round_trip_and_rejection(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "p", "watchlist.json")
            good = {"schema": wf.SCHEMA, "watchlist": [{"ticker": "VET", "exchange": "TSX", "company": "Vermilion"}]}
            self.assertTrue(wf.write_validated(path, good)["ok"])
            self.assertFalse(wf.write_validated(path, {"schema": wf.SCHEMA, "watchlist": [{"ticker": "../x"}]})["ok"])
            self.assertEqual(json.loads(read(path)), good)


if __name__ == "__main__":
    unittest.main()
