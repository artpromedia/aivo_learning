"""GL-A8-7 — training receipts and the promotion gate.

This is the evidentiary spine of the model plane. model-serving already
refuses a binding without a scorecard, a rollback target, or the right
predecessor stage — but it had no way to check the one claim everything
else rests on: that the artifact is a model that was actually trained, on
text we were actually licensed to use.

These tests assert that a receipt cannot be forged, cannot be re-dated or
re-attributed, cannot describe a run that did not finish, and cannot carry
a synthetic corpus into a production promotion.
"""
import dataclasses

import pytest

from aivo_ml.receipts import (
    SigningKeyring,
    SigningUnavailable,
    TrainingInputs,
    TrainingReceipt,
    TrainingRun,
    evaluate_promotion,
    keyring_from_env,
    sign_receipt,
    verify_receipt,
)

DIGEST = "sha256:" + "a" * 64
OTHER_DIGEST = "sha256:" + "b" * 64
KEYRING = SigningKeyring(keys={1: "key-one"}, active_version=1)
ROTATED = SigningKeyring(keys={1: "key-one", 2: "key-two"}, active_version=2)


def _inputs(**kwargs) -> TrainingInputs:
    base: dict = dict(  # noqa: C408
        corpus_manifest_digest=DIGEST,
        tokenizer_digest=DIGEST,
        config_digest=DIGEST,
        dedup_report_digest=DIGEST,
        contamination_report_digest=DIGEST,
        data_origin="real",
    )
    base.update(kwargs)
    return TrainingInputs(**base)


def _run(**kwargs) -> TrainingRun:
    base: dict = dict(  # noqa: C408
        status="completed",
        started_at="2026-08-01T00:00:00Z",
        finished_at="2026-08-01T04:00:00Z",
        steps_completed=1000,
        steps_planned=1000,
        tokens_seen=1_000_000,
        final_loss=2.1,
    )
    base.update(kwargs)
    return TrainingRun(**base)


def _receipt(track="track-b", inputs=None, run=None, **kwargs) -> TrainingReceipt:
    return TrainingReceipt(
        model_id=kwargs.get("model_id", "aivo-educore"),
        model_version=kwargs.get("model_version", "1.0.0"),
        track=track,
        artifact_digest=kwargs.get("artifact_digest", OTHER_DIGEST),
        inputs=inputs or _inputs(),
        run=run or _run(),
    )


def _signed(**kwargs) -> TrainingReceipt:
    return sign_receipt(_receipt(**kwargs), "ml-platform", KEYRING,
                        signed_at="2026-08-01T04:05:00Z")


# ── Signing fails closed ─────────────────────────────────────────────


def test_signing_without_a_key_refuses_rather_than_emitting_unsigned():
    with pytest.raises(SigningUnavailable, match="refusing to emit an unsigned"):
        sign_receipt(_receipt(), "ml-platform", keyring=None)


def test_keyring_from_env_reads_the_highest_version_as_active():
    ring = keyring_from_env(
        {"AIVO_TRAINING_RECEIPT_KEY_V1": "a", "AIVO_TRAINING_RECEIPT_KEY_V3": "c"}
    )
    assert ring is not None
    assert ring.active_version == 3
    assert keyring_from_env({}) is None


def test_a_run_that_did_not_complete_cannot_be_signed():
    # The single most important refusal in this module: there is no code
    # path that signs an artifact for a run that produced none.
    for status in ("not-started", "running", "failed", "aborted"):
        run = _run(status=status, failure_reason="oom" if status == "failed" else None)
        with pytest.raises(SigningUnavailable, match="only a completed run"):
            sign_receipt(_receipt(run=run), "ml-platform", KEYRING)


# ── Verification ─────────────────────────────────────────────────────


def test_a_properly_signed_completed_run_verifies():
    assert verify_receipt(_signed(), KEYRING) == []


def test_tampering_with_the_payload_breaks_verification():
    receipt = _signed()
    receipt.run.final_loss = 0.001  # a nicer-looking number
    assert "payload-digest-mismatch" in verify_receipt(receipt, KEYRING)


def test_swapping_the_artifact_breaks_verification():
    receipt = _signed()
    receipt.artifact_digest = "sha256:" + "c" * 64
    assert "payload-digest-mismatch" in verify_receipt(receipt, KEYRING)


