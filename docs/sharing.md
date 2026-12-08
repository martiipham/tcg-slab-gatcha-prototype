# How Martin can share the work

## Two separate packages

Send the Fracta résumé and application note directly to the hiring team. Share this repository as the technical portfolio. The résumé and contact details are deliberately outside this repository and its ZIP archive.

The archive contains one top-level `tcg-slab-gatcha-prototype/` directory. Extract it to a new location outside any existing repository. Do not run publication commands from the private source workspace.

## Prepare GitHub

Run these commands from the extracted folder after reading its contents:

```sh
python3 scripts/check.py
python3 -m economics
git init -b main
git add README.md NOTICE.md CHANGELOG.md package.json .gitignore .gitattributes .editorconfig .nvmrc
git add apps economics examples src supporting-work tests docs scripts .github
git diff --cached --stat
git status --short
git commit -m "Prepare curated collectibles portfolio prototype"
```

Create an empty repository called `tcg-slab-gatcha-prototype` in the intended GitHub account. Start private if ownership review or sharing scope is still being decided. Add that repository's actual remote and push this new history when ready. No remote URL is preconfigured and no upload is performed by the scripts here.

The CI workflow runs code and hygiene checks on pushes and pull requests. Its configuration follows the official [Python](https://docs.github.com/en/actions/tutorials/build-and-test-code/python) and [Node.js](https://docs.github.com/en/actions/tutorials/build-and-test-code/nodejs) workflow guidance. A local pass is not evidence that GitHub Actions has run.

## What to send a reviewer

- The repository's README URL.
- The separate two-page résumé.
- A short note naming Growth, product engineering and technical operations as areas of interest.
- Optionally, a three-minute recording following the route below.

The README is the landing page. Avoid sending a folder of private research reports or requiring a reviewer to navigate the original workspace.

## Three-minute walkthrough

1. **0:00–0:30:** Explain the collector problem and Martin's role.
2. **0:30–1:10:** Inspect the catalogue and inventory information in the demo.
3. **1:10–1:50:** Explain expected value and why it differs from contribution margin.
4. **1:50–2:30:** Show a test detecting an invalid input or corrupted record.
5. **2:30–3:00:** Describe the next user-research step and the prototype's limitations.

## Rebuild the shareable archive

```sh
python3 scripts/package.py --output ../tcg-slab-gatcha-prototype.zip
```

The script runs checks and writes the archive, its SHA-256 checksum and a per-file manifest. It does not include Git history, caches or files outside the export. Review new files before releasing another archive.
