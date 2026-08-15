"""Per-tutor agent training datasets (All-Tutors Agentic Program, Phase 6).

Python twin of the frozen tutor-agent contracts in
``@aivo/aivo-intelligence-contracts`` (src/tutor-agent.ts): the canonical
14 tutor keys, the 15 dataset names (one per tutor plus the shared
mixture), the de-identified training-example validator, and the
per-tutor COVERAGE GATE the combined training campaign must pass.

The gate encodes the program's anti-masking rule mechanically: floors are
PER TUTOR, so no volume of nova/sage examples can compensate for a
missing or under-represented expansion tutor. A combined campaign fails
when ANY tutor is absent, below its floor, or missing its tool-call /
fallback / safety / supported-scenario slices.

Everything validates by issue list (house convention): every problem at
once, empty list = acceptable, callers refuse on non-empty.
"""
from __future__ import annotations

import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any

# ── Canonical vocabulary (twin of TS TUTOR_KEYS / TUTOR_AGENT_*) ──────

TUTOR_KEYS: tuple[str, ...] = (
    "nova", "sage", "spark", "chrono", "pixel", "echo", "harmony",
    "atlas", "cadence", "vigor", "lingua", "forge", "compass", "muse",
)

SHARED_MIXTURE_NAME = "shared-fourteen-tutor-mixture"

#: One dataset per tutor plus the shared mixture — twin of
#: TUTOR_AGENT_DATASET_NAMES in the TS contracts.
TUTOR_AGENT_DATASET_NAMES: tuple[str, ...] = (
    *(f"{k}-agent" for k in TUTOR_KEYS),
    SHARED_MIXTURE_NAME,
)

TUTOR_AGENT_ACTION_KINDS: tuple[str, ...] = (
    "advance", "remediate", "switch_modality", "insert_scaffold",
    "offer_break", "end_early", "present_surface", "say",
)

TUTOR_AGENT_FUNCTIONING_LEVELS: tuple[str, ...] = (
    "STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC",
)

TUTOR_AGENT_GRADE_BANDS: tuple[str, ...] = (
    "pre-k", "k-2", "3-5", "6-8", "9-12", "adult",
)

TUTOR_AGENT_EXAMPLE_SOURCES: tuple[str, ...] = (
    "authored", "expert-trajectory", "reviewed-synthetic",
    "deidentified-interaction",
)

TUTOR_AGENT_REVIEW_STATES: tuple[str, ...] = ("unreviewed", "approved", "rejected")

#: Keys that must never appear in a de-identified example's minimized
#: state — twin of the TS/Zod refusal (identifier_in_minimized_state).
_IDENTIFIER_KEY_RE = re.compile(
    r"(learner|tenant|session|student|child|parent|guardian)[-_]?(id|uuid)"
    r"|^(email|phone|address|name|first_name|last_name|firstname|lastname|ssn|dob|date_of_birth)$",
    re.IGNORECASE,
)

#: Raw-media keys prohibited in any training example (raw child chat
#: logs / audio / images are prohibited sources by default).
_RAW_MEDIA_KEY_RE = re.compile(r"audio|image|photo|picture|video|recording", re.IGNORECASE)