def _resign(receipt: TrainingReceipt, **fields) -> TrainingReceipt:
    """Rebuild the signature block, as an attacker re-serializing would.

    The block is frozen, so tampering means constructing a new one — which
    is exactly the attack the MAC has to survive.
    """
    receipt.signature = dataclasses.replace(receipt.signature, **fields)
    return receipt


def test_a_receipt_cannot_be_re_attributed_or_re_dated():
    # Signer and time are inside the MAC.
    assert "signature-mismatch" in verify_receipt(
        _resign(_signed(), signer="someone-else"), KEYRING
    )
    assert "signature-mismatch" in verify_receipt(
        _resign(_signed(), signed_at="2026-01-01T00:00:00Z"), KEYRING
    )


def test_a_forged_signature_is_rejected():
    assert "signature-mismatch" in verify_receipt(
        _resign(_signed(), signature="f" * 64), KEYRING
    )


def test_an_unsigned_receipt_is_rejected():
    assert "missing:signature" in verify_receipt(_receipt(), KEYRING)


def test_verification_under_a_rotated_keyring_still_works():
    # Old receipts stay verifiable after rotation; new ones use the new key.
    old = _signed()
    assert verify_receipt(old, ROTATED) == []
    new = sign_receipt(_receipt(), "ml-platform", ROTATED, signed_at="2026-08-02T00:00:00Z")
    assert new.signature.key_version == 2
    assert verify_receipt(new, ROTATED) == []


def test_an_unknown_key_version_is_reported_not_silently_trusted():
    assert "unknown-key-version:99" in verify_receipt(
        _resign(_signed(), key_version=99), KEYRING
    )


def test_missing_verification_key_is_reported_as_such():
    assert "verification-key-unavailable" in verify_receipt(
        _signed(), keyring_from_env({})
    )


def test_verification_reports_every_problem_at_once():
    receipt = TrainingReceipt(
        model_id="",
        model_version="",
        track="track-c",
        artifact_digest="not-a-digest",
        inputs=TrainingInputs("", "", ""),
        run=TrainingRun(status="failed"),
    )
    issues = verify_receipt(receipt, KEYRING)
    assert len(issues) >= 8
    assert "run-failed-without-reason" in issues


def test_a_run_short_of_its_plan_is_not_a_completed_run():
    receipt = _receipt(run=_run(steps_completed=400, steps_planned=1000))
    assert any("completed-run-short-of-plan" in i for i in verify_receipt(receipt, KEYRING))


def test_a_completed_run_with_no_steps_is_rejected():
    receipt = _receipt(run=_run(steps_completed=0, steps_planned=0))
    assert "completed-run-with-no-steps" in verify_receipt(receipt, KEYRING)


def test_track_a_must_name_its_base_model_and_that_bases_license():
    # A permissive corpus does not launder a base we may not build on.
    issues = verify_receipt(_receipt(track="track-a"), KEYRING)
    assert "track-a:missing:inputs.baseModel" in issues
    assert "track-a:missing:inputs.baseModelLicense" in issues

    ok = sign_receipt(
        _receipt(
            track="track-a",
            inputs=_inputs(base_model="openbase-7b", base_model_license="Apache-2.0"),
        ),
        "ml-platform",
        KEYRING,
        signed_at="2026-08-01T04:05:00Z",
    )
    assert verify_receipt(ok, KEYRING) == []


# ── The promotion gate ───────────────────────────────────────────────


def test_a_valid_receipt_is_promotable_through_every_stage():
    receipt = _signed()
    for stage in ("offline", "shadow", "staging", "canary", "production"):
        assert evaluate_promotion(receipt, stage, KEYRING).allowed, stage


def test_an_unsigned_artifact_cannot_be_promoted_anywhere():
    # The gate that closes the loop: model-serving's stage ladder now rests
    # on verifiable evidence that a model was trained at all.
    for stage in ("offline", "shadow", "staging", "canary", "production"):
        decision = evaluate_promotion(_receipt(), stage, KEYRING)
        assert not decision.allowed
        assert "missing:signature" in decision.blockers


