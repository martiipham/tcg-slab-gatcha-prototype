"""Regenerate deterministic portfolio examples: python3 -m economics."""

import argparse
import json
from pathlib import Path

from .floors import FloorBuybackPolicy, analyse_floor_buyback
from .fmv import build_fmv_results
from .model import InventoryItem, Scenario, analyse_inventory, analyse_scenario


def build_results(source: dict, trials: int, seed: int) -> dict:
    if not isinstance(source, dict):
        raise ValueError("input must be a JSON object")
    if type(source.get("schema_version")) is not int or source.get("schema_version") != 1 or source.get("currency") != "AUD" or source.get("data_status") != "synthetic":
        raise ValueError("expected schema 1, AUD and explicitly synthetic data")
    if not isinstance(source.get("inventory"), list) or not isinstance(source.get("scenarios"), list):
        raise ValueError("inventory and scenarios must be JSON arrays")
    inventory = [InventoryItem(**item) for item in source["inventory"]]
    scenarios = [Scenario(**item) for item in source["scenarios"]]
    if not scenarios or len({scenario.id for scenario in scenarios}) != len(scenarios):
        raise ValueError("provide at least one scenario with unique ids")
    floor_buyback = None
    if "floor_buyback" in source:
        if not isinstance(source["floor_buyback"], dict):
            raise ValueError("floor_buyback must be a JSON object")
        policy = FloorBuybackPolicy(**source["floor_buyback"])
        floor_buyback = analyse_floor_buyback(inventory, policy, trials=trials, seed=seed)
    results = {
        "schema_version": 1,
        "currency": "AUD",
        "data_status": "synthetic",
        "method": "Exact finite-inventory expectations; seeded sampling without replacement",
        "inventory_summary": analyse_inventory(inventory, scenarios[0].price_cents),
        "inventory_reference_price_cents": scenarios[0].price_cents,
        "scenarios": [analyse_scenario(inventory, scenario, trials, seed) for scenario in scenarios],
        "limitations": [
            "All items, values, costs and demand assumptions are invented for this portfolio.",
            "Uniform demand and draw order are assumptions, not observed customer behaviour.",
            "Profit is a simplified batch contribution less fixed overhead; tax, refunds and salaries are not modelled.",
            "Cash movement includes purchase of the full starting inventory; unsold inventory is retained at cost.",
            "Sampling uses a deterministic simulation RNG, not a cryptographic transaction system.",
        ],
    }
    if floor_buyback is not None:
        results["floor_buyback"] = floor_buyback
        results["limitations"].append(
            "Floor and buyback policy inputs, take-up, breakage and recovery rates are invented; "
            "credits are costed at face value when redeemed."
        )
    return results


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=Path("examples/scenarios.json"))
    parser.add_argument("--output", type=Path, default=Path("examples/economics-results.json"))
    parser.add_argument("--trials", type=int, default=10_000)
    parser.add_argument("--seed", type=int, default=202_612)
    parser.add_argument("--fmv-input", type=Path, default=Path("examples/comparable-sales.json"))
    parser.add_argument("--fmv-output", type=Path, default=Path("examples/fmv-results.json"),
                        help="FMV uses the seed and resample count declared in its input file")
    parser.add_argument("--skip-fmv", action="store_true", help="do not read or write the FMV files")
    args = parser.parse_args()
    try:
        source = json.loads(args.input.read_text(encoding="utf-8"))
        results = build_results(source, args.trials, args.seed)
        fmv = None if args.skip_fmv else build_fmv_results(json.loads(args.fmv_input.read_text(encoding="utf-8")))
        # Validate everything before writing anything.
        outputs = [(args.output, results)] + ([] if fmv is None else [(args.fmv_output, fmv)])
        for path, data in outputs:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(data, indent=2, sort_keys=True, allow_nan=False) + "\n", encoding="utf-8")
    except (OSError, ValueError, KeyError, TypeError) as error:
        parser.error(f"Cannot build scenarios: {error}")
    print(f"Wrote {len(results['scenarios'])} synthetic scenarios to {args.output}")
    if "floor_buyback" in results:
        print(f"Included the floor and buyback analysis in {args.output}")
    if fmv is not None:
        print(f"Wrote FMV estimates for {len(fmv['items'])} synthetic items to {args.fmv_output}")


if __name__ == "__main__":
    main()