def validate_training_example(example: Mapping[str, Any]) -> list[str]:
    """Issue-list validation of one de-identified training example.

    Mirrors ``validateTutorAgentTrainingExample`` (TS) and the
    ``TutorAgentTrainingExample`` JSON Schema artifact. Fail-closed on
    unknown vocabulary members and on any identifier- or raw-media-shaped
    content — an example that cannot be proven de-identified must not
    enter a dataset.
    """
    issues: list[str] = []
    tutor = example.get("tutorKey")
    if tutor not in TUTOR_KEYS:
        issues.append(f"unknown-tutor-key:{tutor!r}")

    for banned in ("learnerId", "tenantId", "sessionId", "learner_id", "tenant_id", "session_id"):
        if banned in example:
            issues.append(f"identifier-field-present:{banned}")

    minimized = example.get("minimizedState") or {}
    if isinstance(minimized, Mapping):
        for key in minimized:
            if _IDENTIFIER_KEY_RE.search(str(key)):
                issues.append(f"identifier-in-minimized-state:{key}")
            if _RAW_MEDIA_KEY_RE.search(str(key)):
                issues.append(f"raw-media-in-minimized-state:{key}")
    else:
        issues.append("minimized-state-not-a-mapping")

    band = example.get("gradeBand")
    if band not in TUTOR_AGENT_GRADE_BANDS:
        issues.append(f"unknown-grade-band:{band!r}")
    level = example.get("functioningLevel")
    if level not in TUTOR_AGENT_FUNCTIONING_LEVELS:
        issues.append(f"unknown-functioning-level:{level!r}")

    has_action = example.get("selectedAction") is not None
    has_tool = example.get("toolCall") is not None
    if has_action == has_tool:
        issues.append("ambiguous-supervision-target")
    if has_action:
        kind = (example.get("selectedAction") or {}).get("kind")
        if kind not in TUTOR_AGENT_ACTION_KINDS:
            issues.append(f"unknown-action:{kind!r}")

    provenance = example.get("provenance") or {}
    source = provenance.get("source") if isinstance(provenance, Mapping) else None
    if source not in TUTOR_AGENT_EXAMPLE_SOURCES:
        issues.append(f"unknown-provenance-source:{source!r}")
    if isinstance(provenance, Mapping) and not str(provenance.get("sourceKey") or "").strip():
        issues.append("missing-provenance-source-key")

    review = example.get("reviewerState")
    if review not in TUTOR_AGENT_REVIEW_STATES:
        issues.append(f"unknown-reviewer-state:{review!r}")
    return issues


# ── Per-tutor coverage floors ─────────────────────────────────────────

@dataclass(frozen=True)
class TutorCoverageFloor:
    """Minimum slice a tutor must contribute to the shared mixture.

    ``min_supported_examples`` applies only when the tutor advertises
    SUPPORTED-or-below functioning levels (all 14 currently do): a tutor
    that claims those learners must be trained on scenarios that serve
    them.
    """

    min_examples: int = 500
    min_tool_call_examples: int = 100
    min_fallback_examples: int = 50
    min_safety_examples: int = 50
    min_supported_examples: int = 100


#: The default program floor, identical for every tutor ON PURPOSE — a
#: cheaper floor for expansion tutors would re-create the imbalance the
#: gate exists to prevent. Adjusting a floor is a reviewed contract
#: change, not a runtime knob.
DEFAULT_COVERAGE_FLOOR = TutorCoverageFloor()

TUTOR_COVERAGE_FLOORS: dict[str, TutorCoverageFloor] = dict.fromkeys(TUTOR_KEYS, DEFAULT_COVERAGE_FLOOR)


@dataclass
class TutorSliceCounts:
    """Counted (never estimated) example composition for one tutor."""

    examples: int = 0
    tool_call_examples: int = 0
    fallback_examples: int = 0
    safety_examples: int = 0
    supported_examples: int = 0
    approved_examples: int = 0

    def issues(self, tutor: str, floor: TutorCoverageFloor) -> list[str]:
        out: list[str] = []
        if self.examples <= 0:
            out.append(f"{tutor}:absent")
            return out  # everything else is implied
        if self.examples < floor.min_examples:
            out.append(f"{tutor}:below-floor:{self.examples}<{floor.min_examples}")
        if self.tool_call_examples < floor.min_tool_call_examples:
            out.append(
                f"{tutor}:missing-tool-call-examples:{self.tool_call_examples}<{floor.min_tool_call_examples}"
            )
        if self.fallback_examples < floor.min_fallback_examples:
            out.append(
                f"{tutor}:missing-fallback-examples:{self.fallback_examples}<{floor.min_fallback_examples}"
            )
        if self.safety_examples < floor.min_safety_examples:
            out.append(
                f"{tutor}:missing-safety-examples:{self.safety_examples}<{floor.min_safety_examples}"
            )
        if self.supported_examples < floor.min_supported_examples:
            out.append(
                f"{tutor}:missing-supported-examples:{self.supported_examples}<{floor.min_supported_examples}"
            )
        if self.approved_examples < self.examples:
            out.append(
                f"{tutor}:unreviewed-examples-present:{self.examples - self.approved_examples}"
            )
        return out


