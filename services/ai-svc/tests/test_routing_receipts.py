"""Provider/routing decision receipts (GL-A9-1).

Every served completion emits a receipt binding the output to the routing
decision: attempted chain with per-model outcomes, system-prompt hash,
output hash, prompt version, deployment id. Durable row when DATABASE_URL
is configured; honest ``durable: false`` log line otherwise. The route
layer appends the quality-gate verdict.
"""
import asyncio
import json
import logging
import os
import uuid
from types import SimpleNamespace

import pytest

from ai_svc.services import llm_gateway, routing_receipts
from ai_svc.services.routing_receipts import (
    attach_gate_outcome,
    emit_routing_receipt,
    sha256_hex,
)

DB_URL = os.environ.get("DATABASE_URL", "")
needs_db = pytest.mark.skipif(not DB_URL, reason="DATABASE_URL not set (CI: DB-backed job)")


def _run(coro):
    return asyncio.new_event_loop().run_until_complete(coro)


@pytest.fixture(autouse=True)
def _fresh_engine():
    routing_receipts._reset_engine_for_tests()
    yield
    routing_receipts._reset_engine_for_tests()


def _emit(**over):
    args = {
        "tenant_id": "tenant-r",
        "requested_model": None,
        "served_model": "m-served",
        "route": [{"model": "m-served", "outcome": "served"}],
        "system_prompt": "SYSTEM TEMPLATE v1",
        "response_content": "generated output",
        "prompt_tokens": 10,
        "completion_tokens": 20,
        "cost_cents": 3,
        "cache_hit": False,
    }
    args.update(over)
    return emit_routing_receipt(**args)


def test_receipt_logs_hashes_never_content(monkeypatch, caplog):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    with caplog.at_level(logging.INFO, logger="ai-svc.routing_receipts"):
        receipt_id = _emit()
    uuid.UUID(receipt_id)  # well-formed id
    line = next(
        json.loads(r.message)
        for r in caplog.records
        if r.message.startswith("{") and json.loads(r.message).get("event") == "routing_receipt"
    )
    assert line["durable"] is False
    assert line["prompt_sha256"] == sha256_hex("SYSTEM TEMPLATE v1")
    assert line["response_sha256"] == sha256_hex("generated output")
    # Content never appears — hashes only.
    assert "SYSTEM TEMPLATE v1" not in caplog.text
    assert "generated output" not in caplog.text


