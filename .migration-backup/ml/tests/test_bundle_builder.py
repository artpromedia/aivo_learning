"""CC-35 — the immutable runtime bundle builder on a tiny CPU artifact.

Every claim here is a REAL command on synthetic bytes: a tiny completed and
signed training run, a CC-30-shaped adapter run, a CC-34-shaped scorecard
built by the real decision code. Nothing here is a production gate — a
toy bundle proves the MACHINERY (refusals, bindings, digests, signatures),
never model quality or GPU readiness.
"""

from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures"))

from bundle_testkit import (
    KEYRING,
    OTHER_KEYRING,
    VERSIONS,
    adapter_run,
    attribution_dir,
    base_snapshot,
    make_completed_run,
    passing_scorecard,
)

from aivo_ml.acquisition.receipts import sign_document, verify_document_signature
from aivo_ml.bundle import (
    BUNDLE_MANIFEST,
    BUNDLE_SIGNATURE,
    BundleInputs,
    BundleRefused,
    RevocationList,
    build_bundle,
    cpu_runtime_posture,
    discover_candidate,
    verify_bundle_dir,
)
from aivo_ml.bundle.bundle_builder import scorecard_binding_issues
from aivo_ml.bundle.verify import digest_of

torch = pytest.importorskip("torch")


@pytest.fixture(scope="module")
def completed_run(tmp_path_factory):
    """One tiny completed + signed run (the receipt's key IS held here)."""
    run_dir = tmp_path_factory.mktemp("run")
    receipt, config = make_completed_run(run_dir)
    return run_dir, receipt, config


def _inputs(run_dir: Path, tmp_path: Path, **overrides) -> BundleInputs:
    kwargs = {
        "run_dir": run_dir,
        "mode": "engineering-proof",
        "runtime_posture": cpu_runtime_posture(),
        "versions": VERSIONS,
        "attribution_dir": attribution_dir(tmp_path),
        "code_sha": "f" * 40,
    }
    kwargs.update(overrides)
    return BundleInputs(**kwargs)


# ── discovery ─────────────────────────────────────────────────────────────


def test_discover_candidate_recognises_flat_and_sft_layouts(completed_run, tmp_path):
    run_dir, _, _ = completed_run
    flat = discover_candidate(run_dir)
    assert flat.kind == "training-receipt" and flat.weights_path.name == "model.pt"
    nested = tmp_path / "nested"
    (nested / "sft").mkdir(parents=True)
    shutil.copyfile(run_dir / "model.pt", nested / "sft" / "model.pt")
    shutil.copyfile(run_dir / "receipt.json", nested / "sft" / "receipt.json")
    shutil.copyfile(run_dir / "tokenizer.json", nested / "tokenizer.json")
    found = discover_candidate(nested)
    assert found.weights_path == nested / "sft" / "model.pt"
    (tmp_path / "empty").mkdir()
    with pytest.raises(BundleRefused, match="no-receipted-candidate"):
        discover_candidate(tmp_path / "empty")
    with pytest.raises(BundleRefused, match="run-dir-missing"):
        discover_candidate(tmp_path / "does-not-exist")


# ── engineering proof: the builder on a toy artifact ─────────────────────


