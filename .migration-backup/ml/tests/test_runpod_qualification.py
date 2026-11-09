"""CC-02 (qualify the RunPod training Pod) + CC-03 (pin image, storage,
secrets, workload identities). Local fakes only — no credentials, no GPU,
no registry, no spend. Every refusal the CC-03 acceptance section names is
proven here; every CC-02 tool is exercised with recorded outputs and a
fake object store; the committed templates and evidence records are
checked against the code that renders them."""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import types
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
for extra in (REPO_ROOT / "infra" / "runpod", REPO_ROOT / "infra" / "runpod" / "scripts"):
    if str(extra) not in sys.path:
        sys.path.insert(0, str(extra))

import deploy  # noqa: E402
import qualify_pod  # noqa: E402
import redact_pod_record as redact_pod_record_cli  # noqa: E402
import resolve_image_digest as resolve_image_digest_cli  # noqa: E402
import storage_persistence_test  # noqa: E402
from aivo_runpod import probe as probe_mod  # noqa: E402
from aivo_runpod.budget import BudgetLedger  # noqa: E402
from aivo_runpod.client import FakeRunPodClient, RunPodUnavailable  # noqa: E402
from aivo_runpod.config import (  # noqa: E402
    APPROVED_IMAGE_REPOSITORIES,
    KNOWN_SECRET_NAMES,
    OBJECT_CLASS_IDS,
    OBJECT_KEY_LAYOUT,
    PLACEHOLDER_DIGEST,
    PRINCIPALS,
    DeploymentConfig,
    PortPolicy,
    SecretRef,
    SpendControls,
    identity_matrix,
    object_key_digest,
    principal_for_secret,
    principal_may,
    validate_deployment_set,
    validate_object_key,
    validate_object_storage_policy,
)
from aivo_runpod.imagedigest import (  # noqa: E402
    dockerfile_posture,
    is_digest_pinned,
    pod_record_cross_check,
    posture_status,
    resolve_image_digest,
)
from aivo_runpod.probe import (  # noqa: E402
    CommandResult,
    ProbeRefused,
    leak_scan,
    run_probe,
    trace_guard,
    write_probe,
)
from aivo_runpod.qualification import (  # noqa: E402
    STEPS,
    build_summary,
    decide,
    evidence_path,
    render_checklist_markdown,
    sign_if_possible,
    step_record,
)
from aivo_runpod.redact import (  # noqa: E402
    canonical_sha256,
    leak_scan as redact_leak_scan,
    redact_pod_record,
)
from aivo_runpod.storage import (  # noqa: E402
    PROBE_FILENAME,
    PROBE_STATE_FILENAME,
    LocalDirArtifactStore,
    S3ArtifactStore,
    StorageRefused,
    probe_object_path,
    restart_verification,
    round_trip,
    tamper_self_test,
    verify_probe_object,
    write_probe_object,
)
from aivo_runpod.storage_bindings import StorageBinding, pod_volume_binding  # noqa: E402
from aivo_runpod.sync import (  # noqa: E402
    ConfigLoadError,
    load_config_dict,
    load_config_file,
    rendered_digest_record,
    sync_deployment,
)
from aivo_runpod.watchdog import start_lease  # noqa: E402
from runpod_funded_testkit import funded  # noqa: E402

DIGEST_A = "sha256:" + "a" * 64
DIGEST_B = "sha256:" + "b" * 64
HEX64 = "c" * 64
REV40 = "d" * 40
SNAPSHOT_KEY = f"snapshots/aivo-educore/{REV40}/model.safetensors"
DEPLOYMENTS_DIR = REPO_ROOT / "infra" / "runpod" / "deployments"
EVIDENCE_CC03 = REPO_ROOT / "docs" / "aivo-model-program" / "evidence" / "cc-03"
DOCKERFILE = REPO_ROOT / "docker" / "Dockerfile.ali-training"
# The committed training Dockerfile pins its base by the REVIEWED digest
# (CC-03: pytorch 2.8.0-cuda12.8-cudnn9-runtime, resolved 2026-09-05). The
# tests below read that digest out of the ARG line rather than hard-coding
# it, so a future re-review only edits the Dockerfile; the all-zero
# PLACEHOLDER variant is DERIVED from the committed text to keep proving the
# HOLD path (an unbuildable image is never "clean", never FAIL).
_BASE_DIGEST_ARG_RE = re.compile(
    r"^ARG\s+TRAINING_BASE_IMAGE=[^\n#]*@sha256:([0-9a-f]{64})\b", re.M
)


def committed_base_digest_hex(text: str) -> str:
    match = _BASE_DIGEST_ARG_RE.search(text)
    assert match, "Dockerfile.ali-training must pin TRAINING_BASE_IMAGE by @sha256:<64 hex>"
    return match.group(1)


def with_placeholder_base(text: str) -> str:
    """The same Dockerfile with the reviewed base digest swapped for the
    all-zero placeholder — the pre-review HOLD state."""
    return text.replace(committed_base_digest_hex(text), "0" * 64)


SCRIPT = REPO_ROOT / "infra" / "runpod" / "scripts" / "run_pod_qualification.sh"
KEY_ENV = {"AIVO_TRAINING_RECEIPT_KEY_V1": "test-key-cc03"}


@pytest.fixture(autouse=True)
def _signing_key(monkeypatch):
    for name, value in KEY_ENV.items():
        monkeypatch.setenv(name, value)
    for name in (
        "AIVO_RUNPOD_API_KEY",
        "AIVO_POD_ID",
        "RUNPOD_POD_ID",
        "SHELLOPTS",
        "BASH_XTRACEFD",
    ):
        monkeypatch.delenv(name, raising=False)


def _training(**overrides) -> DeploymentConfig:
    defaults = {
        "name": "aivo-ali-training-a100",
        "workload": "training",
        "cloud_type": "SECURE_CLOUD",
        "gpu_profile": "a100-pcie-80gb",
        "gpu_count": 1,
        "image_digest": DIGEST_A,
        "model_snapshot_digest": DIGEST_B,
        "snapshot_object_key": SNAPSHOT_KEY,
        "region": "us",
        "data_center_ids": ("US-KS-2",),
        "cost_ceiling_usd_per_hour": 2.5,
        "max_replicas": 1,
        "volume_read_only": False,
        "volume_mount_path": "/workspace",
        "principal": "aivo-model-training-rw",
        "secrets": (
            SecretRef(
                "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY", "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY"
            ),
            SecretRef(
                "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY", "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY"
            ),
            SecretRef("AIVO_TRAINING_RECEIPT_KEY_V1", "AIVO_TRAINING_RECEIPT_KEY_V1"),
        ),
        "spend_controls": SpendControls(24, 30, True, 60),
        "idempotency_key": "train-k-1",
        # C03: checkpoint staging on the EXACT network volume + a SEPARATE
        # authoritative object store (never a RunPod volume).
        "storage_bindings": (
            StorageBinding(
                "checkpoint-staging",
                "runpod-network-volume",
                "vol-ks2-train",
                "US-KS-2",
                200,
                "/workspace",
                "rw",
                "aivo-model-training-rw",
            ),
            StorageBinding(
                "authoritative-artifacts",
                "s3-object-store",
                "aivo-model-artifacts",
                "US-KS-2",
                None,
                None,
                "rw",
                "aivo-model-training-rw",
            ),
        ),
    }
    defaults.update(overrides)
    return DeploymentConfig(**defaults)


FAKE_VOLUMES = {
    "vol-ks2-train": {
        "id": "vol-ks2-train",
        "name": "train",
        "sizeGb": 750,
        "dataCenterId": "US-KS-2",
    },
    "vol-ks2-cache": {
        "id": "vol-ks2-cache",
        "name": "cache",
        "sizeGb": 300,
        "dataCenterId": "US-KS-2",
    },
}
FAKE_PRICES = {
    ("NVIDIA A100 80GB PCIe", "US-KS-2"): 1.89,
    ("NVIDIA RTX 6000 Ada Generation", "US-KS-2"): 1.1,
}


def _inference(**overrides) -> DeploymentConfig:
    defaults = {
        "name": "aivo-ali-inference-a",
        "workload": "inference",
        "cloud_type": "SECURE_CLOUD",
        "gpu_profile": "rtx-6000-ada-48gb",
        "gpu_count": 1,
        "image_digest": DIGEST_A,
        "model_snapshot_digest": DIGEST_B,
        "snapshot_object_key": SNAPSHOT_KEY,
        "region": "us",
        "data_center_ids": ("US-KS-2",),
        "cost_ceiling_usd_per_hour": 1.2,
        "max_replicas": 2,
        "principal": "aivo-model-inference-ro",
        "secrets": (
            SecretRef("AIVO_RUNTIME_PROXY_TOKEN", "AIVO_RUNTIME_PROXY_TOKEN"),
            SecretRef("AIVO_TRAINING_RECEIPT_KEY_V1", "AIVO_SERVING_RECEIPT_KEY_V1"),
        ),
        "idempotency_key": "inf-k-1",
        "storage_bindings": (
            StorageBinding(
                "weights-cache",
                "runpod-network-volume",
                "vol-ks2-cache",
                "US-KS-2",
                200,
                "/models",
                "ro",
                "aivo-model-inference-ro",
            ),
        ),
    }
    defaults.update(overrides)
    return DeploymentConfig(**defaults)


def _lifecycle(tmp_path, client=None):
    """A lifecycle whose fake provider knows the bound volumes and quotes
    under the ceilings, with the C04/P09 execute admissions (a budget ledger
    and a live resident supervisor acknowledging the durable operation; the
    watchdog lease is recorded) so a fully pinned config may create."""
    client = client or FakeRunPodClient()
    if isinstance(client, FakeRunPodClient):
        for volume_id, record in FAKE_VOLUMES.items():
            client.volumes.setdefault(volume_id, dict(record))
        for key, price in FAKE_PRICES.items():
            client.prices.setdefault(key, price)
    wd = tmp_path / "wd"
    if not (wd / "lease.json").is_file():
        start_lease(wd, "aivo-ali-inference-a", ttl_seconds=600)
    lifecycle, _supervisor = funded(
        tmp_path,
        client,
        ledger=BudgetLedger(tmp_path / "ledger.json", aggregate_cap_usd=1000.0),
        watchdog_lease=wd / "lease.json",
    )
    return lifecycle


# ── CC-03: principals ────────────────────────────────────────────────


def test_four_separate_principals_exist():
    assert set(PRINCIPALS) == {
        "aivo-model-training-rw",
        "aivo-model-inference-ro",
        "aivo-receipt-signing",
        "aivo-deploy-control",
    }
    assert _training().validate() == []
    assert _inference().validate() == []


def test_training_and_serving_principals_hold_disjoint_secrets():
    train = PRINCIPALS["aivo-model-training-rw"]
    serve = PRINCIPALS["aivo-model-inference-ro"]
    assert not set(train.secret_names) & set(serve.secret_names)
    for name in KNOWN_SECRET_NAMES:
        assert not (train.holds(name) and serve.holds(name)), name


def test_serving_principal_has_no_write_access_to_any_bucket():
    serve = PRINCIPALS["aivo-model-inference-ro"]
    assert set(serve.object_access) == set(OBJECT_CLASS_IDS)
    assert "rw" not in serve.object_access.values()
    for cls in OBJECT_KEY_LAYOUT.values():
        assert "aivo-model-inference-ro" not in cls.writers


def test_deploy_control_is_never_grantable_to_a_pod_and_has_no_object_access():
    control = PRINCIPALS["aivo-deploy-control"]
    assert control.grantable_to_workloads == ()
    assert control.control_plane is True
    assert set(control.object_access.values()) == {"none"}


def test_every_known_secret_name_belongs_to_exactly_one_principal():
    for name in KNOWN_SECRET_NAMES:
        owners = [pid for pid, p in PRINCIPALS.items() if p.holds(name)]
        assert len(owners) == 1, (name, owners)
        assert principal_for_secret(name) == owners[0]
    assert principal_for_secret("AIVO_TRAINING_RECEIPT_KEY_V7") == "aivo-receipt-signing"


# ── CC-03: immutable object-key layout ───────────────────────────────


def test_every_object_class_renders_a_valid_write_once_key():
    parts = {
        "raw-sources": {"source_id": "ck12-flexbooks", "sha256": HEX64, "filename": "book.pdf"},
        "released-shards": {
            "family": "aivo-educore-sft",
            "dataset": "aivo-ali-sft-pedagogy",
            "manifest_sha256": HEX64,
            "sha256": HEX64,
            "filename": "shard-000.jsonl",
        },
        "base-snapshots": {
            "model_id": "Qwen/Qwen3.5-9B-Base",
            "revision": REV40,
            "filename": "model-00001.safetensors",
        },
        "checkpoints": {
            "campaign_id": "camp-1",
            "run_id": "run-1",
            "step": "400",
            "sha256": HEX64,
            "filename": "checkpoint.safetensors",
        },
        "adapters": {
            "adapter_name": "aivo-ali-pedagogy-v0.1",
            "sha256": HEX64,
            "filename": "adapter_model.safetensors",
        },
        "pretrain-models": {
            "model_id": "aivo-educore",
            "model_version": "0.0.1",
            "sha256": HEX64,
            "filename": "model.pt",
        },
        "export-bundles": {
            "model_id": "aivo-educore",
            "version": "0.2.0",
            "sha256": HEX64,
            "filename": "bundle.tar",
        },
        "receipts": {"kind": "adapter-training-receipt", "sha256": HEX64},
        "scorecards": {"scorecard_id": "sc-aivo-educore-0.2.0", "sha256": HEX64},
        "rollback-targets": {"deployment": "aivo-ali-inference-a", "sha256": HEX64},
    }
    assert set(parts) == set(OBJECT_KEY_LAYOUT) == set(OBJECT_CLASS_IDS)
    for class_id, cls in OBJECT_KEY_LAYOUT.items():
        key = cls.render(**parts[class_id])
        assert validate_object_key(key, class_id) == []
        assert cls.write_once is True
        assert object_key_digest(key) in (HEX64, REV40)


@pytest.mark.parametrize(
    "key,marker",
    [
        ("adapters/aivo-ali-pedagogy-v0.1/latest/adapter.safetensors", "mutable-segment:latest"),
        ("snapshots/aivo-educore/current/model.safetensors", "mutable-segment:current"),
        (f"checkpoints/c/r/step-1/{HEX64}/../escape", "path-traversal"),
        (f"adapters/x/{'z' * 64}/f", "outside-immutable-layout"),
        (f"adapters/x/{HEX64[:40]}/f", "outside-immutable-layout"),
        (f"/adapters/x/{HEX64}/f", "unsafe-characters"),
        (f"export-bundles/m/v/{HEX64}/f g", "unsafe-characters"),
        (f"mirror/{HEX64}/model.safetensors", "outside-immutable-layout"),
        ("", "empty"),
    ],
)
def test_mutable_or_unaddressed_object_keys_are_refused(key, marker):
    issues = validate_object_key(key)
    assert issues and any(marker in i for i in issues), issues


def test_wrong_class_is_refused_when_a_class_is_expected():
    key = f"adapters/aivo-ali-pedagogy-v0.1/{HEX64}/adapter.safetensors"
    assert any("wrong-class" in i for i in validate_object_key(key, "base-snapshots"))


def test_principal_access_matrix():
    ckpt = f"checkpoints/c/r/step-1/{HEX64}/ckpt.safetensors"
    adapter = f"adapters/aivo-ali-pedagogy-v0.1/{HEX64}/adapter.safetensors"
    shard = f"released-shards/ds/{HEX64}/{HEX64}/s.jsonl"
    assert principal_may("aivo-model-training-rw", ckpt, "write")
    assert principal_may("aivo-model-inference-ro", adapter, "read")
    assert not principal_may("aivo-model-inference-ro", adapter, "write")
    assert not principal_may("aivo-model-inference-ro", shard, "read")
    assert not principal_may("aivo-deploy-control", adapter, "read")
    assert not principal_may("aivo-receipt-signing", ckpt, "write")
    assert not principal_may("nobody", ckpt, "read")


# ── CC-03: execute mode refuses null / mutable digests ───────────────


@pytest.mark.parametrize(
    "value,marker",
    [
        ("", "image-digest-null"),
        ("latest", "image-tag-latest-refused"),
        ("ghcr.io/artpromedia/aivo-ali-training:v1", "tag-only-reference"),
        (f"ghcr.io/artpromedia/aivo-ali-training@{DIGEST_A}", "not-bare-digest"),
        (PLACEHOLDER_DIGEST, "image-digest-placeholder"),
        ("sha256:abc", "image-digest-not-pinned"),
    ],
)
def test_execute_refuses_null_or_mutable_image_digests(tmp_path, value, marker):
    config = _training(image_digest=value)
    issues = config.validate_for_execute()
    assert any(marker in i for i in issues), issues
    result = _lifecycle(tmp_path).create(config)
    assert result.outcome == "refused"
    assert result.pod is None


@pytest.mark.parametrize("value", ["", "latest", "v1", PLACEHOLDER_DIGEST])
def test_execute_refuses_null_or_mutable_model_digests(tmp_path, value):
    config = _training(model_snapshot_digest=value)
    assert any("model-snapshot-digest" in i for i in config.validate_for_execute())
    assert _lifecycle(tmp_path).create(config).outcome == "refused"


def test_execute_refuses_a_snapshot_outside_the_approved_layout(tmp_path):
    missing = _training(snapshot_object_key="")
    assert any("snapshot-object-key-missing" in i for i in missing.validate_for_execute())
    assert not any("snapshot-object-key" in i for i in missing.validate())  # plan-able
    outside = _training(snapshot_object_key="mirror/latest/model.safetensors")
    assert any("snapshot-object-key:object-key-mutable-segment" in i for i in outside.validate())
    assert _lifecycle(tmp_path).create(outside).outcome == "refused"


def test_execute_refuses_an_image_outside_the_approved_registry(tmp_path):
    config = _training(image_repository="docker.io/evil/aivo-ali-training")
    assert any("image-repository-not-approved" in i for i in config.validate())
    assert _lifecycle(tmp_path).create(config).outcome == "refused"
    swapped = _training(image_repository=APPROVED_IMAGE_REPOSITORIES["inference"])
    assert any("image-repository-workload-mismatch" in i for i in swapped.validate_for_execute())


def test_plan_still_refuses_unpinned_templates(tmp_path):
    result = _lifecycle(tmp_path).plan(_training(image_digest=""))
    assert result.outcome == "refused" and "image-digest-not-pinned" in result.detail


def test_rendered_spec_uses_the_workload_image_repository(tmp_path):
    lifecycle = _lifecycle(tmp_path)
    train_spec = lifecycle.render_spec(_training())
    infer_spec = lifecycle.render_spec(_inference())
    assert train_spec["imageName"] == f"{APPROVED_IMAGE_REPOSITORIES['training']}@{DIGEST_A}"
    assert infer_spec["imageName"] == f"{APPROVED_IMAGE_REPOSITORIES['inference']}@{DIGEST_A}"
    assert train_spec["env"]["AIVO_PRINCIPAL"] == "aivo-model-training-rw"
    assert train_spec["env"]["AIVO_MODEL_SNAPSHOT_OBJECT_KEY"] == SNAPSHOT_KEY
    assert train_spec["env"]["AIVO_TRAINING_RECEIPT_KEY_V1"].startswith("{{ RUNPOD_SECRET_")
    assert "test-key-cc03" not in json.dumps(train_spec)


# ── CC-03: identity refusals ─────────────────────────────────────────


