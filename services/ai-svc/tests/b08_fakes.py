"""Shared test doubles for the B08 suites: the model-serving gateway, the
curriculum-svc grounding provider (B21 contract) and LiteLLM, all at the
HTTP / SDK seam so the real ai-svc code path runs end to end."""

from __future__ import annotations

import hashlib
from dataclasses import dataclass, field
from typing import Any

import httpx
from fastapi import FastAPI
from fastapi.testclient import TestClient

GATEWAY_URL = "http://model-serving.test"
CURRICULUM_URL = "http://curriculum.test"
LEARNER = "11111111-2222-4333-8444-555555555555"
INTERNAL_AUTH = {"X-Internal-Auth": "dev-tutor-svc-internal"}

MATH_PASSAGE = (
    "Use place value understanding to round whole numbers to the nearest 10 or 100."
)


def digest(passage: str) -> str:
    return "sha256:" + hashlib.sha256(passage.encode("utf-8")).hexdigest()


def math_references_response(**over: Any) -> dict[str, Any]:
    body = {
        "references": [
            {
                "passage": MATH_PASSAGE,
                "passageDigest": digest(MATH_PASSAGE),
                "standardCode": "CCSS.Math.Content.3.NBT.A.1",
                "authority": "CCSS",
            }
        ],
        "scope": {
            "subject": "math",
            "gradeBand": "3-5",
            "language": "en",
            "jurisdiction": "US",
            "curriculum": "us-ccss",
        },
        "coverage": "evaluated-limited",
        "assetDigest": "sha256:" + "a" * 64,
    }
    body.update(over)
    return body


def unsupported_references_response(scope: dict[str, Any]) -> dict[str, Any]:
    return {
        "references": [],
        "scope": scope,
        "coverage": "unsupported",
        "assetDigest": "sha256:" + "a" * 64,
    }


def served_body(text: str = "Let's round 347 together.") -> dict[str, Any]:
    return {
        "output": {"text": text, "usage": {"inputTokens": 12, "outputTokens": 7}},
        "deploymentId": "dep-tutor-1",
        "artifactDigest": "sha256:" + "b" * 64,
        "stage": "canary",
    }


def envelope(state: str, codes: list[str], message: str | None = None) -> dict[str, Any]:
    env: dict[str, Any] = {
        "state": state,
        "capabilityId": "model-serving.invoke.aivo-tutor",
        "reasonCodes": codes,
        "fallback": "none",
    }
    if message is not None:
        env["message"] = message
    return {"unavailable": env}


@dataclass
class FakeNetwork:
    """Routes httpx.AsyncClient.post by URL prefix to scripted answers."""

    gateway: Any = None  # httpx.Response | Exception | callable(json) -> Response
    curriculum: Any = None
    calls: list[tuple[str, dict[str, Any]]] = field(default_factory=list)

    def gateway_calls(self) -> list[dict[str, Any]]:
        return [body for url, body in self.calls if url.startswith(GATEWAY_URL)]

    def curriculum_calls(self) -> list[dict[str, Any]]:
        return [body for url, body in self.calls if url.startswith(CURRICULUM_URL)]

    def _answer(self, script: Any, body: dict[str, Any]) -> httpx.Response:
        if script is None:
            raise httpx.ConnectError("no route scripted")
        if isinstance(script, Exception):
            raise script
        if callable(script):
            return script(body)
        return script

    def client_class(self):
        network = self

        class _Client:
            def __init__(self, *a: Any, **k: Any) -> None:
                pass

            async def __aenter__(self) -> _Client:
                return self

            async def __aexit__(self, *exc: Any) -> bool:
                return False

            async def post(self, url: str, json: Any = None, headers: Any = None, **k: Any):
                network.calls.append((url, json))
                if url.startswith(GATEWAY_URL):
                    return network._answer(network.gateway, json)
                if url.startswith(CURRICULUM_URL):
                    return network._answer(network.curriculum, json)
                raise httpx.ConnectError(f"unexpected url {url}")

            async def get(self, url: str, **k: Any):
                raise httpx.ConnectError(f"unexpected GET {url}")

        return _Client


def install_network(monkeypatch, network: FakeNetwork) -> FakeNetwork:
    monkeypatch.setattr(httpx, "AsyncClient", network.client_class())
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", GATEWAY_URL)
    monkeypatch.setenv("CURRICULUM_SVC_URL", CURRICULUM_URL)
    monkeypatch.setenv("AIVO_SELF_HOSTED_RETRY_SECONDS", "0")
    for var in ("AIVO_INFERENCE_MODE", "AIVO_ENV", "AIVO_KILL_AI", "AIVO_SELF_HOSTED_FIRST"):
        monkeypatch.delenv(var, raising=False)
    return network


def record_litellm(monkeypatch) -> list[str]:
    """Every model id handed to LiteLLM (must stay empty in self_hosted_only)."""
    from ai_svc.services import llm_gateway

    seen: list[str] = []

    async def fake_acompletion(**kwargs: Any):
        seen.append(str(kwargs.get("model")))
        raise AssertionError("LiteLLM must never be called in self_hosted_only")

    monkeypatch.setattr(llm_gateway.litellm, "acompletion", fake_acompletion)
    return seen


def app_with(*routers) -> TestClient:
    from ai_svc.error_envelopes import install_error_envelope_handlers

    app = FastAPI()
    install_error_envelope_handlers(app)
    for router in routers:
        app.include_router(router)
    return TestClient(app, headers=INTERNAL_AUTH)


def tutor_chat_body(**over: Any) -> dict[str, Any]:
    body = {
        "tutor_sku": "ADDON_TUTOR_MATH",
        "learner_id": LEARNER,
        "brain_context": {
            "learner_id": LEARNER,
            "tenant_id": "tenant-1",
            "grade": "4",
            "learner_display_name": "Ada Lovelace",
            "guardian_emails": ["parent@example.com"],
        },
        "messages": [{"role": "user", "content": "How do I round 347 to the nearest ten?"}],
        "locale": "en-US",
    }
    body.update(over)
    return body


def no_rai(monkeypatch) -> None:
    import ai_svc.routes.generate as generate_mod

    async def _none(**_k: Any) -> None:
        return None

    monkeypatch.setattr(generate_mod, "evaluate_responsible_ai", _none)
