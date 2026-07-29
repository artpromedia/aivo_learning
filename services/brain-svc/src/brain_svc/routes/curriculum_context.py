"""Curriculum-Mode E2E — the shared curriculum-context resolver endpoint.

``GET /api/brain/{learner_id}/curriculum-context`` is the single server-side
entry point every lesson surface (today's mission, subject launch, tutor,
recommendations, homework — web and mobile) calls to learn *what* to teach and
*which authority* supplies it, instead of each re-deriving curriculum and
drifting. The heavy lifting lives in
``brain_svc.services.curriculum_resolver``; this is the thin, access-checked
HTTP shell.
"""

import logging
from datetime import date as _date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from brain_svc.auth import AuthClaims, require_auth
from brain_svc.models.database import get_db
from brain_svc.services.access_control import verify_learner_access
from brain_svc.services.curriculum_resolver import resolve_curriculum_context

logger = logging.getLogger("brain-svc.curriculum-context")

router = APIRouter()


def _require_iso_date_or_none(value: str | None) -> str | None:
    """Reject non-ISO `on` values up front (they would otherwise flow into
    SQL date comparisons and 500 mid-resolution)."""
    if value is None or value == "":
        return None
    try:
        return _date.fromisoformat(value).isoformat()
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="on must be an ISO date (YYYY-MM-DD)") from exc


@router.get("/{learner_id}/curriculum-context")
async def get_curriculum_context(
    learner_id: str,
    subject: str = Query(..., min_length=1, max_length=64),
    on: str | None = Query(default=None, description="ISO date (defaults to today)"),
    activity: str = Query(default="lesson", max_length=32),
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
):
    """Resolve the effective curriculum context for ``(learner, subject, date)``.

    Returns the full resolved context — schoolingMode, deliveryMode,
    curriculumSource(+Id), framework, jurisdiction, gradeLevel,
    upcomingGradeLevel, academicYear, termNumber, calendarState, activeUnit,
    priorUnits, nextUnits, validated standards, objectives, provenance, and any
    degradationReason — so the caller never has to re-derive policy.
    """
    verify_learner_access(db, auth, learner_id)
    ctx = await resolve_curriculum_context(
        db,
        learner_id,
        subject,
        on_date=_require_iso_date_or_none(on),
        requested_activity=activity,
    )
    # The observability spine for coverage/fallback dashboards: one
    # structured line per resolution with the outcome dimensions only —
    # never learner names, objective text, or location.
    logger.info(
        "curriculum_context_resolved",
        extra={
            "subject": subject,
            "curriculumSource": ctx.get("curriculumSource"),
            "sourceStatus": ctx.get("sourceStatus"),
            "deliveryMode": ctx.get("deliveryMode"),
            "fallbackUsed": ctx.get("fallbackUsed"),
            "degradationReason": ctx.get("degradationReason"),
            "hasVersion": bool(ctx.get("curriculumVersionId")),
            "objectiveCount": len(ctx.get("objectiveDetails") or []),
            "affiliationConfirmed": bool((ctx.get("affiliation") or {}).get("confirmed")),
        },
    )
    return ctx
