"""Release-target compiler (C01): one reviewed plan from two entrypoints,
drift by complete identity, refusal of every placeholder class, secret
references by NAME, deployment ids only from a registry readback, signed
snapshot verification that blocks without a keyring, and the F02
``--deployable`` split. Local fakes only — no credentials, no network,
no GPU, no spend."""

from __future__ import annotations

import copy
import json
import sys
import tempfile
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
for extra in (REPO_ROOT / "infra" / "runpod", REPO_ROOT / "infra" / "runpod" / "scripts"):
    if str(extra) not in sys.path:
        sys.path.insert(0, str(extra))

import deploy  # noqa: E402
import release_target as release_target_cli  # noqa: E402
from aivo_runpod.client import FakeRunPodClient  # noqa: E402
from aivo_runpod.config import PLACEHOLDER_DIGEST, is_known_secret_name  # noqa: E402
from aivo_runpod.lifecycle import DeploymentLifecycle  # noqa: E402
from aivo_runpod.release_target import (  # noqa: E402
    INFERENCE_STARTUP_ARGV,
    RELEASE_TARGET_KIND,
    ReleaseTargetError,
    ReleaseTargetUnresolved,
    compile_release_target,
    diff_observed,
    drift_summary,
    is_unpinned_only,
    render_gateway_env,
    render_k8s_binding_configmap,
    render_runpod_create_request,
    render_runpod_create_spec,
    scan_document_issues,
    secrets_presence,
    write_release_target,
)
from aivo_runpod.sync import desired_state, load_config_file  # noqa: E402

TUTOR_TEMPLATE = REPO_ROOT / "infra/runpod/deployments/dual-model/aivo-ali-inference-tutor-a.json"
TRAINING_TEMPLATE = REPO_ROOT / "infra/runpod/deployments/aivo-ali-training-a100.json"
SUPPLY_CHAIN = REPO_ROOT / "infra/k8s/model-serving/supply-chain-record.json"
TUTOR_SNAPSHOT = REPO_ROOT / "ml/approvals/qwen3.5-35b-a3b-fp8/00-snapshot.json"
SOURCE_SHA = "f75e9d46509053759c923844fa263f3199df388c"
VOLUME_ID = "vol-kans-tutor-a"
OBSERVED_AT = "2026-09-22T10:00:00Z"
KEY_ENV = {"AIVO_TRAINING_RECEIPT_KEY_V1": "test-key-c01-release-target"}


def _json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def _write(path: Path, doc) -> Path:
    path.write_text(json.dumps(doc, indent=2) + "\n", encoding="utf-8")
    return path


def planted(tmp_path: Path, name: str = "planted.json", **changes) -> Path:
    """A copy of the tutor-a template with top-level / env changes applied."""
    doc = _json(TUTOR_TEMPLATE)
    env_changes = changes.pop("env", None)
    doc.update(changes)
    if env_changes:
        doc["env"] = {**doc["env"], **env_changes}
    return _write(tmp_path / name, doc)


def pinned(tmp_path: Path, name: str = "pinned.json", **changes) -> Path:
    doc = _json(TUTOR_TEMPLATE)
    doc["storageBindings"][0]["resourceId"] = VOLUME_ID
    env_changes = changes.pop("env", None)
    doc.update(changes)
    if env_changes:
        doc["env"] = {**doc["env"], **env_changes}
    return _write(tmp_path / name, doc)


def volume_observations(**overrides):
    row = {
        "id": VOLUME_ID,
        "name": "aivo-models-tutor-a",
        "sizeGb": 300,
        "dataCenterId": "US-KS-2",
        "observedAt": OBSERVED_AT,
        "source": "rest-v2",
    }
    row.update(overrides)
    return {"kind": "aivo.runpod-volume-observations/1", "volumes": [row]}


def gpu_observation(**overrides):
    row = {
        "available": True,
        "availabilityLevel": "LOW",
        "priceUsdPerHour": 1.64,
        "observedAt": OBSERVED_AT,
        "source": "rest-v2",
        "gpuTypeId": "NVIDIA A100 80GB PCIe",
        "dataCenterId": "US-KS-2",
        "cloudType": "SECURE",
    }
    row.update(overrides)
    return row


def readback(**overrides):
    snapshot = _json(TUTOR_SNAPSHOT)
    row = {
        "deployment_id": "dep_tutor_offline_snap-96d162d6e5fee7b0",
        "model_id": "aivo-tutor",
        "model_version": snapshot["immutableRevision"],
        "artifact_digest": snapshot["weightsDigest"],
        "stage": "offline",
        "scorecard": {"scorecardId": "sc-aivo-tutor-edu-eval-serving-0001"},
        "gateway_route": "model-serving-svc:/v1/aivo-tutor/invoke",
        "activated_at": "2026-09-19T20:21:54Z",
        "rollback_deployment_id": None,
        "active": True,
        "receipt_status": "verified",
        "receipt_digest": None,
    }
    row.update(overrides)
    return {"deployments": [row]}


def passed_evidence():
    record = copy.deepcopy(_json(SUPPLY_CHAIN))
    record["image"]["securityReview"]["status"] = "PASS"
    return record


def compile_target(template: Path, **kwargs):
    defaults = {
        "image_evidence": _json(SUPPLY_CHAIN),
        "snapshot_document": _json(TUTOR_SNAPSHOT),
        "environment": "production",
        "source_sha": SOURCE_SHA,
    }
    defaults.update(kwargs)
    return compile_release_target(template, **defaults)