def test_serving_deployment_cannot_hold_a_writing_principal():
    issues = _inference(principal="aivo-model-training-rw").validate()
    assert any("serving-principal-has-write-access" in i for i in issues)
    assert any("principal-workload-mismatch" in i for i in issues)


def test_training_deployment_cannot_reference_serving_secrets():
    config = _training(
        secrets=(
            *_training().secrets,
            SecretRef("AIVO_MODEL_OBJECT_STORE_ACCESS_KEY", "AIVO_MODEL_OBJECT_STORE_ACCESS_KEY"),
        )
    )
    assert any(
        "secret-not-held-by-principal:AIVO_MODEL_OBJECT_STORE_ACCESS_KEY" in i
        for i in config.validate()
    )


def test_serving_deployment_cannot_hold_the_training_receipt_key():
    config = _inference(
        secrets=(SecretRef("AIVO_TRAINING_RECEIPT_KEY_V1", "AIVO_TRAINING_RECEIPT_KEY_V1"),)
    )
    assert any(
        "secret-not-held-by-principal:AIVO_TRAINING_RECEIPT_KEY_V1" in i for i in config.validate()
    )


def test_control_plane_credential_never_rides_inside_a_pod():
    for factory in (_training, _inference):
        config = factory(secrets=(SecretRef("AIVO_RUNPOD_API_KEY", "AIVO_RUNPOD_API_KEY"),))
        assert any("control-plane-secret-in-pod" in i for i in config.validate())


def test_missing_or_unknown_principal_is_refused():
    assert any("principal-missing-or-unknown" in i for i in _training(principal="").validate())
    assert any("principal-missing-or-unknown" in i for i in _training(principal="root").validate())


def test_training_and_serving_cannot_share_a_principal_or_secret():
    shared_principal = validate_deployment_set(
        [_training(), _inference(principal="aivo-model-training-rw")]
    )
    assert any(
        "shared-principal-across-workloads:aivo-model-training-rw" in i for i in shared_principal
    )
    shared_store = validate_deployment_set(
        [
            _training(
                secrets=(
                    SecretRef(
                        "AIVO_MODEL_OBJECT_STORE_ACCESS_KEY", "AIVO_MODEL_OBJECT_STORE_ACCESS_KEY"
                    ),
                )
            ),
            _inference(
                secrets=(
                    SecretRef(
                        "AIVO_MODEL_OBJECT_STORE_ACCESS_KEY", "AIVO_MODEL_OBJECT_STORE_ACCESS_KEY"
                    ),
                )
            ),
        ]
    )
    assert any(
        "shared-secret-across-workloads:AIVO_MODEL_OBJECT_STORE_ACCESS_KEY:object-store" in i
        for i in shared_store
    )
    shared_key = validate_deployment_set(
        [
            _training(),
            _inference(
                secrets=(SecretRef("AIVO_TRAINING_RECEIPT_KEY_V1", "AIVO_TRAINING_RECEIPT_KEY_V1"),)
            ),
        ]
    )
    assert any(
        "shared-signing-key-across-workloads:AIVO_TRAINING_RECEIPT_KEY_V1" in i for i in shared_key
    )
    assert validate_deployment_set([_training(), _inference()]) == []


def test_duplicate_names_and_idempotency_keys_are_refused():
    issues = validate_deployment_set([_inference(), _inference(replica_index=1)])
    assert any("duplicate-deployment-name" in i for i in issues)
    assert any("duplicate-idempotency-key" in i for i in issues)


# ── CC-03: plaintext secrets, ports, spend, interruptible, storage ────


def test_plaintext_secret_values_are_refused_everywhere():
    env_leak = _training(env={"HF_TOKEN": "hf_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123"}).validate()
    assert any("secret-value-in-env:HF_TOKEN" in i for i in env_leak)
    assert any("secret-value-inlined:HF_TOKEN" in i for i in env_leak)
    named = _training(env={"MY_SERVICE_TOKEN": "not-a-known-shape-but-named-like-one"}).validate()
    assert any("secret-value-inlined:MY_SERVICE_TOKEN" in i for i in named)
    ref_leak = SecretRef("HF_TOKEN", "hf_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123").validate()
    assert any("secret-value-in-secret-ref" in i for i in ref_leak)


def test_template_loader_refuses_plaintext_secrets_and_unknown_keys():
    raw = json.loads((DEPLOYMENTS_DIR / "aivo-ali-training-a100.json").read_text())
    with_value = json.loads(json.dumps(raw))
    with_value["secretRefs"][0]["value"] = "rpa_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123"
    with pytest.raises(ConfigLoadError, match="plaintext-secret-in-template"):
        load_config_dict(with_value)
    unknown = json.loads(json.dumps(raw))
    unknown["sshPassword"] = "hunter2"
    with pytest.raises(ConfigLoadError, match="unknown-config-keys"):
        load_config_dict(unknown)
    bad_env = json.loads(json.dumps(raw))
    bad_env["env"]["AIVO_WORKLOAD"] = 7
    with pytest.raises(ConfigLoadError, match="env-values-must-be-strings"):
        load_config_dict(bad_env)


def test_public_unauthenticated_and_notebook_ports_are_refused():
    issues = _training(
        ports=(8888,), port_policies=(PortPolicy(8888, "none", "public"),)
    ).validate()
    assert any("public-unauthenticated-port:8888" in i for i in issues)
    assert any("public-notebook-port-refused:8888" in i for i in issues)
    assert any("port-without-policy:22" in i for i in _training(ports=(22,)).validate())


def test_public_runtime_port_on_inference_is_refused_but_private_mtls_is_not():
    issues = _inference(
        ports=(8000,), port_policies=(PortPolicy(8000, "bearer", "public"),)
    ).validate()
    assert any("public-runtime-port-refused:8000" in i for i in issues)
    clean = _training(
        ports=(8443,), port_policies=(PortPolicy(8443, "mtls", "private"),)
    ).validate()
    assert not [i for i in clean if "port" in i]
    ssh = _training(ports=(22,), port_policies=(PortPolicy(22, "ssh-key", "public"),)).validate()
    assert not [i for i in ssh if "port" in i]


def test_training_requires_consistent_spend_and_idle_controls():
    missing = _training(spend_controls=SpendControls()).validate()
    for label in ("maxRunHours", "idleShutdownMinutes", "maxTotalSpendUsd"):
        assert any(f"spend-control-missing:{label}" in i for i in missing)
    assert any(
        "spend-control-hard-stop-disabled" in i
        for i in _training(spend_controls=SpendControls(24, 30, False, 60)).validate()
    )
    assert any(
        "spend-control-inconsistent" in i
        for i in _training(spend_controls=SpendControls(24, 30, True, 10)).validate()
    )
    assert not [i for i in _inference(spend_controls=SpendControls()).validate() if "spend" in i]


def test_interruptible_capacity_and_nonportable_checkpoint_storage_are_refused():
    assert any(
        "interruptible-capacity-refused" in i for i in _training(interruptible=True).validate()
    )
    assert any(
        "nonportable-checkpoint-storage" in i
        for i in _training(volume_kind="local-pod-volume").validate()
    )


# ── CC-03: the three committed templates ─────────────────────────────


def _templates():
    # Mirrors deploy.py's discovery: every committed template, including
    # deployments/dual-model/ (ADR 0024 pools) and deployments/benchmarks/.
    return sorted(DEPLOYMENTS_DIR.rglob("*.json"))


def test_templates_are_refused_only_for_their_deliberately_null_digests():
    assert len(_templates()) == 11
    record = json.loads(
        (REPO_ROOT / "infra/k8s/model-serving/supply-chain-record.json").read_text()
    )
    inference_image = record["image"]["imageDigest"]
    training_image = record["trainingImage"]["imageDigest"]
    assert re.fullmatch(r"sha256:[0-9a-f]{64}", inference_image)
    assert re.fullmatch(r"sha256:[0-9a-f]{64}", training_image)
    training_snapshots: dict[str, str] = {}
    pool_snapshots: dict[str, str] = {}
    for path in _templates():
        config = load_config_file(path)
        issues = config.validate()
        # C03: every template declares its storage; the provider volume id
        # is an external input (per-DC volume ids are never committed), so
        # the ONE storage issue a template may carry is the unpinned id of
        # its Pod volume (weights cache / checkpoint staging).
        volume = pod_volume_binding(config.storage_bindings, config.workload)
        assert volume is not None and volume.resource_id is None, path.name
        assert volume.data_center_id == config.data_center_ids[0], path.name
        assert volume.mount_path == config.volume_mount_path, path.name
        assert volume.capacity_gb == config.volume_gb, path.name
        unpinned_storage = f"storage-binding-resource-not-pinned:{volume.purpose}"
        if config.workload == "training":
            # fully pinned since CC-03: the signed training image + one ADR 0024
            # pool base snapshot per campaign template (tutor / reasoner); the
            # authoritative store is the SEPARATE bucket the env already names
            assert issues == [unpinned_storage], (path.name, issues)
            assert config.image_digest == training_image, path.name
            training_snapshots[config.name] = config.model_snapshot_digest
            authoritative = next(
                b for b in config.storage_bindings if b.purpose == "authoritative-artifacts"
            )
            assert authoritative.kind == "s3-object-store" and authoritative.access_mode == "rw"
            assert authoritative.resource_id == config.env["AIVO_OBJECT_STORE_BUCKET"]
        elif path.parent.name == "dual-model":
            # ADR 0024 pool replicas: pinned to the ladder-approved pool snapshot
            assert issues == [unpinned_storage], (path.name, issues)
            assert config.image_digest == inference_image, path.name
            pool_snapshots[config.name] = config.model_snapshot_digest
        else:
            # benchmarks and the original inference-a/b pin the ONE signed build;
            # the snapshot stays null until an operator binds one
            assert config.image_digest == inference_image, path.name
            assert {i.split(":")[0] for i in issues} == {
                "model-snapshot-digest-not-pinned",
                "storage-binding-resource-not-pinned",
            }, (path.name, issues)
        if config.workload == "inference":
            assert volume.purpose == "weights-cache" and volume.access_mode == "ro"
        assert config.principal == PRINCIPALS[config.principal].principal_id
        assert config.workload in PRINCIPALS[config.principal].grantable_to_workloads
        assert not config.ports and not config.interruptible
        assert config.volume_kind == "network-volume"
        assert config.resolved_image_repository() == APPROVED_IMAGE_REPOSITORIES[config.workload]
    # the training templates bind the dual-model bases, never the retired primary
    tutor = json.loads(
        (REPO_ROOT / "ml/approvals/qwen3.5-35b-a3b-fp8/00-snapshot.json").read_text()
    )
    reasoner = json.loads((REPO_ROOT / "ml/approvals/qwen3.8-27b/00-snapshot.json").read_text())
    assert training_snapshots == {
        "aivo-ali-training-a100": tutor["weightsDigest"],
        "aivo-ali-training-reasoner-a100": reasoner["weightsDigest"],
    }
    assert pool_snapshots == {
        "aivo-ali-inference-tutor-a": tutor["weightsDigest"],
        "aivo-ali-inference-tutor-b": tutor["weightsDigest"],
        "aivo-ali-inference-reasoner-a": reasoner["weightsDigest"],
        "aivo-ali-inference-reasoner-b": reasoner["weightsDigest"],
    }
    retired = json.loads(
        (REPO_ROOT / "ml/approvals/qwen2.5-7b-instruct/00-snapshot.json").read_text()
    )
    assert retired["weightsDigest"] not in training_snapshots.values()


def test_template_set_shares_no_identity_and_renders_the_right_images(tmp_path):
    configs = [load_config_file(p) for p in _templates()]
    assert validate_deployment_set(configs) == []
    lifecycle = _lifecycle(tmp_path)
    for config in configs:
        spec = lifecycle.render_spec(config)
        assert spec["imageName"].startswith(APPROVED_IMAGE_REPOSITORIES[config.workload] + "@")
        for ref in config.secrets:
            owner = principal_for_secret(ref.secret_name)
            assert owner in (
                config.principal,
                "aivo-receipt-signing" if config.workload == "training" else None,
            ), (config.name, ref)
    training = [c for c in configs if c.workload == "training"]
    assert len(training) == 2 and all(
        c.spend_controls.validate("training", c.cost_ceiling_usd_per_hour) == [] for c in training
    )
    serving_secret_names = {
        s.secret_name for c in configs if c.workload == "inference" for s in c.secrets
    }
    assert "AIVO_TRAINING_RECEIPT_KEY_V1" not in serving_secret_names
    assert "AIVO_SERVING_RECEIPT_KEY_V1" in serving_secret_names


def test_templates_carry_no_operational_identifiers():
    for path in _templates():
        text = path.read_text(encoding="utf-8")
        assert not re.search(r"\b(?:\d{1,3}\.){3}\d{1,3}\b", text), path.name
        assert not re.search(r"rpa_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|hf_[A-Za-z0-9]{16,}", text), (
            path.name
        )
        assert "https://" not in text and "http://" not in text, path.name
        assert '"podId"' not in text and '"publicIp"' not in text and '"sshPort"' not in text, (
            path.name
        )


def test_verify_all_reports_unpinned_templates_and_passes_the_template_gate(capsys):
    assert deploy.main(["verify", "--all"]) == 1
    report = json.loads(capsys.readouterr().out)
    assert report["outcome"] == "refused" and report["setIssues"] == []
    # snapshot-pinned templates: the training campaigns and the ADR 0024 pools
    # (pinned to the ladder-approved snapshots); benchmarks and the original
    # inference-a/b stay template-null until an operator binds a snapshot
    pinned = {
        "aivo-ali-training-a100",
        "aivo-ali-training-reasoner-a100",
        "aivo-ali-inference-tutor-a",
        "aivo-ali-inference-tutor-b",
        "aivo-ali-inference-reasoner-a",
        "aivo-ali-inference-reasoner-b",
    }
    unpinned_prefixes = ("model-snapshot-digest-not-pinned", "storage-binding-resource-not-pinned")
    for row in report["deployments"]:
        assert all(issue.startswith(unpinned_prefixes) for issue in row["planIssues"])
        # C03: every template's Pod volume id is an external input → unpinned
        # in plan mode AND refused in execute mode until pinned
        assert any(
            issue.startswith("storage-binding-resource-not-pinned:") for issue in row["planIssues"]
        )
        assert any(
            issue.startswith("execute-refused:storage-binding-resource-not-pinned:")
            for issue in row["executeIssues"]
        )
        if row["name"] in pinned:
            assert all(
                issue.startswith("storage-binding-resource-not-pinned:")
                for issue in row["planIssues"]
            )
            assert all(
                issue.startswith("execute-refused:storage-binding-resource-not-pinned:")
                for issue in row["executeIssues"]
            )
        else:
            assert any(
                issue.startswith("model-snapshot-digest-not-pinned") for issue in row["planIssues"]
            )
            assert any(
                issue.startswith("execute-refused:model-snapshot-digest-null:")
                for issue in row["executeIssues"]
            )
            assert not any(
                issue.startswith("execute-refused:image-digest-") for issue in row["executeIssues"]
            )
    assert deploy.main(["verify", "--all", "--allow-unpinned"]) == 0
    assert json.loads(capsys.readouterr().out)["outcome"] == "ok"


def test_verify_detects_drift_against_the_expected_digest_record(tmp_path, capsys):
    bogus = {"deployments": {str(p): {"configDigest": DIGEST_A} for p in _templates()}}
    expected = tmp_path / "expected.json"
    expected.write_text(json.dumps(bogus))
    assert (
        deploy.main(["verify", "--all", "--allow-unpinned", "--expected-digests", str(expected)])
        == 1
    )
    report = json.loads(capsys.readouterr().out)
    assert all(row["drift"] for row in report["deployments"])


def test_rendered_config_digest_evidence_matches_the_live_templates(tmp_path):
    evidence = json.loads(
        (EVIDENCE_CC03 / "rendered-config-digests.json").read_text(encoding="utf-8")
    )
    live = rendered_digest_record(
        _templates(), _lifecycle(tmp_path), evidence["baseSha"], evidence["runHeadSha"]
    )
    assert evidence["setIssues"] == []
    # the record is evidence for the AUDITED base (the RunPod unlock pack's
    # reviewed main); the generating HEAD is separate
    assert evidence["baseSha"] == "f75e9d46509053759c923844fa263f3199df388c"
    assert re.fullmatch(r"[0-9a-f]{40}", evidence["runHeadSha"])
    assert live["baseSha"] == evidence["baseSha"] and live["runHeadSha"] == evidence["runHeadSha"]
    assert set(evidence["deployments"]) == {str(p.relative_to(REPO_ROOT)) for p in _templates()}
    for path in _templates():
        rel = str(path.relative_to(REPO_ROOT))
        recorded = evidence["deployments"][rel]
        current = live["deployments"][rel]
        for key in (
            "fileSha256",
            "configDigest",
            "renderedSpecDigest",
            "imageReference",
            "planIssues",
            "principal",
        ):
            assert recorded[key] == current[key], (rel, key)


def test_identity_matrix_evidence_matches_the_code():
    evidence = json.loads((EVIDENCE_CC03 / "identity-matrix.json").read_text(encoding="utf-8"))
    assert evidence["identityMatrix"] == identity_matrix()


# ── CC-03: idempotent sync ───────────────────────────────────────────


def test_sync_without_execute_is_a_pure_diff(tmp_path):
    client = FakeRunPodClient()
    result = sync_deployment(_inference(), client, _lifecycle(tmp_path, client), execute=False)
    assert result["outcome"] == "ok" and result["action"] == "would-create"
    assert client.pods == {}


def test_sync_execute_refuses_unpinned_and_creates_nothing(tmp_path):
    client = FakeRunPodClient()
    result = sync_deployment(
        _inference(image_digest=""), client, _lifecycle(tmp_path, client), execute=True
    )
    assert (
        result["outcome"] == "refused" and "execute-refused:image-digest-null" in result["detail"]
    )
    assert client.pods == {}


class _RealLikeClient:
    """No `pods` attribute (so it is treated as the real control plane)."""

    def create_pod(self, spec, idempotency_key):
        raise RunPodUnavailable("no key")

    def get_pod(self, pod_id):
        raise RunPodUnavailable("no key")

    def list_pods(self, name_prefix=""):
        raise RunPodUnavailable("AIVO_RUNPOD_API_KEY is not configured")

    def update_pod(self, pod_id, changes):
        raise RunPodUnavailable("no key")

    def terminate_pod(self, pod_id):
        raise RunPodUnavailable("no key")


def test_sync_execute_is_blocked_without_the_control_plane_credential(tmp_path):
    client = _RealLikeClient()
    result = sync_deployment(
        _inference(), client, _lifecycle(tmp_path, client), execute=True, environ={}
    )
    assert result["outcome"] == "blocked_real_env"
    assert "AIVO_RUNPOD_API_KEY" in result["operatorCommand"]
    diff = sync_deployment(
        _inference(), client, _lifecycle(tmp_path, client), execute=False, environ={}
    )
    assert diff["outcome"] == "blocked_real_env" and diff["desired"]["imageName"].endswith(DIGEST_A)


def test_sync_execute_is_idempotent_and_refuses_immutable_drift(tmp_path):
    client = FakeRunPodClient()
    lifecycle = _lifecycle(tmp_path, client)
    first = sync_deployment(_inference(), client, lifecycle, execute=True)
    assert first["outcome"] == "ok" and first["action"] == "created"
    second = sync_deployment(_inference(), client, lifecycle, execute=True)
    assert second["outcome"] == "ok" and second["action"] == "none" and second["drift"] == []
    assert len(client.pods) == 1
    pod_id = next(iter(client.pods))
    client.pods[pod_id]["gpuTypeId"] = "NVIDIA H100 80GB HBM3"
    third = sync_deployment(_inference(), client, lifecycle, execute=True)
    assert third["outcome"] == "refused" and "immutable-drift:gpuTypeId" in third["detail"]
    assert len(client.pods) == 1


