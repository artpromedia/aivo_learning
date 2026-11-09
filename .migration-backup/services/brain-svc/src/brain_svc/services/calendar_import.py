"""ICS / CSV academic-calendar import (syllabus-sync GAP-8 closure).

Districts export closure calendars as ICS (and spreadsheets as CSV); until
this module existed those had to be re-keyed by hand into the scope-calendar
publish API. The importer converts either format into the SAME
terms/breaks payload the publish plane validates — parsing is deterministic
and lossless-by-inventory: every input event/row either becomes a term, a
break, or lands in ``skipped`` with a stated reason. Nothing is silently
dropped and nothing is invented.

ICS support is a deliberate RFC 5545 subset (what school calendar exports
actually contain): VEVENT blocks with DTSTART/DTEND (DATE and DATE-TIME
forms), SUMMARY and CATEGORIES, with folded-line unfolding. All-day DTEND
is exclusive per RFC 5545 and is normalized to the inclusive end date the
calendar tables store. Classification into break kinds uses an explicit
keyword table over CATEGORIES + SUMMARY — an event that does not read as a
school closure is skipped with that reason, because a district ICS feed
also carries board meetings and picture days that must never become
instructional pauses.
"""

from __future__ import annotations

import csv
import io
import re
from dataclasses import dataclass, field
from datetime import date, timedelta

#: Hard input cap — a district-year closure calendar is a few KB; anything
#: beyond this is not a calendar and must not reach the parser.
MAX_IMPORT_CONTENT_BYTES = 1_048_576

#: Classification is CONSERVATIVE by design: a false "break" silently
#: turns instruction days into pauses for a whole scope, while a skipped
#: real closure lands in the preview's `skipped` list WITH a reason the
#: admin can act on. So closure matching requires an explicit closure
#: word (word-bounded — "Midterm" never matches "term", "Fall Picture
#: Day" never matches anything here), events that name a school EVENT
#: (concert, picture day, registration…) are always skipped even when a
#: closure word co-occurs ("Holiday Concert"), and bare season words are
#: NOT closure signals.
_CLOSURE_RE = re.compile(
    r"\b(?:break|breaks|recess|vacation|holiday|holidays|closure|closures)\b"
    r"|no[\s-]school"
    r"|school[s]?\s+closed"
    r"|district\s+closed"
    r"|closed\s+for\b"
    r"|day\s+off"
    r"|in-?service"
    r"|professional\s+development"
    r"|teacher\s+work\s?day",
    re.IGNORECASE,
)

#: Event-type words that mark a happening ON a school day, not a closure.
#: These veto a closure match ("Holiday Concert", "Winter Break Art Fair").
_EVENT_VETO_RE = re.compile(
    r"\b(?:concert|assembly|picture|registration|meeting|dance|fair|game|"
    r"practice|tryout|rehearsal|celebration|performance|fundraiser|program|"
    r"night|spirit|graduation|ceremony|orientation|open\s+house)\b",
    re.IGNORECASE,
)

_SUMMER_RE = re.compile(r"\bsummer\b", re.IGNORECASE)

#: Word-bounded term signals ("Midterm Break" does NOT match \bterm\b —
#: "midterm" is one word; "Half Term Break" carries "break" and is
#: classified as a closure BEFORE term inference runs).
_TERM_RE = re.compile(
    r"\b(?:term|semester|quarter|trimester)\b|marking\s+period|grading\s+period",
    re.IGNORECASE,
)

#: Terms the calendar tables accept (TermInput ge=1 le=12) — enforced in
#: the parser so an out-of-range number is a row error, never a 500.
MAX_TERM_NUMBER = 12


@dataclass
class ParsedCalendar:
    """Importer output: publish-plane payload pieces + full inventory."""

    terms: list[dict] = field(default_factory=list)
    breaks: list[dict] = field(default_factory=list)
    #: Input items that did NOT become terms/breaks: [{"item", "reason"}].
    skipped: list[dict] = field(default_factory=list)
    #: Non-fatal notes (e.g. auto-assigned term numbers).
    warnings: list[str] = field(default_factory=list)


class CalendarImportError(ValueError):
    """Unrecoverable import problem; ``problems`` lists every finding so the
    operator fixes the file once, not error-by-error."""

    def __init__(self, problems: list[str]):
        super().__init__("; ".join(problems))
        self.problems = problems


def detect_import_format(content: str) -> str:
    """'ics' when the content is an iCalendar stream, else 'csv'."""
    head = content.lstrip()[:4096].upper()
    if head.startswith("BEGIN:VCALENDAR") or "BEGIN:VEVENT" in head:
        return "ics"
    return "csv"


