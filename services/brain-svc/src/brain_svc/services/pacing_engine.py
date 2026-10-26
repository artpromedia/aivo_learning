"""Phase 2 — calendar-driven weekly pacing.

Pure functions that turn an AI-generated scope-&-sequence into a dated,
week-by-week plan aligned to a school calendar. Instruction is paced one
"unit-week" per calendar week and pauses over breaks (holidays/summer), so the
plan stays in step with the learner's actual school year. Break weeks are
emitted with ``kind="break"`` so a later phase can fill them with holiday-prep
content.

These functions are intentionally side-effect free (no DB, no LLM) so they can
be unit-tested deterministically.
"""

from __future__ import annotations

import re
from datetime import date, timedelta
from itertools import pairwise
from typing import Any

# Scope-&-sequence provenance. The default scope is AI-generated
# (curriculum_engine); when a parent/teacher uploads a whole-term syllabus
# (Sprint 6) the parsed term scope is used verbatim instead of the
# AI-guessed scope. Pacing stays break-aware regardless of source.
SCOPE_SOURCE_AI = "ai_scope_sequence"
SCOPE_SOURCE_UPLOADED_TERM = "uploaded_term_syllabus"

# BX08 (contract A.2): pacing-week kinds. A break week is ``summer`` when ANY
# break overlapping it is a summer break (summer wins, same rule as the
# day-level break kind), else ``break``. ``holiday_prep`` is a legacy row kind
# some stored plans still carry; every consumer that asks "is this week a
# break?" tests membership in BREAK_WEEK_KINDS, never equality with "break".
WEEK_KIND_INSTRUCTION = "instruction"
WEEK_KIND_BREAK = "break"
WEEK_KIND_SUMMER = "summer"
BREAK_WEEK_KINDS = frozenset({WEEK_KIND_BREAK, WEEK_KIND_SUMMER, "holiday_prep"})


def _parse_date(v: Any) -> date | None:
    if isinstance(v, date):
        return v
    if isinstance(v, str) and v.strip():
        try:
            return date.fromisoformat(v.strip()[:10])
        except ValueError:
            return None
    return None


def _clean_list(v: Any) -> list[str]:
    if not isinstance(v, list):
        return []
    return [str(x).strip() for x in v if x is not None and str(x).strip()]


def flatten_unit_weeks(scope_sequence: dict) -> list[dict]:
    """Expand terms -> units into one entry per instructional week.

    A unit with ``duration_weeks: 3`` yields three identical unit-weeks so the
    pacing walk can lay them onto the calendar one week at a time.
    """
    out: list[dict] = []
    for term in scope_sequence.get("terms", []) or []:
        term_number = term.get("term_number")
        for unit in term.get("units", []) or []:
            try:
                weeks = int(unit.get("duration_weeks"))
            except (TypeError, ValueError):
                weeks = 1
            weeks = max(1, weeks)
            objectives = _clean_list(unit.get("learning_objectives"))
            title = unit.get("title")
            topics = objectives or ([str(title)] if title else [])
            entry = {
                "term_number": term_number,
                "unit_title": title,
                "topics": topics,
                "standards": _clean_list(unit.get("standards_addressed")),
                "objectives": objectives,
                "vocabulary": _clean_list(unit.get("key_vocabulary")),
            }
            out.extend(dict(entry) for _ in range(weeks))
    return out


def _overlapping_breaks(week_start: date, week_end: date, breaks: list[dict]) -> list[dict]:
    out: list[dict] = []
    for b in breaks:
        bs = _parse_date(b.get("start_date"))
        be = _parse_date(b.get("end_date"))
        if bs is None or be is None:
            continue
        # Inclusive overlap between [week_start, week_end] and [bs, be].
        if week_start <= be and bs <= week_end:
            out.append(b)
    return out


def _overlapping_break(week_start: date, week_end: date, breaks: list[dict]) -> dict | None:
    hits = _overlapping_breaks(week_start, week_end, breaks)
    return hits[0] if hits else None


def _break_week_row(week_index: int, ws: date, we: date, hits: list[dict]) -> dict:
    """One break/summer pacing row. Summer wins: if any overlapping break is
    a summer break the week is ``summer`` and carries that break's name."""
    summer = next((b for b in hits if str(b.get("kind") or "") == "summer"), None)
    named = summer or hits[0]
    return {
        "week_index": week_index,
        "week_start": ws.isoformat(),
        "week_end": we.isoformat(),
        "kind": WEEK_KIND_SUMMER if summer is not None else WEEK_KIND_BREAK,
        "term_number": None,
        "unit_title": named.get("name"),
        "topics": [],
        "standards": [],
        "objectives": [],
        "vocabulary": [],
    }


