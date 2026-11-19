"""CC-36 — guarded allowlisted canary controller (canary.py).

Local fakes and synthetic keys only: no GPU, no deployment, no real
approval. Every refusal path is proven; nothing here promotes anything.
"""

from __future__ import annotations

import hashlib
import hmac
import json

import pytest

from model_serving_svc import canary
from model_serving_svc.rollout import CANARY_HALT_TRIGGERS, ROLLBACK_TRIGGERS

KEY = "test-canary-key-cc36"
ENV = {"AIVO_TRAINING_RECEIPT_KEY_V1": KEY}
DIGEST = "sha256:" + "a" * 64
COHORT = ("ab" * 16, "cd" * 16)  # opaque 32-hex tenant-boundary hashes
WIDER = (*COHORT, "ef" * 16)


def _sign(document: dict, *, key: str = KEY, key_version: int = 1) -> dict:
    """Sign an approval exactly the way the release authority's tooling
    does (the aivo_ml.receipts convention): HMAC over signer\ntime\nsha."""
    payload = {k: v for k, v in document.items() if k != "signature"}
    digest = hashlib.sha256(
        json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()
    ).hexdigest()
    signed_at = "2026-09-03T00:00:00Z"
    mac = hmac.new(
        key.encode(), f"{document['approver']}\n{signed_at}\n{digest}".encode(), hashlib.sha256
    ).hexdigest()
    return {
        **payload,
        "signature": {
            "alg": "hmac-sha256",
            "keyVersion": key_version,
            "signer": document["approver"],
            "signedAt": signed_at,
            "payloadSha256": digest,
            "signature": mac,
        },
    }


def _approval(cohort=COHORT, purpose="start-canary", **overrides) -> dict:
    document = {
        "kind": "canary-approval/1",
        "approver": "release-authority-01",
        "decidedAt": "2026-09-03T00:00:00Z",
        "rationale": "sustained shadow complete; educator sign-off recorded",
        "purpose": purpose,
        "modelId": "aivo-educore",
        "candidateDeploymentId": "dep-candidate",
        "candidateArtifactDigest": DIGEST,
        "cohortDigest": canary.cohort_digest(cohort),
        "rollbackDeploymentId": "dep-previous",
        **overrides,
    }
    return _sign(document)


def _shadow(**overrides) -> canary.SustainedShadowEvidence:
    defaults = {
        "campaign_id": "shadow-educore-2026w36",
        "model_id": "aivo-educore",
        "candidate_deployment_id": "dep-candidate",
        "candidate_artifact_digest": DIGEST,
        "samples": 5000,
        "sample_target": 5000,
        "duration_seconds": 14 * 86400,
        "stop_triggers": ("sample_target_reached",),
        "isolation_violations": 0,
        "safety_flagged": 3,
        "schema_invalid": 10,
    }
    defaults.update(overrides)
    return canary.SustainedShadowEvidence(**defaults)


def _controller(**overrides) -> canary.CanaryController:
    defaults = {
        "model_id": "aivo-educore",
        "candidate_deployment_id": "dep-candidate",
        "candidate_artifact_digest": DIGEST,
        "rollback_deployment_id": "dep-previous",
        "hosted_fallback_route": "ai-svc:hosted-cascade",
        "cohort": COHORT,
    }
    defaults.update(overrides)
    return canary.CanaryController(**defaults)


def _running(**overrides) -> canary.CanaryController:
    controller = _controller(**overrides)
    ok, issues = controller.start(_approval(), _shadow(), env=ENV)
    assert ok, issues
    return controller


# ── start: refusal paths ─────────────────────────────────────────────


def test_starts_only_with_verified_approval_and_sustained_shadow():
    controller = _controller()
    ok, issues = controller.start(_approval(), _shadow(), env=ENV)
    assert ok and not issues and controller.state == "running"
    assert controller.history[0]["approved"] is True