def test_text_release_compiler_cannot_launch_a_video_template(tmp_path):
    template = planted(tmp_path, runtimeKind="video")
    with pytest.raises(ReleaseTargetError, match="video-runtime-text-compiler-refused"):
        compile_target(template)


@pytest.fixture
def signed_snapshot(monkeypatch):
    """A synthetic ladder over the REAL tutor snapshot bytes, signed under
    a test keyring: metadata_unverified → approved_for_adaptation by four
    distinct reviewers. Never committed; never a real approval."""
    for name, value in KEY_ENV.items():
        monkeypatch.setenv(name, value)
    sys.path.insert(0, str(REPO_ROOT / "ml" / "src"))
    from aivo_ml.acquisition.approvals import (
        APPROVAL_STATES,
        REQUIRED_REVIEW_KIND,
        ApprovalRecord,
        apply_approval,
    )
    from aivo_ml.acquisition.receipts import sign_document
    from aivo_ml.receipts import keyring_from_env

    keyring = keyring_from_env()
    base = {k: v for k, v in _json(TUTOR_SNAPSHOT).items() if k not in ("signature", "approvals")}
    base["approvalState"] = APPROVAL_STATES[0]
    doc = dict(base)
    doc["signature"] = sign_document(base, "ml/src/aivo_ml/acquisition/service.py", keyring)
    doc["approvals"] = []
    reviewers = [
        "alice@example.test",
        "bob@example.test",
        "carol@example.test",
        "dave@example.test",
    ]
    for state, reviewer in zip(APPROVAL_STATES[1:], reviewers, strict=True):
        record = ApprovalRecord(
            snapshot_id=doc["snapshotId"],
            weights_digest=doc["weightsDigest"],
            from_state=doc["approvalState"],
            to_state=state,
            review_kind=REQUIRED_REVIEW_KIND[state],
            reviewer=reviewer,
            decided_at="2026-09-20T00:00:00Z",
            rationale="synthetic decision for the compiler test",
        )
        record.sign(keyring)
        doc = apply_approval(doc, record, keyring)
    return doc


# ── parity: two entrypoints, one reviewed plan ────────────────────────


def test_compiler_and_lifecycle_render_the_same_reviewed_plan(tmp_path):
    target = compile_target(TUTOR_TEMPLATE)
    config = load_config_file(TUTOR_TEMPLATE)
    lifecycle = DeploymentLifecycle(FakeRunPodClient(), tmp_path / "receipts")
    assert render_runpod_create_spec(target, allow_unresolved=True) == lifecycle.render_spec(config)
    assert (
        target["template"]["renderedSpecDigest"]
        == desired_state(config, lifecycle)["renderedSpecDigest"]
    )
    assert target["template"]["configDigest"] == config.digest()
    assert not (tmp_path / "receipts").exists()  # rendering never writes a receipt


def test_committed_template_compiles_honestly_without_real_inputs():
    target = compile_target(TUTOR_TEMPLATE)
    assert target["kind"] == RELEASE_TARGET_KIND and target["environment"] == "production"
    assert target["resolved"] is False
    assert is_unpinned_only(target["validation"]["issues"]), target["validation"]["issues"]
    fields = {u["field"] for u in target["unresolved"]}
    assert {
        "stage.deploymentId",
        "storage.weights-cache.resourceId",
        "gpu.observation",
        "approval.signatureVerification",
    } <= fields
    # the recorded inference image is security-clear (0 Critical / 0 High on
    # the vLLM 0.32.0 rebuild): its review is no longer an open input
    assert "image.securityReview" not in fields
    assert all(u["producer"] and u["requiredAction"] for u in target["unresolved"])
    assert (
        target["approval"]["status"] == "BLOCKED_REAL_ENV"
        and target["approval"]["provisionalState"] == "approved_for_adaptation"
    )
    assert (
        target["image"]["reference"].endswith("@" + target["image"]["digest"])
        and target["image"]["sourceCommit"] == "267fe0e035898f9d1111c9b0e2bd61c2ea25c68c"
    )
    assert (
        target["model"]["modelId"] == "aivo-tutor"
        and target["model"]["revision"] == "9d1823d2dee688a6b25e77009dc727688c44936e"
    )
    assert target["digests"]["weights"].startswith("sha256:ee5ed13e")
    assert target["digests"]["manifest"].startswith("sha256:4a6a94f6") and target["digests"][
        "tokenizer"
    ].startswith("sha256:2dcea634")
    assert target["startup"]["argv"] == list(INFERENCE_STARTUP_ARGV)
    argv = target["startup"]["runtimeArgv"]
    assert (
        argv[:2] == ["vllm", "serve"]
        and "--served-model-name" in argv
        and argv[argv.index("--served-model-name") + 1] == "aivo-tutor"
    )
    assert (
        argv[argv.index("--quantization") + 1] == "fp8"
        and argv[argv.index("--reasoning-parser") + 1] == "qwen3"
    )
    assert "--trust-remote-code" not in argv
    env = target["startup"]["env"]
    assert env["AIVO_RUNTIME_PROXY_TOKEN"] == "{{ RUNPOD_SECRET_AIVO_RUNTIME_PROXY_TOKEN }}"
    assert (
        env["AIVO_RUNTIME_IMAGE_DIGEST"] == target["image"]["digest"]
        and env["HF_HUB_OFFLINE"] == "1"
    )
    assert target["gpu"] == {
        **target["gpu"],
        "profile": "a100-pcie-80gb",
        "runpodId": "NVIDIA A100 80GB PCIe",
        "cloudType": "SECURE",
        "dataCenterIds": ["US-KS-2"],
    }
    assert target["budget"]["costCeilingUsdPerHour"] == 2.5 and target["sourceSha"] == SOURCE_SHA
    assert target["endpoints"]["gatewayEnv"]["AIVO_MODEL_RUNTIME_AIVO_TUTOR_URL"].endswith(
        ".aivo-prod.svc.cluster.local:8000"
    )
    assert "rpa_" not in json.dumps(target)