def build_pacing_weeks(
    scope_sequence: dict,
    breaks: list[dict] | None,
    plan_start: Any,
    max_weeks: int = 120,
    *,
    skip_unit_weeks: int = 0,
    start_week_index: int = 0,
    trailing_breaks: bool = True,
    trailing_horizon_days: int = 366,
) -> list[dict]:
    """Lay the scope-&-sequence onto a weekly calendar starting at ``plan_start``.

    Each calendar week (7 days) gets either the next instructional unit-week or,
    if it overlaps a break, a break placeholder (instruction pauses) whose kind
    is ``summer`` when a summer break overlaps it, else ``break``.

    BX08 (contract A.2) — trailing breaks: once every instructional unit-week
    is placed the walk continues on the same 7-day grid and emits a
    break/summer row for each later week that overlaps a break starting within
    ``trailing_horizon_days`` of the last placed week's end — so the summer
    after a short scope has weeks of kind ``summer`` and the resolver can place
    a summer date. Weeks overlapping no break are NOT emitted (no invented
    instruction); ``week_index`` stays contiguous while dates may skip. The pass
    is bounded by the horizon and by ``max_weeks`` (which counts EVERY emitted
    row).

    ``skip_unit_weeks`` / ``start_week_index`` support the explicit rebase
    action (WS9): a mid-plan re-lay skips the unit-weeks already taught and
    continues numbering after the preserved history, so elapsed weeks stay
    byte-identical while only the future is re-laid onto the new calendar.
    """
    all_unit_weeks = flatten_unit_weeks(scope_sequence)
    unit_weeks = all_unit_weeks[max(0, skip_unit_weeks):]
    breaks = breaks or []
    start = _parse_date(plan_start)
    if start is None:
        raise ValueError("plan_start must be a date or ISO date string")

    weeks: list[dict] = []
    cursor = start
    placed = 0  # index into unit_weeks
    week_index = start_week_index
    while placed < len(unit_weeks) and (week_index - start_week_index) < max_weeks:
        ws = cursor
        we = cursor + timedelta(days=6)
        hits = _overlapping_breaks(ws, we, breaks)
        if hits:
            weeks.append(_break_week_row(week_index, ws, we, hits))
        else:
            uw = unit_weeks[placed]
            placed += 1
            weeks.append(
                {
                    "week_index": week_index,
                    "week_start": ws.isoformat(),
                    "week_end": we.isoformat(),
                    "kind": "instruction",
                    "term_number": uw["term_number"],
                    "unit_title": uw["unit_title"],
                    "topics": uw["topics"],
                    "standards": uw["standards"],
                    "objectives": uw["objectives"],
                    "vocabulary": uw["vocabulary"],
                }
            )
        week_index += 1
        cursor = we + timedelta(days=1)

    # An empty scope is not a plan: no trailing rows are invented for it.
    if trailing_breaks and all_unit_weeks and placed >= len(unit_weeks):
        # Anchor the horizon on the last placed week (or the plan start when
        # nothing was left to place, e.g. a rebase after the last unit).
        anchor = (cursor - timedelta(days=1)) if weeks else start
        horizon = anchor + timedelta(days=max(0, int(trailing_horizon_days)))
        in_horizon: list[tuple[date, date, dict]] = []
        for b in breaks:
            bs = _parse_date(b.get("start_date"))
            be = _parse_date(b.get("end_date"))
            if bs is None or be is None or be < bs or bs > horizon:
                continue
            in_horizon.append((bs, be, b))
        horizon_breaks = [b for _bs, _be, b in in_horizon]
        while (week_index - start_week_index) < max_weeks:
            if not any(be >= cursor for _bs, be, _b in in_horizon):
                break
            ws = cursor
            we = cursor + timedelta(days=6)
            hits = _overlapping_breaks(ws, we, horizon_breaks)
            if hits:
                weeks.append(_break_week_row(week_index, ws, we, hits))
                week_index += 1
            cursor = we + timedelta(days=1)
    return weeks


