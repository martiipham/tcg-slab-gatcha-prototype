"""Guaranteed floors and instant buyback for credits, on a finite synthetic pool.

All money is AUD cents. Item market value is treated as fair market value (FMV)
for this module. Every policy input is invented for the portfolio.

Per pull of item i (value v_i, acquisition cost c_i):
  floor top-up t_i = max(0, floor - v_i), paid in credits
  buyback credit   = buyback_rate * v_i, if the customer sells the item back
Credits cost the operator their face value when redeemed; breakage is the
share never redeemed. See docs/floors-and-buyback.md for the derivations.
"""

from dataclasses import dataclass, field, replace
from fractions import Fraction
import math
import random
from typing import Sequence

from .model import InventoryItem, _fraction, _integer, _inventory

BPS = 10_000


@dataclass(frozen=True)
class FloorBuybackPolicy:
    price_cents: int
    floor_cents: int
    buyback_bps: int
    buyback_take_up_bps: int
    credit_breakage_bps: int
    recovery_bps: int
    external_resale_cost_bps: int
    payment_fee_bps: int
    payment_fixed_cents: int
    fulfilment_cents: int
    acquisition_marketing_cents: int
    session_pulls: int = 3
    breakage_sensitivity_bps: tuple[int, ...] = field(default=(0, 1_000, 2_000, 3_000, 5_000))

    def __post_init__(self) -> None:
        _integer("price_cents", self.price_cents, 1)
        _integer("floor_cents", self.floor_cents)
        for name in ("buyback_bps", "buyback_take_up_bps", "credit_breakage_bps", "recovery_bps",
                     "external_resale_cost_bps", "payment_fee_bps"):
            _integer(name, getattr(self, name), 0, BPS)
        for name in ("payment_fixed_cents", "fulfilment_cents", "acquisition_marketing_cents"):
            _integer(name, getattr(self, name))
        _integer("session_pulls", self.session_pulls, 1)
        if not isinstance(self.breakage_sensitivity_bps, (list, tuple)) or not self.breakage_sensitivity_bps:
            raise ValueError("breakage_sensitivity_bps must be a non-empty list")
        for value in self.breakage_sensitivity_bps:
            _integer("breakage_sensitivity_bps entry", value, 0, BPS)
        object.__setattr__(self, "breakage_sensitivity_bps", tuple(self.breakage_sensitivity_bps))

    @property
    def payment_fee_cents(self) -> int:
        # Same convention as Scenario: percentage rounded half up, then fixed fee.
        return (self.price_cents * self.payment_fee_bps + 5_000) // 10_000 + self.payment_fixed_cents


def _rate(bps: int) -> Fraction:
    return Fraction(bps, BPS)


def _moments(outcomes: Sequence[tuple[Fraction, Fraction]]) -> tuple[Fraction, Fraction]:
    """Exact mean and variance of (probability, value) pairs."""
    mean = sum(p * x for p, x in outcomes)
    return mean, sum(p * (x - mean) ** 2 for p, x in outcomes)


def _contribution_outcomes(pool, policy, take_up: Fraction, breakage: Fraction):
    redeemed = 1 - breakage
    b, rho = _rate(policy.buyback_bps), _rate(policy.recovery_bps)
    base = policy.price_cents - policy.payment_fee_cents - policy.acquisition_marketing_cents
    weight = Fraction(1, len(pool))
    outcomes = []
    for item in pool:
        v = Fraction(item.market_value_cents)
        topup = max(Fraction(0), policy.floor_cents - v)
        keep = base - item.acquisition_cost_cents - redeemed * topup - policy.fulfilment_cents
        sell = base - item.acquisition_cost_cents - redeemed * (topup + b * v) + rho * v
        if take_up < 1:
            outcomes.append((weight * (1 - take_up), keep))
        if take_up > 0:
            outcomes.append((weight * take_up, sell))
    return outcomes


def contribution(pool, policy, take_up: Fraction, breakage: Fraction) -> Fraction:
    return _moments(_contribution_outcomes(_inventory(pool), policy, take_up, breakage))[0]


def neutral_buyback_rate(pool, policy, breakage: Fraction) -> Fraction | None:
    """Rate at which one more buyback leaves expected contribution unchanged.

    dm/dq = -(1-breakage) * b * E[v] + recovery * E[v] + fulfilment = 0.
    None when no credits are redeemed (a buyback then never costs anything).
    """
    pool = _inventory(pool)
    mean_value = Fraction(sum(item.market_value_cents for item in pool), len(pool))
    redeemed = 1 - breakage
    if redeemed == 0 or mean_value == 0:
        return None
    return (_rate(policy.recovery_bps) * mean_value + policy.fulfilment_cents) / (redeemed * mean_value)