# ── CC-02: safe on-Pod probe ──────────────────────────────────────────

NVIDIA_CSV = "0, NVIDIA A100 80GB PCIe, GPU-12345678-aaaa-bbbb-cccc-1234567890ab, 81920, 535.129.03, P0, 33, 250.00\n"
FINDMNT_NFS = json.dumps(
    {
        "filesystems": [
            {
                "target": "/workspace",
                "source": "10.0.0.5:/vol-abc",
                "fstype": "nfs4",
                "options": "rw,relatime,addr=10.0.0.5,clientaddr=10.0.0.9",
            }
        ]
    }
)
FINDMNT_OVERLAY = json.dumps(
    {
        "filesystems": [
            {"target": "/models", "source": "overlay", "fstype": "overlay", "options": "rw"}
        ]
    }
)


def _runner(gpu=True, network_volume=True):
    def run(argv):
        tool = argv[0]
        if tool == "uname":
            return CommandResult(0, "Linux 6.8.0-runpod x86_64\n")
        if tool == "nvidia-smi":
            return CommandResult(0, NVIDIA_CSV) if gpu else CommandResult(127, "", "not-found")
        if tool == "lscpu":
            return CommandResult(
                0,
                "Architecture: x86_64\nCPU(s): 16\nThread(s) per core: 2\nModel name: AMD EPYC 7763\n",
            )
        if tool == "df":
            return CommandResult(
                0,
                "Type 1B-blocks Used Available Mounted on\noverlay 100 40 60 /\nnfs4 1000 100 900 /workspace\n",
            )
        if tool == "findmnt":
            target = argv[-1]
            if target == "/workspace":
                return CommandResult(0, FINDMNT_NFS if network_volume else FINDMNT_OVERLAY)
            return CommandResult(0, FINDMNT_OVERLAY)
        if tool == "git":
            return (
                CommandResult(0, "1118c73a3d206b7e4e6f977187fa5679efc1ab5e\n")
                if argv[-1] == "HEAD"
                else CommandResult(0, " M x.py\n")
            )
        return CommandResult(127, "", "not-found")

    return run


def _pod_env():
    return {
        "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY": "AKIA0000000000000000",
        "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY": "supersecretvalue1234567890",
        "AIVO_TRAINING_RECEIPT_KEY_V1": "receipt-key-value-xyz",
        "AIVO_TRAINING_RECEIPT_KEY_V2": "receipt-key-value-v2-abc",
        "AIVO_TRAINING_RECEIPT_KEY_V3": "receipt-key-value-v3-def",
        "AIVO_TRAINING_RECEIPT_KEY_V4": "receipt-key-value-v4-ghi",
        "AIVO_GHCR_READ_TOKEN": "ghcr-read-packages-value",
        "AIVO_RUNTIME_IMAGE_DIGEST": DIGEST_A,
        "AIVO_MODEL_SNAPSHOT_DIGEST": DIGEST_B,
        "HOME": "/home/aivo",
    }


def _read_file(path):
    return {
        "/proc/meminfo": "MemTotal: 1024000 kB\nMemAvailable: 512000 kB\n",
        "/etc/os-release": 'NAME="Ubuntu"\nVERSION_ID="22.04"\nPRETTY_NAME="Ubuntu 22.04"\n',
    }.get(path, "")


def _cuda_ok():
    return {
        "status": "measured",
        "version": "2.4.0+cu124",
        "cudaVersion": "12.4",
        "cudaAvailable": True,
        "deviceCount": 1,
        "devices": [
            {
                "index": 0,
                "name": "NVIDIA A100 80GB PCIe",
                "totalMemoryBytes": 85899345920,
                "capability": [8, 0],
            }
        ],
    }


def test_probe_measures_gpu_redacts_uuid_and_never_reads_env_values(monkeypatch, tmp_path):
    monkeypatch.setattr(probe_mod, "torch_section", _cuda_ok)
    env = _pod_env()
    doc = run_probe(_runner(), env, tmp_path, host_role="pod", read_file=_read_file)
    assert doc["status"] == "PASS" and doc["statusReasons"] == []
    gpu = doc["gpu"]
    assert gpu["count"] == 1 and gpu["devices"][0]["name"] == "NVIDIA A100 80GB PCIe"
    assert gpu["devices"][0]["memoryTotalMiB"] == 81920 and gpu["driverVersion"] == "535.129.03"
    assert gpu["devices"][0]["uuid"] == "«redacted»"
    text = json.dumps(doc)
    assert "GPU-12345678" not in text
    assert doc["requiredEnvPresenceOnly"] == dict.fromkeys(probe_mod.REQUIRED_ENV_NAMES, True)
    for value in ("supersecretvalue1234567890", "receipt-key-value-xyz", "AKIA0000000000000000"):
        assert value not in text
    assert doc["mounts"][0]["sourceKind"] == "network-volume" and "10.0.0.5" not in text
    assert (
        doc["mounts"][0]["sourceSha256Prefix"]
        and "addr=«redacted»" in doc["mounts"][0]["optionsRedacted"]
    )
    assert doc["kernel"] == {
        "status": "measured",
        "sysname": "Linux",
        "release": "6.8.0-runpod",
        "machine": "x86_64",
    }
    assert doc["repo"]["sha"].startswith("1118c73") and doc["repo"]["dirtyFiles"] == 1
    assert leak_scan(doc, env) == []
    write_probe(doc, tmp_path / "probe.json", env)
    assert (tmp_path / "probe.json").is_file()


def test_probe_local_rehearsal_never_passes_a_pod_gate(monkeypatch, tmp_path):
    monkeypatch.setattr(probe_mod, "torch_section", _cuda_ok)
    doc = run_probe(
        _runner(), _pod_env(), tmp_path, host_role="local-rehearsal", read_file=_read_file
    )
    assert doc["status"] == "BLOCKED_REAL_ENV"
    assert any("host-role" in r for r in doc["statusReasons"])


def test_probe_refuses_under_shell_tracing(tmp_path):
    assert trace_guard({"SHELLOPTS": "braceexpand:hashall:xtrace"})
    assert trace_guard({"BASH_XTRACEFD": "3"})
    assert trace_guard({"SHELLOPTS": "braceexpand:hashall"}) == []
    with pytest.raises(ProbeRefused, match="shell-tracing"):
        run_probe(_runner(), {"SHELLOPTS": "xtrace"}, tmp_path, read_file=_read_file)


def test_probe_refuses_to_write_when_a_secret_value_would_leak(tmp_path):
    env = _pod_env()
    doc = {"note": "oops " + env["AIVO_TRAINING_OBJECT_STORE_SECRET_KEY"]}
    assert leak_scan(doc, env) == ["env-value-leaked:AIVO_TRAINING_OBJECT_STORE_SECRET_KEY"]
    with pytest.raises(ProbeRefused, match="env-value-leaked"):
        write_probe(doc, tmp_path / "leak.json", env)
    assert not (tmp_path / "leak.json").exists()
    assert leak_scan({"x": "hf_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123"}, {}) == [
        "credential-shaped-string-in-output"
    ]


def test_probe_without_nvidia_smi_is_blocked_and_gpu_torch_mismatch_fails(monkeypatch, tmp_path):
    doc = run_probe(_runner(gpu=False), _pod_env(), tmp_path, host_role="pod", read_file=_read_file)
    assert doc["gpu"]["status"] == "BLOCKED_REAL_ENV" and doc["status"] == "BLOCKED_REAL_ENV"
    monkeypatch.setattr(
        probe_mod, "torch_section", lambda: {**_cuda_ok(), "cudaAvailable": False, "deviceCount": 0}
    )
    doc = run_probe(_runner(gpu=True), _pod_env(), tmp_path, host_role="pod", read_file=_read_file)
    assert doc["status"] == "FAIL" and "torch-cuda:FAIL" in doc["statusReasons"]


def test_probe_matches_rotated_signing_keys_by_version(monkeypatch, tmp_path):
    """Receipt keys rotate by version (RUNPOD_IDENTITIES_AND_STORAGE.md §5):
    a Pod on _V2 satisfies the requirement, and ANY serving-key version on
    a training Pod is forbidden."""
    monkeypatch.setattr(probe_mod, "torch_section", _cuda_ok)
    env = {k: v for k, v in _pod_env().items() if not k.startswith("AIVO_TRAINING_RECEIPT_KEY_V")}
    missing = run_probe(_runner(), env, tmp_path, host_role="pod", read_file=_read_file)
    assert missing["requiredEnvPresenceOnly"]["AIVO_TRAINING_RECEIPT_KEY_V<N>"] is False
    assert "required-env-missing:1" in missing["statusReasons"] and missing["status"] == "HOLD"
    env["AIVO_TRAINING_RECEIPT_KEY_V2"] = "rotated-key-value-abc"
    rotated = run_probe(_runner(), env, tmp_path, host_role="pod", read_file=_read_file)
    assert rotated["status"] == "PASS" and rotated["statusReasons"] == []
    assert rotated["requiredEnvPresenceOnly"]["AIVO_TRAINING_RECEIPT_KEY_V<N>"] is True
    assert rotated["signingKeyNamesPresent"] == ["AIVO_TRAINING_RECEIPT_KEY_V2"]
    assert "rotated-key-value-abc" not in json.dumps(rotated)
    env["AIVO_SERVING_RECEIPT_KEY_V2"] = "serving-key-value-xyz"
    leaked = run_probe(_runner(), env, tmp_path, host_role="pod", read_file=_read_file)
    assert leaked["status"] == "FAIL" and leaked["forbiddenEnvPresent"] == [
        "AIVO_SERVING_RECEIPT_KEY_V2"
    ]
    assert "serving-key-value-xyz" not in json.dumps(leaked)
    assert probe_mod.env_names_matching("AIVO_TRAINING_RECEIPT_KEY_V<N>", {"X": "1"}) == []
    assert probe_mod.env_names_matching("HF_TOKEN", {"HF_TOKENS": "1", "HF_TOKEN": ""}) == []


def test_probe_leak_scan_records_a_count_not_the_hosts_secret_inventory(tmp_path):
    """The written document must not inventory which credentials the
    generating host holds (GH_TOKEN, AWS keys, …): that is operational
    disclosure, and the prompt allows required names/presence only."""
    env = {
        **_pod_env(),
        "GH_TOKEN": "ghp_hostcredential000000000000",
        "AWS_SECRET_ACCESS_KEY": "hostawssecretvalue0000",
        "CLOUDSDK_AUTH_ACCESS_TOKEN": "hostgcpvalue0000000000",
    }
    doc = run_probe(_runner(), env, tmp_path, host_role="pod", read_file=_read_file)
    write_probe(doc, tmp_path / "probe.json", env)
    text = (tmp_path / "probe.json").read_text()
    written = json.loads(text)
    assert written["leakScan"]["outcome"] == "clean"
    assert written["leakScan"]["scannedEnvNameCount"] >= 6
    assert "scannedEnvNames" not in written["leakScan"]
    for host_name in ("GH_TOKEN", "AWS_SECRET_ACCESS_KEY", "CLOUDSDK_AUTH_ACCESS_TOKEN"):
        assert host_name not in text
    for value in ("ghp_hostcredential", "hostawssecretvalue", "hostgcpvalue"):
        assert value not in text
    recorded = set(written["requiredEnvPresenceOnly"]) | set(written["optionalEnvPresenceOnly"])
    assert recorded == set(probe_mod.REQUIRED_ENV_NAMES) | set(probe_mod.OPTIONAL_ENV_NAMES)


def test_probe_flags_forbidden_secrets_and_missing_network_volume(monkeypatch, tmp_path):
    monkeypatch.setattr(probe_mod, "torch_section", _cuda_ok)
    env = {**_pod_env(), "AIVO_RUNPOD_API_KEY": "rpa_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123"}
    doc = run_probe(_runner(), env, tmp_path, host_role="pod", read_file=_read_file)
    assert doc["status"] == "FAIL" and doc["forbiddenEnvPresent"] == ["AIVO_RUNPOD_API_KEY"]
    assert "rpa_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123" not in json.dumps(doc)
    doc = run_probe(
        _runner(network_volume=False), _pod_env(), tmp_path, host_role="pod", read_file=_read_file
    )
    assert (
        doc["status"] == "HOLD" and "persistent-network-volume:not-mounted" in doc["statusReasons"]
    )


def test_qualify_pod_cli_is_blocked_here_and_refuses_a_traced_shell(tmp_path):
    out = tmp_path / "probe.json"
    assert qualify_pod.main(["--out", str(out), "--host-role", "local-rehearsal"]) == 2
    assert json.loads(out.read_text())["status"] == "BLOCKED_REAL_ENV"
    traced = subprocess.run(
        [
            sys.executable,
            str(REPO_ROOT / "infra/runpod/scripts/qualify_pod.py"),
            "--out",
            str(tmp_path / "t.json"),
        ],
        env={**os.environ, "SHELLOPTS": "xtrace"},
        capture_output=True,
        text=True,
        check=False,
    )
    assert traced.returncode == 4 and not (tmp_path / "t.json").exists()


# ── CC-02: Pod record redaction ──────────────────────────────────────


def _raw_pod():
    return {
        "id": "abcd1234efgh5678",
        "name": "aivo-ali-training-a100",
        "machineId": "mach-0011-zz",
        "desiredStatus": "RUNNING",
        "lastStatus": "RUNNING",
        "cloudType": "SECURE",
        "dataCenterId": "US-KS-2",
        "gpuTypeId": "NVIDIA A100 80GB PCIe",
        "gpuCount": 1,
        "imageName": f"ghcr.io/artpromedia/aivo-ali-training@{DIGEST_A}",
        "containerDiskInGb": 80,
        "volumeInGb": 500,
        "volumeMountPath": "/workspace",
        "networkVolumeId": "nv-77777abc",
        "costPerHr": 1.89,
        "ports": "22/tcp,8888/http",
        "sshPort": 22022,
        "publicIp": "203.0.113.10",
        "apiKey": "rpa_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123",
        "templateId": "tmpl-9999",
        "createdAt": "2026-09-01T10:00:00Z",
        "machine": {"gpuDisplayName": "A100 80GB", "gpuMemoryInGb": 80},
        "runtime": {
            "uptimeInSeconds": 1200,
            "gpus": [{"id": "GPU-12345678-aaaa", "gpuUtilPercent": 0}],
            "ports": [
                {
                    "ip": "203.0.113.10",
                    "isIpPublic": True,
                    "privatePort": 22,
                    "publicPort": 22022,
                    "type": "tcp",
                },
                {
                    "ip": "100.65.0.2",
                    "isIpPublic": False,
                    "privatePort": 8888,
                    "publicPort": 8888,
                    "type": "http",
                },
            ],
        },
        "env": {
            "AIVO_TRAINING_RECEIPT_KEY_V1": "{{ RUNPOD_SECRET_AIVO_TRAINING_RECEIPT_KEY_V1 }}",
            "HF_TOKEN": "hf_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123",
            "AIVO_PRINCIPAL": "aivo-model-training-rw",
            "AIVO_WORKLOAD": "training",
        },
    }


def test_redaction_strips_ids_ips_ports_keys_and_env_values():
    raw = _raw_pod()
    doc = redact_pod_record(raw, "private-evidence://runpod/aivo-ali-training-a100/pod-raw.json")
    text = json.dumps(doc)
    for planted in (
        "abcd1234efgh5678",
        "mach-0011-zz",
        "203.0.113.10",
        "100.65.0.2",
        "22022",
        "rpa_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123",
        "hf_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123",
        "nv-77777abc",
        "tmpl-9999",
        "GPU-12345678",
    ):
        assert planted not in text, planted
    assert doc["leakScan"] == {"outcome": "clean"}


def test_redaction_keeps_what_the_checklist_needs():
    raw = _raw_pod()
    template = json.loads((DEPLOYMENTS_DIR / "aivo-ali-training-a100.json").read_text())
    doc = redact_pod_record(raw, "private-evidence://runpod/x", template)
    assert doc["cloudType"] == "SECURE_CLOUD" and doc["dataCenterId"] == "US-KS-2"
    assert doc["gpu"] == {
        "typeId": "NVIDIA A100 80GB PCIe",
        "displayName": "A100 80GB",
        "count": 1,
        "vramGb": 80,
        "runtimeGpuCount": 1,
        "vcpuCount": None,
        "memoryInGb": None,
    }
    assert (
        doc["image"]["digest"] == DIGEST_A
        and doc["image"]["pinnedByDigest"]
        and not doc["image"]["tagOnlyReference"]
    )
    assert doc["storage"] == {
        "kind": "network-volume",
        "sizeGb": 500,
        "mountPath": "/workspace",
        "containerDiskGb": 80,
        "portable": True,
    }
    assert (
        doc["ports"]["count"] == 2
        and doc["ports"]["publicCount"] == 1
        and doc["ports"]["protocols"] == ["http", "tcp"]
    )
    assert "ssh-key" in doc["ports"]["authMethods"]
    assert (
        doc["spend"]["costPerHourUsd"] == 1.89
        and doc["spend"]["costCeilingUsdPerHour"] == 2.5
        and doc["spend"]["interruptible"] is False
    )
    assert doc["identity"]["secretNames"] == ["AIVO_TRAINING_RECEIPT_KEY_V1"]
    assert doc["identity"]["inlineSecretNamedEnv"] == ["HF_TOKEN"]
    assert doc["identity"]["principal"] == "aivo-model-training-rw"
    assert (
        doc["rawRecordSha256"] == canonical_sha256(raw)
        and doc["privateEvidenceRef"] == "private-evidence://runpod/x"
    )
    assert doc["state"]["uptimeSeconds"] == 1200 and doc["state"]["lastStatus"] == "RUNNING"


def test_redaction_refuses_when_a_stripped_value_survives():
    raw = _raw_pod()
    raw["name"] = raw["id"]  # the kept name equals the stripped id
    with pytest.raises(ValueError, match="redaction incomplete"):
        redact_pod_record(raw, "private-evidence://runpod/x")
    hits = redact_leak_scan({"note": "203.0.113.10"}, _raw_pod())
    assert "stripped-value-survived:$.publicIp" in hits and "ipv4-address-in-output" in hits
    tag_only = {**_raw_pod(), "imageName": "ghcr.io/artpromedia/aivo-ali-training:latest"}
    doc = redact_pod_record(tag_only, "private-evidence://runpod/x")
    assert doc["image"]["tagOnlyReference"] and doc["image"]["latestTag"]


def test_committed_template_env_values_survive_projection_but_credentials_never_do():
    """The pinned snapshotObjectKey is committed repo content: a plan receipt's
    projected spec may carry it (CC-03 pinning made every dual-model receipt
    withhold its projection otherwise). A credential smuggled under the same
    name is still stripped and still refused."""
    key = "snapshots/qwen3.5-35b-a3b-fp8/9d1823d2dee688a6b25e77009dc727688c44936e/x.json"
    raw = {"spec": {"env": {"AIVO_MODEL_SNAPSHOT_OBJECT_KEY": key, "AIVO_IDEMPOTENCY_KEY": "t-v1"}}}
    assert redact_leak_scan({"pod": {"spec": raw["spec"]}}, raw) == []
    smuggled = {"spec": {"env": {"AIVO_MODEL_SNAPSHOT_OBJECT_KEY": "hf_" + "A" * 30}}}
    hits = redact_leak_scan({"pod": {"spec": smuggled["spec"]}}, smuggled)
    assert any(h.startswith("stripped-value-survived:$.spec.env.AIVO_MODEL") for h in hits)


