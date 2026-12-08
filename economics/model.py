"""Small, dependency-free models; all monetary inputs are integer AUD cents.

Market value describes a sample item's illustrative value. Acquisition cost is
the operator's separate cash cost. Neither is inferred from the other.
"""

from dataclasses import dataclass
from fractions import Fraction
import math
import random
from typing import Sequence


def _integer(name: str, value: int, minimum: int = 0, maximum: int | None = None) -> None:
    if type(value) is not int or value < minimum or (maximum is not None and value > maximum):
        bounds = f"{minimum} or greater" if maximum is None else f"between {minimum} and {maximum}"
        raise ValueError(f"{name} must be an integer {bounds}")


@dataclass(frozen=True)
class InventoryItem:
    id: str
    name: str
    market_value_cents: int
    acquisition_cost_cents: int

    def __post_init__(self) -> None:
        if not isinstance(self.id, str) or not self.id.strip():
            raise ValueError("item id must be non-empty text")
        if not isinstance(self.name, str) or not self.name.strip():
            raise ValueError("item name must be non-empty text")
        _integer("market_value_cents", self.market_value_cents)
        _integer("acquisition_cost_cents", self.acquisition_cost_cents)


@dataclass(frozen=True)
class Scenario:
    id: str
    label: str
    price_cents: int
    payment_fee_bps: int
    payment_fixed_cents: int
    fulfilment_cents: int
    acquisition_marketing_cents: int
    fixed_overhead_cents: int
    demand_min: int
    demand_max: int

    def __post_init__(self) -> None:
        if not isinstance(self.id, str) or not self.id.strip():
            raise ValueError("scenario id must be non-empty text")
        if not isinstance(self.label, str) or not self.label.strip():
            raise ValueError("scenario label must be non-empty text")
        _integer("price_cents", self.price_cents, 1)
        _integer("payment_fee_bps", self.payment_fee_bps, 0, 10_000)
        for name in ("payment_fixed_cents", "fulfilment_cents", "acquisition_marketing_cents",
                     "fixed_overhead_cents", "demand_min", "demand_max"):
            _integer(name, getattr(self, name))
        if self.demand_max < self.demand_min:
            raise ValueError("demand_max must be at least demand_min")

    @property
    def payment_fee_cents(self) -> int:
        # Round the percentage fee to the nearest cent, with halves rounded up.
        return (self.price_cents * self.payment_fee_bps + 5_000) // 10_000 + self.payment_fixed_cents

    @property
    def variable_non_inventory_cents(self) -> int:
        return self.payment_fee_cents + self.fulfilment_cents + self.acquisition_marketing_cents


def _inventory(items: Sequence[InventoryItem]) -> tuple[InventoryItem, ...]:
    result = tuple(items)
    if not result or any(not isinstance(item, InventoryItem) for item in result):
        raise ValueError("inventory must contain at least one InventoryItem")
    if len({item.id for item in result}) != len(result):
        raise ValueError("inventory item ids must be unique")
    return result


def exact_distribution(items: Sequence[InventoryItem], price_cents: int) -> dict[str, Fraction]:
    """Uniform draw over the remaining physical items, without replacement."""
    pool = _inventory(items)
    _integer("price_cents", price_cents, 1)
    count = len(pool)
    mean = Fraction(sum(item.market_value_cents for item in pool), count)
    variance = sum((Fraction(item.market_value_cents) - mean) ** 2 for item in pool) / count
    return {
        "mean_market_value_cents": mean,
        "variance_market_value_cents_squared": variance,
        "mean_acquisition_cost_cents": Fraction(sum(item.acquisition_cost_cents for item in pool), count),
        "probability_below_price": Fraction(sum(item.market_value_cents < price_cents for item in pool), count),
    }


def finite_draw_moments(items: Sequence[InventoryItem], draws: int) -> tuple[Fraction, Fraction]:
    """Return exact mean and variance of the total value of k draws.

    Uses the population variance (denominator N) and its finite-population
    correction. Drawing the whole inventory has zero variance in total value.
    """
    pool = _inventory(items)
    _integer("draws", draws, 0, len(pool))
    stats = exact_distribution(pool, 1)
    variance = Fraction(0) if len(pool) == 1 else (
        draws * stats["variance_market_value_cents_squared"] * Fraction(len(pool) - draws, len(pool) - 1)
    )
    return draws * stats["mean_market_value_cents"], variance


def remaining_inventory(items: Sequence[InventoryItem], selected_ids: Sequence[str]) -> tuple[InventoryItem, ...]:
    pool = _inventory(items)
    ids = tuple(selected_ids)
    if any(not isinstance(value, str) for value in ids) or len(set(ids)) != len(ids):
        raise ValueError("selected ids must be distinct strings")
    selected = set(ids)
    if not selected.issubset({item.id for item in pool}):
        raise ValueError("selected item is not in inventory")
    return tuple(item for item in pool if item.id not in selected)


def _fraction(value: Fraction) -> dict[str, int]:
    return {"numerator": value.numerator, "denominator": value.denominator}


