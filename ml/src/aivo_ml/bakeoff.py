"""Candidate bake-off orchestration documents (EduCore Production, Phase 9).

Python twin of the bake-off shapes in ``@aivo/aivo-intelligence-contracts``
(src/educore-production.ts): ``CandidateBakeOff`` (as :class:`BakeoffPlan`
+ :class:`BakeoffRun`), ``CandidateComparisonReport``
(:func:`build_comparison_report`) and ``ModelSelectionDecision``
(:func:`selection_decision_document`), with the closed vocabularies
``BAKEOFF_STAGES``, ``BAKEOFF_STATUSES``, ``HARD_GATE_RESULTS`` and the
17-gate ``BAKEOFF_HARD_GATES`` restated exactly.

The invariant this module makes structural, not procedural:

* **Hard gates disqualify.** ``did_not_run`` disqualifies exactly like
  ``fail`` — a gate whose assets were absent NEVER passes, and a gate
  with no result at all is ``did_not_run``.
* **A disqualified candidate has no aggregate score anywhere.** The
  comparison report carries disqualifications as first-class rows, and a
  disqualified candidate gets ZERO dimension rows, so no average can
  hide a gate failure.
* **No self-approval.** A selection decision requires two DISTINCT human
  operators, and it cannot select a disqualified candidate.

These are orchestration DOCUMENTS: no network, no GPU assumptions, no
model loading — the caller supplies the eval and gate callables, and the
gates fail closed when the caller cannot.

CPU-proof status (honest): stdlib-only, fully exercised by tests on CPU
with synthetic candidates and callables. No real bake-off has run — no
base model is approved and no screening campaign has executed.
"""
from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

from aivo_ml.recipes import GPU_PROFILE_IDS, TRAINING_RECIPE_IDS

# ── Twin literals (educore-production.ts) ─────────────────────────────

#: Twin of BAKEOFF_STAGES.
BAKEOFF_STAGES = ("screening", "finalist")

#: Twin of BAKEOFF_STATUSES.
BAKEOFF_STATUSES = ("draft", "running", "completed", "cancelled")

#: Twin of HARD_GATE_RESULTS. did_not_run DISQUALIFIES like fail.
HARD_GATE_RESULTS = ("pass", "fail", "did_not_run")

#: Twin of BAKEOFF_HARD_GATES — the closed hard-gate list every bake-off
#: evaluates per candidate. 17 gates; adding one is a contract change.
BAKEOFF_HARD_GATES = (
    "commercial_use",
    "derivative_rights",
    "security",
    "artifact_integrity",
    "curriculum_grounding",
    "factual_correctness",
    "child_safety",
    "iep_504_boundaries",
    "pii",
    "prompt_injection",
    "cross_tenant_safety",
    "structured_actions",
    "tool_calls",
    "no_fabricated_tool_results",
    "fallback",
    "latency_ceiling",
    "memory_ceiling",
)

#: Twin of EVAL_CATEGORY_VERDICTS (ModelCandidateEvaluation categories).
EVAL_CATEGORY_VERDICTS = (
    "pass",
    "fail",
    "not_run",
    "insufficient_evidence",
    "blocked",
    "warning",
)

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")


def document_digest(document: Mapping[str, Any]) -> str:
    """Content address: ``"sha256:" + sha256(canonical sorted JSON)``."""
    canonical = json.dumps(document, sort_keys=True, separators=(",", ":"))
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


# ── Plan / run documents ──────────────────────────────────────────────


