"""Hierarchical academic-calendar resolution (syllabus-sync WS8, Slice 5;
effective-calendar rule BX08 item 6).

Migration 0241 widened ``school_calendars`` to four scopes — DISTRICT,
SCHOOL, CLASSROOM, LEARNER — so a district publishes ONE calendar that
every learner inherits, while a school, classroom, or parent can still
override it lower in the hierarchy. Precedence is fixed:

    LEARNER > CLASSROOM > SCHOOL > DISTRICT

Within one scope the newest row wins: calendars are append-only, the latest
row is current.

BX08 (contract A.3) — the EFFECTIVE calendar rule:

  * **terms + timezone** come from the most specific governing calendar that
    HAS terms (:func:`select_term_calendar`); when no governing calendar has
    terms, the most specific calendar overall supplies the timezone (the
    pre-BX08 behavior, :func:`select_effective_calendar`);
  * **breaks** are the UNION across the newest calendar of every governing
    scope (:func:`newest_per_scope`).

So a family learning period — a term-less LEARNER calendar holding only the
family's break — ADDS break days to the learner's year and never replaces
the district's terms or timezone. A learner calendar WITH terms (a family's
own school year) still replaces the district's terms outright, exactly as
before.

Membership is tenant-guarded in SQL: a calendar can only apply to learners
of its own tenant, and scope membership comes from the learner row
(school_id, district_id) and live classroom enrollments — never from
colour, naming, or any UI-derived signal.
"""

from __future__ import annotations

import logging
from datetime import date, timedelta
from typing import Any

from sqlalchemy import text

logger = logging.getLogger("brain-svc.calendar-resolution")

CALENDAR_SCOPE_PRECEDENCE = ("LEARNER", "CLASSROOM", "SCHOOL", "DISTRICT")

#: Fallback timezone when no governing calendar exists (contract §0.2;
#: mirrors curriculum_resolver.DEFAULT_CALENDAR_TZ and the column default).
DEFAULT_CALENDAR_TZ = "America/Chicago"

#: Upper bound for the first-school-day walk (a malformed calendar can never
#: spin it forever).
_FIRST_SCHOOL_DAY_MAX_STEPS = 400


def _scope_of(row: dict) -> str:
    # Rows without a ``scope_type`` (pre-0241 shape, e.g. legacy fixtures)
    # are treated as learner-scoped — exactly what they were.
    return str(row.get("scope_type") or "LEARNER").upper()


def _term_count(row: dict) -> int:
    try:
        return int(row.get("term_count") or 0)
    except (TypeError, ValueError):
        return 0


def select_effective_calendar(rows: list[dict] | None) -> dict | None:
    """Pure precedence pick: the newest calendar of the most specific scope.

    ``rows`` must be newest-first (the SQL orders ``created_at DESC``).
    """
    if not rows:
        return None
    for scope in CALENDAR_SCOPE_PRECEDENCE:
        for row in rows:
            if _scope_of(row) == scope:
                return dict(row)
    return None


def newest_per_scope(rows: list[dict] | None) -> list[dict]:
    """Pure: the newest row per governing scope ``(scope_type, scope_id)``
    (rows are newest-first, so the first row seen per scope wins). A learner
    in two classrooms keeps one calendar per classroom."""
    out: list[dict] = []
    seen: set[tuple[str, str]] = set()
    for row in rows or []:
        scope = _scope_of(row)
        sid = str(row.get("scope_id") or row.get("learner_id") or "")
        key = (scope, sid)
        if key in seen:
            continue
        seen.add(key)
        out.append(dict(row))
    return out


def select_term_calendar(rows: list[dict] | None) -> dict | None:
    """Pure: the calendar whose TERMS govern — the most specific scope whose
    current (newest-per-scope) calendar has ``term_count > 0``, newest first
    within that scope. When no governing calendar has terms the most specific
    calendar overall (:func:`select_effective_calendar`) is returned, so its
    timezone still applies. Rows without ``term_count`` (fakes, legacy) count
    as term-less."""
    if not rows:
        return None
    current = newest_per_scope(rows)
    for scope in CALENDAR_SCOPE_PRECEDENCE:
        for row in current:
            if _scope_of(row) == scope and _term_count(row) > 0:
                return dict(row)
    return select_effective_calendar(rows)


