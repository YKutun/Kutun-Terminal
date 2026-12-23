import json
import os
import tempfile
import unittest

import coverage_file


class CoverageFileTests(unittest.TestCase):
    def test_missing_file_is_usable(self):
        loaded = coverage_file.load(os.path.join(tempfile.gettempdir(), "missing-kutun-coverage.json"))
        self.assertTrue(loaded["ok"])
        self.assertTrue(loaded["missing"])
        self.assertEqual(loaded["doc"]["candidates"], [])

    def test_duplicate_issuer_is_rejected(self):
        folder = tempfile.mkdtemp()
        path = os.path.join(folder, "coverage.json")
        doc = {
            "schema": coverage_file.SCHEMA,
            "candidates": [
                {"id": "a", "issuerId": "issuer:nutrien", "stage": "screening", "listings": [{"id": "tsx:NTR"}]},
                {"id": "b", "issuerId": "issuer:nutrien", "stage": "inbox", "listings": [{"id": "nyse:NTR"}]},
            ],
            "previews": [],
        }
        self.assertTrue(coverage_file.validate(doc))
        good = {
            "schema": coverage_file.SCHEMA,
            "candidates": [
                {"id": "coverage-nutrien", "issuerId": "issuer:nutrien", "stage": "screening", "listings": [{"id": "tsx:NTR"}, {"id": "nyse:NTR"}]}
            ],
            "previews": [],
        }
        written = coverage_file.write_validated(path, good)
        self.assertTrue(written["written"])
        with open(path, encoding="utf-8") as fh:
            saved = json.load(fh)
        self.assertEqual(saved["candidates"][0]["listings"][0]["id"], "tsx:NTR")
        self.assertEqual(len(saved["candidates"]), 1)


if __name__ == "__main__":
    unittest.main()
