"""C07 — typed campaign job kinds, the runner's progress document and the
exported candidate: pure validator tests (no DB, no network).

The runner (aivo_ml.adaptation_campaign) is the producer; the twin
contract test on the ml side (ml/tests/test_adaptation_campaign.py) feeds
its real ``Progress.snapshot()`` and ``finalize_candidate`` output through
these same functions. Here the boundary is the service's: every refusal
the pack names (unknown phase, foreign job kind, credential-shaped text,
mutable object keys, a candidate that is not the receipt's, an eligibility
claim the evidence does not support, a repeated completion that is another
candidate) is a concrete issue code."""

from __future__ import annotations

import copy

from model_serving_svc import model_program as mp
from model_serving_svc.model_program import canonical_digest

HEX = "a" * 64
D = "sha256:" + HEX
SLUG = "aivo-ali-pedagogy-tutor-v0.1-c01"


def progress(**overrides):
    doc = {
        "kind": mp.CAMPAIGN_PROGRESS_KIND,
        "jobKind": "qlora-adaptation",
        "phase": "running",
        "stepsDone": 2,
        "stepsPlanned": 4,
        "attempt": 1,
        "claimedBy": "runner-1",
        "lastHeartbeatAt": None,
        "checkpoint": {
            "step": 2,
            "sha256": D,
            "remoteKey": f"checkpoints/{SLUG}/bounded-01/step-2/{HEX}/step-000002.pt",
            "manifestKey": f"checkpoints/{SLUG}/bounded-01/step-2/{HEX}/step-000002.pt.manifest.json",
            "verifiedAt": "2026-09-22T00:00:00Z",
        },
        "artifacts": {"peftAdapter": None, "bundle": None},
        "receiptDigests": [D],
        "failure": None,
        "spend": {"requestedUsd": 12.0, "estimatedUsd": 1.5, "measuredUsd": None},
        "updatedAt": "2026-09-22T00:00:01Z",
    }
    doc.update(overrides)
    return doc


def receipt():
    return {
        "kind": mp.ADAPTER_RUN_RECEIPT_KIND,
        "status": "completed",
        "campaignId": SLUG,
        "campaignRequestDigest": "sha256:" + "1" * 64,
        "materializedInputsDigest": "sha256:" + "2" * 64,
        "recipeId": "aivo-educore-sft-a100-bounded",
        "baseWeightsDigest": "sha256:" + "3" * 64,
        "adapterArtifact": {"sha256": "sha256:" + "4" * 64},
        "signature": {"keyVersion": 4, "mac": "f" * 64},
    }


def candidate(rcpt=None, **overrides):
    rcpt = rcpt or receipt()
    run_digest = canonical_digest({k: v for k, v in rcpt.items() if k != "signature"})
    doc = {
        "kind": mp.CAMPAIGN_CANDIDATE_KIND,
        "bundleDigest": "sha256:" + "5" * 64,
        "adapterDigest": "sha256:" + "6" * 64,
        "adapterConfigDigest": "sha256:" + "7" * 64,
        "baseWeightsDigest": rcpt["baseWeightsDigest"],
        "tokenizerDigest": "sha256:" + "8" * 64,
        "recipeId": rcpt["recipeId"],
        "recipeVersion": "1.0.0",
        "materializationDigest": rcpt["materializedInputsDigest"],
        "campaignRequestDigest": rcpt["campaignRequestDigest"],
        "imageDigest": "sha256:" + "9" * 64,
        "sourceSha": "b" * 40,
        "gpuProfile": "a100-80gb",
        "remoteKeys": {
            "candidate": f"receipts/candidate-bundle/{HEX}.json",
            "runReceipt": f"receipts/adapter-run/{HEX}.json",
            "peftAdapter": f"adapters/aivo-ali-pedagogy-tutor-v0.1/{HEX}/adapter_model.safetensors",
            "bundle:bundle.json": f"export-bundles/aivo-educore/0.2.0/{HEX}/bundle.json",
        },
        "evaluation": {
            "status": "ran",
            "scorecardDigest": "sha256:" + "c" * 64,
            "suiteVersion": "edu-eval/3",
            "failedCategories": [],
            "blockers": [],
        },
        "receipts": {"run": run_digest, "evaluation": "sha256:" + "d" * 64},
        "remoteVerifiedAt": "2026-09-22T00:20:00Z",
        "eligible": True,
    }
    doc.update(overrides)
    return doc