# ── drift by complete identity ────────────────────────────────────────


def test_existing_name_with_wrong_image_shows_immutable_drift(tmp_path):
    target = compile_target(pinned(tmp_path))
    spec = render_runpod_create_spec(target, allow_unresolved=True)
    fake = FakeRunPodClient()
    wrong = {**spec, "imageName": "ghcr.io/artpromedia/aivo-ali-inference@sha256:" + "e" * 64}
    pod = fake.create_pod(wrong, target["runpod"]["idempotencyKey"])
    rows = diff_observed(target, pod)
    image_rows = [r for r in rows if r["field"] == "imageName"]
    assert (
        image_rows and image_rows[0]["verdict"] == "mismatch" and image_rows[0]["immutable"] is True
    )
    assert "imageName" in drift_summary(rows)["immutable"]
    # same name, right image, foreign idempotency key → identity drift too
    other = fake.create_pod(spec, "somebody-elses-key")
    keyed = [r for r in diff_observed(target, other) if r["field"] == "idempotencyKey"]
    assert keyed and keyed[0]["verdict"] == "mismatch" and keyed[0]["immutable"]
    # the exact identity tuple → nothing to reconcile
    same = fake.create_pod(spec, target["runpod"]["idempotencyKey"] + "-x")
    same["idempotencyKey"] = target["runpod"]["idempotencyKey"]
    same["env"]["AIVO_IDEMPOTENCY_KEY"] = target["runpod"]["idempotencyKey"]
    assert [r for r in diff_observed(target, same) if r["verdict"] == "mismatch"] == []
    # a foreign volume on a same-name Pod is immutable drift
    foreign = dict(same, networkVolumeId="vol-someone-else")
    assert any(
        r["field"] == "networkVolumeId" and r["immutable"] for r in diff_observed(target, foreign)
    )


# ── refusals ──────────────────────────────────────────────────────────


@pytest.mark.parametrize(
    ("changes", "expected"),
    [
        ({"imageDigest": PLACEHOLDER_DIGEST}, "placeholder-digest:$.image.digest"),
        ({"imageDigest": "ghcr.io/artpromedia/aivo-ali-inference:latest"}, "mutable-image-tag:"),
        (
            {"env": {"AIVO_MODEL_PROGRAM_URL": "http://localhost:3000/api/model-serving"}},
            "fixture-host:",
        ),
        ({"env": {"AIVO_OBJECT_STORE_ENDPOINT_HOST": "fake-s3.example.com"}}, "fixture-host:"),
        ({"env": {"AIVO_UPSTREAM_HOST": "runtime.aivo.test"}}, "fixture-host:"),
        (
            {
                "snapshotObjectKey": "snapshots/<set-me:candidate>/<set-me:rev>/model.safetensors.index.json"
            },
            "placeholder-marker:",
        ),
        (
            {
                "env": {
                    "AIVO_GATEWAY_URL": "http://model-serving-svc.aivo-staging.svc.cluster.local:3000"
                }
            },
            "wrong-environment-url:",
        ),
        ({"deploymentId": "dep-invented-by-hand"}, "deployment-id-inline-refused"),
        ({"env": {"AIVO_DEPLOYMENT_ID": "dep-invented-by-env"}}, "deployment-id-inline-refused"),
    ],
)
def test_generated_targets_refuse_placeholders_tags_fixture_hosts_and_wrong_env(
    tmp_path, changes, expected
):
    target = compile_target(planted(tmp_path, **changes))
    issues = target["validation"]["issues"]
    assert any(i.startswith(expected) for i in issues), issues
    assert target["validation"]["passed"] is False and target["resolved"] is False
    assert not is_unpinned_only(issues)


def test_wrong_environment_is_symmetric(tmp_path):
    prod_url = {"AIVO_GATEWAY_URL": "http://model-serving-svc.aivo-prod.svc.cluster.local:3000"}
    staging = compile_target(planted(tmp_path, env=prod_url), environment="staging")
    assert any(i.startswith("wrong-environment-url:") for i in staging["validation"]["issues"])
    production = compile_target(
        planted(tmp_path, name="p2.json", env=prod_url), environment="production"
    )
    assert not any(
        i.startswith("wrong-environment-url:") for i in production["validation"]["issues"]
    )
    assert production["endpoints"]["modelProgramUrl"].split(".")[1] == "aivo-prod"
    assert staging["endpoints"]["modelProgramUrl"].split(".")[1] == "aivo-staging"
    with pytest.raises(ReleaseTargetError, match="environment-unknown"):
        compile_target(TUTOR_TEMPLATE, environment="dev")


