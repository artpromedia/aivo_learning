"""J4: the evidence a Virtual Brain build reads, loaded server-side.

The clone route and the clone job worker both build a `BrainCloneRequest`.
The worker used to send only the learner, tenant and approved-revision pin,
so every production brain was built from a STANDARD template with no parent
assessment, no baseline, no teacher input and no IEP supports. Both paths now
call `hydrate_clone_request`, which fills every input the caller did not
supply:

- `learners.functioning_level` (an IEP's recommended level when the learner
  row still says STANDARD);
- the completed parent assessment;
- the baseline: `learner_profiles` theta and per-subject results, plus the
  legacy discovery adventure attempt when one exists;
- completed teacher assessments, as role-tagged informant assessments;
- the accommodations of the learner's finalised IEP.

Adult input shapes supports only; it never touches mastery (ADR 0009).
"""
from __future__ import annotations

import logging
from contextlib import AbstractContextManager, nullcontext
from typing import Any

from sqlalchemy import text
from sqlalchemy.orm import Session

from brain_svc.models.schemas import (
    BrainCloneRequest,
    DiscoveryResults,
    InformantAssessmentData,
    ParentAssessmentData,
)
from brain_svc.services.access_control import safe_json_parse

logger = logging.getLogger("brain-svc.clone_inputs")


def _list(value: Any) -> list:
    parsed = safe_json_parse(value, [])
    return parsed if isinstance(parsed, list) else []


def _strings(value: Any) -> list[str]:
    return [v.strip() for v in _list(value) if isinstance(v, str) and v.strip()]


def _first(db: Session, sql: str, params: dict) -> Any:
    row = db.execute(text(sql), params).mappings().first()
    return row if isinstance(row, dict) or hasattr(row, "get") else None


