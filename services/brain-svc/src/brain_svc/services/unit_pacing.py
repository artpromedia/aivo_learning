"""BX06 contract F — syllabus unit pacing laid onto the academic calendar.

A published syllabus names its units and how many weeks each takes
(``curriculum_version_units.duration_weeks``) but, in the shipped flows,
never WHEN — ``pacing_start`` / ``pacing_end`` were written only by the
default-off planning assistant, so the resolver pinned every learner to the
first unit forever. brain-svc owns this computation because calendar
resolution lives here:

  * the calendar is resolved for the VERSION's scope (its live assignments):
    LEARNER → the learner's effective calendar (LEARNER > CLASSROOM >
    SCHOOL > DISTRICT, ``calendar_resolution``); CLASSROOM → classroom →
    its school → the district the IX03 import rule picks for its live
    learners (``wider_calendar``); SCHOOL → school → the school's one
    district; DISTRICT → district; then the tenant's single district
    calendar series as the last step. Tenant-guarded throughout.
  * the walk starts at the version's ``effective_from`` (else the
    calendar's first term start), honours ``duration_weeks`` and lays each
    unit onto INSTRUCTION weeks only: a week with no school day (every
    weekday inside a break, or — when the calendar declares terms —
    outside every term) is skipped and counted. A unit whose term number
    has a later calendar term start jumps forward to that term.
  * explicit dates win: a unit whose stored dates differ from the last
    computed record (the planning assistant, or a person, wrote them) is
    kept verbatim and the walk resumes the day after it ends.
  * idempotent: re-running over the same calendar writes nothing new and
    returns the same dates. The last computation is recorded on the
    version's ``provenance.unitPacing`` so explicit dates stay detectable.

The pure core (:func:`compute_unit_pacing`) carries the policy and is
unit-tested without a database; the DB layer only loads and writes.
"""

from __future__ import annotations

import json
import logging
from collections.abc import Iterator
from datetime import UTC, date, datetime, timedelta
from typing import Any

from sqlalchemy import text

from brain_svc._observability import inc_counter
from brain_svc.services.calendar_resolution import (
    effective_calendar_candidates,
    resolve_effective_calendar_row,
    select_term_calendar,
)
from brain_svc.services.curriculum_event_worker import resolve_affected_learner_ids
from brain_svc.services.wider_calendar import classroom_district_ids, classroom_wider_calendar

logger = logging.getLogger("brain-svc.unit-pacing")

UNIT_PACING_VERSION = "unit-pacing/1"

#: Hard stop for the calendar walk (5 school years of weeks) — a malformed
#: calendar can never spin the walk forever.
MAX_WALK_WEEKS = 260

SOURCE_COMPUTED = "computed"
SOURCE_EXPLICIT = "explicit"

_RECOMPUTE_VERSION_STATUSES = ("PUBLISHED", "SCHEDULED")
_LIVE_ASSIGNMENT_STATUSES = ("active", "scheduled")


class VersionNotFound(LookupError):
    """The curriculum version does not exist (or not in the caller's tenant)."""


def _d(value: Any) -> date | None:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if isinstance(value, str) and value.strip():
        try:
            return date.fromisoformat(value.strip()[:10])
        except ValueError:
            return None
    return None


def _int_or_none(value: Any) -> int | None:
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _iso(value: date | None) -> str | None:
    return value.isoformat() if value else None


def _ranges(rows: list[dict] | None) -> list[tuple[date, date]]:
    out: list[tuple[date, date]] = []
    for r in rows or []:
        s = _d(r.get("start_date"))
        e = _d(r.get("end_date"))
        if s and e and s <= e:
            out.append((s, e))
    return out


def _covered(day: date, ranges: list[tuple[date, date]]) -> bool:
    return any(s <= day <= e for s, e in ranges)


def _classify_week(
    week_start: date,
    week_end: date,
    *,
    term_ranges: list[tuple[date, date]],
    break_ranges: list[tuple[date, date]],
) -> str:
    """'instruction' when the window holds at least one school day (a weekday
    inside a term — when terms are declared — and not inside a break);
    otherwise 'break' (some weekday is a break day) or 'non_term'."""
    saw_break = False
    day = week_start
    while day <= week_end:
        if day.weekday() < 5:
            in_break = _covered(day, break_ranges)
            in_term = not term_ranges or _covered(day, term_ranges)
            if in_break:
                saw_break = True
            elif in_term:
                return "instruction"
        day += timedelta(days=1)
    return "break" if saw_break else "non_term"


