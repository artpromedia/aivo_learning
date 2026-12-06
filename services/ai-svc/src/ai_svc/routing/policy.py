"""The deterministic routing policy (ADR 0024) — pure functions of the
signals, versioned, explainable.

Every rule below emits a reason code; the complexity score is a weighted
sum of named features so a decision can always be reconstructed from its
receipt. The default pool is the default; the advanced pool is selected
only by a rule that names why.
"""

from __future__ import annotations

from .taxonomy import (
    HIGH_IMPACT_TASKS,
    MANDATORY_ADVANCED_TASKS,
    STEM_SUBJECTS,
    THINKING_TASKS,
    RoutingDecision,
    RoutingSignals,
)

POLICY_VERSION = "aivo-routing-policy/1.0.0"

#: Named complexity features and their weights (sum clamped to 1.0).
COMPLEXITY_WEIGHTS: dict[str, float] = {
    "stem_subject": 0.20,
    "upper_grade_band": 0.15,
    "long_message": 0.20,
    "multi_turn": 0.10,
    "repeated_failure": 0.20,
    "declining_mastery": 0.15,
    "tool_use": 0.10,
    "structured_output": 0.05,
    "reasoning_task": 0.30,
    "low_mastery": 0.10,
}
LONG_MESSAGE_CHARS = 600
MULTI_TURN_COUNT = 8
LOW_MASTERY = 0.35
#: Task types whose nature is multi-step even when not mandatory-advanced
#: (practice generation is templated work and stays on the default pool
#: unless another signal escalates it).
REASONING_TASKS: frozenset[str] = frozenset({"multi_step_reasoning", "misconception_diagnosis"})

#: Per-task latency budgets (ms) and output-token budgets.
LATENCY_BUDGET_MS: dict[str, int] = {
    "tutor_conversation": 8000,
    "hint": 6000,
    "encouragement": 4000,
    "lesson_delivery": 15000,
    "grade_level_rewrite": 10000,
    "accessibility_adaptation": 10000,
    "summarization": 10000,
    "translation": 10000,
    "curriculum_question": 10000,
    "practice_generation": 20000,
    "lesson_overview_extension": 30000,
    "complex_stem": 30000,
    "multi_step_reasoning": 30000,
    "visual_homework": 45000,
    "document_understanding": 45000,
    "misconception_diagnosis": 20000,
    "assessment_generation": 60000,
    "assessment_review": 45000,
    "learning_path_decision": 45000,
    "iep_adaptation": 45000,
    "verification": 30000,
}
TOKEN_BUDGET: dict[str, int] = {
    "tutor_conversation": 1024,
    "hint": 400,
    "encouragement": 200,
    "lesson_delivery": 2048,
    "grade_level_rewrite": 1024,
    "accessibility_adaptation": 1024,
    "summarization": 800,
    "translation": 1024,
    "curriculum_question": 800,
    "practice_generation": 2048,
    "lesson_overview_extension": 2048,
    "complex_stem": 2048,
    "multi_step_reasoning": 2048,
    "visual_homework": 3000,
    "document_understanding": 3000,
    "misconception_diagnosis": 1024,
    "assessment_generation": 4096,
    "assessment_review": 2048,
    "learning_path_decision": 2048,
    "iep_adaptation": 2048,
    "verification": 1024,
}
#: Pool output ceilings (twin of the registry's contextWindow.maxOutputTokens).
POOL_OUTPUT_CEILING: dict[str, int] = {"default-tutoring": 2048, "advanced-reasoning": 4096}

#: Validation requirements by task type (the pipeline's closed stage names).
#: encouragement / hint / tutor_conversation deliberately carry NO
#: curriculum_grounding or citations requirement: short supportive text must
#: never bear a citation burden (F12-2) — do not add one here.
_BASE_REQUIREMENTS: tuple[str, ...] = (
    "schema",
    "reading_level",
    "age_appropriateness",
    "policy",
    "unsupported_claims",
    "hallucination_indicators",
    "safety_escalation",
    "pii",
)
_TASK_REQUIREMENTS: dict[str, tuple[str, ...]] = {
    "tutor_conversation": ("answer_leakage",),
    "hint": ("answer_leakage", "deterministic_math"),
    "lesson_delivery": ("curriculum_grounding", "citations", "deterministic_math"),
    "curriculum_question": ("curriculum_grounding", "citations"),
    "practice_generation": ("curriculum_grounding", "deterministic_math", "answer_leakage"),
    "complex_stem": ("deterministic_math", "citations"),
    "multi_step_reasoning": ("deterministic_math",),
    "visual_homework": ("deterministic_math",),
    "document_understanding": ("citations",),
    "misconception_diagnosis": ("deterministic_math",),
    "assessment_generation": ("curriculum_grounding", "deterministic_math", "answer_leakage"),
    "assessment_review": ("curriculum_grounding", "deterministic_math"),
    "learning_path_decision": ("curriculum_grounding", "citations"),
    "iep_adaptation": ("citations", "accessibility"),
    "accessibility_adaptation": ("accessibility",),
    "grade_level_rewrite": ("curriculum_grounding",),
    "verification": ("deterministic_math", "citations"),
}