def zero_contribution_buyback_rate(pool, policy, take_up: Fraction, breakage: Fraction) -> Fraction | None:
    """Buyback rate at which expected contribution reaches zero for this take-up."""
    pool = _inventory(pool)
    mean_value = Fraction(sum(item.market_value_cents for item in pool), len(pool))
    redeemed = 1 - breakage
    if take_up == 0 or redeemed == 0 or mean_value == 0:
        return None
    # Contribution is linear in the buyback rate: m(b) = m(0) - take_up * redeemed * b * E[v].
    without_buyback_credit = contribution(pool, replace(policy, buyback_bps=0), take_up, breakage)
    return without_buyback_credit / (take_up * redeemed * mean_value)


def floor_hit_within(pool_size: int, floor_items: int, pulls: int) -> Fraction:
    """P(at least one floor-level item in `pulls` draws without replacement)."""
    if pulls > pool_size:
        raise ValueError("pulls cannot exceed the pool size")
    return 1 - Fraction(math.comb(pool_size - floor_items, pulls), math.comb(pool_size, pulls))


def exact_floor_buyback(items: Sequence[InventoryItem], policy: FloorBuybackPolicy) -> dict[str, Fraction | None]:
    pool = _inventory(items)
    if not isinstance(policy, FloorBuybackPolicy):
        raise ValueError("policy must be a FloorBuybackPolicy")
    if policy.session_pulls > len(pool):
        raise ValueError("session_pulls cannot exceed inventory")
    n = len(pool)
    weight = Fraction(1, n)
    b, r = _rate(policy.buyback_bps), _rate(policy.external_resale_cost_bps)
    q, breakage = _rate(policy.buyback_take_up_bps), _rate(policy.credit_breakage_bps)
    values = [Fraction(item.market_value_cents) for item in pool]
    topups = [max(Fraction(0), policy.floor_cents - v) for v in values]
    mean_value = sum(values) * weight
    mean_topup = sum(topups) * weight
    keep_mean, keep_var = _moments([(weight, v + t) for v, t in zip(values, topups)])
    sell_mean, sell_var = _moments([(weight, b * v + t) for v, t in zip(values, topups)])
    configured_mean, configured_var = _moments(_contribution_outcomes(pool, policy, q, breakage))
    floor_items = sum(v <= policy.floor_cents for v in values)
    return {
        "mean_fmv_cents": mean_value,
        "mean_floor_topup_credits_cents": mean_topup,
        "floor_hit_probability": Fraction(floor_items, n),
        "floor_topup_probability": Fraction(sum(v < policy.floor_cents for v in values), n),
        "customer_keep_value_cents": keep_mean,
        "customer_keep_value_variance": keep_var,
        "customer_external_sale_cash_cents": mean_value * (1 - r),
        "customer_buyback_credits_cents": sell_mean,
        "customer_buyback_credits_variance": sell_var,
        "customer_keep_value_to_price": keep_mean / policy.price_cents,
        "customer_buyback_credits_to_price": sell_mean / policy.price_cents,
        "customer_credit_value_breakeven": None if b == 0 else (1 - r) / b,
        "operator_contribution_keep_all_cents": contribution(pool, policy, Fraction(0), breakage),
        "operator_contribution_buyback_all_cents": contribution(pool, policy, Fraction(1), breakage),
        "operator_contribution_configured_cents": configured_mean,
        "operator_contribution_configured_variance": configured_var,
        "neutral_buyback_rate": neutral_buyback_rate(pool, policy, breakage),
        "zero_contribution_buyback_rate": zero_contribution_buyback_rate(pool, policy, q, breakage),
    }


