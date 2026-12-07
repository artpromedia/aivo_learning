"""Closed vocabularies and typed contracts for dual-model routing (ADR 0024).

Every vocabulary here is CLOSED: a routing decision, a receipt column or a
metric label can only carry one of these values, which is what keeps the
receipt ledger content-free and the metric cardinality bounded.
"""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, ConfigDict, Field

#: Twin of ``aivo_ml.model_registry.CAPABILITIES`` (ml/model-registry records):
#: the task types the two pools are registered for.
TASK_TYPES: tuple[str, ...] = (
    "tutor_conversation",
    "lesson_delivery",
    "hint",
    "encouragement",
    "grade_level_rewrite",
    "accessibility_adaptation",
    "summarization",
    "translation",
    "curriculum_question",
    "practice_generation",
    "lesson_overview_extension",
    "lesson_overview_shot_list",
    "complex_stem",
    "multi_step_reasoning",
    "visual_homework",
    "document_understanding",
    "misconception_diagnosis",
    "assessment_generation",
    "assessment_review",
    "learning_path_decision",
    "iep_adaptation",
    "verification",
)

#: Tasks the advanced pool serves by policy — never the default pool.
MANDATORY_ADVANCED_TASKS: frozenset[str] = frozenset(
    {
        "visual_homework",
        "document_understanding",
        "complex_stem",
        "assessment_generation",
        "assessment_review",
        "learning_path_decision",
        "iep_adaptation",
        "verification",
    }
)

#: High-impact tasks: a failed validation is NEVER downgraded to a lesser
#: model or a weaker answer — it fails safely into the human review queue.
#: Twin of the ``ai_routing_review_queue_task_type_ck`` CHECK (migration 0264).
HIGH_IMPACT_TASKS: frozenset[str] = frozenset(
    {"assessment_generation", "assessment_review", "learning_path_decision", "iep_adaptation"}
)

#: Capacity class by TASK (SG-3): a human is NOT waiting on these — they
#: produce material or decisions consumed later, so they take the shared
#: background budget. Everything else in TASK_TYPES is a turn a person is
#: waiting on — and that includes advanced-pool work: visual homework,
#: complex STEM and verification are interactive even though they run on
#: the reasoner. A reasoner request is never "background" merely because
#: it is a reasoner request.
BACKGROUND_CAPACITY_TASKS: frozenset[str] = frozenset(
    {
        "practice_generation",
        "lesson_overview_extension",
        "lesson_overview_shot_list",
        "assessment_generation",
        "learning_path_decision",
        "iep_adaptation",
    }
)


def capacity_class_for_task(task_type: Any) -> str | None:
    """``interactive`` / ``background`` for a KNOWN task type, else None —
    an unknown task keeps the verified request-context default rather than
    guessing a class."""
    if task_type not in TASK_TYPES:
        return None
    return "background" if task_type in BACKGROUND_CAPACITY_TASKS else "interactive"


#: Tasks that run the advanced pool in thinking mode (private reasoning is
#: produced and DROPPED at the runtime boundary; only its token count is
#: ever recorded).
THINKING_TASKS: frozenset[str] = frozenset(
    {
        "complex_stem",
        "multi_step_reasoning",
        "verification",
        "assessment_generation",
        "assessment_review",
        "learning_path_decision",
        "iep_adaptation",
        "misconception_diagnosis",
    }
)

POOLS: tuple[str, ...] = ("default-tutoring", "advanced-reasoning")
#: Twin of the ``ai_routing_receipts_served_pool_ck`` CHECK (migration 0264).
SERVED_POOLS: tuple[str, ...] = (*POOLS, "hosted-fallback", "deterministic-fallback")
THINKING_MODES: tuple[str, ...] = ("non_thinking", "thinking")
DECISION_MODES: tuple[str, ...] = ("off", "shadow", "active")

