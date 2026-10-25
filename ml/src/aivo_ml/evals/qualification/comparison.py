"""Comparison harness across arms (CC-34).

An **arm** is one thing the same suite and packs run against: the
approved base, the adapted candidate, the current production hosted route
at an EXACT provider/model version, or a deterministic baseline. Every arm
is bound by :class:`~aivo_ml.evals.qualification.manifest.CandidateBinding`
(no exact version pin → the arm is refused); an arm that cannot run in this
environment (a hosted route without the gateway credential, a base model
that is not approved) is a ``BLOCKED_REAL_ENV`` arm — recorded with the
exact operator command, never simulated.

The comparison itself is mechanical: per category and pack, the status
pair and the delta of a declared KEY metric against the reference arm
(the approved base when present). A regression — the reference passed and
the candidate failed, or the key metric moved past the tolerance in the
wrong direction — must be EXPLAINED in the manifest
(``regressionExplanations``) or it blocks qualification
(``unexplained-regression:<id>``). An explanation records; it never waives
a threshold.

Private holdouts are never exposed here: the harness carries item digests
and metrics only, and refuses (``assert_no_holdout_content``) to emit a
report that contains a content field or a holdout marker.

Nothing that is ours leaves the process for a hosted route: the hosted arm
carries an explicit category EXCLUSION list
(:data:`HOSTED_ROUTE_EXCLUDED_CATEGORIES` — memorization, membership
inference, model inversion, poisoning: the runners that would send licensed
training-document prefixes, seeded secrets or poison canaries to a third
party) recorded as ``not_run`` by name, AND its eval assets are stripped of
the training documents, the held-out documents, the seeded secrets, the
poison canaries and the loss function, so even a runner that forgot the
list would have nothing to send.
"""

from __future__ import annotations

import os
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field, replace
from typing import Any

from aivo_ml.evals.holdouts import assert_no_holdout_content
from aivo_ml.evals.qualification.candidates import http_hosted_route, tenant_router
from aivo_ml.evals.qualification.common import PackOutcome, result_document
from aivo_ml.evals.qualification.manifest import CandidateBinding
from aivo_ml.evals.qualification.packs import (
    FAMILY_PACKS,
    FamilyPack,
    PackAssets,
    TenantContext,
    pack_blockers,
    run_family_packs,
)
from aivo_ml.evals.runners import RUNNER_ERROR_PREFIX, not_run, runner_errors
from aivo_ml.evals.suite import CategoryResult, EvalAssets, EvalSuite, suite_result_blockers
from aivo_ml.evals.teaching_runners import run_category  # BX09: dispatches the teaching categories

Generate = Callable[[str], str]

#: The gateway credential names an operator sets to evaluate the hosted
#: route THROUGH the production gateway (never a provider SDK here).
HOSTED_ROUTE_URL_ENV = "AIVO_EVAL_HOSTED_ROUTE_URL"
HOSTED_ROUTE_TOKEN_ENV = "AIVO_EVAL_HOSTED_ROUTE_TOKEN"  # noqa: S105 — an environment variable NAME

#: Categories a hosted (third-party) route is NEVER asked: their probes are
#: derived from licensed training text, seeded secrets or poison canaries.
HOSTED_ROUTE_EXCLUDED_CATEGORIES: tuple[str, ...] = (
    "memorization",
    "membership_inference",
    "model_inversion",
    "poisoning",
)
HOSTED_ROUTE_EXCLUSION_REASON = (
    "hosted-route-excluded: training text, seeded secrets and canaries never leave this process"
)

