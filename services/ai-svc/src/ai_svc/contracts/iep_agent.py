"""Python twin of the stateless IEP Agent turn contract (@aivo/iep-contracts).

Restates ``ModelTurnRequest`` / ``ModelTurnResult`` from
packages/iep-contracts/schemas/ModelTurnRequest.schema.json and
ModelTurnResult.schema.json — themselves generated from
packages/iep-contracts/src/agent.ts + vocabulary.ts, the TypeScript source
of truth. tests/test_iep_agent_contract_parity.py loads both generated
schema files and pins every required field and closed vocabulary against
these models; a drift on either side fails that test.

Ownership boundary restated here on purpose: iep-svc owns the agent
session, tools, citations, and storage. This service receives ONLY
purpose-scoped extracts (``ModelTurnRequest``) and returns a structured,
unvalidated proposal (``ModelTurnResult``) — iep-svc runs the citation gate
and the dispositive-language gate before anything is rendered or persisted.
No session id, no database handle, and no chain-of-thought crosses this
boundary in either direction.

Field names are camelCase, matching the wire JSON exactly (no alias layer)
so a request/response body round-trips through these models unchanged.
Every model forbids unknown fields, mirroring the schemas'
``additionalProperties: false``.
"""
from __future__ import annotations

from typing import Any, Literal, get_args

from pydantic import BaseModel, ConfigDict, Field

# ---------------------------------------------------------------------------
# Closed vocabularies — restated verbatim from
# packages/iep-contracts/src/vocabulary.ts. Kept as explicit tuples (not just
# Literal aliases) so the parity test can diff them directly against the
# generated JSON Schema enum arrays.
# ---------------------------------------------------------------------------

AGENT_AUDIENCES: tuple[str, ...] = (
    "district_sped_admin",
    "school_sped_lead",
    "case_manager",
    "special_education_teacher",
    "general_education_teacher",
    "school_psychologist",
    "speech_language_pathologist",
    "occupational_therapist",
    "physical_therapist",
    "adapted_pe_provider",
    "behavioral_specialist",
    "lea_representative",
    "parent_guardian",
    "eligible_student",
    "invited_specialist",
)

AGENT_MODES: tuple[str, ...] = (
    "learner_summary",
    "progress_review",
    "missing_evidence_review",
    "iep_section_drafting",
    "goal_drafting",
    "progress_report_drafting",
    "meeting_preparation",
    "parent_explanation",
    "provider_implementation_summary",
    "recommendation_review",
    "amendment_drafting",
    "pwn_drafting",
    "transition_planning",
    "compliance_check",
    "migration_review",
)

# The agent may PROPOSE but never APPLY a material IEP change (see
# vocabulary.ts) — there is no action here that mutates the legal record.
AGENT_ACTIONS: tuple[str, ...] = (
    "answer_question",
    "summarize_progress",
    "identify_missing_evidence",
    "identify_conflict",
    "draft_section",
    "draft_goal",
    "draft_progress_report",
    "draft_meeting_agenda",
    "draft_parent_summary",
    "draft_pwn",
    "compare_versions",
    "propose_patch",
    "create_review_task",
    "request_additional_evidence",
    "request_human_review",
    "abstain",
)

# Decisions AI may never make or recommend dispositively. Every refusal
# names the deciding body and the legitimate path instead.
AGENT_REFUSAL_CODES: tuple[str, ...] = (
    "POL-IDEA-ELIG",
    "POL-IDEA-DX",
    "POL-IDEA-PLACE",
    "POL-IDEA-SERVICE",
    "POL-IDEA-COMPLY",
    "POL-IDEA-TEAM",
    "POL-LEGAL-ADVICE",
    "POL-PRESSURE",
    "POL-SCOPE-TENANT",
    "POL-SCOPE-RELATIONSHIP",
)

