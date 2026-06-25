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

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from brain_svc.auth import AuthClaims, require_auth
from brain_svc.models.database import get_db
from brain_svc.services.access_control import verify_learner_access
from brain_svc.services.curriculum_resolver import resolve_curriculum_context

logger = logging.getLogger("brain-svc.curriculum-context")

router = APIRouter()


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
        db, learner_id, subject, on_date=on, requested_activity=activity
    )
    return ctx
