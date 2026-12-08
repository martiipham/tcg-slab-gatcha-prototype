# Business case: unit economics and inventory cash

**Portfolio exercise with synthetic data.** This case study demonstrates how to turn a product idea into explicit economic questions. It makes no claim about actual customers, supplier terms, sales, profitability or a plan to operate a paid service.

## The decision

A product can look attractive to a collector and still fail to cover acquisition and operating costs. The prototype makes three questions inspectable:

1. What is the full distribution of illustrative item values?
2. What contribution remains after inventory, payment, fulfilment and per-order marketing costs?
3. How much cash stays tied up when inventory sells slowly?

The calculations live in code, with an editable [input file](../examples/scenarios.json), a [generated result file](../examples/economics-results.json) and a [mathematical explanation](maths.md). The figures below are generated model results, not achievements to place on a résumé.

## Inputs and boundaries

The reference batch contains 12 invented items costing A$370 in total. The illustrative customer price is A$50. Payment costs are an invented 2.5% plus A$0.30 per order, fulfilment is A$4 per order, marketing is A$3 per order and batch overhead is A$60. Uniform demand from six through ten orders gives an expected eight orders.

The payment rates are sample numbers, not a provider quotation. Marketing spend is allocated per order, not a measured customer acquisition cost or lifetime-value estimate. Each order selects one distinct item. The batch does not replenish, allow store credit, model repeat customers or assume the operator can sell all inventory.

## Three scenarios

| Synthetic scenario | Expected orders | Contribution per order | Expected-cost break-even | Expected batch contribution after overhead | Expected cash movement |
| --- | ---: | ---: | ---: | ---: | ---: |
| Reference example | 8 | A$10.62 | 6 orders | A$24.93 | −A$98.40 |
| Higher marketing cost: A$9 per order | 8 | A$4.62 | 13 orders; exceeds the 12-item pool | −A$23.07 | −A$146.40 |
| Slower sales: two through six orders | 4 | A$10.62 | 6 orders | −A$17.53 | −A$264.20 |

Money is rounded to cents for this table. Calculations retain exact fractions until display.

Two useful findings follow from these assumptions. Raising per-order marketing spend from A$3 to A$9 removes A$48 of expected contribution at eight orders, while customer item-value probabilities remain unchanged. Slower demand preserves per-order contribution but leaves more cash in inventory and spreads the fixed overhead over fewer orders.

The model also reports a distribution of partial-batch outcomes: realised COGS depends on which items leave the pool. This is why a positive expected contribution does not mean every trial is positive. Use the simulation percentiles as a discussion of the assumptions, not as evidence of commercial performance.

## What an operator would measure next

| Question | Evidence needed | Decision it informs |
| --- | --- | --- |
| Are item values credible? | Permitted sales data, timestamps, grade/edition matching and observed transaction costs | Whether displayed values are supported |
| What does sourcing really cost? | Purchase records, freight, duties where relevant, condition losses and lead times | Inventory budget and supplier selection |
| Which channels produce contribution? | Source-tagged orders, actual spend, cancellations and refunds | Channel allocation and experiment design |
| Does the product make sense to collectors? | Usability sessions showing understanding of price, range and odds | Information design and onboarding |
| How much cash is required? | Inventory ageing, sell-through, supplier payment and settlement schedules | Batch size and cash buffer |

These are future measurements, not completed experiments. Real paid activity requires a separate operating design and appropriate professional review; this repository contains no payment or account implementation.

## How this demonstrates Martin's range

- **Product and operations:** a decision model connects customer presentation, inventory movement, costs and cash.
- **Applied economics:** scenario analysis separates contribution, fixed-cost coverage and working capital.
- **Applied mathematics:** exact probability and finite-inventory calculations support the product explanation.
- **Growth:** a channel is assessed through its contribution impact; actual growth claims belong in a separate, evidence-backed commerce case study.
- **Design:** the demo puts the distribution and assumptions where a reviewer can inspect them.

This public version was prepared as a simplified portfolio reconstruction. Its invented inputs and compact implementation replace private commercial material. It should be attributed as a current portfolio demonstration, not as the complete original application or a historical production result.
