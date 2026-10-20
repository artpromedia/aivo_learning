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
) -> dict[str, Any]:
    if (
        not authorization
        or not authorization.startswith("Bearer ")
        or not session_id
        or not turn_id
        or not generation
        or not locale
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
                params={"sessionId": session_id, "turnId": turn_id},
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
            or policy.get("version") != "speech-capture/v1"
            or not policy.get("allowed")
            or policy.get("tenantId") != tenant_id
            or policy.get("sessionId") != session_id
            or policy.get("turnId") != turn_id
        ):
            raise HTTPException(status_code=403, detail="capture_not_authorized")
        expected = str(policy.get("responseLanguage") or "").lower()
        language = locale.lower().replace("_", "-")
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
