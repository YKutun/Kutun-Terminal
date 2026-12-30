import os
import tempfile
import unittest

import research_queue_file as Q


class ResearchQueueFileTests(unittest.TestCase):
    def test_missing_file_is_empty(self):
        loaded = Q.load(os.path.join(tempfile.gettempdir(), "kutun-missing-research-queue.json"))
        self.assertTrue(loaded["ok"])
        self.assertTrue(loaded["missing"])

    def test_notes_round_trip(self):
        folder = tempfile.mkdtemp()
        path = os.path.join(folder, "research-queue.json")
        doc = Q.empty()
        doc["items"]["TNZ"] = {"reviewed": True, "note": "Wait for reserves.", "updated": "2026-12-30T16:00:00.000Z"}
        written = Q.write_validated(path, doc)
        self.assertTrue(written["ok"])
        loaded = Q.load(path)
        self.assertTrue(loaded["ok"])
        self.assertEqual(loaded["doc"]["items"]["TNZ"]["note"], "Wait for reserves.")

    def test_unknown_id_is_rejected(self):
        doc = Q.empty()
        doc["items"]["ZZZ"] = {"reviewed": False, "note": ""}
        self.assertTrue(Q.validate(doc))


if __name__ == "__main__":
    unittest.main()
