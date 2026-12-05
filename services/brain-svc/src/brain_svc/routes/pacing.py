"""Phase 2 — calendar-driven weekly pacing routes.

Generates a dated, week-by-week pacing plan for a learner from the AI
scope-&-sequence (curriculum_engine) laid onto a school calendar, persists it to
the shared Postgres pacing tables, and serves "this week's plan" so the tutor
can teach the right topics each week.

BX08: pacing plans also EXIST without anyone pressing "generate" — a calendar
publish/import/save, a curriculum publication, a classroom join or a family
learning period (``POST /internal/pacing-refresh``) generates or re-lays them
deterministically through ``services/pacing_refresh.py`` (never the AI scope
generator), and a nightly repair converges whatever was missed. Calendars are
read with the resolver's union rule (terms from the most specific calendar
with terms, breaks unioned across every governing scope). The holiday
recommend route plans the resolver's break targets — previews one step ahead
of the child's own level — when asked (``include_break_targets``) or for an
opted-in summer.
"""

import json
import logging
import os
import uuid as uuid_mod
from datetime import UTC, date, datetime, timedelta
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator
from sqlalchemy import text
from sqlalchemy.orm import Session

from brain_svc._observability import inc_counter
from brain_svc.audit import emit_brain_audit
from brain_svc.auth import AuthClaims, require_auth
from brain_svc.models.database import get_db
from brain_svc.services.access_control import (
    _verify_same_tenant,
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
    DEFAULT_CALENDAR_TZ,
    break_kind_on_date,
    effective_calendar_candidates,
    newest_per_scope,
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
from brain_svc.services.lms_calendar_import import (
    CALENDAR_SOURCE_LMS,
    CALENDAR_SOURCE_MANUAL,
    DEAD_CONNECTION_STATUSES,
    LMS_SKIP_REASONS,
    MAX_LMS_EVENTS,
    MAX_LMS_TERMS,
    PROVIDERS_WITHOUT_TERM_DATES,
    _same_source,
    decide_lms_import,
    lms_calendar_fingerprint,
    normalize_lms_calendar,
    public_source_ref,
)
from brain_svc.services.next_grade import fetch_next_grade_units, learner_catalogue_location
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
from brain_svc.services.pacing_receipts import (
    OPEN_STATUSES as RECEIPT_OPEN_STATUSES,
    advance_receipt,
    load_receipt_by_key,
    receipt_view,
    reconcile_receipts,
    schedule_receipt_advance,
)
from brain_svc.services.pacing_refresh import (
    REFRESH_REASONS,
    EmptyStoredScope,
    refresh_learners_pacing,
    relay_pacing_plan,
    schedule_background_refresh,
    session_factory_for,
)
from brain_svc.services.unit_pacing import (
    VersionNotFound,
    compute_and_store_version_unit_pacing,
    recompute_unit_pacing_for_calendar_scope,
)
from brain_svc.services.wider_calendar import (
    classroom_district_ids,
    classroom_wider_calendar,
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
    source: str = CALENDAR_SOURCE_MANUAL,
    source_ref: dict | None = None,
):
    """Persist a calendar + its terms/breaks; returns the new calendar id.

    Calendars are append-only (the latest row is current) so a re-save never
    mutates a calendar an existing pacing plan points at. Since 0241 every
    calendar carries its hierarchy scope; the legacy learner path stays the
    default (scope_id derives from the learner). Since 0350 (IX03) every row
    says who wrote it: ``manual`` (default — every person-driven writer) or
    ``lms`` (Classroom Sync, with its ``source_ref``).

    ``created_at`` is the INSERT's wall-clock time (``clock_timestamp()``),
    not the transaction start: "newest row wins" must follow write order,
    and a writer that waited on an IX03 calendar lock wrote after whatever
    committed while it waited.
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
                   (tenant_id, learner_id, scope_type, scope_id, name, academic_year, timezone,
                    source, source_ref, created_at, updated_at)
               VALUES (:tid, :lid, :stype, :sid, :name, :ay, :tz, :source,
                       CAST(:sref AS jsonb), clock_timestamp(), clock_timestamp())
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
            "source": source,
            "sref": json.dumps(source_ref) if source_ref is not None else None,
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


def _inline_refresh_limit() -> int:
    """How many learners a request-path trigger refreshes before it answers
    (default 50 — each learner is a few DB round trips, so a district-wide
    publish must not hold the request for minutes). The rest are counted
    ``deferred``: a background task on this pod refreshes them off the event
    loop, and the nightly repair is the durable backstop."""
    try:
        return max(0, int(os.environ.get("BRAIN_PACING_REFRESH_INLINE_LIMIT", "50")))
    except ValueError:
        return 50


async def _refresh_pacing_best_effort(
    db: Session, learner_ids: list[str], *, reason: str, subject: str | None = None
) -> dict:
    """BX08 item 1: generate/refresh the affected learners' pacing plans
    AFTER the triggering write committed. Never raises — a refresh failure
    is counted and logged, never un-publishes a calendar or fails an event;
    the nightly repair converges whatever was missed."""
    if not learner_ids:
        return {
            "learners": 0,
            "refreshed": 0,
            "created": 0,
            "relaid": 0,
            "unchanged": 0,
            "skipped": 0,
            "failed": 0,
            "deferred": 0,
            "degraded": None,
        }
    ids = list(dict.fromkeys(str(i) for i in learner_ids if i))
    limit = _inline_refresh_limit()
    try:
        # Per-learner sessions on the request session's engine, run off the
        # event loop (the request session already committed the trigger).
        factory = session_factory_for(db)
        agg = await refresh_learners_pacing(
            factory, ids[:limit], reason=reason, subject=subject, limit=limit
        )
        agg["deferred"] = len(ids[limit:])
        schedule_background_refresh(factory, ids[limit:], reason=reason, subject=subject)
    except Exception as exc:
        db.rollback()
        logger.warning("pacing refresh after %s failed: %s", reason, type(exc).__name__)
        inc_counter("brain_pacing_refresh_total", {"reason": reason, "outcome": "hook_failed"})
        return {
            "learners": len(learner_ids),
            "refreshed": 0,
            "created": 0,
            "relaid": 0,
            "unchanged": 0,
            "skipped": 0,
            "failed": len(learner_ids),
            "deferred": 0,
            "degraded": "refresh_failed",
        }
    return {
        **{
            k: agg[k]
            for k in (
                "learners",
                "refreshed",
                "created",
                "relaid",
                "unchanged",
                "skipped",
                "failed",
                "deferred",
            )
        },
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
    pacing_refresh = await _refresh_pacing_best_effort(db, [learner_id], reason="calendar_saved")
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
    """Latest published calendar for a district/school/classroom scope.

    IX03: ``source`` says who wrote it (``manual`` | ``lms``) and
    ``sourceRef`` (LMS rows only) which provider course it came from and
    whether it yielded to a wider calendar — never connection credentials.
    A user JWT reads only its own tenant's calendars (a service caller
    carries no tenant claim and is unaffected).
    """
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
                """SELECT id, name, academic_year, timezone, scope_type, scope_id, created_at,
                      source, source_ref
               FROM school_calendars
               WHERE scope_type = :stype AND scope_id = :sid
                 AND (CAST(:tid AS uuid) IS NULL OR tenant_id = CAST(:tid AS uuid))
               ORDER BY created_at DESC LIMIT 1"""
            ),
            {"stype": scope, "sid": scope_id, "tid": getattr(auth, "tenant_id", None) or None},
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
            "source": cal.get("source") or CALENDAR_SOURCE_MANUAL,
            "sourceRef": public_source_ref(cal.get("source_ref")),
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
    always shields them from a wider publish (BX08: only a calendar WITH
    terms shields; a term-less family learning period adds break days).
    Active pacing plans of learners the new calendar actually governs are
    flagged ``rebase_required`` in the SAME transaction: their week maps were
    laid onto the previous break schedule, and that divergence must be
    visible, never silent. After the commit (BX08 item 1) every learner in
    scope has its plan generated or re-laid deterministically
    (``pacing_refresh``), best effort.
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
    source: str = CALENDAR_SOURCE_MANUAL,
    source_ref: dict | None = None,
):
    """The ONE scope-calendar publish path (WS8): manual PUT, ICS/CSV
    import and the LMS import (IX03, ``source="lms"``) all land here, so
    validation, learner shielding, plan flagging, audit and counters can
    never diverge between entry points.

    IX03 precedence, enforced under advisory locks shared with the LMS
    import route: a CLASSROOM write holds that classroom's lock, so a
    hand-entered classroom calendar and an LMS import never interleave; a
    hand-entered SCHOOL/DISTRICT calendar WITH terms hands every LMS-owned
    classroom calendar in its scope back to it (a zero-term yield row in the
    same transaction), so "an LMS calendar never overrides a school or
    district calendar" holds whichever was published first."""
    tenant_id = _scope_calendar_tenant(auth, calendar)

    if scope == "CLASSROOM":
        _lock_lms_classroom(db, scope_id)
    calendar_id = _insert_calendar(
        db,
        tenant_id,
        None,
        calendar,
        scope_type=scope,
        scope_id=scope_id,
        source=source,
        source_ref=source_ref,
    )
    yielded: list[dict] = []
    if scope in _LMS_WIDER_SCOPES and calendar.terms and source == CALENDAR_SOURCE_MANUAL:
        yielded = _yield_lms_classroom_calendars(
            db, tenant_id, scope, scope_id, str(calendar_id), calendar.timezone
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
                         -- shields a learner from the district's terms).
                         -- Only the NEWEST row of its scope counts: an LMS
                         -- classroom calendar a zero-term yield row
                         -- superseded shields no one.
                         SELECT 1 FROM school_calendars c
                         WHERE c.tenant_id = CAST(:tid AS uuid)
                           AND EXISTS (SELECT 1 FROM school_calendar_terms st
                                       WHERE st.calendar_id = c.id)
                           AND NOT EXISTS (SELECT 1 FROM school_calendars newer
                                           WHERE newer.tenant_id = c.tenant_id
                                             AND newer.scope_type = c.scope_type
                                             AND newer.scope_id = c.scope_id
                                             AND newer.created_at > c.created_at)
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
    # A yielded classroom's learners changed calendars too (their classroom
    # terms gave way to this one) — refresh them with the scope's learners.
    refresh_ids = list(
        dict.fromkeys([*learner_ids, *(lid for y in yielded for lid in y["learnerIds"])])
    )
    pacing_refresh = await _refresh_pacing_best_effort(
        db,
        refresh_ids,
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
            "lmsCalendarsYielded": len(yielded),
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
        "lmsCalendarsYielded": len(yielded),
    }


# ---------------------------------------------------------------------------
# IX03 item 2 — LMS calendars (Classroom Sync → CLASSROOM calendars).
# ---------------------------------------------------------------------------

#: Wider scopes an LMS classroom calendar yields to.
_LMS_WIDER_SCOPES = ("SCHOOL", "DISTRICT")


def _lock_lms_classroom(db: Session, classroom_id: str) -> None:
    """Serialize every CLASSROOM calendar write of one classroom (the LMS
    import and a hand-entered classroom publish) for the rest of the
    transaction, so the precedence read and the insert can never interleave
    with another writer's."""
    db.execute(
        text("SELECT pg_advisory_xact_lock(hashtextextended(:k, 0))"),
        {"k": f"lms-calendar:{classroom_id}"},
    )


def _lms_scope_lock_key(tenant_id: str, scope: str, scope_id: str) -> str:
    return f"lms-calendar-scope:{tenant_id}:{scope}:{scope_id}"


def _yield_lms_classroom_calendars(
    db: Session,
    tenant_id: str,
    scope: str,
    scope_id: str,
    wider_calendar_id: str,
    wider_timezone: str | None,
) -> list[dict]:
    """A hand-entered SCHOOL/DISTRICT calendar with terms was just inserted:
    every classroom in its scope whose CURRENT calendar is an LMS import with
    terms gets a zero-term yield row (``source 'lms'``, the import's
    ``source_ref`` + ``yieldedTo``, the WIDER calendar's timezone — readers
    that take a classroom's newest row for its zone then agree with the
    terms that govern), so the wider terms govern its learners. Same
    transaction as the wider calendar.

    Locks, always scope before classroom (the LMS import takes them in the
    same order; a hand-entered classroom publish takes only its classroom's,
    so no cycle exists): the exclusive scope lock waits for in-flight LMS
    imports under this scope (they hold it shared) and keeps new ones out
    until this commits; each candidate classroom's lock then waits for an
    in-flight hand-entered classroom publish, and the classroom's newest row
    is re-read under it — a person's calendar committed meanwhile is never
    buried under a yield row. Returns ``[{classroomId, calendarId,
    learnerIds}]``."""
    db.execute(
        text("SELECT pg_advisory_xact_lock(hashtextextended(:k, 0))"),
        {"k": _lms_scope_lock_key(tenant_id, scope, scope_id)},
    )
    rows = (
        db.execute(
            text(
                """SELECT DISTINCT ON (c.scope_id)
                          c.id, c.scope_id, c.name, c.academic_year, c.timezone, c.source,
                          c.source_ref,
                          (SELECT count(*) FROM school_calendar_terms t
                            WHERE t.calendar_id = c.id) AS term_count
                   FROM school_calendars c
                   WHERE c.tenant_id = CAST(:tid AS uuid)
                     AND c.scope_type = 'CLASSROOM'
                     -- only classrooms that ever held an LMS row can need a
                     -- yield (school_calendars_lms_scope_idx)
                     AND c.scope_id IN (
                         SELECT x.scope_id FROM school_calendars x
                         WHERE x.tenant_id = CAST(:tid AS uuid)
                           AND x.scope_type = 'CLASSROOM' AND x.source = 'lms')
                     AND c.scope_id IN (
                         SELECT cr.id::text FROM classrooms cr
                         WHERE cr.tenant_id = CAST(:tid AS uuid)
                           AND (
                                 (:stype = 'SCHOOL' AND cr.school_id::text = :sid)
                              OR (:stype = 'DISTRICT' AND EXISTS (
                                     SELECT 1 FROM classroom_enrollments e
                                     JOIN learners l ON l.id = e.learner_id
                                     WHERE e.classroom_id = cr.id
                                       AND e.removed_at IS NULL
                                       AND l.tenant_id = CAST(:tid AS uuid)
                                       AND l.district_id = :sid))
                               ))
                   ORDER BY c.scope_id, c.created_at DESC"""
            ),
            {"tid": tenant_id, "stype": scope, "sid": scope_id},
        )
        .mappings()
        .all()
    )
    yielded: list[dict] = []
    candidates = sorted(
        str(r["scope_id"])
        for r in rows
        if r["source"] == CALENDAR_SOURCE_LMS and int(r["term_count"] or 0) > 0
    )
    for classroom_id in candidates:
        _lock_lms_classroom(db, classroom_id)
        row = _newest_classroom_calendar(db, tenant_id, classroom_id)
        if (
            row is None
            or row["source"] != CALENDAR_SOURCE_LMS
            or int(row["term_count"] or 0) <= 0
        ):
            continue
        ref = dict(row["source_ref"]) if isinstance(row["source_ref"], dict) else {}
        ref["yieldedTo"] = {"scopeType": scope, "calendarId": wider_calendar_id}
        yield_id = _insert_calendar(
            db,
            tenant_id,
            None,
            CalendarInput(
                name=row["name"],
                academic_year=row["academic_year"],
                timezone=wider_timezone or row["timezone"] or DEFAULT_CALENDAR_TZ,
            ),
            scope_type="CLASSROOM",
            scope_id=classroom_id,
            source=CALENDAR_SOURCE_LMS,
            source_ref=ref,
        )
        yielded.append(
            {
                "classroomId": classroom_id,
                "calendarId": str(yield_id),
                "learnerIds": resolve_affected_learner_ids(db, "CLASSROOM", classroom_id, tenant_id),
            }
        )
    return yielded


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


async def _refresh_batch(*args, **kwargs):
    """Late-bound batch refresh, so the receipt fan-out uses whatever
    ``refresh_learners_pacing`` this module currently holds (the test seam)."""
    return await refresh_learners_pacing(*args, **kwargs)


async def _advance_pacing_receipt(db: Session, receipt_id: str, *, takeover: bool) -> dict | None:
    """SG11: run the request-path slice of a receipt's fan-out and leave the
    remainder to a background task on this pod. Never raises. The RECEIPT is
    the durable record — a restart drops the task, the lease expires and
    reconciliation (or a replayed delivery) resumes from the receipt."""
    try:
        factory = session_factory_for(db)
        out = await advance_receipt(
            factory,
            receipt_id,
            refresh=_refresh_batch,
            limit=_inline_refresh_limit(),
            takeover=takeover,
            hold_lease=True,
        )
        if out is None or out.get("receipt") is None:
            return None
        if (
            out["receipt"]["status"] in RECEIPT_OPEN_STATUSES
            and out["receipt"]["detail"] == "fan_out_in_progress"
            and out["receipt"]["learners"]["pending"] > 0
        ):
            schedule_receipt_advance(factory, receipt_id, refresh=_refresh_batch)
        return out
    except Exception as exc:
        db.rollback()
        logger.warning("pacing receipt fan-out failed: %s", type(exc).__name__)
        inc_counter(
            "brain_pacing_refresh_total",
            {"reason": "curriculum_published", "outcome": "hook_failed"},
        )
        return None


def _receipt_summary(view: dict) -> dict:
    return {
        "receiptId": view["receiptId"],
        "status": view["status"],
        "detail": view["detail"],
        "learners": view["learners"],
        "appliedAt": view["appliedAt"],
    }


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

    SG11: that 2xx means the EVENT was accepted, not that pacing was applied
    for every learner. The response's ``pacingReceipt`` carries the durable
    state of the fan-out (``pending`` / ``applied`` / ``failed`` /
    ``superseded``); a replayed delivery whose fan-out never finished
    resumes it instead of answering as if it were done.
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
    pacing_refresh = None
    receipt_ref = outcome.get("pacingReceipt") or None
    receipt_view_out: dict | None = None
    if outcome.get("replayed") and receipt_ref:
        # SG11: a replay is NOT "done" just because the event was applied
        # once. If the first delivery's fan-out never finished (pod restart,
        # failed refresh), resume it from the durable receipt. A live lease
        # means another worker is already on it — report, do not stampede.
        try:
            stored = load_receipt_by_key(db, idem[:160])
            db.rollback()
        except Exception as exc:
            db.rollback()
            logger.warning("pacing receipt lookup failed: %s", type(exc).__name__)
            stored = None
        if stored is not None:
            receipt_view_out = receipt_view(stored)
            if receipt_view_out["status"] in RECEIPT_OPEN_STATUSES:
                resumed = await _advance_pacing_receipt(
                    db, receipt_view_out["receiptId"], takeover=False
                )
                if resumed is not None:
                    receipt_view_out = resumed["receipt"]
                    pacing_refresh = {**resumed["refresh"], "degraded": None, "resumed": True}
    if not outcome.get("replayed"):
        if outcome.get("plansFlagged"):
            inc_counter(
                "brain_pacing_plans_flagged_total",
                {"reason": "curriculum_event"},
                value=float(outcome["plansFlagged"]),
            )
        # BX08 item 1: a publication (re)generates pacing for the learners it
        # governs — a missing plan is built from the published version, a
        # flagged one re-laid. After the event commit, best effort: the
        # event itself is applied either way.
        awaiting_effective = bool(
            receipt_ref and receipt_ref.get("detail") == "awaiting_effective_date"
        )
        if receipt_ref and not awaiting_effective:
            # SG11: the fan-out is driven by (and recorded on) the durable
            # receipt opened in the event transaction. A receipt that event
            # transaction already closed (no learners / stale) has nothing
            # to advance.
            advanced = (
                await _advance_pacing_receipt(db, str(receipt_ref["receiptId"]), takeover=True)
                if receipt_ref.get("status") in RECEIPT_OPEN_STATUSES
                else None
            )
            if advanced is not None:
                receipt_view_out = advanced["receipt"]
                if advanced["refresh"]["learners"] or advanced["refresh"]["deferred"]:
                    pacing_refresh = {**advanced["refresh"], "degraded": None}
        elif not outcome.get("stale"):
            # Either no receipt could be recorded (store predates 0406 —
            # status surfaces say "unknown"), or the assignment is scheduled
            # for a future date: the existing best-effort refresh still runs
            # now (it re-lays the plans this event flagged against whatever
            # governs TODAY), and the receipt stays ``pending`` until the
            # effective date, when reconciliation applies it.
            try:
                refresh_ids, refresh_subject = pacing_refresh_targets(
                    db, event_type=envelope.eventType, payload=envelope.payload
                )
            except Exception as exc:
                db.rollback()
                logger.warning("pacing refresh fan-out failed: %s", type(exc).__name__)
                refresh_ids, refresh_subject = [], None
            if refresh_ids:
                pacing_refresh = await _refresh_pacing_best_effort(
                    db, refresh_ids, reason="curriculum_published", subject=refresh_subject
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
                **(
                    {
                        "pacingPlansCreated": pacing_refresh["created"],
                        "pacingPlansRelaid": pacing_refresh["relaid"],
                        "pacingRefreshFailed": pacing_refresh["failed"],
                    }
                    if pacing_refresh
                    else {}
                ),
                **(
                    {
                        "pacingReceiptId": receipt_view_out["receiptId"],
                        "pacingReceiptStatus": receipt_view_out["status"],
                    }
                    if receipt_view_out
                    else {}
                ),
            },
        )
    response = dict(outcome)
    if receipt_view_out is not None:
        # The CURRENT durable state, not the snapshot stored with the event.
        response["pacingReceipt"] = _receipt_summary(receipt_view_out)
    if pacing_refresh is not None:
        response["pacingRefresh"] = pacing_refresh
    return response