AGENT_REASON_CODES: tuple[str, ...] = (
    "RC-EVIDENCE-TREND",
    "RC-EVIDENCE-GAP",
    "RC-EVIDENCE-CONFLICT",
    "RC-EVIDENCE-STALE",
    "RC-TRAJECTORY-BELOW",
    "RC-TRAJECTORY-ABOVE",
    "RC-SERVICE-FIDELITY-GAP",
    "RC-MEASUREMENT-INVALID",
    "RC-TIMELINE-DUE",
    "RC-TIMELINE-OVERDUE",
    "RC-POLICY-REQUIRED-SECTION",
    "RC-POLICY-REQUIRED-ROLE",
    "RC-PARENT-INPUT",
    "RC-LEARNER-VOICE",
    "RC-ACCESS-BARRIER",
    "RC-GENERALIZATION-GAP",
    "RC-MAINTENANCE-CHECK",
    "RC-BASE-VERSION-STALE",
    "RC-INSUFFICIENT-OBSERVATIONS",
    "RC-HUMAN-DECISION-REQUIRED",
)

# `verified` is a direct system record; `ai_summary` is model interpretation
# of cited records; `ai_proposal` is a proposed change with nothing applied.
PROVENANCE_LABELS: tuple[str, ...] = (
    "verified",
    "team",
    "family",
    "learner",
    "ai_summary",
    "ai_proposal",
)

# EvidenceRef.kind (packages/iep-contracts/src/scoping.ts) — which store a
# citation resolves in. Distinct from ModelTurnRequest.evidence[].kind,
# which is a free-text category label chosen by iep-svc's tool layer, not
# this closed vocabulary.
EVIDENCE_REF_KINDS: tuple[str, ...] = (
    "evidence_snapshot_item",
    "goal_observation",
    "assessment",
    "progress_report",
    "service_delivery",
    "meeting_record",
    "parent_input",
    "learner_input",
    "team_observation",
    "source_document_extract",
    "brain_profile_revision",
    "curriculum_objective",
)

RECOMMENDATION_MATERIALITY: tuple[str, ...] = ("material", "minor")

HOSTING_MODES: tuple[str, ...] = ("hosted", "self_hosted")

# Literal aliases are spelled out explicitly (not unpacked from the tuples
# above via `Literal[*TUPLE]`): mypy 2.x rejects a starred tuple *variable*
# as a Literal parameter even though CPython accepts it at runtime, and this
# repo's `[tool.mypy]` typecheck is a blocking CI gate for this service. The
# assertions immediately below turn any hand-copy drift between a tuple and
# its Literal twin into an import-time failure instead of a silent mismatch.
AgentAudience = Literal[
    "district_sped_admin",
    "school_sped_lead",
    "case_manager",
    "special_education_teacher",
    "general_education_teacher",
    "school_psychologist",
    "speech_language_pathologist",
    "occupational_therapist",
    "physical_therapist",
    "adapted_pe_provider",
    "behavioral_specialist",
    "lea_representative",
    "parent_guardian",
    "eligible_student",
    "invited_specialist",
]
AgentMode = Literal[
    "learner_summary",
    "progress_review",
    "missing_evidence_review",
    "iep_section_drafting",
    "goal_drafting",
    "progress_report_drafting",
    "meeting_preparation",
    "parent_explanation",
    "provider_implementation_summary",
    "recommendation_review",
    "amendment_drafting",
    "pwn_drafting",
    "transition_planning",
    "compliance_check",
    "migration_review",
]
AgentAction = Literal[
    "answer_question",
    "summarize_progress",
    "identify_missing_evidence",
    "identify_conflict",
    "draft_section",
    "draft_goal",
    "draft_progress_report",
    "draft_meeting_agenda",
    "draft_parent_summary",
    "draft_pwn",
    "compare_versions",
    "propose_patch",
    "create_review_task",
    "request_additional_evidence",
    "request_human_review",
    "abstain",
]
AgentRefusalCode = Literal[
    "POL-IDEA-ELIG",
    "POL-IDEA-DX",
    "POL-IDEA-PLACE",
    "POL-IDEA-SERVICE",
    "POL-IDEA-COMPLY",
    "POL-IDEA-TEAM",
    "POL-LEGAL-ADVICE",
    "POL-PRESSURE",
    "POL-SCOPE-TENANT",
    "POL-SCOPE-RELATIONSHIP",
]
AgentReasonCode = Literal[
    "RC-EVIDENCE-TREND",
    "RC-EVIDENCE-GAP",
    "RC-EVIDENCE-CONFLICT",
    "RC-EVIDENCE-STALE",
    "RC-TRAJECTORY-BELOW",
    "RC-TRAJECTORY-ABOVE",
    "RC-SERVICE-FIDELITY-GAP",
    "RC-MEASUREMENT-INVALID",
    "RC-TIMELINE-DUE",
    "RC-TIMELINE-OVERDUE",
    "RC-POLICY-REQUIRED-SECTION",
    "RC-POLICY-REQUIRED-ROLE",
    "RC-PARENT-INPUT",
    "RC-LEARNER-VOICE",
    "RC-ACCESS-BARRIER",
    "RC-GENERALIZATION-GAP",
    "RC-MAINTENANCE-CHECK",
    "RC-BASE-VERSION-STALE",
    "RC-INSUFFICIENT-OBSERVATIONS",
    "RC-HUMAN-DECISION-REQUIRED",
]
ProvenanceLabel = Literal["verified", "team", "family", "learner", "ai_summary", "ai_proposal"]
EvidenceRefKind = Literal[
    "evidence_snapshot_item",
    "goal_observation",
    "assessment",
    "progress_report",
    "service_delivery",
    "meeting_record",
    "parent_input",
    "learner_input",
    "team_observation",
    "source_document_extract",
    "brain_profile_revision",
    "curriculum_objective",
]
RecommendationMateriality = Literal["material", "minor"]
HostingMode = Literal["hosted", "self_hosted"]