def test_engineering_proof_bundle_is_complete_signed_and_offline_only(completed_run, tmp_path):
    run_dir, receipt, _ = completed_run
    result = build_bundle(_inputs(run_dir, tmp_path), tmp_path / "bundle", keyring=KEYRING)
    assert result.outcome == "completed", result.issues
    manifest = result.manifest
    assert manifest is not None
    root = tmp_path / "bundle"
    # Every named part of the deliverable exists and is hashed in the manifest.
    for rel in (
        "model.pt",
        "model.safetensors",
        "tokenizer.json",
        "receipt.json",
        "model_config.json",
        "runtime_config.json",
        "versions.json",
        "attribution/LICENSE",
        "attribution/NOTICE",
        "attribution/attribution.json",
        "sbom.json",
        "vulnerability.json",
        "provenance.json",
    ):
        assert rel in manifest["files"], rel
        assert (root / rel).is_file()
    assert (root / BUNDLE_MANIFEST).is_file() and (root / BUNDLE_SIGNATURE).is_file()
    assert manifest["bundleFormat"] == "aivo-runtime-bundle/2"
    assert manifest["artifactDigest"] == receipt["artifactDigest"]
    assert manifest["weights"] == {
        "receiptBoundFile": "model.pt",
        "format": "torch-weights-only",
        "safetensorsFile": "model.safetensors",
        "safetensorsDigest": "sha256:" + manifest["files"]["model.safetensors"],
        "conversion": {
            "from": "model.pt",
            "tensorCount": manifest["weights"]["conversion"]["tensorCount"],
            "status": "PASS",
        },
    }
    assert manifest["registrableStages"] == ["offline"]
    assert manifest["exportMode"] == "engineering-proof"
    assert manifest["qualification"]["status"] == "NOT_APPLICABLE"
    assert manifest["baseSnapshot"] is None  # track-b: no base
    assert manifest["tokenizer"]["contentDigest"] == receipt["inputs"]["tokenizer_digest"]
    assert manifest["versions"]["promptVersions"] == VERSIONS["promptVersions"]
    assert manifest["attribution"]["status"] == "present"
    assert manifest["sbom"]["fullSbom"] is False
    assert manifest["sbom"]["kind"] == "aivo-file-inventory (not-a-full-SBOM)"
    sbom = json.loads((root / "sbom.json").read_text())
    assert sbom["notAFullSbom"] is True
    vulnerability = json.loads((root / "vulnerability.json").read_text())
    assert vulnerability["status"] == "BLOCKED_REAL_ENV"  # no scanner here — never PASS
    assert "grype" in vulnerability["operatorCommand"]
    provenance = json.loads((root / "provenance.json").read_text())
    assert provenance["predicateType"] == "https://slsa.dev/provenance/v1"
    assert provenance["signatureStatus"] == "PASS"
    subjects = {s["name"]: s["digest"]["sha256"] for s in provenance["subject"]}
    assert subjects["model.pt"] == manifest["files"]["model.pt"]
    assert "no-scorecard: export is an engineering proof, offline-only" in result.proof_limitations
    # The signature covers the manifest and verifies with the keyring.
    signature = json.loads((root / BUNDLE_SIGNATURE).read_text())
    assert signature["status"] == "PASS"
    assert verify_document_signature(manifest, signature["signature"], KEYRING) == []
    assert verify_document_signature(manifest, signature["signature"], OTHER_KEYRING) == [
        "signature-mismatch"
    ]
    # The export receipt beside the bundle is signed and says completed.
    export_receipt = json.loads((tmp_path / "bundle.export-receipt.json").read_text())
    assert export_receipt["outcome"] == "completed"
    assert export_receipt["bundleDigest"] == manifest["bundleDigest"]
    body = {k: v for k, v in export_receipt.items() if k != "signature"}
    assert verify_document_signature(body, export_receipt["signature"], KEYRING) == []
    # Immutability: a second export to the same directory is refused.
    again = build_bundle(_inputs(run_dir, tmp_path), tmp_path / "bundle", keyring=KEYRING)
    assert again.outcome == "refused" and any("output-exists" in i for i in again.issues)


def test_safetensors_conversion_carries_every_tensor(completed_run, tmp_path):
    from safetensors.torch import load_file

    from aivo_ml.checkpoints import load_payload

    run_dir, receipt, _ = completed_run
    result = build_bundle(_inputs(run_dir, tmp_path), tmp_path / "b", keyring=KEYRING)
    assert result.outcome == "completed", result.issues
    payload = load_payload(tmp_path / "b" / "model.pt", receipt["artifactDigest"])
    converted = load_file(str(tmp_path / "b" / "model.safetensors"))
    assert set(converted) == set(payload["model"])
    for name, tensor in payload["model"].items():
        assert torch.equal(converted[name], tensor)


