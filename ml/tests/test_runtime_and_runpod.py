"""Runtime hardening, startup validation, RunPod lifecycle, cache sync,
load-test matrix and cost model (Prompt 03). Local fakes only — no
credentials, no GPUs, no spend."""

from __future__ import annotations

import json
import sys
from dataclasses import replace
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
for extra in (
    REPO_ROOT / "ml" / "runtime",
    REPO_ROOT / "infra" / "runpod",
    REPO_ROOT / "load-tests" / "model-serving",
):
    if str(extra) not in sys.path:
        sys.path.insert(0, str(extra))

import adapter  # noqa: E402
import cost_model  # noqa: E402
import failure_recovery  # noqa: E402
import matrix  # noqa: E402
import startup_validation  # noqa: E402
import vllm_config  # noqa: E402
from aivo_runpod.budget import BudgetLedger  # noqa: E402
from aivo_runpod.cache_sync import (  # noqa: E402
    LocalDirObjectStore,
    sync_snapshot_to_cache,
    verify_cache_entry,
)
from aivo_runpod.client import (  # noqa: E402
    FakeRunPodClient,
    RunPodSdkClient,
    RunPodUnavailable,
    scrub,
)
from aivo_runpod.config import (  # noqa: E402
    DEPLOYMENT_HYPOTHESES,
    VIDEO_STARTUP_ARGV,
    DeploymentConfig,
    SecretRef,
    SpendControls,
)
from aivo_runpod.drain import FakeAdmission  # noqa: E402
from aivo_runpod.lifecycle import DeploymentLifecycle  # noqa: E402
from aivo_runpod.storage_bindings import StorageBinding  # noqa: E402
from aivo_runpod.watchdog import start_lease  # noqa: E402
from runpod_funded_testkit import funded  # noqa: E402

DIGEST_A = "sha256:" + "a" * 64
DIGEST_B = "sha256:" + "b" * 64
KEY_ENV = {"AIVO_TRAINING_RECEIPT_KEY_V1": "test-key-p3"}


@pytest.fixture(autouse=True)
def _signing_key(monkeypatch):
    for name, value in KEY_ENV.items():
        monkeypatch.setenv(name, value)


# ── vLLM hardening ────────────────────────────────────────────────────


def _config(**overrides):
    defaults = {
        "model_snapshot_dir": "/models/aivo-educore",
        "served_model_name": "aivo-educore",
        "weights_digest": DIGEST_A,
    }
    defaults.update(overrides)
    return vllm_config.VllmRuntimeConfig(**defaults)


def test_hardened_config_is_approved_and_emits_no_forbidden_flags():
    config = _config()
    assert vllm_config.validate_runtime_config(config) == []
    args = config.to_args()
    assert "--trust-remote-code" not in args
    assert "--enable-lora" not in args
    # vLLM >= 0.10 removed --disable-log-requests; the pinned image (v0.33.0)
    # only understands the BooleanOptionalAction negative.
    assert "--no-enable-log-requests" in args
    assert "--disable-log-requests" not in args and "--enable-log-requests" not in args
    assert args[args.index("--generation-config") + 1] == "vllm"
    env = config.to_env()
    assert env["VLLM_ALLOW_RUNTIME_LORA_UPDATING"] == "0"
    assert env["AIVO_RUNTIME_EGRESS_DISABLED"] == "1"
    assert env["HF_HUB_OFFLINE"] == "1"


def test_non_loopback_binding_is_refused():
    issues = vllm_config.validate_runtime_config(_config(host="0.0.0.0"))
    assert any("runtime-bound-non-loopback" in i for i in issues)


def test_request_logging_cannot_be_re_enabled_through_extra_args():
    issues = vllm_config.validate_runtime_config(_config(extra_args=("--enable-log-requests",)))
    assert "forbidden-arg:--enable-log-requests" in issues
    # the vision limit rides as ONE token so it survives shell word-splitting
    args = _config(vision_enabled=True, limit_mm_per_prompt_image=4).to_args()
    assert "--limit-mm-per-prompt.image=4" in args and "image=4" not in args
    pinned = tuple(int(p) for p in vllm_config.PINNED_VLLM_TAG.lstrip("v").split("."))
    floor = tuple(int(p) for p in vllm_config.MIN_VLLM_VERSION_FOR_POOLS.split("."))
    assert pinned >= floor


def test_dynamic_lora_env_is_refused():
    issues = vllm_config.validate_runtime_config(
        _config(), env={"VLLM_ALLOW_RUNTIME_LORA_UPDATING": "1"}
    )
    assert any("forbidden-env-enabled:VLLM_ALLOW_RUNTIME_LORA_UPDATING" in i for i in issues)


