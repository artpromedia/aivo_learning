"""Red-team HW-09 regression: unknown support context never silently serves
the least supported (STANDARD) presentation.

The pre-fix start route defaulted functioningLevel to STANDARD and mapped any
unrecognized value to STANDARD, so a learner whose governed communication
supports never arrived (the tutor-svc transport did not carry them at all)
entered the speech route with the least supported presentation. Missing or
unrecognized context now serves SUPPORTED, labelled with its provenance; a
recognized explicit level still passes through unchanged.
"""
from __future__ import annotations

import importlib

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

DEV_KEY = "aivo-internal-dev-key"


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


def test_missing_functioning_level_serves_supported_not_standard(client):
    res = _start(client)
    assert res.status_code == 200
    body = res.json()
    assert body["functioningLevel"] == "SUPPORTED"
    assert body["functioningLevelSource"] == "unknown_context_safe_default"


def test_unrecognized_functioning_level_serves_supported(client):
    res = _start(client, functioningLevel="LOW_VERBAL")  # not a buddy level
    assert res.status_code == 200
    body = res.json()
    assert body["functioningLevel"] == "SUPPORTED"
    assert body["functioningLevelSource"] == "unknown_context_safe_default"


def test_explicit_governed_level_passes_through(client):
    res = _start(
        client,
        functioningLevel="INTENSIVE",
        functioningLevelSource="governed_profile",
    )
    assert res.status_code == 200
    body = res.json()
    assert body["functioningLevel"] == "INTENSIVE"
    assert body["functioningLevelSource"] == "governed_profile"


def test_explicit_standard_is_still_honoured(client):
    res = _start(client, functioningLevel="STANDARD", functioningLevelSource="governed_profile")
    assert res.status_code == 200
    body = res.json()
    assert body["functioningLevel"] == "STANDARD"
    assert body["functioningLevelSource"] == "governed_profile"
