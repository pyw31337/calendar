"""모여라달력 분석 단계 자체 점검.  python3 scripts/test_analyze_calendar_data.py"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import analyze_calendar_data as acd  # noqa: E402


class AnalyzeCalendarDataTests(unittest.TestCase):
    def test_day_parses_iso_dates(self):
        self.assertEqual(str(acd.day("2026-12-07")), "2026-12-07")
        self.assertIsNone(acd.day(None))
        self.assertIsNone(acd.day("상시"))

    def test_build_reports_every_section(self):
        result = acd.build()
        self.assertEqual(result["schema"], "lets_calendar_analysis_v1")
        for name in ("feeds", "living_outing", "weekend"):
            self.assertIn(name, result["sections"])
            self.assertNotIn("error", result["sections"][name])
        feeds = result["sections"]["feeds"]
        self.assertGreater(feeds["records"], 0)
        self.assertEqual(len(feeds["by_feed"]), 4)
        self.assertIsInstance(result["quality"]["issue_count"], int)

    def test_status_matches_hub_schema(self):
        analysis = acd.build()
        status = acd.build_status(analysis, {"schema": "lets_observability_v1", "run_id": "test"})
        self.assertEqual(status["schema"], "lets_service_admin_status_v1")
        self.assertIn(status["overall"]["level"], ("ok", "attn"))
        self.assertTrue(status["kpis"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