def compute_unit_pacing(
    units: list[dict],
    *,
    start: Any,
    terms: list[dict] | None = None,
    breaks: list[dict] | None = None,
    explicit_unit_ids: set[str] | frozenset[str] = frozenset(),
    max_weeks: int = MAX_WALK_WEEKS,
) -> dict:
    """Lay ``units`` (ordered by term_number, order_index) onto the calendar.

    Weeks run Monday-Sunday; the first window starts at ``start`` (so a
    mid-week effective date is a partial first week). Returns::

        {"units": [{"unitId", "pacingStart", "pacingEnd", "source"}],
         "skippedBreakWeeks": int, "skippedNonTermWeeks": int,
         "unplacedUnitIds": [...]}

    A unit that cannot be placed inside ``max_weeks`` keeps null dates and
    is listed in ``unplacedUnitIds`` (never an invented date).
    """
    floor = _d(start)
    if floor is None:
        raise ValueError("start must be a date or ISO date string")
    term_rows = list(terms or [])
    term_ranges = _ranges(term_rows)
    break_ranges = _ranges(breaks)
    term_starts: dict[int, date] = {}
    for t in term_rows:
        term_no = _int_or_none(t.get("term_number"))
        if term_no is None:
            continue
        ts = _d(t.get("start_date"))
        if ts and (term_no not in term_starts or ts < term_starts[term_no]):
            term_starts[term_no] = ts

    cursor = floor
    walked = 0
    skipped_break = 0
    skipped_non_term = 0
    out: list[dict] = []
    unplaced: list[str] = []
    exhausted = False
    for u in units:
        uid = str(u.get("id"))
        if uid in explicit_unit_ids:
            ps, pe = _d(u.get("pacing_start")), _d(u.get("pacing_end"))
            out.append(
                {"unitId": uid, "pacingStart": _iso(ps), "pacingEnd": _iso(pe), "source": SOURCE_EXPLICIT}
            )
            if pe and pe + timedelta(days=1) > cursor:
                cursor = pe + timedelta(days=1)
            continue
        tn = _int_or_none(u.get("term_number"))
        if tn is not None and tn in term_starts and term_starts[tn] > cursor:
            cursor = term_starts[tn]
        try:
            need = int(u.get("duration_weeks") or 1)
        except (TypeError, ValueError):
            need = 1
        need = max(1, need)
        first: date | None = None
        last: date | None = None
        while need > 0 and not exhausted:
            if walked >= max_weeks:
                exhausted = True
                break
            ws = cursor
            we = ws + timedelta(days=6 - ws.weekday())  # through Sunday
            kind = _classify_week(ws, we, term_ranges=term_ranges, break_ranges=break_ranges)
            walked += 1
            cursor = we + timedelta(days=1)
            if kind == "break":
                skipped_break += 1
                continue
            if kind == "non_term":
                skipped_non_term += 1
                continue
            first = first or ws
            last = we
            need -= 1
        if need > 0:
            unplaced.append(uid)
            out.append({"unitId": uid, "pacingStart": None, "pacingEnd": None, "source": SOURCE_COMPUTED})
            continue
        out.append(
            {"unitId": uid, "pacingStart": _iso(first), "pacingEnd": _iso(last), "source": SOURCE_COMPUTED}
        )
    return {
        "units": out,
        "skippedBreakWeeks": skipped_break,
        "skippedNonTermWeeks": skipped_non_term,
        "unplacedUnitIds": unplaced,
    }


def explicit_unit_ids(units: list[dict], prior_record: dict | None) -> set[str]:
    """Units whose stored dates were written by someone other than this
    computation: non-null dates that differ from the last computed record
    (or any non-null dates when no computation was ever recorded — before
    BX06 only the planning assistant wrote them)."""
    prior_units = (prior_record or {}).get("units") if isinstance(prior_record, dict) else None
    prior_units = prior_units if isinstance(prior_units, dict) else {}
    out: set[str] = set()
    for u in units:
        ps, pe = _iso(_d(u.get("pacing_start"))), _iso(_d(u.get("pacing_end")))
        if ps is None and pe is None:
            continue
        rec = prior_units.get(str(u.get("id")))
        if not isinstance(rec, dict) or rec.get("start") != ps or rec.get("end") != pe:
            out.add(str(u.get("id")))
    return out


