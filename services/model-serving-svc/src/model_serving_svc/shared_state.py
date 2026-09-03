"""Registry-backed state shared by EVERY model-serving gateway replica (CC-05).

The production chart runs the gateway with ``replicaCount: 3`` and an HPA of
3..20 behind one Service. Two safety controls therefore cannot live in
process memory:

* **consumed single-use assertions** — a captured ``promote`` / ``rollback`` /
  ``kill-switch`` / ``binding.register`` token must be refused by *every*
  replica after its first use, not only by the one that happened to answer
  first. ``model_serving_consumed_jti`` holds one row per accepted
  ``(issuer, jti)``; its primary key makes a second INSERT a no-op, and the
  no-op IS the replay signal.
* **the runtime kill switch** — an operator's ``POST /internal/kill-switch``
  must stop learner traffic cluster-wide. ``model_serving_kill_switch`` holds
  one row per model that every replica reads through a bounded cache.

Drizzle owns the tables (the migration the orchestrator files from
:data:`SHARED_STATE_STATEMENTS` — see ``render_migration_sql``); this module
only knows their shape and how to talk to them. Nothing here creates tables
at runtime: a gateway that finds them missing reports ``unprovisioned``
(``--trust-check``, ``/health``, readiness) and the callers fail closed for
single-use operations rather than quietly falling back to per-replica
semantics.
"""

from __future__ import annotations

from typing import Any

from sqlalchemy import text
from sqlalchemy.engine import Engine

CONSUMED_JTI_TABLE = "model_serving_consumed_jti"
KILL_SWITCH_TABLE = "model_serving_kill_switch"

#: Migration stem the orchestrator files under packages/db/drizzle (CC-05 has
#: no pre-assigned number; 0258 is the next free one after CC-32/33's 0257).
MIGRATION_TAG = "0258_model_serving_shared_state"

#: The forward DDL, one statement per entry. Rendered verbatim (joined by the
#: drizzle ``--> statement-breakpoint`` marker) into the migration file; the
#: DB-gated tests apply the SAME statements to a throwaway database, so the
#: code and the migration cannot drift (tests/test_shared_state_db.py checks
#: the rendered file against this tuple).
SHARED_STATE_STATEMENTS: tuple[str, ...] = (
    """-- CC-05 — state shared by every model-serving gateway replica (3..20 behind
-- one Service in production). Owner: model-serving-svc (shared_state.py).
--
-- model_serving_consumed_jti: one row per SINGLE-USE workload assertion the
-- gateway accepted (binding.register / promote / rollback / kill-switch).
-- The primary key makes a second INSERT of the same (issuer, jti) a no-op,
-- and that no-op is the replay signal — on every replica. expires_at is the
-- token's exp PLUS the configured clock skew (the last instant the token
-- could still be accepted); the gateway prunes rows past it.
CREATE TABLE IF NOT EXISTS "model_serving_consumed_jti" (
  "issuer" text NOT NULL,
  "jti" text NOT NULL,
  "scope" text NOT NULL,
  "subject" text NOT NULL,
  "expires_at" timestamptz NOT NULL,
  "consumed_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "model_serving_consumed_jti_pk" PRIMARY KEY ("issuer", "jti")
);""",
    """CREATE INDEX IF NOT EXISTS "model_serving_consumed_jti_expires_idx" ON "model_serving_consumed_jti" ("expires_at");""",
    """-- model_serving_kill_switch: the RUNTIME kill-switch lever, one row per
-- model, read by every replica through a bounded cache so an operator's
-- POST /internal/kill-switch stops learner traffic cluster-wide. The env
-- lever (AIVO_MODEL_KILL_SWITCH) remains the durable override and is not
-- represented here. A released model keeps its row (engaged = false) so the
-- last actor/reason stay auditable.
CREATE TABLE IF NOT EXISTS "model_serving_kill_switch" (
  "model_id" text PRIMARY KEY NOT NULL,
  "engaged" boolean NOT NULL,
  "actor" text NOT NULL,
  "reason" text NOT NULL,
  "engaged_at" timestamptz,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);""",
)

