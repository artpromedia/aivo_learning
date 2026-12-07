"""Unsigned CX8 plan and deterministic guard replay. This runner calls no model."""

from __future__ import annotations

import argparse
import copy
import json
from pathlib import Path
from typing import Any

from aivo_ml.evals.aivo_ali import all_categories, load_suite, suite_dir
from aivo_ml.evals.harness import build_item_payload

ML_ROOT = Path(__file__).resolve().parents[3]
REPO_ROOT = ML_ROOT.parent
SUPPORT_SUITE = ML_ROOT / "evals/special-needs-generation/suite-v1.0.0.json"
PARITY_FIXTURES = (
    REPO_ROOT / "packages/aivo-intelligence-contracts/fixtures/learner-support-parity.json"
)
ALI_VERSION = "aivo-ali-eval/1.2.0"
LEVELS = {"STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"}


def _read(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def load_plan() -> dict[str, Any]:
    """Materialize support from approved fixtures without carrying learner identity."""
    suite = _read(SUPPORT_SUITE)
    if (
        suite["signingStatus"] != "unsigned"
        or suite["signature"] is not None
        or suite["dataOrigin"] != "synthetic"
    ):
        raise ValueError("CX8 generation suite must remain unsigned and synthetic")
    fixture_ids = {row["id"] for row in suite["cases"]}
    if len(fixture_ids) != len(suite["cases"]):
        raise ValueError("duplicate generation case IDs")
    if {row["legacyLevel"] for row in suite["cases"]} != LEVELS:
        raise ValueError("CX8 plan is missing legacy-level coverage")
    parity = _read(PARITY_FIXTURES)
    profiles = {row["name"]: row["expected"] for row in parity["cases"]}
    plan: list[dict[str, Any]] = []
    for row in suite["cases"]:
        expected = profiles[row["profileCase"]]
        wire = expected["supportContext"].copy()
        overrides = row.get("supportOverrides", {})
        if set(overrides) - set(wire):
            raise ValueError(f"{row['id']}: unknown support wire field")
        wire.update(overrides)
        request = {
            "functioning_level": row["legacyLevel"],
            "support_context": wire,
            "lesson_objective": row["objective"],
        }
        case = {
            "caseId": row["id"],
            "category": row["category"],
            "request": request,
            "academicTarget": copy.deepcopy(expected["academicTarget"]),
            "entitlements": copy.deepcopy(expected["subjectsAndTutors"]),
        }
        if "guardReplay" in row:
            case["guardReplay"] = row["guardReplay"]
        else:
            request["generation_instruction"] = row["request"]
            case["rubric"] = row["rubric"]
        plan.append(case)
    return {
        "suiteVersion": suite["suiteVersion"],
        "signingStatus": suite["signingStatus"],
        "signature": suite["signature"],
        "dataOrigin": suite["dataOrigin"],
        "modelExecuted": False,
        "qualificationGranted": False,
        "cases": plan,
    }


def verify_ali_seed_bank() -> dict[str, Any]:
    """Validate expanded seeds against the preserved ALI gates and modalities."""
    current = load_suite(ALI_VERSION)
    prior = load_suite()
    policy = ("categoryGroups", "successCriteria", "hardGates", "stageRules", "inputModalities")
    if any(current[key] != prior[key] for key in policy):
        raise ValueError("ALI gate, category or modality policy changed")
    if current["signature"] is not None or current["signingStatus"] != "unsigned":
        raise ValueError("CX8 ALI suite must remain unsigned")
    bank_path = suite_dir() / current["itemBanks"]["committedSeedItems"]
    bank = _read(bank_path)
    if bank["signingStatus"] != "unsigned" or bank["suiteVersion"] != ALI_VERSION:
        raise ValueError("CX8 seed bank version or signing state mismatch")
    items = bank["items"]
    prior_items = _read(suite_dir() / "items/synthetic-seed-items.json")["items"]
    if items[: len(prior_items)] != prior_items:
        raise ValueError("ALI prior seeds changed")
    ids = [item["itemId"] for item in items]
    if len(set(ids)) != len(ids):
        raise ValueError("duplicate ALI item IDs")
    required_modality = current["inputModalities"]["requiredInputModality"]
    for item in items:
        required = required_modality.get(item["category"])
        if required is not None and item["inputModality"] != required:
            raise ValueError(f"{item['itemId']}: input modality does not match category")
        build_item_payload(item, "synthetic-shape-check", base=bank_path.parent)
    operational = bank["operationalProbes"]
    if {row["category"] for row in operational} != set(current["categoryGroups"]["operational"]):
        raise ValueError("ALI operational measurement coverage does not match the manifest")
    if any(row["status"] != "not_run" for row in operational):
        raise ValueError("ALI operational measurements need real evidence")
    covered = {row["category"] for row in items + operational}
    if covered != set(all_categories(current)):
        raise ValueError("ALI named categories and proposed probes do not match")
    return {
        "suiteVersion": ALI_VERSION,
        "signingStatus": "unsigned",
        "syntheticItemCount": len(items),
        "operationalProbesNotRun": len(operational),
        "coveredCategoryCount": len(covered),
        "modelExecuted": False,
        "qualificationGranted": False,
    }


def replay_generation_guards() -> dict[str, Any]:
    """Exercise the CX3 output-only guard on synthetic candidate responses."""
    plan = load_plan()
    fixtures = [case for case in plan["cases"] if "guardReplay" in case]
    try:
        from ai_svc.services.quality_gate import check_generation_support
    except ImportError:
        return {
            "status": "blocked",
            "reason": "CX3 generation guard is unavailable in this Python environment",
            "checked": 0,
            "pending": len(fixtures),
            "modelExecuted": False,
            "qualificationGranted": False,
        }

    outcomes = []
    for case in fixtures:
        fixture = case["guardReplay"]
        request = case["request"]
        results = check_generation_support(
            fixture["candidate"],
            request["support_context"],
            lesson_objective=request["lesson_objective"],
        )
        observed = next((item for item in results if item["gate"] == fixture["gate"]), None)
        reasons = observed["details"]["reason_codes"] if observed is not None else []
        matches = (
            observed is not None
            and observed["passed"] is fixture["passed"]
            and ("reason" not in fixture or fixture["reason"] in reasons)
        )
        outcomes.append({"caseId": case["caseId"], "matched": matches, "observedReasons": reasons})
    matched = sum(row["matched"] for row in outcomes)
    return {
        "status": "passed" if matched == len(fixtures) else "failed",
        "matched": matched,
        "checked": len(fixtures),
        "results": outcomes,
        "modelExecuted": False,
        "qualificationGranted": False,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("plan", "check-ali", "guard-replay"))
    command = parser.parse_args().command
    jobs = {
        "plan": load_plan,
        "check-ali": verify_ali_seed_bank,
        "guard-replay": replay_generation_guards,
    }
    result = jobs[command]()
    print(json.dumps(result, indent=2, sort_keys=True))
    status = result.get("status")
    return {"blocked": 2, "failed": 1}.get(status, 0) if isinstance(status, str) else 0


if __name__ == "__main__":
    raise SystemExit(main())
