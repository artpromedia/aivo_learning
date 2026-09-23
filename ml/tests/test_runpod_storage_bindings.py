"""C03 — explicit storage identity, verified before compute; sealed
read-only serving caches; verified/mismatch/unknown reconciliation; no
private data in a shared cache. Fakes only — no network, no credentials."""

from __future__ import annotations

import json
import os
import shutil
import stat as stat_mod
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
for extra in (REPO_ROOT / "infra" / "runpod", REPO_ROOT / "ml" / "src"):
    if str(extra) not in sys.path:
        sys.path.insert(0, str(extra))

from aivo_runpod import storage as storage_mod  # noqa: E402
from aivo_runpod.budget import BudgetLedger  # noqa: E402
from aivo_runpod.cache_sync import (  # noqa: E402
    LocalDirObjectStore,
    seal_cache_dir,
    sealed_manifest_path,
    serving_uid_cannot_write,
    sync_snapshot_to_cache,
    verify_cache_entry,
    verify_sealed_cache,
)
from aivo_runpod.client import FakeRunPodClient  # noqa: E402
from aivo_runpod.config import (  # noqa: E402
    DeploymentConfig,
    SecretRef,
    SpendControls,
    validate_deployment_set,
)
from aivo_runpod.lifecycle import DeploymentLifecycle  # noqa: E402
from aivo_runpod.storage import (  # noqa: E402
    ACCESS_CLASS_OBJECT_CLASSES,
    ACCESS_CLASS_PRINCIPAL,
    LocalDirArtifactStore,
    StorageRefused,
    recreate_verification,
    store_for,
    write_probe_object,
)
from aivo_runpod.storage_bindings import (  # noqa: E402
    PURPOSE_KIND,
    REQUIRED_BINDINGS,
    STORAGE_ACCESS_MODES,
    STORAGE_KINDS,
    STORAGE_PURPOSES,
    WEIGHTS_CACHE_OBJECT_CLASSES,
    StorageBinding,
    cache_prefix_issues,
    validate_storage_bindings,
    verify_network_volume,
    verify_storage_before_create,
)
from aivo_runpod.sync import (  # noqa: E402
    ConfigLoadError,
    diff_states,
    load_config_dict,
    reconciliation_summary,
    sync_deployment,
)
from aivo_runpod.watchdog import start_lease  # noqa: E402
from runpod_funded_testkit import funded  # noqa: E402

from aivo_ml.acquisition.cache import build_manifest, sha256_file, write_manifest  # noqa: E402

DIGEST_A = "sha256:" + "a" * 64
DIGEST_B = "sha256:" + "b" * 64
SNAPSHOT_KEY = "snapshots/aivo-educore/" + "d" * 40 + "/model.safetensors"
POLICY = REPO_ROOT / "infra" / "k8s" / "model-serving" / "object-storage-policy.json"


@pytest.fixture(autouse=True)
def _signing_key(monkeypatch):
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "test-key-c03")


def _cache(resource_id="vol-ks2-cache", **overrides) -> StorageBinding:
    fields = {
        "purpose": "weights-cache",
        "kind": "runpod-network-volume",
        "resource_id": resource_id,
        "data_center_id": "US-KS-2",
        "capacity_gb": 200,
        "mount_path": "/models",
        "access_mode": "ro",
        "principal": "aivo-model-inference-ro",
    }
    fields.update(overrides)
    return StorageBinding(**fields)


def _staging(resource_id="vol-ks2-train", **overrides) -> StorageBinding:
    fields = {
        "purpose": "checkpoint-staging",
        "kind": "runpod-network-volume",
        "resource_id": resource_id,
        "data_center_id": "US-KS-2",
        "capacity_gb": 200,
        "mount_path": "/workspace",
        "access_mode": "rw",
        "principal": "aivo-model-training-rw",
    }
    fields.update(overrides)
    return StorageBinding(**fields)


