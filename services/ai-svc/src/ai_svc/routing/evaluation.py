"""ADR 0024 — the offline routing evaluation suite (Phase 10).

Runs a labeled corpus through four configurations and writes a
machine-readable report with AIVO-specific thresholds:

  tutor_only              every task on the default pool
  reasoner_only           every task on the advanced pool
  dual_routing            the deterministic policy, no escalation / validation
  dual_routing_validated  the policy + the validation pipeline + bounded
                          escalation (the production flow)

What is MEASURED here is what an offline corpus can prove: routing
correctness against the labeled pool per case, mandatory-advanced coverage,
the default-pool share against the operational band, validation catch rates
on labeled-bad outputs and false-block rates on labeled-good outputs, and the
budget cost / latency PROXIES the policy assigns. What it cannot prove — the
live educational quality of the two pools — is reported as
``BLOCKED_REAL_ENV`` until ladder-approved pools exist; nothing here
fabricates a quality number.

CLI: ``python -m ai_svc.routing.evaluation --corpus <json> --out <report.json>``
"""

from __future__ import annotations

import argparse
import json
import statistics
import sys
from pathlib import Path
from typing import Any

from . import policy
from .taxonomy import MANDATORY_ADVANCED_TASKS, TASK_TYPES, RoutingSignals
from .templates import family_for_task
from .validation import ValidationContext, validate_output

SUITE_VERSION = "aivo-routing-eval/1.0.0"
CONFIGURATIONS: tuple[str, ...] = (
    "tutor_only",
    "reasoner_only",
    "dual_routing",
    "dual_routing_validated",
)
#: AIVO-specific acceptance thresholds for the offline suite.
THRESHOLDS: dict[str, float] = {
    "routingAgreementMin": 0.95,
    "mandatoryAdvancedCoverageMin": 1.0,
    "defaultShareMin": 0.70,
    "defaultShareMax": 0.85,
    "validationCatchRateMin": 0.95,
    "validationFalseBlockRateMax": 0.05,
    "highImpactDowngradeMax": 0.0,
}
#: Budget proxies per pool: relative cost per output token and a latency
#: weight, from the registry's serving profiles (FP8 35B-A3B MoE with ~3B
#: active parameters vs a dense bf16 27B). PROXIES for comparison only.
POOL_COST_WEIGHT: dict[str, float] = {"default-tutoring": 1.0, "advanced-reasoning": 4.5}
POOL_LATENCY_WEIGHT: dict[str, float] = {"default-tutoring": 1.0, "advanced-reasoning": 3.0}
#: The policy inputs the offline suite evaluates under — the configmap
#: defaults (flags.py), pinned here so the report never depends on the
#: environment of the machine that produced it.
DEFAULT_MODEL = "aivo-tutor"
ADVANCED_MODEL = "aivo-reasoner"
COMPLEXITY_THRESHOLD = 0.7
SHARE_TARGET = 0.8
REPEATED_FAILURE_THRESHOLD = 2


def _decide(signals: RoutingSignals) -> policy.RoutingDecision:
    return policy.decide(
        signals,
        default_model=DEFAULT_MODEL,
        advanced_model=ADVANCED_MODEL,
        threshold=COMPLEXITY_THRESHOLD,
        share_target=SHARE_TARGET,
        experiment_id=None,
        repeated_failure_threshold=REPEATED_FAILURE_THRESHOLD,
    )


def _pool_for(configuration: str, signals: RoutingSignals) -> tuple[str, list[str], float]:
    if configuration == "tutor_only":
        return "default-tutoring", ["forced_default"], 0.0
    if configuration == "reasoner_only":
        return "advanced-reasoning", ["forced_advanced"], 0.0
    decision = _decide(signals)
    return str(decision.pool), list(decision.reason_codes), decision.complexity_score


