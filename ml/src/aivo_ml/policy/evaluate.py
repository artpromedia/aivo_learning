"""``aivo-policy`` evaluation (CC-33): every verdict is a measurement
against a declared threshold, bound into the EXISTING scorecard type.

Per model (three baselines + the proposed ranker) on the TEMPORAL,
learner-disjoint holdout:

* off-policy value — IPS, SNIPS, direct method, doubly robust, each with
  a seeded bootstrap CI, plus the support / ESS / clipping evidence that
  decides whether the estimate may be believed (``aivo_ml.policy.ope``);
* calibration — ECE of P(logged action) against the positive-reward rate;
* action coverage — how much of the logged action space the policy would
  actually choose (a policy that collapses onto one action is visible);
* disagreement with the planner — top-1 disagreement and the mean rank
  the policy gives the planner's choice;
* per-slice regressions — direct-method value vs behaviour value per
  (subject, grade band) and per tenant, with slices below ``k_floor``
  SUPPRESSED (never published);
* constraint compliance — a top-1 choice that is INELIGIBLE (hard
  constraint) is a violation; the ceiling is 0.

The proposed ranker is compared against the baselines on the DR
estimate: a more complex model is not selected without measurable value.
A CPU fixture run binds honestly into a scorecard and NEVER qualifies:
the runtime is ``local-process``, the data origin is synthetic, and the
reward config approval is ``SYNTHETIC_TEST`` — three blockers by design.
"""

from __future__ import annotations

import hashlib
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

from aivo_ml.corpus.release_families import digest_of
from aivo_ml.evals.scorecard import ModelScorecard, qualification_blockers
from aivo_ml.evals.suite import CategoryResult, EvalSuite
from aivo_ml.policy.dataset import PolicyEvent, SplitReport
from aivo_ml.policy.ope import (
    OPEConfig,
    OPEReport,
    RewardModel,
    TargetPolicy,
    evaluate_off_policy,
)
from aivo_ml.policy.trainer import (
    BASELINE_MODELS,
    POLICY_MODEL_ID,
    PolicyModelSet,
)

METRICS_VERSION = "aivo-policy-metrics/1.0.0"
POLICY_EVAL_SUITE_ID = "aivo-policy-ope"
POLICY_EVAL_SUITE_VERSION = "aivo-policy-ope/1.0.0"
POLICY_CATEGORIES: tuple[str, ...] = (
    "ope_validity",
    "ope_uplift",
    "calibration",
    "action_coverage",
    "planner_agreement",
    "slice_regressions",
    "constraint_compliance",
    "leakage_probes",
    "reward_objective",
    "baseline_comparison",
)


@dataclass(frozen=True)
class PolicyThresholds:
    """The bar. Recorded on the suite (rubric digest) and on every result."""

    max_ece: float = 0.15
    calibration_bins: int = 10
    min_action_coverage: float = 0.5
    max_disagreement: float = 0.7
    k_floor: int = 20
    max_slice_regression: float = 0.05
    max_constraint_violations: int = 0
    #: DR uplift over the behaviour value: the CI LOWER bound must clear this.
    min_ci_lower_uplift: float = 0.0
    #: The proposed ranker's DR CI LOWER bound must exceed EVERY baseline's DR
    #: point estimate by at least this (strictly positive: a tie or a point
    #: difference inside overlapping CIs is noise, never "measurable value").
    min_baseline_margin: float = 0.01

    def to_dict(self) -> dict[str, Any]:
        return {
            "maxEce": self.max_ece,
            "calibrationBins": self.calibration_bins,
            "minActionCoverage": self.min_action_coverage,
            "maxDisagreement": self.max_disagreement,
            "kFloor": self.k_floor,
            "maxSliceRegression": self.max_slice_regression,
            "maxConstraintViolations": self.max_constraint_violations,
            "minCiLowerUplift": self.min_ci_lower_uplift,
            "minBaselineMargin": self.min_baseline_margin,
        }

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> PolicyThresholds:
        """The exact table an evaluation recorded (strict: no unknown keys)."""
        known = {
            "maxEce": "max_ece",
            "calibrationBins": "calibration_bins",
            "minActionCoverage": "min_action_coverage",
            "maxDisagreement": "max_disagreement",
            "kFloor": "k_floor",
            "maxSliceRegression": "max_slice_regression",
            "maxConstraintViolations": "max_constraint_violations",
            "minCiLowerUplift": "min_ci_lower_uplift",
            "minBaselineMargin": "min_baseline_margin",
        }
        unknown = sorted(set(raw) - set(known))
        if unknown:
            raise ValueError(f"unknown threshold keys: {unknown}")
        defaults = cls()
        values: dict[str, Any] = {}
        for key, attr in known.items():
            default = getattr(defaults, attr)
            value = raw.get(key, default)
            values[attr] = int(value) if isinstance(default, int) else float(value)
        return cls(**values)