# ---------------------------------------------------------------------------
# DB layer
# ---------------------------------------------------------------------------
def _safe_json(value: Any) -> Any:
    if value is None:
        return {}
    if isinstance(value, (dict, list)):
        return value
    try:
        return json.loads(value)
    except (TypeError, ValueError):
        return {}


def _latest_scope_calendar(db: Any, tenant_id: str, scope_type: str, scope_id: str) -> dict | None:
    """The scope's current (newest) calendar row, with its ``term_count``."""
    row = (
        db.execute(
            text(
                """SELECT c.id, c.scope_type, c.scope_id, c.timezone, c.academic_year,
                          c.created_at,
                          (SELECT count(*) FROM school_calendar_terms t
                            WHERE t.calendar_id = c.id) AS term_count
                   FROM school_calendars c
                   WHERE c.tenant_id = CAST(:tid AS uuid)
                     AND c.scope_type = :stype AND c.scope_id = :sid
                   ORDER BY c.created_at DESC LIMIT 1"""
            ),
            {"tid": tenant_id, "stype": scope_type, "sid": scope_id},
        )
        .mappings()
        .first()
    )
    return dict(row) if row else None


def _single_district_of_school(db: Any, tenant_id: str, school_id: str) -> str | None:
    """Schools carry no district column; the district is the one every
    learner of the school shares. Ambiguous (several) → None. SCHOOL-scoped
    assignments only: a classroom's district comes from its own learners
    (:func:`_scope_chain`)."""
    rows = (
        db.execute(
            text(
                """SELECT DISTINCT district_id FROM learners
                   WHERE school_id::text = :sid
                     AND tenant_id = CAST(:tid AS uuid)
                     AND district_id IS NOT NULL"""
            ),
            {"sid": school_id, "tid": tenant_id},
        )
        .mappings()
        .all()
    )
    ids = [str(r["district_id"]) for r in rows if r.get("district_id")]
    return ids[0] if len(ids) == 1 else None


def _classroom_school(db: Any, tenant_id: str, classroom_id: str) -> str | None:
    row = (
        db.execute(
            text(
                """SELECT school_id FROM classrooms
                   WHERE id::text = :cid AND tenant_id = CAST(:tid AS uuid)"""
            ),
            {"cid": classroom_id, "tid": tenant_id},
        )
        .mappings()
        .first()
    )
    return str(row["school_id"]) if row and row.get("school_id") else None


def _tenant_district_calendar(db: Any, tenant_id: str) -> dict | None:
    """The tenant tier: the tenant's district calendar, only when the tenant
    publishes exactly ONE district calendar series (unambiguous)."""
    rows = (
        db.execute(
            text(
                """SELECT id, scope_type, scope_id, timezone, academic_year, created_at
                   FROM school_calendars
                   WHERE tenant_id = CAST(:tid AS uuid) AND scope_type = 'DISTRICT'
                   ORDER BY created_at DESC"""
            ),
            {"tid": tenant_id},
        )
        .mappings()
        .all()
    )
    series = {str(r["scope_id"]) for r in rows}
    if len(series) != 1:
        return None
    row = dict(rows[0])
    row["resolved_via"] = "TENANT"
    return row