def test_redact_cli_round_trip(tmp_path):
    raw_path = tmp_path / "raw.json"
    raw_path.write_text(json.dumps({"pod": _raw_pod()}))
    out = tmp_path / "redacted.json"
    assert (
        redact_pod_record_cli.main(
            [
                "--input",
                str(raw_path),
                "--output",
                str(out),
                "--private-evidence-ref",
                "private-evidence://runpod/x",
            ]
        )
        == 0
    )
    doc = json.loads(out.read_text())
    assert doc["cloudType"] == "SECURE_CLOUD" and "abcd1234efgh5678" not in out.read_text()


# ── CC-02: storage persistence + object-store round trip ─────────────


def test_write_once_store_refuses_overwrite_and_accepts_identical_reput(tmp_path):
    probe = write_probe_object(tmp_path / "ckpt", size_bytes=4096)
    key = f"checkpoints/camp/run/step-0/{probe['sha256']}/{PROBE_FILENAME}"
    store = LocalDirArtifactStore(tmp_path / "store")
    assert store.put(key, probe_object_path(tmp_path / "ckpt", probe))["outcome"] == "stored"
    assert (
        store.put(key, probe_object_path(tmp_path / "ckpt", probe))["outcome"]
        == "already-present-identical"
    )
    other = tmp_path / "other.bin"
    other.write_bytes(b"different")
    with pytest.raises(StorageRefused, match="key-digest-mismatch"):
        store.put(key, other)
    with pytest.raises(StorageRefused, match="mutable-segment"):
        store.put(
            f"checkpoints/camp/run/step-0/{probe['sha256']}/latest",
            probe_object_path(tmp_path / "ckpt", probe),
        )
    with pytest.raises(StorageRefused, match="outside-immutable-layout"):
        store.put("scratch/probe.bin", probe_object_path(tmp_path / "ckpt", probe))


def test_serving_principal_cannot_write_or_read_training_data(tmp_path):
    probe = write_probe_object(tmp_path / "ckpt", size_bytes=1024)
    ro = LocalDirArtifactStore(tmp_path / "store", principal="aivo-model-inference-ro")
    with pytest.raises(StorageRefused, match="principal-may-not-write"):
        ro.put(
            f"adapters/aivo-ali-pedagogy-v0.1/{probe['sha256']}/adapter.safetensors",
            probe_object_path(tmp_path / "ckpt", probe),
        )
    with pytest.raises(StorageRefused, match="principal-may-not-read"):
        ro.get(f"released-shards/ds/{HEX64}/{probe['sha256']}/s.jsonl", tmp_path / "dl" / "s.jsonl")


def test_round_trip_into_a_clean_dir_verifies_the_digest(tmp_path):
    probe = write_probe_object(tmp_path / "ckpt", size_bytes=8192)
    key = f"checkpoints/camp/run/step-0/{probe['sha256']}/{PROBE_FILENAME}"
    record = round_trip(
        LocalDirArtifactStore(tmp_path / "store"),
        key,
        probe_object_path(tmp_path / "ckpt", probe),
        tmp_path / "clean",
    )
    assert record["outcome"] == "PASS" and record["get"]["sha256"] == probe["sha256"]
    dirty = tmp_path / "dirty"
    dirty.mkdir()
    (dirty / "stale").write_text("x")
    assert (
        round_trip(
            LocalDirArtifactStore(tmp_path / "store"),
            key,
            probe_object_path(tmp_path / "ckpt", probe),
            dirty,
        )["outcome"]
        == "FAIL"
    )


def test_get_refuses_a_tampered_stored_object(tmp_path):
    probe = write_probe_object(tmp_path / "ckpt", size_bytes=2048)
    key = f"checkpoints/camp/run/step-0/{probe['sha256']}/{PROBE_FILENAME}"
    store = LocalDirArtifactStore(tmp_path / "store")
    store.put(key, probe_object_path(tmp_path / "ckpt", probe))
    stored = tmp_path / "store" / key
    os.chmod(stored, 0o644)
    stored.write_bytes(b"\x00" * 2048)
    with pytest.raises(StorageRefused, match="downloaded-object-digest-mismatch"):
        store.get(key, tmp_path / "dl" / "obj.bin")
    assert not (tmp_path / "dl" / "obj.bin").exists()


def test_verifier_refuses_corrupted_truncated_and_wrong_digest_objects(tmp_path):
    probe = write_probe_object(tmp_path / "ckpt", size_bytes=4096)
    path = probe_object_path(tmp_path / "ckpt", probe)
    assert verify_probe_object(path, probe["sha256"], 4096) == []
    data = bytearray(path.read_bytes())
    data[100] ^= 0x01
    (tmp_path / "corrupt.bin").write_bytes(bytes(data))
    assert any(
        "sha256-mismatch" in i
        for i in verify_probe_object(tmp_path / "corrupt.bin", probe["sha256"], 4096)
    )
    (tmp_path / "trunc.bin").write_bytes(path.read_bytes()[:-1])
    issues = verify_probe_object(tmp_path / "trunc.bin", probe["sha256"], 4096)
    assert any("size-mismatch" in i for i in issues) and any("sha256-mismatch" in i for i in issues)
    assert verify_probe_object(path, "sha256:" + "f" * 64, 4096) == [
        "sha256-mismatch: object corrupted or not the object written"
    ]
    assert verify_probe_object(path, "latest", 4096) == [
        "wrong-digest-format: expected 64 hex characters"
    ]
    assert verify_probe_object(tmp_path / "missing.bin", probe["sha256"]) == [
        "missing-file:missing.bin"
    ]
    report = tamper_self_test(tmp_path / "selftest")
    assert report["outcome"] == "PASS" and all(report["checks"].values())


def test_restart_verification_needs_a_real_restart(tmp_path, monkeypatch):
    import aivo_runpod.storage as storage_mod

    monkeypatch.setattr(storage_mod, "read_boot_id", lambda: "boot-1")
    monkeypatch.setattr(storage_mod, "read_pid1_start", lambda: "1000")
    monkeypatch.setattr(storage_mod, "read_container_hostname", lambda: "host-a")
    write_probe_object(tmp_path / "ckpt", size_bytes=1024)
    assert restart_verification(tmp_path / "ckpt")["outcome"] == "HOLD"
    # A host-pinned container stop/start: SAME boot id, new PID 1 + hostname.
    monkeypatch.setattr(storage_mod, "read_pid1_start", lambda: "2000")
    monkeypatch.setattr(storage_mod, "read_container_hostname", lambda: "host-b")
    report = restart_verification(tmp_path / "ckpt")
    assert report["outcome"] == "PASS"
    assert report["instanceChanged"] is True and report["bootIdChanged"] is False
    # A host reboot alone still counts.
    monkeypatch.setattr(storage_mod, "read_pid1_start", lambda: "1000")
    monkeypatch.setattr(storage_mod, "read_container_hostname", lambda: "host-a")
    monkeypatch.setattr(storage_mod, "read_boot_id", lambda: "boot-2")
    assert restart_verification(tmp_path / "ckpt")["outcome"] == "PASS"
    (tmp_path / "ckpt" / PROBE_FILENAME).write_bytes(b"corrupt")
    assert restart_verification(tmp_path / "ckpt")["outcome"] == "FAIL"
    assert restart_verification(tmp_path / "nowhere")["outcome"] == "FAIL"


def test_restart_verification_legacy_state_without_instance_id_holds(tmp_path, monkeypatch):
    import aivo_runpod.storage as storage_mod

    monkeypatch.setattr(storage_mod, "read_boot_id", lambda: "boot-1")
    write_probe_object(tmp_path / "ckpt", size_bytes=1024)
    state_path = tmp_path / "ckpt" / PROBE_STATE_FILENAME
    state = json.loads(state_path.read_text(encoding="utf-8"))
    del state["instanceIdSha256"]
    state_path.write_text(json.dumps(state), encoding="utf-8")
    # Same boot id + no recorded instance: a fingerprint-algorithm change must
    # never masquerade as a restart.
    monkeypatch.setattr(storage_mod, "read_pid1_start", lambda: "9999")
    report = restart_verification(tmp_path / "ckpt")
    assert report["outcome"] == "HOLD" and "predates instance fingerprinting" in report["detail"]


def test_moosefs_fuse_mounts_classify_as_network_volume():
    assert probe_mod.classify_mount_source("fuse", "mfs#us-ks-2.example:9421") == "network-volume"
    assert probe_mod.classify_mount_source("fuse.mfs", "mfs#h:9421") == "network-volume"
    assert probe_mod.classify_mount_source("mfs", "anything") == "network-volume"
    assert probe_mod.classify_mount_source("fuse", "portal") == "unknown"
    assert probe_mod.classify_mount_source("overlay", "overlay") == "container-disk"


def test_s3_store_without_credentials_is_blocked_real_env(tmp_path, monkeypatch):
    for name in ("AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY", "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY"):
        monkeypatch.delenv(name, raising=False)
    probe = write_probe_object(tmp_path / "ckpt", size_bytes=1024)
    key = f"checkpoints/camp/run/step-0/{probe['sha256']}/{PROBE_FILENAME}"
    record = round_trip(
        S3ArtifactStore("aivo-model-artifacts"),
        key,
        probe_object_path(tmp_path / "ckpt", probe),
        tmp_path / "clean",
    )
    assert (
        record["outcome"] == "BLOCKED_REAL_ENV"
        and "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY" in record["issues"][0]
    )
    from aivo_runpod.cache_sync import ObjectStoreUnavailable

    with pytest.raises(ObjectStoreUnavailable, match="principal-has-no-object-store-credential"):
        S3ArtifactStore("b", principal="aivo-receipt-signing").exists(key)


def test_provider_rejection_is_a_refusal_receipt_never_a_traceback(tmp_path, monkeypatch):
    """A revoked/expired key must FAIL with a receipt (drill 2026-09-09: the
    provider's SignatureDoesNotMatch escaped as an S3UploadFailedError
    traceback); an unreachable endpoint stays BLOCKED_REAL_ENV."""
    from aivo_runpod.cache_sync import ObjectStoreUnavailable

    rejected = type("S3UploadFailedError", (Exception,), {})("signature does not match")
    err = S3ArtifactStore._provider_error(rejected, "put", "checkpoints/x")
    assert isinstance(err, StorageRefused) and "provider-refused:put" in str(err)
    unreachable = type("EndpointConnectionError", (Exception,), {})("no route")
    assert isinstance(
        S3ArtifactStore._provider_error(unreachable, "get", "k"), ObjectStoreUnavailable
    )
    # end-to-end: a rejecting client yields a FAIL round-trip record. C03:
    # the revoked key is refused at the HEAD (403 SignatureDoesNotMatch is a
    # refusal, never "absent"), so nothing is ever uploaded over it.
    for name in ("AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY", "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY"):
        monkeypatch.setenv(name, "revoked-drill-value")
    probe = write_probe_object(tmp_path / "ckpt", size_bytes=1024)
    key = f"checkpoints/camp/run/step-0/{probe['sha256']}/{PROBE_FILENAME}"
    denied = type("ClientError", (Exception,), {})("signature does not match")
    denied.response = {
        "Error": {"Code": "SignatureDoesNotMatch"},
        "ResponseMetadata": {"HTTPStatusCode": 403},
    }

    class _RejectingClient:
        uploads = 0

        def head_object(self, **_):
            raise denied

        def upload_file(self, *_, **__):
            _RejectingClient.uploads += 1
            raise rejected

        def put_object(self, **_):
            _RejectingClient.uploads += 1
            raise rejected

    store = S3ArtifactStore("aivo-model-artifacts")
    monkeypatch.setattr(S3ArtifactStore, "_client", lambda self: _RejectingClient())
    record = round_trip(store, key, probe_object_path(tmp_path / "ckpt", probe), tmp_path / "clean")
    assert record["outcome"] == "FAIL"
    assert any("provider-refused:head" in issue for issue in record["issues"])
    assert _RejectingClient.uploads == 0, "a refused HEAD never leads to an upload"


def test_storage_cli_phases_and_host_role_rule(tmp_path):
    ckpt, out = tmp_path / "ckpt", tmp_path / "storage.json"
    args = [
        "--checkpoint-dir",
        str(ckpt),
        "--out",
        str(out),
        "--local-store-root",
        str(tmp_path / "store"),
    ]
    assert storage_persistence_test.main(["--phase", "write", *args, "--host-role", "pod"]) == 3
    assert json.loads(out.read_text())["status"] == "HOLD"
    assert (
        storage_persistence_test.main(["--phase", "round-trip", *args, "--host-role", "pod"]) == 0
    )
    assert json.loads(out.read_text())["status"] == "PASS"
    assert (
        storage_persistence_test.main(
            ["--phase", "round-trip", *args, "--host-role", "local-rehearsal"]
        )
        == 2
    )
    doc = json.loads(out.read_text())
    assert doc["status"] == "BLOCKED_REAL_ENV" and doc["detail"].startswith(
        "local rehearsal measured"
    )
    assert storage_persistence_test.main(["--phase", "all", *args, "--host-role", "pod"]) == 3
    doc = json.loads(out.read_text())
    assert doc["phaseStatuses"] == {
        "write": "HOLD",
        "self-test": "PASS",
        "round-trip": "PASS",
    }
    # machine paths are never evidence: a non-mount checkpoint dir is masked
    # everywhere (record, command, phase records) even on a Pod
    text = out.read_text()
    assert str(ckpt) not in text and doc["checkpointDir"] == "<checkpoint-dir>"
    assert (
        doc["phases"]["write"]["object"] == PROBE_FILENAME and "path" not in doc["phases"]["write"]
    )
    # post-restart re-proves the §9e sections in the SAME record it rewrites
    assert (
        storage_persistence_test.main(["--phase", "post-restart", *args, "--host-role", "pod"]) == 3
    )
    doc = json.loads(out.read_text())
    assert set(doc["phaseStatuses"]) == {"post-restart", "self-test", "round-trip"}
    assert doc["phaseStatuses"]["self-test"] == "PASS"
    assert doc["phaseStatuses"]["round-trip"] == "PASS"
    assert evidence_path("/workspace/checkpoints", "pod") == "/workspace/checkpoints"
    assert evidence_path("/workspace/checkpoints", "local-rehearsal") == "<checkpoint-dir>"
    assert evidence_path("/workspaces/x", "pod") == "<checkpoint-dir>"
    assert evidence_path(str(ckpt), "pod") == "<checkpoint-dir>"


# ── CC-02 / CC-03: image digest + supply-chain posture ───────────────


def _tool_runner(outputs):
    def run(argv):
        return outputs.get(argv[0], CommandResult(127, "", "not-found"))

    return run


TRAINING_REPO = "ghcr.io/artpromedia/aivo-ali-training"


def test_image_resolution_refuses_latest_and_blocks_without_tools():
    assert resolve_image_digest(f"{TRAINING_REPO}:latest", _tool_runner({}))["status"] == "FAIL"
    blocked = resolve_image_digest(TRAINING_REPO, _tool_runner({}))
    assert blocked["status"] == "BLOCKED_REAL_ENV" and blocked["digest"] is None
    assert blocked["referencePinned"] is False
    assert any("reference-not-digest-pinned" in r for r in blocked["reasons"])
    assert [c.split()[0] for c in blocked["operatorCommands"]] == ["crane", "skopeo", "docker"]
    pinned_blocked = resolve_image_digest(f"{TRAINING_REPO}@{DIGEST_A}", _tool_runner({}))
    assert pinned_blocked["status"] == "BLOCKED_REAL_ENV" and pinned_blocked["referencePinned"]
    assert any("unconfirmed against the registry" in r for r in pinned_blocked["reasons"])


def test_image_resolution_passes_only_a_pinned_reference_the_registry_confirms():
    ok = resolve_image_digest(
        f"{TRAINING_REPO}@{DIGEST_A}", _tool_runner({"crane": CommandResult(0, DIGEST_A + "\n")})
    )
    assert ok["status"] == "PASS" and ok["digest"] == DIGEST_A and ok["method"] == "crane"
    assert ok["referenceDigest"] == DIGEST_A and ok["referencePinned"] is True
    mismatch = resolve_image_digest(
        f"{TRAINING_REPO}@{DIGEST_A}", _tool_runner({"skopeo": CommandResult(0, DIGEST_B)})
    )
    assert mismatch["status"] == "FAIL" and "reference-digest-mismatch" in mismatch["reasons"][0]
    garbage = resolve_image_digest(
        f"{TRAINING_REPO}@{DIGEST_A}", _tool_runner({"crane": CommandResult(0, "not a digest")})
    )
    assert garbage["status"] == "FAIL"


@pytest.mark.parametrize(
    "ref",
    [TRAINING_REPO, f"{TRAINING_REPO}:v1", f"{TRAINING_REPO}:sha-1118c73a3d20"],
)
def test_image_gate_is_fail_closed_on_a_mutable_reference_even_when_the_registry_answers(ref):
    """Planted defect: the bare-repository default and a tag both resolve to
    SOME digest today; that digest is recorded for the operator but the
    gate is HOLD, never PASS — a mutable reference proves nothing about
    what the Pod runs."""
    assert not is_digest_pinned(ref)
    resolved = resolve_image_digest(ref, _tool_runner({"crane": CommandResult(0, DIGEST_A)}))
    assert resolved["status"] == "HOLD" and resolved["digest"] == DIGEST_A
    assert resolved["referencePinned"] is False and resolved["referenceDigest"] is None
    assert "reference-not-digest-pinned" in resolved["reasons"][0]
    assert f"{TRAINING_REPO}@{DIGEST_A}" in resolved["reasons"][0]
    assert is_digest_pinned(f"{TRAINING_REPO}@{DIGEST_A}")
    assert not is_digest_pinned(f"{TRAINING_REPO}@sha256:abc") and not is_digest_pinned("")


def _control_plane_record(measured: bool, digest: str | None) -> dict:
    return {
        "step": "control-plane",
        "status": "PASS" if measured else "BLOCKED_REAL_ENV",
        "measured": measured,
        "liveFields": {"image": {"digest": digest, "pinnedByDigest": bool(digest)}}
        if measured
        else {"image": None},
    }


def test_pod_record_cross_check_requires_a_measured_matching_digest():
    pinned = resolve_image_digest(
        f"{TRAINING_REPO}@{DIGEST_A}", _tool_runner({"crane": CommandResult(0, DIGEST_A)})
    )
    assert pod_record_cross_check(pinned, None)["status"] == "BLOCKED_REAL_ENV"
    assert pod_record_cross_check(pinned, _control_plane_record(False, None))["status"] == (
        "BLOCKED_REAL_ENV"
    )
    tag_only_pod = pod_record_cross_check(pinned, _control_plane_record(True, None))
    assert (
        tag_only_pod["status"] == "FAIL" and "pod-image-not-digest-pinned" in tag_only_pod["detail"]
    )
    other = pod_record_cross_check(pinned, _control_plane_record(True, DIGEST_B))
    assert other["status"] == "FAIL" and "pod-image-digest-mismatch" in other["detail"]
    same = pod_record_cross_check(pinned, _control_plane_record(True, DIGEST_A))
    assert same["status"] == "PASS" and same["podImageDigest"] == DIGEST_A
    unpinned = resolve_image_digest(
        TRAINING_REPO, _tool_runner({"crane": CommandResult(0, DIGEST_A)})
    )
    hold = pod_record_cross_check(unpinned, _control_plane_record(True, DIGEST_A))
    assert hold["status"] == "HOLD" and "reference-not-digest-pinned" in hold["detail"]