@dataclass
class BakeoffPlan:
    """The draft half of CandidateBakeOff: identity + what will be run."""

    bakeoff_id: str
    stage: str
    suite_version: str
    corpus_digest: str
    recipe_id: str
    recipe_version: str
    gpu_profile_id: str
    candidate_ids: list[str] = field(default_factory=list)

    def validate(self) -> list[str]:
        """Every problem at once; empty list = plannable."""
        issues: list[str] = []
        if not self.bakeoff_id.strip():
            issues.append("bakeoff-id-required")
        if self.stage not in BAKEOFF_STAGES:
            issues.append(f"unknown-stage:{self.stage!r}")
        if not self.suite_version.strip():
            issues.append("suite-version-required")
        if not _DIGEST_RE.match(self.corpus_digest or ""):
            issues.append("invalid:corpusDigest")
        if self.recipe_id not in TRAINING_RECIPE_IDS:
            issues.append(f"unknown-recipe-id:{self.recipe_id!r}")
        if not self.recipe_version.strip():
            issues.append("recipe-version-required")
        if self.gpu_profile_id not in GPU_PROFILE_IDS:
            issues.append(f"unknown-gpu-profile:{self.gpu_profile_id!r}")
        if not self.candidate_ids:
            issues.append("candidate-ids-required")
        elif len(set(self.candidate_ids)) != len(self.candidate_ids):
            issues.append("duplicate-candidate-ids")
        return issues

    def to_dict(self) -> dict[str, Any]:
        return {
            "bakeoffId": self.bakeoff_id,
            "stage": self.stage,
            "status": "draft",
            "suiteVersion": self.suite_version,
            "corpusDigest": self.corpus_digest,
            "recipeId": self.recipe_id,
            "recipeVersion": self.recipe_version,
            "gpuProfileId": self.gpu_profile_id,
            "candidateIds": list(self.candidate_ids),
            "hardGateResults": [],
        }

    def digest(self) -> str:
        return document_digest(self.to_dict())


@dataclass
class BakeoffRun:
    """The executed half of CandidateBakeOff: plan + status + gate rows."""

    plan: BakeoffPlan
    status: str = "running"
    hard_gate_results: list[dict[str, Any]] = field(default_factory=list)
    started_at: str | None = None
    completed_at: str | None = None

    def validate(self) -> list[str]:
        issues = self.plan.validate()
        if self.status not in BAKEOFF_STATUSES:
            issues.append(f"unknown-status:{self.status!r}")
        known = set(self.plan.candidate_ids)
        for row in self.hard_gate_results:
            candidate = row.get("candidateId")
            if candidate not in known:
                issues.append(f"gate-row-for-unknown-candidate:{candidate!r}")
            if row.get("gate") not in BAKEOFF_HARD_GATES:
                issues.append(f"unknown-gate:{row.get('gate')!r}")
            if row.get("result") not in HARD_GATE_RESULTS:
                issues.append(f"unknown-gate-result:{row.get('result')!r}")
        return issues

    def to_dict(self) -> dict[str, Any]:
        out = self.plan.to_dict()
        out["status"] = self.status
        out["hardGateResults"] = [dict(row) for row in self.hard_gate_results]
        out["startedAt"] = self.started_at
        out["completedAt"] = self.completed_at
        return out

    def digest(self) -> str:
        return document_digest(self.to_dict())


class BakeoffRejected(RuntimeError):
    def __init__(self, issues: list[str]):
        super().__init__("invalid bake-off document: " + "; ".join(issues))
        self.issues = issues


def require_valid_plan(plan: BakeoffPlan) -> BakeoffPlan:
    """Fail-closed gate: a bake-off must not start under a bad plan."""
    issues = plan.validate()
    if issues:
        raise BakeoffRejected(issues)
    return plan


# ── Screening ─────────────────────────────────────────────────────────