def test_engineering_proof_without_key_is_blocked_not_refused(completed_run, tmp_path):
    """The toy artifact's receipt is signed with a key this host may not hold:
    engineering proof records BLOCKED_REAL_ENV, never pretends PASS."""
    run_dir, _, _ = completed_run
    result = build_bundle(_inputs(run_dir, tmp_path), tmp_path / "b", keyring=OTHER_KEYRING)
    assert result.outcome == "refused"  # a DIFFERENT key = signature mismatch = tamper class
    assert any("signature-mismatch" in i for i in result.issues)
    result = build_bundle(_inputs(run_dir, tmp_path), tmp_path / "b2", keyring=None)
    assert result.outcome == "completed"
    assert result.manifest is not None
    assert result.manifest["receiptVerification"]["status"] == "BLOCKED_REAL_ENV"
    assert "receipt:verification-key-unavailable" in result.proof_limitations
    signature = json.loads((tmp_path / "b2" / BUNDLE_SIGNATURE).read_text())
    assert signature["status"] == "BLOCKED_REAL_ENV" and signature["signature"] is None
    verification = verify_bundle_dir(tmp_path / "b2", keyring=None)
    assert verification.status == "FAIL"
    assert any(i.startswith("bundle-unsigned") for i in verification.issues)


# ── refusals shared by both modes ─────────────────────────────────────────


def test_unsigned_and_tampered_receipts_are_refused_in_every_mode(completed_run, tmp_path):
    run_dir, receipt, _ = completed_run
    for mode in ("engineering-proof", "qualification"):
        unsigned = tmp_path / f"unsigned-{mode}"
        shutil.copytree(run_dir, unsigned)
        doc = dict(receipt)
        doc["signature"] = None
        (unsigned / "receipt.json").write_text(json.dumps(doc))
        result = build_bundle(
            _inputs(unsigned, tmp_path / f"a-{mode}", mode=mode),
            tmp_path / f"u-{mode}",
            keyring=KEYRING,
        )
        assert result.outcome == "refused"
        assert any("receipt-unsigned" in i for i in result.issues)

        tampered = tmp_path / f"tampered-{mode}"
        shutil.copytree(run_dir, tampered)
        doc = json.loads(json.dumps(receipt))
        doc["run"]["steps_completed"] = 999_999
        (tampered / "receipt.json").write_text(json.dumps(doc))
        result = build_bundle(
            _inputs(tampered, tmp_path / f"c-{mode}", mode=mode),
            tmp_path / f"t-{mode}",
            keyring=KEYRING,
        )
        assert result.outcome == "refused"
        assert any("payload-digest-mismatch" in i for i in result.issues)


def test_weights_that_are_not_the_receipts_are_refused(completed_run, tmp_path):
    run_dir, _, _ = completed_run
    swapped = tmp_path / "swapped"
    shutil.copytree(run_dir, swapped)
    (swapped / "model.pt").write_bytes((swapped / "model.pt").read_bytes() + b"\x00")
    result = build_bundle(_inputs(swapped, tmp_path), tmp_path / "s", keyring=KEYRING)
    assert result.outcome == "refused"
    assert any("receipt-artifact-digest-mismatch" in i for i in result.issues)
    assert not (tmp_path / "s").exists()  # no partial bundle survives a refusal


def test_revoked_artifact_is_refused(completed_run, tmp_path):
    run_dir, receipt, _ = completed_run
    revocations = RevocationList.from_dict({"revokedArtifactDigests": [receipt["artifactDigest"]]})
    result = build_bundle(
        _inputs(run_dir, tmp_path, revocations=revocations), tmp_path / "r", keyring=KEYRING
    )
    assert result.outcome == "refused"
    assert result.issues == [f"revoked:artifact:{receipt['artifactDigest']}"]


def test_unapproved_runtime_posture_is_refused(completed_run, tmp_path):
    run_dir, _, _ = completed_run
    posture = cpu_runtime_posture()
    posture["trustRemoteCode"] = True
    posture["approved"] = False
    posture["issues"] = ["forbidden-arg:--trust-remote-code"]
    result = build_bundle(
        _inputs(run_dir, tmp_path, runtime_posture=posture), tmp_path / "p", keyring=KEYRING
    )
    assert result.outcome == "refused"
    assert any("runtime-posture-not-approved" in i for i in result.issues)
    assert any("runtime-trust-remote-code-not-false" in i for i in result.issues)