def _authoritative(**overrides) -> StorageBinding:
    fields = {
        "purpose": "authoritative-artifacts",
        "kind": "s3-object-store",
        "resource_id": "aivo-model-artifacts",
        "data_center_id": "US-KS-2",
        "capacity_gb": None,
        "mount_path": None,
        "access_mode": "rw",
        "principal": "aivo-model-training-rw",
    }
    fields.update(overrides)
    return StorageBinding(**fields)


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
        "secrets": (SecretRef("AIVO_RUNTIME_PROXY_TOKEN", "AIVO_RUNTIME_PROXY_TOKEN"),),
        "idempotency_key": "inf-k-1",
        "storage_bindings": (_cache(),),
    }
    defaults.update(overrides)
    return DeploymentConfig(**defaults)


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
        "spend_controls": SpendControls(24, 30, True, 60),
        "idempotency_key": "train-k-1",
        "storage_bindings": (_staging(), _authoritative()),
    }
    defaults.update(overrides)
    return DeploymentConfig(**defaults)


def _client(**volumes) -> FakeRunPodClient:
    client = FakeRunPodClient()
    client.prices[("NVIDIA RTX 6000 Ada Generation", "US-KS-2")] = 1.1
    client.prices[("NVIDIA A100 80GB PCIe", "US-KS-2")] = 1.89
    for volume_id, record in volumes.items():
        client.volumes[volume_id] = {"id": volume_id, "name": volume_id, **record}
    return client


def _lifecycle(tmp_path, client, deployment="aivo-ali-inference-a") -> DeploymentLifecycle:
    """P09: admission is a live resident supervisor's ack (the lease is recorded)."""
    start_lease(tmp_path / "wd", deployment, ttl_seconds=600)
    lifecycle, _supervisor = funded(
        tmp_path,
        client,
        ledger=BudgetLedger(tmp_path / "ledger.json", aggregate_cap_usd=1000.0),
        watchdog_lease=tmp_path / "wd" / "lease.json",
    )
    return lifecycle


# ── declaration: closed vocabulary, coherent with the Pod ─────────────


def test_a_complete_declaration_is_clean_for_both_workloads():
    assert _inference().validate() == []
    assert _training().validate() == []


@pytest.mark.parametrize(
    "binding, marker",
    [
        (_cache(purpose="scratch"), "storage-binding-purpose-unknown"),
        (_cache(kind="pod-local-disk"), "storage-binding-kind-unknown"),
        (_cache(kind="s3-object-store"), "storage-binding-kind-mismatch"),
        (_cache(access_mode="rw"), "storage-binding-weights-cache-writable"),
        (_cache(access_mode="append"), "storage-binding-access-mode-unknown"),
        (_cache(data_center_id="US-TX-3"), "storage-binding-dc-mismatch"),
        (_cache(data_center_id=""), "storage-binding-dc-missing"),
        (_cache(resource_id=None), "storage-binding-resource-not-pinned:weights-cache"),
        (_cache(principal="aivo-model-training-rw"), "storage-binding-principal-mismatch"),
        (_cache(principal="nobody"), "storage-binding-principal-unknown"),
        (_cache(capacity_gb=0), "storage-binding-capacity-missing"),
        (_cache(capacity_gb=100), "storage-binding-capacity-below-volume-gb"),
        (_cache(mount_path="models"), "storage-binding-mount-missing"),
        (_cache(mount_path="/weights"), "storage-binding-mount-path-mismatch"),
    ],
)
def test_every_incoherent_inference_binding_is_named(binding, marker):
    issues = _inference(storage_bindings=(binding,)).validate()
    assert any(i.startswith(marker) for i in issues), issues


def test_required_bindings_are_enforced_per_workload():
    none = _training(storage_bindings=()).validate()
    assert any(i.startswith("storage-binding-missing:checkpoint-staging") for i in none)
    assert any(i.startswith("storage-binding-missing:authoritative-artifacts") for i in none)
    assert any(
        i.startswith("storage-binding-missing:weights-cache")
        for i in _inference(storage_bindings=()).validate()
    )
    # a training Pod's checkpoint staging must be rw; a ro one is named
    ro = _training(storage_bindings=(_staging(access_mode="ro"), _authoritative())).validate()
    assert any(i.startswith("storage-binding-access-mode-mismatch:checkpoint-staging") for i in ro)


def test_the_authoritative_store_is_never_a_runpod_volume_and_never_mounted():
    on_volume = _authoritative(kind="runpod-network-volume", capacity_gb=500, mount_path="/store")
    issues = _training(storage_bindings=(_staging(), on_volume)).validate()
    assert any(
        i.startswith("storage-binding-kind-mismatch:authoritative-artifacts") for i in issues
    )
    mounted = _authoritative(mount_path="/artifacts")
    issues = _training(storage_bindings=(_staging(), mounted)).validate()
    assert any(i.startswith("storage-binding-object-store-has-mount") for i in issues)


