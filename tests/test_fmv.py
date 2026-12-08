"""Hand-calculated and boundary tests for the FMV sketch."""

from datetime import date, timedelta
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from economics.fmv import Method, build_fmv_results, estimate_item, parse_sale

ROOT = Path(__file__).resolve().parents[1]
AS_OF = date(2026, 12, 1)
METHOD = {
    "as_of": AS_OF.isoformat(),
    "target_grade": "10",
    "grade_factor_bps": {"10": 10_000, "9": 6_000},
    "venue_factor_bps": {"market": 10_000, "store": 9_200},
    "half_life_days": 30,
    "max_age_days": 180,
    "mad_threshold": 3.5,
    "min_sales": 3,
    "thin_market_effective_sales": 2,
    "bootstrap_resamples": 200,
    "bootstrap_seed": 1,
    "band_percentiles": [5, 95],
}


def sales(*rows):
    """rows: (age_days, price_cents[, grade[, venue]])"""
    return [parse_sale({
        "id": f"s{i}", "card_id": "card", "sold_on": (AS_OF - timedelta(days=row[0])).isoformat(),
        "price_cents": row[1], "grade": row[2] if len(row) > 2 else "10", "venue": row[3] if len(row) > 3 else "market",
    }) for i, row in enumerate(rows)]


def method(**changes):
    return Method.from_json({**METHOD, **changes})


def source(**changes):
    return {
        "schema_version": 1, "currency": "AUD", "data_status": "synthetic", "method": METHOD,
        "items": [{"id": "card", "name": "Card"}],
        "sales": [{"id": f"s{i}", "card_id": "card", "sold_on": "2026-11-30", "price_cents": p, "grade": "10", "venue": "market"}
                  for i, p in enumerate((100, 200, 300))],
        "listings": [{"id": "l1", "card_id": "card", "grade": "9", "ask_cents": 150}],
        **changes,
    }


