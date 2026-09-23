"""Operator status routes (C13) — versioned, read-only, least privilege.

    GET /model-program/status/campaigns          campaign-summary/1 pages
    GET /model-program/status/campaigns/{id}     campaign-detail/1 (heavy evidence)
    GET /model-program/status/candidates         candidate/1 pages (completed runs)
    GET /model-program/status/base-models        base-model/1 (registry evaluation)
    GET /model-program/status/deployments        deployment/1 pages (+ rollback target)
    GET /model-program/status/readiness          readiness/1 — FOUR separate results

Every route is ``require_read`` (open in static/dual mode, the
``model-serving:read`` workload assertion in identity mode). The documents
are built by ``model_serving_svc.operator_status`` from registry rows; this
module only fetches rows, tolerates the pre-C07 schema (``job_kind`` /
``progress`` / ``candidate`` absent → ``schema: "pre-progress-columns"``)
and answers the existing 503 unavailable envelope when no registry is
configured. Lists paginate by keyset cursor (``?limit=&cursor=``); heavy
evidence (config pins, manifests, events, scorecard summary, the scrubbed
candidate record) is served by the detail route only.
"""

from __future__ import annotations

import os
from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import bindparam, text
from sqlalchemy.exc import ProgrammingError, SQLAlchemyError

from model_serving_svc import operator_status as dto
from model_serving_svc.contracts import AIVO_MODEL_FAMILY, DEPLOYMENT_STAGES
from model_serving_svc.db import get_session, report_registry_failure, schema_absent
from model_serving_svc.model_program import TRAINING_CAMPAIGN_STATES
from model_serving_svc.scorecard_authority import (
    TRAFFIC_BINDING_ORDER_SQL,
    TRAFFIC_BINDING_SQL,
    traffic_binding_issues,
)
from model_serving_svc.workload_identity import WorkloadPrincipal, require_read

router = APIRouter(prefix="/model-program/status")

CAPABILITY_ID = "model-serving.operator-status"
LEASE_SECONDS_ENV = "AIVO_TRAINING_LEASE_SECONDS"
STALE_HEARTBEAT_ENV = "AIVO_OPERATOR_STATUS_STALE_HEARTBEAT_SECONDS"

#: Columns every schema has (migration 0214 + 0250).
CAMPAIGN_BASE_COLUMNS = (
    "id, campaign_name, family_member, model_version, track, base_model_id, config, "
    "config_digest, eval_suite_version, code_sha, priority, attempt, max_attempts, status, "
    "claimed_by, lease_expires_at, checkpoint, artifact_digest, receipt, receipt_digest, "
    "scorecard, failure_reason, created_by, approved_by, approved_at, cancelled_by, "
    "cancelled_at, created_at, updated_at"
)
#: C07 columns — tolerated when absent.
CAMPAIGN_PROGRESS_COLUMNS = ", job_kind, progress, candidate"

BINDING_COLUMNS = (
    "deployment_id, model_id, model_version, artifact_digest, stage, scorecard, gateway_route, "
    "activated_at, rollback_deployment_id, active, receipt, receipt_status, receipt_digest"
)

ACTIVE_TRAFFIC_SQL = (
    TRAFFIC_BINDING_SQL
    + " WHERE b.active = true AND b.stage IN ('canary', 'production')"
    + TRAFFIC_BINDING_ORDER_SQL
)
LEDGER_UNAVAILABLE = "scorecard-ledger-unavailable"


def _unavailable() -> HTTPException:
    return HTTPException(
        status_code=503,
        detail={
            "unavailable": {
                "state": "unavailable",
                "capabilityId": CAPABILITY_ID,
                "reasonCodes": ["registry-database-unconfigured"],
                "fallback": "none",
            }
        },
    )


def _session() -> Any:
    session = get_session()
    if session is None:
        raise _unavailable()
    return session


def _int_env(name: str, default: int, minimum: int) -> int:
    try:
        return max(minimum, int(os.environ.get(name, str(default))))
    except ValueError:
        return default


def _lease_seconds() -> int:
    # Twin of routes/model_program._lease_seconds (kept local: that module is
    # the runner protocol's and changes independently).
    return _int_env(LEASE_SECONDS_ENV, 900, 60)


def _stale_after_seconds() -> int:
    return _int_env(STALE_HEARTBEAT_ENV, _lease_seconds(), 30)


def _now() -> datetime:
    return datetime.now(UTC)


def _rows(result: Any) -> list[dict[str, Any]]:
    return [dict(r) for r in result.mappings().all()]