# ---------------------------------------------------------------------------
# ICS
# ---------------------------------------------------------------------------


def _unfold_ics_lines(content: str) -> list[str]:
    """RFC 5545 §3.1: a CRLF followed by whitespace continues the prior line."""
    raw = content.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    out: list[str] = []
    for line in raw:
        if line[:1] in (" ", "\t") and out:
            out[-1] += line[1:]
        elif line.strip():
            out.append(line)
    return out


def _ics_property(line: str) -> tuple[str, dict[str, str], str] | None:
    """``NAME;PARAM=X;PARAM2=Y:VALUE`` → (NAME, {PARAM: X, ...}, VALUE)."""
    m = re.match(r"^([A-Za-z0-9-]+)((?:;[^:;=]+=[^:;]*)*):(.*)$", line)
    if not m:
        return None
    params: dict[str, str] = {}
    for part in (m.group(2) or "").split(";"):
        if "=" in part:
            k, _, v = part.partition("=")
            params[k.strip().upper()] = v.strip()
    return m.group(1).upper(), params, m.group(3)


def _parse_ics_date(value: str, params: dict[str, str]) -> tuple[date | None, bool, bool]:
    """Returns (date, is_all_day, is_midnight). DATE form YYYYMMDD;
    DATE-TIME form YYYYMMDDTHHMMSS[Z] (any timezone param — only the
    calendar day matters for pacing, matching how the calendar tables
    store dates). ``is_midnight`` marks a DATE-TIME at exactly T000000:
    RFC 5545 DTEND is non-inclusive for DATE-TIME too, so a midnight end
    is the instant the NEXT day begins, not a day of closure."""
    v = value.strip()
    all_day = params.get("VALUE", "").upper() == "DATE" or ("T" not in v and len(v) == 8)
    m = re.match(r"^(\d{4})(\d{2})(\d{2})(?:T(\d{6}))?", v)
    if not m:
        return None, all_day, False
    midnight = m.group(4) == "000000"
    try:
        return date(int(m.group(1)), int(m.group(2)), int(m.group(3))), all_day, midnight
    except ValueError:
        return None, all_day, False


#: ISO-8601 duration subset ICS exports actually use for all-day spans.
_DURATION_RE = re.compile(r"^P(?:(\d+)W)?(?:(\d+)D)?$", re.IGNORECASE)


def _classify_ics_event(summary: str, categories: str) -> str | None:
    """'summer' | 'break' for recognized school closures; None = skip.

    Conservative on purpose (see the keyword-table comment): requires an
    explicit closure word, vetoes event-type words, and treats a season
    word as a KIND refinement only — never as the closure signal itself.
    """
    haystack = f"{categories} {summary}"
    if _EVENT_VETO_RE.search(haystack):
        return None
    if not _CLOSURE_RE.search(haystack):
        return None
    if _SUMMER_RE.search(haystack):
        return "summer"
    return "break"


def classify_closure(summary: str, categories: str = "") -> str | None:
    """Public name of the ONE closure classifier (IX03): ICS events and LMS
    course-calendar events (lms_calendar_import) share the same conservative
    rule, so an LMS "Picture Day" is skipped exactly like an ICS one."""
    return _classify_ics_event(summary, categories)


#: The inventory reason every importer records for an event the classifier
#: refuses — one string, so an admin reads the same explanation whichever
#: path (ICS file or Classroom Sync) brought the event in.
NOT_A_CLOSURE_REASON = (
    "not recognized as a school closure (no explicit "
    "break/holiday/no-school wording, or names a school event)"
)


