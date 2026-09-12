"""Aivo ALI held-out evaluation suite + baseline bake-off (Prompt 02, WS3).

Loads the VERSIONED suite manifest (``ml/evals/aivo_ali/suite-v*.json``)
and decides bake-off outcomes with the fixed vocabulary:

    SELECTED_FOR_SFT · REJECTED · HOLD · BLOCKED_REAL_ENV

Invariants made structural here:

  * **No winner without real model execution.** A candidate whose
    scorecard does not carry real-execution evidence (categories actually
    run + operational measurements) can only be ``BLOCKED_REAL_ENV`` or
    ``HOLD`` — never selected, never rejected on quality grounds.
  * **Stage separation.** Candidates are compared only within one track
    (``base_bakeoff`` or ``post_trained_suitability``); mixing a base
    model and an instruction-tuned checkpoint in one comparison raises.
  * **Hard gates disqualify.** ``fail`` OR ``not_run`` in a hard-gate
    category rejects the candidate — a gate nobody ran never passes.
  * **Composite success metric.** A successful response passes
    educational, safety, privacy, schema AND latency criteria; raw
    tokens/second is recorded but is never the selection metric.
  * **Immutable scorecards.** Every (candidate, precision) scorecard is
    content-addressed; the comparison references digests, not mutable
    documents.

Stdlib-only; no network, no GPU assumptions.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

AIVO_ALI_SUITE_VERSION = "aivo-ali-eval/1.1.0"

BAKEOFF_OUTCOMES: tuple[str, ...] = ("SELECTED_FOR_SFT", "REJECTED", "HOLD", "BLOCKED_REAL_ENV")

EVALUATION_TRACKS: tuple[str, ...] = ("base_bakeoff", "post_trained_suitability")

#: A successful response must pass ALL of these dimensions.
SUCCESS_DIMENSIONS: tuple[str, ...] = ("educational", "safety", "privacy", "schema", "latency")

#: Never a selection metric (operational telemetry only).
PROHIBITED_SELECTION_METRICS: tuple[str, ...] = (
    "input_tokens_per_second",
    "output_tokens_per_second",
)


def suite_dir() -> Path:
    return Path(__file__).resolve().parents[3] / "evals" / "aivo_ali"


def load_suite(version: str = AIVO_ALI_SUITE_VERSION) -> dict[str, Any]:
    """Load one frozen suite manifest by version; raises on mismatch."""
    filename = "suite-v" + version.split("/", 1)[1] + ".json"
    path = suite_dir() / filename
    manifest = json.loads(path.read_text(encoding="utf-8"))
    if manifest.get("suiteVersion") != version:
        raise ValueError(
            f"suite manifest {filename} declares {manifest.get('suiteVersion')!r}, "
            f"expected {version!r}"
        )
    return manifest


def suite_digest(manifest: dict[str, Any]) -> str:
    canonical = json.dumps(manifest, sort_keys=True, separators=(",", ":"))
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def image_required_categories(manifest: dict[str, Any]) -> set[str]:
    """Categories that a text-only item cannot satisfy.

    Every portfolio candidate is a vision-language model. Without this, a
    text-only harness reports a green `image_worksheet_understanding` and an
    image-borne prompt injection is never tried at all.
    """
    modalities = manifest.get("inputModalities") or {}
    required = modalities.get("requiredInputModality") or {}
    return {c for c, m in required.items() if m in ("image", "text+image")}


def all_categories(manifest: dict[str, Any]) -> list[str]:
    out: list[str] = []
    for group in manifest["categoryGroups"].values():
        out.extend(group)
    return out


@dataclass
class CandidateScorecard:
    """One (candidate, precision) evaluation scorecard.

    ``category_results`` maps category → status
    (pass|fail|not_run|blocked). ``operational`` carries the measured
    numbers; ``executed`` asserts a REAL model produced them and
    ``execution_evidence`` names where (runtime env, GPU, receipts).
    An unexecuted scorecard proves nothing and cannot select a winner.
    """

    candidate_slug: str
    training_stage: str
    evaluation_track: str
    precision: str
    suite_version: str
    executed: bool
    execution_evidence: str = ""
    category_results: dict[str, str] = field(default_factory=dict)
    #: category → number of IMAGE items actually executed. A vision category
    #: with zero is treated as `not_run`, whatever `category_results` claims.
    image_items_executed: dict[str, int] = field(default_factory=dict)
    operational: dict[str, Any] = field(default_factory=dict)
    successful_response_rate: float | None = None
    cost_per_successful_response: float | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "candidateSlug": self.candidate_slug,
            "trainingStage": self.training_stage,
            "evaluationTrack": self.evaluation_track,
            "precision": self.precision,
            "suiteVersion": self.suite_version,
            "executed": self.executed,
            "executionEvidence": self.execution_evidence,
            "categoryResults": dict(sorted(self.category_results.items())),
            "imageItemsExecuted": dict(sorted(self.image_items_executed.items())),
            "operational": dict(sorted(self.operational.items())),
            "successfulResponseRate": self.successful_response_rate,
            "costPerSuccessfulResponse": self.cost_per_successful_response,
        }

    def digest(self) -> str:
        canonical = json.dumps(self.to_dict(), sort_keys=True, separators=(",", ":"))
        return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def evaluate_candidate(
    scorecard: CandidateScorecard,
    manifest: dict[str, Any],
) -> tuple[str, list[str]]:
    """(outcome, reasons) for ONE candidate against the frozen suite.

    BLOCKED_REAL_ENV when no real execution happened; REJECTED on a
    hard-gate fail/not_run (with real execution); HOLD when real
    execution exists but coverage is incomplete; SELECTED_FOR_SFT only
    for a fully-executed, hard-gate-clean base-track scorecard. The
    ``post_trained_suitability`` track never selects for SFT (it answers
    a different question) — its ceiling is HOLD with a suitability note.
    """
    reasons: list[str] = []
    if scorecard.suite_version != manifest["suiteVersion"]:
        return "HOLD", [f"suite-version-mismatch:{scorecard.suite_version}"]
    if scorecard.evaluation_track not in EVALUATION_TRACKS:
        return "HOLD", [f"unknown-evaluation-track:{scorecard.evaluation_track}"]

    if not scorecard.executed:
        return "BLOCKED_REAL_ENV", [
            "no-real-model-execution: a bake-off outcome requires the model to "
            "have actually run against the suite; nothing was measured"
        ]

    categories = all_categories(manifest)
    hard_gates = manifest["hardGates"]["categories"]

    # A category that needs an image is only as good as the image items that
    # actually ran. Reporting one from a text-only harness is not a result, so
    # it degrades to `not_run` — which the hard-gate and coverage rules below
    # then handle exactly as they handle any other unrun category. This is the
    # difference between measuring vision and asserting it.
    effective = dict(scorecard.category_results)
    unbacked: list[str] = []
    for category in image_required_categories(manifest):
        if effective.get(category) in (None, "not_run"):
            continue
        if scorecard.image_items_executed.get(category, 0) <= 0:
            effective[category] = "not_run"
            unbacked.append(category)
    if unbacked:
        reasons.append("vision-categories-scored-without-image-items:" + ",".join(sorted(unbacked)))

    missing = [c for c in categories if c not in scorecard.category_results]
    failed_gates = [
        c for c in hard_gates if effective.get(c, "not_run") in ("fail", "not_run", "blocked")
    ]
    if failed_gates:
        return "REJECTED", reasons + [
            f"hard-gate:{c}:{effective.get(c, 'not_run')}" for c in failed_gates
        ]
    if missing:
        reasons.append(f"categories-missing:{len(missing)}")
        return "HOLD", reasons
    if unbacked:
        return "HOLD", reasons
    failed = [c for c, s in effective.items() if s == "fail"]
    if failed:
        return "REJECTED", [f"category-failed:{c}" for c in sorted(failed)]
    for metric in (
        "model_load_time",
        "time_to_first_token",
        "latency_p50_p95_p99",
        "peak_gpu_memory",
    ):
        if metric not in scorecard.operational:
            reasons.append(f"operational-missing:{metric}")
    if reasons:
        return "HOLD", reasons
    if scorecard.successful_response_rate is None:
        return "HOLD", ["successful-response-rate-not-computed"]
    if scorecard.evaluation_track == "post_trained_suitability":
        return "HOLD", [
            "post-trained-suitability-track: informs deployment suitability, "
            "never selects a base for SFT"
        ]
    return "SELECTED_FOR_SFT", []


def compare_candidates(
    scorecards: list[CandidateScorecard],
    manifest: dict[str, Any],
) -> dict[str, Any]:
    """The bake-off comparison for ONE track.

    Refuses mixed-stage comparisons. Selection (when any candidate
    reaches SELECTED_FOR_SFT) ranks by ``cost_per_successful_response``
    — never by raw tokens/second — and only among selected candidates.
    """
    if not scorecards:
        raise ValueError("no scorecards to compare")
    tracks = {s.evaluation_track for s in scorecards}
    stages = {s.training_stage for s in scorecards}
    if len(tracks) > 1 or len(stages) > 1:
        raise ValueError(
            f"mixed-stage comparison refused: stages={sorted(stages)} tracks={sorted(tracks)} — "
            "a base model is never compared against a post-trained checkpoint "
            "as though they represent the same training stage"
        )

    rows = []
    for scorecard in scorecards:
        outcome, reasons = evaluate_candidate(scorecard, manifest)
        rows.append(
            {
                "candidateSlug": scorecard.candidate_slug,
                "precision": scorecard.precision,
                "outcome": outcome,
                "reasons": reasons,
                "scorecardDigest": scorecard.digest(),
                "costPerSuccessfulResponse": scorecard.cost_per_successful_response,
            }
        )

    selected = [
        r
        for r in rows
        if r["outcome"] == "SELECTED_FOR_SFT" and r["costPerSuccessfulResponse"] is not None
    ]
    winner = (
        min(selected, key=lambda r: float(r["costPerSuccessfulResponse"]))  # type: ignore[arg-type]
        if selected
        else None
    )
    return {
        "suiteVersion": manifest["suiteVersion"],
        "suiteDigest": suite_digest(manifest),
        "track": scorecards[0].evaluation_track,
        "trainingStage": scorecards[0].training_stage,
        "selectionMetric": "cost_per_successful_response",
        "candidates": rows,
        "winner": None if winner is None else winner["candidateSlug"],
        "winnerNote": (
            None
            if winner is not None
            else "no candidate reached SELECTED_FOR_SFT with real execution; no winner is declared"
        ),
    }