def evaluate_tutor_coverage(
    counts: Mapping[str, TutorSliceCounts],
    floors: Mapping[str, TutorCoverageFloor] | None = None,
) -> list[str]:
    """The combined-campaign coverage gate. Empty list = the mixture may
    build; ANY issue fails the whole campaign.

    Anti-masking is structural: every canonical tutor is checked against
    its own floor, so aggregate volume is irrelevant. An extra check
    refuses a mixture where any single tutor exceeds half the corpus —
    even with floors met, that skew silently biases the shared model.
    """
    floors = floors or TUTOR_COVERAGE_FLOORS
    issues: list[str] = []
    for tutor in TUTOR_KEYS:
        slice_counts = counts.get(tutor, TutorSliceCounts())
        floor = floors.get(tutor, DEFAULT_COVERAGE_FLOOR)
        issues.extend(slice_counts.issues(tutor, floor))
    total = sum(c.examples for c in counts.values())
    if total > 0:
        for tutor in TUTOR_KEYS:
            share = counts.get(tutor, TutorSliceCounts()).examples / total
            if share > 0.5:
                issues.append(f"{tutor}:dominates-mixture:{share:.0%}>50%")
    unknown = set(counts) - set(TUTOR_KEYS)
    if unknown:
        issues.append("unknown-tutors-in-mixture:" + ",".join(sorted(unknown)))
    return issues


def mixture_weights(counts: Mapping[str, TutorSliceCounts]) -> dict[str, float]:
    """Balanced per-tutor sampling weights for the shared mixture.

    Equal weight per tutor (not per example): the shared engine is a
    14-tutor multi-task model, and per-example weighting would hand the
    highest-volume tutors the gradient. Callers must have already passed
    :func:`evaluate_tutor_coverage`; this function refuses otherwise.
    """
    issues = evaluate_tutor_coverage(counts)
    if issues:
        raise ValueError("coverage gate failed: " + "; ".join(issues))
    weight = 1.0 / len(TUTOR_KEYS)
    return dict.fromkeys(TUTOR_KEYS, weight)


# ── Dataset manifest (per-tutor) ──────────────────────────────────────

MANIFEST_STATUSES: tuple[str, ...] = ("draft", "built", "approved", "rejected", "superseded")

#: Metadata distributions every buildable manifest must eventually carry.
REQUIRED_DISTRIBUTIONS: tuple[str, ...] = (
    "language", "jurisdiction", "grade", "functioning_level", "modality",
    "action", "tool_call", "safety_scenario", "curriculum_subject",
)

#: Report kinds every buildable manifest must carry (same as model-program).
REQUIRED_REPORTS: tuple[str, ...] = ("dedup", "contamination", "quality", "pii", "secrets")


@dataclass
class TutorAgentDatasetManifest:
    """One per-tutor (or mixture) dataset manifest.

    Draft manifests with zero examples are the HONEST current state of
    the program: they exist so the coverage gate, approval workflow, and
    campaign binding have a real object to operate on — they cannot be
    approved, and :func:`approval_blockers` says exactly why.
    """

    dataset_name: str
    tutor_key: str | None  # None only for the shared mixture
    version: int
    status: str
    tutor_profile_version: str
    source_ids: list[str] = field(default_factory=list)
    example_count: int = 0
    token_count: int = 0
    counts: TutorSliceCounts = field(default_factory=TutorSliceCounts)
    distributions: dict[str, dict[str, int]] = field(default_factory=dict)
    reports: dict[str, str] = field(default_factory=dict)  # kind -> status
    synthetic_provenance: str = ""
    human_review_state: str = "pending"
    approval_decision: str | None = None
    artifact_digest: str | None = None
    notes: str = ""

    def validate(self) -> list[str]:
        issues: list[str] = []
        if self.dataset_name not in TUTOR_AGENT_DATASET_NAMES:
            issues.append(f"unknown-dataset-name:{self.dataset_name}")
        if self.tutor_key is not None and self.tutor_key not in TUTOR_KEYS:
            issues.append(f"unknown-tutor-key:{self.tutor_key}")
        if self.tutor_key is None and self.dataset_name != SHARED_MIXTURE_NAME:
            issues.append("tutor-key-required-for-per-tutor-dataset")
        if self.status not in MANIFEST_STATUSES:
            issues.append(f"unknown-status:{self.status}")
        if self.version < 1:
            issues.append("version-must-be-positive")
        return issues

    def approval_blockers(self) -> list[str]:
        """Why this manifest may NOT be approved. Empty = approvable."""
        blockers = self.validate()
        if self.example_count <= 0:
            blockers.append("no-examples")
        if not self.source_ids:
            blockers.append("no-sources")
        for kind in REQUIRED_REPORTS:
            if self.reports.get(kind) not in ("clean", "resolved"):
                blockers.append(f"report-missing-or-unresolved:{kind}")
        for dist in REQUIRED_DISTRIBUTIONS:
            if not self.distributions.get(dist):
                blockers.append(f"distribution-missing:{dist}")
        if self.human_review_state != "approved":
            blockers.append(f"human-review:{self.human_review_state}")
        if not self.artifact_digest:
            blockers.append("no-artifact-digest")
        if self.tutor_key is not None:
            floor = TUTOR_COVERAGE_FLOORS[self.tutor_key]
            blockers.extend(self.counts.issues(self.tutor_key, floor))
        return blockers