def _scope_chain(
    db: Any, tenant_id: str, scope_type: str, scope_id: str
) -> Iterator[tuple[str, str]]:
    """The scopes a GROUP assignment's calendar is looked up in, most
    specific first. Lazy: the caller stops at the first scope whose newest
    row has terms, so the DISTRICT lookup runs only when no nearer scope
    governed.

    * CLASSROOM → the classroom → its school → the district the IX03 import
      rule picks for the classroom (``wider_calendar.classroom_wider_calendar``
      over its LIVE learners' districts: the newest district calendar with
      terms) — the district an LMS calendar yielded to and the one the
      teacher's calendar tool shows as governing, even when the school's
      learners span districts or rostered learners carry no ``school_id``.
      With no district calendar with terms, the classroom's one learner
      district (when unambiguous), so a term-less district row can still
      lend its breaks and timezone — the row a teacher publish (CLASSROOM +
      LEARNER rows) already reaches through the learner's own chain, so a
      classroom-only version is laid on the same dates.
    * SCHOOL → the school → the one district every learner of the school
      shares (ambiguous → none).
    * DISTRICT → the district.
    """
    if scope_type == "CLASSROOM":
        yield ("CLASSROOM", scope_id)
        school_id = _classroom_school(db, tenant_id, scope_id)
        if not school_id:
            return
        yield ("SCHOOL", school_id)
        district_ids = classroom_district_ids(db, tenant_id, scope_id)
        wider = classroom_wider_calendar(db, tenant_id, school_id, district_ids)
        if wider and str(wider.get("scope_type") or "").upper() == "DISTRICT":
            yield ("DISTRICT", str(wider["scope_id"]))
        elif len(district_ids) == 1:
            yield ("DISTRICT", district_ids[0])
    elif scope_type == "SCHOOL":
        yield ("SCHOOL", scope_id)
        district = _single_district_of_school(db, tenant_id, scope_id)
        if district:
            yield ("DISTRICT", district)
    elif scope_type == "DISTRICT":
        yield ("DISTRICT", scope_id)


#: Shared-date scope order for a version's assignments. A version's unit
#: dates are SHARED by every learner it reaches, so the most specific GROUP
#: scope governs (CLASSROOM > SCHOOL > DISTRICT); LEARNER assignments come
#: last and only steer through their own group chain (see
#: :func:`resolve_version_calendar`).
_SHARED_SCOPE_RANK = {"CLASSROOM": 0, "SCHOOL": 1, "DISTRICT": 2}


def _term_count(row: dict | None) -> int:
    try:
        return int((row or {}).get("term_count") or 0)
    except (TypeError, ValueError):
        return 0


def _learner_group_calendar(db: Any, learner_id: str) -> dict | None:
    """The learner's effective calendar IGNORING their personal (LEARNER-
    scoped) calendar: classroom > school > district, the most specific
    scope whose newest row HAS terms (``select_term_calendar``; a zero-term
    LMS yield row hands its classroom to the school), else the most
    specific scope overall. A family's personal dates (a trip, a home
    schedule) are theirs alone and must never move a syllabus other
    learners share."""
    candidates = [
        r
        for r in effective_calendar_candidates(db, learner_id)
        if str(r.get("scope_type") or "LEARNER").upper() != "LEARNER"
    ]
    return select_term_calendar(candidates)


def resolve_version_calendar(db: Any, version: dict, assignments: list[dict]) -> dict | None:
    """The calendar governing a version's SHARED unit dates.

    1. Group assignments first, by scope specificity (CLASSROOM, SCHOOL,
       DISTRICT), each walked through its scope chain; within one scope type
       the SQL order (precedence, effective_from, created_at) with the
       assignment id as a deterministic final tiebreak. A teacher publish
       inserts LEARNER + CLASSROOM rows with identical precedence and
       timestamps, so without this the governing calendar was whichever row
       Postgres returned first — usually one learner's. A scope whose
       newest row has NO terms (an LMS classroom calendar's zero-term yield
       row, a closures-only calendar) is passed over for the next scope
       with terms, as ``calendar_resolution.select_term_calendar`` does;
       when no scope of any group chain has terms, the first row found
       still governs (its breaks and timezone).
    2. Then LEARNER assignments. A version reaching exactly ONE learner (and
       no group scope) is that learner's own, so their full effective
       calendar applies, personal calendar included. A multi-learner version
       resolves each learner through their classroom / school / district
       chain only (never a personal calendar) and takes the calendar most
       learners share; ties break on learner id.
    3. Finally the tenant's single district calendar series.
    """
    tenant_id = str(version.get("tenant_id") or "")
    if not tenant_id:
        return None
    group: list[dict] = []
    learner_ids: list[str] = []
    for a in assignments:
        st = str(a.get("scope_type") or "").upper()
        sid = str(a.get("scope_id") or "")
        if not sid:
            continue
        if st == "LEARNER":
            if sid not in learner_ids:
                learner_ids.append(sid)
        else:
            group.append(a)
    # Stable sort: scope rank first, the SQL order preserved within a rank.
    group.sort(key=lambda a: _SHARED_SCOPE_RANK.get(str(a.get("scope_type") or "").upper(), 99))
    termless: dict | None = None
    for a in group:
        st = str(a.get("scope_type") or "").upper()
        sid = str(a.get("scope_id") or "")
        for chain_type, chain_id in _scope_chain(db, tenant_id, st, sid):
            row = _latest_scope_calendar(db, tenant_id, chain_type, chain_id)
            if not row:
                continue
            row["resolved_via"] = chain_type
            if _term_count(row) > 0:
                return row
            termless = termless or row
    if termless:
        return termless

    if len(learner_ids) == 1 and not group:
        row = resolve_effective_calendar_row(db, learner_ids[0])
        if row:
            row["resolved_via"] = "LEARNER"
            return row
    elif learner_ids:
        tally: dict[str, int] = {}
        first_row: dict[str, dict] = {}
        for lid in sorted(learner_ids):
            row = _learner_group_calendar(db, lid)
            if not row:
                continue
            cid = str(row["id"])
            tally[cid] = tally.get(cid, 0) + 1
            first_row.setdefault(cid, row)
        if tally:
            # max() keeps the first key on ties; first_row was filled in
            # learner-id order, so the tiebreak is deterministic.
            best = max(first_row, key=lambda cid: tally[cid])
            row = first_row[best]
            row["resolved_via"] = str(row.get("scope_type") or "").upper()
            return row
    return _tenant_district_calendar(db, tenant_id)


