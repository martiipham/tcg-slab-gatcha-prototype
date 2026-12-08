# The mathematics behind the prototype

This is an educational model of a finite inventory. Every item, value, cost and demand assumption in the public examples is synthetic. The implementation is in [model.py](../economics/model.py); independent small-pool oracles are in [test_economics.py](../tests/test_economics.py).

## 1. Define the quantities before calculating

Let a pool contain **N distinct items**, each equally likely to be selected from those remaining. For item i:

- `v_i` is its illustrative market value, in AUD cents.
- `c_i` is its acquisition cost to the operator, in AUD cents.
- `P` is the illustrative customer price, in AUD cents.

Market value and acquisition cost are separate inputs. A higher displayed value cannot create a higher business margin by itself. The public example has 12 items, total illustrative value A$668 and total acquisition cost A$370. No market feed or real appraisal supports these invented values.

## 2. One draw: expectation is not a typical result

For a uniformly selected item V:

```text
E[V] = sum(v_i) / N
Var(V) = sum((v_i - E[V])²) / N
Pr(V < P) = count(v_i < P) / N
```

At the example price A$50, the starting pool has:

| Quantity | Result |
| --- | ---: |
| Expected item value | A$55.666… |
| Median item value | A$50.00 |
| Value range | A$28–A$110 |
| Probability below the example price | 6 / 12 = 50% |
| Mean acquisition cost | A$30.833… |

The mean alone hides the distribution. Half the items are below A$50 even though the mean is above it. The median here is the average of the sixth and seventh sorted values; it need not be an item in the pool.

Python `Fraction` retains exact results. For example, mean value is `16700/3` cents and variance is `46970000/9` cents squared. JSON includes both exact numerator/denominator pairs and decimal values for presentation. Decimal displays are rounded for reading; they are not fed back into the calculation.

## 3. Depletion changes the next draw

Selection is **without replacement**. After an item is removed, its probability becomes zero and the remaining items each have probability `1 / (N - 1)`. Recalculate from the remaining list; do not retain the initial odds.

For k uniformly selected items from the original pool, total value S has:

```text
E[S] = k × E[V]
Var(S) = k × Var(V) × (N - k) / (N - 1), for N > 1
```

This is the finite-population correction using population variance with denominator N. For k = N, the total is fixed and its variance is zero. For N = 1 the variance is also zero. The model explicitly handles both boundaries and permits zero draws.

An independent test enumerates every combination from a four-item pool and compares the calculated expectation and variance with the formula, for every k from zero to four. Another test removes an item and checks the changed distribution. These tests catch errors that merely repeating the implementation would miss.

## 4. Business contribution uses costs

Let `f` be the payment fee, `h` fulfilment cost, `a` per-order marketing spend, and `F` fixed overhead for the batch. The payment percentage is expressed in basis points (`250` means 2.5%); its cent amount is rounded half up once per transaction before adding a fixed payment fee.

```text
mean COGS = sum(c_i) / N
expected contribution per order m = P - mean COGS - f - h - a
contribution margin = m / P
expected batch contribution after overhead = E[orders] × m - F
```

Demand is assumed independent of which items are selected. The example chooses an integer order count uniformly between `demand_min` and `demand_max`, so:

```text
E[orders] = (demand_min + demand_max) / 2
```

For positive m, the expected-cost break-even volume is `ceil(F / m)`. If F is positive and m is nonpositive, there is no finite break-even volume. If F is zero, zero orders already covers the zero fixed cost; when m is negative, additional orders still lose money. The result separately reports `positive_unit_contribution` so this zero-volume boundary cannot be mistaken for viable sales. A calculated volume above N is marked unattainable within this inventory. Break-even based on average cost is not a promise about any particular partial draw order.

The reference case uses **invented** inputs: price A$50, average COGS A$30.833…, payment fee A$1.55, fulfilment A$4 and marketing A$3. Expected contribution is A$10.616… per order. A$60 fixed overhead needs six orders on the average-cost calculation. At eight expected orders, expected batch contribution after overhead is A$24.933… .

