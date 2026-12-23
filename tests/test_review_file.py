import json
import os
import tempfile
import unittest

import review_file


class ReviewFileTests(unittest.TestCase):
    def test_missing_file_is_empty(self):
        loaded = review_file.load(os.path.join(tempfile.gettempdir(), "missing-kutun-reviews.json"))
        self.assertTrue(loaded["ok"])
        self.assertTrue(loaded["missing"])
        self.assertEqual(loaded["doc"]["reviews"], [])
        self.assertIsNone(loaded["doc"]["preferences"]["cash"])

    def test_saved_review_is_immutable(self):
        folder = tempfile.mkdtemp()
        path = os.path.join(folder, "reviews.json")
        doc = review_file.empty()
        doc["reviews"] = [{"id": "review-1", "observation": {"value": 48.54, "date": "2026-12-22"}}]
        first = review_file.write_validated(path, doc)
        self.assertTrue(first["written"])
        changed = review_file.empty()
        changed["reviews"] = [{"id": "review-1", "observation": {"value": 1, "date": "2026-12-23"}}]
        refused = review_file.write_validated(path, changed)
        self.assertFalse(refused["written"])
        with open(path, encoding="utf-8") as fh:
            saved = json.load(fh)
        self.assertEqual(saved["reviews"][0]["observation"]["value"], 48.54)

    def test_append_keeps_prior_review(self):
        folder = tempfile.mkdtemp()
        path = os.path.join(folder, "reviews.json")
        doc = review_file.empty()
        doc["reviews"] = [{"id": "review-1", "observation": {"value": 48.54, "date": "2026-12-22"}}]
        review_file.write_validated(path, doc)
        doc["reviews"].append({"id": "review-2", "observation": {"value": 48.54, "date": "2026-12-22"}})
        second = review_file.write_validated(path, doc)
        self.assertTrue(second["written"])
        self.assertEqual(second["count"], 2)


if __name__ == "__main__":
    unittest.main()
