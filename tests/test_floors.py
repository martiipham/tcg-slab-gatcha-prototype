"""Hand-computed oracles and boundary tests for the floor and buyback model."""

from dataclasses import replace
from fractions import Fraction
import itertools
import json
from pathlib import Path
import unittest

from economics.__main__ import build_results
from economics.floors import (
    FloorBuybackPolicy, analyse_floor_buyback, contribution, exact_floor_buyback,
    floor_hit_within, neutral_buyback_rate, simulate_floor_buyback,
)
from economics.model import InventoryItem, Scenario, analyse_scenario

ROOT = Path(__file__).resolve().parents[1]


def fixture():
    source = json.loads((ROOT / "examples/scenarios.json").read_text())
    return [InventoryItem(**item) for item in source["inventory"]], FloorBuybackPolicy(**source["floor_buyback"]), source


class FloorBuybackTests(unittest.TestCase):
    def setUp(self):
        self.pool = (InventoryItem("a", "A", 100, 50), InventoryItem("b", "B", 300, 150))
        self.policy = FloorBuybackPolicy(
            price_cents=200, floor_cents=150, buyback_bps=5_000, buyback_take_up_bps=5_000,
            credit_breakage_bps=0, recovery_bps=4_000, external_resale_cost_bps=1_000,
            payment_fee_bps=0, payment_fixed_cents=0, fulfilment_cents=10,
            acquisition_marketing_cents=0, session_pulls=1, breakage_sensitivity_bps=[0],
        )

    def test_hand_computed_two_item_oracle(self):
        exact = exact_floor_buyback(self.pool, self.policy)
        expected = {
            "mean_fmv_cents": 200, "mean_floor_topup_credits_cents": 25,
            "floor_hit_probability": Fraction(1, 2), "floor_topup_probability": Fraction(1, 2),
            "customer_keep_value_cents": 225, "customer_keep_value_variance": 5_625,
            "customer_external_sale_cash_cents": 180,
            "customer_buyback_credits_cents": 125, "customer_buyback_credits_variance": 625,
            "customer_credit_value_breakeven": Fraction(9, 5),
            "operator_contribution_keep_all_cents": 65, "operator_contribution_buyback_all_cents": 55,
            "operator_contribution_configured_cents": 60, "operator_contribution_configured_variance": 950,
            "neutral_buyback_rate": Fraction(9, 20), "zero_contribution_buyback_rate": Fraction(11, 10),
        }
        for name, value in expected.items():
            with self.subTest(name=name):
                self.assertEqual(exact[name], value)

    def test_neutral_rate_makes_take_up_irrelevant(self):
        pool, policy, _ = fixture()
        breakage = Fraction(policy.credit_breakage_bps, 10_000)
        rate = neutral_buyback_rate(pool, policy, breakage)
        # Contribution is linear in take-up q; at the neutral rate its slope is exactly zero.
        values = [Fraction(item.market_value_cents) for item in pool]
        mean_value = sum(values) / len(values)
        slope = -(1 - breakage) * rate * mean_value + Fraction(policy.recovery_bps, 10_000) * mean_value + policy.fulfilment_cents
        self.assertEqual(slope, 0)
        # Above the neutral rate, more take-up lowers contribution; below it, raises it.
        high = replace(policy, buyback_bps=7_000)
        low = replace(policy, buyback_bps=6_900)
        self.assertGreater(float(rate), 0.69)
        self.assertLess(float(rate), 0.70)
        self.assertLess(contribution(pool, high, Fraction(1), breakage), contribution(pool, high, Fraction(0), breakage))
        self.assertGreater(contribution(pool, low, Fraction(1), breakage), contribution(pool, low, Fraction(0), breakage))

    def test_no_floor_and_no_buyback_matches_reference_contribution(self):
        pool, policy, source = fixture()
        scenario = Scenario(**source["scenarios"][0])
        policy = replace(policy, floor_cents=0, buyback_take_up_bps=0)
        reference = analyse_scenario(pool, scenario, trials=10)["exact"]["expected_contribution_cents"]
        self.assertEqual(contribution(pool, policy, Fraction(0), Fraction(0)),
                         Fraction(reference["numerator"], reference["denominator"]))

    def test_floor_hit_within_pulls_matches_enumeration(self):
        pool, policy, _ = fixture()
        floor_ids = {item.id for item in pool if item.market_value_cents <= policy.floor_cents}
        for pulls in range(0, 5):
            groups = list(itertools.combinations(pool, pulls))
            hits = sum(any(item.id in floor_ids for item in group) for group in groups)
            self.assertEqual(floor_hit_within(len(pool), len(floor_ids), pulls), Fraction(hits, len(groups)))
        with self.assertRaises(ValueError):
            floor_hit_within(3, 1, 4)

    def test_monte_carlo_agrees_with_exact_within_four_standard_errors(self):
        pool, policy, _ = fixture()
        exact = exact_floor_buyback(pool, policy)
        simulated = simulate_floor_buyback(pool, policy, trials=20_000, seed=7)
        pairs = [
            ("operator_contribution_configured_cents", "operator_contribution_standard_error"),
            ("customer_keep_value_cents", "customer_keep_value_standard_error"),
        ]
        for value, error in pairs:
            with self.subTest(value=value):
                self.assertLess(abs(simulated[value] - float(exact[value])), 4 * simulated[error])
        self.assertLess(abs(simulated["floor_hit_rate"] - float(exact["floor_hit_probability"])),
                        4 * simulated["floor_hit_rate_standard_error"])
        self.assertEqual(simulated, simulate_floor_buyback(pool, policy, trials=20_000, seed=7))

    def test_breakage_lowers_credit_cost_and_sensitivity_is_reported(self):
        pool, policy, _ = fixture()
        result = analyse_floor_buyback(pool, policy, trials=50)
        rows = result["breakage_sensitivity"]
        self.assertEqual([row["credit_breakage_bps"] for row in rows], list(policy.breakage_sensitivity_bps))
        contributions = [row["operator_contribution_configured_cents"] for row in rows]
        self.assertEqual(contributions, sorted(contributions))
        self.assertEqual([row["pulls"] for row in result["floor_hit_within_pulls"]], [1, 2, 3])

    def test_degenerate_rates_have_no_break_even(self):
        all_breakage = exact_floor_buyback(self.pool, replace(self.policy, credit_breakage_bps=10_000))
        self.assertIsNone(all_breakage["neutral_buyback_rate"])
        self.assertIsNone(all_breakage["zero_contribution_buyback_rate"])
        no_take_up = exact_floor_buyback(self.pool, replace(self.policy, buyback_take_up_bps=0))
        self.assertIsNone(no_take_up["zero_contribution_buyback_rate"])
        self.assertEqual(no_take_up["operator_contribution_configured_cents"],
                         no_take_up["operator_contribution_keep_all_cents"])
        no_buyback = exact_floor_buyback(self.pool, replace(self.policy, buyback_bps=0))
        self.assertIsNone(no_buyback["customer_credit_value_breakeven"])
        self.assertEqual(no_buyback["customer_buyback_credits_cents"], 25)

    def test_invalid_policy_inputs(self):
        for name in ("buyback_bps", "buyback_take_up_bps", "credit_breakage_bps", "recovery_bps",
                     "external_resale_cost_bps", "payment_fee_bps"):
            for value in (-1, 10_001, 0.5, True, None):
                with self.subTest(name=name, value=value), self.assertRaises(ValueError):
                    replace(self.policy, **{name: value})
        for value in (0, -1, 1.5):
            with self.subTest(value=value), self.assertRaises(ValueError):
                replace(self.policy, price_cents=value)
        for value in ([], [10_001], "0", None):
            with self.subTest(value=value), self.assertRaises(ValueError):
                replace(self.policy, breakage_sensitivity_bps=value)
        with self.assertRaises(ValueError):
            exact_floor_buyback(self.pool, replace(self.policy, session_pulls=3))
        with self.assertRaises(ValueError):
            simulate_floor_buyback(self.pool, self.policy, trials=1)
        with self.assertRaises(ValueError):
            exact_floor_buyback(self.pool, {"price_cents": 1})

    def test_cli_input_is_validated_and_recorded(self):
        _, _, source = fixture()
        for bad in ([], "x", {"price_cents": 1}):
            with self.subTest(bad=bad), self.assertRaises((ValueError, TypeError)):
                build_results({**source, "floor_buyback": bad}, 10, 1)
        recorded = json.loads((ROOT / "examples/economics-results.json").read_text())
        self.assertIn("floor_buyback", recorded)
        self.assertEqual(recorded["floor_buyback"]["credit_cost_basis"], "face value when redeemed")
        without = build_results({key: value for key, value in source.items() if key != "floor_buyback"}, 10, 1)
        self.assertNotIn("floor_buyback", without)


if __name__ == "__main__":
    unittest.main()