def simulate_floor_buyback(items: Sequence[InventoryItem], policy: FloorBuybackPolicy,
                           trials: int = 10_000, seed: int = 202_612) -> dict:
    """Monte Carlo cross-check of the exact expectations.

    Each trial sells `session_pulls` packs from the full pool without
    replacement. Each pull is bought back with probability take-up; each
    credit balance is redeemed in full with probability 1 - breakage.
    Standard errors use per-trial averages because pulls within a trial are
    dependent.
    """
    pool = _inventory(items)
    _integer("trials", trials, 2, 1_000_000)
    _integer("seed", seed)
    if policy.session_pulls > len(pool):
        raise ValueError("session_pulls cannot exceed inventory")
    rng = random.Random(seed)
    b, rho = policy.buyback_bps / BPS, policy.recovery_bps / BPS
    q, redeem = policy.buyback_take_up_bps / BPS, 1 - policy.credit_breakage_bps / BPS
    base = policy.price_cents - policy.payment_fee_cents - policy.acquisition_marketing_cents
    contributions, keep_values, floor_hits = [], [], []
    for _ in range(trials):
        total = keep = hits = 0.0
        for item in rng.sample(pool, policy.session_pulls):
            v = item.market_value_cents
            topup = max(0, policy.floor_cents - v)
            sells = rng.random() < q
            credits = topup + (b * v if sells else 0.0)
            redeemed = credits if rng.random() < redeem else 0.0
            total += base - item.acquisition_cost_cents - redeemed + (rho * v if sells else -policy.fulfilment_cents)
            keep += v + topup
            hits += v <= policy.floor_cents
        contributions.append(total / policy.session_pulls)
        keep_values.append(keep / policy.session_pulls)
        floor_hits.append(hits / policy.session_pulls)

    def mean_and_se(values: list[float]) -> tuple[float, float]:
        mean = math.fsum(values) / len(values)
        variance = math.fsum((x - mean) ** 2 for x in values) / (len(values) - 1)
        return mean, math.sqrt(variance / len(values))

    contribution_mean, contribution_se = mean_and_se(contributions)
    keep_mean, keep_se = mean_and_se(keep_values)
    hit_mean, hit_se = mean_and_se(floor_hits)
    return {
        "seed": seed,
        "trials": trials,
        "pulls_per_trial": policy.session_pulls,
        "operator_contribution_configured_cents": round(contribution_mean, 4),
        "operator_contribution_standard_error": round(contribution_se, 4),
        "customer_keep_value_cents": round(keep_mean, 4),
        "customer_keep_value_standard_error": round(keep_se, 4),
        "floor_hit_rate": round(hit_mean, 6),
        "floor_hit_rate_standard_error": round(hit_se, 6),
    }


def _out(value: Fraction | None):
    return None if value is None else float(value)


def analyse_floor_buyback(items: Sequence[InventoryItem], policy: FloorBuybackPolicy,
                          trials: int = 10_000, seed: int = 202_612) -> dict:
    pool = _inventory(items)
    exact = exact_floor_buyback(pool, policy)
    q = _rate(policy.buyback_take_up_bps)
    floor_items = sum(item.market_value_cents <= policy.floor_cents for item in pool)
    sensitivity = []
    for breakage_bps in policy.breakage_sensitivity_bps:
        breakage = _rate(breakage_bps)
        sensitivity.append({
            "credit_breakage_bps": breakage_bps,
            "operator_contribution_configured_cents": float(contribution(pool, policy, q, breakage)),
            "operator_contribution_buyback_all_cents": float(contribution(pool, policy, Fraction(1), breakage)),
            "neutral_buyback_rate": _out(neutral_buyback_rate(pool, policy, breakage)),
        })
    return {
        "inputs": {
            "price_cents": policy.price_cents,
            "floor_cents": policy.floor_cents,
            "buyback_bps": policy.buyback_bps,
            "buyback_take_up_bps": policy.buyback_take_up_bps,
            "credit_breakage_bps": policy.credit_breakage_bps,
            "recovery_bps": policy.recovery_bps,
            "external_resale_cost_bps": policy.external_resale_cost_bps,
            "payment_fee_cents": policy.payment_fee_cents,
            "fulfilment_cents": policy.fulfilment_cents,
            "acquisition_marketing_cents": policy.acquisition_marketing_cents,
            "session_pulls": policy.session_pulls,
        },
        "credit_cost_basis": "face value when redeemed",
        **{name: _out(value) for name, value in exact.items()},
        "exact": {name: None if value is None else _fraction(value) for name, value in exact.items()},
        "floor_hit_within_pulls": [
            {"pulls": k, "probability": float(floor_hit_within(len(pool), floor_items, k))}
            for k in range(1, policy.session_pulls + 1)
        ],
        "breakage_sensitivity": sensitivity,
        "simulation": simulate_floor_buyback(pool, policy, trials=trials, seed=seed),
    }
