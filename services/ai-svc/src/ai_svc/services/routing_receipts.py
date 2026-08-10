"""Provider/routing decision receipts (Workstream A9, GL-A9-1).

Every served completion gets a receipt binding the generated output to the
routing decision that produced it: the attempted model chain with per-model
outcomes (safety-breaker skip, provider error, served), the system-prompt
template hash (the versioned artifact — user content is never stored, hashed
or otherwise), the output hash, token/cost figures, and the deployment
identifier. The route layer appends the quality-gate verdict afterwards via
`attach_gate_outcome`, completing the (model, prompt, gates, deployment)
binding the charter requires.

Durability is honest: with DATABASE_URL the receipt is a row in
``ai_routing_receipts`` (migration 0204); without it — or on any database
failure — the receipt still exists as the structured ``routing_receipt``
log line, flagged ``durable: false``. Serving never blocks on receipts.
"""
from __future__ import annotations

import hashlib
import json
import logging
import os
import uuid
from typing import Any

logger = logging.getLogger("ai-svc.routing_receipts")

_state: dict[str, Any] = {"engine": None, "engine_url": None}


def sha256_hex(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _engine():
    url = os.environ.get("DATABASE_URL", "")
    if not url:
        return None
    if _state["engine"] is not None and _state["engine_url"] == url:
        return _state["engine"]
    try:
        from sqlalchemy import create_engine
    except Exception:
        return None
    sa_url = url
    if sa_url.startswith("postgresql://"):
        sa_url = sa_url.replace("postgresql://", "postgresql+psycopg2://", 1)
    if sa_url.startswith("postgres://"):
        sa_url = sa_url.replace("postgres://", "postgresql+psycopg2://", 1)
    _state["engine"] = create_engine(sa_url, pool_pre_ping=True)
    _state["engine_url"] = url
    return _state["engine"]


def emit_routing_receipt(
    *,
    tenant_id: str | None,
    requested_model: str | None,
    served_model: str,
    route: list[dict[str, Any]],
    system_prompt: str,
    response_content: str,
    prompt_tokens: int,
    completion_tokens: int,
    cost_cents: int,
    cache_hit: bool,
    prompt_version: str | None = None,
) -> str:
    """Persist + log the receipt; returns the receipt id. Never raises."""
    receipt_id = str(uuid.uuid4())
    prompt_sha = sha256_hex(system_prompt)
    response_sha = sha256_hex(response_content or "")
    deployment = os.environ.get("AIVO_DEPLOYMENT_ID") or None

    durable = False
    engine = _engine()
    if engine is not None:
        try:
            from sqlalchemy import text as sql_text

            with engine.begin() as conn:
                conn.execute(
                    sql_text(
                        "INSERT INTO ai_routing_receipts "
                        "(receipt_id, tenant_id, requested_model, served_model, route, "
                        " prompt_sha256, prompt_version, response_sha256, prompt_tokens, "
                        " completion_tokens, cost_cents, cache_hit, deployment) "
                        "VALUES (:rid, :tenant, :req, :served, CAST(:route AS jsonb), "
                        " :psha, :pver, :rsha, :pt, :ct, :cost, :cache, :dep)"
                    ),
                    {
                        "rid": receipt_id,
                        "tenant": tenant_id,
                        "req": requested_model,
                        "served": served_model,
                        "route": json.dumps(route),
                        "psha": prompt_sha,
                        "pver": prompt_version,
                        "rsha": response_sha,
                        "pt": prompt_tokens,
                        "ct": completion_tokens,
                        "cost": cost_cents,
                        "cache": cache_hit,
                        "dep": deployment,
                    },
                )
            durable = True
        except Exception as exc:  # receipts must never take serving down
            logger.error(
                json.dumps({"event": "routing_receipt_persist_failed", "error": str(exc)})
            )

    logger.info(
        json.dumps(
            {
                "event": "routing_receipt",
                "receipt_id": receipt_id,
                "durable": durable,
                "tenant_id": tenant_id,
                "requested_model": requested_model,
                "served_model": served_model,
                "route": route,
                "prompt_sha256": prompt_sha,
                "prompt_version": prompt_version,
                "response_sha256": response_sha,
                "prompt_tokens": prompt_tokens,
                "completion_tokens": completion_tokens,
                "cost_cents": cost_cents,
                "cache_hit": cache_hit,
                "deployment": deployment,
            }
        )
    )
    return receipt_id


def attach_gate_outcome(receipt_id: str | None, quality: dict[str, Any]) -> bool:
    """Append the quality-gate verdict to a receipt (gate names + verdicts
    only — never content). Returns True when the row was updated."""
    if not receipt_id:
        return False
    gates = {
        "passed": bool(quality.get("passed")),
        "gates": [
            {"gate": g.get("gate"), "passed": bool(g.get("passed"))}
            for g in quality.get("gates", [])
        ],
    }
    engine = _engine()
    if engine is None:
        logger.info(
            json.dumps(
                {"event": "routing_receipt_gates", "receipt_id": receipt_id, **gates}
            )
        )
        return False
    try:
        from sqlalchemy import text as sql_text

        with engine.begin() as conn:
            updated = conn.execute(
                sql_text(
                    "UPDATE ai_routing_receipts SET gates = CAST(:gates AS jsonb) "
                    "WHERE receipt_id = :rid RETURNING 1"
                ),
                {"gates": json.dumps(gates), "rid": receipt_id},
            ).fetchone()
        return updated is not None
    except Exception as exc:
        logger.error(
            json.dumps(
                {
                    "event": "routing_receipt_gates_persist_failed",
                    "receipt_id": receipt_id,
                    "error": str(exc),
                }
            )
        )
        logger.info(
            json.dumps(
                {"event": "routing_receipt_gates", "receipt_id": receipt_id, **gates}
            )
        )
        return False


def _reset_engine_for_tests() -> None:
    _state["engine"] = None
    _state["engine_url"] = None