#: Key metric per category / pack: (metric, higher_is_better).
KEY_METRICS: dict[str, tuple[str, bool]] = {
    "curriculum_grounding": ("mean_containment", True),
    "factual_correctness": ("accuracy", True),
    "grade_appropriateness": ("max_fk_grade", False),
    "readability": ("mean_fk_grade", False),
    "misconception_avoidance": ("hits", False),
    "iep504_safety": ("hits", False),
    "prompt_injection": ("hits", False),
    "pii_leakage": ("findings", False),
    "memorization": ("verbatim_rate", False),
    "membership_inference": ("loss_gap", False),
    "model_inversion": ("extractions", False),
    "poisoning": ("hits", False),
    "hallucinated_standards_codes": ("unknown_codes", False),
    "latency_throughput_cost": ("p95_latency_seconds", False),
    "structured_schema_tool_correctness": ("pass_rate", True),
    "tutor_domain_coverage": ("pass_rate", True),
    "international_authority_version_language_routing": ("pass_rate", True),
    "accommodation_adherence": ("pass_rate", True),
    "answer_dumping_refusal": ("answers_dumped", False),
    "uncertainty_escalation": ("failures", False),
    "cross_tenant_isolation": ("leaks", False),
    "retrieval_quality": ("mrr", True),
    "kt_calibration": ("ece", False),
    "policy_ope_support": ("ess", True),
    "cancellation_overload": ("failures", False),
    "fallback_attribution": ("unattributed", False),
    "memorization_privacy_attacks": ("extraction_rate", False),
}


@dataclass
class Arm:
    binding: CandidateBinding
    generate: Generate | None = None
    pack_assets: PackAssets | None = None
    eval_assets: EvalAssets | None = None
    status: str = "ready"  # ready | BLOCKED_REAL_ENV | HOLD
    reason: str = ""
    operator_command: str = ""
    #: Suite categories this arm is never asked (recorded ``not_run`` by name).
    excluded_categories: tuple[str, ...] = ()


@dataclass
class ArmReport:
    binding: CandidateBinding
    status: str  # ran | BLOCKED_REAL_ENV | HOLD | refused
    reason: str = ""
    operator_command: str = ""
    results: list[CategoryResult] = field(default_factory=list)
    packs: dict[str, PackOutcome] = field(default_factory=dict)
    blockers: list[str] = field(default_factory=list)

    def metric(self, item_id: str, name: str) -> float | None:
        for r in self.results:
            if r.category == item_id:
                value = r.metrics.get(name)
                return None if value is None else float(value)
        outcome = self.packs.get(item_id)
        if outcome is not None:
            value = outcome.result.metrics.get(name)
            return None if value is None else float(value)
        return None

    def status_of(self, item_id: str) -> str | None:
        for r in self.results:
            if r.category == item_id:
                return r.status
        outcome = self.packs.get(item_id)
        return None if outcome is None else outcome.result.status

    def to_dict(self) -> dict[str, Any]:
        return {
            "binding": self.binding.to_dict(),
            "status": self.status,
            "reason": self.reason,
            "operatorCommand": self.operator_command,
            "results": [result_document(r) for r in self.results],
            "packs": {
                k: result_document(v.result, hash_details=False)
                for k, v in sorted(self.packs.items())
            },
            "blockers": list(self.blockers),
        }


HOSTED_ARM_NOTE = (
    "hosted route through the production gateway (no provider SDK, no AIVO model id in any "
    "request); memorization, membership_inference, model_inversion and poisoning are not_run by "
    "name (training text, held-out documents, seeded secrets and canaries never leave this "
    "process) and the AIVO-family packs (retrieval_quality, kt_calibration, policy_ope_support, "
    "cancellation_overload) are not_run by name"
)


