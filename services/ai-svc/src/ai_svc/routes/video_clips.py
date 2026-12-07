"""Internal, ahead-of-time requests for quarantined lesson video shots."""

from __future__ import annotations

import json

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from fastapi.responses import JSONResponse

from ..auth import require_internal_service
from ..services.budget_caps import TenantBudgetRequired
from ..services.media_gateway import MediaEgressFailed
from ..services.owned_video import MAX_SHOTS, invoke_owned_video

router = APIRouter(
    prefix="/api/ai/v1/video",
    tags=["lesson-video"],
    dependencies=[Depends(require_internal_service)],
)
_BODY_CAP = 32 * 1024


@router.post("/clips")
async def video_clips(
    request: Request,
    x_tenant_id: str | None = Header(default=None, alias="X-Tenant-Id"),
) -> JSONResponse:
    raw = bytearray()
    async for chunk in request.stream():
        if len(raw) + len(chunk) > _BODY_CAP:
            raise HTTPException(413, "owned_video_request_oversized")
        raw.extend(chunk)
    try:
        body = json.loads(raw)
        if (
            not isinstance(body, dict)
            or set(body) != {"shots"}
            or not isinstance(body["shots"], list)
            or not 1 <= len(body["shots"]) <= MAX_SHOTS
        ):
            raise ValueError("owned_video_request_invalid")
        results = await invoke_owned_video(requests=body["shots"], tenant_id=x_tenant_id)
    except (ValueError, RecursionError, TenantBudgetRequired) as exc:
        raise HTTPException(422, "owned_video_request_invalid") from exc
    except MediaEgressFailed as exc:
        raise HTTPException(
            503, detail={"code": "owned_video_unavailable", "reason": str(exc.last_error)}
        ) from exc
    return JSONResponse({"results": results}, headers={"Cache-Control": "no-store"})
