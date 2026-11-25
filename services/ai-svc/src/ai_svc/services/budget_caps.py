"""Per-tenant LLM budget caps (§5 ai-svc cost/reliability — v2.1).

In-process daily-spend ledger for ai-svc. Tracks cost per tenant per UTC day
and enforces a configurable hard cap. Once a tenant crosses the cap, further
completions raise `BudgetExceeded` until the next UTC day or until an admin
explicitly resets the spend.

Configuration (env):
    AI_SVC_TENANT_DAILY_CAP_USD   default daily hard cap, USD (default 80.00)
    AI_SVC_TENANT_DAILY_WARN_USD  default daily warn threshold, USD (default 40.00)
    AI_SVC_TENANT_CAP_OVERRIDES   JSON map of tenant_id -> {"warn_usd","cap_usd"}
                                  e.g. '{"acme":{"cap_usd":200},"trial":{"cap_usd":5}}'

Fleet-wide enforcement (GL-A9-2): when ``DATABASE_URL`` is configured,
`get_ledger()` returns a `FleetBudgetLedger` backed by the shared
``ai_tenant_budget_ledger`` table (migration 0203) — spend is recorded by
atomic upsert-increment whose RETURNING value decides warn/cap crossings,
so N replicas share ONE cap instead of quietly multiplying it by N. The
in-process counter stays underneath as the local fast-fail floor: if the
database is unreachable, enforcement degrades LOUDLY to per-replica (an
error log per degraded call), never silently widens, and never takes
tutoring down on a database blip. The watchdog in
admin-svc/`watchdog.ts::checkLlmCostAlerts` remains the independent
log-aggregation alert layer.

Thread-safety: a single `asyncio.Lock` guards the in-process ledger; the
fleet ledger's writes are atomic at the database row.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import time
from dataclasses import dataclass, field
from datetime import UTC, datetime

logger = logging.getLogger("ai-svc.budget_caps")

DEFAULT_DAILY_CAP_USD = 80.0
DEFAULT_DAILY_WARN_USD = 40.0


def _today_utc() -> str:
    """ISO date string in UTC (YYYY-MM-DD). Used as the bucket key for the
    rolling daily ledger.
    """
    return datetime.now(UTC).strftime("%Y-%m-%d")


@dataclass
class TenantBudget:
    """Per-tenant spend record for a single UTC day."""

    tenant_id: str
    day: str  # YYYY-MM-DD UTC
    cents: int = 0
    completion_count: int = 0
    blocked_count: int = 0
    warned: bool = False
    last_updated: float = field(default_factory=time.time)


class FleetBudgetUnavailable(Exception):
    """The budget administration operation needs an authoritative shared ledger."""


class BudgetExceeded(Exception):
    """Raised when a tenant's daily LLM spend has crossed the hard cap."""

    def __init__(self, tenant_id: str, spend_cents: int, cap_cents: int) -> None:
        self.tenant_id = tenant_id
        self.spend_cents = spend_cents
        self.cap_cents = cap_cents
        super().__init__(
            f"Tenant {tenant_id} has exceeded its daily LLM budget "
            f"(spent ${spend_cents / 100:.2f} of ${cap_cents / 100:.2f} cap)."
        )


class TenantBudgetRequired(Exception):
    """A hosted call was requested with NO tenant to attribute it to.

    CC-07 follow-up (NEW-AI-SVC-CALLS-WITHOUT-TENANT-BUDGET): the ledger's
    ``check``/``record`` are no-ops without a tenant, so a call that reaches
    the gateway with an empty ``tenant_id`` is neither pre-flight checked nor
    charged. There is no system/service budget concept in this ledger
    (spend is only ever attributed to a tenant), so the honest answer to "no
    tenant" is a typed refusal — never an invented tenant, never a silent
    unbudgeted call. ``purpose`` names the calling surface for the envelope.
    """

    def __init__(self, purpose: str) -> None:
        self.purpose = purpose
        super().__init__(
            f"{purpose}: a verified tenant_id is required to attribute hosted spend; "
            "refusing an unbudgeted call"
        )


def require_tenant_budget(tenant_id: str | None, *, purpose: str) -> str:
    """Return the non-empty tenant id or raise :class:`TenantBudgetRequired`.

    Call at the boundary that owns the verified tenant (a route's auth
    context, or the tenant a calling service asserted under the shared
    internal credential) BEFORE any hosted-provider call is issued.
    """
    tenant = (tenant_id or "").strip() if isinstance(tenant_id, str) else ""
    if not tenant:
        raise TenantBudgetRequired(purpose)
    return tenant


