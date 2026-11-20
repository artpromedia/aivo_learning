"""Durable, transactional shared canary roster store (R20).

Production model-serving-svc runs multiple replicas (3..20) behind one Service.
Cumulative student exposure caps and irreversible student withdrawals CANNOT
live in process-local memory or Python sets alone: two replicas racing on
distinct students would exceed the cohort ceiling, and a pod restart would
reset the counter or re-admit withdrawn students.

This module provides:
  * The single-source forward/down DDL (`CANARY_ROSTER_STATEMENTS`,
    `MIGRATION_TAG = "0422_model_serving_canary_roster"`) matching the
    `shared_state.py` pattern so Drizzle migrations and Python code cannot drift.
  * `CanaryRosterStore` protocol + `SqlCanaryRosterStore` (transactional across
    replicas and restarts on PostgreSQL via `pg_advisory_xact_lock`, and also
    exercisable against SQLite `BEGIN IMMEDIATE` in hermetic unit tests) +
    `InMemoryCanaryRosterStore` (for single-process unit tests only).

Guarantees:
  * Opaque 16..64-char hex hashes only — zero PII, emails, names, or UUIDs.
  * Cumulative exposed count = active + withdrawn distinct live students.
  * Withdrawal transitions `active` -> `withdrawn` atomically and NEVER frees
    a slot for another distinct student.
  * Synthetic preflight accounts are recorded separately (`synthetic`) and
    NEVER consume live cohort slots.
  * Any database error fails CLOSED to `"baseline"`.
"""

from __future__ import annotations

import hashlib
import json
import re
import threading
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any, Protocol, runtime_checkable

from sqlalchemy import text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import SQLAlchemyError

CANARY_ROSTER_TABLE = "model_serving_canary_roster"
MIGRATION_TAG = "0422_model_serving_canary_roster"

_OPAQUE_HASH_RE = re.compile(r"^[0-9a-f]{16,64}$")
_BREAKPOINT = "\n--> statement-breakpoint\n"

CANARY_ROSTER_STATEMENTS: tuple[str, ...] = (
    """-- R20 — durable cross-replica cumulative student admission & withdrawal ledger
-- for model-serving-svc canary trials. Owner: model-serving-svc (canary_roster_store.py).
--
-- Every live student exposed to a candidate deployment receives ONE durable row
-- keyed by (model_id, candidate_deployment_id, student_boundary).
--   * state = 'active'    : admitted live student (sticky across retries/devices/restarts)
--   * state = 'withdrawn' : withdrawn live student (permanently routed to baseline;
--                           row is retained so cumulative exposed count never drops)
--   * state = 'synthetic' : synthetic preflight account (excluded from live cap)
CREATE TABLE IF NOT EXISTS "model_serving_canary_roster" (
  "model_id" text NOT NULL,
  "candidate_deployment_id" text NOT NULL,
  "candidate_artifact_digest" text NOT NULL,
  "tenant_boundary" text NOT NULL,
  "student_boundary" text NOT NULL,
  "state" text NOT NULL CHECK ("state" IN ('active', 'withdrawn', 'synthetic')),
  "admitted_at" timestamptz DEFAULT now() NOT NULL,
  "withdrawn_at" timestamptz,
  CONSTRAINT "model_serving_canary_roster_pk" PRIMARY KEY ("model_id", "candidate_deployment_id", "student_boundary")
);""",
    """CREATE INDEX IF NOT EXISTS "model_serving_canary_roster_scope_state_idx" ON "model_serving_canary_roster" ("model_id", "candidate_deployment_id", "state");""",
)

CANARY_ROSTER_DOWN_STATEMENTS: tuple[str, ...] = (
    'DROP INDEX IF EXISTS "model_serving_canary_roster_scope_state_idx";',
    'DROP TABLE IF EXISTS "model_serving_canary_roster";',
)


def render_migration_sql() -> str:
    """The forward Drizzle migration file, byte-for-byte."""
    return _BREAKPOINT.join(CANARY_ROSTER_STATEMENTS) + "\n"


