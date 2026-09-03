"""CC-35 — the runtime side of a bundle: the Pod startup gate verifies the
bundle from bytes and binds the attribution environment to it; the vLLM
posture pins the bundle digest, refuses runtime LoRA updates and egress,
and attributes every response; the CPU runtime loads a v2 bundle through
the same verifier and stamps model/version/artifact/bundle on every
result. Local fakes only — no GPU, no vLLM, no network.
"""

from __future__ import annotations

import json
import re
import sys
import uuid
from pathlib import Path

import pytest

from aivo_ml.bundle import BundleInputs, RevocationList, build_bundle, cpu_runtime_posture
from aivo_ml.export import BundleIntegrityError, load_bundle
from aivo_ml.receipts import SigningKeyring

torch = pytest.importorskip("torch")

REPO_ROOT = Path(__file__).resolve().parents[2]
for extra in (REPO_ROOT / "ml" / "runtime", Path(__file__).resolve().parent / "fixtures"):
    if str(extra) not in sys.path:
        sys.path.insert(0, str(extra))

import adapter  # noqa: E402
import startup_validation  # noqa: E402
import vllm_config  # noqa: E402
from bundle_testkit import VERSIONS, make_completed_run  # noqa: E402

from aivo_ml.runtime import ModelRuntime  # noqa: E402
from tests.test_startup_weight_tamper import (  # noqa: E402
    DIGEST_B,
    INJECTED,
    KEY_ENV,
    _approved_document,
    _inputs,
    _snapshot,
)

#: The Pod reads ONE keyring from its environment; the snapshot approval
#: chain, the receipt and the bundle signature are all under this key here.
KEYRING = SigningKeyring(keys={1: KEY_ENV["AIVO_TRAINING_RECEIPT_KEY_V1"]}, active_version=1)


@pytest.fixture(autouse=True)
def _signing_key(monkeypatch):
    for name, value in KEY_ENV.items():
        monkeypatch.setenv(name, value)


@pytest.fixture(scope="module")
def completed_run(tmp_path_factory):
    run_dir = tmp_path_factory.mktemp("run")
    receipt, config = make_completed_run(run_dir, KEYRING)
    return run_dir, receipt, config


@pytest.fixture()
def bundle(completed_run, tmp_path):
    run_dir, _, _ = completed_run
    result = build_bundle(
        BundleInputs(run_dir=run_dir, runtime_posture=cpu_runtime_posture(), versions=VERSIONS),
        tmp_path / "bundle",
        keyring=KEYRING,
    )
    assert result.outcome == "completed", result.issues
    assert result.manifest is not None
    return tmp_path / "bundle", result.manifest


def _attribution_env(manifest: dict) -> dict[str, str]:
    return {
        "AIVO_SERVED_MODEL_DIGEST": manifest["artifactDigest"],
        "AIVO_SERVED_BUNDLE_DIGEST": manifest["bundleDigest"],
        "AIVO_SERVED_MODEL_VERSION": manifest["modelVersion"],
        "AIVO_SERVED_MODEL_ID": manifest["modelId"],
        "AIVO_DEPLOYMENT_ID": "dep-cc35",
        "AIVO_RUNTIME_EGRESS_DISABLED": "1",
        "AIVO_RUNTIME_LORA_UPDATES_DISABLED": "1",
        "AIVO_MAX_OUTPUT_TOKENS": "256",
    }


# ── the startup gate: step 15 bundle_verification ─────────────────────────


def _run_gate(tmp_path, bundle_root, manifest, *, env_overrides=None, **inputs):
    work = tmp_path / f"gate-{uuid.uuid4().hex[:6]}"  # a fresh snapshot per gate run
    work.mkdir()
    snap_dir, snapshot = _snapshot(work)
    doc_path = _approved_document(work, snapshot)
    env = {
        "AIVO_RUNTIME_IMAGE_DIGEST": DIGEST_B,
        **KEY_ENV,
        **_attribution_env(manifest),
        **(env_overrides or {}),
    }
    kwargs = {
        "served_model_name": manifest["modelId"],
        "served_model_version": manifest["modelVersion"],
        "bundle_dir": str(bundle_root),
        "expected_bundle_digest": manifest["bundleDigest"],
    }
    kwargs.update(inputs)
    report = startup_validation.validate_startup(
        _inputs(snap_dir, snapshot, doc_path, **kwargs), env=env, **INJECTED
    )
    step = next(s for s in report.steps if s.name == "bundle_verification")
    return report, step


