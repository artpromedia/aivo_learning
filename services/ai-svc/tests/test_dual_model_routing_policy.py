"""ADR 0024 — the deterministic routing policy, one test per rule, plus the
rollout ladder, the closed vocabularies' twins and the client-safety contract."""

from __future__ import annotations

import json
import os
import re
from pathlib import Path

import pytest

from ai_svc.agent.tiering import tier_chain
from ai_svc.routing import flags, policy
from ai_svc.routing.router import route
from ai_svc.routing.taxonomy import (
    CLIENT_FORBIDDEN_KEYS,
    HIGH_IMPACT_TASKS,
    MANDATORY_ADVANCED_TASKS,
    REASON_CODES,
    SERVED_POOLS,
    TASK_TYPES,
    THINKING_TASKS,
    VALIDATION_STAGES,
    RoutingSignals,
    assert_client_safe,
    normalize_grade_band,
    tutor_key_from_sku,
)
from ai_svc.services import self_hosted_route

REPO_ROOT = Path(__file__).resolve().parents[3]
REGISTRY = REPO_ROOT / "ml" / "model-registry"
MIGRATION = REPO_ROOT / "packages" / "db" / "drizzle" / "0264_dual_model_routing_ledger.sql"

DEFAULTS = {
    "default_model": "aivo-tutor",
    "advanced_model": "aivo-reasoner",
    "threshold": 0.7,
    "share_target": 0.8,
    "experiment_id": None,
    "repeated_failure_threshold": 2,
}


def decide(**signals):
    return policy.decide(RoutingSignals(**signals), **DEFAULTS)


@pytest.mark.parametrize("environment", ["production", "staging"])
def test_deployed_pool_selection_uses_new_models_without_activating_learners(
    monkeypatch, environment
):
    for key in list(os.environ):
        if key.startswith("AIVO_"):
            monkeypatch.delenv(key)
    values = (
        REPO_ROOT / "infra" / "helm" / "aivo-service" / f"values-{environment}-ai-svc.yaml"
    ).read_text()
    env = dict(re.findall(r'^  (AIVO_\w+): "([^"]*)"$', values, re.MULTILINE))
    for key, value in env.items():
        monkeypatch.setenv(key, value)

    assert self_hosted_route.self_hosted_models() == {"aivo-tutor", "aivo-reasoner"}
    assert env.get("AIVO_SELF_HOSTED_DEFAULT_MODEL") == "aivo-tutor"
    # Hosted-vendor testing parks owned-first routing (AIVO_SELF_HOSTED_FIRST=off)
    # without changing the pinned pool, so the default only resolves when it is on.
    parked = env.get("AIVO_SELF_HOSTED_FIRST") == "off"
    assert self_hosted_route.default_self_hosted_model() == (None if parked else "aivo-tutor")
    assert self_hosted_route.lesson_generation_model_chain() == ("aivo-tutor", "aivo-reasoner")
    assert tier_chain("decision") == ["aivo-tutor"]
    assert tier_chain("teach") == ["aivo-tutor"]
    assert tier_chain("plan") == ["aivo-reasoner"]
    assert not self_hosted_route.should_try_self_hosted("aivo-educore")
    assert flags.resolve_mode("learner-tenant", is_synthetic=False) == ("shadow", "rollout_shadow")
    assert flags.resolve_mode("evaluation-tenant", is_synthetic=True) == (
        "active",
        "rollout_active",
    )
    assert flags.rollout_percent() == 0


# ── one test per routing rule ───────────────────────────────────────────


def test_everyday_tutoring_goes_to_the_default_pool_with_reasons():
    d = decide(task_type="tutor_conversation", tutor_key="nova", subject="math", grade_band="3-5")
    assert d.selected_model == "aivo-tutor" and d.pool == "default-tutoring"
    assert "default_pool" in d.reason_codes and "latency_sensitive" in d.reason_codes
    assert d.thinking_mode == "non_thinking"
    assert d.escalation_eligible and d.fallback_eligible and not d.high_impact
    assert d.policy_version == policy.POLICY_VERSION


@pytest.mark.parametrize("task", sorted(MANDATORY_ADVANCED_TASKS))
def test_mandatory_tasks_always_select_the_advanced_pool(task):
    d = decide(task_type=task)
    assert d.selected_model == "aivo-reasoner" and d.pool == "advanced-reasoning"
    assert "task_mandatory_advanced" in d.reason_codes
    assert not d.escalation_eligible  # nowhere further to go


