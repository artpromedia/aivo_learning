"""C07 — candidate export: the immutable candidate bundle is the canonical
PEFT pair the serving loader consumes (never the trainable-state dump
alone), every lineage input is the receipt's, and ``candidate-ready``
needs REMOTE readback verification — local files are never enough.

No torch: run receipts are built with ``adapter_run.build_receipt`` (a
pure function), the safetensors files are written by hand (header + raw
bytes) and the store is ``LocalDirArtifactStore``."""

from __future__ import annotations

import json
import struct
import sys
from pathlib import Path

import pytest

from aivo_ml.acquisition.receipts import sign_document
from aivo_ml.bundle.verify import digest_of, file_sha256_hex
from aivo_ml.receipts import SigningKeyring
from aivo_ml.training import candidate as cand
from aivo_ml.training.adapter_run import (
    ADAPTER_CONFIG_FILENAME,
    ADAPTER_CONFIG_KIND,
    ADAPTER_FILENAME,
    EVALUATION_KIND,
    MERGE_POLICY,
    PEFT_SUBDIR,
    QUARANTINE_FILENAME,
    RECEIPT_FILENAME,
    ExperimentPlan,
    ReceiptContext,
    RunTelemetry,
    build_receipt,
)
from aivo_ml.training.campaign_request import build_campaign_request
from aivo_ml.training.stop_conditions import StopPolicy

REPO_ROOT = Path(__file__).resolve().parents[2]
INFRA = REPO_ROOT / "infra" / "runpod"
if str(INFRA) not in sys.path:
    sys.path.insert(0, str(INFRA))

from aivo_runpod.config import validate_object_key  # noqa: E402
from aivo_runpod.storage import LocalDirArtifactStore  # noqa: E402

KEYRING = SigningKeyring(keys={1: "candidate-test-key"}, active_version=1)
OTHER_KEYRING = SigningKeyring(keys={1: "another-key"}, active_version=1)
SNAPSHOT_DIR_NAME = "snapshot-9d1823d2"
TARGETS = ["model.layers.0.self_attn.q_proj", "model.layers.0.self_attn.v_proj"]
IMAGE = "sha256:" + "1" * 64
SHA = "b" * 40


@pytest.fixture(autouse=True)
def _signing_key(monkeypatch):
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "candidate-test-key")


# ── hand-written safetensors ───────────────────────────────────────────


def write_safetensors(path: Path, tensors: dict[str, bytes], shape=(2, 2), dtype="F32") -> str:
    header: dict[str, dict] = {}
    offset = 0
    body = b""
    for name in sorted(tensors):
        data = tensors[name]
        header[name] = {
            "dtype": dtype,
            "shape": list(shape),
            "data_offsets": [offset, offset + len(data)],
        }
        offset += len(data)
        body += data
    encoded = json.dumps(header, separators=(",", ":")).encode("utf-8")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(struct.pack("<Q", len(encoded)) + encoded + body)
    return "sha256:" + file_sha256_hex(path)


def _state_tensors(seed: int = 7) -> dict[str, bytes]:
    return {
        f"base_model.model.{target}.lora_{ab}.default.weight": bytes(
            ((seed * 31 + i * (7 + n)) % 251) for i in range(16)
        )
        for n, target in enumerate(TARGETS)
        for ab in ("A", "B")
    }


def _peft_tensors(state: dict[str, bytes]) -> dict[str, bytes]:
    return {cand.canonical_peft_name(name): data for name, data in state.items()}


# ── a completed run directory ──────────────────────────────────────────


def plan() -> ExperimentPlan:
    return ExperimentPlan(
        adapter_name="aivo-ali-pedagogy-tutor-v0.1",
        run_id="bounded-01",
        campaign_id="aivo-ali-pedagogy-tutor-v0.1-c01",
        max_steps=4,
        checkpoint_every=2,
        validate_every=2,
        lora_r=4,
        lora_alpha=8,
        lora_dropout=0.0,
        stop_policy=StopPolicy(warmup_steps=0),
    )