class PacingReceiptReconcileRequest(BaseModel):
    maxReceipts: int = Field(default=25, ge=1, le=200)
    learnerLimit: int = Field(default=500, ge=1, le=5000)


@router.post("/internal/pacing-receipts/reconcile")
async def reconcile_pacing_receipts_route(
    body: PacingReceiptReconcileRequest | None = None,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
):
    """SG11: run one reconciliation pass over OPEN pacing application
    receipts (unfinished, failed, or scheduled ones whose effective date
    arrived). The same pass the in-process loop runs every few minutes;
    exposed so an operator or a scheduler can drive it. Service callers
    only. Idempotent."""
    if auth.role != "service":
        raise HTTPException(status_code=403, detail="internal route: service callers only")
    req = body or PacingReceiptReconcileRequest()
    try:
        return await reconcile_receipts(
            session_factory_for(db),
            refresh=_refresh_batch,
            max_receipts=req.maxReceipts,
            learner_limit=req.learnerLimit,
        )
    except Exception as exc:
        db.rollback()
        logger.exception("pacing receipt reconciliation failed")
        raise HTTPException(
            status_code=503, detail="pacing receipt reconciliation failed; retry"
        ) from exc


class PacingRefreshEnvelope(BaseModel):
    eventType: str | None = None
    payload: dict | None = None