def _calendar_terms_breaks(db: Any, calendar_id: Any) -> tuple[list[dict], list[dict]]:
    terms = (
        db.execute(
            text(
                """SELECT term_number, start_date, end_date FROM school_calendar_terms
                   WHERE calendar_id = :cid ORDER BY term_number ASC"""
            ),
            {"cid": calendar_id},
        )
        .mappings()
        .all()
    )
    breaks = (
        db.execute(
            text(
                """SELECT kind, name, start_date, end_date FROM school_calendar_breaks
                   WHERE calendar_id = :cid ORDER BY start_date ASC"""
            ),
            {"cid": calendar_id},
        )
        .mappings()
        .all()
    )
    return [dict(t) for t in terms], [dict(b) for b in breaks]


def _load_version(db: Any, version_id: str, tenant_id: str | None) -> dict:
    row = (
        db.execute(
            text(
                """SELECT id, tenant_id, status, effective_from, provenance
                   FROM curriculum_versions WHERE id = CAST(:vid AS uuid)"""
            ),
            {"vid": version_id},
        )
        .mappings()
        .first()
    )
    if not row:
        raise VersionNotFound(version_id)
    if tenant_id and str(row.get("tenant_id") or "") != str(tenant_id):
        # A caller acting for another tenant learns nothing (404, not 403).
        raise VersionNotFound(version_id)
    return dict(row)


def _version_assignments(db: Any, version_id: str) -> list[dict]:
    rows = (
        db.execute(
            text(
                """SELECT id, scope_type, scope_id, precedence, effective_from, status
                   FROM curriculum_assignments
                   WHERE curriculum_version_id = CAST(:vid AS uuid)
                     AND status IN ('active', 'scheduled')
                   ORDER BY precedence DESC, effective_from DESC NULLS LAST,
                            created_at DESC, id ASC"""
            ),
            {"vid": version_id},
        )
        .mappings()
        .all()
    )
    return [dict(r) for r in rows]


def _units(db: Any, version_id: str) -> list[dict]:
    rows = (
        db.execute(
            text(
                """SELECT id, term_number, order_index, title, duration_weeks,
                          pacing_start, pacing_end
                   FROM curriculum_version_units
                   WHERE version_id = CAST(:vid AS uuid)
                   ORDER BY term_number ASC, order_index ASC"""
            ),
            {"vid": version_id},
        )
        .mappings()
        .all()
    )
    return [dict(r) for r in rows]


