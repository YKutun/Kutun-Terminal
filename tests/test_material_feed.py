"""Retention, deduplication, and partial provider failure for the material cache."""
import unittest
from datetime import datetime, timezone

import material_feed as feed

NOW = datetime(2026, 12, 15, 18, 0, tzinfo=timezone.utc)


def item(provider, url, when, headline="Headline"):
    return {
        "provider": provider,
        "url": url,
        "headline": headline,
        "time": when,
        "timeBasis": "Publisher publication time",
        "tickers": [],
        "categories": [],
        "publisher": "Example",
    }


class MaterialFeedTests(unittest.TestCase):
    def test_retention_and_dedupe(self):
        previous = {
            "items": [
                item("sec-edgar", "https://example.com/old", "2026-01-01T00:00:00Z"),
                item("sec-edgar", "https://example.com/keep", "2026-12-01T00:00:00Z", "Kept"),
            ],
            "providers": [{"id": "sec-edgar", "lastSuccess": "2026-12-01T00:00:00Z"}],
        }
        results = [
            {
                "id": "sec-edgar",
                "name": "SEC",
                "coverage": "US filings",
                "items": [
                    item("sec-edgar", "https://example.com/keep", "2026-12-01T00:00:00Z", "Kept"),
                    item("sec-edgar", "https://example.com/new", "2026-12-15T00:00:00Z"),
                ],
            },
            {
                "id": "globenewswire-canada",
                "name": "Globe",
                "coverage": "Press releases",
                "items": [item("globenewswire-canada", "https://example.com/g", "2026-12-10T00:00:00Z")],
            },
        ]
        doc = feed.build_document(previous, results, NOW)
        sec_urls = [row["url"] for row in doc["items"] if row["provider"] == "sec-edgar"]
        self.assertNotIn("https://example.com/old", sec_urls)
        self.assertEqual(sec_urls.count("https://example.com/keep"), 1)
        self.assertIn("https://example.com/new", sec_urls)
        self.assertEqual(doc["status"], "ok")
        self.assertEqual(doc["retentionDays"], 120)

    def test_partial_failure_keeps_last_success(self):
        previous = {
            "items": [item("sec-edgar", "https://example.com/keep", "2026-12-01T00:00:00Z")],
            "providers": [{"id": "sec-edgar", "lastSuccess": "2026-12-01T00:00:00Z"}],
        }
        results = [
            {"id": "sec-edgar", "name": "SEC", "coverage": "US filings", "error": "TimeoutError: timed out"},
            {
                "id": "globenewswire-canada",
                "name": "Globe",
                "coverage": "Press releases",
                "items": [item("globenewswire-canada", "https://example.com/g", "2026-12-15T00:00:00Z")],
            },
        ]
        doc = feed.build_document(previous, results, NOW)
        sec = next(row for row in doc["providers"] if row["id"] == "sec-edgar")
        self.assertEqual(sec["status"], "stale")
        self.assertEqual(sec["lastSuccess"], "2026-12-01T00:00:00Z")
        self.assertEqual(doc["status"], "partial")
        self.assertTrue(any(row["url"] == "https://example.com/keep" for row in doc["items"]))


if __name__ == "__main__":
    unittest.main()
