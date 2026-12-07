"""Internal fail-closed hooks for the lesson render worker."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute

from ..auth import require_internal_service
from ..contracts.lesson_video_gates import ClipGateCheck, ClipGateRequest
from ..services.video_clip_gates import DEPICTION, FRAME_SAFETY, detector_check, ocr_check


class PrivateClipGateRoute(APIRoute):
    """Do not echo discarded fields or frame bytes in validation failures."""

    def get_route_handler(self):
        handler = super().get_route_handler()

        async def validated(request: Request) -> Response:
            try:
                return await handler(request)
            except RequestValidationError:
                return JSONResponse(
                    status_code=422, content={"detail": "invalid_clip_gate_request"}
                )

        return validated


router = APIRouter(
    prefix="/api/ai/lesson-video/gates",
    tags=["lesson-video-gates"],
    route_class=PrivateClipGateRoute,
    dependencies=[Depends(require_internal_service)],
)


@router.post("/frame-safety", response_model=ClipGateCheck)
async def frame_safety(req: ClipGateRequest) -> ClipGateCheck:
    return await detector_check(req.frames, FRAME_SAFETY)


@router.post("/depiction", response_model=ClipGateCheck)
async def depiction(req: ClipGateRequest) -> ClipGateCheck:
    return await detector_check(req.frames, DEPICTION)


@router.post("/on-screen-text", response_model=ClipGateCheck)
async def on_screen_text(req: ClipGateRequest) -> ClipGateCheck:
    return await ocr_check(req.frames)