def test_a_serving_principal_can_never_hold_a_writable_binding():
    bad = _authoritative(principal="aivo-model-inference-ro")
    issues = validate_storage_bindings(
        (_staging(), bad), "training", ("US-KS-2",), "/workspace", "aivo-model-training-rw"
    )
    assert any(i.startswith("storage-binding-principal-cannot-write") for i in issues)
    assert any(i.startswith("storage-binding-principal-mismatch") for i in issues)


def test_one_network_volume_per_pod_and_unique_mounts():
    two = (
        _staging(),
        _staging(purpose="checkpoint-staging", mount_path="/other"),
        _authoritative(),
    )
    issues = _training(storage_bindings=two).validate()
    assert any(i.startswith("storage-binding-purpose-duplicate") for i in issues)
    assert any(i.startswith("storage-binding-multiple-network-volumes") for i in issues)
    extra = _cache(
        purpose="evidence",
        kind="s3-object-store",
        capacity_gb=None,
        mount_path=None,
        access_mode="rw",
        principal="aivo-model-training-rw",
    )
    dup_mount = (
        _staging(),
        _authoritative(),
        StorageBinding(
            **{
                **extra.__dict__,
                "kind": "runpod-network-volume",
                "mount_path": "/workspace",
                "capacity_gb": 200,
            }
        ),
    )
    issues = _training(storage_bindings=dup_mount).validate()
    assert any(i.startswith("storage-binding-mount-duplicate") for i in issues)


def test_bucket_env_must_agree_with_the_authoritative_binding():
    issues = _training(env={"AIVO_OBJECT_STORE_BUCKET": "other-bucket"}).validate()
    assert any(i.startswith("storage-binding-bucket-env-mismatch") for i in issues)
    assert _training(env={"AIVO_OBJECT_STORE_BUCKET": "aivo-model-artifacts"}).validate() == []


def test_shared_volumes_across_deployments_are_refused_when_writable_or_cross_workload():
    a = _inference()
    b = _inference(name="aivo-ali-inference-b", idempotency_key="inf-k-2", replica_index=1)
    assert validate_deployment_set([a, b]) == []  # two ro caches of one workload may share
    train = _training(storage_bindings=(_staging(resource_id="vol-ks2-cache"), _authoritative()))
    issues = validate_deployment_set([a, train])
    assert any(i.startswith("shared-rw-network-volume") for i in issues)


def test_template_loader_refuses_unknown_binding_keys_and_non_list():
    raw = json.loads((REPO_ROOT / "infra/runpod/deployments/aivo-ali-inference-a.json").read_text())
    raw.pop("$comment", None)
    with_extra = json.loads(json.dumps(raw))
    with_extra["storageBindings"][0]["accessKey"] = "AKIA0000000000000000"
    with pytest.raises(ConfigLoadError, match="unknown-storage-binding-keys"):
        load_config_dict(with_extra)
    not_list = json.loads(json.dumps(raw))
    not_list["storageBindings"] = {"purpose": "weights-cache"}
    with pytest.raises(ConfigLoadError, match="storage-bindings-not-a-list"):
        load_config_dict(not_list)
    config = load_config_dict(raw)
    assert config.storage_bindings[0].purpose == "weights-cache"
    assert "storageBindings" in config.to_dict()


# ── verification against the provider, BEFORE any POST ────────────────


@pytest.mark.parametrize(
    "volumes, marker",
    [
        ({}, "storage-volume-missing:weights-cache:vol-ks2-cache"),
        ({"vol-ks2-cache": {"sizeGb": 300, "dataCenterId": "US-TX-3"}}, "storage-volume-wrong-dc"),
        (
            {"vol-ks2-cache": {"sizeGb": 100, "dataCenterId": "US-KS-2"}},
            "storage-volume-undersized",
        ),
        (
            {
                "vol-ks2-cache": {
                    "sizeGb": 300,
                    "dataCenterId": "US-KS-2",
                    "ownerId": "someone-else",
                }
            },
            "storage-volume-wrong-owner",
        ),
    ],
)
def test_missing_wrong_dc_undersized_or_wrong_owner_refuses_before_post(tmp_path, volumes, marker):
    client = _client(**volumes)
    lifecycle = _lifecycle(tmp_path, client)
    lifecycle.expected_volume_owner = "our-account"
    result = lifecycle.create(_inference())
    assert result.outcome == "refused", result.detail
    assert marker in result.detail
    assert client.pods == {}
    assert not any(op == "create_pod" for op, _ in client.calls), "refused BEFORE any POST"
    assert result.receipt["storageVerification"]["verified"] is False
    # P09: storage is verified (read-only) BEFORE any intent or reservation
    assert lifecycle.budget_ledger.status()["outstandingUsd"] == 0


