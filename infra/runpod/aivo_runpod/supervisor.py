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
  * a live dispatch executor does not suspend that: past a fixed limit, or
    stalled in a provider call, it is fenced (:meth:`_over_live_executor`)
    and the owner stops the Pod itself; only a create call that may still
    be in flight with no Pod bound is left alone (its Pod is looked for);
  * an operation record the store cannot parse, or that is missing while
    this store's reservation is held, is rebuilt from that reservation
    (:meth:`_recover_records`) and stopped / reconciled and settled under
    it — never skipped;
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
from aivo_runpod.budget import (
    PROVIDER_CAP_GUARANTEED,
    BudgetLedger,
    BudgetRefused,
    Reservation,
    durable_write_bytes,
)
from aivo_runpod.client import RunPodClient, RunPodUnavailable
from aivo_runpod.operations import (
    ALERTS_KIND,
    CLOSED_STATES,
    EXECUTOR_OWNED,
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
    _is_price,
    _pod_facts,
    _sending,
    _tag,
    ack_digest,
    conservative_spend,
    executor_live,
    executor_stalled,
    fmt,
    ledger_identity,
    limit_breaches,
    local_identity,
    operation_reservation,
    parse_operation_id,
    parse_ts,
    pod_ref,
    resolve_abandoned_sends,
    stall_seconds,
    store_identity,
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
        # first: nothing this store holds a budget for may escape enforcement
        # because its record cannot be parsed or has gone missing
        try:
            report["recovered"] = self._recover_records()
        except (BudgetRefused, OSError, ValueError) as exc:
            report["recovered"] = []
            report["errors"].append({"recovery": f"{type(exc).__name__}:{str(exc)[:160]}"})
        for row in report["recovered"]:
            if not str(row.get("recovery") or "").startswith("recovered:"):
                report["errors"].append(row)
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
        except (BudgetRefused, OSError, ValueError) as exc:
            report["errors"].append({"orphanScan": f"{type(exc).__name__}:{str(exc)[:160]}"})
        try:
            # re-read by id whatever the scan could list or not
            report["unmanaged"] = self._track_unmanaged()
        except (BudgetRefused, OSError, ValueError) as exc:
            report["errors"].append({"unmanaged": f"{type(exc).__name__}:{str(exc)[:160]}"})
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
        if active_executor and state in EXECUTOR_OWNED:
            kept = self._over_live_executor(op, now)
            if kept is not None:
                return kept
            # displaced: this owner drives the operation from here on
            op = self.store.read(op_id) or op
            state = str(op.get("state"))
            if state in CLOSED_STATES:
                return "closed"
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
            reason = (
                (op.get("executorFenced") or {}).get("reason")
                or ("record-unreadable" if op.get("recovered") else None)
                or ("dispatch-cancelled" if op.get("cancelRequested") else "executor-lost")
            )
            # an allocation whose dispatcher vanished (or hung) before
            # admission completed is not wanted: stop it under the same
            # budget record
            self.request_shutdown(op_id, f"{reason}-before-verification")
            return self._shutdown(op_id, delete=True)
        if state == "running":
            return self._watch(op_id, now)
        if state in ("quarantined", "shutdown-pending"):
            if state == "quarantined":
                self.request_shutdown(op_id, "quarantine")
            self.accrue(op_id)
            reason = str((op.get("shutdown") or {}).get("reason") or "quarantine")
            # a limit / idle / crash / operator stop — and the stop of a Pod
            # whose record had to be recovered — keeps the stopped Pod
            delete = self.delete_after_stop or not reason.startswith(
                ("deadline", "spend", "idle", "crash", "operator", "missing", "record-unreadable")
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
        recovered: str | None = None
        if budget.get("reservationId"):
            reservation = self.ledger.get(str(budget["reservationId"]))
        elif op.get("state") == "intent-recorded" and not problems:
            # the intent's writer died between the reserve and recording it:
            # THAT reservation (keyed by the operation id) is bound, never a
            # second one reserved and never the first one left held
            reservation = operation_reservation(self.ledger, self.store, op)
            recovered = reservation.reservation_id if reservation is not None else None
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
            if recovered and not (current.get("budget") or {}).get("reservationId"):
                current.setdefault("budget", {})["reservationId"] = recovered
                current["budgetRecovered"] = {"reservationId": recovered, "at": fmt(now)}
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

    def _over_live_executor(self, op: dict[str, Any], now: datetime) -> str | None:
        """A LIVE executor owns this operation — unless the operation has
        reached a FIXED limit (shutdown deadline, spend cap) or the executor
        has STALLED (its keeper thread beats while its main thread hangs in
        a provider call). Neither may depend on the dispatch job: the owner
        then displaces the executor (fences its claim, so every later write
        of it is refused) and drives the operation itself; returns ``None``.

        The one thing never displaced is a create call that may still be in
        the transport's hands with no Pod bound (``create-call-overrun``
        alerts it): past a limit its Pod is LOOKED FOR by name + tag (a
        read), and a Pod that exists is bound, then displaced and stopped at
        the limit like any other. Returns the outcome when the executor
        keeps the operation."""
        op_id = str(op["operationId"])
        breaches = limit_breaches(op, now)
        stalled = executor_stalled(op, now)
        if not breaches and not stalled:
            return "executor-owns"
        bound = bool((op.get("pod") or {}).get("id"))
        if _sending(op) and not bound:
            if not breaches:
                return "executor-owns"
            step = self.reconcile_step(op_id, find_only=True)
            if step.detail == "found":
                # bound now: the next pass displaces the executor and stops it
                return f"limit-reached:{','.join(breaches)}:pod-found"
            return f"executor-owns:limit-reached:{','.join(breaches)}:pod-not-found"
        reason = ",".join(breaches) if breaches else "executor-stalled"
        self._displace_executor(op_id, reason, bool(breaches), now)
        current = self.store.read(op_id) or op
        if breaches and current.get("state") in ("created-unverified", "quarantined"):
            # the limit is the reason, recorded before any later default
            self.request_shutdown(op_id, reason)
        return None

    def _displace_executor(self, op_id: str, reason: str, cancel: bool, now: datetime) -> None:
        def fn(op: dict[str, Any]) -> None:
            claim = op.get("executor") or {}
            if not claim or claim.get("releasedAt"):
                return
            claim["releasedAt"] = fmt(now)
            claim["fencedBy"] = {
                "supervisorGeneration": self.generation,
                "reason": reason,
                "at": fmt(now),
            }
            op["executorFenced"] = {
                "at": fmt(now),
                "reason": reason,
                "executorId": claim.get("executorId"),
                "lastHeartbeatAt": claim.get("heartbeatAt"),
                "stateWas": op.get("state"),
                "stateSince": op.get("stateSince"),
                "stallSeconds": stall_seconds(op),
            }
            if cancel and not op.get("cancelRequested"):
                op["cancelRequested"] = {"at": fmt(now), "by": "supervisor", "reason": reason}
            # a send it never resolved (a Pod is bound, or this is not
            # reached) is potentially applied, at the end of its bounded call
            resolve_abandoned_sends(op, now, "executor-displaced-during-send")

        self._mutate(op_id, fn)

    # ── records the store cannot parse, or has lost ──────────────────

    def _recover_records(self) -> list[dict[str, Any]]:
        """An operation record the store cannot parse — or that is missing
        while this store's reservation is still open — is RECOVERED from the
        budget ledger, the independent durable record of the same operation
        (id, deployment, attached Pod ids, rate, creation time):

          * a reservation with a Pod attached → ``quarantined``: the Pod is
            stopped by id (kept, never deleted), verified and SETTLED under
            that same reservation;
          * a held reservation without a Pod → ``reconcile-pending`` (a create
            may have been sent): its Pod is looked for by name + the key hash
            in the operation id, from the end of a create call's bound; found
            → stopped and settled, verified absent → closed and released;
          * a released / settled reservation → the closed record it proves.

        The damaged bytes are kept under ``operations/damaged/``. With no
        budget record of this store for it (or a file that cannot even be
        read) nothing is guessed: the gate keeps alerting and admission
        stays refused until an operator resolves it."""
        rows: list[dict[str, Any]] = []
        mine = store_identity(self.store)
        try:
            reservations = self.ledger.reservations()
        except (BudgetRefused, OSError, ValueError) as exc:
            unreadable = self.store.unreadable()
            return [
                {
                    "unreadableRecord": row["file"],
                    "problem": row["problem"],
                    "recovery": f"alert-only:ledger-unreadable:{type(exc).__name__}",
                }
                for row in unreadable
            ]
        by_op = _by_operation(reservations)
        for row in self.store.unreadable():
            try:
                outcome = self._recover_one(
                    str(row["operationId"]), row, _pick(by_op.get(str(row["operationId"])), mine)
                )
            except (OperationConflict, BudgetRefused, OSError, ValueError) as exc:
                outcome = f"error:{type(exc).__name__}:{str(exc)[:120]}"
            rows.append(
                {"unreadableRecord": row["file"], "problem": row["problem"], "recovery": outcome}
            )
        for op_id, owned in sorted(by_op.items()):
            reservation = _pick(owned, mine)
            if (
                reservation is None
                or reservation.status != "reserved"
                or reservation.assumptions.get("operationStore") != mine
                or self.store.path_for(op_id).exists()
            ):
                continue
            try:
                outcome = self._recover_one(op_id, None, reservation)
            except (OperationConflict, BudgetRefused, OSError, ValueError) as exc:
                outcome = f"error:{type(exc).__name__}:{str(exc)[:120]}"
            rows.append({"missingRecord": op_id[:80], "recovery": outcome})
        for op in self.store.all():
            # a crash between closing an operation that provably created
            # nothing and releasing its reservation: finish the release (the
            # ledger's own guards still refuse it with a Pod or a hold)
            op_id = str(op["operationId"])
            reservation = _pick(by_op.get(op_id), mine)
            if (
                op.get("state") not in ("closed-not-created", "closed-not-attempted")
                or reservation is None
                or reservation.status != "reserved"
            ):
                continue
            closure = op.get("closure") or {}
            evidence = {
                "verdict": closure.get("verdict"),
                "operationId": op_id,
                "reason": f"repair: {closure.get('reason')}"[:300],
                "at": fmt(self.clock()),
            }
            try:
                self.ledger.release(reservation.reservation_id, evidence)
                outcome = "recovered:ledger-release-completed"
            except BudgetRefused as exc:
                outcome = f"error:release-refused:{str(exc)[:120]}"
            rows.append({"closedRecord": op_id[:80], "recovery": outcome})
        return rows

    def _recover_one(
        self, op_id: str, row: dict[str, Any] | None, reservation: Reservation | None
    ) -> str:
        if row is not None and str(row["problem"]).startswith("io-error"):
            return "alert-only:io-error"
        if reservation is None:
            return "alert-only:no-budget-record-of-this-store"
        now = self.clock()
        doc = recovered_operation(
            op_id,
            reservation,
            now,
            lane=self.lane,
            ledger=ledger_identity(self.ledger),
            policy=self.policy,
            problem=str(row["problem"]) if row is not None else "record-missing",
        )
        if doc is None:
            return "alert-only:nothing-to-reconcile-by"
        with self.store.lock():
            self._fence()
            path = self.store.path_for(op_id)
            if row is None:
                if path.exists():
                    return "present-again"
            else:
                if not any(r["operationId"] == op_id for r in self.store.unreadable()):
                    return "readable-again"
                keep = self.store.ops_dir / "damaged" / f"{path.name}.{now:%Y%m%dT%H%M%SZ}"
                durable_write_bytes(keep, path.read_bytes())
                doc["recovered"]["damagedCopy"] = f"operations/damaged/{keep.name}"
            self.store.write(doc)
        if doc["state"] in ("quarantined", "reconcile-pending"):
            self._ledger_hold(doc, str(doc["state"]))
        return f"recovered:{doc['state']}"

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
        listed: dict[str, set[str]] = {}
        for name in names:
            pods = self.client.list_pods(name)
            listed[name] = set()
            bound = _bound_pod_ids(self.store)
            for pod in pods:
                pod_id = str(pod.get("id") or "")
                if not pod_id or pod_id in bound or str(pod.get("name") or "") != name:
                    continue
                desired = str(pod.get("desiredStatus") or "")
                if desired == "TERMINATED":
                    continue
                key = _tag(pod)
                if key not in keys:
                    if desired in STOPPED_STATUSES:
                        # stopped: nothing runs — a tracked one is verified
                        # (by id) and settled in _track_unmanaged
                        continue
                    listed[name].add(str(pod_ref(pod_id)))
                    if key is None and self._reconciling(name):
                        # an untagged same-named Pod is a CANDIDATE of the
                        # reconciliation reading this name right now (it
                        # binds it, or proves it foreign) — never accounted
                        # twice behind the reconciler's back
                        found.append({"podRef": pod_ref(pod_id), "deployment": name,
                                      "action": "left-to-reconciliation"})  # fmt: skip
                        continue
                    found.append(self._unmanaged(pod, name, key))
                    continue
                found.append(self._adopt_orphan(pod, str(key)))
        self._age_idless_rows(listed)
        return found

    def _age_idless_rows(self, listed: dict[str, set[str]]) -> None:
        """A row recorded without a Pod id (the pre-accounting format) cannot
        be re-read by id: it resolves only after ``minEmptyReads`` consecutive
        successful listings of its deployment that no longer show it."""
        with self.store.lock():
            self._fence()
            doc = self.store.unmanaged()
            if doc.get("unreadable"):
                return
            rows = dict(doc.get("pods") or {})
            changed = False
            for ref, entry in rows.items():
                if not isinstance(entry, dict) or entry.get("id"):
                    continue
                if entry.get("state") not in (None, "running"):
                    continue
                name = str(entry.get("deployment") or "")
                if name not in listed:
                    continue
                misses = 0 if ref in listed[name] else int(entry.get("absentListings") or 0) + 1
                entry["absentListings"] = misses
                if misses >= self.policy.min_empty_reads:
                    entry["state"] = "not-listed"
                    entry["verifiedAt"] = fmt(self.clock())
                changed = True
            if changed:
                self.store.write_unmanaged(rows)

    def _reconciling(self, name: str) -> bool:
        return any(
            op.get("lane") == self.lane
            and (op.get("intent") or {}).get("name") == name
            and op.get("state") in ("create-in-flight", "reconcile-pending")
            for op in self.store.open_operations()
        )

    # ── unmanaged Pods: a managed name, not ours by tag ──────────────

    def _unmanaged_rate(self, name: str, pod: dict[str, Any]) -> float:
        """max(every ceiling this store declared for the name, the Pod's
        observed price): the conservative hourly rate of a Pod whose
        configuration is unknown."""
        ceilings = [
            float((op.get("intent") or {}).get("costCeilingUsdPerHour") or 0.0)
            for op in self.store.all()
            if (op.get("intent") or {}).get("name") == name
        ]
        observed = [float(pod["costPerHr"])] if _is_price(pod.get("costPerHr")) else []
        return max([*ceilings, *observed, 0.0])

    def _unmanaged(self, pod: dict[str, Any], name: str, key: Any) -> dict[str, Any]:
        """A Pod carrying a managed deployment name that NO operation of
        this store accounts for and whose tag is not one of this store's
        keys (none echoed — the REST v1 plane echoes no env — or a foreign
        one). Its ownership cannot be proven, so the owner never stops or
        deletes it; it is never silent either:

          * it is ALERTED (critical ``unmanaged-pod``: bounded ``pod#`` ref,
            deployment, required action) at every read of the operator gate
            until it is VERIFIABLY stopped or gone (:meth:`_track_unmanaged`);
          * its spend is ACCOUNTED under a budget record keyed by the Pod
            (``unmanaged-<hash>``, forced past the aggregate cap if need be:
            spend that is happening is never left unrecorded), accrued
            conservatively from the provider ``createdAt`` and SETTLED at the
            verified stop — so new funded creates see the headroom it uses.

        The raw Pod id lives only in the PRIVATE ``unmanaged.json`` beside
        the operation records; alerts and reports carry the ``pod#`` ref."""
        now = self.clock()
        pod_id = str(pod["id"])
        ref = str(pod_ref(pod_id))
        rate = self._unmanaged_rate(name, pod)
        with self.store.lock():
            self._fence()
            rows = dict(self.store.unmanaged().get("pods") or {})
            entry = dict(rows.get(ref) or {})
            reopened = entry.get("state") not in (None, "running", "accounted-by-operation")
            if reopened:
                # verifiably stopped before, RUNNING again (restarted in the
                # console): a new accounting cycle from that verified stop
                history = [*list(entry.get("cycles") or []), {
                    "since": entry.get("since"), "verifiedAt": entry.get("verifiedAt"),
                    "reservationId": entry.get("reservationId"),
                    "settledUsd": entry.get("settledUsd")}]  # fmt: skip
                entry = {"cycles": history[-10:], "since": entry.get("verifiedAt")}
            created = parse_ts(pod.get("createdAt"))
            first = parse_ts(entry.get("firstSeenAt")) or now
            since = parse_ts(entry.get("since")) or min(
                [m for m in (created, first) if m is not None], default=now
            )
            rate = max(rate, float(entry.get("rateUsdPerHour") or 0.0))
            entry.update(
                {
                    "id": pod_id,
                    "ref": ref,
                    "deployment": name[:64],
                    "tag": "none" if key is None else "foreign",
                    "firstSeenAt": entry.get("firstSeenAt") or fmt(now),
                    "lastSeenAt": fmt(now),
                    "since": fmt(since),
                    "createdAt": pod.get("createdAt"),
                    "status": pod.get("status"),
                    "desiredStatus": pod.get("desiredStatus"),
                    "costPerHr": pod.get("costPerHr") if _is_price(pod.get("costPerHr")) else None,
                    "rateUsdPerHour": rate,
                    "state": entry.get("state") or "running",
                    "absentReads": 0,
                }
            )
            hours = max((now - since).total_seconds(), 0.0) / 3600.0
            if not entry.get("reservationId"):
                # idempotent per campaign: a crash between this reserve and the
                # file write below re-finds the SAME open reservation next scan
                reservation = self.ledger.reserve(
                    campaign_id="unmanaged-" + hashlib.sha256(pod_id.encode()).hexdigest()[:16],
                    estimated_usd=round(max(rate, 0.01) * (hours + 1.0), 6),
                    hourly_rate=rate,
                    max_hours=hours + 1.0,
                    storage_usd=0.0,
                    deployment=name[:64],
                    assumptions={
                        "unmanagedPod": ref,
                        "operationStore": store_identity(self.store),
                        "basis": "an unmanaged Pod's conservative spend: max(declared ceilings, "
                        "observed costPerHr) from its provider createdAt; forced past the cap",
                    },
                    force_over_cap=True,
                )
                self.ledger.attach_pod(reservation.reservation_id, pod_id)
                entry["reservationId"] = reservation.reservation_id
            rows[ref] = entry
            self.store.write_unmanaged(rows)
        return {"podRef": ref, "deployment": name, "action": "unmanaged-alerted-and-accounted"}

    def _track_unmanaged(self) -> list[dict[str, Any]]:
        """Every tracked unmanaged Pod, re-read BY ID each pass: conservative
        spend accrued to its budget record; VERIFIED stopped (the provider
        reports EXITED/TERMINATED, or ``minEmptyReads`` consecutive 404s —
        one 404 proves nothing) → its reservation settled and its alert
        resolved. A Pod an operation has since bound is that operation's to
        enforce: no alert, no further accrual here, settled when it stops.
        A failed read changes nothing but the record of the failure."""
        doc = self.store.unmanaged()
        if doc.get("unreadable"):
            return [{"unmanaged": "record-unreadable"}]
        bound = _bound_pod_ids(self.store)
        results: dict[str, dict[str, Any]] = {}
        for ref, raw in sorted((doc.get("pods") or {}).items()):
            entry = dict(raw)
            pod_id = str(entry.get("id") or "")
            if not pod_id or entry.get("state") not in ("running", "accounted-by-operation"):
                continue  # a row without an id stays alerted until it is listed again
            now = self.clock()
            if entry.get("state") == "running" and pod_id in bound:
                entry["state"] = "accounted-by-operation"
                entry["boundBy"] = str(bound[pod_id])[:80]
                entry["boundAt"] = fmt(now)
            try:
                record = self.client.get_pod(pod_id)
                entry.pop("lastReadError", None)
            except RunPodUnavailable as exc:
                entry["lastReadError"] = {"at": fmt(now), "error": type(exc).__name__}
                entry["absentReads"] = 0  # a failed read breaks an absence streak
                results[ref] = entry
                continue
            if record is None:
                entry["absentReads"] = int(entry.get("absentReads") or 0) + 1
                stopped = entry["absentReads"] >= self.policy.min_empty_reads
                observed = f"absent-x{entry['absentReads']}"
            else:
                entry["absentReads"] = 0
                entry["status"] = record.get("status")
                entry["desiredStatus"] = record.get("desiredStatus")
                if _is_price(record.get("costPerHr")):
                    entry["costPerHr"] = record.get("costPerHr")
                    entry["rateUsdPerHour"] = max(
                        float(entry.get("rateUsdPerHour") or 0.0), float(record["costPerHr"])
                    )
                observed = str(record.get("desiredStatus") or "unknown")
                stopped = observed in STOPPED_STATUSES
            if entry.get("state") == "running":
                entry["accruedUsd"] = _unmanaged_spend(entry, now)
                with contextlib.suppress(BudgetRefused):
                    self.ledger.accrue(str(entry["reservationId"]), entry["accruedUsd"])
            if stopped:
                evidence = {
                    "verified": True,
                    "unmanagedPod": ref,
                    "observed": observed,
                    "verifiedAt": fmt(now),
                    "boundBy": entry.get("boundBy"),
                }
                try:
                    settled = self.ledger.settle(
                        str(entry.get("reservationId") or ""),
                        float(entry.get("accruedUsd") or 0.0),
                        "conservative: max(declared ceilings, observed costPerHr) x elapsed "
                        "since createdAt to the verified stop (unmanaged Pod)",
                        evidence,
                    )
                except BudgetRefused as exc:
                    # not settled → not resolved: the alert stays up
                    entry["settleError"] = {"at": fmt(now), "error": str(exc)[:160]}
                else:
                    entry.pop("settleError", None)
                    entry["settledUsd"] = settled.settled_usd
                    entry["state"] = "stopped-verified"
                    entry["verifiedAt"] = fmt(now)
                    entry["observed"] = observed
            results[ref] = entry
        if results:
            with self.store.lock():
                self._fence()
                rows = dict(self.store.unmanaged().get("pods") or {})
                for ref, entry in results.items():
                    # the entry as re-read and updated above, REPLACING the
                    # row (a merge would resurrect a cleared lastReadError /
                    # settleError); this fenced owner is the file's only
                    # writer and its scan ran earlier in the same pass
                    rows[ref] = entry
                self.store.write_unmanaged(rows)
        return [
            {"podRef": ref, "state": e.get("state"), "reservationId": e.get("reservationId")}
            for ref, e in results.items()
        ]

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
        # a crash after reserving and before writing the record must not
        # reserve a second time on the next scan (the id is deterministic)
        reservation = self.ledger.find_by_campaign(op_id) or self.ledger.reserve(
            campaign_id=op_id,
            estimated_usd=estimate,
            hourly_rate=ceiling,
            max_hours=hours,
            storage_usd=0.0,
            deployment=str(pod.get("name") or ""),
            assumptions={
                "orphan": "detected by the supervisor's scan; forced past the cap",
                "operationStore": store_identity(self.store),
            },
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
            "stateSince": fmt(now),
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
        _history(doc, "none", "quarantined", self.actor, "orphan-detected", at=now)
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


def _unmanaged_spend(entry: dict[str, Any], until: datetime) -> float:
    """An unmanaged Pod's conservative spend to ``until`` (monotonic)."""
    accrued = float(entry.get("accruedUsd") or 0.0)
    since = parse_ts(entry.get("since")) or parse_ts(entry.get("firstSeenAt"))
    if since is None:
        return accrued
    hours = max((until - since).total_seconds(), 0.0) / 3600.0
    return round(max(float(entry.get("rateUsdPerHour") or 0.0) * hours, accrued), 6)


# ── recovery of an operation from its budget record ──────────────────


def _by_operation(reservations: list[Reservation]) -> dict[str, list[Reservation]]:
    """A funded operation's reservations, by operation id."""
    out: dict[str, list[Reservation]] = {}
    for item in reservations:
        if item.operation_id:
            out.setdefault(str(item.operation_id), []).append(item)
    return out


def _pick(rows: list[Reservation] | None, store_id: str) -> Reservation | None:
    """The reservation that accounts for one operation of THIS store: the
    open one first, else the latest closed one. A reservation recorded for
    another store (a ledger shared by several stores) is never taken."""
    candidates = [r for r in rows or [] if r.assumptions.get("operationStore") in (None, store_id)]
    if not candidates:
        return None
    open_rows = [r for r in candidates if r.status == "reserved"]
    return sorted(open_rows or candidates, key=lambda r: str(r.created_at))[-1]


def recovered_operation(
    op_id: str,
    reservation: Reservation,
    now: datetime,
    *,
    lane: str,
    ledger: str,
    policy: OperationPolicy,
    problem: str,
) -> dict[str, Any] | None:
    """An enforceable operation record rebuilt from the budget ledger when
    the store's own record is unreadable or missing (see
    :meth:`Supervisor._recover_records`). Nothing is invented: the Pod ids,
    deployment name, rate, horizon and spend come from the reservation; the
    idempotency key is known only by the hash in a keyed operation id;
    unknown configuration stays ``None``. ``None`` when there is nothing to
    enforce by (an open reservation with no Pod and no keyed id)."""
    parsed = parse_operation_id(op_id)
    pods = [str(p) for p in [reservation.pod_id, *reservation.extra_pod_ids] if p]
    rate = float(reservation.hourly_rate or 0.0)
    hours = float(reservation.max_hours or 0.0)
    created = parse_ts(reservation.created_at)
    since = fmt(created) if created is not None else fmt(now)
    # the fixed deadline the intent recorded: reserved moments after it, for
    # the same horizon (a serving extension grows both)
    deadline = fmt(created + timedelta(hours=hours)) if created is not None else fmt(now)
    evidence = dict(reservation.release_evidence or {})
    attempts: list[dict[str, Any]] = []
    closure: dict[str, Any] | None = None
    shutdown: dict[str, Any] | None = None
    quarantine: dict[str, Any] | None = None
    final: float | None = None
    if reservation.status == "released":
        verdict = str(evidence.get("verdict") or "released")
        state = "closed-not-attempted" if verdict == "never-attempted" else "closed-not-created"
        closure = {
            "verdict": verdict,
            "reason": "recovered: the budget ledger released this reservation with evidence "
            "nothing was created",
            "at": fmt(now),
        }
    elif reservation.status in ("settled", "measured"):
        state = "settled"
        final = (
            float(reservation.measured_usd)
            if reservation.measured_usd is not None
            else float(reservation.settled_usd or 0.0)
        )
        closure = {
            "verdict": "settled",
            "reason": "recovered: the budget ledger settled this reservation after a verified stop",
            "at": fmt(now),
        }
    elif pods:
        # a Pod may run with no enforceable limits: stop it (kept, never
        # deleted), verify, settle under the SAME reservation
        state = "quarantined"
        shutdown = {"requestedAt": fmt(now), "reason": "record-unreadable"}
        quarantine = {"at": fmt(now), "issues": [f"operation-record-recovered:{problem}"]}
    elif parsed is not None:
        # budget held, no Pod known: a create MAY have been sent. Reconcile
        # by name + key hash, with the window anchored at the end of a create
        # call's bound from now (nothing is proven absent before that)
        state = "reconcile-pending"
        resolved = now + timedelta(seconds=policy.create_call_max_seconds)
        attempts = [
            {
                "attempt": 1,
                "sentAt": since,
                "callBoundAt": fmt(resolved),
                "outcome": "ambiguous",
                "cause": f"record-recovered:{problem}",
                "resolvedAt": fmt(resolved),
            }
        ]
    else:
        return None
    doc: dict[str, Any] = {
        "kind": OPERATION_KIND,
        "operationId": op_id,
        "generation": parsed[1] if parsed else 0,
        "version": 0,
        "lane": lane,
        "state": state,
        "stateSince": fmt(now),
        "createdAt": since,
        "updatedAt": fmt(now),
        "recovered": {
            "at": fmt(now),
            "problem": problem,
            "source": "budget-ledger",
            "reservationId": reservation.reservation_id,
            "reservationStatus": reservation.status,
            "damagedCopy": None,
        },
        "deployment": reservation.deployment,
        "idempotencyKey": None,
        "idempotencyKeyHash": parsed[0] if parsed else None,
        "configDigest": None,
        "specDigest": None,
        "intent": {
            "name": reservation.deployment,
            "idempotencyKey": None,
            "costCeilingUsdPerHour": rate,
            "preservedVolumes": [],
            "storageGb": 0.0,
            "recovered": True,
        },
        "limits": {
            "maxRunHours": hours,
            "maxTotalSpendUsd": float(reservation.requested_usd or 0.0),
            "idleShutdownMinutes": 0,
            "costCeilingUsdPerHour": rate,
            "reservationHours": hours,
            "horizon": "recovered-from-ledger",
        },
        "admissionExpiresAt": fmt(now),
        "shutdownDeadline": deadline,
        "policy": policy.to_dict(),
        "budget": {
            "ledger": ledger,
            "reservationId": reservation.reservation_id,
            "estimatedUsd": float(reservation.estimated_usd),
            "hourlyRateUsd": rate,
            "hours": hours,
            "storageUsd": float(reservation.storage_usd or 0.0),
            "requestedUsd": reservation.requested_usd,
        },
        "supervisorAck": None,
        "executor": None,
        "attempts": attempts,
        "reconcile": None,
        "pod": {"id": pods[0], "ref": pod_ref(pods[0]), "boundBy": "recovered-from-ledger"}
        if pods
        else None,
        "orphans": [
            {"id": p, "ref": pod_ref(p), "detectedAt": fmt(now), "state": "detected"}
            for p in pods[1:]
        ],
        "verification": None,
        "spend": {
            "since": since,
            "accruedUsd": float(reservation.accrued_usd or 0.0),
            "asOf": None,
            "basis": None,
            "finalUsd": final,
            "providerCapGuaranteed": PROVIDER_CAP_GUARANTEED,
        },
        "shutdown": shutdown,
        "quarantine": quarantine,
        "cancelRequested": None,
        "executorLost": None,
        "closure": closure,
        "history": [],
    }
    if op_id.startswith("op-orphan-"):
        doc["orphan"] = True
    _history(doc, "unreadable", state, "supervisor", f"recovered-from-ledger:{problem}", at=now)
    return doc


# ── the operator surface (shared by the owner and read-only readers) ──


def _retry_command(state_dir: str, ledger: str) -> str:
    return (
        "python3 infra/runpod/scripts/deploy.py supervisor tick "
        f"--state-dir {state_dir} --budget-ledger {ledger}"
    )


def _registered_ledger(store: OperationStore) -> BudgetLedger | None:
    """Read-only: the budget ledger the owner registered in
    ``supervisor.json``, else one the operation records name. A gate run
    without ``--budget-ledger`` still cross-checks the budget."""
    candidates = [(store.supervisor() or {}).get("ledger")]
    candidates += [(op.get("budget") or {}).get("ledger") for op in store.all()]
    for candidate in candidates:
        if candidate and Path(str(candidate)).is_file():
            return BudgetLedger(Path(str(candidate)))
    return None


def _pods_of(reservation: Reservation | None) -> list[str]:
    if reservation is None:
        return []
    return [str(p) for p in [reservation.pod_id, *reservation.extra_pod_ids] if p]


def _record_alerts(
    store: OperationStore,
    records: list[dict[str, Any]],
    unreadable: list[dict[str, Any]],
    reservations: list[Reservation] | None,
    retry: str,
) -> list[dict[str, Any]]:
    """Operation records the store cannot parse, and open reservations of
    this store that no readable open operation accounts for. Both mean a
    Pod may run with nobody enforcing its deadline or spend cap."""
    mine = store_identity(store)
    by_op = _by_operation(reservations or [])
    alerts: list[dict[str, Any]] = []
    for row in unreadable:
        reservation = _pick(by_op.get(str(row["operationId"])), mine)
        pods = _pods_of(reservation)
        where = f"operations/{row['file']} cannot be parsed ({row['problem']})"
        if reservation is None:
            action = (
                f"{where} and no budget record of this store names it: nothing enforces its "
                "deadline or spend cap and no funded create is admitted in this store. Confirm in "
                "the RunPod console that none of its Pods runs, then move the file to "
                "operations/damaged/"
            )
        elif reservation.status == "reserved":
            action = (
                f"{where}; its reservation {reservation.reservation_id} is still held"
                + (" with a Pod attached" if pods else "")
                + ". The resident owner rebuilds it from that reservation, then stops / "
                f"reconciles and settles it on its next pass — run: {retry}"
            )
        else:
            action = (
                f"{where}; its reservation is {reservation.status}. The resident owner rebuilds "
                f"the closed record on its next pass — run: {retry}"
            )
        alerts.append(
            {
                "alertId": _alert_id(str(store.root), "record-unreadable", str(row["file"])),
                "severity": "critical",
                "kind": "operation-record-unreadable",
                "operationId": str(row["operationId"])[:80],
                "file": f"operations/{row['file']}",
                "problem": row["problem"],
                "reservationId": reservation.reservation_id if reservation else None,
                "reservationStatus": reservation.status if reservation else None,
                "deployment": reservation.deployment[:64] if reservation else None,
                "podRefs": [pod_ref(p) for p in pods[:5]],
                "requiredAction": action[:ALERT_ACTION_MAX],
            }
        )
    if reservations is None:
        return alerts
    readable = {str(op.get("operationId")): op for op in records}
    damaged = {str(row["operationId"]) for row in unreadable}
    for op_id, rows in sorted(by_op.items()):
        reservation = _pick(rows, mine)
        if reservation is None or reservation.status != "reserved" or op_id in damaged:
            continue
        op = readable.get(op_id)
        if op is None and reservation.assumptions.get("operationStore") != mine:
            continue  # another store's reservation (a shared ledger), or unattributable
        if op is not None and op.get("state") not in CLOSED_STATES:
            continue
        pods = _pods_of(reservation)
        state = str(op.get("state")) if op is not None else "missing"
        alerts.append(
            {
                "alertId": _alert_id(str(store.root), "reservation", reservation.reservation_id),
                "severity": "critical" if pods or reservation.hold_reason or op is None else "high",
                "kind": "reservation-without-open-operation",
                "operationId": op_id[:80],
                "operationState": state,
                "reservationId": reservation.reservation_id,
                "holdReason": reservation.hold_reason,
                "deployment": reservation.deployment[:64],
                "podRefs": [pod_ref(p) for p in pods[:5]],
                "requiredAction": (
                    f"Reservation {reservation.reservation_id} is held but "
                    + (
                        "no operation record of this store exists for it: the resident owner "
                        "rebuilds it from the reservation (stop / reconcile, then settle)"
                        if op is None
                        else f"its operation is {state}: the resident owner completes the release"
                    )
                    + f" on its next pass — run: {retry}"
                )[:ALERT_ACTION_MAX],
            }
        )
    return alerts


def _unmanaged_alerts(
    store: OperationStore,
    now: datetime,
    reservations: list[Reservation] | None,
    retry: str,
) -> list[dict[str, Any]]:
    """A running Pod under a managed deployment name that no operation of
    this store accounts for (see :meth:`Supervisor._unmanaged`): critical
    until it is verifiably stopped or gone — nobody enforces a deadline for
    it. Also an unparsable ``unmanaged.json``, and an open unmanaged-Pod
    reservation of this store that the file no longer tracks."""
    doc = store.unmanaged()
    state_dir = str(store.root)
    alerts: list[dict[str, Any]] = []
    if doc.get("unreadable"):
        alerts.append(
            {
                "alertId": _alert_id(state_dir, "unmanaged-unreadable"),
                "severity": "critical",
                "kind": "unmanaged-record-unreadable",
                "file": "unmanaged.json",
                "requiredAction": (
                    "unmanaged.json cannot be parsed: Pods running under a managed deployment "
                    "name that no operation owns can no longer be tracked. Check the RunPod "
                    "console for such Pods, then restore the file from its backup (or move it "
                    f"aside so the next pass re-detects them) and run: {retry}"
                )[:ALERT_ACTION_MAX],
            }
        )
    tracked: set[str] = set()
    for ref, entry in sorted((doc.get("pods") or {}).items()):
        if not isinstance(entry, dict):
            continue
        tracked.add(str(entry.get("reservationId") or ""))
        if entry.get("state") not in (None, "running"):
            continue
        deployment = str(entry.get("deployment") or "")[:64]
        alerts.append(
            {
                "alertId": _alert_id(state_dir, "unmanaged-pod", str(ref)),
                "severity": "critical",
                "kind": "unmanaged-pod",
                "podRef": str(ref)[:24],
                "deployment": deployment,
                "tag": entry.get("tag"),
                "firstSeenAt": entry.get("firstSeenAt"),
                "lastSeenAt": entry.get("lastSeenAt"),
                "reservationId": entry.get("reservationId"),
                "accruedUsd": _unmanaged_spend(entry, now),
                "lastReadError": (entry.get("lastReadError") or {}).get("error"),
                "requiredAction": (
                    f"A Pod named {deployment} that carries no tag of this store runs with no "
                    "operation owning it: nothing enforces a deadline or spend cap for it, and "
                    "the owner never stops a Pod it cannot prove is its own. Its spend is "
                    f"counted under reservation {entry.get('reservationId')} (past the cap if "
                    "need be). Identify it in the RunPod console (its id is in the PRIVATE "
                    "unmanaged.json) and stop it there unless it is an authorized workload; the "
                    f"owner then verifies the stop and settles its spend — run: {retry}"
                )[:ALERT_ACTION_MAX],
            }
        )
    mine = store_identity(store)
    for reservation in reservations or []:
        ref = reservation.assumptions.get("unmanagedPod")
        if (
            not ref
            or reservation.status != "reserved"
            or reservation.assumptions.get("operationStore") != mine
            or reservation.reservation_id in tracked
        ):
            continue
        alerts.append(
            {
                "alertId": _alert_id(
                    state_dir, "unmanaged-reservation", reservation.reservation_id
                ),
                "severity": "critical",
                "kind": "unmanaged-pod",
                "podRef": str(ref)[:24],
                "deployment": reservation.deployment[:64],
                "reservationId": reservation.reservation_id,
                "requiredAction": (
                    f"Reservation {reservation.reservation_id} accounts an unmanaged Pod that "
                    "unmanaged.json no longer tracks: confirm in the RunPod console that the Pod "
                    f"is stopped; the next pass re-detects it if it still runs — run: {retry}"
                )[:ALERT_ACTION_MAX],
            }
        )
    return alerts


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
    if executor_stalled(op, now):
        found.append(
            (
                "executor-stalled",
                "high",
                f"The dispatch executor owning this operation is alive but has left it in "
                f"{state} since {op.get('stateSince')} (over {stall_seconds(op):.0f} s): it is "
                "hung in a provider call. The resident owner displaces it and takes the "
                f"operation over on its next pass; if this persists, run: {retry}",
            )
        )
    if op.get("recovered") and state not in CLOSED_STATES:
        found.append(
            (
                "operation-record-recovered",
                "high",
                "This operation's record was unreadable or missing and was rebuilt from its "
                "budget reservation (damaged bytes kept under operations/damaged/); its Pod is "
                "stopped (kept) or reconciled and settled under that reservation. Review why the "
                "record was damaged",
            )
        )
    if not op.get("orphan"):
        # the FIXED limits bind in every state in which a Pod may exist and
        # is not verifiably stopped — whoever owns it, executor or supervisor
        breaches = limit_breaches(op, now)
        if "spend" in breaches:
            max_spend = float((op.get("limits") or {}).get("maxTotalSpendUsd") or 0.0)
            projected = max(
                conservative_spend(op, now)[0],
                float((op.get("spend") or {}).get("accruedUsd") or 0.0),
            )
            found.append(
                (
                    "spend-cap-reached",
                    "critical",
                    f"{ref or 'A Pod that may exist'} has accrued ${projected:.2f} against its "
                    f"${max_spend:.2f} spend cap and is not verifiably stopped (state {state}) — "
                    f"run: {retry}",
                )
            )
        if "deadline" in breaches:
            found.append(
                (
                    "deadline-passed",
                    "critical",
                    f"{ref or 'A Pod that may exist'} is past its fixed shutdown deadline "
                    f"{op.get('shutdownDeadline')} and is not verifiably stopped (state {state}) — "
                    f"run: {retry}",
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
    reservation id) plus the required action.

    Nothing the store cannot parse is skipped: every unreadable operation
    record is a critical ``operation-record-unreadable``, and every open
    reservation of this store's budget ledger (the one passed, else the one
    the owner registered) is cross-checked against a READABLE OPEN
    operation — ``reservation-without-open-operation`` otherwise."""
    alerts: list[dict[str, Any]] = []
    state_dir = str(store.root)
    ledger = ledger if ledger is not None else _registered_ledger(store)
    ledger_path = str(ledger.path) if ledger is not None else "<budget-ledger>"
    retry = _retry_command(state_dir, ledger_path)
    records, unreadable = store.scan()
    open_ops = [op for op in records if op.get("state") not in CLOSED_STATES]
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
    reservations: list[Reservation] | None = None
    if ledger is not None:
        try:
            reservations = ledger.reservations()
        except (BudgetRefused, OSError, ValueError) as exc:
            alerts.append(
                {
                    "alertId": _alert_id(ledger_path, "ledger-unreadable"),
                    "severity": "critical",
                    "kind": "budget-ledger-unreadable",
                    "error": type(exc).__name__,
                    "requiredAction": (
                        "The budget ledger cannot be read: no reservation can be cross-checked, "
                        "no funded create is admitted and nothing can be settled. Restore it from "
                        f"its backup / fix it by hand: {ledger_path}"
                    )[:ALERT_ACTION_MAX],
                }
            )
    alerts.extend(_record_alerts(store, records, unreadable, reservations, retry))
    alerts.extend(_unmanaged_alerts(store, now, reservations, retry))
    sup = store.supervisor()
    owned: list[Any] = [*_owned(open_ops), *unreadable]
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
                "operationIds": [str(op.get("operationId"))[:80] for op in owned[:10]],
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
    kinds = {a.get("kind") for a in alerts}
    for row in stored.get("alerts") or []:
        # without a readable ledger here, keep the owner's over-cap verdict
        if row.get("kind") == "budget-over-cap" and "budget-over-cap" not in kinds:
            alerts.append(row)
            kinds.add("budget-over-cap")
    sup = store.supervisor()
    records, unreadable = store.scan()
    owned: list[Any] = [
        *_owned([op for op in records if op.get("state") not in CLOSED_STATES]),
        *unreadable,
    ]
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
