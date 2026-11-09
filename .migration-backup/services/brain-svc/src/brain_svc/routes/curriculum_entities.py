"""Curriculum entity lookup APIs (GL-A4-4 remainder — WS3 entity depth).

The curriculum-alignment domain (ADR 0043: sources → versions → units →
objectives → validated standards) has been the canonical model since
migration 0180, and the context resolver already consumes it internally —
but nothing SERVED the hierarchy, so lessons, baselines and reports could
not query "which course is this, which unit, which objective, mapped to
which standards, from which authority" with a version pin.

These read-only endpoints serve exactly the modeled tables — no duplicate
model, no re-derivation:

  GET /versions/{version_id}                full course/version detail + units
  GET /versions/{version_id}/standards      the version's validated standard set
  GET /units/{unit_id}                      unit + its objectives (+standards)
  GET /objectives/{objective_id}            objective + standards + skill refs

Truth rules:
  * Every response carries the EXACT version pin (id, versionNumber,
    lifecycle status, supersedes lineage) and the source authority block
    (authorityType/Name/Ref, sourceType, verificationStatus, licensing) —
    jurisdiction provenance is the verified authority, never a guess.
  * Lifecycle state is served as stored. Consumers deciding what may
    TEACH must check `status == "PUBLISHED"` — the API never hides
    draft/superseded rows behind a published mask, and `servable` makes
    the distinction explicit rather than implied.
  * Standards are served with their real `validationStatus`; the
    `validated` flag is true only for catalogue-confirmed codes. Nothing
    unvalidated is ever folded into the validated set.
  * Skill references are served as REFERENCES ({graph, skillId}) — the
    skill/misconception catalogue itself is curriculum-svc's model and is
    not duplicated here.
  * Tenant guard: platform rows (tenant_id NULL) are readable by any
    authenticated principal; tenant rows only by the same tenant (or
    admin/service). Unknown ids are 404 — never an empty 200 that could
    read as "no such curriculum content exists".
"""

from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from brain_svc.auth import AuthClaims, require_auth
from brain_svc.models.database import get_db
from brain_svc.services.access_control import safe_json_parse

logger = logging.getLogger("brain-svc.curriculum-entities")

router = APIRouter()

# Lifecycle states whose content may be resolved/taught (immutable rows).
SERVABLE_VERSION_STATUSES = ("PUBLISHED",)


def _verify_tenant_scope(auth: AuthClaims, tenant_id: Any) -> None:
    """Platform rows (tenant NULL) are readable by any authenticated
    principal; tenant rows only by that tenant, admins, or services."""
    if auth.role in ("admin", "service", "PLATFORM_ADMIN"):
        return
    if tenant_id is None:
        return
    if auth.tenant_id is not None and str(tenant_id) == str(auth.tenant_id):
        return
    raise HTTPException(status_code=403, detail="Not authorized for this tenant's curriculum")