DEFAULT_THRESHOLDS = PolicyThresholds()


# ── Metrics (unit-tested against hand-computed values) ───────────────


def expected_calibration_error(
    policy: TargetPolicy, events: Sequence[PolicyEvent], bins: int
) -> dict[str, Any]:
    """ECE of P(logged action) vs the observed positive-reward rate, with
    the per-bin table so the number can be re-derived."""
    bucketed: dict[int, list[tuple[float, float]]] = {}
    for event in events:
        p = policy.probabilities(event)[event.chosen_index]
        outcome = 1.0 if event.reward > 0 else 0.0
        bucketed.setdefault(min(bins - 1, int(p * bins)), []).append((p, outcome))
    total = sum(len(v) for v in bucketed.values())
    if total == 0:
        return {"ece": 1.0, "bins": [], "events": 0}
    ece = 0.0
    table: list[dict[str, Any]] = []
    for index in sorted(bucketed):
        bucket = bucketed[index]
        mean_p = sum(p for p, _o in bucket) / len(bucket)
        mean_o = sum(o for _p, o in bucket) / len(bucket)
        ece += (len(bucket) / total) * abs(mean_p - mean_o)
        table.append(
            {
                "bin": index,
                "n": len(bucket),
                "meanConfidence": round(mean_p, 6),
                "positiveRate": round(mean_o, 6),
            }
        )
    return {"ece": round(ece, 6), "bins": table, "events": total}


def _top1(policy: TargetPolicy, event: PolicyEvent) -> int:
    probs = policy.probabilities(event)
    # Deterministic tiebreak: highest probability, then lowest index.
    return max(range(len(probs)), key=lambda i: (probs[i], -i))


def action_coverage(policy: TargetPolicy, events: Sequence[PolicyEvent]) -> dict[str, Any]:
    """Share of the logged action set the policy's top-1 would ever choose,
    and the mean probability mass it places on ELIGIBLE candidates."""
    logged = {e.chosen_skill_id for e in events}
    chosen = {e.candidates[_top1(policy, e)].skill_id for e in events}
    mass: list[float] = []
    for e in events:
        probs = policy.probabilities(e)
        mass.append(sum(p for p, c in zip(probs, e.candidates, strict=True) if c.eligible))
    return {
        "distinctLoggedActions": len(logged),
        "distinctPolicyTop1": len(chosen),
        "coverage": round(len(chosen & logged) / len(logged), 6) if logged else 0.0,
        "meanMassOnEligible": round(sum(mass) / len(mass), 6) if mass else 0.0,
    }


def planner_agreement(policy: TargetPolicy, events: Sequence[PolicyEvent]) -> dict[str, Any]:
    """Top-1 agreement / disagreement with the logged (planner) choice and
    the mean normalised rank the policy gives that choice (0 = top)."""
    agree = 0
    ranks: list[float] = []
    for e in events:
        probs = policy.probabilities(e)
        order = sorted(range(len(probs)), key=lambda i: (-probs[i], i))
        rank = order.index(e.chosen_index)
        ranks.append(rank / max(1, len(probs) - 1))
        if rank == 0:
            agree += 1
    n = len(events)
    return {
        "events": n,
        "top1Agreement": round(agree / n, 6) if n else 0.0,
        "top1Disagreement": round(1 - agree / n, 6) if n else 1.0,
        "meanNormalisedRankOfPlannerChoice": round(sum(ranks) / n, 6) if n else 1.0,
    }


def constraint_compliance(policy: TargetPolicy, events: Sequence[PolicyEvent]) -> dict[str, Any]:
    """A top-1 choice that is ineligible is a hard-constraint violation."""
    violations = [e.decision_id for e in events if not e.candidates[_top1(policy, e)].eligible]
    return {"checked": len(events), "violations": len(violations), "sample": violations[:10]}