def _reject(issues: list[str]) -> HTTPException:
    return HTTPException(
        status_code=422, detail={"error": "status_query_rejected", "issues": issues}
    )


# ── Fetch helpers (schema tolerant) ───────────────────────────────────────


def _fetch_campaigns(
    session: Any, where: str, params: dict[str, Any], *, order: str
) -> tuple[list[dict[str, Any]], str]:
    """``(rows, schema)`` — the C07 columns first; the base columns ONLY when
    the registry predates them (undefined_column 42703 → rollback → retry).

    Everything else propagates to the caller's typed handling:
    ``training_campaigns`` absent (42P01), a role without SELECT on it
    (42501), a timeout, a lost connection — and a failure of the base
    columns themselves. None of those is "zero campaigns": answering an
    empty list here made operator readiness report a healthy registry with
    invented zero counts and no correlation id."""
    progress_sql = f"SELECT {CAMPAIGN_BASE_COLUMNS}{CAMPAIGN_PROGRESS_COLUMNS} FROM training_campaigns {where} {order}"  # noqa: S608 — clauses are literals; values bound
    try:
        return _rows(session.execute(text(progress_sql), params)), "progress-columns"
    except ProgrammingError as exc:
        if not schema_absent(exc, columns_only=True):
            raise
        session.rollback()
    base_sql = f"SELECT {CAMPAIGN_BASE_COLUMNS} FROM training_campaigns {where} {order}"  # noqa: S608 — clauses are literals; values bound
    return _rows(session.execute(text(base_sql), params)), "pre-progress-columns"


def _fetch_manifests(session: Any, campaign_ids: list[str]) -> dict[str, list[dict[str, Any]]]:
    out: dict[str, list[dict[str, Any]]] = {cid: [] for cid in campaign_ids}
    if not campaign_ids:
        return out
    stmt = text(
        """SELECT cm.campaign_id, cm.role, cm.manifest_id, m.dataset_name, m.version,
                  m.manifest_digest, m.data_origin
           FROM training_campaign_manifests cm
           JOIN training_dataset_manifests m ON m.id = cm.manifest_id
           WHERE cm.campaign_id IN :ids"""
    ).bindparams(bindparam("ids", expanding=True))
    for row in _rows(session.execute(stmt, {"ids": campaign_ids})):
        out.setdefault(str(row.get("campaign_id")), []).append(row)
    return out


def _fetch_base_models(session: Any, base_ids: list[str]) -> dict[str, dict[str, Any]]:
    if not base_ids:
        return {}
    stmt = text(
        "SELECT id, model_ref, status, display_name FROM base_model_registry WHERE id IN :ids"
    ).bindparams(bindparam("ids", expanding=True))
    return {str(r.get("id")): r for r in _rows(session.execute(stmt, {"ids": base_ids}))}


def _fetch_bindings_for_models(session: Any, model_ids: list[str]) -> list[dict[str, Any]]:
    if not model_ids:
        return []
    stmt = text(
        f"SELECT {BINDING_COLUMNS} FROM model_deployment_bindings "  # noqa: S608 — column list is a literal
        "WHERE model_id IN :ids ORDER BY activated_at DESC"
    ).bindparams(bindparam("ids", expanding=True))
    return _rows(session.execute(stmt, {"ids": model_ids}))


def _fetch_bindings_by_id(session: Any, deployment_ids: list[str]) -> dict[str, dict[str, Any]]:
    if not deployment_ids:
        return {}
    stmt = text(
        f"SELECT {BINDING_COLUMNS} FROM model_deployment_bindings "  # noqa: S608 — column list is a literal
        "WHERE deployment_id IN :ids"
    ).bindparams(bindparam("ids", expanding=True))
    return {
        str(r.get("deployment_id")): r
        for r in _rows(session.execute(stmt, {"ids": deployment_ids}))
    }


def _fetch_ledger_rows(
    session: Any, deployment_ids: list[str]
) -> tuple[dict[str, dict[str, Any]], str]:
    """TRAFFIC_BINDING_SQL rows for the page's bindings; ``(rows, ledgerState)``.
    Only a ledger the schema does not have yet (42P01/42703) is the
    ``scorecard-ledger-unavailable`` state; a missing grant or any other
    failure propagates to the typed handling."""
    if not deployment_ids:
        return {}, "ok"
    stmt = text(TRAFFIC_BINDING_SQL + " WHERE b.deployment_id IN :ids").bindparams(
        bindparam("ids", expanding=True)
    )
    try:
        rows = _rows(session.execute(stmt, {"ids": deployment_ids}))
    except ProgrammingError as exc:
        if not schema_absent(exc):
            raise
        session.rollback()
        return {}, LEDGER_UNAVAILABLE
    return {str(r.get("deployment_id")): r for r in rows}, "ok"