def compute_and_store_version_unit_pacing(
    db: Any, version_id: str, *, tenant_id: str | None = None
) -> dict:
    """Compute + persist pacing_start/pacing_end for every unit of a version.

    Does NOT commit — the caller owns the transaction. Raises
    :class:`VersionNotFound`; any other exception is a store failure.
    """
    version = _load_version(db, version_id, tenant_id)
    units = _units(db, version_id)
    provenance = _safe_json(version.get("provenance"))
    prior = provenance.get("unitPacing") if isinstance(provenance, dict) else None
    explicit = explicit_unit_ids(units, prior if isinstance(prior, dict) else None)

    assignments = _version_assignments(db, version_id)
    calendar = resolve_version_calendar(db, version, assignments)
    terms: list[dict] = []
    breaks: list[dict] = []
    if calendar:
        terms, breaks = _calendar_terms_breaks(db, calendar["id"])

    start = _d(version.get("effective_from"))
    start_source: str | None = "effective_from"
    if start is None:
        term_starts = sorted(d for d in (_d(t.get("start_date")) for t in terms) if d)
        start = term_starts[0] if term_starts else None
        start_source = "calendar_term_start" if start else None

    base: dict[str, Any] = {
        "versionId": str(version["id"]),
        "calendarId": str(calendar["id"]) if calendar else None,
        "calendarScope": (
            {"type": calendar.get("resolved_via"), "id": str(calendar.get("scope_id") or "")}
            if calendar
            else None
        ),
        "startDate": _iso(start),
        "startSource": start_source,
        "pacingVersion": UNIT_PACING_VERSION,
    }
    if start is None:
        inc_counter("brain_unit_pacing_runs_total", {"outcome": "no_start"})
        return {
            **base,
            "units": [
                {
                    "unitId": str(u["id"]),
                    "pacingStart": _iso(_d(u.get("pacing_start"))),
                    "pacingEnd": _iso(_d(u.get("pacing_end"))),
                    "source": SOURCE_EXPLICIT if str(u["id"]) in explicit else SOURCE_COMPUTED,
                }
                for u in units
            ],
            "skippedBreakWeeks": 0,
            "skippedNonTermWeeks": 0,
            "unplacedUnitIds": [],
            "updatedUnits": 0,
            "degradedReason": "no_pacing_start",
        }

    result = compute_unit_pacing(
        units, start=start, terms=terms, breaks=breaks, explicit_unit_ids=explicit
    )
    stored = {str(u["id"]): u for u in units}
    updated = 0
    for entry in result["units"]:
        if entry["source"] != SOURCE_COMPUTED:
            continue
        cur = stored.get(entry["unitId"]) or {}
        if (
            _iso(_d(cur.get("pacing_start"))) == entry["pacingStart"]
            and _iso(_d(cur.get("pacing_end"))) == entry["pacingEnd"]
        ):
            continue
        db.execute(
            text(
                """UPDATE curriculum_version_units
                   SET pacing_start = CAST(:ps AS date), pacing_end = CAST(:pe AS date)
                   WHERE id = CAST(:uid AS uuid) AND version_id = CAST(:vid AS uuid)"""
            ),
            {
                "ps": entry["pacingStart"],
                "pe": entry["pacingEnd"],
                "uid": entry["unitId"],
                "vid": version_id,
            },
        )
        updated += 1

    record = {
        "pacingVersion": UNIT_PACING_VERSION,
        "calendarId": base["calendarId"],
        "startDate": base["startDate"],
        "skippedBreakWeeks": result["skippedBreakWeeks"],
        "units": {
            e["unitId"]: {"start": e["pacingStart"], "end": e["pacingEnd"]}
            for e in result["units"]
            if e["source"] == SOURCE_COMPUTED
        },
    }
    prior_cmp = {k: v for k, v in (prior or {}).items() if k != "computedAt"} if isinstance(prior, dict) else None
    if prior_cmp != record:
        db.execute(
            text(
                """UPDATE curriculum_versions
                   SET provenance = COALESCE(provenance, '{}'::jsonb)
                                    || jsonb_build_object('unitPacing', CAST(:rec AS jsonb))
                   WHERE id = CAST(:vid AS uuid)"""
            ),
            {
                "rec": json.dumps({**record, "computedAt": datetime.now(UTC).isoformat()}),
                "vid": version_id,
            },
        )
    inc_counter(
        "brain_unit_pacing_runs_total",
        {"outcome": "computed" if calendar else "computed_without_calendar"},
    )
    return {
        **base,
        **result,
        "updatedUnits": updated,
        "degradedReason": None if calendar else "no_calendar",
    }


