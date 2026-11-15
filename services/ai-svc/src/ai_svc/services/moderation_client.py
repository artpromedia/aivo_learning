"""HTTP client + circuit breaker for posting flagged content to admin-svc.

Falls back to local JSONL log if admin-svc is unreachable so safety incidents
are never lost.
"""
from __future__ import annotations

import json
import logging
import os
import re
import tempfile
import threading
import time
from collections import deque
from collections.abc import Mapping
from datetime import datetime
from pathlib import Path
from typing import Any

import httpx

from ..internal_secret import internal_sender_secret

logger = logging.getLogger("ai-svc.moderation_client")

ADMIN_SVC_URL = os.environ.get("ADMIN_SVC_URL", "http://localhost:3013")
# The public dev key in local development only, never production or staging (X9).
INTERNAL_KEY = internal_sender_secret("INTERNAL_SERVICE_KEY")
COMMS_SVC_URL = os.environ.get("COMMS_SVC_URL", "http://localhost:3010")
# Local-only default; ``localhost`` can never be a deliverable address.
LOCAL_ADMIN_ALERT_EMAIL = "safety@localhost"


def resolve_admin_alert_email(env: Mapping[str, str] | None = None) -> str | None:
    """The recipient of high-severity moderation alerts, or ``None``.

    There is no made-up fallback (red team 2026-11-04). The old default,
    ``safety@aivo.local``, cannot receive mail, so a pod without
    ``ADMIN_ALERT_EMAIL`` "sent" every alert to nobody. Resolution order:

    * ``ADMIN_ALERT_EMAIL`` — the service-specific override;
    * ``SAFETY_MODERATOR_EMAIL`` — the on-call moderator inbox helm delivers
      to every service (the address comms-svc pages for hard flags);
    * ``NODE_ENV`` exactly ``development`` or ``test`` — a clearly local default;
    * otherwise ``None``: the alert is logged as undelivered, never sent to an
      invented address.
    """
    source = os.environ if env is None else env
    for name in ("ADMIN_ALERT_EMAIL", "SAFETY_MODERATOR_EMAIL"):
        value = (source.get(name) or "").strip()
        if value:
            return value
    if source.get("NODE_ENV") in ("development", "test"):
        return LOCAL_ADMIN_ALERT_EMAIL
    return None


ADMIN_ALERT_EMAIL = resolve_admin_alert_email()
LOCAL_LOG_PATH = Path(
    os.environ.get("CONTENT_MODERATION_LOG")
    or str(Path(tempfile.gettempdir()) / "aivo_content_moderation.log")
)

# --- circuit breaker state -------------------------------------------------
_BREAKER_LOCK = threading.Lock()
_RECENT_FLAGS: dict[str, deque[float]] = {}
_DISABLED_MODELS: dict[str, float] = {}
HIGH_SEVERITY_WINDOW_S = 600  # 10 minutes
HIGH_SEVERITY_THRESHOLD = 5
DISABLE_DURATION_S = 1800  # 30 minutes

CIRCUIT_LOG_PATH = Path(
    os.environ.get("CIRCUIT_BREAKER_LOG")
    or str(Path(tempfile.gettempdir()) / "aivo_circuit_breaker.log")
)


def _append_local(payload: dict[str, Any]) -> None:
    try:
        LOCAL_LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
        with LOCAL_LOG_PATH.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps({**payload, "logged_at": datetime.utcnow().isoformat() + "Z"}) + "\n")
    except Exception as exc:
        logger.warning("Failed to write local moderation log: %s", exc)


