"""Transactional outbox for brain-svc's state-changing adaptive events.

ADR 0011 Phase 8 (Python mirror of @aivo/db's adaptive-outbox contract):
producers INSERT into ``adaptive_event_outbox`` in the same transaction as
the state change; the drain loop delivers with the internal service
headers, inspects the response status, retries with exponential backoff,
and dead-letters poison rows. Nothing here is fire-and-forget: a delivery
failure is a persisted, observable row — never a swallowed exception.
"""

from __future__ import annotations

import asyncio
import logging
import os
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
from sqlalchemy import text
from sqlalchemy.orm import Session

logger = logging.getLogger("brain-svc.outbox")

SERVICE_NAME = "brain-svc"
# Advisory lock key for the drain loop (stable, service-scoped).
_DRAIN_LOCK_KEY = 0x6272_6169_6E5F_6F62  # "brain_ob"


def _internal_service_token() -> str:
    return os.environ.get("INTERNAL_SERVICE_TOKEN") or (
        "" if os.environ.get("NODE_ENV") == "production" else "aivo-internal-dev-token"
    )


def enqueue_adaptive_event(
    db: Session,
    *,
    event_type: str,
    payload: dict[str, Any],
    audience: str,
    target_path: str,
    idempotency_key: str,
    tenant_id: str | None = None,
    learner_id: str | None = None,
    aggregate_type: str | None = None,
    aggregate_id: str | None = None,
    correlation_id: str | None = None,
    causation_id: str | None = None,
) -> bool:
    """Insert an outbox row (idempotent). Call inside the caller's tx."""
    result = db.execute(
        text(
            """
            INSERT INTO adaptive_event_outbox (
                tenant_id, learner_id, event_type, aggregate_type,
                aggregate_id, payload, source_service, audience, target_path,
                correlation_id, causation_id, idempotency_key
            ) VALUES (
                :tenant_id, :learner_id, :event_type, :aggregate_type,
                :aggregate_id, CAST(:payload AS jsonb), :source_service,
                :audience, :target_path, :correlation_id, :causation_id,
                :idempotency_key
            )
            ON CONFLICT (idempotency_key) DO NOTHING
            RETURNING id
            """
        ),
        {
            "tenant_id": tenant_id,
            "learner_id": learner_id,
            "event_type": event_type,
            "aggregate_type": aggregate_type,
            "aggregate_id": aggregate_id,
            "payload": __import__("json").dumps(payload),
            "source_service": SERVICE_NAME,
            "audience": audience,
            "target_path": target_path,
            "correlation_id": correlation_id,
            "causation_id": causation_id,
            "idempotency_key": idempotency_key,
        },
    )
    return result.first() is not None


_AUDIENCE_URLS = {
    "recommendation-svc": os.environ.get(
        "RECOMMENDATION_SVC_URL", "http://localhost:3066"
    ),
}

_RETRYABLE_STATUS = {429, 502, 503, 504}


async def _deliver_row(row: dict[str, Any]) -> tuple[bool, str | None, bool]:
    """Deliver one row. Returns (ok, error, retryable)."""
    base = _AUDIENCE_URLS.get(row["audience"])
    if not base or not row.get("target_path"):
        return False, f"unroutable_audience:{row['audience']}", False
    headers = {
        "content-type": "application/json",
        "x-service-token": _internal_service_token(),
        "x-internal-service": SERVICE_NAME,
        "x-aivo-audience": row["audience"],
        "x-idempotency-key": row["idempotency_key"],
    }
    if row.get("tenant_id"):
        headers["x-tenant-id"] = str(row["tenant_id"])
    if row.get("correlation_id"):
        headers["x-correlation-id"] = row["correlation_id"]
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(
                f"{base}{row['target_path']}", json=row["payload"], headers=headers
            )
        if resp.status_code >= 200 and resp.status_code < 300:
            return True, None, False
        return (
            False,
            f"http_{resp.status_code}: {resp.text[:300]}",
            resp.status_code in _RETRYABLE_STATUS,
        )
    except Exception as exc:  # network failure — retryable
        return False, str(exc), True