def test_a_provider_record_missing_a_critical_field_is_unknown_never_verified(tmp_path):
    client = _client(**{"vol-ks2-cache": {"dataCenterId": "US-KS-2"}})  # sizeGb omitted
    verification = verify_storage_before_create(client, _inference())
    assert verification.summary() == {"weights-cache": "unknown"}
    assert verification.verified is False
    assert any(
        i.startswith("storage-volume-field-omitted:weights-cache:sizeGb")
        for i in verification.issues
    )
    result = _lifecycle(tmp_path, client).create(_inference())
    assert result.outcome == "refused" and client.pods == {}
    verdict, issues = verify_network_volume(
        _cache(), {"id": "vol-ks2-cache", "sizeGb": 300, "dataCenterId": "US-KS-2"}
    )
    assert (verdict, issues) == ("verified", [])
    # an unpinned binding is a mismatch (nothing to read back), not unknown
    verification = verify_storage_before_create(
        client, _inference(storage_bindings=(_cache(resource_id=None),))
    )
    assert verification.summary() == {"weights-cache": "mismatch"}


def test_object_store_bindings_are_not_provider_verifiable_and_do_not_block(tmp_path):
    client = _client(**{"vol-ks2-train": {"sizeGb": 750, "dataCenterId": "US-KS-2"}})
    verification = verify_storage_before_create(client, _training())
    assert verification.summary() == {
        "checkpoint-staging": "verified",
        "authoritative-artifacts": "unknown",
    }
    assert verification.verified is True
    row = next(b for b in verification.bindings if b["purpose"] == "authoritative-artifacts")
    assert row["providerVerifiable"] is False
    # and no raw id rides in the verification record
    assert "vol-ks2-train" not in json.dumps(verification.to_dict())


def test_the_exact_volume_id_is_sent_and_nothing_ambient_is_substituted(tmp_path, monkeypatch):
    monkeypatch.setenv("RUNPOD_NETWORK_VOLUME_ID", "ambient-volume")
    monkeypatch.setenv("AIVO_OBJECT_STORE_BUCKET", "ambient-bucket")
    client = _client(**{"vol-ks2-cache": {"sizeGb": 300, "dataCenterId": "US-KS-2"}})
    lifecycle = _lifecycle(tmp_path, client)
    spec = lifecycle.render_spec(_inference())
    assert spec["networkVolumeId"] == "vol-ks2-cache"
    assert "volumeGb" not in spec and "volumeInGb" not in spec
    assert spec["storagePolicy"]["providerEnforced"] is False
    assert spec["storagePolicy"]["readOnlyMounts"] == ["/models"]
    runtime = json.loads(spec["env"]["AIVO_STORAGE_BINDINGS"])
    assert runtime[0]["mountPath"] == "/models" and runtime[0]["accessMode"] == "ro"
    assert "vol-ks2-cache" not in spec["env"]["AIVO_STORAGE_BINDINGS"], "ids ride as fingerprints"
    result = lifecycle.create(_inference())
    assert result.outcome == "ok", result.detail
    record = client.pods[result.pod["id"]]
    assert record["networkVolumeId"] == "vol-ks2-cache" and record["volumeInGb"] is None
    assert "ambient" not in json.dumps(record)
    # an unpinned template renders null, never a substitute
    unpinned = lifecycle.render_spec(_inference(storage_bindings=(_cache(resource_id=None),)))
    assert unpinned["networkVolumeId"] is None
    assert (
        lifecycle.create(_inference(storage_bindings=(_cache(resource_id=None),))).outcome
        == "refused"
    )


def test_a_plan_receipt_never_carries_the_raw_volume_id(tmp_path):
    lifecycle = DeploymentLifecycle(FakeRunPodClient(), tmp_path / "receipts")
    result = lifecycle.plan(_inference())
    assert result.outcome == "ok"
    assert "vol-ks2-cache" not in json.dumps(result.receipt)
    assert "vol-ks2-cache" not in json.dumps(result.to_dict())


