from pathlib import Path
import tempfile
import unittest
from scripts.privacy_check import scan


class PrivacyTests(unittest.TestCase):
    def fixture(self, text):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        root = Path(temporary.name)
        (root / "README.md").write_text(text, encoding="utf-8")
        return root

    def test_clean_text(self):
        self.assertEqual(scan(self.fixture("Synthetic portfolio sample.")), [])

    def test_sensitive_text_is_reported_without_value(self):
        for value in ["ghp_" + "A" * 36, "/" + "Users" + "/private-person/project", "person" + "@" + "example.test"]:
            with self.subTest(kind=value[:3]):
                findings = scan(self.fixture(value))
                self.assertTrue(findings)
                self.assertNotIn(value, repr(findings))

    def test_unapproved_file(self):
        root = self.fixture("Sample")
        (root / "account.db").write_text("private data")
        self.assertIn(("account.db", "unapproved-file-type"), scan(root))

    def test_symlink_rejected(self):
        root = self.fixture("Sample")
        (root / "external.txt").symlink_to(root / "README.md")
        self.assertIn(("external.txt", "symlink"), scan(root))


if __name__ == "__main__":
    unittest.main()
