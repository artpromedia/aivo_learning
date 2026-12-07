"""Authenticated internal shot proposal and review endpoints."""

from fastapi import APIRouter, Depends, HTTPException

from ..contracts.lesson_video_shots import (
    OverviewShotList,
    ShotListRequest,
    ShotReviewRequest,
    ShotReviewResult,
)
from ..services.budget_caps import BudgetExceeded, TenantBudgetRequired, require_tenant_budget
from ..services.lesson_overview import OverviewUnavailable
from ..services.lesson_video_shots import reject_review, review_shot, write_shot_list
from .generate import _require_internal
from .lesson_overview import OverviewRoute

router = APIRouter(
    prefix="/api/ai/lesson-video/shots",
    tags=["lesson-video-shots"],
    route_class=OverviewRoute,
    dependencies=[Depends(_require_internal)],
)


@router.post("/list", response_model=OverviewShotList)
async def list_shots(request: ShotListRequest) -> OverviewShotList:
    try:
        require_tenant_budget(request.tenant_id, purpose="lesson_video.shots.list")
        return await write_shot_list(request)
    except TenantBudgetRequired as exc:
        raise HTTPException(422, "invalid_video_shot_tenant") from exc
    except BudgetExceeded as exc:
        raise HTTPException(429, "video_shot_budget_exhausted") from exc
    except OverviewUnavailable as exc:
        raise HTTPException(503, str(exc)) from exc
    except Exception as exc:
        raise HTTPException(503, "video_shot_model_unavailable") from exc


@router.post("/review", response_model=ShotReviewResult)
async def review_shot_route(request: ShotReviewRequest) -> ShotReviewResult:
    try:
        require_tenant_budget(request.tenant_id, purpose="lesson_video.shots.review")
    except (TenantBudgetRequired, BudgetExceeded):
        return reject_review(request.shot, "review_unavailable")
    return await review_shot(request)
