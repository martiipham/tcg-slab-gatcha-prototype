# A fair-market-value sketch from comparable sales

This shows one way to turn noisy comparable sales into a fair market value (FMV) with an honest uncertainty band, and to describe a listing as over or under it. The implementation is [fmv.py](../economics/fmv.py), the input is [comparable-sales.json](../examples/comparable-sales.json) and the output is [fmv-results.json](../examples/fmv-results.json). Tests are in [test_fmv.py](../tests/test_fmv.py).

**Every sale, venue, grade factor and listing is invented.** Venues are generic labels. No market feed, scraped data or real price informs any number here.

## Why Python rather than the browser

The estimate belongs with the other numerical models. `python3 -m economics` regenerates it from a declared seed, CI checks that the committed output has not drifted, and tests can call each step directly. The browser only displays the generated JSON, as it already does for the scenario model. A production service would compute FMV on the server anyway, where the sales data lives.

## 1. Method

Every setting below is declared in the input's `method` block.

1. **Eligibility.** Use sales on or before the as-of date (1 December 2026) and no more than 180 days old. Sales with a grade or venue that has no declared factor are excluded and counted.
2. **Normalisation.** Convert each price to a target-grade, common-venue equivalent: `price × venue factor ÷ grade factor`. Here, grade 9 sells at 60% of grade 10 and grade 8 at 40%. Retail-store prices are multiplied by 0.92 to remove an assumed shop markup. **These factors are assumptions.** Estimating them would need enough paired sales across grades, for example a regression on log price.
3. **Outlier rejection.** On log prices, compute the median and the median absolute deviation (MAD). Reject a sale when `|0.6745 × (log p − median) / MAD| > 3.5`. Logs suit prices, which vary by multiples. If MAD is zero, nothing is rejected.
4. **Estimate.** FMV is the weighted mean of retained prices, with `weight = 0.5^(age in days / 30)`. A sale 30 days old counts half as much as one from today.
5. **Band.** Resample the eligible sales with replacement 2,000 times, rerunning rejection and weighting each time. The band is the 5th to 95th percentile of those estimates (nearest rank), seeded for reproducibility.
6. **Status.** With fewer than 3 retained sales, no estimate is given. If the effective sample size, `(Σw)² / Σw²`, is below 8, the estimate is marked **thin**.
7. **Listings.** Scale FMV and band to the listing's grade. Report `(ask − FMV) / FMV` as a percentage, whether the ask is below, within or above the band, and the estimate's status.

## 2. Results on the synthetic data

| Item | Sales supplied | Used | Status | FMV (grade 10) | 90% bootstrap band |
| --- | ---: | ---: | --- | ---: | ---: |
| Solar Trace | 28 | 22 | ok | A$106.66 | A$105.02–A$120.89 |
| Glacier Loop | 4 | 4 | thin | A$52.96 | A$50.73–A$54.03 |
| Coral Signal | 2 | 1 | insufficient | — | — |

For Solar Trace, one stale sale was excluded and five were rejected: an extra-zero price (A$1,100), a likely mislabelled A$26 sale, and three same-day sales about 35% above the rest. The band is asymmetric. Some resamples contain several copies of the same-day cluster; the MAD rule then stops rejecting them and the estimate rises. That instability is real information about this data, and the band shows it.

| Listing | Ask | Grade-adjusted FMV | Versus FMV | Position | Estimate status |
| --- | ---: | ---: | ---: | --- | --- |
| Solar Trace, grade 10 | A$99.00 | A$106.66 | −7.18% | below band | ok |
| Solar Trace, grade 10 | A$129.00 | A$106.66 | +20.95% | above band | ok |
| Solar Trace, grade 9 | A$75.00 | A$64.00 | +17.19% | above band | ok |
| Glacier Loop, grade 10 | A$56.00 | A$52.96 | +5.74% | above band | thin |
| Coral Signal, grade 10 | A$39.00 | — | — | no estimate | insufficient |

The grade-9 result depends entirely on the assumed 60% grade factor.

## 3. Honest limits

- **Thin markets.** Glacier Loop's band looks narrow, but it comes from four sales with an effective sample size of 2.2. A bootstrap cannot show variation it never sampled. The "above band" label for its listing should not be trusted; that is why every listing carries its estimate status. An interface should show "thin" prominently or withhold the comparison.
- **Wash trades.** Coordinated sales between related accounts can look like ordinary demand. MAD catches isolated errors, not a pattern. Here the same-day cluster happened to be far enough from the other sales to be rejected. A test shows that six sales 15% above the rest are **not** rejected and pull FMV upward. Detection needs counterparty, account-linkage and payment data that this sketch does not have.
- **Stale comparables.** Decay weighting favours recent sales, but if the newest sale is weeks old the estimate still describes the past. Each estimate reports its newest sale's age. In a moving market, a reviewer should treat age as part of the answer.
- **Selection.** Only completed, recorded sales are visible. Unsold listings, private sales and returns are missing, which biases comparables toward items that sold.
- **Model choice.** Half-life, MAD threshold, grade and venue factors all change the answer. They are declared so they can be argued about. None was tuned against real outcomes.
- **Band meaning.** The band describes resampling uncertainty of these comparables under this method. It is not a guarantee that a sale will clear within it, and it ignores error in the factors themselves.

A displayed FMV that drives pricing, floors or buyback offers should state its sample size, its newest sale and its status, and should decline to give a figure when the data cannot support one.

## Reproduce

```sh
python3 -m economics
python3 -m unittest discover -s tests -p 'test_fmv.py' -v
```

The FMV step uses the seed and resample count declared in its input file, so `--seed` and `--trials` do not change it. Use `--fmv-output` to write elsewhere, or `--skip-fmv` to leave the FMV files untouched.