# Full K-12 ladder. The bridge/transition logic must work across every
# supported boundary (K→1, elementary→middle, middle→high, and the terminal
# grade-12 → post-secondary/transition path) — NOT cap at grade 8. Catalogue
# coverage is a separate concern: a resolvable next grade whose jurisdiction
# has no seeded catalogue units still degrades to plain holiday prep (because
# ``fetch_next_grade_units`` returns ``[]``), so extending the ladder never
# fabricates content — it only stops silently mis-classifying secondary
# learners as "terminal".
_GRADE_LADDER = ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]

# US-typical grade-band groupings, used to label which boundary a promotion
# crosses (so the summer bridge / next-grade prep can name it correctly).
_ELEMENTARY = {"K", "1", "2", "3", "4", "5"}
_MIDDLE = {"6", "7", "8"}
_HIGH = {"9", "10", "11", "12"}

#: Sentinel "grade" for the post-12 transition / maintenance path. Grade 12 has
#: no next academic grade; instead of returning None (which is ambiguous with
#: "unparseable"), ``grade_transition`` marks it terminal so callers can route
#: to the configured post-secondary / transition / maintenance experience.
GRADE_TERMINAL = "transition"


def normalize_grade(grade: str | None) -> str | None:
    """Canonicalise a free-form grade ("K", "kindergarten", "Grade 3", "12")
    to a ladder token, or None when unparseable / out of range."""
    raw = str(grade or "").strip().lower()
    if raw in ("k", "kindergarten", "0", "pre-k", "prek", "pk", "tk"):
        return "K"
    m = re.search(r"(\d{1,2})", raw)
    if not m:
        return None
    g = m.group(1)
    return g if g in _GRADE_LADDER else None


def grade_band_of(grade: str | None) -> str | None:
    """elementary | middle | high for a free-form grade, or None."""
    g = normalize_grade(grade)
    if g is None:
        return None
    if g in _ELEMENTARY:
        return "elementary"
    if g in _MIDDLE:
        return "middle"
    return "high"


def next_grade_band(grade: str | None) -> str | None:
    """Next grade after a free-form grade value ("K", "3", "Grade 7", "12").

    Walks the full K→1→…→12 ladder. Returns None at the terminal boundary
    (grade 12 has no next academic grade — use :func:`grade_transition` to
    detect the post-secondary path) or when the grade is unparseable. Callers
    fall back to plain holiday prep, never guess.
    """
    current = normalize_grade(grade)
    if current is None:
        return None
    idx = _GRADE_LADDER.index(current)
    if idx + 1 >= len(_GRADE_LADDER):
        return None
    return _GRADE_LADDER[idx + 1]


# ---------------------------------------------------------------------------
# BX08 (contract A.1) — per-subject delivery level → the preview band
# ---------------------------------------------------------------------------

#: Python twin of ``SUBJECT_KEY_ALIASES`` in packages/scoring/src/
#: delivery-level.ts. ``curriculum_alignment.delivery_levels`` is keyed by the
#: TS ``canonicalSubjectKey`` output, so this table must stay identical —
#: tests/test_bx08_next_delivery_band.py parses the TS object and asserts
#: every entry maps the same way.
SUBJECT_KEY_ALIASES: dict[str, str] = {
    "math": "math",
    "mathematics": "math",
    "reading": "reading",
    "ela": "reading",
    "english": "reading",
    "english language arts": "reading",
    "reading & writing": "reading",
    "reading and writing": "reading",
    "writing": "writing",
    "science": "science",
    "social": "social",
    "sel": "social",
    "social-emotional learning": "social",
    "social emotional learning": "social",
    "social emotional": "social",
    "feelings & sel": "social",
    "feelings and sel": "social",
    "speech": "speech",
    "speech & language therapy": "speech",
    "speech and language therapy": "speech",
    "executive function": "executive-function",
    "life skills": "life-skills",
    "life skills & executive function": "life-skills",
    "life skills and executive function": "life-skills",
    "executive function & life skills": "life-skills",
    "executive function and life skills": "life-skills",
    "social studies": "social-studies",
    "history": "social-studies",
    "history & social studies": "social-studies",
    "history and social studies": "social-studies",
    "coding": "coding",
    "coding & computational thinking": "coding",
    "coding and computational thinking": "coding",
    "geography": "geography",
    "geography & world cultures": "geography",
    "geography and world cultures": "geography",
    "music": "music",
    "music & rhythm": "music",
    "music and rhythm": "music",
    "physical education": "physical-education",
    "physical education & health": "physical-education",
    "physical education and health": "physical-education",
    "pe health": "physical-education",
    "pe": "physical-education",
    "world languages": "world-languages",
    "engineering": "engineering",
    "stem & engineering": "engineering",
    "stem and engineering": "engineering",
    "stem engineering": "engineering",
    "art": "art",
    "creative arts": "art",
    "creative arts & expression": "art",
    "creative arts and expression": "art",
}