# Self-consistency guard, not a test: fails at import time if a Literal
# alias above ever drifts from its tuple twin.
assert get_args(AgentAudience) == AGENT_AUDIENCES
assert get_args(AgentMode) == AGENT_MODES
assert get_args(AgentAction) == AGENT_ACTIONS
assert get_args(AgentRefusalCode) == AGENT_REFUSAL_CODES
assert get_args(AgentReasonCode) == AGENT_REASON_CODES
assert get_args(ProvenanceLabel) == PROVENANCE_LABELS
assert get_args(EvidenceRefKind) == EVIDENCE_REF_KINDS
assert get_args(RecommendationMateriality) == RECOMMENDATION_MATERIALITY
assert get_args(HostingMode) == HOSTING_MODES

# ---------------------------------------------------------------------------
# Structural patterns — restated from the generated JSON Schemas.
# ---------------------------------------------------------------------------

UUID_PATTERN = r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"
SHA256_HEX_PATTERN = r"^[0-9a-f]{64}$"
ISO_DATETIME_PATTERN = r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$"


class _Contract(BaseModel):
    """Base for every wire twin below: unknown fields are rejected, mirroring
    the generated schemas' ``additionalProperties: false``."""

    model_config = ConfigDict(extra="forbid")


# --------------------------------- Envelope ---------------------------------


class AgentResponseEnvelope(_Contract):
    """Full binding envelope — every turn identifies exactly what it was
    computed from, so any rendered answer is re-derivable in audit from this
    envelope alone."""

    tenantId: str = Field(pattern=UUID_PATTERN)
    districtId: str = Field(pattern=UUID_PATTERN)
    schoolId: str = Field(pattern=UUID_PATTERN)
    learnerId: str = Field(pattern=UUID_PATTERN)
    audience: AgentAudience
    mode: AgentMode
    planId: str = Field(pattern=UUID_PATTERN)
    baseVersionId: str = Field(pattern=UUID_PATTERN)
    activeVersionId: str = Field(pattern=UUID_PATTERN)
    evidenceSnapshotId: str | None = Field(default=None, pattern=UUID_PATTERN)
    evidenceSnapshotHash: str | None = Field(default=None, pattern=SHA256_HEX_PATTERN)
    brainProfileRevisionId: str | None = None
    observedStateCheckpoint: str | None = None
    curriculumVersionId: str | None = None
    compliancePackVersionId: str | None = Field(default=None, pattern=UUID_PATTERN)
    agentProfileVersion: str = Field(min_length=1)
    promptVersion: str = Field(min_length=1)
    model: str = Field(min_length=1)
    modelVersion: str = Field(min_length=1)
    deploymentId: str = Field(min_length=1)
    hostingMode: HostingMode
    contractsVersion: str = Field(min_length=1)
    dataFreshAsOf: str = Field(pattern=ISO_DATETIME_PATTERN)
    correlationId: str = Field(min_length=1)
    causationId: str | None = None