# ── qualification mode: export only from a completed receipt + PASS scorecard ──


def test_qualification_export_refuses_without_a_scorecard(completed_run, tmp_path):
    run_dir, _, _ = completed_run
    result = build_bundle(
        _inputs(run_dir, tmp_path, mode="qualification"), tmp_path / "q", keyring=KEYRING
    )
    assert result.outcome == "refused"
    assert any(i.startswith("scorecard-required") for i in result.issues)


@pytest.mark.parametrize("status", ["FAIL", "HOLD", "BLOCKED_REAL_ENV"])
def test_qualification_export_refuses_a_non_pass_scorecard(completed_run, tmp_path, status):
    run_dir, receipt, _ = completed_run
    result = build_bundle(
        _inputs(
            run_dir,
            tmp_path,
            mode="qualification",
            scorecard=passing_scorecard(receipt, status=status),
        ),
        tmp_path / "q",
        keyring=KEYRING,
    )
    assert result.outcome == "refused"
    assert f"scorecard-not-passing:{status}" in result.issues


def test_qualification_export_refuses_a_toy_harness_proof_scorecard(completed_run, tmp_path):
    run_dir, receipt, _ = completed_run
    scorecard = passing_scorecard(receipt, mode="toy-harness-proof", status="PASS")
    result = build_bundle(
        _inputs(run_dir, tmp_path, mode="qualification", scorecard=scorecard),
        tmp_path / "q",
        keyring=KEYRING,
    )
    assert result.outcome == "refused"
    assert "scorecard-mode-not-qualification:toy-harness-proof" in result.issues


def test_scorecard_for_another_artifact_or_receipt_is_refused(completed_run, tmp_path):
    run_dir, receipt, _ = completed_run
    other = passing_scorecard(receipt)
    other["manifest"]["candidate"]["artifactDigest"] = "sha256:" + "9" * 64
    issues = scorecard_binding_issues(
        other,
        artifact_digest=receipt["artifactDigest"],
        receipt_digest=digest_of({k: v for k, v in receipt.items() if k != "signature"}),
        receipt_kind="training-receipt",
    )
    assert "scorecard-not-for-this-artifact" in issues
    rebound = passing_scorecard(receipt)
    rebound["manifest"]["receiptVerification"]["receiptDigest"] = "sha256:" + "8" * 64
    result = build_bundle(
        _inputs(run_dir, tmp_path, mode="qualification", scorecard=rebound),
        tmp_path / "q",
        keyring=KEYRING,
    )
    assert result.outcome == "refused"
    assert "scorecard-not-bound-to-this-receipt" in result.issues


def test_scorecard_that_leaks_content_is_refused(completed_run, tmp_path):
    run_dir, receipt, _ = completed_run
    leaking = passing_scorecard(receipt)
    leaking["probe_text"] = "the learner wrote: contact me at learner.name@example.com"
    result = build_bundle(
        _inputs(run_dir, tmp_path, scorecard=leaking), tmp_path / "leak", keyring=KEYRING
    )
    assert result.outcome == "refused"
    assert any(i.startswith("scorecard-leaks:") for i in result.issues)


def test_qualification_export_needs_key_attribution_versions_and_pins(completed_run, tmp_path):
    run_dir, receipt, _ = completed_run
    scorecard = passing_scorecard(receipt)
    # No attribution bundle, no version pins → refused with every reason listed.
    result = build_bundle(
        BundleInputs(
            run_dir=run_dir,
            mode="qualification",
            scorecard=scorecard,
            runtime_posture=cpu_runtime_posture(),
            versions={},
            attribution_dir=None,
        ),
        tmp_path / "q1",
        keyring=KEYRING,
    )
    assert result.outcome == "refused"
    assert "attribution-bundle-missing" in result.issues
    assert {
        "versions-missing:promptVersions",
        "versions-missing:schemaVersions",
        "versions-missing:toolVersions",
    } <= set(result.issues)
    # The key must be HELD: a signed-but-unverifiable receipt cannot qualify-export.
    result = build_bundle(
        _inputs(run_dir, tmp_path, mode="qualification", scorecard=scorecard),
        tmp_path / "q2",
        keyring=None,
    )
    assert result.outcome == "refused"
    assert any(i.startswith("receipt-not-verifiable-here") for i in result.issues)