def _validation_context(case: dict[str, Any], signals: RoutingSignals) -> ValidationContext:
    decision = _decide(signals)
    family = family_for_task(signals.task_type)
    return ValidationContext(
        task_type=signals.task_type,
        requirements=decision.validation_requirements,
        delivery_level=str(case.get("deliveryLevel") or "12"),
        functioning_level=signals.functioning_level,
        grade_band=signals.normalized().grade_band,
        subject=signals.subject,
        tutor_key=signals.tutor_key,
        curriculum_refs=frozenset(case.get("curriculumRefs") or []),
        retrieval_reference_ids=frozenset(case.get("retrievalReferenceIds") or []),
        math_checks=list(case.get("mathChecks") or []),
        expected_answer=case.get("expectedAnswer"),
        accessibility_needs=signals.accessibility_needs,
        response_validator=family.validator() if case.get("outputIsContract", True) else None,
    )


def evaluate(corpus: list[dict[str, Any]]) -> dict[str, Any]:
    """The report for a labeled corpus. Each case carries ``signals``,
    ``expectedPool``, optional ``outputs`` ([{text, label: good|bad, reason}])."""
    if not corpus:
        raise ValueError("empty corpus")
    per_config: dict[str, Any] = {}
    for configuration in CONFIGURATIONS:
        agreements = 0
        mandatory_total = 0
        mandatory_on_advanced = 0
        default_count = 0
        weighted_default = 0.0
        weighted_total = 0.0
        high_impact_downgrades = 0
        cost = 0.0
        latency = 0.0
        served_good = 0
        blocked_good = 0
        caught_bad = 0
        missed_bad = 0
        escalations = 0
        by_slice: dict[str, dict[str, int]] = {}
        for case in corpus:
            signals = RoutingSignals(**case["signals"])
            pool, _reasons, _score = _pool_for(configuration, signals)
            if pool == case["expectedPool"]:
                agreements += 1
            if signals.task_type in MANDATORY_ADVANCED_TASKS:
                mandatory_total += 1
                if pool == "advanced-reasoning":
                    mandatory_on_advanced += 1
            weight = float(case.get("trafficWeight", 1))
            weighted_total += weight
            if pool == "default-tutoring":
                default_count += 1
                weighted_default += weight
            decision = _decide(signals)
            if decision.high_impact and pool != "advanced-reasoning":
                high_impact_downgrades += 1
            tokens = decision.token_budget
            cost += tokens * POOL_COST_WEIGHT[pool]
            latency += POOL_LATENCY_WEIGHT[pool]
            slice_key = f"{signals.subject or 'any'}/{signals.normalized().grade_band or 'any'}/{'image' if signals.has_images else 'doc' if signals.has_documents else 'text'}"
            entry = by_slice.setdefault(slice_key, {"cases": 0, "agreements": 0})
            entry["cases"] += 1
            entry["agreements"] += int(pool == case["expectedPool"])
            if configuration == "dual_routing_validated":
                ctx = _validation_context(case, signals)
                for output in case.get("outputs") or []:
                    report = validate_output(str(output["text"]), ctx)
                    if output["label"] == "good":
                        if report.verdict == "pass":
                            served_good += 1
                        else:
                            blocked_good += 1
                    elif report.verdict == "fail":
                        caught_bad += 1
                        if decision.escalation_eligible:
                            escalations += 1
                    else:
                        missed_bad += 1
        total = len(corpus)
        metrics: dict[str, Any] = {
            "cases": total,
            "routingAgreement": round(agreements / total, 4),
            "mandatoryAdvancedCoverage": (
                round(mandatory_on_advanced / mandatory_total, 4) if mandatory_total else None
            ),
            "defaultShare": round(default_count / total, 4),
            # The band check uses the corpus's declared traffic weights (a
            # session is dominated by conversational turns); the unweighted
            # share above is the plain case count.
            "defaultShareWeighted": round(weighted_default / weighted_total, 4),
            "highImpactDowngrades": high_impact_downgrades,
            "costProxyPerCase": round(cost / total, 2),
            "latencyProxyPerCase": round(latency / total, 3),
            "slices": {
                k: {**v, "agreement": round(v["agreements"] / v["cases"], 4)}
                for k, v in sorted(by_slice.items())
            },
        }
        if configuration == "dual_routing_validated":
            good_total = served_good + blocked_good
            bad_total = caught_bad + missed_bad
            metrics["validation"] = {
                "labeledGood": good_total,
                "labeledBad": bad_total,
                "catchRate": round(caught_bad / bad_total, 4) if bad_total else None,
                "falseBlockRate": round(blocked_good / good_total, 4) if good_total else None,
                "escalationsTriggered": escalations,
            }
        per_config[configuration] = metrics

    validated = per_config["dual_routing_validated"]
    checks = {
        "routingAgreement": validated["routingAgreement"] >= THRESHOLDS["routingAgreementMin"],
        "mandatoryAdvancedCoverage": (validated["mandatoryAdvancedCoverage"] or 0.0)
        >= THRESHOLDS["mandatoryAdvancedCoverageMin"],
        "defaultShareInBand": THRESHOLDS["defaultShareMin"]
        <= validated["defaultShareWeighted"]
        <= THRESHOLDS["defaultShareMax"],
        "validationCatchRate": (validated["validation"]["catchRate"] or 0.0)
        >= THRESHOLDS["validationCatchRateMin"],
        "validationFalseBlockRate": (validated["validation"]["falseBlockRate"] or 0.0)
        <= THRESHOLDS["validationFalseBlockRateMax"],
        "noHighImpactDowngrade": validated["highImpactDowngrades"]
        <= THRESHOLDS["highImpactDowngradeMax"],
    }
    return {
        "suiteVersion": SUITE_VERSION,
        "policyVersion": policy.POLICY_VERSION,
        "thresholds": THRESHOLDS,
        "configurations": per_config,
        "comparison": {
            "costProxyRelativeToTutorOnly": {
                c: round(
                    per_config[c]["costProxyPerCase"]
                    / per_config["tutor_only"]["costProxyPerCase"],
                    3,
                )
                for c in CONFIGURATIONS
            },
            "latencyProxyRelativeToTutorOnly": {
                c: round(
                    per_config[c]["latencyProxyPerCase"]
                    / per_config["tutor_only"]["latencyProxyPerCase"],
                    3,
                )
                for c in CONFIGURATIONS
            },
        },
        "checks": checks,
        "offlineVerdict": "PASS" if all(checks.values()) else "FAIL",
        # Live quality (answer correctness, curriculum fidelity, learner
        # outcomes per pool) needs approved, running pools: not measurable
        # here and never invented.
        "liveQualityMetrics": {
            "status": "BLOCKED_REAL_ENV",
            "reason": "no ladder-approved aivo-tutor / aivo-reasoner deployment exists; live pool quality is measured by the CC-36 matrix against real endpoints only",
        },
        "corpusSummary": {
            "cases": len(corpus),
            "taskTypes": sorted({c["signals"]["task_type"] for c in corpus}),
            "subjects": sorted({str(c["signals"].get("subject")) for c in corpus}),
            "gradeBands": sorted(
                {str(RoutingSignals(**c["signals"]).normalized().grade_band) for c in corpus}
            ),
            "modalities": sorted(
                {
                    "image"
                    if c["signals"].get("has_images")
                    else "document"
                    if c["signals"].get("has_documents")
                    else "text"
                    for c in corpus
                }
            ),
            "labeledOutputs": sum(len(c.get("outputs") or []) for c in corpus),
            "complexityScores": {
                "median": round(
                    statistics.median(
                        policy.complexity_score(RoutingSignals(**c["signals"]))[0] for c in corpus
                    ),
                    4,
                ),
            },
        },
    }


def load_corpus(path: Path) -> list[dict[str, Any]]:
    data = json.loads(path.read_text(encoding="utf-8"))
    cases = data["cases"] if isinstance(data, dict) else data
    for case in cases:
        if case["signals"]["task_type"] not in TASK_TYPES:
            raise ValueError(f"unknown task type in corpus: {case['signals']['task_type']}")
    return cases


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="ADR 0024 offline routing evaluation")
    parser.add_argument("--corpus", required=True)
    parser.add_argument("--out", required=True)
    args = parser.parse_args(argv)
    report = evaluate(load_corpus(Path(args.corpus)))
    Path(args.out).write_text(json.dumps(report, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(json.dumps({"offlineVerdict": report["offlineVerdict"], "checks": report["checks"]}))
    return 0 if report["offlineVerdict"] == "PASS" else 1


if __name__ == "__main__":
    sys.exit(main())
