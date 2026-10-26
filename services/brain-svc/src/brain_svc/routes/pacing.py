"""Phase 2 — calendar-driven weekly pacing routes.

Generates a dated, week-by-week pacing plan for a learner from the AI
scope-&-sequence (curriculum_engine) laid onto a school calendar, persists it to
the shared Postgres pacing tables, and serves "this week's plan" so the tutor
can teach the right topics each week.
"""

import json
import logging
import uuid as uuid_mod
from datetime import UTC, date, datetime, timedelta

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import text
from sqlalchemy.orm import Session

from brain_svc._observability import inc_counter
from brain_svc.audit import emit_brain_audit
from brain_svc.auth import AuthClaims, require_auth
from brain_svc.models.database import get_db
from brain_svc.services.access_control import (
    resolve_brain_readiness,
    resolve_consent_evidence,
    resolve_learner_generation_grant,
    safe_json_parse,
    verify_learner_access,
)
from brain_svc.services.ai_svc_client import (
    GenerationRefused,
    GenerationScope,
    generation_scope,
    http_exception_for,
    record_refusal,
)
from brain_svc.services.calendar_import import (
    CalendarImportError,
    parse_calendar_import,
)
from brain_svc.services.calendar_resolution import (
    break_kind_on_date,
    effective_calendar_candidates,
    resolve_effective_calendar,
    select_effective_calendar,
)
from brain_svc.services.curriculum_engine import generate_scope_sequence
from brain_svc.services.curriculum_event_worker import (
    WORKER_VERSION,
    apply_curriculum_event,
    pacing_refresh_targets,
    pin_plan_to_live_assignment,
    resolve_affected_learner_ids,
    validate_curriculum_event,
)
from brain_svc.services.curriculum_resolver import (
    ResolverStoreError,
    _assignment_rows,
    _learner_classroom_ids,
    _pick_active_unit,
    _today_in_timezone,
    _unit_objectives,
    _version_units,
    canonical_subject,
    filter_eligible_assignment_rows,
    flatten_skill_refs,
    resolve_curriculum_context,
    select_active_assignment,
)
from brain_svc.services.holiday_planner import (
    HOLIDAY_PLANNER_POLICY_VERSION,
    build_holiday_plan_days,
)
from brain_svc.services.next_grade import fetch_next_grade_units
from brain_svc.services.pacing_engine import (
    BREAK_WEEK_KINDS,
    SCOPE_SOURCE_AI,
    SCOPE_SOURCE_UPLOADED_TERM,
    build_holiday_prep,
    build_pacing_weeks,
    build_summer_bridge,
    next_delivery_band,
    normalize_uploaded_scope,
    validate_calendar_payload,
)
from brain_svc.services.pacing_refresh import (
    REFRESH_REASONS,
    EmptyStoredScope,
    refresh_learners_pacing,
    relay_pacing_plan,
)
from brain_svc.services.unit_pacing import (
    VersionNotFound,
    compute_and_store_version_unit_pacing,
    recompute_unit_pacing_for_calendar_scope,
)

logger = logging.getLogger("brain-svc.pacing")

router = APIRouter()


class TermInput(BaseModel):
    term_number: int = Field(..., ge=1, le=12)
    title: str | None = None
    start_date: str
    end_date: str


class BreakInput(BaseModel):
    name: str | None = None
    kind: str = Field(default="break", max_length=16)
    start_date: str
    end_date: str


class CalendarInput(BaseModel):
    name: str | None = None
    academic_year: str | None = None
    timezone: str = Field(default="America/Chicago", max_length=64)
    terms: list[TermInput] = []
    breaks: list[BreakInput] = []


class GeneratePacingRequest(BaseModel):
    subject: str = Field(..., min_length=1, max_length=64)
    term_count: int = Field(default=4, ge=1, le=8)
    plan_start: str  # ISO date (YYYY-MM-DD) — typically the first day of term 1
    calendar: CalendarInput | None = None
    # Scope source. Default is AI-generated scope-&-sequence; set to
    # "uploaded_term_syllabus" and provide term_scope_sequence (from
    # ai-svc /parse-term) to pace an uploaded whole-term syllabus instead.
    source: str = Field(default=SCOPE_SOURCE_AI, max_length=48)
    term_scope_sequence: dict | None = None


def _require_iso_date(value: str, field: str) -> str:
    try:
        return date.fromisoformat(value[:10]).isoformat()
    except (ValueError, TypeError) as e:
        raise HTTPException(
            status_code=400, detail=f"{field} must be an ISO date (YYYY-MM-DD)"
        ) from e


def _insert_calendar(
    db: Session,
    tenant_id,
    learner_id: str | None,
    calendar: CalendarInput,
    *,
    scope_type: str = "LEARNER",
    scope_id: str | None = None,
):
    """Persist a calendar + its terms/breaks; returns the new calendar id.

    Calendars are append-only (the latest row is current) so a re-save never
    mutates a calendar an existing pacing plan points at. Since 0241 every
    calendar carries its hierarchy scope; the legacy learner path stays the
    default (scope_id derives from the learner).
    """
    problems = validate_calendar_payload(
        [t.model_dump() for t in calendar.terms],
        [b.model_dump() for b in calendar.breaks],
    )
    if problems:
        raise HTTPException(status_code=422, detail="; ".join(problems))

    cal_row = db.execute(
        text(
            """INSERT INTO school_calendars
                   (tenant_id, learner_id, scope_type, scope_id, name, academic_year, timezone)
               VALUES (:tid, :lid, :stype, :sid, :name, :ay, :tz)
               RETURNING id"""
        ),
        {
            "tid": tenant_id,
            "lid": learner_id,
            "stype": scope_type,
            "sid": scope_id or learner_id,
            "name": calendar.name,
            "ay": calendar.academic_year,
            "tz": calendar.timezone,
        },
    ).first()
    assert cal_row is not None, "INSERT ... RETURNING produced no row"
    calendar_id = cal_row[0]
    for term in calendar.terms:
        db.execute(
            text(
                """INSERT INTO school_calendar_terms
                       (calendar_id, term_number, title, start_date, end_date)
                   VALUES (:cid, :tn, :title, :sd, :ed)"""
            ),
            {
                "cid": calendar_id,
                "tn": term.term_number,
                "title": term.title,
                "sd": _require_iso_date(term.start_date, "term.start_date"),
                "ed": _require_iso_date(term.end_date, "term.end_date"),
            },
        )
    for br in calendar.breaks:
        db.execute(
            text(
                """INSERT INTO school_calendar_breaks
                       (calendar_id, kind, name, start_date, end_date)
                   VALUES (:cid, :kind, :name, :sd, :ed)"""
            ),
            {
                "cid": calendar_id,
                "kind": br.kind,
                "name": br.name,
                "sd": _require_iso_date(br.start_date, "break.start_date"),
                "ed": _require_iso_date(br.end_date, "break.end_date"),
            },
        )
    return calendar_id


def _iso(v) -> str | None:
    return v.isoformat() if hasattr(v, "isoformat") else v


def _load_latest_calendar(db: Session, learner_id: str) -> dict | None:
    """The effective calendar that governs this learner, with terms + breaks.

    BX08 item 6 (the resolver's union rule, calendar_resolution
    ``resolve_effective_calendar``): terms, timezone and scope come from the
    most specific governing calendar that HAS terms; breaks are the UNION
    across the newest calendar of every governing scope — so a family
    learning period (a term-less LEARNER calendar) adds break days and never
    replaces the district's terms. The payload keeps its keys; ``scope`` is
    the term calendar's, so surfaces can say WHOSE terms are in effect.
    """
    eff = resolve_effective_calendar(db, learner_id)
    if not eff:
        return None
    name_row = (
        db.execute(
            text("SELECT name FROM school_calendars WHERE id = CAST(:cid AS uuid)"),
            {"cid": str(eff["calendarId"])},
        )
        .mappings()
        .first()
    )
    scope = eff.get("scope") or {}
    return {
        "id": str(eff["calendarId"]),
        "name": name_row.get("name") if name_row else None,
        "academicYear": eff.get("academicYear"),
        "timezone": eff.get("timezone"),
        "scope": {
            "type": str(scope.get("type") or "LEARNER"),
            "id": str(scope.get("id") or learner_id),
        },
        "terms": [
            {
                "termNumber": t.get("term_number"),
                "title": t.get("title"),
                "startDate": _iso(t.get("start_date")),
                "endDate": _iso(t.get("end_date")),
            }
            for t in eff.get("terms") or []
        ],
        "breaks": [
            {
                "kind": b.get("kind"),
                "name": b.get("name"),
                "startDate": _iso(b.get("start_date")),
                "endDate": _iso(b.get("end_date")),
            }
            for b in eff.get("breaks") or []
        ],
    }


