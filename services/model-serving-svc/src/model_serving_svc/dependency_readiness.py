"""Bounded DEPENDENCY readiness for the gateway pods (P03).

Model Production Readiness Audit run 35845416553 (staging) observed 2/2
replicas Ready with health 200 while operator readiness and binding
readiness answered 500: the chart's readinessProbe was the shallow
``/api/model-serving/health``, so a process whose registry could not be
read stayed in the Service. Readiness is therefore split three ways:

* ``/livez`` (liveness, startup) — the process answers. No I/O at all: a
  registry outage must not restart healthy pods.
* ``/readyz`` (readiness) — THIS module. The dependencies the gateway needs
  to serve AND to be managed, bounded: the registry answers, the exact
  relations and columns the invoke path joins exist and are readable
  (``model_deployment_bindings`` ⋈ the ``model_scorecards`` ledger, the
  same statement the invoke and readiness routes run), and the cross-replica
  state every replica shares (``model_serving_kill_switch``,
  ``model_serving_consumed_jti``, shared_state.py) is provisioned. A pod
  failing any of these leaves the Service instead of answering typed 503s
  from inside it.
* the SERVING gate (routes/serving_gate.py + serving_gate.py) — whether the
  release's required pools are servable with accepted runtime identities
  and a synthetic canary transaction succeeds. Serving readiness is
  deliberately NOT part of ``/readyz``: a gateway with no qualified model is
  still a healthy management plane, and its management and remediation
  endpoints (registration, rollback, kill switch, the audit reads) must stay
  reachable through the Service. Service-ready and serving-HOLD is a normal,
  truthful state.

The response is non-sensitive and unauthenticated (kubelet probes carry no
credential): a closed vocabulary of check results and reason codes, a check
time and, when the registry failed, the server-minted correlation id of the
ONE sanitized log line (db.report_registry_failure: exception class,
SQLSTATE, closed failure class). No SQL text, DSN, host, role or row ever
reaches the body.

Bounds: the probe runs its statements under ``SET LOCAL statement_timeout``
(``MODEL_SERVING_READINESS_STATEMENT_TIMEOUT_MS``, default 2000) on top of
the registry engine's connect/pre-ping/I-O deadlines (db.py). Results are
cached for :data:`CACHE_TTL_SECONDS` and checks are single-flight: kubelet
probes and audits share one in-flight check instead of stacking threads, and
a check still running after :data:`OVERDUE_SECONDS` answers not-ready
(``dependency-check-overdue``) rather than replaying a stale "ready". A
caller that arrives while a check runs gets the cached document only while
it is inside its TTL (or when it is not-ready, which fails closed); an
EXPIRED "ready" is never replayed — it waits for the running check or its
overdue answer instead.
"""

from __future__ import annotations

import os
import threading
import time
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import SQLAlchemyError

from model_serving_svc import db, shared_state
from model_serving_svc.scorecard_authority import TRAFFIC_BINDING_ORDER_SQL, TRAFFIC_BINDING_SQL

READINESS_KIND = "aivo.model-serving.dependency-readiness/1"
STATEMENT_TIMEOUT_ENV = "MODEL_SERVING_READINESS_STATEMENT_TIMEOUT_MS"
DEFAULT_STATEMENT_TIMEOUT_MS = 2000
#: How long one check result is reused (kubelet probes every 5 s).
CACHE_TTL_SECONDS = 2.0
#: A check still in flight after this long means the registry is not
#: answering within a probe's budget: not ready.
OVERDUE_SECONDS = 3.0

#: The invoke path's own join (bindings ⋈ scorecard ledger), zero rows: it
#: proves every relation and column the serve-time verdict reads exists and
#: is readable by this role, without reading a single row.
TRAFFIC_JOIN_PROBE = (
    TRAFFIC_BINDING_SQL
    + " WHERE b.active = true AND b.stage IN ('canary', 'production')"
    + TRAFFIC_BINDING_ORDER_SQL
    + " LIMIT 0"
)
#: The binding columns the management and readiness routes read.
BINDINGS_PROBE = (
    "SELECT deployment_id, model_id, model_version, artifact_digest, stage, scorecard, "
    "gateway_route, activated_at, rollback_deployment_id, active, receipt, receipt_status, "
    "receipt_digest FROM model_deployment_bindings LIMIT 0"
)
SCHEMA_PROBES: tuple[str, ...] = (TRAFFIC_JOIN_PROBE, BINDINGS_PROBE)
#: The cross-replica state every replica shares (shared_state.py, migration
#: 0258): the runtime kill-switch lever and consumed single-use assertions.
SHARED_STATE_PROBES: tuple[str, ...] = (
    'SELECT 1 FROM "model_serving_kill_switch" LIMIT 0',
    'SELECT 1 FROM "model_serving_consumed_jti" LIMIT 0',
)