def test_training_digest_is_never_copied_onto_the_inference_repository(tmp_path):
    training_digest = _json(SUPPLY_CHAIN)["trainingImage"]["imageDigest"]
    target = compile_target(planted(tmp_path, imageDigest=training_digest))
    issues = target["validation"]["issues"]
    assert any(i.startswith("image-digest-cross-workload-copy") for i in issues)
    assert any(i.startswith("image-digest-evidence-mismatch") for i in issues)
    # the workflow's own evidence document is cross-checked the same way
    evidence = {
        "kind": "aivo.image-evidence/1",
        "image": "ghcr.io/artpromedia/aivo-ali-training",
        "imageDigest": _json(TUTOR_TEMPLATE)["imageDigest"],
        "sourceCommit": SOURCE_SHA,
        "baseImageDigest": "sha256:" + "b" * 64,
        "sbomDigest": "sha256:" + "1" * 64,
        "scanDigest": "sha256:" + "2" * 64,
        "scan": {
            "tool": "grype",
            "version": "0.118.0",
            "dbBuilt": OBSERVED_AT,
            "counts": {"critical": 1, "high": 0},
        },
        "provenanceDigest": "sha256:" + "3" * 64,
        "signature": {"tool": "cosign", "identity": "keyless"},
        "builtAt": OBSERVED_AT,
    }
    target = compile_target(TUTOR_TEMPLATE, image_evidence=evidence)
    issues = target["validation"]["issues"]
    assert any(i.startswith("image-evidence-repository-mismatch") for i in issues)
    assert "image-scan-critical-findings:1" in issues
    assert target["image"]["evidence"]["kind"] == "aivo.image-evidence/1"
    clean = compile_target(
        TUTOR_TEMPLATE,
        image_evidence={
            **evidence,
            "image": "ghcr.io/artpromedia/aivo-ali-inference",
            "scan": {**evidence["scan"], "counts": {"critical": 0, "high": 0}},
        },
    )
    assert not any(i.startswith("image-") for i in clean["validation"]["issues"])
    assert not any(u["field"].startswith("image.") for u in clean["unresolved"])
    missing = compile_target(TUTOR_TEMPLATE, image_evidence=None)
    assert any(u["field"] == "image.evidence" for u in missing["unresolved"])


def test_canonical_image_evidence_shape_resolves_every_digest():
    # The signed lanes emit aivo.image-evidence/1 with the digests NESTED
    # (sbom.digest / scan.digest / provenance.digest / baseImage.digest — the
    # shape check-image-evidence-policy.mjs validates). Reading only the flat
    # spelling left a genuinely attested image reporting three unresolved
    # digests, i.e. unproven.
    evidence = {
        "kind": "aivo.image-evidence/1",
        "lane": "inference",
        "image": "ghcr.io/artpromedia/aivo-ali-inference",
        "imageDigest": _json(TUTOR_TEMPLATE)["imageDigest"],
        "sourceCommit": SOURCE_SHA,
        "baseImage": {"ref": "vllm/vllm-openai", "tag": "v0.31.0", "digest": "sha256:" + "b" * 64},
        "sbom": {"digest": "sha256:" + "1" * 64, "format": "cyclonedx-json", "tool": "syft"},
        "scan": {
            "tool": "grype",
            "version": "0.118.0",
            "digest": "sha256:" + "2" * 64,
            "dbBuilt": OBSERVED_AT,
            "counts": {"critical": 0, "high": 0, "medium": 1, "low": 0, "negligible": 0},
        },
        "provenance": {"type": "slsaprovenance (cosign attest)", "digest": "sha256:" + "3" * 64},
        "signature": {
            "tool": "cosign",
            "mode": "keyless",
            "identity": "https://github.com/artpromedia/",
            "verifiedInRun": True,
        },
        "builtAt": OBSERVED_AT,
    }
    target = compile_target(TUTOR_TEMPLATE, image_evidence=evidence)
    recorded = target["image"]["evidence"]
    assert recorded["baseImageDigest"] == "sha256:" + "b" * 64
    assert recorded["sbomDigest"] == "sha256:" + "1" * 64
    assert recorded["scanDigest"] == "sha256:" + "2" * 64
    assert recorded["provenanceDigest"] == "sha256:" + "3" * 64
    assert not any(i.startswith("image-") for i in target["validation"]["issues"])
    assert not any(u["field"].startswith("image.") for u in target["unresolved"])


def test_snapshot_cross_checks(tmp_path):
    snapshot = _json(TUTOR_SNAPSHOT)
    target = compile_target(planted(tmp_path, modelSnapshotDigest="sha256:" + "c" * 64))
    assert any(
        i.startswith("model-snapshot-digest-mismatch") for i in target["validation"]["issues"]
    )
    target = compile_target(
        planted(
            tmp_path,
            name="p2.json",
            snapshotObjectKey="snapshots/qwen3.8-27b/1d4bf0f2ff6012fd82039f2fa52739d0dd7c60c0/model.safetensors.index.json",
        )
    )
    assert any(i.startswith("snapshot-object-key-mismatch") for i in target["validation"]["issues"])
    target = compile_target(
        TUTOR_TEMPLATE, snapshot_document={**snapshot, "approvalState": "license_reviewed"}
    )
    assert any(
        i.startswith("snapshot-ladder:declared-state") for i in target["validation"]["issues"]
    )
    assert target["approval"]["status"] == "FAIL"
    target = compile_target(TUTOR_TEMPLATE, snapshot_document=None)
    assert any(u["field"] == "model.snapshot" for u in target["unresolved"])