#: The 14 tutors, their catalogue SKUs and the subject each owns.
SKU_TO_TUTOR_KEY: dict[str, str] = {
    "ADDON_TUTOR_MATH": "nova",
    "ADDON_TUTOR_ELA": "sage",
    "ADDON_TUTOR_SCIENCE": "spark",
    "ADDON_TUTOR_HISTORY": "chrono",
    "ADDON_TUTOR_CODING": "pixel",
    "ADDON_TUTOR_SPEECH": "echo",
    "ADDON_TUTOR_SEL": "harmony",
    "ADDON_TUTOR_SOCIAL_STUDIES": "atlas",
    "ADDON_TUTOR_ARTS": "cadence",
    "ADDON_TUTOR_PE_HEALTH": "vigor",
    "ADDON_TUTOR_LANGUAGES": "lingua",
    "ADDON_TUTOR_STEM_DESIGN": "forge",
    "ADDON_TUTOR_LIFE_SKILLS": "compass",
    "ADDON_TUTOR_CREATIVE_WRITING": "muse",
}
TUTOR_KEYS: tuple[str, ...] = tuple(SKU_TO_TUTOR_KEY.values())
TUTOR_SUBJECT: dict[str, str] = {
    "nova": "math",
    "sage": "ela",
    "spark": "science",
    "chrono": "history",
    "pixel": "coding",
    "echo": "speech",
    "harmony": "sel",
    "atlas": "social_studies",
    "cadence": "arts",
    "vigor": "pe_health",
    "lingua": "languages",
    "forge": "stem_design",
    "compass": "life_skills",
    "muse": "creative_writing",
}
SUBJECTS: tuple[str, ...] = tuple(sorted(set(TUTOR_SUBJECT.values())))
STEM_SUBJECTS: frozenset[str] = frozenset({"math", "science", "coding", "stem_design"})
GRADE_BANDS: tuple[str, ...] = ("k-2", "3-5", "6-8", "9-12")
FUNCTIONING_LEVELS: tuple[str, ...] = (
    "STANDARD",
    "SUPPORTED",
    "LOW_VERBAL",
    "NON_VERBAL",
    "PRE_SYMBOLIC",
)
#: Journeys and surfaces are normalised to these for metrics; anything else
#: becomes ``other`` so a client can never mint a label value.
TENANCY_KINDS: tuple[str, ...] = (
    "school",
    "district",
    "homeschool",
    "parent_led",
    "enterprise",
    "other",
)
SURFACES: tuple[str, ...] = ("web", "ios", "android", "aivo_os", "service", "other")

#: The educational validation pipeline, in execution order.
VALIDATION_STAGES: tuple[str, ...] = (
    "schema",
    "curriculum_grounding",
    "deterministic_math",
    "citations",
    "reading_level",
    "age_appropriateness",
    "policy",
    "unsupported_claims",
    "hallucination_indicators",
    "answer_leakage",
    "accessibility",
    "safety_escalation",
    "pii",
)

#: Closed reason-code vocabulary. A code may carry a ``:detail`` suffix only
#: where noted; the detail is itself a closed value (a stage or task name).
REASON_CODES: tuple[str, ...] = (
    "feature_disabled",
    "kill_switch",
    "rollout_stage_off",
    "rollout_shadow",
    "rollout_active",
    "default_pool",
    "latency_sensitive",
    "task_mandatory_advanced",
    "images_present",
    "documents_present",
    "formal_assessment",
    "repeated_failure",
    "prior_low_confidence",
    "curriculum_conflict_unresolved",
    "high_impact_iep",
    "complexity_above_threshold",
    "thinking_requested",
    "high_impact_task",
    "escalated",  # escalated:<stage|unavailable|malformed_output>
    "retry_malformed_output",
    "fallback_hosted",
    "fallback_deterministic",
    "review_queued",
    "deadline_exceeded",
    "attempt_cap_reached",
)


def normalize_grade_band(value: Any) -> str | None:
    """A grade (``"3"``, ``"K"``, ``3``, ``"grade 7"``) or band → a closed band."""
    if value is None:
        return None
    text = str(value).strip().lower()
    if text in GRADE_BANDS:
        return text
    if text in ("k", "kindergarten", "pre-k", "prek", "tk"):
        return "k-2"
    # Every Pre-K / K spelling a producer emits routes to the same pooled
    # band the readability gate resolves it to (one normalizer for both), so
    # `PRE_K` and `PK` — which carry no digit — are no longer unroutable.
    # The individual grade is kept beside the band on the routing signals.
    from ai_svc.contracts.teaching_contract import normalize_exact_grade

    if normalize_exact_grade(value) in ("PRE_K", "K"):
        return "k-2"
    # Reject fractional/decimal grades (e.g. "5.5"): a decimal is an
    # uncalibrated estimate, never a whole-grade band. Stripping the dot and
    # concatenating the digits ("5.5" → "55" → "9-12") would place the learner
    # three bands too high (four-area Discovery P04, NEW-fractional-5.5).
    if "." in text:
        return None
    digits = "".join(ch for ch in text if ch.isdigit())
    if not digits:
        return None
    grade = int(digits[:2])
    if grade <= 2:
        return "k-2"
    if grade <= 5:
        return "3-5"
    if grade <= 8:
        return "6-8"
    return "9-12"


def normalize_tenancy_kind(value: Any) -> str:
    text = str(value or "").strip().lower().replace("-", "_")
    return text if text in TENANCY_KINDS else "other"


def normalize_surface(value: Any) -> str:
    text = str(value or "").strip().lower().replace("-", "_")
    return text if text in SURFACES else "other"


def tutor_key_from_sku(sku: Any) -> str | None:
    text = str(sku or "").strip()
    if text in SKU_TO_TUTOR_KEY:
        return SKU_TO_TUTOR_KEY[text]
    lowered = text.lower()
    return lowered if lowered in TUTOR_KEYS else None