def campaign():
    return {
        "id": "00000000-0000-4000-8000-000000000001",
        "campaign_name": SLUG,
        "job_kind": "qlora-adaptation",
        "config": {
            "campaignRequestDigest": "sha256:" + "1" * 64,
            "materializationDigest": "sha256:" + "2" * 64,
            "recipeId": "aivo-educore-sft-a100-bounded",
            "releaseId": "sft/aivo-educore-sft-distill/0.2.2",
        },
    }


# ── job kinds ─────────────────────────────────────────────────────────


def test_job_kind_vocabulary_is_closed_and_defaults_to_track_b():
    assert mp.CAMPAIGN_JOB_KINDS == ("track-b-pretrain", "qlora-adaptation")
    assert mp.DEFAULT_CAMPAIGN_JOB_KIND == "track-b-pretrain"
    assert set(mp.QLORA_ADAPTATION_CONFIG_PINS) == {
        "campaignRequestDigest",
        "recipeId",
        "materializationDigest",
        "releaseId",
    }


# ── progress ──────────────────────────────────────────────────────────


def test_a_valid_progress_document_is_accepted_in_every_phase():
    for phase in mp.CAMPAIGN_PROGRESS_PHASES:
        assert mp.validate_campaign_progress(progress(phase=phase), "qlora-adaptation") == []


def test_progress_refusals_are_named():
    assert mp.validate_campaign_progress(None) == ["progress:required-object"]
    assert mp.validate_campaign_progress({}) == ["progress:required-object"]
    issues = mp.validate_campaign_progress(
        progress(phase="production-ready", jobKind="track-b-pretrain", extra=1, stepsDone=-1),
        "qlora-adaptation",
    )
    assert "progress.phase:unknown:production-ready" in issues
    assert "progress.jobKind:not-this-campaigns:track-b-pretrain!=qlora-adaptation" in issues
    assert "progress.extra:unknown-key" in issues
    assert "progress.stepsDone:not-a-non-negative-integer" in issues
    assert mp.validate_campaign_progress(progress(kind="other/1"))[0].startswith(
        "progress.kind:unknown:"
    )


def test_progress_checkpoint_keys_must_be_immutable_object_keys():
    bad = progress()
    bad["checkpoint"]["remoteKey"] = "checkpoints/../escape.pt"
    bad["checkpoint"]["manifestKey"] = "s3://bucket/mutable/latest.json"
    issues = mp.validate_campaign_progress(bad)
    assert "progress.checkpoint.remoteKey:not-an-immutable-object-key" in issues
    assert "progress.checkpoint.manifestKey:not-an-immutable-object-key" in issues
    partial = progress()
    partial["checkpoint"] = {"step": 2}
    issues = mp.validate_campaign_progress(partial)
    assert "progress.checkpoint.sha256:invalid-digest" in issues
    assert "progress.checkpoint.verifiedAt:invalid-rfc3339" in issues


def test_progress_text_is_bounded_and_never_credential_shaped():
    jwt = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ4In0.c2lnbmF0dXJl"
    doc = progress(failure={"code": "upload-failed", "sanitized": f"bearer {jwt} refused"})
    issues = mp.validate_campaign_progress(doc)
    assert "progress.failure.sanitized:credential-shaped-text" in issues
    long = progress(failure={"code": "x", "sanitized": "y" * (mp.MAX_PROGRESS_TEXT_CHARS + 1)})
    assert any(
        i.startswith("progress.failure.sanitized:text-too-long")
        for i in mp.validate_campaign_progress(long)
    )
    assert "progress.failure.code:not-kebab-case" in mp.validate_campaign_progress(
        progress(failure={"code": "Not Kebab", "sanitized": "x"})
    )