PACING_REFRESH_EVENT_TYPE = "pacing.refresh.requested"
_PACING_REFRESH_SCOPES = frozenset({"CLASSROOM", "LEARNER"})


def validate_pacing_refresh_event(event_type, payload) -> list[str]:
    """Every reason a pacing-refresh delivery can NEVER succeed (→ 400 →
    the producer dead-letters it). Pure."""
    problems: list[str] = []
    if event_type != PACING_REFRESH_EVENT_TYPE:
        problems.append(f"unsupported eventType: {event_type}")
        return problems
    if not isinstance(payload, dict):
        problems.append("payload must be an object")
        return problems
    if payload.get("reason") not in REFRESH_REASONS:
        problems.append(f"payload.reason must be one of {list(REFRESH_REASONS)}")
    tenant = payload.get("tenantId")
    if tenant is not None:
        try:
            uuid_mod.UUID(str(tenant))
        except ValueError:
            problems.append("payload.tenantId must be a uuid")
    learner_ids = payload.get("learnerIds")
    if learner_ids is not None:
        if not isinstance(learner_ids, list):
            problems.append("payload.learnerIds must be a list")
        else:
            for lid in learner_ids:
                try:
                    uuid_mod.UUID(str(lid))
                except ValueError:
                    problems.append("payload.learnerIds must contain uuids")
                    break
    scope_type = payload.get("scopeType")
    if scope_type is not None and str(scope_type) not in _PACING_REFRESH_SCOPES:
        problems.append(f"payload.scopeType must be one of {sorted(_PACING_REFRESH_SCOPES)}")
    if scope_type is not None and not str(payload.get("scopeId") or "").strip():
        problems.append("payload.scopeId is required with scopeType")
    elif scope_type is not None and str(scope_type) in _PACING_REFRESH_SCOPES:
        # Both scopes key uuid columns (learners.id / classroom_enrollments.
        # classroom_id): a malformed id can never resolve, so it is a 400
        # (dead-letter), not a store error the producer retries forever.
        try:
            uuid_mod.UUID(str(payload.get("scopeId")))
        except ValueError:
            problems.append("payload.scopeId must be a uuid")
    if not learner_ids and scope_type is None:
        problems.append("payload needs learnerIds or scopeType + scopeId")
    subject = payload.get("subject")
    if subject is not None and (not isinstance(subject, str) or len(subject) > 64):
        problems.append("payload.subject must be a short string")
    return problems


