"""ICS/CSV calendar import (GAP-8 closure) — parser + route contract.

Parser tests are pure (no DB). Route tests use the same direct-invocation
pattern as the event-worker suite: auth failures and preview mode must
never touch the store (``_NeverDB`` raises on any access). The commit path
against real Postgres lives in ``test_pacing_curriculum_sync_realdb.py``
alongside the other publish-plane tests.
"""

from __future__ import annotations

import asyncio

import pytest
from fastapi import HTTPException

from brain_svc.services.calendar_import import (
    MAX_IMPORT_CONTENT_BYTES,
    CalendarImportError,
    detect_import_format,
    parse_calendar_import,
    parse_csv_calendar,
    parse_ics_calendar,
)

# ---------------------------------------------------------------------------
# ICS parsing
# ---------------------------------------------------------------------------

ICS_DISTRICT = "\r\n".join(
    [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//District 12//School Calendar//EN",
        "BEGIN:VEVENT",
        "UID:1@district",
        "DTSTART;VALUE=DATE:20261123",
        "DTEND;VALUE=DATE:20261128",  # exclusive per RFC 5545 → inclusive 11-27
        "SUMMARY:Thanksgiving Brea",
        " k",  # folded line (RFC 5545 §3.1)
        "END:VEVENT",
        "BEGIN:VEVENT",
        "UID:2@district",
        "DTSTART;VALUE=DATE:20261221",
        "DTEND;VALUE=DATE:20270102",
        "SUMMARY:Winter Break",
        "END:VEVENT",
        "BEGIN:VEVENT",
        "UID:3@district",
        "DTSTART;VALUE=DATE:20270614",
        "DTEND;VALUE=DATE:20270820",
        "SUMMARY:Summer Vacation",
        "END:VEVENT",
        "BEGIN:VEVENT",
        "UID:4@district",
        "DTSTART;VALUE=DATE:20261005",
        "SUMMARY:Board Meeting",
        "END:VEVENT",
        "BEGIN:VEVENT",
        "UID:5@district",
        "DTSTART:20261111T090000Z",
        "DTEND:20261111T150000Z",
        "SUMMARY:Veterans Day Holiday",
        "END:VEVENT",
        "END:VCALENDAR",
    ]
)


def test_ics_parses_closures_with_exclusive_all_day_dtend_and_folded_lines():
    parsed = parse_ics_calendar(ICS_DISTRICT)
    by_name = {b["name"]: b for b in parsed.breaks}

    # Folded SUMMARY reassembled; all-day DTEND normalized to inclusive.
    assert by_name["Thanksgiving Break"]["start_date"] == "2026-11-23"
    assert by_name["Thanksgiving Break"]["end_date"] == "2026-11-27"
    assert by_name["Thanksgiving Break"]["kind"] == "break"

    assert by_name["Winter Break"]["end_date"] == "2027-01-01"

    # "Summer" classifies as the summer kind (summer-bridge selection).
    assert by_name["Summer Vacation"]["kind"] == "summer"

    # DATE-TIME form: the calendar day is what pacing stores.
    assert by_name["Veterans Day Holiday"]["start_date"] == "2026-11-11"
    assert by_name["Veterans Day Holiday"]["end_date"] == "2026-11-11"

    # Inventory honesty: the board meeting is skipped WITH a reason, never
    # silently dropped and never turned into an instructional pause.
    assert len(parsed.breaks) == 4
    assert len(parsed.skipped) == 1
    assert parsed.skipped[0]["item"] == "Board Meeting"
    assert "not recognized as a school closure" in parsed.skipped[0]["reason"]


def test_ics_skips_unparseable_events_with_reasons():
    ics = "\n".join(
        [
            "BEGIN:VCALENDAR",
            "BEGIN:VEVENT",
            "SUMMARY:Mystery Break",
            "END:VEVENT",  # no DTSTART
            "BEGIN:VEVENT",
            "DTSTART;VALUE=DATE:20261210",
            "DTEND;VALUE=DATE:20261201",  # end precedes start
            "SUMMARY:Backwards Break",
            "END:VEVENT",
            "END:VCALENDAR",
        ]
    )
    parsed = parse_ics_calendar(ics)
    assert parsed.breaks == []
    reasons = {s["item"]: s["reason"] for s in parsed.skipped}
    assert "no DTSTART" in reasons["Mystery Break"]
    assert "precedes" in reasons["Backwards Break"]


