"""IX03 item 2 — LMS calendar import, offline (no database).

Pure pieces of ``services/lms_calendar_import.py`` and the request-shape /
auth edges of ``POST /api/brain/pacing/internal/calendars/lms-import``:

  * normalization: terms numbered by start date, events classified by the
    ICS importer's ONE closure classifier with its reason text, then by the
    stricter LMS course-event veto (a teacher's "Quiz after Thanksgiving
    Break" never becomes a break), lossless inventory (every event is a
    break or a ``skipped`` entry);
  * fingerprint stability (provider listing order never changes it);
  * every ``decide_lms_import`` precedence branch (Google Classroom never
    publishes; a past year's calendar from the same connection gives way to
    the new year's; a connection that is no longer live gives way to a
    reconnect's), and the wider-calendar pick (newest row per scope,
    SCHOOL before DISTRICT), mirrored by unit pacing's group calendar;
  * the route refuses non-service callers and tenant mismatches before any
    store access, rejects any body key outside the contract (422), and
    answers 503 (rolled back) on a store error.

The real-DB half is ``test_ix03_lms_calendar_import_realdb.py``.
"""

from __future__ import annotations

import asyncio
import typing
import uuid

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from brain_svc.services.calendar_import import (
    NOT_A_CLOSURE_REASON,
    _classify_ics_event,
    classify_closure,
    parse_ics_calendar,
)
from brain_svc.services.lms_calendar_import import (
    CALENDAR_SOURCE_LMS,
    CALENDAR_SOURCE_MANUAL,
    LMS_CALENDAR_PROVIDERS,
    LMS_COURSE_EVENT_REASON,
    LMS_IMPORT_OUTCOMES,
    LMS_SKIP_REASONS,
    MAX_LMS_TERMS,
    decide_lms_import,
    lms_calendar_fingerprint,
    normalize_lms_calendar,
    public_source_ref,
    select_wider_calendar,
)

CONN = "6f1c3c1e-7d1a-4a43-9a51-0c6a1c1b0001"
OTHER_CONN = "6f1c3c1e-7d1a-4a43-9a51-0c6a1c1b0002"

TERMS = [
    # Listed out of order on purpose: numbering follows start dates.
    {"title": "Term 2", "startDate": "2027-01-04", "endDate": "2027-05-28", "externalRef": "gp-9"},
    {"title": "  Term   1 ", "startDate": "2026-08-17", "endDate": "2026-12-18", "externalRef": "gp-3"},
]
EVENTS = [
    {"title": "Winter Break", "startDate": "2026-12-21", "endDate": "2027-01-01", "externalRef": "e1,e2"},
    {"title": "Picture Day", "startDate": "2026-09-10", "endDate": "2026-09-10", "externalRef": "e3"},
    {"title": "Holiday Concert", "startDate": "2026-12-15", "endDate": "2026-12-15", "externalRef": "e4"},
    {"title": "Summer Vacation", "startDate": "2027-06-01", "endDate": "2027-08-13", "externalRef": "e5"},
    {"title": "Thanksgiving Break", "startDate": "2026-11-25", "endDate": "2026-11-23", "externalRef": "e6"},
]


# ---------------------------------------------------------------------------
# Vocabulary
# ---------------------------------------------------------------------------


def test_closed_vocabularies_match_the_contract():
    assert CALENDAR_SOURCE_MANUAL == "manual" and CALENDAR_SOURCE_LMS == "lms"
    assert LMS_CALENDAR_PROVIDERS == ("canvas_lms", "schoology", "google_classroom")
    assert LMS_IMPORT_OUTCOMES == ("published", "unchanged", "yielded", "skipped")
    assert LMS_SKIP_REASONS == (
        "no_term_dates",
        "validation_failed",
        "manual_calendar_exists",
        "other_lms_source_owns_calendar",
        "wider_calendar_governs",
        "fewer_terms_than_current",
    )


def test_the_route_body_accepts_exactly_the_contract_providers():
    from brain_svc.routes.pacing import LmsCalendarSourceInput

    annotation = LmsCalendarSourceInput.model_fields["provider"].annotation
    assert typing.get_args(annotation) == LMS_CALENDAR_PROVIDERS


# ---------------------------------------------------------------------------
# Normalization + the shared classifier
# ---------------------------------------------------------------------------


