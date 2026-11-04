"""Lightweight flag-gated client for the @aivo/responsible-ai-svc service.

When ``AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS`` is on, callers can fire a
content evaluation against the responsible-AI service. Any network or
upstream failure returns ``None`` (callers report ``unavailable`` and their
own deterministic validators keep enforcing — BX07's answer-withholding
check never depends on this call).

SEC-3 (red team 2026-11-04): the guardrails are ON unless the flag is
EXPLICITLY off (0/false/no/off — the operator kill-switch). An unset value
used to read as off, so learner-facing generation skipped the evaluator
whenever the flags ConfigMap was missing outside the boot guard's reach.
Callers already fail closed on ``None`` while the guardrails are on
(generate.py lesson 503 / tutor-chat ladder, homework.py safe line).

BX07: the evaluate route is guarded by ``requireServiceToken``
(services/responsible-ai-svc/src/routes/require-service-token.ts): the shared
``INTERNAL_SERVICE_TOKEN`` on ``x-service-token``, or the dev token
``aivo-internal-dev-token`` outside production. This client never sent it,
so every call 401'd and read as unavailable.
"""

from __future__ import annotations

import logging
import os
from typing import Any

import httpx

logger = logging.getLogger("ai-svc.responsible_ai")

_RESPONSIBLE_AI_SVC_URL = os.environ.get("RESPONSIBLE_AI_SVC_URL", "http://localhost:3071")


#: responsible-ai-svc's development token (require-service-token.ts DEV_TOKEN).
DEV_SERVICE_TOKEN = "aivo-internal-dev-token"  # noqa: S105 — the published dev-only token


def _is_production() -> bool:
    return any(
        os.environ.get(key, "").strip().lower() == "production" for key in ("NODE_ENV", "ENV")
    )


def service_token() -> str | None:
    """The token presented on ``x-service-token``: ``INTERNAL_SERVICE_TOKEN``,
    else the dev token outside production, else None (production with no
    token configured fails closed: the call is not made)."""
    configured = os.environ.get("INTERNAL_SERVICE_TOKEN", "").strip()
    if configured:
        return configured
    return None if _is_production() else DEV_SERVICE_TOKEN


_GUARDRAILS_OFF = frozenset({"0", "false", "no", "off"})


def responsible_ai_enabled() -> bool:
    """ON unless explicitly switched off (SEC-3 fail-closed default)."""
    raw = os.environ.get("AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS", "")
    return raw.strip().lower() not in _GUARDRAILS_OFF


async def evaluate(
    *,
    learner_id: str,
    context_type: str,
    input_summary: str,
    output: Any,
    required_surfaces: list[str] | None = None,
    learner_profile_summary: dict[str, Any] | None = None,
    policy_mode: str = "warn",
    integrity: dict[str, Any] | None = None,
    timeout_seconds: float = 2.0,
) -> dict[str, Any] | None:
    """POST to ``/api/responsible-ai/evaluate``. Returns the response dict
    on success, ``None`` on any failure or when the flag is off.

    ``integrity`` is the evaluator's ``IntegrityInput`` (camelCase:
    expectedAnswer, problemText, choices, rung, learnerText) — the same inputs
    the local answer-withholding validator judged with. The evaluator uses the
    key only to judge; it never echoes it into a message, evidence or audit row
    (responsible-ai-svc/src/services/types.ts)."""

    if not responsible_ai_enabled():
        return None
    body: dict[str, Any] = {
        "learnerId": learner_id,
        "contextType": context_type,
        "inputSummary": input_summary,
        "output": output,
        "policyMode": policy_mode,
    }
    if required_surfaces:
        body["requiredSurfaces"] = required_surfaces
    if learner_profile_summary:
        body["learnerProfileSummary"] = learner_profile_summary
    if integrity:
        body["integrity"] = {k: v for k, v in integrity.items() if v is not None}
    token = service_token()
    if token is None:
        logger.warning(
            "responsible-AI evaluate skipped: INTERNAL_SERVICE_TOKEN is not configured in production"
        )
        return None
    try:
        async with httpx.AsyncClient(timeout=timeout_seconds) as client:
            response = await client.post(
                f"{_RESPONSIBLE_AI_SVC_URL}/api/responsible-ai/evaluate",
                json=body,
                headers={
                    "x-service-token": token,
                    "x-internal-service": "ai-svc",
                    "x-aivo-audience": "responsible-ai-svc",
                },
            )
            if response.status_code != 200:
                # 401/503 here is a wiring fault, not a verdict — say so loudly.
                log = logger.warning if response.status_code in (401, 403, 503) else logger.debug
                log("responsible-AI evaluate returned %s", response.status_code)
                return None
            return response.json()
    except Exception as exc:  # pragma: no cover — fire-and-forget
        logger.debug("responsible-AI request failed: %s", exc)
        return None
