"""CPU-only coverage of the governed video worker boundaries."""

from __future__ import annotations

import base64
import hashlib
import io
import json
import os
import shutil
import sys
import threading
import time
from contextlib import nullcontext
from pathlib import Path
from types import SimpleNamespace
from typing import TYPE_CHECKING

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from aivo_ml.acquisition.video_layout import VIDEO_ARTIFACTS, component_classes
from aivo_ml.video_jobs import validate_request, validate_status

if TYPE_CHECKING:
    from runtime import video_backend as backend, video_worker as worker
else:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    import video_backend as backend
    import video_startup
    import video_worker as worker

TOKEN = "test-private-video-worker-token-" + "a" * 32
HEADERS = {"x-aivo-runtime-token": TOKEN, "x-aivo-video-owner": "test-svc"}
_MP4 = b"\x00\x00\x00\x0cftypisom"


def verified(root: Path, variant: str = "t2v-a14b") -> backend.VerifiedVideo:
    return backend.VerifiedVideo(
        variant,
        "fixture",
        root,
        "sha256:" + "a" * 64,
        root / "high.safetensors",
        root / "low.safetensors",
        "sha256:" + "b" * 64,
        "sha256:" + "c" * 64,
        "sha256:" + "d" * 64,
    )


def shot(variant: str = "t2v-a14b") -> dict:
    return {
        "model": "aivo-video",
        "variant": variant,
        "steps": 4,
        "resolution": "832x480",
        "frames": 81,
        "seed": -42,
        "prompt": "A ball rolls down a plain ramp.",
        "negative_prompt": "Caller negative prompt",
        "keyframe": None,
    }


def wait_for(client: TestClient, job_id: str, state: str) -> dict:
    until = time.monotonic() + 5
    while time.monotonic() < until:
        response = client.get(f"/jobs/{job_id}", headers=HEADERS)
        assert response.status_code == 200
        result = validate_status(response.json())
        if result["status"] == state:
            return result
        time.sleep(0.01)
    pytest.fail(f"Timed out waiting for {state}, last status {result['status']}")


def test_auth_strict_job_contract_and_provenance(tmp_path):
    seen = []

    def render(request, keyframe, deadline):
        seen.append((request.copy(), keyframe, deadline))
        return _MP4

    sample = worker.VideoWorker(verified(tmp_path), render, gpu_peak=lambda: 1234)
    with TestClient(worker.build_app(sample, TOKEN)) as client:
        assert client.get("/healthz").status_code == 401
        assert (
            client.get("/healthz", headers=HEADERS).json()["artifactDigest"]
            == sample.snapshot.weights_digest
        )
        assert client.get("/livez", headers=HEADERS).status_code == 200
        assert (
            client.post("/jobs", headers=HEADERS, json={**shot(), "learner_id": "x"}).status_code
            == 422
        )
        assert client.post("/jobs", headers=HEADERS, json=shot("ti2v-5b")).status_code == 422
        assert (
            client.post(
                "/jobs", headers={**HEADERS, "x-aivo-deadline-ms": "NaN"}, json=shot()
            ).status_code
            == 422
        )
        assert client.post("/jobs", json=shot()).status_code == 401
        response = client.post("/jobs", headers=HEADERS, json=shot())
        assert response.status_code == 202
        start = validate_status(response.json())
        assert start["status"] == "queued"
        job_id = start["job_id"]
        assert (
            client.get(
                f"/jobs/{job_id}", headers={**HEADERS, "x-aivo-video-owner": "other-svc"}
            ).status_code
            == 404
        )
        result = wait_for(client, job_id, "succeeded")
        assert result["artifact"] == {
            "uri": worker.MP4_PREFIX + base64.b64encode(_MP4).decode(),
            "sha256": hashlib.sha256(_MP4).hexdigest(),
            "frames": 81,
            "fps": 16,
        }
        assert result["weights_digest"] == sample.snapshot.weights_digest
        assert result["lora_digest"] == sample.snapshot.lora_digest
        assert seen[0][0]["negative_prompt"] == backend.FIXED_NEGATIVE_PROMPT
        assert seen[0][0]["seed"] == -42
        metrics = client.get("/metrics", headers=HEADERS).text
        assert 'shots_total{outcome="succeeded"} 1.0' in metrics
        assert "shot_seconds_count 1.0" in metrics
        assert "queue_depth 0.0" in metrics
        assert "gpu_memory_peak_bytes 1234.0" in metrics