def _cursor_clause(
    cursor: str | None, created_col: str, id_col: str, cast_uuid: bool
) -> tuple[str | None, dict[str, Any]]:
    if not cursor:
        return None, {}
    decoded = dto.decode_cursor(cursor)
    if decoded is None:
        raise _reject(["cursor:malformed"])
    created_at, row_id = decoded
    id_expr = "CAST(:c_id AS uuid)" if cast_uuid else ":c_id"
    clause = f"({created_col} < :c_at OR ({created_col} = :c_at AND {id_col} < {id_expr}))"
    return clause, {"c_at": created_at, "c_id": row_id}


def _campaign_page_inputs(session: Any, page: list[dict[str, Any]]) -> dict[str, Any]:
    ids = [str(r.get("id")) for r in page]
    base_ids = sorted({str(r.get("base_model_id")) for r in page if r.get("base_model_id")})
    model_ids = sorted({str(r.get("family_member")) for r in page if r.get("family_member")})
    bindings = _fetch_bindings_for_models(session, model_ids)
    return {
        "manifests": _fetch_manifests(session, ids),
        "bases": _fetch_base_models(session, base_ids),
        "bindings": bindings,
        "binding_index": {str(b.get("deployment_id")): b for b in bindings},
    }


def _build_summaries(
    page: list[dict[str, Any]], inputs: dict[str, Any], *, now: datetime, schema: str
) -> list[dict[str, Any]]:
    lease = _lease_seconds()
    stale = _stale_after_seconds()
    return [
        dto.build_campaign_summary(
            row,
            now=now,
            manifests=inputs["manifests"].get(str(row.get("id")), []),
            base=inputs["bases"].get(str(row.get("base_model_id")))
            if row.get("base_model_id")
            else None,
            bindings=inputs["bindings"],
            binding_index=inputs["binding_index"],
            lease_seconds=lease,
            stale_after_seconds=stale,
            schema=schema,
        )
        for row in page
    ]


# ── Campaigns ─────────────────────────────────────────────────────────────


@router.get("/campaigns")
def list_campaign_status(
    status: str | None = None,
    familyMember: str | None = None,
    limit: int | None = None,
    cursor: str | None = None,
    principal: WorkloadPrincipal = Depends(require_read),
) -> dict[str, Any]:
    issues: list[str] = []
    if status is not None and status not in TRAINING_CAMPAIGN_STATES:
        issues.append(f"status:unknown:{status}")
    if familyMember is not None and familyMember not in AIVO_MODEL_FAMILY:
        issues.append(f"familyMember:unknown:{familyMember}")
    if issues:
        raise _reject(issues)
    lim = dto.clamp_limit(limit)
    clause, params = _cursor_clause(cursor, "created_at", "id", cast_uuid=True)
    clauses = [c for c in (clause,) if c]
    if status:
        clauses.append("status = :status")
        params["status"] = status
    if familyMember:
        clauses.append("family_member = :member")
        params["member"] = familyMember
    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    params["limit"] = lim + 1
    now = _now()
    session = _session()
    try:
        rows, schema = _fetch_campaigns(
            session, where, params, order="ORDER BY created_at DESC, id DESC LIMIT :limit"
        )
        page = rows[:lim]
        inputs = _campaign_page_inputs(session, page)
    finally:
        session.close()
    items = _build_summaries(page, inputs, now=now, schema=schema)
    return dto.page_document(
        dto.CAMPAIGN_SUMMARY_KIND,
        items,
        limit=lim,
        next_cursor=dto.next_cursor_for(rows, lim, "created_at", "id"),
        now=now,
        schema=schema,
    )


@router.get("/campaigns/{campaign_id}")
def get_campaign_status(
    campaign_id: str,
    principal: WorkloadPrincipal = Depends(require_read),
) -> dict[str, Any]:
    now = _now()
    session = _session()
    try:
        rows, schema = _fetch_campaigns(
            session, "WHERE id = CAST(:cid AS uuid)", {"cid": campaign_id}, order="LIMIT 1"
        )
        if not rows:
            raise HTTPException(status_code=404, detail="unknown campaign")
        row = rows[0]
        inputs = _campaign_page_inputs(session, [row])
        events = _rows(
            session.execute(
                text(
                    """SELECT from_status, to_status, actor, reason, details, created_at
                       FROM training_campaign_events WHERE campaign_id = CAST(:cid AS uuid)
                       ORDER BY created_at"""
                ),
                {"cid": campaign_id},
            )
        )
    finally:
        session.close()
    doc = dto.build_campaign_detail(
        row,
        now=now,
        events=events,
        manifests=inputs["manifests"].get(str(row.get("id")), []),
        base=inputs["bases"].get(str(row.get("base_model_id")))
        if row.get("base_model_id")
        else None,
        bindings=inputs["bindings"],
        binding_index=inputs["binding_index"],
        lease_seconds=_lease_seconds(),
        stale_after_seconds=_stale_after_seconds(),
        schema=schema,
    )
    return {"campaign": doc}