def _complete_supply_chain_record(tmp_path):
    doc = json.loads(
        (REPO_ROOT / "infra" / "k8s" / "model-serving" / "supply-chain-record.json").read_text()
    )
    image = doc["trainingImage"]
    image["imageDigest"] = DIGEST_A
    image["baseImage"]["digest"] = DIGEST_B
    for att in ("sbom", "vulnerabilityScan", "provenance"):
        image["attestations"][att]["digest"] = "sha256:" + HEX64
    image["attestations"]["signature"]["identity"] = "https://github.com/artpromedia/x"
    path = tmp_path / "supply-chain-record.json"
    path.write_text(json.dumps(doc))
    return path


def test_resolve_image_cli_passes_only_when_reference_registry_and_pod_agree(tmp_path, monkeypatch):
    """The CLI on a Pod: PASS needs pinned ref == registry == running Pod
    image AND a complete supply-chain record; the bare default, a
    mismatching Pod, or an unmeasured Pod record cannot pass."""
    monkeypatch.setattr(
        resolve_image_digest_cli,
        "subprocess_runner",
        _tool_runner({"crane": CommandResult(0, DIGEST_A + "\n")}),
    )
    chain = _complete_supply_chain_record(tmp_path)
    # The committed Dockerfile is the buildable one (reviewed base digest,
    # posture PASS); its all-zero PLACEHOLDER variant is derived from it and
    # must stay HOLD by itself (see the posture test).
    dockerfile = DOCKERFILE
    placeholder_dockerfile = tmp_path / "Dockerfile.placeholder"
    placeholder_dockerfile.write_text(with_placeholder_base(DOCKERFILE.read_text(encoding="utf-8")))
    out, pod_record = tmp_path / "image.json", tmp_path / "pod.json"

    def run(ref, record, dockerfile_path=dockerfile):
        pod_record.write_text(json.dumps(record))
        rc = resolve_image_digest_cli.main(
            [
                "--ref",
                ref,
                "--out",
                str(out),
                "--pod-record",
                str(pod_record),
                "--supply-chain-record",
                str(chain),
                "--dockerfile",
                str(dockerfile_path),
                "--host-role",
                "pod",
            ]
        )
        return rc, json.loads(out.read_text())

    rc, doc = run(f"{TRAINING_REPO}@{DIGEST_A}", _control_plane_record(True, DIGEST_A))
    assert rc == 0 and doc["status"] == "PASS" and doc["podRecordCrossCheck"]["status"] == "PASS"
    assert doc["referencePinned"] is True and doc["resolution"]["digest"] == DIGEST_A
    assert doc["dockerfilePostureStatus"] == "PASS" and doc["dockerfilePostureIssues"] == []
    # the SAME all-green inputs with the placeholder-base Dockerfile are HOLD, not PASS
    rc, doc = run(
        f"{TRAINING_REPO}@{DIGEST_A}", _control_plane_record(True, DIGEST_A), placeholder_dockerfile
    )
    assert rc == 3 and doc["status"] == "HOLD"
    assert doc["dockerfilePostureStatus"] == "HOLD"
    assert doc["dockerfilePostureIssues"] == ["base-image-placeholder-digest"]
    assert "dockerfile-posture:HOLD base-image-placeholder-digest" in doc["detail"]
    rc, doc = run(TRAINING_REPO, _control_plane_record(True, DIGEST_A))
    assert rc == 3 and doc["status"] == "HOLD" and doc["referencePinned"] is False
    rc, doc = run(f"{TRAINING_REPO}@{DIGEST_A}", _control_plane_record(True, DIGEST_B))
    assert rc == 1 and doc["status"] == "FAIL" and "pod-image-digest-mismatch" in doc["detail"]
    rc, doc = run(f"{TRAINING_REPO}@{DIGEST_A}", _control_plane_record(False, None))
    assert rc == 2 and doc["status"] == "BLOCKED_REAL_ENV"
    # the same all-green inputs off-Pod are never PASS
    pod_record.write_text(json.dumps(_control_plane_record(True, DIGEST_A)))
    rc = resolve_image_digest_cli.main(
        [
            "--ref",
            f"{TRAINING_REPO}@{DIGEST_A}",
            "--out",
            str(out),
            "--pod-record",
            str(pod_record),
            "--supply-chain-record",
            str(chain),
            "--dockerfile",
            str(dockerfile),
            "--host-role",
            "local-rehearsal",
        ]
    )
    assert rc == 2 and json.loads(out.read_text())["status"] == "BLOCKED_REAL_ENV"


def test_training_dockerfile_posture_holds_and_planted_defects_are_caught():
    text = DOCKERFILE.read_text(encoding="utf-8")
    # The committed Dockerfile pins the REVIEWED base digest (never the
    # all-zero placeholder, never a tag): posture is clean, PASS.
    base_hex = committed_base_digest_hex(text)
    assert base_hex != "0" * 64 and base_hex != HEX64
    assert dockerfile_posture(text) == [] and posture_status([]) == "PASS"
    # Reverting to the placeholder (an image that cannot be built) is the
    # pre-review state: its ONLY issue is the placeholder digest — HOLD,
    # never clean, never FAIL.
    placeholder = with_placeholder_base(text)
    assert dockerfile_posture(placeholder) == ["base-image-placeholder-digest"]
    assert posture_status(dockerfile_posture(placeholder)) == "HOLD"
    assert posture_status(["base-image-placeholder-digest", "runtime-user-not-10001"]) == "FAIL"
    assert (
        "USER 10001:10001" in text
        and "HF_HUB_OFFLINE=1" in text
        and "AIVO_TRUST_REMOTE_CODE=0" in text
    )
    assert not re.search(r"^EXPOSE", text, re.M) and "ml/requirements-adaptation.txt" in text
    assert "latest-base-image-tag" in dockerfile_posture(
        text.replace("@sha256:" + base_hex, ":latest", 1)
    )
    assert "base-image-not-pinned-by-digest" in dockerfile_posture(
        text.replace("@sha256:" + base_hex, ":2.8.0-cuda12.8-cudnn9-runtime", 1)
    )
    assert "runtime-user-not-10001" in dockerfile_posture(
        text.replace("USER 10001:10001", "USER root")
    )
    assert "ssh-daemon-in-runtime-layer" in dockerfile_posture(
        text + "\nRUN apt-get install -y openssh-server\n"
    )
    assert "dependency-from-mutable-branch" in dockerfile_posture(
        text + "\nRUN pip install git+https://x/y@main\n"
    )
    assert "trust-remote-code-not-disabled" in dockerfile_posture(
        text.replace("AIVO_TRUST_REMOTE_CODE=0", "AIVO_TRUST_REMOTE_CODE=1")
    )


def test_resolve_image_cli_records_blocked_real_env_here(tmp_path):
    out = tmp_path / "image.json"
    assert (
        resolve_image_digest_cli.main(
            [
                "--ref",
                "ghcr.io/artpromedia/aivo-ali-training",
                "--out",
                str(out),
                "--host-role",
                "local-rehearsal",
            ]
        )
        == 2
    )
    doc = json.loads(out.read_text())
    assert doc["status"] == "BLOCKED_REAL_ENV"
    # posture is the one leg that CAN be measured off-Pod: clean on the
    # committed Dockerfile, and never enough on its own to lift the verdict
    assert doc["dockerfilePostureIssues"] == []
    assert doc["dockerfilePostureStatus"] == "PASS"
    # the supply-chain record is FILLED since the signed CC-03 build; the
    # verdict stays BLOCKED_REAL_ENV off-Pod (registry + pod record legs)
    assert doc["supplyChainRecord"]["status"] == "PASS"
    assert doc["supplyChainRecord"]["missing"] == []
    assert doc["podRecordCrossCheck"]["status"] == "BLOCKED_REAL_ENV"
    assert "no control-plane record" in doc["podRecordCrossCheck"]["detail"]
    assert (
        resolve_image_digest_cli.main(
            ["--ref", "ghcr.io/artpromedia/aivo-ali-training:latest", "--out", str(out)]
        )
        == 1
    )


# ── CC-02: qualification decision rule + records ─────────────────────


def test_step_records_never_pass_off_pod_and_are_signed_when_a_key_exists(monkeypatch):
    local = step_record("probe", "PASS", "measured", "cmd", "local-rehearsal")
    assert local["status"] == "BLOCKED_REAL_ENV"
    pod = step_record("probe", "PASS", "measured", "cmd", "pod")
    assert pod["status"] == "PASS" and pod["checklistSection"] == "§3"
    with pytest.raises(ValueError):
        step_record("probe", "GREEN", "", "", "pod")
    signed = sign_if_possible(pod, "test")
    assert signed["signature"]["alg"] == "hmac-sha256"
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1")
    assert sign_if_possible(pod, "test")["signature"] is None


def test_decision_rule_matches_the_checklist(tmp_path):
    all_pass = {step: {"status": "PASS"} for step, _, _, _ in STEPS}
    assert decide(all_pass, "pod") == ("PASS", [])
    assert decide(all_pass, "local-rehearsal")[0] == "BLOCKED_REAL_ENV"
    one_fail = {**all_pass, "capacity": {"status": "FAIL"}}
    assert decide(one_fail, "pod")[0] == "FAIL"
    blocked = {**all_pass, "smoke": {"status": "BLOCKED_REAL_ENV"}}
    assert decide(blocked, "pod")[0] == "BLOCKED_REAL_ENV"
    missing = dict(all_pass)
    del missing["cost"]
    assert decide(missing, "pod") == ("HOLD", ["cost:not-run"])


def test_summary_and_checklist_render_from_records(tmp_path):
    for step, _, filename, _ in STEPS[:3]:
        (tmp_path / filename).write_text(
            json.dumps(step_record(step, "BLOCKED_REAL_ENV", "no pod", "cmd", "local-rehearsal"))
        )
    summary = build_summary(tmp_path, "local-rehearsal", "1118c73", "2026-09-01T00:00:00Z", None)
    assert (
        summary["decision"] == "BLOCKED_REAL_ENV" and summary["productionInferenceReady"] is False
    )
    gate = next(g for g in summary["gates"] if g["gate"] == "Production inference readiness")
    assert gate["status"] == "NOT_APPLICABLE"
    md = render_checklist_markdown(summary, {})
    assert (
        "| Capacity probe | VERIFIED_FIT |" in md
        and "`BLOCKED_REAL_ENV`" in md
        and "NOT_APPLICABLE" in md
    )
    # A step with no record gets the ORCHESTRATOR's fallback command — a
    # bash script invocation, never `python3 …/run_pod_qualification.sh`.
    import qualification_steps

    fallback = {
        step: f"bash infra/runpod/scripts/run_pod_qualification.sh --steps {step}"
        for step, _, _, _ in STEPS
    }
    md = render_checklist_markdown(summary, fallback)
    cost_row = next(line for line in md.splitlines() if line.startswith("| cost |"))
    assert "`bash infra/runpod/scripts/run_pod_qualification.sh --steps cost`" in cost_row
    assert "python3 infra/runpod/scripts/run_pod_qualification.sh" not in md
    assert "python3 infra/runpod/scripts/run_pod_qualification.sh" not in Path(
        qualification_steps.__file__
    ).read_text(encoding="utf-8")


# ── CC-03: declared policy + supply-chain record agree with the code ──


def _policy():
    return json.loads(
        (REPO_ROOT / "infra/k8s/model-serving/object-storage-policy.json").read_text()
    )


def test_object_storage_policy_matches_the_enforced_identity_model():
    assert validate_object_storage_policy(_policy()) == []


def test_object_storage_policy_planted_defects_are_detected():
    policy = _policy()
    serving = policy["authoritativeStore"]["separateIdentities"]["principals"][
        "aivo-model-inference-ro"
    ]
    serving["permissions"].append("s3:PutObject")
    assert any(
        "write-permission-on-read-only-principal" in i
        for i in validate_object_storage_policy(policy)
    )
    policy = _policy()
    policy["authoritativeStore"]["separateIdentities"]["principals"]["aivo-model-inference-ro"][
        "secretNames"
    ] = ["AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY"]
    issues = validate_object_storage_policy(policy)
    assert any("secret-shared-across-principals" in i for i in issues) and any(
        "secret-names-drift" in i for i in issues
    )
    policy = _policy()
    policy["authoritativeStore"]["objectKeyLayout"]["adapters"]["writeOnce"] = False
    assert any("not-write-once:adapters" in i for i in validate_object_storage_policy(policy))
    policy = _policy()
    del policy["authoritativeStore"]["objectKeyLayout"]["checkpoints"]
    assert "policy-missing-object-class:checkpoints" in validate_object_storage_policy(policy)


def test_supply_chain_record_is_honest_about_the_training_image():
    record = json.loads(
        (REPO_ROOT / "infra/k8s/model-serving/supply-chain-record.json").read_text()
    )
    training = record["trainingImage"]
    assert training["dockerfile"] == "docker/Dockerfile.ali-training"
    # the REAL signed build (run 34761051111, adaptation floor PASS, 0 High): digest pinned, attestations bound
    assert training["imageDigest"] == (
        "sha256:1b69c7afa48f8318a2c5dc6b5c447efb569b984ebd135dff5b9794676742756c"
    )
    assert training["sourceCommit"] and training["buildTimestamp"]
    # The base is the REVIEWED digest — the same value the committed
    # Dockerfile ARG pins (3605d41b) — never a tag, never the placeholder.
    assert training["baseImage"]["pinnedByDigest"] is True
    assert training["baseImage"]["digest"] == "sha256:" + committed_base_digest_hex(
        DOCKERFILE.read_text(encoding="utf-8")
    )
    assert all(a["required"] for a in training["attestations"].values())
    assert all(
        a.get("digest", a.get("identity")) is not None for a in training["attestations"].values()
    )
    assert training["status"].startswith("BUILT")
    assert (
        training["runtimePosture"]["trustRemoteCode"] is False
        and training["runtimePosture"]["exposedPorts"] == []
    )
    for rel in record["linkage"]["evidence"]:
        assert (REPO_ROOT / rel).is_file(), rel


# ── CC-02: the orchestrating shell script ────────────────────────────


def test_shell_script_refuses_a_traced_shell(tmp_path):
    traced = subprocess.run(
        ["bash", "-x", str(SCRIPT), "--out", str(tmp_path / "out")],
        capture_output=True,
        text=True,
        check=False,
    )
    assert traced.returncode == 4 and "refused" in traced.stderr
    assert not (tmp_path / "out").exists()


def test_repo_tests_records_why_unselected_gates_were_not_run(tmp_path):
    import qualification_steps

    out = tmp_path / "repo.json"
    rc = qualification_steps.main(
        [
            "repo-tests",
            "--out",
            str(out),
            "--host-role",
            "local-rehearsal",
            "--only",
            "truth-gate",
            "--skip-reason",
            "mypy fails on another mission's untracked file",
        ]
    )
    doc = json.loads(out.read_text())
    for gate in ("pytest", "ruff", "mypy"):
        assert doc["results"][gate] == {
            "status": "HOLD",
            "detail": "not selected in this invocation: mypy fails on another mission's untracked file",
        }
    if shutil.which("node") is None:
        # The training image ships no node: the selected gates are recorded as
        # BLOCKED_REAL_ENV naming the missing tool (never PASS), which outranks
        # the unselected gates' HOLD.
        assert rc == 2 and doc["status"] == "BLOCKED_REAL_ENV"
        for gate in ("truth-gate", "manifests-gate"):
            assert doc["results"][gate]["status"] == "BLOCKED_REAL_ENV"
            assert doc["results"][gate]["detail"] == "tool not found: node"
    else:
        assert rc == 3 and doc["status"] == "HOLD"
        assert doc["results"]["truth-gate"]["status"] == "PASS"


def test_shell_script_refuses_an_unpinned_image_reference_on_a_pod(tmp_path):
    """Planted defect: the bare-repository default --image-ref must never
    reach the image step on a Pod (exit 4 before anything is written)."""
    for argv in ([], ["--image-ref", "ghcr.io/artpromedia/aivo-ali-training:v1"]):
        run = subprocess.run(
            [
                "bash",
                str(SCRIPT),
                "--out",
                str(tmp_path / "out"),
                "--host-role",
                "pod",
                "--steps",
                "image",
                *argv,
            ],
            capture_output=True,
            text=True,
            check=False,
            cwd=REPO_ROOT,
        )
        assert run.returncode == 4 and "digest-pinned" in run.stderr, run.stderr
        assert not (tmp_path / "out").exists()


def test_shell_script_halts_on_fail_and_records_where(tmp_path):
    out = tmp_path / "out"
    run = subprocess.run(
        [
            "bash",
            str(SCRIPT),
            "--out",
            str(out),
            "--host-role",
            "local-rehearsal",
            "--steps",
            "image,security",
            "--image-ref",
            "ghcr.io/artpromedia/aivo-ali-training:latest",
        ],
        capture_output=True,
        text=True,
        check=False,
        cwd=REPO_ROOT,
    )
    assert run.returncode == 1, run.stdout + run.stderr
    summary = json.loads((out / "qualification-summary.json").read_text())
    assert summary["haltedAtStep"] == "image" and summary["decision"] == "FAIL"
    assert not (out / "security-identity-checks.json").exists()


def test_shell_script_runs_every_offline_step_and_never_passes_locally(tmp_path):
    out = tmp_path / "out"
    steps = "control-plane,probe,storage,image,capacity,dry-run,smoke,recovery,security,cost"
    export = tmp_path / "billing.json"
    export.write_text(json.dumps(_billing_export()))
    run = subprocess.run(
        [
            "bash",
            str(SCRIPT),
            "--out",
            str(out),
            "--host-role",
            "local-rehearsal",
            "--steps",
            steps,
            "--checkpoint-dir",
            str(tmp_path / "ckpt"),
            "--local-store-root",
            str(tmp_path / "store"),
            "--billing-export",
            str(export),
        ],
        capture_output=True,
        text=True,
        check=False,
        cwd=REPO_ROOT,
    )
    assert run.returncode == 2, run.stdout + run.stderr
    summary = json.loads((out / "qualification-summary.json").read_text())
    assert summary["decision"] == "BLOCKED_REAL_ENV" and summary["haltedAtStep"] is None
    assert (out / "security-cost-checklist.md").is_file()
    for step, _, filename, _ in STEPS:
        if step == "repo-tests":
            assert summary["steps"][step]["status"] == "HOLD"
            continue
        doc = json.loads((out / filename).read_text())
        assert doc["status"] in ("BLOCKED_REAL_ENV", "HOLD"), (step, doc["status"], doc["detail"])
        assert doc["hostRole"] == "local-rehearsal" and doc["command"]
    capacity = json.loads((out / "capacity-probe.json").read_text())
    assert capacity["verifiedFit"] is False and capacity["estimatedOnly"] is True
    # BLOCKED_REAL_ENV on a CPU host; a real VERIFIED_FIT beside an accelerator
    # (the qualification Pod runs this suite) — neither lifts a rehearsal above
    # the HOLD / BLOCKED_REAL_ENV asserted for every step record above.
    assert capacity["probeReport"]["allocationTest"]["outcome"] in (
        "BLOCKED_REAL_ENV",
        "VERIFIED_FIT",
    )
    text = "".join(p.read_text() for p in out.glob("*.json"))
    assert "test-key-cc03" not in text
    # the rehearsal checkpoint directory (a machine path) is nowhere in the bundle
    assert str(tmp_path / "ckpt") not in text
    image = json.loads((out / "image-supply-chain.json").read_text())
    assert image["referencePinned"] is False
    assert image["podRecordCrossCheck"]["status"] == "BLOCKED_REAL_ENV"
    probe = json.loads((out / "environment-probe.redacted.json").read_text())
    assert "scannedEnvNames" not in probe["leakScan"] and "GH_TOKEN" not in text
    # §9 executed off-Pod: measured, labelled, never PASS; no host inventory
    security = json.loads((out / "security-identity-checks.json").read_text())
    assert security["podChecksStatus"] == "BLOCKED_REAL_ENV"
    assert security["podChecks"]["outboundDenyByDefault"]["probes"] == []
    assert isinstance(security["podChecks"]["listeningPorts"]["listeners"], str)
    assert isinstance(security["podChecks"]["secretReferences"]["foreignSecretNamedNames"], str)
    # §10: the export was consumed through the orchestrator; smoke metrics are
    # still absent (no campaign), so the step stays honestly BLOCKED_REAL_ENV
    cost = json.loads((out / "cost-lifecycle-evidence.json").read_text())
    assert cost["billingExportState"] == "supplied" and cost["measured"]["hourlyPodCostUsd"] == 1.89
    assert cost["missing"] == [
        "startupModelLoadSeconds",
        "idleVsTrainingUtilization",
        "tokensExamplesStepsPerSecond",
    ]
    assert (
        "python3 infra/runpod/scripts/run_pod_qualification.sh"
        not in (out / "security-cost-checklist.md").read_text()
    )