def test_terms_are_numbered_by_start_date_and_provider_ids_never_become_numbers():
    out = normalize_lms_calendar(TERMS, [])
    assert out.terms == [
        {"term_number": 1, "title": "Term 1", "start_date": "2026-08-17", "end_date": "2026-12-18"},
        {"term_number": 2, "title": "Term 2", "start_date": "2027-01-04", "end_date": "2027-05-28"},
    ]
    assert out.breaks == [] and out.skipped == [] and out.warnings == []


def test_events_become_breaks_or_inventory_entries_with_the_ics_importers_reason():
    out = normalize_lms_calendar(TERMS, EVENTS)
    assert out.breaks == [
        {"name": "Winter Break", "kind": "break", "start_date": "2026-12-21", "end_date": "2027-01-01"},
        {"name": "Summer Vacation", "kind": "summer", "start_date": "2027-06-01", "end_date": "2027-08-13"},
    ]
    by_item = {s["item"]: s["reason"] for s in out.skipped}
    assert by_item["Picture Day"] == NOT_A_CLOSURE_REASON
    # "Holiday Concert" carries a closure word but names a school event.
    assert by_item["Holiday Concert"] == NOT_A_CLOSURE_REASON
    assert by_item["Thanksgiving Break"] == "end date 2026-11-23 precedes start date 2026-11-25"
    # Lossless-by-inventory: every event is accounted for exactly once.
    assert len(out.breaks) + len(out.skipped) == len(EVENTS)


def test_duplicates_and_untitled_events_are_inventoried_not_dropped():
    dup = {"title": "Winter Break", "startDate": "2026-12-21", "endDate": "2027-01-01"}
    out = normalize_lms_calendar(TERMS, [dup, dict(dup), {"title": "   ", "startDate": "2026-12-01", "endDate": "2026-12-01"}])
    assert len(out.breaks) == 1
    assert {"item": "Winter Break", "reason": "duplicate of an imported closure"} in out.skipped
    assert {"item": "(no title)", "reason": "event has no title"} in out.skipped


def test_long_event_titles_fit_the_break_name_column():
    title = "Winter Break " + "x" * 400
    out = normalize_lms_calendar(TERMS, [{"title": title, "startDate": "2026-12-21", "endDate": "2026-12-22"}])
    assert len(out.breaks[0]["name"]) == 255
    assert out.breaks[0]["kind"] == "break"


def test_one_classifier_serves_ics_and_lms_imports():
    for summary in (
        "Winter Break",
        "Spring Recess",
        "No School - Teacher Work Day",
        "Summer Vacation",
        "Picture Day",
        "Board Meeting",
        "Holiday Concert",
        "Midterm",
    ):
        assert classify_closure(summary) == _classify_ics_event(summary, "")
    # And the ICS importer's own skip reason IS the shared constant.
    ics = "BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:Picture Day\nDTSTART;VALUE=DATE:20260910\nEND:VEVENT\nEND:VCALENDAR"
    assert parse_ics_calendar(ics).skipped == [{"item": "Picture Day", "reason": NOT_A_CLOSURE_REASON}]


#: Teacher-written course events that MENTION a break (IX03 review): the
#: shared ICS classifier accepts each of them; the LMS veto must not.
COURSE_EVENTS_NOT_CLOSURES = (
    "Quiz after Thanksgiving Break",
    "Unit test (after break)",
    "Back from break: Unit 4 starts",
    "Last day before Winter Break",
    "Winter Break Packet Due",
    "Spring Break reading log due",
    "Holiday Party",
    "Holiday Sing-Along",
    "Brain break",
    "Day off from homework",
    "Winter Break begins",
    "Spring break ends",
    "Indoor recess",
    "Early dismissal - holiday",
    "Holiday make-up day",
)

#: Plain closure titles an LMS course calendar carries — still breaks.
COURSE_CLOSURES = (
    "Winter Break",
    "Thanksgiving Break",
    "No School",
    "No School - Teacher Work Day",
    "Labor Day - No School",
    "MLK Day (No School)",
    "Spring Recess",
    "Fall Break!",
    "In-Service Day",
    "School Closed",
)


