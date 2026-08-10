"""Multimodal capability discovery route (C2C-004).

One governed answer to "what can this deployment do for OCR / vision /
ASR / TTS" — detected engines and enforced configuration only, never
declarations. See services/multimodal_capabilities.py for the rules.
"""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends

from ..auth import AuthClaims, require_auth
from ..services.multimodal_capabilities import capabilities_payload

router = APIRouter(prefix="/api/ai", tags=["multimodal"])


@router.get("/multimodal/capabilities")
async def multimodal_capabilities(
    _claims: AuthClaims = Depends(require_auth),
) -> dict[str, Any]:
    return capabilities_payload()