# ── secrets: names only ───────────────────────────────────────────────


def test_secret_references_stay_valid_and_presence_is_reported_by_name_only(tmp_path):
    target = compile_target(TUTOR_TEMPLATE)
    assert target["secrets"] and all(
        is_known_secret_name(s["secretName"]) for s in target["secrets"]
    )
    assert all(
        s["reference"] == "{{ RUNPOD_SECRET_" + s["secretName"] + " }}" for s in target["secrets"]
    )
    assert {s["secretName"] for s in target["secrets"]} == {
        "AIVO_RUNTIME_PROXY_TOKEN",
        "AIVO_SERVING_RECEIPT_KEY_V1",
    }
    value = "rpa_SHOULDNEVERAPPEAR0123456789"
    report = secrets_presence(target, {"AIVO_RUNTIME_PROXY_TOKEN": value})
    assert report == {
        "present": ["AIVO_RUNTIME_PROXY_TOKEN"],
        "missing": ["AIVO_SERVING_RECEIPT_KEY_V1"],
    }
    assert value not in json.dumps(report)
    unknown = planted(tmp_path, secretRefs=[{"envVar": "X", "secretName": "NOT_A_KNOWN_SECRET"}])
    target = compile_target(unknown)
    assert any("unknown-secret-name" in i for i in target["validation"]["issues"])
    inline = planted(tmp_path, name="p2.json", env={"AIVO_RUNTIME_PROXY_TOKEN": value})
    target = compile_target(inline)
    issues = target["validation"]["issues"]
    assert any(
        i.startswith("template:secret-value-in-env") or i.startswith("secret-value-in-target")
        for i in issues
    )
    assert value not in json.dumps(target["startup"])


# ── deployment ids: registry readback only ────────────────────────────


def test_deployment_id_comes_only_from_the_registry_readback(tmp_path):
    without = compile_target(TUTOR_TEMPLATE)
    pending = {u["field"]: u for u in without["unresolved"]}
    assert without["stage"]["deploymentId"] is None
    assert (
        "deployments?modelId=aivo-tutor&active=true"
        in pending["stage.deploymentId"]["requiredAction"]
    )
    assert "registry readback" in pending["stage.deploymentId"]["producer"]
    with_readback = compile_target(TUTOR_TEMPLATE, registry_readback=readback())
    assert with_readback["stage"]["deploymentId"] == "dep_tutor_offline_snap-96d162d6e5fee7b0"
    assert (
        with_readback["stage"]["allowed"] == "offline"
        and with_readback["stage"]["source"] == "registry-readback"
    )
    assert (
        with_readback["rollback"]["rollbackDeploymentId"] is None
        and "not required" in with_readback["rollback"]["note"]
    )
    assert not any(
        u["field"].startswith(("stage.", "rollback.")) for u in with_readback["unresolved"]
    )
    assert "--deployment-id" in json.dumps(with_readback["startup"]) or with_readback["startup"][
        "runtimeEnv"
    ].get("AIVO_DEPLOYMENT_ID") in (None, "dep_tutor_offline_snap-96d162d6e5fee7b0")
    placeholder = compile_target(
        TUTOR_TEMPLATE,
        registry_readback=readback(deployment_id="dep-aivo-tutor-PLACEHOLDER-shadow"),
    )
    assert "registry-deployment-id-placeholder" in placeholder["validation"]["issues"]
    wrong_bytes = compile_target(
        TUTOR_TEMPLATE, registry_readback=readback(artifact_digest="sha256:" + "9" * 64)
    )
    assert any(
        i.startswith("registry-binding-digest-mismatch")
        for i in wrong_bytes["validation"]["issues"]
    )
    unverified = compile_target(
        TUTOR_TEMPLATE, registry_readback=readback(receipt_status="pending")
    )
    assert "registry-receipt-not-verified:pending" in unverified["validation"]["issues"]
    canary = compile_target(TUTOR_TEMPLATE, registry_readback=readback(stage="canary"))
    assert any(u["field"] == "rollback.rollbackDeploymentId" for u in canary["unresolved"])
    rolled = compile_target(
        TUTOR_TEMPLATE,
        registry_readback=readback(stage="canary", rollback_deployment_id="dep_previous"),
    )
    assert rolled["rollback"] == {
        "rollbackDeploymentId": "dep_previous",
        "source": "registry-readback",
        "note": None,
    }
    other_model = compile_target(
        TUTOR_TEMPLATE, registry_readback=readback(model_id="aivo-reasoner")
    )
    assert any(
        u["field"] == "stage.deploymentId" and "no active binding" in u["requiredAction"]
        for u in other_model["unresolved"]
    )
    sql = compile_target(
        TUTOR_TEMPLATE,
        registry_readback={
            "deployments": [
                {
                    "model_id": "aivo-tutor",
                    "deployment_id": "x'; INSERT INTO model_deployment_bindings VALUES (1); --",
                }
            ]
        },
    )
    assert any(i.startswith("registry-readback-carries-sql") for i in sql["validation"]["issues"])
    malformed = compile_target(
        TUTOR_TEMPLATE, registry_readback="INSERT INTO model_deployment_bindings"
    )
    assert any(
        i.startswith("registry-readback-malformed") for i in malformed["validation"]["issues"]
    )
    for doc in (without, with_readback, canary, sql):
        text = json.dumps(doc).upper()
        assert (
            "INSERT INTO" not in text.replace("X'; INSERT INTO", "")
            and "UPDATE MODEL_DEPLOYMENT" not in text
        )


