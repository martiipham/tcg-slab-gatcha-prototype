# Work breakdown and live GitHub issues

The [published repository](https://github.com/martiipham/tcg-slab-gatcha-prototype) has 15 linked work items. P01–P08 are closed retrospective records of work completed for this curated release. These records were created for publication; they do not represent historical GitHub activity. The remaining seven issues describe follow-up work.

## Release 0.1: retrospective work records

| Issue | Workstream | Deliverable | Acceptance evidence |
| --- | --- | --- | --- |
| [P01 · #1](https://github.com/martiipham/tcg-slab-gatcha-prototype/issues/1) | Scope and disclosure | Curated standalone export; synthetic input policy | `NOTICE.md`, `docs/provenance.md`, companion archive manifest |
| [P02 · #2](https://github.com/martiipham/tcg-slab-gatcha-prototype/issues/2) | Product demonstration | Responsive local catalogue and educational inventory workflow | `apps/demo/`, browser observations in `docs/validation.md` |
| [P03 · #3](https://github.com/martiipham/tcg-slab-gatcha-prototype/issues/3) | Applied probability | Exact EV, outcome dispersion and finite-inventory analysis | `economics/`, `tests/test_economics.py` |
| [P04 · #4](https://github.com/martiipham/tcg-slab-gatcha-prototype/issues/4) | Business model | Contribution and break-even scenario analysis | `examples/`, `docs/business-case.md` |
| [P05 · #5](https://github.com/martiipham/tcg-slab-gatcha-prototype/issues/5) | Draw reference | Validated HMAC selection and rejection branch | `src/draw.mjs`, `tests/test_draw.mjs` |
| [P06 · #6](https://github.com/martiipham/tcg-slab-gatcha-prototype/issues/6) | Supporting FORGE work | Bounded recovery and hash-linked record example | `supporting-work/forge/`, `tests/test_forge.mjs` |
| [P07 · #7](https://github.com/martiipham/tcg-slab-gatcha-prototype/issues/7) | Release checks | Local tests, hygiene checks, reproducible archive and CI configuration; remote verification tracked in the issue | `scripts/`, `.github/workflows/check.yml` |
| [P08 · #8](https://github.com/martiipham/tcg-slab-gatcha-prototype/issues/8) | Reviewer documentation | Architecture, case studies and sharing instructions | `docs/`, `README.md` |

The [validation record](validation.md) distinguishes recorded local checks from remote verification. The [workflow page](https://github.com/martiipham/tcg-slab-gatcha-prototype/actions/workflows/check.yml) shows current GitHub Actions results. This release does not include commercial launch work.

## Open follow-up issues

| Priority | Issue | Why | Acceptance criteria | Dependency |
| --- | --- | --- | --- | --- |
| 1 | [P09: Record a three-minute walkthrough](https://github.com/martiipham/tcg-slab-gatcha-prototype/issues/9) | Make the work accessible to a hiring team | Explain one product choice, one calculation, one test and one limitation; captions included | P02–P06 |
| 1 | [P10: Add a collector comprehension study](https://github.com/martiipham/tcg-slab-gatcha-prototype/issues/10) | Replace design assumptions with observations | Five consented sessions; anonymised themes; documented revisions; no statistical uplift claim | P02 |
| 2 | [P11: Add a synthetic pricing-data pipeline](https://github.com/martiipham/tcg-slab-gatcha-prototype/issues/11) | Demonstrate data engineering | Grade/edition/currency normalisation, duplicate handling, provenance and stale-data tests | P01, P03 |
| 2 | [P12: Benchmark inventory operations](https://github.com/martiipham/tcg-slab-gatcha-prototype/issues/12) | Demonstrate performance reasoning | Fixed dataset, environment and workload; repeated measurements; error cases; stated limits | P02 |
| 2 | [P13: Add an independently checked draw walkthrough](https://github.com/martiipham/tcg-slab-gatcha-prototype/issues/13) | Strengthen mathematical communication | Reviewer recomputes test vectors and describes commitment and inventory limitations | P05 |
| 2 | [P14: Design consent-aware experiment instrumentation](https://github.com/martiipham/tcg-slab-gatcha-prototype/issues/14) | Connect growth decisions to trustworthy measurement | Event schema, retention/access rules, sample-size rationale and synthetic cohort example | P10 |
| 3 | [P15: Evaluate a reuse licence](https://github.com/martiipham/tcg-slab-gatcha-prototype/issues/15) | Clarify future reuse | Rights inventory reviewed; owner records a licence decision | P01 |

These seven issues describe future work. Their unchecked acceptance criteria are not completed research, benchmarks or business outcomes. Follow the linked issues for subsequent progress.

## Working with the issues

Use the product, engineering, maths, economics, design, operations and documentation labels to browse the work. Future changes can link focused pull requests to the corresponding issue and add evidence as acceptance criteria are met. If a project board is added, use Backlog, Ready, In progress, Review and Done; an issue's existence alone does not make its proposed work complete.

## Definition of done

Code is understandable in isolation, runs without private services, passes relevant tests, states assumptions, contains only shareable inputs and assets, and has a reproducible reviewer path. Business outcomes require their own evidence; a passing test does not validate customer demand.
