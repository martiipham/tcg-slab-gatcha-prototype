# From a collector workflow to an inspectable prototype

## Problem

A collector needs to understand what an item is, what a listed value means, and how a selection process changes the available inventory. An operator needs to understand cost, stock and the consequences of those product choices. A polished interface alone cannot answer both sets of questions.

## Martin's source-project contribution

Martin framed the collectibles concept, directed product and interface decisions, developed the business model and coordinated AI-assisted implementation and review. The source work included a TypeScript storefront, database contracts, inventory and checkout workflows, probability models, design components and operational checks.

This export is a new, smaller reconstruction. Its plain JavaScript demo is not the original TypeScript storefront, and its synthetic costs do not reproduce the original venture's commercial assumptions. The distinction matters when explaining authorship and scope in an interview.

## Decisions shown here

**Explain the inventory before an outcome.** A reviewer can inspect the available synthetic items and their stated values. Descriptive labels distinguish model values from actual market quotations.

**Show dispersion alongside averages.** Expected value alone hides the range of possible results. The maths package also describes variation, below-price probability and finite-inventory effects.

**Separate value from cost.** A customer-facing value is not the operator's acquisition cost or realised resale proceeds. The business model names each separately and carries variable costs into contribution.

**Make the prototype inexpensive to review.** The demo and examples run locally without credentials or services. Original illustrations avoid reliance on third-party card scans and brand assets.

**Keep the UI usable.** Semantic controls, visible focus, responsive layout and reduced-motion handling make the workflow accessible to more reviewers. These choices are implementation evidence; they are not a claim of a completed accessibility audit.

## What has been validated

See `validation.md` for the checks actually run on this export. Automated examples use synthetic fixtures. Historical reports from the original workspace are not used as proof that this reconstruction passes its tests.

## What needs user evidence

Conduct five moderated collector sessions. Ask participants to explain the value labels, identify an item's acquisition cost versus estimated value, and predict how removing an item changes the remaining odds. Record completion, misunderstandings and time on task. Obtain consent and use anonymised summaries.

Change the interface based on observed problems, then repeat the same tasks. A small usability study can identify confusion; it cannot establish population-wide conversion uplift. No user sessions or resulting improvement are claimed in this export.

## Interview walkthrough

Explain the original user problem, identify one decision you personally owned, show the public demo, recompute one value by hand and describe one limitation. Then show a failed input or corrupted operational record being rejected by a test.