def test_course_events_that_only_mention_a_break_never_become_breaks():
    events = [
        {"title": t, "startDate": "2026-11-09", "endDate": "2026-11-09", "externalRef": f"e{i}"}
        for i, t in enumerate(COURSE_EVENTS_NOT_CLOSURES)
    ]
    out = normalize_lms_calendar(TERMS, events)
    assert out.breaks == []
    assert out.skipped == [{"item": t, "reason": LMS_COURSE_EVENT_REASON} for t in COURSE_EVENTS_NOT_CLOSURES]
    # The veto is LMS-only: an admin-previewed ICS import keeps its rule.
    assert all(classify_closure(t) == "break" for t in COURSE_EVENTS_NOT_CLOSURES)


def test_plain_closure_titles_on_a_course_calendar_still_become_breaks():
    events = [
        {"title": t, "startDate": f"2026-11-{9 + i:02d}", "endDate": f"2026-11-{9 + i:02d}"}
        for i, t in enumerate(COURSE_CLOSURES)
    ]
    out = normalize_lms_calendar(TERMS, events)
    assert sorted(b["name"] for b in out.breaks) == sorted(COURSE_CLOSURES)
    assert out.skipped == []


def test_more_than_the_term_bound_is_truncated_with_a_warning():
    many = [
        {"title": f"P{i}", "startDate": f"2026-{i:02d}-01", "endDate": f"2026-{i:02d}-20"}
        for i in range(1, 13)
    ] + [{"title": "P13", "startDate": "2027-01-01", "endDate": "2027-01-20"}]
    out = normalize_lms_calendar(many, [])
    assert len(out.terms) == MAX_LMS_TERMS
    assert out.warnings == ["terms_truncated"]


# ---------------------------------------------------------------------------
# Fingerprint
# ---------------------------------------------------------------------------


def _norm(terms=TERMS, events=EVENTS):
    n = normalize_lms_calendar(terms, events)
    return n.terms, n.breaks


def test_fingerprint_is_stable_and_ignores_provider_listing_order():
    t, b = _norm()
    fp = lms_calendar_fingerprint("America/Chicago", t, b)
    assert len(fp) == 64 and int(fp, 16) >= 0
    t2, b2 = _norm(list(reversed(TERMS)), list(reversed(EVENTS)))
    assert lms_calendar_fingerprint("America/Chicago", t2, b2) == fp
    assert lms_calendar_fingerprint("America/Chicago", t, list(reversed(b))) == fp


def test_fingerprint_changes_with_anything_that_changes_the_calendar():
    t, b = _norm()
    fp = lms_calendar_fingerprint("America/Chicago", t, b)
    assert lms_calendar_fingerprint("America/New_York", t, b) != fp
    shifted = [dict(b[0], end_date="2027-01-08"), *b[1:]]
    assert lms_calendar_fingerprint("America/Chicago", t, shifted) != fp
    renamed = [dict(t[0], title="Fall"), t[1]]
    assert lms_calendar_fingerprint("America/Chicago", renamed, b) != fp
    assert lms_calendar_fingerprint("America/Chicago", t[:1], b) != fp


# ---------------------------------------------------------------------------
# Precedence
# ---------------------------------------------------------------------------

SOURCE = {"provider": "canvas_lms", "connectionId": CONN, "externalCourseId": "101"}
FP = "a" * 64


def _own(term_count=2, fingerprint=FP, **ref):
    return {
        "id": "cal-own",
        "source": "lms",
        "term_count": term_count,
        "source_ref": {"connectionId": CONN, "externalCourseId": "101", "fingerprint": fingerprint, **ref},
    }


def _decide(
    current=None,
    wider=None,
    terms=2,
    fingerprint=FP,
    source=SOURCE,
    first_start=None,
    owner_live=True,
):
    return decide_lms_import(
        current=current,
        wider=wider,
        incoming_source=source,
        incoming_term_count=terms,
        fingerprint=fingerprint,
        incoming_first_term_start=first_start,
        owner_live=owner_live,
    )


WIDER = {"id": "cal-school", "scope_type": "SCHOOL", "term_count": 2}


def test_no_terms_is_never_imported():
    d = _decide(terms=0)
    assert (d.outcome, d.reason) == ("skipped", "no_term_dates")


def test_a_first_import_publishes():
    assert _decide().outcome == "published"


def test_google_classroom_never_publishes_whatever_rows_arrive():
    google = {**SOURCE, "provider": "google_classroom"}
    for current in (None, _own()):
        d = _decide(current=current, source=google)
        assert (d.outcome, d.reason) == ("skipped", "no_term_dates")