def render_down_migration_sql() -> str:
    """The hand-written reversible down migration."""
    header = (
        "-- ============================================================================\n"
        f"-- DOWN migration for journaled migration {MIGRATION_TAG}\n"
        f"-- Reverses: drizzle/{MIGRATION_TAG}.sql\n"
        "-- Apply via: pnpm --filter @aivo/db run db:migrate:down  (never psql by hand in prod)\n"
        "-- ============================================================================\n\n"
    )
    return header + "\n\n".join(CANARY_ROSTER_DOWN_STATEMENTS) + "\n"


def _sqlite_ddl() -> tuple[str, ...]:
    """SQLite-compatible DDL for hermetic unit/concurrency tests."""
    return (
        """CREATE TABLE IF NOT EXISTS "model_serving_canary_roster" (
  "model_id" text NOT NULL,
  "candidate_deployment_id" text NOT NULL,
  "candidate_artifact_digest" text NOT NULL,
  "tenant_boundary" text NOT NULL,
  "student_boundary" text NOT NULL,
  "state" text NOT NULL CHECK ("state" IN ('active', 'withdrawn', 'synthetic')),
  "admitted_at" text DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "withdrawn_at" text,
  CONSTRAINT "model_serving_canary_roster_pk" PRIMARY KEY ("model_id", "candidate_deployment_id", "student_boundary")
);""",
        """CREATE INDEX IF NOT EXISTS "model_serving_canary_roster_scope_state_idx" ON "model_serving_canary_roster" ("model_id", "candidate_deployment_id", "state");""",
    )


def apply_statements(engine: Engine) -> None:
    """Create the canary roster table in throwaway test databases."""
    stmts = _sqlite_ddl() if engine.dialect.name == "sqlite" else CANARY_ROSTER_STATEMENTS
    with engine.begin() as conn:
        for stmt in stmts:
            conn.execute(text(stmt))


def _canonical_sha256(payload: Any) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _scope_lock_key(model_id: str, deployment_id: str) -> int:
    """Deterministic signed 64-bit advisory-lock key for one (model, deployment) scope."""
    digest = hashlib.sha256(f"{model_id}\0{deployment_id}".encode()).digest()
    raw = int.from_bytes(digest[:8], "big", signed=False)
    return raw - (1 << 64) if raw >= (1 << 63) else raw


@dataclass(frozen=True)
class RosterSnapshot:
    active: frozenset[str]
    withdrawn: frozenset[str]
    synthetic: frozenset[str]

    @property
    def cumulative_live_count(self) -> int:
        return len(self.active | self.withdrawn)

    @property
    def digest(self) -> str:
        return "sha256:" + _canonical_sha256(
            {"active": sorted(self.active), "withdrawn": sorted(self.withdrawn)}
        )


@runtime_checkable
class CanaryRosterStore(Protocol):
    """Atomic, transactional admission & withdrawal store shared across replicas."""

    @property
    def is_durable_shared(self) -> bool: ...

    def admit_student(
        self,
        *,
        model_id: str,
        candidate_deployment_id: str,
        candidate_artifact_digest: str,
        tenant_boundary: str,
        student_boundary: str,
        max_distinct_students: int,
        synthetic_account: bool = False,
    ) -> str:
        """Return ``"canary"`` or ``"baseline"`` atomically under the cumulative cap."""
        ...

    def withdraw_student(
        self,
        *,
        model_id: str,
        candidate_deployment_id: str,
        student_boundary: str,
    ) -> bool:
        """Mark an exposed student withdrawn without reopening a slot."""
        ...

    def snapshot(
        self,
        *,
        model_id: str,
        candidate_deployment_id: str,
    ) -> RosterSnapshot:
        """Read current active/withdrawn/synthetic opaque-hash sets."""
        ...

    def replace_roster(
        self,
        *,
        model_id: str,
        candidate_deployment_id: str,
        candidate_artifact_digest: str,
        tenant_boundary: str,
        active: set[str],
        withdrawn: set[str],
        synthetic: set[str],
    ) -> None:
        """Atomically replace one deployment's roster from a verified checkpoint."""
        ...


