from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StrictBool, StrictInt, StringConstraints, model_validator


class DiscoveryChapterResult(BaseModel):
    chapterId: str
    domain: str
    correct: int
    total: int
    avgLatencyMs: float = 0
    difficulty: str = "easy"

class DiscoveryResults(BaseModel):
    chapterResults: list[DiscoveryChapterResult] = []
    totalCorrect: int = 0
    totalAttempts: int = 0
    xpEarned: int = 0
    responseLatencies: list[float] = []

class ParentAssessmentData(BaseModel):
    communicationMode: str | None = None
    deviceInteraction: str | None = None
    responseMethod: str | None = None
    attentionSpan: str | None = None
    diagnoses: list = []
    responses: dict = {}
    # ADR 0009 §3 — attribution. "parent" | "caregiver" | free-form
    # relationship label. NEVER implies education-decision authority.
    submitterRelationship: str | None = None


class InformantAssessmentData(BaseModel):
    """A teacher/therapist/caregiver contribution carried ON the clone
    request (ADR 0009 §6) instead of the brain_insights side-channel."""

    role: str  # teacher | therapist | caregiver
    contributor_id: str | None = None
    relationship: str | None = None
    discipline: str | None = None  # therapists: speech | occupational | ...
    strengths: list = []
    challenges: list = []
    accommodations: list = []
    regulation_strategies: list = []
    observations: str | None = None
    source_assessment_id: str | None = None


class BrainCloneRequest(BaseModel):
    learner_id: str
    tenant_id: str | None = None
    assessment_id: str | None = None
    functioning_level: str = "STANDARD"
    parent_assessment_id: str | None = None
    iep_profile_id: str | None = None
    discovery_results: DiscoveryResults | None = None
    parent_assessment_data: ParentAssessmentData | None = None
    # J4 "Adjust details": the parent's note, folded into the rebuild under review.
    parent_adjustment_note: str | None = None
    # ADR 0009 §6 — the PRIMARY clone input: a human-approved
    # learner-adaptive-profile revision (id + version + pinned evidence
    # bundle). When present, the clone records it on brain_states and folds
    # the revision's contents rather than re-deriving from raw signals.
    learning_profile_revision_id: str | None = None
    learning_profile_version: int | None = None
    bundle_snapshot_id: str | None = None
    # Multi-informant contributions travel ON the contract (not a DB
    # side-channel): teacher/therapist/caregiver evidence, role-tagged.
    informant_assessments: list[InformantAssessmentData] = []
    # J4: the baseline result (learner_profiles theta + per-subject) and the
    # finalised IEP's accommodations, loaded by `hydrate_clone_request`.
    baseline_placement: dict | None = None
    iep_accommodations: list[str] = []
    # J4 / S3 — liked interest slugs from learner_interest_signals (polarity +1).
    interest_signals: list[str] = []

class BrainStateResponse(BaseModel):
    id: str
    learner_id: str
    tenant_id: str
    mastery_levels: dict
    disability_signals: dict
    functioning_level_profile: dict
    iep_profile: dict
    sensory_profile: dict
    active_accommodations: list
    active_tutors: list
    version: int
    created_at: datetime
    updated_at: datetime

class SnapshotResponse(BaseModel):
    id: str
    brain_state_id: str
    learner_id: str
    version: int
    trigger: str
    created_at: datetime

class RecommendationCreate(BaseModel):
    learner_id: str
    tenant_id: str
    type: str
    title: str
    description: str | None = None
    payload: dict = {}

class RecommendationResolve(BaseModel):
    status: str
    parent_notes: str | None = None

class ParentModification(BaseModel):
    field: str
    original_value: float | str | bool | None = None
    parent_value: float | str | bool | None = None
    parent_note: str | None = None
    modified_at: str | None = None

class BrainAdjustRequest(BaseModel):
    note: str


ReviewIdentifier = Annotated[str, StringConstraints(strip_whitespace=False, min_length=1, max_length=128)]
ReviewVersion = Annotated[StrictInt, Field(ge=1, le=9007199254740991)]


class ParentBrainReviewRevision(BaseModel):
    brainId: ReviewIdentifier
    brainVersion: ReviewVersion
    profileRevisionId: ReviewIdentifier | None
    profileVersion: ReviewVersion | None

    @model_validator(mode="after")
    def complete_profile_revision(self):
        if (self.profileRevisionId is None) != (self.profileVersion is None):
            raise ValueError("Profile revision and version must be supplied together")
        return self


class ParentBrainReviewDecision(BaseModel):
    revision: ParentBrainReviewRevision
    decision: Literal["approved", "declined"]
    consentGiven: StrictBool
    raiAcknowledged: StrictBool
    consentVersion: Literal["brain-review-consent-v1"]
    raiVersion: Literal["brain-review-rai-v1"]


class BrainApproveRequest(BaseModel):
    parent_notes: str | None = None
    consent_given: StrictBool = False
    consent_version: str = "1.0"
    parent_modifications: list[ParentModification] = []
    # Sprint A4 (Brain Clone Process Animation): the parent must
    # explicitly acknowledge the Responsible-AI disclosures shown on
    # the brain-clone review page before approval is accepted. The
    # `rai_version` pins the disclosures to the clone version they
    # reviewed so a later re-clone forces a fresh acknowledgement.
    rai_acknowledged: StrictBool = False
    rai_version: str | None = None
    parent_review: ParentBrainReviewDecision | None = None

class BrainAmendRequest(BaseModel):
    parent_notes: str
    context_additions: dict | None = None
    # P6: amendments may now carry value changes (mastery_levels.<d>/accommodation.<a>/tutor.<t>),
    # not just a note — so an amendment actually mutates what gets taught, like the approve path.
    parent_modifications: list[ParentModification] = []

class BrainDeclineRequest(BaseModel):
    reason: str | None = None
    parent_review: ParentBrainReviewDecision | None = None

class BrainRollbackRequest(BaseModel):
    snapshot_id: str
