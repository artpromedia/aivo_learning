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
- the baseline measured by the approved revision's own Discovery run.
  Only unpinned legacy requests may read the latest learner projection;
- completed teacher assessments, as role-tagged informant assessments;
- the accommodations of the learner's finalised IEP.

Adult input shapes supports only; it never touches mastery (ADR 0009).
"""
from __future__ import annotations

import logging
import math
from contextlib import AbstractContextManager, nullcontext
from datetime import UTC, datetime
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


def _timestamp(value: Any) -> datetime | None:
    try:
        stamp = datetime.fromisoformat(str(value))
    except ValueError:
        return None
    return stamp if stamp.tzinfo else stamp.replace(tzinfo=UTC)


def _number(value: Any) -> bool:
    return type(value) in (int, float) and math.isfinite(value)


def _bound_baseline(db: Session, request: BrainCloneRequest) -> dict | None:
    """Follow an approved pin back to its measuring revision and finalized run.

    A synthesis may carry a measured_from_revision_id. That link does not
    confer approval: the request's own revision must be approved. Select
    only the measurement inputs, not the session's raw answers or reports.
    """
    if not request.learning_profile_revision_id or not request.tenant_id:
        return None
    row = _first(
        db,
        """SELECT m.id AS measurement_id, m.profile_version AS measurement_version,
                  m.academic_placements AS placements, s.id AS session_id, s.completed_at, s.finalized_at,
                  s.state -> 'finalizationReceipt' AS receipt, s.state -> 'estimatorShadow' AS shadow
             FROM learner_adaptive_profiles p
             JOIN learner_adaptive_profiles m
               ON m.id = COALESCE(p.measured_from_revision_id, p.id)
              AND m.learner_id = p.learner_id AND m.tenant_id = p.tenant_id
             JOIN adaptive_baseline_sessions s
               ON s.id = m.source_baseline_session_id
              AND s.learner_id = p.learner_id AND s.tenant_id = p.tenant_id
            WHERE p.learner_id = :lid AND p.tenant_id = :tid AND p.id = :rid
              AND p.profile_version = COALESCE(:version, p.profile_version)
              AND p.review_status = 'approved' AND s.finalized_at IS NOT NULL""",
        {"lid": request.learner_id, "tid": request.tenant_id, "rid": request.learning_profile_revision_id,
         "version": request.learning_profile_version},
    )
    if not row or not row.get("finalized_at"):
        return None
    completed = row.get("completed_at") or row["finalized_at"]
    if row.get("receipt") is not None:
        receipt = safe_json_parse(row["receipt"], {})
        if not isinstance(receipt, dict) or receipt.get("version") != 1:
            return None
        saved = receipt.get("response")
        if (
            not isinstance(saved, dict)
            or saved.get("learnerId") != request.learner_id
            or saved.get("sessionId") != str(row["session_id"])
            or saved.get("adaptiveProfileId") != str(row["measurement_id"])
            or saved.get("adaptiveProfileVersion") != row["measurement_version"]
            or _timestamp(saved.get("finalizedAt")) != _timestamp(row["finalized_at"])
        ):
            return None
        theta = saved.get("thetaPlacement")
        subjects = saved.get("subjectThetas") or {}
        if not isinstance(subjects, dict) or not all(_number(n) for n in subjects.values()):
            return None
    else:
        # Linked historical sessions: use only the estimator that served,
        # never substitute the shadow comparison or earlier placements.
        shadow = safe_json_parse(row.get("shadow"), {})
        mode = shadow.get("servingEstimator") if isinstance(shadow, dict) else None
        estimate = shadow.get(mode) if mode in ("sgd", "posterior") else None
        theta = estimate.get("theta") if isinstance(estimate, dict) else None
        subjects = {}
        placements = safe_json_parse(row.get("placements"), {})
        for key, placement in placements.items() if isinstance(placements, dict) else ():
            if not isinstance(placement, dict) or placement.get("source") != "baseline":
                continue
            m = placement.get("measurement")
            if isinstance(m, dict) and m.get("basis") == "estimated" and _number(m.get("theta")):
                # Mirror the 0.1 compatibility projection (JavaScript Math.round).
                subjects[key] = math.floor(m["theta"] * 10 + 0.5) / 10
    if not _number(theta) and not subjects:
        return None
    return {"theta": theta if _number(theta) else None, "subjectThetas": subjects, "completedAt": str(completed)}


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

    pinned = request.learning_profile_revision_id is not None or request.learning_profile_version is not None
    if not pinned and not request.discovery_results:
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

    if pinned and request.baseline_placement is None:
        request.baseline_placement = _bound_baseline(db, request)
        if request.baseline_placement is not None:
            loaded.append("baseline")
    elif request.baseline_placement is None:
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