async def _refresh_pacing_best_effort(
    db: Session, learner_ids: list[str], *, reason: str, subject: str | None = None
) -> dict:
    """BX08 item 1: generate/refresh the affected learners' pacing plans
    AFTER the triggering write committed. Never raises — a refresh failure
    is counted and logged, never un-publishes a calendar or fails an event;
    the nightly repair converges whatever was missed."""
    if not learner_ids:
        return {"learners": 0, "refreshed": 0, "created": 0, "relaid": 0,
                "skipped": 0, "failed": 0, "deferred": 0, "degraded": None}
    try:
        agg = await refresh_learners_pacing(db, learner_ids, reason=reason, subject=subject)
    except Exception as exc:
        db.rollback()
        logger.warning("pacing refresh after %s failed: %s", reason, type(exc).__name__)
        inc_counter("brain_pacing_refresh_total", {"reason": reason, "outcome": "hook_failed"})
        return {"learners": len(learner_ids), "refreshed": 0, "created": 0, "relaid": 0,
                "skipped": 0, "failed": len(learner_ids), "deferred": 0,
                "degraded": "refresh_failed"}
    return {
        **{k: agg[k] for k in ("learners", "refreshed", "created", "relaid",
                               "skipped", "failed", "deferred")},
        "degraded": "partial_failure" if agg["failed"] else None,
    }


@router.get("/{learner_id}/calendar")
async def get_school_calendar(
    learner_id: str,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
):
    """Current school calendar (latest saved) for the learner, or null."""
    verify_learner_access(db, auth, learner_id)
    return {"learnerId": learner_id, "calendar": _load_latest_calendar(db, learner_id)}


@router.put("/{learner_id}/calendar")
async def put_school_calendar(
    learner_id: str,
    calendar: CalendarInput,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
):
    """Save the learner's school calendar (terms + holiday/summer breaks).

    Wave B: the parent/teacher calendar surface writes through here; pacing
    generation then reuses the stored calendar when the request carries none,
    so automated pacing + holiday-prep activate without re-entering dates.
    """
    verify_learner_access(db, auth, learner_id)
    learner = (
        db.execute(text("SELECT tenant_id FROM learners WHERE id = :lid"), {"lid": learner_id})
        .mappings()
        .first()
    )
    if not learner:
        raise HTTPException(status_code=404, detail="Learner not found")

    _insert_calendar(db, learner.get("tenant_id"), learner_id, calendar)
    db.commit()
    unit_pacing = _recompute_unit_pacing_best_effort(
        db,
        "LEARNER",
        learner_id,
        str(learner.get("tenant_id")) if learner.get("tenant_id") else None,
    )
    # BX08 item 1: the saved calendar (re)generates the learner's pacing.
    pacing_refresh = await _refresh_pacing_best_effort(
        db, [learner_id], reason="calendar_saved"
    )
    saved = _load_latest_calendar(db, learner_id)
    logger.info(
        "school calendar saved learner=%s terms=%d breaks=%d",
        learner_id,
        len(calendar.terms),
        len(calendar.breaks),
    )
    await emit_brain_audit(
        event_type="PACING_CALENDAR_SAVED",
        tenant_id=str(learner.get("tenant_id")) if learner.get("tenant_id") else None,
        learner_id=learner_id,
        resource_id=(saved or {}).get("id"),
        actor_user_id=getattr(auth, "user_id", None) or getattr(auth, "sub", None),
        actor_role=getattr(auth, "role", None),
        details={
            "academicYear": calendar.academic_year,
            "timezone": calendar.timezone,
            "termCount": len(calendar.terms),
            "breakCount": len(calendar.breaks),
            "breakKinds": sorted({b.kind for b in calendar.breaks}),
            "unitPacingVersionsRecomputed": len(unit_pacing["versionsRecomputed"]),
            "unitPacingVersionsFailed": len(unit_pacing["versionsFailed"]),
            "pacingPlansCreated": pacing_refresh["created"],
            "pacingPlansRelaid": pacing_refresh["relaid"],
        },
    )
    return {
        "learnerId": learner_id,
        "calendar": saved,
        "unitPacing": unit_pacing,
        "pacingRefresh": pacing_refresh,
    }


# ---------------------------------------------------------------------------
# Hierarchical scope calendars (syllabus-sync WS8) + publication→pacing
# orchestration (WS9).
# ---------------------------------------------------------------------------

_SCOPE_CALENDAR_TYPES = {"DISTRICT", "SCHOOL", "CLASSROOM"}
_SCOPE_CALENDAR_ROLES = {"service", "admin", "PLATFORM_ADMIN", "DISTRICT_ADMIN", "SCHOOL_ADMIN"}


class ScopeCalendarInput(CalendarInput):
    # Service-token callers (the BFF proxies an authorized admin) carry no
    # tenant claim, so the proxied tenant rides in the body; user JWTs use
    # their own tenant claim and may NOT override it.
    tenant_id: str | None = None


def _scope_calendar_tenant(auth: AuthClaims, body: ScopeCalendarInput) -> str:
    if getattr(auth, "tenant_id", None):
        return str(auth.tenant_id)
    if auth.role == "service" and body.tenant_id:
        return str(body.tenant_id)
    raise HTTPException(
        status_code=403, detail="tenant context required to publish a scope calendar"
    )


@router.get("/calendars/{scope_type}/{scope_id}")
async def get_scope_calendar(
    scope_type: str,
    scope_id: str,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
):
    """Latest published calendar for a district/school/classroom scope."""
    scope = scope_type.upper()
    if scope not in _SCOPE_CALENDAR_TYPES:
        raise HTTPException(
            status_code=400, detail=f"scope_type must be one of {sorted(_SCOPE_CALENDAR_TYPES)}"
        )
    if auth.role not in _SCOPE_CALENDAR_ROLES:
        raise HTTPException(status_code=403, detail="admin or service credentials required")
    cal = (
        db.execute(
            text(
                """SELECT id, name, academic_year, timezone, scope_type, scope_id, created_at
               FROM school_calendars
               WHERE scope_type = :stype AND scope_id = :sid
               ORDER BY created_at DESC LIMIT 1"""
            ),
            {"stype": scope, "sid": scope_id},
        )
        .mappings()
        .first()
    )
    if not cal:
        return {"scope": {"type": scope, "id": scope_id}, "calendar": None}
    terms = (
        db.execute(
            text(
                """SELECT term_number, title, start_date, end_date
               FROM school_calendar_terms WHERE calendar_id = :cid
               ORDER BY term_number ASC"""
            ),
            {"cid": cal["id"]},
        )
        .mappings()
        .all()
    )
    breaks = (
        db.execute(
            text(
                """SELECT kind, name, start_date, end_date
               FROM school_calendar_breaks WHERE calendar_id = :cid
               ORDER BY start_date ASC"""
            ),
            {"cid": cal["id"]},
        )
        .mappings()
        .all()
    )
    return {
        "scope": {"type": scope, "id": scope_id},
        "calendar": {
            "id": str(cal["id"]),
            "name": cal["name"],
            "academicYear": cal["academic_year"],
            "timezone": cal["timezone"],
            "terms": [
                {
                    "termNumber": t["term_number"],
                    "title": t["title"],
                    "startDate": _iso(t["start_date"]),
                    "endDate": _iso(t["end_date"]),
                }
                for t in terms
            ],
            "breaks": [
                {
                    "kind": b["kind"],
                    "name": b["name"],
                    "startDate": _iso(b["start_date"]),
                    "endDate": _iso(b["end_date"]),
                }
                for b in breaks
            ],
        },
    }


@router.put("/calendars/{scope_type}/{scope_id}")
async def put_scope_calendar(
    scope_type: str,
    scope_id: str,
    calendar: ScopeCalendarInput,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
):
    """Publish a district/school/classroom academic calendar (WS8).

    Every learner in the scope inherits it through the fixed precedence
    LEARNER > CLASSROOM > SCHOOL > DISTRICT — a family's own calendar
    always shields them from a wider publish. Active pacing plans of
    learners the new calendar actually governs are flagged
    ``rebase_required`` in the SAME transaction: their week maps were laid
    onto the previous break schedule, and that divergence must be visible,
    never silent.
    """
    scope = _require_scope_calendar_access(scope_type, auth)
    return await _publish_scope_calendar(db, auth, scope, scope_id, calendar)


#: Which scope types each admin tier may publish/import calendars for.
#: A SCHOOL_ADMIN must never publish a DISTRICT-wide calendar — the widest
#: scope they govern is their school (tenant binding already prevents
#: cross-tenant writes; this matrix prevents privilege WIDENING inside a
#: tenant). Service/platform tiers act on behalf of an already-authorized
#: admin (the BFF verifies before proxying).
_SCOPE_CALENDAR_ROLE_MATRIX: dict[str, frozenset[str]] = {
    "service": frozenset({"DISTRICT", "SCHOOL", "CLASSROOM"}),
    "admin": frozenset({"DISTRICT", "SCHOOL", "CLASSROOM"}),
    "PLATFORM_ADMIN": frozenset({"DISTRICT", "SCHOOL", "CLASSROOM"}),
    "DISTRICT_ADMIN": frozenset({"DISTRICT", "SCHOOL", "CLASSROOM"}),
    "SCHOOL_ADMIN": frozenset({"SCHOOL", "CLASSROOM"}),
}


def _require_scope_calendar_access(scope_type: str, auth: AuthClaims) -> str:
    """Shared gate for every scope-calendar write path (publish + import)."""
    scope = scope_type.upper()
    if scope not in _SCOPE_CALENDAR_TYPES:
        raise HTTPException(
            status_code=400, detail=f"scope_type must be one of {sorted(_SCOPE_CALENDAR_TYPES)}"
        )
    if auth.role not in _SCOPE_CALENDAR_ROLES:
        raise HTTPException(status_code=403, detail="admin or service credentials required")
    allowed_scopes = _SCOPE_CALENDAR_ROLE_MATRIX.get(auth.role, frozenset())
    if scope not in allowed_scopes:
        raise HTTPException(
            status_code=403,
            detail=f"role {auth.role} may not publish a {scope}-scoped calendar",
        )
    return scope


