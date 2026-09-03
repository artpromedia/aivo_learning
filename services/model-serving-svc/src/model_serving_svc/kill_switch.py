"""Gateway kill switch — two levers, one answer, on EVERY replica (CC-05).

  * ``AIVO_MODEL_KILL_SWITCH`` (env, comma-separated model ids) — the DURABLE
    lever, applied through the deployment (a rollout restarts every replica
    with it set). It cannot be released through the API.
  * the RUNTIME lever — engaged/released through ``POST /internal/kill-switch``
    under the ``kill-switch`` scope. Its authority is the registry database
    (``model_serving_kill_switch``, one row per model — shared_state.py) which
    every replica reads through a bounded cache (``CACHE_TTL_SECONDS``), so an
    operator's POST stops learner traffic cluster-wide within one cache
    period — not only on the replica that happened to answer the request.
    Every change is audited with the actor subject and the mandatory reason.

Honesty rules (all tested):

  * Without a registry engine (local/test) the runtime lever is
    PROCESS-LOCAL and says so: ``store: process-local``, ``replicaLocal: true``
    in every response, in ``/health`` and in ``GET /internal/kill-switch``.
    The production boot gate refuses that posture
    (config_validator ``PROD-AUTH-SHARED-STATE``).
  * A registry write that fails engages the lever on THIS replica only, as a
    best effort, and raises :class:`KillSwitchStoreError` — the route answers
    503 and never reports a cluster-wide stop that did not happen.
  * Reads: the shared table missing (migration not applied) is reported as
    ``unprovisioned`` and traffic continues under the env + process-local
    levers (visible in ``/health`` and ``--trust-check``); a database that
    cannot be read at all serves the last-known shared state for at most
    ``MAX_STALE_SECONDS`` and then FAILS CLOSED — invoke answers
    ``kill-switch-state-unavailable``. A safety control whose state is
    unknown is never assumed to be off.

``blocking_reason`` is what the invoke routes consult: either lever wins.
"""

from __future__ import annotations

import json
import logging
import os
import threading
import time
from collections.abc import Callable
from typing import Any

from sqlalchemy import text

from model_serving_svc import shared_state

logger = logging.getLogger("model-serving-svc.kill_switch")

#: How long a replica trusts its last read of the shared table — the upper
#: bound on cluster-wide convergence after an engage/release.
CACHE_TTL_SECONDS = 2.0
#: How long the last-known shared state may be served while the registry
#: cannot be read before the invoke path fails closed.
MAX_STALE_SECONDS = 60.0

_SELECT_ENGAGED = text(
    "SELECT model_id, actor, reason, engaged_at FROM model_serving_kill_switch WHERE engaged = true"
)
_UPSERT_ENGAGED = text(
    """INSERT INTO model_serving_kill_switch (model_id, engaged, actor, reason, engaged_at, updated_at)
       VALUES (:mid, true, :actor, :reason, to_timestamp(:now), to_timestamp(:now))
       ON CONFLICT (model_id) DO UPDATE
         SET engaged = true, actor = EXCLUDED.actor, reason = EXCLUDED.reason,
             engaged_at = EXCLUDED.engaged_at, updated_at = EXCLUDED.updated_at"""
)
_RELEASE = text(
    """UPDATE model_serving_kill_switch
       SET engaged = false, actor = :actor, reason = :reason, updated_at = to_timestamp(:now)
       WHERE model_id = :mid AND engaged = true"""
)


class KillSwitchStoreError(RuntimeError):
    """The shared store could not be written. ``record`` describes what DID
    happen (a replica-local best-effort engage, or nothing for a release)."""

    def __init__(self, status: str, record: dict[str, Any]):
        super().__init__(f"kill-switch store {status}")
        self.status = status  # unavailable | unprovisioned
        self.record = record


def _utc(now: float) -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now))


def env_kill_switched() -> frozenset[str]:
    raw = os.environ.get("AIVO_MODEL_KILL_SWITCH", "")
    return frozenset(m.strip() for m in raw.split(",") if m.strip())


