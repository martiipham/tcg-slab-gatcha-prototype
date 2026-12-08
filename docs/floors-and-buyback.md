# Guaranteed floors and instant buyback

This extends [the maths](maths.md) to two common pack features: a guaranteed minimum value per pull, and an offer to buy the pulled item back instantly for store credit. The implementation is [floors.py](../economics/floors.py); its tests are in [test_floors.py](../tests/test_floors.py). Every policy number below is **invented**. The pool is the same twelve synthetic items used elsewhere.

## 1. Quantities

For each item i in a pool of N, with `v_i` its fair market value (FMV) and `c_i` its acquisition cost:

| Symbol | Meaning | Example input |
| --- | --- | ---: |
| `P` | Pack price | A$50 |
| `F` | Guaranteed floor value | A$32 |
| `b` | Buyback offer, as a share of FMV, paid in credits | 85% |
| `q` | Share of pulls the customer sells back (take-up) | 50% |
| `β` | Credit breakage: share of issued credits never redeemed | 10% |
| `ρ` | Value to the operator of a returned item, as a share of FMV | 55% |
| `r` | Customer's cost of selling elsewhere for cash | 13% |
| `h` | Fulfilment cost, paid only for items the customer keeps | A$4 |

Payment fees (A$1.55) and per-order marketing (A$3) follow the [reference scenario](../examples/scenarios.json). The 55% recovery value assumes a returned item can be re-packed instead of buying a replacement, which in this fixture costs about 55% of FMV.

Floor top-up: if a pulled item is worth less than F, the customer also receives `t_i = max(0, F − v_i)` in credits. A **floor hit** is a pull with `v_i ≤ F`.

## 2. Customer value per pack

Three routes, each an exact expectation over a uniform pull from the full pool:

```text
keep the item:           E[v + t]                 = A$56.00   (1.12 × price)
sell elsewhere for cash: E[v] × (1 − r) + E[t]    = A$48.43 cash + A$0.33 credit
instant buyback:         E[b × v + t]              = A$47.65 credit  (0.953 × price)
```

Credits are not cash. They can only buy more packs. One way to compare them: instant buyback beats an external sale only if the customer values a credit dollar at more than `(1 − r) / b` dollars of cash. Here that is `87/85 ≈ 1.024`. With these inputs, a customer who can sell elsewhere at a 13% cost does better in cash, before counting time, shipping risk and effort. Those frictions are why instant buyback can still be attractive.

**Floor hits.** Two of the twelve items are at or below A$32, so `Pr(floor hit) = 1/6`. Only one is strictly below, so a top-up is paid on 1/12 of pulls, averaging 33⅓ cents per pack. Without replacement, the chance of at least one floor hit within k pulls is `1 − C(N − h, k) / C(N, k)`, for h floor-level items: 31.8% in two pulls and 45.5% in three.

**Dispersion.** Keep-route value has standard deviation of about A$22.46 per pack. As in the main model, the mean hides a wide range.

## 3. Operator contribution per pack

Credits are costed at **face value when redeemed**. This is conservative. If redeemed credits fund packs that would not otherwise have been bought, the true cost is the cost of serving that pack, which is lower.

```text
m(q) = P − fee − marketing − E[c] − (1 − β) × E[t]
       − q × (1 − β) × b × E[v]     credits paid for buybacks
       + q × ρ × E[v]               value of returned items
       − (1 − q) × h                shipping kept items
```

| Policy | Expected contribution per pack |
| --- | ---: |
| Every customer keeps the item (q = 0) | A$10.32 |
| Configured take-up (q = 50%) | A$6.33 |
| Every customer sells back (q = 100%) | A$2.35 |

With no floor and no buyback, `m(0)` equals the reference scenario's A$10.616… exactly; a test checks this. The floor costs 30 cents per pack here: 33⅓ cents of top-ups, less 10% breakage. Contribution for the configured policy has a standard deviation of about A$15.37 per pack, from the random pull and the keep-or-sell decision.

## 4. Break-even buyback rates

Contribution is linear in take-up q. Its slope is zero at the **neutral buyback rate**:

```text
b* = (ρ × E[v] + h) / ((1 − β) × E[v])  = 2077/3006 ≈ 69.1%
```

Above about 69%, every additional buyback lowers expected contribution. Below it, buybacks help the operator, because a returned item is worth more than the credits it costs plus the shipping it saves. The configured 85% offer is above the neutral rate, so the operator is paying for customer convenience.

Holding take-up at 50%, contribution reaches zero at a buyback rate of about 110% of FMV. That is outside the range a real offer would use; it shows that, under these inputs, the buyback alone does not make a pack unprofitable.

## 5. Breakage sensitivity

| Breakage | Contribution, q = 50% | Contribution, q = 100% | Neutral buyback rate |
| ---: | ---: | ---: | ---: |
| 0% | A$3.93 | −A$2.42 | 62.2% |
| 10% | A$6.33 | A$2.35 | 69.1% |
| 20% | A$8.73 | A$7.11 | 77.7% |
| 30% | A$11.13 | A$11.88 | 88.8% |
| 50% | A$15.93 | A$21.41 | 124.4% |

Contribution rises with breakage because unredeemed credits cost nothing. A design that is viable only at high breakage relies on customers not using value they were given. That is a commercial and consumer-protection risk, not a margin to plan around. Credit expiry, refund rights and disclosure rules vary by jurisdiction; this model does not address them.

## 6. Monte Carlo cross-check

The simulation sells three packs per trial from the full pool without replacement, decides each buyback with probability q and redeems each credit balance with probability 1 − β. With 10,000 trials and seed 202612:

| Quantity | Exact | Simulated (± standard error) |
| --- | ---: | ---: |
| Contribution per pack, q = 50% | A$6.33 | A$6.23 ± A$0.10 |
| Customer keep value per pack | A$56.00 | A$55.97 ± A$0.12 |
| Floor hit rate | 16.67% | 16.79% ± 0.19% |

Standard errors use per-trial averages, because pulls within one trial are dependent. A test requires agreement within four standard errors for a different seed. Agreement checks the algebra; it does not validate the assumptions.

## 7. Boundary

- Take-up is assumed independent of the item pulled. Real customers are more likely to sell back low-value pulls, which changes both the customer value and the operator cost.
- Credits are exact fractions of a cent here. A real ledger rounds each transaction.
- Breakage, recovery value and take-up are invented. Each needs observed data before it informs a decision.
- Tax, refunds, chargebacks, credit liability accounting, storage and fraud are not modelled.

## Reproduce

```sh
python3 -m economics
python3 -m unittest discover -s tests -p 'test_floors.py' -v
```

Results are written to the `floor_buyback` section of [economics-results.json](../examples/economics-results.json). Policy inputs are in the `floor_buyback` section of [scenarios.json](../examples/scenarios.json).