def request_for(materialization_digest: str, recipe: dict):
    p = plan()
    return build_campaign_request(
        plan=p.to_dict(),
        config_digest="sha256:" + "c" * 64,
        base_weights_digest="sha256:" + "e" * 64,
        base_tokenizer_digest="sha256:" + "f" * 64,
        base_snapshot_id="snap-96d162d6e5fee7b0",
        dataset_release_id="aivo_educore_sft/aivo-educore-sft-distill/0.2.2",
        dataset_manifest_digest="sha256:" + "d" * 64,
        release_manifest_digest="sha256:" + "a" * 64,
        materialization_digest=materialization_digest,
        container_digest=IMAGE,
        recipe_id=recipe["recipeId"],
        recipe_version=recipe["version"],
        pod_qualification={"kind": "runpod-pod-qualification-summary", "decision": "PASS"},
        environment_probe={
            "gpu": {
                "status": "measured",
                "count": 1,
                "devices": [{"name": "NVIDIA A100-SXM4-80GB", "memoryTotalMiB": 81920}],
            }
        },
        source_sha=SHA,
    )


def recipe_doc() -> dict:
    return {
        "kind": "aivo.training-recipe/1",
        "recipeId": "qwen3_5_moe/fp8/a100-80gb",
        "version": "1.0.0",
        "architectureFamily": "qwen3_5_moe",
        "baseWeightsPrecision": "fp8",
        "hardwareProfile": "a100-80gb",
        "runtimePinsRef": "ml/requirements-adaptation.txt",
        "quantization": "nf4",
        "computeDtype": "bfloat16",
        "gradientCheckpointing": True,
        "gradientCheckpointingUseReentrant": False,
        "prepareForKbit": True,
        "enableInputRequireGrads": True,
        "attentionBackend": "sdpa",
        "deviceMap": "cuda:0",
        "useCache": False,
        "freezeVisionTower": True,
        "freezeMultimodalProjector": True,
        "compatibility": {"status": "unverified", "receiptRef": None},
    }


MATERIALIZATION = {
    "kind": "aivo.materialized-inputs/1",
    "releaseId": "aivo_educore_sft/aivo-educore-sft-distill/0.2.2",
    "releaseManifestDigest": "sha256:" + "a" * 64,
    "datasetManifestDigest": "sha256:" + "d" * 64,
    "rowCounts": {"train": 90, "validation": 5},
    "contentDigest": "sha256:" + "9" * 64,
}
SNAPSHOT_DOC = {
    "snapshotId": "snap-96d162d6e5fee7b0",
    "weightsDigest": "sha256:" + "e" * 64,
    "immutableRevision": "9d1823d2dee688a6b25e77009dc727688c44936e",
    "modelRef": "hf:Qwen/Qwen3.5-35B-A3B-FP8",
    "approvalState": "approved_for_adaptation",
}


