"""A fair-market-value (FMV) sketch from synthetic comparable sales.

Steps for each item, all declared in the input's "method" block:
1. Drop sales after the as-of date, older than max_age_days, or with an
   unknown grade or venue.
2. Normalise each price to the target grade and a common venue convention:
   price * venue_factor / grade_factor.
3. Reject outliers on the log scale with the median absolute deviation (MAD):
   robust z = 0.6745 * (log p - median) / MAD; reject |z| > mad_threshold.
4. FMV = time-decayed weighted mean of retained prices,
   weight = 0.5 ** (age_days / half_life_days).
5. A percentile bootstrap band reruns steps 3-4 on resampled eligible sales.

This is a portfolio sketch. It is not an appraisal method and uses no real
market data. See docs/fmv.md for its limits.
"""

from dataclasses import dataclass
from datetime import date
import math
import random
from typing import Sequence

BPS = 10_000


def _text(name: str, value) -> str:
    if not isinstance(value, str) or not value.strip() or len(value) > 80:
        raise ValueError(f"{name} must be non-empty text of at most 80 characters")
    return value


def _int(name: str, value, minimum: int = 0, maximum: int | None = None) -> int:
    if type(value) is not int or value < minimum or (maximum is not None and value > maximum):
        raise ValueError(f"{name} must be an integer of at least {minimum}" + ("" if maximum is None else f" and at most {maximum}"))
    return value


def _factors(name: str, value) -> dict[str, int]:
    if not isinstance(value, dict) or not value:
        raise ValueError(f"{name} must be a non-empty object")
    return {_text(f"{name} key", key): _int(f"{name} value", factor, 1, 100 * BPS) for key, factor in value.items()}


def _date(name: str, value) -> date:
    try:
        return date.fromisoformat(_text(name, value))
    except ValueError as error:
        raise ValueError(f"{name} must be an ISO date (YYYY-MM-DD)") from error


@dataclass(frozen=True)
class Sale:
    id: str
    card_id: str
    sold_on: date
    price_cents: int
    grade: str
    venue: str


@dataclass(frozen=True)
class Method:
    as_of: date
    target_grade: str
    grade_factor_bps: dict
    venue_factor_bps: dict
    half_life_days: int
    max_age_days: int
    mad_threshold: float
    min_sales: int
    thin_market_effective_sales: int
    bootstrap_resamples: int
    bootstrap_seed: int
    band_percentiles: tuple[int, int]

    @classmethod
    def from_json(cls, raw: dict) -> "Method":
        if not isinstance(raw, dict):
            raise ValueError("method must be an object")
        grades = _factors("grade_factor_bps", raw.get("grade_factor_bps"))
        target = _text("target_grade", raw.get("target_grade"))
        if target not in grades:
            raise ValueError("target_grade must have a grade factor")
        threshold = raw.get("mad_threshold")
        if type(threshold) not in (int, float) or not math.isfinite(threshold) or threshold <= 0:
            raise ValueError("mad_threshold must be a positive number")
        band = raw.get("band_percentiles")
        if (not isinstance(band, list) or len(band) != 2 or
                not all(type(p) is int for p in band) or not 0 < band[0] < band[1] < 100):
            raise ValueError("band_percentiles must be two integers with 0 < low < high < 100")
        return cls(
            as_of=_date("as_of", raw.get("as_of")),
            target_grade=target,
            grade_factor_bps=grades,
            venue_factor_bps=_factors("venue_factor_bps", raw.get("venue_factor_bps")),
            half_life_days=_int("half_life_days", raw.get("half_life_days"), 1),
            max_age_days=_int("max_age_days", raw.get("max_age_days"), 0),
            mad_threshold=float(threshold),
            min_sales=_int("min_sales", raw.get("min_sales"), 1),
            thin_market_effective_sales=_int("thin_market_effective_sales", raw.get("thin_market_effective_sales"), 1),
            bootstrap_resamples=_int("bootstrap_resamples", raw.get("bootstrap_resamples"), 1, 100_000),
            bootstrap_seed=_int("bootstrap_seed", raw.get("bootstrap_seed"), 0),
            band_percentiles=(band[0], band[1]),
        )