class RoutingSignals(BaseModel):
    """Everything the policy looks at for ONE request — and nothing that
    identifies a learner. Tenant identity travels beside the signals (for
    the rollout cohort) and never inside a decision."""

    model_config = ConfigDict(extra="forbid")

    task_type: str
    tutor_key: str | None = None
    subject: str | None = None
    grade_band: str | None = None
    functioning_level: str = "STANDARD"
    tenancy_kind: str = "other"
    surface: str = "other"
    locale: str | None = None
    has_images: bool = False
    has_documents: bool = False
    formal_assessment: bool = False
    learner_message_chars: int = Field(default=0, ge=0)
    turn_count: int = Field(default=0, ge=0)
    repeated_failure_count: int = Field(default=0, ge=0)
    prior_low_confidence: bool = False
    curriculum_conflict_unresolved: bool = False
    high_impact_iep: bool = False
    accessibility_needs: bool = False
    latency_sensitive: bool = True
    tool_use: bool = False
    structured_output: bool = False
    mastery_trend: str | None = None
    current_mastery: float | None = Field(default=None, ge=0.0, le=1.0)
    requested_thinking: str | None = None

    def normalized(self) -> RoutingSignals:
        return self.model_copy(
            update={
                "grade_band": normalize_grade_band(self.grade_band),
                "tenancy_kind": normalize_tenancy_kind(self.tenancy_kind),
                "surface": normalize_surface(self.surface),
                "functioning_level": (
                    self.functioning_level
                    if self.functioning_level in FUNCTIONING_LEVELS
                    else "STANDARD"
                ),
            }
        )


class RoutingDecision(BaseModel):
    """The typed outcome of the policy for one request.

    ``receipt_view`` is the ONLY shape that leaves this service (into the
    receipt ledger and the structured log); it carries exactly the keys the
    ``ai_routing_receipts_routing_keys_ck`` CHECK allows. Nothing here is
    ever placed in a learner-facing payload."""

    model_config = ConfigDict(extra="forbid")

    mode: str = "off"
    rollout_stage: str = "disabled"
    selected_model: str | None = None
    pool: str | None = None
    reason_codes: list[str] = Field(default_factory=list)
    policy_version: str
    complexity_score: float = Field(default=0.0, ge=0.0, le=1.0)
    complexity_features: dict[str, float] = Field(default_factory=dict)
    validation_requirements: list[str] = Field(default_factory=list)
    fallback_eligible: bool = True
    escalation_eligible: bool = False
    high_impact: bool = False
    thinking_mode: str = "non_thinking"
    latency_budget_ms: int = Field(default=8000, ge=1)
    token_budget: int = Field(default=1024, ge=1)
    experiment_id: str | None = None
    default_share_target: float = Field(default=0.8, ge=0.0, le=1.0)
    task_type: str
    tutor_key: str | None = None
    grade_band: str | None = None
    surface: str = "other"
    tenancy_kind: str = "other"

    @property
    def applies(self) -> bool:
        return self.mode == "active" and self.selected_model is not None

    def receipt_view(self) -> dict[str, Any]:
        """Closed-key, content-free view for the receipt ledger + logs."""
        return {
            "selectedModel": self.selected_model,
            "pool": self.pool,
            "reasonCodes": list(self.reason_codes),
            "policyVersion": self.policy_version,
            "complexityScore": round(self.complexity_score, 4),
            "validationRequirements": list(self.validation_requirements),
            "fallbackEligible": self.fallback_eligible,
            "latencyBudgetMs": self.latency_budget_ms,
            "tokenBudget": self.token_budget,
            "experimentId": self.experiment_id,
            "taskType": self.task_type,
            "thinkingMode": self.thinking_mode,
            "tutorKey": self.tutor_key,
            "gradeBand": self.grade_band,
            "surface": self.surface,
            "tenancyKind": self.tenancy_kind,
            "rolloutStage": self.rollout_stage,
            "shadow": self.mode == "shadow",
        }


#: Keys that must never appear in a learner-facing payload (contract test).
CLIENT_FORBIDDEN_KEYS: frozenset[str] = frozenset(
    {
        "selectedModel",
        "selected_model",
        "pool",
        "servedPool",
        "served_pool",
        "complexityScore",
        "complexity_score",
        "complexityFeatures",
        "reasonCodes",
        "reason_codes",
        "policyVersion",
        "validationScore",
        "validation_score",
        "thinkingMode",
        "thinking_mode",
        "escalation",
        "routing",
        "modelAttribution",
        "model_attribution",
    }
)


def assert_client_safe(payload: Any, path: str = "$") -> list[str]:
    """Paths inside ``payload`` that would expose routing internals to a
    learner client; ``[]`` when the payload is clean."""
    offenders: list[str] = []
    if isinstance(payload, dict):
        for key, value in payload.items():
            if str(key) in CLIENT_FORBIDDEN_KEYS:
                offenders.append(f"{path}.{key}")
            offenders.extend(assert_client_safe(value, f"{path}.{key}"))
    elif isinstance(payload, list):
        for index, value in enumerate(payload):
            offenders.extend(assert_client_safe(value, f"{path}[{index}]"))
    return offenders