async def _publish_scope_calendar(
    db: Session,
    auth: AuthClaims,
    scope: str,
    scope_id: str,
    calendar: ScopeCalendarInput,
    *,
    import_details: dict | None = None,
):
    """The ONE scope-calendar publish path (WS8): manual PUT and ICS/CSV
    import both land here, so validation, learner shielding, plan flagging,
    audit and counters can never diverge between entry points."""
    tenant_id = _scope_calendar_tenant(auth, calendar)

    calendar_id = _insert_calendar(
        db, tenant_id, None, calendar, scope_type=scope, scope_id=scope_id
    )
    learner_ids = resolve_affected_learner_ids(db, scope, scope_id, tenant_id)
    flagged = 0
    if learner_ids:
        result = db.execute(
            text(
                """UPDATE learner_pacing_plans p
                   SET rebase_state = 'rebase_required', updated_at = NOW()
                   WHERE p.status = 'active'
                     AND p.learner_id = ANY(CAST(:lids AS uuid[]))
                     AND p.rebase_state <> 'rebase_required'
                     AND NOT EXISTS (
                         -- a higher-precedence calendar WITH TERMS shields
                         -- this learner (BX08 item 6: a term-less family
                         -- learning period only adds break days — it never
                         -- shields a learner from the district's terms)
                         SELECT 1 FROM school_calendars c
                         WHERE c.tenant_id = CAST(:tid AS uuid)
                           AND EXISTS (SELECT 1 FROM school_calendar_terms st
                                       WHERE st.calendar_id = c.id)
                           AND (
                                 (c.scope_type = 'LEARNER' AND c.learner_id = p.learner_id)
                              OR (:stype IN ('SCHOOL', 'DISTRICT')
                                  AND c.scope_type = 'CLASSROOM'
                                  AND c.scope_id IN (
                                      SELECT e.classroom_id::text
                                      FROM classroom_enrollments e
                                      WHERE e.learner_id = p.learner_id
                                        AND e.removed_at IS NULL))
                              OR (:stype = 'DISTRICT'
                                  AND c.scope_type = 'SCHOOL'
                                  AND c.scope_id = (
                                      SELECT l.school_id::text FROM learners l
                                      WHERE l.id = p.learner_id))
                               )
                     )"""
            ),
            {"lids": learner_ids, "tid": tenant_id, "stype": scope},
        )
        flagged = int(getattr(result, "rowcount", 0) or 0)
    db.commit()
    # BX06 contract F: the calendar moved, so every published syllabus it
    # governs re-lays its unit dates. Best effort AFTER the calendar commit —
    # a pacing failure is counted/audited, never un-publishes the calendar.
    unit_pacing = _recompute_unit_pacing_best_effort(db, scope, scope_id, tenant_id)
    # BX08 item 1: pacing plans EXIST — every learner the calendar reaches
    # gets a plan generated (deterministic scope) or re-laid onto it, after
    # the calendar commit, best effort (learners past the inline limit are
    # left to the nightly repair).
    pacing_refresh = await _refresh_pacing_best_effort(
        db,
        learner_ids,
        reason="calendar_imported" if import_details else "calendar_published",
    )

    inc_counter("brain_pacing_calendar_publishes_total", {"scope": scope})
    if flagged:
        inc_counter(
            "brain_pacing_plans_flagged_total",
            {"reason": "calendar_published"},
            value=float(flagged),
        )
    await emit_brain_audit(
        event_type="ACADEMIC_CALENDAR_PUBLISHED",
        tenant_id=tenant_id,
        learner_id=None,
        resource_id=str(calendar_id),
        actor_user_id=getattr(auth, "user_id", None) or getattr(auth, "sub", None),
        actor_role=getattr(auth, "role", None),
        details={
            "scopeType": scope,
            "scopeId": scope_id,
            "academicYear": calendar.academic_year,
            "timezone": calendar.timezone,
            "termCount": len(calendar.terms),
            "breakCount": len(calendar.breaks),
            "learnersInScope": len(learner_ids),
            "pacingPlansFlagged": flagged,
            "unitPacingVersionsRecomputed": len(unit_pacing["versionsRecomputed"]),
            "unitPacingVersionsFailed": len(unit_pacing["versionsFailed"]),
            "pacingPlansCreated": pacing_refresh["created"],
            "pacingPlansRelaid": pacing_refresh["relaid"],
            "pacingRefreshFailed": pacing_refresh["failed"],
            "pacingRefreshDeferred": pacing_refresh["deferred"],
            **(import_details or {}),
        },
    )
    return {
        "scope": {"type": scope, "id": scope_id},
        "calendarId": str(calendar_id),
        "learnersInScope": len(learner_ids),
        "pacingPlansFlagged": flagged,
        "unitPacing": unit_pacing,
        "pacingRefresh": pacing_refresh,
    }


def _recompute_unit_pacing_best_effort(
    db: Session, scope_type: str, scope_id: str, tenant_id: str | None
) -> dict:
    """Re-lay unit pacing for the published versions a calendar governs, in
    its own transaction. Any failure rolls back ONLY the pacing writes and
    is reported as ``degraded`` — the calendar publish already committed."""
    if not tenant_id:
        return {"versionsRecomputed": [], "versionsFailed": [], "degraded": "no_tenant"}
    try:
        outcome = recompute_unit_pacing_for_calendar_scope(db, scope_type, scope_id, tenant_id)
        db.commit()
    except Exception as exc:
        db.rollback()
        logger.warning(
            "unit pacing recompute after calendar publish failed: %s", type(exc).__name__
        )
        inc_counter("brain_unit_pacing_runs_total", {"outcome": "calendar_hook_failed"})
        return {"versionsRecomputed": [], "versionsFailed": [], "degraded": "recompute_failed"}
    if outcome["versionsRecomputed"]:
        inc_counter(
            "brain_unit_pacing_calendar_recomputes_total",
            {"scope": scope_type},
            value=float(len(outcome["versionsRecomputed"])),
        )
    return {**outcome, "degraded": "partial_failure" if outcome["versionsFailed"] else None}


class ScopeCalendarImportInput(BaseModel):
    """ICS/CSV import request (GAP-8: districts hand-keying exported
    calendars). ``commit=False`` (default) parses + validates and returns
    the full preview WITHOUT writing; ``commit=True`` publishes through the
    exact same plane as the manual PUT."""

    # max_length bounds the materialized string BEFORE any parsing work —
    # the byte-accurate cap re-checks inside parse_calendar_import.
    content: str = Field(..., min_length=1, max_length=1_048_576)
    format: str | None = Field(default=None, max_length=8)  # "ics" | "csv" | auto
    name: str | None = None
    academic_year: str | None = None
    timezone: str = Field(default="America/Chicago", max_length=64)
    tenant_id: str | None = None
    commit: bool = False


@router.post("/calendars/{scope_type}/{scope_id}/import")
async def import_scope_calendar(
    scope_type: str,
    scope_id: str,
    body: ScopeCalendarImportInput,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
):
    """Import a district/school/classroom calendar from an ICS or CSV export.

    Parsing is lossless-by-inventory: every event/row becomes a term, a
    break, or a ``skipped`` entry with its reason — a board meeting in a
    district ICS feed never silently becomes an instructional pause.
    Preview mode touches no store; commit publishes through
    ``_publish_scope_calendar`` so shielding, plan flagging, audit and
    counters are identical to a hand-entered calendar.
    """
    scope = _require_scope_calendar_access(scope_type, auth)
    try:
        fmt, parsed = parse_calendar_import(body.content, body.format)
    except CalendarImportError as exc:
        inc_counter(
            "brain_pacing_calendar_imports_total",
            {"format": body.format or "unknown", "outcome": "parse_error"},
        )
        raise HTTPException(status_code=422, detail={"problems": exc.problems}) from exc

    try:
        calendar = ScopeCalendarInput(
            name=body.name,
            academic_year=body.academic_year,
            timezone=body.timezone,
            terms=[TermInput(**t) for t in parsed.terms],
            breaks=[BreakInput(**b) for b in parsed.breaks],
            tenant_id=body.tenant_id,
        )
    except ValidationError as exc:
        # Parser output the publish models refuse (e.g. a term number the
        # tables cannot store) is a 422 problems report — never a 500,
        # and preview mode surfaces it like any other validation problem.
        inc_counter(
            "brain_pacing_calendar_imports_total",
            {"format": fmt, "outcome": "validation_error"},
        )
        raise HTTPException(
            status_code=422,
            detail={"problems": [e.get("msg", "invalid value") for e in exc.errors()]},
        ) from exc
    validation_problems = validate_calendar_payload(parsed.terms, parsed.breaks)
    preview = {
        "format": fmt,
        "terms": parsed.terms,
        "breaks": parsed.breaks,
        "skipped": parsed.skipped,
        "warnings": parsed.warnings,
        "validationProblems": validation_problems,
    }

    if not body.commit:
        inc_counter("brain_pacing_calendar_imports_total", {"format": fmt, "outcome": "preview"})
        return {
            "scope": {"type": scope, "id": scope_id},
            "committed": False,
            **preview,
        }

    if validation_problems:
        inc_counter(
            "brain_pacing_calendar_imports_total", {"format": fmt, "outcome": "validation_error"}
        )
        raise HTTPException(status_code=422, detail={"problems": validation_problems})

    published = await _publish_scope_calendar(
        db,
        auth,
        scope,
        scope_id,
        calendar,
        import_details={
            "importFormat": fmt,
            "importSkipped": len(parsed.skipped),
            "importWarnings": len(parsed.warnings),
        },
    )
    inc_counter("brain_pacing_calendar_imports_total", {"format": fmt, "outcome": "published"})
    return {**published, "committed": True, **preview}