def test_redaction_never_confuses_a_port_with_a_timestamp(monkeypatch):
    """Regression: the leak scan once matched privatePort 22 against the
    ':22:' of redactedAt, refusing a correct redaction whenever the clock
    hit :22. Numeric stripped values compare against numeric leaves only."""
    from aivo_runpod import redact as redact_mod

    monkeypatch.setattr(redact_mod, "_now", lambda: "2026-09-01T22:22:22Z")
    raw = {
        "id": "podid12345",
        "name": "x",
        "ports": "22/tcp",
        "runtime": {
            "ports": [
                {
                    "ip": "203.0.113.5",
                    "isIpPublic": True,
                    "privatePort": 22,
                    "publicPort": 22,
                    "type": "tcp",
                }
            ]
        },
    }
    doc = redact_pod_record(raw, "private-evidence://x")
    assert doc["redactedAt"] == "2026-09-01T22:22:22Z" and doc["ports"]["count"] == 1
    # but a port number surviving as a NUMERIC leaf is still caught
    assert redact_leak_scan({"exposedPort": 22}, raw) == [
        "stripped-value-survived:$.runtime.ports[0].privatePort",
        "stripped-value-survived:$.runtime.ports[0].publicPort",
    ]


# ── CC-02 review fixes: verifiable signatures, executed §9/§10, private receipts ──


def _body(doc):
    return {k: v for k, v in doc.items() if k != "signature"}


def test_probe_step_and_summary_signatures_verify(tmp_path):
    """Review P1: the probe was signed BEFORE write_probe appended `leakScan`,
    so the signature on every written environment-probe.redacted.json never
    verified. Every written record — probe, step record, summary — must
    verify over its body minus `signature`, and a tampered block must not."""
    import qualification_steps
    from aivo_runpod.qualification import write_record

    from aivo_ml.acquisition.receipts import verify_document_signature

    probe_path = tmp_path / "environment-probe.redacted.json"
    assert qualify_pod.main(["--out", str(probe_path), "--host-role", "local-rehearsal"]) == 2
    probe = json.loads(probe_path.read_text())
    assert probe["signature"]["alg"] == "hmac-sha256" and probe["leakScan"]["outcome"] == "clean"
    assert verify_document_signature(_body(probe), probe["signature"]) == []
    tampered = json.loads(probe_path.read_text())
    tampered["leakScan"]["outcome"] = "dirty"
    assert verify_document_signature(_body(tampered), tampered["signature"]) == [
        "payload-digest-mismatch",
        "signature-mismatch",
    ]
    # the library path used by qualify_pod: leak_checked is idempotent, so the
    # guard scan inside write_probe adds nothing after signing
    checked = probe_mod.leak_checked({"kind": "x", "value": 1}, {"HOME": "/h"})
    assert "leakScan" in checked and probe_mod.leak_checked(checked, {"HOME": "/h"}) is checked

    step_path = write_record(
        tmp_path,
        "cost-lifecycle-evidence.json",
        step_record("cost", "BLOCKED_REAL_ENV", "no export", "cmd", "local-rehearsal"),
        "test",
    )
    step = json.loads(step_path.read_text())
    assert verify_document_signature(_body(step), step["signature"]) == []

    assert (
        qualification_steps.main(
            [
                "summary",
                "--evidence-dir",
                str(tmp_path),
                "--host-role",
                "local-rehearsal",
                "--base-sha",
                "1118c73",
                "--started-at",
                "2026-09-01T00:00:00Z",
            ]
        )
        == 2
    )
    summary = json.loads((tmp_path / "qualification-summary.json").read_text())
    assert verify_document_signature(_body(summary), summary["signature"]) == []


# /proc/net/tcp rows: 127.0.0.1:5432 LISTEN · 0.0.0.0:8888 LISTEN · 10.0.0.5:22 LISTEN ·
# an ESTABLISHED row (ignored). tcp6: [::1]:8080 · [::]:22 · [::ffff:127.0.0.1]:9999.
_TCP_HDR = "  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode\n"
_TCP_TAIL = (
    " 00000000:00000000 00:00000000 00000000     0        0 1 1 0000000000000000 100 0 0 10 0\n"
)
PROC_TCP_CLEAN = _TCP_HDR + "   0: 0100007F:1538 00000000:0000 0A" + _TCP_TAIL
PROC_TCP_PLANTED = (
    PROC_TCP_CLEAN
    + "   1: 00000000:22B8 00000000:0000 0A"
    + _TCP_TAIL
    + "   2: 0500000A:0016 00000000:0000 0A"
    + _TCP_TAIL
    + "   3: 0100007F:9013 0100007F:1538 01"
    + _TCP_TAIL
)
PROC_TCP6 = (
    _TCP_HDR
    + "   0: 00000000000000000000000001000000:1F90 00000000000000000000000000000000:0000 0A"
    + _TCP_TAIL
    + "   1: 00000000000000000000000000000000:0016 00000000000000000000000000000000:0000 0A"
    + _TCP_TAIL
    + "   2: 0000000000000000FFFF00000100007F:270F 00000000000000000000000000000000:0000 0A"
    + _TCP_TAIL
)


def test_proc_net_tcp_parsing_classifies_scope_and_never_records_an_address():
    from aivo_runpod import podsecurity

    assert podsecurity.decode_proc_address("0100007F") == "127.0.0.1"
    assert podsecurity.decode_proc_address("0500000A") == "10.0.0.5"
    assert podsecurity.decode_proc_address("00000000000000000000000001000000") == "::1"
    assert podsecurity.decode_proc_address("0000000000000000FFFF00000100007F") == "::ffff:127.0.0.1"
    assert podsecurity.decode_proc_address("zz") is None
    v4 = podsecurity.parse_proc_net_tcp(PROC_TCP_PLANTED)
    assert v4 == [
        {"port": 5432, "scope": "loopback"},
        {"port": 8888, "scope": "any"},
        {"port": 22, "scope": "external"},
    ]
    v6 = podsecurity.parse_proc_net_tcp(PROC_TCP6)
    assert v6 == [
        {"port": 8080, "scope": "loopback"},
        {"port": 22, "scope": "any"},
        {"port": 9999, "scope": "loopback"},
    ]
    assert "10.0.0.5" not in json.dumps(v4 + v6)


#: /proc/self/status of a capability-less Pod (what the qualification Pod
#: measured) and of a process holding CAP_NET_ADMIN (bit 12).
CAP_EFF_NONE = (
    "Name:\tpython3\nCapInh:\t0000000000000000\nCapPrm:\t0000000000000000\n"
    "CapEff:\t0000000000000000\nCapBnd:\t0000000000000000\n"
)
CAP_EFF_NET_ADMIN = CAP_EFF_NONE.replace("CapEff:\t0000000000000000", "CapEff:\t0000000000001000")
OFFLINE_ENV = {"HF_HUB_OFFLINE": "1", "TRANSFORMERS_OFFLINE": "1"}


def _reads(tcp=PROC_TCP_CLEAN, tcp6="", history=None, status=CAP_EFF_NONE):
    files = {"/proc/net/tcp": tcp, "/proc/net/tcp6": tcp6, "/proc/self/status": status}
    if history is not None:
        files["/home/aivo/.bash_history"] = history
    return lambda path: files.get(path, "")


def _denied(host, port, timeout_s, environ):
    return "denied", "tcp:TimeoutError"


def _reached(host, port, timeout_s, environ):
    return "reached", "tcp-connect-succeeded"


def _userns_unavailable():
    return "unavailable", "unshare:EPERM"


def _userns_available():
    return "available", "unshare-user-net-succeeded"


def _pod_keyring():
    from aivo_ml.receipts import SigningKeyring

    env = _pod_env()
    return SigningKeyring(
        keys={1: env["AIVO_TRAINING_RECEIPT_KEY_V1"], 2: env["AIVO_TRAINING_RECEIPT_KEY_V2"]},
        active_version=2,
    )


def _posture(**overrides):
    """The committed (unaccepted) egress-posture skeleton, with overrides."""
    record = json.loads((REPO_ROOT / "infra/k8s/model-serving/egress-posture.json").read_text())
    record.update(overrides)
    return record


def _accepted_posture(signed=True, keyring=None, record=None, **acceptance):
    """The skeleton accepted by a synthetic program owner and signed with
    the Pod's own keyring (V2 active) unless another keyring is given."""
    from aivo_ml.acquisition.receipts import sign_document

    doc = _posture(**(record or {}))
    doc["acceptance"] = {
        "acceptedAtUtc": "2026-09-08T21:00:00Z",
        "acceptedBy": "synthetic program owner",
        "role": "program-owner",
        "reviewByUtc": "2027-03-08T00:00:00Z",
        "rationale": "synthetic acceptance for the unit test",
        **acceptance,
    }
    if signed:
        body = {k: v for k, v in doc.items() if k != "signature"}
        doc["signature"] = sign_document(
            body, "infra.runpod.egress-posture", keyring or _pod_keyring()
        )
    return doc


def _storage_record(round_trip="PASS", **overrides):
    checks = {
        "corruptedRefused": True,
        "identicalRePutIsNoOp": True,
        "intactAccepted": True,
        "malformedDigestRefused": True,
        "mutableKeyRefused": True,
        "overwriteRefused": True,
        "servingWriteRefused": True,
        "truncatedRefused": True,
        "wrongDigestRefused": True,
    }
    checks.update(overrides)
    return {
        "phases": {"self-test": {"checks": checks}},
        "phaseStatuses": {"write": "HOLD", "self-test": "PASS", "round-trip": round_trip},
    }


def _policy_with_drill(**overrides):
    tested = {
        "drilledAtUtc": "2026-09-01T00:00:00Z",
        "checks": dict.fromkeys(
            (
                "expiredOrRevokedKeyRefused",
                "wrongScopeRefused",
                "replayRefused",
                "missingSecretRefused",
                "rotationWindowHandledByRunningJob",
            ),
            True,
        ),
        "receiptDigests": ["sha256:" + HEX64],
    }
    tested.update(overrides)
    policy = _policy()
    policy["rotationAndRevocation"]["tested"] = tested
    return policy


def _policy_without_drill():
    """The committed policy with the drill record REMOVED.

    The §9f gate holds when ``rotationAndRevocation.tested`` is null. Until
    the drill was recorded (8790309e) the committed policy WAS that case, so
    the not-recorded fixtures simply loaded it. It now carries a real drill,
    so the unrecorded case has to be constructed explicitly — otherwise the
    tests silently stop exercising the HOLD branch they are named for.
    """
    policy = _policy()
    policy["rotationAndRevocation"]["tested"] = None
    return policy


def _pod_checks(**kw):
    from aivo_runpod import podsecurity

    args = {
        "config": _training(),
        "environ": {**_pod_env(), "HOME": "/home/aivo", **OFFLINE_ENV},
        "read_file": _reads(history="ls\ncd /workspace\npython3 -m pytest -q\n"),
        "egress_probe": _denied,
        "home": "/home/aivo",
        "storage_record": _storage_record(),
        "policy": _policy_with_drill(),
        "host_role": "pod",
        # the Pod as measured: no CAP_NET_ADMIN (CAP_EFF_NONE above), no user
        # namespace, no platform policy — and the owner-signed posture record
        "userns_probe": _userns_unavailable,
        "egress_posture": _accepted_posture(),
    }
    args.update(kw)
    return podsecurity.pod_side_checks(**args)


def test_pod_side_security_checks_pass_on_a_clean_pod_and_fail_on_planted_defects():
    """§9 is EXECUTED: listeners vs port policies, shell history, egress,
    secret names, refusals, rotation drill — PASS only when all hold on a
    Pod; each planted defect is caught by name; nothing operational leaks."""
    clean = _pod_checks()
    assert clean["status"] == "PASS", clean["detail"]
    assert {c["status"] for c in clean["checks"].values()} == {"PASS"}
    assert clean["checks"]["listeningPorts"]["listeners"] == [
        {"port": 5432, "scope": "loopback", "declared": False, "auth": None, "covered": True}
    ]
    assert clean["checks"]["outboundDenyByDefault"]["probes"][0]["host"] == "api.openai.com"
    assert clean["checks"]["secretReferences"]["presentKnownSecretNames"] == [
        "AIVO_GHCR_READ_TOKEN",
        "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY",
        "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY",
        "AIVO_TRAINING_RECEIPT_KEY_V1",
        "AIVO_TRAINING_RECEIPT_KEY_V2",
        "AIVO_TRAINING_RECEIPT_KEY_V3",
        "AIVO_TRAINING_RECEIPT_KEY_V4",
    ]
    assert clean["checks"]["scopeReplayTamperRefusals"]["checks"]["credentialedRoundTrip"] is True
    assert clean["checks"]["rotationRevocationDrill"]["record"]["receiptDigestCount"] == 1

    # planted: a notebook listener on 0.0.0.0 and sshd on an external address, no policy
    ports = _pod_checks(read_file=_reads(tcp=PROC_TCP_PLANTED, tcp6=PROC_TCP6))
    assert ports["status"] == "FAIL"
    assert ports["checks"]["listeningPorts"]["uncovered"] == [22, 8888]
    assert "uncovered-listener:22,8888" in ports["detail"]
    assert "10.0.0.5" not in json.dumps(ports)
    # an authenticated policy covers the listener; an unauthenticated one does not
    covered = _pod_checks(
        config=_training(
            ports=(22,), port_policies=(PortPolicy(22, auth="ssh-key", exposure="private"),)
        ),
        read_file=_reads(tcp=PROC_TCP_CLEAN + "   1: 0500000A:0016 00000000:0000 0A" + _TCP_TAIL),
    )
    assert covered["checks"]["listeningPorts"]["status"] == "PASS"
    unauth = _pod_checks(
        config=_training(
            ports=(8888,), port_policies=(PortPolicy(8888, auth="none", exposure="private"),)
        ),
        read_file=_reads(tcp=PROC_TCP_CLEAN + "   1: 00000000:22B8 00000000:0000 0A" + _TCP_TAIL),
    )
    assert unauth["checks"]["listeningPorts"]["uncovered"] == [8888]

    # planted: a token, an inline secret export and a secret VALUE in history
    history = (
        "ls\nexport HF_TOKEN=hf_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123\n"
        "echo supersecretvalue1234567890\nexport AIVO_POD_ID=abc123\ncd /workspace\n"
    )
    leaky = _pod_checks(read_file=_reads(history=history))
    assert leaky["status"] == "FAIL" and leaky["checks"]["shellHistory"]["hitCount"] == 3
    text = json.dumps(leaky)
    assert "hf_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123" not in text and "supersecretvalue" not in text
    assert "abc123" not in text and leaky["checks"]["shellHistory"]["filesScanned"] == [
        ".bash_history"
    ]

    # planted: a hosted provider is reachable AND the Pod could enforce a
    # deny (CAP_NET_ADMIN) — a misconfiguration, FAIL by name
    egress = _pod_checks(
        egress_probe=_reached, read_file=_reads(history="ls\n", status=CAP_EFF_NET_ADMIN)
    )
    assert egress["status"] == "FAIL" and "egress-reached:api.openai.com" in egress["detail"]
    assert "enforcement-available:cap-net-admin" in egress["detail"]
    # reachable with provably NO mechanism: the owner-signed posture record
    # makes it accepted risk (PASS, recorded as such); without it, HOLD
    accepted = _pod_checks(egress_probe=_reached)
    assert accepted["status"] == "PASS", accepted["detail"]
    assert accepted["checks"]["outboundDenyByDefault"]["acceptedRisk"] is True
    unrecorded = _pod_checks(egress_probe=_reached, egress_posture=None)
    assert (
        unrecorded["status"] == "HOLD" and "egress-posture-record-missing" in unrecorded["detail"]
    )

    # planted: a SERVING credential on the training Pod; a referenced secret absent
    wrong = _pod_checks(
        environ={**_pod_env(), "HOME": "/home/aivo", "AIVO_MODEL_OBJECT_STORE_ACCESS_KEY": "x1"}
    )
    assert wrong["status"] == "FAIL"
    assert "forbidden-secret-present:AIVO_MODEL_OBJECT_STORE_ACCESS_KEY" in wrong["detail"]
    assert "secret-not-held-by-principal:AIVO_MODEL_OBJECT_STORE_ACCESS_KEY" in wrong["detail"]
    env = {**_pod_env(), "HOME": "/home/aivo"}
    del env["AIVO_TRAINING_OBJECT_STORE_SECRET_KEY"]
    absent = _pod_checks(environ=env)
    assert "referenced-secret-absent:AIVO_TRAINING_OBJECT_STORE_SECRET_KEY" in absent["detail"]
    # a foreign secret-named variable is HOLD by name on a Pod, a COUNT off-Pod
    foreign = _pod_checks(environ={**_pod_env(), "HOME": "/home/aivo", "GH_TOKEN": "ghp_x"})
    assert foreign["status"] == "HOLD"
    assert foreign["checks"]["secretReferences"]["foreignSecretNamedNames"] == ["GH_TOKEN"]
    off = _pod_checks(
        environ={**_pod_env(), "HOME": "/home/aivo", "GH_TOKEN": "ghp_x"},
        host_role="local-rehearsal",
    )
    assert "GH_TOKEN" not in json.dumps(off)
    assert off["checks"]["secretReferences"]["foreignSecretNamedCount"] == 1
    assert off["checks"]["listeningPorts"]["listenerCount"] == 1
    assert isinstance(off["checks"]["listeningPorts"]["listeners"], str)
    # off-Pod, an uncovered listener is a COUNT everywhere — the detail too
    off_ports = _pod_checks(read_file=_reads(tcp=PROC_TCP_PLANTED), host_role="local-rehearsal")
    assert off_ports["checks"]["listeningPorts"]["uncovered"] == 2
    assert "uncovered-listener-count:2" in off_ports["detail"]
    assert "8888" not in json.dumps(off_ports) and "22" not in json.dumps(
        off_ports["checks"]["listeningPorts"]
    )

    # storage-derived refusals: a failed self-test check, a blocked round trip
    bad_scope = _pod_checks(storage_record=_storage_record(servingWriteRefused=False))
    assert bad_scope["status"] == "FAIL" and "wrongScopeRefused" in bad_scope["detail"]
    blocked = _pod_checks(storage_record=_storage_record(round_trip="BLOCKED_REAL_ENV"))
    assert blocked["status"] == "BLOCKED_REAL_ENV"
    assert _pod_checks(storage_record=None)["status"] == "BLOCKED_REAL_ENV"

    # rotation drill: not recorded → HOLD; malformed / future / unchecked → FAIL
    assert _pod_checks(policy=_policy_without_drill())["status"] == "HOLD"
    # …and the drill the repository actually ships (8790309e) is honoured: the
    # committed record is well-formed, so it never holds the Pod on §9f.
    assert _pod_checks(policy=_policy())["checks"]["rotationRevocationDrill"]["status"] == "PASS"
    future = _pod_checks(policy=_policy_with_drill(drilledAtUtc="2099-01-01T00:00:00Z"))
    assert future["status"] == "FAIL" and "drilledAtUtc-in-the-future" in future["detail"]
    unchecked = _pod_checks(policy=_policy_with_drill(checks={"expiredOrRevokedKeyRefused": True}))
    assert "drill-check-not-true:wrongScopeRefused" in unchecked["detail"]
    nodigest = _pod_checks(policy=_policy_with_drill(receiptDigests=[]))
    assert "receiptDigests-missing-or-not-sha256" in nodigest["detail"]

    # the same all-clean inputs off-Pod are never PASS, and egress is not probed
    rehearsal = _pod_checks(host_role="local-rehearsal")
    assert rehearsal["status"] == "BLOCKED_REAL_ENV"
    assert rehearsal["checks"]["outboundDenyByDefault"]["probes"] == []


