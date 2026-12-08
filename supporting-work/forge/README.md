# FORGE: observable, bounded recovery

This is a **reconstructed portfolio sample**, inspired by work on FORGE. It is not
the full FORGE system, a production deployment, or a measurement of business impact.
All identifiers, failures and timings in the demo are synthetic. There are no
provider integrations, credentials, original logs, prompts or deployment settings.

The operational problem: a failed task should have an explainable next action and
an inspectable execution record. The sample separates three concerns:

- `recovery.mjs` classifies structured failure codes and proposes a bounded retry,
  defer, input correction or access review. It never runs a retry itself.
- `audit.mjs` constructs records from explicit fields and links their SHA-256
  digests. Arbitrary payload fields and free-form error messages are discarded.
- `demo.mjs` shows one timeout followed by a successful synthetic attempt.

Run from the repository root with a supported Node.js version:

```sh
node supporting-work/forge/demo.mjs
node --test tests/test_forge.mjs
```

The tests exercise retry exhaustion, invalid inputs, field omission, modified,
missing and reordered records, and checkpoint detection of a truncated suffix.

A local chain detects inconsistencies; it is not immutable or independently
authenticated. Someone who controls the file can rebuild the entire chain. A
retained external head and length help detect changes, but do not prove events
happened. The demo checkpoint is created in the same process, so it demonstrates
the interface rather than providing an independent trust anchor. Identifiers must
also be synthetic: allowlisting field names does not make arbitrary user values
safe to publish.

For a deployment case study, the next evidence would be an independently measured
failure baseline, observed retry/recovery rates, a documented incident and the
customer workflow it affected. No speed, cost, uptime or growth improvement is
claimed by this sample.