def test_a_hand_entered_classroom_calendar_is_never_overwritten():
    for source in ("manual", None):  # pre-0350 fakes without a source read as manual
        d = _decide(current={"id": "cal-m", "source": source, "term_count": 0, "source_ref": None})
        assert (d.outcome, d.reason) == ("skipped", "manual_calendar_exists")
        assert d.detail == {"calendarId": "cal-m"}


def test_another_lms_course_owns_the_calendar():
    for ref in (
        {"connectionId": OTHER_CONN, "externalCourseId": "101"},
        {"connectionId": CONN, "externalCourseId": "202"},
        {},
    ):
        d = _decide(current={"id": "cal-x", "source": "lms", "term_count": 2, "source_ref": ref})
        assert (d.outcome, d.reason) == ("skipped", "other_lms_source_owns_calendar")


def test_connection_ids_compare_case_insensitively():
    d = _decide(current=_own(), source={**SOURCE, "connectionId": CONN.upper()})
    assert d.outcome == "unchanged"


def test_a_wider_calendar_with_terms_governs():
    d = _decide(wider=WIDER)
    assert (d.outcome, d.reason) == ("skipped", "wider_calendar_governs")
    assert d.detail == {"governedBy": {"scopeType": "SCHOOL", "calendarId": "cal-school"}}


def test_this_sources_calendar_yields_to_a_wider_calendar_once():
    d = _decide(current=_own(), wider={**WIDER, "scope_type": "district"})
    assert d.outcome == "yielded"
    assert d.detail == {"governedBy": {"scopeType": "DISTRICT", "calendarId": "cal-school"}}
    # Already a yield row (zero terms) → nothing more to hand back.
    again = _decide(current=_own(term_count=0, yieldedTo={"scopeType": "SCHOOL"}), wider=WIDER)
    assert (again.outcome, again.reason) == ("skipped", "wider_calendar_governs")


def test_terms_are_never_replaced_with_fewer_terms():
    d = _decide(current=_own(term_count=4), terms=2)
    assert (d.outcome, d.reason) == ("skipped", "fewer_terms_than_current")
    assert d.detail == {"currentTermCount": 4, "incomingTermCount": 2}


def test_a_past_years_calendar_from_the_same_connection_gives_way_to_the_new_year():
    last_year = {**_own(term_count=4), "last_term_end": "2026-06-05"}
    # The same course, four quarters → two semesters.
    d = _decide(current=last_year, terms=2, fingerprint="d" * 64, first_start="2026-08-17")
    assert d.outcome == "published" and d.detail == {"rolledOver": True}
    # The classroom re-mapped to this year's course on the same connection.
    d = _decide(current=last_year, source={**SOURCE, "externalCourseId": "202"}, first_start="2026-08-17")
    assert d.outcome == "published" and d.detail == {"rolledOver": True}
    # A wider calendar still governs a rolled-over classroom.
    d = _decide(current=last_year, wider=WIDER, first_start="2026-08-17")
    assert d.outcome == "yielded"
    # Another connection never takes over, rollover or not.
    d = _decide(
        current=last_year, source={**SOURCE, "connectionId": OTHER_CONN}, first_start="2026-08-17"
    )
    assert (d.outcome, d.reason) == ("skipped", "other_lms_source_owns_calendar")
    # A partial re-read of the SAME year overlaps the current terms: still refused.
    this_year = {**_own(term_count=4), "last_term_end": "2027-06-04"}
    d = _decide(current=this_year, terms=2, fingerprint="e" * 64, first_start="2027-01-04")
    assert (d.outcome, d.reason) == ("skipped", "fewer_terms_than_current")
    d = _decide(current=this_year, source={**SOURCE, "externalCourseId": "202"}, first_start="2027-01-04")
    assert (d.outcome, d.reason) == ("skipped", "other_lms_source_owns_calendar")
    # A start-date-less caller disables the rule (the pre-rollover behaviour).
    assert _decide(current=last_year, terms=2, fingerprint="d" * 64).reason == "fewer_terms_than_current"


def test_a_re_mapped_course_waits_out_a_yield_row_then_takes_the_classroom():
    yield_row = {**_own(term_count=0, yieldedTo={"scopeType": "SCHOOL"}), "last_term_end": None}
    other_course = {**SOURCE, "externalCourseId": "202"}
    d = _decide(current=yield_row, wider=WIDER, source=other_course, first_start="2026-08-17")
    assert (d.outcome, d.reason) == ("skipped", "wider_calendar_governs")
    d = _decide(current=yield_row, source=other_course, first_start="2026-08-17")
    assert d.outcome == "published" and d.detail == {"rolledOver": True}
    # The yield row's own course just publishes again (no rollover to record).
    d = _decide(current=yield_row, first_start="2026-08-17")
    assert d.outcome == "published" and d.detail == {}