def test_security_step_passes_on_a_pod_and_fails_on_a_planted_listener(tmp_path, monkeypatch):
    """The CLI wires the executed checks: a clean Pod → PASS (exit 0), a
    planted uncovered listener → FAIL (exit 1), off-Pod → BLOCKED_REAL_ENV."""
    import qualification_steps

    evidence = tmp_path / "evidence"
    evidence.mkdir()
    (evidence / "storage-persistence.json").write_text(json.dumps(_storage_record()))
    policy = tmp_path / "policy.json"
    policy.write_text(json.dumps(_policy_with_drill()))
    posture = tmp_path / "egress-posture.json"
    posture.write_text(json.dumps(_accepted_posture()))
    monkeypatch.setattr(
        qualification_steps,
        "probe_environ",
        lambda: {**_pod_env(), "HOME": "/home/aivo", **OFFLINE_ENV},
    )
    monkeypatch.setattr(qualification_steps, "podsecurity_egress_probe", _denied)
    monkeypatch.setattr(qualification_steps, "podsecurity_userns_probe", _userns_unavailable)
    monkeypatch.setattr(qualification_steps, "podsecurity_read_file", _reads(history="ls\n"))
    out = evidence / "security-identity-checks.json"

    def run(host_role):
        return qualification_steps.main(
            [
                "security",
                "--out",
                str(out),
                "--host-role",
                host_role,
                "--evidence-dir",
                str(evidence),
                "--object-storage-policy",
                str(policy),
                "--egress-posture",
                str(posture),
            ]
        ), json.loads(out.read_text())

    rc, doc = run("pod")
    assert rc == 0 and doc["status"] == "PASS", doc["detail"]
    assert doc["podChecksStatus"] == "PASS" and doc["templateChecks"]["setIssues"] == []
    assert set(doc["podChecks"]) == {
        "listeningPorts",
        "shellHistory",
        "outboundDenyByDefault",
        "secretReferences",
        "scopeReplayTamperRefusals",
        "rotationRevocationDrill",
    }
    assert (
        "supersecretvalue" not in out.read_text() and "AKIA0000000000000000" not in out.read_text()
    )

    monkeypatch.setattr(
        qualification_steps, "podsecurity_read_file", _reads(tcp=PROC_TCP_PLANTED, history="ls\n")
    )
    rc, doc = run("pod")
    assert rc == 1 and doc["status"] == "FAIL" and "uncovered-listener:22,8888" in doc["detail"]

    rc, doc = run("local-rehearsal")
    assert rc == 2 and doc["status"] == "BLOCKED_REAL_ENV"


def _egress(**kw):
    from aivo_runpod import podsecurity

    args = {
        "probe": _reached,
        "environ": {**_pod_env(), **OFFLINE_ENV},
        "host_role": "pod",
        "read_file": _reads(),
        "userns_probe": _userns_unavailable,
        "egress_posture": _accepted_posture(),
        "config": _training(),
    }
    args.update(kw)
    return podsecurity.egress_check(**args)


def test_egress_check_is_enforceability_aware_and_needs_a_signed_posture_record():
    """§9c (podsecurity v2): a reached canary is never PASS on its own. With
    an enforcement mechanism available — or not measurable — it is FAIL by
    name; with provably none it is the owner-signed egress-posture record
    that decides (missing / unaccepted / unsigned / unverifiable here /
    review overdue → HOLD; malformed, mis-bound or tampered → FAIL), and
    its compensating controls are re-measured on the Pod."""
    from datetime import UTC, datetime

    from aivo_runpod import podsecurity

    from aivo_ml.receipts import SigningKeyring

    assert podsecurity.parse_cap_eff(CAP_EFF_NONE) == 0
    assert podsecurity.parse_cap_eff(CAP_EFF_NET_ADMIN) >> 12 & 1 == 1
    assert (
        podsecurity.parse_cap_eff("") is None and podsecurity.parse_cap_eff("CapEff:\tzz") is None
    )

    # not reached: PASS whatever the record says; the inventory is still recorded
    denied = _egress(probe=_denied, egress_posture=None)
    assert denied["status"] == "PASS" and denied["acceptedRisk"] is False
    assert (
        denied["enforcement"]["enforceable"] is False and denied["enforcement"]["available"] == []
    )

    # reached + a mechanism available → FAIL naming the mechanism
    for planted, name in (
        ({"read_file": _reads(status=CAP_EFF_NET_ADMIN)}, "cap-net-admin"),
        ({"userns_probe": _userns_available}, "user-namespaces"),
        ({"platform_policy_available": True}, "platform-egress-policy"),
    ):
        doc = _egress(**planted)
        assert doc["status"] == "FAIL", doc["detail"]
        assert (
            f"enforcement-available:{name}" in doc["detail"] and "egress-reached:" in doc["detail"]
        )
    # reached + not measurable → FAIL (unknown is not absent)
    unknown = _egress(read_file=_reads(status=""))
    assert (
        unknown["status"] == "FAIL" and "enforceability-unknown:cap-net-admin" in unknown["detail"]
    )
    unknown = _egress(userns_probe=lambda: ("unknown", "fork:OSError"))
    assert (
        unknown["status"] == "FAIL"
        and "enforceability-unknown:user-namespaces" in unknown["detail"]
    )

    # reached + provably no mechanism: the record decides
    missing = _egress(egress_posture=None)
    assert missing["status"] == "HOLD" and "egress-posture-record-missing" in missing["detail"]
    assert (
        "no-enforcement-mechanism:cap-net-admin,user-namespaces,platform-egress-policy"
        in (missing["detail"])
    )
    skeleton = _egress(egress_posture=_posture())
    assert skeleton["status"] == "HOLD" and "egress-posture-not-accepted" in skeleton["detail"]
    unsigned = _egress(egress_posture=_accepted_posture(signed=False))
    assert unsigned["status"] == "HOLD" and "egress-posture-unsigned" in unsigned["detail"]
    foreign_key = _egress(
        egress_posture=_accepted_posture(
            keyring=SigningKeyring(keys={7: "not-a-key-this-pod-holds"}, active_version=7)
        )
    )
    assert foreign_key["status"] == "FAIL" and "unknown-key-version:7" in foreign_key["detail"]
    tampered = _accepted_posture()
    tampered["acceptance"]["rationale"] = "edited after signing"
    doc = _egress(egress_posture=tampered)
    assert doc["status"] == "FAIL" and "payload-digest-mismatch" in doc["detail"]
    no_keyring = _egress(
        environ={
            **{
                k: v
                for k, v in _pod_env().items()
                if not k.startswith("AIVO_TRAINING_RECEIPT_KEY_V")
            },
            **OFFLINE_ENV,
        }
    )
    assert no_keyring["status"] == "HOLD" and "signature-unverifiable" in no_keyring["detail"]
    # bound to THIS template / workload, complete, and free of credentials + IPs
    other = _egress(egress_posture=_accepted_posture(record={"templates": ["some-other-template"]}))
    assert (
        other["status"] == "FAIL"
        and "posture-not-for-this-template:aivo-ali-training-a100" in (other["detail"])
    )
    serving = _egress(egress_posture=_accepted_posture(record={"workload": "inference"}))
    assert (
        serving["status"] == "FAIL"
        and "posture-workload:'inference'!=training" in serving["detail"]
    )
    controls = [
        c for c in _posture()["compensatingControls"] if c["id"] != "signed-receipts-on-every-exit"
    ]
    incomplete = _egress(
        egress_posture=_accepted_posture(record={"compensatingControls": controls})
    )
    assert (
        "posture-compensating-control-missing:signed-receipts-on-every-exit" in incomplete["detail"]
    )
    leaky = _egress(egress_posture=_accepted_posture(rationale="proxy at 10.0.0.5 is fine"))
    assert leaky["status"] == "FAIL" and "ipv4-address-in-posture-record" in leaky["detail"]
    assert "10.0.0.5" not in leaky["detail"]
    # acceptance dates: future acceptance and an inverted review window are
    # defects; an overdue review is a lapse (HOLD until re-accepted)
    future = _egress(egress_posture=_accepted_posture(acceptedAtUtc="2099-01-01T00:00:00Z"))
    assert future["status"] == "FAIL" and "acceptedAtUtc-in-the-future" in future["detail"]
    inverted = _egress(egress_posture=_accepted_posture(reviewByUtc="2026-09-01T00:00:00Z"))
    assert (
        inverted["status"] == "FAIL" and "reviewByUtc-not-after-acceptedAtUtc" in inverted["detail"]
    )
    overdue = _egress(now=datetime(2027, 6, 1, tzinfo=UTC))
    assert (
        overdue["status"] == "HOLD"
        and "egress-posture-review-overdue:2027-03-08" in overdue["detail"]
    )
    # the compensating controls are re-measured: a hosted-provider credential
    # is FAIL whatever the record says; the offline flags must be in force
    creds = _egress(environ={**_pod_env(), **OFFLINE_ENV, "OPENAI_API_KEY": "sk-" + "a" * 24})
    assert creds["status"] == "FAIL"
    assert "hosted-provider-credential-present:OPENAI_API_KEY" in creds["detail"]
    assert "sk-aaaa" not in json.dumps(creds)
    online = _egress(environ={**_pod_env(), "HF_HUB_OFFLINE": "1"})
    assert online["status"] == "HOLD"
    assert (
        "compensating-control-not-in-force:offline-training-environment:TRANSFORMERS_OFFLINE"
        in (online["detail"])
    )
    # the accepted path: PASS recorded as accepted risk, the acceptance summarised
    ok = _egress()
    assert ok["status"] == "PASS" and ok["acceptedRisk"] is True, ok["detail"]
    assert ok["posture"]["acceptance"]["keyVersion"] == 2
    assert ok["posture"]["acceptance"]["acceptedBy"] == "synthetic program owner"
    assert "egress-reached:api.openai.com,api.anthropic.com" in ok["detail"]
    assert "accepted-risk" in ok["detail"] and "review by 2027-03-08" in ok["detail"]
    assert "receipt-key-value" not in json.dumps(ok)
    # off-Pod: unchanged — never probed, never PASS
    off = _egress(host_role="local-rehearsal")
    assert (
        off["status"] == "BLOCKED_REAL_ENV" and off["probes"] == [] and off["enforcement"] is None
    )


def test_committed_egress_posture_record_is_the_unaccepted_skeleton_for_the_training_template():
    """The committed record binds the real training template, states every
    platform limit and names every compensating control with what enforces
    it — and is NOT yet accepted: the §9c check HOLDs on it by name, so the
    program owner's signature is the only way to PASS."""
    from aivo_runpod import podsecurity

    record = _posture()
    config = load_config_file(REPO_ROOT / "infra/runpod/deployments/aivo-ali-training-a100.json")
    assert podsecurity.validate_egress_posture(record, config) == []
    assert record["acceptance"] == dict.fromkeys(podsecurity.ACCEPTANCE_FIELDS)
    assert record["signature"] is None
    evaluation = podsecurity.egress_posture_evaluation(record, config, _pod_env())
    assert evaluation["status"] == "HOLD" and "egress-posture-not-accepted" in evaluation["detail"]
    measured = {c["id"] for c in record["compensatingControls"] if c["measuredOnPod"]}
    assert measured == {
        "no-hosted-provider-credentials",
        "offline-training-environment",
        "wrong-scope-replay-tamper-refusals",
    }
    assert "http" not in json.dumps(record).lower()  # no URL, no IP: sources by name only


def test_secret_reference_check_records_the_reviewed_benign_names_with_justification():
    """§9d: the four secret-NAMED variables every RunPod training Pod carries
    that are not secrets (the template's idempotency tag and snapshot object
    KEY, RunPod's injected SSH PUBLIC_KEY and Pod-scoped RUNPOD_API_KEY) are
    PASS by name with a justification each — while the heuristic stays
    strict for anything unlisted and the forbidden set is untouched."""
    from aivo_runpod import podsecurity
    from aivo_runpod.config import is_known_secret_name
    from aivo_runpod.probe import is_secret_named

    for name in podsecurity.BENIGN_SECRET_NAMED_ENV:
        assert is_secret_named(name) and not is_known_secret_name(name), name
    env = {
        **_pod_env(),
        "AIVO_IDEMPOTENCY_KEY": "qual-16-2026-09-08",
        "AIVO_MODEL_SNAPSHOT_OBJECT_KEY": SNAPSHOT_KEY,
        "PUBLIC_KEY": "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIExampleExampleExampleExampleExample",
        "RUNPOD_API_KEY": "rpa_" + "x" * 24,
    }
    doc = podsecurity.secret_name_check(env, _training(), "pod")
    assert doc["status"] == "PASS", doc["detail"]
    assert doc["foreignSecretNamedCount"] == 0 and doc["benignSecretNamedCount"] == 4
    assert sorted(doc["benignSecretNamedNames"]) == [
        "AIVO_IDEMPOTENCY_KEY",
        "AIVO_MODEL_SNAPSHOT_OBJECT_KEY",
        "PUBLIC_KEY",
        "RUNPOD_API_KEY",
    ]
    assert all(justification for justification in doc["benignSecretNamedNames"].values())
    assert "4 benign secret-named variable(s)" in doc["detail"]
    assert "rpa_xxxx" not in json.dumps(doc) and "AAAAC3" not in json.dumps(doc)
    # the allowlist never launders the real control-plane key or a serving secret
    forbidden = podsecurity.secret_name_check(
        {**env, "AIVO_RUNPOD_API_KEY": "rpa_" + "y" * 24}, _training(), "pod"
    )
    assert forbidden["status"] == "FAIL"
    assert "forbidden-secret-present:AIVO_RUNPOD_API_KEY" in forbidden["detail"]
    # anything unlisted stays HOLD by name on a Pod, a count off-Pod
    unlisted = podsecurity.secret_name_check({**env, "GH_TOKEN": "ghp_x"}, _training(), "pod")
    assert unlisted["status"] == "HOLD" and unlisted["foreignSecretNamedNames"] == ["GH_TOKEN"]
    off = podsecurity.secret_name_check(env, _training(), "local-rehearsal")
    assert off["benignSecretNamedCount"] == 4 and isinstance(off["benignSecretNamedNames"], str)
    assert "RUNPOD_API_KEY" not in json.dumps(off["benignSecretNamedNames"])


def test_security_step_holds_on_reached_egress_until_the_owner_signs_the_posture(
    tmp_path, monkeypatch
):
    """The CLI on the qualification Pod as measured (canaries reached, no
    enforcement mechanism): HOLD (exit 3) on the committed skeleton;
    `operator-records --accept-egress-posture` refuses to sign without the
    keyring and signs with it; the security step then PASSes as accepted
    risk, and a planted hosted-provider credential still FAILs."""
    import qualification_steps

    evidence = tmp_path / "evidence"
    evidence.mkdir()
    (evidence / "storage-persistence.json").write_text(json.dumps(_storage_record()))
    policy = tmp_path / "policy.json"
    policy.write_text(json.dumps(_policy_with_drill()))
    posture = tmp_path / "egress-posture.json"
    posture.write_text(json.dumps(_posture(), indent=2) + "\n")
    pod_env = {**_pod_env(), "HOME": "/home/aivo", **OFFLINE_ENV}
    monkeypatch.setattr(qualification_steps, "probe_environ", lambda: pod_env)
    monkeypatch.setattr(qualification_steps, "podsecurity_egress_probe", _reached)
    monkeypatch.setattr(qualification_steps, "podsecurity_userns_probe", _userns_unavailable)
    monkeypatch.setattr(qualification_steps, "podsecurity_read_file", _reads(history="ls\n"))
    out = evidence / "security-identity-checks.json"
    common = ["--evidence-dir", str(evidence), "--object-storage-policy", str(policy)]
    common += ["--egress-posture", str(posture)]

    def security():
        rc = qualification_steps.main(
            ["security", "--out", str(out), "--host-role", "pod", *common]
        )
        return rc, json.loads(out.read_text())

    rc, doc = security()
    assert rc == 3 and doc["status"] == "HOLD", doc["detail"]
    assert "egress-posture-not-accepted" in doc["podChecks"]["outboundDenyByDefault"]["detail"]
    assert "operator-records --accept-egress-posture" in doc["egressPostureRunbook"]

    accept = [
        "operator-records",
        "--accept-egress-posture",
        "--accepted-by",
        "synthetic program owner",
        "--role",
        "program-owner",
        "--review-by",
        "2027-03-08T00:00:00Z",
        "--rationale",
        "RunPod offers the workload no egress control; compensating controls re-measured",
        *common,
    ]
    # no keyring here → refused, nothing written
    before = posture.read_text()
    monkeypatch.setattr(
        qualification_steps,
        "probe_environ",
        lambda: {
            k: v for k, v in pod_env.items() if not k.startswith("AIVO_TRAINING_RECEIPT_KEY_V")
        },
    )
    assert qualification_steps.main(accept) == 2 and posture.read_text() == before
    # a malformed acceptance is refused before anything is signed
    monkeypatch.setattr(qualification_steps, "probe_environ", lambda: pod_env)
    bad_date = [a if a != "2027-03-08T00:00:00Z" else "next spring" for a in accept]
    assert qualification_steps.main(bad_date) == 1 and posture.read_text() == before
    # with the keyring: signed in place and verifiable; both records valid → exit 0,
    # and the verdict is the worse of the two (an unrecorded drill → 3)
    assert qualification_steps.main(accept) == 0
    undrilled = tmp_path / "policy-undrilled.json"
    undrilled.write_text(json.dumps(_policy_without_drill()))
    validate = ["operator-records", "--egress-posture", str(posture)]
    assert qualification_steps.main([*validate, "--object-storage-policy", str(undrilled)]) == 3
    assert qualification_steps.main([*validate, "--object-storage-policy", str(policy)]) == 0
    signed = json.loads(posture.read_text())
    assert (
        signed["signature"]["keyVersion"] == 4 and signed["acceptance"]["role"] == "program-owner"
    )
    assert "unsigned" not in signed
    rc, doc = security()
    assert rc == 0 and doc["status"] == "PASS", doc["detail"]
    assert doc["podChecks"]["outboundDenyByDefault"]["acceptedRisk"] is True
    assert "accepted-risk" in doc["podChecks"]["outboundDenyByDefault"]["detail"]
    # planted: a hosted-provider credential on the Pod — FAIL despite the signature
    monkeypatch.setattr(
        qualification_steps,
        "probe_environ",
        lambda: {**pod_env, "ANTHROPIC_API_KEY": "sk-" + "z" * 24},
    )
    rc, doc = security()
    assert rc == 1 and doc["status"] == "FAIL"
    assert "hosted-provider-credential-present:ANTHROPIC_API_KEY" in doc["detail"]
    assert "sk-zzzz" not in out.read_text()


