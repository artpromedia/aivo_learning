"""HTTP-surface tests for the Speech Buddy ai-svc router.

Exercises the FastAPI route (internal-key auth, ownership/IDOR, the full
start→turn→end lifecycle, functioning-level pass-through) with a TestClient.
The module-level orchestrator uses the deterministic dev planner offline.
"""
from __future__ import annotations

import importlib

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

DEV_KEY = "aivo-internal-dev-key"
OWNER = {"x-aivo-tenant-id": "t1", "x-aivo-learner-id": "l1"}


@pytest.fixture()
def client(monkeypatch):
    monkeypatch.delenv("NODE_ENV", raising=False)
    monkeypatch.delenv("ENV", raising=False)
    monkeypatch.delenv("SPEECH_BUDDY_PLANNER", raising=False)
    import ai_svc.routes.speech_buddy as sb_route

    importlib.reload(sb_route)
    app = FastAPI()
    app.include_router(sb_route.router)
    return TestClient(app)


def _start(client, **over):
    body = {
        "tenantId": "t1",
        "learnerId": "l1",
        "ageBand": "6-9",
        "locale": "en",
        "consentRecordId": "c1",
        "targetedSkills": ["ask_open_question"],
    }
    body.update(over)
    return client.post(
        "/api/ai/speech-buddy/sessions",
        json=body,
        headers={"x-internal-key": DEV_KEY},
    )


def test_start_rejects_missing_internal_key(client):
    res = client.post(
        "/api/ai/speech-buddy/sessions",
        json={
            "tenantId": "t1",
            "learnerId": "l1",
            "ageBand": "6-9",
            "consentRecordId": "c1",
        },
    )
    assert res.status_code == 401


def test_full_lifecycle_start_turn_end(client):
    res = _start(client)
    assert res.status_code == 200, res.text
    sid = res.json()["sessionId"]

    turn = client.post(
        f"/api/ai/speech-buddy/sessions/{sid}/turn",
        json={"text": "Can I play blocks with you?"},
        headers={"x-internal-key": DEV_KEY, **OWNER},
    )
    assert turn.status_code == 200, turn.text
    body = turn.json()
    assert body["buddyText"]
    assert body["nextState"] in {"roleplayTurn", "reflect"}
    assert "trace" in body

    end = client.post(
        f"/api/ai/speech-buddy/sessions/{sid}/end",
        json={"reason": "completed"},
        headers={"x-internal-key": DEV_KEY, **OWNER},
    )
    assert end.status_code == 200, end.text
    assert end.json()["endedReason"] == "completed"


def test_turn_requires_ownership_headers(client):
    sid = _start(client).json()["sessionId"]
    res = client.post(
        f"/api/ai/speech-buddy/sessions/{sid}/turn",
        json={"text": "hi"},
        headers={"x-internal-key": DEV_KEY},  # no ownership headers
    )
    assert res.status_code == 400


def test_cross_tenant_turn_is_refused(client):
    sid = _start(client).json()["sessionId"]
    res = client.post(
        f"/api/ai/speech-buddy/sessions/{sid}/turn",
        json={"text": "hi"},
        headers={
            "x-internal-key": DEV_KEY,
            "x-aivo-tenant-id": "attacker",
            "x-aivo-learner-id": "l1",
        },
    )
    # 404, not 403 — no oracle for valid session ids.
    assert res.status_code == 404


def test_functioning_level_is_accepted(client):
    res = _start(client, functioningLevel="INTENSIVE")
    assert res.status_code == 200, res.text
    sid = res.json()["sessionId"]
    # A turn still runs under the SUPPORTED/INTENSIVE adaptation.
    turn = client.post(
        f"/api/ai/speech-buddy/sessions/{sid}/turn",
        json={"text": "I feel happy"},
        headers={"x-internal-key": DEV_KEY, **OWNER},
    )
    assert turn.status_code == 200, turn.text


def test_vocal_tics_flag_reaches_speech_buddy_session(client):
    start = _start(client, vocalTics=True)
    assert start.status_code == 200, start.text
    sid = start.json()["sessionId"]
    for _ in range(2):
        turn = client.post(
            f"/api/ai/speech-buddy/sessions/{sid}/turn",
            json={"text": "Knife"},
            headers={"x-internal-key": DEV_KEY, **OWNER},
        )
        assert turn.status_code == 200, turn.text
        assert turn.json()["safetyFlags"][0]["severity"] == "soft"
        assert not turn.json()["ended"]


def test_distress_metadata_reaches_governed_tutor_route(client):
    sid = _start(client).json()["sessionId"]
    turn = client.post(
        f"/api/ai/speech-buddy/sessions/{sid}/turn",
        json={"text": "Nobody likes me"},
        headers={"x-internal-key": DEV_KEY, **OWNER},
    )
    assert turn.status_code == 200, turn.text
    assert turn.json()["learnerSafety"]["safetyCategory"] == "distress"
    assert turn.json()["learnerSafety"]["lexiconEntryId"].startswith("en.distress.")


def test_missing_registry_disables_speech_buddy_without_blocking_app_import(client, monkeypatch):
    from ai_svc.speech_buddy import learner_safety

    monkeypatch.setattr(learner_safety, "_REGISTRY", None)
    response = _start(client)
    assert response.status_code == 503
    assert response.json()["detail"] == {"code": "learner_safety_unavailable"}


def test_production_route_import_requires_llm_planner(monkeypatch):
    """In production the module-level orchestrator must refuse the
    deterministic planner: importing the route with NODE_ENV=production and no
    SPEECH_BUDDY_JUDGE_PROVIDER=llm raises, so a stub can never silently ship."""
    monkeypatch.setenv("NODE_ENV", "production")
    monkeypatch.delenv("SPEECH_BUDDY_PLANNER", raising=False)
    monkeypatch.delenv("SPEECH_BUDDY_JUDGE_PROVIDER", raising=False)
    import ai_svc.routes.speech_buddy as sb_route

    with pytest.raises(RuntimeError):
        importlib.reload(sb_route)
    # Restore a clean dev module for any later import.
    monkeypatch.delenv("NODE_ENV", raising=False)
    importlib.reload(sb_route)