@router.post("/internal/pacing-refresh")
async def ingest_pacing_refresh(
    envelope: PacingRefreshEnvelope,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
    x_idempotency_key: str | None = Header(default=None, alias="x-idempotency-key"),
):
    """BX08 item 1 — outbox consumer for ``pacing.refresh.requested``.

    family-svc enqueues it (``enqueueAdaptiveEvent``, audience brain-svc) in
    the same transaction as a classroom enrollment or a family learning
    period; its drain loop delivers it here. Refresh is idempotent by
    construction (a replay writes nothing new), so no event log is needed.
    Contract: 200 = applied, 400 = can never succeed (dead-letter), 503 =
    store trouble for some learner (the producer retries; already-refreshed
    learners answer ``unchanged``)."""
    if auth.role != "service":
        raise HTTPException(status_code=403, detail="internal route: service callers only")
    problems = validate_pacing_refresh_event(envelope.eventType, envelope.payload)
    if problems:
        inc_counter("brain_pacing_refresh_events_total", {"outcome": "rejected"})
        raise HTTPException(
            status_code=400,
            detail={"error": "invalid pacing refresh event", "problems": problems},
        )
    assert envelope.payload is not None
    payload = envelope.payload
    reason = str(payload["reason"])
    tenant_id = str(payload["tenantId"]) if payload.get("tenantId") else None
    try:
        learner_ids: list[str] = []
        explicit = [str(x) for x in payload.get("learnerIds") or []]
        if explicit:
            rows = (
                db.execute(
                    text(
                        """SELECT id FROM learners
                           WHERE id = ANY(CAST(:lids AS uuid[]))
                             AND (CAST(:tid AS uuid) IS NULL OR tenant_id = CAST(:tid AS uuid))"""
                    ),
                    {"lids": explicit, "tid": tenant_id},
                )
                .mappings()
                .all()
            )
            learner_ids.extend(str(r["id"]) for r in rows)
        if payload.get("scopeType"):
            learner_ids.extend(
                resolve_affected_learner_ids(
                    db, str(payload["scopeType"]), str(payload["scopeId"]), tenant_id
                )
            )
        db.commit()
        result = await refresh_learners_pacing(
            session_factory_for(db),
            list(dict.fromkeys(learner_ids)),
            reason=reason,
            subject=str(payload["subject"]) if payload.get("subject") else None,
        )
    except Exception as exc:
        db.rollback()
        logger.exception("pacing refresh event failed")
        inc_counter("brain_pacing_refresh_events_total", {"outcome": "store_error"})
        raise HTTPException(status_code=503, detail="pacing refresh failed; retry") from exc
    if result["failed"]:
        inc_counter("brain_pacing_refresh_events_total", {"outcome": "partial_failure"})
        raise HTTPException(status_code=503, detail="pacing refresh partially failed; retry")
    inc_counter("brain_pacing_refresh_events_total", {"outcome": "applied"})
    if result["created"] or result["relaid"]:
        await emit_brain_audit(
            event_type="PACING_PLANS_REFRESHED",
            tenant_id=tenant_id,
            learner_id=learner_ids[0] if len(learner_ids) == 1 else None,
            resource_id=str(payload.get("scopeId") or (learner_ids[0] if learner_ids else "")),
            actor_user_id="outbox",
            actor_role="service",
            details={
                "eventType": PACING_REFRESH_EVENT_TYPE,
                "reason": reason,
                "idempotencyKey": (x_idempotency_key or "")[:160] or None,
                "learners": result["learners"],
                "created": result["created"],
                "relaid": result["relaid"],
                "deferred": result["deferred"],
            },
        )
    return {
        "refreshed": result["refreshed"],
        "created": result["created"],
        "relaid": result["relaid"],
        "skipped": result["skipped"],
        "unchanged": result["unchanged"],
        "deferred": result["deferred"],
    }


# ---------------------------------------------------------------------------
# IX03 item 2 — POST /internal/calendars/lms-import (Classroom Sync → brain).
# ---------------------------------------------------------------------------

_ISO_DATE_PATTERN = r"^\d{4}-\d{2}-\d{2}$"


class _LmsImportModel(BaseModel):
    # Allowlisted body: integration-svc's builder sends EXACTLY these keys,
    # so any other key is a caller bug (422) — never silently ignored.
    model_config = ConfigDict(extra="forbid")


class LmsCalendarSourceInput(_LmsImportModel):
    # Mirrors lms_calendar_import.LMS_CALENDAR_PROVIDERS (a test pins it).
    provider: Literal["canvas_lms", "schoology", "google_classroom"]
    connectionId: uuid_mod.UUID
    externalCourseId: str = Field(..., min_length=1, max_length=255)
    externalCourseRowId: uuid_mod.UUID


class _LmsDatedRow(_LmsImportModel):
    startDate: str = Field(..., pattern=_ISO_DATE_PATTERN)
    endDate: str = Field(..., pattern=_ISO_DATE_PATTERN)
    externalRef: str = Field(default="", max_length=255)

    @field_validator("startDate", "endDate")
    @classmethod
    def _real_calendar_date(cls, value: str) -> str:
        date.fromisoformat(value)  # 2026-02-30 → ValueError → 422
        return value


class LmsCalendarTermInput(_LmsDatedRow):
    title: str | None = Field(default=None, max_length=255)


class LmsCalendarEventInput(_LmsDatedRow):
    title: str = Field(..., min_length=1, max_length=500)