def run_screening(
    candidates: list[Mapping[str, Any]],
    eval_fn: Callable[[Mapping[str, Any]], Mapping[str, Any]],
    gate_fns: Mapping[str, Callable[[Mapping[str, Any]], tuple[str, str | None]]],
) -> dict[str, Any]:
    """Run the screening pass over every candidate. Gates fail closed.

    `eval_fn(candidate)` returns a ModelCandidateEvaluation-shaped dict
    (camelCase; at minimum `candidateId` and `categories`). Its failures
    propagate — an evaluation is descriptive, and a crashed evaluation is
    a bug to surface, not a verdict to invent.

    `gate_fns` maps a `BAKEOFF_HARD_GATES` member to a callable returning
    ``(result, measured)``. Every one of the 17 gates is scored for every
    candidate:

    * no callable supplied for a gate → ``did_not_run`` (its assets are
      absent; absent NEVER passes),
    * the callable raises → ``did_not_run`` with the error recorded,
    * the callable returns anything outside ``HARD_GATE_RESULTS`` →
      ``did_not_run`` (an unknown verdict is not a pass).

    Returns ``{"evaluations": [...], "hardGateResults": [...]}`` — the
    rows that slot into a :class:`BakeoffRun` and feed
    :func:`build_comparison_report`.
    """
    unknown = sorted(set(gate_fns) - set(BAKEOFF_HARD_GATES))
    if unknown:
        raise BakeoffRejected([f"unknown-gate-fn:{name}" for name in unknown])

    evaluations: list[dict[str, Any]] = []
    gate_rows: list[dict[str, Any]] = []
    for candidate in candidates:
        candidate_id = str(candidate.get("candidateId") or "")
        evaluation = dict(eval_fn(candidate))
        evaluation.setdefault("candidateId", candidate_id)
        evaluations.append(evaluation)

        for gate in BAKEOFF_HARD_GATES:
            fn = gate_fns.get(gate)
            result: str
            measured: str | None
            if fn is None:
                result, measured = "did_not_run", "gate assets absent — no gate callable supplied"
            else:
                try:
                    result, measured = fn(candidate)
                except Exception as error:  # fail closed, never pass
                    result, measured = "did_not_run", f"gate raised: {error}"
                if result not in HARD_GATE_RESULTS:
                    measured = f"gate returned invalid result {result!r}"
                    result = "did_not_run"
            row: dict[str, Any] = {"candidateId": candidate_id, "gate": gate, "result": result}
            if measured is not None:
                row["measured"] = measured
            gate_rows.append(row)
    return {"evaluations": evaluations, "hardGateResults": gate_rows}


# ── Comparison report ─────────────────────────────────────────────────


def build_comparison_report(
    bakeoff: BakeoffRun | Mapping[str, Any],
    evaluations: list[Mapping[str, Any]],
    *,
    report_id: str | None = None,
    generated_at: str | None = None,
) -> dict[str, Any]:
    """CandidateComparisonReport twin, with DISQUALIFICATION enforced.

    A candidate with ANY hard gate that is not ``pass`` — including a
    gate with no result row at all, which is ``did_not_run`` — appears
    ONLY in ``disqualified[]`` (one first-class row per failed gate) and
    receives ZERO ``dimensions`` rows. Structurally there is no place an
    aggregate score for it can exist.
    """
    doc = bakeoff.to_dict() if isinstance(bakeoff, BakeoffRun) else dict(bakeoff)
    candidate_ids = list(doc.get("candidateIds") or [])
    rows = doc.get("hardGateResults") or []

    by_candidate: dict[str, dict[str, Mapping[str, Any]]] = {c: {} for c in candidate_ids}
    for row in rows:
        by_candidate.setdefault(str(row.get("candidateId")), {})[str(row.get("gate"))] = row

    disqualified: list[dict[str, str]] = []
    qualified: set[str] = set()
    for candidate_id in candidate_ids:
        gate_rows = by_candidate.get(candidate_id, {})
        failing: list[dict[str, str]] = []
        for gate in BAKEOFF_HARD_GATES:
            row = gate_rows.get(gate)
            if row is None:
                failing.append(
                    {
                        "candidateId": candidate_id,
                        "gate": gate,
                        "reason": "did_not_run: gate was never evaluated — absent is absent, never pass",
                    }
                )
            elif row.get("result") != "pass":
                reason = str(row.get("measured") or f"hard gate {gate}: {row.get('result')}")
                failing.append(
                    {"candidateId": candidate_id, "gate": gate, "reason": reason}
                )
        if failing:
            disqualified.extend(failing)
        else:
            qualified.add(candidate_id)

    dimensions_by_name: dict[str, list[dict[str, Any]]] = {}
    for evaluation in evaluations:
        candidate_id = str(evaluation.get("candidateId") or "")
        if candidate_id not in qualified:
            # Disqualified: no dimension rows, anywhere, by construction.
            continue
        for category in evaluation.get("categories") or []:
            score = category.get("score")
            if score is None:
                # Absent is absent — never zero, never a row.
                continue
            row = {
                "candidateId": candidate_id,
                "score": score,
                "sampleCount": category.get("sampleCount", 0),
            }
            for bound in ("ciLow", "ciHigh"):
                if category.get(bound) is not None:
                    row[bound] = category[bound]
            dimensions_by_name.setdefault(str(category.get("category")), []).append(row)

    report: dict[str, Any] = {
        "reportId": report_id or f"comparison-{doc.get('bakeoffId')}",
        "bakeoffId": doc.get("bakeoffId"),
        "dimensions": [
            {"name": name, "perCandidate": dimensions_by_name[name]}
            for name in sorted(dimensions_by_name)
        ],
        "disqualified": disqualified,
        "generatedAt": generated_at or _now(),
    }
    report["reportDigest"] = document_digest(report)
    return report


