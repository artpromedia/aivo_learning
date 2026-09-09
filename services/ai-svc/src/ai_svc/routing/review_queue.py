"""The human review queue high-impact tasks fail safely into (ADR 0024).

Backed by ``ai_routing_review_queue`` (migration 0264): tenant-scoped,
retention-bounded, the learner referenced by the opaque platform id only,
the request by hash, and the model's LAST structured candidate kept so a
reviewer can act on it. Without a database the enqueue is NOT durable and
says so — a high-impact task whose review could not be recorded is still
refused, never served.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from ..services.routing_receipts import _engine
from .taxonomy import HIGH_IMPACT_TASKS

logger = logging.getLogger("ai-svc.routing.review_queue")

RETENTION_DAYS_ENV = "AIVO_DUAL_MODEL_REVIEW_RETENTION_DAYS"
RETENTION_DAYS_DEFAULT = 30
STATUSES: tuple[str, ...] = ("pending", "claimed", "approved", "rejected", "expired")


def retention_days() -> int:
    raw = os.environ.get(RETENTION_DAYS_ENV, "").strip()
    try:
        return max(1, min(365, int(raw))) if raw else RETENTION_DAYS_DEFAULT
    except ValueError:
        return RETENTION_DAYS_DEFAULT


def request_digest(material: str) -> str:
    return hashlib.sha256(material.encode("utf-8")).hexdigest()


def enqueue_review(
    *,
    tenant_id: str,
    learner_ref: str | None,
    task_type: str,
    reason_codes: list[str],
    request_material: str,
    candidate_output: dict[str, Any] | None,
    validation: dict[str, Any] | None,
    receipt_id: str | None,
) -> tuple[str, bool]:
    """``(review_id, durable)``. Never raises; a non-durable enqueue is an
    honest ``False`` the caller must treat as "not served"."""
    if task_type not in HIGH_IMPACT_TASKS:
        raise ValueError(f"not a high-impact task: {task_type}")
    review_id = str(uuid.uuid4())
    now = datetime.now(UTC)
    durable = False
    engine = _engine()
    if engine is not None and tenant_id.strip():
        try:
            from sqlalchemy import text as sql_text

            with engine.begin() as conn:
                conn.execute(
                    sql_text(
                        "INSERT INTO ai_routing_review_queue "
                        "(review_id, created_at, tenant_id, learner_ref, task_type, impact, "
                        " receipt_id, reason_codes, request_sha256, candidate_output, validation, "
                        " status, expires_at) "
                        "VALUES (:rid, :now, :tenant, :learner, :task, 'high', :receipt, "
                        " CAST(:reasons AS jsonb), :digest, CAST(:candidate AS jsonb), "
                        " CAST(:validation AS jsonb), 'pending', :expires)"
                    ),
                    {
                        "rid": review_id,
                        "now": now.replace(tzinfo=None),
                        "tenant": tenant_id,
                        "learner": learner_ref,
                        "task": task_type,
                        "receipt": receipt_id,
                        "reasons": json.dumps(reason_codes or ["validation_failed"]),
                        "digest": request_digest(request_material),
                        "candidate": json.dumps(candidate_output)
                        if candidate_output is not None
                        else None,
                        "validation": json.dumps(validation) if validation is not None else None,
                        "expires": (now + timedelta(days=retention_days())).replace(tzinfo=None),
                    },
                )
            durable = True
        except Exception as exc:  # the queue must never take serving down
            logger.error(
                json.dumps({"event": "review_queue_persist_failed", "error": type(exc).__name__})
            )
    logger.warning(
        json.dumps(
            {
                "event": "dual_model_review_queued",
                "review_id": review_id,
                "durable": durable,
                "task_type": task_type,
                "reason_codes": reason_codes,
                "receipt_id": receipt_id,
            }
        )
    )
    return review_id, durable


def list_reviews(
    tenant_id: str, *, status: str = "pending", limit: int = 50
) -> list[dict[str, Any]]:
    """Tenant-scoped listing (never cross-tenant)."""
    if status not in STATUSES:
        raise ValueError(f"unknown status: {status}")
    engine = _engine()
    if engine is None:
        return []
    from sqlalchemy import text as sql_text

    with engine.begin() as conn:
        rows = conn.execute(
            sql_text(
                "SELECT review_id, created_at, learner_ref, task_type, receipt_id, reason_codes, "
                "request_sha256, candidate_output, validation, status, claimed_by, resolved_by, "
                "resolved_at, resolution, expires_at FROM ai_routing_review_queue "
                "WHERE tenant_id = :tenant AND status = :status "
                "ORDER BY created_at ASC LIMIT :limit"
            ),
            {"tenant": tenant_id, "status": status, "limit": max(1, min(200, limit))},
        ).mappings()
        out: list[dict[str, Any]] = []
        for row in rows:
            item = dict(row)
            for key in ("created_at", "resolved_at", "expires_at"):
                value = item.get(key)
                if isinstance(value, datetime):
                    item[key] = value.isoformat()
            item["review_id"] = str(item["review_id"])
            if item.get("receipt_id") is not None:
                item["receipt_id"] = str(item["receipt_id"])
            out.append(item)
        return out


def resolve_review(
    *,
    tenant_id: str,
    review_id: str,
    decision: str,
    resolved_by: str,
    resolution: str | None = None,
) -> bool:
    """Approve or reject one pending/claimed review of THIS tenant."""
    if decision not in ("approved", "rejected"):
        raise ValueError("decision must be approved or rejected")
    if not resolved_by.strip():
        raise ValueError("resolved_by is required")
    engine = _engine()
    if engine is None:
        return False
    from sqlalchemy import text as sql_text

    with engine.begin() as conn:
        result = conn.execute(
            sql_text(
                "UPDATE ai_routing_review_queue SET status = :decision, resolved_by = :by, "
                "resolved_at = :now, resolution = :resolution "
                "WHERE review_id = :rid AND tenant_id = :tenant AND status IN ('pending', 'claimed') "
                "RETURNING 1"
            ),
            {
                "decision": decision,
                "by": resolved_by,
                "now": datetime.now(UTC).replace(tzinfo=None),
                "resolution": (resolution or "")[:2000] or None,
                "rid": review_id,
                "tenant": tenant_id,
            },
        )
        return result.first() is not None


def expire_reviews() -> int:
    """Retention: pending items past ``expires_at`` become ``expired`` and
    lose their candidate output. Returns the number of rows expired."""
    engine = _engine()
    if engine is None:
        return 0
    from sqlalchemy import text as sql_text

    with engine.begin() as conn:
        result = conn.execute(
            sql_text(
                "UPDATE ai_routing_review_queue SET status = 'expired', candidate_output = NULL "
                "WHERE status IN ('pending', 'claimed') AND expires_at < :now RETURNING 1"
            ),
            {"now": datetime.now(UTC).replace(tzinfo=None)},
        )
        return len(result.fetchall())
