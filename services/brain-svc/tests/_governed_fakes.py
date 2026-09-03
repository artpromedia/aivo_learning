"""Shared offline fakes for the governed-generation tests (CC-07).

``FakeAiSvc`` stands in for ai-svc's ``POST /api/ai/brain/generate`` behind
``ai_svc_client._make_client`` via ``httpx.MockTransport`` — every request is
recorded (headers + JSON body), every response is programmable (served,
budget refusal, 5xx, malformed JSON, truncated stream, timeout, ...), and no
test ever reaches a network. Scope builders produce the typed evidence a
route would have resolved, so client/adapter tests can exercise every gate.
"""

from __future__ import annotations

import json
from typing import Any

import httpx

from brain_svc.services import ai_svc_client
from brain_svc.services.ai_svc_client import (
    SCHEMA_VERSION,
    ConsentEvidence,
    GenerationScope,
    LearnerGrant,
    OperatorGrant,
    ReadinessEvidence,
)

SERVED_TEXT = "A quarter is one of four equal parts."
VENDOR_MODEL_ID = "anthropic/claude-opus-4-8"


def make_learner_scope(
    *,
    purpose: str = "brain_analysis_summary",
    learner_id: str = "lr_1",
    tenant_id: str = "t_1",
    approval_status: str | None = "approved",
    consent: bool = True,
    readiness: bool = True,
    request_id: str = "req-test-0001",
    model_family: str | None = None,
    actor_sub: str = "parent_1",
    actor_role: str = "PARENT",
) -> GenerationScope:
    return GenerationScope(
        purpose=purpose,
        learner=LearnerGrant(
            learner_id=learner_id,
            tenant_id=tenant_id,
            actor_sub=actor_sub,
            actor_role=actor_role,
        ),
        consent=(
            ConsentEvidence(
                learner_id=learner_id,
                consent_types=("child_data_collection", "ai_personalization"),
            )
            if consent
            else None
        ),
        readiness=(
            ReadinessEvidence(
                learner_id=learner_id,
                brain_state_id=f"bs_{learner_id}",
                brain_version=3,
                approval_status=approval_status,
            )
            if readiness
            else None
        ),
        model_family=model_family,
        request_id=request_id,
    )


def make_operator_scope(
    *,
    role: str = "PLATFORM_ADMIN",
    actor_sub: str = "admin_1",
    actor_tenant_id: str | None = None,
    budget_tenant_id: str = "operator-playground",
    request_id: str = "req-op-0001",
    model_family: str | None = None,
) -> GenerationScope:
    return GenerationScope(
        purpose="operator_playground",
        operator=OperatorGrant(
            actor_sub=actor_sub,
            actor_role=role,
            actor_tenant_id=actor_tenant_id,
            budget_tenant_id=budget_tenant_id,
        ),
        model_family=model_family,
        request_id=request_id,
    )