class KillSwitchState:
    """One replica's view of both levers. Tests construct their own (two
    instances sharing one database ARE two replicas)."""

    def __init__(
        self,
        *,
        engine_provider: Callable[[], Any] | None = None,
        cache_ttl_seconds: float = CACHE_TTL_SECONDS,
        max_stale_seconds: float = MAX_STALE_SECONDS,
    ):
        self._engine_provider = engine_provider or shared_state.registry_engine
        self._ttl = cache_ttl_seconds
        self._max_stale = max_stale_seconds
        self._lock = threading.Lock()
        self._local: dict[str, dict[str, Any]] = {}
        self._shared: dict[str, dict[str, Any]] = {}
        self._shared_loaded_at: float | None = None  # last SUCCESSFUL (or definite) read
        self._shared_checked_at: float | None = None  # last attempt
        self._shared_status = "unknown"  # ok | unprovisioned | unavailable | unknown
        self._logged_status: str | None = None

    # ── store posture ─────────────────────────────────────────────────

    def store_kind(self) -> str:
        return "registry" if self._engine_provider() is not None else "process-local"

    def _log_status(self, status: str, error: BaseException | None) -> None:
        if status == self._logged_status:
            return
        self._logged_status = status
        record = {"event": "kill_switch_store_status", "status": status}
        if error is not None:
            record["error"] = type(error).__name__
        (logger.info if status == "ok" else logger.error)(json.dumps(record))

    def _refresh_shared(self, engine: Any, now: float) -> None:
        with self._lock:
            if self._shared_checked_at is not None and now - self._shared_checked_at < self._ttl:
                return
            self._shared_checked_at = now
        try:
            with engine.connect() as conn:
                rows = conn.execute(_SELECT_ENGAGED).mappings().all()
        except Exception as exc:
            status = shared_state.classify_db_error(exc)
            with self._lock:
                self._shared_status = status
                if status == "unprovisioned":
                    # A missing table is a DEFINITE (empty) answer: the shared
                    # lever does not exist yet. The env + local levers remain.
                    self._shared = {}
                    self._shared_loaded_at = now
            self._log_status(status, exc)
            return
        entries = {
            str(row["model_id"]): {
                "modelId": str(row["model_id"]),
                "engaged": True,
                "engagedAtUtc": (
                    row["engaged_at"].strftime("%Y-%m-%dT%H:%M:%SZ")
                    if row["engaged_at"] is not None
                    else None
                ),
                "actor": row["actor"],
                "reason": row["reason"],
                "lever": "runtime",
                "store": "registry",
            }
            for row in rows
        }
        with self._lock:
            self._shared = entries
            self._shared_loaded_at = now
            self._shared_status = "ok"
        self._log_status("ok", None)

    # ── the answer the invoke path consults ───────────────────────────

    def blocking_reason(self, model_id: str, now: float | None = None) -> str | None:
        """``None`` = serve; ``kill-switch`` = stopped by either lever;
        ``kill-switch-state-unavailable`` = the shared lever cannot be read
        and the last-known state is too old to trust (fail closed)."""
        current = time.time() if now is None else now
        if model_id in env_kill_switched():
            return "kill-switch"
        with self._lock:
            if model_id in self._local:
                return "kill-switch"
        engine = self._engine_provider()
        if engine is None:
            return None
        self._refresh_shared(engine, current)
        with self._lock:
            if self._shared_status in ("ok", "unprovisioned"):
                return "kill-switch" if model_id in self._shared else None
            fresh_enough = (
                self._shared_loaded_at is not None
                and current - self._shared_loaded_at <= self._max_stale
            )
            if fresh_enough:
                return "kill-switch" if model_id in self._shared else None
            return "kill-switch-state-unavailable"

    def is_engaged(self, model_id: str, now: float | None = None) -> bool:
        return self.blocking_reason(model_id, now) == "kill-switch"

    # ── mutations ─────────────────────────────────────────────────────

    def engage(
        self, model_id: str, *, actor: str, reason: str, now: float | None = None
    ) -> dict[str, Any]:
        current = time.time() if now is None else now
        base = {
            "modelId": model_id,
            "engaged": True,
            "engagedAtUtc": _utc(current),
            "actor": actor,
            "reason": reason[:500],
            "lever": "runtime",
        }
        engine = self._engine_provider()
        if engine is None:
            with self._lock:
                self._local[model_id] = {**base, "store": "process-local"}
            record = {
                **base,
                "store": "process-local",
                "propagation": "this-process-only",
                "replicaLocal": True,
            }
            logger.warning(json.dumps({"event": "kill_switch_engaged", **record}))
            return record
        try:
            with engine.begin() as conn:
                conn.execute(
                    _UPSERT_ENGAGED,
                    {"mid": model_id, "actor": actor, "reason": base["reason"], "now": current},
                )
        except Exception as exc:
            status = shared_state.classify_db_error(exc)
            with self._lock:
                self._local[model_id] = {**base, "store": "process-local"}
            record = {
                **base,
                "store": "registry",
                "storeStatus": status,
                "propagation": "this-replica-only",
                "replicaLocal": True,
            }
            logger.error(
                json.dumps(
                    {
                        "event": "kill_switch_engaged_replica_local",
                        "error": type(exc).__name__,
                        **record,
                    }
                )
            )
            raise KillSwitchStoreError(status, record) from None
        with self._lock:
            self._shared[model_id] = {**base, "store": "registry"}
            self._shared_loaded_at = current
            self._shared_checked_at = current
            self._shared_status = "ok"
        record = {
            **base,
            "store": "registry",
            "propagation": "all-replicas",
            "convergenceSeconds": self._ttl,
            "replicaLocal": False,
        }
        logger.warning(json.dumps({"event": "kill_switch_engaged", **record}))
        return record

    def release(
        self, model_id: str, *, actor: str, reason: str, now: float | None = None
    ) -> dict[str, Any]:
        current = time.time() if now is None else now
        base = {
            "modelId": model_id,
            "engaged": False,
            "releasedAtUtc": _utc(current),
            "actor": actor,
            "reason": reason[:500],
            "lever": "runtime",
            # The env lever cannot be released here; say so rather than pretend.
            "stillEngagedByEnv": model_id in env_kill_switched(),
        }
        engine = self._engine_provider()
        if engine is None:
            with self._lock:
                previous = self._local.pop(model_id, None)
            record = {
                **base,
                "wasEngaged": previous is not None,
                "store": "process-local",
                "propagation": "this-process-only",
                "replicaLocal": True,
            }
            logger.warning(json.dumps({"event": "kill_switch_released", **record}))
            return record
        try:
            with engine.begin() as conn:
                result = conn.execute(
                    _RELEASE,
                    {"mid": model_id, "actor": actor, "reason": base["reason"], "now": current},
                )
                released_shared = result.rowcount == 1
        except Exception as exc:
            status = shared_state.classify_db_error(exc)
            record = {
                **{k: v for k, v in base.items() if k != "engaged"},
                "released": False,
                "store": "registry",
                "storeStatus": status,
                "propagation": "none",
                "replicaLocal": False,
            }
            logger.error(
                json.dumps(
                    {"event": "kill_switch_release_failed", "error": type(exc).__name__, **record}
                )
            )
            raise KillSwitchStoreError(status, record) from None
        with self._lock:
            shared_previous = self._shared.pop(model_id, None)
            local_previous = self._local.pop(model_id, None)
            self._shared_loaded_at = current
            self._shared_checked_at = current
            self._shared_status = "ok"
        record = {
            **base,
            "wasEngaged": released_shared
            or shared_previous is not None
            or local_previous is not None,
            "store": "registry",
            "propagation": "all-replicas",
            "convergenceSeconds": self._ttl,
            "replicaLocal": False,
        }
        logger.warning(json.dumps({"event": "kill_switch_released", **record}))
        return record

    # ── views ─────────────────────────────────────────────────────────

    def snapshot(self, now: float | None = None) -> dict[str, Any]:
        """Both levers, honestly labeled, including the store posture."""
        current = time.time() if now is None else now
        engine = self._engine_provider()
        if engine is not None:
            self._refresh_shared(engine, current)
        with self._lock:
            runtime = [dict(v) for v in self._shared.values()]
            runtime.extend(dict(v) for k, v in self._local.items() if k not in self._shared)
            status = "process-local" if engine is None else self._shared_status
            loaded_at = self._shared_loaded_at
        env = env_kill_switched()
        return {
            "env": sorted(env),
            "runtime": sorted(runtime, key=lambda e: str(e["modelId"])),
            "engagedModels": sorted(env | {str(e["modelId"]) for e in runtime}),
            "store": "process-local" if engine is None else "registry",
            "storeStatus": status,
            "replicaLocal": engine is None,
            "convergenceSeconds": None if engine is None else self._ttl,
            "lastSharedReadUtc": None if loaded_at is None or engine is None else _utc(loaded_at),
        }

    def engaged_models(self, now: float | None = None) -> list[str]:
        return list(self.snapshot(now)["engagedModels"])

    def reset_for_tests(self) -> None:
        with self._lock:
            self._local.clear()
            self._shared.clear()
            self._shared_loaded_at = None
            self._shared_checked_at = None
            self._shared_status = "unknown"
            self._logged_status = None


_DEFAULT = KillSwitchState()


def get_state() -> KillSwitchState:
    return _DEFAULT


def store_kind() -> str:
    return _DEFAULT.store_kind()


def blocking_reason(model_id: str) -> str | None:
    return _DEFAULT.blocking_reason(model_id)


def is_kill_switched(model_id: str) -> bool:
    return _DEFAULT.is_engaged(model_id)


def engage(model_id: str, *, actor: str, reason: str) -> dict[str, Any]:
    return _DEFAULT.engage(model_id, actor=actor, reason=reason)


def release(model_id: str, *, actor: str, reason: str) -> dict[str, Any]:
    return _DEFAULT.release(model_id, actor=actor, reason=reason)


def snapshot() -> dict[str, Any]:
    return _DEFAULT.snapshot()


def engaged_models() -> list[str]:
    return _DEFAULT.engaged_models()


def reset_for_tests() -> None:
    _DEFAULT.reset_for_tests()
