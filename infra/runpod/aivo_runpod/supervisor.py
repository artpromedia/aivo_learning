"""The durable external supervisor of funded RunPod operations (P09).

The review found that admission accepted a lease FILE — ``watchdog start``
wrote ``lease.json`` and exited — as proof that a controller would stop a
paid Pod. This supervisor is the accountable owner instead:

  * it runs as a resident loop on an operator host / service account,
    NEVER inside the GPU worker (refuses when ``RUNPOD_POD_ID`` is set) and
    never inside the dispatch job that requests the create (the executor
    refuses an acknowledgment from its own process on the real lane);
  * it REGISTERS in ``<state-dir>/supervisor.json`` with a generation
    number (a fencing token) and heartbeats every tick. A restarted
    supervisor takes over only when the previous heartbeat is stale (or
    with an explicit ``takeover``); a superseded generation is fenced — every
    write it attempts afterwards is refused (:class:`SupervisorFenced`);
  * it ACKNOWLEDGES each intent — exact operation, configuration and spec
    digests, limits, budget reservation and fixed shutdown deadline — only
    after re-reading the reservation in the ledger and proving it can
    observe the provider. The executor sends nothing without that ack
    from the live owner;
  * every tick it owns what the executor cannot: reconciliation after an
    executor died or a dispatch was cancelled (it never re-sends a create),
    verification, conservative spend accrual (monotonic, anchored on the
    earliest send / provider ``createdAt``), deadline / spend / crash /
    price-drift / missing / idle breaches, compensating stop(/delete),
    verified settlement, and an ORPHAN scan: any Pod carrying one of this
    store's tags that no operation accounts for is quarantined, stopped and
    settled under a budget record (the same one when its intent is open).
    Network volumes are never mutated and are re-verified present;
  * deadline, spend-cap, operator-shutdown and idle breaches are decided
    from the DURABLE record and enforced (stop by the recorded id) whether
    or not the provider can be read; only verification needs a read;
  * unresolved items (a shutdown that is not verified, an unknown create
    outcome, an orphan, an unreadable Pod, an over-cap ledger) are written
    to ``<state-dir>/alerts.json`` with BOUNDED identifiers (operation id,
    ``pod#<sha256 prefix>``, reservation id) and the required action; the
    operator gate (:func:`operator_alerts`) re-derives them from the durable
    state at read time, so a dead owner never leaves a stale "ok".

Stdlib-only; the provider is any :class:`RunPodClient`.
"""

from __future__ import annotations

import contextlib
import hashlib
import time
import uuid
from collections.abc import Callable
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

from aivo_runpod import operations as _operations
from aivo_runpod.budget import BudgetLedger, BudgetRefused
from aivo_runpod.client import RunPodClient, RunPodUnavailable
from aivo_runpod.operations import (
    ALERTS_KIND,
    CLOSED_STATES,
    OPERATION_KIND,
    POTENTIALLY_ALLOCATED,
    STOPPED_STATUSES,
    SUPERVISOR_KIND,
    Clock,
    OperationConflict,
    OperationController,
    OperationPolicy,
    OperationStore,
    SupervisorFenced,
    _bound_pod_ids,
    _history,
    _pod_facts,
    _tag,
    ack_digest,
    conservative_spend,
    executor_live,
    fmt,
    ledger_identity,
    local_identity,
    parse_ts,
    pod_ref,
    resolve_abandoned_sends,
    supervisor_live,
)

SUPERVISOR_MODES: tuple[str, ...] = ("resident", "one-shot", "inline-rehearsal")
ALERT_ACTION_MAX = 400
#: A serving operation's next reservation horizon is reserved this long
#: before its current deadline (never after it).
SERVING_RENEWAL_LEAD_SECONDS = 3600.0


class SupervisorConflict(RuntimeError):
    """Another live supervisor owns this state directory."""


def _alert_id(*parts: str) -> str:
    return hashlib.sha256("|".join(parts).encode("utf-8")).hexdigest()[:12]


