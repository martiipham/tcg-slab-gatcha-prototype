# Architecture and boundaries

The export has four small, independently inspectable parts. Runtime code uses standard libraries and browser APIs, so a reviewer does not need API keys, a cloud account or the private workspace.

```mermaid
flowchart LR
  A[Synthetic scenario JSON] --> B[Python economics model]
  B --> C[Reproducible results JSON]
  C --> D[Static browser demo]
  A --> D
  E[Public test fixtures] --> F[Node draw reference]
  E --> G[FORGE recovery and audit sample]
  H[Automated tests] --> B
  H --> F
  H --> G
  I[Export hygiene checks] --> J[Standalone archive]
```

## Responsibilities

The browser demonstrates information design and inventory exploration. Any educational selection in the browser is a simulation. It does not use or prove the properties of the separate Node reference, and does not create an order or financial obligation.

The economics package owns numerical calculations. Inputs and outputs carry units. Displayed market value, purchase price and acquisition cost remain separate concepts. Derived outputs can be recreated from the public inputs.

The commit-reveal reference (`src/fairness.mjs`) uses only WebCrypto, so the browser's **Verify a draw** panel runs the same code as its Node tests. The floor/buyback model and FMV sketch live in the economics package; the browser displays their generated JSON and does no pricing itself.

The draw reference demonstrates HMAC-based selection and rejection sampling in isolation. Its tests include rejection and invalid-input paths. End-to-end system properties would also depend on seed generation, commitment timing, inventory integrity, access controls and independent verification; those systems are outside this export.

The FORGE sample demonstrates recovery decisions and traceable records on synthetic tasks. It performs no external requests and reads no private operational state. Hash linking can reveal changes against a trusted record or head; it cannot prevent someone who controls the whole file from replacing the entire history.

## Why a curated reconstruction

The source workspace mixes application versions, experimental models, internal notes and live operations. Extracting that workspace wholesale would obscure the review and could expose information unrelated to the portfolio. This export makes each numerical and software claim small enough to reproduce, while leaving the original project intact.

## Omitted infrastructure

No payment processor, account system, customer database, production host, supplier integration, real market feed, outbound analytics, email delivery or automated agent runtime is included. The localhost server is a convenience for this demo and is not a production service.