def test_step_names_now_carry_bundle_verification_before_the_receipt():
    names = list(startup_validation.STEP_NAMES)
    assert names.index("bundle_verification") == names.index("deployment_receipt_published") - 1


def test_no_bundle_declared_is_not_applicable_unless_required(tmp_path, bundle):
    snap_dir, snapshot = _snapshot(tmp_path)
    doc_path = _approved_document(tmp_path, snapshot)
    env = {"AIVO_RUNTIME_IMAGE_DIGEST": DIGEST_B, **KEY_ENV}
    report = startup_validation.validate_startup(
        _inputs(snap_dir, snapshot, doc_path), env=env, **INJECTED
    )
    step = next(s for s in report.steps if s.name == "bundle_verification")
    assert step.result == "not_applicable"
    assert report.receipt is not None and report.receipt["bundle"] is None
    report = startup_validation.validate_startup(
        _inputs(snap_dir, snapshot, doc_path),
        env={**env, "AIVO_REQUIRE_RUNTIME_BUNDLE": "1"},
        **INJECTED,
    )
    step = next(s for s in report.steps if s.name == "bundle_verification")
    assert step.result == "fail" and "required" in step.detail
    assert not report.ready
    report = startup_validation.validate_startup(
        _inputs(snap_dir, snapshot, doc_path, require_bundle=True), env=env, **INJECTED
    )
    assert next(s for s in report.steps if s.name == "bundle_verification").result == "fail"


def test_a_verified_bundle_with_bound_attribution_is_blocked_only_on_the_scan(tmp_path, bundle):
    root, manifest = bundle
    report, step = _run_gate(tmp_path, root, manifest)
    assert step.result == "blocked_real_env", step.detail
    assert "vulnerability-scan" in step.detail
    assert not report.ready
    assert report.receipt is not None
    record = report.receipt["bundle"]
    assert record["bundleDigest"] == manifest["bundleDigest"]
    assert record["verdict"] == "BLOCKED_REAL_ENV"
    assert record["checks"]["signature"] == "PASS"
    assert report.receipt["servedModelVersion"] == manifest["modelVersion"]


def test_a_verified_bundle_passes_the_step_when_the_scan_is_recorded(
    tmp_path, completed_run, monkeypatch
):
    from aivo_ml.bundle import bundle_builder

    monkeypatch.setattr(
        bundle_builder,
        "vulnerability_record",
        lambda sbom_path, generated_at: {
            "kind": "bundle-vulnerability-record/1",
            "status": "PASS",
            "scanner": {"name": "planted", "version": "0"},
            "findings": [],
            "generatedAt": generated_at,
        },
    )
    run_dir, _, _ = completed_run
    result = build_bundle(
        BundleInputs(run_dir=run_dir, runtime_posture=cpu_runtime_posture(), versions=VERSIONS),
        tmp_path / "scanned",
        keyring=KEYRING,
    )
    assert result.outcome == "completed" and result.manifest is not None
    _, step = _run_gate(tmp_path, tmp_path / "scanned", result.manifest)
    assert step.result == "pass", step.detail
    assert "verified from bytes" in step.detail


@pytest.mark.parametrize(
    "mutate, expected",
    [
        (
            lambda r: (r / "model.pt").write_bytes((r / "model.pt").read_bytes() + b"\x00"),
            "bundle-file-tampered:model.pt",
        ),
        (lambda r: (r / "versions.json").unlink(), "bundle-file-missing:versions.json"),
        (lambda r: (r / "extra.bin").write_bytes(b"\x00"), "unmanifested-file:extra.bin"),
    ],
)
def test_tampered_bundle_withholds_readiness(tmp_path, bundle, mutate, expected):
    root, manifest = bundle
    mutate(root)
    report, step = _run_gate(tmp_path, root, manifest)
    assert step.result == "fail" and expected in step.detail
    assert not report.ready
    assert any(b.startswith("bundle_verification:fail") for b in report.blockers())


