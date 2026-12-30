"""Exercise valid and malformed catalogs in temporary copies, never the source files."""
import copy
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from scripts.validate_data import FILES, Validator

ROOT = Path(__file__).resolve().parents[1]


class ValidationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        url = "https://example.com/guide/"
        source = "https://example.com/catalog/"
        feedback = "https://example.com/feedback/"
        guide = {"id": "guide-a", "title": "공략", "description": "설명",
                 "url": url, "categories": ["beginner", "strategy"], "tags": [],
                 "image": None, "publishedAt": "2026-12-01T12:30:00+09:00",
                 "updatedAt": None, "verifiedAt": "2026-12-26",
                 "status": "link-verified", "freshness": "time-sensitive",
                 "freshnessNote": "확인 필요"}
        docs = {
            "categories": [{"id": "beginner", "name": "뉴비", "color": "#123456"},
                           {"id": "strategy", "name": "전략", "color": "#654321"}],
            "guides": {"sourceUrl": source, "guides": [guide],
                       "placements": [{"id": guide["id"], "category": cat,
                                        "title": guide["title"], "description": guide["description"],
                                        "url": url} for cat in guide["categories"]],
                       "feedback": {"title": "제보", "description": "안내", "url": feedback}},
            "season": {"title": "시즌", "verifiedAt": "2026-12-26",
                       "events": [{"id": "event-a", "kind": "게임 모드", "title": "일정",
                                   "startDate": "2026-12-04", "endDate": "2026-12-11",
                                   "startsAt": "2026-12-05T04:00:00+09:00",
                                   "endsAt": "2026-12-12T03:59:00+09:00", "url": url}],
                       "links": [{"title": "일정", "url": url}], "passCards": [], "otherCards": []},
            "updates": {"verifiedAt": "2026-12-26",
                        "entries": [{"id": "patch-a", "date": "2026-12-15", "title": "패치",
                                     "kind": "OTA", "note": "내용", "url": url}],
                        "links": [{"title": "패치", "url": url}]},
            "external-links": {"links": [{"title": "통계", "url": url}],
                               "shortcuts": [{"title": "도감", "url": url}],
                               "externalSites": [{"title": "외부", "url": url}]},
        }
        (self.root / "data").mkdir()
        for name, data in docs.items():
            (self.root / "data" / (name + ".json")).write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        (self.root / "index.html").write_text(
            f'<a data-guide="guide-a">공략</a><a href="#guides=beginner">뉴비</a>'
            f'<a id="source" href="{source}">원문</a>'
            f'<section id="feedback"><a href="{feedback}">제보</a></section>', encoding="utf-8")

    def modify(self, name, change):
        path = self.root / "data" / (name + ".json")
        data = json.loads(path.read_text(encoding="utf-8"))
        change(data)
        path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")

    def result(self):
        return Validator().run(self.root)

    def assert_error(self, needle):
        self.assertTrue(any(needle in e for e in self.result().errors), self.result().errors)

    def test_current_repository_and_no_write(self):
        paths = [ROOT / "data" / (name + ".json") for name in FILES] + [ROOT / "index.html"]
        before = [path.read_bytes() for path in paths]
        self.assertFalse(Validator().run(ROOT).errors)
        self.assertEqual(before, [path.read_bytes() for path in paths])

    def test_valid_optional_display(self):
        self.modify("guides", lambda d: d["guides"][0].update(display={
            "title": "표시", "description": "요약", "context": "2026년 기록"}))
        self.assertFalse(self.result().errors)

    def test_optional_freshness_warning(self):
        self.modify("guides", lambda d: d["guides"][0].update(freshnessWarning="확인된 최신 규칙"))
        self.assertFalse(self.result().errors)
        self.modify("guides", lambda d: d["guides"][0].update(freshnessWarning=" "))
        self.assert_error(".freshnessWarning")

    def test_display_requires_context(self):
        self.modify("guides", lambda d: d["guides"][0].update(display={
            "title": "표시", "description": "요약"}))
        self.assert_error(".display.context")

    def test_display_requires_object(self):
        self.modify("guides", lambda d: d["guides"][0].update(display="invalid"))
        self.assert_error(".display")

    def test_display_title_length(self):
        self.modify("guides", lambda d: d["guides"][0].update(display={
            "title": "가" * 65, "description": "요약", "context": "기록"}))
        self.assert_error(".display.title: exceeds 64 characters")

    def test_display_preview_length(self):
        self.modify("guides", lambda d: d["guides"][0].update(display={"title":"표시","description":"요약","context":"기록","preview":"가" * 59}))
        self.assert_error(".display.preview: exceeds 58 characters")

    def test_display_preview_blank(self):
        self.modify("guides", lambda d: d["guides"][0].update(display={"title":"표시","description":"요약","context":"기록","preview":" "}))
        self.assert_error(".display.preview")

    def test_missing_json(self):
        (self.root / "data" / "season.json").unlink()
        self.assert_error("data/season.json")

    def test_malformed_json(self):
        (self.root / "data" / "season.json").write_text("{", encoding="utf-8")
        self.assert_error("data/season.json")

    def test_duplicate_json_key(self):
        (self.root / "data" / "updates.json").write_text('{"entries":[],"entries":[]}', encoding="utf-8")
        self.assert_error("duplicate JSON key")

    def test_invalid_json_constant(self):
        (self.root / "data" / "updates.json").write_text('{"entries":NaN}', encoding="utf-8")
        self.assert_error("invalid JSON constant")

    def test_duplicate_guide_id(self):
        self.modify("guides", lambda d: d["guides"].append(copy.deepcopy(d["guides"][0])))
        self.assert_error("duplicate value")

    def test_duplicate_url_different_id(self):
        def change(d):
            copyrow = copy.deepcopy(d["guides"][0])
            copyrow["id"] = "new-guide"
            d["guides"].append(copyrow)
        self.modify("guides", change)
        self.assert_error(".url: duplicate value")

    def test_duplicate_category(self):
        self.modify("categories", lambda d: d.append(copy.deepcopy(d[0])))
        self.assert_error(".id: duplicate value")

    def test_invalid_color(self):
        self.modify("categories", lambda d: d[0].update(color="red"))
        self.assert_error(".color: expected #RRGGBB")

    def test_unknown_guide(self):
        self.modify("guides", lambda d: d["placements"][0].update(id="missing-guide"))
        self.assert_error("unknown guide")

    def test_unknown_categories(self):
        self.modify("guides", lambda d: d["guides"][0].update(categories=["missing"]))
        self.assert_error("unknown category")

    def test_duplicate_placement(self):
        self.modify("guides", lambda d: d["placements"].append(copy.deepcopy(d["placements"][0])))
        self.assert_error(".placements[")
        self.assert_error("duplicate value")

    def test_missing_placement(self):
        self.modify("guides", lambda d: d["placements"].pop(0))
        self.assert_error("missing placement")

    def test_inconsistent_placement_url(self):
        self.modify("guides", lambda d: d["placements"][0].update(url="https://example.com/"))
        self.assert_error("does not match guide URL")

    def test_valid_two_categories_and_distinct_placement_labels(self):
        def change(d):
            g = next(g for g in d["guides"] if len(g["categories"]) > 1)
            next(p for p in d["placements"] if p["id"] == g["id"])["title"] = "분류별 제목"
        self.modify("guides", change)
        self.assertFalse(self.result().errors)

    def test_invalid_link_and_metadata_type(self):
        self.modify("guides", lambda d: d["guides"][0].update(url="javascript:alert(1)", tags="tag"))
        self.assert_error("expected absolute HTTPS URL")
        self.assert_error(".tags: expected array")

    def test_credentials_https_url(self):
        self.modify("external-links", lambda d: d["links"][0].update(url="https://user:pass@example.com/"))
        self.assert_error("expected absolute HTTPS URL")

    def test_external_sites_reject_non_https(self):
        self.modify("external-links", lambda d: d["externalSites"][0].update(url="http://example.com/"))
        self.assert_error("expected absolute HTTPS URL")

    def test_unknown_update_type(self):
        self.modify("updates", lambda d: d["entries"][0].update(kind="unknown"))
        self.assert_error("unknown update type")

    def test_invalid_date(self):
        self.modify("updates", lambda d: d["entries"][0].update(date="2026-02-30"))
        self.assert_error("expected valid YYYY-MM-DD")

    def test_unverified_dates_allowed(self):
        self.modify("guides", lambda d: d["guides"][0].update(publishedAt=None, updatedAt=None))
        self.assertFalse(self.result().errors)

    def test_verified_date_required(self):
        self.modify("guides", lambda d: d["guides"][0].update(verifiedAt=None))
        self.assert_error(".verifiedAt: expected valid")

    def test_event_date_reverse(self):
        self.modify("season", lambda d: d["events"][0].update(startDate="2027-01-02", endDate="2027-01-01"))
        self.assert_error("before startDate")

    def test_event_timestamp_reverse(self):
        self.modify("season", lambda d: d["events"][0].update(startsAt="2026-12-04T10:00:00+09:00", endsAt="2026-12-04T09:00:00+09:00"))
        self.assert_error("before startsAt")

    def test_wrong_kst_offset(self):
        self.modify("season", lambda d: d["events"][0].update(startsAt="2026-12-04T10:00:00Z"))
        self.assert_error("with +09:00 offset")

    def test_main_events_must_reference_known_unique_ids(self):
        self.modify("season", lambda d: d.update(mainEventIds=["missing", "missing"]))
        self.assert_error("unknown event ID")
        self.assert_error("duplicate value")

    def test_derived_time_requires_timestamp_and_source(self):
        def missing_timestamp(d):
            row=d["events"][0]
            row.pop("startsAt",None)
            row.pop("endsAt",None)
            row["timeBasis"]="weekly-reset"
        self.modify("season", missing_timestamp)
        self.assert_error("requires KST timestamp")
        self.assert_error("timeSource")

    def test_duplicate_event_and_patch_ids(self):
        self.modify("season", lambda d: d["events"].append(copy.deepcopy(d["events"][0])))
        self.modify("updates", lambda d: d["entries"].append(copy.deepcopy(d["entries"][0])))
        errors = self.result().errors
        self.assertTrue(any("events[" in e and "duplicate value" in e for e in errors))
        self.assertTrue(any("entries[" in e and "duplicate value" in e for e in errors))

    def test_empty_supplementary_lists_allowed(self):
        self.modify("season", lambda d: d.update(events=[], verifiedAt=None))
        self.modify("updates", lambda d: d.update(entries=[], verifiedAt=None))
        self.assertFalse(self.result().errors)

    def test_html_refs(self):
        path = self.root / "index.html"
        content = path.read_text(encoding="utf-8").replace('data-guide="guide-a"', 'data-guide="missing-guide"').replace("#guides=beginner", "#guides=missing-category")
        path.write_text(content, encoding="utf-8")
        self.assert_error("unknown guide reference")
        self.assert_error("unknown category reference")

    def test_html_source_consistency(self):
        self.modify("guides", lambda d: d.update(sourceUrl="https://example.com/"))
        self.assert_error("index.html#source")

    def test_cli_returns_nonzero_and_preserves_input(self):
        self.modify("guides", lambda d: d["placements"][0].update(id="missing-guide"))
        path = self.root / "data" / "guides.json"
        before = path.read_bytes()
        result = subprocess.run([sys.executable, str(ROOT / "scripts" / "validate_data.py"),
                                 "--root", str(self.root)], capture_output=True, text=True)
        self.assertEqual(result.returncode, 1)
        self.assertIn("Data validation FAILED", result.stderr)
        self.assertEqual(before, path.read_bytes())


if __name__ == "__main__":
    unittest.main()
