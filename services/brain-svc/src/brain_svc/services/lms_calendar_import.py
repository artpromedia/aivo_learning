"""IX03 item 2 — LMS course calendars become classroom calendars.

Classroom Sync (integration-svc) reads a mapped Canvas or Schoology course's
term dates (grading periods / enrollment term) and all-day course events and
hands them to brain-svc's service-only
``POST /api/brain/pacing/internal/calendars/lms-import``. This module is the
pure half of that route:

  * :func:`normalize_lms_calendar` turns the provider rows into the SAME
    terms/breaks payload the scope-calendar publish plane validates. Events
    are classified by the ONE closure classifier the ICS importer uses
    (``calendar_import.classify_closure``) — an LMS "Picture Day" or
    "Holiday Concert" is skipped with the ICS importer's reason, never turned
    into an instructional pause — and then by a STRICTER course-event veto
    (:data:`_LMS_COURSE_EVENT_VETO_RE`): an ICS import is previewed and
    committed by an admin, an LMS import publishes with no person in the
    loop, and course calendars are written by teachers ("Quiz after
    Thanksgiving Break", "Winter Break Packet Due"). Lossless-by-inventory:
    every event becomes a break or a ``skipped`` entry with its reason.
  * :func:`lms_calendar_fingerprint` makes re-imports idempotent (the same
    calendar → the same hex, whatever order the provider listed events in).
  * :func:`decide_lms_import` is the precedence rule. An LMS calendar NEVER
    overwrites a hand-entered ('manual') classroom calendar or another LMS
    course's, yields to any SCHOOL/DISTRICT calendar with terms, and never
    replaces terms with fewer terms — except that a past year's calendar
    from the same connection gives way to the new year's, and a calendar
    whose connection is no longer live (a reconnect inserts a new
    connection row) gives way to the live one. Google Classroom
    exposes no term dates, so its imports always end ``no_term_dates``
    (enforced here; integration-svc normally never calls for it at all).

No I/O here; ``routes/pacing.py`` does the reads, the lock and the publish
(through ``_publish_scope_calendar``, so plan flagging, audit, counters and
BX08's pacing refresh are identical to a hand-entered calendar).
"""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass, field
from datetime import date
from typing import Any

from brain_svc.services.calendar_import import NOT_A_CLOSURE_REASON, classify_closure
from brain_svc.services.calendar_resolution import newest_per_scope

CALENDAR_SOURCE_MANUAL = "manual"
CALENDAR_SOURCE_LMS = "lms"
LMS_CALENDAR_PROVIDERS = ("canvas_lms", "schoology", "google_classroom")
LMS_IMPORT_OUTCOMES = ("published", "unchanged", "yielded", "skipped")
LMS_SKIP_REASONS = (
    "no_term_dates",
    "validation_failed",
    "manual_calendar_exists",
    "other_lms_source_owns_calendar",
    "wider_calendar_governs",
    "fewer_terms_than_current",
)
MAX_LMS_TERMS = 12
MAX_LMS_EVENTS = 500

#: ``school_calendar_breaks.name`` / ``school_calendar_terms.title`` are
#: varchar(255); LMS event titles may be up to 500 characters
#: (integration-svc sanitizes them to that bound).
_NAME_MAX = 255

#: Wider scopes an LMS classroom calendar yields to, most specific first.
_WIDER_SCOPES = ("SCHOOL", "DISTRICT")