def test_refuses_to_start_without_any_approval():
    controller = _controller()
    ok, issues = controller.start(None, _shadow(), env=ENV)
    assert not ok and controller.state == "declared"
    assert any(i.startswith("approval-required") for i in issues)


def test_refuses_to_start_without_shadow_evidence():
    controller = _controller()
    ok, issues = controller.start(_approval(), None, env=ENV)
    assert not ok
    assert any(i.startswith("sustained-shadow-missing") for i in issues)


def test_refuses_a_tampered_approval():
    approval = _approval()
    approval["rationale"] = "edited after signing"
    ok, issues = _controller().start(approval, _shadow(), env=ENV)
    assert not ok
    assert any("approval-payload-digest-mismatch" in i for i in issues)


def test_refuses_an_approval_signed_with_the_wrong_key():
    document = {k: v for k, v in _approval().items() if k != "signature"}
    forged = _sign(document, key="not-the-keyring-key")
    ok, issues = _controller().start(forged, _shadow(), env=ENV)
    assert not ok
    assert any("approval-signature-invalid" in i for i in issues)


def test_no_keyring_is_blocked_never_a_pass():
    ok, issues = _controller().start(_approval(), _shadow(), env={})
    assert not ok
    assert any("signing-keyring-unavailable" in i and "BLOCKED_REAL_ENV" in i for i in issues)


def test_refuses_an_approval_bound_to_a_different_candidate_or_cohort():
    wrong_candidate = _approval(candidateDeploymentId="dep-other")
    ok, issues = _controller().start(wrong_candidate, _shadow(), env=ENV)
    assert not ok
    assert any("approval-binding-mismatch:candidateDeploymentId" in i for i in issues)

    wrong_cohort = _approval(cohort=WIDER)  # signed for a DIFFERENT cohort
    ok, issues = _controller().start(wrong_cohort, _shadow(), env=ENV)
    assert not ok
    assert any("approval-binding-mismatch:cohortDigest" in i for i in issues)


def test_refuses_shadow_that_stopped_on_a_breach_or_violated_isolation():
    breach = _shadow(stop_triggers=("safety_flag_rate_breach",))
    ok, issues = _controller().start(_approval(), breach, env=ENV)
    assert not ok and any("shadow-stopped-by-breach" in i for i in issues)

    violated = _shadow(isolation_violations=1)
    ok, issues = _controller().start(_approval(), violated, env=ENV)
    assert not ok and any("shadow-isolation-violations" in i for i in issues)


def test_refuses_shadow_below_the_sustained_floors_or_for_another_artifact():
    small_target = _shadow(sample_target=10, samples=10)
    ok, issues = _controller().start(_approval(), small_target, env=ENV)
    assert not ok and any("shadow-sample-target-below-floor" in i for i in issues)

    short = _shadow(duration_seconds=3600)
    ok, issues = _controller().start(_approval(), short, env=ENV)
    assert not ok and any("shadow-duration-below-floor" in i for i in issues)

    other = _shadow(candidate_artifact_digest="sha256:" + "b" * 64)
    ok, issues = _controller().start(_approval(), other, env=ENV)
    assert not ok and any("shadow-artifact-digest-mismatch" in i for i in issues)


def test_refuses_to_start_under_kill_switch_or_without_fallback_or_rollback():
    ok, issues = _controller().start(_approval(), _shadow(), kill_switch_engaged=True, env=ENV)
    assert not ok and any("kill-switch-engaged" in i for i in issues)

    ok, issues = _controller().start(
        _approval(), _shadow(), hosted_fallback_available=False, env=ENV
    )
    assert not ok and any("hosted-fallback-unavailable" in i for i in issues)

    ok, issues = _controller().start(_approval(), _shadow(), rollback_target_healthy=False, env=ENV)
    assert not ok and any("rollback-target-unhealthy" in i for i in issues)