class FakeAiSvc:
    def __init__(self) -> None:
        self.requests: list[dict[str, Any]] = []
        self.audits: list[dict[str, Any]] = []
        self.text = SERVED_TEXT
        self.route = "self-hosted"
        self.model_family = "aivo-educore"
        self.receipt_id = "rcpt-0001"
        self.fallback_class = "none"
        self.serving_stage: str | None = "canary"
        self.usage = {"prompt_tokens": 120, "completion_tokens": 30, "cost_cents": 3}
        self.responder = self.serve

    # ── canned answers ─────────────────────────────────────────────────
    def attribution(self, body: dict[str, Any]) -> dict[str, Any]:
        return {
            "receipt_id": self.receipt_id,
            "request_id": body.get("request_id"),
            "schema_version": SCHEMA_VERSION,
            "prompt_version": body.get("prompt_version"),
            "route": self.route,
            "model_family": self.model_family,
            "model_version_hash": "sha256:" + "ab" * 32,
            "fallback_class": self.fallback_class,
            "fallback_reason_hash": None
            if self.fallback_class == "none"
            else "sha256:" + "cd" * 32,
            "attempts": 1,
            "cache_hit": False,
            "serving_stage": self.serving_stage if self.route == "self-hosted" else None,
        }

    def served_payload(self, body: dict[str, Any]) -> dict[str, Any]:
        return {
            "schema_version": SCHEMA_VERSION,
            "request_id": body.get("request_id"),
            "text": self.text,
            "attribution": self.attribution(body),
            "usage": dict(self.usage),
        }

    def serve(self, request: httpx.Request, body: dict[str, Any]) -> httpx.Response:
        return httpx.Response(200, json=self.served_payload(body))

    # ── programmable failure modes ─────────────────────────────────────
    def budget_refusal(self, request: httpx.Request, body: dict[str, Any]) -> httpx.Response:
        return httpx.Response(
            429,
            json={
                "error": {
                    "code": "quota-exhausted",
                    "message": "daily LLM budget exhausted for tenant",
                    "retryable": False,
                    "details": {
                        "tenantId": body.get("tenant_id"),
                        "spendCents": 8100,
                        "capCents": 8000,
                    },
                }
            },
        )

    @staticmethod
    def server_error(request: httpx.Request, body: dict[str, Any]) -> httpx.Response:
        return httpx.Response(
            503,
            json={
                "error": {
                    "code": "dependency-unavailable",
                    "message": "brain generation failed at the governed gateway",
                    "retryable": True,
                }
            },
        )

    @staticmethod
    def gateway_timeout(request: httpx.Request, body: dict[str, Any]) -> httpx.Response:
        return httpx.Response(
            504,
            json={
                "error": {
                    "code": "dependency-unavailable",
                    "message": "brain generation timed out",
                    "retryable": True,
                }
            },
        )

    @staticmethod
    def malformed_json(request: httpx.Request, body: dict[str, Any]) -> httpx.Response:
        return httpx.Response(
            200, content=b'{"schema_version": "aivo.brain-generate.v1", "text": "partial'
        )

    @staticmethod
    def partial_stream(request: httpx.Request, body: dict[str, Any]) -> httpx.Response:
        raise httpx.RemoteProtocolError(
            "peer closed connection without sending complete message body"
        )

    @staticmethod
    def socket_timeout(request: httpx.Request, body: dict[str, Any]) -> httpx.Response:
        raise httpx.ReadTimeout("timed out")

    @staticmethod
    def unreachable(request: httpx.Request, body: dict[str, Any]) -> httpx.Response:
        raise httpx.ConnectError("connection refused")

    @staticmethod
    def contract_rejected(request: httpx.Request, body: dict[str, Any]) -> httpx.Response:
        return httpx.Response(
            422,
            json={
                "error": {
                    "code": "validation-failed",
                    "message": "unknown surface",
                    "retryable": False,
                }
            },
        )

    @staticmethod
    def bad_token(request: httpx.Request, body: dict[str, Any]) -> httpx.Response:
        return httpx.Response(401, json={"detail": "Invalid internal auth token"})

    @staticmethod
    def tenant_refused(request: httpx.Request, body: dict[str, Any]) -> httpx.Response:
        return httpx.Response(
            403,
            json={
                "error": {
                    "code": "tenant-scope-violation",
                    "message": "mismatch",
                    "retryable": False,
                }
            },
        )

    # ── transport wiring ───────────────────────────────────────────────
    def handler(self, request: httpx.Request) -> httpx.Response:
        raw = request.content or b""
        body = json.loads(raw) if raw else {}
        self.requests.append(
            {"url": str(request.url), "headers": dict(request.headers), "body": body}
        )
        return self.responder(request, body)

    def client_factory(self, timeout_seconds: float) -> httpx.AsyncClient:
        return httpx.AsyncClient(
            transport=httpx.MockTransport(self.handler), timeout=timeout_seconds
        )

    @property
    def last_body(self) -> dict[str, Any]:
        return self.requests[-1]["body"]

    @property
    def last_headers(self) -> dict[str, Any]:
        return self.requests[-1]["headers"]


def install_fake_ai_svc(monkeypatch) -> FakeAiSvc:
    """Wire a FakeAiSvc into the client seam + capture audits + configure env."""
    fake = FakeAiSvc()
    monkeypatch.setattr(ai_svc_client, "_make_client", fake.client_factory)
    monkeypatch.setenv("AI_SVC_URL", "http://ai-svc.test")
    monkeypatch.setenv("INTERNAL_AI_TOKEN", "test-internal-ai-token")
    monkeypatch.delenv("AIVO_AI_SVC_TIMEOUT_MS", raising=False)

    async def fake_audit(**kwargs):
        fake.audits.append(kwargs)

    monkeypatch.setattr(ai_svc_client, "emit_brain_audit", fake_audit)
    return fake