# ---------------------------------------------------------------------------
# Recompute hook: a calendar for a scope was published / imported
# ---------------------------------------------------------------------------
def affected_version_ids(db: Any, scope_type: str, scope_id: str, tenant_id: str) -> list[str]:
    """PUBLISHED/SCHEDULED versions with a live assignment the calendar could
    govern: the scope itself, plus every LEARNER / CLASSROOM / SCHOOL /
    DISTRICT scope of the learners it covers (over-inclusion is harmless —
    the recompute re-resolves each version's own calendar and is
    idempotent)."""
    st = scope_type.upper()
    learner_ids = resolve_affected_learner_ids(db, st, scope_id, tenant_id)
    pairs: set[tuple[str, str]] = {(st, str(scope_id))}
    for lid in learner_ids:
        pairs.add(("LEARNER", lid))
    if learner_ids:
        rows = (
            db.execute(
                text(
                    """SELECT l.id, l.school_id, l.district_id,
                              COALESCE(
                                (SELECT json_agg(e.classroom_id::text)
                                   FROM classroom_enrollments e
                                  WHERE e.learner_id = l.id AND e.removed_at IS NULL),
                                '[]'::json) AS classroom_ids
                       FROM learners l
                       WHERE l.id = ANY(CAST(:lids AS uuid[]))"""
                ),
                {"lids": learner_ids},
            )
            .mappings()
            .all()
        )
        for r in rows:
            for cid in _safe_json(r.get("classroom_ids")) or []:
                pairs.add(("CLASSROOM", str(cid)))
            if r.get("school_id"):
                pairs.add(("SCHOOL", str(r["school_id"])))
            if r.get("district_id"):
                pairs.add(("DISTRICT", str(r["district_id"])))
    if st == "SCHOOL":
        rows = (
            db.execute(
                text(
                    """SELECT id FROM classrooms
                       WHERE school_id::text = :sid AND tenant_id = CAST(:tid AS uuid)"""
                ),
                {"sid": scope_id, "tid": tenant_id},
            )
            .mappings()
            .all()
        )
        for r in rows:
            pairs.add(("CLASSROOM", str(r["id"])))
    scope_ids = sorted({sid for _t, sid in pairs})
    rows = (
        db.execute(
            text(
                """SELECT DISTINCT a.scope_type, a.scope_id, v.id AS version_id
                   FROM curriculum_assignments a
                   JOIN curriculum_versions v ON v.id = a.curriculum_version_id
                   WHERE a.scope_id = ANY(:sids)
                     AND a.status IN ('active', 'scheduled')
                     AND v.status IN ('PUBLISHED', 'SCHEDULED')
                     AND v.tenant_id = CAST(:tid AS uuid)"""
            ),
            {"sids": scope_ids, "tid": tenant_id},
        )
        .mappings()
        .all()
    )
    out: list[str] = []
    for r in rows:
        if (str(r["scope_type"]).upper(), str(r["scope_id"])) in pairs:
            vid = str(r["version_id"])
            if vid not in out:
                out.append(vid)
    return sorted(out)


def recompute_unit_pacing_for_calendar_scope(
    db: Any, scope_type: str, scope_id: str, tenant_id: str
) -> dict:
    """Re-run the unit pacing for every published version a calendar publish
    could move. Each version runs in its own SAVEPOINT so one bad version
    never blocks the others; the caller commits. Never raises for a single
    version's failure (it is counted and listed)."""
    version_ids = affected_version_ids(db, scope_type, scope_id, tenant_id)
    recomputed: list[str] = []
    failed: list[str] = []
    for vid in version_ids:
        nested = db.begin_nested() if hasattr(db, "begin_nested") else None
        try:
            compute_and_store_version_unit_pacing(db, vid, tenant_id=tenant_id)
            if nested is not None:
                nested.commit()
            recomputed.append(vid)
        except Exception as exc:
            if nested is not None:
                nested.rollback()
            failed.append(vid)
            logger.warning(
                "unit_pacing_recompute_failed",
                extra={"versionId": vid, "error": str(exc)[:300]},
            )
            inc_counter("brain_unit_pacing_runs_total", {"outcome": "recompute_failed"})
    return {"versionsRecomputed": recomputed, "versionsFailed": failed}
