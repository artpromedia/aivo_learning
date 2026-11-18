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

import pytest

from ai_svc import log_redaction
from ai_svc.services import llm_gateway, routing_receipts
from ai_svc.services.routing_receipts import (
    attach_gate_outcome,
    attach_grounding_status,
    emit_routing_receipt,
    sha256_hex,
)

DB_URL = os.environ.get("DATABASE_URL", "")
needs_db = pytest.mark.skipif(not DB_URL, reason="DATABASE_URL not set (CI: DB-backed job)")


@pytest.fixture(autouse=True)
def _receipt_as_emitted():
    """Read the receipt exactly as emitted, whatever ran before.

    Log redaction rewrites hash and id fields in a record in place
    (``hex:…`` / ``uuid:…``), so ``caplog`` then sees the rewritten record. It
    reaches these records two ways, and both depend on what ran earlier in the
    process:

    - the process-wide ``Logger.makeRecord`` hook, installed when
      ``ai_svc.main`` is imported;
    - the ``RedactingFilter`` on the ``ai-svc`` JSON handler, attached by the
      first request through the app's observability middleware. The receipt
      logger ``ai-svc.routing_receipts`` is its child, so that handler runs
      before the root handler ``caplog`` uses.

    These tests passed only while no earlier test file served a request after
    ``test_log_redaction.py`` uninstalled the hook; ``test_monitor_evaluate.py``
    now does. Both are switched off for each test here and restored after.
    """
    was_installed = log_redaction.is_installed()
    if was_installed:
        log_redaction.uninstall_log_redaction()
    detached: list[tuple[logging.Handler, logging.Filter]] = []
    node: logging.Logger | None = logging.getLogger("ai-svc.routing_receipts")
    while node is not None:
        for handler in node.handlers:
            for existing in list(handler.filters):
                if isinstance(existing, log_redaction.RedactingFilter):
                    handler.removeFilter(existing)
                    detached.append((handler, existing))
        node = node.parent
    yield
    for handler, existing in detached:
        handler.addFilter(existing)
    if was_installed:
        log_redaction.install_log_redaction()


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


def _grounding_log_lines(caplog):
    return [
        json.loads(r.message)
        for r in caplog.records
        if r.message.startswith("{")
        and json.loads(r.message).get("event") == "routing_receipt_grounding"
    ]


def test_attach_grounding_status_without_db_logs_honest_not_persisted(monkeypatch, caplog):
    """F12-4: the grounding status is a closed enum + content-free counts,
    logged with durable=false when no database is configured."""
    monkeypatch.delenv("DATABASE_URL", raising=False)
    with caplog.at_level(logging.INFO, logger="ai-svc.routing_receipts"):
        assert (
            attach_grounding_status("rid-1", "grounded", district_known=True, subject_count=3)
            is False
        )
        assert attach_grounding_status(None, "general") is False
    lines = _grounding_log_lines(caplog)
    assert lines[0]["durable"] is False
    assert lines[0]["curriculumGrounding"] == {
        "status": "grounded",
        "districtKnown": True,
        "subjectCount": 3,
    }
    assert lines[1]["receipt_id"] is None


def test_attach_grounding_status_clamps_unknown_labels_to_unavailable(monkeypatch, caplog):
    """An unknown label can never be persisted as certified provenance."""
    monkeypatch.delenv("DATABASE_URL", raising=False)
    with caplog.at_level(logging.INFO, logger="ai-svc.routing_receipts"):
        attach_grounding_status("rid-2", "certified-aligned", district_known=True, subject_count=9)
    (line,) = _grounding_log_lines(caplog)
    assert line["curriculumGrounding"]["status"] == "unavailable"


@needs_db
def test_grounding_status_merges_into_gates_without_clobbering():
    receipt_id = _emit()
    assert attach_gate_outcome(
        receipt_id, {"passed": True, "gates": [{"gate": "readability", "passed": True}]}
    )
    assert attach_grounding_status(receipt_id, "grounded", district_known=True, subject_count=2)
    from sqlalchemy import create_engine, text

    sa_url = DB_URL.replace("postgresql://", "postgresql+psycopg2://", 1)
    if sa_url.startswith("postgres://"):
        sa_url = sa_url.replace("postgres://", "postgresql+psycopg2://", 1)
    engine = create_engine(sa_url)
    with engine.begin() as conn:
        gates = conn.execute(
            text("SELECT gates FROM ai_routing_receipts WHERE receipt_id = :rid"),
            {"rid": receipt_id},
        ).scalar()
    # Both the quality-gate verdict and the grounding provenance survive.
    assert gates["passed"] is True
    assert gates["gates"] == [{"gate": "readability", "passed": True}]
    assert gates["curriculumGrounding"] == {
        "status": "grounded",
        "districtKnown": True,
        "subjectCount": 2,
    }
    with engine.begin() as conn:
        conn.execute(
            text("DELETE FROM ai_routing_receipts WHERE receipt_id = :rid"),
            {"rid": receipt_id},
        )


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
    # The owned plane's ladder (there is no hosted cascade behind it): the
    # breaker-skipped head and the deployment that could not serve both stay
    # on the served receipt's route.
    monkeypatch.delenv("DATABASE_URL", raising=False)

    from ai_svc.services import moderation_client, self_hosted_route

    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", "aivo-educore,aivo-tutor,aivo-reasoner")
    first, second, third = self_hosted_route.lesson_generation_model_chain()[:3]

    async def fake_plane(model_id, payload, tenant_id=None):
        if model_id == second:
            return None  # this deployment could not serve
        return {"output": {"text": "chat reply"}, "deploymentId": "dep", "stage": "production"}

    monkeypatch.setattr(llm_gateway, "try_self_hosted", fake_plane)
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
        {"model": second, "outcome": "self_hosted_fell_back"},
        {"model": third, "outcome": "served_self_hosted"},
    ]
    assert line["prompt_version"] == "content-generation/2026-07-04.1"
    assert line["response_sha256"] == sha256_hex("chat reply")
