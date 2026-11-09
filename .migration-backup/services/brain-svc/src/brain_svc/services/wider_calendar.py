"""IX03 — the SCHOOL / DISTRICT calendars that can govern a classroom.

The reads behind the import rule (``lms_calendar_import.select_wider_calendar``),
in one place for every caller that asks "which wider calendar governs this
classroom?":

  * the LMS import's yield decision (``routes/pacing.py``
    ``import_lms_calendar``) — whether a course calendar publishes or hands
    the classroom back to a school/district calendar with terms;
  * the shared dates of a CLASSROOM-assigned syllabus
    (``unit_pacing.resolve_version_calendar``) — so a classroom the import
    handed to a district is laid on that same district's terms.

A classroom's districts are its LIVE learners' districts (the membership rule
``calendar_resolution.effective_calendar_candidates`` uses for DISTRICT
calendars), never "the one district every learner of the school shares": a
school's learners may span districts, and rostered learners may carry no
``school_id``. Tenant-guarded throughout.
"""

from __future__ import annotations

from typing import Any

from sqlalchemy import text

from brain_svc.services.lms_calendar_import import select_wider_calendar


def classroom_district_ids(db: Any, tenant_id: str, classroom_id: str) -> list[str]:
    """District ids of the classroom's live learners, sorted (the membership
    rule ``effective_calendar_candidates`` uses for DISTRICT calendars)."""
    rows = (
        db.execute(
            text(
                """SELECT DISTINCT l.district_id
                   FROM classroom_enrollments e
                   JOIN learners l ON l.id = e.learner_id
                   WHERE e.classroom_id = CAST(:cid AS uuid)
                     AND e.removed_at IS NULL
                     AND l.tenant_id = CAST(:tid AS uuid)
                     AND l.district_id IS NOT NULL
                   ORDER BY l.district_id"""
            ),
            {"cid": classroom_id, "tid": tenant_id},
        )
        .mappings()
        .all()
    )
    return [str(r["district_id"]) for r in rows]


def wider_calendar_rows(
    db: Any, tenant_id: str, school_id: str, district_ids: list[str]
) -> list[dict]:
    """Every SCHOOL (the classroom's school) and DISTRICT (its live
    learners' districts) calendar row, newest first, with ``term_count`` —
    ``select_wider_calendar`` applies the newest-per-scope rule."""
    rows = (
        db.execute(
            text(
                """SELECT c.id, c.scope_type, c.scope_id, c.timezone, c.created_at,
                          (SELECT count(*) FROM school_calendar_terms t
                            WHERE t.calendar_id = c.id) AS term_count
                   FROM school_calendars c
                   WHERE c.tenant_id = CAST(:tid AS uuid)
                     AND (
                           (c.scope_type = 'SCHOOL' AND c.scope_id = :school_id)
                        OR (c.scope_type = 'DISTRICT'
                            AND c.scope_id = ANY(CAST(:dids AS text[])))
                     )
                   ORDER BY c.created_at DESC"""
            ),
            {"tid": tenant_id, "school_id": school_id, "dids": district_ids},
        )
        .mappings()
        .all()
    )
    return [dict(r) for r in rows]


def classroom_wider_calendar(
    db: Any, tenant_id: str, school_id: str, district_ids: list[str]
) -> dict | None:
    """The SCHOOL/DISTRICT calendar row that governs a classroom of
    ``school_id`` whose live learners are in ``district_ids`` — the import
    rule (``select_wider_calendar``), or None when no wider calendar has
    terms."""
    return select_wider_calendar(wider_calendar_rows(db, tenant_id, school_id, district_ids))