class BudgetLedger:
    """In-memory spend ledger. One instance is created per process via the
    `get_ledger()` accessor below.
    """

    def __init__(
        self,
        default_cap_usd: float = DEFAULT_DAILY_CAP_USD,
        default_warn_usd: float = DEFAULT_DAILY_WARN_USD,
        overrides: dict[str, dict[str, float]] | None = None,
    ) -> None:
        self._lock = asyncio.Lock()
        self._records: dict[str, TenantBudget] = {}
        self._default_cap_cents = round(default_cap_usd * 100)
        self._default_warn_cents = round(default_warn_usd * 100)
        self._overrides_cents: dict[str, dict[str, int]] = {}
        for tenant_id, cfg in (overrides or {}).items():
            entry: dict[str, int] = {}
            if "cap_usd" in cfg:
                entry["cap_cents"] = round(float(cfg["cap_usd"]) * 100)
            if "warn_usd" in cfg:
                entry["warn_cents"] = round(float(cfg["warn_usd"]) * 100)
            if entry:
                self._overrides_cents[tenant_id] = entry

    def _limits_for(self, tenant_id: str) -> tuple[int, int]:
        """Return `(warn_cents, cap_cents)` for the tenant, applying overrides."""
        ov = self._overrides_cents.get(tenant_id, {})
        cap = ov.get("cap_cents", self._default_cap_cents)
        warn = ov.get("warn_cents", self._default_warn_cents)
        # If the override only set the cap (not warn) and the default warn is
        # higher than the override cap, clamp warn so it stays meaningful.
        warn = min(warn, cap)
        return warn, cap

    def _record(self, tenant_id: str) -> TenantBudget:
        """Get-or-create today's record. If the existing record is from a
        previous UTC day, reset it.
        """
        today = _today_utc()
        rec = self._records.get(tenant_id)
        if rec is None or rec.day != today:
            rec = TenantBudget(tenant_id=tenant_id, day=today)
            self._records[tenant_id] = rec
        return rec

    async def check(self, tenant_id: str) -> None:
        """Raise `BudgetExceeded` if the tenant has already crossed their cap.
        Called BEFORE issuing an LLM call to fail fast.
        """
        if not tenant_id:
            return  # No tenant context (e.g. internal jobs) — caller's risk.
        async with self._lock:
            rec = self._record(tenant_id)
            _, cap_cents = self._limits_for(tenant_id)
            if rec.cents >= cap_cents:
                rec.blocked_count += 1
                raise BudgetExceeded(tenant_id, rec.cents, cap_cents)

    async def record(self, tenant_id: str, cost_cents: int) -> dict:
        """Record an actual completion's cost. Returns a small dict with the
        post-record state, suitable for structured logging.
        """
        if not tenant_id or cost_cents < 0:
            return {"recorded": False}
        async with self._lock:
            rec = self._record(tenant_id)
            rec.cents += cost_cents
            rec.completion_count += 1
            rec.last_updated = time.time()
            warn_cents, cap_cents = self._limits_for(tenant_id)
            crossed_warn = (not rec.warned) and rec.cents >= warn_cents
            if crossed_warn:
                rec.warned = True
            crossed_cap = rec.cents >= cap_cents
            state = {
                "recorded": True,
                "tenant_id": tenant_id,
                "day": rec.day,
                "spend_cents": rec.cents,
                "cap_cents": cap_cents,
                "warn_cents": warn_cents,
                "completion_count": rec.completion_count,
                "crossed_warn": crossed_warn,
                "crossed_cap": crossed_cap,
            }
        if crossed_cap:
            logger.error(json.dumps({"event": "tenant_budget_cap_exceeded", **state}))
        elif crossed_warn:
            logger.warning(json.dumps({"event": "tenant_budget_warn", **state}))
        return state

    async def status(self, tenant_id: str) -> dict:
        """Return current spend snapshot for a tenant."""
        async with self._lock:
            rec = self._record(tenant_id)
            warn_cents, cap_cents = self._limits_for(tenant_id)
            return {
                "tenant_id": tenant_id,
                "day": rec.day,
                "spend_cents": rec.cents,
                "spend_usd": round(rec.cents / 100, 2),
                "warn_cents": warn_cents,
                "warn_usd": round(warn_cents / 100, 2),
                "cap_cents": cap_cents,
                "cap_usd": round(cap_cents / 100, 2),
                "completion_count": rec.completion_count,
                "blocked_count": rec.blocked_count,
                "warned": rec.warned,
                "exceeded": rec.cents >= cap_cents,
            }

    async def reset(self, tenant_id: str) -> dict:
        """Force-reset a tenant's daily spend to zero. Returns the snapshot
        prior to reset for audit logging.
        """
        async with self._lock:
            rec = self._records.get(tenant_id)
            if rec is None:
                return {"reset": False, "reason": "no_record"}
            previous = {
                "tenant_id": tenant_id,
                "day": rec.day,
                "spend_cents": rec.cents,
                "completion_count": rec.completion_count,
                "blocked_count": rec.blocked_count,
            }
            self._records.pop(tenant_id, None)
        logger.warning(json.dumps({"event": "tenant_budget_reset", **previous}))
        return {"reset": True, "previous": previous}