def test_declaration_requires_rollback_target_and_hosted_fallback():
    no_rollback = _controller(rollback_deployment_id="")
    assert any("rollback-target-required" in i for i in no_rollback.declaration_issues())
    self_rollback = _controller(rollback_deployment_id="dep-candidate")
    assert any("rollback-target-is-the-candidate" in i for i in self_rollback.declaration_issues())
    no_fallback = _controller(hosted_fallback_route=" ")
    assert any("hosted-fallback-required" in i for i in no_fallback.declaration_issues())


# ── cohort rules ─────────────────────────────────────────────────────


@pytest.mark.parametrize(
    "cohort,marker",
    [
        ((), "cohort-empty"),
        (("*",), "cohort-entry-not-opaque"),
        (("teacher@example.com",), "cohort-entry-not-opaque"),
        (("123e4567-e89b-12d3-a456-426614174000",), "cohort-entry-not-opaque"),
        (("ab" * 16, "ab" * 16), "cohort-duplicate-entries"),
        (tuple(f"{i:032x}" for i in range(6)), "cohort-too-large"),
    ],
)
def test_invalid_cohorts_are_refused(cohort, marker):
    assert any(marker in i for i in canary.validate_cohort(cohort, max_size=5))


def test_cohort_hard_cap_cannot_be_configured_away():
    issues = canary.validate_cohort(tuple(f"{i:032x}" for i in range(11)), max_size=50)
    assert any("cohort-max-size-out-of-range" in i for i in issues)


STUDENT_A = "c" * 32


def test_admit_routes_only_allowlisted_tenants_and_nothing_before_start():
    declared = _controller()
    assert declared.admit(COHORT[0], student_boundary=STUDENT_A, roster_member=True) == "baseline"
    controller = _running()
    # Student boundary and authenticated roster membership are mandatory (R20).
    assert controller.admit(COHORT[0]) == "baseline"
    assert controller.admit(COHORT[0], student_boundary=STUDENT_A, roster_member=False) == "baseline"
    assert controller.admit(COHORT[0], student_boundary=STUDENT_A, roster_member=True) == "canary"
    assert controller.admit(COHORT[1], student_boundary="d" * 32, roster_member=True) == "canary"
    assert controller.admit("ff" * 16, student_boundary=STUDENT_A, roster_member=True) == "baseline"
    assert controller.admit("*", student_boundary=STUDENT_A, roster_member=True) == "baseline"


# ── no automatic widening ────────────────────────────────────────────


def test_widening_requires_a_new_signed_approval_for_the_new_cohort():
    controller = _running()
    # The ORIGINAL approval (bound to the old cohort digest) cannot widen.
    ok, issues = controller.widen(WIDER, _approval(), env=ENV)
    assert not ok
    assert any(
        "approval-binding-mismatch:cohortDigest" in i or "approval-purpose-mismatch" in i
        for i in issues
    )
    assert controller.cohort == COHORT
    # A NEW approval signed for the NEW cohort digest with the widen purpose does.
    ok, issues = controller.widen(WIDER, _approval(cohort=WIDER, purpose="widen-canary"), env=ENV)
    assert ok, issues
    assert controller.admit(WIDER[2], student_boundary="e" * 32, roster_member=True) == "canary"


def test_widening_never_happens_without_any_approval_and_respects_the_cap():
    controller = _running()
    ok, issues = controller.widen(WIDER, None, env=ENV)
    assert not ok and controller.cohort == COHORT
    too_big = tuple(f"{i:032x}" for i in range(6))
    ok, issues = controller.widen(
        too_big, _approval(cohort=too_big, purpose="widen-canary"), env=ENV
    )
    assert not ok and any("cohort-too-large" in i for i in issues)


def test_nothing_in_the_controller_widens_on_its_own():
    """Structural: the only method that ever changes the cohort is
    widen(), and widen() demands a verified approval — there is no timer,
    stage or counter that grows the allowlist."""
    controller = _running()
    before = canary.cohort_digest(controller.cohort)
    # Drive everything except widen().
    controller.admit(COHORT[0], student_boundary=STUDENT_A, roster_member=True)
    controller.evaluate_auto_halt(canary.ArmStats(samples=10), canary.ArmStats(samples=10))
    assert canary.cohort_digest(controller.cohort) == before


