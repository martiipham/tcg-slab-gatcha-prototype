# Changelog

## Fairness and economy modules — 9 December 2026

Added a WebCrypto commit-reveal draw reference (`src/fairness.mjs`) with a browser **Verify a draw** panel, a guaranteed-floor and instant-buyback model (`economics/floors.py`), and a fair-market-value sketch from synthetic comparable sales (`economics/fmv.py`). `python3 -m economics` now also writes the floor analysis into `examples/economics-results.json` and FMV estimates to `examples/fmv-results.json`; earlier results are unchanged. New documents: [fairness](docs/fairness.md), [floors and buyback](docs/floors-and-buyback.md) and [FMV](docs/fmv.md).

All inputs are synthetic. The modules show method and limits; they do not establish operator honesty, real breakage or take-up, or market prices.

## Demo review — 9 December 2026

Fixed joined words where mobile layouts hide line breaks, increased contrast on the discipline labels, and replaced local-development instructions in error messages with guidance for visitors to the hosted demo. Preserved inventory load errors when using search and filters, and rejected malformed inventory identifiers and model values before rendering results.

The follow-up review uses source inspection and automated tests. Live desktop and mobile browser validation remains pending; see the validation record.

## 0.1.0 — 9 December 2026

Prepared a curated portfolio reconstruction of the TCG Slab Gatcha Site prototype, with synthetic data, exact probability and economics examples, an isolated draw reference and FORGE reliability samples. Added a local demo, tests, export hygiene checks, release packaging and reviewer documentation.

This is the first portfolio export. It does not imply that the original private application launched, that customer research occurred or that GitHub publication has happened.