# ── Candidates (completed runs, derivative qualification) ─────────────────

_CANDIDATE_STATUSES = (
    "completed",
    "evaluating",
    "qualified",
    "rejected",
    "registered",
    "shadow",
    "staging",
    "canary",
    "production",
)


@router.get("/candidates")
def list_candidate_status(
    familyMember: str | None = None,
    limit: int | None = None,
    cursor: str | None = None,
    principal: WorkloadPrincipal = Depends(require_read),
) -> dict[str, Any]:
    if familyMember is not None and familyMember not in AIVO_MODEL_FAMILY:
        raise _reject([f"familyMember:unknown:{familyMember}"])
    lim = dto.clamp_limit(limit)
    clause, params = _cursor_clause(cursor, "created_at", "id", cast_uuid=True)
    clauses = [c for c in (clause,) if c]
    # The status predicate is the widest row set; the DTO filter (which also
    # sees progress/candidate on the C07 schema) decides membership.
    statuses = ", ".join(f"'{s}'" for s in _CANDIDATE_STATUSES)
    clauses.append(f"(status IN ({statuses}) OR status = 'running' OR status = 'checkpointed')")
    if familyMember:
        clauses.append("family_member = :member")
        params["member"] = familyMember
    where = f"WHERE {' AND '.join(clauses)}"
    params["limit"] = lim + 1
    now = _now()
    session = _session()
    try:
        rows, schema = _fetch_campaigns(
            session, where, params, order="ORDER BY created_at DESC, id DESC LIMIT :limit"
        )
        page = [r for r in rows[:lim] if dto.candidate_row_filter(r)]
        inputs = _campaign_page_inputs(session, page)
    finally:
        session.close()
    items = []
    for row in page:
        doc = dto.build_candidate(
            row,
            now=now,
            manifests=inputs["manifests"].get(str(row.get("id")), []),
            base=inputs["bases"].get(str(row.get("base_model_id")))
            if row.get("base_model_id")
            else None,
            bindings=inputs["bindings"],
            binding_index=inputs["binding_index"],
            lease_seconds=_lease_seconds(),
            stale_after_seconds=_stale_after_seconds(),
            schema=schema,
        )
        if doc is not None:
            items.append(doc)
    return dto.page_document(
        dto.CANDIDATE_KIND,
        items,
        limit=lim,
        next_cursor=dto.next_cursor_for(rows, lim, "created_at", "id"),
        now=now,
        schema=schema,
    )


# ── Base models (registry evaluation — a separate kind) ───────────────────


@router.get("/base-models")
def list_base_model_status(
    principal: WorkloadPrincipal = Depends(require_read),
) -> dict[str, Any]:
    now = _now()
    session = _session()
    try:
        rows = _rows(
            session.execute(
                text(
                    """SELECT id, model_ref, display_name, license_identifier, status,
                              weights_digest, evaluation_report_digest, approved_by, approved_at,
                              created_by, created_at, updated_at
                       FROM base_model_registry ORDER BY created_at DESC, id DESC"""
                )
            )
        )
    finally:
        session.close()
    items = [dto.build_base_model_status(r, now=now) for r in rows]
    return dto.page_document(
        dto.BASE_MODEL_KIND,
        items,
        limit=len(items) or 1,
        next_cursor=None,
        now=now,
        schema="registry",
    )


# ── Deployments ───────────────────────────────────────────────────────────