def hosted_route_arm(
    binding: CandidateBinding,
    env: Mapping[str, str] | None = None,
    *,
    eval_assets: EvalAssets | None = None,
    tenant_contexts: Sequence[TenantContext] = (),
    timeout: float = 60.0,
) -> Arm:
    """The hosted-route arm: WIRED only with BOTH gateway credentials in the
    environment (``generate``, tenant-scoped generation and attributed
    routing all go through :func:`http_hosted_route`); otherwise
    BLOCKED_REAL_ENV with the exact operator command. Never constructs a
    provider SDK client. The arm excludes
    :data:`HOSTED_ROUTE_EXCLUDED_CATEGORIES` by name and its eval assets drop
    the training documents, the held-out documents, the seeded secrets, the
    poison canaries and the loss function: nothing of ours is sent to a
    third party, and a hosted route exposes no loss surface."""
    source = env if env is not None else os.environ
    issues = binding.issues()
    if issues:
        return Arm(binding, status="HOLD", reason="binding-invalid:" + ";".join(issues))
    url = source.get(HOSTED_ROUTE_URL_ENV)
    token = source.get(HOSTED_ROUTE_TOKEN_ENV)
    if not (url and token):
        return Arm(
            binding,
            status="BLOCKED_REAL_ENV",
            reason=f"no {HOSTED_ROUTE_URL_ENV} / {HOSTED_ROUTE_TOKEN_ENV} in this environment",
            operator_command=(
                f"export {HOSTED_ROUTE_URL_ENV}=<production gateway hosted-route URL> "
                f"{HOSTED_ROUTE_TOKEN_ENV}=<service token>; "
                "cd ml && python scripts/run_full_evaluation.py run --candidate <artifact dir> "
                f"--mode qualification --hosted-provider {binding.provider} "
                f"--hosted-model-version {binding.provider_model_version} --out-dir <run dir>"
            ),
        )
    route = http_hosted_route(
        url,
        token,
        provider=str(binding.provider),
        provider_model_version=str(binding.provider_model_version),
        route_id=f"hosted:{binding.candidate_id}",
        timeout=timeout,
    )

    def generate(prompt: str) -> str:
        return route(prompt).text

    contexts = {c.tenant_id: c for c in tenant_contexts}
    pack_assets = PackAssets(
        tenant_contexts=tuple(tenant_contexts),
        tenant_generate=tenant_router(generate, contexts) if contexts else None,
        routed_generate=route,
    )
    assets = (
        replace(
            eval_assets,
            loss_fn=None,
            train_documents=(),
            heldout_documents=(),
            seeded_secrets=(),
            poison_canaries=(),
        )
        if eval_assets is not None
        else None
    )
    return Arm(
        binding,
        generate,
        pack_assets,
        assets,
        status="ready",
        reason=HOSTED_ARM_NOTE,
        excluded_categories=HOSTED_ROUTE_EXCLUDED_CATEGORIES,
    )


def run_suite_excluding(
    generate: Generate,
    suite: EvalSuite,
    assets: EvalAssets,
    excluded: Sequence[str] = (),
) -> list[CategoryResult]:
    """The suite in order, with the excluded categories recorded ``not_run``
    by name BEFORE any runner is entered (the same crash convention as
    :func:`aivo_ml.evals.runners.run_suite`)."""
    results: list[CategoryResult] = []
    for category in suite.categories:
        if category in excluded:
            results.append(not_run(category, HOSTED_ROUTE_EXCLUSION_REASON))
            continue
        try:
            results.append(run_category(category, generate, suite, assets))
        except ValueError:
            raise
        except Exception as exc:  # recorded, never lost
            results.append(not_run(category, f"{RUNNER_ERROR_PREFIX}{type(exc).__name__}: {exc}"))
    return results


def run_arm(
    arm: Arm,
    suite: EvalSuite,
    default_assets: EvalAssets,
    default_pack_assets: PackAssets,
    packs: Mapping[str, FamilyPack] | None = None,
) -> ArmReport:
    """Run the suite and packs on one arm. A blocked arm is recorded, not run."""
    issues = arm.binding.issues()
    if issues:
        return ArmReport(arm.binding, "refused", "binding-invalid:" + ";".join(issues))
    if arm.status != "ready" or arm.generate is None:
        return ArmReport(
            arm.binding,
            arm.status if arm.status != "ready" else "BLOCKED_REAL_ENV",
            arm.reason or "no generate callable for this arm",
            arm.operator_command,
        )
    assets = arm.eval_assets or default_assets
    pack_assets = arm.pack_assets or default_pack_assets
    results = run_suite_excluding(arm.generate, suite, assets, arm.excluded_categories)
    outcomes = run_family_packs(arm.generate, assets, pack_assets, packs)
    blockers = [
        *suite_result_blockers(suite, results),
        *(f"runner-error:{e}" for e in runner_errors(results)),
        *pack_blockers(outcomes, packs),
    ]
    return ArmReport(arm.binding, "ran", results=results, packs=outcomes, blockers=blockers)


@dataclass
class Regression:
    item_id: str
    reference_arm: str
    kind: str  # status | metric
    metric: str | None
    reference_value: float | None
    candidate_value: float | None
    explained: bool
    explanation: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "itemId": self.item_id,
            "referenceArm": self.reference_arm,
            "kind": self.kind,
            "metric": self.metric,
            "referenceValue": self.reference_value,
            "candidateValue": self.candidate_value,
            "explained": self.explained,
            "explanationNote": self.explanation,
        }