def canonical_subject_key(raw: str | None) -> str | None:
    """Python twin of ``canonicalSubjectKey`` (delivery-level.ts): lowercase,
    ``_`` → space, alias lookup (also with ``-`` → space), else a stable slug
    (``&`` → `` and ``, non-alphanumerics → ``-``, trimmed)."""
    if raw is None:
        return None
    lowered = re.sub(r"_+", " ", str(raw).strip().lower())
    if not lowered:
        return None
    direct = SUBJECT_KEY_ALIASES.get(lowered) or SUBJECT_KEY_ALIASES.get(re.sub(r"-+", " ", lowered))
    if direct:
        return direct
    slug = re.sub(r"[^a-z0-9]+", "-", lowered.replace("&", " and ")).strip("-")
    return slug or None


#: Delivery ladder: PRE_K sits below K (a delivery level can be PRE_K; an
#: enrolled grade never is — normalize_grade floors pre-k to K).
_DELIVERY_LADDER = ["PRE_K", *_GRADE_LADDER]

PREVIEW_BASIS_DELIVERY = "delivery_level"
PREVIEW_BASIS_ENROLLED_ASSUMED = "enrolled_grade_assumed"
PREVIEW_BASIS_TERMINAL = "terminal"
PREVIEW_BASIS_UNRESOLVABLE = "unresolvable"


def normalize_delivery_level(level: Any) -> str | None:
    """A stored delivery level ("3", "K", "PRE_K", 3) as a ladder token, or
    None when absent/unparseable (ADULT and out-of-range values are None)."""
    if level is None or isinstance(level, bool):
        return None
    raw = str(level).strip().lower().replace("-", "_").replace(" ", "_")
    if raw in ("pre_k", "prek", "pk", "pre_kindergarten", "prekindergarten"):
        return "PRE_K"
    if raw in ("k", "kindergarten", "0"):
        return "K"
    m = re.fullmatch(r"(?:grade_?)?(\d{1,2})", raw)
    if not m:
        return None
    g = str(int(m.group(1)))
    if g == "0":
        return "K"
    return g if g in _GRADE_LADDER else None


def _delivery_level_for(delivery_levels: Any, subject_key: str | None) -> Any:
    if not isinstance(delivery_levels, dict) or not subject_key:
        return None
    if subject_key in delivery_levels:
        return delivery_levels[subject_key]
    for k, v in delivery_levels.items():
        if canonical_subject_key(str(k)) == subject_key:
            return v
    return None


def next_delivery_band(
    delivery_levels: dict | None, subject: str | None, enrolled_grade: str | None
) -> dict:
    """The band a break preview teaches: ONE step ahead of the child's own
    level in this subject, never past the enrolled grade + 1.

    ``preview = min(delivery_levels[subject] + 1, enrolled + 1)``. Without a
    stored delivery level the child is assumed to be at the enrolled grade
    (the platform's unplaced-learner assumption) — the ONLY path where
    enrolled + 1 appears, and ``basis`` says so. An unparseable enrolled
    grade never guesses (``unresolvable``); past grade 12 is ``terminal``.
    Pure; contract A.1 vectors pin it.
    """
    subject_key = canonical_subject_key(subject)
    enrolled = normalize_grade(enrolled_grade)
    delivery = normalize_delivery_level(_delivery_level_for(delivery_levels, subject_key))
    out: dict[str, Any] = {
        "subjectKey": subject_key,
        "previewBand": None,
        "deliveryLevel": delivery,
        "enrolledGrade": enrolled,
        "capped": False,
        "basis": PREVIEW_BASIS_UNRESOLVABLE,
    }
    if enrolled is None:
        return out
    e_idx = _DELIVERY_LADDER.index(enrolled)
    if delivery is not None:
        d_idx = _DELIVERY_LADDER.index(delivery)
        out["capped"] = d_idx > e_idx
        p_idx = min(d_idx + 1, e_idx + 1)
        out["basis"] = PREVIEW_BASIS_DELIVERY
    else:
        p_idx = e_idx + 1
        out["basis"] = PREVIEW_BASIS_ENROLLED_ASSUMED
    if p_idx >= len(_DELIVERY_LADDER):
        out["basis"] = PREVIEW_BASIS_TERMINAL
        return out
    out["previewBand"] = _DELIVERY_LADDER[p_idx]
    return out