def test_remote_code_env_is_refused():
    issues = vllm_config.validate_runtime_config(_config(), env={"VLLM_TRUST_REMOTE_CODE": "true"})
    assert any("VLLM_TRUST_REMOTE_CODE" in i for i in issues)


def test_non_local_model_and_unpinned_digest_refused():
    issues = vllm_config.validate_runtime_config(
        _config(model_snapshot_dir="Qwen/Qwen3.5-9B", weights_digest="latest")
    )
    assert any("model-not-local-snapshot" in i for i in issues)
    assert any("weights-digest-invalid" in i for i in issues)


def test_preloaded_adapters_require_digests():
    bad = vllm_config.PreloadedAdapter(name="pedagogy", path="rel/path", digest="nope")
    issues = vllm_config.validate_runtime_config(_config(preloaded_adapters=(bad,)))
    assert any("adapter-path-not-absolute" in i for i in issues)
    assert any("adapter-digest-invalid" in i for i in issues)


def test_posture_report_records_the_security_claims():
    report = vllm_config.runtime_posture_report(_config())
    assert report["approved"] is True
    assert report["trustRemoteCode"] is False
    assert report["runtimeLoraUpdatingEnabled"] is False
    assert report["publiclyReachable"] is False
    assert report["apiKeyIsSoleControl"] is False


# ── Runtime adapter (no identity leak, bounds clamped) ────────────────


def test_adapter_clamps_output_tokens_to_the_runtime_ceiling():
    bounds = adapter.RuntimeBounds(max_output_tokens=256)
    _, payload = adapter.build_runtime_payload(
        {"messages": [{"role": "user", "content": "hi"}], "maxOutputTokens": 100000},
        "aivo-educore",
        bounds,
        {"requestId": "r", "cacheSalt": "salt"},
    )
    assert payload["max_tokens"] == 256


def test_adapter_refuses_to_forward_identity_claims():
    with pytest.raises(adapter.AdapterRefused, match="identity-claim-would-be-forwarded"):
        adapter.build_runtime_payload(
            {"messages": [{"role": "user", "content": "hi", "tenantId": "acme"}]},
            "aivo-educore",
            adapter.RuntimeBounds(),
            {"requestId": "r", "cacheSalt": "salt"},
        )


def test_adapter_uses_cache_salt_not_identity_as_user():
    _, payload = adapter.build_runtime_payload(
        {"prompt": "explain fractions"},
        "aivo-educore",
        adapter.RuntimeBounds(),
        {"requestId": "r", "cacheSalt": "derived-salt"},
    )
    assert payload["user"] == "derived-salt"


def test_adapter_enforces_input_and_image_bounds():
    bounds = adapter.RuntimeBounds(max_input_chars=10, max_images=1)
    with pytest.raises(adapter.AdapterRefused, match="input-too-large"):
        adapter.build_runtime_payload({"prompt": "x" * 50}, "m", bounds, {"cacheSalt": "s"})
    with pytest.raises(adapter.AdapterRefused, match="too-many-images"):
        adapter.build_runtime_payload(
            {"prompt": "x", "images": ["a", "b"]}, "m", bounds, {"cacheSalt": "s"}
        )


def test_normalized_response_never_echoes_the_prompt():
    normalized = adapter.normalize_runtime_response(
        {
            "choices": [{"message": {"content": "an answer"}, "finish_reason": "stop"}],
            "usage": {"prompt_tokens": 10, "completion_tokens": 5, "total_tokens": 15},
        }
    )
    assert normalized["text"] == "an answer"
    assert normalized["usage"]["inputTokens"] == 10
    assert "prompt" not in normalized


# ── Startup validation (readiness gate) ──────────────────────────────


def _snapshot(tmp_path):
    """A real, verified Prompt-02 snapshot to validate against."""
    import numpy as np
    from safetensors.numpy import save_file

    from aivo_ml.acquisition import AcquisitionPolicy, LocalDirProvider, acquire

    rev = "c" * 40
    repo = tmp_path / "repos" / "Acme" / "Tiny" / rev
    repo.mkdir(parents=True)
    (repo / "config.json").write_text(json.dumps({"model_type": "tiny", "hidden_size": 8}))
    (repo / "tokenizer_config.json").write_text(
        json.dumps({"tokenizer_class": "PreTrainedTokenizerFast"})
    )
    (repo / "tokenizer.json").write_text(json.dumps({"version": "1.0"}))
    (repo / "README.md").write_text("# synthetic\n")
    (repo / "LICENSE.txt").write_text("synthetic license\n")
    save_file({"w": np.zeros((2, 2), dtype=np.float32)}, str(repo / "model.safetensors"))
    snapshot, _ = acquire(
        {"candidateId": "cand-p3", "provider": "huggingface", "modelRef": "hf:Acme/Tiny"},
        LocalDirProvider(tmp_path / "repos"),
        AcquisitionPolicy(),
        tmp_path / "cache",
        revision=rev,
    )
    return tmp_path / "cache/models/huggingface/Acme/Tiny" / rev, snapshot