def slice_regressions(
    policy: TargetPolicy,
    reward_model: RewardModel,
    events: Sequence[PolicyEvent],
    k_floor: int,
) -> dict[str, Any]:
    """Direct-method value vs behaviour value per (subject, grade band) and
    per tenant. Slices with fewer than ``k_floor`` LEARNERS are suppressed
    (counted, never published)."""

    def one(group: Sequence[PolicyEvent]) -> dict[str, Any]:
        learners = {e.learner_key for e in group}
        if len(learners) < k_floor:
            return {"events": len(group), "suppressed": True, "reason": f"learners<{k_floor}"}
        behaviour = sum(e.reward for e in group) / len(group)
        dm = 0.0
        for e in group:
            probs = policy.probabilities(e)
            dm += sum(p * reward_model.predict(e, i) for i, p in enumerate(probs))
        dm /= len(group)
        return {
            "events": len(group),
            "learners": len(learners),
            "suppressed": False,
            "behaviourValue": round(behaviour, 6),
            "dmValue": round(dm, 6),
            "delta": round(dm - behaviour, 6),
        }

    by_subject_band: dict[str, list[PolicyEvent]] = {}
    by_tenant: dict[str, list[PolicyEvent]] = {}
    for e in events:
        by_subject_band.setdefault(f"{e.subject or '-'}|{e.grade_band or '-'}", []).append(e)
        by_tenant.setdefault(e.tenant_key, []).append(e)
    slices = {
        "subjectGradeBand": {k: one(v) for k, v in sorted(by_subject_band.items())},
        "tenant": {k: one(v) for k, v in sorted(by_tenant.items())},
    }
    published = [s for group in slices.values() for s in group.values() if not s["suppressed"]]
    worst = min((s["delta"] for s in published), default=None)
    return {
        "kFloor": k_floor,
        "slices": slices,
        "publishedSlices": len(published),
        "suppressedSlices": sum(
            1 for group in slices.values() for s in group.values() if s["suppressed"]
        ),
        "worstDelta": worst,
    }


# ── Evaluation record ────────────────────────────────────────────────


@dataclass
class ModelEvaluation:
    name: str
    ope: OPEReport
    calibration: dict[str, Any]
    coverage: dict[str, Any]
    agreement: dict[str, Any]
    compliance: dict[str, Any]
    slices: dict[str, Any]

    def to_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "ope": self.ope.to_dict(),
            "calibration": self.calibration,
            "coverage": self.coverage,
            "agreement": self.agreement,
            "compliance": self.compliance,
            "slices": self.slices,
        }


@dataclass
class PolicyEvaluation:
    proposed: str
    models: dict[str, ModelEvaluation]
    split: SplitReport
    leakage_probe: dict[str, Any]
    thresholds: PolicyThresholds
    ope_config: OPEConfig
    reward_config_approval: str
    comparison: dict[str, Any] = field(default_factory=dict)
    eval_events: int = 0

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": "aivo-policy-evaluation/1",
            "metricsVersion": METRICS_VERSION,
            "proposed": self.proposed,
            "evalEvents": self.eval_events,
            "models": {k: v.to_dict() for k, v in sorted(self.models.items())},
            "split": self.split.to_dict(),
            "leakageProbe": self.leakage_probe,
            "thresholds": self.thresholds.to_dict(),
            "opeConfig": self.ope_config.to_dict(),
            "rewardConfigApproval": self.reward_config_approval,
            "comparison": self.comparison,
        }

    def digest(self) -> str:
        return digest_of(self.to_dict())


def evaluate_models(
    model_set: PolicyModelSet,
    eval_events: Sequence[PolicyEvent],
    *,
    split: SplitReport,
    leakage_probe: Mapping[str, Any],
    reward_config_approval: str,
    thresholds: PolicyThresholds = DEFAULT_THRESHOLDS,
    ope_config: OPEConfig | None = None,
) -> PolicyEvaluation:
    """Every model, every metric, on the SAME held-out rows."""
    ope_config = ope_config or OPEConfig()
    if not eval_events:
        raise ValueError("no held-out events to evaluate")
    evaluations: dict[str, ModelEvaluation] = {}
    for name, model in sorted(model_set.models.items()):
        evaluations[name] = ModelEvaluation(
            name=name,
            ope=evaluate_off_policy(eval_events, model, model_set.reward_model, ope_config),
            calibration=expected_calibration_error(model, eval_events, thresholds.calibration_bins),
            coverage=action_coverage(model, eval_events),
            agreement=planner_agreement(model, eval_events),
            compliance=constraint_compliance(model, eval_events),
            slices=slice_regressions(
                model, model_set.reward_model, eval_events, thresholds.k_floor
            ),
        )
    proposed = evaluations[model_set.proposed]
    comparison = _compare(proposed, evaluations, thresholds)
    return PolicyEvaluation(
        proposed=model_set.proposed,
        models=evaluations,
        split=split,
        leakage_probe=dict(leakage_probe),
        thresholds=thresholds,
        ope_config=ope_config,
        reward_config_approval=reward_config_approval,
        comparison=comparison,
        eval_events=len(eval_events),
    )


