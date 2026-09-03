"""Tenant-isolation, request-control, media, rollout and observability
tests (Prompt 03, WS3/WS5/WS6). Includes the charter's adversarial cases."""

from __future__ import annotations

import time
import uuid

import pytest

from model_serving_svc.media_refs import (
    MediaRefRejected,
    MediaUrlPolicy,
    new_media_uuid,
    sign_media_url,
    validate_media_url,
    validate_media_uuid,
)
from model_serving_svc.observability import (
    UnsafeLabelError,
    assert_safe_labels,
    metric_contract,
    safe_span_attributes,
)
from model_serving_svc.request_controls import (
    AdmissionController,
    RequestShape,
    TenantLimits,
)
from model_serving_svc.rollout import (
    ADVANCE_GATES,
    CANARY_STAGES,
    CanaryState,
    GateEvidence,
    routes_to_canary,
    shadow_comparison_record,
)

# ── Media: cache-collision + ownership (adversarial) ──────────────────


def test_random_media_uuid_is_accepted():
    validate_media_uuid(new_media_uuid())


@pytest.mark.parametrize(
    "bad",
    [
        "homework_photo.jpg",
        "learner-42",
        "00000000-0000-0000-0000-000000000001",
        "12345",
        "tenant-acme-0007",
    ],
)
def test_predictable_or_derived_media_uuids_are_refused(bad):
    with pytest.raises(MediaRefRejected):
        validate_media_uuid(bad, forbidden_identifiers=("learner-42", "tenant-acme"))


def test_media_uuid_containing_an_identifier_is_refused():
    # A uuid4-shaped value that embeds a learner id is still derived.
    derived = str(uuid.uuid4())
    with pytest.raises(MediaRefRejected, match="media-uuid-contains-identifier"):
        validate_media_uuid(derived, forbidden_identifiers=(derived[:8],))


def _policy():
    return MediaUrlPolicy(allowed_hosts=("media.aivo-internal.test",), max_ttl_seconds=300)


def test_signed_tenant_bound_media_url_is_accepted():
    now = time.time()
    url = sign_media_url(
        "https://media.aivo-internal.test", "/objects/abc", "tenant-a", int(now + 120), "sec"
    )
    ref = validate_media_url(url, "tenant-a", _policy(), now, "sec")
    assert ref["tenantBoundary"] == "tenant-a"


def test_cross_tenant_media_object_is_refused():
    now = time.time()
    url = sign_media_url(
        "https://media.aivo-internal.test", "/objects/abc", "tenant-a", int(now + 120), "sec"
    )
    with pytest.raises(MediaRefRejected, match="media-object-not-owned-by-tenant"):
        validate_media_url(url, "tenant-b", _policy(), now, "sec")


def test_local_media_paths_and_foreign_hosts_are_refused():
    now = time.time()
    with pytest.raises(MediaRefRejected, match="local-media-path-refused"):
        validate_media_url("file:///etc/passwd", "tenant-a", _policy(), now, "sec")
    with pytest.raises(MediaRefRejected, match="local-media-path-refused"):
        validate_media_url("/var/lib/media/x.png", "tenant-a", _policy(), now, "sec")
    url = sign_media_url("https://evil.test", "/objects/abc", "tenant-a", int(now + 120), "sec")
    with pytest.raises(MediaRefRejected, match="media-host-not-allowed"):
        validate_media_url(url, "tenant-a", _policy(), now, "sec")


def test_expired_and_overlong_and_tampered_media_urls_are_refused():
    now = time.time()
    expired = sign_media_url(
        "https://media.aivo-internal.test", "/o/a", "tenant-a", int(now - 10), "sec"
    )
    with pytest.raises(MediaRefRejected, match="media-url-expired"):
        validate_media_url(expired, "tenant-a", _policy(), now, "sec")
    long_lived = sign_media_url(
        "https://media.aivo-internal.test", "/o/a", "tenant-a", int(now + 86400), "sec"
    )
    with pytest.raises(MediaRefRejected, match="ttl-too-long"):
        validate_media_url(long_lived, "tenant-a", _policy(), now, "sec")
    tampered = sign_media_url(
        "https://media.aivo-internal.test", "/o/a", "tenant-a", int(now + 120), "sec"
    ).replace("/o/a", "/o/other")
    with pytest.raises(MediaRefRejected, match="signature-mismatch"):
        validate_media_url(tampered, "tenant-a", _policy(), now, "sec")


