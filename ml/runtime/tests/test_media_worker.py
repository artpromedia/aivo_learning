"""Offline bundle and HTTP boundaries, with no model quality claim."""

import hashlib
import importlib.util
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

spec = importlib.util.spec_from_file_location(
    "media_worker", Path(__file__).parents[1] / "media_worker.py"
)
assert spec is not None and spec.loader is not None
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


def bundle(tmp_path, model_id="aivo-asr"):
    data = b"model fixture"
    (tmp_path / "weights").write_bytes(data)
    manifest = {
        "modelId": model_id,
        "modelVersion": "fixture",
        "supportedLocales": ["en"],
        "files": {"weights": hashlib.sha256(data).hexdigest()},
    }
    raw = json.dumps(manifest).encode()
    (tmp_path / "media-manifest.json").write_bytes(raw)
    return "sha256:" + hashlib.sha256(raw).hexdigest()


def test_tampered_unlisted_and_symlinked_bundle_bytes_are_rejected(tmp_path):
    digest = bundle(tmp_path)
    assert module.verified_bundle(tmp_path, digest)[1] == digest
    (tmp_path / "weights").write_bytes(b"tampered")
    with pytest.raises(ValueError, match="tampered"):
        module.verified_bundle(tmp_path, digest)
    digest = bundle(tmp_path)
    (tmp_path / "extra").write_bytes(b"extra")
    with pytest.raises(ValueError, match="unlisted"):
        module.verified_bundle(tmp_path, digest)
    (tmp_path / "extra").unlink()
    (tmp_path / "extra").symlink_to(tmp_path / "weights")
    with pytest.raises(ValueError, match="symlink"):
        module.verified_bundle(tmp_path, digest)


def test_http_auth_readiness_busy_and_deadline_boundaries(tmp_path):
    worker = module.MediaWorker(tmp_path, bundle(tmp_path))
    token = "fixture-runtime-token-" + "a" * 32
    client = TestClient(module.build_app(worker, token))
    assert client.get("/healthz").status_code == 401
    headers = {"x-aivo-runtime-token": token}
    assert client.get("/healthz", headers=headers).status_code == 503
    worker.backend = object()  # Transport fixture only; never a qualified model.
    worker.transcribe = lambda body, locale: {"text": "fixture"}
    health = client.get("/healthz", headers=headers)
    assert health.status_code == 200
    assert health.json()["supportedLocales"] == ["en"]
    body = {"task": "transcription", "locale": "en"}
    assert client.post("/invoke", headers=headers, json=body).json()["text"] == "fixture"
    with worker.lock:
        assert client.post("/invoke", headers=headers, json=body).status_code == 503
    assert (
        client.post(
            "/invoke", headers={**headers, "x-aivo-deadline-ms": "nan"}, json=body
        ).status_code
        == 422
    )
    assert client.post("/invoke", headers=headers, json={**body, "locale": "fr"}).status_code == 422


def test_tts_stays_unavailable_without_reviewed_offline_runtime(tmp_path):
    worker = module.MediaWorker(tmp_path, bundle(tmp_path, model_id="aivo-tts"))
    with pytest.raises(ValueError, match="media_tts_offline_runtime_unavailable"):
        worker.load()
    token = "fixture-runtime-token-" + "a" * 32
    client = TestClient(module.build_app(worker, token))
    headers = {"x-aivo-runtime-token": token}
    assert client.get("/healthz", headers=headers).status_code == 503
    assert client.post("/invoke", headers=headers, json={"task": "speech", "locale": "en"}).status_code == 503
