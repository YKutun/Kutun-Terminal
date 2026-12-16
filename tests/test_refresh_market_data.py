import os
import tempfile
import unittest

import refresh_market_data as R


class RefreshTests(unittest.TestCase):
    def test_lock_and_protected_restore(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "macro_events.json")
            with open(path, "w", encoding="utf-8") as fh:
                fh.write("keep")
            os.makedirs(os.path.join(tmp, "model"), exist_ok=True)
            for name in ("model/baseline-stage4.json", "model/baseline-audit.json"):
                with open(os.path.join(tmp, name), "w", encoding="utf-8") as fh:
                    fh.write("{}")

            def bad(_root):
                with open(path, "w", encoding="utf-8") as fh:
                    fh.write("changed")
                return 0

            result = R.run_refresh(tmp, ("commodities",), {"commodities": bad})
            with open(path, encoding="utf-8") as fh:
                self.assertEqual(fh.read(), "keep")
            self.assertIn("protected", result["failures"])
            self.assertFalse(os.path.exists(os.path.join(tmp, "cache", "refresh.lock")))

            with open(os.path.join(tmp, "cache", "refresh.lock"), "w", encoding="utf-8") as fh:
                fh.write("busy")
            locked = R.run_refresh(tmp, ("commodities",), {"commodities": bad})
            self.assertEqual(locked["exit"], 2)
            with open(path, encoding="utf-8") as fh:
                self.assertEqual(fh.read(), "keep")

    def test_source_does_not_call_macro_engine(self):
        with open(R.__file__, encoding="utf-8") as fh:
            text = fh.read()
        self.assertNotIn("import macro_engine", text)
        self.assertNotIn("macro_engine.py", text.split("Does not run macro_engine.py")[-1])


if __name__ == "__main__":
    unittest.main()