def test_qualification_export_from_a_pass_scorecard_is_shadow_registrable_but_blocked_on_scan(
    completed_run, tmp_path
):
    """With every input present, the only thing this host cannot do is the
    vulnerability scan — the export is BLOCKED_REAL_ENV, never completed."""
    run_dir, receipt, _ = completed_run
    result = build_bundle(
        _inputs(run_dir, tmp_path, mode="qualification", scorecard=passing_scorecard(receipt)),
        tmp_path / "q",
        keyring=KEYRING,
    )
    assert result.outcome == "blocked_real_env", result.issues
    assert result.issues == []
    assert result.manifest is not None
    assert result.manifest["registrableStages"] == ["offline", "shadow"]
    assert result.manifest["qualification"]["status"] == "PASS"
    export_receipt = json.loads((tmp_path / "q.export-receipt.json").read_text())
    assert export_receipt["outcome"] == "blocked_real_env"
    assert export_receipt["blocked"] == ["vulnerability-scan:BLOCKED_REAL_ENV"]
    verification = verify_bundle_dir(
        tmp_path / "q", keyring=KEYRING, expected_bundle_digest=result.manifest["bundleDigest"]
    )
    assert verification.status == "BLOCKED_REAL_ENV"
    assert verification.issues == []
    assert verification.blocked == ["vulnerability-scan:BLOCKED_REAL_ENV"]


def test_qualification_export_completes_when_a_scanner_passes(completed_run, tmp_path, monkeypatch):
    """Planted PASS scanner result → the full qualification export completes
    (proves the completed path without inventing a scan here)."""
    from aivo_ml.bundle import bundle_builder

    run_dir, receipt, _ = completed_run
    monkeypatch.setattr(
        bundle_builder,
        "vulnerability_record",
        lambda sbom_path, generated_at: {
            "kind": "bundle-vulnerability-record/1",
            "status": "PASS",
            "scanner": {"name": "planted-test-scanner", "version": "0"},
            "findings": [],
            "generatedAt": generated_at,
        },
    )
    result = build_bundle(
        _inputs(run_dir, tmp_path, mode="qualification", scorecard=passing_scorecard(receipt)),
        tmp_path / "q",
        keyring=KEYRING,
    )
    assert result.outcome == "completed", result.issues
    verification = verify_bundle_dir(tmp_path / "q", keyring=KEYRING)
    assert verification.status == "PASS", (verification.issues, verification.blocked)
    assert verification.manifest is not None
    assert verification.manifest["registrableStages"] == ["offline", "shadow"]


# ── adapter (track-a) bundles: separate adapter + immutable base ref ─────


def test_adapter_bundle_keeps_the_adapter_separate_and_refs_an_immutable_base(tmp_path):
    run, _ = adapter_run(tmp_path, KEYRING)
    result = build_bundle(
        BundleInputs(
            run_dir=run,
            mode="engineering-proof",
            runtime_posture=cpu_runtime_posture(),
            base_snapshot=base_snapshot(),
            versions=VERSIONS,
            attribution_dir=attribution_dir(tmp_path),
        ),
        tmp_path / "ab",
        keyring=KEYRING,
    )
    assert result.outcome == "completed", result.issues
    manifest = result.manifest
    assert manifest is not None
    assert manifest["receiptKind"] == "adapter-run-receipt"
    assert manifest["track"] == "track-a"
    assert manifest["weights"]["receiptBoundFile"] == "adapter/adapter_model.safetensors"
    assert manifest["weights"]["mergedIntoBase"] is False
    assert manifest["baseSnapshot"]["revision"] == "e" * 40
    assert manifest["baseSnapshot"]["approvalState"] == "approved_for_adaptation"
    assert manifest["tokenizer"] == {"source": "base-snapshot", "file": None}
    assert "base_snapshot.json" in manifest["files"]
    assert not any(name.endswith(".pt") for name in manifest["files"])  # base bytes never copied
    verification = verify_bundle_dir(tmp_path / "ab", keyring=KEYRING)
    assert verification.issues == []


