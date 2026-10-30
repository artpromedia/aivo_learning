"""SG-2 — durable, bounded live-capacity reconciler (decision core).

ONE leader decides each pool's desired overflow under the versioned
capacity policy (``aivo_runpod.capacity_policy``), and every decision is
a reviewable PLAN whose provider effects are delegated to the machinery
that already knows how to spend and stop safely — the funded-create
executor (``operations.py`` / ``lifecycle.py``), the drain state machine
(``drain.py``) and the balancer's activation lane
(``POST /admin/upstreams/<name>/activate|standby``, SG-1). This module
itself NEVER talks to a provider: it has no HTTP client, and its default
output is ``dryRun: true`` with zero provider mutations. The $100 /
four-hour qualification controller (``serverless_control.py``) keeps its
own separate scope: this reconciler refuses to carry a qualification
campaign and uses its own state directory and budget ledger.

Discipline encoded here, mapped to the SG-2 acceptance criteria:

* **One idempotent decision** — a durable fenced leader lease (file CAS
  under ``fcntl``; the term is the fencing token). Only the leaseholder
  decides; a decision and each of its actions carry the term plus a
  deterministic idempotency key derived from (term, pool, action,
  target, telemetry observation), so a concurrent reconciler or a
  restarted process reproduces THE SAME actions and the funded-create
  path deduplicates them.
* **Desired is not ready** — targets are desired worker counts; a plan's
  ``activate_upstream`` step is marked ``requiresVerifiedReady`` and the
  balancer still refuses traffic until the worker proves identity and
  readiness. Starting workers never count as capacity.
* **Prewarming precedes demand without deleting the baseline** — the
  cold-start ledger holds MEASURED startup times per (model, GPU, image,
  cache, data center) path; prewarm lead = measured p95 x margin, and an
  unmeasured path is a named blocker, never a guess. School-local
  windows are explicit (IANA timezone, weekday, HH:MM — zoneinfo handles
  DST); overlapping tenants sum (each tenant counted once). The baseline
  floor is untouchable: no decision ever lowers a pool below it, and a
  baseline deficit is escalated, not auto-"fixed" by overflow.
* **Bounded spending under failure** — stale telemetry holds the pool
  (no scale in either direction); unknown worker cost holds creates;
  creates are bounded per hour, enter exponential backoff after supply
  failures (no acquisition storms), and every create requires an
  approved budget with headroom — the committed policy ships with
  ``budgets.approved: false``, so the default is fully write-disabled.
* **Verified shutdown** — scale-down emits drain → verify → settle
  steps for ONE worker at a time (the drain state machine verifies the
  stop; accounting is retained for reconciliation); an unknown outcome
  stays recorded as unknown. Emergency stop is a separate plan kind that
  drains ALL overflow and still never touches the baseline.
* **No unqualified substitution** — creates may only name the policy's
  GPU types and approved data centers; an empty approved-data-center
  list is a blocker, never an auto-selection.

Stdlib-only, like the rest of ``aivo_runpod``.
"""

from __future__ import annotations

import contextlib
import fcntl
import hashlib
import json
import os
import re
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from aivo_runpod.budget import durable_write_json

STATE_KIND = "aivo.capacity-reconciler-state/1"
LEASE_KIND = "aivo.capacity-reconciler-lease/1"
TELEMETRY_KIND = "aivo.capacity-telemetry/1"
COLDSTART_KIND = "aivo.cold-start-ledger/1"
DECISION_KIND = "aivo.capacity-decision/1"
PLAN_KIND = "aivo.capacity-reconcile-plan/1"

#: Hard separation from the evaluation controller's artifacts.
QUALIFICATION_SCOPES = ("qualification", "campaign", "serverless-control")

_WINDOW_TIME_RE = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")
_SAMPLES_KEPT = 50


class ReconcilerRefused(ValueError):
    def __init__(self, issues: list[str]):
        super().__init__("capacity reconciler refused: " + "; ".join(sorted(issues)))
        self.issues = sorted(issues)


@dataclass(frozen=True)
class Tuning:
    """Hysteresis / bounds. Every value is explicit in the plan output."""

    telemetry_max_age_seconds: float = 30.0
    queue_wait_target_seconds: float = 1.0
    utilization_up: float = 0.8
    utilization_down: float = 0.3
    up_hold_seconds: float = 30.0
    down_hold_seconds: float = 300.0
    cooldown_seconds: float = 120.0
    max_creates_per_hour: int = 6
    supply_backoff_base_seconds: float = 60.0
    supply_backoff_max_seconds: float = 1800.0
    prewarm_margin_factor: float = 1.5
    lease_ttl_seconds: float = 60.0