def parse_ics_calendar(content: str) -> ParsedCalendar:
    """Parse an ICS stream into break rows (school ICS feeds carry closures,
    not term structure — terms come from CSV or the publish payload)."""
    result = ParsedCalendar()
    lines = _unfold_ics_lines(content)

    in_event = False
    props: dict[str, tuple[dict[str, str], str]] = {}
    for line in lines:
        upper = line.strip().upper()
        if upper == "BEGIN:VEVENT":
            in_event = True
            props = {}
            continue
        if upper == "END:VEVENT":
            in_event = False
            summary = props.get("SUMMARY", ({}, ""))[1].strip()
            label = summary or "(no summary)"
            if "DTSTART" not in props:
                result.skipped.append({"item": label, "reason": "event has no DTSTART"})
                continue
            start_params, start_value = props["DTSTART"]
            start, _, _ = _parse_ics_date(start_value, start_params)
            if start is None:
                result.skipped.append(
                    {"item": label, "reason": f"unparseable DTSTART {start_value!r}"}
                )
                continue
            if "DTEND" in props:
                end_params, end_value = props["DTEND"]
                end, end_all_day, end_midnight = _parse_ics_date(end_value, end_params)
                if end is None:
                    result.skipped.append(
                        {"item": label, "reason": f"unparseable DTEND {end_value!r}"}
                    )
                    continue
                # RFC 5545: DTEND is EXCLUSIVE — for all-day DATE values
                # always, and for DATE-TIME values landing exactly on
                # midnight (the instant the next day begins). The calendar
                # tables store inclusive end dates.
                if (end_all_day or end_midnight) and end > start:
                    end = end - timedelta(days=1)
            elif "DURATION" in props:
                dm = _DURATION_RE.match(props["DURATION"][1].strip())
                if not dm or (dm.group(1) is None and dm.group(2) is None):
                    result.skipped.append(
                        {
                            "item": label,
                            "reason": f"unsupported DURATION {props['DURATION'][1]!r} "
                            "(only whole-day P<n>D / P<n>W spans import)",
                        }
                    )
                    continue
                days = int(dm.group(1) or 0) * 7 + int(dm.group(2) or 0)
                # Duration spans are exclusive like DTEND: P1D = one day.
                end = start + timedelta(days=max(days - 1, 0))
            else:
                end = start
            if end < start:
                result.skipped.append(
                    {"item": label, "reason": f"DTEND {end} precedes DTSTART {start}"}
                )
                continue
            categories = props.get("CATEGORIES", ({}, ""))[1]
            kind = _classify_ics_event(summary, categories)
            if kind is None:
                result.skipped.append({"item": label, "reason": NOT_A_CLOSURE_REASON})
                continue
            result.breaks.append(
                {
                    "name": summary or None,
                    "kind": kind,
                    "start_date": start.isoformat(),
                    "end_date": end.isoformat(),
                }
            )
            # Lossless-by-inventory: a recurring closure imports only its
            # first occurrence — say so instead of silently dropping the
            # other dates.
            if "RRULE" in props or "RDATE" in props:
                result.warnings.append(
                    f"'{label}' recurs (RRULE/RDATE); only the first occurrence "
                    "was imported — add the remaining closure dates via CSV or "
                    "an expanded export"
                )
            continue
        if not in_event:
            continue
        prop = _ics_property(line)
        if prop is None:
            continue
        name, params, value = prop
        if (
            name in ("DTSTART", "DTEND", "SUMMARY", "CATEGORIES", "DURATION", "RRULE", "RDATE")
            and name not in props
        ):
            props[name] = (params, value)

    if not result.breaks and not result.skipped:
        raise CalendarImportError(["ICS stream contains no VEVENT blocks"])
    return result


# ---------------------------------------------------------------------------
# CSV
# ---------------------------------------------------------------------------

_HEADER_ALIASES: dict[str, str] = {
    "type": "type",
    "row_type": "type",
    "kind": "kind",
    "break_kind": "kind",
    "name": "name",
    "title": "name",
    "summary": "name",
    "label": "name",
    "start_date": "start_date",
    "start": "start_date",
    "from": "start_date",
    "begin": "start_date",
    "begins": "start_date",
    "first_day": "start_date",
    "end_date": "end_date",
    "end": "end_date",
    "to": "end_date",
    "until": "end_date",
    "last_day": "end_date",
    "term_number": "term_number",
    "term": "term_number",
    "number": "term_number",
}

_DATE_FORMATS = (
    re.compile(r"^(?P<y>\d{4})-(?P<m>\d{1,2})-(?P<d>\d{1,2})$"),
    re.compile(r"^(?P<m>\d{1,2})/(?P<d>\d{1,2})/(?P<y>\d{4})$"),
)


def _parse_csv_date(value: str) -> date | None:
    v = value.strip()
    for pattern in _DATE_FORMATS:
        m = pattern.match(v)
        if m:
            try:
                return date(int(m.group("y")), int(m.group("m")), int(m.group("d")))
            except ValueError:
                return None
    return None


def _normalize_header(cell: str) -> str:
    return re.sub(r"[\s-]+", "_", cell.strip().lower())