class FmvTests(unittest.TestCase):
    def test_equal_weights_give_the_plain_mean(self):
        result = estimate_item(sales((0, 100), (0, 200), (0, 300)), method())
        self.assertEqual(result["fmv_cents"], 200)
        self.assertEqual(result["rejected_outlier_ids"], [])
        self.assertEqual(result["effective_sales"], 3)

    def test_half_life_weights(self):
        # Weights 1 and 0.5: (100 x 1 + 400 x 0.5) / 1.5 = 200.
        result = estimate_item(sales((0, 100), (30, 400), (0, 100), (30, 400)), method(min_sales=1))
        self.assertEqual(result["fmv_cents"], 200)

    def test_grade_and_venue_normalisation(self):
        # 60 at grade 9 (0.6) -> 100. 125 at a store (0.92) -> 115.
        result = estimate_item(sales((0, 60, "9"), (0, 125, "10", "store"), (0, 85)), method())
        self.assertEqual(result["fmv_cents"], round((100 + 115 + 85) / 3))

    def test_mad_rejects_an_extra_zero_but_not_ordinary_spread(self):
        rows = sales((1, 10_000), (2, 10_400), (3, 9_700), (4, 10_100), (5, 9_900), (6, 100_000))
        result = estimate_item(rows, method())
        self.assertEqual(result["rejected_outlier_ids"], ["s5"])
        self.assertEqual(result["sales_used"], 5)
        self.assertLess(abs(result["fmv_cents"] - 10_000), 300)

    def test_zero_mad_rejects_nothing(self):
        result = estimate_item(sales((0, 500), (0, 500), (0, 500), (0, 900)), method())
        self.assertEqual(result["rejected_outlier_ids"], [])

    def test_coordinated_cluster_survives_rejection(self):
        # A documented limitation: six same-day sales 15% above the rest are not outliers to MAD.
        honest = [(10 + i, 10_000 + 50 * (i % 3)) for i in range(6)]
        cluster = [(1, 11_500)] * 6
        result = estimate_item(sales(*honest, *cluster), method())
        self.assertEqual(result["rejected_outlier_ids"], [])
        self.assertGreater(result["fmv_cents"], 10_500)  # Honest sales average about 10,050.

    def test_exclusions_are_counted(self):
        rows = sales((0, 100), (0, 110), (0, 120), (181, 100), (-1, 100), (0, 100, "7"), (0, 100, "10", "unknown"))
        result = estimate_item(rows, method())
        self.assertEqual(result["excluded"], {"after_as_of": 1, "stale": 1, "unknown_grade_or_venue": 2})
        self.assertEqual(result["sales_used"], 3)

    def test_insufficient_and_thin_markets(self):
        insufficient = estimate_item(sales((0, 100), (0, 110)), method())
        self.assertEqual(insufficient["status"], "insufficient")
        self.assertIsNone(insufficient["fmv_cents"])
        thin = estimate_item(sales((0, 100), (90, 110), (120, 120)), method())
        self.assertEqual(thin["status"], "thin")
        ok = estimate_item(sales((0, 100), (0, 110), (0, 120)), method())
        self.assertEqual(ok["status"], "ok")

    def test_bootstrap_band_is_ordered_and_deterministic(self):
        rows = sales(*[(i * 5, 10_000 + 137 * ((i * 7) % 11)) for i in range(15)])
        first = estimate_item(rows, method())
        self.assertEqual(first, estimate_item(rows, method()))
        self.assertLessEqual(first["band_low_cents"], first["band_high_cents"])
        self.assertEqual(first["bootstrap_resamples_used"], 200)
        self.assertNotEqual(first, estimate_item(rows, method(bootstrap_seed=2)))

    def test_listing_percent_against_grade_adjusted_fmv(self):
        result = build_fmv_results(source())
        listing = result["listings"][0]
        # FMV 200 at grade 10 -> 120 at grade 9; ask 150 is 25% over.
        self.assertEqual(listing["fmv_cents"], 120)
        self.assertEqual(listing["percent_vs_fmv"], 25.0)
        self.assertEqual(listing["position"], "within band")  # Three sales give a wide band.
        empty = build_fmv_results(source(sales=[]))
        self.assertEqual(empty["listings"][0]["position"], "no estimate")
        self.assertIsNone(empty["listings"][0]["percent_vs_fmv"])

    def test_invalid_inputs(self):
        broken = [
            source(data_status="live"), source(currency="USD"), source(schema_version=True), source(items=[]),
            source(sales=[{**source()["sales"][0], "card_id": "missing"}]),
            source(sales=source()["sales"][:1] * 2),
            source(sales=[{**source()["sales"][0], "sold_on": "01/12/2026"}]),
            source(sales=[{**source()["sales"][0], "price_cents": 0}]),
            source(listings=[{"id": "l1", "card_id": "missing", "grade": "10", "ask_cents": 1}]),
            source(listings=[{"id": "l1", "card_id": "card", "grade": "7", "ask_cents": 1}]),
            source(method={**METHOD, "target_grade": "8"}),
            source(method={**METHOD, "mad_threshold": 0}),
            source(method={**METHOD, "band_percentiles": [95, 5]}),
            source(method={**METHOD, "half_life_days": 0}),
            source(method={**METHOD, "grade_factor_bps": {"10": 0}}),
        ]
        for value in broken:
            with self.subTest(value=value), self.assertRaises(ValueError):
                build_fmv_results(value)

    def test_committed_example_reproduces(self):
        data = json.loads((ROOT / "examples/comparable-sales.json").read_text())
        recorded = json.loads((ROOT / "examples/fmv-results.json").read_text())
        self.assertEqual(build_fmv_results(data), recorded)
        statuses = {item["id"]: item["status"] for item in recorded["items"]}
        self.assertEqual(statuses, {"sample-03": "insufficient", "sample-07": "thin", "sample-12": "ok"})
        self.assertIn("sale-030", recorded["items"][2]["rejected_outlier_ids"])
        # Every listing carries its estimate's status so a thin-market label can be caveated.
        self.assertEqual({row["id"]: row["estimate_status"] for row in recorded["listings"]}["listing-04"], "thin")

    def test_cli_writes_both_outputs_or_neither(self):
        with tempfile.TemporaryDirectory() as folder:
            folder = Path(folder)
            run = lambda *extra: subprocess.run(
                [sys.executable, "-m", "economics", "--trials", "20", "--output", str(folder / "model.json"),
                 "--fmv-output", str(folder / "fmv.json"), *extra],
                cwd=ROOT, capture_output=True, text=True, check=False,
            )
            completed = run()
            self.assertEqual(completed.returncode, 0, completed.stderr)
            self.assertEqual(json.loads((folder / "fmv.json").read_text()),
                             json.loads((ROOT / "examples/fmv-results.json").read_text()))
            for path in folder.iterdir():
                path.unlink()
            (folder / "bad.json").write_text('{"schema_version": 1}')
            failed = run("--fmv-input", str(folder / "bad.json"))
            self.assertEqual(failed.returncode, 2)
            self.assertNotIn("Traceback", failed.stderr)
            self.assertFalse((folder / "model.json").exists())
            self.assertFalse((folder / "fmv.json").exists())
            skipped = run("--skip-fmv", "--fmv-input", str(folder / "bad.json"))
            self.assertEqual(skipped.returncode, 0, skipped.stderr)
            self.assertTrue((folder / "model.json").exists())
            self.assertFalse((folder / "fmv.json").exists())


if __name__ == "__main__":
    unittest.main()