class FleetBudgetLedger(BudgetLedger):
    """DB-backed ledger sharing one cap across replicas (GL-A9-2).

    Every operation targets the ``ai_tenant_budget_ledger`` row for
    (UTC day, tenant); `record` is an atomic upsert-increment whose
    RETURNING value decides warn/cap crossings, so two replicas can never
    both believe they were under the cap. On ANY database failure the
    operation falls back to the in-process superclass — a per-call error
    log makes the degradation visible; enforcement never silently widens
    beyond "per replica", and completions keep flowing.
    """

    def __init__(self, database_url: str, **kwargs) -> None:
        super().__init__(**kwargs)
        from sqlalchemy import create_engine

        url = database_url
        if url.startswith("postgresql://"):
            url = url.replace("postgresql://", "postgresql+psycopg2://", 1)
        if url.startswith("postgres://"):
            url = url.replace("postgres://", "postgresql+psycopg2://", 1)
        self._engine = create_engine(url, pool_pre_ping=True)

    def _degraded(self, op: str, exc: Exception) -> None:
        logger.error(
            json.dumps(
                {
                    "event": "fleet_budget_ledger_degraded",
                    "op": op,
                    "error": str(exc),
                    "enforcement": "per-replica in-process fallback",
                }
            )
        )

    async def check(self, tenant_id: str) -> None:
        if not tenant_id:
            return
        from sqlalchemy import text as sql_text

        blocked: BudgetExceeded | None = None
        try:
            with self._engine.begin() as conn:
                row = conn.execute(
                    sql_text(
                        "SELECT spend_cents FROM ai_tenant_budget_ledger "
                        "WHERE day = :day AND tenant_id = :tenant"
                    ),
                    {"day": _today_utc(), "tenant": tenant_id},
                ).fetchone()
                spend = int(row[0]) if row else 0
                _, cap_cents = self._limits_for(tenant_id)
                if spend >= cap_cents:
                    conn.execute(
                        sql_text(
                            "UPDATE ai_tenant_budget_ledger "
                            "SET blocked_count = blocked_count + 1, updated_at = now() "
                            "WHERE day = :day AND tenant_id = :tenant"
                        ),
                        {"day": _today_utc(), "tenant": tenant_id},
                    )
                    # Raise AFTER the block commits — raising inside the
                    # transaction context would roll the tally back.
                    blocked = BudgetExceeded(tenant_id, spend, cap_cents)
        except Exception as exc:  # degrade loudly, never widen silently
            self._degraded("check", exc)
            await super().check(tenant_id)
            return
        if blocked is not None:
            raise blocked

    async def record(self, tenant_id: str, cost_cents: int) -> dict:
        if not tenant_id or cost_cents < 0:
            return {"recorded": False}
        from sqlalchemy import text as sql_text

        warn_cents, cap_cents = self._limits_for(tenant_id)
        try:
            with self._engine.begin() as conn:
                row = conn.execute(
                    sql_text(
                        "INSERT INTO ai_tenant_budget_ledger "
                        "  (day, tenant_id, spend_cents, completion_count) "
                        "VALUES (:day, :tenant, :cost, 1) "
                        "ON CONFLICT (day, tenant_id) DO UPDATE SET "
                        "  spend_cents = ai_tenant_budget_ledger.spend_cents + :cost, "
                        "  completion_count = ai_tenant_budget_ledger.completion_count + 1, "
                        "  updated_at = now() "
                        "RETURNING spend_cents, completion_count"
                    ),
                    {"day": _today_utc(), "tenant": tenant_id, "cost": cost_cents},
                ).fetchone()
                if row is None:  # upsert always returns a row
                    raise RuntimeError("budget upsert returned no row")
                spend = int(row[0])
                completions = int(row[1])
                crossed_warn = False
                if spend >= warn_cents:
                    # Row-atomic first-crossing claim: only ONE replica sees
                    # warned flip false -> true.
                    flipped = conn.execute(
                        sql_text(
                            "UPDATE ai_tenant_budget_ledger SET warned = true "
                            "WHERE day = :day AND tenant_id = :tenant AND warned = false "
                            "RETURNING 1"
                        ),
                        {"day": _today_utc(), "tenant": tenant_id},
                    ).fetchone()
                    crossed_warn = flipped is not None
        except Exception as exc:  # degrade loudly, never widen silently
            self._degraded("record", exc)
            return await super().record(tenant_id, cost_cents)

        crossed_cap = spend >= cap_cents
        state = {
            "recorded": True,
            "fleet": True,
            "tenant_id": tenant_id,
            "day": _today_utc(),
            "spend_cents": spend,
            "cap_cents": cap_cents,
            "warn_cents": warn_cents,
            "completion_count": completions,
            "crossed_warn": crossed_warn,
            "crossed_cap": crossed_cap,
        }
        if crossed_cap:
            logger.error(json.dumps({"event": "tenant_budget_cap_exceeded", **state}))
        elif crossed_warn:
            logger.warning(json.dumps({"event": "tenant_budget_warn", **state}))
        return state

    async def status(self, tenant_id: str) -> dict:
        warn_cents, cap_cents = self._limits_for(tenant_id)
        try:
            with self._engine.begin() as conn:
                from sqlalchemy import text as sql_text

                row = conn.execute(
                    sql_text(
                        "SELECT spend_cents, completion_count, blocked_count, warned "
                        "FROM ai_tenant_budget_ledger "
                        "WHERE day = :day AND tenant_id = :tenant"
                    ),
                    {"day": _today_utc(), "tenant": tenant_id},
                ).fetchone()
        except Exception as exc:
            # A replica-local zero cannot establish available spending headroom.
            logger.warning("Cannot read authoritative fleet budget")
            raise FleetBudgetUnavailable("Fleet budget unavailable") from exc
        spend = int(row[0]) if row else 0
        return {
            "tenant_id": tenant_id,
            "day": _today_utc(),
            "fleet": True,
            "spend_cents": spend,
            "spend_usd": round(spend / 100, 2),
            "warn_cents": warn_cents,
            "warn_usd": round(warn_cents / 100, 2),
            "cap_cents": cap_cents,
            "cap_usd": round(cap_cents / 100, 2),
            "completion_count": int(row[1]) if row else 0,
            "blocked_count": int(row[2]) if row else 0,
            "warned": bool(row[3]) if row else False,
            "exceeded": spend >= cap_cents,
        }

    async def reset(self, tenant_id: str) -> dict:
        if os.getenv("AI_SVC_HOSTED_RESERVATIONS") == "required":
            raise FleetBudgetUnavailable("A reserved ledger requires receipt-based reconciliation")
        try:
            with self._engine.begin() as conn:
                from sqlalchemy import text as sql_text

                row = conn.execute(
                    sql_text(
                        "DELETE FROM ai_tenant_budget_ledger "
                        "WHERE day = :day AND tenant_id = :tenant "
                        "RETURNING spend_cents, completion_count, blocked_count"
                    ),
                    {"day": _today_utc(), "tenant": tenant_id},
                ).fetchone()
        except Exception as exc:
            # Do not clear the local protective floor or acknowledge a fleet reset
            # when the database has not confirmed the shared transaction.
            logger.warning("Cannot confirm authoritative fleet budget reset")
            raise FleetBudgetUnavailable("Fleet budget reset unconfirmed") from exc
        # Also clear any in-process residue so the fallback floor agrees.
        await super().reset(tenant_id)
        if row is None:
            return {"reset": False, "reason": "no_record"}
        previous = {
            "tenant_id": tenant_id,
            "day": _today_utc(),
            "spend_cents": int(row[0]),
            "completion_count": int(row[1]),
            "blocked_count": int(row[2]),
        }
        logger.warning(json.dumps({"event": "tenant_budget_reset", "fleet": True, **previous}))
        return {"reset": True, "previous": previous}