class InMemoryCanaryRosterStore:
    """Process-local lock-protected store (unit tests / dev only; never shared across replicas)."""

    is_durable_shared = False

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._scopes: dict[tuple[str, str], dict[str, set[str]]] = {}

    def _bucket(self, model_id: str, deployment_id: str) -> dict[str, set[str]]:
        key = (model_id, deployment_id)
        if key not in self._scopes:
            self._scopes[key] = {"active": set(), "withdrawn": set(), "synthetic": set()}
        return self._scopes[key]

    def admit_student(
        self,
        *,
        model_id: str,
        candidate_deployment_id: str,
        candidate_artifact_digest: str,
        tenant_boundary: str,
        student_boundary: str,
        max_distinct_students: int,
        synthetic_account: bool = False,
    ) -> str:
        _ = (candidate_artifact_digest, tenant_boundary)
        if not _OPAQUE_HASH_RE.match(student_boundary):
            return "baseline"
        with self._lock:
            bucket = self._bucket(model_id, candidate_deployment_id)
            if synthetic_account:
                if student_boundary in bucket["withdrawn"]:
                    return "baseline"
                bucket["synthetic"].add(student_boundary)
                return "canary"
            if student_boundary in bucket["withdrawn"]:
                return "baseline"
            if student_boundary in bucket["active"]:
                return "canary"
            cumulative = len(bucket["active"] | bucket["withdrawn"])
            if cumulative >= max_distinct_students:
                return "baseline"
            bucket["active"].add(student_boundary)
            return "canary"

    def withdraw_student(
        self,
        *,
        model_id: str,
        candidate_deployment_id: str,
        student_boundary: str,
    ) -> bool:
        if not _OPAQUE_HASH_RE.match(student_boundary):
            return False
        with self._lock:
            bucket = self._bucket(model_id, candidate_deployment_id)
            if student_boundary not in bucket["active"] and student_boundary not in bucket["withdrawn"]:
                return False
            bucket["active"].discard(student_boundary)
            bucket["withdrawn"].add(student_boundary)
            return True

    def snapshot(
        self,
        *,
        model_id: str,
        candidate_deployment_id: str,
    ) -> RosterSnapshot:
        with self._lock:
            bucket = self._bucket(model_id, candidate_deployment_id)
            return RosterSnapshot(
                active=frozenset(bucket["active"]),
                withdrawn=frozenset(bucket["withdrawn"]),
                synthetic=frozenset(bucket["synthetic"]),
            )

    def replace_roster(
        self,
        *,
        model_id: str,
        candidate_deployment_id: str,
        candidate_artifact_digest: str,
        tenant_boundary: str,
        active: set[str],
        withdrawn: set[str],
        synthetic: set[str],
    ) -> None:
        _ = (candidate_artifact_digest, tenant_boundary)
        with self._lock:
            self._scopes[(model_id, candidate_deployment_id)] = {
                "active": set(active),
                "withdrawn": set(withdrawn),
                "synthetic": set(synthetic),
            }


