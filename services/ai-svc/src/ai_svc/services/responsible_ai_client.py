"""Lightweight flag-gated client for the @aivo/responsible-ai-svc service.

When ``AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS`` is on, callers can fire a
content evaluation against the responsible-AI service. Any network or
upstream failure returns ``None`` (callers report ``unavailable`` and their
own deterministic validators keep enforcing — BX07's answer-withholding
check never depends on this call).

BX07: the evaluate route is guarded by ``requireServiceToken``
(services/responsible-ai-svc/src/routes/require-service-token.ts): the shared
``INTERNAL_SERVICE_TOKEN`` on ``x-service-token``, or the dev token
``aivo-internal-dev-token`` outside production. This client never sent it,
so every call 401'd and read as unavailable.
"""

from __future__ import annotations

import json
import logging
import os
import re
from typing import Any

import httpx

logger = logging.getLogger("ai-svc.responsible_ai")

_RESPONSIBLE_AI_SVC_URL = os.environ.get("RESPONSIBLE_AI_SVC_URL", "http://localhost:3071")


#: responsible-ai-svc's development token (require-service-token.ts DEV_TOKEN).
DEV_SERVICE_TOKEN = "aivo-internal-dev-token"  # noqa: S105 — the published dev-only token


def _is_deployed() -> bool:
    # Production AND staging: a deployed service never sends the dev token (X9).
    return any(
        os.environ.get(key, "").strip().lower() in ("production", "staging") for key in ("NODE_ENV", "ENV")
    )


def service_token() -> str | None:
    """The token presented on ``x-service-token``: ``INTERNAL_SERVICE_TOKEN``,
    else the dev token outside production, else None (production with no
    token configured fails closed: the call is not made)."""
    configured = os.environ.get("INTERNAL_SERVICE_TOKEN", "").strip()
    if configured:
        return configured
    return None if _is_deployed() else DEV_SERVICE_TOKEN


def responsible_ai_enabled() -> bool:
    raw = os.environ.get("AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS", "")
    return raw.strip().lower() in {"1", "true", "yes", "on"}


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


# ── denial reporting ─────────────────────────────────────────────────────────
#
# responsible-ai-svc's EvaluateOutput (services/responsible-ai-svc/src/services/
# types.ts) is ``{allowed, severity, violations: [{code, message, evidence?}],
# recommendedAction}``. Severity is reported once for the whole verdict, not
# per violation. A denial surfaces ONLY the violation codes and that severity:
# ``message`` and ``evidence`` can quote the lesson, so they are never read.

#: The shape every surfaced code (and code-shaped subject/topic) must have.
DENIAL_CODE_RE = re.compile(r"^[A-Za-z0-9_.:-]{1,64}$")
#: At most this many violations are surfaced per denial.
MAX_DENIAL_VIOLATIONS = 8
_SEVERITIES = frozenset({"none", "low", "medium", "high", "critical"})


def _code(value: Any) -> str | None:
    if isinstance(value, str) and DENIAL_CODE_RE.fullmatch(value):
        return value
    return None


def denial_severity(rai_result: Any) -> str | None:
    """The verdict's severity when it is one of the evaluator's closed values."""
    if not isinstance(rai_result, dict):
        return None
    severity = rai_result.get("severity")
    return severity if isinstance(severity, str) and severity in _SEVERITIES else None


def denial_violations(rai_result: Any) -> list[dict[str, str]]:
    """``[{code, severity}]`` for a responsible-AI verdict: codes only, each
    matching :data:`DENIAL_CODE_RE`, at most :data:`MAX_DENIAL_VIOLATIONS`.
    Anything else (free text, non-strings, over-long values) is dropped.
    ``severity`` is the verdict's overall severity (the evaluator reports no
    per-violation severity) and is omitted when it is not a known value."""
    if not isinstance(rai_result, dict):
        return []
    raw = rai_result.get("violations")
    if not isinstance(raw, list):
        return []
    severity = denial_severity(rai_result)
    out: list[dict[str, str]] = []
    for item in raw:
        if len(out) >= MAX_DENIAL_VIOLATIONS:
            break
        code = _code(item.get("code")) if isinstance(item, dict) else None
        if code is None:
            continue
        entry = {"code": code}
        if severity is not None:
            entry["severity"] = severity
        out.append(entry)
    return out


def log_denial(
    *,
    context_type: str,
    violations: list[dict[str, str]],
    severity: str | None,
    subject: Any = None,
    topic: Any = None,
    log: logging.Logger | None = None,
) -> None:
    """One structured ``responsible_ai_denied`` warning. Carries the context
    type, subject/topic only when code-shaped, the codes and severities. No
    content, no learner or tenant id."""
    event: dict[str, Any] = {
        "event": "responsible_ai_denied",
        "context_type": _code(context_type) or "unknown",
        "severity": severity,
        "violation_codes": [v["code"] for v in violations],
        "violation_severities": [v.get("severity") for v in violations],
    }
    subject_code = _code(subject)
    if subject_code is not None:
        event["subject_code"] = subject_code
    topic_code = _code(topic)
    if topic_code is not None:
        event["topic_code"] = topic_code
    (log or logger).warning(json.dumps(event, sort_keys=True))