def analyse_inventory(items: Sequence[InventoryItem], price_cents: int = 5_000) -> dict:
    pool = _inventory(items)
    exact = exact_distribution(pool, price_cents)
    values = sorted(item.market_value_cents for item in pool)
    mid = len(values) // 2
    median = Fraction(values[mid]) if len(values) % 2 else Fraction(values[mid - 1] + values[mid], 2)
    return {
        "count": len(pool),
        "min_market_value_cents": values[0],
        "max_market_value_cents": values[-1],
        "median_market_value_cents": float(median),
        "total_acquisition_cost_cents": sum(item.acquisition_cost_cents for item in pool),
        **{name: float(value) for name, value in exact.items()},
        "exact": {name: _fraction(value) for name, value in exact.items()},
    }


def simulate(items: Sequence[InventoryItem], scenario: Scenario, trials: int = 10_000, seed: int = 202_612) -> dict:
    """Uniform integer demand, then uniform sampling without replacement.

    This is a seeded scenario illustration, not a forecast of customer demand.
    Quantiles use the nearest-rank definition. Unsold stock remains an asset;
    batch cash movement separately includes buying the entire starting pool.
    """
    pool = _inventory(items)
    _integer("trials", trials, 1, 1_000_000)
    _integer("seed", seed)
    if scenario.demand_max > len(pool):
        raise ValueError("demand_max cannot exceed inventory; replenishment is not modelled")
    rng = random.Random(seed)
    profits: list[int] = []
    cash_movements: list[int] = []
    inventory_cash = sum(item.acquisition_cost_cents for item in pool)
    unit_receipt = scenario.price_cents - scenario.variable_non_inventory_cents
    for _ in range(trials):
        orders = rng.randint(scenario.demand_min, scenario.demand_max)
        drawn = rng.sample(pool, orders)
        sold_cost = sum(item.acquisition_cost_cents for item in drawn)
        profits.append(orders * unit_receipt - sold_cost - scenario.fixed_overhead_cents)
        cash_movements.append(orders * unit_receipt - inventory_cash - scenario.fixed_overhead_cents)
    profits.sort()
    cash_movements.sort()

    def quantile(values: list[int], percentile: int) -> int:
        return values[max(0, math.ceil(percentile * len(values) / 100) - 1)]

    return {
        "seed": seed,
        "trials": trials,
        "profit_p05_cents": quantile(profits, 5),
        "profit_median_cents": quantile(profits, 50),
        "profit_p95_cents": quantile(profits, 95),
        "probability_loss": sum(value < 0 for value in profits) / trials,
        "cash_movement_median_cents": quantile(cash_movements, 50),
        "quantile_method": "nearest-rank",
    }


def analyse_scenario(items: Sequence[InventoryItem], scenario: Scenario, trials: int = 10_000, seed: int = 202_612) -> dict:
    pool = _inventory(items)
    if scenario.demand_max > len(pool):
        raise ValueError("demand_max cannot exceed inventory; replenishment is not modelled")
    stats = exact_distribution(pool, scenario.price_cents)
    mean_cogs = stats["mean_acquisition_cost_cents"]
    contribution = scenario.price_cents - scenario.variable_non_inventory_cents - mean_cogs
    expected_orders = Fraction(scenario.demand_min + scenario.demand_max, 2)
    expected_profit = expected_orders * contribution - scenario.fixed_overhead_cents
    inventory_cash = sum(item.acquisition_cost_cents for item in pool)
    expected_cash = expected_orders * (scenario.price_cents - scenario.variable_non_inventory_cents) - inventory_cash - scenario.fixed_overhead_cents
    break_even = 0 if scenario.fixed_overhead_cents == 0 else (
        math.ceil(Fraction(scenario.fixed_overhead_cents) / contribution) if contribution > 0 else None
    )
    exact = {
        **stats,
        "expected_contribution_cents": contribution,
        "expected_orders": expected_orders,
        "expected_profit_cents": expected_profit,
        "expected_cash_movement_cents": expected_cash,
    }
    return {
        "id": scenario.id,
        "label": scenario.label,
        "price_cents": scenario.price_cents,
        "payment_fee_cents": scenario.payment_fee_cents,
        "fulfilment_cents": scenario.fulfilment_cents,
        "acquisition_marketing_cents": scenario.acquisition_marketing_cents,
        "fixed_overhead_cents": scenario.fixed_overhead_cents,
        "demand_min": scenario.demand_min,
        "demand_max": scenario.demand_max,
        "initial_inventory_cash_cents": inventory_cash,
        "contribution_margin_percent": float(contribution / scenario.price_cents * 100),
        "positive_unit_contribution": contribution > 0,
        "break_even_orders": break_even,
        "break_even_within_inventory": break_even is not None and break_even <= len(pool),
        **{name: float(value) for name, value in exact.items()},
        "exact": {name: _fraction(value) for name, value in exact.items()},
        "simulation": simulate(pool, scenario, trials=trials, seed=seed),
    }