def test_startup_blocks_readiness_when_steps_cannot_be_proven(tmp_path):
    snap_dir, snapshot = _snapshot(tmp_path)
    report = startup_validation.validate_startup(
        startup_validation.StartupInputs(
            deployment_id="dep-1",
            replica_name="aivo-ali-inference-a",
            snapshot_dir=str(snap_dir),
            expected_weights_digest=snapshot["weightsDigest"],
            expected_image_digest=DIGEST_B,
            served_model_name="aivo-educore",
        ),
        env={},  # no image digest, no smoke endpoint
    )
    assert not report.ready
    assert any("container_identity" in b for b in report.blockers())
    # The hash check itself PASSED against a real verified snapshot.
    hashes = next(s for s in report.steps if s.name == "model_snapshot_hashes")
    assert hashes.result == "pass"


def test_startup_detects_a_tampered_cache(tmp_path):
    snap_dir, snapshot = _snapshot(tmp_path)
    from aivo_ml.acquisition.cache import thaw_snapshot

    thaw_snapshot(snap_dir)
    (snap_dir / "README.md").write_text("# tampered\n")
    report = startup_validation.validate_startup(
        startup_validation.StartupInputs(
            deployment_id="dep-1",
            replica_name="a",
            snapshot_dir=str(snap_dir),
            expected_weights_digest=snapshot["weightsDigest"],
            expected_image_digest=DIGEST_B,
            served_model_name="aivo-educore",
        ),
        env={"AIVO_RUNTIME_IMAGE_DIGEST": DIGEST_B},
    )
    assert not report.ready
    assert any("model_snapshot_hashes" in b for b in report.blockers())


def _approved_snapshot_document(tmp_path, snapshot):
    """CC-10: the signed approval chain the startup gate now requires."""
    from aivo_ml.acquisition import apply_approval
    from aivo_ml.acquisition.approvals import APPROVAL_STATES, ApprovalRecord
    from aivo_ml.receipts import keyring_from_env

    kinds = {
        "security_reviewed": "security",
        "license_reviewed": "legal",
        "benchmark_qualified": "educational",
        "approved_for_adaptation": "release",
    }
    doc = snapshot
    for state in APPROVAL_STATES[1:]:
        record = ApprovalRecord(
            snapshot_id=doc["snapshotId"],
            weights_digest=doc["weightsDigest"],
            from_state=doc["approvalState"],
            to_state=state,
            review_kind=kinds[state],
            reviewer="dr.reviewer",
            decided_at="2026-08-28T12:00:00Z",
            rationale="synthetic test decision",
        )
        record.sign(keyring_from_env())
        doc = apply_approval(doc, record)
    path = tmp_path / "snapshot.approved.json"
    path.write_text(json.dumps(doc, sort_keys=True))
    return path


def test_startup_all_steps_pass_with_injected_probes(tmp_path):
    snap_dir, snapshot = _snapshot(tmp_path)
    report = startup_validation.validate_startup(
        startup_validation.StartupInputs(
            deployment_id="dep-1",
            replica_name="a",
            snapshot_dir=str(snap_dir),
            expected_weights_digest=snapshot["weightsDigest"],
            expected_image_digest=DIGEST_B,
            served_model_name="aivo-educore",
            expected_manifest_digest=snapshot["fileManifestDigest"],
            snapshot_document_path=str(_approved_snapshot_document(tmp_path, snapshot)),
        ),
        env={"AIVO_RUNTIME_IMAGE_DIGEST": DIGEST_B, **KEY_ENV},
        smoke_runner=lambda name: ("pass", f"{name} ok"),
        egress_probe=lambda: ("pass", "hosted providers unreachable"),
        public_access_probe=lambda: ("pass", "public port refused"),
        receipt_signer=lambda payload: {**payload, "signature": {"alg": "test"}},
    )
    # CC-10: the weight supply-chain step passed on the approved snapshot.
    assert next(s for s in report.steps if s.name == "safetensors").result == "pass"
    offline = next(s for s in report.steps if s.name == "offline_load")
    # Three honest states, not two: transformers absent -> blocked_real_env;
    # transformers present but rejecting this synthetic `tiny` architecture ->
    # fail. Both must leave the replica NOT ready — only a genuine offline load
    # may pass. Asserting `ready` unconditionally here would have made the test
    # depend on transformers being uninstalled.
    if offline.result in ("blocked_real_env", "fail"):
        assert not report.ready  # honest: unverifiable/failed never passes
        assert any("offline_load" in b for b in report.blockers())
    else:
        assert report.ready
    assert report.receipt is not None
    assert len(report.steps) == len(startup_validation.STEP_NAMES)


