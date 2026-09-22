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
    IMPORTED_DATA_ORIGIN,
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
    return sign_receipt(
        _receipt(**kwargs), "ml-platform", KEYRING, signed_at="2026-08-01T04:05:00Z"
    )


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
    assert "signature-mismatch" in verify_receipt(_resign(_signed(), signature="f" * 64), KEYRING)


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
    assert "unknown-key-version:99" in verify_receipt(_resign(_signed(), key_version=99), KEYRING)


def test_missing_verification_key_is_reported_as_such():
    assert "verification-key-unavailable" in verify_receipt(_signed(), keyring_from_env({}))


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
    assert (
        "corpus-data-origin-not-real:mixed"
        in evaluate_promotion(receipt, "production", KEYRING).blockers
    )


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


# ── The imported track (ADR 0023) ────────────────────────────────────
#
# An open-weights snapshot AIVO did not train: the receipt's evidence is
# upstream identity + pinned revision + an approved serving license, and
# it must NOT claim training inputs it does not have.

REVISION = "d" * 40


def _imported_inputs(**kwargs) -> TrainingInputs:
    base: dict = dict(  # noqa: C408
        data_origin=IMPORTED_DATA_ORIGIN,
        base_model="Qwen/Qwen2.5-Math-7B-Instruct",
        base_model_license="Apache-2.0",
        upstream_revision=REVISION,
    )
    base.update(kwargs)
    return TrainingInputs(**base)


def _imported(**kwargs) -> TrainingReceipt:
    run = kwargs.pop(
        "run",
        # The run block records the import verification: files hashed.
        _run(steps_completed=14, steps_planned=14, tokens_seen=0, final_loss=None),
    )
    return _receipt(track="imported", inputs=kwargs.pop("inputs", _imported_inputs()), run=run)


def _imported_signed(**kwargs) -> TrainingReceipt:
    return sign_receipt(
        _imported(**kwargs), "ml-platform", KEYRING, signed_at="2026-08-27T00:00:00Z"
    )


def test_a_properly_signed_import_verifies():
    assert verify_receipt(_imported_signed(), KEYRING) == []


def test_an_import_may_not_claim_training_inputs():
    # Claiming a corpus it was not trained on is fabricated provenance.
    receipt = _imported(inputs=_imported_inputs(corpus_manifest_digest=DIGEST))
    assert "imported:training-inputs-must-be-empty:inputs.corpusManifestDigest" in verify_receipt(
        receipt, KEYRING
    )


def test_an_import_requires_upstream_identity_license_and_revision():
    issues = verify_receipt(
        _imported(
            inputs=_imported_inputs(
                base_model=None, base_model_license=None, upstream_revision=None
            )
        ),
        KEYRING,
    )
    assert "imported:missing:inputs.baseModel" in issues
    assert "imported:missing:inputs.baseModelLicense" in issues
    assert "imported:missing:inputs.upstreamRevision" in issues


def test_an_unapproved_serving_license_is_refused():
    issues = verify_receipt(
        _imported(inputs=_imported_inputs(base_model_license="some-community-license")),
        KEYRING,
    )
    assert "imported:license-not-approved-for-serving:some-community-license" in issues


def test_a_commercial_grant_import_must_name_the_reviewed_agreement():
    bare = _imported(inputs=_imported_inputs(base_model_license="commercial-grant"))
    assert "imported:commercial-grant-requires-licenseRef" in verify_receipt(bare, KEYRING)

    named = sign_receipt(
        _imported(
            inputs=_imported_inputs(
                base_model_license="commercial-grant",
                base_model_license_ref="legal/2026-08-model-license-review.md",
            )
        ),
        "ml-platform",
        KEYRING,
        signed_at="2026-08-27T00:00:00Z",
    )
    assert verify_receipt(named, KEYRING) == []


def test_a_mutable_revision_reference_is_refused():
    # Tags and branches move; only a full commit pins the snapshot.
    issues = verify_receipt(_imported(inputs=_imported_inputs(upstream_revision="main")), KEYRING)
    assert any("imported:invalid:inputs.upstreamRevision" in i for i in issues)


def test_an_import_cannot_smuggle_a_real_corpus_claim():
    # data_origin must be the honest IMPORTED_DATA_ORIGIN — "real" is a
    # claim about a corpus AIVO never saw, and invariant 19 must not be
    # satisfiable by assertion.
    issues = verify_receipt(_imported(inputs=_imported_inputs(data_origin="real")), KEYRING)
    assert any("imported:data-origin-must-be-" in i for i in issues)


def test_a_valid_import_is_promotable_and_an_unsigned_one_is_not():
    signed = _imported_signed()
    for stage in ("offline", "shadow", "staging", "canary", "production"):
        assert evaluate_promotion(signed, stage, KEYRING).allowed, stage
    for stage in ("offline", "shadow", "staging", "canary", "production"):
        decision = evaluate_promotion(_imported(), stage, KEYRING)
        assert not decision.allowed
        assert "missing:signature" in decision.blockers


def test_import_promotion_does_not_apply_corpus_checks_to_trained_tracks():
    # The imported carve-out must not leak: a trained-track receipt with a
    # synthetic corpus still stops at shadow exactly as before.
    receipt = sign_receipt(
        _receipt(inputs=_inputs(data_origin="synthetic")),
        "ml-platform",
        KEYRING,
        signed_at="2026-08-01T04:05:00Z",
    )
    assert not evaluate_promotion(receipt, "staging", KEYRING).allowed


# ── C10: policy fields on the keyring (additive; legacy rings unchanged) ─


def test_a_legacy_keyring_carries_no_policy_facts_and_still_signs():
    assert KEYRING.verify_only_versions == frozenset()
    assert KEYRING.retired_versions == frozenset()
    assert KEYRING.signing_refusals() == []
    assert KEYRING.signature_policy_issues(1, "2026-08-01T04:05:00Z") == []


def test_a_verify_only_active_version_cannot_sign_but_verifies():
    old = _signed()
    frozen = SigningKeyring(
        keys={1: "key-one", 2: "key-two"}, active_version=1, verify_only_versions=frozenset({1})
    )
    assert verify_receipt(old, frozen) == []
    with pytest.raises(SigningUnavailable, match="active-version-verify-only:1"):
        sign_receipt(_receipt(), "ml-platform", frozen, signed_at="2026-08-02T00:00:00Z")


def test_a_signature_dated_after_the_versions_cutoff_is_reported():
    ring = SigningKeyring(
        keys={1: "key-one", 2: "key-two"},
        active_version=2,
        verify_only_versions=frozenset({1}),
        not_after={1: "2026-08-01T12:00:00Z"},
    )
    assert verify_receipt(_signed(), ring) == []  # signed 04:05, before the cutoff
    late = sign_receipt(_receipt(), "ml-platform", KEYRING, signed_at="2026-08-01T13:00:00Z")
    assert verify_receipt(late, ring) == ["verify-only-key-signed-after-cutoff:1"]


def test_an_active_key_missing_from_the_ring_is_a_signing_refusal():
    ring = SigningKeyring(keys={1: "key-one"}, active_version=2)
    assert ring.signing_refusals() == ["active-key-absent:2"]
    with pytest.raises(SigningUnavailable, match="active-key-absent:2"):
        sign_receipt(_receipt(), "ml-platform", ring, signed_at="2026-08-02T00:00:00Z")