_ledger_singleton: BudgetLedger | None = None


def _parse_overrides(raw: str) -> dict[str, dict[str, float]]:
    if not raw:
        return {}
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError as exc:
        logger.error("AI_SVC_TENANT_CAP_OVERRIDES is not valid JSON: %s", exc)
        return {}
    if not isinstance(parsed, dict):
        logger.error(
            "AI_SVC_TENANT_CAP_OVERRIDES must be a JSON object, got %s", type(parsed).__name__
        )
        return {}
    cleaned: dict[str, dict[str, float]] = {}
    for k, v in parsed.items():
        if not isinstance(k, str) or not isinstance(v, dict):
            continue
        entry: dict[str, float] = {}
        for field_name in ("cap_usd", "warn_usd"):
            if field_name in v:
                try:
                    entry[field_name] = float(v[field_name])
                except (TypeError, ValueError):
                    logger.warning("Ignoring non-numeric %s for tenant %s", field_name, k)
        if entry:
            cleaned[k] = entry
    return cleaned


def get_ledger() -> BudgetLedger:
    """Process-wide BudgetLedger accessor. DATABASE_URL configured ⇒ the
    fleet-wide DB-backed ledger (AI_SVC_FLEET_BUDGET=off opts out)."""
    global _ledger_singleton  # noqa: PLW0603 - deliberate process-wide singleton (module cache)
    if _ledger_singleton is None:
        cap_usd = float(os.environ.get("AI_SVC_TENANT_DAILY_CAP_USD", DEFAULT_DAILY_CAP_USD))
        warn_usd = float(os.environ.get("AI_SVC_TENANT_DAILY_WARN_USD", DEFAULT_DAILY_WARN_USD))
        overrides = _parse_overrides(os.environ.get("AI_SVC_TENANT_CAP_OVERRIDES", ""))
        database_url = os.environ.get("DATABASE_URL", "")
        fleet_enabled = os.environ.get("AI_SVC_FLEET_BUDGET", "on").lower() not in {
            "off",
            "false",
            "0",
        }
        if database_url and fleet_enabled:
            _ledger_singleton = FleetBudgetLedger(
                database_url,
                default_cap_usd=cap_usd,
                default_warn_usd=warn_usd,
                overrides=overrides,
            )
        else:
            if fleet_enabled:
                logger.warning(
                    json.dumps(
                        {
                            "event": "budget_ledger_per_replica_only",
                            "reason": "DATABASE_URL not configured",
                        }
                    )
                )
            _ledger_singleton = BudgetLedger(
                default_cap_usd=cap_usd,
                default_warn_usd=warn_usd,
                overrides=overrides,
            )
    return _ledger_singleton