def grade_transition(grade: str | None) -> dict:
    """Classify a learner's grade → upcoming-grade transition across every
    supported boundary.

    Returns ``{current, upcoming, boundary, terminal}`` where ``boundary`` is
    one of ``k_to_1``, ``elementary_to_middle``, ``middle_to_high``,
    ``within_band``, ``terminal`` (grade 12 → post-secondary/transition), or
    ``unknown`` (unparseable). ``upcoming`` is the next grade token, or
    :data:`GRADE_TERMINAL` for the terminal boundary, or None when unknown.
    """
    current = normalize_grade(grade)
    if current is None:
        return {"current": None, "upcoming": None, "boundary": "unknown", "terminal": False}
    if current == "12":
        return {
            "current": "12",
            "upcoming": GRADE_TERMINAL,
            "boundary": "terminal",
            "terminal": True,
        }
    upcoming = next_grade_band(current)
    if current == "K":
        boundary = "k_to_1"
    elif grade_band_of(current) != grade_band_of(upcoming):
        boundary = f"{grade_band_of(current)}_to_{grade_band_of(upcoming)}"
    else:
        boundary = "within_band"
    return {"current": current, "upcoming": upcoming, "boundary": boundary, "terminal": False}


def build_summer_bridge(
    weeks: list[dict],
    break_week_index: int,
    next_grade_units: list[dict],
    review_n: int = 2,
) -> dict | None:
    """Build a summer-bridge payload for a summer-break week (Wave D, G6).

    The bridge keeps the learner ready for the NEXT grade: it (a) reviews
    the closing grade's most recent instruction weeks (same review rule as
    :func:`build_holiday_prep`) and (b) previews the next grade band's
    opening units — which the caller fetched from the AUTHORITATIVE
    curriculum catalogue (curriculum-svc), never from an LLM. Pure.

    Returns ``None`` when there are no next-grade units (unseeded band,
    grade-8 ceiling, catalogue unreachable) so the caller falls back to
    plain holiday prep instead of inventing a preview.
    """
    units = [
        u
        for u in (next_grade_units or [])
        if isinstance(u, dict) and (_clean_list(u.get("topics")) or u.get("title"))
    ]
    if not units:
        return None

    pos = next(
        (i for i, w in enumerate(weeks) if w.get("week_index") == break_week_index),
        None,
    )
    before: list[dict] = []
    if pos is not None:
        for w in reversed(weeks[:pos]):
            if w.get("kind") == "instruction":
                before.append(w)
            if len(before) >= review_n:
                break

    def gather(items: list[dict], key: str) -> list[str]:
        out: list[str] = []
        for w in items:
            vals = w.get(key) or []
            if isinstance(vals, list):
                out.extend(str(v) for v in vals if v)
        return _uniq(out)

    return {
        "review_topics": gather(before, "topics"),
        "review_standards": gather(before, "standards"),
        "review_vocabulary": gather(before, "vocabulary"),
        "next_grade_band": units[0].get("grade_band"),
        "next_grade_units": units,
        "preview_topics": _uniq([t for u in units for t in _clean_list(u.get("topics"))]),
        "preview_standards": _uniq([s for u in units for s in _clean_list(u.get("standards"))]),
        "preview_vocabulary": _uniq([v for u in units for v in _clean_list(u.get("vocabulary"))]),
        "prior_unit_title": before[0].get("unit_title") if before else None,
        "next_unit_title": units[0].get("title"),
    }