def test_keyframe_is_inline_digest_verified_and_only_decoded_once(tmp_path):
    image = Image.new("RGB", (64, 64), "blue")
    output = io.BytesIO()
    image.save(output, format="PNG")
    keyframe = output.getvalue()
    seen = []

    def render(request, raw, _deadline):
        seen.append((request["keyframe"], raw))
        return _MP4

    sample = worker.VideoWorker(verified(tmp_path, "i2v-a14b"), render)
    with TestClient(worker.build_app(sample, TOKEN)) as client:
        request = {
            **shot("i2v-a14b"),
            "keyframe": {
                "uri": "http://worker.invalid/frame.png",
                "sha256": "a" * 64,
            },
        }
        assert client.post("/jobs", json=request, headers=HEADERS).status_code == 422
        request["keyframe"]["uri"] = worker.PNG_PREFIX + base64.b64encode(keyframe).decode()
        assert client.post("/jobs", json=request, headers=HEADERS).status_code == 422
        request["keyframe"]["sha256"] = hashlib.sha256(keyframe).hexdigest()
        response = client.post("/jobs", json=request, headers=HEADERS)
        assert response.status_code == 202
        wait_for(client, response.json()["job_id"], "succeeded")
    assert seen == [(None, keyframe)]


def test_drain_releases_waiting_shots_and_finishes_the_active_shot(tmp_path):
    started, release = threading.Event(), threading.Event()
    seen = []

    def render(request, _keyframe, _deadline):
        seen.append(request["seed"])
        started.set()
        assert release.wait(timeout=5)
        return _MP4

    sample = worker.VideoWorker(verified(tmp_path), render, queue_capacity=1)
    with TestClient(worker.build_app(sample, TOKEN)) as client:
        first = client.post("/jobs", json=shot(), headers=HEADERS).json()["job_id"]
        assert started.wait(timeout=5)
        second = client.post("/jobs", json={**shot(), "seed": 2}, headers=HEADERS).json()["job_id"]
        refused = client.post("/jobs", json={**shot(), "seed": 3}, headers=HEADERS)
        assert refused.status_code == 429
        assert refused.headers["retry-after"] == "1"
        sample.begin_drain()
        assert client.get("/readyz", headers=HEADERS).status_code == 503
        assert client.get("/livez", headers=HEADERS).status_code == 200
        assert client.post("/jobs", json=shot(), headers=HEADERS).status_code == 503
        assert wait_for(client, second, "failed")["error"] == "video_worker_draining"
        release.set()
        wait_for(client, first, "succeeded")
    assert seen == [-42]


def test_queued_deadline_expires_before_gpu_is_used(tmp_path):
    started, release = threading.Event(), threading.Event()
    seeds = []

    def render(request, _keyframe, _deadline):
        seeds.append(request["seed"])
        started.set()
        assert release.wait(timeout=5)
        return _MP4

    sample = worker.VideoWorker(verified(tmp_path), render)
    with TestClient(worker.build_app(sample, TOKEN)) as client:
        first = client.post("/jobs", json=shot(), headers=HEADERS).json()["job_id"]
        assert started.wait(timeout=5)
        second = client.post(
            "/jobs", json={**shot(), "seed": 2}, headers={**HEADERS, "x-aivo-deadline-ms": "1"}
        ).json()["job_id"]
        time.sleep(0.01)
        release.set()
        wait_for(client, first, "succeeded")
        assert wait_for(client, second, "failed")["error"] == "video_deadline_exceeded"
    assert seeds == [-42]