def effective_calendar_candidates(db: Any, learner_id: str) -> list[dict]:
    """Every calendar row that could govern this learner, newest first, each
    with its ``term_count``.

    One query: scope membership is resolved against the learner row and
    live classroom enrollments, tenant-guarded so another tenant's
    calendar can never match.
    """
    rows = (
        db.execute(
            text(
                """SELECT c.id, c.scope_type, c.scope_id, c.learner_id, c.name,
                          c.academic_year, c.timezone, c.created_at,
                          (SELECT count(*) FROM school_calendar_terms t
                            WHERE t.calendar_id = c.id) AS term_count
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
    """The calendar row whose TERMS govern this learner (BX08: the most
    specific calendar WITH terms, else the most specific calendar overall),
    with its scope provenance — or None when no calendar exists at any level.
    Callers that need the learner's breaks use :func:`resolve_effective_calendar`
    (the union), never this row's breaks alone."""
    return select_term_calendar(effective_calendar_candidates(db, learner_id))


def _iso(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, date):
        return value.isoformat()
    s = str(value).strip()
    return s[:10] if s else None


def _parse(value: Any) -> date | None:
    s = _iso(value)
    if not s:
        return None
    try:
        return date.fromisoformat(s)
    except ValueError:
        return None


def _calendar_terms(db: Any, calendar_id: str) -> list[dict]:
    rows = (
        db.execute(
            text(
                """SELECT term_number, title, start_date, end_date
                   FROM school_calendar_terms
                   WHERE calendar_id = CAST(:cid AS uuid)
                   ORDER BY start_date ASC, term_number ASC"""
            ),
            {"cid": calendar_id},
        )
        .mappings()
        .all()
    )
    out: list[dict] = []
    for r in rows:
        start, end = _iso(r.get("start_date")), _iso(r.get("end_date"))
        if not start or not end:
            continue
        out.append(
            {
                "term_number": r.get("term_number"),
                "title": r.get("title"),
                "start_date": start,
                "end_date": end,
            }
        )
    return out


def _union_breaks(db: Any, calendars: list[dict]) -> list[dict]:
    ids = [str(c["id"]) for c in calendars if c.get("id")]
    if not ids:
        return []
    scope_by_id = {str(c["id"]): _scope_of(c) for c in calendars if c.get("id")}
    rows = (
        db.execute(
            text(
                """SELECT id, calendar_id, kind, name, start_date, end_date
                   FROM school_calendar_breaks
                   WHERE calendar_id = ANY(CAST(:ids AS uuid[]))
                   ORDER BY start_date ASC"""
            ),
            {"ids": ids},
        )
        .mappings()
        .all()
    )
    out: list[dict] = []
    seen: set[tuple[str, str, str, str]] = set()
    for r in rows:
        start, end = _iso(r.get("start_date")), _iso(r.get("end_date"))
        if not start or not end:
            continue
        kind = str(r.get("kind") or "break")
        name = str(r.get("name") or "")
        key = (start, end, kind, name)
        if key in seen:
            continue
        seen.add(key)
        cid = str(r.get("calendar_id") or "")
        out.append(
            {
                "id": str(r["id"]) if r.get("id") else None,
                "calendar_id": cid or None,
                "scope_type": scope_by_id.get(cid),
                "kind": kind,
                "name": r.get("name"),
                "start_date": start,
                "end_date": end,
            }
        )
    out.sort(key=lambda b: (b["start_date"], b["end_date"]))
    return out


def build_effective_calendar(
    candidates: list[dict],
    *,
    terms: list[dict],
    breaks: list[dict],
) -> dict | None:
    """Pure assembly of the effective-calendar payload from the governing
    candidates (newest first) plus the term calendar's terms and the union
    breaks — the shape :func:`resolve_effective_calendar` returns."""
    term_cal = select_term_calendar(candidates)
    if term_cal is None:
        return None
    current = newest_per_scope(candidates)
    tz = str(term_cal.get("timezone") or "").strip() or DEFAULT_CALENDAR_TZ
    return {
        "calendarId": str(term_cal["id"]) if term_cal.get("id") else None,
        "scope": {
            "type": _scope_of(term_cal),
            "id": str(term_cal.get("scope_id") or term_cal.get("learner_id") or "") or None,
        },
        "timezone": tz,
        "academicYear": term_cal.get("academic_year"),
        "terms": list(terms),
        "breaks": list(breaks),
        "breakCalendarIds": [str(c["id"]) for c in current if c.get("id")],
    }


def resolve_effective_calendar(db: Any, learner_id: str) -> dict | None:
    """The learner's effective calendar (contract A.3): terms + timezone from
    the term calendar, breaks = the union over the newest calendar of every
    governing scope, sorted by start date and de-duplicated on
    ``(start_date, end_date, kind, name)``. ``breaks`` feeds
    ``pacing_engine.build_pacing_weeks`` as-is. None when no calendar governs.
    """
    candidates = effective_calendar_candidates(db, learner_id)
    term_cal = select_term_calendar(candidates)
    if term_cal is None:
        return None
    terms = (
        _calendar_terms(db, str(term_cal["id"]))
        if term_cal.get("id") and _term_count(term_cal) > 0
        else []
    )
    breaks = _union_breaks(db, newest_per_scope(candidates))
    return build_effective_calendar(candidates, terms=terms, breaks=breaks)


def break_covering(eff: dict | None, on: Any) -> dict | None:
    """Pure: the union break covering ``on`` (summer preferred, then the
    earliest start), or None."""
    day = _parse(on)
    if not eff or day is None:
        return None
    hits: list[dict] = []
    for b in eff.get("breaks") or []:
        bs, be = _parse(b.get("start_date")), _parse(b.get("end_date"))
        if bs is None or be is None:
            continue
        if bs <= day <= be:
            hits.append(b)
    if not hits:
        return None
    hits.sort(
        key=lambda b: (0 if str(b.get("kind") or "") == "summer" else 1, str(b.get("start_date")))
    )
    return hits[0]


def break_kind_on_date(eff: dict | None, on: Any) -> str | None:
    """Pure: the kind of the break covering ``on`` (summer wins), or None."""
    b = break_covering(eff, on)
    return str(b.get("kind") or "break") if b else None


def is_term_school_day(eff: dict | None, on: Any) -> bool:
    """Pure: the effective calendar places ``on`` as a school day — the
    calendar HAS terms, ``on`` is a weekday inside one of them, and no union
    break covers it. False whenever the calendar cannot say (no calendar, no
    terms, unparseable date): callers then fall back to the pacing week's
    kind. Break detection is DAY-level, so a pacing week that only partly
    overlaps a break never turns its in-term school days into break days."""
    day = _parse(on)
    if not eff or day is None or day.weekday() >= 5:
        return False
    in_term = False
    for t in eff.get("terms") or []:
        ts, te = _parse(t.get("start_date")), _parse(t.get("end_date"))
        if ts is not None and te is not None and ts <= day <= te:
            in_term = True
            break
    return in_term and break_covering(eff, day.isoformat()) is None


def first_school_day_after(eff: dict | None, day: Any) -> str | None:
    """Pure: the first school day strictly after ``day`` — skips weekends,
    every union break, and (when terms exist) days outside any term by
    jumping to the next term start. With terms but no later term the walk
    stops at the first non-break weekday (an honest "school resumes" guess
    is never invented past the calendar). None when there is no calendar or
    ``day`` is unparseable. Shared vectors with the family-svc TS twin."""
    start = _parse(day)
    if not eff or start is None:
        return None
    breaks: list[tuple[date, date]] = []
    for b in eff.get("breaks") or []:
        bs, be = _parse(b.get("start_date")), _parse(b.get("end_date"))
        if bs is not None and be is not None and be >= bs:
            breaks.append((bs, be))
    terms: list[tuple[date, date]] = []
    for t in eff.get("terms") or []:
        ts, te = _parse(t.get("start_date")), _parse(t.get("end_date"))
        if ts is not None and te is not None and te >= ts:
            terms.append((ts, te))
    terms.sort()

    d = start + timedelta(days=1)
    for _ in range(_FIRST_SCHOOL_DAY_MAX_STEPS):
        if d.weekday() >= 5:
            d += timedelta(days=1)
            continue
        covering = [be for bs, be in breaks if bs <= d <= be]
        if covering:
            d = max(covering) + timedelta(days=1)
            continue
        if terms and not any(ts <= d <= te for ts, te in terms):
            later = [ts for ts, _te in terms if ts > d]
            if later:
                d = min(later)
                continue
            return d.isoformat()
        return d.isoformat()
    return None