@router.get("/deployments")
def list_deployment_status(
    modelId: str | None = None,
    active: bool | None = None,
    stage: str | None = None,
    limit: int | None = None,
    cursor: str | None = None,
    principal: WorkloadPrincipal = Depends(require_read),
) -> dict[str, Any]:
    issues: list[str] = []
    if modelId is not None and modelId not in AIVO_MODEL_FAMILY:
        issues.append(f"modelId:unknown:{modelId}")
    if stage is not None and stage not in DEPLOYMENT_STAGES:
        issues.append(f"stage:unknown:{stage}")
    if issues:
        raise _reject(issues)
    lim = dto.clamp_limit(limit)
    clause, params = _cursor_clause(cursor, "activated_at", "deployment_id", cast_uuid=False)
    clauses = [c for c in (clause,) if c]
    if modelId:
        clauses.append("model_id = :mid")
        params["mid"] = modelId
    if active is not None:
        clauses.append("active = :active")
        params["active"] = active
    if stage:
        clauses.append("stage = :stage")
        params["stage"] = stage
    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    params["limit"] = lim + 1
    now = _now()
    session = _session()
    try:
        rows = _rows(
            session.execute(
                text(
                    f"SELECT {BINDING_COLUMNS} FROM model_deployment_bindings {where} "  # noqa: S608 — clauses are literals; values bound
                    "ORDER BY activated_at DESC, deployment_id DESC LIMIT :limit"
                ),
                params,
            )
        )
        page = rows[:lim]
        by_id = {str(r.get("deployment_id")): r for r in page}
        missing = sorted(
            {
                str(r.get("rollback_deployment_id"))
                for r in page
                if r.get("rollback_deployment_id")
                and str(r.get("rollback_deployment_id")) not in by_id
            }
        )
        by_id.update(_fetch_bindings_by_id(session, missing))
        traffic_ids = [
            str(r.get("deployment_id"))
            for r in page
            if r.get("active") and r.get("stage") in ("canary", "production")
        ]
        ledger, ledger_state = _fetch_ledger_rows(session, traffic_ids)
    finally:
        session.close()
    items = [
        dto.build_deployment_status(
            row,
            now=now,
            by_id=by_id,
            ledger_row=ledger.get(str(row.get("deployment_id"))),
            ledger_state=ledger_state,
            issues_fn=traffic_binding_issues,
        )
        for row in page
    ]
    return dto.page_document(
        dto.DEPLOYMENT_KIND,
        items,
        limit=lim,
        next_cursor=dto.next_cursor_for(rows, lim, "activated_at", "deployment_id"),
        now=now,
        schema="registry",
        extra={"ledgerState": ledger_state},
    )


# ── Readiness (four separate results) ─────────────────────────────────────


@router.get("/readiness")
def readiness_status(
    request: Request,
    principal: WorkloadPrincipal = Depends(require_read),
) -> dict[str, Any]:
    """Source-complete / real-training-proven / serving-qualified /
    production-authorized as FOUR results with their own evidence refs. The
    registry is read when configured (the invoke route's own verdict), the
    committed evidence otherwise; they are never merged into one badge.

    A configured registry that cannot be read (unreachable, schema missing,
    permission denied, timed out) answers the same truthful document with the
    registry-derived parts BLOCKED_REAL_ENV under the typed reason code and a
    correlation id (db.report_registry_failure) — never a 500, never an
    empty-but-healthy registry."""
    now = _now()
    evidence = dto.load_committed_evidence(dto.evidence_root())
    session = get_session()
    if session is None:
        return dto.build_readiness(
            now=now,
            registry_configured=False,
            bindings=None,
            traffic_rows=None,
            ledger_state="unconfigured",
            campaigns=None,
            evidence=evidence,
            schema="unknown",
        )
    ledger_state = "ok"
    try:
        bindings = _rows(
            session.execute(
                text(
                    f"SELECT {BINDING_COLUMNS} FROM model_deployment_bindings "  # noqa: S608 — column list is a literal
                    "ORDER BY activated_at DESC"
                )
            )
        )
        try:
            traffic_rows = _rows(session.execute(text(ACTIVE_TRAFFIC_SQL)))
        except ProgrammingError as exc:
            if not schema_absent(exc):
                raise
            session.rollback()
            traffic_rows = []
            ledger_state = LEDGER_UNAVAILABLE
        campaigns, schema = _fetch_campaigns(session, "", {}, order="ORDER BY created_at DESC")
    except SQLAlchemyError as exc:
        return dto.build_readiness(
            now=now,
            registry_configured=True,
            bindings=None,
            traffic_rows=None,
            ledger_state="unavailable",
            campaigns=None,
            evidence=evidence,
            schema="unknown",
            registry_error=report_registry_failure(
                exc, route=f"{request.method} {request.url.path}"
            ),
        )
    finally:
        session.close()
    return dto.build_readiness(
        now=now,
        registry_configured=True,
        bindings=bindings,
        traffic_rows=traffic_rows,
        ledger_state=ledger_state,
        campaigns=campaigns,
        evidence=evidence,
        schema=schema,
        issues_fn=traffic_binding_issues,
    )