def validate_calendar_payload(terms: list[dict], breaks: list[dict]) -> list[str]:
    """Pure validation for a parent/teacher-entered school calendar (Wave B).

    Returns a list of human-readable problems (empty = valid):
      - any term/break whose end precedes its start (or has unparseable dates)
      - overlapping terms (a date can belong to at most one term)
      - break kinds outside the supported set
    Breaks may overlap terms (that is the normal case — a holiday sits inside
    a term) and may overlap each other (two adjacent entries are harmless to
    the week walk), so neither is flagged.
    """
    problems: list[str] = []
    allowed_break_kinds = {"holiday", "break", "summer"}

    spans: list[tuple[int, date, date]] = []
    for t in terms:
        number = t.get("term_number")
        start = _parse_date(t.get("start_date"))
        end = _parse_date(t.get("end_date"))
        if start is None or end is None:
            problems.append(f"term {number}: start_date/end_date must be ISO dates")
            continue
        if end < start:
            problems.append(f"term {number}: end_date precedes start_date")
            continue
        spans.append((int(number or 0), start, end))

    spans.sort(key=lambda s: s[1])
    for (n1, _s1, e1), (n2, s2, _e2) in pairwise(spans):
        if s2 <= e1:
            problems.append(f"terms {n1} and {n2} overlap ({s2.isoformat()} <= {e1.isoformat()})")

    for b in breaks:
        name = b.get("name") or b.get("kind") or "break"
        kind = b.get("kind") or "break"
        if kind not in allowed_break_kinds:
            problems.append(
                f"break '{name}': kind '{kind}' is not one of {sorted(allowed_break_kinds)}"
            )
        start = _parse_date(b.get("start_date"))
        end = _parse_date(b.get("end_date"))
        if start is None or end is None:
            problems.append(f"break '{name}': start_date/end_date must be ISO dates")
        elif end < start:
            problems.append(f"break '{name}': end_date precedes start_date")

    return problems


def normalize_uploaded_scope(scope: Any) -> dict:
    """Validate/normalise an uploaded term scope-&-sequence (Sprint 6) into
    the shape the pacing walk consumes. Raises ``ValueError`` if it carries
    no instructional units, so the route can return a clear error instead of
    persisting an empty plan. The returned scope is fed to
    :func:`build_pacing_weeks` exactly like an AI-generated scope, so the
    plan stays break-aware."""
    if not isinstance(scope, dict):
        raise ValueError("term_scope_sequence must be an object")
    terms = scope.get("terms")
    if not isinstance(terms, list) or not terms:
        raise ValueError("term_scope_sequence must contain at least one term")
    if not flatten_unit_weeks(scope):
        raise ValueError("term_scope_sequence contains no instructional units")
    return {"terms": terms, "source": SCOPE_SOURCE_UPLOADED_TERM}


def _uniq(xs: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for x in xs:
        if x and x not in seen:
            seen.add(x)
            out.append(x)
    return out


def build_holiday_prep(
    weeks: list[dict],
    break_week_index: int,
    review_n: int = 2,
    preview_n: int = 1,
) -> dict | None:
    """Build a holiday-prep payload for a break week.

    During a break, the tutor keeps the learner ready for school resumption by
    (a) **reviewing** the most recent instruction weeks before the break and
    (b) **previewing** the next instruction week(s) after it. Pure: operates on
    the already-ordered pacing weeks.

    Returns ``None`` if the index isn't found or there's no instructional
    content on either side (nothing to prep with).
    """
    pos = next(
        (i for i, w in enumerate(weeks) if w.get("week_index") == break_week_index),
        None,
    )
    if pos is None:
        return None

    def take_instruction(seq) -> list[dict]:
        picked: list[dict] = []
        for w in seq:
            if w.get("kind") == "instruction":
                picked.append(w)
        return picked

    # Nearest instruction weeks before (most recent first) and after the break.
    before = take_instruction(reversed(weeks[:pos]))[:review_n]
    after = take_instruction(weeks[pos + 1 :])[:preview_n]

    def gather(items: list[dict], key: str) -> list[str]:
        out: list[str] = []
        for w in items:
            vals = w.get(key) or []
            if isinstance(vals, list):
                out.extend(str(v) for v in vals if v)
        return _uniq(out)

    review_topics = gather(before, "topics")
    preview_topics = gather(after, "topics")
    if not review_topics and not preview_topics:
        return None

    return {
        "review_topics": review_topics,
        "review_standards": gather(before, "standards"),
        "review_vocabulary": gather(before, "vocabulary"),
        "preview_topics": preview_topics,
        "preview_standards": gather(after, "standards"),
        "preview_vocabulary": gather(after, "vocabulary"),
        "prior_unit_title": before[0].get("unit_title") if before else None,
        "next_unit_title": after[0].get("unit_title") if after else None,
    }