def parse_csv_calendar(content: str) -> ParsedCalendar:
    """Parse a header-driven CSV into terms + breaks.

    Required columns: start date + end date (any alias). ``type`` selects
    term vs break (default break); ``kind`` refines the break kind. Every
    malformed row is reported with its line number, and one bad row fails
    the whole import — a half-imported calendar is worse than none.
    """
    result = ParsedCalendar()
    problems: list[str] = []
    reader = csv.reader(io.StringIO(content))
    rows = [(i + 1, row) for i, row in enumerate(reader) if any(c.strip() for c in row)]
    if not rows:
        raise CalendarImportError(["CSV contains no rows"])

    _header_line, header_cells = rows[0]
    columns = [_HEADER_ALIASES.get(_normalize_header(c)) for c in header_cells]
    if "start_date" not in columns or "end_date" not in columns:
        raise CalendarImportError(
            [
                "CSV header must include start and end date columns "
                "(recognized: start_date/start/from/first_day + end_date/end/to/until/last_day); "
                f"got: {', '.join(c.strip() for c in header_cells)}"
            ]
        )

    auto_term_number = 0
    auto_numbered = False
    for line_no, row in rows[1:]:
        cells: dict[str, str] = {}
        for idx, col in enumerate(columns):
            if col and idx < len(row) and row[idx].strip():
                cells[col] = row[idx].strip()

        start = _parse_csv_date(cells.get("start_date", ""))
        end = _parse_csv_date(cells.get("end_date", ""))
        if start is None or end is None:
            problems.append(
                f"row {line_no}: unparseable date(s) "
                f"start={cells.get('start_date', '')!r} end={cells.get('end_date', '')!r} "
                "(use YYYY-MM-DD or MM/DD/YYYY)"
            )
            continue
        if end < start:
            problems.append(f"row {line_no}: end date {end} precedes start date {start}")
            continue

        name = cells.get("name")
        row_type_raw = cells.get("type", "").lower()
        # Untyped rows: an explicit CLOSURE word wins first ("Half Term
        # Break" / "Midterm Break" are breaks, never terms), then a
        # word-bounded term keyword, then a bare term_number cell (a
        # term-table export whose only signal is the number column).
        if row_type_raw:
            is_term = row_type_raw in ("term", "semester", "quarter", "trimester")
        elif name is not None and _CLOSURE_RE.search(name):
            is_term = False
        elif name is not None and _TERM_RE.search(name):
            is_term = True
        else:
            is_term = "term_number" in cells
        if row_type_raw and not is_term and row_type_raw not in ("break", "holiday", "closure", "summer"):
            problems.append(
                f"row {line_no}: unknown type {row_type_raw!r} (use term or break)"
            )
            continue

        if is_term:
            if "term_number" in cells:
                try:
                    term_number = int(cells["term_number"])
                except ValueError:
                    problems.append(
                        f"row {line_no}: term_number {cells['term_number']!r} is not an integer"
                    )
                    continue
                if not (1 <= term_number <= MAX_TERM_NUMBER):
                    problems.append(
                        f"row {line_no}: term_number {term_number} is out of range "
                        f"(1..{MAX_TERM_NUMBER})"
                    )
                    continue
            else:
                auto_term_number += 1
                term_number = auto_term_number
                auto_numbered = True
                if term_number > MAX_TERM_NUMBER:
                    problems.append(
                        f"row {line_no}: more than {MAX_TERM_NUMBER} term rows — "
                        "number them explicitly or split the file"
                    )
                    continue
            result.terms.append(
                {
                    "term_number": term_number,
                    "title": name,
                    "start_date": start.isoformat(),
                    "end_date": end.isoformat(),
                }
            )
            auto_term_number = max(auto_term_number, term_number)
        else:
            kind_raw = cells.get("kind", "").lower() or row_type_raw
            if kind_raw in ("summer",) or _classify_ics_event(name or "", kind_raw) == "summer":
                kind = "summer"
            else:
                kind = "break"
            result.breaks.append(
                {
                    "name": name,
                    "kind": kind,
                    "start_date": start.isoformat(),
                    "end_date": end.isoformat(),
                }
            )

    if problems:
        raise CalendarImportError(problems)
    if auto_numbered:
        result.warnings.append(
            "term rows without term_number were numbered in file order"
        )
    if not result.terms and not result.breaks:
        raise CalendarImportError(["CSV produced no term or break rows"])
    return result


def parse_calendar_import(content: str, fmt: str | None) -> tuple[str, ParsedCalendar]:
    """Entry point: size-check, detect format when unspecified, parse."""
    if len(content.encode("utf-8", errors="replace")) > MAX_IMPORT_CONTENT_BYTES:
        raise CalendarImportError(
            [f"import content exceeds {MAX_IMPORT_CONTENT_BYTES} bytes"]
        )
    resolved = (fmt or "").strip().lower() or detect_import_format(content)
    if resolved == "ics":
        return "ics", parse_ics_calendar(content)
    if resolved == "csv":
        return "csv", parse_csv_calendar(content)
    raise CalendarImportError([f"unsupported import format {resolved!r} (use ics or csv)"])
