# Work breakdown and GitHub plan

Use these IDs as GitHub issue titles. They are a local planning breakdown, not claims that issues, pull requests or historical commits already exist.

## Release 0.1: prepared portfolio scope

| ID | Workstream | Deliverable | Acceptance evidence |
| --- | --- | --- | --- |
| P01 | Scope and disclosure | Curated standalone export; synthetic input policy | `NOTICE.md`, `provenance.md`, archive manifest |
| P02 | Product demonstration | Responsive local catalogue and educational inventory workflow | `apps/demo/`, manual browser checks |
| P03 | Applied probability | Exact EV, outcome dispersion and finite-inventory analysis | `economics/`, numerical oracle tests |
| P04 | Business model | Contribution and break-even scenario analysis | `examples/`, `business-case.md` |
| P05 | Draw reference | Validated HMAC selection and rejection branch | `src/draw.mjs`, `test_draw.mjs` |
| P06 | Supporting FORGE work | Bounded recovery and hash-linked record example | `supporting-work/forge/`, `test_forge.mjs` |
| P07 | Release checks | Local tests, hygiene checks, reproducible archive and CI definition | `scripts/`, `.github/workflows/check.yml` |
| P08 | Reviewer documentation | Architecture, case studies and sharing instructions | `docs/`, `README.md` |

The validation record distinguishes completed local checks from unrun remote checks. This release does not include commercial launch work.

## Proposed follow-up issues

| Priority | Issue | Why | Acceptance criteria | Dependency |
| --- | --- | --- | --- | --- |
| 1 | P09: Record a three-minute walkthrough | Make the work accessible to a hiring team | Explain one product choice, one calculation, one test and one limitation; captions included | P02–P06 |
| 1 | P10: Add a collector comprehension study | Replace design assumptions with observations | Five consented sessions; anonymised themes; documented revisions; no statistical uplift claim | P02 |
| 2 | P11: Add a synthetic pricing-data pipeline | Demonstrate data engineering | Grade/edition/currency normalisation, duplicate handling, provenance and stale-data tests | P01, P03 |
| 2 | P12: Benchmark inventory operations | Demonstrate performance reasoning | Fixed dataset, environment and workload; repeated measurements; error cases; stated limits | P02 |
| 2 | P13: Add an independently checked draw walkthrough | Strengthen mathematical communication | Reviewer recomputes test vectors and describes commitment and inventory limitations | P05 |
| 2 | P14: Design consent-aware experiment instrumentation | Connect growth decisions to trustworthy measurement | Event schema, retention/access rules, sample-size rationale and synthetic cohort example | P10 |
| 3 | P15: Evaluate a reuse licence | Clarify future reuse | Rights inventory reviewed; chosen licence recorded by owner | P01 |

## Suggested GitHub board

Columns: Backlog, Ready, In progress, Review, Done. Labels: product, engineering, maths, economics, design, operations, documentation. Put the eight prepared workstreams in Done only after the release checks pass. Keep P09–P15 in Backlog until actual work begins.

Start Git history with one honest curated-export commit. Future changes can use focused commits and pull requests. Do not manufacture earlier commits or claim that a prepared issue was completed on a historical date.

## Definition of done

Code is understandable in isolation, runs without private services, passes relevant tests, states assumptions, contains only shareable inputs and assets, and has a reproducible reviewer path. Business outcomes require their own evidence; a passing test does not validate customer demand.