# ── auto-halt ────────────────────────────────────────────────────────


def _arms(**canary_overrides):
    baseline = canary.ArmStats(samples=500, safety_flags=2, schema_failures=5, errors=3)
    arm = canary.ArmStats(samples=500)
    for key, value in canary_overrides.items():
        setattr(arm, key, value)
    return baseline, arm


def test_hard_events_halt_at_any_sample_size():
    for field_name, trigger in (
        ("isolation_violations", "cross_tenant_violation"),
        ("pii_findings", "pii_leakage"),
    ):
        controller = _running()
        baseline = canary.ArmStats(samples=1)
        arm = canary.ArmStats(samples=1)
        setattr(arm, field_name, 1)
        record = controller.evaluate_auto_halt(baseline, arm)
        assert record is not None and trigger in record["triggers"]
        assert controller.state == "halted"
        assert record["rollbackDeploymentId"] == "dep-previous"
        assert record["hostedFallbackRoute"] == "ai-svc:hosted-cascade"


def test_rate_regressions_halt_only_after_the_predeclared_minimum():
    controller = _running()
    # 60 safety flags in 100 canary samples vs 2/500 baseline — but below
    # the predeclared 200/arm minimum: no rate verdict yet, no halt.
    baseline = canary.ArmStats(samples=500, safety_flags=2)
    small = canary.ArmStats(samples=100, safety_flags=60)
    assert controller.evaluate_auto_halt(baseline, small) is None
    assert controller.state == "running"
    # At minimum samples the same regression halts with safety_regression.
    large = canary.ArmStats(samples=500, safety_flags=300)
    record = controller.evaluate_auto_halt(baseline, large)
    assert record is not None and "safety_regression" in record["triggers"]


@pytest.mark.parametrize(
    "overrides,trigger",
    [
        ({"schema_failures": 200}, "schema_regression"),
        ({"quality_regressions": 250}, "quality_regression"),
        ({"errors": 200}, "error_rate_breach"),
        ({"fallbacks": 250}, "fallback_rate_breach"),
        ({"latency_p95_ms": 9000}, "latency_slo_breach"),
    ],
)
def test_each_rate_and_slo_trigger_halts(overrides, trigger):
    controller = _running()
    baseline, arm = _arms(**overrides)
    record = controller.evaluate_auto_halt(baseline, arm)
    assert record is not None and trigger in record["triggers"]
    assert controller.state == "halted"


def test_cost_budget_kill_switch_and_fallback_loss_halt():
    controller = _running(plan=canary.ComparisonPlan(max_cost_usd=10.0))
    baseline, arm = _arms(cost_usd=25.0)
    record = controller.evaluate_auto_halt(baseline, arm)
    assert record is not None and "cost_budget_breach" in record["triggers"]

    controller = _running()
    record = controller.evaluate_auto_halt(
        canary.ArmStats(samples=1), canary.ArmStats(samples=1), kill_switch_engaged=True
    )
    assert record is not None and "kill_switch" in record["triggers"]

    controller = _running()
    record = controller.evaluate_auto_halt(
        canary.ArmStats(samples=1), canary.ArmStats(samples=1), hosted_fallback_available=False
    )
    assert record is not None and "hosted_fallback_unavailable" in record["triggers"]


def test_halt_is_terminal_removes_cohort_from_canary_and_blocks_widening():
    controller = _running()
    baseline, arm = _arms(pii_findings=1)
    record = controller.evaluate_auto_halt(baseline, arm)
    assert record is not None
    # Idempotent: a second evaluation returns None, state stays halted.
    assert controller.evaluate_auto_halt(baseline, arm) is None
    assert controller.admit(COHORT[0], student_boundary=STUDENT_A, roster_member=True) == "baseline"
    ok, issues = controller.widen(WIDER, _approval(cohort=WIDER, purpose="widen-canary"), env=ENV)
    assert not ok and any("canary-not-running:halted" in i for i in issues)
    # And it can never be started again.
    ok, issues = controller.start(_approval(), _shadow(), env=ENV)
    assert not ok and any("canary-not-startable:halted" in i for i in issues)