def test_pipeline_and_lora_are_loaded_only_after_snapshot_pins_match(tmp_path, monkeypatch):
    base_candidate, _ = backend.MODEL_PROFILES["i2v-a14b"]
    layout = VIDEO_ARTIFACTS[base_candidate]
    base = backend.SnapshotPin(tmp_path, tmp_path / "base.json", "sha256:" + "a" * 64)
    high = backend.SnapshotPin(tmp_path, tmp_path / "high.json", "sha256:" + "b" * 64)
    low = backend.SnapshotPin(tmp_path, tmp_path / "low.json", "sha256:" + "c" * 64)
    (tmp_path / "model_index.json").write_text(
        json.dumps(
            {
                "_class_name": layout.pipeline_class,
                **{name: list(value) for name, value in component_classes(layout).items()},
                **{name: [None, None] for name in layout.null_components},
            }
        )
    )
    dependency = {
        "candidateId": base_candidate,
        "snapshotId": "base",
        "immutableRevision": "a" * 40,
        "weightsDigest": base.digest,
        "fileManifestDigest": "sha256:" + "d" * 64,
    }

    def pinned(pin, candidate, **_options):
        if candidate == base_candidate:
            return dependency, {}
        return {"dependentOn": dict(dependency)}, {
            "files": [
                {"path": VIDEO_ARTIFACTS[candidate].adapter_path},
            ]
        }

    monkeypatch.setattr(backend, "_verified_snapshot", pinned)
    evidence = backend.verify_video("i2v-a14b", "fixture", base, high, low)
    assert evidence.high_lora.name == "high_noise_model.safetensors"
    assert evidence.low_lora.name == "low_noise_model.safetensors"
    assert evidence.weights_digest == base.digest
    assert evidence.lora_digest not in {high.digest, low.digest}
    with pytest.raises(ValueError, match="variant_not_qualified"):
        backend.verify_video("ti2v-5b", "fixture", base, high, low)
    with pytest.raises(ValueError, match="dependency_mismatch"):
        monkeypatch.setattr(
            backend,
            "_verified_snapshot",
            lambda pin, candidate, **options: (
                pinned(pin, candidate, **options) if pin == base else ({"dependentOn": {}}, {})
            ),
        )
        backend.verify_video("i2v-a14b", "fixture", base, high, low)


def test_digest_mismatch_and_unsigned_snapshot_fail_closed(tmp_path, monkeypatch):
    pin = backend.SnapshotPin(tmp_path, tmp_path / "base.json", "sha256:" + "a" * 64)
    document = {
        "candidateId": "wan-video",
        "snapshotId": "fixture",
        "weightsDigest": pin.digest,
        "immutableRevision": "a" * 40,
        "fileManifestDigest": "sha256:" + "b" * 64,
    }
    pin.document.write_text(json.dumps(document))
    with pytest.raises(ValueError, match="ladder_not_qualified"):
        backend._verified_snapshot(pin, "wan-video", max_bytes=10, evaluation_only=False)
    monkeypatch.setattr(
        backend,
        "verify_ladder",
        lambda _doc: SimpleNamespace(
            verified_state="approved_for_adaptation",
            signature_verifiable=True,
            issues=[],
        ),
    )
    monkeypatch.setattr(
        backend, "validate_snapshot_digests", lambda *_a, **_k: (None, ["mismatch"])
    )
    with pytest.raises(ValueError, match="digest_mismatch"):
        backend._verified_snapshot(pin, "wan-video", max_bytes=10, evaluation_only=False)