def parse_sale(raw: dict) -> Sale:
    if not isinstance(raw, dict):
        raise ValueError("each sale must be an object")
    return Sale(
        id=_text("sale id", raw.get("id")),
        card_id=_text("sale card_id", raw.get("card_id")),
        sold_on=_date("sold_on", raw.get("sold_on")),
        price_cents=_int("price_cents", raw.get("price_cents"), 1),
        grade=_text("grade", raw.get("grade")),
        venue=_text("venue", raw.get("venue")),
    )


def _median(values: Sequence[float]) -> float:
    ordered = sorted(values)
    mid = len(ordered) // 2
    return ordered[mid] if len(ordered) % 2 else (ordered[mid - 1] + ordered[mid]) / 2


def eligible_sales(sales: Sequence[Sale], method: Method) -> tuple[list[tuple[Sale, float, float]], dict[str, int]]:
    """Return (sale, normalised price, weight) for usable sales, and exclusion counts."""
    excluded = {"after_as_of": 0, "stale": 0, "unknown_grade_or_venue": 0}
    kept = []
    for sale in sales:
        age = (method.as_of - sale.sold_on).days
        if age < 0:
            excluded["after_as_of"] += 1
        elif age > method.max_age_days:
            excluded["stale"] += 1
        elif sale.grade not in method.grade_factor_bps or sale.venue not in method.venue_factor_bps:
            excluded["unknown_grade_or_venue"] += 1
        else:
            normalised = sale.price_cents * method.venue_factor_bps[sale.venue] / method.grade_factor_bps[sale.grade]
            kept.append((sale, normalised, 0.5 ** (age / method.half_life_days)))
    return kept, excluded


def reject_outliers(rows: Sequence[tuple[Sale, float, float]], threshold: float):
    """Split rows by MAD on log prices. With MAD = 0 nothing is rejected."""
    logs = [math.log(price) for _, price, _ in rows]
    if not logs:
        return [], []
    centre = _median(logs)
    mad = _median([abs(x - centre) for x in logs])
    if mad == 0:
        return list(rows), []
    retained, rejected = [], []
    for row, x in zip(rows, logs):
        (rejected if abs(0.6745 * (x - centre) / mad) > threshold else retained).append(row)
    return retained, rejected


def weighted_mean(rows: Sequence[tuple[Sale, float, float]]) -> float:
    total = math.fsum(weight for _, _, weight in rows)
    return math.fsum(price * weight for _, price, weight in rows) / total


def effective_sample_size(rows: Sequence[tuple[Sale, float, float]]) -> float:
    weights = [weight for _, _, weight in rows]
    return math.fsum(weights) ** 2 / math.fsum(w * w for w in weights) if weights else 0.0


def _nearest_rank(values: list[float], percentile: int) -> float:
    ordered = sorted(values)
    return ordered[max(0, math.ceil(percentile * len(ordered) / 100) - 1)]


def estimate_item(sales: Sequence[Sale], method: Method) -> dict:
    rows, excluded = eligible_sales(sales, method)
    retained, rejected = reject_outliers(rows, method.mad_threshold)
    result = {
        "sales_supplied": len(sales),
        "excluded": excluded,
        "rejected_outlier_ids": sorted(sale.id for sale, _, _ in rejected),
        "sales_used": len(retained),
        "effective_sales": round(effective_sample_size(retained), 2),
        "newest_sale_age_days": min(((method.as_of - s.sold_on).days for s, _, _ in retained), default=None),
    }
    if len(retained) < method.min_sales:
        return {**result, "status": "insufficient", "fmv_cents": None, "band_low_cents": None,
                "band_high_cents": None, "band_width_percent": None, "bootstrap_resamples_used": 0}
    fmv = weighted_mean(retained)
    rng = random.Random(f"{method.bootstrap_seed}:{rows[0][0].card_id}")
    estimates = []
    for _ in range(method.bootstrap_resamples):
        sample = [rows[rng.randrange(len(rows))] for _ in rows]
        kept, _ = reject_outliers(sample, method.mad_threshold)
        if len(kept) >= method.min_sales:
            estimates.append(weighted_mean(kept))
    low, high = (_nearest_rank(estimates, p) for p in method.band_percentiles) if estimates else (None, None)
    return {
        **result,
        "status": "thin" if effective_sample_size(retained) < method.thin_market_effective_sales else "ok",
        "fmv_cents": round(fmv),
        "band_low_cents": None if low is None else round(low),
        "band_high_cents": None if high is None else round(high),
        "band_width_percent": None if low is None else round((high - low) / fmv * 100, 2),
        "bootstrap_resamples_used": len(estimates),
    }