def test_digest_drift_and_revocation_withhold_readiness(tmp_path, bundle):
    root, manifest = bundle
    _, step = _run_gate(tmp_path, root, manifest, expected_bundle_digest="sha256:" + "0" * 64)
    assert step.result == "fail" and "bundle-digest-drift" in step.detail
    revocations = tmp_path / "revocations.json"
    revocations.write_text(
        json.dumps(
            RevocationList.from_dict(
                {"revokedArtifactDigests": [manifest["artifactDigest"]]}
            ).to_dict()
        )
    )
    _, step = _run_gate(tmp_path, root, manifest, revocation_list_path=str(revocations))
    assert step.result == "fail" and f"revoked:artifact:{manifest['artifactDigest']}" in step.detail
    (tmp_path / "broken.json").write_text("{not json")
    _, step = _run_gate(
        tmp_path, root, manifest, revocation_list_path=str(tmp_path / "broken.json")
    )
    assert step.result == "fail" and "revocation list unreadable" in step.detail


def test_unpinned_bundle_is_refused(tmp_path, bundle):
    root, manifest = bundle
    _, step = _run_gate(tmp_path, root, manifest, expected_bundle_digest="")
    assert step.result == "fail" and "BOTH" in step.detail


@pytest.mark.parametrize(
    "override, expected",
    [
        (
            {"AIVO_SERVED_MODEL_DIGEST": "sha256:" + "3" * 64},
            "attribution-env-drift:AIVO_SERVED_MODEL_DIGEST",
        ),
        (
            {"AIVO_SERVED_BUNDLE_DIGEST": "sha256:" + "4" * 64},
            "attribution-env-drift:AIVO_SERVED_BUNDLE_DIGEST",
        ),
        ({"AIVO_SERVED_MODEL_VERSION": ""}, "attribution-env-missing:AIVO_SERVED_MODEL_VERSION"),
        ({"AIVO_RUNTIME_EGRESS_DISABLED": "0"}, "egress-not-disabled"),
        ({"VLLM_ALLOW_RUNTIME_LORA_UPDATING": "1"}, "runtime-lora-updating-enabled"),
        ({"AIVO_RUNTIME_LORA_UPDATES_DISABLED": "0"}, "runtime-lora-updates-not-disabled"),
        ({"AIVO_MAX_OUTPUT_TOKENS": ""}, "output-bound-missing"),
    ],
)
def test_posture_or_attribution_drift_withholds_readiness(tmp_path, bundle, override, expected):
    root, manifest = bundle
    report, step = _run_gate(tmp_path, root, manifest, env_overrides=override)
    assert step.result == "fail" and expected in step.detail
    assert not report.ready


def test_served_model_name_or_version_mismatch_withholds_readiness(tmp_path, bundle):
    root, manifest = bundle
    _, step = _run_gate(tmp_path, root, manifest, served_model_name="aivo-embed")
    assert step.result == "fail" and "served-model-name-mismatch" in step.detail
    _, step = _run_gate(
        tmp_path,
        root,
        manifest,
        served_model_version="9.9.9",
        env_overrides={"AIVO_SERVED_MODEL_VERSION": "9.9.9"},
    )
    assert step.result == "fail" and "served-model-version-mismatch" in step.detail


def test_signature_key_absent_at_the_pod_is_blocked_not_pass(tmp_path, bundle):
    root, manifest = bundle
    _, step = _run_gate(
        tmp_path,
        root,
        manifest,
        env_overrides={"AIVO_TRAINING_RECEIPT_KEY_V1": "a-key-the-pod-does-not-hold"},
    )
    # A DIFFERENT key is a mismatch (tamper class) — FAIL, not blocked.
    assert step.result == "fail" and "signature-mismatch" in step.detail