def test_evaluation_only_needs_offpod_document_pin_and_no_signing_key(tmp_path, monkeypatch):
    for name in [n for n in os.environ if "RECEIPT_KEY" in n]:
        monkeypatch.delenv(name)
    document = {
        "candidateId": "wan-video",
        "snapshotId": "fixture",
        "weightsDigest": "sha256:" + "a" * 64,
        "immutableRevision": "a" * 40,
        "fileManifestDigest": "sha256:" + "b" * 64,
    }
    path = tmp_path / "base.json"
    path.write_text(json.dumps(document))
    pinned = "sha256:" + hashlib.sha256(path.read_bytes()).hexdigest()
    monkeypatch.setattr(
        backend,
        "load_snapshot_document",
        lambda _p: pytest.fail("evaluation path must parse the hashed bytes"),
    )
    monkeypatch.setattr(
        backend,
        "verify_ladder",
        lambda _doc: SimpleNamespace(
            signature_verifiable=False,
            structural_issues=[],
            issues=["signature-unverifiable"],
            provisional_state="license_reviewed",
            verified_state="candidate",
        ),
    )
    monkeypatch.setattr(
        backend,
        "validate_snapshot_digests",
        lambda *_a, **_k: ({"revision": "a" * 40}, []),
    )
    for wrong in ("", "sha256:" + "f" * 64):
        pin = backend.SnapshotPin(tmp_path, path, document["weightsDigest"], wrong)
        with pytest.raises(ValueError, match="attestation_mismatch"):
            backend._verified_snapshot(pin, "wan-video", max_bytes=10, evaluation_only=True)
    pin = backend.SnapshotPin(tmp_path, path, document["weightsDigest"], pinned)
    assert backend._verified_snapshot(pin, "wan-video", max_bytes=10, evaluation_only=True)
    monkeypatch.setattr(backend, "load_snapshot_document", lambda _p: (document, []))
    with pytest.raises(ValueError, match="ladder_not_qualified"):
        backend._verified_snapshot(pin, "wan-video", max_bytes=10, evaluation_only=False)
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V4", "x")
    with pytest.raises(ValueError, match="signing_key_present"):
        backend.verify_video("i2v-a14b", "fixture", pin, pin, pin, evaluation_only=True)


def test_stock_pipeline_offline_load_and_exact_sampling(tmp_path, monkeypatch):
    calls = {}

    class FakePipeline:
        @staticmethod
        def from_pretrained(path, **options):
            calls["pipeline"] = (path, options)
            return FakePipeline()

        vae = SimpleNamespace(enable_tiling=lambda: None)

        def load_lora_weights(self, path, **options):
            calls.setdefault("lora", []).append((path, options))

        def set_adapters(self, *args, **kwargs):
            calls["adapters"] = (args, kwargs)

        def enable_model_cpu_offload(self, *, gpu_id):
            calls["gpu_id"] = gpu_id

        def set_progress_bar_config(self, **_options):
            pass

        def __call__(self, **options):
            calls["sampling"] = options
            return SimpleNamespace(frames=[[object()] * 81])

    monkeypatch.setitem(
        sys.modules,
        "diffusers",
        SimpleNamespace(
            AutoencoderKLWan=SimpleNamespace(from_pretrained=lambda *_a, **_k: "vae"),
            WanImageToVideoPipeline=FakePipeline,
            WanPipeline=FakePipeline,
        ),
    )
    monkeypatch.setitem(
        sys.modules,
        "torch",
        SimpleNamespace(
            cuda=SimpleNamespace(
                is_available=lambda: True,
                reset_peak_memory_stats=lambda _: None,
                max_memory_allocated=lambda _: 100,
            ),
            use_deterministic_algorithms=lambda _: None,
            bfloat16="bf16",
            float32="fp32",
            inference_mode=nullcontext,
            Generator=lambda **_k: SimpleNamespace(manual_seed=lambda seed: seed),
        ),
    )
    monkeypatch.setattr(backend, "_mp4", lambda *_args: _MP4)
    runtime = backend.WanBackend(verified(tmp_path))
    runtime.load()
    assert runtime.render(shot(), None, time.monotonic() + 1) == _MP4
    assert calls["pipeline"][1] == {
        "vae": "vae",
        "local_files_only": True,
        "use_safetensors": True,
        "trust_remote_code": False,
        "torch_dtype": "bf16",
    }
    assert [item[1]["load_into_transformer_2"] for item in calls["lora"]] == [False, True]
    assert all(item[1]["local_files_only"] and item[1]["use_safetensors"] for item in calls["lora"])
    assert calls["gpu_id"] == 0
    assert calls["sampling"]["num_inference_steps"] == 4
    assert calls["sampling"]["num_frames"] == 81
    assert calls["sampling"]["guidance_scale"] == calls["sampling"]["guidance_scale_2"] == 1.0
    assert calls["sampling"]["negative_prompt"] == backend.FIXED_NEGATIVE_PROMPT
    assert runtime.peak_memory == 100