@router.post("/internal/curriculum-versions/{version_id}/unit-pacing")
async def compute_version_unit_pacing(
    version_id: str,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
    x_tenant_id: str | None = Header(default=None, alias="x-tenant-id"),
):
    """BX06 contract F: compute pacing_start/pacing_end for every unit of a
    curriculum version by walking the calendar resolved for the version's
    scope, skipping break weeks, honouring duration_weeks, from the
    version's effective_from (or the calendar's first term start).

    Idempotent (a re-run over the same calendar writes nothing new);
    explicit (planning-assistant / hand-entered) unit dates are kept.
    family-svc calls this on publish, best effort. Service callers only;
    when ``x-tenant-id`` is sent it must own the version (else 404).
    """
    if auth.role != "service":
        raise HTTPException(status_code=403, detail="internal route: service callers only")
    try:
        uuid_mod.UUID(version_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="curriculum version not found") from exc
    tenant_id = (x_tenant_id or "").strip() or None
    try:
        result = compute_and_store_version_unit_pacing(db, version_id, tenant_id=tenant_id)
        db.commit()
    except VersionNotFound as exc:
        db.rollback()
        raise HTTPException(status_code=404, detail="curriculum version not found") from exc
    except Exception as exc:
        db.rollback()
        logger.exception("unit pacing computation failed")
        inc_counter("brain_unit_pacing_runs_total", {"outcome": "store_error"})
        raise HTTPException(
            status_code=503, detail="unit pacing computation failed; retry"
        ) from exc
    return result


class CurriculumEventEnvelope(BaseModel):
    eventType: str | None = None
    payload: dict | None = None


@router.post("/internal/curriculum-event")
async def ingest_curriculum_event(
    envelope: CurriculumEventEnvelope,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
    x_idempotency_key: str | None = Header(default=None, alias="x-idempotency-key"),
):
    """Idempotent consumer for the curriculum publication outbox (WS9).

    The producers (publishCurriculumVersion / endCurriculumAssignments in
    @aivo/db) enqueue these events in the SAME transaction as the
    publication; the family-svc / identity-svc drain loops deliver them
    here. Contract: 2xx = applied (or replayed — same thing to the
    producer), 4xx = the payload can never succeed (dead-letter), 5xx =
    store trouble (retry with backoff).
    """
    if auth.role != "service":
        raise HTTPException(status_code=403, detail="internal route: service callers only")
    problems = validate_curriculum_event(envelope.eventType, envelope.payload)
    if problems:
        inc_counter(
            "brain_pacing_curriculum_events_total",
            {"event_type": str(envelope.eventType or "missing"), "outcome": "rejected"},
        )
        raise HTTPException(
            status_code=400,
            detail={"error": "invalid curriculum event", "problems": problems},
        )
    assert envelope.eventType is not None and envelope.payload is not None
    idem = (x_idempotency_key or "").strip() or (
        f"{envelope.eventType}|{envelope.payload.get('assignmentId')}"
    )
    try:
        outcome = apply_curriculum_event(
            db,
            event_type=envelope.eventType,
            payload=envelope.payload,
            idempotency_key=idem[:160],
        )
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        logger.exception("curriculum event application failed")
        inc_counter(
            "brain_pacing_curriculum_events_total",
            {"event_type": envelope.eventType, "outcome": "store_error"},
        )
        raise HTTPException(
            status_code=503, detail="curriculum event application failed; retry"
        ) from exc

    inc_counter(
        "brain_pacing_curriculum_events_total",
        {
            "event_type": envelope.eventType,
            "outcome": "replayed" if outcome.get("replayed") else "applied",
        },
    )
    if not outcome.get("replayed"):
        if outcome.get("plansFlagged"):
            inc_counter(
                "brain_pacing_plans_flagged_total",
                {"reason": "curriculum_event"},
                value=float(outcome["plansFlagged"]),
            )
        await emit_brain_audit(
            event_type="PACING_CURRICULUM_EVENT_APPLIED",
            tenant_id=(
                str(envelope.payload.get("tenantId")) if envelope.payload.get("tenantId") else None
            ),
            learner_id=None,
            resource_id=str(envelope.payload.get("assignmentId") or ""),
            actor_user_id="outbox",
            actor_role="service",
            details={
                "eventType": envelope.eventType,
                "workerVersion": WORKER_VERSION,
                "idempotencyKey": idem[:160],
                **{k: v for k, v in outcome.items() if k != "replayed"},
            },
        )
    return outcome


async def _resolve_scope(
    db: Session,
    auth: AuthClaims,
    learner_id: str,
    request: GeneratePacingRequest,
    framework,
    grade_level,
) -> dict | list:
    """Resolve the scope-&-sequence to pace, stamping its provenance.

    `uploaded_term_syllabus` paces the parent-uploaded syllabus as the
    authoritative scope — no AI guessing, no brain-state required. Anything
    else asks the AI, grounded in the learner's brain state.
    """
    if request.source == SCOPE_SOURCE_UPLOADED_TERM:
        if request.term_scope_sequence is None:
            raise HTTPException(
                status_code=422,
                detail="term_scope_sequence is required when source=uploaded_term_syllabus",
            )
        try:
            scope = normalize_uploaded_scope(request.term_scope_sequence)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        scope_source = SCOPE_SOURCE_UPLOADED_TERM
    else:
        brain = (
            db.execute(
                text(
                    """SELECT mastery_levels, active_accommodations, functioning_level_profile
                   FROM brain_states WHERE learner_id = :lid ORDER BY version DESC LIMIT 1"""
                ),
                {"lid": learner_id},
            )
            .mappings()
            .first()
        )
        if not brain:
            raise HTTPException(status_code=404, detail="Brain state not found — clone brain first")

        mastery_levels = safe_json_parse(brain.get("mastery_levels"))
        accommodations = safe_json_parse(brain.get("active_accommodations"), [])
        flp = safe_json_parse(brain.get("functioning_level_profile"))
        functioning_level = flp.get("level", "STANDARD")

        grant = resolve_learner_generation_grant(db, auth, learner_id)
        gen_scope = GenerationScope(
            purpose="curriculum_scaffold",
            learner=grant,
            consent=resolve_consent_evidence(db, learner_id),
            readiness=resolve_brain_readiness(db, learner_id),
        )
        try:
            gen_scope.validate()
        except GenerationRefused as exc:
            raise http_exception_for(
                record_refusal(exc, gen_scope), request_id=gen_scope.request_id
            ) from exc
        try:
            with generation_scope(gen_scope):
                scope = await generate_scope_sequence(
                    framework=framework,
                    subject=request.subject,
                    grade_level=grade_level,
                    mastery_levels=mastery_levels,
                    functioning_level=functioning_level,
                    accommodations=accommodations if isinstance(accommodations, list) else [],
                    term_count=request.term_count,
                )
        except Exception as e:
            logger.error("Scope & sequence generation failed: %s", type(e).__name__)
            raise HTTPException(
                status_code=503, detail="Scope and sequence generation temporarily unavailable"
            ) from e

        if isinstance(scope, dict) and ("error" in scope or "parse_error" in scope):
            raise HTTPException(
                status_code=502, detail="Failed to generate scope and sequence from AI"
            )
        scope_source = SCOPE_SOURCE_AI

    # Record scope provenance on the persisted scope-&-sequence.
    if isinstance(scope, dict):
        scope["source"] = scope_source
    return scope


def _resolve_breaks(db: Session, learner_id: str, request: GeneratePacingRequest):
    """Calendar resolution (Wave B): an inline calendar wins (and is persisted
    as the new current calendar); otherwise the learner's STORED calendar —
    saved via PUT /{learner_id}/calendar — drives the break-aware walk, so
    a parent sets dates once and every later plan stays break-aware.

    Returns ``(calendar_id, breaks)``; calendar_id is None when the inline
    calendar has not been persisted yet (the caller inserts it later).
    """
    if request.calendar is not None:
        return None, [b.model_dump() for b in request.calendar.breaks]
    stored = _load_latest_calendar(db, learner_id)
    if stored:
        breaks = [
            {
                "kind": b["kind"],
                "name": b["name"],
                "start_date": b["startDate"],
                "end_date": b["endDate"],
            }
            for b in stored["breaks"]
        ]
        return stored["id"], breaks
    return None, []


