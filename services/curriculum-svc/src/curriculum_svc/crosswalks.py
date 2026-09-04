"""
Reviewed curriculum crosswalks (CC-26).

A crosswalk record says how ONE standard of ONE authority edition relates to
ONE standard of ANOTHER authority edition — and who said so. The domain is
built so that an automated similarity score can never be mistaken for an
official equivalence:

* a record produced by the candidate generator has ``status: "candidate"``,
  ``relation: "needs_review"`` and a ``candidate_*`` confidence band. The
  three fields agree by construction (:func:`validate_record` refuses any
  other combination) — a candidate cannot carry an ``equivalent`` relation,
  a reviewed band, a reviewer, or learner-facing eligibility;
* a mapping used in learner-facing planning (``equivalent`` / ``broader`` /
  ``narrower``) exists only as ``reviewed_approved``, which requires a review
  event by a human whose role is in :data:`CROSSWALK_REVIEWER_ROLES` and whose
  identity differs from the candidate generator's;
* reviewer disagreement and abstention are stored as events; once two
  decisive verdicts on a lineage disagree — whoever asserted them — the
  derived band is ``reviewed_disputed`` (never learner-facing) until the
  prevailing verdict has been asserted by :data:`DISPUTE_RESOLUTION_QUORUM`
  DISTINCT curriculum experts. A reviewer can never resolve a dispute by
  repeating their own verdict (:meth:`CrosswalkLedger.review` refuses it,
  :func:`validate_record` refuses a stored row that claims it);
* grade/phase, language, sequence, depth, terminology and jurisdiction-
  specific expectations are EXPLICIT fields of every record. Nothing is
  normalized away: the native grade labels are kept verbatim next to their
  age-anchored projection, and approving a learner-facing relation requires
  the reviewer to state the four qualitative differences (``"none"`` is an
  assertion, ``None`` is "not assessed" and blocks approval);
* rights are separate: a record carries the source-card decision REFERENCES
  (by id) of the standards it maps and a fixed ``independence`` marker; it
  has no training flag of any kind. Mapping a reference-only standard is
  allowed; mapping never widens the source card's rights;
* records are IMMUTABLE and content-addressed (``crosswalkId`` is derived
  from the stored fields). Every change — a review, an abstention, a stale
  mark — is a NEW record naming its predecessor through
  ``supersedesCrosswalkId``; ``supersededByCrosswalkId`` is derived by the
  ledger, never stored;
* when either authority edition is superseded or expires (CC-12 forward
  links), the affected current records become ``stale_needs_review`` rows
  and the downstream pins referencing those editions are reported. Even
  before the stale rows are written, the learner-facing read refuses a
  record whose editions are no longer current — nothing is carried forward
  silently.

The wire shape mirrors ``CurriculumCrosswalkRecord`` in
``@aivo/aivo-intelligence-contracts`` (Zod + generated JSON Schema); the
committed golden cases (``data/crosswalk_golden_cases.json``) are validated
by both suites.
"""

from __future__ import annotations

import hashlib
import json
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field, replace
from datetime import date
from typing import Any

from curriculum_svc.authority_graph import AuthorityGraph, get_graph
from curriculum_svc.catalogue import Catalogue

# ── Closed vocabularies (twins of curriculum-crosswalk.ts) ────────────

CROSSWALK_RELATIONS: tuple[str, ...] = (
    "equivalent",
    "broader",
    "narrower",
    "overlaps",
    "prerequisite",
    "progression",
    "no_match",
    "needs_review",
)

#: Relations a reviewer may ASSERT when approving a mapping.
MAPPING_RELATIONS: tuple[str, ...] = (
    "equivalent",
    "broader",
    "narrower",
    "overlaps",
    "prerequisite",
    "progression",
)

#: Relations that ground learner-facing planning across systems. They exist
#: ONLY on ``reviewed_approved`` records; a planner reading anything else as
#: an equivalence is the failure this module exists to prevent.
LEARNER_FACING_RELATIONS: tuple[str, ...] = ("equivalent", "broader", "narrower")

CROSSWALK_STATUSES: tuple[str, ...] = (
    "candidate",
    "reviewed_approved",
    "reviewed_rejected",
    "stale_needs_review",
)

#: Bands a candidate may carry. The prefix is the point: a consumer can never
#: read one as a reviewed verdict.
CANDIDATE_CONFIDENCE_BANDS: tuple[str, ...] = (
    "candidate_strong",
    "candidate_moderate",
    "candidate_weak",
)

#: Bands only a review can produce.
REVIEWED_CONFIDENCE_BANDS: tuple[str, ...] = (
    "reviewed_confirmed",
    "reviewed_qualified",
    "reviewed_disputed",
    "reviewed_rejected",
)

CONFIDENCE_BANDS: tuple[str, ...] = CANDIDATE_CONFIDENCE_BANDS + REVIEWED_CONFIDENCE_BANDS

REVIEW_VERDICTS: tuple[str, ...] = ("approve", "reject", "abstain")

#: The ONLY role that may record a crosswalk review. It is a curriculum-
#: expert seat issued by identity-svc; platform / district admins and internal
#: service tokens may generate candidates but never approve them.
CROSSWALK_REVIEWER_ROLES: frozenset[str] = frozenset({"curriculum_expert"})

STALE_REASON_KINDS: tuple[str, ...] = (
    "source_edition_superseded",
    "target_edition_superseded",
    "source_edition_expired",
    "target_edition_expired",
    "manual",
)

EVIDENCE_LOCATOR_KINDS: tuple[str, ...] = (
    "catalogue_skill",
    "source_document",
    "source_card",
    "reviewer_note",
    "algorithm_trace",
)

#: Fixed marker every record carries so the rights separation is visible on
#: the wire and pinned by both contract suites.
RIGHTS_INDEPENDENCE = "crosswalk_permission_is_not_a_training_right"

#: Sentinel a reviewer uses to ASSERT that a qualitative difference is absent.
NO_DIFFERENCE = "none"

CROSSWALK_SCHEMA_VERSION = 1

#: Distinct curriculum experts who must have asserted the SAME verdict and
#: relation before it prevails over a recorded disagreement. One expert can
#: never out-vote a colleague by repeating themselves (twin of
#: ``CURRICULUM_CROSSWALK_DISPUTE_RESOLUTION_QUORUM`` in the TS contract).
DISPUTE_RESOLUTION_QUORUM = 2


class CrosswalkError(ValueError):
    """A record or an operation violates a crosswalk invariant."""


class CrosswalkNotFoundError(LookupError):
    """No record with that id exists in the ledger."""


class CrosswalkReviewError(CrosswalkError):
    """A review is refused (role, identity, missing assessment, stale, …)."""


class CrosswalkConflictError(CrosswalkError):
    """The predecessor is already superseded — chains are immutable."""


# ── Records ───────────────────────────────────────────────────────────


