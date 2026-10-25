"""B08: AI-processing consent is read from the data-governance ledger
(``ai_personalization``) for the learner named by ``x-aivo-learner-id`` on
every learner-bound route, before any model call. Positives are cached 60 s,
negatives never; errors and timeouts deny."""

from __future__ import annotations

import asyncio
from typing import Any

import httpx
import pytest

import ai_svc.routes.generate as generate_mod
from ai_svc.services import consent_client
from tests.b08_fakes import (
    LEARNER,
    FakeNetwork,
    app_with,
    install_network,
    math_references_response,
    no_rai,
    served_body,
    tutor_chat_body,
)

pytestmark = pytest.mark.real_consent

DG_URL = "http://data-governance.test"


class _Ledger:
    """data-governance-svc's internal consent status read."""

    def __init__(self, answer: Any):
        self.answer = answer
        self.requests: list[dict[str, Any]] = []

    def install(self, monkeypatch, network: FakeNetwork) -> None:
        base = network.client_class()
        ledger = self

        class _Client(base):  # type: ignore[misc, valid-type]
            async def get(self, url: str, params: Any = None, headers: Any = None, **k: Any):
                ledger.requests.append({"url": url, "params": params, "headers": headers})
                if isinstance(ledger.answer, Exception):
                    raise ledger.answer
                if isinstance(ledger.answer, httpx.Response):
                    return ledger.answer
                return httpx.Response(
                    200,
                    json={
                        "subjectId": params["subjectId"],
                        "consentType": params["consentType"],
                        "granted": bool(ledger.answer),
                    },
                )

        monkeypatch.setattr(httpx, "AsyncClient", _Client)


@pytest.fixture
def world(monkeypatch):
    no_rai(monkeypatch)
    monkeypatch.setenv("DATA_GOVERNANCE_SVC_URL", DG_URL)
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "svc-token")

    def make(answer: Any):
        net = install_network(
            monkeypatch,
            FakeNetwork(
                gateway=httpx.Response(200, json=served_body()),
                curriculum=httpx.Response(200, json=math_references_response()),
            ),
        )
        ledger = _Ledger(answer)
        ledger.install(monkeypatch, net)
        return app_with(generate_mod.router), net, ledger

    return make


def _chat(client, *, header: str | None = LEARNER, **over):
    headers = {"x-aivo-learner-id": header} if header else {}
    return client.post("/api/ai/tutor/chat", json=tutor_chat_body(**over), headers=headers)


def test_no_ledger_consent_is_403_and_no_gateway_call(world):
    client, net, ledger = world(False)
    res = _chat(client)
    assert res.status_code == 403
    assert res.json() == {
        "code": "ai.guardian_permission_required",
        "learnerId": LEARNER,
        "purpose": "ai_personalization",
    }
    assert net.gateway_calls() == [] and net.curriculum_calls() == []
    (req,) = ledger.requests
    assert req["url"] == f"{DG_URL}/api/data-governance/internal/consents/status"
    assert req["params"] == {"subjectId": LEARNER, "consentType": "ai_personalization"}
    assert req["headers"] == {"x-service-token": "svc-token"}


def test_with_ledger_consent_the_gateway_is_called(world):
    client, net, _ledger = world(True)
    res = _chat(client)
    assert res.status_code == 200, res.text
    assert len(net.gateway_calls()) == 1


def test_consent_service_timeout_is_403(world):
    client, net, _ledger = world(httpx.ReadTimeout("slow"))
    res = _chat(client)
    assert res.status_code == 403
    assert res.json()["code"] == "ai.guardian_permission_required"
    assert net.gateway_calls() == []


def test_consent_service_error_status_is_403(world):
    client, net, _ledger = world(httpx.Response(503, json={"error": "down"}))
    assert _chat(client).status_code == 403
    assert net.gateway_calls() == []


def test_body_consent_assertion_without_ledger_consent_is_403(world, monkeypatch):
    """`third_party_ai_consent: true` in a body never authorizes a call (the
    brain route accepted it until B08; it is now ignored)."""
    from ai_svc.routes import brain_generate as bg

    client, net, _ledger = world(False)
    monkeypatch.setattr(bg, "authorize_tenant_scope", lambda req, lookup, caller: "verified-learner-scope")
    brain = app_with(bg.router)
    brain.app.dependency_overrides[bg.relationship_lookup_or_none] = lambda: None
    res = brain.post(
        "/api/ai/brain/generate",
        json={
            "schema_version": bg.SCHEMA_VERSION,
            "request_id": "req-1",
            "purpose": "tutor_turn",
            "surface": "web-brain",
            "tenant_id": "tenant-1",
            "learner_id": LEARNER,
            "system": "persona",
            "prompt": "what is 3 + 4?",
            "third_party_ai_consent": True,
        },
        headers={"X-Tenant-Id": "tenant-1", "x-aivo-learner-id": LEARNER},
    )
    assert res.status_code == 403
    assert res.json()["code"] == "ai.guardian_permission_required"
    assert net.gateway_calls() == []


def test_missing_learner_header_is_400(world):
    client, net, ledger = world(True)
    res = _chat(client, header=None)
    assert res.status_code == 400
    assert res.json() == {"code": "ai.learner_id_required", "reason": "missing-header"}
    assert ledger.requests == [] and net.gateway_calls() == []


def test_header_body_mismatch_is_400(world):
    client, net, _ledger = world(True)
    res = _chat(client, header="99999999-2222-4333-8444-555555555555")
    assert res.status_code == 400
    assert res.json()["reason"] == "header-body-mismatch"
    assert net.gateway_calls() == []


def test_positive_is_cached_negative_is_not(world, monkeypatch):
    _client, _net, ledger = world(True)
    assert asyncio.run(consent_client.has_ai_consent(LEARNER)) is True
    assert asyncio.run(consent_client.has_ai_consent(LEARNER)) is True
    assert len(ledger.requests) == 1

    other = "22222222-2222-4333-8444-555555555555"
    ledger.answer = False
    assert asyncio.run(consent_client.has_ai_consent(other)) is False
    assert asyncio.run(consent_client.has_ai_consent(other)) is False
    assert len(ledger.requests) == 3


def test_no_service_token_denies(world, monkeypatch):
    client, net, ledger = world(True)
    monkeypatch.delenv("INTERNAL_SERVICE_TOKEN")
    assert _chat(client).status_code == 403
    assert ledger.requests == [] and net.gateway_calls() == []


def test_homework_and_agent_routes_are_gated_too(world):
    from ai_svc.routes import homework, tutor_agent

    _client, net, _ledger = world(False)
    hw = app_with(homework.router)
    res = hw.post(
        "/api/ai/homework/chat",
        json={"tutor_sku": "ADDON_TUTOR_MATH", "learner_id": LEARNER, "messages": []},
        headers={"x-aivo-learner-id": LEARNER},
    )
    assert res.status_code == 403
    agent = app_with(tutor_agent.router)
    res = agent.post(
        "/api/ai/tutor-agent/turn",
        json={
            "tutor_key": "nova",
            "learner_id": LEARNER,
            "persona_context": "Nova",
            "observation": {},
        },
        headers={"x-aivo-learner-id": LEARNER},
    )
    assert res.status_code == 403
    assert net.gateway_calls() == []
