# How Martin can share the work

## Share the published portfolio

Share **[the live prototype](https://martiipham.github.io/tcg-slab-gatcha-prototype/)** first. Reviewers can explore it in a browser without installing anything.

Use [the repository README](https://github.com/martiipham/tcg-slab-gatcha-prototype#readme) for the code, calculations and case studies. The [work breakdown](work-breakdown.md) links the eight release workstreams and seven open follow-up issues; the [issue tracker](https://github.com/martiipham/tcg-slab-gatcha-prototype/issues?q=is%3Aissue) shows their current states.

Martin's original résumé remains unchanged. Send that file and the separate project addendum directly to the hiring team. Application documents and contact details remain outside this repository and its ZIP archive.

## GitHub Pages publishing

The publishing configuration is **Deploy from a branch → `main` → `/` (root)**. The root [index.html](../index.html) redirects to `apps/demo/` using a relative address and includes an accessible fallback link. The empty [.nojekyll](../.nojekyll) file keeps this a static-file deployment. No build or third-party assets are needed.

Deployment observations belong in [the validation record](validation.md); these configuration files alone do not establish that the public URL is reachable.

## Run a local copy

Clone the published repository into a separate directory, then run the checks and demo:

```sh
git clone https://github.com/martiipham/tcg-slab-gatcha-prototype.git
cd tcg-slab-gatcha-prototype
python3 scripts/check.py
python3 -m economics
python3 scripts/serve.py
```

Open `http://127.0.0.1:4173/apps/demo/`. Stop the server with Ctrl+C. If the port is occupied, run `python3 scripts/serve.py --port 4189` and use that port in the address.

The [CI workflow](https://github.com/martiipham/tcg-slab-gatcha-prototype/actions/workflows/check.yml) is configured to run code and hygiene checks on pushes and pull requests. Use its run results for current remote status and [the validation record](validation.md) for documented local checks. [P07](https://github.com/martiipham/tcg-slab-gatcha-prototype/issues/7) tracks release verification. Publishing the workflow configuration does not itself establish that a run passed.

## What to send a reviewer

- [The live prototype](https://martiipham.github.io/tcg-slab-gatcha-prototype/), with no installation required.
- [The repository README](https://github.com/martiipham/tcg-slab-gatcha-prototype#readme).
- Martin's unchanged original résumé, sent privately.
- The separate project addendum, sent privately.
- A short note naming Growth, product engineering and technical operations as areas of interest.
- Optionally, a three-minute recording following the route below.

The public repository contains the technical examples and their supporting documentation. The separate addendum connects those examples to the application without changing the original résumé.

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

The archive contains one top-level `tcg-slab-gatcha-prototype/` directory. Extract it to a separate location to run an offline copy of the same portfolio. A locally rebuilt archive is not uploaded automatically.