def test_adapter_bundle_refuses_missing_unapproved_mutable_or_revoked_base(tmp_path):
    run, _ = adapter_run(tmp_path, KEYRING)

    def attempt(name: str, **inputs) -> list[str]:
        result = build_bundle(
            BundleInputs(run_dir=run, runtime_posture=cpu_runtime_posture(), **inputs),
            tmp_path / name,
            keyring=KEYRING,
        )
        assert result.outcome == "refused"
        return result.issues

    assert any(i.startswith("base-snapshot-missing") for i in attempt("none"))
    assert "base-snapshot-not-approved:license_reviewed" in attempt(
        "unapproved", base_snapshot=base_snapshot(approvalState="license_reviewed")
    )
    assert "base-snapshot-not-the-receipts" in attempt(
        "other", base_snapshot=base_snapshot(snapshotId="snap-other")
    )
    assert "revoked:base:snap-base-0001" in attempt(
        "revoked",
        base_snapshot=base_snapshot(),
        revocations=RevocationList.from_dict({"revokedBaseSnapshots": ["snap-base-0001"]}),
    )
    mutable = attempt("mutable", base_snapshot=base_snapshot(immutableRevision="main"))
    assert any("mutable-base-ref" in i for i in mutable)
    # Legacy hand-written documents that carry only `revision` still resolve —
    # and are still held to the immutability rule.
    legacy_mutable = base_snapshot(revision="main")
    del legacy_mutable["immutableRevision"]
    assert any("mutable-base-ref" in i for i in attempt("legacy", base_snapshot=legacy_mutable))


def test_adapter_bundle_accepts_the_real_signed_approval_snapshot(tmp_path):
    """The ONLY approved base in the program must build an adapter bundle.

    The canonical snapshot document emits ``immutableRevision``; the builder
    read ``revision``, so every bundle built from the real signed CC-29
    approval refused with ``base-snapshot-missing-field:revision`` while the
    suite stayed green against a fixture shape acquisition never produces.
    Binding the assertion to the committed artifact is what closes that gap.
    """
    approved = json.loads(
        (
            Path(__file__).resolve().parents[1]
            / "approvals"
            / "qwen2.5-7b-instruct"
            / "00-snapshot.json"
        ).read_text()
    )
    assert "revision" not in approved and approved["immutableRevision"]
    assert approved["approvalState"] == "approved_for_adaptation"

    run, receipt = adapter_run(tmp_path, KEYRING)
    # bind the real document to THIS run, so only the revision key is under test
    doc = dict(approved)
    doc["snapshotId"] = receipt["baseSnapshotId"]
    result = build_bundle(
        BundleInputs(
            run_dir=run,
            mode="engineering-proof",
            runtime_posture=cpu_runtime_posture(),
            base_snapshot=doc,
            versions=VERSIONS,
            attribution_dir=attribution_dir(tmp_path),
        ),
        tmp_path / "real-base",
        keyring=KEYRING,
    )
    assert not [i for i in result.issues if i.startswith("base-snapshot-missing-field")], (
        result.issues
    )
    assert result.outcome == "completed", result.issues
    assert result.manifest["baseSnapshot"]["revision"] == approved["immutableRevision"]


def test_merged_adapter_is_refused(tmp_path):
    run, receipt = adapter_run(tmp_path, KEYRING)
    merged = json.loads(json.dumps(receipt))
    merged["adapterArtifact"]["mergedIntoBase"] = True
    body = {k: v for k, v in merged.items() if k != "signature"}
    merged["signature"] = sign_document(body, "cc35-adapter-test", KEYRING)
    (run / "receipt.json").write_text(json.dumps(merged))
    result = build_bundle(
        BundleInputs(
            run_dir=run, runtime_posture=cpu_runtime_posture(), base_snapshot=base_snapshot()
        ),
        tmp_path / "m",
        keyring=KEYRING,
    )
    assert result.outcome == "refused"
    assert any("adapter-merged-into-base" in i for i in result.issues)