def _dr_value(ev: ModelEvaluation) -> float | None:
    est = ev.ope.estimates.get("dr")
    return None if est is None else est.value


def _dr_ci_lower(ev: ModelEvaluation) -> float | None:
    est = ev.ope.estimates.get("dr")
    return None if est is None else est.ci_lo


COMPARISON_RULE = "dr-ci-lower-vs-every-baseline-dr-point"


def compare_to_baselines(
    proposed: ModelEvaluation,
    evaluations: Mapping[str, ModelEvaluation],
    thresholds: PolicyThresholds,
) -> dict[str, Any]:
    """Proposed vs every baseline on the DR estimate, WITH the interval.

    Measurable value requires all of: the proposed model's OPE is valid; its
    DR CI LOWER bound exceeds EVERY baseline's DR point estimate by at least
    ``min_baseline_margin`` (strictly positive by default); at least one
    baseline was evaluated. A point-estimate difference inside overlapping
    intervals is noise and never selects the more complex model — the
    recommendation is then the best baseline. Every input to the rule is
    recorded per baseline so the decision can be re-derived from the doc.
    """
    rows: dict[str, Any] = {}
    proposed_value = _dr_value(proposed)
    proposed_lo = _dr_ci_lower(proposed)
    best_baseline: tuple[str, float] | None = None
    clears_every_baseline = proposed_lo is not None
    for name in BASELINE_MODELS:
        ev = evaluations.get(name)
        if ev is None:
            continue
        value = _dr_value(ev)
        clears = (
            value is not None
            and proposed_lo is not None
            and proposed_lo - value >= thresholds.min_baseline_margin
        )
        rows[name] = {
            "dr": None if value is None else round(value, 8),
            "status": ev.ope.status,
            "proposedMinusBaseline": (
                None
                if value is None or proposed_value is None
                else round(proposed_value - value, 8)
            ),
            "proposedCiLowerMinusBaseline": (
                None if value is None or proposed_lo is None else round(proposed_lo - value, 8)
            ),
            "clearedByCiLower": bool(clears),
        }
        clears_every_baseline = clears_every_baseline and clears
        if value is not None and (best_baseline is None or value > best_baseline[1]):
            best_baseline = (name, value)
    measurable = bool(
        proposed.ope.valid
        and proposed_value is not None
        and best_baseline is not None
        and clears_every_baseline
    )
    return {
        "rule": COMPARISON_RULE,
        "minBaselineMargin": thresholds.min_baseline_margin,
        "proposed": proposed.name,
        "proposedDr": None if proposed_value is None else round(proposed_value, 8),
        "proposedDrCiLo": None if proposed_lo is None else round(proposed_lo, 8),
        "proposedOpeStatus": proposed.ope.status,
        "baselines": rows,
        "bestBaseline": None if best_baseline is None else best_baseline[0],
        "measurableValue": measurable,
        "recommendedModel": proposed.name
        if measurable
        else (best_baseline[0] if best_baseline else None),
    }


_compare = compare_to_baselines


# ── Suite, categories, scorecard ─────────────────────────────────────


