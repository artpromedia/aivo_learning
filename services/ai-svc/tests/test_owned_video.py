"""Owned-only video polling and private object handoff."""

from __future__ import annotations

import asyncio
import base64
import hashlib
import json

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from ai_svc.contracts.lesson_video_shots import ShotSpec
from ai_svc.routes import video_clips
from ai_svc.services import owned_video as video
from ai_svc.services.lesson_video_shots import build_video_prompt
from ai_svc.services.media_gateway import MediaEgressFailed

JOB = "fixture." + "a" * 64
WEIGHTS = "sha256:" + "b" * 64
LORA = "sha256:" + "c" * 64
PNG = b"\x89PNG\r\n\x1a\nfixture"
MP4 = b"\x00\x00\x00\x0cftypisom"
KEYFRAME_SHA = hashlib.sha256(PNG).hexdigest()
ARTIFACT_SHA = hashlib.sha256(MP4).hexdigest()


def request():
    return {
        "model": "aivo-video",
        "variant": "i2v-a14b",
        "steps": 4,
        "resolution": "832x480",
        "frames": 81,
        "seed": 42,
        "prompt": build_video_prompt(
            ShotSpec(
                template="object_motion",
                subjects=["ball", "ramp"],
                motion="roll_downhill",
            )
        ),
        "negative_prompt": "no text",
        "keyframe": {
            "uri": (f"s3://test-bucket/lesson-video/keyframes/{KEYFRAME_SHA}.png"),
            "sha256": KEYFRAME_SHA,
        },
    }


class FakeStore:
    def __init__(self):
        self.writes = []

    def read_keyframe(self, uri, digest):
        assert uri == f"s3://test-bucket/lesson-video/keyframes/{digest}.png"
        assert digest == KEYFRAME_SHA
        return PNG

    def quarantine(self, body, digest):
        assert body == MP4
        assert digest == ARTIFACT_SHA
        self.writes.append(digest)
        return f"s3://test-bucket/lesson-video/quarantine/{digest}.mp4"


def setup(monkeypatch):
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving-svc.test.svc:3000")
    monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", "aivo-video")
    monkeypatch.setenv("AIVO_SELF_HOSTED_FIRST", "on")
    monkeypatch.delenv("AIVO_AI_KILL_SWITCH", raising=False)
    monkeypatch.delenv("AIVO_MODEL_KILL_SWITCH", raising=False)
    monkeypatch.delenv("AIVO_MODEL_EGRESS_ALLOWLIST", raising=False)
    monkeypatch.setattr(video, "gateway_auth_headers", lambda: ({"x-service-token": "test"}, None))
    monkeypatch.setattr(video, "POLL_SECONDS", 0)


def status(state, *, digest=ARTIFACT_SHA, lora=LORA):
    return {
        "job_id": JOB,
        "status": state,
        "timings_ms": {},
        "error": None,
        "weights_digest": WEIGHTS,
        "lora_digest": lora,
        "artifact": {
            "uri": "data:video/mp4;base64," + base64.b64encode(MP4).decode(),
            "sha256": digest,
            "frames": 81,
            "fps": 16,
        }
        if state == "succeeded"
        else None,
    }


def test_owned_submission_polls_and_stores_only_verified_quarantine(monkeypatch):
    setup(monkeypatch)
    store, calls = FakeStore(), []

    def answer(req):
        calls.append(req.method)
        assert req.headers["x-service-token"] == "test"
        if req.method == "POST":
            body = json.loads(req.content)
            assert (
                body["keyframe"]["uri"] == "data:image/png;base64," + base64.b64encode(PNG).decode()
            )
            assert int(req.headers["x-aivo-video-deadline-ms"]) <= 300_000
            return httpx.Response(202, json=status("queued"))
        assert req.url.path.endswith(JOB)
        return httpx.Response(200, json=status("succeeded"))

    shots = asyncio.run(
        video.invoke_owned_video(
            requests=[request()],
            tenant_id="test",
            store=store,
            transport=httpx.MockTransport(answer),
        )
    )
    assert calls == ["POST", "GET"]
    assert shots[0]["job"]["artifact"]["uri"] == (
        f"s3://test-bucket/lesson-video/quarantine/{ARTIFACT_SHA}.mp4"
    )
    assert store.writes == [ARTIFACT_SHA]