def test_images_or_documents_force_the_advanced_pool():
    assert decide(task_type="tutor_conversation", has_images=True).pool == "advanced-reasoning"
    assert "images_present" in decide(task_type="hint", has_images=True).reason_codes
    assert "documents_present" in decide(task_type="summarization", has_documents=True).reason_codes


def test_formal_assessment_flag_forces_the_advanced_pool():
    d = decide(task_type="practice_generation", formal_assessment=True)
    assert d.pool == "advanced-reasoning" and "formal_assessment" in d.reason_codes


def test_repeated_failure_threshold_is_configurable_and_exact():
    assert decide(task_type="hint", repeated_failure_count=1).pool == "default-tutoring"
    d = decide(task_type="hint", repeated_failure_count=2)
    assert d.pool == "advanced-reasoning" and "repeated_failure" in d.reason_codes
    strict = policy.decide(
        RoutingSignals(task_type="hint", repeated_failure_count=2),
        **{**DEFAULTS, "repeated_failure_threshold": 3},
    )
    assert strict.pool == "default-tutoring"


def test_low_confidence_conflict_and_iep_signals_escalate():
    assert (
        "prior_low_confidence" in decide(task_type="hint", prior_low_confidence=True).reason_codes
    )
    assert (
        "curriculum_conflict_unresolved"
        in decide(task_type="lesson_delivery", curriculum_conflict_unresolved=True).reason_codes
    )
    d = decide(task_type="summarization", high_impact_iep=True)
    assert d.pool == "advanced-reasoning" and "high_impact_iep" in d.reason_codes


def test_complexity_threshold_is_deterministic_and_explainable():
    signals = RoutingSignals(
        task_type="multi_step_reasoning",  # reasoning_task 0.30
        subject="math",  # stem 0.20
        grade_band="9-12",  # upper 0.15
        learner_message_chars=900,  # long 0.20
    )
    score, features = policy.complexity_score(signals)
    assert score == pytest.approx(0.85)
    assert set(features) == {"reasoning_task", "stem_subject", "upper_grade_band", "long_message"}
    d = policy.decide(signals, **DEFAULTS)
    assert d.pool == "advanced-reasoning" and "complexity_above_threshold" in d.reason_codes
    assert d.complexity_features == features
    lenient = policy.decide(signals, **{**DEFAULTS, "threshold": 0.9})
    assert lenient.pool == "default-tutoring"


def test_thinking_request_moves_a_default_task_to_the_advanced_pool():
    d = decide(task_type="tutor_conversation", requested_thinking="thinking")
    assert d.pool == "advanced-reasoning" and "thinking_requested" in d.reason_codes


def test_thinking_mode_only_on_the_advanced_pool_for_reasoning_tasks():
    assert decide(task_type="visual_homework").thinking_mode == "non_thinking"
    assert decide(task_type="complex_stem").thinking_mode == "thinking"
    assert decide(task_type="tutor_conversation", subject="math").thinking_mode == "non_thinking"
    for task in THINKING_TASKS:
        assert decide(task_type=task, formal_assessment=True).thinking_mode == "thinking"


@pytest.mark.parametrize("task", sorted(HIGH_IMPACT_TASKS))
def test_high_impact_tasks_never_fall_back(task):
    d = decide(task_type=task)
    assert d.high_impact and not d.fallback_eligible
    assert "high_impact_task" in d.reason_codes
    assert d.pool == "advanced-reasoning"


def test_budgets_are_bounded_by_the_pool_ceiling():
    assert decide(task_type="assessment_generation").token_budget == 4096
    assert decide(task_type="lesson_delivery").token_budget == 2048
    assert decide(task_type="hint").token_budget == 400
    assert decide(task_type="visual_homework").latency_budget_ms == 45000
    assert decide(task_type="tutor_conversation").latency_budget_ms == 8000


def test_validation_requirements_follow_the_task():
    hint = decide(task_type="hint").validation_requirements
    assert "answer_leakage" in hint and "deterministic_math" in hint and "schema" in hint
    lesson = decide(task_type="lesson_delivery").validation_requirements
    assert "curriculum_grounding" in lesson and "citations" in lesson
    assert (
        "accessibility"
        in decide(task_type="hint", accessibility_needs=True).validation_requirements
    )
    for stage in decide(task_type="iep_adaptation").validation_requirements:
        assert stage in VALIDATION_STAGES


