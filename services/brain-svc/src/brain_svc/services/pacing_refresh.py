"""Pacing plans exist (BX08 item 1) — deterministic generate/refresh + repair.

Before BX08 a calendar publish/import, a curriculum publication or a
classroom join only FLAGGED pacing plans (``rebase_required``); nothing ever
created a plan, so school-bound learners without a hand-generated plan sat in
``degraded_fallback / no_school_pacing_plan`` and holiday/summer mode never
engaged. This module is the one place that makes plans exist:

``refresh_learner_pacing(db, learner_id, reason=...)``
    For a SCHOOL-BOUND learner (in_school, or a hybrid subject the school
    owns) whose effective calendar HAS terms (calendar_resolution's union
    rule — a term-less family learning period adds break days, it never
    replaces district terms):

    * an active plan that is ``rebase_required``, laid on a calendar that is
      no longer the learner's term calendar, or whose future weeks differ
      from a re-lay onto today's union breaks, is RE-LAID with the
      preserved-history algorithm (:func:`relay_pacing_plan`, shared with
      the explicit ``POST /pacing/rebase`` route): elapsed weeks stay
      byte-identical, the remaining unit-weeks are re-laid from the plan's
      own stored scope, trailing breaks (summer) included;
    * a plan whose scope this module built (``published_curriculum_version``
      / ``jurisdiction_catalogue``) first rebuilds that scope from the
      published version it is (re)pinned to; AI-generated and uploaded
      scopes are only ever re-laid, never regenerated or replaced;
    * no active plan → one is CREATED from a deterministic scope: the
      governing published curriculum version's units (validated standards
      only), else the zip-jurisdiction catalogue units at the enrolled
      grade; else the subject is skipped (``no_deterministic_scope``).
      The AI scope generator is NEVER called from here (no model calls).
    * ``detached`` plans are left alone.

    Idempotent by construction: a second run with the same inputs writes
    nothing (``unchanged``). Homeschool / not-in-school learners are never
    touched (``not_school_bound``).

``refresh_learners_pacing(session_factory, ids, ...)`` — the batch form the
triggers call (calendar publish/import/save, curriculum published, classroom
joined, family learning period): one session + transaction per learner, run
in a worker thread so the sync SQLAlchemy work never blocks the event loop
(the catalogue fetch is bridged back onto the loop); failures counted, never
raised. Request-path triggers refresh a small inline batch
(``BRAIN_PACING_REFRESH_INLINE_LIMIT``, default 50) and hand the rest to a
background task (:func:`schedule_background_refresh`), the nightly repair
being the durable backstop.

``run_pacing_repair_once`` / ``run_pacing_repair_loop`` — the nightly,
fleet-safe (pg advisory lock on a dedicated autocommit connection that never
does other work) repair pass over every school-bound learner with a term
calendar: creates missing plans and re-lays stale ones.
Kill switch ``BRAIN_PACING_REPAIR_ENABLED=false``; interval
``BRAIN_PACING_REPAIR_INTERVAL_SECONDS`` (default 86400).

Learner dates ("today", the re-lay boundary) are in the learner's timezone
— the governing TERM calendar's timezone — never the server's UTC date.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
from collections.abc import Awaitable, Callable
from datetime import date, timedelta
from typing import Any

from sqlalchemy import text
from sqlalchemy.orm import sessionmaker

from brain_svc._observability import inc_counter
from brain_svc.services.calendar_resolution import resolve_effective_calendar
from brain_svc.services.curriculum_event_worker import pin_plan_to_live_assignment
from brain_svc.services.curriculum_resolver import (
    MODE_HYBRID,
    MODE_IN_SCHOOL,
    ResolverStoreError,
    _assignment_rows,
    _learner_classroom_ids,
    _safe_json,
    _today_in_timezone,
    _unit_objectives,
    _version_units,
    canonical_subject,
    filter_eligible_assignment_rows,
    normalize_schooling_mode,
    resolve_subject_source,
    select_active_assignment,
)
from brain_svc.services.next_grade import fetch_grade_units, learner_catalogue_location
from brain_svc.services.pacing_engine import (
    build_pacing_weeks,
    flatten_unit_weeks,
    normalize_grade,
)

logger = logging.getLogger("brain-svc.pacing-refresh")

REFRESH_POLICY_VERSION = "pacing-refresh/1"

REFRESH_REASONS = (
    "calendar_published",
    "calendar_imported",
    "calendar_saved",
    "curriculum_published",
    "classroom_joined",
    "learning_period_created",
    "repair",
    "manual",
)

SCOPE_SOURCE_PUBLISHED_VERSION = "published_curriculum_version"
SCOPE_SOURCE_JURISDICTION_CATALOGUE = "jurisdiction_catalogue"

#: Scopes this module built itself — rebuilt from the governing published
#: version on refresh. AI-generated / uploaded scopes are never rebuilt.
_DETERMINISTIC_SCOPE_SOURCES = frozenset(
    {SCOPE_SOURCE_PUBLISHED_VERSION, SCOPE_SOURCE_JURISDICTION_CATALOGUE}
)

#: Subjects the zip-jurisdiction catalogue paces for an in-school learner
#: with no published curriculum (the catalogue's core strands).
ZIP_CATALOGUE_SUBJECTS = ("math", "reading")

_PACING_REPAIR_LOCK_KEY = 0x6272_6169_6E5F_7072  # "brain_pr"

#: Raw ``learners.schooling_mode`` spellings that normalize to a
#: school-bound mode (normalize_schooling_mode is re-applied in Python).
_SCHOOL_BOUND_RAW_MODES = ("in_school", "hybrid", "school", "enrolled", "in_school_enrolled")

FetchUnits = Callable[..., Awaitable[list[dict]]]


class EmptyStoredScope(ValueError):
    """The plan has no stored scope to re-lay (corrupt/NULL scope)."""


# ---------------------------------------------------------------------------
# Pure helpers
# ---------------------------------------------------------------------------
def _iso(value: Any) -> str | None:
    if value is None:
        return None
    if hasattr(value, "isoformat"):
        return value.isoformat()[:10]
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


def walk_breaks(eff: dict | None) -> list[dict]:
    """The effective calendar's union breaks in the week walk's shape."""
    out: list[dict] = []
    for b in (eff or {}).get("breaks") or []:
        start, end = _iso(b.get("start_date")), _iso(b.get("end_date"))
        if not start or not end:
            continue
        out.append({**b, "start_date": start, "end_date": end})
    return out


def _sorted_terms(terms: list[dict] | None) -> list[tuple[date, date, dict]]:
    spans: list[tuple[date, date, dict]] = []
    for t in terms or []:
        start, end = _parse(t.get("start_date")), _parse(t.get("end_date"))
        if start and end and start <= end:
            spans.append((start, end, t))
    spans.sort(key=lambda s: s[0])
    return spans


def plan_start_for(terms: list[dict] | None, on: str) -> tuple[str | None, str | None]:
    """``(plan_start, None)`` or ``(None, skip_reason)``.

    The start of the term containing ``on``; else the earliest term starting
    after ``on``; a calendar whose terms all ended is ``calendar_ended``.
    """
    spans = _sorted_terms(terms)
    if not spans:
        return None, "no_calendar_terms"
    on_d = _parse(on)
    if on_d is None:
        return spans[0][0].isoformat(), None
    for start, end, _t in spans:
        if start <= on_d <= end:
            return start.isoformat(), None
    later = [start for start, _end, _t in spans if start > on_d]
    if later:
        return later[0].isoformat(), None
    return None, "calendar_ended"


def _term_no(value: Any) -> int | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _term_starting(terms: list[dict] | None, plan_start: Any) -> int | None:
    """The number of the calendar term whose first day is ``plan_start``."""
    start = _iso(plan_start)
    if not start:
        return None
    for t in terms or []:
        if _iso(t.get("start_date")) == start:
            return _term_no(t.get("term_number"))
    return None


def unit_weeks_before_term(scope: Any, n: int | None) -> int:
    """The scope's leading unit-weeks filed under a term before ``n`` (0 for
    no ``n``): taught before a plan laid from term ``n`` begins.

    When EVERY unit-week is filed under an earlier term: a scope filed
    under term 1 alone is an unlabelled whole-year syllabus
    (``scope_from_published_version`` files an unnumbered unit under term
    1) and is laid whole, as before; a scope with later term labels has run
    out — all of it is skipped, so the caller reports no instruction weeks
    instead of replaying its first unit as what the class is on."""
    if n is None:
        return 0
    entries = flatten_unit_weeks(scope if isinstance(scope, dict) else {})
    prior = 0
    for entry in entries:
        tn = _term_no(entry.get("term_number"))
        if tn is None or tn >= n:
            break
        prior += 1
    if prior < len(entries):
        return prior
    labels = {_term_no(e.get("term_number")) for e in entries}
    return 0 if labels <= {1} else len(entries)


def prior_term_unit_weeks(scope: Any, terms: list[dict] | None, plan_start: Any) -> int:
    """Unit-weeks a plan anchored on ``plan_start`` skips (IX03): when
    ``plan_start`` is the first day of calendar term ``n``, the scope's
    leading unit-weeks of earlier terms (``term_number < n``) were taught
    before the plan begins, so week 0 is term ``n``'s first unit — a plan
    laid at Term 2's start never replays Term 1.

    0 when ``plan_start`` starts no calendar term or that term has no
    usable number; see :func:`unit_weeks_before_term` for a scope with no
    unit for term ``n`` or later. ``terms`` are ``{term_number,
    start_date}`` rows (the effective calendar's). Only for a scope filed
    under the calendar's terms (a published version, the catalogue) — an
    uploaded or AI scope numbers its terms within the document."""
    return unit_weeks_before_term(scope, _term_starting(terms, plan_start))


def _overlaps_break(ws: date, we: date, breaks: list[dict]) -> bool:
    for b in breaks:
        bs, be = _parse(b.get("start_date")), _parse(b.get("end_date"))
        if bs and be and ws <= be and bs <= we:
            return True
    return False


def instruction_weeks_by_term(
    plan_start: str, terms: list[dict] | None, breaks: list[dict]
) -> list[tuple[Any, int]]:
    """``[(term_number, instruction_week_count)]`` on the same 7-day grid the
    pacing walk uses from ``plan_start``: a week counts for the term it
    overlaps when it overlaps no break."""
    spans = _sorted_terms(terms)
    start = _parse(plan_start)
    if not spans or start is None:
        return []
    counts: dict[Any, int] = {}
    order: list[Any] = []
    for _s, _e, t in spans:
        tn = t.get("term_number")
        if tn not in counts:
            counts[tn] = 0
            order.append(tn)
    last_end = spans[-1][1]
    cursor = start
    while cursor <= last_end:
        we = cursor + timedelta(days=6)
        if not _overlaps_break(cursor, we, breaks):
            for ts, te, t in spans:
                if cursor <= te and ts <= we:
                    counts[t.get("term_number")] += 1
                    break
        cursor = we + timedelta(days=1)
    return [(tn, counts[tn]) for tn in order]


def scope_from_catalogue_units(
    units: list[dict],
    *,
    subject: str,
    grade_band: str,
    plan_start: str,
    terms: list[dict] | None,
    breaks: list[dict],
) -> dict | None:
    """Deterministic scope from catalogue (state/CCSS standards) units at the
    enrolled grade: units spread evenly over the year's instruction weeks
    (``duration_weeks = max(1, instruction_weeks // n_units)``), each labelled
    with the term its first week falls in."""
    usable = [u for u in units or [] if isinstance(u, dict) and (u.get("title") or u.get("topics"))]
    if not usable:
        return None
    per_term = instruction_weeks_by_term(plan_start, terms, breaks)
    total = sum(n for _tn, n in per_term)
    duration = max(1, total // len(usable)) if total else 1
    bounds: list[tuple[Any, int]] = []  # (term_number, cumulative end week)
    running = 0
    for tn, n in per_term:
        running += n
        bounds.append((tn, running))
    terms_out: dict[Any, list[dict]] = {}
    term_order: list[Any] = []
    for i, u in enumerate(usable):
        first_week = i * duration
        tn = next((t for t, end in bounds if first_week < end), bounds[-1][0] if bounds else 1)
        if tn not in terms_out:
            terms_out[tn] = []
            term_order.append(tn)
        topics = [str(t).strip() for t in (u.get("topics") or []) if str(t or "").strip()]
        terms_out[tn].append(
            {
                "title": str(u.get("title") or (topics[0] if topics else "")),
                "duration_weeks": duration,
                "learning_objectives": topics,
                "standards_addressed": [
                    str(s).strip() for s in (u.get("standards") or []) if str(s or "").strip()
                ],
                "key_vocabulary": [],
            }
        )
    return {
        "terms": [{"term_number": tn, "units": terms_out[tn]} for tn in term_order],
        "source": SCOPE_SOURCE_JURISDICTION_CATALOGUE,
        "subject": subject,
        "gradeBand": grade_band,
        "policyVersion": REFRESH_POLICY_VERSION,
    }


def _week_signature(w: dict) -> tuple:
    def _lst(v: Any) -> tuple:
        parsed = _safe_json(v, [])
        return tuple(str(x) for x in parsed) if isinstance(parsed, list) else ()

    tn = w.get("term_number")
    return (
        int(w.get("week_index") or 0),
        _iso(w.get("week_start")),
        _iso(w.get("week_end")),
        str(w.get("kind") or ""),
        int(tn) if tn is not None else None,
        w.get("unit_title"),
        _lst(w.get("topics")),
        _lst(w.get("standards")),
        _lst(w.get("objectives")),
        _lst(w.get("vocabulary")),
    )


def governing_assignment(rows: list[dict], subject: str, on: str) -> dict | None:
    """The published assignment a pacing plan pins to — the same rule the
    generate/rebase routes have always used (eligible rows already carry the
    tenant/scope/verification/affiliation/grade policy)."""
    return select_active_assignment(rows, subject, on)


# ---------------------------------------------------------------------------
# Store helpers
# ---------------------------------------------------------------------------
def _load_learner(db: Any, learner_id: str) -> dict | None:
    row = (
        db.execute(
            text(
                """SELECT id, tenant_id, grade_level, curriculum_framework,
                          curriculum_alignment, schooling_mode, subject_source_policies,
                          school_id, district_id, affiliation_status, zip_code, country, region,
                          (SELECT lp.preferred_instruction_language
                           FROM language_profiles lp WHERE lp.learner_id = learners.id
                           ORDER BY lp.created_at DESC, lp.id DESC LIMIT 1) AS instruction_language
                   FROM learners WHERE id = CAST(:lid AS uuid)"""
            ),
            {"lid": learner_id},
        )
        .mappings()
        .first()
    )
    return dict(row) if row else None


def eligible_assignment_rows(db: Any, learner_id: str, learner: dict) -> list[dict]:
    """Eligible published assignment rows for the learner (raises
    :class:`ResolverStoreError` on store failure)."""
    classroom_ids = _learner_classroom_ids(db, learner_id)
    rows = _assignment_rows(db, learner_id, learner, classroom_ids)
    eligible, _rejections = filter_eligible_assignment_rows(
        rows,
        learner_id=learner_id,
        tenant_id=str(learner["tenant_id"]) if learner.get("tenant_id") else None,
        classroom_ids=classroom_ids,
        school_id=str(learner.get("school_id")) if learner.get("school_id") else None,
        district_id=str(learner.get("district_id")) if learner.get("district_id") else None,
        affiliation_confirmed=str(learner.get("affiliation_status") or "") == "confirmed",
        learner_grade=learner.get("grade_level") or "3",
    )
    return eligible


def _active_plans(db: Any, learner_id: str) -> dict[str, dict]:
    """Newest ACTIVE plan per canonical subject."""
    rows = (
        db.execute(
            text(
                """SELECT id, tenant_id, subject, plan_start, calendar_id, rebase_state,
                          source_scope_sequence, curriculum_version_id
                   FROM learner_pacing_plans
                   WHERE learner_id = CAST(:lid AS uuid) AND status = 'active'
                   ORDER BY created_at DESC"""
            ),
            {"lid": learner_id},
        )
        .mappings()
        .all()
    )
    out: dict[str, dict] = {}
    for r in rows:
        key = canonical_subject(r.get("subject"))
        if key and key not in out:
            out[key] = dict(r)
    return out


def scope_from_published_version(db: Any, version_id: str) -> dict | None:
    """Deterministic scope from a published curriculum version: its units in
    (term, order) sequence, each unit's objectives as learning objectives and
    its VALIDATED standard codes only (``_unit_objectives`` excludes
    invalid/pending codes). ``None`` when the version has no units."""
    units = _version_units(db, version_id)
    if not units:
        return None
    terms: dict[Any, list[dict]] = {}
    order: list[Any] = []
    for u in units:
        tn = u.get("term_number") if u.get("term_number") is not None else 1
        objectives = _unit_objectives(db, str(u["id"])) if u.get("id") else []
        texts = [
            str(o.get("objective_text")).strip()
            for o in objectives
            if str(o.get("objective_text") or "").strip()
        ]
        codes: list[str] = []
        for o in objectives:
            for c in o.get("standard_codes") or []:
                if c and str(c) not in codes:
                    codes.append(str(c))
        try:
            duration = max(1, int(u.get("duration_weeks") or 1))
        except (TypeError, ValueError):
            duration = 1
        if tn not in terms:
            terms[tn] = []
            order.append(tn)
        terms[tn].append(
            {
                "title": u.get("title"),
                "duration_weeks": duration,
                "learning_objectives": texts,
                "standards_addressed": codes,
                "key_vocabulary": [],
            }
        )
    return {
        "terms": [{"term_number": tn, "units": terms[tn]} for tn in order],
        "source": SCOPE_SOURCE_PUBLISHED_VERSION,
        "versionId": str(version_id),
    }


def _insert_weeks(db: Any, plan_id: Any, weeks: list[dict]) -> None:
    for w in weeks:
        db.execute(
            text(
                """INSERT INTO learner_pacing_weeks
                       (pacing_plan_id, week_index, week_start, week_end, kind, term_number,
                        unit_title, topics, standards, objectives, vocabulary, status)
                   VALUES (:pid, :wi, :ws, :we, :kind, :tn, :unit,
                           :topics, :standards, :objectives, :vocab, 'planned')"""
            ),
            {
                "pid": plan_id,
                "wi": w["week_index"],
                "ws": w["week_start"],
                "we": w["week_end"],
                "kind": w["kind"],
                "tn": w["term_number"],
                "unit": w["unit_title"],
                "topics": json.dumps(w["topics"]),
                "standards": json.dumps(w["standards"]),
                "objectives": json.dumps(w["objectives"]),
                "vocab": json.dumps(w["vocabulary"]),
            },
        )


def _lock_learner(db: Any, learner_id: str) -> None:
    """Transaction-scoped advisory lock serializing pacing writes for one
    learner (re-entrant for the same transaction)."""
    db.execute(
        text("SELECT pg_advisory_xact_lock(hashtext(:k))"),
        {"k": f"pacing-learner|{learner_id}"},
    )


def _first_laid_week(db: Any, plan_id: Any) -> dict | None:
    """The plan's first stored instruction week (its ``term_number`` is the
    term the plan was laid from), or None when it has none."""
    row = (
        db.execute(
            text(
                """SELECT week_index, term_number FROM learner_pacing_weeks
                   WHERE pacing_plan_id = :pid AND kind = 'instruction'
                   ORDER BY week_index ASC LIMIT 1"""
            ),
            {"pid": plan_id},
        )
        .mappings()
        .first()
    )
    return dict(row) if row else None


# ---------------------------------------------------------------------------
# The preserved-history re-lay (shared with POST /pacing/rebase)
# ---------------------------------------------------------------------------
def compute_relay(
    db: Any,
    *,
    plan: dict,
    scope: Any,
    breaks: list[dict],
    on_date: str,
    terms: list[dict] | None = None,
    anchor_start: str | None = None,
) -> dict:
    """Plan the re-lay without writing: which weeks are preserved (fully
    elapsed: ``week_end < on``), how many unit-weeks they consumed, and the
    re-laid future weeks. Raises :class:`EmptyStoredScope` when there is no
    stored scope to re-lay.

    The plan keeps the earlier-term skip it was laid with, on top of the
    consumed unit-weeks: the unit-weeks filed before the term of its first
    stored instruction week (:func:`unit_weeks_before_term`) — the plan's
    own history, so a calendar that later moves a term's first day by a day
    never turns the skip off. ``anchor_start`` re-anchors a plan with NO
    elapsed week: it is re-laid from that start (``planStart``,
    ``reanchored``), so a plan laid during a break follows its term when the
    calendar moves the term's first day; a re-anchored plan, or one with no
    stored instruction week, takes the skip from ``terms`` (the effective
    calendar's, :func:`prior_term_unit_weeks`)."""
    scope_dict: dict = scope if isinstance(scope, dict) else {"units": scope or []}
    if not flatten_unit_weeks(scope_dict):
        raise EmptyStoredScope("Plan has no stored scope to re-lay — regenerate the plan instead")
    preserved = (
        db.execute(
            text(
                """SELECT week_index, week_end, kind FROM learner_pacing_weeks
                   WHERE pacing_plan_id = :pid AND week_end < :on
                   ORDER BY week_index ASC"""
            ),
            {"pid": plan["id"], "on": on_date},
        )
        .mappings()
        .all()
    )
    consumed = sum(1 for w in preserved if w["kind"] == "instruction")
    stored_start = _iso(plan.get("plan_start"))
    if preserved:
        last_end = _parse(preserved[-1]["week_end"])
        assert last_end is not None
        next_start = (last_end + timedelta(days=1)).isoformat()
        next_index = max(int(w["week_index"]) for w in preserved) + 1
        plan_start = stored_start
    else:
        plan_start = _iso(anchor_start) or stored_start or on_date
        next_start = plan_start
        next_index = 0
    reanchored = not preserved and anchor_start is not None and plan_start != stored_start
    laid = None if reanchored else _first_laid_week(db, plan["id"])
    if laid is not None:
        prior = unit_weeks_before_term(scope_dict, _term_no(laid["term_number"]))
    else:
        prior = prior_term_unit_weeks(scope_dict, terms, plan_start)
    new_weeks = build_pacing_weeks(
        scope_dict,
        breaks,
        next_start,
        skip_unit_weeks=prior + consumed,
        start_week_index=next_index,
    )
    return {
        "preserved": len(preserved),
        "consumed": consumed,
        "priorUnitWeeks": prior,
        "nextStart": next_start,
        "planStart": plan_start,
        "reanchored": reanchored,
        "newWeeks": new_weeks,
        "scope": scope_dict,
    }


def relay_pacing_plan(
    db: Any,
    *,
    plan: dict,
    learner: dict,
    learner_id: str,
    subject: str,
    on_date: str,
    calendar_id: Any,
    breaks: list[dict],
    scope_override: dict | None = None,
    relay: dict | None = None,
    eligible_rows: list[dict] | None = None,
    terms: list[dict] | None = None,
) -> dict:
    """Re-lay a plan's future weeks onto the current effective calendar and
    re-pin it — THE algorithm behind both the explicit rebase route and the
    automatic refresh:

      * weeks that already elapsed are untouched (byte-identical);
      * future weeks (the current partial week included) are deleted and
        re-laid from the plan's stored scope (or ``scope_override``, which
        is then stored) onto ``breaks``, skipping consumed unit-weeks and,
        for a plan laid from a later term, the earlier terms' unit-weeks
        (:func:`compute_relay`; ``terms`` only when the plan's own weeks
        cannot say);
      * a re-anchored plan (``relay["reanchored"]``) stores its new start;
      * the plan is anchored on ``calendar_id``, cleared to ``in_sync`` and
        re-pinned to the assignment governing (learner, subject) on
        ``on_date`` — or left explicitly unpinned.

    Runs in the caller's transaction (the caller commits, or rolls back on
    :class:`ResolverStoreError`). Raises :class:`EmptyStoredScope` before any
    write when there is nothing to re-lay."""
    _lock_learner(db, learner_id)  # re-entrant within the transaction
    if relay is None:
        relay = compute_relay(
            db,
            plan=plan,
            scope=scope_override
            if scope_override is not None
            else _safe_json(plan.get("source_scope_sequence")),
            breaks=breaks,
            on_date=on_date,
            terms=terms,
        )
    new_weeks = relay["newWeeks"]
    db.execute(
        text(
            """DELETE FROM learner_pacing_weeks
               WHERE pacing_plan_id = :pid AND week_end >= :on"""
        ),
        {"pid": plan["id"], "on": on_date},
    )
    _insert_weeks(db, plan["id"], new_weeks)
    db.execute(
        text(
            """UPDATE learner_pacing_plans
               SET calendar_id = CAST(:cid AS uuid),
                   curriculum_assignment_id = NULL,
                   curriculum_version_id = NULL,
                   curriculum_authority = NULL,
                   curriculum_synced_at = NOW(),
                   rebase_state = 'in_sync',
                   updated_at = NOW()
               WHERE id = :pid"""
        ),
        {"cid": str(calendar_id) if calendar_id else None, "pid": plan["id"]},
    )
    if scope_override is not None:
        db.execute(
            text(
                """UPDATE learner_pacing_plans
                   SET source_scope_sequence = CAST(:scope AS jsonb)
                   WHERE id = :pid"""
            ),
            {"scope": json.dumps(scope_override), "pid": plan["id"]},
        )
    if relay.get("reanchored"):
        db.execute(
            text(
                """UPDATE learner_pacing_plans
                   SET plan_start = CAST(:ps AS date)
                   WHERE id = :pid"""
            ),
            {"ps": relay["planStart"], "pid": plan["id"]},
        )
    rows = (
        eligible_rows
        if eligible_rows is not None
        else eligible_assignment_rows(db, learner_id, learner)
    )
    governing = governing_assignment(rows, subject, on_date)
    pin_plan_to_live_assignment(db, plan_id=str(plan["id"]), assignment_row=governing)
    return {
        "preservedWeeks": relay["preserved"],
        "relaidWeeks": len(new_weeks),
        "consumedInstructionWeeks": relay["consumed"],
        "planStart": relay.get("planStart"),
        "weeks": new_weeks,
        "calendarId": str(calendar_id) if calendar_id else None,
        "governing": governing,
    }


# ---------------------------------------------------------------------------
# Refresh one learner
# ---------------------------------------------------------------------------
def _future_signature(db: Any, plan_id: Any, on_date: str) -> list[tuple]:
    rows = (
        db.execute(
            text(
                """SELECT week_index, week_start, week_end, kind, term_number, unit_title,
                          topics, standards, objectives, vocabulary
                   FROM learner_pacing_weeks
                   WHERE pacing_plan_id = :pid AND week_end >= :on
                   ORDER BY week_index ASC"""
            ),
            {"pid": plan_id, "on": on_date},
        )
        .mappings()
        .all()
    )
    return [_week_signature(dict(r)) for r in rows]


async def refresh_learner_pacing(
    db: Any,
    learner_id: str,
    *,
    reason: str,
    on: str | None = None,
    subjects: list[str] | None = None,
    fetch_units: FetchUnits | None = None,
) -> dict:
    """Create or refresh one learner's pacing plans (see module docstring).

    Runs in the caller's transaction — the caller commits (store errors
    propagate so the caller can roll back the whole learner)."""
    if reason not in REFRESH_REASONS:
        raise ValueError(f"unknown pacing refresh reason: {reason}")
    # Late-bound default (``fetch_grade_units``) so the catalogue seam stays
    # injectable for tests and the batch memoizer.
    fetch_units = fetch_units or fetch_grade_units
    result: dict[str, Any] = {
        "learnerId": learner_id,
        "reason": reason,
        "created": [],
        "relaid": [],
        "unchanged": [],
        "skipped": [],
    }
    learner = _load_learner(db, learner_id)
    if not learner:
        result["skipped"].append({"subject": None, "reason": "learner_not_found"})
        return result
    mode = normalize_schooling_mode(learner.get("schooling_mode"))
    if mode not in (MODE_IN_SCHOOL, MODE_HYBRID):
        result["skipped"].append({"subject": None, "reason": "not_school_bound"})
        return result
    eff = resolve_effective_calendar(db, learner_id)
    if not eff or not eff.get("terms"):
        result["skipped"].append({"subject": None, "reason": "no_calendar_terms"})
        return result
    # One refresher per learner at a time (the calendar hook, an outbox
    # delivery and the nightly repair can overlap): two concurrent re-lays
    # would otherwise each insert a future week map. Transaction-scoped, so
    # it releases at the caller's commit/rollback.
    _lock_learner(db, learner_id)
    on_date = on or _today_in_timezone(eff.get("timezone"))
    breaks = walk_breaks(eff)
    rows = eligible_assignment_rows(db, learner_id, learner)
    plans = _active_plans(db, learner_id)
    policies = _safe_json(learner.get("subject_source_policies"), {})

    if subjects:
        wanted = [canonical_subject(s) for s in subjects if str(s or "").strip()]
    else:
        governed = {
            canonical_subject(r.get("subject"))
            for r in rows
            if governing_assignment(rows, str(r.get("subject") or ""), on_date)
        }
        wanted = sorted(governed | set(plans))
        if not governed and (learner.get("zip_code") or learner.get("district_id")):
            wanted += [s for s in ZIP_CATALOGUE_SUBJECTS if s not in wanted]
    if not [s for s in wanted if s]:
        # School-bound with a term calendar, but nothing deterministic to
        # pace: no published curriculum governs and no ZIP/district for the
        # standards catalogue. Said, never silent; never an invented plan.
        result["skipped"].append({"subject": None, "reason": "no_deterministic_scope"})
        return result
    seen: set[str] = set()
    for subject in wanted:
        if not subject or subject in seen:
            continue
        seen.add(subject)
        if mode == MODE_HYBRID and resolve_subject_source(mode, subject, policies) != "school":
            result["skipped"].append({"subject": subject, "reason": "not_school_bound"})
            continue
        governing = governing_assignment(rows, subject, on_date)
        plan = plans.get(subject)
        if plan:
            outcome = _refresh_existing(
                db,
                learner=learner,
                learner_id=learner_id,
                plan=plan,
                subject=subject,
                eff=eff,
                breaks=breaks,
                on_date=on_date,
                governing=governing,
                rows=rows,
            )
        else:
            outcome = await _create_plan(
                db,
                learner=learner,
                learner_id=learner_id,
                subject=subject,
                eff=eff,
                breaks=breaks,
                on_date=on_date,
                governing=governing,
                fetch_units=fetch_units,
            )
        if outcome in ("created", "relaid", "unchanged"):
            result[outcome].append(subject)
        else:
            result["skipped"].append({"subject": subject, "reason": outcome})
    if result["created"] or result["relaid"]:
        # ``created`` is a reserved LogRecord attribute: an ``extra`` key of
        # that name raises KeyError once the service logger is enabled
        # (create_json_logger, every real process) and rolls the plan back.
        logger.info(
            "pacing refreshed",
            extra={
                "learner_id": learner_id,
                "reason": reason,
                "subjects_created": result["created"],
                "subjects_relaid": result["relaid"],
                "policy_version": REFRESH_POLICY_VERSION,
            },
        )
    return result


def _refresh_existing(
    db: Any,
    *,
    learner: dict,
    learner_id: str,
    plan: dict,
    subject: str,
    eff: dict,
    breaks: list[dict],
    on_date: str,
    governing: dict | None,
    rows: list[dict],
) -> str:
    state = str(plan.get("rebase_state") or "in_sync")
    if state == "detached":
        return "detached"
    stored = _safe_json(plan.get("source_scope_sequence"))
    scope_override: dict | None = None
    scope: Any = stored
    if (
        isinstance(stored, dict)
        and stored.get("source") in _DETERMINISTIC_SCOPE_SOURCES
        and governing
        and governing.get("version_id")
    ):
        rebuilt = scope_from_published_version(db, str(governing["version_id"]))
        if rebuilt and rebuilt != stored:
            scope_override = rebuilt
            scope = rebuilt
    # A plan this module anchored itself (a deterministic scope, laid from
    # ``plan_start_for``) with no elapsed week re-anchors on the term the
    # learner is in (or the next one): a correction that moves that term's
    # first day moves the plan with it, instead of leaving the plan's old
    # start uncovered. A generated plan's start was chosen by a person and
    # never moves.
    anchor: str | None = None
    if isinstance(stored, dict) and stored.get("source") in _DETERMINISTIC_SCOPE_SOURCES:
        anchor, _why = plan_start_for(eff.get("terms"), on_date)
    try:
        relay = compute_relay(
            db,
            plan=plan,
            scope=scope,
            breaks=breaks,
            on_date=on_date,
            terms=eff.get("terms"),
            anchor_start=anchor,
        )
    except EmptyStoredScope:
        return "no_stored_scope"
    stale_calendar = str(plan.get("calendar_id") or "") != str(eff.get("calendarId") or "")
    weeks_differ = _future_signature(db, plan["id"], on_date) != [
        _week_signature(w) for w in relay["newWeeks"]
    ]
    # A pin that no longer names the governing version (e.g. a SCHEDULED
    # assignment that has since activated) is stale too.
    governing_version = str(governing.get("version_id") or "") if governing else ""
    stale_pin = bool(governing_version) and (
        str(plan.get("curriculum_version_id") or "") != governing_version
    )
    if (
        state != "rebase_required"
        and not stale_calendar
        and not stale_pin
        and not weeks_differ
        and not relay["reanchored"]
        and scope_override is None
    ):
        return "unchanged"
    relay_pacing_plan(
        db,
        plan=plan,
        learner=learner,
        learner_id=learner_id,
        subject=subject,
        on_date=on_date,
        calendar_id=eff.get("calendarId"),
        breaks=breaks,
        scope_override=scope_override,
        relay=relay,
        eligible_rows=rows,
        terms=eff.get("terms"),
    )
    return "relaid"


async def _create_plan(
    db: Any,
    *,
    learner: dict,
    learner_id: str,
    subject: str,
    eff: dict,
    breaks: list[dict],
    on_date: str,
    governing: dict | None,
    fetch_units: FetchUnits,
) -> str:
    plan_start, why = plan_start_for(eff.get("terms"), on_date)
    if plan_start is None:
        return why or "no_calendar_terms"
    alignment = _safe_json(learner.get("curriculum_alignment"), {})
    grade = normalize_grade(learner.get("grade_level") or alignment.get("grade_band"))
    scope: dict | None = None
    if governing and governing.get("version_id"):
        scope = scope_from_published_version(db, str(governing["version_id"]))
        if scope is None:
            return "published_version_has_no_units"
        rationale = "Paced from the published curriculum on the school calendar."
    else:
        if not grade or not (learner.get("zip_code") or learner.get("district_id")):
            return "no_deterministic_scope"
        units = await fetch_units(
            subject,
            grade,
            zip_code=str(learner["zip_code"]) if learner.get("zip_code") else None,
            district_id=str(learner["district_id"]) if learner.get("district_id") else None,
            **learner_catalogue_location(learner),
        )
        scope = scope_from_catalogue_units(
            units or [],
            subject=subject,
            grade_band=grade,
            plan_start=plan_start,
            terms=eff.get("terms"),
            breaks=breaks,
        )
        if scope is None:
            return "no_deterministic_scope"
        rationale = "Paced from the grade-level standards catalogue on the school calendar."
    # Laid from the term the learner is in (or the next): the scope's
    # earlier terms were taught before ``plan_start``.
    weeks = build_pacing_weeks(
        scope,
        breaks,
        plan_start,
        skip_unit_weeks=prior_term_unit_weeks(scope, eff.get("terms"), plan_start),
    )
    if not any(w.get("kind") == "instruction" for w in weeks):
        return "no_instruction_weeks"

    # Serialize concurrent creators for (learner, subject) — the calendar
    # publish hook, an outbox delivery and the nightly repair can overlap.
    db.execute(
        text("SELECT pg_advisory_xact_lock(hashtext(:k))"),
        {"k": f"pacing-plan|{learner_id}|{subject}"},
    )
    if subject in _active_plans(db, learner_id):
        return "unchanged"
    plan_row = db.execute(
        text(
            """INSERT INTO learner_pacing_plans
                   (tenant_id, learner_id, calendar_id, subject, framework, grade_level,
                    status, plan_start, source_scope_sequence, pacing_rationale,
                    opt_in_summer_bridge)
               VALUES (:tid, CAST(:lid AS uuid), CAST(:cid AS uuid), :subj, :fw, :grade,
                       'active', :ps, CAST(:scope AS jsonb), :rationale, :bridge)
               RETURNING id"""
        ),
        {
            "tid": learner.get("tenant_id"),
            "lid": learner_id,
            "cid": str(eff["calendarId"]) if eff.get("calendarId") else None,
            "subj": subject,
            "fw": learner.get("curriculum_framework") or alignment.get("framework"),
            "grade": grade or learner.get("grade_level"),
            "ps": plan_start,
            "scope": json.dumps(scope),
            "rationale": rationale,
            # New plans inherit the learner-level summer-bridge default.
            "bridge": alignment.get("summer_bridge_opt_in") is True,
        },
    ).first()
    assert plan_row is not None, "INSERT ... RETURNING produced no row"
    plan_id = plan_row[0]
    _insert_weeks(db, plan_id, weeks)
    pin_plan_to_live_assignment(db, plan_id=str(plan_id), assignment_row=governing)
    return "created"


# ---------------------------------------------------------------------------
# Batch + repair
# ---------------------------------------------------------------------------
def _memoized(fetch_units: FetchUnits) -> FetchUnits:
    """One catalogue fetch per subject, grade and lookup context per batch —
    a district-wide calendar publish must not fan out one request per
    learner."""
    cache: dict[tuple, list[dict]] = {}

    async def _fetch(subject: str, grade_band: str, **kwargs: Any) -> list[dict]:
        key = (
            subject,
            grade_band,
            kwargs.get("zip_code"),
            kwargs.get("district_id"),
            kwargs.get("country"),
            kwargs.get("region"),
            kwargs.get("language"),
        )
        if key not in cache:
            cache[key] = list(await fetch_units(subject, grade_band, **kwargs) or [])
        return cache[key]

    return _fetch


def _empty_aggregate(reason: str) -> dict:
    return {
        "reason": reason,
        "learners": 0,
        "refreshed": 0,
        "created": 0,
        "relaid": 0,
        "unchanged": 0,
        "skipped": 0,
        "failed": 0,
        "deferred": 0,
    }


def session_factory_for(db: Any) -> Callable[[], Any]:
    """Fresh sessions on ``db``'s engine — how a request-path trigger hands
    the batch refresh its own per-learner sessions (the request session only
    resolved who is affected and has already committed the trigger)."""
    return sessionmaker(bind=db.get_bind(), autoflush=False)


def _bridge_to_loop(fetch: FetchUnits, loop: asyncio.AbstractEventLoop) -> FetchUnits:
    """Run the catalogue fetch (async httpx, plus the batch memo) on the
    CALLER's event loop while a worker thread does the sync DB work: the
    thread blocks on the fetch, the loop keeps serving requests."""

    async def _fetch(subject: str, grade_band: str, **kwargs: Any) -> list[dict]:
        # run_coroutine_threadsafe takes a coroutine, and FetchUnits only
        # promises an awaitable: wrap it so the loop gets a real coroutine.
        async def _call() -> list[dict]:
            return await fetch(subject, grade_band, **kwargs)

        fut = asyncio.run_coroutine_threadsafe(_call(), loop)
        return await asyncio.wrap_future(fut)

    return _fetch


def _refresh_one_in_thread(
    session_factory: Callable[[], Any],
    learner_id: str,
    *,
    reason: str,
    on: str | None,
    subjects: list[str] | None,
    fetch_units: FetchUnits,
) -> dict:
    """One learner, one session, one transaction — run in a worker thread
    (``asyncio.to_thread``) so the sync SQLAlchemy work never runs on the
    event loop. Commits on success; rolls back and re-raises on failure."""
    db = session_factory()
    try:
        out = asyncio.run(
            refresh_learner_pacing(
                db,
                learner_id,
                reason=reason,
                on=on,
                subjects=subjects,
                fetch_units=fetch_units,
            )
        )
        db.commit()
        return out
    except BaseException:
        db.rollback()
        raise
    finally:
        db.close()


async def refresh_learners_pacing(
    session_factory: Callable[[], Any],
    learner_ids: list[str],
    *,
    reason: str,
    on: str | None = None,
    subject: str | None = None,
    limit: int = 2000,
    fetch_units: FetchUnits | None = None,
    outcomes: dict[str, str] | None = None,
) -> dict:
    """Refresh many learners, one session + transaction each, OFF the event
    loop (a worker thread per learner, the loop yields between learners).
    A failing learner is rolled back, counted in ``failed`` and never stops
    the batch. Learners beyond ``limit`` are ``deferred`` (not refreshed
    here). Returns aggregate counts (``refreshed`` = learners with a plan
    created or re-laid).

    ``outcomes`` (SG11), when given, is filled per learner AFTER that
    learner's transaction settled: ``"applied"`` (a plan was created,
    re-laid or already current), ``"skipped"`` (the refresh committed but
    there is no plan to lay — no term calendar, not school-bound, no
    deterministic scope) or ``"failed"`` (rolled back). A deferred learner
    gets no entry. This is what a pacing application receipt is built from."""
    if reason not in REFRESH_REASONS:
        raise ValueError(f"unknown pacing refresh reason: {reason}")
    ids = list(dict.fromkeys(str(i) for i in learner_ids or [] if i))
    agg = _empty_aggregate(reason)
    agg["deferred"] = max(0, len(ids) - limit)
    ids = ids[: max(0, limit)]
    agg["learners"] = len(ids)
    fetch = _bridge_to_loop(_memoized(fetch_units or fetch_grade_units), asyncio.get_running_loop())
    for lid in ids:
        try:
            out = await asyncio.to_thread(
                _refresh_one_in_thread,
                session_factory,
                lid,
                reason=reason,
                on=on,
                subjects=[subject] if subject else None,
                fetch_units=fetch,
            )
        except Exception as exc:
            agg["failed"] += 1
            if outcomes is not None:
                outcomes[lid] = "failed"
            logger.warning(
                "pacing refresh failed for learner",
                extra={"learner_id": lid, "reason": reason, "error": type(exc).__name__},
            )
            continue
        if outcomes is not None:
            laid = out["created"] or out["relaid"] or out["unchanged"]
            outcomes[lid] = "applied" if laid or not out["skipped"] else "skipped"
        agg["created"] += len(out["created"])
        agg["relaid"] += len(out["relaid"])
        agg["unchanged"] += len(out["unchanged"])
        agg["skipped"] += len(out["skipped"])
        if out["created"] or out["relaid"]:
            agg["refreshed"] += 1
    for outcome in ("created", "relaid", "failed"):
        if agg[outcome]:
            inc_counter(
                "brain_pacing_refresh_total",
                {"reason": reason, "outcome": outcome},
                value=float(agg[outcome]),
            )
    return agg


#: Strong references to in-flight background refreshes (an un-referenced
#: asyncio task can be garbage-collected mid-run).
_BACKGROUND_REFRESHES: set[asyncio.Task] = set()


def background_refresh_enabled(env: dict | None = None) -> bool:
    source = env if env is not None else os.environ
    return str(source.get("BRAIN_PACING_REFRESH_BACKGROUND", "true")).strip().lower() != "false"


def schedule_background_refresh(
    session_factory: Callable[[], Any],
    learner_ids: list[str],
    *,
    reason: str,
    subject: str | None = None,
) -> int:
    """Hand learners past a request-path trigger's inline limit to a
    background task on this pod (still off the loop, one thread-run learner
    at a time). Not durable — a pod restart drops it — so the nightly repair
    stays the backstop that converges whatever this misses. Returns how many
    learners were scheduled (0 when disabled / nothing to do / no loop)."""
    ids = list(dict.fromkeys(str(i) for i in learner_ids or [] if i))
    if not ids or not background_refresh_enabled():
        return 0
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        return 0

    async def _run() -> None:
        try:
            agg = await refresh_learners_pacing(
                session_factory, ids, reason=reason, subject=subject, limit=len(ids)
            )
            logger.info("background pacing refresh (%s): %s", reason, agg)
        except Exception:  # never surfaces; the nightly repair converges
            logger.exception("background pacing refresh failed")

    task = loop.create_task(_run())
    _BACKGROUND_REFRESHES.add(task)
    task.add_done_callback(_BACKGROUND_REFRESHES.discard)
    return len(ids)


def _repair_candidates(db: Any, after_id: str | None, limit: int) -> list[str]:
    """School-bound learners with a governing calendar that HAS terms,
    keyset-paginated by id. The refresh itself decides what (if anything)
    to write, so the prefilter only has to be a superset. Only the NEWEST
    row of a scope counts (calendar_resolution's rule): an older row's terms
    (an LMS classroom calendar a zero-term yield row superseded) govern no
    one."""
    rows = (
        db.execute(
            text(
                """SELECT l.id
                   FROM learners l
                   WHERE replace(replace(lower(trim(COALESCE(l.schooling_mode, ''))), '-', '_'),
                                 ' ', '_') = ANY(:modes)
                     AND (CAST(:after AS uuid) IS NULL OR l.id > CAST(:after AS uuid))
                     AND EXISTS (
                         SELECT 1 FROM school_calendars c
                         WHERE c.tenant_id = l.tenant_id
                           AND EXISTS (SELECT 1 FROM school_calendar_terms t
                                       WHERE t.calendar_id = c.id)
                           AND NOT EXISTS (SELECT 1 FROM school_calendars newer
                                           WHERE newer.tenant_id = c.tenant_id
                                             AND newer.scope_type = c.scope_type
                                             AND newer.scope_id = c.scope_id
                                             AND newer.created_at > c.created_at)
                           AND (
                                 (c.scope_type = 'LEARNER' AND c.learner_id = l.id)
                              OR (c.scope_type = 'CLASSROOM' AND c.scope_id IN (
                                     SELECT e.classroom_id::text
                                     FROM classroom_enrollments e
                                     WHERE e.learner_id = l.id AND e.removed_at IS NULL))
                              OR (c.scope_type = 'SCHOOL' AND l.school_id IS NOT NULL
                                  AND c.scope_id = l.school_id::text)
                              OR (c.scope_type = 'DISTRICT' AND l.district_id IS NOT NULL
                                  AND c.scope_id = l.district_id)
                           )
                     )
                   ORDER BY l.id ASC
                   LIMIT :limit"""
            ),
            {"modes": list(_SCHOOL_BOUND_RAW_MODES), "after": after_id, "limit": limit},
        )
        .mappings()
        .all()
    )
    return [str(r["id"]) for r in rows]


def _candidate_page(
    session_factory: Callable[[], Any], after_id: str | None, limit: int
) -> list[str]:
    db = session_factory()
    try:
        return _repair_candidates(db, after_id, limit)
    finally:
        db.rollback()
        db.close()


async def run_pacing_repair_once(
    session_factory: Callable[[], Any],
    *,
    on: str | None = None,
    limit: int = 500,
    fetch_units: FetchUnits | None = None,
) -> dict:
    """One fleet-safe repair pass: elect via ``pg_try_advisory_lock``, then
    walk every candidate learner in pages of ``limit`` (one session +
    transaction per learner, off the event loop). Idempotent — a second
    pass over unchanged inputs writes nothing.

    The election lock lives on a DEDICATED autocommit connection that does
    nothing else: a session-level advisory lock belongs to the connection,
    and a Session hands its connection back to the pool at every commit — a
    lock taken on a committing work session leaks onto a pooled connection
    and an unlock on another connection is a no-op, freezing the repair
    fleet-wide. Paging and per-learner refreshes use their own sessions."""
    totals = {**_empty_aggregate("repair"), "lockAcquired": False, "pages": 0}
    probe = session_factory()
    try:
        bind = probe.get_bind()
    finally:
        probe.close()
    with bind.connect() as lock_conn:
        lock_conn.execution_options(isolation_level="AUTOCOMMIT")
        acquired = lock_conn.execute(
            text("SELECT pg_try_advisory_lock(:key)"), {"key": _PACING_REPAIR_LOCK_KEY}
        ).scalar()
        if not acquired:
            return totals
        totals["lockAcquired"] = True
        try:
            after: str | None = None
            fetch = _memoized(fetch_units or fetch_grade_units)
            while True:
                ids = await asyncio.to_thread(_candidate_page, session_factory, after, limit)
                if not ids:
                    break
                totals["pages"] += 1
                agg = await refresh_learners_pacing(
                    session_factory, ids, reason="repair", on=on, limit=limit, fetch_units=fetch
                )
                for k in (
                    "learners",
                    "refreshed",
                    "created",
                    "relaid",
                    "unchanged",
                    "skipped",
                    "failed",
                ):
                    totals[k] += agg[k]
                after = ids[-1]
                if len(ids) < limit:
                    break
        finally:
            lock_conn.execute(
                text("SELECT pg_advisory_unlock(:key)"), {"key": _PACING_REPAIR_LOCK_KEY}
            )
    logger.info("pacing repair pass: %s", totals)
    return totals


def repair_enabled(env: dict | None = None) -> bool:
    source = env if env is not None else os.environ
    return str(source.get("BRAIN_PACING_REPAIR_ENABLED", "true")).strip().lower() != "false"


def repair_interval_seconds(env: dict | None = None) -> int:
    source = env if env is not None else os.environ
    try:
        return max(60, int(source.get("BRAIN_PACING_REPAIR_INTERVAL_SECONDS", "86400")))
    except (TypeError, ValueError):
        return 86400


async def run_pacing_repair_loop(
    session_factory: Callable[[], Any], interval_seconds: int | None = None
) -> None:
    """Nightly repair loop (registered in main.py's lifespan). The first
    pass waits ``BRAIN_PACING_REPAIR_INITIAL_DELAY_SECONDS`` (default 600) so
    a rolling deploy does not start a full pass per pod at boot."""
    if not repair_enabled():
        logger.info("pacing repair loop disabled (BRAIN_PACING_REPAIR_ENABLED=false)")
        return
    interval = interval_seconds or repair_interval_seconds()
    try:
        initial = max(0, int(os.environ.get("BRAIN_PACING_REPAIR_INITIAL_DELAY_SECONDS", "600")))
    except ValueError:
        initial = 600
    await asyncio.sleep(initial)
    while True:
        try:
            await run_pacing_repair_once(session_factory)
        except Exception:  # the loop must survive transient DB outages
            logger.exception("pacing repair pass failed")
        await asyncio.sleep(interval)


__all__ = [
    "REFRESH_REASONS",
    "SCOPE_SOURCE_JURISDICTION_CATALOGUE",
    "SCOPE_SOURCE_PUBLISHED_VERSION",
    "EmptyStoredScope",
    "ResolverStoreError",
    "compute_relay",
    "plan_start_for",
    "prior_term_unit_weeks",
    "refresh_learner_pacing",
    "refresh_learners_pacing",
    "relay_pacing_plan",
    "run_pacing_repair_loop",
    "run_pacing_repair_once",
    "schedule_background_refresh",
    "scope_from_catalogue_units",
    "scope_from_published_version",
    "session_factory_for",
    "unit_weeks_before_term",
]
