# Growth and measurement plan

This is a proposed measurement design. There are no real user events, acquisition figures or cohort outcomes in this repository. Martin's existing collectibles-commerce results belong in the separate application evidence, not in synthetic prototype reports.

## First question

Can a collector understand the product's item values and inventory behaviour well enough to make an informed choice?

Start with moderated research using the educational demo. Test comprehension before testing persuasive copy or acquisition spend. An onboarding experiment should improve understanding, not merely increase clicks.

## Proposed event contract

| Event | Meaning | Permitted analytical fields |
| --- | --- | --- |
| catalogue_viewed | Catalogue displayed | Experiment variant, coarse source category |
| item_inspected | Detail opened | Synthetic item category |
| explanation_viewed | Odds/value explanation opened | Explanation version |
| task_completed | Research participant completes a defined task | Task identifier, success indicator |
| feedback_recorded | Research response captured separately | Coded theme only |

Do not put names, addresses, payment information, free-text feedback or authentication tokens in an event stream. The public demo sends no such events. A future consent-aware implementation must define identifiers, retention and access before collecting data.

## Experiment card

- **Hypothesis:** Showing both expected value and a simple outcome distribution improves understanding of value variation.
- **Population:** Consenting adult research participants familiar with collectibles.
- **Variants:** Existing explanatory layout and a revised distribution display.
- **Primary outcome:** Proportion who correctly answer a prespecified comprehension question.
- **Guardrails:** Confusion, task abandonment and accessibility problems.
- **Method:** Begin qualitatively. For a quantitative comparison, plan sample size, allocation, time window and analysis before recruitment.
- **Report:** Counts and denominators, uncertainty, exclusions, observed differences and limitations.

## Commercial evidence to prepare privately

For the existing commerce business, produce a dated, redacted statement of revenue, gross margin, orders, average order value, repeat-customer rate, sourcing cost and inventory ageing. Specify which channel each number covers. Use comparable time windows. Separate organic and paid acquisition, and count contribution after fulfilment and acquisition costs.

Do not infer retention from impressions or claim causal uplift from a before/after comparison without addressing competing explanations.
