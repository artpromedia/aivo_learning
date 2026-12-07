"""Authenticated writing endpoint for validated, shared lesson overview cells."""

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute

from ..contracts.lesson_overview import GeneratedOverviewExtension, OverviewRequest
from ..services.budget_caps import BudgetExceeded, TenantBudgetRequired, require_tenant_budget
from ..services.lesson_overview import OverviewUnavailable, write_overview
from .generate import _require_internal


class OverviewRoute(APIRoute):
    """Keep rejected incoming fields and lesson text out of validation replies."""

    def get_route_handler(self):
        handle = super().get_route_handler()

        async def validated(request: Request) -> Response:
            try:
                return await handle(request)
            except RequestValidationError:
                return JSONResponse(status_code=422, content={"detail": "invalid_overview_request"})

        return validated


router = APIRouter(
    prefix="/api/ai/lesson-overview",
    tags=["lesson-overview"],
    route_class=OverviewRoute,
    dependencies=[Depends(_require_internal)],
)


@router.post(
    "/extend", response_model=GeneratedOverviewExtension, response_model_exclude_unset=True
)
async def extend_overview(req: OverviewRequest) -> GeneratedOverviewExtension:
    try:
        require_tenant_budget(req.tenant_id, purpose="lesson_overview.extend")
        return await write_overview(req)
    except TenantBudgetRequired as exc:
        raise HTTPException(422, "invalid_overview_tenant") from exc
    except BudgetExceeded as exc:
        raise HTTPException(429, "overview_budget_exhausted") from exc
    except OverviewUnavailable as exc:
        raise HTTPException(503, str(exc)) from exc
    except Exception as exc:
        raise HTTPException(503, "overview_model_unavailable") from exc