def test_halt_opens_an_educator_incident_review_with_no_content():
    seen: list[dict] = []
    controller = _running()
    controller.educator_review_hook = seen.append
    baseline, arm = _arms(isolation_violations=1)
    controller.evaluate_auto_halt(baseline, arm)
    assert len(seen) == 1
    incident = seen[0]
    assert incident["kind"] == "educator-incident-review/1"
    assert incident["requiresEducatorReview"] is True
    assert incident["triggers"] == ["cross_tenant_violation"]
    # Counts, ids and digests only — no free text beyond closed labels.
    assert set(incident) == {
        "kind",
        "openedAt",
        "modelId",
        "candidateDeploymentId",
        "candidateArtifactDigest",
        "triggers",
        "cohortDigest",
        "cohortSize",
        "requiresEducatorReview",
    }


def test_every_halt_trigger_is_in_the_closed_vocabulary():
    assert set(ROLLBACK_TRIGGERS) <= set(CANARY_HALT_TRIGGERS)
    for trigger in canary.RATE_METRIC_TRIGGERS.values():
        assert trigger in CANARY_HALT_TRIGGERS
    for trigger in ("kill_switch", "hosted_fallback_unavailable", "cost_budget_breach"):
        assert trigger in CANARY_HALT_TRIGGERS


# ── baseline comparison / statistics ─────────────────────────────────


def test_wilson_interval_known_answers():
    # 8/100 at 95%: Wilson interval ≈ (0.0410, 0.1500).
    low, high = canary.wilson_interval(8, 100, 0.95)
    assert low == pytest.approx(0.0410, abs=5e-4)
    assert high == pytest.approx(0.1500, abs=5e-4)
    # 0/50: lower bound exactly 0.
    low, high = canary.wilson_interval(0, 50, 0.95)
    assert low == 0.0 and 0.0 < high < 0.10
    assert canary.wilson_interval(0, 0, 0.95) == (0.0, 1.0)
    with pytest.raises(ValueError):
        canary.wilson_interval(5, 4, 0.95)
    with pytest.raises(ValueError):
        canary.wilson_interval(1, 10, 0.93)  # confidence not predeclared


def test_insufficient_samples_is_never_a_pass():
    plan = canary.ComparisonPlan()
    report = canary.compare_to_baseline(
        plan, canary.ArmStats(samples=10), canary.ArmStats(samples=10)
    )
    assert report["verdict"] == "insufficient-samples"
    ok_report = canary.compare_to_baseline(
        plan, canary.ArmStats(samples=500), canary.ArmStats(samples=500)
    )
    assert ok_report["verdict"] == "no-blocking-breach"


def test_comparison_refuses_an_undeclared_plan():
    bad = canary.ComparisonPlan(min_samples_per_arm=5)
    with pytest.raises(ValueError, match="comparison-plan-invalid"):
        canary.compare_to_baseline(bad, canary.ArmStats(), canary.ArmStats())
    unknown_metric = canary.ComparisonPlan(
        max_rate_margins={
            "safety_flag_rate": 0.0,
            "schema_failure_rate": 0.01,
            "quality_regression_rate": 0.02,
            "error_rate": 0.01,
            "fallback_rate": 0.02,
            "made_up_rate": 0.5,
        }
    )
    assert any("plan-unknown-metrics" in i for i in unknown_metric.validate())


def test_serialization_carries_digests_not_tenants():
    controller = _running()
    state = controller.to_dict()
    assert state["cohortDigest"].startswith("sha256:")
    assert "cohort" not in state  # only digest + size are serialized
    assert state["cohortSize"] == 2
    assert controller.digest().startswith("sha256:")
