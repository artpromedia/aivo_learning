"""
brain-svc audit client.

Emits audit events by POST-ing to audit-svc rather than writing to the
audit_events table directly. This keeps the hash-chain logic in a
single place (audit-svc owns the chain) and lets brain-svc be a pure
read-or-write business-logic service.

Failures must NEVER break the brain-clone / approval flow — they log
a warning and return. The HTTP request is best-effort and uses a tight
timeout so a degraded audit-svc cannot stall learner-facing endpoints.

Configuration:
- AUDIT_SVC_URL — base URL, defaults to http://localhost:3050.
- INTERNAL_SERVICE_TOKEN — required in production (passed in the
  X-Service-Token header so audit-svc accepts the call).
"""
from __future__ import annotations

import logging
import os
from functools import cache
from typing import Any

import httpx

from brain_svc.internal_secret import internal_sender_secret, is_deployed_environment

logger = logging.getLogger("brain-svc.audit")

_AUDIT_TIMEOUT_S = float(os.environ.get("AUDIT_TIMEOUT_S", "1.5"))



def _audit_base_url() -> str:
    return os.environ.get("AUDIT_SVC_URL", "http://localhost:3050").rstrip("/")


def _service_token() -> str:
    token = os.environ.get("INTERNAL_SERVICE_TOKEN", "")
    if token:
        return token
    # Production and staging never present the public dev token (X9).
    if is_deployed_environment():
        # Fail closed at call time rather than at module import time so the
        # rest of brain-svc can boot.
        return "\0PROD_TOKEN_NOT_CONFIGURED\0"
    return internal_sender_secret("INTERNAL_SERVICE_TOKEN")


@cache
def _get_client() -> httpx.AsyncClient:
    """Lazily created, process-wide client so we reuse connections across calls."""
    return httpx.AsyncClient(timeout=_AUDIT_TIMEOUT_S)


async def emit_brain_audit(
    *,
    event_type: str,
    tenant_id: str | None,
    learner_id: str | None,
    resource_id: str | None = None,
    actor_user_id: str | None = None,
    actor_role: str | None = None,
    details: dict[str, Any] | None = None,
) -> None:
    """Send one audit event to audit-svc. Never raises.

    ``learner_id`` is None for tenant/scope-level events (e.g. calendar
    publications) that have no single learner subject.
    """
    payload: dict[str, Any] = {
        "action": event_type,
        "resourceType": "brain",
        "resourceId": resource_id,
        "tenantId": tenant_id,
        "actorUserId": actor_user_id,
        "actorRole": actor_role or "service",
        "details": {
            "learnerId": learner_id,
            **(details or {}),
        },
    }
    return await _post_audit_event(payload, event_type, learner_id)


async def emit_child_profile_disclosure(
    *,
    tenant_id: str | None,
    learner_id: str,
    reader_user_id: str | None,
    reader_role: str | None,
    surface: str,
    data_class: str,
) -> None:
    """Record a FERPA cross-role read of a child's profile (ADR 0042 §5).

    Emits a ``CHILD_PROFILE_DISCLOSED`` event carrying the disclosure tuple
    ``(tenantId, learnerId, readerUserId, readerRole, surface, dataClass,
    timestamp)``. The audit-svc store stamps the timestamp + hash chain. Never
    raises — a degraded audit-svc must not break a scoped read.
    """
    payload: dict[str, Any] = {
        "action": "CHILD_PROFILE_DISCLOSED",
        "resourceType": "brain",
        "resourceId": learner_id,
        "tenantId": tenant_id,
        "actorUserId": reader_user_id,
        "actorRole": reader_role or "service",
        "details": {
            "learnerId": learner_id,
            "readerUserId": reader_user_id,
            "readerRole": reader_role,
            "surface": surface,
            "dataClass": data_class,
        },
    }
    return await _post_audit_event(payload, "CHILD_PROFILE_DISCLOSED", learner_id)


async def _post_audit_event(
    payload: dict[str, Any], event_type: str, learner_id: str | None
) -> None:
    """Best-effort POST of one event to audit-svc. Never raises."""
    try:
        client = _get_client()
        resp = await client.post(
            f"{_audit_base_url()}/api/audit-events",
            json=payload,
            headers={"X-Service-Token": _service_token()},
        )
        if resp.status_code >= 400:
            logger.warning(
                "brain-svc audit emit non-2xx",
                extra={
                    "event_type": event_type,
                    "learner_id": learner_id,
                    "status": resp.status_code,
                    "body": resp.text[:200],
                },
            )
    except Exception as err:
        logger.warning(
            "brain-svc audit emit failed",
            extra={
                "event_type": event_type,
                "learner_id": learner_id,
                "err": str(err),
            },
        )