def quota_exhausted_envelope(exc: BudgetExceeded) -> dict:
    """ApiErrorEnvelope body for a budget-cap 429 (GL-A9-2): the contract's
    `quota-exhausted` code instead of free text. Pass as HTTPException
    detail — structured dicts travel through the envelope handler as-is."""
    from ai_svc.error_envelopes import api_error

    return api_error(
        "quota-exhausted",
        str(exc),
        retryable=False,
        details={
            "tenantId": exc.tenant_id,
            "spendCents": exc.spend_cents,
            "capCents": exc.cap_cents,
        },
    )


def tenant_budget_required_envelope(
    exc: TenantBudgetRequired, *, code: str = "validation-failed"
) -> dict:
    """ApiErrorEnvelope body for a refused unbudgeted call (not retryable: the
    caller must supply the verified tenant — retrying unchanged cannot
    succeed). The contract vocabulary is closed, so the machine code is
    ``validation-failed`` (a service caller omitted the tenant, 400) or
    ``tenant-scope-violation`` (a verified principal carries no tenant scope,
    403); ``details.reason`` names the precise cause. Pass as HTTPException
    detail."""
    from ai_svc.error_envelopes import api_error

    return api_error(
        code,
        str(exc),
        retryable=False,
        details={"reason": "tenant-budget-required", "purpose": exc.purpose},
    )


def _reset_ledger_for_tests() -> None:
    """Test-only hook for clearing the singleton between cases."""
    global _ledger_singleton  # noqa: PLW0603 - deliberate process-wide singleton (module cache)
    _ledger_singleton = None