## 5. Profit and cash movement differ

The model assumes the entire pool is purchased before any sales. Its simplified batch contribution recognises COGS for sold items only; its cash calculation includes buying all starting inventory.

```text
cash movement = orders × (P - f - h - a) - total starting inventory cost - F
batch contribution after overhead = cash movement + cost of unsold inventory
```

At eight expected orders, the reference case has expected cash movement of **−A$98.40**, alongside positive expected batch contribution. Unsold inventory explains the difference. This is not a full accounting model: payment settlement delays, refunds, tax, salaries, storage and financing are excluded.

## 6. Monte Carlo is an uncertainty illustration

For each trial, the model selects an order count from the declared uniform integer interval, then samples that many items without replacement. It records batch contribution after overhead, cash movement and whether contribution is below zero. The default is 10,000 trials with seed `202612`; results are written to [economics-results.json](../examples/economics-results.json).

The 5th, 50th and 95th percentiles use **nearest rank**, not interpolation. Their range describes outcomes under the invented assumptions. It is neither a confidence interval for real-world profitability nor an observed business result. Sampling error remains: for an estimated probability p from T independent trials, approximate Monte Carlo standard error is `sqrt(p × (1 - p) / T)`. Changing the seed can change estimates.

The seeded Python simulation is deterministic in the documented runtime. It does not implement secure transaction randomness, seed commitments, customer verification or a production draw protocol. All example inventory is visible.

The browser's small item-selection demonstration resets to the full pool after each selection: **sampling with replacement**. It illustrates the initial one-draw distribution only. Its separate economics panel shows the generated Python model: a **finite batch without replacement**, as derived above. Browser selections do not alter the economics scenarios or the starting inventory. This distinction is labelled in the interface; it avoids treating repeated browser selections as a finite-pool experiment.

## 7. Why rejection sampling avoids modulo bias

The separate [Node reference](../src/draw.mjs) derives 64-bit words from HMAC-SHA256 using a public test seed, a scope, a nonce and a counter. For a pool of size N, define `L = floor(2^64 / N) × N`. Reject a word x if `x >= L`; otherwise return `x mod N`. Within `[0, L)`, each remainder has exactly `L / N` preimages. Applying modulo directly to all `2^64` possible words would favour some indices whenever N does not divide `2^64`.

Uniformity of that mapping is conditional on the words being uniformly distributed. HMAC provides a pseudorandom construction under its cryptographic assumptions; a fixed public seed gives deterministic test results. Tests force a rejected tail word followed by an accepted word, exercise singleton and power-of-two pools, and check independently computed vectors.

A commitment binds the demonstration seed to a declared scope. A real protocol would also need to bind the canonical inventory and odds, publish the commitment at the right time, enforce nonce uniqueness, protect secret custody and address selective aborts. Those operational guarantees are not supplied by this isolated function. The browser demo is a separate illustration and does not run this Node protocol.

## 8. Related modules

[Commit-reveal draws](fairness.md) reuse the rejection rule above in a browser-compatible verifier. [Floors and buyback](floors-and-buyback.md) extends the single-draw expectations to floor top-ups and credit buybacks. [The FMV sketch](fmv.md) shows where an item's market value could come from, and how uncertain it is.

## Reproduce and inspect

From the repository root:

```sh
python3 -m economics
python3 -m unittest discover -s tests -p 'test_economics.py' -v
```

To explore a different simulation, write to a separate file:

```sh
python3 -m economics --seed 7 --trials 20000 --output /tmp/tcg-economics-experiment.json
```

The tests check hand-calculated examples, exhaustive finite-pool enumeration, depletion, exact fractions, fee rounding, cost/value separation, break-even boundaries, cash treatment, invalid input rejection and reproducible committed results. They do not validate market demand or establish real-world profitability.