_PII_MASKS = [
    (re.compile(r"\b\d{3}-\d{2}-\d{4}\b"), "[SSN]"),
    (re.compile(r"\b(?:\+?1[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]?\d{3}[-.\s]?\d{4}\b"), "[PHONE]"),
    (re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"), "[EMAIL]"),
    (re.compile(r"\b(?:\d[ -]*?){13,16}\b"), "[CARD]"),
]


def _mask_pii(text: str) -> str:
    out = text
    for pat, repl in _PII_MASKS:
        out = pat.sub(repl, out)
    return out


def log_moderation_event(
    *,
    content: str,
    flag_reason: str,
    content_type: str = "ai_response",
    flag_confidence: float | None = None,
    gate_results: dict | None = None,
    tutor_sku: str | None = None,
    model_used: str | None = None,
    learner_id: str | None = None,
    tenant_id: str | None = None,
    session_id: str | None = None,
    status: str = "PENDING",
) -> None:
    """Persist a moderation event. Best-effort: never raises."""
    # PII flag reason -> mask before storing so we don't persist live PII.
    safe_content = _mask_pii(content) if flag_reason == "pii_leak" else content
    payload = {
        "content": safe_content[:4000],
        "flagReason": flag_reason,
        "contentType": content_type,
        "flagConfidence": flag_confidence,
        "gateResults": gate_results,
        "tutorSku": tutor_sku,
        "modelUsed": model_used,
        "learnerId": learner_id,
        "tenantId": tenant_id,
        "sessionId": session_id,
        "status": status,
    }
    try:
        with httpx.Client(timeout=2.5) as client:
            client.post(
                f"{ADMIN_SVC_URL}/api/admin-svc/internal/moderation",
                json=payload,
                headers={"x-internal-key": INTERNAL_KEY},
            )
    except Exception as exc:
        logger.warning("admin-svc moderation log unreachable, falling back to file: %s", exc)
        _append_local(payload)

    # High-severity branch: tripwire + admin alert.
    if status != "LOW_CONFIDENCE" and (flag_confidence or 0.0) >= 0.9:
        _trip_circuit_if_needed(model_used, tutor_sku)
        _send_admin_alert(payload)


def _trip_circuit_if_needed(model_used: str | None, tutor_sku: str | None) -> None:
    if not model_used:
        return
    now = time.monotonic()
    with _BREAKER_LOCK:
        bucket = _RECENT_FLAGS.setdefault(model_used, deque())
        cutoff = now - HIGH_SEVERITY_WINDOW_S
        while bucket and bucket[0] < cutoff:
            bucket.popleft()
        bucket.append(now)
        if len(bucket) >= HIGH_SEVERITY_THRESHOLD:
            _DISABLED_MODELS[model_used] = now + DISABLE_DURATION_S
            bucket.clear()
            try:
                CIRCUIT_LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
                with CIRCUIT_LOG_PATH.open("a", encoding="utf-8") as fh:
                    fh.write(json.dumps({
                        "tripped_at": datetime.utcnow().isoformat() + "Z",
                        "model": model_used,
                        "tutor_sku": tutor_sku,
                        "disabled_until_monotonic": _DISABLED_MODELS[model_used],
                    }) + "\n")
            except Exception:
                logger.debug("circuit-breaker log write failed", exc_info=True)
            logger.error(
                "Circuit breaker tripped: disabling model=%s for %ss after %s high-severity flags",
                model_used, DISABLE_DURATION_S, HIGH_SEVERITY_THRESHOLD,
            )


def is_model_disabled(model: str) -> bool:
    if not model:
        return False
    with _BREAKER_LOCK:
        until = _DISABLED_MODELS.get(model)
        if until is None:
            return False
        if time.monotonic() >= until:
            del _DISABLED_MODELS[model]
            return False
        return True


def _send_admin_alert(payload: dict[str, Any]) -> None:
    if not ADMIN_ALERT_EMAIL:
        # A missing recipient is a configuration failure, not a quiet no-op:
        # say so at error level and leave a content-free marker in the local
        # moderation log so the undelivered alert can be found and replayed.
        logger.error(
            "Safety admin alert NOT sent: no recipient configured "
            "(set ADMIN_ALERT_EMAIL or SAFETY_MODERATOR_EMAIL). flagReason=%s tutorSku=%s",
            payload.get("flagReason"),
            payload.get("tutorSku"),
        )
        _append_local(
            {
                "adminAlert": "undelivered_no_recipient",
                "flagReason": payload.get("flagReason"),
                "flagConfidence": payload.get("flagConfidence"),
                "tutorSku": payload.get("tutorSku"),
                "modelUsed": payload.get("modelUsed"),
            }
        )
        return
    try:
        with httpx.Client(timeout=2.5) as client:
            client.post(
                f"{COMMS_SVC_URL}/api/comms/internal/admin-alert",
                json={
                    "to": ADMIN_ALERT_EMAIL,
                    "severity": "high",
                    "tutorSku": payload.get("tutorSku"),
                    "modelUsed": payload.get("modelUsed"),
                    "learnerId": payload.get("learnerId"),
                    "flagReason": payload.get("flagReason"),
                    "flagConfidence": payload.get("flagConfidence"),
                    "contentSnippet": (payload.get("content") or "")[:500],
                    "timestamp": datetime.utcnow().isoformat() + "Z",
                },
                headers={"x-internal-key": INTERNAL_KEY},
            )
    except Exception as exc:
        logger.warning("Failed to send admin safety alert: %s", exc)
