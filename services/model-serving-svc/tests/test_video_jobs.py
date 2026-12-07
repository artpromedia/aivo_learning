"""Async video gateway admission, identity and job isolation."""

from __future__ import annotations

from types import SimpleNamespace

from fastapi import FastAPI
from fastapi.testclient import TestClient

from model_serving_svc.routes import video_jobs as jobs
from model_serving_svc.workload_identity import WorkloadPrincipal, require_invoke

WEIGHTS = "sha256:" + "a" * 64
LORA = "sha256:" + "b" * 64
WORKER_JOB = "c" * 32
RUNTIME = "http://video-worker.svc"
SECRET = "worker-test-token-" + "d" * 32
REQUEST = {
    "model": "aivo-video",
    "variant": "t2v-a14b",
    "steps": 4,
    "resolution": "832x480",
    "frames": 81,
    "seed": 42,
    "prompt": "A ball rolls down a plain ramp.",
    "negative_prompt": "no text",
    "keyframe": None,
}
PATH = "/v1/aivo-video/jobs"
EVAL_HEADERS = {"x-aivo-video-evaluation": "synthetic"}


def fixture(monkeypatch, *, stage="shadow"):
    app = FastAPI()
    app.include_router(jobs.router)
    caller = ["ai-svc"]
    scopes = {"invoke", "internal-eval"}
    app.dependency_overrides[require_invoke] = lambda: WorkloadPrincipal(
        "identity",
        caller[0],
        "test",
        frozenset(scopes),
        "invoke",
        "request",
    )
    body = {
        "deployment_id": "video-fixture",
        "stage": stage,
        "artifact_digest": WEIGHTS,
        "gateway_route": "model-serving-svc:/v1/aivo-video/jobs",
    }
    monkeypatch.setattr(jobs, "_binding", lambda *_args: ("ok", body))
    monkeypatch.setattr(jobs, "traffic_binding_issues", lambda *_args, **_k: [])
    monkeypatch.setattr(jobs.invoke, "_kill_switch_block", lambda *_args: None)
    monkeypatch.setattr(
        jobs.guardrail_hook,
        "pre_invoke",
        lambda _model, request, _owner: (request, SimpleNamespace(refused=False)),
    )
    monkeypatch.setenv("AIVO_MODEL_RUNTIME_AIVO_VIDEO_URL", RUNTIME)
    monkeypatch.setenv("AIVO_MODEL_RUNTIME_AIVO_VIDEO_TOKEN", SECRET)
    monkeypatch.setenv("AIVO_MODEL_SHADOW_RUNTIME_AIVO_VIDEO_URL", RUNTIME)
    monkeypatch.setenv("AIVO_MODEL_SHADOW_RUNTIME_AIVO_VIDEO_TOKEN", SECRET)
    monkeypatch.setenv("AIVO_VIDEO_LORA_DIGEST", LORA)
    monkeypatch.setenv("AIVO_MODEL_EGRESS_ALLOWLIST", "video-worker.svc")
    calls = []

    async def call(method, url, headers, *, body=None):
        calls.append((method, url, headers, body))
        return (202 if method == "POST" else 200), {
            "job_id": WORKER_JOB,
            "status": "queued" if method == "POST" else "running",
            "artifact": None,
            "timings_ms": {},
            "weights_digest": WEIGHTS,
            "lora_digest": LORA,
            "error": None,
        }

    monkeypatch.setattr(jobs, "_runtime_call", call)
    return TestClient(app), caller, scopes, calls


def test_submit_and_poll_pin_workload_binding_and_digests(monkeypatch):
    client, caller, _, calls = fixture(monkeypatch)
    response = client.post(PATH, headers=EVAL_HEADERS, json=REQUEST)
    assert response.status_code == 202
    accepted = response.json()
    assert accepted["status"] == "queued"
    assert accepted["job_id"] != WORKER_JOB
    assert accepted["weights_digest"] == WEIGHTS
    assert response.headers["cache-control"] == "no-store"
    submitted = calls[0]
    assert submitted[:2] == ("POST", RUNTIME + "/jobs")
    assert submitted[2]["x-aivo-runtime-token"] == SECRET
    assert int(submitted[2]["x-aivo-deadline-ms"]) == 300_000

    caller[0] = "other-svc"
    poll_url = f"{PATH}/{accepted['job_id']}"
    assert client.get(poll_url).status_code == 404
    assert len(calls) == 1
    caller[0] = "ai-svc"
    assert client.get(f"{poll_url[:-1]}{'b' if poll_url[-1] == 'a' else 'a'}").status_code == 404
    assert len(calls) == 1
    status = client.get(poll_url)
    assert status.json()["status"] == "running"
    assert status.json()["job_id"] == accepted["job_id"]
    assert calls[-1][:2] == ("GET", RUNTIME + f"/jobs/{WORKER_JOB}")
    assert calls[-1][2]["x-aivo-video-owner"] == submitted[2]["x-aivo-video-owner"]


def test_default_traffic_and_unsigned_evaluation_are_refused(monkeypatch):
    client, _, scopes, calls = fixture(monkeypatch)
    assert client.post(PATH, json=REQUEST).status_code == 503
    scopes.remove("internal-eval")
    assert client.post(PATH, headers=EVAL_HEADERS, json=REQUEST).status_code == 403
    assert calls == []


def test_kill_switch_and_egress_checked_without_a_worker_call(monkeypatch):
    client, _, _, calls = fixture(monkeypatch)
    response = client.post(PATH, headers=EVAL_HEADERS, json=REQUEST)
    assert response.status_code == 202
    poll_url = f"{PATH}/{response.json()['job_id']}"
    with monkeypatch.context() as patch:
        patch.setattr(jobs.invoke, "_kill_switch_block", lambda *_args: "model-killed")
        assert client.get(poll_url).status_code == 503
    monkeypatch.setenv("AIVO_MODEL_EGRESS_ALLOWLIST", "another-worker.svc")
    assert client.get(poll_url).json()["unavailable"]["reasonCodes"] == [
        "video_runtime_egress_denied"
    ]
    assert len(calls) == 1


def test_runtime_mismatched_lora_is_never_returned_and_deadline_is_bounded(monkeypatch):
    client, _, _, calls = fixture(monkeypatch)
    monkeypatch.setenv("AIVO_VIDEO_LORA_DIGEST", "sha256:" + "e" * 64)
    assert client.post(PATH, headers=EVAL_HEADERS, json=REQUEST).status_code == 503
    assert len(calls) == 1
    assert (
        client.post(
            PATH, headers={**EVAL_HEADERS, "x-aivo-video-deadline-ms": "300001"}, json=REQUEST
        ).status_code
        == 422
    )
    assert (
        client.post(PATH, headers=EVAL_HEADERS, json={**REQUEST, "learner_id": "x"}).status_code
        == 422
    )
    assert len(calls) == 1


def test_canary_uses_existing_admission_before_worker_submission(monkeypatch):
    client, _, _, calls = fixture(monkeypatch, stage="canary")
    monkeypatch.setattr(jobs.serving_ceiling, "ceiling_for", lambda _model: object())
    monkeypatch.setattr(jobs.serving_ceiling, "invocation_issues", lambda *_args: [])
    monkeypatch.setattr(
        jobs.invoke, "_evaluate_canary_admission", lambda *_a: ("refused", None, "not-roster")
    )
    response = client.post(PATH, json=REQUEST)
    assert response.json()["unavailable"]["reasonCodes"] == ["video_canary_admission_refused"]
    assert calls == []