def compare_listing(listing: dict, estimate: dict, method: Method) -> dict:
    """Percentage over (+) or under (-) the grade-adjusted FMV."""
    if not isinstance(listing, dict):
        raise ValueError("each listing must be an object")
    grade = _text("listing grade", listing.get("grade"))
    if grade not in method.grade_factor_bps:
        raise ValueError("listing grade must have a grade factor")
    ask = _int("ask_cents", listing.get("ask_cents"), 1)
    base = {"id": _text("listing id", listing.get("id")), "card_id": listing["card_id"], "grade": grade,
            "ask_cents": ask, "estimate_status": estimate["status"]}
    if estimate["fmv_cents"] is None:
        return {**base, "fmv_cents": None, "percent_vs_fmv": None, "position": "no estimate"}
    scale = method.grade_factor_bps[grade] / method.grade_factor_bps[method.target_grade]
    fmv = estimate["fmv_cents"] * scale
    low, high = estimate["band_low_cents"] * scale, estimate["band_high_cents"] * scale
    position = "below band" if ask < low else "above band" if ask > high else "within band"
    return {**base, "fmv_cents": round(fmv), "band_low_cents": round(low), "band_high_cents": round(high),
            "percent_vs_fmv": round((ask - fmv) / fmv * 100, 2), "position": position}


def build_fmv_results(source: dict) -> dict:
    if not isinstance(source, dict):
        raise ValueError("FMV input must be a JSON object")
    if source.get("schema_version") != 1 or type(source.get("schema_version")) is not int or \
            source.get("currency") != "AUD" or source.get("data_status") != "synthetic":
        raise ValueError("FMV input needs schema 1, AUD and explicitly synthetic data")
    for key in ("items", "sales", "listings"):
        if not isinstance(source.get(key), list):
            raise ValueError(f"{key} must be a JSON array")
    method = Method.from_json(source.get("method"))
    items = [(_text("item id", item.get("id")), _text("item name", item.get("name")))
             for item in source["items"] if isinstance(item, dict)]
    if len(items) != len(source["items"]) or not items or len({i for i, _ in items}) != len(items):
        raise ValueError("items must be objects with unique ids")
    sales = [parse_sale(raw) for raw in source["sales"]]
    if len({sale.id for sale in sales}) != len(sales):
        raise ValueError("sale ids must be unique")
    known = {item_id for item_id, _ in items}
    if any(sale.card_id not in known for sale in sales):
        raise ValueError("every sale must refer to a listed item")
    estimates = {item_id: {"id": item_id, "name": name,
                           **estimate_item([s for s in sales if s.card_id == item_id], method)}
                 for item_id, name in items}
    listings = []
    for raw in source["listings"]:
        if not isinstance(raw, dict) or raw.get("card_id") not in estimates:
            raise ValueError("every listing must refer to a listed item")
        listings.append(compare_listing(raw, estimates[raw["card_id"]], method))
    if len({row["id"] for row in listings}) != len(listings):
        raise ValueError("listing ids must be unique")
    return {
        "schema_version": 1,
        "currency": "AUD",
        "data_status": "synthetic",
        "method": "Time-decayed weighted mean after grade/venue normalisation and log-MAD outlier rejection; percentile bootstrap band",
        "as_of": method.as_of.isoformat(),
        "target_grade": method.target_grade,
        "band_percentiles": list(method.band_percentiles),
        "bootstrap_resamples": method.bootstrap_resamples,
        "bootstrap_seed": method.bootstrap_seed,
        "items": list(estimates.values()),
        "listings": listings,
        "limitations": [
            "All sales, venues, grade factors and listings are invented for this portfolio.",
            "Grade and venue factors are declared assumptions, not estimated from data.",
            "MAD rejection removes isolated errors; it cannot detect coordinated wash trades or a consistently mispriced venue.",
            "The bootstrap band reflects resampling of these comparables only; it ignores stale or missing sales and model error.",
            "An estimate marked thin or insufficient should not drive automatic pricing.",
        ],
    }