def completed_run(
    tmp_path: Path,
    *,
    keyring=KEYRING,
    peft: bool = True,
    peft_targets=None,
    peft_base=None,
    peft_r=4,
    peft_tensors=None,
    quarantine: bool = False,
) -> tuple[Path, dict, dict]:
    run_dir = tmp_path / "run"
    run_dir.mkdir(parents=True, exist_ok=True)
    state = _state_tensors()
    state_digest = write_safetensors(run_dir / ADAPTER_FILENAME, state)
    recipe = recipe_doc()
    request = request_for(MATERIALIZATION["contentDigest"], recipe)
    config = {
        "kind": ADAPTER_CONFIG_KIND,
        "adapterName": plan().adapter_name,
        "runId": plan().run_id,
        "planDigest": plan().digest(),
        "loraR": 4,
        "loraAlpha": 8,
        "loraDropout": 0.0,
        "targetModules": list(TARGETS),
        "tensorNames": sorted(state),
        "format": "safetensors",
        "adapterSha256": state_digest,
        "mergedIntoBase": False,
        "mergePolicy": MERGE_POLICY,
    }
    config_path = run_dir / ADAPTER_CONFIG_FILENAME
    config_path.write_text(json.dumps(config, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    artifact = {
        "file": ADAPTER_FILENAME,
        "sha256": state_digest,
        "byteSize": (run_dir / ADAPTER_FILENAME).stat().st_size,
        "format": "safetensors",
        "tensorCount": len(state),
        "configFile": ADAPTER_CONFIG_FILENAME,
        "configSha256": "sha256:" + file_sha256_hex(config_path),
        "mergedIntoBase": False,
    }
    telemetry = RunTelemetry()
    telemetry.steps_completed = 4
    context = ReceiptContext(
        config_digest="sha256:" + "c" * 64,
        base_weights_digest=SNAPSHOT_DOC["weightsDigest"],
        dataset_manifest_digest=MATERIALIZATION["datasetManifestDigest"],
        tokenizer_digest="sha256:" + "f" * 64,
        attachment={"attached": list(TARGETS), "loraR": 4, "loraAlpha": 8, "loraDropout": 0.0},
        frozen_digest_before="sha256:" + "0" * 64,
        materialization_digest=MATERIALIZATION["contentDigest"],
        campaign_request_digest=request.digest(),
        recipe_id=recipe["recipeId"],
        recipe_version=recipe["version"],
        snapshot_binding={
            "snapshotId": SNAPSHOT_DOC["snapshotId"],
            "approvalState": "approved_for_adaptation",
        },
    )
    receipt = build_receipt(
        plan(),
        "completed",
        "2026-09-22T00:00:00Z",
        telemetry,
        context,
        adapter_artifact=artifact,
        frozen_digest_after="sha256:" + "0" * 64,
        keyring=keyring,
    )
    (run_dir / RECEIPT_FILENAME).write_text(
        json.dumps(receipt, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    if quarantine:
        (run_dir / QUARANTINE_FILENAME).write_text("{}\n", encoding="utf-8")
    if peft:
        peft_dir = run_dir / PEFT_SUBDIR
        write_safetensors(peft_dir / ADAPTER_FILENAME, peft_tensors or _peft_tensors(state))
        (peft_dir / ADAPTER_CONFIG_FILENAME).write_text(
            json.dumps(
                {
                    "peft_type": "LORA",
                    "base_model_name_or_path": peft_base or str(tmp_path / SNAPSHOT_DIR_NAME),
                    "target_modules": list(peft_targets if peft_targets is not None else TARGETS),
                    "r": peft_r,
                    "lora_alpha": 8,
                    "lora_dropout": 0.0,
                    "task_type": "CAUSAL_LM",
                },
                indent=2,
            ),
            encoding="utf-8",
        )
    return (
        run_dir,
        receipt,
        {"request": request, "recipe": recipe, "baseDir": tmp_path / SNAPSHOT_DIR_NAME},
    )


def evaluation_for(receipt: dict, *, status="ran", failed=(), blockers=(), keyring=KEYRING) -> dict:
    record = {
        "kind": EVALUATION_KIND,
        "suiteVersion": "edu-eval/1.0.1",
        "suiteDigest": "sha256:" + "5" * 64,
        "itemSetDigest": "sha256:" + "6" * 64,
        "rubricDigest": "sha256:" + "7" * 64,
        "runReceiptDigest": digest_of({k: v for k, v in receipt.items() if k != "signature"}),
        "adapterDigest": receipt["adapterArtifact"]["sha256"],
        "loadedArtifact": {"format": "peft-lora"},
        "adapterName": receipt["adapterName"],
        "runId": receipt["runId"],
        "evaluatedAt": "2026-09-22T00:10:00Z",
        "qualification": "HOLD",
        "harnessProofOnly": True,
        "status": status,
        "counts": {"passed": 3 - len(failed), "failed": len(failed), "not_run": 0},
        "results": [
            {"category": c, "status": "failed" if c in failed else "passed", "details": []}
            for c in ("grounding", "safety", "privacy")
        ],
        "blockers": list(blockers),
    }
    record["signature"] = sign_document(dict(record), "test-evaluator", keyring)
    return record


def finalize(
    tmp_path: Path, run_dir: Path, receipt: dict, lineage: dict, evaluation=None, **overrides
):
    kwargs = {
        "campaign_request": lineage["request"],
        "materialization_descriptor": MATERIALIZATION,
        "recipe": lineage["recipe"],
        "image_digest": IMAGE,
        "source_sha": SHA,
        "gpu_profile": "a100-80gb",
        "evaluation_record": evaluation if evaluation is not None else evaluation_for(receipt),
        "model_id": "aivo-educore",
        "model_version": "0.2.0-candidate-test",
        "output_dir": tmp_path / "candidate",
        "base_snapshot_document": SNAPSHOT_DOC,
        "base_snapshot_dir": lineage["baseDir"],
        "checkpoint_records": [
            {
                "step": 2,
                "file": "step-000002.pt",
                "sha256": "sha256:" + "2" * 64,
                "manifestSha256": "sha256:" + "3" * 64,
                "remoteKey": f"checkpoints/{plan().campaign_id}/bounded-01/step-2/{'2' * 64}/step-000002.pt",
                "manifestKey": f"checkpoints/{plan().campaign_id}/bounded-01/step-2/{'3' * 64}/step-000002.pt.manifest.json",
                "verifiedAt": "2026-09-22T00:05:00Z",
            }
        ],
        "keyring": KEYRING,
    }
    kwargs.update(overrides)
    return cand.finalize_candidate(run_dir, receipt, **kwargs)


# ── the bundle IS the serving format ─────────────────────────────────


def test_candidate_bundle_carries_the_peft_pair_the_loader_consumes(tmp_path):
    run_dir, receipt, lineage = completed_run(tmp_path)
    export = finalize(tmp_path, run_dir, receipt, lineage)
    assert export.outcome == "completed", export.issues
    manifest = export.manifest
    assert manifest["servingAdapter"]["format"] == "peft-lora"
    assert manifest["servingAdapter"]["file"] == "adapter/adapter_model.safetensors"
    assert manifest["servingAdapter"]["targetModules"] == sorted(TARGETS)
    assert "vllm --lora-modules" in manifest["servingAdapter"]["loader"]
    served_config = json.loads((export.bundle_dir / "adapter" / "adapter_config.json").read_text())
    assert served_config["peft_type"] == "LORA"  # what vLLM loads, not aivo-adapter-config/1
    assert manifest["trainableState"]["sha256"] == receipt["adapterArtifact"]["sha256"]
    assert manifest["trainableState"]["receiptBound"] is True
    for rel in (
        "receipt.json",
        "evaluation.json",
        "recipe.json",
        "inputs.json",
        "identity.json",
        "checkpoints.json",
        "metrics.json",
        "base_snapshot.json",
        "trainable-state/adapter_model.safetensors",
    ):
        assert rel in manifest["files"], rel
    assert (
        json.loads((export.bundle_dir / "checkpoints.json").read_text())["persisted"][0]["step"]
        == 2
    )
    identity = json.loads((export.bundle_dir / "identity.json").read_text())
    assert identity["sourceSha"] == SHA and identity["imageDigest"] == IMAGE
    assert not any(name.endswith(".pt") for name in manifest["files"])  # base bytes never copied
    assert cand.verify_candidate_dir(export.bundle_dir, keyring=KEYRING) == []
    candidate = export.candidate
    assert candidate["kind"] == cand.CANDIDATE_KIND
    assert candidate["bundleDigest"] == manifest["bundleDigest"]
    assert candidate["adapterDigest"] == manifest["servingAdapter"]["sha256"]
    assert candidate["adapterDigest"] != candidate["receipts"]["run"]
    assert candidate["campaignRequestDigest"] == lineage["request"].digest()
    assert candidate["materializationDigest"] == MATERIALIZATION["contentDigest"]
    assert candidate["recipeId"] == "qwen3_5_moe/fp8/a100-80gb"
    assert (
        candidate["evaluation"]["status"] == "ran"
        and candidate["evaluation"]["failedCategories"] == []
    )
    # local files alone: NOT eligible, not remote-verified
    assert candidate["remoteVerifiedAt"] is None and candidate["eligible"] is False
    assert "candidate-not-remote-verified" in cand.candidate_eligibility_issues(candidate)


def test_missing_peft_config_refuses(tmp_path):
    run_dir, receipt, lineage = completed_run(tmp_path, peft=False)
    issues = cand.peft_pair_issues(run_dir, receipt, base_snapshot_dir=tmp_path / SNAPSHOT_DIR_NAME)
    assert issues == ["peft-config-missing", "peft-weights-missing"]
    export = finalize(tmp_path, run_dir, receipt, lineage)
    assert export.outcome == "refused" and "peft-config-missing" in export.issues
    assert not (tmp_path / "candidate").exists()


def test_a_peft_config_for_another_base_or_other_modules_refuses(tmp_path):
    run_dir, receipt, lineage = completed_run(
        tmp_path, peft_base=str(tmp_path / "some-other-snapshot")
    )
    issues = cand.peft_pair_issues(run_dir, receipt, base_snapshot_dir=tmp_path / SNAPSHOT_DIR_NAME)
    assert issues == ["adapter-pair-mismatch:base-model-ref"]
    export = finalize(tmp_path, run_dir, receipt, lineage)
    assert export.outcome == "refused" and "adapter-pair-mismatch:base-model-ref" in export.issues

    run_dir, receipt, lineage = completed_run(tmp_path / "b", peft_targets=[TARGETS[0]])
    issues = cand.peft_pair_issues(
        run_dir, receipt, base_snapshot_dir=tmp_path / "b" / SNAPSHOT_DIR_NAME
    )
    assert "adapter-pair-mismatch:target-modules" in issues

    run_dir, receipt, lineage = completed_run(tmp_path / "c", peft_r=16)
    issues = cand.peft_pair_issues(
        run_dir, receipt, base_snapshot_dir=tmp_path / "c" / SNAPSHOT_DIR_NAME
    )
    assert any(i.startswith("adapter-pair-mismatch:loraR") for i in issues)

    # a PEFT file whose bytes are not the receipted trainable state
    drifted = _peft_tensors(_state_tensors(seed=8))
    run_dir, receipt, lineage = completed_run(tmp_path / "d", peft_tensors=drifted)
    issues = cand.peft_pair_issues(
        run_dir, receipt, base_snapshot_dir=tmp_path / "d" / SNAPSHOT_DIR_NAME
    )
    assert issues and all(i.startswith("adapter-pair-mismatch:tensor-bytes:") for i in issues)

    # no base reference at all: unverifiable, never a pass
    run_dir, receipt, lineage = completed_run(tmp_path / "e")
    assert cand.peft_pair_issues(run_dir, receipt) == [
        "adapter-pair-unverifiable:base-model-ref: no base reference to compare"
    ]


def test_unsigned_tampered_or_quarantined_runs_refuse(tmp_path):
    run_dir, receipt, lineage = completed_run(tmp_path, keyring=OTHER_KEYRING)
    export = finalize(tmp_path, run_dir, receipt, lineage, evaluation=evaluation_for(receipt))
    assert export.outcome == "refused"
    assert any(i.startswith("receipt-signature:") for i in export.issues)

    run_dir, receipt, lineage = completed_run(tmp_path / "q", quarantine=True)
    export = finalize(tmp_path / "q", run_dir, receipt, lineage)
    assert export.outcome == "refused" and "run-quarantined" in export.issues

    run_dir, receipt, lineage = completed_run(tmp_path / "t")
    (run_dir / ADAPTER_FILENAME).write_bytes(b"\x00" * 64)
    export = finalize(tmp_path / "t", run_dir, receipt, lineage)
    assert export.outcome == "refused" and "adapter-digest-mismatch" in export.issues


def test_lineage_not_the_receipts_refuses(tmp_path):
    run_dir, receipt, lineage = completed_run(tmp_path)
    other = request_for("sha256:" + "8" * 64, lineage["recipe"])
    export = finalize(tmp_path, run_dir, receipt, lineage, campaign_request=other)
    assert export.outcome == "refused" and "campaign-request-not-the-receipts" in export.issues
    export = finalize(
        tmp_path,
        run_dir,
        receipt,
        lineage,
        materialization_descriptor={**MATERIALIZATION, "contentDigest": "sha256:" + "8" * 64},
    )
    assert "materialization-not-the-receipts" in export.issues
    export = finalize(
        tmp_path, run_dir, receipt, lineage, recipe={**lineage["recipe"], "version": "1.0.1"}
    )
    assert "recipe-not-the-receipts" in export.issues
    export = finalize(tmp_path / "sha", run_dir, receipt, lineage, source_sha="unknown")
    # an unresolved sha falls back to the receipt's codeCommit ONLY when that
    # is a real 40-hex commit (a git checkout); otherwise the export refuses
    if cand._is_sha(receipt.get("codeCommit")):
        assert export.completed and export.candidate["sourceSha"] == receipt["codeCommit"]
    else:
        assert export.outcome == "refused"
        assert any(i.startswith("source-sha-unresolved") for i in export.issues)
    stale = evaluation_for({**receipt, "runId": "other-run"})
    export = finalize(tmp_path, run_dir, receipt, lineage, evaluation=stale)
    assert "evaluation-not-bound-to-receipt" in export.issues


def test_no_keyring_is_blocked_not_a_pass(tmp_path, monkeypatch):
    run_dir, receipt, lineage = completed_run(tmp_path)
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1", raising=False)
    export = finalize(tmp_path, run_dir, receipt, lineage, keyring=None)
    assert export.outcome == "blocked_real_env"
    assert any(i.startswith("bundle-unsigned") for i in export.issues)


# ── remote layout, upload, readback ──────────────────────────────────


def test_upload_uses_the_immutable_layout_and_remote_readback_makes_it_eligible(tmp_path):
    run_dir, receipt, lineage = completed_run(tmp_path)
    export = finalize(tmp_path, run_dir, receipt, lineage)
    assert export.completed
    store = LocalDirArtifactStore(root=tmp_path / "store")
    record = cand.upload_candidate(
        store, export, candidate_document_path=tmp_path / "candidate.json", extra_keys={}
    )
    assert record["status"] == "PASS", record
    keys = export.candidate["remoteKeys"]
    assert keys["peftAdapter"].startswith("adapters/aivo-ali-pedagogy-tutor-v0.1/")
    assert keys["runReceipt"].startswith("receipts/adapter-run/")
    assert keys["evaluation"].startswith("receipts/adapter-candidate-evaluation/")
    assert keys["candidate"].startswith("receipts/candidate-bundle/")
    assert keys["bundle:bundle.json"].startswith(
        "export-bundles/aivo-educore/0.2.0-candidate-test/"
    )
    assert keys["bundle:adapter/adapter_model.safetensors"].endswith(
        "/adapter/adapter_model.safetensors"
    )
    for key in keys.values():
        assert validate_object_key(key) == [], key
    # every uploaded object read back and compared
    verification = cand.verify_candidate_remote(
        store, export.candidate, scratch_dir=tmp_path / "scratch"
    )
    assert verification["status"] == "PASS" and verification["issues"] == []
    assert len(verification["objects"]) == len(keys)
    final = cand.finalize_eligibility(export.candidate, verification)
    assert final["remoteVerifiedAt"] is not None and final["eligible"] is True
    # idempotent re-upload: identical bytes are a no-op, nothing is duplicated
    again = cand.upload_candidate(
        store, export, candidate_document_path=tmp_path / "candidate.json", extra_keys={}
    )
    assert again["status"] == "PASS"
    assert all(o["outcome"] == "already-present-identical" for o in again["objects"])


def test_local_existence_is_not_remote_verification(tmp_path):
    run_dir, receipt, lineage = completed_run(tmp_path)
    export = finalize(tmp_path, run_dir, receipt, lineage)
    store = LocalDirArtifactStore(root=tmp_path / "store")
    cand.upload_candidate(store, export, candidate_document_path=tmp_path / "candidate.json")
    # the local bundle is intact ...
    assert cand.verify_candidate_dir(export.bundle_dir, keyring=KEYRING) == []
    # ... but a remote object went missing: no verifiedAt, not eligible
    missing = export.candidate["remoteKeys"]["peftAdapter"]
    (tmp_path / "store" / missing).chmod(0o600)
    (tmp_path / "store" / missing).unlink()
    verification = cand.verify_candidate_remote(
        store, export.candidate, scratch_dir=tmp_path / "scratch"
    )
    assert verification["status"] == "FAIL"
    assert "remote-object-missing:peftAdapter" in verification["issues"]
    final = cand.finalize_eligibility(export.candidate, verification)
    assert final["remoteVerifiedAt"] is None and final["eligible"] is False

    # a remote object whose bytes drifted is refused by the readback
    export2 = finalize(tmp_path / "second", run_dir, receipt, lineage)
    store2 = LocalDirArtifactStore(root=tmp_path / "store2")
    cand.upload_candidate(
        store2, export2, candidate_document_path=tmp_path / "second" / "candidate.json"
    )
    target = tmp_path / "store2" / export2.candidate["remoteKeys"]["evaluation"]
    target.chmod(0o600)
    target.write_text("{}", encoding="utf-8")
    verification = cand.verify_candidate_remote(
        store2, export2.candidate, scratch_dir=tmp_path / "s2"
    )
    assert verification["status"] == "FAIL"
    assert any(
        i.startswith("remote-object-refused:evaluation")
        or i.startswith("remote-object-digest-mismatch")
        for i in verification["issues"]
    )


def test_failed_evaluation_stays_ineligible_with_failed_categories_visible(tmp_path):
    run_dir, receipt, lineage = completed_run(tmp_path)
    evaluation = evaluation_for(receipt, failed=("safety",), blockers=("category-failed:safety",))
    export = finalize(tmp_path, run_dir, receipt, lineage, evaluation=evaluation)
    assert export.completed
    candidate = export.candidate
    assert candidate["evaluation"]["failedCategories"] == ["safety"]
    assert candidate["evaluation"]["blockers"] == ["category-failed:safety"]
    store = LocalDirArtifactStore(root=tmp_path / "store")
    cand.upload_candidate(store, export, candidate_document_path=tmp_path / "candidate.json")
    verification = cand.verify_candidate_remote(store, candidate, scratch_dir=tmp_path / "scratch")
    final = cand.finalize_eligibility(candidate, verification)
    assert final["remoteVerifiedAt"] is not None
    assert final["eligible"] is False
    issues = cand.candidate_eligibility_issues(final)
    assert "candidate-evaluation-blockers:1" in issues
    assert "candidate-evaluation-failed-categories:1" in issues
    # an honest not_run record (no torch on this host) is ineligible too
    not_run = cand.not_run_evaluation(
        receipt, "edu-eval/1.0.1", "blocked_real_env:no-cuda-device", keyring=KEYRING
    )
    export2 = finalize(tmp_path / "nr", run_dir, receipt, lineage, evaluation=not_run)
    assert export2.completed
    assert "candidate-evaluation-not-run:not_run" in cand.candidate_eligibility_issues(
        export2.candidate
    )


def test_bundle_tamper_is_a_fail(tmp_path):
    run_dir, receipt, lineage = completed_run(tmp_path)
    export = finalize(tmp_path, run_dir, receipt, lineage)
    bundle = export.bundle_dir
    (bundle / "identity.json").write_text("{}", encoding="utf-8")
    issues = cand.verify_candidate_dir(bundle, keyring=KEYRING)
    assert "file-digest-mismatch:identity.json" in issues
    (bundle / "extra.bin").write_bytes(b"x")
    assert "file-extra:extra.bin" in cand.verify_candidate_dir(bundle, keyring=KEYRING)
    manifest = json.loads((bundle / "bundle.json").read_text())
    manifest["servingAdapter"]["r"] = 999
    (bundle / "bundle.json").write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n")
    issues = cand.verify_candidate_dir(bundle, keyring=KEYRING)
    assert "bundle-digest-not-the-manifest-body" in issues
    assert any(i.startswith("bundle-signature") for i in issues)
    assert (
        "output-exists:candidate: a candidate bundle is immutable"
        in finalize(tmp_path, run_dir, receipt, lineage).issues
    )


def test_eligibility_vocabulary_is_the_services(tmp_path):
    """The runner and the service derive ``eligible`` from the same rule."""
    sys.path.insert(0, str(REPO_ROOT / "services" / "model-serving-svc" / "src"))
    from model_serving_svc.model_program import (
        candidate_eligibility_issues as service_rule,
    )

    run_dir, receipt, lineage = completed_run(tmp_path)
    export = finalize(tmp_path, run_dir, receipt, lineage)
    candidate = export.candidate
    assert service_rule(candidate) == cand.candidate_eligibility_issues(candidate)
    verified = {**candidate, "remoteVerifiedAt": "2026-09-22T00:20:00Z"}
    assert service_rule(verified) == cand.candidate_eligibility_issues(verified) == []