def test_cli_accepts_the_bundle_flags(tmp_path, bundle, capsys):
    root, manifest = bundle
    snap_dir, snapshot = _snapshot(tmp_path)
    doc_path = _approved_document(tmp_path, snapshot)
    import os

    env = {
        **os.environ,
        "AIVO_RUNTIME_IMAGE_DIGEST": DIGEST_B,
        **KEY_ENV,
        **_attribution_env(manifest),
    }
    with pytest.MonkeyPatch.context() as mp:
        for key, value in env.items():
            mp.setenv(key, value)
        code = startup_validation.main(
            [
                "--deployment-id",
                "dep-cc35",
                "--replica",
                "a",
                "--snapshot-dir",
                str(snap_dir),
                "--weights-digest",
                snapshot["weightsDigest"],
                "--image-digest",
                DIGEST_B,
                "--served-model-name",
                manifest["modelId"],
                "--manifest-digest",
                snapshot["fileManifestDigest"],
                "--snapshot-document",
                str(doc_path),
                "--bundle-dir",
                str(root),
                "--bundle-digest",
                manifest["bundleDigest"],
                "--served-model-version",
                manifest["modelVersion"],
                "--require-bundle",
            ]
        )
    assert code == 1  # readiness withheld: scan blocked (+ offline_load without transformers)
    report = json.loads(capsys.readouterr().out)
    bundle_step = next(s for s in report["steps"] if s["step"] == "bundle_verification")
    assert bundle_step["result"] == "blocked_real_env"
    assert report["receipt"]["bundle"]["bundleDigest"] == manifest["bundleDigest"]


# ── vLLM posture: bundle pins, LoRA updates off, egress off, attribution ──


def _config(**overrides):
    defaults = {
        "model_snapshot_dir": "/models/aivo-educore",
        "served_model_name": "aivo-educore",
        "weights_digest": "sha256:" + "a" * 64,
        "model_id": "aivo-educore",
        "model_version": "0.2.0",
        "bundle_digest": "sha256:" + "b" * 64,
        "deployment_id": "dep-1",
    }
    defaults.update(overrides)
    return vllm_config.VllmRuntimeConfig(**defaults)


def test_vllm_posture_pins_the_bundle_and_attribution():
    config = _config()
    assert vllm_config.validate_runtime_config(config) == []
    env = config.to_env()
    assert env["AIVO_SERVED_BUNDLE_DIGEST"] == "sha256:" + "b" * 64
    assert env["AIVO_SERVED_MODEL_VERSION"] == "0.2.0"
    assert env["AIVO_SERVED_MODEL_ID"] == "aivo-educore"
    assert env["AIVO_DEPLOYMENT_ID"] == "dep-1"
    assert env["AIVO_RUNTIME_LORA_UPDATES_DISABLED"] == "1"
    assert env["VLLM_ALLOW_RUNTIME_LORA_UPDATING"] == "0"
    assert env["AIVO_RUNTIME_EGRESS_DISABLED"] == "1"
    assert env["AIVO_MAX_OUTPUT_TOKENS"] == "1024" and env["AIVO_MAX_NUM_SEQS"] == "32"
    assert "--enable-lora" not in config.to_args() and "--trust-remote-code" not in config.to_args()
    report = vllm_config.runtime_posture_report(config)
    assert report["approved"] and report["bundleDigest"] == "sha256:" + "b" * 64
    assert report["versionAttribution"]["onEveryResponse"] is True
    assert "bundleDigest" in report["versionAttribution"]["fields"]
    # An undeclared identity is never emitted as an empty pin.
    bare = vllm_config.VllmRuntimeConfig("/models/x", "aivo-educore", "sha256:" + "a" * 64)
    assert "AIVO_SERVED_BUNDLE_DIGEST" not in bare.to_env()
    # …and the posture must not CLAIM per-response attribution the adapter
    # will not stamp (reviewer P2): a base-snapshot serve, or a partial
    # identity, reports onEveryResponse=False.
    bare_report = vllm_config.runtime_posture_report(bare)
    assert bare_report["versionAttribution"]["onEveryResponse"] is False
    assert bare_report["bundleDigest"] is None and bare_report["approved"]
    partial_report = vllm_config.runtime_posture_report(_config(deployment_id=""))
    assert partial_report["versionAttribution"]["onEveryResponse"] is False
    assert adapter.attribution_from_env(bare.to_env()) is None  # the claim matches the stamp