# ── reconciliation: verified / mismatch / unknown ─────────────────────


def test_diff_states_reports_a_verdict_per_field_and_omissions_are_unknown(tmp_path):
    lifecycle = DeploymentLifecycle(FakeRunPodClient(), tmp_path / "receipts")
    spec = lifecycle.render_spec(_inference())
    actual = {
        "imageName": spec["imageName"],
        "gpuTypeId": "NVIDIA H100 80GB HBM3",
        "gpuCount": 1,
        "cloudType": "SECURE",
        "dataCenterId": "US-KS-2",
        "networkVolumeId": "vol-ks2-cache",
        "volumeMountPath": "/models",
        "containerDiskInGb": None,
        "costPerHr": 1.1,
        "ports": [],
        "env": None,
    }
    rows = diff_states(spec, actual)
    by_field = {r["field"]: r["verdict"] for r in rows}
    assert by_field["imageName"] == "verified" and by_field["networkVolumeId"] == "verified"
    assert by_field["gpuTypeId"] == "mismatch"
    assert by_field["containerDiskGb"] == "unknown" and by_field["envNames"] == "unknown"
    summary = reconciliation_summary(rows)
    assert "gpuTypeId" in summary["mismatch"] and "envNames" in summary["unknown"]
    assert set(summary) == {"verified", "mismatch", "unknown"}


def test_sync_holds_when_the_provider_omits_a_critical_field(tmp_path):
    client = _client(**{"vol-ks2-cache": {"sizeGb": 300, "dataCenterId": "US-KS-2"}})
    lifecycle = _lifecycle(tmp_path, client)
    created = sync_deployment(_inference(), client, lifecycle, execute=True)
    assert created["outcome"] == "ok" and created["action"] == "created"
    in_sync = sync_deployment(_inference(), client, lifecycle, execute=True)
    assert in_sync["outcome"] == "ok" and in_sync["action"] == "none"
    assert (
        in_sync["reconciliation"]["mismatch"] == [] and in_sync["reconciliation"]["unknown"] == []
    )
    assert "networkVolumeId" in in_sync["reconciliation"]["verified"]
    pod_id = next(iter(client.pods))
    client.pods[pod_id]["networkVolumeId"] = None  # the provider stops echoing it
    held = sync_deployment(_inference(), client, lifecycle, execute=True)
    assert held["outcome"] == "hold" and held["action"] == "none"
    assert "reconciliation-unknown:networkVolumeId" in held["detail"]
    assert held["reconciliation"]["unknown"] == ["networkVolumeId"]
    assert len(client.pods) == 1
    client.pods[pod_id]["networkVolumeId"] = "vol-other"  # echoed, but not ours
    drift = sync_deployment(_inference(), client, lifecycle, execute=True)
    assert drift["outcome"] == "refused" and "immutable-drift:networkVolumeId" in drift["detail"]


# ── the declared policy agrees with the code ──────────────────────────


def test_object_storage_policy_declares_the_enforced_bindings_and_access_classes():
    policy = json.loads(POLICY.read_text(encoding="utf-8"))
    declared = policy["storageBindings"]
    assert declared["purposes"] == list(STORAGE_PURPOSES)
    assert declared["kinds"] == list(STORAGE_KINDS)
    assert declared["accessModes"] == list(STORAGE_ACCESS_MODES)
    assert declared["purposeKind"] == PURPOSE_KIND
    assert declared["weightsCacheObjectClasses"] == list(WEIGHTS_CACHE_OBJECT_CLASSES)
    for workload, required in REQUIRED_BINDINGS.items():
        assert declared["required"][workload] == {k: list(v) for k, v in required.items()}
    classes = policy["accessClasses"]
    for access_class, principal in ACCESS_CLASS_PRINCIPAL.items():
        assert classes[access_class]["principal"] == principal
        expected = ACCESS_CLASS_OBJECT_CLASSES[access_class]
        declared_classes = classes[access_class]["objectClasses"]
        assert declared_classes == "all" or declared_classes == list(expected)
    assert policy["servingCache"]["providerEnforcedReadOnly"] is False
    assert policy["atomicWrites"]["objectLock"].startswith("NOT provided")


# ── private data never enters a shared cache ──────────────────────────