SHARED_STATE_DOWN_STATEMENTS: tuple[str, ...] = (
    'DROP INDEX IF EXISTS "model_serving_consumed_jti_expires_idx";',
    'DROP TABLE IF EXISTS "model_serving_consumed_jti";',
    'DROP TABLE IF EXISTS "model_serving_kill_switch";',
)

_BREAKPOINT = "\n--> statement-breakpoint\n"

#: Existence probes (constant identifiers; nothing user-supplied is interpolated).
_PROBE_STATEMENTS = {
    CONSUMED_JTI_TABLE: text('SELECT 1 FROM "model_serving_consumed_jti" LIMIT 0'),
    KILL_SWITCH_TABLE: text('SELECT 1 FROM "model_serving_kill_switch" LIMIT 0'),
}


def render_migration_sql() -> str:
    """The forward migration file, byte-for-byte."""
    return _BREAKPOINT.join(SHARED_STATE_STATEMENTS) + "\n"


def render_down_migration_sql() -> str:
    """The hand-written down migration (style of drizzle/down/0214_*.down.sql)."""
    header = (
        "-- ============================================================================\n"
        f"-- DOWN migration for journaled migration {MIGRATION_TAG}\n"
        f"-- Reverses: drizzle/{MIGRATION_TAG}.sql\n"
        "-- Hand-written (CC-05); reviewed, reversible: the tables hold only\n"
        "-- consumed single-use assertions (self-pruning) and the runtime kill-switch\n"
        "-- lever — dropping them re-arms nothing and releases nothing durable (the\n"
        "-- env lever AIVO_MODEL_KILL_SWITCH is unaffected).\n"
        "-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)\n"
        "-- ============================================================================\n\n"
    )
    return header + "\n\n".join(SHARED_STATE_DOWN_STATEMENTS) + "\n"


def apply_statements(engine: Engine, statements: tuple[str, ...]) -> None:
    """Run DDL statements one by one (tests / throwaway databases only — the
    production path is the drizzle migration)."""
    with engine.begin() as conn:
        for statement in statements:
            conn.execute(text(statement))


def registry_engine() -> Engine | None:
    """The registry engine, resolved at CALL time through the ``db`` module so
    tests can disable it (``monkeypatch.setattr(db, "get_engine", ...)``)."""
    from model_serving_svc import db

    return db.get_engine()


def classify_db_error(exc: BaseException) -> str:
    """``unprovisioned`` when the shared tables do not exist (migration not
    applied — SQLSTATE 42P01), ``unavailable`` for everything else (connection
    refused, timeout, permissions, ...)."""
    orig = getattr(exc, "orig", None)
    if getattr(orig, "pgcode", None) == "42P01":
        return "unprovisioned"
    message = str(exc)
    if "42P01" in message or ("does not exist" in message and "relation" in message):
        return "unprovisioned"
    return "unavailable"


def probe(engine: Engine | None) -> dict[str, Any]:
    """Secret-free description of the shared-state posture for the operator
    preflight (``python -m model_serving_svc.workload_identity --trust-check``)
    and readiness. Never raises."""
    if engine is None:
        return {
            "store": "process-local",
            "status": "process-local",
            "tables": {},
            "problems": [
                "no registry engine (DATABASE_URL unset): single-use replay tracking and the "
                "runtime kill switch are PROCESS-LOCAL — refused in production by "
                "config_validator PROD-AUTH-SHARED-STATE"
            ],
        }
    tables: dict[str, str] = {}
    problems: list[str] = []
    status = "ok"
    for table, statement in _PROBE_STATEMENTS.items():
        try:
            with engine.connect() as conn:
                conn.execute(statement)
        except Exception as exc:
            kind = classify_db_error(exc)
            tables[table] = "missing" if kind == "unprovisioned" else "unreadable"
            if kind == "unprovisioned":
                status = "unprovisioned" if status != "unavailable" else status
                problems.append(
                    f"table {table} is missing — apply migration {MIGRATION_TAG} before the "
                    "gateway serves identity/dual traffic"
                )
            else:
                status = "unavailable"
                problems.append(f"table {table} cannot be read: {type(exc).__name__}")
            continue
        tables[table] = "ok"
    return {"store": "registry", "status": status, "tables": tables, "problems": problems}
