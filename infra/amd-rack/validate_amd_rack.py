#!/usr/bin/env python3
"""Read-only validator & capacity summary CLI for the 0-to-8 unit AMD AI GPU rack."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

RACK_DIR = Path(__file__).resolve().parent
if str(RACK_DIR) not in sys.path:
    sys.path.insert(0, str(RACK_DIR))

from rack_inventory import (  # noqa: E402
    compute_fleet_rps,
    summarize_capacity,
    validate_rack_inventory,
    validate_rack_plan,
)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--plan", default=str(RACK_DIR / "rack-provision-plan.v1.json"))
    ap.add_argument("--inventory", default=str(RACK_DIR / "inventory.v1.json"))
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--margins", default="0.15,0.25,0.35")
    args = ap.parse_args(argv)

    plan = json.loads(Path(args.plan).read_text(encoding="utf-8"))
    inv = json.loads(Path(args.inventory).read_text(encoding="utf-8"))

    plan_issues = validate_rack_plan(plan)
    inv_issues = validate_rack_inventory(inv)
    issues = [*plan_issues, *inv_issues]
    if issues:
        print(json.dumps({"valid": False, "issues": issues}, indent=2))
        return 2

    margins = [float(x.strip()) for x in args.margins.split(",") if x.strip()]
    summaries = {
        f"headroom_{round(m * 100)}pct": summarize_capacity(inv, headroom_fraction=m)
        for m in margins
    }
    fleet_1m_forecast = {
        "classification": "forecast_unmeasured",
        "assumptions": {
            "registeredLearners": 1_000_000,
            "simultaneousActiveFraction": 0.05,
            "turnsPerActiveLearnerPerMin": 1.0,
            "routedShare": 0.70,
            "escalationRate": 0.15,
        },
        "result": compute_fleet_rps(
            registered_learners=1_000_000,
            simultaneous_active_fraction=0.05,
            turns_per_active_learner_per_min=1.0,
            routed_share=0.70,
            escalation_rate=0.15,
        ),
    }
    out = {
        "valid": True,
        "issues": [],
        "currentStageCapacity": summaries,
        "oneMillionRegisteredLearnerForecast": fleet_1m_forecast,
    }
    print(json.dumps(out, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
