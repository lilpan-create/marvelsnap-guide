import copy
import datetime as dt
import json
import tempfile
import unittest
from pathlib import Path
from scripts.validate_cards import validate, read_json

DAY = dt.date(2026, 12, 27)
DATE = DAY.isoformat()

def fixture():
    return {"schemaVersion": 1, "snapshotDate": DATE, "patch": "fictional-test", "coverage": "released-collectible",
            "expectedIds": ["FixtureA"], "coverageSourceId": "self",
            "sources": [{"id": "self", "name": "Fictional source", "url": None, "basis": "own", "evidence": "Test only", "verifiedAt": DATE, "scope": ["card-data", "coverage", "analysis"]}],
            "cards": [{"id": "FixtureA", "nameKo": "가상", "nameEn": "Fictional", "cost": 0, "power": -1, "effectSummary": "Test only", "series": "test", "released": True, "verifiedAt": DATE, "sourceId": "self"}]}

class IntakeTests(unittest.TestCase):
    def test_valid(self):
        self.assertEqual(validate(fixture(), DAY)[0], [])
    def test_empty(self):
        d = fixture(); d["cards"] = []
        self.assertTrue(validate(d, DAY)[0])
    def test_unlicensed(self):
        d = fixture(); d["sources"][0]["basis"] = "unknown"
        self.assertTrue(validate(d, DAY)[0])
    def test_license_without_url(self):
        d = fixture(); d["sources"][0]["basis"] = "licensed"
        self.assertTrue(validate(d, DAY)[0])
    def test_missing_evidence(self):
        d = fixture(); d["sources"][0]["evidence"] = ""
        self.assertTrue(validate(d, DAY)[0])
    def test_duplicate(self):
        d = fixture(); b = copy.deepcopy(d["cards"][0]); b["id"] = "fixturea"; d["cards"].append(b)
        self.assertTrue(validate(d, DAY)[0])
    def test_duplicate_expected(self):
        d = fixture(); d["expectedIds"].append("fixturea")
        self.assertTrue(validate(d, DAY)[0])
    def test_missing_expected(self):
        d = fixture(); d["expectedIds"].append("FixtureB")
        self.assertEqual(validate(d, DAY)[1]["missing"], ["fixtureb"])
    def test_unexpected(self):
        d = fixture(); d["expectedIds"] = ["FixtureB"]
        self.assertEqual(validate(d, DAY)[1]["unexpected"], ["fixturea"])
    def test_stale(self):
        d = fixture(); d["cards"][0]["verifiedAt"] = "2026-12-17"
        self.assertTrue(validate(d, DAY)[0])
    def test_unreleased(self):
        d = fixture(); d["cards"][0]["released"] = False
        self.assertTrue(validate(d, DAY)[0])
    def test_boolean_cost(self):
        d = fixture(); d["cards"][0]["cost"] = True
        self.assertTrue(validate(d, DAY)[0])
    def test_missing_effect(self):
        d = fixture(); del d["cards"][0]["effectSummary"]
        self.assertTrue(validate(d, DAY)[0])
    def test_analysis_requires_source(self):
        d = fixture(); d["cards"][0]["roles"] = ["tech"]
        self.assertTrue(validate(d, DAY)[0])
    def test_analysis_valid(self):
        d = fixture(); d["cards"][0].update(roles=["tech"], analysisSourceId="self")
        self.assertEqual(validate(d, DAY)[0], [])
    def test_unknown_analysis_role(self):
        d = fixture(); d["cards"][0].update(roles=["unknown"], analysisSourceId="self")
        self.assertTrue(validate(d, DAY)[0])
    def test_comparison(self):
        r = validate(fixture(), DAY, ["FixtureB"])[1]
        self.assertEqual(r["addedSincePrevious"], ["fixturea"])
        self.assertEqual(r["removedSincePrevious"], ["fixtureb"])
    def test_comparison_case(self):
        self.assertEqual(validate(fixture(), DAY, ["fixturea"])[1]["addedSincePrevious"], [])
    def test_invalid_previous(self):
        self.assertTrue(validate(fixture(), DAY, ["X", "x"])[0])
    def test_wrong_coverage_scope(self):
        d = fixture(); d["sources"][0]["scope"] = ["card-data"]
        self.assertTrue(validate(d, DAY)[0])
    def test_bad_source_type(self):
        d = fixture(); d["cards"][0]["sourceId"] = []
        self.assertTrue(validate(d, DAY)[0])
    def test_duplicate_json_key(self):
        with tempfile.TemporaryDirectory() as tmp:
            f = Path(tmp) / "data.json"; f.write_text('{"a": 1, "a": 2}')
            with self.assertRaises(ValueError): read_json(f)
    def test_no_mutation(self):
        d = fixture(); before = copy.deepcopy(d); validate(d, DAY); self.assertEqual(d, before)

if __name__ == "__main__":
    unittest.main()