def test_decisions_are_deterministic():
    signals = RoutingSignals(task_type="hint", subject="math", grade_band="6-8", turn_count=9)
    a = policy.decide(signals, **DEFAULTS).receipt_view()
    b = policy.decide(signals, **DEFAULTS).receipt_view()
    assert a == b


def test_receipt_view_uses_only_closed_keys_and_no_content():
    d = decide(task_type="tutor_conversation", tutor_key="nova", grade_band="3-5", surface="ios")
    view = d.receipt_view()
    allowed = _allowed_keys("ai_routing_receipts_routing_keys_ck")
    assert set(view) <= allowed, set(view) - allowed
    assert {"selectedModel", "pool", "reasonCodes", "policyVersion"} <= set(view)
    for code in view["reasonCodes"]:
        assert code.split(":", 1)[0] in REASON_CODES
    json.dumps(view)  # serialisable


# ── the rollout ladder ─────────────────────────────────────────────────


@pytest.fixture(autouse=True)
def _clean_env(monkeypatch):
    for name in (
        flags.FEATURE_ENV,
        flags.KILL_ENV,
        flags.STAGE_ENV,
        flags.PILOT_TENANTS_ENV,
        flags.STAFF_TENANTS_ENV,
        flags.PERCENT_ENV,
        flags.SHARE_TARGET_ENV,
        flags.COMPLEXITY_THRESHOLD_ENV,
        flags.EXPERIMENT_ID_ENV,
        flags.DEFAULT_MODEL_ENV,
        flags.ADVANCED_MODEL_ENV,
    ):
        monkeypatch.delenv(name, raising=False)


def test_disabled_by_default_means_no_decision_at_all():
    d = route(RoutingSignals(task_type="hint"), tenant_id="t1")
    assert d.mode == "off" and d.selected_model is None and d.reason_codes == ["feature_disabled"]


def test_kill_switch_beats_the_flag_and_the_stage(monkeypatch):
    monkeypatch.setenv(flags.FEATURE_ENV, "true")
    monkeypatch.setenv(flags.STAGE_ENV, "ga")
    monkeypatch.setenv(flags.KILL_ENV, "1")
    d = route(RoutingSignals(task_type="hint"), tenant_id="t1")
    assert d.mode == "off" and d.reason_codes == ["kill_switch"]


@pytest.mark.parametrize(
    ("stage", "tenant", "kwargs", "expected"),
    [
        ("disabled", "t1", {}, "off"),
        ("internal_eval", "t1", {}, "shadow"),
        ("internal_eval", "t1", {"is_synthetic": True}, "active"),
        ("shadow", "t1", {}, "shadow"),
        ("staff_synthetic", "t1", {}, "shadow"),
        ("staff_synthetic", "t1", {"is_staff": True}, "active"),
        ("pilot_tenants", "other", {}, "shadow"),
        ("pilot_tenants", "pilot-a", {}, "active"),
        ("ga", None, {}, "active"),
    ],
)
def test_rollout_ladder(monkeypatch, stage, tenant, kwargs, expected):
    monkeypatch.setenv(flags.FEATURE_ENV, "true")
    monkeypatch.setenv(flags.STAGE_ENV, stage)
    monkeypatch.setenv(flags.PILOT_TENANTS_ENV, "pilot-a,pilot-b")
    d = route(RoutingSignals(task_type="hint"), tenant_id=tenant, **kwargs)
    assert d.mode == expected
    if expected != "off":
        assert d.selected_model in ("aivo-tutor", "aivo-reasoner")
        assert d.rollout_stage == stage


def test_percentage_stage_is_a_stable_tenant_cohort(monkeypatch):
    monkeypatch.setenv(flags.FEATURE_ENV, "true")
    monkeypatch.setenv(flags.STAGE_ENV, "percentage")
    monkeypatch.setenv(flags.PERCENT_ENV, "50")
    modes = {
        t: route(RoutingSignals(task_type="hint"), tenant_id=t).mode
        for t in (f"t{i}" for i in range(40))
    }
    assert set(modes.values()) == {"active", "shadow"}
    again = {t: route(RoutingSignals(task_type="hint"), tenant_id=t).mode for t in modes}
    assert again == modes  # no per-request flapping
    assert route(RoutingSignals(task_type="hint"), tenant_id=None).mode == "shadow"  # fail-safe
    monkeypatch.setenv(flags.PERCENT_ENV, "100")
    assert all(route(RoutingSignals(task_type="hint"), tenant_id=t).mode == "active" for t in modes)


