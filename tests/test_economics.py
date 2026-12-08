"""Independent small-pool oracles and boundary tests for the public models."""

import itertools
import json
from dataclasses import replace
from fractions import Fraction
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from economics.__main__ import build_results
from economics.model import (
    InventoryItem, Scenario, analyse_inventory, analyse_scenario,
    exact_distribution, finite_draw_moments, remaining_inventory, simulate,
)


class EconomicsTests(unittest.TestCase):
    def setUp(self):
        self.pool = (InventoryItem("a", "A", 100, 50), InventoryItem("b", "B", 300, 150))
        self.scenario = Scenario("simple", "Simple", 200, 0, 0, 0, 0, 100, 2, 2)

    def test_hand_computed_single_draw(self):
        actual = exact_distribution(self.pool, 200)
        self.assertEqual(actual["mean_market_value_cents"], Fraction(200))
        self.assertEqual(actual["mean_acquisition_cost_cents"], Fraction(100))
        self.assertEqual(actual["variance_market_value_cents_squared"], Fraction(10_000))
        self.assertEqual(actual["probability_below_price"], Fraction(1, 2))
        self.assertEqual(exact_distribution(self.pool, 100)["probability_below_price"], 0)

    def test_rational_mean_has_no_binary_rounding_in_exact_result(self):
        pool = (*self.pool, InventoryItem("c", "C", 101, 51))
        result = analyse_inventory(pool, 200)
        self.assertEqual(result["exact"]["mean_market_value_cents"], {"numerator": 167, "denominator": 1})
        self.assertEqual(result["exact"]["mean_acquisition_cost_cents"], {"numerator": 251, "denominator": 3})

    def test_finite_population_formula_against_enumeration(self):
        pool = tuple(InventoryItem(str(v), str(v), v, v // 2) for v in (100, 200, 400, 900))
        for count in range(5):
            totals = [sum(item.market_value_cents for item in group) for group in itertools.combinations(pool, count)]
            mean = Fraction(sum(totals), len(totals))
            variance = sum((Fraction(total) - mean) ** 2 for total in totals) / len(totals)
            self.assertEqual(finite_draw_moments(pool, count), (mean, variance))

    def test_single_item_and_zero_draws(self):
        self.assertEqual(finite_draw_moments(self.pool[:1], 1), (100, 0))
        self.assertEqual(finite_draw_moments(self.pool[:1], 0), (0, 0))

    def test_depletion_changes_distribution(self):
        remaining = remaining_inventory(self.pool, ["b"])
        self.assertEqual(exact_distribution(remaining, 200)["probability_below_price"], 1)
        self.assertEqual(remaining_inventory(self.pool, ["a", "b"]), ())
        with self.assertRaises(ValueError):
            exact_distribution((), 200)

    def test_invalid_depletion_is_rejected(self):
        for selected in (["missing"], ["a", "a"], [None]):
            with self.subTest(selected=selected), self.assertRaises(ValueError):
                remaining_inventory(self.pool, selected)

    def test_business_hand_computed_oracle(self):
        actual = analyse_scenario(self.pool, self.scenario, trials=50)
        self.assertEqual(actual["expected_contribution_cents"], 100)
        self.assertEqual(actual["expected_profit_cents"], 100)
        self.assertEqual(actual["expected_cash_movement_cents"], 100)
        self.assertEqual(actual["break_even_orders"], 1)
        self.assertEqual(actual["simulation"]["profit_p05_cents"], 100)
        self.assertEqual(actual["simulation"]["profit_p95_cents"], 100)
        self.assertEqual(actual["simulation"]["probability_loss"], 0)

    def test_cash_includes_unsold_inventory_purchase(self):
        scenario = replace(self.scenario, demand_min=1, demand_max=1)
        result = analyse_scenario(self.pool, scenario, trials=10)
        self.assertEqual(result["expected_profit_cents"], 0)
        self.assertEqual(result["expected_cash_movement_cents"], -100)

    def test_expected_profit_matches_exhaustive_demand_and_draws(self):
        scenario = replace(self.scenario, demand_min=0, demand_max=2, fulfilment_cents=7)
        means = []
        for orders in range(3):
            outcomes = [orders * 193 - sum(item.acquisition_cost_cents for item in group) - 100
                        for group in itertools.combinations(self.pool, orders)]
            means.append(Fraction(sum(outcomes), len(outcomes)))
        expected = sum(means) / len(means)
        actual = analyse_scenario(self.pool, scenario, trials=100)
        self.assertEqual(actual["exact"]["expected_profit_cents"],
                         {"numerator": expected.numerator, "denominator": expected.denominator})

    def test_market_value_is_separate_from_cost_and_contribution(self):
        changed_values = tuple(replace(item, market_value_cents=item.market_value_cents * 10) for item in self.pool)
        a = analyse_scenario(self.pool, self.scenario, trials=10)
        b = analyse_scenario(changed_values, self.scenario, trials=10)
        self.assertEqual(a["expected_profit_cents"], b["expected_profit_cents"])
        self.assertNotEqual(a["mean_market_value_cents"], b["mean_market_value_cents"])

    def test_fee_half_up_and_costs(self):
        scenario = replace(self.scenario, price_cents=100, payment_fee_bps=50, payment_fixed_cents=3,
                           fulfilment_cents=5, acquisition_marketing_cents=7)
        self.assertEqual(scenario.payment_fee_cents, 4)
        self.assertEqual(scenario.variable_non_inventory_cents, 16)

    def test_break_even_rounding_and_inventory_limit(self):
        a = analyse_scenario(self.pool, replace(self.scenario, fixed_overhead_cents=101), trials=10)
        b = analyse_scenario(self.pool, replace(self.scenario, fixed_overhead_cents=301), trials=10)
        self.assertEqual(a["break_even_orders"], 2)
        self.assertTrue(a["break_even_within_inventory"])
        self.assertEqual(b["break_even_orders"], 4)
        self.assertFalse(b["break_even_within_inventory"])

    def test_nonpositive_contribution_has_no_break_even_with_fixed_cost(self):
        for price in (100, 80):
            result = analyse_scenario(self.pool, replace(self.scenario, price_cents=price), trials=10)
            self.assertIsNone(result["break_even_orders"])
            self.assertFalse(result["break_even_within_inventory"])
            self.assertEqual(result["simulation"]["probability_loss"], 1)

    def test_zero_sales_and_zero_overhead(self):
        scenario = replace(self.scenario, demand_min=0, demand_max=0, fixed_overhead_cents=0)
        result = analyse_scenario(self.pool, scenario, trials=10)
        self.assertEqual(result["break_even_orders"], 0)
        self.assertEqual(result["expected_profit_cents"], 0)
        self.assertEqual(result["expected_cash_movement_cents"], -200)
        negative = analyse_scenario(self.pool, replace(scenario, price_cents=80), trials=10)
        self.assertEqual(negative["break_even_orders"], 0)
        self.assertFalse(negative["positive_unit_contribution"])

    def test_invalid_integer_inputs(self):
        for value in (-1, 1.5, float("nan"), float("inf"), True, "100", None):
            with self.subTest(value=value), self.assertRaises(ValueError):
                InventoryItem("x", "X", value, 10)
        for value in (0, -1, float("nan"), True):
            with self.subTest(value=value), self.assertRaises(ValueError):
                replace(self.scenario, price_cents=value)
        for field in ("payment_fixed_cents", "fulfilment_cents", "acquisition_marketing_cents",
                      "fixed_overhead_cents", "demand_min", "demand_max", "payment_fee_bps"):
            with self.subTest(field=field), self.assertRaises(ValueError):
                replace(self.scenario, **{field: -1})
        with self.assertRaises(ValueError):
            replace(self.scenario, payment_fee_bps=10_001)

    def test_invalid_inventory_and_draw_count(self):
        for pool in ((), (self.pool[0], self.pool[0]), ("invalid",)):
            with self.subTest(pool=pool), self.assertRaises(ValueError):
                exact_distribution(pool, 200)
        for count in (-1, 3, 1.1, True):
            with self.subTest(count=count), self.assertRaises(ValueError):
                finite_draw_moments(self.pool, count)

    def test_invalid_demand_and_simulation_parameters(self):
        with self.assertRaises(ValueError):
            replace(self.scenario, demand_min=3, demand_max=2)
        with self.assertRaises(ValueError):
            simulate(self.pool, replace(self.scenario, demand_max=3))
        for trials in (0, -1, 1.1, True, 1_000_001):
            with self.subTest(trials=trials), self.assertRaises(ValueError):
                simulate(self.pool, self.scenario, trials=trials)
        with self.assertRaises(ValueError):
            simulate(self.pool, self.scenario, seed=-1)

    def test_deterministic_rerun(self):
        scenario = replace(self.scenario, demand_min=0, demand_max=2)
        self.assertEqual(simulate(self.pool, scenario, 500, 42), simulate(self.pool, scenario, 500, 42))

    def test_sample_data_is_synthetic_and_results_reproduce(self):
        root = Path(__file__).resolve().parents[1]
        source = json.loads((root / "examples/scenarios.json").read_text())
        result = build_results(source, 10_000, 202_612)
        recorded = json.loads((root / "examples/economics-results.json").read_text())
        self.assertEqual(result, recorded)
        self.assertEqual(result["data_status"], "synthetic")
        with self.assertRaises(ValueError):
            build_results({**source, "data_status": "live"}, 10, 42)
        with self.assertRaises(ValueError):
            build_results({**source, "scenarios": [source["scenarios"][0]] * 2}, 10, 42)

    def test_cli_rejects_malformed_input_without_writing_results(self):
        root = Path(__file__).resolve().parents[1]
        for content in ("{broken", "[]", '{"schema_version": 1}'):
            with self.subTest(content=content), tempfile.TemporaryDirectory() as folder:
                source = Path(folder) / "input.json"
                output = Path(folder) / "output.json"
                source.write_text(content)
                completed = subprocess.run(
                    [sys.executable, "-m", "economics", "--input", str(source), "--output", str(output)],
                    cwd=root, capture_output=True, text=True, check=False,
                )
                self.assertEqual(completed.returncode, 2)
                self.assertIn("Cannot build scenarios", completed.stderr)
                self.assertNotIn("Traceback", completed.stderr)
                self.assertFalse(output.exists())


if __name__ == "__main__":
    unittest.main()
