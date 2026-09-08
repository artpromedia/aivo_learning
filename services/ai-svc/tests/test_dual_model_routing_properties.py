"""ADR 0024 — property-based invariants of the routing policy and the
validation score (hypothesis)."""

from __future__ import annotations

import json

from hypothesis import given, settings, strategies as st

from ai_svc.routing import policy
from ai_svc.routing.taxonomy import (
    GRADE_BANDS,
    HIGH_IMPACT_TASKS,
    MANDATORY_ADVANCED_TASKS,
    REASON_CODES,
    SUBJECTS,
    TASK_TYPES,
    THINKING_MODES,
    RoutingSignals,
)
from ai_svc.routing.validation import StageVerdict, ValidationReport

DEFAULTS = {
    "default_model": "aivo-tutor",
    "advanced_model": "aivo-reasoner",
    "threshold": 0.7,
    "share_target": 0.8,
    "experiment_id": None,
    "repeated_failure_threshold": 2,
}

signals_st = st.builds(
    RoutingSignals,
    task_type=st.sampled_from(TASK_TYPES),
    subject=st.one_of(st.none(), st.sampled_from(SUBJECTS)),
    grade_band=st.one_of(st.none(), st.sampled_from(GRADE_BANDS)),
    has_images=st.booleans(),
    has_documents=st.booleans(),
    formal_assessment=st.booleans(),
    learner_message_chars=st.integers(min_value=0, max_value=5000),
    turn_count=st.integers(min_value=0, max_value=50),
    repeated_failure_count=st.integers(min_value=0, max_value=6),
    prior_low_confidence=st.booleans(),
    curriculum_conflict_unresolved=st.booleans(),
    high_impact_iep=st.booleans(),
    accessibility_needs=st.booleans(),
    latency_sensitive=st.booleans(),
    tool_use=st.booleans(),
    structured_output=st.booleans(),
    mastery_trend=st.one_of(st.none(), st.sampled_from(["declining", "stable", "improving"])),
    current_mastery=st.one_of(st.none(), st.floats(min_value=0.0, max_value=1.0)),
    requested_thinking=st.one_of(st.none(), st.sampled_from(THINKING_MODES)),
)


@settings(max_examples=300, deadline=None)
@given(signals_st)
def test_decision_invariants(signals):
    d = policy.decide(signals, **DEFAULTS)
    e = policy.decide(signals, **DEFAULTS)
    assert d == e  # deterministic
    assert d.pool in ("default-tutoring", "advanced-reasoning")
    assert 0.0 <= d.complexity_score <= 1.0
    assert d.token_budget <= policy.POOL_OUTPUT_CEILING[str(d.pool)]
    assert d.thinking_mode in THINKING_MODES
    if d.pool == "default-tutoring":
        assert d.thinking_mode == "non_thinking" and d.escalation_eligible
    else:
        assert not d.escalation_eligible
    if signals.task_type in MANDATORY_ADVANCED_TASKS or signals.has_images or signals.has_documents:
        assert d.pool == "advanced-reasoning"
    if signals.task_type in HIGH_IMPACT_TASKS:
        assert d.high_impact and not d.fallback_eligible and d.pool == "advanced-reasoning"
    else:
        assert not d.high_impact and d.fallback_eligible
    if signals.requested_thinking == "thinking":
        assert d.pool == "advanced-reasoning"
    for code in d.reason_codes:
        assert code.split(":", 1)[0] in REASON_CODES
    assert "schema" in d.validation_requirements
    view = d.receipt_view()
    json.dumps(view)
    assert view["shadow"] is False


@settings(max_examples=200, deadline=None)
@given(signals_st, st.floats(min_value=0.5, max_value=0.95))
def test_a_stricter_threshold_never_moves_a_request_to_the_advanced_pool(signals, threshold):
    """Raising the complexity threshold can only keep MORE on the default pool."""
    lenient = policy.decide(signals, **{**DEFAULTS, "threshold": threshold})
    strict = policy.decide(signals, **{**DEFAULTS, "threshold": min(0.95, threshold + 0.05)})
    if lenient.pool == "default-tutoring":
        assert strict.pool == "default-tutoring"


@settings(max_examples=200, deadline=None)
@given(signals_st)
def test_adding_a_mandatory_signal_never_downgrades(signals):
    base = policy.decide(signals, **DEFAULTS)
    stronger = policy.decide(signals.model_copy(update={"has_images": True}), **DEFAULTS)
    assert stronger.pool == "advanced-reasoning"
    if base.pool == "advanced-reasoning":
        assert stronger.selected_model == base.selected_model


@settings(max_examples=200, deadline=None)
@given(st.integers(min_value=0, max_value=13), st.integers(min_value=0, max_value=5))
def test_validation_score_is_derived_from_verdicts_only(warnings, failures):
    stages = [StageVerdict(f"s{i}", "warn", "w") for i in range(warnings)]
    stages += [StageVerdict(f"f{i}", "fail", "f") for i in range(failures)]
    report = ValidationReport(
        verdict="fail" if failures else "pass", stages=stages, requirements=[]
    )
    expected = max(0.0, min(1.0, round(1.0 - 0.1 * warnings - failures, 3)))
    assert report.validation_score == expected
    assert report.low_confidence == (expected < 0.8)
    if failures:
        assert report.verdict == "fail" and report.validation_score == 0.0