def test_share_target_and_threshold_are_clamped_to_the_operational_band(monkeypatch):
    monkeypatch.setenv(flags.SHARE_TARGET_ENV, "0.95")
    assert flags.default_share_target() == 0.85
    monkeypatch.setenv(flags.SHARE_TARGET_ENV, "0.1")
    assert flags.default_share_target() == 0.70
    monkeypatch.setenv(flags.SHARE_TARGET_ENV, "nope")
    assert flags.default_share_target() == 0.80
    monkeypatch.setenv(flags.COMPLEXITY_THRESHOLD_ENV, "0.2")
    assert flags.complexity_threshold() == 0.5


def test_model_id_overrides_must_be_aivo_family_ids(monkeypatch):
    monkeypatch.setenv(flags.DEFAULT_MODEL_ENV, "openai/gpt-5.5")
    assert flags.default_model_id() == "aivo-tutor"
    monkeypatch.setenv(flags.ADVANCED_MODEL_ENV, "aivo-educore")
    assert flags.advanced_model_id() == "aivo-educore"


def test_unknown_task_type_is_refused():
    with pytest.raises(ValueError, match="unknown task type"):
        route(RoutingSignals(task_type="chit_chat"), tenant_id="t1")


# ── vocabularies are twins of the registry and the database ────────────


def test_task_types_are_the_registry_capabilities():
    capabilities: set[str] = set()
    for path in REGISTRY.glob("*.json"):
        data = json.loads(path.read_text())
        if "capabilities" in data:
            capabilities.update(data["capabilities"])
    assert capabilities == set(TASK_TYPES)


def _allowed_keys(constraint: str) -> set[str]:
    sql = MIGRATION.read_text()
    block = sql.split(f"('{constraint}',", 1)[1].split("$c$),", 1)[0]
    arrays = re.findall(r"ARRAY\[(.*?)\]", block, re.S)
    keys: set[str] = set()
    for array in arrays:
        keys.update(re.findall(r"'([A-Za-z]+)'", array))
    return keys


def test_high_impact_tasks_match_the_review_queue_check():
    sql = MIGRATION.read_text()
    block = sql.split('"ai_routing_review_queue_task_type_ck"', 1)[1].split("),", 1)[0]
    assert set(re.findall(r"'([a-z_]+)'", block)) == HIGH_IMPACT_TASKS


def test_served_pools_match_the_receipt_check():
    sql = MIGRATION.read_text()
    block = sql.split("('ai_routing_receipts_served_pool_ck',", 1)[1].split("$c$),", 1)[0]
    assert set(re.findall(r"'([a-z-]+)'", block)) == set(SERVED_POOLS)


# ── learner clients never see routing internals ────────────────────────


def test_route_response_models_carry_no_routing_internals():
    from ai_svc.agent.loop import TurnResult
    from ai_svc.routes.generate import ContentResponse, TutorChatResponse

    for model in (TutorChatResponse, ContentResponse, TurnResult):
        assert not (set(model.model_fields) & CLIENT_FORBIDDEN_KEYS), model.__name__
    payload = {
        "response": "hi",
        "model": "x",
        "gated": False,
        "nested": {"pool": "advanced-reasoning"},
    }
    assert assert_client_safe(payload) == ["$.nested.pool"]


def test_signal_helpers_normalise_closed_values():
    assert normalize_grade_band("K") == "k-2" and normalize_grade_band(7) == "6-8"
    assert normalize_grade_band("grade 11") == "9-12" and normalize_grade_band("") is None
    # Four-area Discovery P04 (NEW-fractional-5.5): a fractional grade is an
    # uncalibrated estimate, never a band. Stripping the dot would place "5.5"
    # at "9-12" (55), three bands too high — reject it instead.
    assert normalize_grade_band("5.5") is None
    assert normalize_grade_band("7.0") is None
    assert tutor_key_from_sku("ADDON_TUTOR_MATH") == "nova" and tutor_key_from_sku("Nova") == "nova"
    assert tutor_key_from_sku("ADDON_TUTOR_UNKNOWN") is None
    n = RoutingSignals(
        task_type="hint", tenancy_kind="District", surface="iOS", functioning_level="weird"
    ).normalized()
    assert (n.tenancy_kind, n.surface, n.functioning_level) == ("district", "ios", "STANDARD")
