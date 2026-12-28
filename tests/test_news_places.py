"""Headline location rules. Coordinates come from the local Natural Earth file."""
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import news_places as places  # noqa: E402


class PlaceTests(unittest.TestCase):
    def test_city_and_strike_target_are_the_event_location(self):
        beirut = places.locate("Explosions hit Beirut's Hay Madi amid protests")
        self.assertEqual(beirut["status"], "located")
        self.assertEqual(beirut["country"], "Lebanon")
        self.assertEqual(beirut["precision"], "country")
        self.assertIsNotNone(beirut["lon"])
        strike = places.locate("Israel launches wave of strikes on eastern Lebanon")
        self.assertEqual(strike["country"], "Lebanon")
        self.assertIn("Israel", strike["mentions"])

    def test_mention_is_not_an_event_location(self):
        row = places.locate("Lawmakers recoil from potential war with Cuba")
        self.assertEqual(row["status"], "mentioned")
        self.assertIsNone(row["lon"])

    def test_two_event_sites_stay_off_the_map(self):
        row = places.locate("World News in Brief: Deadly attacks in Ukraine, civilians killed in Afghanistan airstrike")
        self.assertEqual(row["status"], "ambiguous")
        self.assertIsNone(row["lat"])

    def test_georgia_is_ambiguous_and_unknown_text_is_unlocated(self):
        self.assertEqual(places.locate("Georgia holds a rate decision")["status"], "ambiguous")
        self.assertEqual(places.locate("Core inflation accelerated to a three-year high")["status"], "unlocated")

    def test_embassy_owner_is_not_the_site(self):
        row = places.locate("Militia warns residents near U.S. Embassy in Iraq to evacuate")
        self.assertEqual(row["country"], "Iraq")


if __name__ == "__main__":
    unittest.main()