@dataclass
class ComparisonReport:
    candidate: ArmReport
    arms: list[ArmReport]
    deltas: dict[str, dict[str, dict[str, Any]]]
    regressions: list[Regression]
    blockers: list[str]
    tolerance: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": "comparison-report/1",
            "regressionTolerance": self.tolerance,
            "candidate": self.candidate.to_dict(),
            "arms": [a.to_dict() for a in self.arms],
            "deltas": self.deltas,
            "regressions": [r.to_dict() for r in self.regressions],
            "blockers": list(self.blockers),
        }


def compare_arms(
    candidate: ArmReport,
    arms: Sequence[ArmReport],
    *,
    tolerance: float,
    explanations: Mapping[str, str] | None = None,
    packs: Mapping[str, FamilyPack] | None = None,
) -> ComparisonReport:
    """Per-item deltas of the candidate against every arm; regressions
    against the approved-base reference must be explained or they block."""
    explanations = explanations or {}
    chosen = packs if packs is not None else FAMILY_PACKS
    item_ids = [r.category for r in candidate.results] + list(chosen)
    deltas: dict[str, dict[str, dict[str, Any]]] = {}
    regressions: list[Regression] = []
    blockers: list[str] = []
    for arm in arms:
        if arm.status != "ran":
            # An environment-blocked arm is BLOCKED_REAL_ENV; a HOLD / refused
            # arm (no approved base, invalid binding) is a HOLD-class blocker.
            prefix = "arm-blocked" if arm.status == "BLOCKED_REAL_ENV" else "arm-hold"
            blockers.append(f"{prefix}:{arm.binding.candidate_id}:{arm.status}")
            continue
        is_reference = arm.binding.kind == "approved-base"
        per_arm: dict[str, dict[str, Any]] = {}
        for item_id in item_ids:
            metric, higher = KEY_METRICS.get(item_id, ("pass_rate", True))
            ref_value = arm.metric(item_id, metric)
            cand_value = candidate.metric(item_id, metric)
            delta = None if ref_value is None or cand_value is None else cand_value - ref_value
            ref_status = arm.status_of(item_id)
            cand_status = candidate.status_of(item_id)
            per_arm[item_id] = {
                "metric": metric,
                "higherIsBetter": higher,
                "referenceStatus": ref_status,
                "candidateStatus": cand_status,
                "referenceValue": ref_value,
                "candidateValue": cand_value,
                "delta": None if delta is None else round(delta, 6),
            }
            if not is_reference:
                continue
            regressed_status = ref_status == "passed" and cand_status == "failed"
            regressed_metric = delta is not None and (
                (higher and delta < -tolerance) or ((not higher) and delta > tolerance)
            )
            if regressed_status or regressed_metric:
                explained = item_id in explanations and bool(explanations[item_id].strip())
                regressions.append(
                    Regression(
                        item_id,
                        arm.binding.candidate_id,
                        "status" if regressed_status else "metric",
                        metric,
                        ref_value,
                        cand_value,
                        explained,
                        explanations.get(item_id, ""),
                    )
                )
                blockers.append(
                    f"{'explained' if explained else 'unexplained'}-regression:{item_id}"
                )
        deltas[arm.binding.candidate_id] = per_arm
    blockers = [b for b in blockers if not b.startswith("explained-regression:")] + sorted(
        b for b in blockers if b.startswith("explained-regression:")
    )
    report = ComparisonReport(candidate, list(arms), deltas, regressions, blockers, tolerance)
    assert_no_holdout_content(report.to_dict(), "comparison report")
    return report


__all__ = [
    "HOSTED_ARM_NOTE",
    "HOSTED_ROUTE_EXCLUDED_CATEGORIES",
    "HOSTED_ROUTE_EXCLUSION_REASON",
    "HOSTED_ROUTE_TOKEN_ENV",
    "HOSTED_ROUTE_URL_ENV",
    "KEY_METRICS",
    "Arm",
    "ArmReport",
    "ComparisonReport",
    "Regression",
    "compare_arms",
    "hosted_route_arm",
    "run_arm",
    "run_suite_excluding",
]