#: LMS-only veto, applied AFTER the shared closure classifier accepted an
#: event. A teacher's course calendar mostly holds classwork, deadlines and
#: classroom happenings that MENTION a break ("Quiz after Thanksgiving
#: Break", "Spring Break reading log due", "Holiday Party", "Brain break")
#: and one-day markers of a break's edge ("Winter Break begins", "Last day
#: before break") — none of which is the closure itself. A false break
#: pauses the class's pacing week for every learner with no one confirming
#: it; a missed closure is listed in ``skipped`` with this reason, where an
#: admin can see it. So the asymmetry decides: word-bounded, and any hit
#: skips the event.
_LMS_COURSE_EVENT_VETO_RE = re.compile(
    r"\b(?:due|deadline|quiz|quizzes|test|tests|exam|exams|assessment|homework|hw|"
    r"packet|assignment|assignments|project|projects|log|journal|worksheet|essay|"
    r"reading|review|study|lab|presentation|submit|submission|turn\s+in|"
    r"after|before|back|return|returns|resume|resumes|start|starts|begin|begins|"
    r"ends?|last\s+day|first\s+day|"
    r"party|parties|sing|sing-?along|potluck|craft|crafts|cards?|gift|gifts|"
    r"exchange|treats?|parade|movie|activity|activities|challenge|contest|club|trip|"
    r"brain|movement|snack|water|lunch|indoor|outdoor|"
    r"early\s+(?:release|dismissal)|half\s+day|minimum\s+day|make-?up)\b",
    re.IGNORECASE,
)

#: The inventory reason for an event the shared classifier accepted but the
#: LMS veto refused (contrast :data:`NOT_A_CLOSURE_REASON`).
LMS_COURSE_EVENT_REASON = (
    "course event does not read as a school closure (names classwork, a "
    "deadline, a classroom activity or the edge of a break)"
)

#: Providers whose course API exposes no term dates (contract A.1): an
#: import attributed to one never publishes, whatever rows it carries.
PROVIDERS_WITHOUT_TERM_DATES = ("google_classroom",)

#: ``integration_connections.status`` values of a connection that no
#: longer feeds its classroom calendars. Only a disconnect ends one:
#: integration-svc reuses the same row for a re-auth or a recovery from
#: ``pending``/``error`` (a failed sync, a queue outage, the stale-sync
#: watchdog), and inserts a new row only after ``disconnected``.
DEAD_CONNECTION_STATUSES = ("disconnected",)


@dataclass
class NormalizedLmsCalendar:
    """Publish-plane payload pieces + the full event inventory."""

    #: [{term_number, title, start_date, end_date}] numbered 1..n by start.
    terms: list[dict] = field(default_factory=list)
    #: [{name, kind, start_date, end_date}] sorted by start.
    breaks: list[dict] = field(default_factory=list)
    #: Events that did NOT become breaks: [{"item", "reason"}].
    skipped: list[dict] = field(default_factory=list)
    #: Machine-safe codes only (they travel back to integration-svc).
    warnings: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class LmsImportDecision:
    """What the route does with an incoming calendar: ``outcome`` is the
    response outcome it answers once carried out (``published`` = publish
    it, ``yielded`` = publish a zero-term yield row), ``reason`` is set for
    ``skipped`` (one of :data:`LMS_SKIP_REASONS`), ``detail`` carries the
    response extras (``governedBy``, ``calendarId``, term counts)."""

    outcome: str
    reason: str | None = None
    detail: dict = field(default_factory=dict)


def _field(row: dict, camel: str, snake: str) -> Any:
    value = row.get(camel)
    return row.get(snake) if value is None else value


def _iso_or_none(value: Any) -> str | None:
    if value is None:
        return None
    s = str(value).strip()[:10]
    try:
        return date.fromisoformat(s).isoformat()
    except ValueError:
        return None


def _clean_text(value: Any) -> str | None:
    if value is None:
        return None
    s = " ".join(str(value).split())
    return s or None