def hydrate_clone_request(db: Session, request: BrainCloneRequest) -> list[str]:
    """Fill the request's missing evidence in place. Returns the sources loaded."""
    loaded: list[str] = []
    lid = request.learner_id

    learner = _first(db, "SELECT tenant_id, functioning_level FROM learners WHERE id = :lid", {"lid": lid})
    if learner:
        if not request.tenant_id and learner.get("tenant_id"):
            request.tenant_id = str(learner["tenant_id"])
        if (not request.functioning_level or request.functioning_level == "STANDARD") and learner.get("functioning_level"):
            request.functioning_level = str(learner["functioning_level"])
            if request.functioning_level != "STANDARD":
                loaded.append("learner_functioning_level")

    if not request.parent_assessment_data:
        pa = _first(
            db,
            """SELECT * FROM parent_assessments WHERE learner_id = :lid
               AND completed_at IS NOT NULL ORDER BY created_at DESC LIMIT 1""",
            {"lid": lid},
        )
        if pa:
            request.parent_assessment_id = str(pa["id"])
            responses = safe_json_parse(pa.get("responses"), {})
            request.parent_assessment_data = ParentAssessmentData(
                communicationMode=pa.get("communication_mode"),
                deviceInteraction=pa.get("device_interaction"),
                responseMethod=pa.get("response_method"),
                attentionSpan=pa.get("attention_span"),
                diagnoses=_list(pa.get("diagnoses")),
                responses=responses if isinstance(responses, dict) else {},
            )
            loaded.append("parent_assessment")

    if not request.discovery_results:
        attempt = _first(
            db,
            """SELECT id, domain_scores, metadata FROM assessment_attempts
               WHERE learner_id = :lid AND type = 'discovery_adventure' AND status = 'COMPLETED'
               ORDER BY created_at DESC LIMIT 1""",
            {"lid": lid},
        )
        if attempt:
            request.assessment_id = str(attempt["id"])
            meta = safe_json_parse(attempt.get("metadata"), {}) or {}
            request.discovery_results = DiscoveryResults(
                chapterResults=meta.get("chapterResults", []),
                totalCorrect=meta.get("totalCorrect", 0),
                totalAttempts=meta.get("totalAttempts", 0),
                xpEarned=meta.get("xpEarned", 0),
                responseLatencies=meta.get("responseLatencies", []),
            )
            loaded.append("discovery_adventure")

    if request.baseline_placement is None:
        profile = _first(
            db,
            """SELECT theta_placement, subject_thetas, baseline_completed_at
               FROM learner_profiles WHERE learner_id = :lid LIMIT 1""",
            {"lid": lid},
        )
        if profile and profile.get("baseline_completed_at") is not None:
            subjects = safe_json_parse(profile.get("subject_thetas"), {}) or {}
            request.baseline_placement = {
                "theta": profile.get("theta_placement"),
                "subjectThetas": subjects if isinstance(subjects, dict) else {},
                "completedAt": str(profile.get("baseline_completed_at")),
            }
            loaded.append("baseline")

    if not request.informant_assessments:
        rows = db.execute(
            text(
                """SELECT id, submitted_by, teacher_role, strengths, challenges, accommodations, observations
                   FROM teacher_assessments WHERE learner_id = :lid AND completed_at IS NOT NULL
                   ORDER BY created_at DESC LIMIT 5"""
            ),
            {"lid": lid},
        ).mappings().all()
        informants = [
            InformantAssessmentData(
                role="teacher",
                contributor_id=str(row["submitted_by"]) if row.get("submitted_by") else None,
                relationship=row.get("teacher_role"),
                strengths=_strings(row.get("strengths")),
                challenges=_strings(row.get("challenges")),
                accommodations=_strings(row.get("accommodations")),
                observations=row.get("observations"),
                source_assessment_id=str(row["id"]),
            )
            for row in (rows if isinstance(rows, list) else [])
            if hasattr(row, "get")
        ]
        if informants:
            request.informant_assessments = informants
            loaded.append("teacher_assessments")

    if not request.iep_accommodations:
        canonical_loaded = False
        try:
            ctx: AbstractContextManager[Any]
            if hasattr(db, "begin_nested"):
                ctx = db.begin_nested()
            else:
                ctx = nullcontext()
            with ctx:
                canonical_plan = _first(
                    db,
                    """SELECT p.id AS plan_id, v.id AS version_id
                       FROM sped_iep_plans p
                       JOIN sped_iep_versions v ON v.plan_id = p.id
                       WHERE p.learner_id = :lid
                         AND p.lifecycle_state IN ('active', 'finalised', 'approved')
                         AND v.state IN ('active', 'in_force', 'approved', 'finalised')
                       ORDER BY v.version_number DESC, v.updated_at DESC
                       LIMIT 1""",
                    {"lid": lid},
                )
                if canonical_plan and canonical_plan.get("version_id"):
                    accom_rows = db.execute(
                        text(
                            """SELECT name FROM sped_accommodations
                               WHERE version_id = :vid AND learner_id = :lid
                               ORDER BY created_at ASC"""
                        ),
                        {"vid": str(canonical_plan["version_id"]), "lid": lid},
                    ).mappings().all()
                    canonical_accoms = [
                        str(r["name"]).strip()
                        for r in (accom_rows if isinstance(accom_rows, list) else [])
                        if hasattr(r, "get") and r.get("name")
                    ]
                    request.iep_profile_id = str(canonical_plan["plan_id"])
                    request.iep_accommodations = canonical_accoms
                    loaded.append("iep_profile")
                    canonical_loaded = True
        except Exception:
            logger.warning(
                "clone_inputs: canonical IEP read failed for learner %s",
                lid,
                exc_info=True,
            )
            loaded.append("iep_unavailable")

        if not canonical_loaded:
            try:
                legacy_ctx: AbstractContextManager[Any]
                if hasattr(db, "begin_nested"):
                    legacy_ctx = db.begin_nested()
                else:
                    legacy_ctx = nullcontext()
                with legacy_ctx:
                    iep = _first(
                        db,
                        """SELECT id, accommodations, recommended_functioning_level FROM iep_profiles
                           WHERE learner_id = :lid AND lifecycle_state = 'finalised'
                           ORDER BY updated_at DESC LIMIT 1""",
                        {"lid": lid},
                    )
                    if iep:
                        request.iep_profile_id = str(iep["id"])
                        request.iep_accommodations = _strings(iep.get("accommodations"))
                        recommended = iep.get("recommended_functioning_level")
                        if recommended and (
                            not request.functioning_level or request.functioning_level == "STANDARD"
                        ):
                            request.functioning_level = str(recommended)
                        loaded.append("iep_profile")
            except Exception:
                logger.warning(
                    "clone_inputs: legacy iep_profiles read failed for learner %s",
                    lid,
                    exc_info=True,
                )
                if "iep_unavailable" not in loaded:
                    loaded.append("iep_unavailable")

    if not request.interest_signals:
        rows = db.execute(
            text(
                """SELECT DISTINCT slug FROM learner_interest_signals
                   WHERE learner_id = :lid AND polarity > 0 ORDER BY slug LIMIT 12"""
            ),
            {"lid": lid},
        ).mappings().all()
        request.interest_signals = [str(r["slug"]) for r in rows if r.get("slug")]
        if request.interest_signals:
            loaded.append("interest_signals")

    return loaded