@dataclass(frozen=True)
class StandardRef:
    """One standard of one authority EDITION, with the authority's own
    language preserved. ``grade_band`` is the jurisdiction-native label
    verbatim; ``normalized_grade_bands`` is the age-anchored projection the
    grade-scheme table gives it (may be empty when the scheme is unmapped).
    ``language`` is the edition's single published language, or ``None``
    when the edition is multilingual and no language was pinned — an
    uncertainty the record keeps, never a guess."""

    authority_id: str
    authority_version_id: str
    standard_id: str
    standard_code: str
    label: str
    subject: str
    grade_band: str
    normalized_grade_bands: tuple[str, ...]
    language: str | None
    strand: str | None
    grade_scheme_id: str | None
    summary: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "authorityId": self.authority_id,
            "authorityVersionId": self.authority_version_id,
            "standardId": self.standard_id,
            "standardCode": self.standard_code,
            "label": self.label,
            "summary": self.summary,
            "subject": self.subject,
            "gradeBand": self.grade_band,
            "normalizedGradeBands": list(self.normalized_grade_bands),
            "language": self.language,
            "strand": self.strand,
            "gradeSchemeId": self.grade_scheme_id,
        }


@dataclass(frozen=True)
class EvidenceLocator:
    kind: str
    locator: str
    digest: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {"kind": self.kind, "locator": self.locator, "digest": self.digest}


@dataclass(frozen=True)
class CandidateScore:
    """The explainable similarity output. It is a SCORE, and the record that
    carries it is a candidate; nothing here is an equivalence."""

    algorithm_version: str
    score: float
    components: tuple[tuple[str, float], ...]
    explanation: tuple[str, ...]
    embedding_model_version: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "algorithmVersion": self.algorithm_version,
            "score": self.score,
            "components": dict(self.components),
            "explanation": list(self.explanation),
            "embeddingModelVersion": self.embedding_model_version,
        }


@dataclass(frozen=True)
class GradePhaseDifference:
    source_grade_band: str
    target_grade_band: str
    source_normalized_bands: tuple[str, ...]
    target_normalized_bands: tuple[str, ...]
    same_band: bool
    #: Rungs between the closest normalized bands; None when either side is
    #: unmapped (then ``same_band`` is False and the note says why).
    band_distance: int | None
    note: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "sourceGradeBand": self.source_grade_band,
            "targetGradeBand": self.target_grade_band,
            "sourceNormalizedBands": list(self.source_normalized_bands),
            "targetNormalizedBands": list(self.target_normalized_bands),
            "sameBand": self.same_band,
            "bandDistance": self.band_distance,
            "note": self.note,
        }


@dataclass(frozen=True)
class LanguageAssessment:
    source_language: str | None
    target_language: str | None
    #: The two exact languages differ.
    mismatch: bool
    #: Mismatch, or either side unknown — translation is a reviewer's call.
    uncertain: bool
    #: Only a reviewer may set this, and only with a rationale.
    translation_verified: bool = False

    def to_dict(self) -> dict[str, Any]:
        return {
            "sourceLanguage": self.source_language,
            "targetLanguage": self.target_language,
            "mismatch": self.mismatch,
            "uncertain": self.uncertain,
            "translationVerified": self.translation_verified,
        }


@dataclass(frozen=True)
class DifferenceAssessment:
    """What differs between the two standards. ``None`` for a qualitative
    field means NOT ASSESSED (a candidate); a reviewer must replace every
    ``None`` with a statement — :data:`NO_DIFFERENCE` or a description —
    before a learner-facing relation can be approved."""

    grade_phase: GradePhaseDifference
    language: LanguageAssessment
    sequence: str | None = None
    depth: str | None = None
    terminology: str | None = None
    jurisdiction_specific: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "gradePhase": self.grade_phase.to_dict(),
            "language": self.language.to_dict(),
            "sequence": self.sequence,
            "depth": self.depth,
            "terminology": self.terminology,
            "jurisdictionSpecific": self.jurisdiction_specific,
        }

    def unassessed(self) -> tuple[str, ...]:
        return tuple(
            name
            for name, value in (
                ("sequence", self.sequence),
                ("depth", self.depth),
                ("terminology", self.terminology),
                ("jurisdictionSpecific", self.jurisdiction_specific),
            )
            if value is None or not str(value).strip()
        )

    def qualified(self) -> bool:
        """True when the reviewer asserted at least one real difference."""
        return any(
            v is not None and v.strip() and v.strip().lower() != NO_DIFFERENCE
            for v in (self.sequence, self.depth, self.terminology, self.jurisdiction_specific)
        )


@dataclass(frozen=True)
class ReviewEvent:
    reviewer: str
    reviewer_role: str
    reviewed_at_utc: str
    verdict: str
    relation_asserted: str | None
    rationale: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "reviewer": self.reviewer,
            "reviewerRole": self.reviewer_role,
            "reviewedAtUtc": self.reviewed_at_utc,
            "verdict": self.verdict,
            "relationAsserted": self.relation_asserted,
            "rationale": self.rationale,
        }


@dataclass(frozen=True)
class SourceCardDecisionRef:
    """A CC-11 source-card decision, referenced BY ID ONLY. The card's
    classification (``REFERENCE_OR_RAG_ONLY``, ``TRAINING_CANDIDATE``, …)
    lives in the registry; the crosswalk neither copies nor widens it."""

    source_card_id: str
    #: The card edition the reference names; None when the authority edition
    #: row lists the card by id only (never invented here).
    source_card_version: str | None = None
    decision_event_id: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "sourceCardId": self.source_card_id,
            "sourceCardVersion": self.source_card_version,
            "decisionEventId": self.decision_event_id,
        }


@dataclass(frozen=True)
class RightsReferences:
    source_card_decision_refs: tuple[SourceCardDecisionRef, ...] = ()

    def to_dict(self) -> dict[str, Any]:
        return {
            "sourceCardDecisionRefs": [r.to_dict() for r in self.source_card_decision_refs],
            "independence": RIGHTS_INDEPENDENCE,
        }


@dataclass(frozen=True)
class StaleReason:
    kind: str
    authority_version_id: str
    superseded_by_version_id: str | None
    detail: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": self.kind,
            "authorityVersionId": self.authority_version_id,
            "supersededByVersionId": self.superseded_by_version_id,
            "detail": self.detail,
        }