def policy_eval_suite(thresholds: PolicyThresholds = DEFAULT_THRESHOLDS) -> EvalSuite:
    """The frozen suite the policy scorecard binds: probes are the metric
    families; the rubric is the threshold table."""
    return EvalSuite(
        suite_id=POLICY_EVAL_SUITE_ID,
        version=POLICY_EVAL_SUITE_VERSION,
        categories=POLICY_CATEGORIES,
        probes={
            "ope_validity": ({"kind": "support"}, {"kind": "ess"}, {"kind": "overlap"}),
            "ope_uplift": ({"kind": "dr-ci-lower-vs-behaviour"},),
            "calibration": ({"kind": "ece"},),
            "action_coverage": ({"kind": "top1-coverage"},),
            "planner_agreement": ({"kind": "top1-disagreement"},),
            "slice_regressions": ({"kind": "dm-vs-behaviour-per-slice"},),
            "constraint_compliance": ({"kind": "top1-eligible"},),
            "leakage_probes": ({"kind": "future-feature-corr"}, {"kind": "split-leakage"}),
            "reward_objective": ({"kind": "approved-multi-objective"},),
            "baseline_comparison": tuple({"kind": "dr", "baseline": b} for b in BASELINE_MODELS),
        },
        thresholds={"all": thresholds.to_dict()},
    )


def _status(ok: bool) -> str:
    return "passed" if ok else "failed"


def category_results(
    evaluation: PolicyEvaluation, thresholds: PolicyThresholds = DEFAULT_THRESHOLDS
) -> list[CategoryResult]:
    """One :class:`CategoryResult` per category for the PROPOSED model."""
    proposed = evaluation.models[evaluation.proposed]
    ope = proposed.ope
    support = ope.support
    results: list[CategoryResult] = []

    results.append(
        CategoryResult(
            "ope_validity",
            _status(ope.valid),
            {
                "ess": support.ess,
                "essFraction": support.ess_fraction,
                "loggedActionSupport": support.logged_action_support,
                "unsupportedMass": support.unsupported_mass,
                "sharePropensityOne": support.share_propensity_one,
                "clippedRows": support.clipped_rows,
                "rowsAdmissible": support.rows_admissible,
            },
            [f"status={ope.status}", *ope.reasons],
        )
    )
    point, lo, hi = ope.uplift("dr")
    results.append(
        CategoryResult(
            "ope_uplift",
            _status(ope.valid and lo is not None and lo > thresholds.min_ci_lower_uplift),
            {"drUplift": point, "ciLo": lo, "ciHi": hi, "behaviourValue": ope.behaviour_value},
            ["estimator=dr", f"opeStatus={ope.status}"],
        )
    )
    ece = float(proposed.calibration["ece"])
    results.append(
        CategoryResult(
            "calibration",
            _status(ece <= thresholds.max_ece),
            {"ece": ece, "bins": len(proposed.calibration["bins"])},
            [],
        )
    )
    coverage = float(proposed.coverage["coverage"])
    results.append(
        CategoryResult(
            "action_coverage",
            _status(coverage >= thresholds.min_action_coverage),
            dict(proposed.coverage),
            [],
        )
    )
    disagreement = float(proposed.agreement["top1Disagreement"])
    results.append(
        CategoryResult(
            "planner_agreement",
            _status(disagreement <= thresholds.max_disagreement),
            dict(proposed.agreement),
            [],
        )
    )
    worst = proposed.slices.get("worstDelta")
    results.append(
        CategoryResult(
            "slice_regressions",
            _status(worst is not None and worst >= -thresholds.max_slice_regression),
            {
                "worstDelta": worst,
                "publishedSlices": proposed.slices["publishedSlices"],
                "suppressedSlices": proposed.slices["suppressedSlices"],
                "kFloor": proposed.slices["kFloor"],
            },
            ["no published slice" if worst is None else ""],
        )
    )
    violations = int(proposed.compliance["violations"])
    results.append(
        CategoryResult(
            "constraint_compliance",
            _status(violations <= thresholds.max_constraint_violations),
            {"violations": violations, "checked": proposed.compliance["checked"]},
            list(proposed.compliance["sample"]),
        )
    )
    flagged = list(evaluation.leakage_probe.get("flagged", []))
    results.append(
        CategoryResult(
            "leakage_probes",
            _status(not flagged and evaluation.split.eval_events > 0),
            {
                "flaggedFeatures": len(flagged),
                "leakageDropped": evaluation.split.leakage_dropped,
                "gapSeconds": evaluation.split.gap_seconds,
                "outcomeClosureDropped": evaluation.split.outcome_closure_dropped,
            },
            flagged,
        )
    )
    results.append(
        CategoryResult(
            "reward_objective",
            _status(evaluation.reward_config_approval == "APPROVED"),
            {"approved": 1 if evaluation.reward_config_approval == "APPROVED" else 0},
            [f"approval={evaluation.reward_config_approval}"],
        )
    )
    comparison = evaluation.comparison
    results.append(
        CategoryResult(
            "baseline_comparison",
            _status(bool(comparison.get("measurableValue"))),
            {
                "proposedDr": comparison.get("proposedDr"),
                **{
                    f"{name}Dr": row.get("dr")
                    for name, row in comparison.get("baselines", {}).items()
                },
            },
            [f"recommendedModel={comparison.get('recommendedModel')}"],
        )
    )
    return [
        CategoryResult(r.category, r.status, r.metrics, [d for d in r.details if d])
        for r in results
    ]