@pytest.mark.parametrize(
    "prefix, marker",
    [
        (
            "released-shards/aivo-educore-sft/" + "e" * 64,
            "cache-refuses-object-class:released-shards",
        ),
        ("raw-sources/learner-uploads/" + "e" * 64, "cache-refuses-object-class:raw-sources"),
        ("checkpoints/camp/run/step-1", "cache-refuses-object-class:checkpoints"),
        ("receipts/training", "cache-refuses-object-class:receipts"),
        ("snapshots/educore/latest", "cache-refuses-mutable-segment:latest"),
        ("../snapshots/educore", "cache-refuses-unsafe-prefix"),
        ("classroom-uploads/x", "cache-refuses-prefix-outside-layout"),
    ],
)
def test_only_released_model_classes_may_enter_the_weights_cache(prefix, marker):
    assert any(i.startswith(marker) for i in cache_prefix_issues(prefix))
    assert cache_prefix_issues("snapshots/educore/" + "d" * 40) == []
    assert cache_prefix_issues("adapters/aivo-ali-pedagogy-v0.1") == []


def test_sync_refuses_released_shards_before_fetching_a_single_byte(tmp_path):
    class _Store(LocalDirObjectStore):
        fetched = 0

        def fetch_snapshot(self, snapshot_path, dest):
            _Store.fetched += 1
            return super().fetch_snapshot(snapshot_path, dest)

    receipt = sync_snapshot_to_cache(
        _Store(tmp_path / "store"),
        "released-shards/aivo-educore-sft/" + "e" * 64,
        tmp_path / "cache",
        DIGEST_A,
        "us",
    )
    assert receipt["outcome"] == "refused"
    assert any(
        i.startswith("cache-refuses-object-class:released-shards") for i in receipt["issues"]
    )
    assert _Store.fetched == 0 and not (tmp_path / "cache").exists()


# ── sealed read-only cache the runtime enforces ───────────────────────


def _snapshot(tmp_path: Path) -> tuple[Path, dict]:
    snap = tmp_path / "snap"
    snap.mkdir()
    (snap / "model.safetensors").write_bytes(b"\x00" * 128)
    (snap / "config.json").write_text('{"model_type": "tiny"}')
    (snap / "tokenizer.json").write_text("{}")
    rows = [
        {"path": p.name, "sha256": sha256_file(p), "byteSize": p.stat().st_size}
        for p in sorted(snap.iterdir())
    ]
    manifest = build_manifest(rows, "huggingface", "d" * 40, "2026-09-22T00:00:00Z", DIGEST_A)
    write_manifest(snap, manifest)
    return snap, manifest


def test_sealed_cache_detects_a_writer_that_changes_files_after_verification(tmp_path):
    snap, _ = _snapshot(tmp_path)
    manifest = seal_cache_dir(snap)
    assert stat_mod.S_IMODE((snap / "config.json").stat().st_mode) == 0o444
    assert stat_mod.S_IMODE(snap.stat().st_mode) == 0o555
    assert sealed_manifest_path(snap).is_file()
    assert verify_sealed_cache(snap, manifest["manifestDigest"])["outcome"] == "ok"
    assert verify_sealed_cache(snap, "sha256:" + "f" * 64)["outcome"] == "failed"
    # another writer (root, or a mount without the mode bits) changes a file
    os.chmod(snap, 0o755)
    os.chmod(snap / "config.json", 0o644)
    (snap / "config.json").write_text('{"model_type": "swapped"}')
    result = verify_sealed_cache(snap, manifest["manifestDigest"])
    assert result["outcome"] == "failed"
    assert any(i.startswith("sealed-file-changed:config.json") for i in result["issues"])
    assert any(i.startswith("sealed-mode-drift") for i in result["issues"])
    (snap / "extra.bin").write_bytes(b"x")
    result = verify_sealed_cache(snap, manifest["manifestDigest"])
    assert any(i.startswith("sealed-file-added:extra.bin") for i in result["issues"])
    # a rewritten seal that re-blesses the new bytes is refused too
    sealed = sealed_manifest_path(snap)
    os.chmod(sealed, 0o644)
    doc = json.loads(sealed.read_text())
    doc["entries"] = []
    sealed.write_text(json.dumps(doc))
    result = verify_sealed_cache(snap, manifest["manifestDigest"])
    assert any(i.startswith("sealed-manifest-self-digest-mismatch") for i in result["issues"])