class LmsCalendarImportInput(_LmsImportModel):
    tenantId: uuid_mod.UUID
    classroomId: uuid_mod.UUID
    source: LmsCalendarSourceInput
    name: str | None = Field(default=None, max_length=255)
    timezone: str | None = Field(default=None, max_length=64)
    terms: list[LmsCalendarTermInput] = Field(default_factory=list, max_length=MAX_LMS_TERMS)
    events: list[LmsCalendarEventInput] = Field(default_factory=list, max_length=MAX_LMS_EVENTS)


def _lms_timezone(raw: str | None) -> tuple[str, str]:
    """(timezone, timezoneSource): the provider's zone when it is a real
    IANA zone, else the platform default (and the caller is told)."""
    tz = (raw or "").strip()
    if tz:
        try:
            ZoneInfo(tz)
            return tz, "provider"
        except (ValueError, KeyError, OSError):
            pass
    return DEFAULT_CALENDAR_TZ, "default"


def _same_uuid(a: str, b: str) -> bool:
    try:
        return uuid_mod.UUID(str(a).strip()) == uuid_mod.UUID(str(b).strip())
    except ValueError:
        return False


def _count_lms_import(provider: str, outcome: str, reason: str | None = None) -> None:
    labels = {"provider": provider, "outcome": outcome}
    if outcome == "skipped" and reason in LMS_SKIP_REASONS:
        labels["reason"] = str(reason)
    inc_counter("brain_pacing_calendar_lms_imports_total", labels)


def _share_lms_scope_locks(
    db: Session, tenant_id: str, school_id: str | None, district_ids: list[str]
) -> None:
    """Shared side of the wider-publish yield lock: many LMS imports run
    together, but none overlaps a SCHOOL/DISTRICT publish of its scope (which
    takes the same key exclusively in ``_yield_lms_classroom_calendars``)."""
    keys = sorted(
        ([_lms_scope_lock_key(tenant_id, "SCHOOL", school_id)] if school_id else [])
        + [_lms_scope_lock_key(tenant_id, "DISTRICT", d) for d in district_ids]
    )
    for key in keys:
        db.execute(
            text("SELECT pg_advisory_xact_lock_shared(hashtextextended(:k, 0))"), {"k": key}
        )


def _newest_classroom_calendar(db: Session, tenant_id: str, classroom_id: str) -> dict | None:
    row = (
        db.execute(
            text(
                """SELECT c.id, c.name, c.academic_year, c.timezone, c.source, c.source_ref,
                          (SELECT count(*) FROM school_calendar_terms t
                            WHERE t.calendar_id = c.id) AS term_count,
                          (SELECT max(t.end_date) FROM school_calendar_terms t
                            WHERE t.calendar_id = c.id) AS last_term_end
                   FROM school_calendars c
                   WHERE c.tenant_id = CAST(:tid AS uuid)
                     AND c.scope_type = 'CLASSROOM'
                     AND c.scope_id = :cid
                   ORDER BY c.created_at DESC
                   LIMIT 1"""
            ),
            {"tid": tenant_id, "cid": classroom_id},
        )
        .mappings()
        .first()
    )
    return dict(row) if row else None


def _lms_owner_live(
    db: Session,
    tenant_id: str,
    current: dict | None,
    incoming: dict,
    classroom_id: str | None = None,
) -> bool:
    """Whether the connection AND mapped LMS course that imported ``current``
    still feed it.

    Checks both the integration connection liveness and — when ``classroom_id``
    is provided and course/mapping rows exist for the classroom or predecessor
    course — that ``external_course_mappings`` still holds an active
    (``CONFIRMED`` / ``AUTO_MATCHED``) mapping to ``classroom_id`` on a
    non-deleted ``external_courses`` row. When a teacher remaps a classroom to
    a new course on the same connection (or the predecessor course is deleted),
    the predecessor is no longer live so the remapped course cleanly takes over.
    """
    if current is None or str(current.get("source") or "") != CALENDAR_SOURCE_LMS:
        return True
    raw_ref = current.get("source_ref")
    ref = raw_ref if isinstance(raw_ref, dict) else {}
    if _same_source(ref, incoming):
        return True
    owner = str(ref.get("connectionId") or "")
    try:
        owner_id = str(uuid_mod.UUID(owner.strip()))
    except ValueError:
        return False
    if not _same_uuid(owner_id, str(incoming.get("connectionId") or "")):
        row = (
            db.execute(
                text(
                    """SELECT status, disconnected_at FROM integration_connections
                       WHERE id = CAST(:cid AS uuid) AND tenant_id = CAST(:tid AS uuid)"""
                ),
                {"cid": owner_id, "tid": tenant_id},
            )
            .mappings()
            .first()
        )
        if (
            row is None
            or str(row["status"]) in DEAD_CONNECTION_STATUSES
            or row["disconnected_at"] is not None
        ):
            return False

    if not classroom_id:
        return True

    ec_row_raw = str(ref.get("externalCourseRowId") or "").strip()
    try:
        ec_row_id: str | None = str(uuid_mod.UUID(ec_row_raw)) if ec_row_raw else None
    except ValueError:
        ec_row_id = None
    ext_course_id = str(ref.get("externalCourseId") or "").strip()

    # Synthetic fixtures without external_courses / external_course_mappings rows
    # retain connection-level liveness; whenever course or classroom mapping rows
    # exist, require an active CONFIRMED/AUTO_MATCHED mapping on a non-deleted course.
    has_course_or_mapping = (
        db.execute(
            text(
                """SELECT (
                       EXISTS (
                           SELECT 1 FROM external_course_mappings
                           WHERE tenant_id = CAST(:tid AS uuid)
                             AND aivo_class_id = CAST(:cls_id AS uuid)
                       )
                       OR EXISTS (
                           SELECT 1 FROM external_courses
                           WHERE tenant_id = CAST(:tid AS uuid)
                             AND connection_id = CAST(:cid AS uuid)
                             AND (
                                 (:ec_row_id IS NOT NULL AND id = CAST(:ec_row_id AS uuid))
                                 OR (:ext_id <> '' AND external_id = :ext_id)
                             )
                       )
                   ) AS populated"""
            ),
            {
                "tid": tenant_id,
                "cls_id": classroom_id,
                "cid": owner_id,
                "ec_row_id": ec_row_id,
                "ext_id": ext_course_id,
            },
        )
        .mappings()
        .first()
    )
    if not has_course_or_mapping or not bool(has_course_or_mapping["populated"]):
        return True

    live_mapping = (
        db.execute(
            text(
                """SELECT 1
                   FROM external_course_mappings m
                   JOIN external_courses c ON c.id = m.external_course_id
                   WHERE m.tenant_id = CAST(:tid AS uuid)
                     AND m.aivo_class_id = CAST(:cls_id AS uuid)
                     AND m.mapping_status IN ('CONFIRMED', 'AUTO_MATCHED')
                     AND c.tenant_id = CAST(:tid AS uuid)
                     AND c.connection_id = CAST(:cid AS uuid)
                     AND c.deleted_at IS NULL
                     AND (
                         (:ec_row_id IS NOT NULL AND c.id = CAST(:ec_row_id AS uuid))
                         OR (:ext_id <> '' AND c.external_id = :ext_id)
                     )
                   LIMIT 1"""
            ),
            {
                "tid": tenant_id,
                "cls_id": classroom_id,
                "cid": owner_id,
                "ec_row_id": ec_row_id,
                "ext_id": ext_course_id,
            },
        )
        .mappings()
        .first()
    )
    return live_mapping is not None


