"""Hierarchical academic-calendar resolution (syllabus-sync WS8, Slice 5).

Migration 0241 widened ``school_calendars`` to four scopes — DISTRICT,
SCHOOL, CLASSROOM, LEARNER — so a district publishes ONE calendar that
every learner inherits, while a school, classroom, or parent can still
override it lower in the hierarchy. Precedence is fixed:

    LEARNER > CLASSROOM > SCHOOL > DISTRICT

The most specific scope that has a calendar wins outright (calendars do
not merge — a learner-scoped calendar fully replaces the district one, so
families keep authority over their own dates). Within one scope the newest
row wins: calendars are append-only, the latest row is current.

Membership is tenant-guarded in SQL: a calendar can only apply to learners
of its own tenant, and scope membership comes from the learner row
(school_id, district_id) and live classroom enrollments — never from
colour, naming, or any UI-derived signal.
"""

from __future__ import annotations

import logging
from typing import Any

from sqlalchemy import text

logger = logging.getLogger("brain-svc.calendar-resolution")

CALENDAR_SCOPE_PRECEDENCE = ("LEARNER", "CLASSROOM", "SCHOOL", "DISTRICT")


def select_effective_calendar(rows: list[dict] | None) -> dict | None:
    """Pure precedence pick: the newest calendar of the most specific scope.

    ``rows`` must be newest-first (the SQL orders ``created_at DESC``).
    Rows without a ``scope_type`` (pre-0241 shape, e.g. legacy fixtures)
    are treated as learner-scoped — exactly what they were.
    """
    if not rows:
        return None
    for scope in CALENDAR_SCOPE_PRECEDENCE:
        for row in rows:
            row_scope = str(row.get("scope_type") or "LEARNER").upper()
            if row_scope == scope:
                return dict(row)
    return None


def effective_calendar_candidates(db: Any, learner_id: str) -> list[dict]:
    """Every calendar row that could govern this learner, newest first.

    One query: scope membership is resolved against the learner row and
    live classroom enrollments, tenant-guarded so another tenant's
    calendar can never match.
    """
    rows = (
        db.execute(
            text(
                """SELECT c.id, c.scope_type, c.scope_id, c.learner_id, c.name,
                          c.academic_year, c.timezone, c.created_at
                   FROM school_calendars c
                   JOIN learners l ON l.id = CAST(:lid AS uuid)
                   WHERE c.tenant_id = l.tenant_id
                     AND (
                           (c.scope_type = 'LEARNER' AND c.learner_id = l.id)
                        OR (c.scope_type = 'CLASSROOM' AND c.scope_id IN (
                               SELECT e.classroom_id::text
                               FROM classroom_enrollments e
                               WHERE e.learner_id = l.id AND e.removed_at IS NULL))
                        OR (c.scope_type = 'SCHOOL'
                            AND l.school_id IS NOT NULL
                            AND c.scope_id = l.school_id::text)
                        OR (c.scope_type = 'DISTRICT'
                            AND l.district_id IS NOT NULL
                            AND c.scope_id = l.district_id)
                     )
                   ORDER BY c.created_at DESC"""
            ),
            {"lid": learner_id},
        )
        .mappings()
        .all()
    )
    return [dict(r) for r in rows]


def resolve_effective_calendar_row(db: Any, learner_id: str) -> dict | None:
    """The calendar row that governs this learner today, with its scope
    provenance — or None when no calendar exists at any level."""
    return select_effective_calendar(effective_calendar_candidates(db, learner_id))