# ── Request + cost controls ───────────────────────────────────────────


def test_shape_ceilings_shed_before_any_gpu_work():
    controller = AdmissionController(TenantLimits(max_output_tokens=100))
    decision = controller.admit("t", "aivo-educore", RequestShape(output_tokens=500))
    assert not decision.admitted and decision.reason == "output-tokens-exceeded"
    envelope = decision.as_envelope("aivo-educore")
    assert envelope["unavailable"]["reasonCodes"] == ["output-tokens-exceeded"]


def test_rate_limit_and_quota_and_budget_shed():
    controller = AdmissionController(
        TenantLimits(requests_per_minute=2, monthly_gpu_budget_usd=0.01)
    )
    assert controller.admit("t", "m", RequestShape(), now=1.0).admitted
    assert controller.admit("t", "m", RequestShape(), now=1.1).admitted
    assert controller.admit("t", "m", RequestShape(), now=1.2).reason == "rate-limit-exceeded"
    controller2 = AdmissionController(TenantLimits(monthly_gpu_budget_usd=0.01))
    assert (
        controller2.admit("t", "m", RequestShape(estimated_cost_usd=1.0)).reason
        == "monthly-gpu-budget-exhausted"
    )


def test_non_idempotent_retry_is_not_blindly_allowed():
    controller = AdmissionController()
    decision = controller.admit("t", "m", RequestShape(attempt=2, idempotency_key=None))
    assert decision.reason == "retry-budget-exhausted"
    assert "not blindly idempotent" in decision.detail


def test_duplicate_request_detection():
    controller = AdmissionController()
    assert controller.admit("t", "m", RequestShape(idempotency_key="k1"), now=1.0).admitted
    assert (
        controller.admit("t", "m", RequestShape(idempotency_key="k1"), now=1.1).reason
        == "duplicate-request"
    )


def test_runaway_agent_loop_protection():
    controller = AdmissionController(TenantLimits(runaway_repeat_threshold=3))
    for i in range(3):
        assert controller.admit("t", "m", RequestShape(prompt_digest="d"), now=1.0 + i).admitted
    assert (
        controller.admit("t", "m", RequestShape(prompt_digest="d"), now=4.0).reason
        == "runaway-loop-detected"
    )


def test_bounded_queue_sheds_rather_than_growing():
    controller = AdmissionController(TenantLimits(concurrent_generations=1), max_queue_depth=0)
    controller.start("t")
    decision = controller.admit("t", "m", RequestShape())
    assert decision.reason == "queue-full" and decision.retry_after_seconds


def test_circuit_breaker_opens_after_failures():
    controller = AdmissionController()
    for _ in range(5):
        controller.start("t")
        controller.finish("t", "m", ok=False)
    assert controller.admit("t", "m", RequestShape()).reason == "circuit-open"


def test_snapshot_carries_no_identifiers():
    controller = AdmissionController()
    controller.start("tenant-acme")
    snapshot = controller.snapshot()
    assert "tenant-acme" not in str(snapshot)
    assert snapshot["trackedBoundaries"] == 1


# ── Shadow + canary ───────────────────────────────────────────────────


def test_shadow_record_stores_no_raw_content_and_writes_no_learner_state():
    record = shadow_comparison_record(
        request_id="req-1",
        production_output="the learner's answer text",
        shadow_output="candidate text",
        shadow_error=None,
        classifications={"safety": "pass", "schema": "pass"},
        latency_ms={"production": 100, "shadow": 130},
        cost_usd={"production": 0.001, "shadow": 0.0012},
    )
    blob = str(record)
    assert "the learner's answer text" not in blob
    assert "candidate text" not in blob
    assert record["productionDigest"].startswith("sha256:")
    assert record["learnerStateWrites"] == 0


def test_shadow_failure_is_recorded_without_affecting_the_learner():
    record = shadow_comparison_record(
        "req-2",
        "production answer",
        None,
        "runtime-timeout",
        {},
        {"production": 90},
        {"production": 0.001},
    )
    assert record["shadowAvailable"] is False
    assert record["agrees"] is None
    assert record["shadowError"] == "runtime-timeout"


