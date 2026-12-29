import shutil
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from stamp_version import fixed_versions, read_version, site_files, stamp


class StampVersionTests(unittest.TestCase):
    def copy(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        for path in [ROOT / "VERSION", *site_files(ROOT)]:
            target = root / path.relative_to(ROOT)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(path, target)
        return root

    def test_source_has_no_hard_coded_versions(self):
        self.assertEqual(fixed_versions(ROOT), [])

    def test_every_page_and_import_is_stamped(self):
        root = self.copy()
        version, _ = stamp(root)
        for path in site_files(root):
            text = path.read_text(encoding="utf-8")
            self.assertNotIn("v=dev", text, path.name)
            self.assertNotIn("V.dev", text, path.name)
        for page in root.glob("*.html"):
            self.assertIn("V." + version, page.read_text(encoding="utf-8"), page.name)

    def test_invalid_version_or_missing_placeholders_stop_deployment(self):
        root = self.copy()
        stamp(root)
        with self.assertRaises(ValueError):
            stamp(root)
        (root / "VERSION").write_text("V.232\n", encoding="utf-8")
        with self.assertRaises(ValueError):
            read_version(root)


if __name__ == "__main__":
    unittest.main()
