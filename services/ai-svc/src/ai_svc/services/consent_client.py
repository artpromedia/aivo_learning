"""AI-processing consent read against the data-governance consent ledger (B08).

    GET {DATA_GOVERNANCE_SVC_URL}/api/data-governance/internal/consents/status
        ?subjectId=<learner uuid>&consentType=ai_personalization
        (x-service-token: INTERNAL_SERVICE_TOKEN)
    -> 200 { "subjectId", "consentType", "granted": bool }

``ai_personalization`` is the consent type data-governance-svc maps to the
``runtime-personalization`` purpose (consent-store.ts CONSENT_TYPE_PURPOSES),
the same type brain-svc's COPPA gate reads. Positive answers are cached for
60 s per learner; negatives are never cached; any error, timeout or malformed
answer is a denial.
"""

from __future__ import annotations

import json
import logging
import os
import re
import time

import httpx

from .ai_errors import GuardianPermissionRequired, LearnerIdentityRequired
from .learner_ai_context import (
    LearnerAIContext,
    bind_learner_context,
    build_learner_context,
)

logger = logging.getLogger("ai-svc.consent_client")

AI_CONSENT_TYPE = "ai_personalization"
STATUS_PATH = "/api/data-governance/internal/consents/status"
POSITIVE_TTL_SECONDS = 60.0
LEARNER_HEADER = "x-aivo-learner-id"

_UUID_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.IGNORECASE
)
_positive_until: dict[str, float] = {}


def _base_url() -> str:
    return os.environ.get("DATA_GOVERNANCE_SVC_URL", "http://localhost:3070").rstrip("/")


def _timeout_seconds() -> float:
    raw = os.environ.get("AIVO_CONSENT_TIMEOUT_SECONDS", "").strip()
    try:
        value = float(raw)
        if value > 0:
            return value
    except ValueError:
        pass
    return 2.0


def clear_cache_for_tests() -> None:
    _positive_until.clear()


async def has_ai_consent(learner_id: str) -> bool:
    now = time.monotonic()
    if _positive_until.get(learner_id, 0.0) > now:
        return True
    token = os.environ.get("INTERNAL_SERVICE_TOKEN", "")
    if not token:
        logger.warning(json.dumps({"event": "ai_consent_denied", "reason": "no-service-token"}))
        return False
    try:
        async with httpx.AsyncClient(timeout=_timeout_seconds()) as client:
            resp = await client.get(
                f"{_base_url()}{STATUS_PATH}",
                params={"subjectId": learner_id, "consentType": AI_CONSENT_TYPE},
                headers={"x-service-token": token},
            )
        body = resp.json() if resp.status_code == 200 else None
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning(json.dumps({"event": "ai_consent_denied", "reason": type(exc).__name__}))
        return False
    granted = (
        isinstance(body, dict)
        and body.get("granted") is True
        and body.get("subjectId") == learner_id
        and body.get("consentType") == AI_CONSENT_TYPE
    )
    if granted:
        _positive_until[learner_id] = now + POSITIVE_TTL_SECONDS
    else:
        _positive_until.pop(learner_id, None)
        logger.info(
            json.dumps(
                {
                    "event": "ai_consent_denied",
                    "reason": "not-granted" if resp.status_code == 200 else f"http_{resp.status_code}",
                }
            )
        )
    return granted


def resolve_learner_id(header_value: str | None, *body_values: str | None) -> str:
    """The learner id from the required header, cross-checked against any
    learner id the body also names."""
    learner = (header_value or "").strip()
    if not learner:
        raise LearnerIdentityRequired("missing-header")
    if not _UUID_RE.match(learner):
        raise LearnerIdentityRequired("invalid-header")
    for value in body_values:
        if value and str(value).strip() and str(value).strip().lower() != learner.lower():
            raise LearnerIdentityRequired("header-body-mismatch")
    return learner


async def require_learner_ai_consent(
    header_value: str | None,
    *body_values: str | None,
    context: LearnerAIContext | None = None,
    **context_kwargs,
) -> LearnerAIContext:
    """Resolve the learner, check the ledger, bind the learner context for
    the rest of the request. Raises the typed 400/403 outcome otherwise."""
    # A handler called directly (not through FastAPI) passes its Header()
    # default object here; that is "no header".
    header = header_value if isinstance(header_value, str) else None
    learner_id = resolve_learner_id(header, *[v if isinstance(v, str) else None for v in body_values])
    if not await has_ai_consent(learner_id):
        raise GuardianPermissionRequired(learner_id)
    ctx = context or build_learner_context(learner_id=learner_id, **context_kwargs)
    bind_learner_context(ctx)
    return ctx


def warn_deprecated_consent_field(route: str, value: object) -> None:
    """``third_party_ai_consent`` is accepted and ignored for one release."""
    if value is not None:
        logger.warning(
            json.dumps(
                {
                    "event": "deprecated_field_ignored",
                    "field": "third_party_ai_consent",
                    "route": route,
                    "replacement": "consent ledger (ai_personalization) + x-aivo-learner-id",
                }
            )
        )
