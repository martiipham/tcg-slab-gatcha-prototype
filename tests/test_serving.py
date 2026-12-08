from pathlib import Path
import tempfile
import unittest
from scripts.serve import permitted_path


class ServingBoundaryTests(unittest.TestCase):
    def test_public_paths_and_queries(self):
        self.assertTrue(permitted_path("/apps/demo/index.html?view=1"))
        self.assertTrue(permitted_path("/examples/scenarios.json"))

    def test_private_paths_and_traversal(self):
        for url in ("/.git/config", "/.env", "/apps/../README.md", "/%2e%2e/private", "/apps/%2e%2e/x", "/node_modules/x", "/__pycache__/x", "/x%00", "/x%5cy"):
            with self.subTest(url=url):
                self.assertFalse(permitted_path(url))

    def test_symlink_file_and_directory(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary) / "public"
            root.mkdir()
            other = Path(temporary) / "outside"
            other.mkdir()
            (other / "record.txt").write_text("private fixture")
            (root / "directory").symlink_to(other, target_is_directory=True)
            (root / "file.txt").symlink_to(other / "record.txt")
            self.assertFalse(permitted_path("/directory/record.txt", root))
            self.assertFalse(permitted_path("/file.txt", root))

    def test_implicit_index_symlink_is_rejected(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary) / "public"
            demo = root / "apps" / "demo"
            demo.mkdir(parents=True)
            outside = Path(temporary) / "record.txt"
            outside.write_text("private fixture")
            for name in ("index.html", "index.htm"):
                index = demo / name
                index.symlink_to(outside)
                self.assertFalse(permitted_path("/apps/demo/", root))
                index.unlink()


if __name__ == "__main__":
    unittest.main()