def test_a_reconnect_takes_over_the_calendar_of_a_connection_that_is_no_longer_live():
    reconnected = {**SOURCE, "connectionId": OTHER_CONN, "externalCourseId": "202"}
    # The owning connection is live: refused, as ever.
    d = _decide(current=_own(), source=reconnected)
    assert (d.outcome, d.reason) == ("skipped", "other_lms_source_owns_calendar")
    # It is not: the live connection takes the classroom over, and fewer
    # terms never hold it to a calendar nothing feeds any more.
    d = _decide(current=_own(term_count=4), source=reconnected, terms=2, owner_live=False)
    assert d.outcome == "published" and d.detail == {"takeover": True}
    yield_row = _own(term_count=0, yieldedTo={"scopeType": "SCHOOL", "calendarId": "cal-school"})
    d = _decide(current=yield_row, source=reconnected, owner_live=False)
    assert d.outcome == "published" and d.detail == {"takeover": True}
    # A wider calendar with terms and a hand-entered calendar still win.
    d = _decide(current=yield_row, wider=WIDER, source=reconnected, owner_live=False)
    assert (d.outcome, d.reason) == ("skipped", "wider_calendar_governs")
    manual = {"id": "cal-m", "source": "manual", "term_count": 2, "source_ref": None}
    d = _decide(current=manual, source=reconnected, owner_live=False)
    assert (d.outcome, d.reason) == ("skipped", "manual_calendar_exists")
    # The same connection is never a takeover: its own rules still apply.
    d = _decide(current=_own(term_count=4), terms=2, fingerprint="f" * 64, owner_live=False)
    assert (d.outcome, d.reason) == ("skipped", "fewer_terms_than_current")


def test_the_owner_lookup_runs_only_for_another_connections_lms_calendar():
    from brain_svc.routes.pacing import _lms_owner_live

    incoming = {"connectionId": CONN}

    def live(current) -> bool:
        return _lms_owner_live(_NeverDB(), TENANT, current, incoming)

    # Nothing to look up (the store is never touched).
    assert live(None) is True
    assert live({"source": "manual", "source_ref": None}) is True
    assert live({"source": "lms", "source_ref": {"connectionId": CONN.upper()}}) is True
    # A missing or malformed owner id names no connection: not live, no query.
    for ref in ({}, {"connectionId": "not-a-uuid"}, {"connectionId": None}, None):
        assert live({"source": "lms", "source_ref": ref}) is False


class _ConnectionDB:
    """The owner lookup's one read: the owning connection's row (or none)."""

    def __init__(self, row):
        self.row = row

    def execute(self, *a, **k):
        return self

    def mappings(self):
        return self

    def first(self):
        return self.row

    def scalar(self):
        return (self.row or {}).get("status")


def test_only_a_gone_or_disconnected_owner_is_not_live():
    from datetime import datetime

    from brain_svc.routes.pacing import _lms_owner_live

    current = {"source": "lms", "source_ref": {"connectionId": OTHER_CONN}}

    def live(row) -> bool:
        return _lms_owner_live(_ConnectionDB(row), TENANT, current, {"connectionId": CONN})

    # integration-svc reuses the row through re-auth (pending) and a failed
    # sync / queue outage / watchdog (error): transient, still the owner.
    for status in ("active", "authorized", "syncing", "pending", "error"):
        assert live({"status": status, "disconnected_at": None}) is True, status
    assert live({"status": "disconnected", "disconnected_at": datetime(2026, 10, 1)}) is False
    # A late sync failure after the disconnect flips the status back to error.
    assert live({"status": "error", "disconnected_at": datetime(2026, 10, 1)}) is False
    assert live(None) is False  # gone, or another tenant's


def test_the_same_calendar_is_unchanged_and_a_changed_one_publishes():
    d = _decide(current=_own())
    assert d.outcome == "unchanged" and d.detail == {"calendarId": "cal-own"}
    assert _decide(current=_own(), fingerprint="b" * 64).outcome == "published"
    assert _decide(current=_own(term_count=2), terms=3, fingerprint="c" * 64).outcome == "published"