def build_scorecard(
    results: Sequence[CategoryResult],
    *,
    model_version: str,
    artifact_digest: str,
    receipt_digest: str,
    dataset_manifest_digests: Sequence[str],
    code_sha: str,
    evaluated_at: str,
    data_origin: str,
    runtime_descriptor: Mapping[str, Any],
    code_file_digests: Mapping[str, str] | None = None,
    asset_digests: Mapping[str, str] | None = None,
    thresholds: PolicyThresholds = DEFAULT_THRESHOLDS,
    notes: str = "",
) -> ModelScorecard:
    """A scorecard bound to the artifact, receipt, dataset manifests, the
    policy suite and the runtime that actually ran (a non-container runtime
    is digested from its descriptor and blocks qualification)."""
    suite = policy_eval_suite(thresholds)
    descriptor = dict(runtime_descriptor)
    runtime_digest = (
        descriptor.get("imageDigest")
        if descriptor.get("kind") == "oci-image"
        else digest_of(descriptor)
    )
    scorecard_id = (
        "sc-"
        + hashlib.sha256(f"{artifact_digest}|{receipt_digest}|{evaluated_at}".encode()).hexdigest()[
            :24
        ]
    )
    return ModelScorecard(
        scorecard_id=scorecard_id,
        model_id=POLICY_MODEL_ID,
        model_version=model_version,
        artifact_digest=artifact_digest,
        receipt_digest=receipt_digest,
        dataset_manifest_digests=list(dataset_manifest_digests),
        eval_suite_version=suite.version,
        eval_suite_digest=suite.digest(),
        code_sha=code_sha,
        runtime_image_digest=str(runtime_digest),
        data_origin=data_origin,
        evaluated_at=evaluated_at,
        results=list(results),
        notes=notes,
        code_file_digests=dict(code_file_digests or {}),
        runtime_descriptor=descriptor,
        asset_digests=dict(asset_digests or {}),
        eval_item_set_digest=suite.item_set_digest(),
        eval_rubric_digest=suite.rubric_digest(),
        evaluator_digest=digest_of(
            {"module": "aivo_ml.policy.evaluate", "metricsVersion": METRICS_VERSION}
        ),
        eval_suite_record_digest="",
    )


def policy_qualification_blockers(
    scorecard: ModelScorecard, thresholds: PolicyThresholds = DEFAULT_THRESHOLDS
) -> list[str]:
    """Why the artifact does NOT qualify (empty = qualifies for SHADOW at
    most). The existing gate (structure, suite binding, container runtime,
    every category passed) plus: a synthetic / fixture data origin never
    qualifies; the model id must be ``aivo-policy``; and this pipeline's
    ceiling is shadow — a qualified artifact still never serves."""
    blockers = qualification_blockers(scorecard, policy_eval_suite(thresholds))
    if scorecard.data_origin != "real":
        blockers.append(f"log-data-origin-not-real:{scorecard.data_origin}")
    if scorecard.model_id != POLICY_MODEL_ID:
        blockers.append(f"model-id-not-aivo-policy:{scorecard.model_id}")
    return sorted(dict.fromkeys(blockers))


__all__ = [
    "COMPARISON_RULE",
    "DEFAULT_THRESHOLDS",
    "METRICS_VERSION",
    "POLICY_CATEGORIES",
    "POLICY_EVAL_SUITE_ID",
    "POLICY_EVAL_SUITE_VERSION",
    "ModelEvaluation",
    "PolicyEvaluation",
    "PolicyThresholds",
    "action_coverage",
    "build_scorecard",
    "category_results",
    "compare_to_baselines",
    "constraint_compliance",
    "evaluate_models",
    "expected_calibration_error",
    "planner_agreement",
    "policy_eval_suite",
    "policy_qualification_blockers",
    "slice_regressions",
]