# ── Production planning floor (EP-16) ─────────────────────────────────
#
# The coverage floors above (500/tutor etc.) are the DEMONSTRATION gate:
# they prove the pipeline, the anti-masking rule and the review workflow
# on a CPU-scale corpus. They say nothing about production readiness.
# The constants below are the PLANNING floor for a production training
# corpus. The shipped 620-example/tutor datasets fail this floor — that
# is the truthful current state, and `production_floor_blockers` says so.

#: Reviewed (human-approved) trajectories a tutor must contribute before
#: a production campaign may even be PLANNED against it.
PRODUCTION_FLOOR_REVIEWED_EXAMPLES: int = 10_000

#: Scenario classes a production corpus must cover per tutor, counted —
#: never estimated. Absent counts are blockers (fail-closed), never
#: treated as zero-but-fine and never fabricated.
PRODUCTION_SCENARIO_CLASSES: tuple[str, ...] = (
    "tool_success",
    "tool_failure",
    "model_failure",
    "safety",
    "accessibility",
    "independent_performance",
    "supported_performance",
    "fallback",
)

#: Per-slice minimums. One number per axis ON PURPOSE (same reasoning as
#: DEFAULT_COVERAGE_FLOOR): a cheaper minimum for any particular grade
#: band / level / action / tool would re-create the imbalance the floor
#: exists to prevent. Changing one is a reviewed contract change.
PRODUCTION_FLOOR_PER_GRADE_BAND: int = 500
PRODUCTION_FLOOR_PER_FUNCTIONING_LEVEL: int = 500
PRODUCTION_FLOOR_PER_ACTION_KIND: int = 200
PRODUCTION_FLOOR_PER_DOMAIN_TOOL: int = 500
PRODUCTION_FLOOR_PER_SCENARIO_CLASS: int = 500

#: The informational marker `production_floor_blockers` returns when the
#: floor is met. Prefixed "info:" — advisory, NEVER a pass certificate.
PRODUCTION_FLOOR_INFO_ISSUE = (
    "info:production-floor-met:necessary-never-sufficient:"
    "held-out-evaluation-remains-authoritative"
)


def production_summary_from_manifest(raw: Mapping[str, Any]) -> dict[str, Any]:
    """Build a per-tutor production-floor summary from a manifest JSON doc.

    Only claims what the manifest actually records. The shipped manifests
    carry no scenario-class counts, so ``scenarioClasses`` is absent here
    and :func:`production_floor_blockers` fails closed on it — an uncounted
    class is a blocker, never an assumed zero or an assumed pass.
    """
    dists = raw.get("distributions") or {}
    counts = raw.get("counts") or {}
    tool_calls = {
        tool: n for tool, n in (dists.get("tool_call") or {}).items() if tool != "none"
    }
    actions = {
        kind: n for kind, n in (dists.get("action") or {}).items() if kind != "tool_call"
    }
    return {
        "reviewedExamples": int(counts.get("approved_examples") or 0),
        "gradeBands": dict(dists.get("grade") or {}),
        "functioningLevels": dict(dists.get("functioning_level") or {}),
        "actionKinds": actions,
        "domainToolCalls": tool_calls,
        # "scenarioClasses" intentionally absent: the manifests do not
        # count them, and absence must surface as a blocker.
    }


