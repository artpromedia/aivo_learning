"""Versioned tutor-adaptation model endpoint ("adaptation-profile-v1").

``GET /api/brain/{learner_id}/tutor-adaptation/{tutor_slug}`` is the Python
model that learning-svc's lesson shell calls first (see
``services/learning-svc/src/routes/lesson-shell.ts`` ``fetchAdaptationProfile``);
when brain-svc is unreachable it falls back to the deterministic in-engine
derivation in ``packages/lesson-shell/src/adaptation.ts``. Both produce the
same camelCase ``TutorAdaptationProfile`` shape; the derivation itself lives in
``brain_svc.services.adaptation_profile`` (pure, DB-free).
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from brain_svc.auth import AuthClaims, require_auth
from brain_svc.models.database import get_db
from brain_svc.routes.brain import _maybe_record_disclosure
from brain_svc.services.access_control import safe_json_parse, verify_learner_access
from brain_svc.services.adaptation_profile import TUTOR_SUBJECTS, derive_adaptation_profile

router = APIRouter()

# Informant intakes feeding the adaptive baseline (packages/db assessments
# schema): presence only — the payloads themselves never leave this service.
_INFORMANT_QUERIES: tuple[tuple[str, str], ...] = (
    ("parent", "SELECT 1 FROM parent_assessments WHERE learner_id = :lid LIMIT 1"),
    ("teacher", "SELECT 1 FROM teacher_assessments WHERE learner_id = :lid LIMIT 1"),
    ("therapist", "SELECT 1 FROM therapist_assessments WHERE learner_id = :lid LIMIT 1"),
)


@router.get("/{learner_id}/tutor-adaptation/{tutor_slug}")
async def get_tutor_adaptation(
    learner_id: str,
    tutor_slug: str,
    db: Annotated[Session, Depends(get_db)],
    auth: Annotated[AuthClaims, Depends(require_auth)],
):
    if tutor_slug not in TUTOR_SUBJECTS:
        raise HTTPException(status_code=404, detail="Unknown tutor")
    verify_learner_access(db, auth, learner_id)

    brain_row = db.execute(
        text("SELECT * FROM brain_states WHERE learner_id = :lid ORDER BY version DESC LIMIT 1"),
        {"lid": learner_id},
    ).mappings().first()
    if not brain_row:
        raise HTTPException(status_code=404, detail="Brain state not found")

    learner = db.execute(
        text("SELECT tenant_id, grade_level, support_profile FROM learners WHERE id = :lid"),
        {"lid": learner_id},
    ).mappings().first()

    profile_row = db.execute(
        text(
            """SELECT subject_thetas, baseline_completed_at, frustration_tolerance
               FROM learner_profiles WHERE learner_id = :lid LIMIT 1"""
        ),
        {"lid": learner_id},
    ).mappings().first()

    informants = [
        name
        for name, query in _INFORMANT_QUERIES
        if db.execute(text(query), {"lid": learner_id}).first()
    ]

    brain = {
        "mastery_levels": safe_json_parse(brain_row.get("mastery_levels"), {}),
        "xai_explanation": safe_json_parse(brain_row.get("xai_explanation"), {}),
        "active_accommodations": safe_json_parse(brain_row.get("active_accommodations"), []),
        "curriculum_alignment": safe_json_parse(brain_row.get("curriculum_alignment"), {}),
        "version": brain_row.get("version"),
    }

    baseline = None
    if profile_row:
        completed_at = profile_row.get("baseline_completed_at")
        baseline = {
            "subject_thetas": safe_json_parse(profile_row.get("subject_thetas"), {}),
            "baseline_completed_at": completed_at.isoformat() if completed_at else None,
            "frustration_tolerance": profile_row.get("frustration_tolerance"),
        }

    profile = derive_adaptation_profile(
        learner_tenant_id=str(learner["tenant_id"]) if learner and learner.get("tenant_id") else "",
        tutor_slug=tutor_slug,
        brain=brain,
        baseline=baseline,
        grade_level=learner.get("grade_level") if learner else None,
        informant_assessments=informants,
        baseline_assessment_id=None,
        support_profile=safe_json_parse(learner.get("support_profile"), {}) if learner else None,
    )

    # ADR 0042 §5 — the adaptation profile is derived from the brain context;
    # a non-parent role reading it is a FERPA cross-role disclosure.
    await _maybe_record_disclosure(
        auth,
        learner_id,
        surface="brain-svc:GET /api/brain/{learner_id}/tutor-adaptation/{tutor_slug}",
        data_class="brain_context",
    )

    return profile