# ── storage / gpu observations ────────────────────────────────────────


def test_storage_bindings_null_ids_are_unresolved_and_observations_are_cross_checked(tmp_path):
    unpinned = compile_target(TUTOR_TEMPLATE)
    assert "storage-binding-resource-not-pinned:weights-cache" in unpinned["validation"]["issues"]
    assert any(u["field"] == "storage.weights-cache.resourceId" for u in unpinned["unresolved"])
    template = pinned(tmp_path)
    no_obs = compile_target(template)
    assert any(u["field"] == "storage.weights-cache.observation" for u in no_obs["unresolved"])
    assert not any(
        i.startswith("storage-binding-resource-not-pinned") for i in no_obs["validation"]["issues"]
    )
    wrong_dc = compile_target(
        template, storage_observations=volume_observations(dataCenterId="US-TX-3")
    )
    assert (
        "storage-observation-datacenter-mismatch:weights-cache" in wrong_dc["validation"]["issues"]
    )
    small = compile_target(template, storage_observations=volume_observations(sizeGb=100))
    assert (
        "storage-observation-capacity-short:weights-cache:100<300" in small["validation"]["issues"]
    )
    fake = compile_target(template, storage_observations=volume_observations(source="fake:SECURE"))
    assert "storage-observation-not-real:weights-cache:fake:SECURE" in fake["validation"]["issues"]
    good = compile_target(template, storage_observations=volume_observations())
    assert not any(i.startswith("storage") for i in good["validation"]["issues"])
    assert good["storage"]["bindings"][0]["observed"]["id"] == VOLUME_ID
    assert good["runpod"]["createSpec"]["networkVolumeId"] == VOLUME_ID


def test_gpu_observation_checks(tmp_path):
    template = pinned(tmp_path)
    none = compile_target(template)
    action = next(u for u in none["unresolved"] if u["field"] == "gpu.observation")[
        "requiredAction"
    ]
    assert "observe --gpu-profile a100-pcie-80gb --data-center US-KS-2" in action
    fake = compile_target(template, gpu_observation=gpu_observation(source="fake:SECURE"))
    assert "gpu-observation-not-real:fake:SECURE" in fake["validation"]["issues"]
    unavailable = compile_target(
        template, gpu_observation=gpu_observation(available=False, availabilityLevel="NONE")
    )
    assert "gpu-unavailable:US-KS-2" in unavailable["validation"]["issues"]
    pricey = compile_target(template, gpu_observation=gpu_observation(priceUsdPerHour=2.75))
    assert "gpu-price-above-ceiling:2.75>2.5" in pricey["validation"]["issues"]
    community = compile_target(template, gpu_observation=gpu_observation(cloudType="COMMUNITY"))
    assert "gpu-observation-not-secure-cloud" in community["validation"]["issues"]
    good = compile_target(template, gpu_observation=gpu_observation())
    assert not any(i.startswith("gpu") for i in good["validation"]["issues"])
    assert good["budget"]["observedPriceUsdPerHour"] == 1.64


# ── signature verification ────────────────────────────────────────────


def test_signature_verification_blocks_without_a_keyring(monkeypatch):
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1", raising=False)
    target = compile_target(TUTOR_TEMPLATE)
    assert (
        target["approval"]["status"] == "BLOCKED_REAL_ENV"
        and target["approval"]["signatureVerifiable"] is False
    )
    pending = next(
        u for u in target["unresolved"] if u["field"] == "approval.signatureVerification"
    )
    assert (
        "AIVO_TRAINING_RECEIPT_KEY_V2" in pending["requiredAction"]
        and "never" in pending["requiredAction"]
    )


def test_signature_verification_passes_with_a_synthetic_ladder_and_fails_on_tampering(
    signed_snapshot, monkeypatch
):
    target = compile_target(TUTOR_TEMPLATE, snapshot_document=signed_snapshot)
    assert (
        target["approval"]["status"] == "PASS"
        and target["approval"]["verifiedState"] == "approved_for_adaptation"
    )
    assert not any(u["field"].startswith("approval.") for u in target["unresolved"])
    tampered = copy.deepcopy(signed_snapshot)
    tampered["approvals"][-1]["rationale"] = "edited after signing"
    target = compile_target(TUTOR_TEMPLATE, snapshot_document=tampered)
    assert target["approval"]["status"] == "FAIL" and any(
        i.startswith("snapshot-ladder:") for i in target["validation"]["issues"]
    )
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "a-different-key")
    target = compile_target(TUTOR_TEMPLATE, snapshot_document=signed_snapshot)
    assert target["approval"]["status"] == "FAIL" and any(
        "signature" in i for i in target["validation"]["issues"]
    )


# ── a fully resolved target renders every artifact ────────────────────


