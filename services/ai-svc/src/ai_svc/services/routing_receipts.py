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

# ── EP-28 twin literals ──────────────────────────────────────────────
# Restated VERBATIM from the frozen contract source of truth:
# packages/aivo-intelligence-contracts/src/educore-production.ts
# (SERVING_ROUTE_KINDS / ROUTING_TASK_CLASSES) and src/vocabulary.ts
# (TUTOR_KEYS). Twin-literal pattern: restate, never invent; unknown
# values fail closed in `validate_model_route` below.

SERVING_ROUTE_KINDS = (
    "aivo_self_hosted",
    "hosted_fallback",
    "deterministic_fallback",
)

ROUTING_TASK_CLASSES = (
    "tutor_turn",
    "math_hard",
    "code_task",
    "quant_subtask",
    "iep_evidence_summary",
    "iep_recommendation_draft",
)

TUTOR_KEYS = (
    "nova",
    "sage",
    "spark",
    "chrono",
    "pixel",
    "echo",
    "harmony",
    "atlas",
    "cadence",
    "vigor",
    "lingua",
    "forge",
    "compass",
    "muse",
)

# Honest usage bases (EP-31): "reported" only when the serving plane's
# response actually carried token counts; "unreported" keeps the zeros
# honest. There is no third value — a number nobody reported is absent.
USAGE_BASES = ("reported", "unreported")

# Optional string fields of the model_route block (contract field names,
# camelCase exactly as in ModelRoutingReceipt). fallbackChain is the one
# required, list-valued member.
_MODEL_ROUTE_STRING_FIELDS = (
    "taskClass",
    "tutorKey",
    "familyMember",
    "aivoModelVersion",
    "baseModelRef",
    "artifactDigest",
    "deploymentId",
    "rolloutCohort",
    "fallbackReason",
    "policyVersion",
)


def validate_model_route(block: Any) -> list[str]:
    """Issue-list validation of an EP-28 model_route block: every problem is
    returned at once, and unknown vocabulary fails closed (an unknown field,
    route kind, task class or tutor key is an issue, never recorded as-is).
    An empty list is the only acceptable outcome."""
    if not isinstance(block, dict):
        return ["model_route:not-a-mapping"]
    issues: list[str] = []
    allowed = set(_MODEL_ROUTE_STRING_FIELDS) | {"fallbackChain"}
    for key in block:
        if key not in allowed:
            issues.append(f"model_route:unknown-field:{key}")
    chain = block.get("fallbackChain")
    if not isinstance(chain, list) or not chain:
        issues.append("model_route:fallbackChain:required-non-empty")
    else:
        for kind in chain:
            if kind not in SERVING_ROUTE_KINDS:
                issues.append(f"model_route:fallbackChain:unknown-kind:{kind}")
    for key in _MODEL_ROUTE_STRING_FIELDS:
        if key in block:
            value = block[key]
            if not isinstance(value, str) or not value.strip():
                issues.append(f"model_route:{key}:must-be-non-empty-string")
    task_class = block.get("taskClass")
    if isinstance(task_class, str) and task_class and task_class not in ROUTING_TASK_CLASSES:
        issues.append(f"model_route:taskClass:unknown:{task_class}")
    tutor_key = block.get("tutorKey")
    if isinstance(tutor_key, str) and tutor_key and tutor_key not in TUTOR_KEYS:
        issues.append(f"model_route:tutorKey:unknown:{tutor_key}")
    return issues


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
    model_route: dict[str, Any] | None = None,
    usage_basis: str | None = None,
) -> str:
    """Persist + log the receipt; returns the receipt id. Never raises.

    EP-28: `model_route` is the optional nested attribution block
    (fallbackChain + serving-plane identity fields, contract camelCase). It
    is validated fail-closed: any issue logs a rejection and OMITS the block
    rather than recording unknown vocabulary. EP-31: `usage_basis` is
    "reported" | "unreported" — set by the caller for self-hosted serving so
    zero token counts are never mistaken for measured zeros. Both ride the
    structured ``routing_receipt`` log line; the ``ai_routing_receipts``
    row schema (migration 0204) is unchanged, so the durable row carries
    the pre-EP-28 columns only — honest scope, not silent loss.
    """
    receipt_id = str(uuid.uuid4())

    if model_route is not None:
        route_issues = validate_model_route(model_route)
        if route_issues:
            logger.warning(
                json.dumps(
                    {
                        "event": "routing_receipt_model_route_rejected",
                        "receipt_id": receipt_id,
                        "issues": route_issues,
                    }
                )
            )
            model_route = None
    if usage_basis is not None and usage_basis not in USAGE_BASES:
        logger.warning(
            json.dumps(
                {
                    "event": "routing_receipt_usage_basis_rejected",
                    "receipt_id": receipt_id,
                    "value": str(usage_basis),
                }
            )
        )
        usage_basis = None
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

    line: dict[str, Any] = {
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
    # EP-28/EP-31: absent is absent — no key at all when there is nothing
    # honest to record.
    if usage_basis is not None:
        line["usageBasis"] = usage_basis
    if model_route is not None:
        line["model_route"] = model_route
    logger.info(json.dumps(line))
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
