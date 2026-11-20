"""Tests for the 5,000-distinct-student cumulative canary cap and OmniEdu 9B/27B role bindings."""

from __future__ import annotations

import hashlib
import hmac
import json
from concurrent.futures import ThreadPoolExecutor

import pytest

from model_serving_svc.canary import (
    APPROVAL_KIND,
    MAX_CANARY_DISTINCT_STUDENTS,
    CanaryController,
    SustainedShadowEvidence,
    cohort_digest,
)
from model_serving_svc.role_bindings import (
    choose_role_for_turn,
    resolve_role_invocation,
    validate_escalation_preserves_supports,
)

KEY_ENV = {"AIVO_TRAINING_RECEIPT_KEY_V1": "test-canary-key-pilot5k"}
TENANT_A = "a" * 32
TENANT_OUTSIDE = "b" * 32
ARTIFACT = "sha256:" + "1" * 64


def _student_hash(index: int) -> str:
    return hashlib.sha256(f"student-{index}".encode()).hexdigest()[:32]


def _signed_start_approval(ctrl: CanaryController) -> dict:
    payload = {
        "kind": APPROVAL_KIND,
        "purpose": "start-canary",
        "modelId": ctrl.model_id,
        "candidateDeploymentId": ctrl.candidate_deployment_id,
        "candidateArtifactDigest": ctrl.candidate_artifact_digest,
        "cohortDigest": cohort_digest(ctrl.cohort),
        "rollbackDeploymentId": ctrl.rollback_deployment_id,
        "approver": "release-approver-01",
        "decidedAt": "2026-11-19T12:00:00Z",
        "rationale": "Authorized 5,000-student RunPod pilot after sustained shadow",
    }
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    payload_sha = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    signed_at = "2026-11-19T12:00:00Z"
    sig = hmac.new(
        KEY_ENV["AIVO_TRAINING_RECEIPT_KEY_V1"].encode("utf-8"),
        f"{payload['approver']}\n{signed_at}\n{payload_sha}".encode(),
        hashlib.sha256,
    ).hexdigest()
    return {
        **payload,
        "signature": {
            "alg": "hmac-sha256",
            "keyVersion": 1,
            "payloadSha256": payload_sha,
            "signature": sig,
            "signedAt": signed_at,
            "signer": payload["approver"],
        },
    }


def _running_controller() -> CanaryController:
    ctrl = CanaryController(
        model_id="aivo-tutor",
        candidate_deployment_id="dep-omniedu-9b-01",
        candidate_artifact_digest=ARTIFACT,
        rollback_deployment_id="dep-qwen35-control-01",
        hosted_fallback_route="hosted://aivo-approved-authored-fallback",
        cohort=(TENANT_A,),
        max_distinct_students=MAX_CANARY_DISTINCT_STUDENTS,
    )
    shadow = SustainedShadowEvidence(
        campaign_id="shadow-omniedu-01",
        model_id="aivo-tutor",
        candidate_deployment_id="dep-omniedu-9b-01",
        candidate_artifact_digest=ARTIFACT,
        samples=1200,
        sample_target=1000,
        duration_seconds=7 * 86400 + 60,
        stop_triggers=("sample_target_reached",),
        isolation_violations=0,
        safety_flagged=0,
        schema_invalid=0,
    )
    started, issues = ctrl.start(_signed_start_approval(ctrl), shadow, env=KEY_ENV)
    assert started is True, issues
    return ctrl