def test_attach_without_db_reports_not_persisted(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert attach_gate_outcome("some-id", {"passed": True, "gates": []}) is False
    assert attach_gate_outcome(None, {"passed": True}) is False


@needs_db
def test_receipt_row_binds_output_to_routing_decision():
    receipt_id = _emit(
        route=[
            {"model": "m-a", "outcome": "skipped_breaker"},
            {"model": "m-b", "outcome": "error", "error": "TimeoutError"},
            {"model": "m-served", "outcome": "served"},
        ],
        prompt_version="content-generation/2026-07-04.1",
    )
    from sqlalchemy import create_engine, text

    # Accept the legacy postgres:// scheme too (the CI job exports it);
    # SQLAlchemy 2.x only loads the postgresql dialect names.
    sa_url = DB_URL.replace("postgresql://", "postgresql+psycopg2://", 1)
    if sa_url.startswith("postgres://"):
        sa_url = sa_url.replace("postgres://", "postgresql+psycopg2://", 1)
    engine = create_engine(sa_url)
    with engine.begin() as conn:
        row = conn.execute(
            text(
                "SELECT served_model, route, prompt_sha256, response_sha256, "
                "prompt_version, gates FROM ai_routing_receipts WHERE receipt_id = :rid"
            ),
            {"rid": receipt_id},
        ).fetchone()
    assert row is not None
    assert row[0] == "m-served"
    assert [r["outcome"] for r in row[1]] == ["skipped_breaker", "error", "served"]
    assert row[2] == sha256_hex("SYSTEM TEMPLATE v1")
    assert row[3] == sha256_hex("generated output")
    assert row[4] == "content-generation/2026-07-04.1"
    assert row[5] is None  # gates not yet attached

    # The route layer completes the receipt with the gate verdict.
    assert attach_gate_outcome(
        receipt_id,
        {"passed": False, "gates": [{"gate": "readability", "passed": False, "details": {"x": 1}}]},
    )
    with engine.begin() as conn:
        gates = conn.execute(
            text("SELECT gates FROM ai_routing_receipts WHERE receipt_id = :rid"),
            {"rid": receipt_id},
        ).scalar()
    assert gates == {"passed": False, "gates": [{"gate": "readability", "passed": False}]}
    with engine.begin() as conn:
        conn.execute(
            text("DELETE FROM ai_routing_receipts WHERE receipt_id = :rid"),
            {"rid": receipt_id},
        )


def test_gateway_emits_receipt_with_full_route(monkeypatch, caplog):
    monkeypatch.delenv("DATABASE_URL", raising=False)

    from ai_svc.services import moderation_client

    calls = {"n": 0}

    async def fake_acompletion(**kwargs):
        calls["n"] += 1
        if calls["n"] == 1:
            raise TimeoutError("provider hung")
        return SimpleNamespace(
            choices=[SimpleNamespace(message=SimpleNamespace(content="chat reply"))],
            usage=SimpleNamespace(prompt_tokens=5, completion_tokens=7),
        )

    first, second, third = llm_gateway.MODEL_PRIORITY[0], llm_gateway.MODEL_PRIORITY[1], llm_gateway.MODEL_PRIORITY[2]
    monkeypatch.setattr(llm_gateway.litellm, "acompletion", fake_acompletion)
    monkeypatch.setattr(moderation_client, "is_model_disabled", lambda m: m == first)

    with caplog.at_level(logging.INFO, logger="ai-svc.routing_receipts"):
        result = _run(
            llm_gateway.generate_completion(
                system_prompt="SYS",
                user_prompt="hello",
                prompt_version="content-generation/2026-07-04.1",
            )
        )

    assert result["model"] == third
    assert result["receipt_id"]
    line = next(
        json.loads(r.message)
        for r in caplog.records
        if r.message.startswith("{") and json.loads(r.message).get("event") == "routing_receipt"
    )
    assert line["receipt_id"] == result["receipt_id"]
    assert line["route"] == [
        {"model": first, "outcome": "skipped_breaker"},
        {"model": second, "outcome": "error", "error": "TimeoutError"},
        {"model": third, "outcome": "served"},
    ]
    assert line["prompt_version"] == "content-generation/2026-07-04.1"
    assert line["response_sha256"] == sha256_hex("chat reply")


# ── EP-28 model_route block + EP-31 self-hosted usage metering ───────

from ai_svc.services import self_hosted_route  # noqa: E402

DIGEST = "sha256:" + "b" * 64


def _receipt_line(caplog):
    return next(
        json.loads(r.message)
        for r in caplog.records
        if r.message.startswith("{") and json.loads(r.message).get("event") == "routing_receipt"
    )


@pytest.fixture
def _self_hosted_env(monkeypatch):
    """AIVO-engine-first configuration with clean per-model routing state."""
    self_hosted_route._reset_counters_for_tests()
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    monkeypatch.setenv("AIVO_SELF_HOSTED_DEFAULT_MODEL", "aivo-educore")
    yield
    self_hosted_route._reset_counters_for_tests()


def _stub_plane_http(monkeypatch, status_code, payload):
    """Stand in for the serving plane at the HTTP boundary, so the real
    try_self_hosted records real reasons and counters."""

    class _Resp:
        def __init__(self):
            self.status_code = status_code

        def json(self):
            return payload

    class _Client:
        def __init__(self, *a, **k):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return False

        async def post(self, *a, **k):
            return _Resp()

    monkeypatch.setattr(self_hosted_route.httpx, "AsyncClient", _Client)


class _FakeLedger:
    def __init__(self):
        self.recorded = []

    async def check(self, tenant_id):
        return None

    async def record(self, tenant_id, cost_cents):
        self.recorded.append((tenant_id, cost_cents))


def _served_hosted(monkeypatch):
    async def fake_acompletion(**kwargs):
        return SimpleNamespace(
            choices=[SimpleNamespace(message=SimpleNamespace(content="hosted reply"))],
            usage=SimpleNamespace(prompt_tokens=5, completion_tokens=7),
        )

    monkeypatch.setattr(llm_gateway.litellm, "acompletion", fake_acompletion)


def _no_vendor_egress(monkeypatch):
    async def fail_acompletion(**kwargs):  # pragma: no cover — must not be hit
        raise AssertionError("no vendor egress expected on a self-hosted serve")

    monkeypatch.setattr(llm_gateway.litellm, "acompletion", fail_acompletion)


def test_model_route_present_and_honest_on_hosted_fallback(
    monkeypatch, caplog, _self_hosted_env
):
    # The plane answers its honest unavailable envelope; the hosted cascade
    # serves. The receipt must show the self-hosted attempt, its reason, and
    # nothing it cannot prove.
    _served_hosted(monkeypatch)
    _stub_plane_http(
        monkeypatch, 503, {"unavailable": {"reasonCodes": ["no-active-traffic-deployment"]}}
    )

    with caplog.at_level(logging.INFO, logger="ai-svc.routing_receipts"):
        result = _run(
            llm_gateway.generate_completion(
                system_prompt="SYS", user_prompt="u", tenant_id="tenant-mr1"
            )
        )

    assert result["model"] == llm_gateway.MODEL_PRIORITY[0]
    line = _receipt_line(caplog)
    model_route = line["model_route"]
    # SERVING_ROUTE_KINDS naming, modes actually attempted, in order.
    assert model_route["fallbackChain"] == ["aivo_self_hosted", "hosted_fallback"]
    assert "no-active-traffic-deployment" in model_route["fallbackReason"]
    assert model_route["rolloutCohort"] == self_hosted_route.rollout_cohort_key(
        "aivo-educore", "tenant-mr1"
    )
    # Not derivable on a hosted fallback => omitted, never fabricated.
    for absent in (
        "familyMember",
        "aivoModelVersion",
        "baseModelRef",
        "artifactDigest",
        "deploymentId",
        "taskClass",
        "tutorKey",
        "policyVersion",
    ):
        assert absent not in model_route
    # Hosted usage came from the provider's own usage object — the
    # self-hosted usage basis does not apply here.
    assert "usageBasis" not in line


def test_model_route_on_pure_hosted_chain(monkeypatch, caplog):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    for var in ("AIVO_MODEL_GATEWAY_URL", "AIVO_SELF_HOSTED_DEFAULT_MODEL", "AIVO_SELF_HOSTED_MODELS"):
        monkeypatch.delenv(var, raising=False)
    _served_hosted(monkeypatch)

    with caplog.at_level(logging.INFO, logger="ai-svc.routing_receipts"):
        _run(llm_gateway.generate_completion(system_prompt="SYS", user_prompt="u"))

    line = _receipt_line(caplog)
    # No self-hosted attempt, no tenant: the block is exactly the chain.
    assert line["model_route"] == {"fallbackChain": ["hosted_fallback"]}


def test_self_hosted_usage_recorded_when_reported(monkeypatch, caplog, _self_hosted_env):
    ledger = _FakeLedger()
    monkeypatch.setattr(llm_gateway, "get_ledger", lambda: ledger)
    _no_vendor_egress(monkeypatch)
    _stub_plane_http(
        monkeypatch,
        200,
        {
            "output": "aivo answer",
            "deploymentId": "dep_7",
            "modelVersion": "0.3.0",
            "artifactDigest": DIGEST,
            "stage": "production",
            "usage": {"promptTokens": 200_000, "completionTokens": 100_000},
        },
    )

    with caplog.at_level(logging.INFO, logger="ai-svc.routing_receipts"):
        result = _run(
            llm_gateway.generate_completion(
                system_prompt="SYS", user_prompt="u", tenant_id="tenant-mr2"
            )
        )

    assert result["self_hosted"] is True
    assert result["prompt_tokens"] == 200_000
    assert result["completion_tokens"] == 100_000
    assert result["total_tokens"] == 300_000
    assert result["usage_basis"] == "reported"
    assert result["cost_cents"] > 0
    # The cost ledger path is engaged with the metered figure — not zeros.
    assert ledger.recorded == [("tenant-mr2", result["cost_cents"])]

    line = _receipt_line(caplog)
    assert line["prompt_tokens"] == 200_000
    assert line["completion_tokens"] == 100_000
    assert line["cost_cents"] == result["cost_cents"]
    assert line["usageBasis"] == "reported"
    model_route = line["model_route"]
    assert model_route["fallbackChain"] == ["aivo_self_hosted"]
    # Attribution comes from the plane's own response, field by field.
    assert model_route["familyMember"] == "aivo-educore"
    assert model_route["aivoModelVersion"] == "0.3.0"
    assert model_route["artifactDigest"] == DIGEST
    assert model_route["deploymentId"] == "dep_7"
    assert model_route["rolloutCohort"] == self_hosted_route.rollout_cohort_key(
        "aivo-educore", "tenant-mr2"
    )
    assert "fallbackReason" not in model_route
    # The plane never returned a baseModelRef, so the receipt has none.
    assert "baseModelRef" not in model_route


def test_self_hosted_usage_absent_stays_zero_with_unreported_basis(
    monkeypatch, caplog, _self_hosted_env
):
    ledger = _FakeLedger()
    monkeypatch.setattr(llm_gateway, "get_ledger", lambda: ledger)
    _no_vendor_egress(monkeypatch)
    _stub_plane_http(
        monkeypatch,
        200,
        {"output": "aivo answer", "deploymentId": "dep_8", "stage": "canary"},
    )

    with caplog.at_level(logging.INFO, logger="ai-svc.routing_receipts"):
        result = _run(
            llm_gateway.generate_completion(
                system_prompt="SYS", user_prompt="u", tenant_id="tenant-mr3"
            )
        )

    # Zeros are kept, but flagged for what they are: unreported, not measured.
    assert result["prompt_tokens"] == 0
    assert result["completion_tokens"] == 0
    assert result["cost_cents"] == 0
    assert result["usage_basis"] == "unreported"
    assert ledger.recorded == []  # nothing metered, nothing billed
    line = _receipt_line(caplog)
    assert line["usageBasis"] == "unreported"
    assert line["prompt_tokens"] == 0 and line["completion_tokens"] == 0


def test_partial_or_malformed_usage_fails_closed_to_unreported():
    # A missing half is never fabricated as zero-with-reported-basis.
    assert llm_gateway._self_hosted_usage({"usage": {"promptTokens": 10}}) == (
        0, 0, "unreported",
    )
    assert llm_gateway._self_hosted_usage(
        {"usage": {"promptTokens": 10, "completionTokens": "12"}}
    ) == (0, 0, "unreported")
    assert llm_gateway._self_hosted_usage({"usage": "lots"}) == (0, 0, "unreported")
    assert llm_gateway._self_hosted_usage({}) == (0, 0, "unreported")
    # Both snake_case and camelCase runtime reports are understood.
    assert llm_gateway._self_hosted_usage(
        {"usage": {"prompt_tokens": 10, "completion_tokens": 2}}
    ) == (10, 2, "reported")
    assert llm_gateway._self_hosted_usage(
        {"usage": {"promptTokens": 3, "completionTokens": 4}}
    ) == (3, 4, "reported")


def test_chat_path_records_self_hosted_usage_and_model_route(
    monkeypatch, caplog, _self_hosted_env
):
    ledger = _FakeLedger()
    monkeypatch.setattr(llm_gateway, "get_ledger", lambda: ledger)
    _no_vendor_egress(monkeypatch)
    _stub_plane_http(
        monkeypatch,
        200,
        {
            "output": "aivo chat answer",
            "deploymentId": "dep_9",
            "modelVersion": "0.3.1",
            "artifactDigest": DIGEST,
            "stage": "production",
            "usage": {"prompt_tokens": 50_000, "completion_tokens": 25_000},
        },
    )

    with caplog.at_level(logging.INFO, logger="ai-svc.routing_receipts"):
        result, served_model = _run(
            llm_gateway.generate_chat_completion(
                messages=[
                    {"role": "system", "content": "S"},
                    {"role": "user", "content": "u"},
                ],
                tenant_id="tenant-mr4",
            )
        )

    assert served_model == "aivo-educore"
    assert result["usage_basis"] == "reported"
    assert result["prompt_tokens"] == 50_000
    assert result["completion_tokens"] == 25_000
    assert ledger.recorded == [("tenant-mr4", result["cost_cents"])]
    line = _receipt_line(caplog)
    assert line["usageBasis"] == "reported"
    model_route = line["model_route"]
    assert model_route["fallbackChain"] == ["aivo_self_hosted"]
    assert model_route["deploymentId"] == "dep_9"
    assert model_route["aivoModelVersion"] == "0.3.1"


def test_model_route_validator_returns_every_problem_at_once():
    issues = routing_receipts.validate_model_route(
        {
            "fallbackChain": ["warp_drive"],
            "taskClass": "unknown_class",
            "smuggled": "x",
        }
    )
    assert sorted(issues) == sorted(
        [
            "model_route:unknown-field:smuggled",
            "model_route:fallbackChain:unknown-kind:warp_drive",
            "model_route:taskClass:unknown:unknown_class",
        ]
    )
    # The closed vocabularies accept only themselves.
    assert (
        routing_receipts.validate_model_route(
            {
                "fallbackChain": ["aivo_self_hosted", "hosted_fallback"],
                "taskClass": "tutor_turn",
                "tutorKey": "nova",
            }
        )
        == []
    )
    assert routing_receipts.validate_model_route("not-a-dict") == [
        "model_route:not-a-mapping"
    ]
    assert routing_receipts.validate_model_route({}) == [
        "model_route:fallbackChain:required-non-empty"
    ]


def test_invalid_model_route_and_usage_basis_are_rejected_not_recorded(
    monkeypatch, caplog
):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    with caplog.at_level(logging.INFO, logger="ai-svc.routing_receipts"):
        _emit(
            model_route={"fallbackChain": ["vendor_direct"]},
            usage_basis="guessed",
        )
    line = _receipt_line(caplog)
    # Fail closed: unknown vocabulary never enters the receipt.
    assert "model_route" not in line
    assert "usageBasis" not in line
    events = [
        json.loads(r.message).get("event")
        for r in caplog.records
        if r.message.startswith("{")
    ]
    assert "routing_receipt_model_route_rejected" in events
    assert "routing_receipt_usage_basis_rejected" in events