@router.post("/{learner_id}/pacing-plan/generate")
async def generate_pacing_plan(
    learner_id: str,
    request: GeneratePacingRequest,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
):
    verify_learner_access(db, auth, learner_id)
    plan_start = _require_iso_date(request.plan_start, "plan_start")

    learner = (
        db.execute(
            text(
                """SELECT tenant_id, curriculum_framework, curriculum_alignment,
                      grade_level, functioning_level, school_id, district_id,
                      affiliation_status
               FROM learners WHERE id = :lid"""
            ),
            {"lid": learner_id},
        )
        .mappings()
        .first()
    )
    if not learner:
        raise HTTPException(status_code=404, detail="Learner not found")

    # Framework + grade are needed for persistence regardless of scope source.
    curriculum_alignment = safe_json_parse(learner.get("curriculum_alignment"))
    framework = learner.get("curriculum_framework") or curriculum_alignment.get(
        "framework", "Common Core State Standards"
    )
    grade_level = learner.get("grade_level") or "3"

    scope = await _resolve_scope(db, auth, learner_id, request, framework, grade_level)
    tenant_id = learner.get("tenant_id")
    calendar_id, breaks = _resolve_breaks(db, learner_id, request)

    scope_dict: dict = scope if isinstance(scope, dict) else {"units": scope}
    weeks = build_pacing_weeks(scope_dict, breaks, plan_start)
    if not weeks:
        raise HTTPException(
            status_code=422, detail="Scope and sequence produced no instructional weeks"
        )

    # Persist atomically: optional calendar, archive prior active plan, new plan + weeks.
    if request.calendar is not None:
        calendar_id = _insert_calendar(db, tenant_id, learner_id, request.calendar)

    db.execute(
        text(
            """UPDATE learner_pacing_plans SET status = 'archived', updated_at = NOW()
               WHERE learner_id = :lid AND subject = :subj AND status = 'active'"""
        ),
        {"lid": learner_id, "subj": request.subject},
    )

    plan_row = db.execute(
        text(
            """INSERT INTO learner_pacing_plans
                   (tenant_id, learner_id, calendar_id, subject, framework, grade_level,
                    status, plan_start, source_scope_sequence, pacing_rationale,
                    opt_in_summer_bridge)
               VALUES (:tid, :lid, :cid, :subj, :fw, :grade, 'active', :ps, :scope, :rationale,
                       :bridge)
               RETURNING id"""
        ),
        {
            "tid": tenant_id,
            "lid": learner_id,
            "cid": calendar_id,
            "subj": request.subject,
            "fw": framework,
            "grade": grade_level,
            "ps": plan_start,
            "scope": json.dumps(scope),
            "rationale": scope.get("pacing_rationale") if isinstance(scope, dict) else None,
            # Wave D (G6): new plans inherit the learner-level opt-in so a
            # parent's choice survives plan regeneration.
            "bridge": curriculum_alignment.get("summer_bridge_opt_in") is True,
        },
    ).first()
    assert plan_row is not None, "INSERT ... RETURNING produced no row"
    plan_id = plan_row[0]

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

    # Pin the plan to the published assignment governing (learner, subject)
    # today, if any — the same eligibility rules as lesson resolution
    # (tenant, scope membership, verification, affiliation, dates). NULL pin
    # + in_sync = "nothing published governs this subject; nothing to
    # diverge from" (parent/AI scope). A store failure here is logged and
    # counted, never silent, and the next publication event re-pins anyway.
    try:
        classroom_ids = _learner_classroom_ids(db, learner_id)
        candidate_rows = _assignment_rows(db, learner_id, dict(learner), classroom_ids)
        eligible_rows, _tier_rejections = filter_eligible_assignment_rows(
            candidate_rows,
            learner_id=learner_id,
            tenant_id=str(learner["tenant_id"]) if learner.get("tenant_id") else None,
            classroom_ids=classroom_ids,
            school_id=str(learner.get("school_id")) if learner.get("school_id") else None,
            district_id=str(learner.get("district_id")) if learner.get("district_id") else None,
            affiliation_confirmed=str(learner.get("affiliation_status") or "") == "confirmed",
            learner_grade=grade_level,
        )
        governing = select_active_assignment(eligible_rows, request.subject, plan_start)
        pin_plan_to_live_assignment(db, plan_id=str(plan_id), assignment_row=governing)
    except ResolverStoreError as exc:
        logger.warning(
            "pacing plan generated without curriculum pin (assignment lookup failed)",
            extra={"learner_id": learner_id, "error": str(exc)[:300]},
        )
        inc_counter("brain_pacing_plan_pin_failures_total", {"op": "generate"})

    db.commit()

    instruction_weeks = sum(1 for w in weeks if w["kind"] == "instruction")
    await emit_brain_audit(
        event_type="PACING_PLAN_REGENERATED",
        tenant_id=str(tenant_id) if tenant_id else None,
        learner_id=learner_id,
        resource_id=str(plan_id),
        actor_user_id=getattr(auth, "user_id", None) or getattr(auth, "sub", None),
        actor_role=getattr(auth, "role", None),
        details={
            "subject": request.subject,
            "framework": framework,
            "gradeLevel": grade_level,
            "scopeSource": scope.get("source") if isinstance(scope, dict) else None,
            "weekCount": len(weeks),
            "instructionWeeks": instruction_weeks,
            "calendarId": str(calendar_id) if calendar_id else None,
        },
    )
    return {
        "learnerId": learner_id,
        "subject": request.subject,
        "planId": str(plan_id),
        "calendarId": str(calendar_id) if calendar_id else None,
        "planStart": plan_start,
        "weekCount": len(weeks),
        "instructionWeeks": instruction_weeks,
        "pacingRationale": scope.get("pacing_rationale") if isinstance(scope, dict) else None,
        "weeks": weeks,
    }


def _serialize_week(row) -> dict:
    return {
        "weekIndex": row["week_index"],
        "weekStart": row["week_start"].isoformat()
        if hasattr(row["week_start"], "isoformat")
        else row["week_start"],
        "weekEnd": row["week_end"].isoformat()
        if hasattr(row["week_end"], "isoformat")
        else row["week_end"],
        "kind": row["kind"],
        "termNumber": row["term_number"],
        "unitTitle": row["unit_title"],
        "topics": safe_json_parse(row["topics"], []),
        "standards": safe_json_parse(row["standards"], []),
        "objectives": safe_json_parse(row["objectives"], []),
        "vocabulary": safe_json_parse(row["vocabulary"], []),
        "status": row["status"],
    }


def _active_plan(db: Session, learner_id: str, subject: str):
    return (
        db.execute(
            text(
                """SELECT id, plan_start, framework, grade_level, calendar_id,
                      opt_in_summer_bridge, curriculum_assignment_id,
                      curriculum_version_id, curriculum_authority,
                      curriculum_synced_at, rebase_state
               FROM learner_pacing_plans
               WHERE learner_id = :lid AND subject = :subj AND status = 'active'
               ORDER BY created_at DESC LIMIT 1"""
            ),
            {"lid": learner_id, "subj": subject},
        )
        .mappings()
        .first()
    )


def _curriculum_sync_block(plan) -> dict:
    """WS9 honesty block for pacing reads: which published curriculum the
    week map was paced against and whether it still matches. Absent pin +
    in_sync = no published assignment governs (parent/AI scope)."""
    return {
        "state": str(plan.get("rebase_state") or "in_sync"),
        "assignmentId": str(plan["curriculum_assignment_id"])
        if plan.get("curriculum_assignment_id")
        else None,
        "versionId": str(plan["curriculum_version_id"])
        if plan.get("curriculum_version_id")
        else None,
        "authority": plan.get("curriculum_authority"),
        "syncedAt": _iso(plan.get("curriculum_synced_at")),
    }


def _break_kind_on(db: Session, calendar_id, on_date: str) -> str | None:
    """Kind of the calendar break containing ``on_date`` ('summer' wins
    when several overlap), or None when the calendar has no break there."""
    if not calendar_id:
        return None
    rows = (
        db.execute(
            text(
                """SELECT kind FROM school_calendar_breaks
               WHERE calendar_id = :cid AND start_date <= :on AND end_date >= :on"""
            ),
            {"cid": calendar_id, "on": on_date},
        )
        .mappings()
        .all()
    )
    kinds = [r["kind"] for r in rows]
    if "summer" in kinds:
        return "summer"
    return kinds[0] if kinds else None