def complexity_score(signals: RoutingSignals) -> tuple[float, dict[str, float]]:
    """``(score, active features)`` — deterministic, explainable."""
    features: dict[str, float] = {}

    def on(name: str) -> None:
        features[name] = COMPLEXITY_WEIGHTS[name]

    if signals.subject in STEM_SUBJECTS:
        on("stem_subject")
    if signals.grade_band in ("6-8", "9-12"):
        on("upper_grade_band")
    if signals.learner_message_chars >= LONG_MESSAGE_CHARS:
        on("long_message")
    if signals.turn_count >= MULTI_TURN_COUNT:
        on("multi_turn")
    if signals.repeated_failure_count >= 1:
        on("repeated_failure")
    if signals.mastery_trend == "declining":
        on("declining_mastery")
    if signals.current_mastery is not None and signals.current_mastery < LOW_MASTERY:
        on("low_mastery")
    if signals.tool_use:
        on("tool_use")
    if signals.structured_output:
        on("structured_output")
    if signals.task_type in REASONING_TASKS:
        on("reasoning_task")
    return min(1.0, round(sum(features.values()), 4)), features


def validation_requirements(signals: RoutingSignals) -> list[str]:
    ordered: list[str] = list(_BASE_REQUIREMENTS)
    for stage in _TASK_REQUIREMENTS.get(signals.task_type, ()):
        if stage not in ordered:
            ordered.append(stage)
    if signals.accessibility_needs and "accessibility" not in ordered:
        ordered.append("accessibility")
    return ordered


def decide(
    raw: RoutingSignals,
    *,
    default_model: str,
    advanced_model: str,
    threshold: float,
    share_target: float,
    experiment_id: str | None,
    repeated_failure_threshold: int,
) -> RoutingDecision:
    """The policy proper. ``mode`` / ``rollout_stage`` are stamped by the
    router; this function never reads the environment."""
    signals = raw.normalized()
    reasons: list[str] = []
    advanced = False

    if signals.task_type in MANDATORY_ADVANCED_TASKS:
        reasons.append("task_mandatory_advanced")
        advanced = True
    if signals.has_images:
        reasons.append("images_present")
        advanced = True
    if signals.has_documents:
        reasons.append("documents_present")
        advanced = True
    if signals.formal_assessment:
        reasons.append("formal_assessment")
        advanced = True
    if signals.repeated_failure_count >= repeated_failure_threshold:
        reasons.append("repeated_failure")
        advanced = True
    if signals.prior_low_confidence:
        reasons.append("prior_low_confidence")
        advanced = True
    if signals.curriculum_conflict_unresolved:
        reasons.append("curriculum_conflict_unresolved")
        advanced = True
    if signals.high_impact_iep:
        reasons.append("high_impact_iep")
        advanced = True

    score, features = complexity_score(signals)
    if score >= threshold:
        reasons.append("complexity_above_threshold")
        advanced = True
    if signals.requested_thinking == "thinking" and not advanced:
        reasons.append("thinking_requested")
        advanced = True

    high_impact = signals.task_type in HIGH_IMPACT_TASKS
    if high_impact:
        reasons.append("high_impact_task")
    if not advanced:
        reasons.append("default_pool")
        if signals.latency_sensitive:
            reasons.append("latency_sensitive")

    pool = "advanced-reasoning" if advanced else "default-tutoring"
    thinking = "thinking" if advanced and signals.task_type in THINKING_TASKS else "non_thinking"
    token_budget = min(TOKEN_BUDGET.get(signals.task_type, 1024), POOL_OUTPUT_CEILING[pool])
    return RoutingDecision(
        selected_model=advanced_model if advanced else default_model,
        pool=pool,
        reason_codes=reasons,
        policy_version=POLICY_VERSION,
        complexity_score=score,
        complexity_features=features,
        validation_requirements=validation_requirements(signals),
        # A high-impact task never falls back to a lesser answer; anything
        # else may use the configured fallback chain.
        fallback_eligible=not high_impact,
        # Only a default-pool decision has somewhere to escalate to.
        escalation_eligible=not advanced,
        high_impact=high_impact,
        thinking_mode=thinking,
        latency_budget_ms=LATENCY_BUDGET_MS.get(signals.task_type, 10000),
        token_budget=token_budget,
        experiment_id=experiment_id,
        default_share_target=share_target,
        task_type=signals.task_type,
        tutor_key=signals.tutor_key,
        grade_band=signals.grade_band,
        surface=signals.surface,
        tenancy_kind=signals.tenancy_kind,
    )
