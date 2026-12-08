"""Run the release checks without installing packages or contacting services."""
import ast
import json
from pathlib import Path
import subprocess
import sys
import re
from urllib.parse import unquote
from privacy_check import export_files, scan

ROOT = Path(__file__).resolve().parents[1]


def run(command):
    print("+ " + " ".join(command), flush=True)
    subprocess.run(command, cwd=ROOT, check=True)


if __name__ == "__main__":
    findings = scan()
    if findings:
        for location, category in findings:
            print(f"FAIL {location}: {category}")
        raise SystemExit("Export hygiene failed before test execution.")
    files = list(export_files())
    for path in (path for path in files if path.suffix == ".py"):
        ast.parse(path.read_text(encoding="utf-8"), filename=str(path.relative_to(ROOT)))
    for path in (path for path in files if path.suffix == ".json"):
        json.loads(path.read_text(encoding="utf-8"))
    for path in (path for path in files if path.suffix == ".md"):
        content = path.read_text(encoding="utf-8")
        for href in re.findall(r"\[[^\]]+\]\(([^)]+)\)", content):
            if "://" in href or href.startswith("#"):
                continue
            local = unquote(href.split("#", 1)[0])
            target = (path.parent / local).resolve()
            if not target.is_relative_to(ROOT) or not target.exists():
                raise SystemExit(f"Broken or external local link in {path.relative_to(ROOT)}: {href}")
    print("Local Markdown links: pass", flush=True)
    print("Python syntax and JSON: pass", flush=True)
    for path in (path for path in files if path.suffix in {".mjs", ".js"}):
        run(["node", "--check", str(path.relative_to(ROOT))])
    run(["node", "--test", *[str(path.relative_to(ROOT)) for path in sorted((ROOT / "tests").glob("*.mjs"))]])
    run([sys.executable, "-m", "unittest", "discover", "-s", "tests", "-p", "test_*.py", "-v"])
    run([sys.executable, "scripts/privacy_check.py"])
    print("All local release checks passed.")
