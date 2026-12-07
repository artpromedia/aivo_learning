"""Authenticated verification endpoint for unverified shared overview cells."""

from fastapi import APIRouter, Depends, HTTPException

from ..contracts.lesson_overview import GeneratedOverviewExtension, OverviewVerificationRequest
from ..services.budget_caps import TenantBudgetRequired, require_tenant_budget
from ..services.lesson_overview_verification import verify_overview
from .generate import _require_internal
from .lesson_overview import OverviewRoute

router = APIRouter(
    prefix="/api/ai/lesson-overview",
    tags=["lesson-overview"],
    route_class=OverviewRoute,
    dependencies=[Depends(_require_internal)],
)


@router.post(
    "/verify", response_model=GeneratedOverviewExtension, response_model_exclude_unset=True
)
async def verify_extension(req: OverviewVerificationRequest) -> GeneratedOverviewExtension:
    try:
        require_tenant_budget(req.tenant_id, purpose="lesson_overview.verify")
    except TenantBudgetRequired as exc:
        raise HTTPException(422, "invalid_overview_tenant") from exc
    return await verify_overview(req)