def test_canary_routing_is_tenant_sticky_and_salted():
    salt = "server-secret"
    first = routes_to_canary("tenant-a", "dep-1", 25, salt)
    for _ in range(20):
        assert routes_to_canary("tenant-a", "dep-1", 25, salt) is first
    assert routes_to_canary("tenant-a", "dep-1", 0, salt) is False
    assert routes_to_canary("tenant-a", "dep-1", 100, salt) is True
    # A different server salt yields a different (unpredictable) mapping.
    flips = sum(
        routes_to_canary(f"tenant-{i}", "dep-1", 50, salt)
        != routes_to_canary(f"tenant-{i}", "dep-1", 50, "other-secret")
        for i in range(50)
    )
    assert flips > 0


def _all_gates_pass():
    return [GateEvidence(g, True) for g in ADVANCE_GATES if g != "human_release_authority_approval"]


def test_canary_never_advances_on_a_timer_alone():
    state = CanaryState("dep-new", "dep-prev")
    record = state.advance(_all_gates_pass(), human_approval=None)
    assert not record["approved"]
    assert any("human-approval-missing" in b for b in record["blockers"])
    assert state.stage_percent == 0


def test_canary_advances_only_with_every_gate_and_human_approval():
    state = CanaryState("dep-new", "dep-prev")
    approval = {
        "approver": "release.authority",
        "decidedAt": "2026-08-28T12:00:00Z",
        "rationale": "gates green",
    }
    record = state.advance(_all_gates_pass(), approval)
    assert record["approved"] and state.stage_percent == CANARY_STAGES[0]

    failing = _all_gates_pass()
    failing[0] = GateEvidence(ADVANCE_GATES[0], False, "only 12 samples")
    blocked = state.advance(failing, approval)
    assert not blocked["approved"]
    assert any("gate-failed:minimum_sample_size" in b for b in blocked["blockers"])


@pytest.mark.parametrize(
    "trigger",
    [
        "cross_tenant_violation",
        "pii_leakage",
        "safety_regression",
        "schema_regression",
        "latency_slo_breach",
        "cost_budget_breach",
        "error_rate_breach",
    ],
)
def test_automatic_rollback_needs_no_human(trigger):
    state = CanaryState("dep-new", "dep-prev", stage_percent=25)
    record = state.check_and_rollback({trigger: True})
    assert record is not None
    assert record["action"] == "automatic-rollback"
    assert record["rollbackDeploymentId"] == "dep-prev"
    assert state.stage_percent == 0 and state.rolled_back


def test_rolled_back_canary_cannot_be_advanced():
    state = CanaryState("dep-new", "dep-prev", stage_percent=25)
    state.check_and_rollback({"safety_regression": True})
    approval = {"approver": "a", "decidedAt": "2026-08-28T12:00:00Z", "rationale": "r"}
    record = state.advance(_all_gates_pass(), approval)
    assert not record["approved"]
    assert any("canary-rolled-back" in b for b in record["blockers"])


# ── Observability ─────────────────────────────────────────────────────


def test_safe_labels_accepted_and_identifier_labels_refused():
    assert_safe_labels({"model_id": "aivo-educore", "stage": "canary", "outcome": "ok"})
    with pytest.raises(UnsafeLabelError):
        assert_safe_labels({"tenant_id": "tenant-acme"})
    with pytest.raises(UnsafeLabelError):
        assert_safe_labels({"model_id": "learner-42@school.test"})


def test_span_attributes_strip_payloads_and_identifiers():
    safe = safe_span_attributes(
        {
            "deployment_id": "dep-1",
            "prompt": "learner's homework question",
            "completion_text": "the answer",
            "tenant_id": "tenant-acme",
            "latency_ms": 120,
        }
    )
    assert safe == {"deployment_id": "dep-1", "latency_ms": 120}


def test_metric_contract_is_published():
    contract = metric_contract()
    assert "aivo_cross_tenant_denials_total" in contract["metricFamilies"]
    assert "tenant_id" not in contract["allowedLabels"]