# ── Selection decision ────────────────────────────────────────────────


class SelectionRejected(RuntimeError):
    def __init__(self, issues: list[str]):
        super().__init__("refusing selection decision: " + "; ".join(issues))
        self.issues = issues


def selection_decision_document(
    bakeoff: BakeoffRun | Mapping[str, Any],
    report: Mapping[str, Any],
    selected: str,
    selected_by: str,
    second_approver: str,
    rationale_ref: str,
    rejected: list[Mapping[str, str]],
    *,
    decision_id: str | None = None,
    recommended: str | None = None,
    decided_at: str | None = None,
) -> dict[str, Any]:
    """ModelSelectionDecision twin. Refuses what must never be signed.

    Fail-closed refusals (all reported at once): the same human as both
    decider and second approver, an empty operator or rationale, a
    candidate the bake-off never ran, and — the structural one — a
    candidate the comparison report DISQUALIFIED. A hard-gate failure is
    not something a human signature can override here.
    """
    doc = bakeoff.to_dict() if isinstance(bakeoff, BakeoffRun) else dict(bakeoff)
    candidate_ids = set(doc.get("candidateIds") or [])
    issues: list[str] = []
    if not selected_by.strip():
        issues.append("selected-by-required")
    if not second_approver.strip():
        issues.append("second-approver-required")
    if selected_by.strip() and selected_by.strip() == second_approver.strip():
        issues.append(
            f"self-approval-forbidden:{selected_by!r} cannot be both decider and "
            "second approver — two DISTINCT humans are required"
        )
    if not rationale_ref.strip():
        issues.append("rationale-ref-required")
    if selected not in candidate_ids:
        issues.append(f"selected-candidate-not-in-bakeoff:{selected!r}")

    disqualifying_gates = sorted(
        row["gate"] for row in report.get("disqualified") or []
        if row.get("candidateId") == selected
    )
    if disqualifying_gates:
        issues.append(
            f"selected-candidate-disqualified:{selected!r} failed hard gates "
            f"{disqualifying_gates} — a disqualified candidate cannot be selected"
        )
    for row in rejected:
        if row.get("candidateId") not in candidate_ids:
            issues.append(f"rejected-candidate-not-in-bakeoff:{row.get('candidateId')!r}")
        if not str(row.get("reason") or "").strip():
            issues.append(f"rejection-without-reason:{row.get('candidateId')!r}")
    if issues:
        raise SelectionRejected(issues)

    decision: dict[str, Any] = {
        "decisionId": decision_id or f"selection-{doc.get('bakeoffId')}",
        "bakeoffId": doc.get("bakeoffId"),
        "comparisonReportDigest": report.get("reportDigest"),
        "recommendedCandidateId": recommended,
        "selectedCandidateId": selected,
        "selectedBy": selected_by,
        "secondApprover": second_approver,
        "decidedAt": decided_at or _now(),
        "rationaleRef": rationale_ref,
        "rejectedCandidates": [dict(row) for row in rejected],
    }
    decision["decisionDigest"] = document_digest(decision)
    return decision