def test_a_yield_row_never_answers_unchanged_once_the_wider_calendar_stops_governing():
    yield_row = _own(term_count=0, yieldedTo={"scopeType": "SCHOOL", "calendarId": "cal-school"})
    assert _decide(current=yield_row).outcome == "published"


def test_the_wider_pick_is_newest_row_per_scope_school_first():
    school_old_terms = {"id": "s1", "scope_type": "SCHOOL", "scope_id": "sch", "term_count": 2}
    school_new_empty = {"id": "s2", "scope_type": "SCHOOL", "scope_id": "sch", "term_count": 0}
    district = {"id": "d1", "scope_type": "DISTRICT", "scope_id": "lea", "term_count": 3}
    # Newest-first input: the school's CURRENT calendar is term-less, so the
    # school no longer governs (the brain rule) and the district does.
    assert select_wider_calendar([school_new_empty, district, school_old_terms])["id"] == "d1"
    assert select_wider_calendar([district, school_old_terms])["id"] == "s1"
    assert select_wider_calendar([school_new_empty]) is None
    assert select_wider_calendar([]) is None
    other_district = {"id": "d2", "scope_type": "DISTRICT", "scope_id": "lea-2", "term_count": 1}
    assert select_wider_calendar([other_district, district])["id"] == "d2"


def test_a_shared_syllabus_is_laid_on_the_school_calendar_after_a_yield(monkeypatch):
    """unit_pacing's multi-learner path takes the calendar each learner's
    classroom > school > district chain governs by — the newest row per
    scope WITH terms, as calendar_resolution does: a classroom's zero-term
    yield row hands it to the school, never back to the superseded LMS row."""
    import brain_svc.services.unit_pacing as unit_pacing

    rows = [  # newest first
        {"id": "yield", "scope_type": "CLASSROOM", "scope_id": "room", "term_count": 0},
        {"id": "school", "scope_type": "SCHOOL", "scope_id": "sch", "term_count": 2},
        {"id": "old-lms", "scope_type": "CLASSROOM", "scope_id": "room", "term_count": 2},
        {"id": "family", "scope_type": "LEARNER", "scope_id": "kid", "term_count": 1},
    ]
    monkeypatch.setattr(unit_pacing, "effective_calendar_candidates", lambda _db, _lid: rows)
    assert unit_pacing._learner_group_calendar(None, "kid")["id"] == "school"
    # Nothing with terms: the most specific group calendar still governs.
    monkeypatch.setattr(unit_pacing, "effective_calendar_candidates", lambda _db, _lid: rows[:1])
    assert unit_pacing._learner_group_calendar(None, "kid")["id"] == "yield"


def test_public_source_ref_never_carries_the_connection():
    ref = {
        "provider": "canvas_lms",
        "connectionId": CONN,
        "externalCourseId": "101",
        "externalCourseRowId": str(uuid.uuid4()),
        "fingerprint": FP,
        "timezoneSource": "provider",
        "importedAt": "2026-10-26T12:00:00.000Z",
        "yieldedTo": {"scopeType": "SCHOOL", "calendarId": "cal-school", "extra": "x"},
    }
    out = public_source_ref(ref)
    assert out == {
        "provider": "canvas_lms",
        "externalCourseId": "101",
        "timezoneSource": "provider",
        "importedAt": "2026-10-26T12:00:00.000Z",
        "yieldedTo": {"scopeType": "SCHOOL", "calendarId": "cal-school"},
    }
    assert public_source_ref(None) is None and public_source_ref("x") is None


# ---------------------------------------------------------------------------
# Route edges (no store)
# ---------------------------------------------------------------------------

TENANT = "0b8d5f0e-3a2c-4c1e-8f1e-000000000001"
CLASSROOM = "0b8d5f0e-3a2c-4c1e-8f1e-000000000002"


def _body(**over) -> dict:
    body = {
        "tenantId": TENANT,
        "classroomId": CLASSROOM,
        "source": {
            "provider": "canvas_lms",
            "connectionId": CONN,
            "externalCourseId": "101",
            "externalCourseRowId": "0b8d5f0e-3a2c-4c1e-8f1e-000000000003",
        },
        "name": "Math 5 (Canvas)",
        "timezone": "America/Chicago",
        "terms": TERMS,
        "events": EVENTS,
    }
    body.update(over)
    return body


