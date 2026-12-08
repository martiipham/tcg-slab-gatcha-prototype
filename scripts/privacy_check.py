"""Inspect only the export. Report locations, never matching secret contents.

This is an export hygiene check, not a determination of ownership or a complete
secret detector. Tests deliberately assemble synthetic patterns at runtime.
"""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
IGNORED_DIRS = {".git", "__pycache__", ".venv", "node_modules"}
ALLOWED_ROOT_FILES = {
    "README.md", "NOTICE.md", "CHANGELOG.md", "package.json",
    ".gitignore", ".gitattributes", ".editorconfig", ".nvmrc",
    "index.html", ".nojekyll",
}
ALLOWED_ROOT_DIRS = {
    ".github", "apps", "economics", "examples", "docs", "scripts",
    "src", "supporting-work", "tests",
}
ALLOWED_SUFFIXES = {".md", ".txt", ".py", ".js", ".mjs", ".html", ".css", ".json", ".yml", ".yaml", ".csv", ".svg"}
PATTERNS = [
    ("private-key", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----")),
    ("provider-token", re.compile(r"(?:gh[pousr]_[A-Za-z0-9]{30,}|sk-(?:proj-)?[A-Za-z0-9_-]{30,}|AKIA[0-9A-Z]{16})")),
    ("local-user-path", re.compile(r"/(?:Users|home)/[A-Za-z0-9_.-]+/|[A-Za-z]:\\Users\\")),
    ("personal-email", re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")),
    ("private-document-link", re.compile(r"https?://(?:drive\.google\.com|docs\.google\.com|claude\.ai)/")),
    ("database-connection", re.compile(r"(?:postgres(?:ql)?|mongodb(?:\+srv)?|redis)://[^\s]+")),
]


def export_files(root=ROOT):
    """Reject symlinks before any file content is read."""
    for path in sorted(root.rglob("*")):
        relative = path.relative_to(root)
        if any(part in IGNORED_DIRS for part in relative.parts):
            continue
        if path.is_symlink():
            yield path
        elif path.is_file():
            yield path


def scan(root=ROOT):
    issues = []
    for path in export_files(root):
        rel = path.relative_to(root)
        label = rel.as_posix()
        if path.is_symlink():
            issues.append((label, "symlink"))
            continue
        if (len(rel.parts) == 1 and label not in ALLOWED_ROOT_FILES) or (len(rel.parts) > 1 and rel.parts[0] not in ALLOWED_ROOT_DIRS):
            issues.append((label, "unapproved-path"))
        if path.suffix not in ALLOWED_SUFFIXES and label not in ALLOWED_ROOT_FILES:
            issues.append((label, "unapproved-file-type"))
        if any(part.startswith(".env") for part in rel.parts):
            issues.append((label, "environment-file"))
        if path.stat().st_size > 2_000_000:
            issues.append((label, "oversized-file"))
            continue
        try:
            content = path.read_text(encoding="utf-8")
        except (UnicodeError, OSError):
            issues.append((label, "unreadable-or-binary"))
            continue
        for name, pattern in PATTERNS:
            for match in pattern.finditer(content):
                line = content.count("\n", 0, match.start()) + 1
                issues.append((f"{label}:{line}", name))
    return issues


if __name__ == "__main__":
    findings = scan()
    for location, category in findings:
        print(f"FAIL {location}: {category}")
    print(f"Export hygiene: {len(findings)} findings")
    raise SystemExit(bool(findings))