def test_artifact_hash_drift_or_identity_drift_never_reaches_storage(monkeypatch):
    setup(monkeypatch)
    for result, expected in (
        (status("succeeded", digest="f" * 64), "owned_video_artifact_integrity_failed"),
        (status("succeeded", lora="sha256:" + "f" * 64), "owned_video_job_identity_changed"),
    ):
        store = FakeStore()
        transport = httpx.MockTransport(
            lambda req, result=result: (
                httpx.Response(202, json=status("queued"))
                if req.method == "POST"
                else httpx.Response(200, json=result)
            )
        )
        shots = asyncio.run(
            video.invoke_owned_video(
                requests=[request()], tenant_id="test", store=store, transport=transport
            )
        )
        assert store.writes == []
        assert shots[0] == {"index": 0, "job": None, "error": expected}


def test_overview_deadline_stops_new_shots_and_kill_switch_stops_polling(monkeypatch):
    setup(monkeypatch)
    monkeypatch.setenv("AIVO_VIDEO_OVERVIEW_TIMEOUT_SECONDS", "0.025")
    monkeypatch.setattr(video, "POLL_SECONDS", 0.05)
    store, calls = FakeStore(), []

    def answer(req):
        calls.append(req.method)
        return httpx.Response(202, json=status("queued"))

    shots = asyncio.run(
        video.invoke_owned_video(
            requests=[request(), request()],
            tenant_id="test",
            store=store,
            transport=httpx.MockTransport(answer),
        )
    )
    assert calls == ["POST"]
    assert all(row["error"] == "owned_video_deadline_exceeded" for row in shots)
    monkeypatch.setenv("AIVO_MODEL_KILL_SWITCH", "aivo-video")
    with pytest.raises(MediaEgressFailed) as exc:
        asyncio.run(video.invoke_owned_video(requests=[request()], tenant_id="test", store=store))
    assert str(exc.value.last_error) == "ai_kill_switch_engaged"


def test_ai_svc_never_targets_a_vendor_with_gateway_credentials(monkeypatch):
    setup(monkeypatch)
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "https://api.openai.com")
    monkeypatch.setenv("AIVO_MODEL_EGRESS_ALLOWLIST", "api.openai.com")
    with pytest.raises(MediaEgressFailed) as exc:
        asyncio.run(
            video.invoke_owned_video(requests=[request()], tenant_id="test", store=FakeStore())
        )
    assert str(exc.value.last_error) == "owned_video_gateway_egress_denied"


def test_non_templated_positive_prompt_is_refused_before_gateway(monkeypatch):
    setup(monkeypatch)
    supplied = {**request(), "prompt": "Draw a picture of me."}
    with pytest.raises(ValueError, match="owned_video_prompt_not_closed"):
        asyncio.run(
            video.invoke_owned_video(
                requests=[supplied],
                tenant_id="test",
                store=FakeStore(),
                transport=httpx.MockTransport(lambda _req: pytest.fail("unexpected gateway hop")),
            )
        )


def test_internal_route_requires_auth_and_calls_owned_video_client(monkeypatch):
    monkeypatch.setenv("INTERNAL_AI_TOKEN", "video-route-test")
    app = FastAPI()
    app.include_router(video_clips.router)

    async def invoke(*, requests, tenant_id):
        assert tenant_id == "test-tenant"
        assert requests == [request()]
        return [{"index": 0, "job": None, "error": "fallback"}]

    monkeypatch.setattr(video_clips, "invoke_owned_video", invoke)
    with TestClient(app) as client:
        path = "/api/ai/v1/video/clips"
        body = {"shots": [request()]}
        assert client.post(path, json=body).status_code == 401
        headers = {"X-Internal-Auth": "video-route-test", "X-Tenant-Id": "test-tenant"}
        assert (
            client.post(path, json={**body, "learnerId": "x"}, headers=headers).status_code == 422
        )
        valid = client.post(path, json=body, headers=headers)
        assert valid.status_code == 200
        assert valid.json() == {"results": [{"index": 0, "job": None, "error": "fallback"}]}