@router.get("/{learner_id}/pacing/current")
async def get_current_pacing_week(
    learner_id: str,
    subject: str,
    on: str | None = None,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
):
    verify_learner_access(db, auth, learner_id)
    on_date = _require_iso_date(on, "on") if on else date.today().isoformat()

    plan = _active_plan(db, learner_id, subject)
    if not plan:
        return {"learnerId": learner_id, "subject": subject, "current": None, "next": None}

    current = (
        db.execute(
            text(
                """SELECT * FROM learner_pacing_weeks
               WHERE pacing_plan_id = :pid AND week_start <= :on AND week_end >= :on
               ORDER BY week_index ASC LIMIT 1"""
            ),
            {"pid": plan["id"], "on": on_date},
        )
        .mappings()
        .first()
    )

    nxt = (
        db.execute(
            text(
                """SELECT * FROM learner_pacing_weeks
               WHERE pacing_plan_id = :pid AND week_start > :on
               ORDER BY week_index ASC LIMIT 1"""
            ),
            {"pid": plan["id"], "on": on_date},
        )
        .mappings()
        .first()
    )

    # When the current week is a break, build a holiday-prep payload (review the
    # prior units + preview the next) so the learner stays ready for resumption.
    # Wave D (G6): during a SUMMER break, an opted-in learner instead gets a
    # summer-bridge payload — closing-grade review + the NEXT grade band's
    # opening units fetched from the authoritative catalogue. No units (8th
    # grade ceiling, unseeded jurisdiction, catalogue down) → holiday prep.
    holiday_prep = None
    summer_bridge = None
    if current and current["kind"] in ("break", "holiday_prep"):
        all_weeks = (
            db.execute(
                text(
                    """SELECT week_index, kind, unit_title, topics, standards, vocabulary
                   FROM learner_pacing_weeks
                   WHERE pacing_plan_id = :pid ORDER BY week_index ASC"""
                ),
                {"pid": plan["id"]},
            )
            .mappings()
            .all()
        )
        ordered = [
            {
                "week_index": w["week_index"],
                "kind": w["kind"],
                "unit_title": w["unit_title"],
                "topics": safe_json_parse(w["topics"], []),
                "standards": safe_json_parse(w["standards"], []),
                "vocabulary": safe_json_parse(w["vocabulary"], []),
            }
            for w in all_weeks
        ]
        holiday_prep = build_holiday_prep(ordered, current["week_index"])

        if (
            plan.get("opt_in_summer_bridge")
            and _break_kind_on(db, plan.get("calendar_id"), on_date) == "summer"
        ):
            target_band = next_grade_band(plan.get("grade_level"))
            if target_band:
                learner_row = (
                    db.execute(
                        text("SELECT zip_code FROM learners WHERE id = :lid"),
                        {"lid": learner_id},
                    )
                    .mappings()
                    .first()
                )
                units = await fetch_next_grade_units(
                    subject,
                    target_band,
                    zip_code=learner_row.get("zip_code") if learner_row else None,
                )
                summer_bridge = build_summer_bridge(ordered, current["week_index"], units)

    return {
        "learnerId": learner_id,
        "subject": subject,
        "planId": str(plan["id"]),
        "on": on_date,
        "current": _serialize_week(current) if current else None,
        "next": _serialize_week(nxt) if nxt else None,
        "holidayPrep": holiday_prep,
        "summerBridge": summer_bridge,
        "curriculumSync": _curriculum_sync_block(plan),
    }


class RebasePacingRequest(BaseModel):
    subject: str = Field(..., min_length=1, max_length=64)
    # Operational/test injection of "today" (ISO date). Restricted to
    # service/platform callers — a family-facing caller could otherwise
    # move the boundary into the past and re-lay weeks that already
    # happened, breaking the preserved-history guarantee.
    on: str | None = None


#: Roles allowed to override the rebase boundary date.
_REBASE_BOUNDARY_OVERRIDE_ROLES = frozenset({"service", "admin", "PLATFORM_ADMIN"})