def normalize_lms_calendar(terms: list[dict], events: list[dict]) -> NormalizedLmsCalendar:
    """Provider terms/events (the route body's camelCase rows; snake_case
    accepted too) → the publish-plane shape.

    Terms are ordered by start date (ties: end date, provider ref) and
    numbered 1..n — provider ids never become term numbers. Each event is
    classified with :func:`classify_closure`; a non-closure is skipped with
    the ICS importer's reason, a closure-worded course event the LMS veto
    refuses with :data:`LMS_COURSE_EVENT_REASON`, an end-before-start event
    is skipped the way the ICS parser skips it, and an exact duplicate of an
    imported closure is skipped as such. Dates are NOT validated here beyond
    parsing — term problems surface through ``validate_calendar_payload``
    exactly as for a hand-entered calendar.
    """
    out = NormalizedLmsCalendar()

    term_rows = []
    for t in terms or []:
        term_rows.append(
            (
                str(_field(t, "startDate", "start_date") or ""),
                str(_field(t, "endDate", "end_date") or ""),
                str(_field(t, "externalRef", "external_ref") or ""),
                _clean_text(t.get("title")),
            )
        )
    term_rows.sort(key=lambda r: (r[0], r[1], r[2]))
    if len(term_rows) > MAX_LMS_TERMS:
        term_rows = term_rows[:MAX_LMS_TERMS]
        out.warnings.append("terms_truncated")
    for n, (start, end, _ref, title) in enumerate(term_rows, 1):
        out.terms.append(
            {
                "term_number": n,
                "title": title[:_NAME_MAX] if title else None,
                "start_date": _iso_or_none(start) or start,
                "end_date": _iso_or_none(end) or end,
            }
        )

    event_rows = list(events or [])
    if len(event_rows) > MAX_LMS_EVENTS:
        event_rows = event_rows[:MAX_LMS_EVENTS]
        out.warnings.append("events_truncated")
    seen: set[tuple[str, str, str, str]] = set()
    for e in event_rows:
        title = _clean_text(e.get("title"))
        label = title or "(no title)"
        ev_start = _iso_or_none(_field(e, "startDate", "start_date"))
        ev_end = _iso_or_none(_field(e, "endDate", "end_date"))
        if title is None:
            out.skipped.append({"item": label, "reason": "event has no title"})
            continue
        if ev_start is None or ev_end is None:
            out.skipped.append({"item": label, "reason": "event dates must be ISO dates"})
            continue
        if ev_end < ev_start:
            out.skipped.append(
                {"item": label, "reason": f"end date {ev_end} precedes start date {ev_start}"}
            )
            continue
        kind = classify_closure(title)
        if kind is None:
            out.skipped.append({"item": label, "reason": NOT_A_CLOSURE_REASON})
            continue
        if _LMS_COURSE_EVENT_VETO_RE.search(title):
            out.skipped.append({"item": label, "reason": LMS_COURSE_EVENT_REASON})
            continue
        name = title[:_NAME_MAX]
        key = (kind, name, ev_start, ev_end)
        if key in seen:
            out.skipped.append({"item": label, "reason": "duplicate of an imported closure"})
            continue
        seen.add(key)
        out.breaks.append({"name": name, "kind": kind, "start_date": ev_start, "end_date": ev_end})
    out.breaks.sort(key=lambda b: (b["start_date"], b["end_date"], b["name"]))
    return out


def lms_calendar_fingerprint(timezone: str, terms: list[dict], breaks: list[dict]) -> str:
    """sha256 hex over the calendar's identity: timezone, terms in term
    order, breaks as a sorted set. Stable across provider listing order and
    re-numbering-free (terms are already numbered by start date)."""
    payload = {
        "timezone": timezone,
        "terms": [
            [t.get("term_number"), t.get("title"), t.get("start_date"), t.get("end_date")]
            for t in sorted(terms, key=lambda t: int(t.get("term_number") or 0))
        ],
        "breaks": sorted(
            [
                [
                    str(b.get("kind") or ""),
                    str(b.get("name") or ""),
                    str(b.get("start_date") or ""),
                    str(b.get("end_date") or ""),
                ]
                for b in breaks
            ]
        ),
    }
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(encoded.encode("utf-8")).hexdigest()


def _term_count(row: dict | None) -> int:
    try:
        return int((row or {}).get("term_count") or 0)
    except (TypeError, ValueError):
        return 0