def test_cache_sync_seals_and_the_sealed_entry_still_verifies_as_a_cache(tmp_path):
    snap, manifest = _snapshot(tmp_path)
    store_root = tmp_path / "store"
    (store_root / "snapshots").mkdir(parents=True)
    shutil.copytree(snap, store_root / "snapshots" / "educore")
    receipt = sync_snapshot_to_cache(
        LocalDirObjectStore(store_root),
        "snapshots/educore",
        tmp_path / "cache-volume",
        manifest["digests"]["weightsDigest"],
        "us",
    )
    assert receipt["outcome"] == "ok", receipt
    cache_dir = Path(receipt["cacheDir"])
    assert verify_sealed_cache(cache_dir, receipt["sealedManifestDigest"])["outcome"] == "ok"
    assert verify_cache_entry(cache_dir, manifest["digests"]["weightsDigest"])["outcome"] == "ok"


def test_serving_uid_cannot_write_the_sealed_cache_or_says_why_not(tmp_path):
    snap, _ = _snapshot(tmp_path)
    seal_cache_dir(snap)
    result = serving_uid_cannot_write(snap)
    if os.geteuid() == 0:
        assert result["outcome"] == "not_applicable" and "root" in result["detail"]
    else:
        assert result["outcome"] == "ok", result
        assert all(a["refused"] for a in result["attempts"])
    assert sorted(p.name for p in snap.iterdir()) == [
        "acquisition_manifest.json",
        "config.json",
        "model.safetensors",
        "tokenizer.json",
    ], "no probe file survives"


# ── access classes and separate authoritative storage ─────────────────


def test_store_for_refuses_a_mismatched_principal_and_read_classes_never_put(tmp_path):
    with pytest.raises(StorageRefused, match="access-class-principal-mismatch:cache-sync"):
        store_for("cache-sync", "aivo-model-training-rw", local_root=tmp_path / "s")
    with pytest.raises(StorageRefused, match="access-class-principal-mismatch:training-write"):
        store_for("training-write", "aivo-model-inference-ro", local_root=tmp_path / "s")
    with pytest.raises(StorageRefused, match="unknown-access-class"):
        store_for("admin", "aivo-model-training-rw", local_root=tmp_path / "s")
    source = tmp_path / "blob.bin"
    source.write_bytes(b"receipt")
    digest = storage_mod.sha256_file(source)
    writer = store_for("training-write", "aivo-model-training-rw", local_root=tmp_path / "s")
    receipt_key = f"receipts/training/{digest}.json"
    assert writer.put(receipt_key, source)["outcome"] == "stored"
    reader = store_for("inference-read", "aivo-model-inference-ro", local_root=tmp_path / "s")
    with pytest.raises(StorageRefused, match="access-class-read-only:inference-read"):
        reader.put(f"adapters/x/{digest}/a.bin", source)
    with pytest.raises(StorageRefused, match="principal-may-not-write"):
        LocalDirArtifactStore(tmp_path / "s", principal="aivo-model-inference-ro").put(
            f"adapters/x/{digest}/a.bin", source
        )
    cache = store_for("cache-sync", "aivo-model-inference-ro", local_root=tmp_path / "s")
    with pytest.raises(
        StorageRefused, match="access-class-object-class-refused:cache-sync:receipts"
    ):
        cache.get(receipt_key, tmp_path / "out.json")
    with pytest.raises(StorageRefused, match="access-class-read-only:cache-sync"):
        store_for("cache-sync", "aivo-model-inference-ro", local_root=tmp_path / "s").put(
            f"adapters/x/{digest}/a.bin", source
        )
    evidence = store_for("evidence-sign", "aivo-model-training-rw", local_root=tmp_path / "s")
    with pytest.raises(StorageRefused, match="access-class-object-class-refused:evidence-sign"):
        evidence.put(f"adapters/x/{digest}/a.bin", source)


