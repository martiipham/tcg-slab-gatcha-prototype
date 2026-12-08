"""Package the allowlisted export without its parent, Git history or caches."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import zipfile
from privacy_check import export_files, scan, ROOT


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT.parent.parent / "tcg-slab-gatcha-prototype.zip")
    args = parser.parse_args()
    output = args.output.resolve()
    if output == ROOT or ROOT in output.parents:
        parser.error("The archive must be outside the repository.")
    subprocess.run([sys.executable, "scripts/check.py"], cwd=ROOT, check=True)
    if scan():
        raise SystemExit("Export contains unapproved files.")
    output.parent.mkdir(parents=True, exist_ok=True)
    manifest = []
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as archive:
        for path in export_files():
            relative = path.relative_to(ROOT).as_posix()
            data = path.read_bytes()
            entry = zipfile.ZipInfo("tcg-slab-gatcha-prototype/" + relative, (2026, 12, 9, 0, 0, 0))
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, data, compress_type=zipfile.ZIP_DEFLATED)
            manifest.append({"path": relative, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()})
    output.with_suffix(".manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    output.with_suffix(".sha256").write_text(hashlib.sha256(output.read_bytes()).hexdigest() + "  " + output.name + "\n", encoding="utf-8")
    print(f"Packaged {len(manifest)} files: {output.name}")