def _billing_export(**overrides):
    doc = {
        "kind": "runpod-billing-export",
        "exportedAtUtc": "2026-09-01T12:00:00Z",
        "periodStartUtc": "2026-09-01T08:00:00Z",
        "periodEndUtc": "2026-09-01T11:30:00Z",
        "source": "runpod-console-billing",
        "hourlyPodCostUsd": 1.89,
        "hourlyStorageCostUsd": 0.07,
        "networkEgressCostUsd": 0.0,
        "checkpointTransferCostUsd": 0.02,
        "failedRetriedRunCostUsd": 0.0,
        "totalSmokeCampaignCostUsd": 6.9,
        "budgetAlertObserved": True,
        "hardStopObserved": True,
        "idleShutdownObserved": True,
        "finalArtifactSyncBeforeTerminationObserved": True,
    }
    doc.update(overrides)
    return doc


def _campaign_receipt(**over):
    doc = {
        "kind": "adapter-run-receipt/1",
        "status": "completed",
        "runId": "bounded-01",
        "adapterName": "aivo-ali-pedagogy-v0.1",
        "signature": {"alg": "hmac-sha256", "keyVersion": 2, "signature": "ab" * 16},
    }
    doc.update(over)
    return doc


def _run_smoke(tmp_path, monkeypatch, *, cuda, host_role, receipt=None, pins=True, out=None):
    """Drive the §8 smoke step with CUDA presence and inputs under test."""
    import qualification_steps

    class _FakeCuda:
        @staticmethod
        def is_available():
            return cuda

    monkeypatch.setitem(sys.modules, "torch", types.SimpleNamespace(cuda=_FakeCuda()))
    argv = ["smoke", "--host-role", host_role]
    out_path = out or (tmp_path / "smoke-out.json")
    argv += ["--out", str(out_path)]
    if pins:
        argv += ["--snapshot", "/models/approved", "--dataset-receipt", str(tmp_path / "ds.json")]
    if receipt is not None:
        path = tmp_path / "campaign.json"
        path.write_text(json.dumps(receipt))
        argv += ["--smoke-receipt", str(path)]
    rc = qualification_steps.main(argv)
    return rc, json.loads(out_path.read_text())


def test_smoke_step_passes_only_from_a_signed_completed_campaign_receipt_on_a_pod(
    tmp_path, monkeypatch
):
    """§8 must be REACHABLE and must refuse everything short of real evidence.

    The step used to open its blocker list with an unconditional "no
    repository-owned QLoRA smoke-campaign runner … exists". That claim is
    false at HEAD (ml/src/aivo_ml/training/adapter_run.py) and, being
    unconditional, made `status` PASS unreachable on any host — which also
    made §11 `recovery` unreachable, since it requires `smoke:PASS`.
    """
    rc, doc = _run_smoke(
        tmp_path, monkeypatch, cuda=True, host_role="pod", receipt=_campaign_receipt()
    )
    assert (rc, doc["status"]) == (0, "PASS"), doc["detail"]
    assert doc["campaignReceipt"]["runId"] == "bounded-01"
    # and the false claim is gone from every verdict
    assert "not implemented" not in json.dumps(doc)

    # No campaign run yet -> HOLD, never PASS.
    _, hold = _run_smoke(tmp_path, monkeypatch, cuda=True, host_role="pod")
    assert hold["status"] == "HOLD" and "no campaign receipt supplied" in hold["detail"]

    # Off-Pod a perfect receipt is still not Pod evidence.
    _, rehearsal = _run_smoke(
        tmp_path,
        monkeypatch,
        cuda=True,
        host_role="local-rehearsal",
        receipt=_campaign_receipt(),
    )
    assert rehearsal["status"] == "HOLD" and "host-role:local-rehearsal" in rehearsal["detail"]

    # No GPU is BLOCKED_REAL_ENV even with a completed receipt in hand.
    _, nocuda = _run_smoke(
        tmp_path, monkeypatch, cuda=False, host_role="pod", receipt=_campaign_receipt()
    )
    assert nocuda["status"] == "BLOCKED_REAL_ENV" and "no CUDA device" in nocuda["detail"]


@pytest.mark.parametrize(
    ("receipt", "status", "needle"),
    [
        (_campaign_receipt(status="cancelled"), "HOLD", "not 'completed'"),
        (_campaign_receipt(status="failed"), "FAIL", "not 'completed'"),
        ({k: v for k, v in _campaign_receipt().items() if k != "signature"}, "HOLD", "UNSIGNED"),
        (_campaign_receipt(kind="training-receipt/1"), "HOLD", "not adapter-run-receipt/1"),
    ],
)
def test_smoke_step_refuses_every_receipt_short_of_signed_and_completed(
    tmp_path, monkeypatch, receipt, status, needle
):
    _, doc = _run_smoke(tmp_path, monkeypatch, cuda=True, host_role="pod", receipt=receipt)
    assert doc["status"] == status and needle in doc["detail"], doc["detail"]


def test_smoke_step_refuses_its_own_output_as_the_campaign_receipt(tmp_path, monkeypatch):
    """The campaign receipt is an INPUT; reading --out would be circular."""
    out = tmp_path / "smoke-campaign-receipt.json"
    out.write_text(json.dumps(_campaign_receipt()))
    import qualification_steps

    monkeypatch.setitem(
        sys.modules,
        "torch",
        types.SimpleNamespace(cuda=types.SimpleNamespace(is_available=lambda: True)),
    )
    rc = qualification_steps.main(
        [
            "smoke",
            "--host-role",
            "pod",
            "--out",
            str(out),
            "--snapshot",
            "/models/approved",
            "--dataset-receipt",
            str(tmp_path / "ds.json"),
            "--smoke-receipt",
            str(out),
        ]
    )
    doc = json.loads(out.read_text())
    assert rc != 0 and doc["status"] != "PASS"
    assert "this step's own --out" in doc["detail"]


def _smoke_with_metrics():
    return {
        "step": "smoke",
        "status": "PASS",
        "receipt": {
            "status": "completed",
            "metrics": {
                "startupModelLoadSeconds": 41.2,
                "idleVsTrainingUtilization": {"idlePercent": 12.0, "trainingPercent": 88.0},
                "tokensExamplesStepsPerSecond": 3.1,
            },
        },
    }


def _control_with_rate(rate):
    return {
        "step": "control-plane",
        "measured": True,
        "liveFields": {"spend": {"costPerHourUsd": rate}},
    }


def test_cost_evidence_derives_thirteen_fields_and_enforces_ceilings():
    from aivo_runpod.costevidence import COST_FIELDS, derive_cost_evidence

    config = _training()  # ceiling 2.5 $/h, maxTotalSpendUsd 60
    full = derive_cost_evidence(
        config, _billing_export(), _smoke_with_metrics(), _control_with_rate(1.89)
    )
    assert full["status"] == "PASS" and full["missing"] == [] and full["issues"] == []
    assert len(full["fields"]) == 13 and set(full["fields"]) == set(COST_FIELDS)
    assert full["fields"]["idleVsTrainingUtilization"] == {
        "idlePercent": 12.0,
        "trainingPercent": 88.0,
    }
    assert re.fullmatch(r"[0-9a-f]{64}", full["sources"]["billingExport"]["sha256"])
    assert full["ceilingChecks"] == {
        "costCeilingUsdPerHour": 2.5,
        "maxTotalSpendUsd": 60,
        "hourlyRateWithinCeiling": True,
        "totalWithinMaxSpend": True,
        "hourlyRateMatchesControlPlane": True,
    }

    above = derive_cost_evidence(
        config, _billing_export(hourlyPodCostUsd=2.6), _smoke_with_metrics(), None
    )
    assert above["status"] == "FAIL" and "hourly-rate-above-ceiling:2.6>2.5" in above["issues"]
    mismatch = derive_cost_evidence(
        config, _billing_export(), _smoke_with_metrics(), _control_with_rate(2.1)
    )
    assert "hourly-rate-mismatch-with-control-plane" in mismatch["issues"]
    total = derive_cost_evidence(config, _billing_export(totalSmokeCampaignCostUsd=61), None, None)
    assert "total-above-max-spend:61.0>60.0" in total["issues"]
    unobserved = derive_cost_evidence(config, _billing_export(hardStopObserved=False), None, None)
    assert "control-not-observed:hardStopObserved" in unobserved["issues"]
    leaky = derive_cost_evidence(
        config, _billing_export(podId="abcd1234", publicIp="203.0.113.9"), None, None
    )
    assert leaky["status"] == "FAIL"
    assert "billing-export-carries-identifiers:podId,publicIp" in leaky["issues"]
    assert "ipv4-address-in-billing-export" in leaky["issues"]
    assert leaky["sources"]["billingExport"] is None and leaky["fields"]["hourlyPodCostUsd"] is None
    malformed = derive_cost_evidence(config, _billing_export(hourlyPodCostUsd="1.89"), None, None)
    assert "billing-export-field-not-a-non-negative-number:hourlyPodCostUsd" in malformed["issues"]
    wrong_kind = derive_cost_evidence(config, {"kind": "csv"}, None, None)
    assert wrong_kind["status"] == "FAIL"

    # absent inputs are BLOCKED_REAL_ENV naming exactly what is missing — never defaulted
    nothing = derive_cost_evidence(config, None, None, None)
    assert nothing["status"] == "BLOCKED_REAL_ENV" and len(nothing["missing"]) == 13
    no_smoke = derive_cost_evidence(config, _billing_export(), None, None)
    assert no_smoke["missing"] == [
        "startupModelLoadSeconds",
        "idleVsTrainingUtilization",
        "tokensExamplesStepsPerSecond",
    ]


def test_cost_step_cli_passes_only_with_a_complete_export_on_a_pod(tmp_path):
    import qualification_steps

    evidence = tmp_path / "evidence"
    evidence.mkdir()
    (evidence / "smoke-campaign-receipt.json").write_text(json.dumps(_smoke_with_metrics()))
    (evidence / "runpod-pod-qualification.redacted.json").write_text(
        json.dumps(_control_with_rate(1.89))
    )
    export = tmp_path / "billing.json"
    export.write_text(json.dumps(_billing_export()))
    out = evidence / "cost-lifecycle-evidence.json"

    def run(host_role, *extra):
        rc = qualification_steps.main(
            [
                "cost",
                "--out",
                str(out),
                "--host-role",
                host_role,
                "--evidence-dir",
                str(evidence),
                *extra,
            ]
        )
        return rc, json.loads(out.read_text())

    rc, doc = run("pod", "--billing-export", str(export))
    assert rc == 0 and doc["status"] == "PASS", doc["detail"]
    assert doc["missing"] == [] and doc["billingExportState"] == "supplied"
    assert (
        doc["measured"]["hourlyPodCostUsd"] == 1.89 and doc["measured"]["hardStopObserved"] is True
    )
    assert "exportedAtUtc" not in json.dumps(doc["measured"])  # only the 13 fields are copied

    export.write_text(json.dumps(_billing_export(hourlyPodCostUsd=2.75)))
    rc, doc = run("pod", "--billing-export", str(export))
    assert rc == 1 and doc["status"] == "FAIL" and "hourly-rate-above-ceiling" in doc["detail"]

    rc, doc = run("pod")
    assert rc == 2 and doc["status"] == "BLOCKED_REAL_ENV"
    assert doc["billingExportState"].startswith("not supplied") and len(doc["missing"]) == 10

    export.write_text("{not json")
    rc, doc = run("pod", "--billing-export", str(export))
    assert rc == 1 and "billing-export-kind" in doc["detail"]

    export.write_text(json.dumps(_billing_export()))
    rc, doc = run("local-rehearsal", "--billing-export", str(export))
    assert rc == 2 and doc["status"] == "BLOCKED_REAL_ENV"


def test_all_green_pod_records_decide_pass_only_on_a_pod(tmp_path):
    """With security and cost now able to PASS, the §12 decision is reachable
    on a Pod — and still BLOCKED_REAL_ENV for the same records off-Pod."""
    records = {step: step_record(step, "PASS", "ok", "cmd", "pod") for step, _, _, _ in STEPS}
    records["capacity"]["verifiedFit"] = True
    assert decide(records, "pod") == ("PASS", [])
    for step, _, filename, _ in STEPS:
        (tmp_path / filename).write_text(json.dumps(records[step]))
    summary = build_summary(tmp_path, "pod", "1118c73", "2026-09-01T00:00:00Z", None)
    assert summary["decision"] == "PASS"
    assert all(g["status"] in ("PASS", "NOT_APPLICABLE") for g in summary["gates"])
    assert build_summary(tmp_path, "local-rehearsal", "1118c73", "t", None)["decision"] == (
        "BLOCKED_REAL_ENV"
    )


def test_lifecycle_receipts_and_cli_output_carry_no_pod_identifiers(tmp_path):
    """Review P1: receipts persisted the scrubbed-but-not-redacted Pod record
    (id, publicIp, sshPort survived). Receipts, `to_dict()` and the sync
    document now carry the allowlist projection only."""
    client = FakeRunPodClient()
    lifecycle = _lifecycle(tmp_path, client)
    created = lifecycle.create(_inference())
    assert created.outcome == "ok"
    pod_id = created.pod["id"]
    client.pods[pod_id].update(
        {
            "publicIp": "203.0.113.10",
            "sshPort": 61999,
            "machineId": "mach-0011-zz",
            "runtime": {
                "ports": [
                    {
                        "ip": "203.0.113.10",
                        "isIpPublic": True,
                        "privatePort": 22,
                        "publicPort": 61999,
                        "type": "tcp",
                    }
                ]
            },
        }
    )
    inspected = lifecycle.inspect(_inference(), pod_id)
    synced = sync_deployment(_inference(), client, lifecycle, execute=False)
    drained = lifecycle.drain(_inference(), pod_id)
    terminated = lifecycle.terminate(_inference(), pod_id)
    assert inspected.outcome == "ok" and terminated.outcome == "ok"
    assert inspected.pod["id"] == pod_id  # the in-memory result keeps the id for callers

    receipts = list((tmp_path / "receipts").glob("*.json"))
    assert len(receipts) >= 4
    for path in receipts:
        doc = json.loads(path.read_text())
        text = path.read_text()
        for key in ("id", "publicIp", "sshPort", "machineId", "publicPort", "privatePort", "ip"):
            assert f'"{key}"' not in text, (path.name, key)
        if doc["pod"] is not None:
            projected = json.dumps(doc["pod"])
            for value in (pod_id, "203.0.113.10", "61999", "mach-0011-zz"):
                assert value not in projected, (path.name, value)
            assert doc["pod"]["projection"].startswith("allowlist")
            assert doc["podRedaction"].startswith("allowlist projection")
        assert "203.0.113.10" not in text
    assert inspected.receipt["pod"]["desiredStatus"] == "RUNNING"
    assert inspected.receipt["pod"]["gpuTypeId"] and inspected.receipt["pod"]["name"]
    assert inspected.receipt["pod"]["image"]["digest"] == DIGEST_A

    for result in (created, inspected, drained, terminated):
        printed = json.dumps(result.to_dict())
        assert pod_id not in printed and "203.0.113.10" not in printed and "61999" not in printed
    assert synced["actual"]["projection"].startswith("allowlist")
    assert pod_id not in json.dumps(synced) and "203.0.113.10" not in json.dumps(synced)

    # a projection that still carried a stripped value would be withheld, not written
    from aivo_runpod import lifecycle as lifecycle_mod

    original = lifecycle_mod.pod_summary
    try:
        lifecycle_mod.pod_summary = lambda pod: {"leak": "203.0.113.10", "name": "x"}
        leaky = lifecycle.inspect(_inference(), pod_id)
    finally:
        lifecycle_mod.pod_summary = original
    assert leaky.receipt["pod"] is None and leaky.receipt["podRedaction"].startswith("refused:")
    assert "203.0.113.10" not in json.dumps(leaky.receipt)


def test_deploy_cli_never_writes_receipts_inside_the_repository(tmp_path, monkeypatch, capsys):
    """Review P1: deploy.py wrote receipts to infra/runpod/receipts (in the
    tree, not ignored). Now: a receipts dir inside the repo is refused (exit
    4); a real operation without a private dir is refused; network-free
    operations use a temp dir; $AIVO_PRIVATE_EVIDENCE_DIR is honoured; and
    the directory is gitignored as a belt to the suspender."""
    monkeypatch.delenv("AIVO_PRIVATE_EVIDENCE_DIR", raising=False)
    config = str(DEPLOYMENTS_DIR / "aivo-ali-inference-a.json")
    inside = REPO_ROOT / "infra" / "runpod" / "receipts"
    assert deploy.main(["plan", "--config", config, "--receipts-dir", str(inside)]) == 4
    assert "receipts-dir-inside-repository" in capsys.readouterr().out
    assert not inside.exists()
    for argv in (["create", "--config", config], ["sync", "--config", config, "--execute"]):
        assert deploy.main(argv) == 4
        assert "receipts-dir-required" in capsys.readouterr().out
    assert not inside.exists()

    assert deploy.main(["plan", "--config", config]) == 1  # refused: null digests, but recorded
    printed = json.loads(capsys.readouterr().out)
    receipts_dir = Path(printed["receiptsDir"])
    assert not str(receipts_dir.resolve()).startswith(str(REPO_ROOT.resolve()))
    assert list(receipts_dir.glob("*-plan-*.json"))

    private = tmp_path / "private"
    monkeypatch.setenv("AIVO_PRIVATE_EVIDENCE_DIR", str(private))
    assert deploy.main(["plan", "--config", config]) == 1
    printed = json.loads(capsys.readouterr().out)
    assert Path(printed["receiptsDir"]) == private / "runpod-receipts"
    assert list((private / "runpod-receipts").glob("*-plan-*.json"))
    monkeypatch.setenv("AIVO_PRIVATE_EVIDENCE_DIR", str(REPO_ROOT / "docs"))
    assert deploy.main(["plan", "--config", config]) == 4

    directory, refusal = deploy.resolve_receipts_dir("terminate", None, False, False, {})
    assert directory is None and refusal.startswith("receipts-dir-required")
    directory, refusal = deploy.resolve_receipts_dir("sync", None, False, False, {})
    assert directory is not None and refusal is None
    gitignore = REPO_ROOT / "infra" / "runpod" / ".gitignore"
    assert "receipts/" in gitignore.read_text()
    # Prove the rule with git itself — in a scratch repository holding only
    # that .gitignore, so the proof does not depend on the tree under test
    # being a checkout (the Pod's repo-tests gate runs from a plain archive).
    if shutil.which("git") is None:
        pytest.skip("git is not installed on this host; the textual rule is asserted above")
    scratch = tmp_path / "scratch-repo" / "infra" / "runpod"
    scratch.mkdir(parents=True)
    shutil.copyfile(gitignore, scratch / ".gitignore")
    subprocess.run(
        ["git", "init", "-q", str(tmp_path / "scratch-repo")], check=True, capture_output=True
    )
    ignored = subprocess.run(
        [
            "git",
            "-C",
            str(tmp_path / "scratch-repo"),
            "check-ignore",
            "-q",
            "infra/runpod/receipts/x.json",
        ],
        check=False,
        capture_output=True,
    )
    assert ignored.returncode == 0