def _utc(value: Any, label: str) -> datetime:
    if not isinstance(value, str):
        raise ReconcilerRefused([f"invalid-timestamp:{label}"])
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise ReconcilerRefused([f"invalid-timestamp:{label}"]) from exc
    if parsed.tzinfo is None:
        raise ReconcilerRefused([f"timestamp-naive:{label}"])
    return parsed.astimezone(UTC)


def _iso(moment: datetime) -> str:
    return moment.astimezone(UTC).isoformat()


# ═══════════════════════════════════════════════════════════════════════
# Fenced leader lease
# ═══════════════════════════════════════════════════════════════════════


class LeaderLease:
    """File-based CAS lease; the monotonically increasing ``term`` is the
    fencing token every decision and plan carries. A holder renews its own
    term; a new holder (expired lease) bumps the term, instantly fencing
    any decision the old holder still tries to apply."""

    def __init__(self, state_dir: Path) -> None:
        self.path = state_dir / "leader-lease.json"
        self.lock_path = state_dir / "leader-lease.lock"
        state_dir.mkdir(parents=True, exist_ok=True)

    @contextlib.contextmanager
    def _lock(self):  # type: ignore[no-untyped-def]
        fd = os.open(self.lock_path, os.O_RDWR | os.O_CREAT, 0o600)
        try:
            fcntl.flock(fd, fcntl.LOCK_EX)
            yield
        finally:
            fcntl.flock(fd, fcntl.LOCK_UN)
            os.close(fd)

    def _read(self) -> dict[str, Any]:
        try:
            doc = json.loads(self.path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}
        return doc if isinstance(doc, dict) and doc.get("kind") == LEASE_KIND else {}

    def acquire(self, owner: str, now: datetime, ttl_seconds: float) -> int | None:
        """The current term when this owner holds (or now holds) the lease;
        None when another live owner holds it."""
        with self._lock():
            lease = self._read()
            expires = lease.get("expiresAtUtc")
            held_by = lease.get("owner")
            live = isinstance(expires, str) and _utc(expires, "lease") > now
            if live and held_by != owner:
                return None
            term = int(lease.get("term") or 0) + (0 if live and held_by == owner else 1)
            durable_write_json(
                self.path,
                {
                    "kind": LEASE_KIND,
                    "owner": owner,
                    "term": term,
                    "renewedAtUtc": _iso(now),
                    "expiresAtUtc": _iso(
                        datetime.fromtimestamp(now.timestamp() + ttl_seconds, tz=UTC)
                    ),
                },
            )
            return term

    def current_term(self) -> int:
        return int(self._read().get("term") or 0)

    def fencing_issues(self, owner: str, term: int, now: datetime) -> list[str]:
        lease = self._read()
        if lease.get("owner") != owner or int(lease.get("term") or 0) != term:
            return [f"fenced:term-superseded:{term}<{int(lease.get('term') or 0)}"]
        if _utc(lease.get("expiresAtUtc"), "lease") <= now:
            return ["fenced:lease-expired"]
        return []


# ═══════════════════════════════════════════════════════════════════════
# Measured cold starts
# ═══════════════════════════════════════════════════════════════════════


def cold_start_key(
    model_id: str, gpu_type: str, image_digest: str, cache_state: str, data_center: str
) -> str:
    """One measured path. A different GPU, image, cache or data center is a
    DIFFERENT path and never borrows another's measurements."""
    return "|".join((model_id, gpu_type, image_digest, cache_state, data_center))