class Supervisor(OperationController):
    """One state directory, one live owner, every open operation."""

    actor = "supervisor"

    def __init__(
        self,
        store: OperationStore,
        client: RunPodClient,
        ledger: BudgetLedger,
        *,
        lane: str = "real",
        mode: str = "resident",
        policy: OperationPolicy | None = None,
        clock: Clock | None = None,
        identity: dict[str, Any] | None = None,
        activity_dir: Path | None = None,
        delete_after_stop: bool = False,
    ) -> None:
        super().__init__(store, client, ledger, policy=policy, clock=clock)
        if mode not in SUPERVISOR_MODES:
            raise ValueError(f"unknown-supervisor-mode:{mode}")
        if lane not in ("real", "rehearsal"):
            raise ValueError(f"unknown-lane:{lane}")
        if lane == "rehearsal" and getattr(client, "pods", None) is None:
            raise ValueError("rehearsal-lane-needs-the-in-memory-plane")
        if mode == "inline-rehearsal" and lane != "rehearsal":
            raise ValueError("inline-rehearsal-supervisor-is-rehearsal-only")
        self.lane = lane
        self.mode = mode
        self.identity = dict(identity or local_identity())
        self.supervisor_id = uuid.uuid4().hex
        self.generation: int | None = None
        self.activity_dir = Path(activity_dir) if activity_dir else None
        self.delete_after_stop = delete_after_stop

    # ── ownership ────────────────────────────────────────────────────

    def register(self, *, takeover: bool = False) -> dict[str, Any]:
        """Become THE owner of this state directory (generation + 1).
        A live owner is displaced only with ``takeover=True``; a stale one
        (crashed, heartbeat past its TTL) is taken over automatically."""
        now = self.clock()
        with self.store.lock():
            current = self.store.supervisor()
            if (
                current is not None
                and supervisor_live(current, now)
                and current.get("supervisorId") != self.supervisor_id
                and not takeover
            ):
                raise SupervisorConflict(
                    f"supervisor-already-active:generation-{current.get('generation')} "
                    f"(heartbeat {current.get('heartbeatAt')}): one live owner per state "
                    "directory — pass --takeover only after confirming it is gone"
                )
            generation = int((current or {}).get("generation") or 0) + 1
            takeovers = list((current or {}).get("takeovers") or [])
            if current is not None:
                takeovers.append(
                    {
                        "at": fmt(now),
                        "fromGeneration": current.get("generation"),
                        "previousHeartbeatAt": current.get("heartbeatAt"),
                        "previousWasLive": supervisor_live(current, now),
                        "previousStoppedAt": current.get("stoppedAt"),
                    }
                )
            doc = {
                "kind": SUPERVISOR_KIND,
                "supervisorId": self.supervisor_id,
                "generation": generation,
                "mode": self.mode,
                "lane": self.lane,
                "host": self.identity.get("host"),
                "pid": self.identity.get("pid"),
                "ledger": ledger_identity(self.ledger),
                "startedAt": fmt(now),
                "heartbeatAt": fmt(now),
                "ttlSeconds": self.policy.supervisor_ttl_seconds,
                "stoppedAt": None,
                "takeovers": takeovers[-20:],
            }
            self.store.write_supervisor(doc)
        self.generation = generation
        return doc

    def _fence(self) -> dict[str, Any]:
        current = self.store.supervisor()
        if (
            self.generation is None
            or current is None
            or current.get("supervisorId") != self.supervisor_id
            or current.get("generation") != self.generation
        ):
            raise SupervisorFenced(
                f"supervisor-fenced: generation {self.generation} no longer owns "
                f"{self.store.root} (current {current.get('generation') if current else None})"
            )
        return current

    def _guard(self, op: dict[str, Any]) -> None:
        # runs INSIDE the store lock of every supervisor write
        self._fence()

    def heartbeat(self) -> None:
        now = self.clock()
        with self.store.lock():
            current = self._fence()
            if current.get("stoppedAt"):
                raise SupervisorFenced("supervisor-stopped")
            current["heartbeatAt"] = fmt(now)
            self.store.write_supervisor(current)

    def stop(self, reason: str = "stopped") -> None:
        """Leave ownership explicitly. Open operations stay durable; an
        alert says they are unsupervised until a supervisor restarts."""
        now = self.clock()
        try:
            with self.store.lock():
                current = self._fence()
                current["stoppedAt"] = fmt(now)
                current["stopReason"] = reason
                self.store.write_supervisor(current)
        except SupervisorFenced:
            return  # a newer owner speaks for the directory now
        self.store.write_alerts(self._alerts(now), now)

    # ── the tick ─────────────────────────────────────────────────────

    def tick(self) -> dict[str, Any]:
        if self.generation is None:
            self.register()
        self.heartbeat()
        now = self.clock()
        report: dict[str, Any] = {
            "kind": "runpod-supervisor-tick",
            "at": fmt(now),
            "generation": self.generation,
            "operations": [],
            "orphans": [],
            "errors": [],
        }
        for op in self.store.open_operations():
            if op.get("lane") != self.lane:
                continue
            op_id = str(op["operationId"])
            try:
                outcome = self._process(op_id)
            except SupervisorFenced:
                raise
            except (OperationConflict, RunPodUnavailable, BudgetRefused, ValueError) as exc:
                outcome = f"error:{type(exc).__name__}:{str(exc)[:160]}"
                report["errors"].append({"operationId": op_id, "error": outcome})
            report["operations"].append({"operationId": op_id, "outcome": outcome})
            # a tick over many slow provider calls must not let this owner's
            # heartbeat (and so every acknowledgment) lapse mid-pass
            self.heartbeat()
        try:
            report["orphans"] = self._orphan_scan()
        except RunPodUnavailable as exc:
            report["errors"].append({"orphanScan": type(exc).__name__})
        alerts = self._alerts(now)
        self.store.write_alerts(alerts, now)
        report["unresolvedAlerts"] = len(alerts)
        return report

    def run(
        self,
        interval_seconds: float,
        max_ticks: int | None = None,
        sleep: Callable[[float], None] = time.sleep,
    ) -> dict[str, Any]:
        """The resident loop. Exits on fencing (a newer owner), on
        ``max_ticks`` (tests / bounded drills) or on KeyboardInterrupt —
        and says so in the state and the alerts."""
        if self.generation is None:
            self.register()
        with self.store.lock():
            # recorded so a reader can tell a stale alerts file from one
            # merely between two ticks (see operator_alerts)
            current = self._fence()
            current["intervalSeconds"] = float(interval_seconds)
            self.store.write_supervisor(current)
        last: dict[str, Any] = {"kind": "runpod-supervisor-tick", "operations": []}
        ticks = 0
        try:
            while max_ticks is None or ticks < max_ticks:
                last = self.tick()
                ticks += 1
                if max_ticks is not None and ticks >= max_ticks:
                    break
                sleep(interval_seconds)
        except SupervisorFenced as exc:
            last = {**last, "fenced": str(exc)}
            return last
        except KeyboardInterrupt:
            self.stop("interrupted")
            raise
        self.stop("max-ticks" if max_ticks is not None else "loop-exit")
        return last

    # ── per operation ────────────────────────────────────────────────

    def _process(self, op_id: str) -> str:
        """Drive one operation as far as this pass can (reconciled → stop →
        verified → settled in one tick when the provider cooperates);
        bounded, and stops as soon as a step makes no progress."""
        outcomes: list[str] = []
        for _ in range(5):
            before = (self.store.read(op_id) or {}).get("state")
            outcomes.append(self._process_once(op_id))
            after = (self.store.read(op_id) or {}).get("state")
            if after == before or after in CLOSED_STATES:
                break
        return outcomes[-1]

    def _process_once(self, op_id: str) -> str:
        now = self.clock()
        op = self.store.read(op_id)
        if op is None or op.get("state") in CLOSED_STATES:
            return "closed"
        state = str(op["state"])
        active_executor = executor_live(op, now)
        if state in ("intent-recorded", "acknowledged"):
            return self._pre_send(op, active_executor, now)
        if active_executor and state in (
            "create-in-flight",
            "reconcile-pending",
            "created-unverified",
            "quarantined",
            "shutdown-pending",
        ):
            return "executor-owns"
        if state in ("create-in-flight", "reconcile-pending"):
            try:
                self._mark_executor_lost(op_id)
            except OperationConflict as exc:
                if str(exc) == "executor-live":
                    return "executor-owns"
                raise
            step = self.reconcile_step(op_id)
            if step.detail == "absent-verified":
                self.close_not_created(
                    op_id,
                    "absent-verified",
                    "supervisor-reconciled: the executor is gone; absence verified over the "
                    "visibility window (the supervisor never re-sends a create)",
                )
                return "closed-not-created"
            if step.detail == "found":
                self.accrue(op_id)
            return f"reconcile:{step.detail}"
        if state == "created-unverified":
            self.accrue(op_id)
            reason = "dispatch-cancelled" if op.get("cancelRequested") else "executor-lost"
            # an allocation whose dispatcher vanished before admission
            # completed is not wanted: stop it under the same budget record
            self.request_shutdown(op_id, f"{reason}-before-verification")
            return self._shutdown(op_id, delete=True)
        if state == "running":
            return self._watch(op_id, now)
        if state in ("quarantined", "shutdown-pending"):
            if state == "quarantined":
                self.request_shutdown(op_id, "quarantine")
            self.accrue(op_id)
            reason = str((op.get("shutdown") or {}).get("reason") or "quarantine")
            delete = self.delete_after_stop or not reason.startswith(
                ("deadline", "spend", "idle", "crash", "operator", "missing")
            )
            return self._shutdown(op_id, delete=delete)
        if state == "stopped-verified":
            self.settle(op_id)
            return "settled"
        return f"unhandled:{state}"

    def _pre_send(self, op: dict[str, Any], active_executor: bool, now: datetime) -> str:
        op_id = str(op["operationId"])
        sent = [a for a in op.get("attempts") or [] if a.get("outcome") != "not-sent"]
        expired = now >= (parse_ts(op.get("admissionExpiresAt")) or now) or now >= (
            parse_ts(op.get("shutdownDeadline")) or now
        )
        if op.get("cancelRequested") or (expired and not active_executor):
            verdict = "absent-verified" if sent else "never-attempted"
            self.close_not_created(
                op_id,
                verdict,
                "cancelled-before-send" if op.get("cancelRequested") else "admission-expired",
            )
            return "closed-not-attempted" if not sent else "closed-not-created"
        if self.mode == "one-shot":
            # a one-pass owner will not be here to stop the Pod: it never acks
            return "awaiting-resident-owner"
        return self._acknowledge(op, now)

    def _acknowledge(self, op: dict[str, Any], now: datetime) -> str:
        op_id = str(op["operationId"])
        ack = op.get("supervisorAck") or {}
        if (
            ack.get("supervisorId") == self.supervisor_id
            and ack.get("supervisorGeneration") == self.generation
        ):
            return "acknowledged"
        problems: list[str] = []
        budget = op.get("budget") or {}
        if budget.get("ledger") != ledger_identity(self.ledger):
            problems.append("ledger-mismatch: this supervisor does not own that budget")
        reservation = None
        if budget.get("reservationId"):
            reservation = self.ledger.get(str(budget["reservationId"]))
        if reservation is None:
            problems.append("reservation-missing")
        elif (
            reservation.status != "reserved"
            or reservation.operation_id != op_id
            or abs(float(reservation.estimated_usd) - float(budget.get("estimatedUsd") or 0)) > 1e-6
        ):
            problems.append("reservation-does-not-match-the-intent")
        deadline = parse_ts(op.get("shutdownDeadline"))
        if deadline is None or deadline <= now:
            problems.append("shutdown-deadline-not-in-the-future")
        try:
            # the owner must be able to OBSERVE (and so stop) this Pod
            self.client.list_pods(str((op.get("intent") or {}).get("name") or ""))
        except RunPodUnavailable as exc:
            problems.append(f"provider-unobservable:{type(exc).__name__}")

        def fn(current: dict[str, Any]) -> None:
            if problems:
                current["ackBlocked"] = {"at": fmt(now), "problems": problems}
                return
            assert self.generation is not None
            current["supervisorAck"] = {
                "supervisorId": self.supervisor_id,
                "supervisorGeneration": self.generation,
                "ackAt": fmt(now),
                "ackDigest": ack_digest(current, self.supervisor_id, self.generation),
                "shutdownDeadline": current.get("shutdownDeadline"),
                "reservationId": (current.get("budget") or {}).get("reservationId"),
                "estimatedUsd": (current.get("budget") or {}).get("estimatedUsd"),
            }
            current.pop("ackBlocked", None)
            if current.get("state") == "intent-recorded":
                current["state"] = "acknowledged"

        self._mutate(op_id, fn)
        return "ack-blocked:" + ",".join(problems) if problems else "acknowledged"

    def _mark_executor_lost(self, op_id: str) -> None:
        now = self.clock()

        def fn(op: dict[str, Any]) -> None:
            if executor_live(op, now):
                # re-checked under the lock: a live executor (heartbeating, or
                # still inside its bounded create call) is never displaced
                raise OperationConflict("executor-live")
            if not op.get("executorLost"):
                op["executorLost"] = {
                    "at": fmt(now),
                    "lastHeartbeatAt": (op.get("executor") or {}).get("heartbeatAt"),
                    "cancelled": bool(op.get("cancelRequested")),
                }
            # a send the executor never resolved: potentially applied, and
            # anchored at the end of its bounded call / its claim's expiry
            resolve_abandoned_sends(op, now, "executor-lost-during-send")

        self._mutate(op_id, fn)

    def _shutdown(self, op_id: str, *, delete: bool) -> str:
        step = self.shutdown_step(op_id, delete=delete)
        if step.state == "stopped-verified":
            self.settle(op_id)
            return "settled"
        return "shutdown-pending"

    def _watch(self, op_id: str, now: datetime) -> str:
        """One enforcement pass over a RUNNING operation. The deadline, the
        spend cap, an operator/dispatch shutdown and idleness are decided
        from the DURABLE record (plus the activity file) and enforced whether
        or not the provider can be read — an unreadable provider is never a
        reason to let a Pod outrun its limits; the stop is then sent by the
        recorded id and verified once a read succeeds. Missing / exited /
        crashed / price drift need a successful read. A serving horizon is
        only extended after a successful, breach-free read."""
        op = self.store.read(op_id)
        assert op is not None
        pod_id = str((op.get("pod") or {}).get("id") or "")
        record: dict[str, Any] | None = None
        read_error: str | None = None
        try:
            record = self.client.get_pod(pod_id)
        except RunPodUnavailable as exc:
            read_error = type(exc).__name__

        def observed(current: dict[str, Any]) -> None:
            if read_error is not None:
                previous = dict(current.get("lastObservationError") or {})
                current["lastObservationError"] = {
                    "since": previous.get("since") or fmt(now),
                    "at": fmt(now),
                    "error": read_error,
                    "consecutive": int(previous.get("consecutive") or 0) + 1,
                }
                return
            if record is not None:
                current["pod"] = {**(current.get("pod") or {}), **_pod_facts(record)}
            current.pop("lastObservationError", None)

        self._mutate(op_id, observed)
        op = self.accrue(op_id)
        breaches: list[str] = []
        limits = op.get("limits") or {}
        if read_error is None:
            status = str((record or {}).get("status") or "").upper()
            desired = str((record or {}).get("desiredStatus") or "")
            if record is None:
                breaches.append("missing")
            elif desired in STOPPED_STATUSES:
                breaches.append("worker-exited")
            elif status in ("FAILED", "ERROR"):
                breaches.append("crash")
            cost = (record or {}).get("costPerHr")
            ceiling = float(limits.get("costCeilingUsdPerHour") or 0.0)
            if (
                isinstance(cost, (int, float))
                and not isinstance(cost, bool)
                and float(cost) > ceiling
            ):
                breaches.append("price-drift")
        max_spend = float(limits.get("maxTotalSpendUsd") or 0.0)
        accrued = float((op.get("spend") or {}).get("accruedUsd") or 0.0)
        if max_spend > 0 and accrued >= max_spend:
            breaches.append("spend")
        if op.get("cancelRequested"):
            breaches.append("operator-shutdown")
        idle = self._idle_breach(op, now)
        if idle:
            breaches.append("idle")
        if not breaches and read_error is None:
            # only a healthy, compliant, OBSERVED serving Pod earns another
            # funded horizon
            op = self._maybe_extend_serving(op, now)
        deadline = parse_ts(op.get("shutdownDeadline"))
        if deadline is not None and now >= deadline:
            breaches.append("deadline")
        if op.get("orphans"):
            self._stop_orphans(op_id)
        if not breaches:
            return "watching" if read_error is None else f"observe-failed:{read_error}"

        def record_breach(current: dict[str, Any]) -> None:
            current["breaches"] = [{"kind": b, "at": fmt(now)} for b in breaches]

        self._mutate(op_id, record_breach)
        self.request_shutdown(op_id, ",".join(breaches))
        # a drifted price or a vanished record is compensated like a
        # quarantine (stop + delete); a deadline/spend/idle/crash stop keeps
        # the stopped Pod for evidence unless the policy says delete
        delete = self.delete_after_stop or bool({"price-drift", "missing"} & set(breaches))
        return self._shutdown(op_id, delete=delete)

    def _maybe_extend_serving(self, op: dict[str, Any], now: datetime) -> dict[str, Any]:
        """A SERVING operation (no maxRunHours) is funded one reservation
        horizon at a time: within the renewal lead of its deadline the owner
        reserves ANOTHER horizon under the aggregate cap and only then moves
        the deadline (recorded as an extension). A training operation's
        deadline is its maxRunHours and never moves. Refused past the cap →
        the deadline stands, an alert says so, and the Pod is stopped at it."""
        limits = op.get("limits") or {}
        intent = op.get("intent") or {}
        if intent.get("workload") != "inference" or float(limits.get("maxRunHours") or 0) > 0:
            return op
        deadline = parse_ts(op.get("shutdownDeadline"))
        if deadline is None or now < deadline - timedelta(seconds=SERVING_RENEWAL_LEAD_SECONDS):
            return op
        hours = float(limits.get("reservationHours") or 0.0)
        rate = float(limits.get("costCeilingUsdPerHour") or 0.0)
        reservation_id = str((op.get("budget") or {}).get("reservationId") or "")
        if hours <= 0 or rate <= 0 or not reservation_id:
            return op
        add = round(rate * hours, 6)
        try:
            self.ledger.extend(reservation_id, add, hours, "serving-horizon-renewal")
        except BudgetRefused as exc:
            refusal = str(exc)[:200]

            def note(current: dict[str, Any]) -> None:
                current["extensionRefused"] = {"at": fmt(now), "detail": refusal}

            return self._mutate(str(op["operationId"]), note)

        def extend(current: dict[str, Any]) -> None:
            old = parse_ts(current.get("shutdownDeadline")) or now
            current["shutdownDeadline"] = fmt(old + timedelta(hours=hours))
            budget = dict(current.get("budget") or {})
            budget["estimatedUsd"] = round(float(budget.get("estimatedUsd") or 0.0) + add, 6)
            current["budget"] = budget
            rows = list(current.get("extensions") or [])
            rows.append(
                {"at": fmt(now), "addUsd": add, "addHours": hours, "from": fmt(old),
                 "to": current["shutdownDeadline"], "by": self.supervisor_id}
            )  # fmt: skip
            current["extensions"] = rows[-50:]
            current.pop("extensionRefused", None)

        return self._mutate(str(op["operationId"]), extend)

    def _idle_breach(self, op: dict[str, Any], now: datetime) -> bool:
        minutes = int((op.get("limits") or {}).get("idleShutdownMinutes") or 0)
        if minutes <= 0 or self.activity_dir is None:
            return False
        path = self.activity_dir / f"{op.get('deployment')}.json"
        if not path.is_file():
            return False
        from aivo_runpod.watchdog import read_last_activity

        last = read_last_activity(path)
        since = parse_ts((op.get("spend") or {}).get("since")) or now
        reference = max(last, since) if last is not None else since
        return (now - reference) >= timedelta(minutes=minutes)

    def _stop_orphans(self, op_id: str) -> None:
        """A duplicate allocation behind a RUNNING operation: stop + delete
        the orphan(s) only; the primary keeps serving under its limits."""
        op = self.store.read(op_id) or {}
        for orphan in op.get("orphans") or []:
            if orphan.get("state") == "stopped-verified" or not orphan.get("id"):
                continue
            pod_id = str(orphan["id"])
            row: dict[str, Any] = {"at": fmt(self.clock()), "ref": pod_ref(pod_id)}
            for action, call in (
                ("stop", self.client.stop_pod),
                ("delete", self.client.delete_pod),
            ):
                try:
                    call(pod_id)
                    row[action] = "ok"
                except RunPodUnavailable as exc:
                    row[action] = f"failed:{type(exc).__name__}"
            try:
                after = self.client.get_pod(pod_id)
                verified = row.get("delete") == "ok" and (
                    after is None or str(after.get("desiredStatus")) in STOPPED_STATUSES
                )
            except RunPodUnavailable:
                verified = False
            self._record_orphan_attempt(op_id, pod_id, row, verified)

    def _record_orphan_attempt(
        self, op_id: str, pod_id: str, row: dict[str, Any], verified: bool
    ) -> None:
        def fn(current: dict[str, Any]) -> None:
            for entry in current.get("orphans") or []:
                if str(entry.get("id")) == pod_id:
                    attempts = [*list(entry.get("shutdownAttempts") or []), row]
                    entry["shutdownAttempts"] = attempts[-10:]
                    if verified:
                        entry["state"] = "stopped-verified"
                        entry["stoppedAt"] = row.get("at")

        self._mutate(op_id, fn)

    # ── orphans ──────────────────────────────────────────────────────

    def _orphan_scan(self) -> list[dict[str, Any]]:
        ops = [op for op in self.store.all() if op.get("lane") == self.lane]
        names = sorted({str((op.get("intent") or {}).get("name") or "") for op in ops} - {""})
        keys = {str(op.get("idempotencyKey")) for op in ops}
        found: list[dict[str, Any]] = []
        for name in names:
            pods = self.client.list_pods(name)
            bound = _bound_pod_ids(self.store)
            for pod in pods:
                pod_id = str(pod.get("id") or "")
                if not pod_id or pod_id in bound or str(pod.get("name") or "") != name:
                    continue
                if str(pod.get("desiredStatus") or "") == "TERMINATED":
                    continue
                key = _tag(pod)
                if key not in keys:
                    found.append(
                        {"podRef": pod_ref(pod_id), "deployment": name, "action": "alert-only"}
                    )
                    self._unmanaged(pod_id, name)
                    continue
                found.append(self._adopt_orphan(pod, str(key)))
        return found

    def _unmanaged(self, pod_id: str, name: str) -> None:
        now = self.clock()
        path = self.store.root / "unmanaged.json"
        with self.store.lock():
            import json

            doc: dict[str, Any] = {}
            if path.is_file():
                with contextlib.suppress(ValueError):
                    doc = json.loads(path.read_text(encoding="utf-8"))
            rows = dict(doc.get("pods") or {})
            rows[pod_ref(pod_id) or "?"] = {"deployment": name, "lastSeenAt": fmt(now)}
            from aivo_runpod.budget import durable_write_json

            durable_write_json(path, {"kind": "runpod-unmanaged-pods/1", "pods": rows})

    def _adopt_orphan(self, pod: dict[str, Any], key: str) -> dict[str, Any]:
        """A tagged Pod no operation accounts for. Behind an open intent
        that already SENT a create it is that intent's duplicate: recorded
        as its orphan (same reservation). Otherwise it gets its own
        quarantined operation with a budget record forced past the cap if
        need be — spend that is happening is never left unrecorded."""
        now = self.clock()
        pod_id = str(pod["id"])
        open_op = self.store.open_for_key(key)
        if open_op is not None and open_op.get("state") in (
            "intent-recorded",
            "acknowledged",
            "create-in-flight",
            "reconcile-pending",
        ):
            # a Pod carrying the tag of an intent whose create outcome is
            # still being reconciled IS that reconciliation's candidate (or,
            # before any send, will be adopted by the transport's lookup) —
            # never an orphan to stop behind the reconciler's back
            return {"podRef": pod_ref(pod_id), "operationId": open_op["operationId"],
                    "action": "left-to-reconciliation"}  # fmt: skip
        if open_op is not None and [
            a for a in open_op.get("attempts") or [] if a.get("outcome") != "not-sent"
        ]:
            op_id = str(open_op["operationId"])

            def fn(current: dict[str, Any]) -> None:
                current.setdefault("orphans", []).append(
                    {**_pod_facts(pod), "detectedAt": fmt(now), "state": "detected"}
                )

            op = self._mutate(op_id, fn)
            reservation_id = (op.get("budget") or {}).get("reservationId")
            if reservation_id:
                with contextlib.suppress(BudgetRefused):
                    self.ledger.attach_pod(str(reservation_id), pod_id)
            if op.get("state") == "running":
                # a duplicate beside a verified Pod: stop it NOW, not next tick
                self._stop_orphans(op_id)
            return {"podRef": pod_ref(pod_id), "operationId": op_id, "action": "orphan-of-intent"}
        template = next(
            (
                op
                for op in sorted(
                    self.store.all(), key=lambda o: int(o.get("generation") or 0), reverse=True
                )
                if op.get("idempotencyKey") == key
            ),
            None,
        )
        intent = dict((template or {}).get("intent") or {})
        intent.update({"name": pod.get("name"), "idempotencyKey": key})
        ceiling = float(intent.get("costCeilingUsdPerHour") or pod.get("costPerHr") or 0.0)
        op_id = "op-orphan-" + hashlib.sha256(pod_id.encode("utf-8")).hexdigest()[:16]
        created = parse_ts(pod.get("createdAt")) or now
        hours = max((now - created).total_seconds() / 3600.0, 0.0) + 1.0
        estimate = round(max(ceiling, float(pod.get("costPerHr") or 0.0)) * hours, 6) or 0.01
        reservation = self.ledger.reserve(
            campaign_id=op_id,
            estimated_usd=estimate,
            hourly_rate=ceiling,
            max_hours=hours,
            storage_usd=0.0,
            deployment=str(pod.get("name") or ""),
            assumptions={"orphan": "detected by the supervisor's scan; forced past the cap"},
            operation_id=op_id,
            force_over_cap=True,
        )
        self.ledger.attach_pod(reservation.reservation_id, pod_id)
        self.ledger.hold(reservation.reservation_id, "quarantined")
        doc: dict[str, Any] = {
            "kind": OPERATION_KIND,
            "operationId": op_id,
            "generation": 0,
            "version": 0,
            "lane": self.lane,
            "orphan": True,
            "state": "quarantined",
            "createdAt": fmt(now),
            "updatedAt": fmt(now),
            "deployment": pod.get("name"),
            "idempotencyKey": key,
            "configDigest": (template or {}).get("configDigest"),
            "specDigest": (template or {}).get("specDigest"),
            "intent": intent,
            "limits": dict((template or {}).get("limits") or {}),
            "admissionExpiresAt": fmt(now),
            "shutdownDeadline": fmt(now),
            "budget": {
                "ledger": ledger_identity(self.ledger),
                "reservationId": reservation.reservation_id,
                "estimatedUsd": estimate,
                "hourlyRateUsd": ceiling,
                "hours": hours,
                "storageUsd": 0.0,
                "requestedUsd": None,
                "overCap": reservation.over_cap,
            },
            "supervisorAck": None,
            "executor": None,
            "attempts": [],
            "reconcile": None,
            "pod": {**_pod_facts(pod), "boundBy": "orphan-scan"},
            "orphans": [],
            "verification": None,
            "spend": {"since": pod.get("createdAt") or fmt(now), "accruedUsd": 0.0},
            "shutdown": {"requestedAt": fmt(now), "reason": "orphan-detected"},
            "quarantine": {"at": fmt(now), "issues": ["orphan:no-operation-accounted-for-it"]},
            "cancelRequested": None,
            "executorLost": None,
            "closure": None,
            "history": [],
        }
        _history(doc, "none", "quarantined", self.actor, "orphan-detected")
        with self.store.lock():
            self._fence()
            if self.store.read(op_id) is None:
                self.store.write(doc)
        return {"podRef": pod_ref(pod_id), "operationId": op_id, "action": "orphan-operation"}

    # ── operator surface ─────────────────────────────────────────────

    def operator_shutdown(self, op_id: str, reason: str = "operator-shutdown") -> dict[str, Any]:
        """``deploy.py supervisor shutdown --operation-id``: record the
        request durably; the next tick stops, verifies and settles."""
        now = self.clock()

        def fn(op: dict[str, Any]) -> None:
            if op.get("state") in CLOSED_STATES:
                raise OperationConflict(f"operation-closed:{op.get('state')}")
            op["cancelRequested"] = {"at": fmt(now), "by": "operator", "reason": reason}

        return self._mutate(op_id, fn)

    def _alerts(self, now: datetime) -> list[dict[str, Any]]:
        return compute_alerts(self.store, now, ledger=self.ledger)


