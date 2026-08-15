"""Contract tests for the vLLM runtime package (runtime-vllm/).

CPU tests with an injected fake engine: they prove the VERIFICATION,
READINESS, ATTRIBUTION, DRAIN and STRUCTURED-ERROR contract — never model
quality. Real-engine execution evidence comes only from the
gpu-runtime-qualification workflow (GAP_LEDGER EP-X5).
"""
from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

import pytest

pytest.importorskip("fastapi")
from fastapi.testclient import TestClient  # noqa: E402

RUNTIME_DIR = Path(__file__).resolve().parents[1] / "runtime-vllm"
sys.path.insert(0, str(RUNTIME_DIR))

from aivo_vllm_runtime.verify import (  # noqa: E402
    BundleVerificationError,
    fetch_bundle,
    verify_bundle_dir,
)
from aivo_vllm_runtime.server import build_app  # noqa: E402


class FakeEngine:
    """Deterministic fake satisfying GenerationEngine. Never a model."""

    def __init__(self, fail: bool = False) -> None:
        self.fail = fail
        self.calls: list[str] = []

    async def generate(self, prompt: str, params: dict) -> dict:
        self.calls.append(prompt)
        if self.fail and prompt != "warmup":
            raise RuntimeError("engine exploded")
        return {"text": f"echo:{prompt}", "promptTokens": len(prompt.split()), "completionTokens": 2}


def _sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def make_bundle(tmp_path: Path, weight_name: str = "model.safetensors") -> tuple[Path, str]:
    """Build a minimal, internally-consistent bundle dir (the export.py
    manifest scheme: per-file hashes + canonical-JSON self-digest)."""
    bundle = tmp_path / "bundle"
    bundle.mkdir()
    weights = b"not-real-weights-deterministic-bytes"
    (bundle / weight_name).write_bytes(weights)
    (bundle / "tokenizer.json").write_text('{"type":"fake"}')
    artifact_digest = "sha256:" + _sha256_hex(weights)
    body = {
        "modelId": "aivo-educore",
        "modelVersion": "0.0.0-test",
        "artifactDigest": artifact_digest,
        "files": {
            weight_name: _sha256_hex(weights),
            "tokenizer.json": _sha256_hex((bundle / "tokenizer.json").read_bytes()),
        },
    }
    canonical = json.dumps(body, sort_keys=True, separators=(",", ":"))
    body["bundleDigest"] = "sha256:" + _sha256_hex(canonical.encode())
    (bundle / "bundle.json").write_text(json.dumps(body))
    return bundle, artifact_digest


class TestVerify:
    def test_verifies_consistent_bundle(self, tmp_path: Path) -> None:
        bundle, digest = make_bundle(tmp_path)
        manifest = verify_bundle_dir(bundle, expected_artifact_digest=digest)
        assert manifest["artifactDigest"] == digest

    def test_refuses_tampered_weights(self, tmp_path: Path) -> None:
        bundle, digest = make_bundle(tmp_path)
        (bundle / "model.safetensors").write_bytes(b"tampered")
        with pytest.raises(BundleVerificationError) as err:
            verify_bundle_dir(bundle, expected_artifact_digest=digest)
        assert "tampered" in str(err.value)

    def test_refuses_wrong_expected_digest(self, tmp_path: Path) -> None:
        bundle, _ = make_bundle(tmp_path)
        with pytest.raises(BundleVerificationError) as err:
            verify_bundle_dir(bundle, expected_artifact_digest="sha256:" + "0" * 64)
        assert "not-the-bound-artifact" in str(err.value)

    def test_refuses_manifest_self_digest_mismatch(self, tmp_path: Path) -> None:
        bundle, digest = make_bundle(tmp_path)
        manifest = json.loads((bundle / "bundle.json").read_text())
        manifest["modelVersion"] = "edited-after-signing"
        (bundle / "bundle.json").write_text(json.dumps(manifest))
        with pytest.raises(BundleVerificationError) as err:
            verify_bundle_dir(bundle, expected_artifact_digest=digest)
        assert "manifest-digest-mismatch" in str(err.value)

    def test_fetch_local_then_verify(self, tmp_path: Path) -> None:
        bundle, digest = make_bundle(tmp_path)
        dest = tmp_path / "cache"
        fetch_bundle(str(bundle), dest)
        assert verify_bundle_dir(dest, expected_artifact_digest=digest)["artifactDigest"] == digest


class TestServerContract:
    def _client(self, tmp_path: Path, engine: FakeEngine | None = None, **kwargs) -> TestClient:
        bundle, digest = make_bundle(tmp_path)
        app = build_app(
            bundle,
            engine=engine or FakeEngine(),
            deployment_id="dep-test-1",
            expected_artifact_digest=digest,
            **kwargs,
        )
        return TestClient(app)

    def test_ready_only_after_verification_and_warmup(self, tmp_path: Path) -> None:
        engine = FakeEngine()
        with self._client(tmp_path, engine) as client:
            ready = client.get("/ready")
            assert ready.status_code == 200
            assert ready.json()["ready"] is True
            assert engine.calls[0] == "warmup"

    def test_tampered_bundle_never_becomes_ready(self, tmp_path: Path) -> None:
        bundle, digest = make_bundle(tmp_path)
        (bundle / "model.safetensors").write_bytes(b"tampered")
        app = build_app(bundle, engine=FakeEngine(), expected_artifact_digest=digest)
        with pytest.raises(BundleVerificationError):
            TestClient(app).__enter__()

    def test_attribution_on_every_response(self, tmp_path: Path) -> None:
        with self._client(tmp_path) as client:
            res = client.post("/invoke", json={"prompt": "hello world"})
            assert res.status_code == 200
            body = res.json()
            for field in ("modelId", "modelVersion", "artifactDigest", "bundleDigest",
                          "deploymentId", "servingMode", "usage", "latencyMs"):
                assert field in body, f"attribution field missing: {field}"
            assert body["servingMode"] == "aivo_self_hosted"
            assert body["deploymentId"] == "dep-test-1"
            assert body["usage"]["completionTokens"] == 2

    def test_engine_failure_is_structured_error_never_fabricated(self, tmp_path: Path) -> None:
        with self._client(tmp_path, FakeEngine(fail=True)) as client:
            res = client.post("/invoke", json={"prompt": "boom"})
            assert res.status_code == 502
            assert res.json()["error"] == "generation_failed"
            assert "output" not in res.json()

    def test_drain_stops_admission(self, tmp_path: Path) -> None:
        with self._client(tmp_path) as client:
            assert client.get("/drain").json()["draining"] is True
            res = client.post("/invoke", json={"prompt": "after drain"})
            assert res.status_code == 503
            assert res.json()["reasonCodes"] == ["runtime-draining"]
            assert client.get("/ready").status_code == 503

    def test_metrics_exposes_runtime_identity(self, tmp_path: Path) -> None:
        with self._client(tmp_path) as client:
            client.post("/invoke", json={"prompt": "count me"})
            text = client.get("/metrics").json()
            assert "aivo_runtime_served_total 1" in text
            assert "aivo_runtime_info" in text
