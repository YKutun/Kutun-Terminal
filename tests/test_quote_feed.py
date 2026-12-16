"""Listing map, daily-series parsing, and stale quote retention."""
import os
import tempfile
import unittest
from datetime import datetime, timezone

import quote_feed as feed


IBM = {
    "Meta Data": {
        "1. Information": "Daily Prices (open, high, low, close) and Volumes",
        "2. Symbol": "IBM",
        "3. Last Refreshed": "2026-12-15",
        "5. Time Zone": "US/Eastern",
    },
    "Time Series (Daily)": {
        "2026-12-15": {"4. close": "265.6400"},
        "2026-12-14": {"4. close": "270.7500"},
    },
}


class QuoteFeedTests(unittest.TestCase):
    def test_listing_map_rejects_otc_and_yahoo_suffix(self):
        tsx = feed.map_listing("tnz", "tsx")
        self.assertEqual(tsx["providerSymbol"], "TNZ.TRT")
        self.assertEqual(tsx["exchange"], "Toronto Stock Exchange")
        self.assertIsNone(feed.map_listing("TNZ", "OTC"))
        self.assertIsNone(feed.map_listing("TNZ.TO", "TSX"))
        self.assertEqual(feed.map_listing("IBM", "US")["providerSymbol"], "IBM")

    def test_daily_series_is_a_trading_date_and_unadjusted(self):
        parsed = feed.parse_daily_response(IBM, feed.map_listing("IBM", "US"))
        observation = parsed["observation"]
        self.assertEqual(parsed["status"], "available")
        self.assertEqual(observation["observedDate"], "2026-12-15")
        self.assertEqual(observation["observedTime"], "")
        self.assertEqual(observation["price"], 265.64)
        self.assertFalse(observation["adjusted"])
        self.assertEqual(observation["adjustmentLabel"], "unadjusted close")
        self.assertEqual(observation["currency"], "")

    def test_timestamped_key_keeps_the_clock_time(self):
        payload = {
            "Meta Data": {"2. Symbol": "IBM", "5. Time Zone": "US/Eastern"},
            "Time Series (Daily)": {"2026-12-15 16:00:00": {"4. close": "10"}},
        }
        observation = feed.parse_daily_response(payload, feed.map_listing("IBM", "US"))["observation"]
        self.assertEqual(observation["observedDate"], "2026-12-15")
        self.assertEqual(observation["observedTime"], "16:00:00")

    def test_symbol_mismatch_and_rate_limit_keep_the_last_close(self):
        previous = feed.apply_result(None, feed.parse_daily_response(IBM, feed.map_listing("IBM", "US")), "2026-12-15T21:00:00Z", "2026-12-15")
        mismatched = feed.parse_daily_response(
            {"Meta Data": {"2. Symbol": "TNZF"}, "Time Series (Daily)": {"2026-12-15": {"4. close": "1"}}},
            feed.map_listing("IBM", "US"),
        )
        kept = feed.apply_result(previous, mismatched, "2026-12-15T22:00:00Z", "2026-12-15")
        self.assertEqual(kept["status"], "unavailable")
        self.assertEqual(kept["observation"]["price"], 265.64)
        self.assertEqual(kept["lastSuccess"], "2026-12-15T21:00:00Z")
        limited = feed.parse_daily_response({"Note": "Thank you. API call frequency is 5 calls per minute."}, feed.map_listing("IBM", "US"))
        rated = feed.apply_result(previous, limited, "2026-12-15T22:00:00Z", "2026-12-15")
        self.assertEqual(rated["status"], "rate-limited")
        self.assertEqual(rated["observation"]["price"], 265.64)

    def test_weekend_is_not_a_missed_session_and_an_older_close_is_stale(self):
        self.assertEqual(feed.freshness("2026-12-18", "2026-12-19"), "available")
        self.assertEqual(feed.freshness("2026-12-18", "2026-12-20"), "available")
        self.assertEqual(feed.freshness("2026-12-17", "2026-12-20"), "stale")
        parsed = feed.parse_daily_response(IBM, feed.map_listing("IBM", "US"))
        stale = feed.apply_result(None, parsed, "2026-12-17T16:00:00Z", "2026-12-17")
        self.assertEqual(stale["status"], "stale")
        self.assertEqual(stale["observation"]["price"], 265.64)

    def test_missing_key_does_not_invent_a_price(self):
        old = feed.OUT
        folder = tempfile.mkdtemp()
        feed.OUT = os.path.join(folder, "quotes.json")
        prior = os.environ.pop("ALPHAVANTAGE_API_KEY", None)
        try:
            result = feed.refresh_quote("TNZ", "TSX", datetime(2026, 12, 15, 18, tzinfo=timezone.utc))
        finally:
            feed.OUT = old
            if prior is not None:
                os.environ["ALPHAVANTAGE_API_KEY"] = prior
        self.assertEqual(result["entry"]["status"], "unavailable")
        self.assertIsNone(result["entry"]["observation"])
        self.assertIn("ALPHAVANTAGE_API_KEY", result["entry"]["error"])


if __name__ == "__main__":
    unittest.main()