# ── the operator surface (shared by the owner and read-only readers) ──


def _retry_command(state_dir: str, ledger: str) -> str:
    return (
        "python3 infra/runpod/scripts/deploy.py supervisor tick "
        f"--state-dir {state_dir} --budget-ledger {ledger}"
    )


def _owned(ops: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Open operations a live owner must be responsible for right now."""
    return [
        op
        for op in ops
        if op.get("state") in POTENTIALLY_ALLOCATED or op.get("state") == "acknowledged"
    ]


def _operation_findings(
    op: dict[str, Any], now: datetime, retry: str, ref: str | None
) -> list[tuple[str, str, str]]:
    op_id = str(op.get("operationId"))
    state = str(op.get("state"))
    found: list[tuple[str, str, str]] = []
    if state == "shutdown-pending":
        found.append(
            (
                "unresolved-shutdown",
                "critical",
                f"A stop/delete of {ref or 'the Pod'} is NOT verified; its budget stays held. "
                "Stop + delete it in the RunPod console (its id is in the PRIVATE record "
                f"operations/{op_id}.json) or retry: {retry}",
            )
        )
    elif state == "quarantined":
        found.append(
            (
                "quarantined",
                "high",
                f"Compensating shutdown pending for {ref or 'the Pod'}; run: {retry}",
            )
        )
    elif state in ("create-in-flight", "reconcile-pending") and not executor_live(op, now):
        found.append(
            (
                "create-outcome-unknown",
                "high",
                "A create may have been applied; the budget stays reserved while the supervisor "
                "reconciles by name + tag. Never re-run the create by hand; run: " + retry,
            )
        )
    elif state == "create-in-flight" and any(
        a.get("outcome") == "sending" and (parse_ts(a.get("callBoundAt")) or now) < now
        for a in op.get("attempts") or []
    ):
        found.append(
            (
                "create-call-overrun",
                "high",
                "The executor is still inside a create call past its contract bound "
                "(createCallMaxSeconds); the budget stays reserved and nobody else reconciles "
                "while it lives. Check the dispatch host; never re-run the create by hand",
            )
        )
    if state != "running":
        return found
    if any(o.get("state") != "stopped-verified" for o in op.get("orphans") or []):
        found.append(
            (
                "orphan-running",
                "critical",
                f"A duplicate Pod of this intent is running; its stop is retried by: {retry}",
            )
        )
    if op.get("extensionRefused"):
        found.append(
            (
                "serving-budget-exhausted",
                "critical",
                "The next serving horizon does not fit the aggregate cap: the Pod is STOPPED at "
                f"{op.get('shutdownDeadline')} unless budget authority raises the ledger cap (an "
                "explicit, reviewed ledger edit — never a caller argument)",
            )
        )
    max_spend = float((op.get("limits") or {}).get("maxTotalSpendUsd") or 0.0)
    projected, _basis = conservative_spend(op, now)
    projected = max(projected, float((op.get("spend") or {}).get("accruedUsd") or 0.0))
    if max_spend > 0 and projected >= max_spend:
        found.append(
            (
                "spend-cap-reached",
                "critical",
                f"{ref or 'The Pod'} has accrued ${projected:.2f} against its "
                f"${max_spend:.2f} spend cap and is still recorded as running: nobody has "
                f"stopped it — run: {retry}",
            )
        )
    deadline = parse_ts(op.get("shutdownDeadline"))
    if deadline is not None and now >= deadline:
        found.append(
            (
                "deadline-passed",
                "critical",
                f"{ref or 'The Pod'} is past its fixed shutdown deadline "
                f"{op.get('shutdownDeadline')} and still recorded as running: nobody has stopped "
                f"it — run: {retry}",
            )
        )
    failing = op.get("lastObservationError") or {}
    if failing:
        found.append(
            (
                "observation-failing",
                "high",
                f"{ref or 'The Pod'} cannot be read ({failing.get('error')}, "
                f"{failing.get('consecutive')}x since {failing.get('since')}): deadline, spend and "
                "operator shutdowns are still enforced by the recorded id, but crash / exit / "
                "price drift are unobserved. Check the RunPod API and its credentials",
            )
        )
    return found


def compute_alerts(
    store: OperationStore, now: datetime, *, ledger: BudgetLedger | None = None
) -> list[dict[str, Any]]:
    """Every unresolved item the DURABLE state shows at ``now`` — what the
    owner writes each tick AND what a read-only ``supervisor alerts``
    re-derives for itself, so a crashed owner can never leave a stale "ok"
    behind. Bounded identifiers only (operation id, ``pod#`` ref,
    reservation id) plus the required action."""
    alerts: list[dict[str, Any]] = []
    state_dir = str(store.root)
    ledger_path = str(ledger.path) if ledger is not None else "<budget-ledger>"
    retry = _retry_command(state_dir, ledger_path)
    open_ops = store.open_operations()
    for op in open_ops:
        op_id = str(op.get("operationId"))
        pod = op.get("pod") or {}
        ref = pod_ref(str(pod.get("id") or "")) if pod.get("id") else None
        found = _operation_findings(op, now, retry, ref)
        if op.get("orphan") and not found:
            found.append(
                (
                    "orphan",
                    "critical",
                    f"An untracked tagged Pod is being stopped and accounted; run: {retry}",
                )
            )
        base = {
            "operationId": op_id[:48],
            "deployment": str(op.get("deployment") or "")[:64],
            "podRef": ref,
            "state": op.get("state"),
            "reservationId": (op.get("budget") or {}).get("reservationId"),
            "accruedUsd": (op.get("spend") or {}).get("accruedUsd"),
            "since": (op.get("shutdown") or {}).get("requestedAt")
            or (op.get("reconcile") or {}).get("since")
            or op.get("updatedAt"),
        }
        for kind, severity, action in found:
            alerts.append(
                {
                    "alertId": _alert_id(op_id, kind),
                    "severity": severity,
                    "kind": kind,
                    **base,
                    "requiredAction": str(action)[:ALERT_ACTION_MAX],
                }
            )
    sup = store.supervisor()
    owned = _owned(open_ops)
    if owned and not supervisor_live(sup, now):
        reason = (
            "no-supervisor"
            if sup is None
            else ("supervisor-stopped" if sup.get("stoppedAt") else "heartbeat-stale")
        )
        alerts.append(
            {
                "alertId": _alert_id(state_dir, "unsupervised"),
                "severity": "critical",
                "kind": "operations-unsupervised",
                "reason": reason,
                "lastHeartbeatAt": (sup or {}).get("heartbeatAt"),
                "openOperations": len(owned),
                "operationIds": [str(op.get("operationId"))[:48] for op in owned[:10]],
                "requiredAction": (
                    "No LIVE supervisor owns open funded operations (deadlines, spend caps and "
                    "shutdowns are NOT being enforced): restart it — "
                    "python3 infra/runpod/scripts/deploy.py supervisor run "
                    f"--state-dir {state_dir} --budget-ledger {ledger_path}"
                )[:ALERT_ACTION_MAX],
            }
        )
    if ledger is not None:
        with contextlib.suppress(BudgetRefused, OSError, ValueError):
            status = ledger.status()
            if status.get("overCap"):
                alerts.append(
                    {
                        "alertId": _alert_id(ledger_path, "over-cap"),
                        "severity": "critical",
                        "kind": "budget-over-cap",
                        "outstandingUsd": status.get("outstandingUsd"),
                        "aggregateCapUsd": status.get("aggregateCapUsd"),
                        "requiredAction": "Accounted spend exceeds the aggregate cap (an orphan "
                        "was recorded past it). No new funded create is admitted until headroom "
                        "exists.",
                    }
                )
    return alerts


def operator_alerts(
    store: OperationStore,
    now: datetime | None = None,
    *,
    ledger: BudgetLedger | None = None,
    policy: OperationPolicy | None = None,
) -> dict[str, Any]:
    """The operator gate (``supervisor alerts`` / ``status``): NOT the last
    file a supervisor happened to write, but the durable state re-evaluated
    NOW. A crashed owner (kill -9 / OOM: no ``stoppedAt``, a stale
    heartbeat), a missing alerts file, or one older than the owner's TTL
    plus its tick interval while funded operations are open, is itself a
    critical alert — never "ok"."""
    now = now or _operations._utcnow()  # read at call time (tests pin the clock)
    stored = store.alerts()
    alerts = compute_alerts(store, now, ledger=ledger)
    ids = {a.get("alertId") for a in alerts}
    for row in stored.get("alerts") or []:
        # only the owner holds the ledger it accounts: keep its over-cap verdict
        if row.get("kind") == "budget-over-cap" and row.get("alertId") not in ids:
            alerts.append(row)
            ids.add(row.get("alertId"))
    sup = store.supervisor()
    owned = _owned(store.open_operations())
    ttl = float(
        (sup or {}).get("ttlSeconds") or (policy or OperationPolicy()).supervisor_ttl_seconds
    )
    interval = float((sup or {}).get("intervalSeconds") or 0.0)
    written = parse_ts(stored.get("at"))
    if owned and (written is None or (now - written).total_seconds() > ttl + interval):
        alerts.append(
            {
                "alertId": _alert_id(str(store.root), "alerts-stale"),
                "severity": "critical",
                "kind": "alerts-stale",
                "lastWrittenAt": stored.get("at"),
                "openOperations": len(owned),
                "requiredAction": (
                    "No supervisor has evaluated the open funded operations recently (alerts file "
                    + ("missing" if written is None else "older than the owner's TTL + interval")
                    + "); treat every open operation as unsupervised and restart the resident "
                    "supervisor"
                )[:ALERT_ACTION_MAX],
            }
        )
    return {
        "kind": ALERTS_KIND,
        "at": stored.get("at"),
        "evaluatedAt": fmt(now),
        "supervisorLive": supervisor_live(sup, now),
        "unresolved": len(alerts),
        "alerts": alerts[:50],
        "truncated": max(len(alerts) - 50, 0),
    }