def test_ics_without_events_is_an_error():
    with pytest.raises(CalendarImportError):
        parse_ics_calendar("BEGIN:VCALENDAR\nEND:VCALENDAR")


def test_ics_categories_can_classify_summer():
    ics = "\n".join(
        [
            "BEGIN:VEVENT",
            "DTSTART;VALUE=DATE:20270601",
            "DTEND;VALUE=DATE:20270701",
            "SUMMARY:Extended Closure",
            "CATEGORIES:Summer",
            "END:VEVENT",
        ]
    )
    parsed = parse_ics_calendar(ics)
    assert parsed.breaks[0]["kind"] == "summer"


def test_ics_classification_is_conservative_about_non_closures():
    """Season words and event names must NEVER become instructional pauses
    (adversarial-review finding): a false break silently pauses teaching
    for a whole scope, while a skipped closure is visible in the preview."""
    ics_lines = ["BEGIN:VCALENDAR"]
    for i, summary in enumerate(
        [
            "Fall Picture Day",
            "First Day of Spring Semester",
            "Summer School Registration Opens",
            "Winter Concert",
            "Holiday Concert",
            "Spring Break Art Fair",
        ]
    ):
        ics_lines += [
            "BEGIN:VEVENT",
            f"DTSTART;VALUE=DATE:2026090{i + 1}",
            f"SUMMARY:{summary}",
            "END:VEVENT",
        ]
    ics_lines.append("END:VCALENDAR")
    parsed = parse_ics_calendar("\n".join(ics_lines))
    assert parsed.breaks == []
    assert len(parsed.skipped) == 6


def test_ics_datetime_midnight_dtend_is_exclusive():
    # RFC 5545: DTEND is non-inclusive for DATE-TIME too — a midnight end
    # is the instant the NEXT day begins, not a closure day.
    ics = "\n".join(
        [
            "BEGIN:VEVENT",
            "DTSTART:20261125T000000",
            "DTEND:20261128T000000",
            "SUMMARY:Thanksgiving Break",
            "END:VEVENT",
        ]
    )
    parsed = parse_ics_calendar(ics)
    assert parsed.breaks[0]["start_date"] == "2026-11-25"
    assert parsed.breaks[0]["end_date"] == "2026-11-27"


def test_ics_recurring_closure_warns_instead_of_silently_collapsing():
    ics = "\n".join(
        [
            "BEGIN:VEVENT",
            "DTSTART;VALUE=DATE:20260904",
            "SUMMARY:No School - Staff Development",
            "RRULE:FREQ=MONTHLY;COUNT=9",
            "END:VEVENT",
        ]
    )
    parsed = parse_ics_calendar(ics)
    assert len(parsed.breaks) == 1
    assert any("recurs" in w and "first occurrence" in w for w in parsed.warnings)


def test_ics_duration_whole_day_spans_import():
    ics = "\n".join(
        [
            "BEGIN:VEVENT",
            "DTSTART;VALUE=DATE:20261123",
            "DURATION:P5D",
            "SUMMARY:Thanksgiving Break",
            "END:VEVENT",
            "BEGIN:VEVENT",
            "DTSTART:20261201T090000",
            "DURATION:PT2H",
            "SUMMARY:Winter Break Planning Holiday",
            "END:VEVENT",
        ]
    )
    parsed = parse_ics_calendar(ics)
    assert parsed.breaks[0]["end_date"] == "2026-11-27"  # P5D exclusive → 5 days
    assert any("unsupported DURATION" in s["reason"] for s in parsed.skipped)


# ---------------------------------------------------------------------------
# CSV parsing
# ---------------------------------------------------------------------------

CSV_FULL = "\n".join(
    [
        "Type,Name,Start Date,End Date,Term Number,Kind",
        "term,Fall Term,2026-08-24,2026-12-18,1,",
        "term,Spring Term,2027-01-04,2027-05-28,2,",
        "break,Thanksgiving Break,2026-11-23,2026-11-27,,",
        "break,Summer,2027-06-01,2027-08-20,,summer",
    ]
)


def test_csv_parses_terms_and_breaks_with_header_aliases():
    parsed = parse_csv_calendar(CSV_FULL)
    assert [t["term_number"] for t in parsed.terms] == [1, 2]
    assert parsed.terms[0]["title"] == "Fall Term"
    assert parsed.terms[0]["start_date"] == "2026-08-24"
    kinds = {b["name"]: b["kind"] for b in parsed.breaks}
    assert kinds == {"Thanksgiving Break": "break", "Summer": "summer"}
    assert parsed.warnings == []


