# TCG Slab Gatcha Site prototype

A portfolio by **Martin Pham** exploring a collectibles product through software, probability, business economics and interface design. FORGE supplies a small supporting example of operational reliability.

**[Try the live prototype](https://martiipham.github.io/tcg-slab-gatcha-prototype/)** — opens in your browser. No installation required.

**Educational prototype. All inventory, artwork, costs and model results in this repository are synthetic. No payments, accounts, live pricing or external services.**

This is a deliberately small, runnable reconstruction of selected work from larger private projects. It is not a release of the complete original application. Its purpose is to make the product decisions and underlying calculations easy to inspect.

Published on [GitHub](https://github.com/martiipham/tcg-slab-gatcha-prototype). Explore the [15 work items](https://github.com/martiipham/tcg-slab-gatcha-prototype/issues?q=is%3Aissue) and [workflow runs](https://github.com/martiipham/tcg-slab-gatcha-prototype/actions/workflows/check.yml).

## Start in five minutes

Requirements: Node.js 24 or newer and Python 3.12 or newer. No package installation or credentials are needed.

```sh
git clone https://github.com/martiipham/tcg-slab-gatcha-prototype.git
cd tcg-slab-gatcha-prototype
python3 scripts/check.py
python3 -m economics
python3 scripts/serve.py
```

Open **http://127.0.0.1:4173/apps/demo/**. Stop the local server with Ctrl+C.

Equivalent shortcuts: `npm run check`, `npm run model`, `npm run demo`.

## A short reviewer route

1. Open the demo. Inspect the sample catalogue and the information shown before an educational selection.
2. Read [the maths](docs/maths.md): expected value, outcome dispersion and changing odds as a finite inventory is depleted.
3. Read [the business case](docs/business-case.md): how customer-facing value differs from acquisition cost, contribution and cash requirements.
4. Read [the product case study](docs/product-case-study.md): what the prototype demonstrates and where evidence is still missing.
5. Use the demo's **Verify a draw** panel, then read [what commit-reveal does and does not prove](docs/fairness.md).
6. Read [floors and buyback](docs/floors-and-buyback.md) and [the FMV sketch](docs/fmv.md): customer value in cash versus credit, operator break-even rates, and fair value from noisy comparable sales.
7. Inspect [the draw reference](src/draw.mjs) and [FORGE recovery and records](supporting-work/forge/README.md), alongside their tests.

## What this demonstrates

| Discipline | Inspectable evidence | Boundary |
| --- | --- | --- |
| Product and engineering | A browser demo, isolated modules, validation and automated checks | A portfolio sample; no production checkout or payment integration |
| Applied probability | Exact arithmetic, finite-inventory analysis, simulations and a rejection-sampling reference | Simulated outcomes do not establish commercial or cryptographic assurance |
| Business economics | Explicit revenue, inventory cost, variable cost, contribution and break-even assumptions | Invented inputs; no claim of market profitability |
| Provably fair draws | WebCrypto commit-reveal reference, browser verifier, pool manifest hash, bias and uniformity tests | Proves the seed was fixed before the client seed; does not prove inventory, timing or seed custody |
| Floors and buyback | Exact customer value (keep, cash, credit), operator contribution, neutral buyback rate, breakage sensitivity, Monte Carlo cross-check | Take-up, breakage and recovery rates are invented; credits costed at face value |
| Fair market value | Grade/venue normalisation, MAD outlier rejection, time-decay weights, bootstrap bands, listing over/under | Synthetic comparables; thin markets and wash trades are flagged as limits, not solved |
| Design | Original synthetic illustrations, accessible controls, responsive layout and plain-language disclosures | No claim of customer research or conversion uplift from this reconstruction |
| Operations | Bounded recovery decisions and linked execution records | No production SLA or independently anchored audit trail |
| Growth | An experiment and measurement plan | No fabricated users, cohorts or observed experiment results |

## Repository map

```text
tcg-slab-gatcha-prototype/
├── README.md                       # Start here
├── index.html                      # GitHub Pages entry, redirects to the demo
├── .nojekyll                       # Serve the static files without Jekyll
├── NOTICE.md                       # Rights, scope and AI-assisted contribution
├── apps/demo/                      # Static browser demonstration
├── economics/                      # Exact maths, floors/buyback and FMV sketch
├── examples/                       # Public inputs and reproducible model output
├── src/draw.mjs                    # Isolated draw-selection reference
├── src/fairness.mjs                # Commit-reveal draws (WebCrypto, Node and browser)
├── supporting-work/forge/          # Operational reliability example
├── tests/                          # Numerical, fairness, demo, recovery and hygiene tests
├── docs/
│   ├── maths.md                    # Derivations and assumptions
│   ├── fairness.md                 # Commit-reveal: what is and is not proven
│   ├── floors-and-buyback.md       # Floor top-ups, buyback credits, breakage
│   ├── fmv.md                      # Fair value from comparable sales, and its limits
│   ├── business-case.md            # Costs, cash and scenario interpretation
│   ├── product-case-study.md       # Product and design decisions
│   ├── growth-plan.md              # Proposed experiments, with no invented results
│   ├── architecture.md             # Boundaries and data flow
│   ├── work-breakdown.md           # Release records and open GitHub issues
│   ├── sharing.md                  # How to share this repository
│   ├── provenance.md               # Included/excluded material
│   └── validation.md               # Checked behaviour and limitations
├── scripts/                        # Local server, checks and archive builder
└── .github/                        # CI checks and a work-item template
```

See [the work breakdown](docs/work-breakdown.md) for completed scope and links to every GitHub issue. See [the sharing guide](docs/sharing.md) for reviewer links and a three-minute walkthrough.

## Ownership and status

Martin's source-project work centres on product framing, commercial decisions, workflow design and direction of AI-assisted development. This reconstruction also uses AI-assisted implementation. Read [provenance](docs/provenance.md) for the distinction between historical work, newly prepared samples and proposed work.

Application materials are supplied separately: Martin's original résumé remains unchanged, with a separate project addendum. Neither is embedded in this repository. The original private workspace and its Git history are excluded.

Recorded checks and their limits are documented in [validation](docs/validation.md). See [GitHub Actions](https://github.com/martiipham/tcg-slab-gatcha-prototype/actions/workflows/check.yml) for the latest remote results and [P07](https://github.com/martiipham/tcg-slab-gatcha-prototype/issues/7) for release verification. No open-source licence is granted; see [NOTICE](NOTICE.md).