@router.post("/internal/calendars/lms-import")
async def import_lms_calendar(
    body: LmsCalendarImportInput,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
    x_tenant_id: str | None = Header(default=None, alias="x-tenant-id"),
    x_idempotency_key: str | None = Header(default=None, alias="x-idempotency-key"),
    x_correlation_id: str | None = Header(default=None, alias="x-correlation-id"),
):
    """IX03 item 2 — import a mapped LMS course's term and break dates into
    the mapped AIVO classroom's calendar (CLASSROOM scope).

    Service callers only (Classroom Sync's ``instructional.full`` /
    ``reconcile`` jobs, tenant-gated there by ``classroomSync`` +
    ``classroomSyncCalendars``). One transaction under the classroom's
    advisory lock decides, by ``lms_calendar_import.decide_lms_import``:
    an LMS calendar never overwrites a hand-entered or another course's
    classroom calendar (unless that course's connection is no longer live —
    a reconnect's new connection takes it over), yields to any
    SCHOOL/DISTRICT calendar with terms, never replaces terms with fewer,
    and a replay of the same calendar is ``unchanged`` (nothing written, no
    refresh). A publish goes through
    ``_publish_scope_calendar`` — plan flagging, audit, counters and BX08's
    pacing refresh (``reason=calendar_imported``) are a hand-entered
    calendar's. Always 200 for a decided outcome; 403 non-service / tenant
    mismatch, 404 classroom not in the tenant, 422 malformed body, 503
    store error (rolled back; the caller retries).
    """
    if auth.role != "service":
        raise HTTPException(status_code=403, detail="internal route: service callers only")
    tenant_id = str(body.tenantId)
    if (x_tenant_id or "").strip() and not _same_uuid(str(x_tenant_id), tenant_id):
        raise HTTPException(status_code=403, detail="tenant mismatch")
    classroom_id = str(body.classroomId)
    provider = body.source.provider
    incoming_source = {
        "provider": provider,
        "connectionId": str(body.source.connectionId),
        "externalCourseId": body.source.externalCourseId,
        "externalCourseRowId": str(body.source.externalCourseRowId),
    }
    timezone, timezone_source = _lms_timezone(body.timezone)
    normalized = normalize_lms_calendar(
        [t.model_dump() for t in body.terms], [e.model_dump() for e in body.events]
    )
    warnings = list(normalized.warnings)
    if timezone_source == "default":
        warnings.append("timezone_defaulted")
    inventory = {"skipped": normalized.skipped, "warnings": warnings}

    def _skipped(reason: str, fingerprint: str | None = None, **extra) -> dict:
        db.rollback()  # nothing written; releases the advisory locks
        _count_lms_import(provider, "skipped", reason)
        return {
            "outcome": "skipped",
            "reason": reason,
            "fingerprint": fingerprint,
            **extra,
            **inventory,
        }

    try:
        classroom = (
            db.execute(
                text(
                    """SELECT id, school_id FROM classrooms
                       WHERE id = CAST(:cid AS uuid) AND tenant_id = CAST(:tid AS uuid)"""
                ),
                {"cid": classroom_id, "tid": tenant_id},
            )
            .mappings()
            .first()
        )
        if not classroom:
            raise HTTPException(status_code=404, detail="classroom not found")
        if not normalized.terms or provider in PROVIDERS_WITHOUT_TERM_DATES:
            return _skipped("no_term_dates")
        problems = validate_calendar_payload(normalized.terms, normalized.breaks)
        if problems:
            return _skipped("validation_failed", problems=problems)
        fingerprint = lms_calendar_fingerprint(timezone, normalized.terms, normalized.breaks)

        # Locks, scope before classroom — the order a SCHOOL/DISTRICT
        # publish's yield takes them in (``_yield_lms_classroom_calendars``),
        # so the two can never wait on each other in a cycle.
        school_id = str(classroom["school_id"])
        district_ids = classroom_district_ids(db, tenant_id, classroom_id)
        _share_lms_scope_locks(db, tenant_id, school_id, district_ids)
        _lock_lms_classroom(db, classroom_id)
        # A learner of a new district enrolled between the read and the
        # locks: share that district's lock too (out of order, so a
        # simultaneous district publish may deadlock with this import —
        # Postgres aborts one; this one answers 503 and the caller retries).
        late = [
            d for d in classroom_district_ids(db, tenant_id, classroom_id) if d not in district_ids
        ]
        if late:
            _share_lms_scope_locks(db, tenant_id, None, late)
            district_ids = sorted([*district_ids, *late])
        current = _newest_classroom_calendar(db, tenant_id, classroom_id)
        wider = classroom_wider_calendar(db, tenant_id, school_id, district_ids)
        decision = decide_lms_import(
            current=current,
            wider=wider,
            incoming_source=incoming_source,
            incoming_term_count=len(normalized.terms),
            fingerprint=fingerprint,
            incoming_first_term_start=normalized.terms[0]["start_date"],
            owner_live=_lms_owner_live(db, tenant_id, current, incoming_source, classroom_id=classroom_id),
        )
        if decision.outcome == "skipped":
            return _skipped(str(decision.reason), fingerprint, **decision.detail)
        if decision.outcome == "unchanged":
            db.rollback()
            _count_lms_import(provider, "unchanged")
            return {
                "outcome": "unchanged",
                "calendarId": decision.detail["calendarId"],
                "fingerprint": fingerprint,
            }

        import_details = {
            "importSource": CALENDAR_SOURCE_LMS,
            "provider": provider,
            "connectionId": incoming_source["connectionId"],
            "externalCourseId": incoming_source["externalCourseId"],
            "fingerprint": fingerprint,
            "timezoneSource": timezone_source,
            "importSkipped": len(normalized.skipped),
            "importWarnings": len(warnings),
            "idempotencyKey": (x_idempotency_key or "").strip()[:160] or None,
            "correlationId": (x_correlation_id or "").strip()[:160] or None,
            "rolledOver": bool(decision.detail.get("rolledOver")),
            "takeover": bool(decision.detail.get("takeover")),
        }
        if decision.outcome == "yielded":
            # decide_lms_import yields only its own calendar, to a wider one
            assert current is not None and wider is not None
            governed_by = decision.detail["governedBy"]
            raw_ref = current.get("source_ref")
            yield_ref = {
                **(raw_ref if isinstance(raw_ref, dict) else {}),
                "yieldedTo": governed_by,
            }
            yielded = await _publish_scope_calendar(
                db,
                auth,
                "CLASSROOM",
                classroom_id,
                ScopeCalendarInput(
                    name=current.get("name"),
                    academic_year=current.get("academic_year"),
                    # The governing calendar's zone, as the wider-publish
                    # yield writes it (see _yield_lms_classroom_calendars).
                    timezone=wider.get("timezone") or current.get("timezone") or timezone,
                    tenant_id=tenant_id,
                ),
                import_details={**import_details, "lmsOutcome": "yielded", "yieldedTo": governed_by},
                source=CALENDAR_SOURCE_LMS,
                source_ref=yield_ref,
            )
            _count_lms_import(provider, "yielded")
            return {
                "outcome": "yielded",
                "calendarId": yielded["calendarId"],
                "governedBy": governed_by,
                "pacingRefresh": yielded["pacingRefresh"],
            }

        source_ref = {
            **incoming_source,
            "fingerprint": fingerprint,
            "timezoneSource": timezone_source,
            "importedAt": datetime.now(UTC).isoformat(timespec="milliseconds").replace(
                "+00:00", "Z"
            ),
        }
        published = await _publish_scope_calendar(
            db,
            auth,
            "CLASSROOM",
            classroom_id,
            ScopeCalendarInput(
                name=body.name,
                academic_year=None,
                timezone=timezone,
                terms=[TermInput(**t) for t in normalized.terms],
                breaks=[BreakInput(**b) for b in normalized.breaks],
                tenant_id=tenant_id,
            ),
            import_details={**import_details, "lmsOutcome": "published"},
            source=CALENDAR_SOURCE_LMS,
            source_ref=source_ref,
        )
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        logger.exception("lms calendar import failed")
        _count_lms_import(provider, "store_error")
        raise HTTPException(
            status_code=503, detail="lms calendar import failed; retry"
        ) from exc
    _count_lms_import(provider, "published")
    return {
        "outcome": "published",
        "calendarId": published["calendarId"],
        "scope": published["scope"],
        "fingerprint": fingerprint,
        "learnersInScope": published["learnersInScope"],
        "pacingPlansFlagged": published["pacingPlansFlagged"],
        "unitPacing": published["unitPacing"],
        "pacingRefresh": published["pacingRefresh"],
        "terms": normalized.terms,
        "breaks": normalized.breaks,
        **inventory,
    }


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