def test_csv_auto_numbers_terms_in_file_order_with_a_warning():
    csv_text = "\n".join(
        [
            "type,name,start,end",
            "term,First Semester,2026-08-24,2026-12-18",
            "term,Second Semester,2027-01-04,2027-05-28",
        ]
    )
    parsed = parse_csv_calendar(csv_text)
    assert [t["term_number"] for t in parsed.terms] == [1, 2]
    assert any("numbered in file order" in w for w in parsed.warnings)


def test_csv_accepts_us_dates_and_default_break_type():
    csv_text = "\n".join(
        [
            "name,start_date,end_date",
            "Winter Break,12/21/2026,01/01/2027",
        ]
    )
    parsed = parse_csv_calendar(csv_text)
    assert parsed.terms == []
    assert parsed.breaks[0]["start_date"] == "2026-12-21"
    assert parsed.breaks[0]["end_date"] == "2027-01-01"
    assert parsed.breaks[0]["kind"] == "break"


def test_csv_untyped_break_names_with_term_substrings_stay_breaks():
    """Adversarial-review finding: 'Half Term Break' / 'Midterm Break'
    must classify as CLOSURES — the closure word wins before term
    inference, and 'midterm' never matches a word-bounded 'term'."""
    csv_text = "\n".join(
        [
            "name,start_date,end_date",
            "Half Term Break,2026-10-26,2026-10-30",
            "Midterm Break,2027-02-15,2027-02-19",
        ]
    )
    parsed = parse_csv_calendar(csv_text)
    assert parsed.terms == []
    assert [b["name"] for b in parsed.breaks] == ["Half Term Break", "Midterm Break"]
    assert all(b["kind"] == "break" for b in parsed.breaks)


def test_csv_term_number_only_tables_classify_as_terms():
    """A term-table export whose only signal is the number column."""
    csv_text = "\n".join(
        [
            "term,start,end",
            "1,2026-08-15,2026-12-18",
            "2,2027-01-05,2027-05-28",
        ]
    )
    parsed = parse_csv_calendar(csv_text)
    assert parsed.breaks == []
    assert [t["term_number"] for t in parsed.terms] == [1, 2]


def test_csv_out_of_range_term_numbers_are_row_problems():
    with pytest.raises(CalendarImportError) as exc:
        parse_csv_calendar(
            "type,name,term_number,start,end\nterm,Zero,0,2026-08-15,2026-12-18"
        )
    assert any("out of range" in p for p in exc.value.problems)

    thirteen = ["type,name,start,end"] + [
        f"term,Term {i},2026-0{(i % 8) + 1}-01,2026-0{(i % 8) + 1}-02" for i in range(13)
    ]
    with pytest.raises(CalendarImportError) as exc:
        parse_csv_calendar("\n".join(thirteen))
    assert any("more than 12 term rows" in p for p in exc.value.problems)


def test_csv_reports_every_bad_row_with_line_numbers():
    csv_text = "\n".join(
        [
            "type,name,start,end",
            "break,OK Break,2026-11-23,2026-11-27",
            "break,Bad Date,2026-13-40,2026-11-27",
            "gala,Fundraiser,2026-10-01,2026-10-01",
            "break,Backwards,2026-11-27,2026-11-23",
        ]
    )
    with pytest.raises(CalendarImportError) as exc:
        parse_csv_calendar(csv_text)
    problems = "\n".join(exc.value.problems)
    assert "row 3" in problems and "unparseable date" in problems
    assert "row 4" in problems and "unknown type 'gala'" in problems
    assert "row 5" in problems and "precedes" in problems
    assert len(exc.value.problems) == 3


def test_csv_requires_date_columns():
    with pytest.raises(CalendarImportError) as exc:
        parse_csv_calendar("name,kind\nWinter,break")
    assert "must include start and end date columns" in exc.value.problems[0]


def test_csv_empty_is_an_error():
    with pytest.raises(CalendarImportError):
        parse_csv_calendar("\n\n")


# ---------------------------------------------------------------------------
# Entry point: detection + size cap
# ---------------------------------------------------------------------------