def select_wider_calendar(rows: list[dict] | None) -> dict | None:
    """Pure: the SCHOOL/DISTRICT calendar that governs the classroom, if
    any — the brain rule (``calendar_resolution``): the NEWEST row per scope
    counts, and it governs only when it HAS terms; SCHOOL beats DISTRICT,
    and among districts the newest qualifying row wins. ``rows`` are
    newest-first with ``scope_type``, ``scope_id``, ``id`` and
    ``term_count``."""
    current = newest_per_scope(rows)
    for scope in _WIDER_SCOPES:
        for row in current:
            if str(row.get("scope_type") or "").upper() == scope and _term_count(row) > 0:
                return row
    return None


def _same_connection(source_ref: dict, incoming_source: dict) -> bool:
    return str(source_ref.get("connectionId") or "").lower() == str(
        incoming_source.get("connectionId") or ""
    ).lower()


def _same_source(source_ref: dict, incoming_source: dict) -> bool:
    return _same_connection(source_ref, incoming_source) and str(
        source_ref.get("externalCourseId") or ""
    ) == str(incoming_source.get("externalCourseId") or "")


def _rolled_over(current: dict, incoming_first_term_start: str | None) -> bool:
    """The current LMS calendar is a past year's: every term it holds ended
    before the incoming calendar's first term starts (``current`` carries
    ``last_term_end``). A zero-term row (a yield row) holds no term that
    could still govern, so it counts as rolled over. A partial re-read of
    the SAME year (the provider lists only the later grading periods) still
    overlaps the current terms and never qualifies."""
    if _term_count(current) <= 0:
        return True
    last_end = _iso_or_none(current.get("last_term_end"))
    first_start = _iso_or_none(incoming_first_term_start)
    return bool(last_end and first_start and last_end < first_start)


