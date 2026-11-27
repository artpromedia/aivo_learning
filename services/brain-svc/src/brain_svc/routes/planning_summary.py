"""Planning Assistant — privacy-safe learner planning summary (WS11).

GET /api/brain/internal/learners/{learner_id}/planning-summary

The ONLY learner context the parent planning assistant may receive. The
field set is CLOSED and functional: objective/skill ids, modality and
support labels, session-minute recommendation, workload sensitivity —
pinned to the exact brain state it derives from. It deliberately carries
NO assessment answers, NO diagnoses or disability signals, NO IEP
narrative, NO parent/teacher/therapist free text, NO other learners, and
NO provider tokens. Internal service callers only.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from brain_svc.auth import AuthClaims, require_auth
from brain_svc.models.database import bind_tenant, get_db
from brain_svc.routes.pacing import _holiday_curriculum_inputs
from brain_svc.services.access_control import safe_json_parse

router = APIRouter()

#: The closed response field set — the test pins this exact allowlist so a
#: future edit cannot silently widen what reaches the assistant.
PLANNING_SUMMARY_FIELDS = frozenset(
    {
        "learnerId",
        "gradeTarget",
        "subjectDeliveryBands",
        "masteredObjectiveIds",
        "reinforcementObjectiveIds",
        "prerequisiteSkillIds",
        "modalityPreferences",
        "readingDemand",
        "responseModes",
        "visualSupport",
        "audioSupport",
        "recommendedSessionMinutes",
        "breakSupport",
        "workloadSensitivity",
        "approvedAccommodationLabels",
        "profileRevisionId",
        "brainStateId",
        "brainVersion",
    }
)

#: Functional accommodation labels the summary may carry — anything else
#: (diagnosis-shaped, narrative) is dropped, never forwarded.
_SAFE_ACCOMMODATION_LABELS = frozenset(
    {
        "extended_time",
        "chunked_instructions",
        "read_aloud",
        "visual_supports",
        "movement_breaks",
        "reduced_items",
        "alternative_response",
        "quiet_environment",
        "repeat_directions",
        "large_print",
    }
)

_LEVEL_SESSION_MINUTES = {
    "PRE_SYMBOLIC": 10,
    "NON_VERBAL": 10,
    "LOW_VERBAL": 15,
    "EMERGING": 15,
    "SUPPORTED": 20,
    "STANDARD": 20,
    "ADVANCED": 25,
}

_LEVEL_WORKLOAD_SENSITIVITY = {
    "PRE_SYMBOLIC": "high",
    "NON_VERBAL": "high",
    "LOW_VERBAL": "high",
    "EMERGING": "elevated",
    "SUPPORTED": "elevated",
    "STANDARD": "typical",
    "ADVANCED": "typical",
}


@router.get("/internal/learners/{learner_id}/planning-summary")
async def get_planning_summary(
    learner_id: str,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
):
    if auth.role != "service":
        raise HTTPException(status_code=403, detail="internal service callers only")

    learner = db.execute(
        text(
            """SELECT id, tenant_id, grade_level, school_id, district_id,
                      affiliation_status
               FROM learners WHERE id = :lid"""
        ),
        {"lid": learner_id},
    ).mappings().first()
    if not learner:
        raise HTTPException(status_code=404, detail="Learner not found")
    bind_tenant(db, learner["tenant_id"])

    brain = db.execute(
        text(
            """SELECT id, version, functioning_level_profile, sensory_profile,
                      active_accommodations
               FROM brain_states WHERE learner_id = :lid
               ORDER BY version DESC LIMIT 1"""
        ),
        {"lid": learner_id},
    ).mappings().first()

    flp = safe_json_parse(brain.get("functioning_level_profile")) if brain else {}
    level = str(flp.get("level", "STANDARD"))
    sensory = safe_json_parse(brain.get("sensory_profile")) if brain else {}
    accommodations_raw = safe_json_parse(brain.get("active_accommodations"), []) if brain else []
    accommodation_labels = sorted(
        {
            str(a).strip().lower().replace(" ", "_")
            for a in (accommodations_raw if isinstance(accommodations_raw, list) else [])
        }
        & _SAFE_ACCOMMODATION_LABELS
    )

    # Curriculum-derived priorities via the SAME eligibility-filtered helper
    # the deterministic holiday planner uses. Reinforcement = closing-term
    # unmastered required objectives; prerequisites = next-unit prereqs.
    notes: list[str] = []
    today = db.execute(text("SELECT CURRENT_DATE::text AS d")).mappings().one()
    unmastered, prereqs = _holiday_curriculum_inputs(
        db, learner_id, learner, str(today["d"]), notes
    )
    reinforcement_ids = [
        str(o.get("objectiveId")) for o in unmastered if o.get("objectiveId")
    ][:40]
    prereq_skill_ids = [
        str(p.get("objectiveId")) for p in prereqs if p.get("objectiveId")
    ][:40]

    # Durable mastery: skill ids with an independent/with-support outcome —
    # functional identifiers only, never raw responses.
    mastered_ids: list[str] = []
    try:
        rows = db.execute(
            text(
                """SELECT DISTINCT skill_id FROM adaptive_mastery_evidence
                   WHERE learner_id = :lid
                     AND outcome IN ('mastered_independent', 'mastered_with_support')
                     AND skill_id IS NOT NULL
                   LIMIT 40"""
            ),
            {"lid": learner_id},
        ).mappings().all()
        mastered_ids = [str(r["skill_id"]) for r in rows]
    except Exception:
        notes.append("mastery_evidence_unavailable")

    subject_bands = {
        str(k): str(v)
        for k, v in (flp.get("subject_levels") or {}).items()
        if isinstance(k, str)
    }

    summary = {
        "learnerId": learner_id,
        "gradeTarget": learner.get("grade_level"),
        "subjectDeliveryBands": subject_bands,
        "masteredObjectiveIds": mastered_ids,
        "reinforcementObjectiveIds": reinforcement_ids,
        "prerequisiteSkillIds": prereq_skill_ids,
        "modalityPreferences": [
            m for m in (flp.get("preferred_modalities") or []) if isinstance(m, str)
        ][:6],
        "readingDemand": str(flp.get("reading_demand", "typical")),
        "responseModes": [
            m for m in (flp.get("response_modes") or []) if isinstance(m, str)
        ][:6],
        "visualSupport": bool(sensory.get("visual_support", False)),
        "audioSupport": bool(sensory.get("audio_support", False)),
        "recommendedSessionMinutes": _LEVEL_SESSION_MINUTES.get(level, 20),
        "breakSupport": "frequent" if level in ("PRE_SYMBOLIC", "NON_VERBAL", "LOW_VERBAL") else "standard",
        "workloadSensitivity": _LEVEL_WORKLOAD_SENSITIVITY.get(level, "typical"),
        "approvedAccommodationLabels": accommodation_labels,
        "profileRevisionId": f"brain:{brain['id']}:v{brain['version']}" if brain else None,
        "brainStateId": str(brain["id"]) if brain else None,
        "brainVersion": int(brain["version"]) if brain else None,
    }
    # Belt-and-braces: the closed field set is enforced at runtime too.
    assert set(summary.keys()) == PLANNING_SUMMARY_FIELDS
    return summary
