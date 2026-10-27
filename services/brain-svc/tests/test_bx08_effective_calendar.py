"""BX08 item 6 (contract A.3) — the effective-calendar rule, pure.

Terms + timezone come from the most specific governing calendar WITH terms;
breaks are the union across the newest calendar of every governing scope. A
family learning period (a term-less LEARNER calendar) therefore adds break
days and never hides the district's terms or timezone.
"""
from __future__ import annotations

import pytest

from brain_svc.services.calendar_resolution import (
    break_covering,
    break_kind_on_date,
    build_effective_calendar,
    first_school_day_after,
    newest_per_scope,
    select_effective_calendar,
    select_term_calendar,
)


def _cal(scope, cid, *, terms=0, tz="America/Chicago", scope_id=None):
    return {"id": cid, "scope_type": scope, "scope_id": scope_id or f"{scope.lower()}-1",
            "timezone": tz, "term_count": terms, "academic_year": "2026-27"}


DISTRICT = _cal("DISTRICT", "cal-d", terms=2, tz="America/Los_Angeles", scope_id="4823640")
FAMILY = _cal("LEARNER", "cal-l", terms=0, tz="America/Chicago", scope_id="L1")


def test_term_less_family_calendar_never_replaces_district_terms():
    rows = [FAMILY, DISTRICT]  # newest first: the family period is newer
    assert select_effective_calendar(rows)["id"] == "cal-l"  # unchanged legacy pick
    assert select_term_calendar(rows)["id"] == "cal-d"


def test_learner_calendar_with_terms_still_wins_outright():
    own = _cal("LEARNER", "cal-own", terms=3, scope_id="L1")
    assert select_term_calendar([own, DISTRICT])["id"] == "cal-own"


def test_no_calendar_with_terms_falls_back_to_most_specific():
    rows = [_cal("LEARNER", "a", scope_id="L1"), _cal("DISTRICT", "b")]
    assert select_term_calendar(rows)["id"] == "a"
    assert select_term_calendar([]) is None


def test_newest_per_scope_keeps_one_row_per_scope_id():
    older = _cal("DISTRICT", "cal-d-old", terms=2, scope_id="4823640")
    room_a = _cal("CLASSROOM", "room-a", scope_id="A")
    room_b = _cal("CLASSROOM", "room-b", scope_id="B")
    ids = [r["id"] for r in newest_per_scope([room_a, DISTRICT, room_b, older])]
    assert ids == ["room-a", "cal-d", "room-b"]


def test_ix03_yield_hands_the_classroom_to_the_school_terms():
    """IX03 (twin of family test/bx08-holiday-lifecycle.test.ts): a
    hand-entered school calendar made the classroom's LMS calendar yield (a
    newer zero-term row). The newest row per scope counts first, so the
    superseded LMS row, which still has terms, never governs again."""
    yield_row = _cal("CLASSROOM", "cal-yield", scope_id="room-1")
    school = _cal("SCHOOL", "cal-school", terms=2, scope_id="school-1")
    old_lms = _cal("CLASSROOM", "cal-lms-old", terms=2, scope_id="room-1")
    assert select_term_calendar([yield_row, school, old_lms])["id"] == "cal-school"
    # A second classroom whose own calendar still has terms keeps CLASSROOM
    # precedence.
    room_2 = _cal("CLASSROOM", "cal-room-2", terms=3, scope_id="room-2")
    assert select_term_calendar([yield_row, room_2, school, old_lms])["id"] == "cal-room-2"


WINTER = {"id": "b-w", "calendar_id": "cal-d", "scope_type": "DISTRICT", "kind": "break",
          "name": "Winter break", "start_date": "2026-12-21", "end_date": "2027-01-01"}
SUMMER = {"id": "b-s", "calendar_id": "cal-d", "scope_type": "DISTRICT", "kind": "summer",
          "name": "Summer", "start_date": "2027-06-01", "end_date": "2027-08-14"}
FAMILY_TRIP = {"id": "b-f", "calendar_id": "cal-l", "scope_type": "LEARNER", "kind": "break",
               "name": "Family learning period", "start_date": "2027-03-08", "end_date": "2027-03-12"}
TERMS = [
    {"term_number": 1, "title": "Fall", "start_date": "2026-08-17", "end_date": "2026-12-18"},
    {"term_number": 2, "title": "Spring", "start_date": "2027-01-04", "end_date": "2027-05-28"},
]


def _eff():
    return build_effective_calendar(
        [FAMILY, DISTRICT], terms=TERMS, breaks=[WINTER, FAMILY_TRIP, SUMMER]
    )


def test_effective_calendar_shape_unions_breaks_and_keeps_district_terms():
    eff = _eff()
    assert eff["calendarId"] == "cal-d"
    assert eff["scope"] == {"type": "DISTRICT", "id": "4823640"}
    assert eff["timezone"] == "America/Los_Angeles"
    assert eff["terms"] == TERMS
    assert [b["id"] for b in eff["breaks"]] == ["b-w", "b-f", "b-s"]
    assert eff["breakCalendarIds"] == ["cal-l", "cal-d"]


def test_break_covering_prefers_summer_then_earliest():
    eff = _eff()
    assert break_covering(eff, "2027-03-10")["id"] == "b-f"
    assert break_kind_on_date(eff, "2027-07-04") == "summer"
    assert break_covering(eff, "2027-02-10") is None
    overlap = dict(eff, breaks=[WINTER, dict(SUMMER, start_date="2026-12-30")])
    assert break_covering(overlap, "2026-12-31")["kind"] == "summer"
    assert break_covering(None, "2027-03-10") is None


@pytest.mark.parametrize(
    ("breaks", "terms", "day", "expected"),
    [
        # Contract A.3 vectors (shared with the family-svc TS twin).
        ([("2026-12-21", "2027-01-01")], [("2026-08-17", "2026-12-18"), ("2027-01-04", "2027-05-28")],
         "2027-01-01", "2027-01-04"),
        ([("2026-11-23", "2026-11-27")], [("2026-08-17", "2026-12-18")], "2026-11-27", "2026-11-30"),
        ([("2027-06-01", "2027-08-15")], [("2027-01-04", "2027-05-28")], "2027-08-15", "2027-08-16"),
        ([("2027-03-15", "2027-03-19"), ("2027-03-22", "2027-03-26")],
         [("2027-01-04", "2027-05-28")], "2027-03-19", "2027-03-29"),
    ],
)
def test_first_school_day_vectors(breaks, terms, day, expected):
    eff = {
        "breaks": [{"start_date": s, "end_date": e, "kind": "break"} for s, e in breaks],
        "terms": [{"start_date": s, "end_date": e} for s, e in terms],
    }
    assert first_school_day_after(eff, day) == expected


def test_first_school_day_jumps_to_next_term_start_and_needs_a_calendar():
    eff = {"breaks": [], "terms": [{"start_date": "2027-08-18", "end_date": "2027-12-17"}]}
    assert first_school_day_after(eff, "2027-06-30") == "2027-08-18"
    assert first_school_day_after(None, "2027-06-30") is None
    assert first_school_day_after(eff, "not-a-date") is None