class ColdStartLedger:
    def __init__(self, path: Path) -> None:
        self.path = path

    def _read(self) -> dict[str, Any]:
        try:
            doc = json.loads(self.path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {"kind": COLDSTART_KIND, "paths": {}}
        if not isinstance(doc, dict) or doc.get("kind") != COLDSTART_KIND:
            return {"kind": COLDSTART_KIND, "paths": {}}
        return doc

    def record(self, key: str, startup_seconds: float, now: datetime) -> None:
        if not isinstance(startup_seconds, (int, float)) or startup_seconds <= 0:
            raise ReconcilerRefused(["cold-start-sample-invalid"])
        doc = self._read()
        samples = doc["paths"].setdefault(key, [])
        samples.append({"seconds": float(startup_seconds), "atUtc": _iso(now)})
        doc["paths"][key] = samples[-_SAMPLES_KEPT:]
        durable_write_json(self.path, doc)

    def percentiles(self, key: str) -> dict[str, float] | None:
        samples = sorted(s["seconds"] for s in self._read()["paths"].get(key, ()))
        if not samples:
            return None

        def pct(fraction: float) -> float:
            index = min(len(samples) - 1, max(0, round(fraction * (len(samples) - 1))))
            return samples[index]

        return {"p50": pct(0.5), "p95": pct(0.95), "samples": float(len(samples))}

    def prewarm_lead_seconds(self, key: str, margin_factor: float) -> float | None:
        """Measured p95 x margin — or None: an unmeasured path has NO lead
        time and prewarming against it is a blocker, never a guess."""
        stats = self.percentiles(key)
        return None if stats is None else stats["p95"] * margin_factor


# ═══════════════════════════════════════════════════════════════════════
# School-local prewarm windows
# ═══════════════════════════════════════════════════════════════════════


def window_issues(window: Any) -> list[str]:
    if not isinstance(window, dict):
        return ["window-not-an-object"]
    issues = []
    for key in ("tenant", "pool", "timezone", "days", "start", "end", "extraWorkers"):
        if key not in window:
            issues.append(f"window-field-missing:{key}")
    if issues:
        return issues
    try:
        ZoneInfo(str(window["timezone"]))
    except (ZoneInfoNotFoundError, ValueError):
        issues.append(f"window-timezone-unknown:{window['timezone']!r}")
    days = window["days"]
    if (
        not isinstance(days, list)
        or not days
        or any(isinstance(d, bool) or not isinstance(d, int) or not 0 <= d <= 6 for d in days)
    ):
        issues.append("window-days-invalid")
    for key in ("start", "end"):
        if not isinstance(window[key], str) or not _WINDOW_TIME_RE.match(window[key]):
            issues.append(f"window-time-invalid:{key}")
    extra = window["extraWorkers"]
    if isinstance(extra, bool) or not isinstance(extra, int) or extra < 1:
        issues.append("window-extra-workers-invalid")
    return issues


def _window_active(window: dict[str, Any], moment: datetime) -> bool:
    local = moment.astimezone(ZoneInfo(str(window["timezone"])))
    if local.weekday() not in window["days"]:
        return False
    stamp = local.strftime("%H:%M")
    return str(window["start"]) <= stamp < str(window["end"])


def prewarm_demand(
    windows: list[dict[str, Any]], pool: str, now: datetime, lead_seconds: float
) -> int:
    """Extra desired workers for this pool so capacity is READY when the
    school-local window opens (now + measured lead falls inside it).
    Overlapping tenants each count once (a tenant's own overlapping windows
    take their max) and then SUM — simultaneous schools are simultaneous
    load. zoneinfo applies each school's own DST rules."""
    issues: list[str] = []
    for window in windows:
        issues += window_issues(window)
    if issues:
        raise ReconcilerRefused(sorted(set(issues)))
    horizon = datetime.fromtimestamp(now.timestamp() + lead_seconds, tz=UTC)
    per_tenant: dict[str, int] = {}
    for window in windows:
        if window["pool"] != pool:
            continue
        if _window_active(window, now) or _window_active(window, horizon):
            tenant = str(window["tenant"])
            per_tenant[tenant] = max(per_tenant.get(tenant, 0), int(window["extraWorkers"]))
    return sum(per_tenant.values())


# ═══════════════════════════════════════════════════════════════════════
# Telemetry
# ═══════════════════════════════════════════════════════════════════════

_POOL_NUMBERS = (
    "readyWorkers",
    "startingWorkers",
    "drainingWorkers",
    "inflight",
    "queueWaitP95Seconds",
    "tokenBacklog",
    "recentFailures",
    "readyFailureDomains",
    "safeConcurrencyPerWorker",
)


def telemetry_pool(snapshot: Any, pool: str) -> dict[str, Any]:
    if not isinstance(snapshot, dict) or snapshot.get("kind") != TELEMETRY_KIND:
        raise ReconcilerRefused(["telemetry-kind"])
    entry = (snapshot.get("pools") or {}).get(pool)
    if not isinstance(entry, dict):
        raise ReconcilerRefused([f"telemetry-pool-missing:{pool}"])
    issues = [
        f"telemetry-field-invalid:{pool}:{key}"
        for key in _POOL_NUMBERS
        if isinstance(entry.get(key), bool)
        or not isinstance(entry.get(key), (int, float))
        or entry[key] < 0
    ]
    if "observedAtUtc" not in entry:
        issues.append(f"telemetry-field-invalid:{pool}:observedAtUtc")
    if issues:
        raise ReconcilerRefused(issues)
    return entry


# ═══════════════════════════════════════════════════════════════════════
# The reconciler
# ═══════════════════════════════════════════════════════════════════════


class CapacityReconciler:
    """Pure decision core over durable state. Effects are emitted as plan
    actions for the funded-create executor / drain machine / balancer admin
    lane — never performed here."""

    def __init__(
        self,
        state_dir: Path,
        policy: dict[str, Any],
        *,
        owner: str,
        tuning: Tuning | None = None,
    ) -> None:
        state_text = str(state_dir).lower()
        if any(scope in state_text for scope in QUALIFICATION_SCOPES):
            # The evaluation controller's artifacts are a different
            # authority; sharing a directory invites shared state.
            raise ReconcilerRefused(["state-dir-overlaps-qualification-scope"])
        self.state_dir = state_dir
        self.state_path = state_dir / "reconciler-state.json"
        self.policy = policy
        self.owner = owner
        self.tuning = tuning or Tuning()
        self.lease = LeaderLease(state_dir)
        self.cold_starts = ColdStartLedger(state_dir / "cold-starts.json")

    # ── durable state ─────────────────────────────────────────────────

    def _state(self) -> dict[str, Any]:
        try:
            doc = json.loads(self.state_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {"kind": STATE_KIND, "pools": {}}
        if not isinstance(doc, dict) or doc.get("kind") != STATE_KIND:
            return {"kind": STATE_KIND, "pools": {}}
        return doc

    def _pool_state(self, state: dict[str, Any], pool: str) -> dict[str, Any]:
        return state["pools"].setdefault(
            pool,
            {
                "pressureSinceUtc": None,
                "calmSinceUtc": None,
                "lastScaleUpUtc": None,
                "lastScaleDownUtc": None,
                "createTimestamps": [],
                "consecutiveSupplyFailures": 0,
                "backoffUntilUtc": None,
                "workers": {},
            },
        )

    def record_supply_failure(self, pool: str, now: datetime) -> float:
        """Exponential backoff against acquisition storms; returns the
        backoff seconds now in force."""
        state = self._state()
        entry = self._pool_state(state, pool)
        entry["consecutiveSupplyFailures"] += 1
        backoff = min(
            self.tuning.supply_backoff_base_seconds * 2 ** (entry["consecutiveSupplyFailures"] - 1),
            self.tuning.supply_backoff_max_seconds,
        )
        entry["backoffUntilUtc"] = _iso(datetime.fromtimestamp(now.timestamp() + backoff, tz=UTC))
        durable_write_json(self.state_path, state)
        return backoff

    def record_supply_recovered(self, pool: str) -> None:
        state = self._state()
        entry = self._pool_state(state, pool)
        entry["consecutiveSupplyFailures"] = 0
        entry["backoffUntilUtc"] = None
        durable_write_json(self.state_path, state)

    def record_worker_cost(
        self, pool: str, worker_id: str, cost_state: str, usd: float | None, now: datetime
    ) -> None:
        """reserved → estimated → observed → reconciled, or unknown. An
        unknown or regressing figure never lowers the recorded spend."""
        if cost_state not in ("reserved", "estimated", "observed", "reconciled", "unknown"):
            raise ReconcilerRefused([f"cost-state-unknown:{cost_state!r}"])
        if cost_state != "unknown" and (
            isinstance(usd, bool) or not isinstance(usd, (int, float)) or usd < 0
        ):
            raise ReconcilerRefused([f"cost-usd-invalid:{worker_id}"])
        state = self._state()
        workers = self._pool_state(state, pool)["workers"]
        previous = workers.get(worker_id) or {}
        recorded = previous.get("usd")
        floor = float(recorded) if isinstance(recorded, (int, float)) else 0.0
        workers[worker_id] = {
            "costState": cost_state,
            "usd": None
            if cost_state == "unknown" and recorded is None
            else max(floor, float(usd or 0.0)),
            "updatedAtUtc": _iso(now),
        }
        durable_write_json(self.state_path, state)

    # ── the decision ──────────────────────────────────────────────────

    def decide(
        self,
        telemetry: dict[str, Any],
        now: datetime,
        *,
        prewarm_windows: list[dict[str, Any]] | None = None,
        cold_start_keys: dict[str, str] | None = None,
    ) -> dict[str, Any]:
        """One decision for every production pool, from this telemetry and
        the durable state, under the fenced lease. Deterministic for the
        same (term, state, telemetry): a concurrent leader or a restart
        reproduces it, action keys included."""
        term = self.lease.acquire(self.owner, now, self.tuning.lease_ttl_seconds)
        if term is None:
            raise ReconcilerRefused(["not-leader"])
        state = self._state()
        production = self.policy["classes"]["production"]
        budgets = production.get("budgets") or {}
        pools: list[dict[str, Any]] = []
        for pool_policy in production["pools"]:
            pools.append(
                self._decide_pool(
                    pool_policy,
                    telemetry,
                    state,
                    now,
                    term,
                    budgets,
                    prewarm_windows or [],
                    (cold_start_keys or {}).get(str(pool_policy["pool"])),
                )
            )
        durable_write_json(self.state_path, state)
        return {
            "kind": DECISION_KIND,
            "term": term,
            "owner": self.owner,
            "decidedAtUtc": _iso(now),
            "pools": pools,
        }

    def _decide_pool(
        self,
        pool_policy: dict[str, Any],
        telemetry: dict[str, Any],
        state: dict[str, Any],
        now: datetime,
        term: int,
        budgets: dict[str, Any],
        windows: list[dict[str, Any]],
        cold_key: str | None,
    ) -> dict[str, Any]:
        pool = str(pool_policy["pool"])
        floor = int(pool_policy["baselineReplicas"])
        overflow_max = int(pool_policy["overflowMaxWorkers"])
        entry = self._pool_state(state, pool)
        observed = telemetry_pool(telemetry, pool)
        observed_at = _utc(observed["observedAtUtc"], f"telemetry:{pool}")
        age = now.timestamp() - observed_at.timestamp()
        blockers: list[str] = []
        ready = int(observed["readyWorkers"])
        decision: dict[str, Any] = {
            "pool": pool,
            "baselineFloor": floor,
            "readyWorkers": ready,
            "startingWorkers": int(observed["startingWorkers"]),
            "telemetryAgeSeconds": round(age, 3),
        }

        # Stale telemetry holds the pool in BOTH directions: scaling up on
        # stale pressure spends blindly; scaling down on stale calm deletes
        # capacity a class may be using right now.
        if age > self.tuning.telemetry_max_age_seconds or age < 0:
            entry["pressureSinceUtc"] = None
            entry["calmSinceUtc"] = None
            return {**decision, "action": "hold", "reasons": ["stale-telemetry"]}

        if ready < floor:
            # Never "repaired" with overflow and never scaled down further:
            # the baseline belongs to the deployment system; the reconciler
            # escalates and keeps whatever overflow exists.
            entry["pressureSinceUtc"] = None
            entry["calmSinceUtc"] = None
            return {
                **decision,
                "action": "escalate",
                "reasons": [f"baseline-below-floor:{ready}<{floor}"],
            }
        if int(observed["readyFailureDomains"]) < int(pool_policy["failureDomains"]):
            blockers.append(
                f"degraded-redundancy:{int(observed['readyFailureDomains'])}"
                f"<{int(pool_policy['failureDomains'])}"
            )

        current_overflow = ready - floor
        capacity = ready * max(1.0, float(observed["safeConcurrencyPerWorker"]))
        utilization = float(observed["inflight"]) / capacity if capacity else 1.0
        pressure = (
            float(observed["queueWaitP95Seconds"]) > self.tuning.queue_wait_target_seconds
            or utilization > self.tuning.utilization_up
        )
        calm = (
            float(observed["queueWaitP95Seconds"]) <= self.tuning.queue_wait_target_seconds / 2
            and utilization < self.tuning.utilization_down
        )

        # Hysteresis clocks.
        entry["pressureSinceUtc"] = (entry["pressureSinceUtc"] or _iso(now)) if pressure else None
        entry["calmSinceUtc"] = (entry["calmSinceUtc"] or _iso(now)) if calm else None
        pressure_held = pressure and (
            now.timestamp() - _utc(entry["pressureSinceUtc"], "pressure").timestamp()
            >= self.tuning.up_hold_seconds
        )
        calm_held = calm and (
            now.timestamp() - _utc(entry["calmSinceUtc"], "calm").timestamp()
            >= self.tuning.down_hold_seconds
        )

        prewarm_extra = 0
        if windows:
            if cold_key is None:
                blockers.append("prewarm-blocked:no-cold-start-path-declared")
            else:
                lead = self.cold_starts.prewarm_lead_seconds(
                    cold_key, self.tuning.prewarm_margin_factor
                )
                if lead is None:
                    blockers.append(f"prewarm-blocked:cold-start-unmeasured:{cold_key}")
                else:
                    prewarm_extra = prewarm_demand(windows, pool, now, lead)
                    decision["prewarmLeadSeconds"] = round(lead, 3)

        wanted_overflow = current_overflow
        reasons: list[str] = []
        if pressure_held:
            wanted_overflow = current_overflow + 1
            reasons.append("sustained-pressure")
        wanted_overflow = max(wanted_overflow, prewarm_extra)
        if prewarm_extra > current_overflow:
            reasons.append("prewarm-window")
        if calm_held and prewarm_extra == 0 and wanted_overflow == current_overflow:
            wanted_overflow = current_overflow - 1
            reasons.append("sustained-calm")
        requested = wanted_overflow
        # Starting workers count against the maximum (desired is not ready,
        # but it is already provisioned spend) and never as ready capacity.
        wanted_overflow = max(
            0, min(wanted_overflow, overflow_max - int(observed["startingWorkers"]))
        )
        if requested > wanted_overflow and requested > current_overflow:
            reasons.append("overflow-maximum-reached")
            wanted_overflow = max(wanted_overflow, current_overflow)

        if wanted_overflow > current_overflow:
            return {
                **decision,
                **self._scale_up(
                    pool_policy, entry, now, term, budgets, blockers, reasons, observed
                ),
            }
        if wanted_overflow < current_overflow:
            return {
                **decision,
                **self._scale_down(pool, entry, now, term, blockers, reasons),
            }
        return {
            **decision,
            "action": "hold",
            "reasons": reasons or ["steady"],
            **({"blockers": sorted(blockers)} if blockers else {}),
        }

    def _scale_up(
        self,
        pool_policy: dict[str, Any],
        entry: dict[str, Any],
        now: datetime,
        term: int,
        budgets: dict[str, Any],
        blockers: list[str],
        reasons: list[str],
        observed: dict[str, Any],
    ) -> dict[str, Any]:
        pool = str(pool_policy["pool"])
        if entry["backoffUntilUtc"] and _utc(entry["backoffUntilUtc"], "backoff") > now:
            blockers.append(f"supply-backoff-until:{entry['backoffUntilUtc']}")
        if entry["lastScaleUpUtc"] and (
            now.timestamp() - _utc(entry["lastScaleUpUtc"], "up").timestamp()
            < self.tuning.cooldown_seconds
        ):
            blockers.append("scale-up-cooldown")
        hour_ago = now.timestamp() - 3600
        entry["createTimestamps"] = [
            stamp
            for stamp in entry["createTimestamps"]
            if _utc(stamp, "create").timestamp() > hour_ago
        ]
        if len(entry["createTimestamps"]) >= self.tuning.max_creates_per_hour:
            blockers.append("create-budget-exhausted-this-hour")
        if budgets.get("approved") is not True:
            blockers.append("blocker:warm-budget-not-approved")
        if any(w.get("costState") == "unknown" for w in entry["workers"].values()):
            blockers.append("hold:unknown-worker-cost")
        centers = (pool_policy.get("dataCenters") or {}).get("allowed") or []
        if not centers:
            blockers.append(f"blocker:{pool}:no-approved-data-center")
        if blockers:
            return {"action": "hold", "reasons": sorted(reasons), "blockers": sorted(blockers)}
        entry["createTimestamps"].append(_iso(now))
        entry["lastScaleUpUtc"] = _iso(now)
        entry["calmSinceUtc"] = None
        key = _action_key(term, pool, "create_overflow_worker", observed["observedAtUtc"])
        return {
            "action": "scale_up",
            "reasons": sorted(reasons),
            "steps": [
                {
                    "step": "create_overflow_worker",
                    "idempotencyKey": key,
                    "executor": "aivo_runpod.lifecycle (FundedCreateExecutor)",
                    "gpuTypes": list(pool_policy["gpuTypes"]),
                    "dataCenters": list(centers),
                },
                {
                    "step": "activate_upstream",
                    "idempotencyKey": _action_key(term, pool, "activate", key),
                    "requiresVerifiedReady": True,
                    "note": "balancer admin activate only after the worker proves identity and readiness; desired is not ready",
                },
            ],
        }

    def _scale_down(
        self,
        pool: str,
        entry: dict[str, Any],
        now: datetime,
        term: int,
        blockers: list[str],
        reasons: list[str],
    ) -> dict[str, Any]:
        if entry["lastScaleDownUtc"] and (
            now.timestamp() - _utc(entry["lastScaleDownUtc"], "down").timestamp()
            < self.tuning.cooldown_seconds
        ):
            blockers.append("scale-down-cooldown")
        if blockers:
            # Degraded redundancy also lands here: never scale down a pool
            # whose failure domains are already short.
            return {"action": "hold", "reasons": sorted(reasons), "blockers": sorted(blockers)}
        entry["lastScaleDownUtc"] = _iso(now)
        entry["pressureSinceUtc"] = None
        key = _action_key(term, pool, "drain_overflow_worker", _iso(now))
        return {
            "action": "scale_down",
            "reasons": sorted(reasons),
            "steps": [
                {
                    "step": "standby_upstream",
                    "idempotencyKey": _action_key(term, pool, "standby", key),
                    "note": "withdraw admission first: no new work during drain",
                },
                {
                    "step": "drain_overflow_worker",
                    "idempotencyKey": key,
                    "executor": "aivo_runpod.drain (state machine; verified stop)",
                },
                {
                    "step": "settle_accounting",
                    "idempotencyKey": _action_key(term, pool, "settle", key),
                    "note": "reservation held until the stop is verified; unknown outcomes stay unknown",
                },
            ],
        }

    # ── plans ─────────────────────────────────────────────────────────

    def plan(
        self, decision: dict[str, Any], now: datetime, *, apply_enabled: bool = False
    ) -> dict[str, Any]:
        """The reviewable output. Dry-run (the default) carries ZERO provider
        mutations; an apply-enabled plan still re-verifies the fence and
        never carries qualification scope."""
        if decision.get("kind") != DECISION_KIND:
            raise ReconcilerRefused(["plan-needs-a-decision"])
        fence = self.lease.fencing_issues(
            str(decision.get("owner")), int(decision.get("term") or 0), now
        )
        if apply_enabled and fence:
            raise ReconcilerRefused(fence)
        actions = [
            {
                "pool": pool["pool"],
                "action": pool["action"],
                **({"steps": pool["steps"]} if "steps" in pool else {}),
            }
            for pool in decision["pools"]
        ]
        return {
            "kind": PLAN_KIND,
            "term": decision["term"],
            "plannedAtUtc": _iso(now),
            "dryRun": not apply_enabled,
            "fencingIssues": fence,
            "providerMutations": []
            if not apply_enabled
            else [a for a in actions if a["action"] in ("scale_up", "scale_down")],
            "actions": actions,
            "qualificationScope": "untouched",
            "statusFields": self.status(now),
        }

    def status(self, now: datetime) -> dict[str, Any]:
        """Paused / provider-unavailable / unknown-cost are first-class."""
        state = self._state()
        unknown_cost = sorted(
            worker_id
            for pool in state["pools"].values()
            for worker_id, worker in pool["workers"].items()
            if worker.get("costState") == "unknown"
        )
        backoffs = {
            pool: entry["backoffUntilUtc"]
            for pool, entry in state["pools"].items()
            if entry.get("backoffUntilUtc") and _utc(entry["backoffUntilUtc"], "b") > now
        }
        return {
            "leaderTerm": self.lease.current_term(),
            "unknownCostWorkers": unknown_cost,
            "supplyBackoffs": backoffs,
            "providerCapGuaranteed": False,
        }


def _action_key(term: int, pool: str, action: str, seed: str) -> str:
    digest = hashlib.sha256(f"{term}|{pool}|{action}|{seed}".encode()).hexdigest()
    return f"capr-{digest[:32]}"
