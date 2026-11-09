"""N2: uploads use current authoritative consent/turn policy, never a client consent flag."""

from __future__ import annotations

import os
from typing import Any

import httpx
from fastapi import HTTPException


async def require_capture_upload(
    *,
    tenant_id: str,
    authorization: str | None,
    session_id: str | None,
    turn_id: str | None,
    generation: str | None,
    locale: str | None,
    client: httpx.AsyncClient | None = None,
    allow_legacy: bool = False,
) -> dict[str, Any]:
    # Transitional shape used by the shipped stage-runtime hook. Partial new
    # metadata is never downgraded to this lane. Retire after the client rollout.
    legacy = (
        allow_legacy
        and all(value is None for value in (session_id, turn_id, generation))
        and os.environ.get("AIVO_LEGACY_SPEECH_UPLOADS", "on").lower() == "on"
    )
    if (
        not authorization
        or not authorization.startswith("Bearer ")
        or (not legacy and (not session_id or not turn_id or not generation or not locale))
    ):
        raise HTTPException(
            status_code=403, detail="capture_authorization_context_required"
        )
    base = os.environ.get("FAMILY_SVC_URL", "").rstrip("/")
    if not base:
        raise HTTPException(status_code=503, detail="capture_policy_unavailable")

    async def check(connection: httpx.AsyncClient) -> dict[str, Any]:
        try:
            response = await connection.get(
                f"{base}/api/family/learner/capture-policy",
                params={"legacy": "true"} if legacy else {"sessionId": session_id, "turnId": turn_id},
                headers={"authorization": authorization},
                timeout=5.0,
            )
            policy = response.json()
        except (httpx.HTTPError, ValueError):
            raise HTTPException(
                status_code=503, detail="capture_policy_unavailable"
            ) from None
        if (
            response.status_code != 200
            or policy.get("version") != ("speech-capture/legacy-v1" if legacy else "speech-capture/v1")
            or not policy.get("allowed")
            or policy.get("tenantId") != tenant_id
            or (not legacy and (policy.get("sessionId") != session_id or policy.get("turnId") != turn_id))
        ):
            raise HTTPException(status_code=403, detail="capture_not_authorized")
        if legacy:
            return policy
        expected = str(policy.get("responseLanguage") or "").lower()
        language = (locale or "").lower().replace("_", "-")
        if not expected or not (
            language == expected
            or ("-" not in expected and language.startswith(expected + "-"))
        ):
            raise HTTPException(
                status_code=409, detail="capture_response_language_changed"
            )
        return policy

    if client is not None:
        return await check(client)
    async with httpx.AsyncClient() as connection:
        return await check(connection)