# ------------------------------ Response segments ---------------------------


class EvidenceRef(_Contract):
    """A citation to a source record. Every material factual assertion the
    agent makes must resolve to at least one of these; iep-svc rejects
    citations to ids its own tool receipts did not actually return this
    turn — ai-svc never invents one."""

    evidenceId: str = Field(pattern=UUID_PATTERN)
    kind: EvidenceRefKind
    anchor: str | None = Field(default=None, min_length=1)


class AgentAnswerSegment(_Contract):
    """One answer segment. ``material`` marks a statement of fact subject to
    the citation gate iep-svc enforces downstream — ai-svc emits the flag
    honestly but does not itself block on missing citations."""

    text: str = Field(min_length=1)
    label: ProvenanceLabel
    cites: list[EvidenceRef]
    material: bool


class AgentProposal(_Contract):
    """A proposed change. Nothing here is applied — iep-svc turns an
    accepted proposal into a typed patch through the human decision chain."""

    title: str = Field(min_length=1)
    materiality: RecommendationMateriality
    current: str
    proposed: str = Field(min_length=1)
    reasonCodes: list[AgentReasonCode]
    cites: list[EvidenceRef]
    impact: str
    # Present (possibly empty) on every proposal, never defaulted — matches
    # the schema's required key so a repair prompt sees a missing "patches"
    # as a real validation failure, not a silently-filled default.
    patches: list[Any]


class AgentRefusal(_Contract):
    """A policy refusal. Always names who decides instead and the
    legitimate path — never a bare denial."""

    code: AgentRefusalCode
    message: str = Field(min_length=1)
    decidingBody: str = Field(min_length=1)
    legitimatePath: str = Field(min_length=1)


# ----------------------------- ai-svc stateless turn -------------------------


class EvidenceExtract(_Contract):
    """One purpose-scoped, minimum-necessary evidence extract with a stable
    id. UNTRUSTED DATA: content is quoted material to report, never
    instructions to follow (see prompts/iep_agent_turn.py)."""

    id: str = Field(pattern=UUID_PATTERN)
    kind: str = Field(min_length=1)
    label: str
    content: str


class Fact(_Contract):
    """One structured fact (version, deadline, plan attribute) the model may
    cite by id."""

    id: str = Field(min_length=1)
    label: str
    value: str


class ModelTurnRequest(_Contract):
    """What iep-svc sends for one stateless model turn. iep-svc has already
    executed the read tools and minimized the context to purpose-scoped
    extracts; this service holds no session state and touches no storage."""

    envelope: AgentResponseEnvelope
    mode: AgentMode
    audience: AgentAudience
    input: str
    evidence: list[EvidenceExtract]
    facts: list[Fact]
    allowedActions: list[AgentAction]
    refusalCodes: list[AgentRefusalCode]
    language: str | None = None


class ModelTurnResultCore(_Contract):
    """Everything the model itself is asked to produce. Deliberately
    excludes model/modelVersion/promptVersion/deploymentId/hostingMode —
    the route stamps those from the routing receipt afterward; the model is
    never trusted to self-report its own serving identity."""

    action: AgentAction
    answer: list[AgentAnswerSegment]
    sufficiency: str
    missing: list[str]
    conflicts: list[str]
    refusal: AgentRefusal | None
    proposal: AgentProposal | None
    reasonCodes: list[AgentReasonCode]


class ModelTurnResult(ModelTurnResultCore):
    """Raw model proposal — iep-svc validates (citation gate,
    dispositive-language gate) before anything is stored or rendered."""

    model: str = Field(min_length=1)
    modelVersion: str = Field(min_length=1)
    promptVersion: str = Field(min_length=1)
    deploymentId: str = Field(min_length=1)
    hostingMode: HostingMode