def decide_lms_import(
    *,
    current: dict | None,
    wider: dict | None,
    incoming_source: dict,
    incoming_term_count: int,
    fingerprint: str,
    incoming_first_term_start: str | None = None,
    owner_live: bool = True,
) -> LmsImportDecision:
    """Pure precedence for one incoming LMS calendar (route rules 5-8).

    ``current`` — the newest CLASSROOM calendar of the classroom
    ``{id, source, source_ref, term_count, last_term_end}`` or None;
    ``wider`` — the governing SCHOOL/DISTRICT calendar with terms
    ``{id, scope_type}`` or None (:func:`select_wider_calendar`);
    ``incoming_source`` — ``{provider, connectionId, externalCourseId, ...}``;
    ``incoming_first_term_start`` — the incoming calendar's first term start
    (ISO date; None disables the year-rollover rule);
    ``owner_live`` — whether the connection that imported ``current`` (when
    it is another connection's LMS calendar) is still live (it exists and
    is not disconnected, :data:`DEAD_CONNECTION_STATUSES`).

    1. no incoming terms, or a provider that exposes no term dates (Google
       Classroom) → ``skipped/no_term_dates``;
    2. a hand-entered current calendar → ``skipped/manual_calendar_exists``;
       another LMS course's → ``skipped/other_lms_source_owns_calendar``;
    3. a wider calendar with terms governs → ``yielded`` when this source's
       calendar still has terms (a zero-term yield row hands the classroom
       back to the wider terms), else ``skipped/wider_calendar_governs``;
    4. this source's current calendar has more terms → ``skipped/
       fewer_terms_than_current``;
    5. same fingerprint as this source's current (non-yield) calendar →
       ``unchanged``;
    6. otherwise ``published``.

    Year rollover (IX03 deviation from contract A.5 rules 5 and 7, so a
    classroom is never stranded on last year's LMS terms, which outrank the
    school's): when the current calendar came from the SAME connection and
    every term it holds ended before the incoming first term starts, a
    re-mapped course may replace it (rule 2) and fewer terms may replace
    more (rule 4) — e.g. last year's four quarters, this year's two
    semesters. Another LIVE connection's calendar is never replaced.

    Takeover (IX03): another connection's calendar whose connection is no
    longer live (``owner_live`` False — disconnected or gone; a reconnect
    after a disconnect inserts a NEW connection row) is replaced the way a
    rollover is — rule 2 and the fewer-terms rule 4 do not apply, and the
    publish carries ``{"takeover": true}`` so the new ``source_ref`` names
    the live connection. A hand-entered calendar and a wider calendar with
    terms still win.

    A yield row carries the fingerprint of the calendar it yielded, so it
    never answers ``unchanged``: once the wider calendar stops governing,
    the same LMS calendar publishes again.
    """
    if incoming_term_count <= 0:
        return LmsImportDecision("skipped", "no_term_dates")
    if str(incoming_source.get("provider") or "") in PROVIDERS_WITHOUT_TERM_DATES:
        return LmsImportDecision("skipped", "no_term_dates")
    own = False
    rolled_over = False
    takeover = False
    current_id: str | None = None
    source_ref: dict = {}
    if current is not None:
        current_id = str(current.get("id"))
        if str(current.get("source") or CALENDAR_SOURCE_MANUAL) != CALENDAR_SOURCE_LMS:
            return LmsImportDecision("skipped", "manual_calendar_exists", {"calendarId": current_id})
        raw_ref = current.get("source_ref")
        source_ref = raw_ref if isinstance(raw_ref, dict) else {}
        same_connection = _same_connection(source_ref, incoming_source)
        rolled_over = same_connection and _rolled_over(current, incoming_first_term_start)
        takeover = not _same_source(source_ref, incoming_source) and not owner_live
        if not _same_source(source_ref, incoming_source) and not rolled_over and not takeover:
            return LmsImportDecision(
                "skipped", "other_lms_source_owns_calendar", {"calendarId": current_id}
            )
        own = True
    if wider is not None:
        governed_by = {
            "scopeType": str(wider.get("scope_type") or "").upper(),
            "calendarId": str(wider.get("id")),
        }
        if own and _term_count(current) > 0:
            return LmsImportDecision("yielded", None, {"governedBy": governed_by})
        return LmsImportDecision("skipped", "wider_calendar_governs", {"governedBy": governed_by})
    if own and not rolled_over and not takeover and _term_count(current) > incoming_term_count:
        return LmsImportDecision(
            "skipped",
            "fewer_terms_than_current",
            {"currentTermCount": _term_count(current), "incomingTermCount": incoming_term_count},
        )
    if (
        own
        and _same_source(source_ref, incoming_source)
        and not source_ref.get("yieldedTo")
        and source_ref.get("fingerprint") == fingerprint
    ):
        return LmsImportDecision("unchanged", None, {"calendarId": current_id})
    if rolled_over and (_term_count(current) > 0 or not _same_source(source_ref, incoming_source)):
        return LmsImportDecision("published", None, {"rolledOver": True})
    if takeover:
        return LmsImportDecision("published", None, {"takeover": True})
    return LmsImportDecision("published")


def public_source_ref(source_ref: Any) -> dict | None:
    """The adult-facing projection of a calendar's ``source_ref`` (GET
    scope calendar): which provider/course and how the timezone was chosen —
    never the connection id or anything credential-adjacent."""
    if not isinstance(source_ref, dict):
        return None
    out = {
        "provider": source_ref.get("provider"),
        "externalCourseId": source_ref.get("externalCourseId"),
        "timezoneSource": source_ref.get("timezoneSource"),
        "importedAt": source_ref.get("importedAt"),
    }
    yielded = source_ref.get("yieldedTo")
    if isinstance(yielded, dict):
        out["yieldedTo"] = {
            "scopeType": yielded.get("scopeType"),
            "calendarId": yielded.get("calendarId"),
        }
    return out