class SqlCanaryRosterStore:
    """Transactional database-backed roster shared across every gateway replica and restart."""

    is_durable_shared = True

    def __init__(self, engine: Engine) -> None:
        self._engine = engine
        self._sqlite_lock = threading.Lock()

    def _run_serialized(self, model_id: str, deployment_id: str, fn: Any) -> Any:
        """Execute ``fn(conn)`` inside a serialized database transaction across replicas."""
        if self._engine.dialect.name == "sqlite":
            with self._sqlite_lock, self._engine.connect() as conn:
                conn.exec_driver_sql("PRAGMA busy_timeout = 5000")
                raw = conn.connection.driver_connection
                assert raw is not None
                prev_iso = raw.isolation_level
                raw.isolation_level = None
                try:
                    conn.exec_driver_sql("BEGIN IMMEDIATE")
                    try:
                        result = fn(conn)
                        conn.exec_driver_sql("COMMIT")
                        return result
                    except BaseException:
                        conn.exec_driver_sql("ROLLBACK")
                        raise
                finally:
                    raw.isolation_level = prev_iso
        with self._engine.begin() as conn:
            if self._engine.dialect.name == "postgresql":
                conn.execute(
                    text("SELECT pg_advisory_xact_lock(:lock_key)"),
                    {"lock_key": _scope_lock_key(model_id, deployment_id)},
                )
            return fn(conn)

    def admit_student(
        self,
        *,
        model_id: str,
        candidate_deployment_id: str,
        candidate_artifact_digest: str,
        tenant_boundary: str,
        student_boundary: str,
        max_distinct_students: int,
        synthetic_account: bool = False,
    ) -> str:
        if not _OPAQUE_HASH_RE.match(student_boundary) or not _OPAQUE_HASH_RE.match(tenant_boundary):
            return "baseline"
        if max_distinct_students < 1:
            return "baseline"

        def _tx(conn: Any) -> str:
            existing = conn.execute(
                text(
                    'SELECT "state" FROM "model_serving_canary_roster" '
                    'WHERE "model_id" = :mid AND "candidate_deployment_id" = :did '
                    'AND "student_boundary" = :sid'
                ),
                {"mid": model_id, "did": candidate_deployment_id, "sid": student_boundary},
            ).scalar_one_or_none()
            if existing == "withdrawn":
                return "baseline"
            if existing == "active":
                return "canary"
            if existing == "synthetic":
                return "canary" if synthetic_account else "baseline"

            if synthetic_account:
                conn.execute(
                    text(
                        'INSERT INTO "model_serving_canary_roster" '
                        '("model_id", "candidate_deployment_id", "candidate_artifact_digest", '
                        '"tenant_boundary", "student_boundary", "state") '
                        "VALUES (:mid, :did, :digest, :tid, :sid, 'synthetic')"
                    ),
                    {
                        "mid": model_id,
                        "did": candidate_deployment_id,
                        "digest": candidate_artifact_digest,
                        "tid": tenant_boundary,
                        "sid": student_boundary,
                    },
                )
                return "canary"

            cumulative = int(
                conn.execute(
                    text(
                        'SELECT COUNT(*) FROM "model_serving_canary_roster" '
                        'WHERE "model_id" = :mid AND "candidate_deployment_id" = :did '
                        "AND \"state\" IN ('active', 'withdrawn')"
                    ),
                    {"mid": model_id, "did": candidate_deployment_id},
                ).scalar_one()
            )
            if cumulative >= max_distinct_students:
                return "baseline"

            conn.execute(
                text(
                    'INSERT INTO "model_serving_canary_roster" '
                    '("model_id", "candidate_deployment_id", "candidate_artifact_digest", '
                    '"tenant_boundary", "student_boundary", "state") '
                    "VALUES (:mid, :did, :digest, :tid, :sid, 'active')"
                ),
                {
                    "mid": model_id,
                    "did": candidate_deployment_id,
                    "digest": candidate_artifact_digest,
                    "tid": tenant_boundary,
                    "sid": student_boundary,
                },
            )
            return "canary"

        try:
            return str(self._run_serialized(model_id, candidate_deployment_id, _tx))
        except (SQLAlchemyError, OSError, TimeoutError):
            # Fail closed on any DB outage: never leak uncounted traffic to canary.
            return "baseline"

    def withdraw_student(
        self,
        *,
        model_id: str,
        candidate_deployment_id: str,
        student_boundary: str,
    ) -> bool:
        if not _OPAQUE_HASH_RE.match(student_boundary):
            return False
        now_expr = "CURRENT_TIMESTAMP" if self._engine.dialect.name == "sqlite" else "now()"

        def _tx(conn: Any) -> bool:
            existing = conn.execute(
                text(
                    'SELECT "state" FROM "model_serving_canary_roster" '
                    'WHERE "model_id" = :mid AND "candidate_deployment_id" = :did '
                    'AND "student_boundary" = :sid'
                ),
                {"mid": model_id, "did": candidate_deployment_id, "sid": student_boundary},
            ).scalar_one_or_none()
            if existing not in ("active", "withdrawn"):
                return False
            if existing == "active":
                conn.execute(
                    text(
                        f'UPDATE "model_serving_canary_roster" '  # noqa: S608 — now_expr is one of two literals above; values bound
                        f'SET "state" = \'withdrawn\', "withdrawn_at" = {now_expr} '
                        'WHERE "model_id" = :mid AND "candidate_deployment_id" = :did '
                        'AND "student_boundary" = :sid'
                    ),
                    {"mid": model_id, "did": candidate_deployment_id, "sid": student_boundary},
                )
            return True

        try:
            return bool(self._run_serialized(model_id, candidate_deployment_id, _tx))
        except (SQLAlchemyError, OSError, TimeoutError):
            return False

    def snapshot(
        self,
        *,
        model_id: str,
        candidate_deployment_id: str,
    ) -> RosterSnapshot:
        active: set[str] = set()
        withdrawn: set[str] = set()
        synthetic: set[str] = set()
        with self._engine.connect() as conn:
            rows = conn.execute(
                text(
                    'SELECT "student_boundary", "state" FROM "model_serving_canary_roster" '
                    'WHERE "model_id" = :mid AND "candidate_deployment_id" = :did'
                ),
                {"mid": model_id, "did": candidate_deployment_id},
            ).fetchall()
            for sid, state in rows:
                if state == "active":
                    active.add(str(sid))
                elif state == "withdrawn":
                    withdrawn.add(str(sid))
                elif state == "synthetic":
                    synthetic.add(str(sid))
        return RosterSnapshot(
            active=frozenset(active),
            withdrawn=frozenset(withdrawn),
            synthetic=frozenset(synthetic),
        )

    def replace_roster(
        self,
        *,
        model_id: str,
        candidate_deployment_id: str,
        candidate_artifact_digest: str,
        tenant_boundary: str,
        active: set[str],
        withdrawn: set[str],
        synthetic: set[str],
    ) -> None:
        def _tx(conn: Any) -> None:
            conn.execute(
                text(
                    'DELETE FROM "model_serving_canary_roster" '
                    'WHERE "model_id" = :mid AND "candidate_deployment_id" = :did'
                ),
                {"mid": model_id, "did": candidate_deployment_id},
            )
            insert_sql = text(
                'INSERT INTO "model_serving_canary_roster" '
                '("model_id", "candidate_deployment_id", "candidate_artifact_digest", '
                '"tenant_boundary", "student_boundary", "state") '
                "VALUES (:mid, :did, :digest, :tid, :sid, :state)"
            )
            for state, members in (("active", active), ("withdrawn", withdrawn), ("synthetic", synthetic)):
                for sid in sorted(members):
                    conn.execute(
                        insert_sql,
                        {
                            "mid": model_id,
                            "did": candidate_deployment_id,
                            "digest": candidate_artifact_digest,
                            "tid": tenant_boundary,
                            "sid": sid,
                            "state": state,
                        },
                    )

        self._run_serialized(model_id, candidate_deployment_id, _tx)


class _NoopLock:
    def __enter__(self) -> None:
        return None

    def __exit__(self, *_exc: object) -> None:
        return None


_NOOP_LOCK = _NoopLock()


def probe(engine: Engine | None) -> Mapping[str, Any]:
    """Secret-free readiness probe for the shared canary roster table."""
    if engine is None:
        return {
            "store": "process-local",
            "status": "process-local",
            "table": CANARY_ROSTER_TABLE,
            "problems": [
                "no registry engine (DATABASE_URL unset): canary student roster cap is NOT shared across replicas"
            ],
        }
    try:
        with engine.connect() as conn:
            conn.execute(
                text(f'SELECT 1 FROM "{CANARY_ROSTER_TABLE}" LIMIT 0')  # noqa: S608 — module constant table name
            )
    except Exception as exc:
        return {
            "store": "registry",
            "status": "unprovisioned",
            "table": CANARY_ROSTER_TABLE,
            "problems": [f"table {CANARY_ROSTER_TABLE} unavailable ({type(exc).__name__}); apply {MIGRATION_TAG}"],
        }
    return {"store": "registry", "status": "ok", "table": CANARY_ROSTER_TABLE, "problems": []}