@router.post("/{learner_id}/pacing/rebase")
async def rebase_pacing_plan(
    learner_id: str,
    request: RebasePacingRequest,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
):
    """Explicit rebase of a ``rebase_required`` pacing plan (WS9/GAP-7).

    The worker/publish paths only FLAG divergence (a calendar or curriculum
    publish never silently rewrites a learner's week map). This endpoint is
    the explicit human action that resolves the flag:

      * weeks that already elapsed are preserved byte-identical — history
        is a record, not a draft;
      * the remaining unit-weeks are re-laid from the plan's own stored
        scope onto the CURRENT effective calendar (hierarchy-resolved,
        learner shielding included);
      * the plan is re-pinned to the assignment governing (learner,
        subject) today under the same eligibility rules as generation —
        or explicitly unpinned when nothing published governs;
      * everything commits atomically; a store failure aborts the whole
        rebase with a typed 503, never a half-rebased plan.

    An in-sync plan is an idempotent no-op (``rebased: false``).
    """
    verify_learner_access(db, auth, learner_id)
    if request.on is not None and auth.role not in _REBASE_BOUNDARY_OVERRIDE_ROLES:
        raise HTTPException(
            status_code=403,
            detail="only service/platform callers may override the rebase boundary date",
        )
    on_date = _require_iso_date(request.on, "on") if request.on else date.today().isoformat()

    plan = (
        db.execute(
            text(
                """SELECT id, tenant_id, plan_start, source_scope_sequence, rebase_state
               FROM learner_pacing_plans
               WHERE learner_id = :lid AND subject = :subj AND status = 'active'
               ORDER BY created_at DESC LIMIT 1"""
            ),
            {"lid": learner_id, "subj": request.subject},
        )
        .mappings()
        .first()
    )
    if not plan:
        raise HTTPException(status_code=404, detail="No active pacing plan for this subject")
    if str(plan.get("rebase_state") or "in_sync") != "rebase_required":
        return {
            "learnerId": learner_id,
            "subject": request.subject,
            "planId": str(plan["id"]),
            "rebased": False,
            "state": str(plan.get("rebase_state") or "in_sync"),
        }

    learner = (
        db.execute(
            text(
                """SELECT tenant_id, grade_level, school_id, district_id, affiliation_status
               FROM learners WHERE id = :lid"""
            ),
            {"lid": learner_id},
        )
        .mappings()
        .first()
    )
    if not learner:
        raise HTTPException(status_code=404, detail="Learner not found")

    # Current effective calendar through the hierarchy (learner shielding
    # applies exactly as at generation time).
    stored_calendar = _load_latest_calendar(db, learner_id)
    breaks = (
        [
            {
                "kind": b["kind"],
                "name": b["name"],
                "start_date": b["startDate"],
                "end_date": b["endDate"],
            }
            for b in stored_calendar["breaks"]
        ]
        if stored_calendar
        else []
    )
    calendar_id = stored_calendar["id"] if stored_calendar else None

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
    if preserved:
        last_end = preserved[-1]["week_end"]
        last_end_date = (
            last_end if isinstance(last_end, date) else date.fromisoformat(str(last_end)[:10])
        )
        next_start = (last_end_date + timedelta(days=1)).isoformat()
        next_index = max(int(w["week_index"]) for w in preserved) + 1
    else:
        plan_start = plan["plan_start"]
        next_start = (
            plan_start.isoformat() if hasattr(plan_start, "isoformat") else str(plan_start)[:10]
        )
        next_index = 0

    scope = safe_json_parse(plan.get("source_scope_sequence"))
    scope_dict: dict = scope if isinstance(scope, dict) else {"units": scope or []}
    total_unit_weeks = len(flatten_unit_weeks(scope_dict))
    if total_unit_weeks == 0:
        # A corrupt/NULL stored scope must never turn a rebase into a
        # deletion of the remaining week map — refuse and point at
        # regeneration, which rebuilds the scope itself.
        raise HTTPException(
            status_code=422,
            detail="Plan has no stored scope to re-lay — regenerate the plan instead",
        )
    new_weeks = build_pacing_weeks(
        scope_dict,
        breaks,
        next_start,
        skip_unit_weeks=consumed,
        start_week_index=next_index,
    )

    tenant_id = plan.get("tenant_id") or learner.get("tenant_id")
    try:
        # Future weeks (the current partial week included — the corrected
        # break schedule applies from today) are re-laid; elapsed rows are
        # untouched.
        db.execute(
            text(
                """DELETE FROM learner_pacing_weeks
                   WHERE pacing_plan_id = :pid AND week_end >= :on"""
            ),
            {"pid": plan["id"], "on": on_date},
        )
        for w in new_weeks:
            db.execute(
                text(
                    """INSERT INTO learner_pacing_weeks
                           (pacing_plan_id, week_index, week_start, week_end, kind, term_number,
                            unit_title, topics, standards, objectives, vocabulary, status)
                       VALUES (:pid, :wi, :ws, :we, :kind, :tn, :unit,
                               :topics, :standards, :objectives, :vocab, 'planned')"""
                ),
                {
                    "pid": plan["id"],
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

        # Re-anchor the plan to the calendar it was just laid onto and clear
        # the flag; the pin refresh below overrides the assignment columns
        # when something published governs.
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
            {"cid": calendar_id, "pid": plan["id"]},
        )

        classroom_ids = _learner_classroom_ids(db, learner_id)
        candidate_rows = _assignment_rows(db, learner_id, dict(learner), classroom_ids)
        eligible_rows, _tier_rejections = filter_eligible_assignment_rows(
            candidate_rows,
            learner_id=learner_id,
            tenant_id=str(tenant_id) if tenant_id else None,
            classroom_ids=classroom_ids,
            school_id=str(learner.get("school_id")) if learner.get("school_id") else None,
            district_id=str(learner.get("district_id")) if learner.get("district_id") else None,
            affiliation_confirmed=str(learner.get("affiliation_status") or "") == "confirmed",
            learner_grade=learner.get("grade_level") or "3",
        )
        governing = select_active_assignment(eligible_rows, request.subject, on_date)
        pin_plan_to_live_assignment(db, plan_id=str(plan["id"]), assignment_row=governing)
    except ResolverStoreError as exc:
        # Atomic or nothing: a failed pin refresh must not leave a plan
        # claiming in_sync against an unknown assignment.
        db.rollback()
        logger.warning(
            "pacing rebase aborted (assignment lookup failed)",
            extra={"learner_id": learner_id, "error": str(exc)[:300]},
        )
        inc_counter("brain_pacing_plan_pin_failures_total", {"op": "rebase"})
        raise HTTPException(
            status_code=503, detail="Curriculum store unavailable — rebase not applied"
        ) from exc
    db.commit()

    inc_counter(
        "brain_pacing_plans_rebased_total",
        {"pinned": "yes" if governing else "no"},
    )
    await emit_brain_audit(
        event_type="PACING_PLAN_REBASED",
        tenant_id=str(tenant_id) if tenant_id else None,
        learner_id=learner_id,
        resource_id=str(plan["id"]),
        actor_user_id=getattr(auth, "user_id", None) or getattr(auth, "sub", None),
        actor_role=getattr(auth, "role", None),
        details={
            "subject": request.subject,
            "boundary": on_date,
            "preservedWeeks": len(preserved),
            "relaidWeeks": len(new_weeks),
            "consumedInstructionWeeks": consumed,
            "calendarId": str(calendar_id) if calendar_id else None,
            "pinnedAssignmentId": str(governing.get("assignment_id") or governing.get("id"))
            if governing
            else None,
        },
    )
    return {
        "learnerId": learner_id,
        "subject": request.subject,
        "planId": str(plan["id"]),
        "rebased": True,
        "state": "in_sync",
        "boundary": on_date,
        "preservedWeeks": len(preserved),
        "relaidWeeks": len(new_weeks),
        "calendarId": str(calendar_id) if calendar_id else None,
        "weeks": new_weeks,
    }


class SummerBridgeOptIn(BaseModel):
    optIn: bool


@router.get("/{learner_id}/pacing/summer-bridge")
async def get_summer_bridge_opt_in(
    learner_id: str,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
):
    """Current summer-bridge opt-in state: true when any active plan (or
    the learner-level default on curriculum_alignment) has opted in."""
    verify_learner_access(db, auth, learner_id)
    plan_row = (
        db.execute(
            text(
                """SELECT bool_or(opt_in_summer_bridge) AS opted
               FROM learner_pacing_plans
               WHERE learner_id = :lid AND status = 'active'"""
            ),
            {"lid": learner_id},
        )
        .mappings()
        .first()
    )
    learner = (
        db.execute(
            text("SELECT curriculum_alignment FROM learners WHERE id = :lid"),
            {"lid": learner_id},
        )
        .mappings()
        .first()
    )
    alignment = safe_json_parse(learner.get("curriculum_alignment") if learner else None)
    opted = (
        bool(plan_row.get("opted") if plan_row else False)
        or alignment.get("summer_bridge_opt_in") is True
    )
    return {"learnerId": learner_id, "optIn": opted}


@router.patch("/{learner_id}/pacing/summer-bridge")
async def set_summer_bridge_opt_in(
    learner_id: str,
    body: SummerBridgeOptIn,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
):
    """Parent opt-in/out of next-grade summer preparation (Wave D, G6).

    Applies to every ACTIVE pacing plan and is remembered as a
    learner-level default (curriculum_alignment.summer_bridge_opt_in) so
    plans generated later inherit it without re-asking.
    """
    verify_learner_access(db, auth, learner_id)
    result = db.execute(
        text(
            """UPDATE learner_pacing_plans
               SET opt_in_summer_bridge = :opt, updated_at = NOW()
               WHERE learner_id = :lid AND status = 'active'"""
        ),
        {"lid": learner_id, "opt": body.optIn},
    )
    db.execute(
        text(
            """UPDATE learners
               SET curriculum_alignment =
                     COALESCE(curriculum_alignment, '{}'::jsonb)
                     || jsonb_build_object('summer_bridge_opt_in', CAST(:opt AS boolean)),
                   updated_at = NOW()
               WHERE id = :lid"""
        ),
        {"lid": learner_id, "opt": body.optIn},
    )
    db.commit()
    logger.info(
        "summer-bridge opt-in set learner=%s optIn=%s plans=%s",
        learner_id,
        body.optIn,
        getattr(result, "rowcount", None),
    )
    await emit_brain_audit(
        event_type="PACING_SUMMER_BRIDGE_PREFERENCE_SET",
        tenant_id=None,
        learner_id=learner_id,
        resource_id=learner_id,
        actor_user_id=getattr(auth, "user_id", None) or getattr(auth, "sub", None),
        actor_role=getattr(auth, "role", None),
        details={"optIn": body.optIn, "plansUpdated": getattr(result, "rowcount", None)},
    )
    return {
        "learnerId": learner_id,
        "optIn": body.optIn,
        "plansUpdated": getattr(result, "rowcount", None),
    }


@router.get("/{learner_id}/pacing/plan")
async def get_pacing_plan(
    learner_id: str,
    subject: str,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
):
    verify_learner_access(db, auth, learner_id)
    plan = _active_plan(db, learner_id, subject)
    if not plan:
        raise HTTPException(status_code=404, detail="No active pacing plan for this subject")

    weeks = (
        db.execute(
            text(
                """SELECT * FROM learner_pacing_weeks
               WHERE pacing_plan_id = :pid ORDER BY week_index ASC"""
            ),
            {"pid": plan["id"]},
        )
        .mappings()
        .all()
    )

    return {
        "learnerId": learner_id,
        "subject": subject,
        "planId": str(plan["id"]),
        "planStart": plan["plan_start"].isoformat()
        if hasattr(plan["plan_start"], "isoformat")
        else plan["plan_start"],
        "framework": plan["framework"],
        "gradeLevel": plan["grade_level"],
        "curriculumSync": _curriculum_sync_block(plan),
        "weeks": [_serialize_week(w) for w in weeks],
    }


# ---------------------------------------------------------------------------
# Holiday-learning recommendation (syllabus-sync WS10)
# ---------------------------------------------------------------------------
class HolidayPlanPreferencesInput(BaseModel):
    """Parent availability + workload preferences (family-svc relays them
    verbatim; the planner clamps minutes to the age policy server-side)."""

    available_days: list[str] = []
    preferred_time_windows: list[str] = []
    max_minutes_per_day: int = Field(default=20, ge=5, le=240)
    rest_days: list[str] = []
    offline_days: list[str] = []
    emphasize_subjects: list[str] = []
    exclude_subjects: list[str] = []
    focus: str = Field(default="balanced", max_length=24)
    frustration_tolerance: str | None = Field(default=None, max_length=16)


class HolidayPlanRecommendRequest(BaseModel):
    calendar_id: str | None = None
    break_id: str | None = None
    preferences: HolidayPlanPreferencesInput = Field(default_factory=HolidayPlanPreferencesInput)


def _holiday_break_row(db: Session, learner_id: str, req: HolidayPlanRecommendRequest):
    """Resolve the break the plan targets: an explicit break_id (guarded to
    calendars that actually govern this learner through the scope
    hierarchy), else the next break (end_date >= today) on the
    requested/effective calendar."""
    candidates = effective_calendar_candidates(db, learner_id)
    candidate_ids = {str(c["id"]) for c in candidates}
    if req.break_id:
        row = (
            db.execute(
                text(
                    """SELECT b.id, b.calendar_id, b.kind, b.name, b.start_date, b.end_date,
                          c.timezone
                   FROM school_calendar_breaks b
                   JOIN school_calendars c ON c.id = b.calendar_id
                   WHERE b.id = :bid"""
                ),
                {"bid": req.break_id},
            )
            .mappings()
            .first()
        )
        if not row or str(row["calendar_id"]) not in candidate_ids:
            raise HTTPException(status_code=404, detail="Break not found on the learner's calendar")
        return row
    if req.calendar_id:
        if str(req.calendar_id) not in candidate_ids:
            raise HTTPException(status_code=404, detail="No school calendar for this learner")
        cal: dict | None = next(c for c in candidates if str(c["id"]) == str(req.calendar_id))
    else:
        cal = select_effective_calendar(candidates)
    if not cal:
        raise HTTPException(status_code=404, detail="No school calendar for this learner")
    row = (
        db.execute(
            text(
                """SELECT id, calendar_id, kind, name, start_date, end_date
               FROM school_calendar_breaks
               WHERE calendar_id = :cid AND end_date >= :today
               ORDER BY start_date ASC LIMIT 1"""
            ),
            {"cid": cal["id"], "today": date.today().isoformat()},
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="No upcoming break on the learner's calendar")
    return {**dict(row), "timezone": cal["timezone"]}


def _holiday_curriculum_inputs(
    db: Session, learner_id: str, learner, break_start: str, notes: list[str]
) -> tuple[list[dict], list[dict]]:
    """Closing-term unmastered required objectives + next-unit prerequisites
    from the learner's active PUBLISHED curriculum assignments, filtered by
    the SAME eligibility policy the lesson resolver uses. Store failures
    degrade to empty with a provenance note — never a fabricated objective."""
    try:
        classroom_ids = _learner_classroom_ids(db, learner_id)
        rows = _assignment_rows(db, learner_id, dict(learner), classroom_ids)
    except ResolverStoreError:
        notes.append("curriculum_assignments_unavailable")
        return [], []
    tenant_id = str(learner["tenant_id"]) if learner.get("tenant_id") else None
    eligible, _rejections = filter_eligible_assignment_rows(
        rows,
        learner_id=learner_id,
        tenant_id=tenant_id,
        classroom_ids=classroom_ids,
        school_id=str(learner["school_id"]) if learner.get("school_id") else None,
        district_id=str(learner["district_id"]) if learner.get("district_id") else None,
        affiliation_confirmed=str(learner.get("affiliation_status") or "") == "confirmed",
        learner_grade=learner.get("grade_level"),
    )
    # Mastery evidence: an objective counts as unmastered unless a
    # mastered_independent / mastered_with_support outcome touches one of its
    # standard codes or skill refs.
    mastered_codes: set[str] = set()
    mastered_skills: set[str] = set()
    try:
        ev_rows = (
            db.execute(
                text(
                    """SELECT skill_id, standard_code, outcome
                   FROM adaptive_mastery_evidence WHERE learner_id = :lid"""
                ),
                {"lid": learner_id},
            )
            .mappings()
            .all()
        )
        for ev in ev_rows:
            if str(ev.get("outcome") or "") in ("mastered_independent", "mastered_with_support"):
                if ev.get("standard_code"):
                    mastered_codes.add(str(ev["standard_code"]))
                if ev.get("skill_id"):
                    mastered_skills.add(str(ev["skill_id"]))
    except Exception:
        notes.append("mastery_evidence_unavailable")

    # The last instructional day before the break anchors "closing term".
    closing_day = (date.fromisoformat(break_start) - timedelta(days=1)).isoformat()
    unmastered: list[dict] = []
    prereqs: list[dict] = []
    subjects = sorted({canonical_subject(r.get("subject")) for r in eligible})
    for subject in subjects:
        pick = select_active_assignment(eligible, subject, closing_day) or select_active_assignment(
            eligible, subject, break_start
        )
        if not pick:
            continue
        version_id = str(pick.get("version_id") or "")
        try:
            units = _version_units(db, version_id)
        except ResolverStoreError:
            notes.append("curriculum_units_unavailable")
            continue
        if not units:
            continue
        active_unit = _pick_active_unit(units, closing_day, None) or units[0]
        closing_units = [
            u for u in units if u.get("term_number") == active_unit.get("term_number")
        ] or [active_unit]
        per_subject = 0
        for unit in closing_units:
            if per_subject >= 10:
                break
            try:
                objectives = _unit_objectives(db, str(unit["id"]))
            except ResolverStoreError:
                notes.append("curriculum_objectives_unavailable")
                break
            for obj in objectives:
                if per_subject >= 10:
                    break
                if str(obj.get("requirement") or "required") != "required":
                    continue
                codes = [str(c) for c in (obj.get("standard_codes") or [])]
                # Mastery matching (not lesson steering): every stored ref
                # counts, flattened from either stored shape.
                skills = flatten_skill_refs(obj.get("skill_refs"))
                if any(c in mastered_codes for c in codes) or any(
                    s in mastered_skills for s in skills
                ):
                    continue
                per_subject += 1
                unmastered.append(
                    {
                        "objectiveId": str(obj["id"]),
                        "text": str(obj.get("objective_text") or ""),
                        "subject": subject,
                        "unitId": str(unit["id"]),
                        "versionId": version_id,
                        "standardCodes": codes,
                        "masteryEvidence": [],
                    }
                )
        # Prerequisite previews: the first required objectives of the unit
        # that follows the closing unit in sequence.
        next_units = [u for u in units if units.index(u) > units.index(active_unit)]
        if next_units:
            try:
                next_objectives = _unit_objectives(db, str(next_units[0]["id"]))
            except ResolverStoreError:
                next_objectives = []
            for obj in next_objectives[:2]:
                if str(obj.get("requirement") or "required") != "required":
                    continue
                prereqs.append(
                    {
                        "objectiveId": str(obj["id"]),
                        "text": str(obj.get("objective_text") or ""),
                        "subject": subject,
                        "unitId": str(next_units[0]["id"]),
                        "versionId": version_id,
                        "standardCodes": [str(c) for c in (obj.get("standard_codes") or [])],
                    }
                )
    return unmastered, prereqs


def _holiday_lms_items(
    db: Session, learner_id: str, break_start: str, break_end: str, notes: list[str]
) -> list[dict]:
    """Approved/edited provider classwork due inside the break window. The
    external tables may be absent/empty on a tenant — degrade to none with a
    provenance note, never a guessed assignment."""
    try:
        rows = (
            db.execute(
                text(
                    """SELECT ci.id AS item_id, ci.title, ea.due_at, al.subject
                   FROM external_learner_assignments ea
                   JOIN external_classwork_items ci ON ci.id = ea.classwork_item_id
                   JOIN external_content_alignments al ON al.classwork_item_id = ci.id
                   WHERE ea.learner_id = :lid
                     AND ea.deleted_at IS NULL
                     AND al.review_status IN ('APPROVED', 'EDITED')
                     AND ea.due_at IS NOT NULL
                     AND ea.due_at >= CAST(:bs AS date)
                     AND ea.due_at < CAST(:be AS date) + INTERVAL '1 day'
                   ORDER BY ea.due_at ASC"""
                ),
                {"lid": learner_id, "bs": break_start, "be": break_end},
            )
            .mappings()
            .all()
        )
    except Exception:
        notes.append("lms_classwork_unavailable")
        return []
    return [
        {
            "sourceItemId": str(r["item_id"]),
            "title": r.get("title"),
            "dueAt": r["due_at"].isoformat()
            if hasattr(r["due_at"], "isoformat")
            else str(r["due_at"]),
            "subject": r.get("subject"),
        }
        for r in rows
    ]


@router.post("/{learner_id}/holiday-plan/recommend")
async def recommend_holiday_plan(
    learner_id: str,
    request: HolidayPlanRecommendRequest,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
):
    """Deterministic holiday-plan recommendation for one break.

    Gathers REAL inputs — the break from the learner's calendar, closing-term
    unmastered required objectives from the active published curriculum,
    mastery evidence, approved LMS classwork due in the window — and runs the
    pure holiday planner. Nothing is persisted here: family-svc owns the plan
    lifecycle and only saves what the parent approves.
    """
    verify_learner_access(db, auth, learner_id)
    learner = (
        db.execute(
            text(
                """SELECT tenant_id, grade_level, school_id, district_id,
                      affiliation_status, curriculum_alignment
               FROM learners WHERE id = :lid"""
            ),
            {"lid": learner_id},
        )
        .mappings()
        .first()
    )
    if not learner:
        raise HTTPException(status_code=404, detail="Learner not found")

    break_row = _holiday_break_row(db, learner_id, request)
    break_start = _require_iso_date(str(break_row["start_date"]), "break.start_date")
    break_end = _require_iso_date(str(break_row["end_date"]), "break.end_date")

    notes: list[str] = []
    unmastered, prereqs = _holiday_curriculum_inputs(db, learner_id, learner, break_start, notes)
    lms_items = _holiday_lms_items(db, learner_id, break_start, break_end, notes)

    alignment = safe_json_parse(learner.get("curriculum_alignment"))
    bridge_opt_in = alignment.get("summer_bridge_opt_in") is True
    if not bridge_opt_in:
        plan_row = (
            db.execute(
                text(
                    """SELECT bool_or(opt_in_summer_bridge) AS opted
                   FROM learner_pacing_plans
                   WHERE learner_id = :lid AND status = 'active'"""
                ),
                {"lid": learner_id},
            )
            .mappings()
            .first()
        )
        bridge_opt_in = bool(plan_row.get("opted")) if plan_row else False

    prefs = request.preferences
    result = build_holiday_plan_days(
        {
            "break_dates": {
                "start": break_start,
                "end": break_end,
                "timezone": break_row.get("timezone"),
            },
            "available_days": prefs.available_days,
            "preferred_time_windows": prefs.preferred_time_windows,
            "max_minutes_per_day": prefs.max_minutes_per_day,
            "rest_days": prefs.rest_days,
            "offline_days": prefs.offline_days,
            "subject_priorities": {
                "emphasize": prefs.emphasize_subjects,
                "exclude": prefs.exclude_subjects,
                "focus": prefs.focus,
            },
            "unmastered_objectives": unmastered,
            "upcoming_unit_prerequisites": prereqs,
            "approved_lms_items_due": lms_items,
            "grade_level": learner.get("grade_level"),
            "summer_bridge_opt_in": bridge_opt_in and str(break_row.get("kind")) == "summer",
            "frustration_tolerance": prefs.frustration_tolerance,
            "provenance_notes": notes,
        }
    )
    logger.info(
        "holiday plan recommended learner=%s break=%s days=%d activeDays=%d warning=%s",
        learner_id,
        break_row["id"],
        len(result["days"]),
        result["totals"]["activeDays"],
        bool(result["workload_warning"]),
    )
    return {
        "learnerId": learner_id,
        "breakRef": {
            "calendarId": str(break_row["calendar_id"]),
            "breakId": str(break_row["id"]),
            "name": break_row.get("name") or "School break",
            "startDate": break_start,
            "endDate": break_end,
            "timezone": break_row.get("timezone"),
            "kind": break_row.get("kind"),
        },
        "days": result["days"],
        "totals": result["totals"],
        "workloadWarning": result["workload_warning"],
        "provenance": {
            "recommendationInputs": result["provenance_inputs"],
            "generatedAt": datetime.now(UTC).isoformat(),
        },
        "generationPolicyVersion": HOLIDAY_PLANNER_POLICY_VERSION,
    }