class _NeverDB:
    def execute(self, *a, **k):  # pragma: no cover - reaching this is the bug
        raise AssertionError("store must not be touched")

    def rollback(self):
        return None


class _BrokenDB:
    def __init__(self):
        self.rolled_back = 0

    def execute(self, *a, **k):
        raise RuntimeError("connection reset")

    def rollback(self):
        self.rolled_back += 1


class _Auth:
    def __init__(self, role: str, tenant_id: str | None = None):
        self.role = role
        self.sub = "u1"
        self.user_id = "u1"
        self.tenant_id = tenant_id


def _call(body: dict, *, role="service", db=None, x_tenant_id=None):
    from brain_svc.routes.pacing import LmsCalendarImportInput, import_lms_calendar

    return asyncio.run(
        import_lms_calendar(
            LmsCalendarImportInput(**body),
            db=db or _NeverDB(),
            auth=_Auth(role),
            x_tenant_id=x_tenant_id,
            x_idempotency_key=None,
            x_correlation_id=None,
        )
    )


def test_only_service_callers_reach_the_store():
    for role in ("DISTRICT_ADMIN", "SCHOOL_ADMIN", "admin", "TEACHER", "PARENT", "LEARNER"):
        with pytest.raises(HTTPException) as exc:
            _call(_body(), role=role)
        assert exc.value.status_code == 403
        assert exc.value.detail == "internal route: service callers only"


def test_a_tenant_header_must_match_the_body():
    with pytest.raises(HTTPException) as exc:
        _call(_body(), x_tenant_id=str(uuid.uuid4()))
    assert exc.value.status_code == 403 and exc.value.detail == "tenant mismatch"
    with pytest.raises(HTTPException) as exc:
        _call(_body(), x_tenant_id="not-a-uuid")
    assert exc.value.status_code == 403


def test_a_store_error_rolls_back_and_answers_503():
    db = _BrokenDB()
    with pytest.raises(HTTPException) as exc:
        _call(_body(), db=db, x_tenant_id=TENANT.upper())
    assert exc.value.status_code == 503
    assert exc.value.detail == "lms calendar import failed; retry"
    assert db.rolled_back >= 1


def test_timezones_default_honestly():
    from brain_svc.routes.pacing import _lms_timezone

    assert _lms_timezone("America/New_York") == ("America/New_York", "provider")
    for bad in (None, "", "  ", "Mars/Olympus", "../etc/passwd", "/etc/localtime", "America/"):
        assert _lms_timezone(bad) == ("America/Chicago", "default")


@pytest.fixture()
def client(monkeypatch):
    import brain_svc.auth as auth_mod
    from brain_svc.models.database import get_db
    from brain_svc.routes import pacing

    monkeypatch.setattr(auth_mod, "INTERNAL_SERVICE_TOKEN", "ix03-test-token")
    app = FastAPI()
    app.include_router(pacing.router, prefix="/api/brain/pacing")

    def _no_db():
        yield _NeverDB()

    app.dependency_overrides[get_db] = _no_db
    return TestClient(app)


URL = "/api/brain/pacing/internal/calendars/lms-import"
SVC = {"x-service-token": "ix03-test-token"}


def test_http_body_violations_are_422(client):
    cases = [
        _body(extra="nope"),
        _body(source={**_body()["source"], "accessToken": "secret"}),
        _body(source={**_body()["source"], "provider": "blackboard"}),
        _body(tenantId="tenant-1"),
        _body(terms=[{**TERMS[0], "startDate": "2026-02-30"}]),
        _body(terms=[{**TERMS[0], "startDate": "08/17/2026"}]),
        _body(terms=[{**TERMS[0], "unexpected": 1}]),
        _body(events=[{**EVENTS[0], "title": ""}]),
        _body(events=[{**EVENTS[0], "title": "x" * 501}]),
        _body(terms=[TERMS[0]] * (MAX_LMS_TERMS + 1)),
    ]
    for body in cases:
        res = client.post(URL, json=body, headers=SVC)
        assert res.status_code == 422, body


def test_http_service_token_and_tenant_header(client):
    # No credentials → the shared auth dependency refuses.
    assert client.post(URL, json=_body()).status_code in (401, 403)
    res = client.post(URL, json=_body(), headers={**SVC, "x-tenant-id": str(uuid.uuid4())})
    assert res.status_code == 403 and res.json() == {"detail": "tenant mismatch"}