def test_fully_resolved_target_renders_every_artifact(tmp_path, signed_snapshot):
    template = pinned(tmp_path)
    target = compile_target(
        template,
        image_evidence=passed_evidence(),
        snapshot_document=signed_snapshot,
        registry_readback=readback(),
        storage_observations=volume_observations(),
        gpu_observation=gpu_observation(),
    )
    assert (
        target["validation"]["issues"] == []
        and target["unresolved"] == []
        and target["resolved"] is True
    )
    request = render_runpod_create_request(target)
    assert request["mounts"] == {"network": [{"volumeId": VOLUME_ID, "path": "/models"}]}
    assert request["env"]["AIVO_IDEMPOTENCY_KEY"] == target["runpod"]["idempotencyKey"]
    assert "volumeInGb" not in json.dumps(request)
    binding = render_k8s_binding_configmap(target, "a")
    assert (
        "name: aivo-ali-binding-tutor-a" in binding and "namespace: aivo-model-serving\n" in binding
    )
    assert 'deploymentId: "dep_tutor_offline_snap-96d162d6e5fee7b0"' in binding
    assert f'manifestDigest: "{target["digests"]["manifest"]}"' in binding
    assert (
        'snapshotPath: "snapshots/qwen3.5-35b-a3b-fp8/9d1823d2dee688a6b25e77009dc727688c44936e"'
        in binding
    )
    assert "PLACEHOLDER" not in binding and PLACEHOLDER_DIGEST not in binding
    env = render_gateway_env(target)
    assert (
        env["AIVO_MODEL_RUNTIME_AIVO_TUTOR_URL"]
        == "http://aivo-runtime-balancer-tutor.aivo-prod.svc.cluster.local:8000"
    )
    assert (
        env["AIVO_MODEL_RUNTIME_AIVO_TUTOR_REVISION"] == "9d1823d2dee688a6b25e77009dc727688c44936e"
    )
    assert env["AIVO_MODEL_RUNTIME_AIVO_TUTOR_TOKEN_SECRET_NAME"] == "AIVO_RUNTIME_PROXY_TOKEN"
    assert "rpa_" not in json.dumps(env)
    written = write_release_target(target, tmp_path / "release-targets")
    names = sorted(Path(w).name for w in written)
    assert names == [
        "gateway.env",
        "k8s-binding-a.yaml",
        "k8s-binding-b.yaml",
        "release-target.json",
        "runpod-create-request.json",
        "runpod-create-spec.json",
    ]
    assert all(
        Path(w).parent == tmp_path / "release-targets" / "production" / "aivo-ali-inference-tutor-a"
        for w in written
    )
    staging = compile_target(
        template,
        image_evidence=passed_evidence(),
        snapshot_document=signed_snapshot,
        registry_readback=readback(),
        storage_observations=volume_observations(),
        gpu_observation=gpu_observation(),
        environment="staging",
    )
    assert "namespace: aivo-model-serving-staging" in render_k8s_binding_configmap(staging, "b")
    assert ".aivo-staging." in render_gateway_env(staging)["AIVO_MODEL_RUNTIME_AIVO_TUTOR_URL"]


def test_renderers_refuse_unresolved_targets_and_markers(tmp_path):
    target = compile_target(TUTOR_TEMPLATE)
    with pytest.raises(ReleaseTargetUnresolved):
        render_runpod_create_spec(target)
    with pytest.raises(ReleaseTargetUnresolved, match=r"stage\.deploymentId"):
        render_k8s_binding_configmap(target, "a", allow_unresolved=True)
    with pytest.raises(ReleaseTargetUnresolved):
        render_gateway_env(target)
    with pytest.raises(ReleaseTargetError, match="not-a-release-target"):
        render_gateway_env({"kind": "something-else"})
    with pytest.raises(ReleaseTargetError, match="inside-deployments"):
        write_release_target(target, REPO_ROOT / "infra" / "runpod" / "deployments" / "generated")
    written = write_release_target(target, tmp_path / "rt")
    assert sorted(Path(w).name for w in written) == [
        "release-target.json",
        "runpod-create-spec.json",
    ]
    gitignore = (REPO_ROOT / "infra/runpod/release-targets/.gitignore").read_text()
    assert "*" in gitignore.splitlines() and "!README.md" in gitignore


def test_training_template_compiles_with_its_own_prerequisites():
    target = compile_target(TRAINING_TEMPLATE)
    assert target["workload"] == "training" and target["startup"]["argv"][:3] == [
        "python3",
        "-m",
        "aivo_ml.campaign",
    ]
    assert target["startup"]["runtimeArgv"] is None and target["stage"]["allowed"] is None
    assert target["image"]["repository"] == "ghcr.io/artpromedia/aivo-ali-training"
    assert not any(u["field"].startswith("image.securityReview") for u in target["unresolved"])
    fields = {u["field"] for u in target["unresolved"]}
    assert {
        "campaign.releaseAuthority",
        "storage.checkpoint-staging.resourceId",
        "gpu.observation",
    } <= fields
    purposes = {b["purpose"] for b in target["storage"]["bindings"]}
    assert {"checkpoint-staging", "authoritative-artifacts"} <= purposes
    assert target["budget"]["spendControls"]["maxTotalSpendUsd"] == 60