def test_cumulative_5000_student_cap_withdrawal_never_reopens_slot_and_synthetic_excluded():
    assert MAX_CANARY_DISTINCT_STUDENTS == 5000

    # Cap above 5,000 fails declaration validation.
    over_cap = CanaryController(
        model_id="aivo-tutor",
        candidate_deployment_id="dep-omniedu-9b-01",
        candidate_artifact_digest=ARTIFACT,
        rollback_deployment_id="dep-qwen35-control-01",
        hosted_fallback_route="hosted://aivo-approved-authored-fallback",
        cohort=(TENANT_A,),
        max_distinct_students=5001,
    )
    assert any("max-distinct-students-out-of-range" in i for i in over_cap.declaration_issues())

    ctrl = _running_controller()

    # Synthetic preflight accounts do NOT consume live slots.
    for i in range(100):
        assert (
            ctrl.admit(TENANT_A, student_boundary=_student_hash(90000 + i), synthetic_account=True)
            == "canary"
        )
    assert ctrl.to_dict()["cumulativeExposedStudents"] == 0
    assert ctrl.to_dict()["syntheticPreflightCount"] == 100

    # Missing student_boundary or unauthenticated roster membership fails closed to baseline.
    assert ctrl.admit(TENANT_A) == "baseline"
    assert ctrl.admit(TENANT_A, student_boundary=_student_hash(1), roster_member=False) == "baseline"
    # Raw non-opaque identifiers (email/UUID) are rejected back to baseline.
    assert ctrl.admit(TENANT_A, student_boundary="student@school.edu", roster_member=True) == "baseline"
    assert ctrl.admit(TENANT_OUTSIDE, student_boundary=_student_hash(1), roster_member=True) == "baseline"

    # Admit 5,000 distinct live students concurrently (5,050 competing requests).
    student_hashes = [_student_hash(i) for i in range(5050)]
    with ThreadPoolExecutor(max_workers=16) as pool:
        results = list(
            pool.map(
                lambda s: ctrl.admit(TENANT_A, student_boundary=s, roster_member=True),
                student_hashes,
            )
        )
    assert results.count("canary") == 5000
    assert results.count("baseline") == 50

    admitted_list = [s for s, r in zip(student_hashes, results, strict=True) if r == "canary"]
    rejected_list = [s for s, r in zip(student_hashes, results, strict=True) if r == "baseline"]

    # Already-admitted student stays sticky across retries/devices.
    assert ctrl.admit(TENANT_A, student_boundary=admitted_list[0], roster_member=True) == "canary"

    # Withdraw 3 students -> they return to baseline AND do NOT open a 5,001st slot!
    for withdrawn in admitted_list[:3]:
        assert ctrl.withdraw_student(withdrawn) is True
        assert ctrl.admit(TENANT_A, student_boundary=withdrawn, roster_member=True) == "baseline"

    state = ctrl.to_dict()
    assert state["maxDistinctStudents"] == 5000
    assert state["activeStudentCount"] == 4997
    assert state["withdrawnStudentCount"] == 3
    assert state["cumulativeExposedStudents"] == 5000
    assert state["distinctStudentCapReached"] is True
    # Raw hashes NEVER leak into serialized controller state.
    raw_json = json.dumps(state)
    assert admitted_list[0] not in raw_json
    assert TENANT_A not in raw_json

    # 5,001st distinct student still gets baseline.
    assert ctrl.admit(TENANT_A, student_boundary=rejected_list[0], roster_member=True) == "baseline"

    # Restart persistence preserves exact active/withdrawn roster and blocks tampering.
    checkpoint = ctrl.export_roster_checkpoint()
    restarted = _running_controller()
    assert restarted.restore_roster_checkpoint(checkpoint) == []
    assert restarted.admit(TENANT_A, student_boundary=admitted_list[0], roster_member=True) == "baseline"
    assert restarted.admit(TENANT_A, student_boundary=admitted_list[5], roster_member=True) == "canary"
    assert restarted.admit(TENANT_A, student_boundary=rejected_list[0], roster_member=True) == "baseline"

    tampered = dict(checkpoint, activeStudentHashes=list(checkpoint["activeStudentHashes"])[:-1])
    assert any(
        "roster-checkpoint-digest-mismatch" in i
        for i in restarted.restore_roster_checkpoint(tampered)
    )


def test_omniedu_role_routing_escalation_invariance_and_ceiling_enforcement():
    # Routine direction rephrase stays on OmniEdu 9B; persistent misconception escalates to 27B.
    routine = choose_role_for_turn(permitted_action="rephrase_direction")
    assert routine["roleAlias"] == "omniedu-9b-routine-tutor"
    assert routine["canonicalModelId"] == "aivo-tutor"
    assert routine["defaultThinkingMode"] == "non_thinking"
    assert routine["escalated"] is False

    deeper = choose_role_for_turn(
        permitted_action="explain_concept",
        persistent_misconception=True,
        requires_audio_output=True,
    )
    assert deeper["roleAlias"] == "omniedu-27b-deeper-teaching"
    assert deeper["canonicalModelId"] == "aivo-reasoner"
    assert deeper["speechRoute"] == "separate_owned_asr_tts"
    assert deeper["escalated"] is True

    # Model write authority over mastery/IEP/placement is unconditionally refused.
    for forbidden in ("grant_mastery", "modify_iep", "write_placement", "override_learning_path"):
        with pytest.raises(ValueError, match="forbidden-model-action"):
            choose_role_for_turn(permitted_action=forbidden)

    # Support & skill invariance across model escalation.
    before = {
        "objectiveId": "obj-1",
        "skillId": "ngss.5-PS1-1",
        "planRevision": 3,
        "profileRevision": 7,
        "requiredSupports": ["aac", "read_aloud"],
        "approvedResponseMethod": "aac_symbol_board",
        "iepGoalMode": "accommodation",
    }
    assert validate_escalation_preserves_supports(before, dict(before)) == []
    mutated = dict(before, approvedResponseMethod="keyboard_typing")
    assert any(
        "escalation-mutated-invariant:approvedResponseMethod" in i
        for i in validate_escalation_preserves_supports(before, mutated)
    )

    # Ceiling enforcement: real_learner / canary blocked while signed ceilings hold at shadow+synthetic.
    shadow_ok = resolve_role_invocation(
        "omniedu-9b-routine-tutor",
        traffic_data_class="synthetic",
        stage="shadow",
        target_vendor="nvidia",
        hardware_certified_vendors=("nvidia",),
    )
    assert shadow_ok["allowed"] is True

    live_blocked = resolve_role_invocation(
        "omniedu-9b-routine-tutor",
        traffic_data_class="real_learner",
        stage="canary",
        target_vendor="nvidia",
        hardware_certified_vendors=("nvidia",),
    )
    assert live_blocked["allowed"] is False

    # Eval-only Gemma refused on learner traffic; AMD refused with NVIDIA-only certification.
    gemma_blocked = resolve_role_invocation(
        "gemma-4-26b-a4b-optional",
        traffic_data_class="real_learner",
        stage="canary",
    )
    assert gemma_blocked["allowed"] is False
    assert any("eval-only-role-refused" in i for i in gemma_blocked["issues"])

    amd_uncertified = resolve_role_invocation(
        "omniedu-9b-routine-tutor",
        traffic_data_class="synthetic",
        stage="shadow",
        target_vendor="amd",
        hardware_certified_vendors=("nvidia",),
    )
    assert amd_uncertified["allowed"] is False
    assert any("vendor-lacks-hardware-certification:amd" in i for i in amd_uncertified["issues"])