def test_cache_loss_cannot_destroy_authoritative_receipts(tmp_path):
    authoritative = LocalDirArtifactStore(tmp_path / "authoritative")
    receipt = tmp_path / "receipt.json"
    receipt.write_text('{"kind": "training-receipt", "status": "completed"}')
    digest = storage_mod.sha256_file(receipt)
    key = f"receipts/training/{digest}.json"
    assert authoritative.put(key, receipt)["outcome"] == "stored"
    # the SEPARATE cache volume (a different binding) is lost entirely
    snap, manifest = _snapshot(tmp_path)
    store_root = tmp_path / "store"
    (store_root / "snapshots").mkdir(parents=True)
    shutil.copytree(snap, store_root / "snapshots" / "educore")
    synced = sync_snapshot_to_cache(
        LocalDirObjectStore(store_root),
        "snapshots/educore",
        tmp_path / "cache-volume",
        manifest["digests"]["weightsDigest"],
        "us",
    )
    assert synced["outcome"] == "ok"
    for child in [*sorted((tmp_path / "cache-volume").rglob("*"), reverse=True)]:
        os.chmod(child, 0o700 if child.is_dir() else 0o600)
    shutil.rmtree(tmp_path / "cache-volume")
    assert not (tmp_path / "cache-volume").exists()
    assert authoritative.exists(key)
    fetched = authoritative.get(key, tmp_path / "restored.json")
    assert fetched["sha256"] == digest
    # and the receipt can never be replaced with different bytes
    other = tmp_path / "other.json"
    other.write_text('{"kind": "training-receipt", "status": "forged"}')
    with pytest.raises(StorageRefused, match=r"key-digest-mismatch|write-once"):
        authoritative.put(key, other)


# ── persistence proof on a DIFFERENT Pod ──────────────────────────────


def test_recreate_verification_needs_a_different_pod_not_just_a_restart(tmp_path, monkeypatch):
    monkeypatch.setattr(storage_mod, "instance_fingerprint", lambda: "inst-a")
    state = write_probe_object(
        tmp_path / "ckpt", size_bytes=4096, environ={"RUNPOD_POD_ID": "pod-a"}
    )
    assert state["podIdSha256"] and state["manifest"]["manifestDigest"]
    # same Pod id, same instance: a plain re-run
    same = recreate_verification(tmp_path / "ckpt", environ={"RUNPOD_POD_ID": "pod-a"})
    assert same["outcome"] == "HOLD" and "SAME Pod id" in same["detail"]
    # a stop/start (new instance) of the SAME Pod is still not a recreate
    monkeypatch.setattr(storage_mod, "instance_fingerprint", lambda: "inst-a2")
    restarted = recreate_verification(tmp_path / "ckpt", environ={"RUNPOD_POD_ID": "pod-a"})
    assert restarted["outcome"] == "HOLD" and restarted["podChanged"] is False
    # Pod identity absent on the second side: HOLD, never PASS
    missing = recreate_verification(tmp_path / "ckpt", environ={})
    assert missing["outcome"] == "HOLD" and missing["podIdObservedOnBothSides"] is False
    # a DIFFERENT Pod on the same volume: PASS with checkpoint + manifest intact
    monkeypatch.setattr(storage_mod, "instance_fingerprint", lambda: "inst-b")
    recreated = recreate_verification(tmp_path / "ckpt", environ={"RUNPOD_POD_ID": "pod-b"})
    assert recreated["outcome"] == "PASS", recreated
    assert recreated["podChanged"] and recreated["instanceChanged"]
    assert recreated["manifestDigest"] == state["manifest"]["manifestDigest"]
    assert "pod-a" not in json.dumps(state) and "pod-b" not in json.dumps(recreated)
    # a tampered checkpoint or a rewritten manifest on Pod B is FAIL
    (tmp_path / "ckpt" / "aivo-persistence-probe.bin").write_bytes(b"corrupt")
    assert (
        recreate_verification(tmp_path / "ckpt", environ={"RUNPOD_POD_ID": "pod-b"})["outcome"]
        == "FAIL"
    )


def test_persistence_cli_has_a_recreate_phase(tmp_path):
    sys.path.insert(0, str(REPO_ROOT / "infra" / "runpod" / "scripts"))
    import storage_persistence_test

    assert "recreate" in storage_persistence_test.PHASES
    out = tmp_path / "storage.json"
    rc = storage_persistence_test.main(
        [
            "--phase",
            "recreate",
            "--checkpoint-dir",
            str(tmp_path / "ckpt"),
            "--out",
            str(out),
            "--local-store-root",
            str(tmp_path / "store"),
        ]
    )
    record = json.loads(out.read_text())
    assert rc == 1 and record["phaseStatuses"]["recreate"] == "FAIL"  # no write phase happened
    assert "probe-state-missing" in record["phases"]["recreate"]["issues"][0]