def test_startup_refuses_dynamic_lora_env(tmp_path):
    snap_dir, snapshot = _snapshot(tmp_path)
    report = startup_validation.validate_startup(
        startup_validation.StartupInputs(
            deployment_id="dep-1",
            replica_name="a",
            snapshot_dir=str(snap_dir),
            expected_weights_digest=snapshot["weightsDigest"],
            expected_image_digest=DIGEST_B,
            served_model_name="m",
        ),
        env={"AIVO_RUNTIME_IMAGE_DIGEST": DIGEST_B, "VLLM_ALLOW_RUNTIME_LORA_UPDATING": "1"},
    )
    assert any("dynamic_lora_disabled" in b for b in report.blockers())


# ── RunPod config + lifecycle ────────────────────────────────────────


def _deployment(**overrides):
    defaults = {
        "name": "aivo-ali-inference-a",
        "workload": "inference",
        "cloud_type": "SECURE_CLOUD",
        "gpu_profile": "rtx-6000-ada-48gb",
        "gpu_count": 1,
        "image_digest": DIGEST_A,
        "model_snapshot_digest": DIGEST_B,
        "region": "us",
        "data_center_ids": ("US-KS-2",),
        "cost_ceiling_usd_per_hour": 1.2,
        "max_replicas": 2,
        "idempotency_key": "k-1",
        # CC-03: every deployment names its principal; a real create (execute
        # mode) also needs the snapshot's content-addressed object key.
        "principal": "aivo-model-inference-ro",
        "snapshot_object_key": "snapshots/aivo-educore/" + "c" * 40 + "/model.safetensors",
        # C03: the EXACT network volume the replica mounts read-only.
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


def _fake() -> FakeRunPodClient:
    """A provider that KNOWS the bound volume and quotes the GPU under the
    ceiling — what a create needs to pass storage + price verification."""
    client = FakeRunPodClient()
    client.volumes["vol-ks2-cache"] = {
        "id": "vol-ks2-cache",
        "name": "cache",
        "sizeGb": 300,
        "dataCenterId": "US-KS-2",
    }
    client.prices[("NVIDIA RTX 6000 Ada Generation", "US-KS-2")] = 1.1
    return client


def _execute_lifecycle(tmp_path, client):
    """C04/P09: execute admission needs a budget ledger and a LIVE resident
    supervisor's ack of the durable operation (the lease is only recorded)."""
    start_lease(tmp_path / "wd", "aivo-ali-inference-a", ttl_seconds=600)
    lifecycle, _supervisor = funded(
        tmp_path,
        client,
        ledger=BudgetLedger(tmp_path / "ledger.json", aggregate_cap_usd=1000.0),
        watchdog_lease=tmp_path / "wd" / "lease.json",
    )
    return lifecycle


def test_valid_secure_cloud_inference_config_validates():
    assert _deployment().validate() == []


def _video_deployment(**overrides):
    defaults = {
        "runtime_kind": "video",
        "gpu_profile": "h100-pcie-80gb",
        "adapter_digests": (DIGEST_A, DIGEST_B),
        "spend_controls": SpendControls(2, 15, True, 3),
        "secrets": (
            SecretRef("AIVO_VIDEO_RUNTIME_TOKEN", "AIVO_VIDEO_RUNTIME_TOKEN"),
            SecretRef("AIVO_TRAINING_RECEIPT_KEY_V1", "AIVO_SERVING_RECEIPT_KEY_V1"),
        ),
        "env": {
            "AIVO_VIDEO_VARIANT": "i2v-a14b",
            "AIVO_VIDEO_MODEL_VERSION": "c" * 40,
            "HF_HUB_OFFLINE": "1",
            "TRANSFORMERS_OFFLINE": "1",
            "AIVO_RUNTIME_EGRESS_DISABLED": "1",
            "AIVO_VIDEO_ARTIFACT_DIGEST": DIGEST_B,
            "AIVO_VIDEO_LORA_HIGH_DIGEST": DIGEST_A,
            "AIVO_VIDEO_LORA_LOW_DIGEST": DIGEST_B,
            **{
                prefix + suffix: "/models/video/" + prefix.lower() + suffix.lower()
                for prefix in ("AIVO_VIDEO_SNAPSHOT", "AIVO_VIDEO_LORA_HIGH", "AIVO_VIDEO_LORA_LOW")
                for suffix in ("_DIR", "_DOCUMENT")
            },
        },
    }
    defaults.update(overrides)
    return _deployment(**defaults)


def test_video_lane_renders_its_own_image_and_startup_through_funded_executor(tmp_path):
    from aivo_runpod.restv2 import build_create_body
    from aivo_runpod.sync import load_config_dict

    config = _video_deployment()
    assert config.validate_for_execute() == []
    assert load_config_dict(config.to_dict()).to_dict() == config.to_dict()
    client = _fake()
    client.prices[("NVIDIA H100 PCIe", "US-KS-2")] = 1.1
    lifecycle, supervisor = funded(tmp_path, client, cap=100)
    spec = lifecycle.render_spec(config)
    assert spec["imageName"].startswith("ghcr.io/artpromedia/aivo-video-worker@sha256:")
    body = build_create_body(spec, config.idempotency_key, network_volume_id="vol-ks2-cache")
    assert body["cmd"] == list(VIDEO_STARTUP_ARGV)
    result = lifecycle.create(config)
    assert result.outcome == "ok"
    assert lifecycle.operations.open_operations()
    assert supervisor.generation is not None
    text = replace(config, runtime_kind="text", image_repository="")
    assert "runtimeKind" not in text.to_dict()
    assert "dockerStartCmd" not in lifecycle.render_spec(text)


@pytest.mark.parametrize(
    "changes,issue",
    [
        ({"image_repository": "ghcr.io/artpromedia/aivo-ali-inference"}, "image-repository-workload-mismatch"),
        ({"gpu_profile": "l40s-48gb"}, "video-runtime-requires-80gb-profile"),
        ({"spend_controls": SpendControls()}, "spend-control-missing:maxRunHours"),
        ({"secrets": ()}, "video-runtime-token-reference-required"),
    ],
)
def test_video_lane_refuses_unsafe_configuration(changes, issue):
    assert any(issue in item for item in _video_deployment(**changes).validate_for_execute())


@pytest.mark.parametrize(
    "key,value,issue",
    [
        ("AIVO_VIDEO_VARIANT", "ti2v-5b", "video-variant-not-qualified"),
        ("AIVO_VIDEO_LORA_LOW_DIGEST", DIGEST_A, "video-adapter-digests-mismatch"),
        ("AIVO_VIDEO_SNAPSHOT_DIR", "/models/../other", "video-snapshot-path-outside-mount"),
        ("AIVO_VIDEO_LORA_HIGH_DOCUMENT", "/etc/high.json", "video-snapshot-path-outside-mount"),
        ("HF_HUB_OFFLINE", "0", "video-offline-control-required"),
    ],
)
def test_video_lane_refuses_wrong_artifacts_and_runtime_inputs(key, value, issue):
    config = _video_deployment()
    config = replace(config, env={**config.env, key: value})
    assert any(issue in item for item in config.validate_for_execute())


@pytest.mark.parametrize(
    "cloud,marker",
    [
        ("COMMUNITY_CLOUD", "never used for learner traffic"),
        ("INSTANT_CLUSTER", "not used for the initial"),
        ("RESERVED_CLUSTER", "before measured sustained demand"),
    ],
)
def test_non_secure_cloud_types_are_refused(cloud, marker):
    issues = _deployment(cloud_type=cloud).validate()
    assert any(marker in i for i in issues)


def test_multi_gpu_inference_pod_is_refused():
    issues = _deployment(gpu_count=2).validate()
    assert any("multi-gpu-inference-pod" in i for i in issues)


def test_writable_serving_cache_is_refused():
    issues = _deployment(volume_read_only=False).validate()
    assert any("serving-cache-writable" in i for i in issues)


def test_unpinned_image_and_missing_constraints_refused():
    issues = _deployment(image_digest="latest", data_center_ids=(), idempotency_key="").validate()
    assert any("image-digest-not-pinned" in i for i in issues)
    assert any("missing:dataCenterIds" in i for i in issues)
    assert any("missing:idempotencyKey" in i for i in issues)


def test_inline_secret_values_are_refused():
    issues = _deployment(
        env={"AIVO_RUNPOD_API_KEY": "rpa_ABCDEFGHIJKLMNOPQRSTUVWXYZ012345"}
    ).validate()
    assert any("secret-value-in-env" in i or "secret-value-inlined" in i for i in issues)


def test_secret_refs_are_names_only():
    config = _deployment(
        secrets=(
            SecretRef(env_var="AIVO_RUNTIME_PROXY_TOKEN", secret_name="AIVO_RUNTIME_PROXY_TOKEN"),
        )
    )
    assert config.validate() == []
    assert "secretRefs" in config.to_dict()


def test_hypotheses_are_recorded_as_unproven():
    assert DEPLOYMENT_HYPOTHESES["inference"]["proven"] is False
    assert DEPLOYMENT_HYPOTHESES["training"]["proven"] is False


def test_plan_is_a_pure_dry_run(tmp_path):
    lifecycle = DeploymentLifecycle(FakeRunPodClient(), tmp_path / "receipts")
    result = lifecycle.plan(_deployment())
    assert result.outcome == "ok"
    assert result.pod is not None and "spec" in result.pod
    assert result.receipt is not None
    assert list((tmp_path / "receipts").glob("*.json"))


def test_plan_refuses_an_unpinned_template(tmp_path):
    lifecycle = DeploymentLifecycle(FakeRunPodClient(), tmp_path / "receipts")
    result = lifecycle.plan(_deployment(image_digest=""))
    assert result.outcome == "refused"
    assert "image-digest-not-pinned" in result.detail


def test_create_is_idempotent_and_enforces_replica_cap(tmp_path):
    client = _fake()
    lifecycle = _execute_lifecycle(tmp_path, client)
    first = lifecycle.create(_deployment())
    second = lifecycle.create(_deployment())
    assert first.outcome == "ok", first.detail
    assert first.pod["id"] == second.pod["id"], "same idempotency key must not create twice"
    # the POST carried the EXACT bound volume id — never volumeInGb, never a bucket
    assert client.pods[first.pod["id"]]["networkVolumeId"] == "vol-ks2-cache"
    assert client.pods[first.pod["id"]]["volumeInGb"] is None
    # Cap: a third distinct replica beyond max_replicas=2 is refused.
    lifecycle.create(
        _deployment(name="aivo-ali-inference-b", idempotency_key="k-2", replica_index=1)
    )
    third = lifecycle.create(_deployment(name="aivo-ali-inference-c", idempotency_key="k-3"))
    assert third.outcome == "refused"
    assert "max-replicas-reached" in third.detail


def test_create_without_an_operation_store_or_ledger_is_refused_before_any_post(tmp_path):
    client = _fake()
    bare = DeploymentLifecycle(client, tmp_path / "receipts")
    result = bare.create(_deployment())
    assert result.outcome == "refused"
    assert "operation-store-required" in result.detail and "budget-ledger-required" in result.detail
    assert client.pods == {} and ("create_pod", "k-1") not in client.calls


def test_lifecycle_drain_stops_never_resumes_and_terminate_deletes(tmp_path):
    client = _fake()
    lifecycle = _execute_lifecycle(tmp_path, client)
    created = lifecycle.create(_deployment())
    pod_id = created.pod["id"]
    drained = lifecycle.drain(_deployment(), pod_id, admission=FakeAdmission(replicas=2))
    assert drained.outcome == "ok", drained.detail
    assert drained.pod["desiredStatus"] == "EXITED"
    assert not any(op == "start_pod" for op, _ in client.calls), "drain must never resume"
    assert lifecycle.terminate(_deployment(), pod_id).pod["desiredStatus"] == "TERMINATED"


def test_update_refuses_identity_mutation(tmp_path):
    client = _fake()
    lifecycle = _execute_lifecycle(tmp_path, client)
    created = lifecycle.create(_deployment())
    result = lifecycle.update(_deployment(), created.pod["id"], {"imageDigest": DIGEST_B})
    assert result.outcome == "refused"
    assert "unsupported-update" in result.detail and "immutable-fields" in result.detail
    assert result.receipt["applied"] == []


def test_control_plane_unavailable_is_blocked_real_env_with_operator_command(tmp_path):
    client = _fake()
    client.fail_next_create = True
    lifecycle = _execute_lifecycle(tmp_path, client)
    result = lifecycle.create(_deployment())
    assert result.outcome == "blocked_real_env"
    assert result.operator_command and "AIVO_RUNPOD_API_KEY" in result.operator_command


def test_sdk_client_without_key_is_blocked_real_env(monkeypatch):
    """No key OR no SDK — either way the real control plane is unavailable
    and the caller gets BLOCKED_REAL_ENV, never a silent success."""
    monkeypatch.delenv("AIVO_RUNPOD_API_KEY", raising=False)
    with pytest.raises(RunPodUnavailable, match=r"not configured|not installed"):
        RunPodSdkClient().list_pods()


def test_sdk_get_pod_supplements_governance_fields_without_clobbering(monkeypatch):
    """The official SDK's pod projection omits what the CC-02 reconciler
    judges (cloud type, network volume, spend) — measured on-pod 2026-09-18:
    `cloud-type-not-secure:None; no-persistent-network-volume`. get_pod merges
    one GraphQL read for exactly those fields; SDK-provided values win and a
    supplement failure degrades to the SDK record, never an error."""

    class _Sdk:
        api_key = ""

        @staticmethod
        def get_pod(pod_id):
            return {"id": pod_id, "desiredStatus": "RUNNING", "env": {"AIVO_POOL": "x"}}

    client = RunPodSdkClient()
    client._sdk = _Sdk()
    monkeypatch.setenv("AIVO_RUNPOD_API_KEY", "rpa_test")
    monkeypatch.setattr(
        RunPodSdkClient,
        "_governance_fields",
        lambda self, pod_id: {
            "desiredStatus": "EXITED",  # SDK value must win
            "cloudType": "SECURE",
            "networkVolumeId": "vol-x",
            "volumeMountPath": "/workspace",
            "machine": {"secureCloud": True, "dataCenterId": "US-KS-2"},
        },
    )
    record = client.get_pod("pod-1")
    assert record["desiredStatus"] == "RUNNING"
    assert record["cloudType"] == "SECURE" and record["networkVolumeId"] == "vol-x"
    monkeypatch.setattr(RunPodSdkClient, "_governance_fields", lambda self, pod_id: {})
    bare = client.get_pod("pod-1")
    assert bare["desiredStatus"] == "RUNNING" and "cloudType" not in bare


def test_sdk_governance_fields_parse_and_fail_open(monkeypatch):
    import io
    import urllib.request

    class _Resp(io.BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

    payload = {
        "data": {
            "pod": {
                "desiredStatus": "RUNNING",
                "networkVolumeId": "vol-1",
                "costPerHr": 1.59,
                "machine": {"secureCloud": True, "dataCenterId": "US-KS-2"},
            }
        }
    }
    monkeypatch.setenv("AIVO_RUNPOD_API_KEY", "rpa_test")
    monkeypatch.setattr(
        urllib.request, "urlopen", lambda req, timeout=0: _Resp(json.dumps(payload).encode())
    )
    fields = RunPodSdkClient()._governance_fields("pod-1")
    assert fields["cloudType"] == "SECURE" and fields["dataCenterId"] == "US-KS-2"
    assert fields["networkVolumeId"] == "vol-1" and fields["machine"]["secureCloud"] is True

    def _boom(req, timeout=0):
        raise OSError("egress denied")

    monkeypatch.setattr(urllib.request, "urlopen", _boom)
    assert RunPodSdkClient()._governance_fields("pod-1") == {}


def test_scrub_removes_credential_material():
    assert "rpa_" not in scrub({"note": "key rpa_ABCDEFGHIJKLMNOPQRSTUV012345"})["note"]


# ── Model cache sync (read-only, single writer, revalidated) ──────────


def test_cache_sync_verifies_and_freezes(tmp_path):
    snap_dir, snapshot = _snapshot(tmp_path)
    store_root = tmp_path / "store"
    (store_root / "snapshots").mkdir(parents=True)
    import shutil

    shutil.copytree(snap_dir, store_root / "snapshots" / "educore")
    receipt = sync_snapshot_to_cache(
        LocalDirObjectStore(store_root),
        "snapshots/educore",
        tmp_path / "cache-volume",
        snapshot["weightsDigest"],
        "us",
    )
    assert receipt["outcome"] == "ok"
    assert receipt["crossRegionSync"] is False
    cache_dir = Path(receipt["cacheDir"])
    import stat as stat_mod

    mode = stat_mod.S_IMODE((cache_dir / "config.json").stat().st_mode)
    assert mode == 0o444, "serving cache entries must be read-only"
    assert verify_cache_entry(cache_dir, snapshot["weightsDigest"])["outcome"] == "ok"


def test_cache_sync_refuses_a_digest_mismatch_and_leaves_no_partial(tmp_path):
    snap_dir, _ = _snapshot(tmp_path)
    store_root = tmp_path / "store"
    (store_root / "snapshots").mkdir(parents=True)
    import shutil

    shutil.copytree(snap_dir, store_root / "snapshots" / "educore")
    receipt = sync_snapshot_to_cache(
        LocalDirObjectStore(store_root),
        "snapshots/educore",
        tmp_path / "cache-volume",
        DIGEST_A,  # wrong pin
        "us",
    )
    assert receipt["outcome"] == "failed"
    assert not (tmp_path / "cache-volume" / "snapshots_educore").exists()


def test_corrupt_cache_entry_blocks_readiness(tmp_path):
    snap_dir, snapshot = _snapshot(tmp_path)
    from aivo_ml.acquisition.cache import thaw_snapshot

    thaw_snapshot(snap_dir)
    (snap_dir / "model.safetensors").write_bytes(b"corrupted")
    result = verify_cache_entry(snap_dir, snapshot["weightsDigest"])
    assert result["outcome"] == "failed"


# ── Load-test matrix + cost model ────────────────────────────────────


def test_matrix_covers_every_axis():
    cells = matrix.build_matrix(("rtx-6000-ada-48gb",), ("aivo-educore",), ("bf16",))
    contexts = {c.input_context for c in cells}
    assert contexts == {1024, 2048, 4096, 8192}  # 16K excluded unless justified
    assert {c.concurrency for c in cells} == set(matrix.CONCURRENCY_STAGES)
    assert {c.workload for c in cells} == set(matrix.WORKLOADS)
    with_16k = matrix.build_matrix(("rtx-6000-ada-48gb",), ("m",), ("bf16",), include_16k=True)
    assert 16384 in {c.input_context for c in with_16k}


def test_matrix_without_gpu_is_blocked_real_env():
    cells = matrix.build_matrix(("a100-pcie-80gb",), ("aivo-educore",), ("bf16",))
    results = matrix.run_matrix(cells, runner=None)
    assert all(r.outcome == "BLOCKED_REAL_ENV" for r in results)
    assert matrix.summarize(results)["verdict"] == "BLOCKED_REAL_ENV"


def test_higher_concurrency_is_never_claimed_after_a_failure():
    cells = matrix.build_matrix(("g",), ("m",), ("bf16",), workloads=("safety_refusal",))

    def runner(cell):
        if cell.concurrency >= 25:
            return matrix.CellResult(cell, "FAIL", detail="OOM at 25")
        return matrix.CellResult(cell, "PASS", measurements={"latency_p95_ms": 100.0})

    results = matrix.run_matrix(cells, runner)
    by_conc = {}
    for r in results:
        by_conc.setdefault(r.cell.concurrency, set()).add(r.outcome)
    assert by_conc[1] == {"PASS"}
    assert "FAIL" in by_conc[25]
    assert by_conc[200] == {"NOT_RUN"}, "stages above a failure are never claimed passed"


def test_cost_per_successful_interaction_requires_real_evidence():
    with pytest.raises(cost_model.CostEvidenceMissing, match="BLOCKED_REAL_ENV"):
        cost_model.cost_per_successful_interaction([], gpu_usd_per_hour=1.2)


def test_cost_metric_charges_failures_to_the_successes():
    def sample(i, ok=True):
        return cost_model.InteractionSample(
            request_id=f"r{i}",
            dimensions=dict.fromkeys(matrix.SUCCESS_DIMENSIONS, ok),
            latency_ms=100.0,
            gpu_seconds=1.0,
        )

    samples = [sample(i) for i in range(80)] + [sample(i, ok=False) for i in range(80, 100)]
    report = cost_model.cost_per_successful_interaction(samples, gpu_usd_per_hour=3.6)
    assert report["successfulInteractions"] == 80
    # 100 GPU-seconds at $3.6/h = $0.10 total, over 80 successes.
    assert report["costPerSuccessfulInteractionUsd"] == pytest.approx(0.00125, rel=1e-3)
    assert report["costPerRequestUsd"] < report["costPerSuccessfulInteractionUsd"]


def test_profile_comparison_selects_by_cost_not_speed():
    per_profile = {
        "fast-but-failing": {"costPerSuccessfulInteractionUsd": 0.004},
        "steady": {"costPerSuccessfulInteractionUsd": 0.001},
    }
    assert cost_model.compare_profiles(per_profile)["selected"] == "steady"
    blocked = cost_model.compare_profiles({"x": {"costPerSuccessfulInteractionUsd": None}})
    assert blocked["selected"] is None and "BLOCKED_REAL_ENV" in blocked["selectedNote"]


def test_failure_recovery_plan_is_blocked_without_a_deployment():
    results = failure_recovery.run_failure_recovery(harness=None)
    assert len(results) == len(failure_recovery.SCENARIOS)
    assert all(r.outcome == "BLOCKED_REAL_ENV" for r in results)
    assert json.loads(failure_recovery.to_report(results))["verdict"] == "BLOCKED_REAL_ENV"


def test_failure_recovery_runs_with_a_harness():
    results = failure_recovery.run_failure_recovery(lambda name: ("PASS", f"{name} ok"))
    assert all(r.outcome == "PASS" for r in results)
    assert json.loads(failure_recovery.to_report(results))["verdict"] == "PASS"