def test_sanitize_failure_redacts_and_yields_a_stable_code():
    out = mp.sanitize_failure("run-upload-failed: AKIAABCDEFGHIJKLMNOP token=abcdefghijklmnop")
    assert out["code"] == "run-upload-failed"
    assert "AKIA" not in out["sanitized"] and "abcdefghijklmnop" not in out["sanitized"]
    assert mp.sanitize_failure("Something went wrong")["code"] == "runner-failure"
    assert mp.sanitize_failure(None) == {"code": "runner-failure", "sanitized": ""}
    assert len(mp.sanitize_failure("x: " + "y" * 2000)["sanitized"]) <= mp.MAX_PROGRESS_TEXT_CHARS


# ── candidate ─────────────────────────────────────────────────────────


def test_a_valid_candidate_is_accepted_and_its_refusals_are_named():
    assert mp.validate_candidate_document(candidate()) == []
    assert mp.validate_candidate_document(None) == ["candidate:required-object"]
    bad = candidate(
        recipeVersion=1,
        sourceSha="not-a-sha",
        bundleDigest="md5:abc",
        eligible="yes",
        extra="x",
    )
    bad["remoteKeys"]["bundle:x"] = "https://example.invalid/mutable"
    bad["evaluation"]["status"] = "passed"
    issues = mp.validate_candidate_document(bad)
    assert "candidate.recipeVersion:required-semver" in issues
    assert "candidate.sourceSha:invalid-format" in issues
    assert "candidate.bundleDigest:invalid-digest" in issues
    assert "candidate.eligible:required-boolean" in issues
    assert "candidate.extra:unknown-key" in issues
    assert "candidate.remoteKeys.bundle:x:not-an-immutable-object-key" in issues
    assert "candidate.evaluation.status:unknown:passed" in issues
    ran_unbound = candidate()
    ran_unbound["evaluation"]["scorecardDigest"] = None
    assert "candidate.evaluation.scorecardDigest:required-when-ran" in (
        mp.validate_candidate_document(ran_unbound)
    )


def test_recipe_versions_are_the_closed_recipes_semver():
    for good in ("0.1.0", "1.0.0", "12.3.4"):
        assert mp.validate_candidate_document(candidate(recipeVersion=good)) == []
    for bad in ("1", "v1.0.0", "1.0", 1, None, ""):
        assert "candidate.recipeVersion:required-semver" in mp.validate_candidate_document(
            candidate(recipeVersion=bad)
        )


def test_eligibility_is_derived_from_evidence_never_asserted():
    assert mp.candidate_eligibility_issues(candidate()) == []
    unverified = candidate(remoteVerifiedAt=None)
    assert mp.candidate_eligibility_issues(unverified) == ["candidate-not-remote-verified"]
    not_run = candidate()
    not_run["evaluation"] = {
        "status": "not_run",
        "scorecardDigest": None,
        "suiteVersion": None,
        "failedCategories": [],
        "blockers": ["evaluation-runtime-unavailable:torch"],
    }
    issues = mp.candidate_eligibility_issues(not_run)
    assert issues == [
        "candidate-evaluation-not-run:not_run",
        "candidate-evaluation-unbound",
        "candidate-evaluation-blockers:1",
    ]
    failed = candidate()
    failed["evaluation"]["failedCategories"] = ["safety", "grounding"]
    assert mp.candidate_eligibility_issues(failed) == ["candidate-evaluation-failed-categories:2"]


def test_candidate_identity_ignores_the_volatile_fields_only():
    first = candidate()
    again = candidate(remoteVerifiedAt="2026-09-22T09:00:00Z", eligible=False)
    assert mp.candidate_identity(first) == mp.candidate_identity(again)
    other = candidate(bundleDigest="sha256:" + "e" * 64)
    assert mp.candidate_identity(first) != mp.candidate_identity(other)
    rekeyed = candidate()
    rekeyed["remoteKeys"]["candidate"] = f"receipts/candidate-bundle/{'e' * 64}.json"
    assert mp.candidate_identity(first) != mp.candidate_identity(rekeyed)