def test_scan_document_issues_units():
    doc = {
        "image": {
            "reference": "ghcr.io/artpromedia/aivo-ali-inference:v1",
            "evidence": {"kind": "supply-chain-record/2:image"},
        },
        "startup": {
            "env": {
                "AIVO_MAX_OUTPUT_TOKENS": "2048",
                "PORTS": "8000/http",
                "AIVO_RUNTIME_PROXY_TOKEN": "{{ RUNPOD_SECRET_AIVO_RUNTIME_PROXY_TOKEN }}",
                "AIVO_CACHE_SALT_SECRET": "inline-value",
            }
        },
        "endpoints": {
            "modelProgramUrl": "http://model-serving-svc.aivo-prod.svc.cluster.local:3000"
        },
    }
    issues = scan_document_issues(doc, "production")
    assert "mutable-image-tag:$.image.reference" in issues
    assert not any("evidence.kind" in i for i in issues) and not any("PORTS" in i for i in issues)
    assert "secret-value-inlined:AIVO_CACHE_SALT_SECRET" in issues
    assert not any(i.startswith("wrong-environment") for i in issues)
    assert any(i.startswith("wrong-environment-url") for i in scan_document_issues(doc, "staging"))


# ── CLI lanes ─────────────────────────────────────────────────────────


def test_cli_check_lanes_mirror_the_f02_split(capsys):
    assert release_target_cli.main(["check", "--all", "--allow-unpinned"]) == 0
    report = json.loads(capsys.readouterr().out)
    assert report["kind"] == "aivo.release-target-check/1" and report["outcome"] == "ok"
    statuses = {row["path"]: row["status"] for row in report["rows"]}
    assert all(s in ("unpinned", "unresolved") for s in statuses.values()), statuses
    assert not any("benchmarks" in p for p in statuses)
    assert release_target_cli.main(["check", "--all"]) == 1
    assert json.loads(capsys.readouterr().out)["outcome"] == "refused"
    assert release_target_cli.main(["check", "--all", "--deployable"]) == 1
    capsys.readouterr()
    assert (
        release_target_cli.main(
            ["check", "--template", str(TUTOR_TEMPLATE), "--allow-unpinned", "--secrets-present"]
        )
        == 0
    )
    row = json.loads(capsys.readouterr().out)["rows"][0]
    assert row["secretsPresent"]["missing"] == [
        "AIVO_RUNTIME_PROXY_TOKEN",
        "AIVO_SERVING_RECEIPT_KEY_V1",
    ]


def test_cli_compile_render_observe_and_deploy_delegation(tmp_path, capsys, monkeypatch):
    out_dir = tmp_path / "out"
    assert (
        release_target_cli.main(
            [
                "compile",
                "--template",
                str(TUTOR_TEMPLATE),
                "--environment",
                "production",
                "--source-sha",
                SOURCE_SHA,
                "--out-dir",
                str(out_dir),
            ]
        )
        == 1
    )
    doc = json.loads(capsys.readouterr().out)
    assert doc["kind"] == RELEASE_TARGET_KIND and doc["resolved"] is False
    target_file = out_dir / "production" / "aivo-ali-inference-tutor-a" / "release-target.json"
    assert target_file.exists()
    assert (
        release_target_cli.main(["render", "--target", str(target_file), "--what", "k8s-binding"])
        == 1
    )
    assert "refused" in capsys.readouterr().out
    assert (
        release_target_cli.main(
            ["render", "--target", str(target_file), "--what", "runpod-spec", "--allow-unresolved"]
        )
        == 0
    )
    assert json.loads(capsys.readouterr().out)["name"] == "aivo-ali-inference-tutor-a"
    monkeypatch.delenv("AIVO_RUNPOD_API_KEY", raising=False)
    assert release_target_cli.main(["observe", "--volumes", "--out", str(tmp_path / "v.json")]) == 2
    blocked = json.loads(capsys.readouterr().out)
    assert (
        blocked["outcome"] == "blocked_real_env"
        and "AIVO_RUNPOD_API_KEY" in blocked["operatorCommand"]
    )
    assert not (tmp_path / "v.json").exists()
    # deploy.py delegates without touching receipts or the network
    assert deploy.main(["check-target", "--all", "--allow-unpinned"]) == 0
    assert json.loads(capsys.readouterr().out)["outcome"] == "ok"
    assert (
        deploy.main(
            [
                "compile",
                "--config",
                str(TUTOR_TEMPLATE),
                "--environment",
                "staging",
                "--source-sha",
                SOURCE_SHA,
            ]
        )
        == 1
    )
    assert json.loads(capsys.readouterr().out)["environment"] == "staging"
    assert deploy.main(["inventory", "--check", "--write", str(tmp_path / "inv.json")]) == 0
    capsys.readouterr()
    assert (
        json.loads((tmp_path / "inv.json").read_text())["kind"]
        == "aivo.executable-target-inventory/1"
    )
    assert deploy.main(["check-target", "--all", "--deployable"]) == 1
    capsys.readouterr()
    # the source examples are never edited by any lane
    assert _json(TUTOR_TEMPLATE)["storageBindings"][0]["resourceId"] is None


def test_temp_receipts_are_not_needed_for_the_pure_operations():
    for operation in ("inventory", "compile", "check-target"):
        directory, refusal = deploy.resolve_receipts_dir(operation, None, False, False, {})
        assert (
            refusal is None
            and directory is not None
            and str(directory).startswith(tempfile.gettempdir())
        )