@pytest.mark.skipif(
    not shutil.which("ffmpeg") or not shutil.which("ffprobe"), reason="ffmpeg required"
)
def test_self_check_probes_encoded_frame_count_and_fixed_seed_hash(tmp_path):
    image = Image.new("RGB", (832, 480), "#c7d7df")
    rendered = backend._mp4([image] * 81, 832, 480, time.monotonic() + 20)
    fake = SimpleNamespace(snapshot=verified(tmp_path), render=lambda *_args: rendered)
    result = backend.self_check(fake)
    assert result["status"] == "passed"
    assert result["frames"] == 81
    assert result["sha256"] == hashlib.sha256(rendered).hexdigest()


def test_python_job_wire_validator_matches_typescript_fixtures():
    fixture = Path(__file__).resolve().parents[3] / (
        "packages/aivo-intelligence-contracts/schemas/golden/lesson-video.cases.json"
    )
    cases = json.loads(fixture.read_text())["cases"]
    validators = {
        "VideoClipJobRequestWire": validate_request,
        "VideoClipJobStatusWire": validate_status,
    }
    jobs = [case for case in cases if case["contract"] in validators]
    assert len(jobs) >= 6
    for case in jobs:
        validate = validators[case["contract"]]
        if case["valid"]:
            assert validate(case["payload"]) == case["payload"]
        else:
            with pytest.raises(ValueError):
                validate(case["payload"])


def test_video_entrypoint_refuses_root_and_writable_nested_snapshots(monkeypatch, tmp_path):
    for key in ("AIVO_VIDEO_SNAPSHOT_DIR", "AIVO_VIDEO_LORA_HIGH_DIR", "AIVO_VIDEO_LORA_LOW_DIR"):
        monkeypatch.setenv(key, str(tmp_path))
    nested = tmp_path / "weights.safetensors"
    nested.write_bytes(b"fixture")
    for key in ("AIVO_VIDEO_SNAPSHOT_DOCUMENT", "AIVO_VIDEO_LORA_HIGH_DOCUMENT", "AIVO_VIDEO_LORA_LOW_DOCUMENT"):
        monkeypatch.setenv(key, str(nested))
    monkeypatch.setattr(video_startup.os, "geteuid", lambda: 0)
    with pytest.raises(ValueError, match="video_runtime_root_refused"):
        video_startup.verify_read_only_snapshots()
    monkeypatch.setattr(video_startup.os, "geteuid", lambda: 10001)
    monkeypatch.setattr(video_startup.os, "access", lambda path, _mode: path == nested)
    with pytest.raises(ValueError, match="video_snapshot_mount_not_read_only"):
        video_startup.verify_read_only_snapshots()
    monkeypatch.setattr(video_startup.os, "access", lambda *_args: False)
    video_startup.verify_read_only_snapshots()


def test_video_entrypoint_never_starts_worker_after_mount_failure(monkeypatch, caplog):
    monkeypatch.setattr(video_startup.os, "geteuid", lambda: 0)
    monkeypatch.setattr(worker, "main", lambda: pytest.fail("worker must not start"))
    assert video_startup.main() == 1
    assert "video_mount_preflight_failed" in caplog.text