def test_vllm_posture_refuses_unpinned_bundle_missing_version_and_lora_updates():
    assert any(
        "bundle-digest-invalid" in i
        for i in vllm_config.validate_runtime_config(_config(bundle_digest="latest"))
    )
    assert any(
        "version-attribution-incomplete" in i
        for i in vllm_config.validate_runtime_config(_config(model_version=""))
    )
    assert any(
        "served-model-name-mismatch" in i
        for i in vllm_config.validate_runtime_config(_config(model_id="aivo-embed"))
    )
    issues = vllm_config.validate_runtime_config(
        _config(), env={"AIVO_RUNTIME_LORA_UPDATES_DISABLED": "0"}
    )
    assert any("runtime-lora-updates-not-disabled" in i for i in issues)
    issues = vllm_config.validate_runtime_config(
        _config(), env={"VLLM_ALLOW_RUNTIME_LORA_UPDATING": "1"}
    )
    assert any("forbidden-env-enabled:VLLM_ALLOW_RUNTIME_LORA_UPDATING" in i for i in issues)
    issues = vllm_config.validate_runtime_config(
        _config(), env={"AIVO_RUNTIME_EGRESS_DISABLED": "0"}
    )
    assert any("egress-not-disabled" in i for i in issues)


# ── adapter: version attribution on every response ────────────────────────


def test_adapter_attributes_every_response_from_the_pinned_environment():
    env = _config().to_env()
    attribution = adapter.attribution_from_env(env)
    assert attribution is not None and attribution.validate() == []
    raw = {
        "choices": [{"message": {"content": "hello"}, "finish_reason": "stop"}],
        "usage": {"prompt_tokens": 3, "completion_tokens": 1, "total_tokens": 4},
    }
    result = adapter.normalize_runtime_response(raw, attribution, routing_receipt_id="rr-1")
    assert result["text"] == "hello"
    assert result["modelId"] == "aivo-educore" and result["modelVersion"] == "0.2.0"
    assert result["artifactDigest"] == "sha256:" + "a" * 64
    assert result["bundleDigest"] == "sha256:" + "b" * 64
    assert result["deploymentId"] == "dep-1"
    assert result["attribution"]["routingReceiptId"] == "rr-1"
    # Without a full identity nothing is stamped; a partial one is never "close enough".
    partial = dict(env)
    partial.pop("AIVO_SERVED_MODEL_VERSION")
    assert adapter.attribution_from_env(partial) is None
    assert "attribution" not in adapter.normalize_runtime_response(raw)


def test_adapter_refuses_to_relabel_a_result_that_names_another_artifact():
    attribution = adapter.attribution_from_env(_config().to_env())
    assert attribution is not None
    with pytest.raises(adapter.AdapterRefused, match="attribution-drift:artifactDigest"):
        adapter.attribute_response(
            {"text": "x", "artifactDigest": "sha256:" + "9" * 64}, attribution
        )
    bad = adapter.RuntimeAttribution("aivo-educore", "", "sha256:" + "a" * 64, "nope", "dep")
    assert set(bad.validate()) == {
        "attribution-missing:model_version",
        "attribution-digest-invalid:bundle_digest",
    }


# ── the CPU runtime loads a v2 bundle through the same verifier ───────────


def test_cpu_runtime_serves_a_v2_bundle_with_full_attribution(bundle):
    root, manifest = bundle
    runtime = ModelRuntime.from_bundle_dir(root)
    out = runtime.generate("Adding two", max_new_tokens=4)
    assert out["modelId"] == manifest["modelId"]
    assert out["modelVersion"] == manifest["modelVersion"]
    assert out["artifactDigest"] == manifest["artifactDigest"]
    assert out["bundleDigest"] == manifest["bundleDigest"]
    assert (
        load_bundle(root, expected_bundle_digest=manifest["bundleDigest"]).bundle_digest
        == manifest["bundleDigest"]
    )


def test_cpu_runtime_refuses_a_tampered_or_drifted_v2_bundle(bundle):
    root, _ = bundle
    with pytest.raises(BundleIntegrityError, match="drift"):
        load_bundle(root, expected_bundle_digest="sha256:" + "0" * 64)
    (root / "sbom.json").write_text("{}")
    with pytest.raises(BundleIntegrityError, match=re.escape("tampered: sbom.json")):
        ModelRuntime.from_bundle_dir(root)