def test_format_detection_and_entry_point():
    assert detect_import_format(ICS_DISTRICT) == "ics"
    assert detect_import_format(CSV_FULL) == "csv"
    fmt, parsed = parse_calendar_import(ICS_DISTRICT, None)
    assert fmt == "ics" and len(parsed.breaks) == 4
    fmt, parsed = parse_calendar_import(CSV_FULL, "csv")
    assert fmt == "csv" and len(parsed.terms) == 2


def test_entry_point_rejects_unknown_format_and_oversize_content():
    with pytest.raises(CalendarImportError):
        parse_calendar_import(CSV_FULL, "xlsx")
    with pytest.raises(CalendarImportError):
        parse_calendar_import("x" * (MAX_IMPORT_CONTENT_BYTES + 1), "csv")


# ---------------------------------------------------------------------------
# Route contract (no store): auth fails closed, preview never writes.
# ---------------------------------------------------------------------------


class _Auth:
    def __init__(self, role: str, tenant_id: str | None = None):
        self.role = role
        self.sub = "u1"
        self.user_id = "u1"
        self.tenant_id = tenant_id


class _NeverDB:
    """Preview/auth paths must reject or answer before ANY store access."""

    def execute(self, *a, **k):  # pragma: no cover - reaching this is the bug
        raise AssertionError("store must not be touched")

    def rollback(self):
        return None


def _import(role: str, *, content: str, fmt: str | None = None, commit: bool = False,
            scope_type: str = "DISTRICT"):
    from brain_svc.routes.pacing import ScopeCalendarImportInput, import_scope_calendar

    return asyncio.run(
        import_scope_calendar(
            scope_type,
            "district-1",
            ScopeCalendarImportInput(content=content, format=fmt, commit=commit),
            db=_NeverDB(),
            auth=_Auth(role, tenant_id="t1"),
        )
    )


def test_import_route_refuses_non_admin_callers():
    for role in ("PARENT", "TEACHER", "LEARNER", "CAREGIVER"):
        with pytest.raises(HTTPException) as exc:
            _import(role, content=CSV_FULL)
        assert exc.value.status_code == 403


def test_import_route_rejects_bad_scope_type():
    with pytest.raises(HTTPException) as exc:
        _import("DISTRICT_ADMIN", content=CSV_FULL, scope_type="GALAXY")
    assert exc.value.status_code == 400


def test_import_preview_parses_without_touching_the_store():
    out = _import("DISTRICT_ADMIN", content=ICS_DISTRICT)
    assert out["committed"] is False
    assert out["format"] == "ics"
    assert len(out["breaks"]) == 4
    assert out["skipped"][0]["item"] == "Board Meeting"
    assert out["validationProblems"] == []


OVERLAPPING_TERMS_CSV = "\n".join(
    [
        "type,name,start,end,term_number",
        "term,Fall,2026-08-24,2026-12-18,1",
        "term,Overlap,2026-12-01,2027-05-28,2",
    ]
)


def test_import_preview_surfaces_publish_plane_validation_problems():
    # Overlapping terms parse fine but fail the SHARED publish validation;
    # the preview lists that so the admin fixes the file before commit —
    # and the commit path refuses with 422, store untouched.
    out = _import("DISTRICT_ADMIN", content=OVERLAPPING_TERMS_CSV)
    assert out["committed"] is False
    assert any("overlap" in p for p in out["validationProblems"])

    with pytest.raises(HTTPException) as exc:
        _import("DISTRICT_ADMIN", content=OVERLAPPING_TERMS_CSV, commit=True)
    assert exc.value.status_code == 422
    assert any("overlap" in p for p in exc.value.detail["problems"])


def test_import_route_maps_parse_errors_to_422_with_problems():
    with pytest.raises(HTTPException) as exc:
        _import("DISTRICT_ADMIN", content="name,kind\nWinter,break")
    assert exc.value.status_code == 422
    assert "problems" in exc.value.detail


def test_import_route_scope_matrix_blocks_privilege_widening():
    # A SCHOOL_ADMIN may never publish a DISTRICT-wide calendar.
    with pytest.raises(HTTPException) as exc:
        _import("SCHOOL_ADMIN", content=CSV_FULL, scope_type="DISTRICT")
    assert exc.value.status_code == 403
    # …but SCHOOL scope stays available to them (preview touches no store).
    out = _import("SCHOOL_ADMIN", content=CSV_FULL, scope_type="SCHOOL")
    assert out["committed"] is False