def test_a_synthetic_corpus_may_be_explored_offline_but_never_promoted():
    receipt = sign_receipt(
        _receipt(inputs=_inputs(data_origin="synthetic")),
        "ml-platform",
        KEYRING,
        signed_at="2026-08-01T04:05:00Z",
    )
    # Offline and shadow are exactly where an unproven model belongs.
    assert evaluate_promotion(receipt, "offline", KEYRING).allowed
    assert evaluate_promotion(receipt, "shadow", KEYRING).allowed
    # Invariant 19: synthetic data never justifies a production claim, and
    # staging is where a track record would start looking like evidence.
    for stage in ("staging", "canary", "production"):
        decision = evaluate_promotion(receipt, stage, KEYRING)
        assert not decision.allowed
        assert "corpus-data-origin-not-real:synthetic" in decision.blockers


def test_a_mixed_corpus_is_treated_as_not_real():
    receipt = sign_receipt(
        _receipt(inputs=_inputs(data_origin="mixed")),
        "ml-platform",
        KEYRING,
        signed_at="2026-08-01T04:05:00Z",
    )
    assert "corpus-data-origin-not-real:mixed" in evaluate_promotion(
        receipt, "production", KEYRING
    ).blockers


def test_traffic_stages_require_the_contamination_scan_to_have_run():
    # Without it, the scorecard justifying the promotion may be measuring
    # memorization of its own answer key.
    receipt = sign_receipt(
        _receipt(inputs=_inputs(contamination_report_digest=None)),
        "ml-platform",
        KEYRING,
        signed_at="2026-08-01T04:05:00Z",
    )
    assert evaluate_promotion(receipt, "staging", KEYRING).allowed
    for stage in ("canary", "production"):
        decision = evaluate_promotion(receipt, stage, KEYRING)
        assert not decision.allowed
        assert "no-contamination-scan-for-traffic-stage" in decision.blockers


def test_an_unknown_stage_is_refused():
    decision = evaluate_promotion(_signed(), "prod", KEYRING)
    assert not decision.allowed
    assert "unknown-stage:prod" in decision.blockers


# ── Stage receipts (EduCore Production, Phases 9-10) ─────────────────


from aivo_ml.receipts import (  # noqa: E402
    STAGE_OUTCOMES,
    TRAINING_STAGE_KINDS,
    StageReceipt,
    sign_stage_receipt,
    validate_stage_chain,
    validate_stage_receipt,
    verify_stage_receipt,
)

CODE_SHA = "d" * 40


def _stage(index=1, outcome="completed", **kwargs) -> StageReceipt:
    base: dict = dict(  # noqa: C408
        receipt_id=f"stage-receipt-{index}",
        campaign_id="campaign-1",
        stage_index=index,
        stage_kind="continued_pretraining",
        config_digest=DIGEST,
        code_sha=CODE_SHA,
        gpu_profile_id="cpu-proof",
        precision="fp32",
        token_count=1000,
        step_count=10,
        outcome=outcome,
        started_at="2026-08-01T00:00:00Z",
        finished_at="2026-08-01T01:00:00Z",
        dataset_manifest_digests=[DIGEST],
        output_artifact_digest=OTHER_DIGEST if outcome == "completed" else None,
    )
    base.update(kwargs)
    return StageReceipt(**base)


def test_training_stage_kinds_are_the_contract_twin():
    # Restated exactly from educore-production.ts TRAINING_STAGE_KINDS.
    assert TRAINING_STAGE_KINDS == (
        "continued_pretraining",
        "tutor_sft",
        "tool_use_sft",
        "accessibility_sft",
        "safety_abstention_sft",
        "preference_dpo",
        "distillation",
        "evaluation_export",
        "quantization",
        "bundle_export",
    )
    assert STAGE_OUTCOMES == ("completed", "failed", "cancelled")


def test_stage_receipt_signs_verifies_and_round_trips():
    receipt = sign_stage_receipt(_stage(), "campaign-runner", KEYRING,
                                 signed_at="2026-08-01T01:05:00Z")
    assert verify_stage_receipt(receipt, KEYRING) == []
    reloaded = StageReceipt.from_dict(receipt.to_dict())
    assert verify_stage_receipt(reloaded, KEYRING) == []
    assert reloaded.digest() == receipt.digest()
    assert receipt.to_dict()["receiptDigest"].startswith("sha256:")


def test_stage_receipt_signing_fails_closed_without_a_key():
    with pytest.raises(SigningUnavailable, match="unsigned stage receipt"):
        sign_stage_receipt(_stage(), "campaign-runner", keyring=None)


