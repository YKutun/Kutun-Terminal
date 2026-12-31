import json
import os
import tempfile
import unittest

import holdings_file as H


def row(**extra):
    base = {
        "id": "lot-1", "owner": "Me", "account": "Personal", "company": "Example",
        "ticker": "ABC", "exchange": "TEST", "quantity": 2, "purchase_date": "2026-01-02",
        "entry_price": 10, "currency": "CAD", "fees": None, "source": "user-reported",
    }
    base.update(extra)
    return base


class HoldingsFileTests(unittest.TestCase):
    def test_missing_file(self):
        loaded = H.load(os.path.join(tempfile.gettempdir(), "kutun-missing-holdings.json"))
        self.assertTrue(loaded["missing"])
        self.assertEqual(loaded["doc"]["holdings"], [])

    def test_rejects_bad_records_and_duplicates(self):
        self.assertTrue(H.validate({"holdings": []}))
        self.assertTrue(any("date" in e for e in H.validate({"schema": H.SCHEMA, "holdings": [row(purchase_date="2026-13-40")]})))
        self.assertTrue(any("currency" in e for e in H.validate({"schema": H.SCHEMA, "holdings": [row(currency="cad")]})))
        self.assertTrue(any("duplicate" in e for e in H.validate({"schema": H.SCHEMA, "holdings": [row(), row()]})))
        self.assertTrue(any("quantity" in e for e in H.validate({"schema": H.SCHEMA, "holdings": [row(quantity=0)]})))
        self.assertIsNone(row()["fees"])
        option = row(id="call-1", ticker="CVE", exchange="MX", quantity=1, entry_price=5.60, instrument_type="call", strike=45, expiry="2029-01-19", multiplier=100, premium_per_share=5.60, total_paid=560.04, fees=0.04)
        self.assertEqual(H.validate({"schema": H.SCHEMA, "holdings": [row(), option]}), [])
        self.assertEqual(H.option_total_cost(option), 560.04)
        self.assertTrue(any("strike" in e for e in H.validate({"schema": H.SCHEMA, "holdings": [row(id="bad-call", instrument_type="call", quantity=1, expiry="2029-01-19", multiplier=100)]})))

    def test_import_does_not_overwrite(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "holdings.json")
            doc = {"schema": H.SCHEMA, "holdings": [row()]}
            first = H.write_if_empty(path, doc)
            second = H.write_if_empty(path, {"schema": H.SCHEMA, "holdings": [row(id="lot-2")]})
            self.assertTrue(first["written"])
            self.assertFalse(second["written"])
            with open(path, encoding="utf-8") as fh:
                saved = json.load(fh)
            self.assertEqual(len(saved["holdings"]), 1)
            self.assertIsNone(saved["holdings"][0]["fees"])

    def test_private_file_loads_when_present(self):
        path = os.path.join(os.path.dirname(__file__), "..", "data", "private", "holdings.json")
        if not os.path.exists(path):
            self.skipTest("private file is absent in this checkout")
        loaded = H.load(path)
        self.assertEqual(loaded["errors"], [])
        ids = [item["id"] for item in loaded["doc"]["holdings"]]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertGreaterEqual(len(ids), 1)
        self.assertIn("tnz-2026-12-14-me", ids)
        tenaz = [item for item in loaded["doc"]["holdings"] if item["id"] == "tnz-2026-12-14-me"][0]
        self.assertEqual(tenaz["quantity"], 10)
        self.assertEqual(tenaz["entry_price"], 42.17)
        self.assertIsNone(tenaz["fees"])
        for item in loaded["doc"]["holdings"]:
            if item.get("instrument_type") in ("call", "put"):
                self.assertEqual(item["quantity"], 1)
                self.assertEqual(item["multiplier"], 100)
                self.assertEqual(H.option_total_cost(item), 560.04)
            else:
                self.assertIsNone(item["fees"])
                self.assertEqual(H.cost_before_fees(item["quantity"], item["entry_price"]), round(item["quantity"] * item["entry_price"] + 1e-9, 2))

    def test_price_change_uses_entry_not_a_model_value(self):
        self.assertAlmostEqual(H.price_change(42.17, 42.11) * 100, -0.142281, places=5)


if __name__ == "__main__":
    unittest.main()