def _walk_terms(calendar: dict | None) -> list[dict]:
    """A ``_load_latest_calendar`` payload's terms in the pacing walk's
    ``{term_number, start_date}`` shape."""
    return [
        {"term_number": t.get("termNumber"), "start_date": t.get("startDate")}
        for t in (calendar or {}).get("terms") or []
    ]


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
    # Laid whole from ``plan_start``: an uploaded syllabus and an AI scope
    # number their terms from 1 within the document, not the calendar's
    # terms, so no earlier-term skip applies (IX03; the refresh's
    # deterministic scopes are filed under calendar terms and do skip).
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


def _break_kind_on(eff: dict | None, on_date: str) -> str | None:
    """Kind of the break covering ``on_date`` across the learner's UNION of
    governing calendars ('summer' wins when several overlap) — the same rule
    as the resolver (calendar_resolution.break_kind_on_date), so a family
    learning period's break days count here too. None when no break."""
    return break_kind_on_date(eff, on_date)


@router.get("/{learner_id}/pacing/current")
async def get_current_pacing_week(
    learner_id: str,
    subject: str,
    on: str | None = None,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
):
    verify_learner_access(db, auth, learner_id)
    eff = resolve_effective_calendar(db, learner_id)
    # The learner's "today" is the governing term calendar's date, never UTC.
    on_date = _require_iso_date(on, "on") if on else _today_in_timezone((eff or {}).get("timezone"))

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
    if current and current["kind"] in BREAK_WEEK_KINDS:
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

        learner_row = (
            db.execute(
                text(
                    """SELECT zip_code, grade_level, curriculum_alignment, country, region,
                              (SELECT lp.preferred_instruction_language
                               FROM language_profiles lp WHERE lp.learner_id = learners.id
                               ORDER BY lp.created_at DESC, lp.id DESC LIMIT 1) AS instruction_language
                       FROM learners WHERE id = :lid"""
                ),
                {"lid": learner_id},
            )
            .mappings()
            .first()
        )
        alignment = safe_json_parse(
            learner_row.get("curriculum_alignment") if learner_row else None
        )
        # One opt-in rule with the resolver: the plan's flag OR the
        # learner-level default (learners.summer_bridge_preference stays unused).
        bridge_opted_in = bool(plan.get("opt_in_summer_bridge")) or (
            alignment.get("summer_bridge_opt_in") is True
        )
        if bridge_opted_in and _break_kind_on(eff, on_date) == "summer":
            # BX08 item 2: the preview is one step ahead of the CHILD's own
            # delivery level for this subject (capped at enrolled grade + 1),
            # against the learner row's enrolled grade — never the plan's
            # stored grade label.
            band = next_delivery_band(
                alignment.get("delivery_levels"),
                subject,
                (learner_row.get("grade_level") if learner_row else None)
                or alignment.get("grade_band"),
            )
            target_band = band.get("previewBand")
            if target_band:
                units = await fetch_next_grade_units(
                    subject,
                    target_band,
                    zip_code=learner_row.get("zip_code") if learner_row else None,
                    **learner_catalogue_location(learner_row or {}),
                )
                summer_bridge = build_summer_bridge(ordered, current["week_index"], units)
                if summer_bridge is not None:
                    summer_bridge["preview_band"] = band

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
    # Validated up front (a bad override is a 400 before any read); the
    # default boundary is resolved below from the governing calendar's
    # timezone — the learner's date, never the server's UTC date.
    explicit_on = _require_iso_date(request.on, "on") if request.on else None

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
    on_date = explicit_on or _today_in_timezone(
        stored_calendar.get("timezone") if stored_calendar else None
    )

    # BX08: the preserved-history re-lay is ONE shared function
    # (pacing_refresh.relay_pacing_plan) — this explicit rebase and the
    # automatic refresh (calendar/curriculum/classroom triggers + nightly
    # repair) can never diverge.
    tenant_id = plan.get("tenant_id") or learner.get("tenant_id")
    try:
        relaid = relay_pacing_plan(
            db,
            plan=dict(plan),
            learner={**dict(learner), "tenant_id": tenant_id},
            learner_id=learner_id,
            subject=request.subject,
            on_date=on_date,
            calendar_id=calendar_id,
            breaks=breaks,
            terms=_walk_terms(stored_calendar),
        )
    except EmptyStoredScope as exc:
        # A corrupt/NULL stored scope must never turn a rebase into a
        # deletion of the remaining week map — refuse and point at
        # regeneration, which rebuilds the scope itself. (Raised before
        # any write.)
        db.rollback()
        raise HTTPException(status_code=422, detail=str(exc)) from exc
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
    governing = relaid["governing"]
    new_weeks = relaid["weeks"]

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
            "preservedWeeks": relaid["preservedWeeks"],
            "relaidWeeks": len(new_weeks),
            "consumedInstructionWeeks": relaid["consumedInstructionWeeks"],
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
        "preservedWeeks": relaid["preservedWeeks"],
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
    if auth.role not in ("admin", "service", "PLATFORM_ADMIN"):
        if auth.role != "PARENT":
            raise HTTPException(
                status_code=403,
                detail="Only a parent/guardian owner or authorized service can change summer-bridge preferences",
            )
        _verify_same_tenant(db, auth, learner_id)
        owner_row = db.execute(
            text("SELECT parent_id FROM learners WHERE id = :lid"), {"lid": learner_id}
        ).first()
        if not owner_row or str(owner_row[0]) != str(auth.sub):
            raise HTTPException(status_code=403, detail="Not authorized for this learner")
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
    # BX08 item 5 (brain half): the family-svc proposer asks for the
    # resolver's break targets (next term at the child's level) to be planned
    # in. Deterministic either way — no model call anywhere on this route.
    include_break_targets: bool = False