def test_stage_receipt_signing_refuses_a_malformed_receipt():
    # A completed stage without an output digest is a malformed claim —
    # signing it would launder it.
    bad = _stage(output_artifact_digest=None)
    with pytest.raises(SigningUnavailable, match="malformed stage receipt"):
        sign_stage_receipt(bad, "campaign-runner", KEYRING)


def test_stage_receipt_tampering_breaks_verification():
    receipt = sign_stage_receipt(_stage(), "campaign-runner", KEYRING,
                                 signed_at="2026-08-01T01:05:00Z")
    receipt.token_count = 999_999_999  # a more impressive number
    assert "payload-digest-mismatch" in verify_stage_receipt(receipt, KEYRING)


def test_stage_receipt_output_present_iff_completed():
    assert "completed-stage-without-outputArtifactDigest" in validate_stage_receipt(
        _stage(output_artifact_digest=None)
    )
    assert "outputArtifactDigest-on-failed-stage" in validate_stage_receipt(
        _stage(outcome="failed", failure_reason="oom",
               output_artifact_digest=OTHER_DIGEST)
    )


def test_stage_receipt_failed_requires_a_reason():
    assert "stage-failed-without-reason" in validate_stage_receipt(
        _stage(outcome="failed")
    )
    assert validate_stage_receipt(_stage(outcome="failed", failure_reason="oom")) == []


def test_stage_receipt_reports_every_problem_at_once():
    receipt = _stage(
        index=0,
        stage_kind="mystery",
        config_digest="not-a-digest",
        code_sha="short",
        gpu_profile_id="tpu-farm",
        precision="int3",
        token_count=-1,
    )
    issues = validate_stage_receipt(receipt)
    assert len(issues) >= 7


# ── The stage chain ──────────────────────────────────────────────────


def _chain() -> list[StageReceipt]:
    """A completable three-stage campaign: 1 → 2 → 3, digests linked."""
    d1, d2, d3 = ("sha256:" + c * 64 for c in "123")
    return [
        _stage(index=1, output_artifact_digest=d1),
        _stage(index=2, stage_kind="tutor_sft",
               input_artifact_digest=d1, output_artifact_digest=d2),
        _stage(index=3, stage_kind="bundle_export",
               input_artifact_digest=d2, output_artifact_digest=d3),
    ]


def test_a_contiguous_completed_chain_validates():
    # The first stage may omit its input; every later stage consumes the
    # previous stage's exact output digest.
    assert validate_stage_chain(_chain()) == []


def test_an_empty_chain_is_not_a_campaign():
    assert validate_stage_chain([]) == ["empty-stage-chain"]


def test_a_gap_in_the_chain_is_reported():
    chain = _chain()
    del chain[1]  # stages 1 and 3, no 2 — stage 3 also loses its link
    issues = validate_stage_chain(chain)
    assert any("stage-chain-gap" in issue and "[2]" in issue for issue in issues)


def test_a_chain_not_starting_at_one_is_reported():
    chain = _chain()[1:]  # stages 2 and 3 only
    issues = validate_stage_chain(chain)
    assert any("stage-chain-gap" in issue for issue in issues)


def test_an_input_output_digest_mismatch_is_reported():
    chain = _chain()
    chain[1].input_artifact_digest = "sha256:" + "9" * 64  # not stage 1's output
    assert any(
        "input-does-not-match-previous-output" in issue
        for issue in validate_stage_chain(chain)
    )


def test_a_non_first_stage_must_name_its_input():
    chain = _chain()
    chain[2].input_artifact_digest = None
    assert any(
        "missing-inputArtifactDigest" in issue for issue in validate_stage_chain(chain)
    )


def test_a_failed_stage_blocks_a_completable_campaign_and_needs_a_reason():
    chain = _chain()
    chain[1].outcome = "failed"
    chain[1].output_artifact_digest = None
    issues = validate_stage_chain(chain)
    # The failure blocks completion, the missing reason is its own issue,
    # and stage 3's input no longer chains to anything.
    assert any("not-completed:failed" in issue for issue in issues)
    assert any("stage-failed-without-reason" in issue for issue in issues)
    assert any("input-does-not-match-previous-output" in issue for issue in issues)


def test_mixed_campaigns_cannot_chain():
    chain = _chain()
    chain[2].campaign_id = "campaign-2"
    assert any("mixed-campaign-ids" in issue for issue in validate_stage_chain(chain))