def _version_row(db: Session, version_id: str) -> dict:
    row = (
        db.execute(
            text(
                """SELECT v.id, v.tenant_id, v.title, v.subject, v.grade_level,
                          v.grade_level_high, v.academic_year, v.term, v.term_count,
                          v.course_code, v.course_name, v.status, v.version_number,
                          v.effective_from, v.effective_to, v.published_at,
                          v.supersedes_version_id, v.change_summary, v.created_at,
                          s.id AS source_id, s.authority_type, s.authority_name,
                          s.authority_ref, s.source_type, s.source_url, s.licensing,
                          s.verification_status, s.verified_at
                   FROM curriculum_versions v
                   LEFT JOIN curriculum_sources s ON s.id = v.source_id
                   WHERE v.id = :vid"""
            ),
            {"vid": version_id},
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Curriculum version not found")
    return dict(row)


def _version_pin(v: dict) -> dict:
    """The exact-version provenance pin every response carries."""
    return {
        "curriculumVersionId": str(v["id"]),
        "versionNumber": v["version_number"],
        "status": v["status"],
        "servable": v["status"] in SERVABLE_VERSION_STATUSES,
        "supersedesVersionId": str(v["supersedes_version_id"]) if v["supersedes_version_id"] else None,
        "publishedAt": v["published_at"].isoformat() if v.get("published_at") else None,
    }


def _source_block(v: dict) -> dict | None:
    """Jurisdiction/authority provenance from the verified source registry."""
    if not v.get("source_id"):
        return None
    return {
        "sourceId": str(v["source_id"]),
        "authorityType": v["authority_type"],
        "authorityName": v["authority_name"],
        "authorityRef": v["authority_ref"],
        "sourceType": v["source_type"],
        "sourceUrl": v["source_url"],
        "licensing": safe_json_parse(v.get("licensing"), {}),
        "verificationStatus": v["verification_status"],
        "verifiedAt": v["verified_at"].isoformat() if v.get("verified_at") else None,
    }


def _course_block(v: dict) -> dict:
    return {
        "courseCode": v["course_code"],
        "courseName": v["course_name"],
        "title": v["title"],
        "subject": v["subject"],
        "gradeLevel": v["grade_level"],
        "gradeLevelHigh": v["grade_level_high"],
        "academicYear": v["academic_year"],
        "term": v["term"],
        "termCount": v["term_count"],
        "effectiveFrom": str(v["effective_from"]) if v.get("effective_from") else None,
        "effectiveTo": str(v["effective_to"]) if v.get("effective_to") else None,
        "changeSummary": v.get("change_summary"),
    }


def _standards_for_objectives(db: Session, objective_ids: list[str]) -> dict[str, list[dict]]:
    """All standard rows per objective — real validationStatus served, the
    `validated` flag true only for catalogue-confirmed codes."""
    if not objective_ids:
        return {}
    rows = (
        db.execute(
            text(
                """SELECT objective_id, standard_code, framework, validation_status
                   FROM curriculum_objective_standards
                   WHERE objective_id = ANY(:oids)
                   ORDER BY standard_code ASC"""
            ),
            {"oids": objective_ids},
        )
        .mappings()
        .all()
    )
    out: dict[str, list[dict]] = {}
    for r in rows:
        out.setdefault(str(r["objective_id"]), []).append(
            {
                "standardCode": r["standard_code"],
                "framework": r["framework"],
                "validationStatus": r["validation_status"],
                "validated": r["validation_status"] == "valid",
            }
        )
    return out


def _objective_dict(o: dict, standards: list[dict]) -> dict:
    return {
        "objectiveId": str(o["id"]),
        "unitId": str(o["unit_id"]),
        "orderIndex": o["order_index"],
        "objectiveText": o["objective_text"],
        "cognitiveLevel": o["cognitive_level"],
        "requirement": o["requirement"],
        "confidence": o["confidence"],
        # References into the skill graph — the graph itself is
        # curriculum-svc's model; served as refs, never duplicated.
        "skillRefs": safe_json_parse(o.get("skill_refs"), []),
        "standards": standards,
    }


@router.get("/versions/{version_id}")
def get_version(
    version_id: str,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
) -> dict:
    """Full course/version detail: course facts, lifecycle, source authority
    (jurisdiction provenance), supersession lineage, and ordered units with
    their source anchors."""
    v = _version_row(db, version_id)
    _verify_tenant_scope(auth, v["tenant_id"])

    units = (
        db.execute(
            text(
                """SELECT id, term_number, order_index, title, duration_weeks,
                          topics, vocabulary, pacing_start, pacing_end,
                          confidence, source_anchor
                   FROM curriculum_version_units
                   WHERE version_id = :vid
                   ORDER BY term_number ASC, order_index ASC"""
            ),
            {"vid": version_id},
        )
        .mappings()
        .all()
    )
    superseded_by = (
        db.execute(
            text("SELECT id FROM curriculum_versions WHERE supersedes_version_id = :vid"),
            {"vid": version_id},
        )
        .mappings()
        .first()
    )
    return {
        **_version_pin(v),
        "supersededByVersionId": str(superseded_by["id"]) if superseded_by else None,
        "course": _course_block(v),
        "source": _source_block(v),
        "units": [
            {
                "unitId": str(u["id"]),
                "termNumber": u["term_number"],
                "orderIndex": u["order_index"],
                "title": u["title"],
                "durationWeeks": u["duration_weeks"],
                "topics": safe_json_parse(u.get("topics"), []),
                "vocabulary": safe_json_parse(u.get("vocabulary"), []),
                "pacingStart": str(u["pacing_start"]) if u.get("pacing_start") else None,
                "pacingEnd": str(u["pacing_end"]) if u.get("pacing_end") else None,
                "confidence": u["confidence"],
                "sourceAnchor": safe_json_parse(u.get("source_anchor"), {}),
            }
            for u in units
        ],
    }


@router.get("/versions/{version_id}/standards")
def get_version_standards(
    version_id: str,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
) -> dict:
    """The version's standard set, grouped by code with objective counts —
    the reverse index reports need ("which objectives claim CCSS.4.NF.A.1
    in THIS version"). Validated and unvalidated codes are reported in
    separate lists; they are never merged."""
    v = _version_row(db, version_id)
    _verify_tenant_scope(auth, v["tenant_id"])
    rows = (
        db.execute(
            text(
                """SELECT s.standard_code, s.framework, s.validation_status,
                          COUNT(*) AS objective_count
                   FROM curriculum_objective_standards s
                   JOIN curriculum_unit_objectives o ON o.id = s.objective_id
                   JOIN curriculum_version_units u ON u.id = o.unit_id
                   WHERE u.version_id = :vid
                   GROUP BY s.standard_code, s.framework, s.validation_status
                   ORDER BY s.standard_code ASC"""
            ),
            {"vid": version_id},
        )
        .mappings()
        .all()
    )
    validated: list[dict] = []
    unvalidated: list[dict] = []
    for r in rows:
        entry = {
            "standardCode": r["standard_code"],
            "framework": r["framework"],
            "validationStatus": r["validation_status"],
            "objectiveCount": int(r["objective_count"]),
        }
        (validated if r["validation_status"] == "valid" else unvalidated).append(entry)
    return {
        **_version_pin(v),
        "source": _source_block(v),
        "validatedStandards": validated,
        "unvalidatedStandards": unvalidated,
    }


@router.get("/units/{unit_id}")
def get_unit(
    unit_id: str,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
) -> dict:
    """Unit detail with its ordered objectives (standards + skill refs),
    pinned to its exact version + source authority."""
    u = (
        db.execute(
            text(
                """SELECT id, version_id, term_number, order_index, title,
                          duration_weeks, topics, vocabulary, pacing_start,
                          pacing_end, confidence, source_anchor
                   FROM curriculum_version_units WHERE id = :uid"""
            ),
            {"uid": unit_id},
        )
        .mappings()
        .first()
    )
    if not u:
        raise HTTPException(status_code=404, detail="Curriculum unit not found")
    v = _version_row(db, str(u["version_id"]))
    _verify_tenant_scope(auth, v["tenant_id"])

    objectives = (
        db.execute(
            text(
                """SELECT id, unit_id, order_index, objective_text, requirement,
                          cognitive_level, confidence, skill_refs
                   FROM curriculum_unit_objectives
                   WHERE unit_id = :uid
                   ORDER BY order_index ASC"""
            ),
            {"uid": unit_id},
        )
        .mappings()
        .all()
    )
    standards_by_objective = _standards_for_objectives(db, [str(o["id"]) for o in objectives])
    return {
        **_version_pin(v),
        "source": _source_block(v),
        "unit": {
            "unitId": str(u["id"]),
            "termNumber": u["term_number"],
            "orderIndex": u["order_index"],
            "title": u["title"],
            "durationWeeks": u["duration_weeks"],
            "topics": safe_json_parse(u.get("topics"), []),
            "vocabulary": safe_json_parse(u.get("vocabulary"), []),
            "pacingStart": str(u["pacing_start"]) if u.get("pacing_start") else None,
            "pacingEnd": str(u["pacing_end"]) if u.get("pacing_end") else None,
            "confidence": u["confidence"],
            "sourceAnchor": safe_json_parse(u.get("source_anchor"), {}),
        },
        "objectives": [
            _objective_dict(dict(o), standards_by_objective.get(str(o["id"]), []))
            for o in objectives
        ],
    }


@router.get("/objectives/{objective_id}")
def get_objective(
    objective_id: str,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
) -> dict:
    """One objective with its standards (real validation states) and skill
    refs, pinned to its exact unit, version and source authority."""
    o = (
        db.execute(
            text(
                """SELECT o.id, o.unit_id, o.order_index, o.objective_text,
                          o.requirement, o.cognitive_level, o.confidence,
                          o.skill_refs, u.version_id, u.title AS unit_title
                   FROM curriculum_unit_objectives o
                   JOIN curriculum_version_units u ON u.id = o.unit_id
                   WHERE o.id = :oid"""
            ),
            {"oid": objective_id},
        )
        .mappings()
        .first()
    )
    if not o:
        raise HTTPException(status_code=404, detail="Curriculum objective not found")
    v = _version_row(db, str(o["version_id"]))
    _verify_tenant_scope(auth, v["tenant_id"])
    standards = _standards_for_objectives(db, [str(o["id"])]).get(str(o["id"]), [])
    return {
        **_version_pin(v),
        "source": _source_block(v),
        "unitTitle": o["unit_title"],
        "objective": _objective_dict(dict(o), standards),
    }