def _holiday_break_row(db: Session, learner_id: str, req: HolidayPlanRecommendRequest):
    """Resolve the break the plan targets: an explicit break_id (guarded to
    calendars that actually govern this learner through the scope
    hierarchy), else the next break (end_date >= the learner's today) on the
    requested calendar, or — by default — across the UNION of governing
    calendars (BX08 item 6: a family learning period's break counts beside
    the district's). Dates and the plan timezone are the learner's: the
    governing term calendar's timezone, never UTC.

    Only the NEWEST calendar of each governing scope counts (the rows
    ``resolve_effective_calendar`` unions breaks over): a superseded row —
    an LMS classroom calendar a zero-term yield row replaced, last year's
    district calendar — governs no one, so its break_id or calendar_id is
    a 404, as family-svc refuses it on preview and create."""
    candidates = effective_calendar_candidates(db, learner_id)
    current = newest_per_scope(candidates)
    candidate_ids = {str(c["id"]) for c in current}
    eff = resolve_effective_calendar(db, learner_id) if candidates else None
    learner_tz = (eff or {}).get("timezone")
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
        return {**dict(row), "timezone": learner_tz or row.get("timezone")}
    if req.calendar_id:
        if str(req.calendar_id) not in candidate_ids:
            raise HTTPException(status_code=404, detail="No school calendar for this learner")
        cal: dict | None = next(c for c in current if str(c["id"]) == str(req.calendar_id))
    else:
        cal = select_effective_calendar(candidates)
    if not cal:
        raise HTTPException(status_code=404, detail="No school calendar for this learner")
    tz = learner_tz or cal["timezone"]
    today = _today_in_timezone(tz)
    if not req.calendar_id and eff:
        upcoming = sorted(
            (b for b in eff.get("breaks") or [] if str(_iso(b.get("end_date")) or "") >= today),
            key=lambda b: (str(_iso(b.get("start_date")) or ""), str(b.get("id") or "")),
        )
        if not upcoming:
            raise HTTPException(
                status_code=404, detail="No upcoming break on the learner's calendar"
            )
        b = upcoming[0]
        return {
            "id": b.get("id"),
            "calendar_id": b.get("calendar_id"),
            "kind": b.get("kind"),
            "name": b.get("name"),
            "start_date": _iso(b.get("start_date")),
            "end_date": _iso(b.get("end_date")),
            "timezone": tz,
        }
    row = (
        db.execute(
            text(
                """SELECT id, calendar_id, kind, name, start_date, end_date
               FROM school_calendar_breaks
               WHERE calendar_id = :cid AND end_date >= :today
               ORDER BY start_date ASC LIMIT 1"""
            ),
            {"cid": cal["id"], "today": today},
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="No upcoming break on the learner's calendar")
    return {**dict(row), "timezone": tz}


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
                        "source": "teacher_syllabus",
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


#: Subjects whose break targets are resolved when the learner has neither an
#: active pacing plan nor an eligible published assignment.
_BREAK_TARGET_DEFAULT_SUBJECTS = ("math", "reading")


def _break_target_subjects(db: Session, learner_id: str, learner, notes: list[str]) -> list[str]:
    """Active pacing-plan subjects plus eligible published-assignment subjects
    (canonical, sorted); empty → math + reading."""
    subjects: set[str] = set()
    try:
        rows = (
            db.execute(
                text(
                    """SELECT DISTINCT subject FROM learner_pacing_plans
                       WHERE learner_id = :lid AND status = 'active'"""
                ),
                {"lid": learner_id},
            )
            .mappings()
            .all()
        )
        subjects |= {canonical_subject(r.get("subject")) for r in rows if r.get("subject")}
    except Exception:
        db.rollback()
        notes.append("pacing_plans_unavailable")
    try:
        classroom_ids = _learner_classroom_ids(db, learner_id)
        candidate_rows = _assignment_rows(db, learner_id, dict(learner), classroom_ids)
        eligible, _rejections = filter_eligible_assignment_rows(
            candidate_rows,
            learner_id=learner_id,
            tenant_id=str(learner["tenant_id"]) if learner.get("tenant_id") else None,
            classroom_ids=classroom_ids,
            school_id=str(learner["school_id"]) if learner.get("school_id") else None,
            district_id=str(learner["district_id"]) if learner.get("district_id") else None,
            affiliation_confirmed=str(learner.get("affiliation_status") or "") == "confirmed",
            learner_grade=learner.get("grade_level"),
        )
        subjects |= {canonical_subject(r.get("subject")) for r in eligible if r.get("subject")}
    except ResolverStoreError:
        notes.append("curriculum_assignments_unavailable")
    subjects.discard("")
    return sorted(subjects) or list(_BREAK_TARGET_DEFAULT_SUBJECTS)


async def _holiday_break_targets(
    db: Session,
    learner_id: str,
    learner,
    break_start: str,
    prereqs: list[dict],
    notes: list[str],
    *,
    include_holiday_prep: bool,
) -> tuple[list[dict], list[dict], list[dict], list[dict], bool]:
    """Per subject, the resolver's ``breakTarget`` on the break's first day.

    Returns ``(next_grade_previews, extra_prereqs, break_targets,
    used_break_targets, summer_bridge)``: summer_bridge targets become
    next-grade previews (the resolver emits summer_bridge only for an
    opted-in summer); holiday_prep targets (proposer path only) fill the
    next-unit prerequisites of subjects the published path left empty.
    Resolver trouble degrades to a provenance note, never a guessed target."""
    previews: list[dict] = []
    extra: list[dict] = []
    targets: list[dict] = []
    used: list[dict] = []
    bridge = False
    prereq_subjects = {canonical_subject(p.get("subject")) for p in prereqs}
    for subject in _break_target_subjects(db, learner_id, learner, notes):
        try:
            ctx = await resolve_curriculum_context(db, learner_id, subject, on_date=break_start)
        except Exception as exc:
            logger.warning("break target resolution failed: %s", type(exc).__name__)
            notes.append("break_target_unavailable")
            continue
        bt = ctx.get("breakTarget") if isinstance(ctx, dict) else None
        if not isinstance(bt, dict):
            continue
        mode = bt.get("mode")
        summary = {
            "subject": subject,
            "mode": mode,
            "previewBand": bt.get("previewBand"),
            "deliveryLevel": bt.get("deliveryLevel"),
            "enrolledGrade": bt.get("enrolledGrade"),
            "capped": bool(bt.get("capped")),
            "basis": bt.get("basis"),
            "nextTermSource": bt.get("nextTermSource"),
        }
        targets.append(summary)
        objectives = [
            o
            for o in bt.get("objectives") or []
            if isinstance(o, dict) and str(o.get("text") or "").strip()
        ]
        if mode == "summer_bridge" and objectives:
            bridge = True
            used.append(summary)
            for o in objectives:
                previews.append(
                    {
                        "subject": subject,
                        "text": str(o["text"]).strip(),
                        "objectiveId": o.get("id"),
                        "unitId": bt.get("unitId"),
                        "versionId": bt.get("curriculumVersionId"),
                        "standardCodes": [str(c) for c in o.get("standardCodes") or []],
                        "previewBand": bt.get("previewBand"),
                        "deliveryLevel": bt.get("deliveryLevel"),
                        "source": bt.get("nextTermSource"),
                    }
                )
        elif (
            mode == "holiday_prep"
            and include_holiday_prep
            and objectives
            and subject not in prereq_subjects
        ):
            used.append(summary)
            for o in objectives:
                extra.append(
                    {
                        "objectiveId": o.get("id"),
                        "text": str(o["text"]).strip(),
                        "subject": subject,
                        "unitId": bt.get("unitId"),
                        "versionId": bt.get("curriculumVersionId"),
                        "standardCodes": [str(c) for c in o.get("standardCodes") or []],
                        "source": bt.get("nextTermSource"),
                    }
                )
    return previews, extra, targets, used, bridge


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

    # BX08 items 2-3: next term at the CHILD's level. When the proposer asks
    # (include_break_targets), or for an opted-in summer break, the
    # resolver's break target per subject feeds the planner: summer_bridge
    # objectives become next_grade_previews (one step ahead of the child's
    # delivery level, teacher syllabus first, else the skill graph at the
    # preview band); holiday_prep objectives fill a subject's next-unit
    # prerequisites when the published path found none.
    is_summer = str(break_row.get("kind")) == "summer"
    next_grade_previews: list[dict] = []
    break_targets: list[dict] = []
    used_break_targets: list[dict] = []
    resolver_bridge = False
    if request.include_break_targets or (bridge_opt_in and is_summer):
        (
            next_grade_previews,
            extra_prereqs,
            break_targets,
            used_break_targets,
            resolver_bridge,
        ) = await _holiday_break_targets(
            db,
            learner_id,
            learner,
            break_start,
            prereqs,
            notes,
            include_holiday_prep=request.include_break_targets,
        )
        prereqs = prereqs + extra_prereqs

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
            # The resolver returns summer_bridge only when summer + opted in
            # (one opt-in rule), so a summer_bridge break target IS the opt-in.
            "summer_bridge_opt_in": (bridge_opt_in and is_summer) or resolver_bridge,
            "next_grade_previews": next_grade_previews,
            "break_targets": used_break_targets,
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
        "breakTargets": break_targets,
        "provenance": {
            "recommendationInputs": result["provenance_inputs"],
            "generatedAt": datetime.now(UTC).isoformat(),
        },
        "generationPolicyVersion": HOLIDAY_PLANNER_POLICY_VERSION,
    }