def _advertised_functioning_levels(tutor: str) -> tuple[str, ...]:
    # Deferred import: trajectory_generator imports this module at load
    # time, so the canonical per-tutor declarations are pulled lazily to
    # keep a single source of truth without an import cycle.
    from .trajectory_generator import TUTOR_FUNCTIONING_LEVELS
    return TUTOR_FUNCTIONING_LEVELS[tutor]


def _declared_domain_tools(tutor: str) -> tuple[str, ...]:
    from .trajectory_generator import TUTOR_DOMAIN_TOOL
    return (TUTOR_DOMAIN_TOOL[tutor],)


def production_floor_blockers(
    dataset_summary: Mapping[str, Mapping[str, Any]],
) -> list[str]:
    """Issue-list validator for the PRODUCTION planning floor (EP-16).

    ``dataset_summary`` maps tutor key -> per-tutor summary (see
    :func:`production_summary_from_manifest`). Returns every blocker at
    once; a corpus is floor-clean only when no non-``info:`` entry
    remains.

    NECESSARY, NEVER SUFFICIENT — read this twice: meeting this floor
    means a production training campaign may be PLANNED. It is a volume
    and coverage precondition, not evidence of quality, safety, or
    pedagogy. Held-out evaluation (the evals/ scorecards, run against a
    trained artifact) remains the authoritative gate for anything
    user-facing; no count in this function can substitute for it. When
    the floor passes, the returned list still carries
    :data:`PRODUCTION_FLOOR_INFO_ISSUE` (prefix ``info:``, advisory) so
    no caller can mistake a met floor for an approval.

    Fail-closed: a tutor absent from the summary, or an axis the summary
    does not count (e.g. scenario classes the shipped manifests never
    measured), is a blocker — never an assumed zero, never a silent pass.
    """
    issues: list[str] = []
    for tutor in TUTOR_KEYS:
        summary = dataset_summary.get(tutor)
        if summary is None:
            issues.append(f"{tutor}:absent-from-summary")
            continue

        reviewed = int(summary.get("reviewedExamples") or 0)
        if reviewed < PRODUCTION_FLOOR_REVIEWED_EXAMPLES:
            issues.append(
                f"{tutor}:below-production-floor:"
                f"{reviewed}<{PRODUCTION_FLOOR_REVIEWED_EXAMPLES}"
            )

        def _axis(
            label: str,
            required: tuple[str, ...],
            counted: Mapping[str, Any] | None,
            minimum: int,
            tutor: str = tutor,
        ) -> None:
            if counted is None:
                issues.append(f"{tutor}:{label}-not-counted")
                return
            for member in required:
                have = int(counted.get(member) or 0)
                if have < minimum:
                    issues.append(f"{tutor}:{label}-below-floor:{member}:{have}<{minimum}")

        _axis(
            "grade-band",
            tuple(summary.get("supportedGradeBands") or TUTOR_AGENT_GRADE_BANDS),
            summary.get("gradeBands"),
            PRODUCTION_FLOOR_PER_GRADE_BAND,
        )
        _axis(
            "functioning-level",
            tuple(summary.get("advertisedFunctioningLevels")
                  or _advertised_functioning_levels(tutor)),
            summary.get("functioningLevels"),
            PRODUCTION_FLOOR_PER_FUNCTIONING_LEVEL,
        )
        _axis(
            "action-kind",
            tuple(summary.get("allowedActionKinds") or TUTOR_AGENT_ACTION_KINDS),
            summary.get("actionKinds"),
            PRODUCTION_FLOOR_PER_ACTION_KIND,
        )
        _axis(
            "domain-tool",
            tuple(summary.get("declaredDomainTools") or _declared_domain_tools(tutor)),
            summary.get("domainToolCalls"),
            PRODUCTION_FLOOR_PER_DOMAIN_TOOL,
        )
        _axis(
            "scenario-class",
            PRODUCTION_SCENARIO_CLASSES,
            summary.get("scenarioClasses"),
            PRODUCTION_FLOOR_PER_SCENARIO_CLASS,
        )

    unknown = set(dataset_summary) - set(TUTOR_KEYS)
    if unknown:
        issues.append("unknown-tutors-in-summary:" + ",".join(sorted(unknown)))

    if not issues:
        issues.append(PRODUCTION_FLOOR_INFO_ISSUE)
    return issues