def drain_once_sync(db: Session, batch_size: int = 25) -> dict[str, int]:
    """Claim due rows FOR UPDATE SKIP LOCKED (call from an async wrapper)."""
    rows = db.execute(
        text(
            """
            SELECT id, tenant_id, learner_id, event_type, payload, audience,
                   target_path, correlation_id, causation_id, idempotency_key,
                   attempts, max_attempts
            FROM adaptive_event_outbox
            WHERE source_service = :svc
              AND status IN ('pending', 'failed')
              AND next_attempt_at <= NOW()
            ORDER BY next_attempt_at
            LIMIT :limit
            FOR UPDATE SKIP LOCKED
            """
        ),
        {"svc": SERVICE_NAME, "limit": batch_size},
    ).mappings().all()
    claimed = [dict(r) for r in rows]
    if claimed:
        db.execute(
            text(
                "UPDATE adaptive_event_outbox SET status = 'delivering' "
                "WHERE id = ANY(:ids)"
            ),
            {"ids": [r["id"] for r in claimed]},
        )
    db.commit()
    return {"claimed": len(claimed), "rows": claimed}  # type: ignore[dict-item]


async def drain_adaptive_outbox_once(session_factory, batch_size: int = 25) -> dict[str, int]:
    """One drain pass: claim, deliver, record outcomes."""
    stats = {"claimed": 0, "delivered": 0, "retried": 0, "dead_lettered": 0}
    db: Session = session_factory()
    try:
        result = drain_once_sync(db, batch_size)
        rows = result.pop("rows", [])  # type: ignore[assignment]
        stats["claimed"] = len(rows)
        for row in rows:
            ok, error, retryable = await _deliver_row(row)
            attempts = int(row["attempts"]) + 1
            if ok:
                stats["delivered"] += 1
                db.execute(
                    text(
                        "UPDATE adaptive_event_outbox SET status='delivered', "
                        "delivered_at=NOW(), attempts=:attempts, last_error=NULL "
                        "WHERE id=:id"
                    ),
                    {"id": row["id"], "attempts": attempts},
                )
            else:
                exhausted = (not retryable) or attempts >= int(row["max_attempts"])
                if exhausted:
                    stats["dead_lettered"] += 1
                    logger.warning(
                        "adaptive-outbox dead-letter id=%s type=%s error=%s",
                        row["id"],
                        row["event_type"],
                        error,
                    )
                else:
                    stats["retried"] += 1
                backoff = timedelta(seconds=30 * (2 ** min(attempts, 8)))
                db.execute(
                    text(
                        "UPDATE adaptive_event_outbox SET "
                        "status=:status, attempts=:attempts, last_error=:err, "
                        "next_attempt_at=:next WHERE id=:id"
                    ),
                    {
                        "id": row["id"],
                        "status": "dead_letter" if exhausted else "failed",
                        "attempts": attempts,
                        "err": (error or "")[:2000],
                        "next": datetime.now(UTC).replace(tzinfo=None) + backoff,
                    },
                )
            db.commit()
    finally:
        db.close()
    return stats


async def run_outbox_drain_loop(session_factory, interval_seconds: int = 60) -> None:
    """Fleet-safe drain loop: pg advisory lock elects one drainer at a time."""
    while True:
        try:
            db: Session = session_factory()
            try:
                acquired = db.execute(
                    text("SELECT pg_try_advisory_lock(:key)"), {"key": _DRAIN_LOCK_KEY}
                ).scalar()
                if acquired:
                    try:
                        stats = await drain_adaptive_outbox_once(session_factory)
                        if stats["claimed"]:
                            logger.info("adaptive-outbox drain: %s", stats)
                    finally:
                        db.execute(
                            text("SELECT pg_advisory_unlock(:key)"),
                            {"key": _DRAIN_LOCK_KEY},
                        )
                        db.commit()
            finally:
                db.close()
        except Exception:  # loop must survive transient DB outages
            logger.exception("adaptive-outbox drain pass failed")
        await asyncio.sleep(interval_seconds)