#: The closed vocabulary of ``reasonCodes`` beyond db.REGISTRY_REASON_CODES.
SHARED_STATE_UNPROVISIONED = "shared-state-unprovisioned"
CHECK_OVERDUE = "dependency-check-overdue"
READINESS_REASON_CODES: tuple[str, ...] = (
    *db.REGISTRY_REASON_CODES,
    SHARED_STATE_UNPROVISIONED,
    CHECK_OVERDUE,
)
#: Values a check may take besides "ok" and a reason code.
NOT_CHECKED = "not-checked"
#: Failures that mean the CONNECTION is unusable: nothing after them can be
#: observed on it, so the check stops instead of mislabelling the rest.
_CONNECTION_LEVEL = frozenset(
    {
        "registry-database-unreachable",
        "registry-database-auth-failed",
        "registry-database-missing",
        "registry-pool-exhausted",
    }
)
_TIMEOUT = "registry-query-timeout"


class _Answered(Exception):
    """Internal: the check already has its answer; leave the transaction."""


def statement_timeout_ms() -> int:
    raw = os.environ.get(STATEMENT_TIMEOUT_ENV, "").strip()
    try:
        value = int(raw) if raw else DEFAULT_STATEMENT_TIMEOUT_MS
    except ValueError:
        value = DEFAULT_STATEMENT_TIMEOUT_MS
    # Never "wait forever" (0), never longer than the audit's 10 s deadline.
    return max(100, min(8000, value))


def _now_iso() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _document(
    checks: dict[str, str], reasons: list[str], correlation_id: str | None
) -> dict[str, Any]:
    unique = list(dict.fromkeys(reasons))
    return {
        "kind": READINESS_KIND,
        "service": "model-serving-svc",
        "status": "not-ready" if unique else "ready",
        "checkedAt": _now_iso(),
        "checks": checks,
        "reasonCodes": unique,
        "correlationId": correlation_id if unique else None,
    }


