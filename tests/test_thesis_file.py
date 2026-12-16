import json
import os
import tempfile
import unittest

import thesis_file


class ThesisFileTests(unittest.TestCase):
    def test_missing_file_is_usable(self):
        loaded = thesis_file.load(os.path.join(tempfile.gettempdir(), "missing-kutun-thesis.json"))
        self.assertTrue(loaded["ok"])
        self.assertTrue(loaded["missing"])
        self.assertEqual(loaded["doc"]["theses"], [])

    def test_duplicate_id_and_second_import(self):
        folder = tempfile.mkdtemp()
        path = os.path.join(folder, "thesis.json")
        bad = {"schema": thesis_file.SCHEMA, "theses": [{"id": "a"}, {"id": "a"}]}
        self.assertTrue(thesis_file.validate(bad))
        good = {"schema": thesis_file.SCHEMA, "theses": [{"id": "personal-tenaz"}]}
        first = thesis_file.write_if_empty(path, good)
        self.assertTrue(first["written"])
        second = thesis_file.write_if_empty(path, {"schema": thesis_file.SCHEMA, "theses": [{"id": "other"}]})
        self.assertFalse(second["written"])
        with open(path, encoding="utf-8") as fh:
            saved = json.load(fh)
        self.assertEqual([row["id"] for row in saved["theses"]], ["personal-tenaz"])

    def test_unknown_schema(self):
        self.assertTrue(thesis_file.validate({"theses": []}))


if __name__ == "__main__":
    unittest.main()