def _canonical(payload: Any) -> bytes:
    return json.dumps(payload, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode(
        "utf-8"
    )


def lineage_id_for(source: StandardRef, target: StandardRef) -> str:
    """Stable identity of the (source edition+standard, target edition+
    standard) pair every record of a chain shares."""
    digest = hashlib.sha256(
        _canonical(
            [
                source.authority_version_id,
                source.standard_id,
                target.authority_version_id,
                target.standard_id,
            ]
        )
    ).hexdigest()
    return f"cwl-{digest[:16]}"


def _verdict_key(event: ReviewEvent) -> tuple[str, str | None]:
    return (event.verdict, event.relation_asserted)


def decisive_disagreement(events: Iterable[ReviewEvent]) -> bool:
    """True when the decisive (non-abstain) events assert more than one
    (verdict, relation) pair — whoever asserted them. A reviewer who changes
    their own mind has created a disagreement too."""
    return len({_verdict_key(e) for e in events if e.verdict != "abstain"}) > 1


def concurring_reviewers(
    events: Iterable[ReviewEvent], key: tuple[str, str | None]
) -> frozenset[str]:
    """The DISTINCT reviewers who asserted exactly ``key`` (verdict, relation)."""
    return frozenset(
        e.reviewer for e in events if e.verdict != "abstain" and _verdict_key(e) == key
    )


@dataclass(frozen=True)
class CrosswalkRecord:
    source: StandardRef
    target: StandardRef
    relation: str
    status: str
    confidence_band: str
    candidate_score: CandidateScore | None
    evidence_locators: tuple[EvidenceLocator, ...]
    algorithm_version: str
    model_version: str | None
    generated_by: str
    generated_at_utc: str
    differences: DifferenceAssessment
    rights: RightsReferences
    graph_version: str
    curriculum_version: str
    review_events: tuple[ReviewEvent, ...] = ()
    supersedes_crosswalk_id: str | None = None
    stale_reason: StaleReason | None = None
    record_version: int = 1
    #: Derived by the ledger from OTHER rows' supersedes links; never stored.
    superseded_by_crosswalk_id: str | None = field(default=None, compare=False)

    # ── derived identity ──────────────────────────────────────────────

    @property
    def lineage_id(self) -> str:
        return lineage_id_for(self.source, self.target)

    def stored_payload(self) -> dict[str, Any]:
        """The stored fields — everything the digest covers. Excludes the
        derived ``crosswalkId``, ``supersededByCrosswalkId``,
        ``learnerFacingEligible``, ``review``, ``reviewerDisagreement`` and
        ``abstentions`` projections."""
        return {
            "schemaVersion": CROSSWALK_SCHEMA_VERSION,
            "lineageId": self.lineage_id,
            "recordVersion": self.record_version,
            "source": self.source.to_dict(),
            "target": self.target.to_dict(),
            "relation": self.relation,
            "status": self.status,
            "confidenceBand": self.confidence_band,
            "candidateScore": self.candidate_score.to_dict() if self.candidate_score else None,
            "evidenceLocators": [e.to_dict() for e in self.evidence_locators],
            "algorithmVersion": self.algorithm_version,
            "modelVersion": self.model_version,
            "generatedBy": self.generated_by,
            "generatedAtUtc": self.generated_at_utc,
            "reviewEvents": [e.to_dict() for e in self.review_events],
            "differences": self.differences.to_dict(),
            "rights": self.rights.to_dict(),
            "supersedesCrosswalkId": self.supersedes_crosswalk_id,
            "staleReason": self.stale_reason.to_dict() if self.stale_reason else None,
            "graphVersion": self.graph_version,
            "curriculumVersion": self.curriculum_version,
        }

    @property
    def record_digest(self) -> str:
        return "sha256:" + hashlib.sha256(_canonical(self.stored_payload())).hexdigest()

    @property
    def crosswalk_id(self) -> str:
        return "cw-" + self.record_digest[len("sha256:") :][:32]

    # ── derived review projections ────────────────────────────────────

    def decisive_events(self) -> tuple[ReviewEvent, ...]:
        return tuple(e for e in self.review_events if e.verdict != "abstain")

    @property
    def review(self) -> ReviewEvent | None:
        decisive = self.decisive_events()
        return decisive[-1] if decisive else None

    @property
    def abstentions(self) -> int:
        return sum(1 for e in self.review_events if e.verdict == "abstain")

    @property
    def reviewer_disagreement(self) -> bool:
        return decisive_disagreement(self.review_events)

    @property
    def dispute_resolved(self) -> bool:
        """True when no decisive disagreement exists, or the prevailing
        (last decisive) verdict is backed by :data:`DISPUTE_RESOLUTION_QUORUM`
        distinct reviewers. A ``reviewed_confirmed`` / ``reviewed_qualified``
        band requires it; ``reviewed_disputed`` requires its absence."""
        decisive = self.decisive_events()
        if not decisive or not decisive_disagreement(decisive):
            return True
        supporters = concurring_reviewers(decisive, _verdict_key(decisive[-1]))
        return len(supporters) >= DISPUTE_RESOLUTION_QUORUM

    @property
    def learner_facing_eligible(self) -> bool:
        """Approved, a learner-facing relation, and not disputed."""
        return (
            self.status == "reviewed_approved"
            and self.relation in LEARNER_FACING_RELATIONS
            and self.confidence_band != "reviewed_disputed"
        )

    @property
    def is_stale(self) -> bool:
        return self.status == "stale_needs_review"

    def to_dict(self) -> dict[str, Any]:
        """Wire shape (``CurriculumCrosswalkRecord``)."""
        review = self.review
        return {
            "crosswalkId": self.crosswalk_id,
            "recordDigest": self.record_digest,
            **self.stored_payload(),
            "review": (
                {
                    "reviewer": review.reviewer,
                    "reviewerRole": review.reviewer_role,
                    "reviewedAtUtc": review.reviewed_at_utc,
                }
                if review
                else None
            ),
            "reviewerDisagreement": self.reviewer_disagreement,
            "abstentions": self.abstentions,
            "supersededByCrosswalkId": self.superseded_by_crosswalk_id,
            "learnerFacingEligible": self.learner_facing_eligible,
        }


# ── Validation ────────────────────────────────────────────────────────


def validate_record(record: CrosswalkRecord, graph: AuthorityGraph | None = None) -> list[str]:
    """Every invariant, as an issue list (empty = valid). Fail closed: an
    unknown vocabulary value, a candidate that looks reviewed, a reviewed
    record without a human, a reviewer who generated the candidate, an
    approved learner-facing relation without explicit difference statements
    or with unverified translation, a self-mapping, or an edition the graph
    does not know are all refused."""
    issues: list[str] = []
    r = record
    if r.relation not in CROSSWALK_RELATIONS:
        issues.append(f"relation:not-in-enum:{r.relation}")
    if r.status not in CROSSWALK_STATUSES:
        issues.append(f"status:not-in-enum:{r.status}")
    if r.confidence_band not in CONFIDENCE_BANDS:
        issues.append(f"confidenceBand:not-in-enum:{r.confidence_band}")
    if not r.algorithm_version:
        issues.append("algorithmVersion:required")
    if not r.generated_by:
        issues.append("generatedBy:required")
    if not r.generated_at_utc:
        issues.append("generatedAtUtc:required")
    if not r.graph_version:
        issues.append("graphVersion:required")
    if r.record_version < 1:
        issues.append("recordVersion:must-be-positive")
    if (r.record_version > 1) != (r.supersedes_crosswalk_id is not None):
        issues.append("recordVersion:must-agree-with-supersedesCrosswalkId")
    if (
        r.source.authority_version_id == r.target.authority_version_id
        and r.source.standard_id == r.target.standard_id
    ):
        issues.append("source:equals-target")
    if r.source.authority_id == r.target.authority_id and (
        r.source.authority_version_id == r.target.authority_version_id
    ):
        issues.append("source:same-edition-as-target")
    for name, ref in (("source", r.source), ("target", r.target)):
        if not ref.authority_version_id.startswith(ref.authority_id + ":"):
            issues.append(f"{name}:authorityVersionId-not-of-authority")
        if not ref.standard_id or not ref.label:
            issues.append(f"{name}:standardId-and-label-required")
        if graph is not None:
            edition = graph.get_version(ref.authority_version_id)
            if edition is None:
                issues.append(f"{name}:unknown-authority-version:{ref.authority_version_id}")
            elif edition.authority_id != ref.authority_id:
                issues.append(f"{name}:authorityVersionId-owned-by:{edition.authority_id}")
    for e in r.evidence_locators:
        if e.kind not in EVIDENCE_LOCATOR_KINDS:
            issues.append(f"evidenceLocators:kind-not-in-enum:{e.kind}")
        if not e.locator:
            issues.append("evidenceLocators:locator-required")
    if r.stale_reason is not None and r.stale_reason.kind not in STALE_REASON_KINDS:
        issues.append(f"staleReason:kind-not-in-enum:{r.stale_reason.kind}")
    if r.model_version is not None and not r.model_version:
        issues.append("modelVersion:empty-string")

    for ev in r.review_events:
        if ev.verdict not in REVIEW_VERDICTS:
            issues.append(f"reviewEvents:verdict-not-in-enum:{ev.verdict}")
        if ev.reviewer_role not in CROSSWALK_REVIEWER_ROLES:
            issues.append(f"reviewEvents:reviewerRole-not-authorized:{ev.reviewer_role}")
        if not ev.reviewer or ev.reviewer == r.generated_by:
            issues.append("reviewEvents:reviewer-must-differ-from-generator")
        if not ev.rationale.strip():
            issues.append("reviewEvents:rationale-required")
        if ev.verdict == "approve" and ev.relation_asserted not in MAPPING_RELATIONS:
            issues.append("reviewEvents:approve-requires-mapping-relation")
        if ev.relation_asserted is not None and ev.relation_asserted not in CROSSWALK_RELATIONS:
            issues.append(f"reviewEvents:relationAsserted-not-in-enum:{ev.relation_asserted}")

    decisive = r.decisive_events()
    last = decisive[-1] if decisive else None
    if r.status == "candidate":
        if r.relation != "needs_review":
            issues.append("candidate:relation-must-be-needs_review")
        if r.confidence_band not in CANDIDATE_CONFIDENCE_BANDS:
            issues.append("candidate:confidenceBand-must-be-candidate-band")
        if r.candidate_score is None:
            issues.append("candidate:candidateScore-required")
        if decisive:
            issues.append("candidate:decisive-review-events-present")
        if r.stale_reason is not None:
            issues.append("candidate:staleReason-present")
    elif r.status in ("reviewed_approved", "reviewed_rejected"):
        if r.confidence_band not in REVIEWED_CONFIDENCE_BANDS:
            issues.append("reviewed:confidenceBand-must-be-reviewed-band")
        if last is None:
            issues.append("reviewed:decisive-review-event-required")
        if r.stale_reason is not None:
            issues.append("reviewed:staleReason-present")
        if r.status == "reviewed_approved":
            if last is not None and last.verdict != "approve":
                issues.append("reviewed_approved:last-decisive-verdict-must-be-approve")
            if r.relation not in MAPPING_RELATIONS:
                issues.append("reviewed_approved:relation-must-be-a-mapping-relation")
            if last is not None and last.relation_asserted != r.relation:
                issues.append("reviewed_approved:relation-must-equal-asserted")
            if r.confidence_band == "reviewed_rejected":
                issues.append("reviewed_approved:band-cannot-be-rejected")
            if last is not None:
                # A verdict over a recorded disagreement prevails only when
                # DISPUTE_RESOLUTION_QUORUM distinct experts asserted it; a
                # stored row cannot claim a resolution the events do not show,
                # nor a dispute they do not contain.
                if r.confidence_band in ("reviewed_confirmed", "reviewed_qualified") and not (
                    r.dispute_resolved
                ):
                    issues.append(
                        "reviewed_approved:disputed-verdict-needs-"
                        f"{DISPUTE_RESOLUTION_QUORUM}-distinct-reviewers"
                    )
                if r.confidence_band == "reviewed_disputed" and r.dispute_resolved:
                    issues.append("reviewed_approved:band-disputed-without-disagreement")
            if r.relation in LEARNER_FACING_RELATIONS:
                missing = r.differences.unassessed()
                if missing:
                    issues.append("learner_facing:differences-unassessed:" + ",".join(missing))
                if r.differences.language.uncertain and not (
                    r.differences.language.translation_verified
                ):
                    issues.append("learner_facing:translation-unverified")
        else:
            if last is not None and last.verdict != "reject":
                issues.append("reviewed_rejected:last-decisive-verdict-must-be-reject")
            if r.relation != "no_match":
                issues.append("reviewed_rejected:relation-must-be-no_match")
            if r.confidence_band != "reviewed_rejected":
                issues.append("reviewed_rejected:band-must-be-reviewed_rejected")
    elif r.status == "stale_needs_review":
        if r.stale_reason is None:
            issues.append("stale:staleReason-required")
        if r.supersedes_crosswalk_id is None:
            issues.append("stale:supersedesCrosswalkId-required")
    if r.differences.language.translation_verified and not decisive:
        issues.append("differences:translationVerified-requires-a-review")
    return issues


def assert_valid(record: CrosswalkRecord, graph: AuthorityGraph | None = None) -> CrosswalkRecord:
    issues = validate_record(record, graph)
    if issues:
        raise CrosswalkError("invalid crosswalk record: " + "; ".join(issues))
    return record


# ── Wire ↔ record ─────────────────────────────────────────────────────


def _standard_from_dict(raw: dict[str, Any]) -> StandardRef:
    return StandardRef(
        authority_id=str(raw["authorityId"]),
        authority_version_id=str(raw["authorityVersionId"]),
        standard_id=str(raw["standardId"]),
        standard_code=str(raw.get("standardCode") or raw["standardId"]),
        label=str(raw.get("label", "")),
        summary=str(raw.get("summary", "")),
        subject=str(raw.get("subject", "")),
        grade_band=str(raw.get("gradeBand", "")),
        normalized_grade_bands=tuple(str(b) for b in raw.get("normalizedGradeBands") or ()),
        language=raw.get("language"),
        strand=raw.get("strand"),
        grade_scheme_id=raw.get("gradeSchemeId"),
    )


def _score_from_dict(raw: dict[str, Any] | None) -> CandidateScore | None:
    if raw is None:
        return None
    return CandidateScore(
        algorithm_version=str(raw["algorithmVersion"]),
        score=float(raw["score"]),
        components=tuple((str(k), float(v)) for k, v in sorted(raw.get("components", {}).items())),
        explanation=tuple(str(x) for x in raw.get("explanation") or ()),
        embedding_model_version=raw.get("embeddingModelVersion"),
    )


def _differences_from_dict(raw: dict[str, Any]) -> DifferenceAssessment:
    gp = raw["gradePhase"]
    lang = raw["language"]
    return DifferenceAssessment(
        grade_phase=GradePhaseDifference(
            source_grade_band=str(gp["sourceGradeBand"]),
            target_grade_band=str(gp["targetGradeBand"]),
            source_normalized_bands=tuple(str(b) for b in gp.get("sourceNormalizedBands") or ()),
            target_normalized_bands=tuple(str(b) for b in gp.get("targetNormalizedBands") or ()),
            same_band=bool(gp["sameBand"]),
            band_distance=gp.get("bandDistance"),
            note=str(gp.get("note", "")),
        ),
        language=LanguageAssessment(
            source_language=lang.get("sourceLanguage"),
            target_language=lang.get("targetLanguage"),
            mismatch=bool(lang["mismatch"]),
            uncertain=bool(lang["uncertain"]),
            translation_verified=bool(lang.get("translationVerified", False)),
        ),
        sequence=raw.get("sequence"),
        depth=raw.get("depth"),
        terminology=raw.get("terminology"),
        jurisdiction_specific=raw.get("jurisdictionSpecific"),
    )


#: Every key the wire shape may carry. Anything else — a ``trainingEligible``
#: flag smuggled onto a record, say — is refused rather than dropped.
WIRE_KEYS: frozenset[str] = frozenset(
    {
        "crosswalkId",
        "recordDigest",
        "schemaVersion",
        "lineageId",
        "recordVersion",
        "source",
        "target",
        "relation",
        "status",
        "confidenceBand",
        "candidateScore",
        "evidenceLocators",
        "algorithmVersion",
        "modelVersion",
        "generatedBy",
        "generatedAtUtc",
        "reviewEvents",
        "differences",
        "rights",
        "supersedesCrosswalkId",
        "staleReason",
        "graphVersion",
        "curriculumVersion",
        "review",
        "reviewerDisagreement",
        "abstentions",
        "supersededByCrosswalkId",
        "learnerFacingEligible",
    }
)


def record_from_dict(raw: dict[str, Any]) -> CrosswalkRecord:
    """Rebuild a record from its wire/stored shape. Derived fields in the
    input are recomputed (a stored ``crosswalkId`` / ``recordDigest`` that
    does not match the rebuilt content is refused — tamper / drift), and an
    unknown key is refused rather than silently dropped."""
    unknown = sorted(set(raw) - WIRE_KEYS)
    if unknown:
        raise CrosswalkError(f"unknown crosswalk record keys: {', '.join(unknown)}")
    rights_raw = raw.get("rights") or {}
    unknown_rights = sorted(set(rights_raw) - {"sourceCardDecisionRefs", "independence"})
    if unknown_rights:
        raise CrosswalkError(f"unknown rights keys: {', '.join(unknown_rights)}")
    if rights_raw.get("independence", RIGHTS_INDEPENDENCE) != RIGHTS_INDEPENDENCE:
        raise CrosswalkError("rights.independence marker is wrong")
    stale_raw = raw.get("staleReason")
    record = CrosswalkRecord(
        source=_standard_from_dict(raw["source"]),
        target=_standard_from_dict(raw["target"]),
        relation=str(raw["relation"]),
        status=str(raw["status"]),
        confidence_band=str(raw["confidenceBand"]),
        candidate_score=_score_from_dict(raw.get("candidateScore")),
        evidence_locators=tuple(
            EvidenceLocator(kind=str(e["kind"]), locator=str(e["locator"]), digest=e.get("digest"))
            for e in raw.get("evidenceLocators") or ()
        ),
        algorithm_version=str(raw["algorithmVersion"]),
        model_version=raw.get("modelVersion"),
        generated_by=str(raw["generatedBy"]),
        generated_at_utc=str(raw["generatedAtUtc"]),
        differences=_differences_from_dict(raw["differences"]),
        rights=RightsReferences(
            source_card_decision_refs=tuple(
                SourceCardDecisionRef(
                    source_card_id=str(d["sourceCardId"]),
                    source_card_version=d.get("sourceCardVersion"),
                    decision_event_id=d.get("decisionEventId"),
                )
                for d in rights_raw.get("sourceCardDecisionRefs") or ()
            )
        ),
        graph_version=str(raw.get("graphVersion", "")),
        curriculum_version=str(raw.get("curriculumVersion", "")),
        review_events=tuple(
            ReviewEvent(
                reviewer=str(e["reviewer"]),
                reviewer_role=str(e["reviewerRole"]),
                reviewed_at_utc=str(e["reviewedAtUtc"]),
                verdict=str(e["verdict"]),
                relation_asserted=e.get("relationAsserted"),
                rationale=str(e.get("rationale", "")),
            )
            for e in raw.get("reviewEvents") or ()
        ),
        supersedes_crosswalk_id=raw.get("supersedesCrosswalkId"),
        stale_reason=(
            StaleReason(
                kind=str(stale_raw["kind"]),
                authority_version_id=str(stale_raw["authorityVersionId"]),
                superseded_by_version_id=stale_raw.get("supersededByVersionId"),
                detail=str(stale_raw.get("detail", "")),
            )
            if stale_raw
            else None
        ),
        record_version=int(raw.get("recordVersion", 1)),
    )
    stored_digest = raw.get("recordDigest")
    if stored_digest and stored_digest != record.record_digest:
        raise CrosswalkError(
            f"stored recordDigest {stored_digest} does not match the record content "
            f"({record.record_digest}) — the row was altered under its id"
        )
    stored_id = raw.get("crosswalkId")
    if stored_id and stored_id != record.crosswalk_id:
        raise CrosswalkError(f"stored crosswalkId {stored_id} is not the content address")
    return record


# ── Ledger ────────────────────────────────────────────────────────────


def _reviewed_band(
    record: CrosswalkRecord, new_event: ReviewEvent, diffs: DifferenceAssessment
) -> str:
    """The reviewed band an approval earns. Once the decisive verdicts on
    the lineage disagree — whoever asserted them — the band is
    ``reviewed_disputed`` (not learner-facing) until the verdict being
    recorded has been asserted by :data:`DISPUTE_RESOLUTION_QUORUM` DISTINCT
    reviewers; the disagreement itself stays on record in the events. The
    latest prior verdict is NOT special: a reviewer repeating themselves
    never counts twice (and :meth:`CrosswalkLedger.review` refuses it)."""
    if new_event.verdict == "reject":
        return "reviewed_rejected"
    decisive = (*record.decisive_events(), new_event)
    if decisive_disagreement(decisive):
        supporters = concurring_reviewers(decisive, _verdict_key(new_event))
        if len(supporters) < DISPUTE_RESOLUTION_QUORUM:
            return "reviewed_disputed"
    if diffs.qualified():
        return "reviewed_qualified"
    return "reviewed_confirmed"


def _date_of(timestamp_utc: str) -> date:
    """The calendar date of an ISO-8601 UTC timestamp (``YYYY-MM-DD…``);
    an unparsable value falls back to today — never to a date in the past
    that would make an expired edition look current."""
    try:
        return date.fromisoformat(timestamp_utc[:10])
    except ValueError:
        return date.today()


def _edition_change(
    graph: AuthorityGraph, ref: StandardRef, side: str, as_of: date
) -> StaleReason | None:
    edition = graph.get_version(ref.authority_version_id)
    if edition is None:
        return StaleReason(
            kind=f"{side}_edition_superseded",
            authority_version_id=ref.authority_version_id,
            superseded_by_version_id=None,
            detail=f"edition {ref.authority_version_id} is not in graph {graph.graph_version}",
        )
    if edition.superseded_by_version_id is not None:
        return StaleReason(
            kind=f"{side}_edition_superseded",
            authority_version_id=ref.authority_version_id,
            superseded_by_version_id=edition.superseded_by_version_id,
            detail=(
                f"edition {ref.authority_version_id} is superseded by "
                f"{edition.superseded_by_version_id} in graph {graph.graph_version}"
            ),
        )
    if edition.effective_to is not None and as_of >= edition.effective_to:
        return StaleReason(
            kind=f"{side}_edition_expired",
            authority_version_id=ref.authority_version_id,
            superseded_by_version_id=None,
            detail=(
                f"edition {ref.authority_version_id} ceased to be effective on "
                f"{edition.effective_to.isoformat()}"
            ),
        )
    return None


class CrosswalkLedger:
    """Append-only, content-addressed ledger of crosswalk records with the
    derived supersession links. Every mutation returns the NEW record; the
    predecessor is never changed."""

    def __init__(self, records: Iterable[CrosswalkRecord] = ()) -> None:
        self._by_id: dict[str, CrosswalkRecord] = {}
        self._successor: dict[str, str] = {}
        for r in records:
            self.add(r)

    # ── reads ─────────────────────────────────────────────────────────

    def __len__(self) -> int:
        return len(self._by_id)

    def has(self, crosswalk_id: str) -> bool:
        return crosswalk_id in self._by_id

    def get(self, crosswalk_id: str) -> CrosswalkRecord:
        found = self._by_id.get(crosswalk_id)
        if found is None:
            raise CrosswalkNotFoundError(f"unknown crosswalk '{crosswalk_id}'")
        return found

    def records(self) -> list[CrosswalkRecord]:
        """Every record in insertion (chain) order."""
        return list(self._by_id.values())

    def current(self) -> list[CrosswalkRecord]:
        return [r for r in self.records() if r.superseded_by_crosswalk_id is None]

    def chain(self, crosswalk_id: str) -> list[CrosswalkRecord]:
        """The record and every predecessor, oldest first."""
        out: list[CrosswalkRecord] = []
        cursor: str | None = crosswalk_id
        seen: set[str] = set()
        while cursor is not None and cursor not in seen:
            seen.add(cursor)
            rec = self._by_id.get(cursor)
            if rec is None:
                break
            out.append(rec)
            cursor = rec.supersedes_crosswalk_id
        return list(reversed(out))

    def review_queue(self) -> list[CrosswalkRecord]:
        return [r for r in self.current() if r.status == "candidate"]

    def learner_facing(
        self,
        graph: AuthorityGraph,
        *,
        authority_version_id: str | None = None,
        standard_id: str | None = None,
        as_of: date | None = None,
    ) -> list[CrosswalkRecord]:
        """Mappings a planner may use: reviewed_approved, learner-facing
        relation, current in the ledger AND both editions still current in
        the graph. A superseded edition excludes the record even before the
        stale row has been written — fail closed."""
        on = as_of or date.today()
        out: list[CrosswalkRecord] = []
        for r in self.current():
            if not r.learner_facing_eligible:
                continue
            if self.edition_change_for(graph, r, on) is not None:
                continue
            if authority_version_id is not None and authority_version_id not in (
                r.source.authority_version_id,
                r.target.authority_version_id,
            ):
                continue
            if standard_id is not None and standard_id not in (
                r.source.standard_id,
                r.target.standard_id,
            ):
                continue
            out.append(r)
        return out

    # ── writes ────────────────────────────────────────────────────────

    def add(
        self, record: CrosswalkRecord, graph: AuthorityGraph | None = None
    ) -> tuple[CrosswalkRecord, bool]:
        """Append a record. Idempotent: the same content is the same id and
        a no-op. A record naming a predecessor that is unknown or already
        superseded is a conflict."""
        assert_valid(record, graph)
        cid = record.crosswalk_id
        existing = self._by_id.get(cid)
        if existing is not None:
            return existing, False
        pred = record.supersedes_crosswalk_id
        if pred is not None:
            if pred not in self._by_id:
                raise CrosswalkConflictError(f"{cid} supersedes unknown record {pred}")
            if pred in self._successor:
                raise CrosswalkConflictError(
                    f"{pred} is already superseded by {self._successor[pred]}"
                )
            predecessor = self._by_id[pred]
            if predecessor.lineage_id != record.lineage_id:
                raise CrosswalkConflictError(
                    f"{cid} does not share {pred}'s lineage ({record.lineage_id} vs "
                    f"{predecessor.lineage_id}); a successor continues its own chain"
                )
            if record.record_version != predecessor.record_version + 1:
                raise CrosswalkConflictError(
                    f"{cid} (recordVersion {record.record_version}) does not continue {pred} "
                    f"(recordVersion {predecessor.record_version})"
                )
            self._successor[pred] = cid
            self._by_id[pred] = replace(self._by_id[pred], superseded_by_crosswalk_id=cid)
        self._by_id[cid] = record
        return record, True

    def current_for_lineage(self, lineage_id: str) -> CrosswalkRecord | None:
        for r in self.current():
            if r.lineage_id == lineage_id:
                return r
        return None

    def add_candidate(
        self, record: CrosswalkRecord, graph: AuthorityGraph | None = None
    ) -> tuple[CrosswalkRecord, bool]:
        """Append a freshly generated candidate — unless its lineage already
        has a CURRENT record, in which case that record is returned and
        nothing is written. Regenerating candidates is idempotent at the
        lineage level: a pair under review, approved, rejected or stale is
        never duplicated by another run (a stale pair is regenerated under
        the current editions, which is a new lineage)."""
        if record.status != "candidate" or record.supersedes_crosswalk_id is not None:
            raise CrosswalkError("add_candidate accepts first-version candidates only")
        existing = self.current_for_lineage(record.lineage_id)
        if existing is not None:
            return existing, False
        return self.add(record, graph)

    def review(
        self,
        crosswalk_id: str,
        *,
        reviewer: str,
        reviewer_role: str,
        verdict: str,
        rationale: str,
        reviewed_at_utc: str,
        relation: str | None = None,
        sequence: str | None = None,
        depth: str | None = None,
        terminology: str | None = None,
        jurisdiction_specific: str | None = None,
        translation_verified: bool | None = None,
        evidence_locators: Iterable[EvidenceLocator] = (),
        graph: AuthorityGraph | None = None,
        as_of: date | None = None,
    ) -> CrosswalkRecord:
        """Record a human review as a NEW record superseding ``crosswalk_id``.

        * ``approve`` needs a mapping ``relation``; a learner-facing relation
          additionally needs every qualitative difference stated and, when
          the languages differ or are unknown, ``translation_verified``;
        * ``reject`` makes the relation ``no_match``;
        * ``abstain`` keeps the record a candidate and stores the abstention.

        The reviewer's role must be in :data:`CROSSWALK_REVIEWER_ROLES` and
        the reviewer must not be the candidate generator. A stale record is
        never reviewed in place — candidates must be regenerated under the
        current editions — and, when a ``graph`` is given, neither is a
        record whose source or target edition is no longer current in it on
        ``as_of`` (default: the review date): an un-applied version impact
        must be applied and the candidates regenerated, never approved
        against a dead edition. An ``abstain`` verdict records NO assessment:
        a relation, a difference statement or ``translation_verified`` on an
        abstention is refused rather than silently applied.
        """
        record = self.get(crosswalk_id)
        if record.superseded_by_crosswalk_id is not None:
            raise CrosswalkConflictError(
                f"{crosswalk_id} is superseded by {record.superseded_by_crosswalk_id}; "
                "review the current record"
            )
        if record.is_stale:
            raise CrosswalkReviewError(
                f"{crosswalk_id} is stale_needs_review ({record.stale_reason.detail if record.stale_reason else ''}); "
                "regenerate candidates under the current editions instead of reviewing it"
            )
        if graph is not None:
            change = self.edition_change_for(graph, record, as_of or _date_of(reviewed_at_utc))
            if change is not None:
                raise CrosswalkReviewError(
                    f"{crosswalk_id} cannot be reviewed: {change.detail} "
                    f"({change.kind}); apply the version impact "
                    "(POST /crosswalks/impact/apply) and regenerate candidates under the "
                    "current editions"
                )
        if verdict not in REVIEW_VERDICTS:
            raise CrosswalkReviewError(f"verdict must be one of {REVIEW_VERDICTS}")
        if verdict == "abstain":
            offered = [
                name
                for name, value in (
                    ("relation", relation),
                    ("differences.sequence", sequence),
                    ("differences.depth", depth),
                    ("differences.terminology", terminology),
                    ("differences.jurisdictionSpecific", jurisdiction_specific),
                    ("translationVerified", translation_verified),
                )
                if value is not None
            ]
            if offered:
                raise CrosswalkReviewError(
                    "an abstention records no assessment; it cannot carry "
                    + ", ".join(offered)
                    + " — approve or reject to assert a relation or a difference"
                )
        if reviewer_role not in CROSSWALK_REVIEWER_ROLES:
            raise CrosswalkReviewError(
                f"role '{reviewer_role}' may not review crosswalks; "
                f"required: {sorted(CROSSWALK_REVIEWER_ROLES)}"
            )
        if not reviewer or reviewer == record.generated_by:
            raise CrosswalkReviewError(
                "the reviewer must be a distinct human identity from the candidate generator"
            )
        if not rationale.strip():
            raise CrosswalkReviewError("a rationale is required")
        if verdict == "approve" and relation not in MAPPING_RELATIONS:
            raise CrosswalkReviewError(
                f"approve requires a relation in {MAPPING_RELATIONS}; "
                "'equivalent' is never implied by a candidate score"
            )
        if verdict == "reject" and relation not in (None, "no_match"):
            raise CrosswalkReviewError("reject records relation no_match")
        if translation_verified and not record.differences.language.uncertain:
            raise CrosswalkReviewError(
                "translationVerified applies only to uncertain language pairs"
            )

        event = ReviewEvent(
            reviewer=reviewer,
            reviewer_role=reviewer_role,
            reviewed_at_utc=reviewed_at_utc,
            verdict=verdict,
            relation_asserted=relation if verdict != "reject" else "no_match",
            rationale=rationale,
        )
        if verdict != "abstain" and decisive_disagreement((*record.decisive_events(), event)):
            # Experts disagree on this lineage (or will, with this verdict).
            # Only a DIFFERENT expert can supply the concurrence that resolves
            # it: the same reviewer repeating their own verdict is refused,
            # never counted twice, never silently stored as "still disputed".
            already = concurring_reviewers(record.decisive_events(), _verdict_key(event))
            if reviewer in already:
                raise CrosswalkReviewError(
                    "curriculum experts disagree on this lineage; a disagreement is resolved "
                    f"only by a DIFFERENT expert concurring — {reviewer} already asserted "
                    f"{event.verdict}/{event.relation_asserted} and cannot concur with their "
                    f"own verdict ({DISPUTE_RESOLUTION_QUORUM} distinct reviewers are required)"
                )
        diffs = record.differences
        diffs = replace(
            diffs,
            sequence=sequence if sequence is not None else diffs.sequence,
            depth=depth if depth is not None else diffs.depth,
            terminology=terminology if terminology is not None else diffs.terminology,
            jurisdiction_specific=(
                jurisdiction_specific
                if jurisdiction_specific is not None
                else diffs.jurisdiction_specific
            ),
            language=replace(
                diffs.language,
                translation_verified=(
                    bool(translation_verified)
                    if translation_verified is not None
                    else diffs.language.translation_verified
                ),
            ),
        )
        if verdict == "abstain":
            status, new_relation, band = "candidate", "needs_review", record.confidence_band
            if record.status != "candidate":
                # An abstention on a reviewed record keeps the reviewed verdict.
                status, new_relation, band = record.status, record.relation, record.confidence_band
        elif verdict == "approve":
            status, new_relation, band = (
                "reviewed_approved",
                str(relation),
                _reviewed_band(record, event, diffs),
            )
            if new_relation in LEARNER_FACING_RELATIONS:
                missing = diffs.unassessed()
                if missing:
                    raise CrosswalkReviewError(
                        "approving a learner-facing relation requires an explicit statement "
                        f"for: {', '.join(missing)} (use '{NO_DIFFERENCE}' to assert none)"
                    )
                if diffs.language.uncertain and not diffs.language.translation_verified:
                    raise CrosswalkReviewError(
                        "source and target languages differ or are unknown; approving a "
                        "learner-facing relation requires translationVerified with a rationale"
                    )
        else:
            status, new_relation, band = "reviewed_rejected", "no_match", "reviewed_rejected"
        successor = CrosswalkRecord(
            source=record.source,
            target=record.target,
            relation=new_relation,
            status=status,
            confidence_band=band,
            candidate_score=record.candidate_score,
            evidence_locators=tuple(record.evidence_locators) + tuple(evidence_locators),
            algorithm_version=record.algorithm_version,
            model_version=record.model_version,
            generated_by=record.generated_by,
            generated_at_utc=record.generated_at_utc,
            differences=diffs,
            rights=record.rights,
            graph_version=record.graph_version,
            curriculum_version=record.curriculum_version,
            review_events=(*record.review_events, event),
            supersedes_crosswalk_id=record.crosswalk_id,
            stale_reason=None,
            record_version=record.record_version + 1,
        )
        added, _created = self.add(successor, graph)
        return added

    # ── version impact ────────────────────────────────────────────────

    @staticmethod
    def edition_changes_for(
        graph: AuthorityGraph, record: CrosswalkRecord, as_of: date
    ) -> list[StaleReason]:
        """Every edition change affecting the record (source side first)."""
        return [
            reason
            for reason in (
                _edition_change(graph, record.source, "source", as_of),
                _edition_change(graph, record.target, "target", as_of),
            )
            if reason is not None
        ]

    def edition_change_for(
        self, graph: AuthorityGraph, record: CrosswalkRecord, as_of: date
    ) -> StaleReason | None:
        changes = self.edition_changes_for(graph, record, as_of)
        return changes[0] if changes else None

    def stale_scan(
        self, graph: AuthorityGraph, *, as_of: date, authority_version_id: str | None = None
    ) -> list[tuple[CrosswalkRecord, StaleReason]]:
        """Current candidate / approved records whose source or target
        edition is superseded, missing from the graph, or expired on
        ``as_of``. Read-only."""
        out: list[tuple[CrosswalkRecord, StaleReason]] = []
        for r in self.current():
            if r.status not in ("candidate", "reviewed_approved"):
                continue
            changes = self.edition_changes_for(graph, r, as_of)
            if authority_version_id is not None:
                # Asked about ONE edition: report only the change of that
                # edition, never a change of the other side.
                changes = [c for c in changes if c.authority_version_id == authority_version_id]
            if changes:
                out.append((r, changes[0]))
        return out

    def mark_stale(
        self,
        graph: AuthorityGraph,
        *,
        as_of: date,
        authority_version_id: str | None = None,
        manual_reason: str | None = None,
    ) -> list[CrosswalkRecord]:
        """Write a ``stale_needs_review`` successor for every affected
        record (see :meth:`stale_scan`). With ``manual_reason`` and an
        ``authority_version_id`` every current candidate/approved record
        touching that edition is marked, whatever the graph says."""
        affected: list[tuple[CrosswalkRecord, StaleReason]]
        if manual_reason:
            if not authority_version_id:
                raise CrosswalkError("a manual stale mark needs an authorityVersionId")
            affected = [
                (
                    r,
                    StaleReason(
                        kind="manual",
                        authority_version_id=authority_version_id,
                        superseded_by_version_id=None,
                        detail=manual_reason,
                    ),
                )
                for r in self.current()
                if r.status in ("candidate", "reviewed_approved")
                and authority_version_id
                in (r.source.authority_version_id, r.target.authority_version_id)
            ]
        else:
            affected = self.stale_scan(
                graph, as_of=as_of, authority_version_id=authority_version_id
            )
        written: list[CrosswalkRecord] = []
        for record, reason in affected:
            stale = CrosswalkRecord(
                source=record.source,
                target=record.target,
                relation=record.relation,
                status="stale_needs_review",
                confidence_band=record.confidence_band,
                candidate_score=record.candidate_score,
                evidence_locators=record.evidence_locators,
                algorithm_version=record.algorithm_version,
                model_version=record.model_version,
                generated_by=record.generated_by,
                generated_at_utc=record.generated_at_utc,
                differences=record.differences,
                rights=record.rights,
                graph_version=graph.graph_version,
                curriculum_version=record.curriculum_version,
                review_events=record.review_events,
                supersedes_crosswalk_id=record.crosswalk_id,
                stale_reason=reason,
                record_version=record.record_version + 1,
            )
            # The graph may legitimately no longer know the edition; validate
            # the stale row structurally only.
            added, _created = self.add(stale, None)
            written.append(added)
        return written


# ── Downstream pins ───────────────────────────────────────────────────


def invalidated_pins(
    ledger: CrosswalkLedger,
    graph: AuthorityGraph,
    catalogue: Catalogue,
    *,
    as_of: date,
    authority_version_id: str | None = None,
) -> dict[str, Any]:
    """Version-impact analysis: the crosswalk records an edition change
    affects, plus every downstream pin that references those editions or
    those records — explicit authority pins (CC-12 school / district /
    homeschool learner assignments), content packs attributed to the
    edition, and the crosswalk ids themselves. Aggregate identifiers only;
    no learner payload."""
    affected = ledger.stale_scan(graph, as_of=as_of, authority_version_id=authority_version_id)
    already_stale = [
        r
        for r in ledger.current()
        if r.is_stale
        and (
            authority_version_id is None
            or authority_version_id
            in (r.source.authority_version_id, r.target.authority_version_id)
        )
    ]
    editions: set[str] = set()
    for _record, reason in affected:
        editions.add(reason.authority_version_id)
    for r in already_stale:
        if r.stale_reason is not None:
            editions.add(r.stale_reason.authority_version_id)
    if authority_version_id is not None:
        editions.add(authority_version_id)
    pins = [
        {
            "kind": "authority_pin",
            "id": f"{p.scope_type}:{p.scope_id}:{p.authority_id}:{p.effective_from or ''}",
            "scopeType": p.scope_type,
            "scopeId": p.scope_id,
            "authorityVersionId": p.authority_version_id,
        }
        for p in catalogue.authority_pins()
        if p.authority_version_id in editions
    ]
    packs = [
        {"kind": "content_pack", "id": pack.id, "authorityVersionId": pack.authority_version_id}
        for pack in catalogue.list_packs(include_unserved=True)
        if pack.authority_version_id in editions
    ]
    crosswalks = [
        {
            "kind": "crosswalk",
            "crosswalkId": r.crosswalk_id,
            "lineageId": r.lineage_id,
            "status": r.status,
            "staleReason": reason.to_dict(),
            "learnerFacingBefore": r.learner_facing_eligible,
        }
        for r, reason in affected
    ] + [
        {
            "kind": "crosswalk",
            "crosswalkId": r.crosswalk_id,
            "lineageId": r.lineage_id,
            "status": r.status,
            "staleReason": r.stale_reason.to_dict() if r.stale_reason else None,
            "learnerFacingBefore": False,
        }
        for r in already_stale
    ]
    return {
        "asOf": as_of.isoformat(),
        "graphVersion": graph.graph_version,
        "authorityVersionId": authority_version_id,
        "affectedEditions": sorted(editions),
        "affectedCrosswalks": len(affected),
        "alreadyStale": len(already_stale),
        "invalidatedPins": pins + packs + crosswalks,
        # Honest scope: the crosswalk records ARE invalidated here (stale
        # rows, learner-facing exclusion). CC-12 authority pins and content
        # packs are ENUMERATED for their owners — this module never writes
        # to curriculum_authority_pins / curriculum_content_packs.
        "pinsMutated": False,
        "downstreamPinOwner": "CC-12 authority graph (authority pins, content packs)",
        "note": (
            "Records listed under affectedCrosswalks are current mappings whose source or "
            "target edition is superseded, expired or unknown in the current graph; they are "
            "excluded from learner-facing reads immediately and become stale_needs_review rows "
            "when the impact is applied. Pins and packs are CC-12 downstream references to the "
            "affected editions, enumerated here for their owners: this analysis never writes "
            "to curriculum_authority_pins or curriculum_content_packs — re-pinning is the pin "
            "owner's explicit act (pinsMutated is always false)."
        ),
    }


# ── Coverage provider (CC-12 hook) ────────────────────────────────────


def crosswalked_count_provider(
    ledger: CrosswalkLedger, graph: AuthorityGraph | None = None, *, as_of: date | None = None
) -> Callable[[str, str | None, str, str, str | None], int]:
    """The ``crosswalked`` provider for :class:`curriculum_svc.coverage.
    CoverageProviders`: the number of distinct standards of an (authority,
    edition, subject, grade band) cell that carry a LEARNER-FACING reviewed
    mapping. Candidates count for nothing."""
    graph = graph or get_graph()
    on = as_of or date.today()
    approved = ledger.learner_facing(graph, as_of=on)

    def _count(
        authority_id: str,
        version_id: str | None,
        subject: str,
        grade_band: str,
        language: str | None,
    ) -> int:
        standards: set[str] = set()
        for r in approved:
            for ref in (r.source, r.target):
                if ref.authority_id != authority_id:
                    continue
                if version_id is not None and ref.authority_version_id != version_id:
                    continue
                if ref.subject != subject:
                    continue
                if grade_band not in ref.normalized_grade_bands and grade_band != ref.grade_band:
                    continue
                if language is not None and ref.language != language:
                    continue
                standards.add(ref.standard_id)
        return len(standards)

    return _count


def ledger_from_records(raw_records: Iterable[dict[str, Any]]) -> CrosswalkLedger:
    """Build a ledger from stored wire-shaped rows. Insertion order is kept
    whenever it is chain-consistent (the stores keep it; Postgres orders by
    ``record_version`` then ``created_at``); a successor that arrives before
    its predecessor is deferred until the predecessor is in, and a successor
    whose predecessor never arrives is the conflict :meth:`CrosswalkLedger.add`
    raises."""
    pending = [record_from_dict(r) for r in raw_records]
    ledger = CrosswalkLedger()
    while pending:
        deferred: list[CrosswalkRecord] = []
        for r in pending:
            pred = r.supersedes_crosswalk_id
            if pred is None or ledger.has(pred):
                ledger.add(r)
            else:
                deferred.append(r)
        if len(deferred) == len(pending):
            ledger.add(deferred[0])  # raises: unknown predecessor
        pending = deferred
    return ledger