class DependencyReadiness:
    """One replica's dependency check, cached and single-flight."""

    def __init__(
        self,
        *,
        engine_provider: Callable[[], Engine | None] | None = None,
        cache_ttl_seconds: float = CACHE_TTL_SECONDS,
        overdue_seconds: float = OVERDUE_SECONDS,
        clock: Callable[[], float] = time.monotonic,
    ):
        # Resolved at CALL time (shared_state.registry_engine goes through
        # the db module), so a reset or a test's substitute is honoured.
        self._engine_provider = engine_provider or shared_state.registry_engine
        self._ttl = cache_ttl_seconds
        self._overdue = overdue_seconds
        self._clock = clock
        self._cond = threading.Condition()
        self._cached: dict[str, Any] | None = None
        self._cached_at: float | None = None
        self._in_flight_since: float | None = None
        # The failure signature last logged, and the id of that log line:
        # a probe failing every 5 s logs ONCE per change, and every response
        # in between names the same line.
        self._logged_signature: tuple[str, ...] | None = None
        self._logged_correlation: str | None = None

    # ── the answer ────────────────────────────────────────────────────

    def _overdue_document(self) -> dict[str, Any]:
        return _document(
            {"registry": CHECK_OVERDUE, "schema": NOT_CHECKED, "sharedState": NOT_CHECKED},
            [CHECK_OVERDUE],
            None,
        )

    def _servable_cached(self, now: float) -> dict[str, Any] | None:
        """The cached document a caller may be given while a check runs:
        one still inside its TTL, or a NOT-ready one (failing closed). An
        expired "ready" is never replayed (P03 review: waiters returned the
        last document whatever its age, so for up to OVERDUE_SECONDS a
        registry that had just started hanging still answered "ready")."""
        cached = self._cached
        if cached is None or self._cached_at is None:
            return None
        if now - self._cached_at < self._ttl or cached.get("status") != "ready":
            return cached
        return None

    def evaluate(self) -> dict[str, Any]:
        with self._cond:
            now = self._clock()
            if (
                self._cached is not None
                and self._cached_at is not None
                and now - self._cached_at < self._ttl
            ):
                return self._cached
            if self._in_flight_since is not None:
                # Single flight: never a second check beside a running one.
                deadline = self._in_flight_since + self._overdue
                while self._in_flight_since is not None:
                    current = self._clock()
                    remaining = deadline - current
                    if remaining <= 0:
                        return self._overdue_document()
                    served = self._servable_cached(current)
                    if served is not None:
                        return served
                    self._cond.wait(remaining)
                # The running check finished while we waited: its result is
                # fresh — unless it produced none (it was interrupted), in
                # which case an expired "ready" is still never replayed.
                served = self._servable_cached(self._clock())
                return served if served is not None else self._overdue_document()
            self._in_flight_since = now
        result: dict[str, Any] | None = None
        try:
            result = self._check()
        except Exception as exc:  # readiness fails CLOSED, never a 500
            reasons = ["registry-query-failed"]
            result = _document(
                {
                    "registry": "registry-query-failed",
                    "schema": NOT_CHECKED,
                    "sharedState": NOT_CHECKED,
                },
                reasons,
                self._report(exc, reasons),
            )
        finally:
            with self._cond:
                self._in_flight_since = None
                if result is not None:
                    self._cached = result
                    self._cached_at = self._clock()
                self._cond.notify_all()
        return result if result is not None else self._overdue_document()

    def reset_for_tests(self) -> None:
        with self._cond:
            self._cached = None
            self._cached_at = None
            self._in_flight_since = None
            self._logged_signature = None
            self._logged_correlation = None

    # ── the check ─────────────────────────────────────────────────────

    def _report(self, exc: BaseException | None, reasons: list[str]) -> str | None:
        """Log a failure ONCE per distinct signature; return its id."""
        signature = tuple(reasons)
        if not signature:
            self._logged_signature = None
            self._logged_correlation = None
            return None
        if signature == self._logged_signature and self._logged_correlation is not None:
            return self._logged_correlation
        correlation_id: str | None = None
        if exc is not None:
            _, correlation_id = db.report_registry_failure(exc, route="GET /readyz")
        self._logged_signature = signature
        self._logged_correlation = correlation_id
        return correlation_id

    def _check(self) -> dict[str, Any]:
        checks = {"registry": NOT_CHECKED, "schema": NOT_CHECKED, "sharedState": NOT_CHECKED}
        engine = self._engine_provider()
        if engine is None:
            # No registry: the gateway can neither serve nor be managed
            # (every registry route answers 503), and its cross-replica
            # state would be process-local. Not ready — anywhere.
            checks["registry"] = db.REGISTRY_UNCONFIGURED
            checks["sharedState"] = "process-local"
            unconfigured = [db.REGISTRY_UNCONFIGURED]
            return _document(checks, unconfigured, self._report(None, unconfigured))

        reasons: list[str] = []
        first_error: BaseException | None = None

        def probe(statement: str) -> BaseException | None:
            """One statement under a SAVEPOINT: a relation-level failure
            (missing, no grant) is recorded and the next probe still runs;
            a connection-level one aborts the whole check."""
            try:
                with conn.begin_nested():
                    conn.execute(text(statement))
            except SQLAlchemyError as exc:
                if db.classify_registry_error(exc) in _CONNECTION_LEVEL:
                    raise
                return exc
            return None

        try:
            with engine.connect() as conn, conn.begin():
                conn.execute(text(f"SET LOCAL statement_timeout = {statement_timeout_ms()}"))
                checks["registry"] = "ok"
                schema = "ok"
                for statement in SCHEMA_PROBES:
                    failure = probe(statement)
                    if failure is None:
                        continue
                    code = db.classify_registry_error(failure)
                    first_error = first_error or failure
                    schema = code if schema == "ok" else schema
                    reasons.append(code)
                    if code == _TIMEOUT:
                        # A held lock (a migration) blocks the next probe
                        # too: answer within ONE statement bound, not several.
                        break
                checks["schema"] = schema
                if schema == _TIMEOUT:
                    raise _Answered
                shared = "ok"
                for statement in SHARED_STATE_PROBES:
                    failure = probe(statement)
                    if failure is None:
                        continue
                    first_error = first_error or failure
                    if shared_state.classify_db_error(failure) == "unprovisioned":
                        shared = "unprovisioned" if shared == "ok" else shared
                        reasons.append(SHARED_STATE_UNPROVISIONED)
                    else:
                        shared = "unavailable"
                        code = db.classify_registry_error(failure)
                        reasons.append(code)
                        if code == _TIMEOUT:
                            break
                checks["sharedState"] = shared
        except _Answered:
            pass
        except SQLAlchemyError as exc:
            # The connection itself (connect, SET, a lost socket, commit)
            # failed: whatever was not already observed as failing is unknown.
            code = db.classify_registry_error(exc)
            checks["registry"] = code
            for key in ("schema", "sharedState"):
                if checks[key] == "ok":
                    checks[key] = NOT_CHECKED
            reasons.insert(0, code)
            first_error = exc
        unique = list(dict.fromkeys(reasons))
        return _document(checks, unique, self._report(first_error, unique))


_DEFAULT = DependencyReadiness()


def get_state() -> DependencyReadiness:
    return _DEFAULT


def evaluate() -> dict[str, Any]:
    return _DEFAULT.evaluate()


def reset_for_tests() -> None:
    _DEFAULT.reset_for_tests()