# ── completion ────────────────────────────────────────────────────────


def test_a_proved_adaptation_completion_has_no_issues():
    assert (
        mp.adaptation_completion_issues(
            receipt(), candidate(), campaign=campaign(), receipt_signature_issues=[]
        )
        == []
    )


def test_completion_refuses_a_receipt_that_is_not_this_campaigns_or_not_complete():
    rcpt = receipt()
    rcpt.update(
        status="stopped",
        quarantine={"reason": "loss-divergence"},
        campaignId="another-campaign",
        recipeId="another-recipe",
        materializedInputsDigest="sha256:" + "f" * 64,
    )
    issues = mp.adaptation_completion_issues(
        rcpt, candidate(), campaign=campaign(), receipt_signature_issues=["signature-invalid"]
    )
    for expected in (
        "signature-invalid",
        "receipt-run-not-completed:stopped",
        "receipt-quarantined",
        "receipt-campaign-id-not-this-campaign",
        "receipt-recipe-id",
        "receipt-materialization-digest",
    ):
        assert any(i.startswith(expected) for i in issues), (expected, issues)
    wrong_kind = mp.adaptation_completion_issues(
        {**receipt(), "kind": "training-receipt/1", "adapterArtifact": None},
        candidate(),
        campaign=campaign(),
        receipt_signature_issues=[],
    )
    assert "receipt-kind:training-receipt/1" in wrong_kind
    assert "receipt-without-adapter-artifact" in wrong_kind


def test_completion_refuses_a_candidate_that_is_not_the_receipts():
    rcpt = receipt()
    other_receipt = {**rcpt, "adapterArtifact": {"sha256": "sha256:" + "e" * 64}}
    unbound = candidate(other_receipt)
    issues = mp.adaptation_completion_issues(
        rcpt, unbound, campaign=campaign(), receipt_signature_issues=[]
    )
    assert issues == ["candidate-not-bound-to-receipt"]
    drifted = candidate(rcpt, recipeId="other", baseWeightsDigest="sha256:" + "e" * 64)
    issues = mp.adaptation_completion_issues(
        rcpt, drifted, campaign=campaign(), receipt_signature_issues=[]
    )
    assert "candidate-recipeId-mismatch" in issues
    assert "candidate-base-weights-not-the-receipts" in issues
    malformed = candidate(rcpt, eligible="yes")
    issues = mp.adaptation_completion_issues(
        rcpt, malformed, campaign=campaign(), receipt_signature_issues=[]
    )
    assert issues == ["candidate:candidate.eligible:required-boolean"]


def test_a_runner_cannot_assert_eligibility_the_evidence_does_not_support():
    claimed = candidate(remoteVerifiedAt=None, eligible=True)
    issues = mp.adaptation_completion_issues(
        receipt(), claimed, campaign=campaign(), receipt_signature_issues=[]
    )
    assert issues == ["candidate-eligible-claim-unsupported:candidate-not-remote-verified"]
    understated = candidate(eligible=False)
    issues = mp.adaptation_completion_issues(
        receipt(), understated, campaign=campaign(), receipt_signature_issues=[]
    )
    assert issues == ["candidate-eligible-claim-unsupported:none"]


def test_a_repeated_completion_is_the_same_candidate_or_it_is_refused():
    """The idempotency rule the route applies: identity equal → idempotent
    answer; different → refusal (no retry can turn a failed candidate into a
    different, ready one)."""
    stored = candidate()
    resubmitted = copy.deepcopy(stored)
    resubmitted["remoteVerifiedAt"] = "2026-09-22T10:00:00Z"
    assert mp.candidate_identity(stored) == mp.candidate_identity(resubmitted)
    different = candidate()
    different["evaluation"]["failedCategories"] = []
    different["evaluation"]["scorecardDigest"] = "sha256:" + "e" * 64
    assert mp.candidate_identity(stored) != mp.candidate_identity(different)
