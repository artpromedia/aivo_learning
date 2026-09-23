"""Durable, accountable funded-create operations (P09 / F7).

The 2026-09-23 review's exact-method probes showed that a paid create
could be sent twice (a 503 was retried), that a failed stop AND delete
still released the budget, that a Pod reporting no price and no volume
was "compliant", and that admission accepted a lease FILE as proof that a
controller owned the operation. This module replaces the in-memory
create path with a durable operation record and one accountable owner:

  * **Intent first.** Before ANY provider mutation the operation record is
    written (``fsync`` + atomic rename, under a cross-process ``fcntl``
    lock): deterministic resource identity (the template's name and its
    ``AIVO_IDEMPOTENCY_KEY`` tag), the exact rendered request digest, the
    limits, the budget reservation (reserved in the ledger under the
    aggregate cap, bound to this operation id) and a FIXED shutdown
    deadline. One open operation per idempotency key: a concurrent caller
    or a restarted process finds and resumes it — it never opens a second.
  * **One executor at a time.** The executor claims the operation
    (compare-and-set under the lock, TTL-bounded) and a keeper thread
    renews the claim while the process lives — also while a provider call
    blocks; an attempt still inside its bounded create call
    (``createCallMaxSeconds``) counts as live too. A second caller whose
    claim fails gets ``operation-in-progress`` and sends nothing; a dead
    executor's claim goes stale and the supervisor owns the
    reconciliation. A late create response is recorded and never rewinds
    the state an owner moved the operation to. A LIVE claim is not
    unconditional: past the operation's fixed deadline / spend cap, or when
    the executor has STALLED (no state change for ``executorStallSeconds``
    while its keeper beats), the supervisor fences the claim and stops the
    Pod itself — except for a create call that may still be in flight with
    no Pod bound, whose Pod it only looks for.
  * **No record is silently unreadable.** :meth:`OperationStore.scan`
    returns every unparsable ``op-*.json`` beside the records; admission
    refuses while any exists, a same-key intent never reuses its id, and
    the supervisor alerts it and rebuilds it from its budget reservation.
  * **Supervisor acknowledgment before the POST.** A resident supervisor
    (:mod:`aivo_runpod.supervisor`), running outside the GPU worker and
    outside the dispatch job, must have acknowledged the EXACT operation
    (an ack digest over id, config/spec digests, limits, reservation and
    deadline) and must be heartbeating when the create is sent. A lease
    file is not a supervisor and never admits a funded create.
  * **No blind write retry.** The provider documents no idempotency for
    ``POST /pods`` (``providerIdempotency`` in the pinned contract). Every
    outcome except :class:`RunPodNotSent` is POTENTIALLY APPLIED and is
    reconciled by reading the Pod list for the intent's name + tag: found
    → adopted; ``absent-verified`` only after ``minEmptyReads`` consecutive
    successful empty reads reaching the end of the visibility window from
    the send's RESOLUTION (when the call returned; for an executor that
    vanished mid-call, the end of its bounded call — never the pre-lookup
    mark). A single empty read proves nothing; an unresolved send is never
    proven absent. Only then may a bounded re-attempt happen, or the
    reservation be released.
  * **Positive post-create observations.** Identity (name, tag, image,
    GPU, count, Secure Cloud), data-center + network-volume binding and a
    price at or under the ceiling must each be OBSERVED. A mismatch
    quarantines at once; an unknown that stays unknown past the
    observation window quarantines too. There is no verified enforceable
    provider cap for on-demand Pods (``providerCapGuaranteed: false``).
  * **Budget follows the Pod, not the attempt.** Quarantine/shutdown keep
    the reservation held (``quarantined`` / ``shutdown-pending``) until the
    Pod is verifiably stopped or gone; the reservation is then SETTLED at
    the accounted spend (earliest of send time / provider ``createdAt`` to
    the verified stop, at max(observed price, ceiling)). A failed stop
    and a failed delete leave it held and raise an operator alert. The
    convergent stop/delete are sent by the recorded id even when the Pod
    cannot be read first; only a later read verifies them.
    Network volumes are never touched; their presence is re-verified.

Everything is stdlib and runs against any :class:`RunPodClient`.
"""

from __future__ import annotations

import contextlib
import fcntl
import hashlib
import json
import math
import os
import re
import socket
import threading
import uuid
from collections.abc import Callable, Iterator
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import TYPE_CHECKING, Any

from aivo_runpod.budget import (
    HOURS_PER_MONTH,
    NETWORK_VOLUME_USD_PER_GB_MONTH,
    PROVIDER_CAP_GUARANTEED,
    BudgetLedger,
    BudgetRefused,
    Reservation,
    conservative_reservation,
    durable_write_json,
)
from aivo_runpod.client import (
    RunPodClient,
    RunPodNotSent,
    RunPodProviderError,
    RunPodResponseLost,
    RunPodUnavailable,
    scrub,
)

if TYPE_CHECKING:
    from aivo_runpod.config import DeploymentConfig

OPERATION_KIND = "runpod-funded-operation/1"
SUPERVISOR_KIND = "runpod-supervisor/1"
ALERTS_KIND = "runpod-operator-alerts/1"
UNMANAGED_KIND = "runpod-unmanaged-pods/2"

#: The operation state machine. ``closed-*`` and ``settled`` are terminal.
STATES: tuple[str, ...] = (
    "intent-recorded",
    "acknowledged",
    "create-in-flight",
    "reconcile-pending",
    "created-unverified",
    "running",
    "quarantined",
    "shutdown-pending",
    "stopped-verified",
    "settled",
    "closed-not-attempted",
    "closed-not-created",
)
CLOSED_STATES: frozenset[str] = frozenset({"settled", "closed-not-attempted", "closed-not-created"})
#: States in which a POST may have been sent: the reservation is held.
POTENTIALLY_ALLOCATED: frozenset[str] = frozenset(
    {
        "create-in-flight",
        "reconcile-pending",
        "created-unverified",
        "running",
        "quarantined",
        "shutdown-pending",
        "stopped-verified",
    }
)
#: A Pod may exist and is NOT verifiably stopped: the operation's FIXED
#: shutdown deadline and spend cap bind, whoever owns it.
LIMITED_STATES: frozenset[str] = POTENTIALLY_ALLOCATED - {"stopped-verified"}
#: States a LIVE executor keeps to itself while it drives them.
EXECUTOR_OWNED: frozenset[str] = frozenset(
    {
        "create-in-flight",
        "reconcile-pending",
        "created-unverified",
        "quarantined",
        "shutdown-pending",
    }
)
#: Executor-owned states entered only after the create call resolved: a
#: stalled executor here holds no POST that might still be in flight.
STALLABLE_STATES: frozenset[str] = EXECUTOR_OWNED - {"create-in-flight"}
STOPPED_STATUSES: frozenset[str] = frozenset({"EXITED", "TERMINATED"})
SECURE_CLOUD_VALUES: frozenset[str] = frozenset({"SECURE", "SECURE_CLOUD"})
HISTORY_CAP = 200
READS_CAP = 30

Clock = Callable[[], datetime]


def _utcnow() -> datetime:
    return datetime.now(UTC)


def fmt(moment: datetime) -> str:
    return moment.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def parse_ts(value: Any) -> datetime | None:
    """A provider or store timestamp (``Z`` / offset / fractional seconds)."""
    if not isinstance(value, str) or not value.strip():
        return None
    text = value.strip().replace("Z", "+00:00")
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError:
        return None
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)


def pod_ref(pod_id: str | None) -> str | None:
    """A BOUNDED, non-reversible operator handle for a Pod (receipts and
    alerts never carry the provider id itself)."""
    if not pod_id:
        return None
    return "pod#" + hashlib.sha256(str(pod_id).encode("utf-8")).hexdigest()[:12]


def _canonical(doc: Any) -> str:
    return json.dumps(doc, sort_keys=True, separators=(",", ":"), default=str)


def _digest(doc: Any) -> str:
    return "sha256:" + hashlib.sha256(_canonical(doc).encode("utf-8")).hexdigest()


def key_hash(idempotency_key: str) -> str:
    """The 16-hex sha256 prefix every operation id of this key carries
    (``op-<hash>-g<generation>``)."""
    return hashlib.sha256(idempotency_key.encode("utf-8")).hexdigest()[:16]


def operation_id_for(idempotency_key: str, generation: int) -> str:
    return f"op-{key_hash(idempotency_key)}-g{generation}"


_KEYED_OP_ID = re.compile(r"^op-([0-9a-f]{16})-g(\d+)$")


def parse_operation_id(op_id: str) -> tuple[str, int] | None:
    """``(key hash, generation)`` of a keyed operation id; ``None`` for an
    orphan's ``op-orphan-…`` id or anything else."""
    match = _KEYED_OP_ID.match(str(op_id))
    return (match.group(1), int(match.group(2))) if match else None


def operation_has_key(op: dict[str, Any], idempotency_key: str) -> bool:
    """Is ``op`` this key's operation? A record recovered from the ledger
    knows only the key's hash (``idempotencyKeyHash``)."""
    if op.get("idempotencyKey") is not None:
        return bool(op.get("idempotencyKey") == idempotency_key)
    digest = op.get("idempotencyKeyHash")
    return bool(digest) and digest == key_hash(idempotency_key)


def tag_matches(op: dict[str, Any], pod: dict[str, Any]) -> bool | None:
    """Does the Pod carry THIS operation's tag? ``True``/``False`` when the
    Pod echoes a tag; ``None`` when it echoes none (never proof it is
    foreign). A record recovered from the ledger knows only the key's hash
    (``idempotencyKeyHash``) and matches on that."""
    tag = _tag(pod)
    if tag is None:
        return None
    key = op.get("idempotencyKey")
    if key is not None:
        return bool(tag == key)
    digest = op.get("idempotencyKeyHash")
    return bool(digest) and key_hash(str(tag)) == digest


def local_identity() -> dict[str, Any]:
    return {"host": socket.gethostname(), "pid": os.getpid()}


def ledger_identity(ledger: BudgetLedger) -> str:
    """The canonical path of a budget ledger (relative / absolute spellings
    of one file are the same budget)."""
    return str(Path(ledger.path).expanduser().resolve())


def store_identity(store: OperationStore) -> str:
    """The canonical path of an operation store (recorded on each of its
    reservations, so a ledger shared by several stores is cross-checked
    only against the store that owns each reservation)."""
    return str(Path(store.root).expanduser().resolve())


class OperationConflict(RuntimeError):
    """A compare-and-set precondition failed (claim lost, state moved on)."""


class AdmissionRefused(RuntimeError):
    """The operation may not send its paid create (see ``issues``)."""

    def __init__(self, issues: list[str]) -> None:
        super().__init__("; ".join(issues))
        self.issues = list(issues)


class SupervisorFenced(RuntimeError):
    """This supervisor generation has been superseded (takeover)."""


# ── policy ────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class OperationPolicy:
    """Timing and bounds. Provider-specific values come from the pinned
    contract's ``createReconciliation`` block (:meth:`from_contract`)."""

    visibility_window_seconds: float = 180.0
    min_empty_reads: int = 3
    read_interval_seconds: float = 20.0
    max_create_attempts: int = 2
    #: The longest ONE ``create_pod`` call can take on the pinned transport
    #: (bounded pre-POST lookup + the single POST's timeout + margin). While
    #: an attempt is still ``sending`` and younger than this, its executor
    #: may be inside the call: nobody else reconciles it, and a send nobody
    #: resolved is anchored at the END of this bound, never at its start.
    create_call_max_seconds: float = 420.0
    inline_reconcile_budget_seconds: float = 420.0
    observation_window_seconds: float = 180.0
    observation_interval_seconds: float = 15.0
    ack_wait_seconds: float = 120.0
    ack_poll_seconds: float = 5.0
    admission_window_seconds: float = 900.0
    executor_ttl_seconds: float = 300.0
    #: REAL seconds between the executor's background claim heartbeats: the
    #: claim stays live for as long as the executor PROCESS is, including
    #: while a provider call blocks (``0`` disables the keeper — tests only).
    executor_heartbeat_seconds: float = 30.0
    supervisor_ttl_seconds: float = 120.0
    #: A LIVE executor (its keeper still beats) that has not moved its
    #: operation to another state for longer than this is STALLED: hung
    #: inside a provider call. ``None`` derives it from the longest step the
    #: executor legitimately takes in one state (the inline reconcile
    #: budget, the observation window or one create call) plus one claim TTL.
    executor_stall_seconds: float | None = None

    def stall_seconds(self) -> float:
        if self.executor_stall_seconds is not None:
            return float(self.executor_stall_seconds)
        return (
            max(
                self.inline_reconcile_budget_seconds,
                self.observation_window_seconds,
                self.create_call_max_seconds,
            )
            + self.executor_ttl_seconds
        )

    @classmethod
    def from_contract(cls, contract: dict[str, Any] | None = None) -> OperationPolicy:
        if contract is None:
            from aivo_runpod.restv2 import load_contract

            contract = load_contract()
        block = contract.get("createReconciliation") or {}
        return cls(
            visibility_window_seconds=float(block.get("visibilityWindowSeconds", 180)),
            min_empty_reads=int(block.get("minEmptyReads", 3)),
            read_interval_seconds=float(block.get("readIntervalSeconds", 20)),
            max_create_attempts=int(block.get("maxCreateAttempts", 2)),
            create_call_max_seconds=float(block.get("createCallMaxSeconds", 420)),
        )

    @classmethod
    def rehearsal(cls) -> OperationPolicy:
        """The in-memory plane has immediate visibility and no wall clock:
        one read decides, nothing waits. NEVER used against a real provider
        (the executor refuses a rehearsal lane over a real client)."""
        return cls(
            visibility_window_seconds=0.0,
            min_empty_reads=1,
            read_interval_seconds=0.0,
            create_call_max_seconds=0.0,
            inline_reconcile_budget_seconds=0.0,
            observation_window_seconds=0.0,
            observation_interval_seconds=0.0,
            ack_wait_seconds=0.0,
            ack_poll_seconds=0.0,
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "visibilityWindowSeconds": self.visibility_window_seconds,
            "minEmptyReads": self.min_empty_reads,
            "readIntervalSeconds": self.read_interval_seconds,
            "maxCreateAttempts": self.max_create_attempts,
            "createCallMaxSeconds": self.create_call_max_seconds,
            "observationWindowSeconds": self.observation_window_seconds,
            "admissionWindowSeconds": self.admission_window_seconds,
            "executorTtlSeconds": self.executor_ttl_seconds,
            "executorHeartbeatSeconds": self.executor_heartbeat_seconds,
            "executorStallSeconds": self.stall_seconds(),
            "inlineReconcileBudgetSeconds": self.inline_reconcile_budget_seconds,
            "supervisorTtlSeconds": self.supervisor_ttl_seconds,
        }


# ── the durable store ─────────────────────────────────────────────────


class _PathLock:
    """Process-wide re-entrant lock for one path: an ``RLock`` serializes
    threads, ONE ``flock`` per process serializes processes. Two store
    objects on the same directory in one thread never self-deadlock."""

    def __init__(self, path: Path) -> None:
        self.path = path
        self.rlock = threading.RLock()
        self.depth = 0
        self.handle: Any = None

    @contextlib.contextmanager
    def hold(self) -> Iterator[None]:
        with self.rlock:
            if self.depth == 0:
                self.path.parent.mkdir(parents=True, exist_ok=True)
                handle = self.path.open("a+", encoding="utf-8")
                fcntl.flock(handle.fileno(), fcntl.LOCK_EX)
                self.handle = handle
            self.depth += 1
            try:
                yield
            finally:
                self.depth -= 1
                if self.depth == 0 and self.handle is not None:
                    fcntl.flock(self.handle.fileno(), fcntl.LOCK_UN)
                    self.handle.close()
                    self.handle = None


_LOCKS: dict[str, _PathLock] = {}
_LOCKS_GUARD = threading.Lock()


def _path_lock(path: Path) -> _PathLock:
    resolved = str(path.expanduser().resolve())
    with _LOCKS_GUARD:
        lock = _LOCKS.get(resolved)
        if lock is None:
            lock = _LOCKS[resolved] = _PathLock(Path(resolved))
        return lock


class OperationStore:
    """``<root>/operations/<id>.json`` + ``<root>/supervisor.json`` +
    ``<root>/alerts.json``, every write atomic and fsynced, every
    read-modify-write under ONE cross-process lock."""

    def __init__(self, root: Path | str) -> None:
        self.root = Path(root)
        self.ops_dir = self.root / "operations"
        self.supervisor_path = self.root / "supervisor.json"
        self.alerts_path = self.root / "alerts.json"
        self.unmanaged_path = self.root / "unmanaged.json"
        self._lock = _path_lock(self.root / "operations.lock")

    def lock(self) -> contextlib.AbstractContextManager[None]:
        return self._lock.hold()

    # ── operations ───────────────────────────────────────────────────

    def path_for(self, op_id: str) -> Path:
        return self.ops_dir / f"{op_id}.json"

    def read(self, op_id: str) -> dict[str, Any] | None:
        path = self.path_for(op_id)
        if not path.is_file():
            return None
        doc = json.loads(path.read_text(encoding="utf-8"))
        if doc.get("kind") != OPERATION_KIND:
            raise OperationConflict(f"operation-kind-mismatch:{doc.get('kind')!r}")
        return doc

    def scan(self) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
        """``(records, unreadable)``: every well-formed operation record, and
        a BOUNDED row for every ``op-*.json`` that cannot be read or parsed,
        or is not an operation record of its own id. An unreadable record is
        never silently dropped: it may be the only record of a funded Pod
        (the operator gate alerts it, admission refuses, and the owner
        recovers it from the budget ledger)."""
        records: list[dict[str, Any]] = []
        unreadable: list[dict[str, Any]] = []
        if not self.ops_dir.is_dir():
            return records, unreadable
        for path in sorted(self.ops_dir.glob("op-*.json")):
            problem: str | None
            try:
                doc = json.loads(path.read_text(encoding="utf-8"))
            except OSError as exc:
                problem = f"io-error:{type(exc).__name__}"
            except ValueError:
                problem = "json-invalid"
            else:
                problem = record_problem(doc, path.stem)
            if problem is None:
                records.append(doc)
            else:
                unreadable.append(_unreadable_row(path, problem))
        return records, unreadable

    def all(self) -> list[dict[str, Any]]:
        """Every WELL-FORMED record. Where an unreadable one must count
        (admission, the operator gate, the owner's tick) use :meth:`scan`
        or :meth:`unreadable`."""
        return self.scan()[0]

    def unreadable(self) -> list[dict[str, Any]]:
        return self.scan()[1]

    def open_operations(self) -> list[dict[str, Any]]:
        return [op for op in self.all() if op.get("state") not in CLOSED_STATES]

    def open_for_key(self, idempotency_key: str) -> dict[str, Any] | None:
        """The open operation of this key, including one RECOVERED from the
        ledger, which knows only the key's hash (from its operation id)."""
        for op in self.open_operations():
            if operation_has_key(op, idempotency_key):
                return op
        return None

    def write(self, op: dict[str, Any]) -> dict[str, Any]:
        with self.lock():
            op["version"] = int(op.get("version") or 0) + 1
            durable_write_json(self.path_for(str(op["operationId"])), scrub(op))
        return op

    def mutate(
        self,
        op_id: str,
        fn: Callable[[dict[str, Any]], None],
        *,
        by: str = "",
        at: datetime | None = None,
    ) -> dict[str, Any]:
        """Compare-and-set: ``fn`` sees the CURRENT record under the lock
        and raises :class:`OperationConflict` / :class:`AdmissionRefused` to
        abort; nothing is written then. A state change stamps ``stateSince``
        with the caller's clock (``at``): how long an owner has left an
        operation in one state is what shows a stalled executor."""
        with self.lock():
            op = self.read(op_id)
            if op is None:
                raise OperationConflict(f"operation-unknown:{op_id}")
            before = op.get("state")
            fn(op)
            if op.get("state") != before:
                moment = at or _utcnow()
                _history(op, str(before), str(op.get("state")), by, at=moment)
                op["stateSince"] = fmt(moment)
            op["updatedAt"] = fmt(_utcnow())
            return self.write(op)

    # ── supervisor record ────────────────────────────────────────────

    def supervisor(self) -> dict[str, Any] | None:
        if not self.supervisor_path.is_file():
            return None
        with contextlib.suppress(ValueError, OSError):
            doc = json.loads(self.supervisor_path.read_text(encoding="utf-8"))
            if doc.get("kind") == SUPERVISOR_KIND:
                return doc
        return None

    def write_supervisor(self, doc: dict[str, Any]) -> None:
        with self.lock():
            durable_write_json(self.supervisor_path, doc)

    def write_alerts(self, alerts: list[dict[str, Any]], at: datetime) -> dict[str, Any]:
        doc = {
            "kind": ALERTS_KIND,
            "at": fmt(at),
            "unresolved": len(alerts),
            "alerts": alerts[:50],
            "truncated": max(len(alerts) - 50, 0),
        }
        with self.lock():
            durable_write_json(self.alerts_path, doc)
        return doc

    # ── unmanaged Pods (same-named, not ours by tag; see the supervisor) ──

    def unmanaged(self) -> dict[str, Any]:
        """``unmanaged.json``: PRIVATE (it holds provider Pod ids, like the
        operation records). Missing → no entries; unparsable →
        ``unreadable: True`` (the operator gate alerts it, never "none")."""
        empty: dict[str, Any] = {"kind": UNMANAGED_KIND, "pods": {}}
        if not self.unmanaged_path.is_file():
            return empty
        try:
            doc = json.loads(self.unmanaged_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {**empty, "unreadable": True}
        if not isinstance(doc, dict) or not isinstance(doc.get("pods") or {}, dict):
            return {**empty, "unreadable": True}
        return {**doc, "pods": dict(doc.get("pods") or {})}

    def write_unmanaged(self, pods: dict[str, Any]) -> None:
        with self.lock():
            durable_write_json(self.unmanaged_path, {"kind": UNMANAGED_KIND, "pods": pods})

    def alerts(self) -> dict[str, Any]:
        """The owner's last written alerts. A missing or unparsable file
        reads as never written (``at: None``), which the gate calls stale."""
        missing: dict[str, Any] = {"kind": ALERTS_KIND, "at": None, "unresolved": 0, "alerts": []}
        if not self.alerts_path.is_file():
            return missing
        try:
            doc = json.loads(self.alerts_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {**missing, "unreadable": True}
        return dict(doc) if isinstance(doc, dict) else {**missing, "unreadable": True}


def record_problem(doc: Any, stem: str) -> str | None:
    """Why a parsed ``operations/<stem>.json`` is not a usable operation
    record (``None``: it is one)."""
    if not isinstance(doc, dict):
        return "not-an-object"
    if doc.get("kind") != OPERATION_KIND:
        return "kind-mismatch"
    if doc.get("operationId") != stem:
        return "operation-id-mismatch"
    if doc.get("state") not in STATES:
        return "state-unknown"
    return None


def _unreadable_row(path: Path, problem: str) -> dict[str, Any]:
    """A bounded description of an unreadable record: never its content."""
    row: dict[str, Any] = {
        "file": path.name[:96],
        "operationId": path.stem[:80],
        "problem": problem[:80],
        "bytes": None,
        "modifiedAt": None,
    }
    with contextlib.suppress(OSError):
        stat = path.stat()
        row["bytes"] = stat.st_size
        row["modifiedAt"] = fmt(datetime.fromtimestamp(stat.st_mtime, UTC))
    return row


def _history(
    op: dict[str, Any],
    before: str,
    after: str,
    by: str,
    detail: str = "",
    *,
    at: datetime | None = None,
) -> None:
    rows = list(op.get("history") or [])
    rows.append(
        {"at": fmt(at or _utcnow()), "from": before, "to": after, "by": by, "detail": detail}
    )
    op["history"] = rows[-HISTORY_CAP:]


def supervisor_live(sup: dict[str, Any] | None, now: datetime) -> bool:
    if not sup or sup.get("stoppedAt"):
        return False
    beat = parse_ts(sup.get("heartbeatAt"))
    ttl = float(sup.get("ttlSeconds") or 0)
    return beat is not None and ttl > 0 and beat + timedelta(seconds=ttl) > now


def _call_max_seconds(op: dict[str, Any]) -> float:
    return float((op.get("policy") or {}).get("createCallMaxSeconds") or 0.0)


def _sending(op: dict[str, Any]) -> list[dict[str, Any]]:
    """Attempts whose ``create_pod`` call nobody has resolved yet."""
    return [a for a in op.get("attempts") or [] if a.get("outcome") == "sending"]


def executor_live(op: dict[str, Any], now: datetime) -> bool:
    """The executor may still be acting on this operation: its claim is
    heartbeating (the executor's keeper thread beats while a provider call
    blocks), OR one of its create calls is still inside the transport's
    bounded call duration (``createCallMaxSeconds`` from ``sentAt``) — a
    silent claim alone never hands a possibly in-flight POST to anyone."""
    claim = op.get("executor") or {}
    if not claim or claim.get("releasedAt"):
        return False
    beat = parse_ts(claim.get("heartbeatAt"))
    ttl = float(claim.get("ttlSeconds") or 0)
    if beat is not None and beat + timedelta(seconds=ttl) > now:
        return True
    bound = _call_max_seconds(op)
    for attempt in _sending(op):
        sent = parse_ts(attempt.get("sentAt"))
        if sent is not None and sent + timedelta(seconds=bound) > now:
            return True
    return False


def stall_seconds(op: dict[str, Any]) -> float:
    """The executor-stall bound recorded with the operation's policy."""
    recorded = (op.get("policy") or {}).get("executorStallSeconds")
    if isinstance(recorded, (int, float)) and not isinstance(recorded, bool) and recorded > 0:
        return float(recorded)
    return OperationPolicy().stall_seconds()


def executor_stalled(op: dict[str, Any], now: datetime) -> bool:
    """A LIVE executor that has left its operation in one post-send state
    for longer than any step it legitimately takes there. The keeper thread
    beats for as long as the PROCESS lives, so a hung provider call keeps
    the claim live forever; progress, not liveness, is what is measured
    here (from the later of the state's entry and the claim)."""
    if op.get("state") not in STALLABLE_STATES or _sending(op):
        return False
    if not executor_live(op, now):
        return False
    marks = [
        parse_ts(op.get("stateSince")) or parse_ts(op.get("createdAt")),
        parse_ts((op.get("executor") or {}).get("claimedAt")),
    ]
    since = max((m for m in marks if m is not None), default=None)
    return since is not None and (now - since).total_seconds() > stall_seconds(op)


def limit_breaches(op: dict[str, Any], now: datetime) -> list[str]:
    """The FIXED limits (``deadline``, ``spend``) a Pod that may exist and is
    not verifiably stopped has reached, decided from the durable record
    alone: no provider read, no owner, no executor is needed to know."""
    if op.get("state") not in LIMITED_STATES:
        return []
    breaches: list[str] = []
    deadline = parse_ts(op.get("shutdownDeadline"))
    if deadline is not None and now >= deadline:
        breaches.append("deadline")
    max_spend = float((op.get("limits") or {}).get("maxTotalSpendUsd") or 0.0)
    projected = max(
        conservative_spend(op, now)[0], float((op.get("spend") or {}).get("accruedUsd") or 0.0)
    )
    if max_spend > 0 and projected >= max_spend:
        breaches.append("spend")
    return breaches


def abandoned_send_resolution(op: dict[str, Any]) -> datetime | None:
    """The instant after which an executor that is no longer live cannot
    have sent its unresolved create: the later of the call bound
    (``sentAt + createCallMaxSeconds``) and its claim's expiry (last
    heartbeat + TTL — the keeper beats until the process dies). That, not
    the pre-lookup ``sentAt``, anchors the visibility window."""
    claim = op.get("executor") or {}
    beat = parse_ts(claim.get("heartbeatAt"))
    ttl = float(claim.get("ttlSeconds") or 0)
    candidates: list[datetime] = []
    if beat is not None:
        candidates.append(beat + timedelta(seconds=ttl))
    for attempt in _sending(op):
        sent = parse_ts(attempt.get("sentAt"))
        if sent is not None:
            candidates.append(sent + timedelta(seconds=_call_max_seconds(op)))
    return max(candidates) if candidates else None


def resolve_abandoned_sends(op: dict[str, Any], now: datetime, cause: str) -> bool:
    """Mark every unresolved send of an executor that is gone as
    ``ambiguous`` (potentially applied), resolved at the conservative
    instant of :func:`abandoned_send_resolution`. Mutates ``op``; True when
    something changed. Callers hold the store lock and have established
    that the executor is not live."""
    pending = _sending(op)
    if not pending:
        return False
    resolved = abandoned_send_resolution(op) or now
    for attempt in pending:
        attempt["outcome"] = "ambiguous"
        attempt["cause"] = cause
        attempt["resolvedAt"] = fmt(max(resolved, parse_ts(attempt.get("sentAt")) or resolved))
    if op.get("state") == "create-in-flight":
        op["state"] = "reconcile-pending"
    return True


# ── intent and acknowledgment ─────────────────────────────────────────


def _ack_payload(op: dict[str, Any], supervisor_id: str, generation: int) -> dict[str, Any]:
    budget = op.get("budget") or {}
    return {
        "operationId": op.get("operationId"),
        "generation": op.get("generation"),
        "lane": op.get("lane"),
        "configDigest": op.get("configDigest"),
        "specDigest": op.get("specDigest"),
        "idempotencyKey": op.get("idempotencyKey"),
        "intent": op.get("intent"),
        "limits": op.get("limits"),
        "reservationId": budget.get("reservationId"),
        "estimatedUsd": budget.get("estimatedUsd"),
        "ledger": budget.get("ledger"),
        "shutdownDeadline": op.get("shutdownDeadline"),
        "admissionExpiresAt": op.get("admissionExpiresAt"),
        "supervisorId": supervisor_id,
        "supervisorGeneration": generation,
    }


def ack_digest(op: dict[str, Any], supervisor_id: str, generation: int) -> str:
    return _digest(_ack_payload(op, supervisor_id, generation))


def resource_intent(config: DeploymentConfig, spec: dict[str, Any]) -> dict[str, Any]:
    """The deterministic identity the Pod must carry and the bindings it
    must be OBSERVED on (private state: raw volume ids live only here)."""
    from aivo_runpod.storage_bindings import pod_volume_binding

    binding = pod_volume_binding(config.storage_bindings, config.workload)
    preserved = [
        {"purpose": b.purpose, "volumeId": b.resource_id, "capacityGb": b.capacity_gb}
        for b in config.storage_bindings
        if b.is_network_volume and b.pinned
    ]
    return {
        "name": config.name,
        "workload": config.workload,
        "idempotencyKey": config.idempotency_key,
        "imageName": spec.get("imageName"),
        "gpuTypeId": spec.get("gpuTypeId"),
        "gpuCount": spec.get("gpuCount"),
        "cloudType": spec.get("cloudType"),
        "dataCenterIds": list(spec.get("dataCenterIds") or []),
        "networkVolumeId": binding.resource_id if binding is not None else None,
        "volumeDataCenterId": binding.data_center_id if binding is not None else None,
        "volumePurpose": binding.purpose if binding is not None else None,
        "costCeilingUsdPerHour": float(config.cost_ceiling_usd_per_hour),
        "preservedVolumes": preserved,
        "storageGb": sum(float(v.get("capacityGb") or 0) for v in preserved),
    }


def record_intent(
    store: OperationStore,
    ledger: BudgetLedger,
    config: DeploymentConfig,
    spec: dict[str, Any],
    *,
    policy: OperationPolicy,
    lane: str,
    now: datetime,
) -> tuple[dict[str, Any], bool]:
    """``(operation, created)``: the open operation for this idempotency
    key (resumed, never duplicated) or a NEW durable intent with its budget
    reservation. The record is written BEFORE the reservation and both
    before any provider mutation. The reservation is keyed by the
    operation id (``campaign_id``, idempotent in the ledger), so a crash at
    any point leaves nothing, an unreserved intent, or a reserved intent
    whose record may not name its reservation yet: a resumed intent
    re-binds that SAME reservation (reserving it if the crash came first)
    and the supervisor's ack / close recover it by the operation id too
    (:func:`operation_reservation`); a crash never leaks a held
    reservation."""
    key = config.idempotency_key
    with store.lock():
        existing = store.open_for_key(key)
        if existing is not None:
            if existing.get("recovered"):
                raise OperationConflict(
                    f"recovered-operation-open:{existing['operationId']}: this key's operation "
                    "was recovered from the budget ledger after its record became unreadable; the "
                    "resident supervisor stops / reconciles and settles it before this key is used "
                    "again"
                )
            if existing.get("configDigest") != config.digest():
                raise OperationConflict(
                    f"open-operation-config-mismatch:{existing['operationId']}: an operation for "
                    "this idempotency key is still open under a different configuration; settle "
                    "or close it first (identity is never changed in place)"
                )
            if (
                not (existing.get("budget") or {}).get("reservationId")
                and existing.get("state") == "intent-recorded"
            ):
                # the previous caller died between writing the intent and
                # recording its reservation: bind (or take) THE reservation
                # of this operation id, never a second one
                existing = _reserve_intent(store, ledger, config, existing, now)
            return existing, False
        records, unreadable = store.scan()
        digest = key_hash(key)
        damaged = [
            row
            for row in unreadable
            if (parse_operation_id(row["operationId"]) or ("", 0))[0] == digest
        ]
        if damaged:
            # it may be THIS key's open operation (a running Pod): opening a
            # second intent — or overwriting its file — would double-create
            raise OperationConflict(
                f"operation-record-unreadable:{damaged[0]['file']}: this key's operation record "
                "cannot be parsed; the resident supervisor recovers it from the budget ledger "
                "(deploy.py supervisor alerts) before anything else is sent for this key"
            )
        taken = [
            parsed[1]
            for path in store.ops_dir.glob(f"op-{digest}-g*.json")
            if (parsed := parse_operation_id(path.stem)) is not None
        ]
        generation = 1 + max(
            [
                *(
                    int(op.get("generation") or 0)
                    for op in records
                    if op.get("idempotencyKey") == key
                ),
                *taken,
            ],
            default=0,
        )
        op_id = operation_id_for(key, generation)
        if store.path_for(op_id).exists():
            raise OperationConflict(f"operation-id-collision:{op_id}: never overwritten")
        estimate = conservative_reservation(config)
        hours = float(estimate["hours"])
        spend = config.spend_controls
        op: dict[str, Any] = {
            "kind": OPERATION_KIND,
            "operationId": op_id,
            "generation": generation,
            "version": 0,
            "lane": lane,
            "state": "intent-recorded",
            "stateSince": fmt(now),
            "createdAt": fmt(now),
            "updatedAt": fmt(now),
            "deployment": config.name,
            "idempotencyKey": key,
            "configDigest": config.digest(),
            "specDigest": _digest(spec),
            "intent": resource_intent(config, spec),
            "limits": {
                "maxRunHours": float(spend.max_run_hours),
                "maxTotalSpendUsd": float(spend.max_total_spend_usd),
                "idleShutdownMinutes": int(spend.idle_shutdown_minutes),
                "costCeilingUsdPerHour": float(config.cost_ceiling_usd_per_hour),
                "reservationHours": hours,
                "horizon": estimate["horizon"],
            },
            "admissionExpiresAt": fmt(now + timedelta(seconds=policy.admission_window_seconds)),
            # FIXED at intent time: no restart, takeover or lease recreation moves it
            "shutdownDeadline": fmt(now + timedelta(hours=hours)),
            "policy": policy.to_dict(),
            "budget": {
                "ledger": ledger_identity(ledger),
                "reservationId": None,
                "estimatedUsd": float(estimate["estimatedSpendUsd"]),
                "hourlyRateUsd": float(estimate["hourlyRateUsd"]),
                "hours": hours,
                "storageUsd": float(estimate["storageUsd"]),
                "requestedUsd": estimate["requestedSpendUsd"],
            },
            "supervisorAck": None,
            "executor": None,
            "attempts": [],
            "reconcile": None,
            "pod": None,
            "orphans": [],
            "verification": None,
            "spend": {
                "since": None,
                "accruedUsd": 0.0,
                "asOf": None,
                "basis": None,
                "finalUsd": None,
                "providerCapGuaranteed": PROVIDER_CAP_GUARANTEED,
            },
            "shutdown": None,
            "cancelRequested": None,
            "executorLost": None,
            "closure": None,
            "history": [],
        }
        store.write(op)
        return _reserve_intent(store, ledger, config, op, now), True


def _reserve_intent(
    store: OperationStore,
    ledger: BudgetLedger,
    config: DeploymentConfig,
    op: dict[str, Any],
    now: datetime,
) -> dict[str, Any]:
    """Reserve the intent's budget under its operation id and record the
    reservation id. ``BudgetLedger.reserve`` is idempotent per campaign id,
    so a caller resuming an intent whose writer died after the reserve gets
    THAT reservation back — never a second one. A refusal closes the intent
    ``never-attempted`` and re-raises. Callers hold the store lock."""
    op_id = str(op["operationId"])
    estimate = conservative_reservation(config)
    budget = op.get("budget") or {}
    try:
        reservation = ledger.reserve(
            campaign_id=op_id,
            estimated_usd=float(budget.get("estimatedUsd") or estimate["estimatedSpendUsd"]),
            hourly_rate=float(budget.get("hourlyRateUsd") or estimate["hourlyRateUsd"]),
            max_hours=float(budget.get("hours") or estimate["hours"]),
            storage_usd=float(budget.get("storageUsd") or estimate["storageUsd"]),
            requested_usd=budget.get("requestedUsd", estimate["requestedSpendUsd"]),
            deployment=config.name,
            # which store holds the operation: the owner and the operator
            # gate cross-check every open reservation against it
            assumptions={
                **dict(estimate["assumptions"]),
                "operationStore": store_identity(store),
            },
            operation_id=op_id,
        )
    except BudgetRefused as exc:
        op["state"] = "closed-not-attempted"
        op["closure"] = {"verdict": "never-attempted", "reason": f"budget-refused:{exc}"}
        op["stateSince"] = fmt(now)
        _history(op, "intent-recorded", "closed-not-attempted", "executor", str(exc)[:200], at=now)
        store.write(op)
        raise
    if reservation.operation_id != op_id or reservation.closed:
        # a campaign id is an operation id: anything else is not this intent's
        raise OperationConflict(f"reservation-not-this-intent:{reservation.reservation_id}")
    op.setdefault("budget", {})["reservationId"] = reservation.reservation_id
    store.write(op)
    return op


def operation_reservation(
    ledger: BudgetLedger, store: OperationStore, op: dict[str, Any]
) -> Reservation | None:
    """The ledger's OPEN reservation of this operation, found by its
    operation id when the record does not name one (a writer that died
    between the reserve and recording it): bound to this operation and
    recorded for this store, else ``None``."""
    op_id = str(op.get("operationId") or "")
    if not op_id:
        return None
    try:
        reservation = ledger.find_by_campaign(op_id)
    except (BudgetRefused, OSError, ValueError):
        return None
    if (
        reservation is None
        or reservation.operation_id != op_id
        or reservation.assumptions.get("operationStore") not in (None, store_identity(store))
    ):
        return None
    return reservation


def admission_issues(
    store: OperationStore,
    op: dict[str, Any],
    now: datetime,
    *,
    executor_identity: dict[str, Any],
) -> list[str]:
    """Why this operation may NOT send its paid create right now (empty =
    admitted). Checked again under the lock at the instant the attempt is
    recorded."""
    issues: list[str] = []
    sup = store.supervisor()
    ack = op.get("supervisorAck") or None
    lane = str(op.get("lane") or "real")
    if sup is None:
        issues.append(
            "supervisor-ack-required:no-supervisor: no resident supervisor owns this state "
            "directory (a watchdog lease file is not a supervisor and never admits a create)"
        )
    elif not supervisor_live(sup, now):
        issues.append("supervisor-ack-required:supervisor-not-live: its heartbeat is stale")
    else:
        mode = str(sup.get("mode") or "")
        if lane == "real" and mode != "resident":
            issues.append(f"supervisor-ack-required:supervisor-mode-{mode or 'unknown'}")
        if lane == "rehearsal" and mode not in ("resident", "inline-rehearsal"):
            issues.append(f"supervisor-ack-required:supervisor-mode-{mode or 'unknown'}")
        if lane == "real" and (
            sup.get("host") == executor_identity.get("host")
            and sup.get("pid") == executor_identity.get("pid")
        ):
            issues.append(
                "supervisor-not-independent: the supervisor runs inside this dispatch process"
            )
    if ack is None:
        issues.append("supervisor-ack-required:operation-not-acknowledged")
    elif sup is not None:
        if ack.get("supervisorId") != sup.get("supervisorId") or ack.get(
            "supervisorGeneration"
        ) != sup.get("generation"):
            issues.append(
                "supervisor-ack-superseded: re-acknowledgment by the current owner pending"
            )
        elif ack.get("ackDigest") != ack_digest(
            op, str(sup.get("supervisorId")), int(sup.get("generation") or 0)
        ):
            issues.append("supervisor-ack-digest-mismatch: the operation changed after its ack")
    if not (op.get("budget") or {}).get("reservationId"):
        issues.append("budget-reservation-missing")
    damaged = store.unreadable()
    if damaged:
        # an operation record nobody can parse may be a running funded Pod
        # whose deadline and spend cap nobody enforces: fail closed
        issues.append(
            f"operation-store-unreadable:{len(damaged)} record(s) cannot be parsed "
            f"({damaged[0]['file']}); nothing new is admitted until the owner recovers them"
        )
    expires = parse_ts(op.get("admissionExpiresAt"))
    if expires is None or now >= expires:
        issues.append("intent-admission-expired: open a new intent")
    deadline = parse_ts(op.get("shutdownDeadline"))
    if deadline is None or now >= deadline:
        issues.append("shutdown-deadline-passed")
    if op.get("cancelRequested"):
        issues.append("cancel-requested")
    return issues


# ── observation helpers ───────────────────────────────────────────────


def _is_price(value: Any) -> bool:
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(float(value))
        and float(value) > 0
    )


def observe_pod(op: dict[str, Any], pod: dict[str, Any] | None) -> dict[str, Any]:
    """Positive observation of every property the plan depends on.
    Each check is ``verified`` (observed and equal), ``mismatch`` (observed
    and different) or ``unknown`` (not observed) — and only ALL verified is
    compliant. ``issues`` names every non-verified check."""
    intent = op.get("intent") or {}
    record = pod or {}
    checks: dict[str, dict[str, Any]] = {}

    def check(name: str, observed: Any, ok: bool | None) -> None:
        verdict = "unknown" if ok is None else ("verified" if ok else "mismatch")
        checks[name] = {"verdict": verdict, "observed": observed}

    def equal(name: str, observed: Any, want: Any) -> None:
        check(name, observed, None if observed is None else observed == want)

    equal("identity.name", record.get("name"), intent.get("name"))
    equal("identity.tag", record.get("idempotencyKey"), intent.get("idempotencyKey"))
    equal("identity.image", record.get("imageName"), intent.get("imageName"))
    equal("identity.gpuType", record.get("gpuTypeId"), intent.get("gpuTypeId"))
    equal("identity.gpuCount", record.get("gpuCount"), intent.get("gpuCount"))
    cloud = record.get("cloudType")
    check("identity.cloud", cloud, None if cloud is None else str(cloud) in SECURE_CLOUD_VALUES)
    dc = record.get("dataCenterId")
    allowed = list(intent.get("dataCenterIds") or [])
    volume_dc = intent.get("volumeDataCenterId")
    check(
        "binding.dataCenter",
        dc,
        None if dc is None else (dc in allowed and (volume_dc is None or dc == volume_dc)),
    )
    if intent.get("networkVolumeId"):
        equal("binding.networkVolume", record.get("networkVolumeId"), intent["networkVolumeId"])
    cost = record.get("costPerHr")
    ceiling = float(intent.get("costCeilingUsdPerHour") or 0.0)
    if cost is None:
        check("price.perHour", None, None)
    elif not _is_price(cost):
        checks["price.perHour"] = {"verdict": "unknown", "observed": cost}
    else:
        check("price.perHour", float(cost), float(cost) <= ceiling)
    purpose = intent.get("volumePurpose") or "pod-volume"
    issues: list[str] = []
    for name, row in checks.items():
        verdict, observed = row["verdict"], row["observed"]
        if verdict == "verified":
            continue
        if name == "price.perHour":
            issues.append(
                f"post-create-price-exceeded:{observed}>{ceiling}"
                if verdict == "mismatch"
                else "post-create-price-unknown: no positive price observation and no verified "
                "enforceable provider cap"
            )
        elif name == "binding.networkVolume":
            issues.append(f"post-create-volume-{verdict}:{purpose}")
        elif name == "binding.dataCenter":
            issues.append(
                f"post-create-datacenter-mismatch:{observed}"
                if verdict == "mismatch"
                else "post-create-datacenter-unknown"
            )
        else:
            issues.append(f"post-create-{name.replace('.', '-')}-{verdict}")
    mismatch = any(row["verdict"] == "mismatch" for row in checks.values())
    unknown = any(row["verdict"] == "unknown" for row in checks.values())
    return {
        "kind": "post-create-verification",
        "verdict": "mismatch" if mismatch else ("unknown" if unknown else "verified"),
        "checks": {
            # the network volume id is private: report the verdict, not the id
            name: (
                {"verdict": row["verdict"]}
                if name == "binding.networkVolume"
                else {"verdict": row["verdict"], "observed": row["observed"]}
            )
            for name, row in checks.items()
        },
        "issues": issues,
        "costPerHr": cost if _is_price(cost) else None,
        "ceilingUsdPerHour": ceiling,
        "providerCapGuaranteed": PROVIDER_CAP_GUARANTEED,
        "enforceableProviderCap": None,
    }


def _pod_facts(pod: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": pod.get("id"),
        "ref": pod_ref(str(pod.get("id") or "")),
        "createdAt": pod.get("createdAt"),
        "startedAt": pod.get("startedAt"),
        "status": pod.get("status"),
        "desiredStatus": pod.get("desiredStatus"),
        "costPerHr": pod.get("costPerHr") if _is_price(pod.get("costPerHr")) else None,
        "dataCenterId": pod.get("dataCenterId"),
    }


def _bound_pod_ids(store: OperationStore) -> dict[str, str]:
    """Every Pod id any operation (open or closed) accounts for → op id."""
    out: dict[str, str] = {}
    for op in store.all():
        pod = op.get("pod") or {}
        if pod.get("id"):
            out[str(pod["id"])] = str(op["operationId"])
        for orphan in op.get("orphans") or []:
            if orphan.get("id"):
                out[str(orphan["id"])] = str(op["operationId"])
    return out


def _tag(pod: dict[str, Any]) -> Any:
    return pod.get("idempotencyKey") or (pod.get("env") or {}).get("AIVO_IDEMPOTENCY_KEY")


def earliest_billing_start(op: dict[str, Any]) -> datetime | None:
    """The EARLIEST instant this operation could have started billing:
    the first send time, the provider's createdAt/startedAt. Persisted
    once and only ever moved earlier."""
    candidates: list[datetime] = []
    stored = parse_ts((op.get("spend") or {}).get("since"))
    if stored is not None:
        candidates.append(stored)
    for attempt in op.get("attempts") or []:
        sent = parse_ts(attempt.get("sentAt"))
        if sent is not None and attempt.get("outcome") != "not-sent":
            candidates.append(sent)
    for pod in [op.get("pod") or {}, *(op.get("orphans") or [])]:
        for key in ("createdAt", "startedAt"):
            stamp = parse_ts(pod.get(key))
            if stamp is not None:
                candidates.append(stamp)
    return min(candidates) if candidates else None


def conservative_spend(op: dict[str, Any], until: datetime) -> tuple[float, dict[str, Any]]:
    """Conservative spend: every Pod behind the operation, from the
    earliest possible start to ``until``, at max(observed price,
    ceiling), plus the bound network-volume storage estimate. A pure
    function of the durable record, so a read-only operator gate can
    project it with no owner running."""
    since = earliest_billing_start(op)
    intent = op.get("intent") or {}
    ceiling = float(intent.get("costCeilingUsdPerHour") or 0.0)
    pods = [p for p in [op.get("pod"), *(op.get("orphans") or [])] if p]
    observed = [float(p["costPerHr"]) for p in pods if _is_price(p.get("costPerHr"))]
    rate = max([ceiling, *observed])
    if since is None:
        return 0.0, {"since": None, "hours": 0.0, "rate": rate, "pods": len(pods)}
    hours = max((until - since).total_seconds(), 0.0) / 3600.0
    compute = rate * hours * max(len(pods), 1)
    storage_gb = float(intent.get("storageGb") or 0.0)
    storage = storage_gb * NETWORK_VOLUME_USD_PER_GB_MONTH * (hours / HOURS_PER_MONTH)
    return round(compute + storage, 6), {
        "since": fmt(since),
        "hours": round(hours, 6),
        "rate": rate,
        "pods": max(len(pods), 1),
        "basis": "conservative: max(observed costPerHr, ceiling) x elapsed since the earliest "
        "send/createdAt, + network-volume storage estimate (no provider billing measurement)",
    }


def _resolution_anchor(op: dict[str, Any], attempt: dict[str, Any]) -> datetime | None:
    """Where the visibility window of ``attempt`` starts: its recorded
    resolution; for a resolved record that predates ``resolvedAt``, the
    end of its bounded call. ``None`` while the send is unresolved."""
    if not attempt or attempt.get("outcome") in (None, "sending"):
        return None
    resolved = parse_ts(attempt.get("resolvedAt"))
    if resolved is not None:
        return resolved
    sent = parse_ts(attempt.get("sentAt"))
    return sent + timedelta(seconds=_call_max_seconds(op)) if sent is not None else None


# ── the shared controller steps ───────────────────────────────────────


@dataclass
class StepResult:
    state: str
    detail: str = ""
    extra: dict[str, Any] = field(default_factory=dict)


class OperationController:
    """The reconcile / observe / shutdown / settle steps both the executor
    and the supervisor drive — ONE implementation of what the budget may
    do while a Pod might exist. Every step is a single bounded provider
    interaction plus a compare-and-set on the durable record."""

    actor = "controller"

    def __init__(
        self,
        store: OperationStore,
        client: RunPodClient,
        ledger: BudgetLedger,
        *,
        policy: OperationPolicy | None = None,
        clock: Clock | None = None,
    ) -> None:
        self.store = store
        self.client = client
        self.ledger = ledger
        self.policy = policy or OperationPolicy()
        self.clock: Clock = clock or _utcnow

    # overridable guard: the supervisor fences here, the executor checks its claim
    def _guard(self, op: dict[str, Any]) -> None:
        return None

    def _mutate(self, op_id: str, fn: Callable[[dict[str, Any]], None]) -> dict[str, Any]:
        def guarded(op: dict[str, Any]) -> None:
            self._guard(op)
            fn(op)

        return self.store.mutate(op_id, guarded, by=self.actor, at=self.clock())

    def reservation_disposition(self, op: dict[str, Any] | None) -> str:
        """The operation's reservation as the LEDGER holds it, read back —
        a result never claims a release that did not happen."""
        reservation_id = ((op or {}).get("budget") or {}).get("reservationId")
        if not reservation_id:
            return "none-recorded"
        try:
            reservation = self.ledger.get(str(reservation_id))
        except (BudgetRefused, OSError, ValueError) as exc:
            return f"unreadable:{type(exc).__name__}"
        if reservation is None:
            return "missing"
        if reservation.status == "reserved":
            return f"held:{reservation.hold_reason or 'reserved'}"
        return str(reservation.status)

    def _release_note(self, op: dict[str, Any] | None) -> str:
        disposition = self.reservation_disposition(op)
        if disposition == "released":
            return "its reservation is released"
        return (
            f"its reservation is NOT released ({disposition}): the resident supervisor completes "
            "the release once the ledger allows it"
        )

    def _ledger_hold(self, op: dict[str, Any], reason: str) -> None:
        reservation_id = (op.get("budget") or {}).get("reservationId")
        if reservation_id:
            with contextlib.suppress(BudgetRefused):
                self.ledger.hold(str(reservation_id), reason)

    # ── spend ────────────────────────────────────────────────────────

    def accrued_usd(self, op: dict[str, Any], until: datetime) -> tuple[float, dict[str, Any]]:
        return conservative_spend(op, until)

    def accrue(self, op_id: str) -> dict[str, Any]:
        now = self.clock()

        def fn(op: dict[str, Any]) -> None:
            amount, basis = self.accrued_usd(op, now)
            spend = dict(op.get("spend") or {})
            spend["accruedUsd"] = round(max(float(spend.get("accruedUsd") or 0.0), amount), 6)
            spend["since"] = basis.get("since") or spend.get("since")
            spend["asOf"] = fmt(now)
            spend["basis"] = basis.get("basis")
            spend["rateUsdPerHour"] = basis.get("rate")
            op["spend"] = spend

        op = self._mutate(op_id, fn)
        reservation_id = (op.get("budget") or {}).get("reservationId")
        if reservation_id:
            with contextlib.suppress(BudgetRefused):
                self.ledger.accrue(str(reservation_id), float(op["spend"]["accruedUsd"]))
        return op

    # ── reconcile (one read) ─────────────────────────────────────────

    def reconcile_step(self, op_id: str, *, find_only: bool = False) -> StepResult:
        """ONE list read for the intent's name, matched on its tag.
        ``created-unverified`` when found; ``absent-verified`` only when
        ``minEmptyReads`` CONSECUTIVE successful empty reads, every one
        taken at or after the last send's RESOLUTION (the instant its call
        returned, or — for a send whose executor vanished — the end of its
        bounded call), reach the end of the visibility window from that
        resolution; otherwise still ``reconcile-pending``. A send nobody has
        resolved yet can be FOUND but never proven absent. ``find_only``
        (the owner looking for the Pod of a create call a live executor
        still holds): a found Pod is bound as usual, but nothing else moves
        — no ``reconcile-pending``, never ``absent-verified``."""
        now = self.clock()
        op = self.store.read(op_id)
        if op is None:
            raise OperationConflict(f"operation-unknown:{op_id}")
        intent = op.get("intent") or {}
        bound = _bound_pod_ids(self.store)
        read: dict[str, Any] = {"at": fmt(now)}
        found: list[dict[str, Any]] = []
        try:
            pods = self.client.list_pods(str(intent.get("name") or ""))
            # the tag decides; a same-named Pod whose record does NOT echo a
            # tag cannot be proven foreign, so it counts as a candidate (it is
            # then observed with `identity.tag unknown` and quarantined unless
            # the tag shows up) — the conservative side of a double create
            found = [
                p
                for p in pods
                if tag_matches(op, p) is not False
                and str(p.get("name") or "") == intent.get("name")
                and (str(p.get("id") or "") not in bound or bound[str(p["id"])] == op_id)
            ]
            read["result"] = "found" if found else "empty"
        except RunPodUnavailable as exc:
            read["result"] = "error"
            read["error"] = type(exc).__name__

        def fn(current: dict[str, Any]) -> None:
            rec = dict(current.get("reconcile") or {})
            rec.setdefault("since", fmt(now))
            reads = [*list(rec.get("reads") or []), read]
            rec["reads"] = reads[-READS_CAP:]
            rec["readCount"] = int(rec.get("readCount") or 0) + 1
            last = (current.get("attempts") or [{}])[-1]
            # the anchor is when the send was RESOLVED, never the pre-lookup
            # mark: the transport's list-before-POST can hold the POST back
            anchor = _resolution_anchor(current, last)
            streak = int(rec.get("emptyStreak") or 0)
            if read["result"] != "empty":
                streak = 0
            elif anchor is not None and now >= anchor:
                streak += 1
            else:
                read["counted"] = False  # before the anchor: proves nothing
            rec["emptyStreak"] = streak
            window_end = (
                anchor + timedelta(seconds=self.policy.visibility_window_seconds)
                if anchor is not None
                else None
            )
            rec["windowEndsAt"] = fmt(window_end) if window_end is not None else None
            if found:
                ordered = sorted(found, key=lambda p: str(p.get("createdAt") or ""))
                primary = ordered[0]
                existing = current.get("pod") or {}
                if not existing.get("id"):
                    current["pod"] = {**_pod_facts(primary), "boundBy": "reconciliation"}
                    # never both the operation's Pod AND one of its orphans
                    current["orphans"] = [
                        o
                        for o in current.get("orphans") or []
                        if str(o.get("id")) != str(primary.get("id"))
                    ]
                known = {str((current.get("pod") or {}).get("id"))} | {
                    str(o.get("id")) for o in current.get("orphans") or []
                }
                for extra in ordered:
                    if str(extra.get("id")) not in known:
                        current.setdefault("orphans", []).append(
                            {**_pod_facts(extra), "detectedAt": fmt(now), "state": "detected"}
                        )
                rec["verdict"] = "found"
                if current.get("state") in ("create-in-flight", "reconcile-pending"):
                    current["state"] = "created-unverified"
                for attempt in current.get("attempts") or []:
                    if attempt.get("outcome") not in ("not-sent", "accepted") and not attempt.get(
                        "resolution"
                    ):
                        attempt["resolution"] = "found"
            elif (
                not find_only
                and window_end is not None
                and streak >= self.policy.min_empty_reads
                and now >= window_end
            ):
                rec["verdict"] = "absent-verified"
                for attempt in current.get("attempts") or []:
                    if attempt.get("outcome") not in ("not-sent", "accepted") and not attempt.get(
                        "resolution"
                    ):
                        attempt["resolution"] = "absent-verified"
            else:
                rec["verdict"] = "pending"
                if current.get("state") == "create-in-flight" and not find_only:
                    current["state"] = "reconcile-pending"
            current["reconcile"] = rec

        op = self._mutate(op_id, fn)
        reservation_id = (op.get("budget") or {}).get("reservationId")
        if found and reservation_id:
            for pod in [op.get("pod"), *(op.get("orphans") or [])]:
                if pod and pod.get("id"):
                    with contextlib.suppress(BudgetRefused):
                        self.ledger.attach_pod(str(reservation_id), str(pod["id"]))
        verdict = str((op.get("reconcile") or {}).get("verdict"))
        return StepResult(str(op.get("state")), verdict, {"read": read})

    def close_not_created(self, op_id: str, verdict: str, reason: str) -> dict[str, Any]:
        """Terminal for an operation that PROVABLY created nothing
        (``never-attempted`` / ``not-sent`` / ``absent-verified``): the only
        path by which a funded reservation is released. A record that does
        not name its reservation (its writer died between the reserve and
        recording it) gets it back by the operation id first — the release
        never silently skips a held reservation."""
        current = self.store.read(op_id) or {}
        recovered: str | None = None
        if not (current.get("budget") or {}).get("reservationId"):
            found = operation_reservation(self.ledger, self.store, current)
            recovered = found.reservation_id if found is not None else None

        def fn(op: dict[str, Any]) -> None:
            if recovered and not (op.get("budget") or {}).get("reservationId"):
                op.setdefault("budget", {})["reservationId"] = recovered
                op["budgetRecovered"] = {"reservationId": recovered, "at": fmt(self.clock())}
            if op.get("pod") and (op["pod"] or {}).get("id"):
                raise OperationConflict("close-refused:a-pod-is-bound")
            if op.get("orphans"):
                raise OperationConflict("close-refused:orphans-detected")
            attempted = [a for a in op.get("attempts") or [] if a.get("outcome") != "not-sent"]
            if verdict == "never-attempted" and attempted:
                raise OperationConflict("close-refused:an-attempt-was-sent")
            unresolved = [a for a in attempted if a.get("resolution") != "absent-verified"]
            if unresolved:
                # every POST that may have left must have its absence PROVEN
                raise OperationConflict("close-refused:absence-not-verified")
            op["state"] = (
                "closed-not-attempted" if verdict == "never-attempted" else "closed-not-created"
            )
            op["closure"] = {"verdict": verdict, "reason": reason, "at": fmt(self.clock())}
            if op.get("executor"):
                op["executor"]["releasedAt"] = fmt(self.clock())

        op = self._mutate(op_id, fn)
        reservation_id = (op.get("budget") or {}).get("reservationId")
        if reservation_id:
            evidence = {
                "verdict": verdict,
                "operationId": op_id,
                "reason": reason,
                "reconcileReads": int((op.get("reconcile") or {}).get("readCount") or 0),
                "at": fmt(self.clock()),
            }
            with contextlib.suppress(BudgetRefused):
                self.ledger.release(str(reservation_id), evidence)
        return op

    # ── observe (one read) ───────────────────────────────────────────

    def observe_step(self, op_id: str) -> StepResult:
        now = self.clock()
        op = self.store.read(op_id)
        if op is None:
            raise OperationConflict(f"operation-unknown:{op_id}")
        pod_id = str((op.get("pod") or {}).get("id") or "")
        record: dict[str, Any] | None = None
        read_error = None
        try:
            record = self.client.get_pod(pod_id) if pod_id else None
        except RunPodUnavailable as exc:
            read_error = type(exc).__name__
        verification = observe_pod(op, record)
        verification["reRead"] = record is not None
        if read_error:
            verification["readError"] = read_error

        def fn(current: dict[str, Any]) -> None:
            if record is not None:
                current["pod"] = {**(current.get("pod") or {}), **_pod_facts(record)}
            verification["observedAt"] = fmt(now)
            first = (current.get("verification") or {}).get("firstObservedAt") or fmt(now)
            verification["firstObservedAt"] = first
            current["verification"] = verification
            if current.get("state") != "created-unverified":
                return
            status = str((record or {}).get("desiredStatus") or "")
            if record is not None and status in STOPPED_STATUSES:
                current["state"] = "stopped-verified"
                current["shutdown"] = {
                    **(current.get("shutdown") or {}),
                    "reason": "provider-reports-stopped",
                    "verifiedAt": fmt(now),
                }
                return
            if verification["verdict"] == "verified":
                current["state"] = "running"
                return
            if verification["verdict"] == "mismatch":
                current["state"] = "quarantined"
                current["quarantine"] = {"at": fmt(now), "issues": verification["issues"]}
                return
            started = parse_ts(first) or now
            if now >= started + timedelta(seconds=self.policy.observation_window_seconds):
                current["state"] = "quarantined"
                current["quarantine"] = {
                    "at": fmt(now),
                    "issues": verification["issues"],
                    "reason": "observations-unknown-past-window",
                }

        op = self._mutate(op_id, fn)
        reservation_id = (op.get("budget") or {}).get("reservationId")
        if op.get("state") == "quarantined":
            self._ledger_hold(op, "quarantined")
        elif op.get("state") == "running" and reservation_id:
            with contextlib.suppress(BudgetRefused):
                # bound + verified: no longer "outcome unknown"; the attached
                # Pod still makes it unreleasable (only a settlement closes it)
                self.ledger.clear_hold(str(reservation_id), "reconcile-pending")
        return StepResult(str(op.get("state")), str(verification["verdict"]), {"v": verification})

    # ── shutdown (one pass) ──────────────────────────────────────────

    def request_shutdown(self, op_id: str, reason: str) -> dict[str, Any]:
        now = self.clock()

        def fn(op: dict[str, Any]) -> None:
            if op.get("state") in CLOSED_STATES or op.get("state") == "stopped-verified":
                return
            if op.get("state") not in (
                "running",
                "quarantined",
                "shutdown-pending",
                "created-unverified",
            ):
                raise OperationConflict(f"shutdown-not-applicable:{op.get('state')}")
            shutdown = dict(op.get("shutdown") or {})
            shutdown.setdefault("requestedAt", fmt(now))
            shutdown.setdefault("reason", reason)
            op["shutdown"] = shutdown
            op["state"] = "shutdown-pending"

        op = self._mutate(op_id, fn)
        if op.get("state") == "shutdown-pending":
            self._ledger_hold(op, "shutdown-pending")
        return op

    def shutdown_step(self, op_id: str, *, delete: bool) -> StepResult:
        """Stop (and optionally delete) EVERY Pod behind the operation by
        id, then VERIFY by reading each back. Only a verified stop moves on
        to settlement; any failure keeps the reservation held. The writes
        are convergent and keyed by the RECORDED id, so an unreadable
        provider never withholds them: a failed pre-read still sends the
        stop (and the delete); only a later successful read verifies.
        Network volumes are never mutated; their presence is re-read."""
        now = self.clock()
        op = self.store.read(op_id)
        if op is None:
            raise OperationConflict(f"operation-unknown:{op_id}")
        pods = [p for p in [op.get("pod"), *(op.get("orphans") or [])] if p and p.get("id")]
        attempt: dict[str, Any] = {"at": fmt(now), "pods": []}
        all_verified = bool(pods)
        for pod in pods:
            pod_id = str(pod["id"])
            row: dict[str, Any] = {"ref": pod_ref(pod_id)}
            read_ok = True
            try:
                current = self.client.get_pod(pod_id)
                pre = str((current or {}).get("desiredStatus") or "")
            except RunPodUnavailable as exc:
                current, pre, read_ok = None, "", False
                row["preRead"] = f"failed:{type(exc).__name__}"
            # a Pod that reads absent (404) is not written to; an UNREADABLE
            # one is — "could not look" is never "nothing to stop"
            present = current is not None or not read_ok
            if present and pre not in STOPPED_STATUSES:
                try:
                    self.client.stop_pod(pod_id)
                    row["stop"] = "ok"
                except RunPodUnavailable as exc:
                    row["stop"] = f"failed:{type(exc).__name__}"
            if delete and present and pre != "TERMINATED":
                try:
                    self.client.delete_pod(pod_id)
                    row["delete"] = "ok"
                except RunPodUnavailable as exc:
                    row["delete"] = f"failed:{type(exc).__name__}"
            absent_streaks = dict((op.get("shutdown") or {}).get("absentReads") or {})
            try:
                after = self.client.get_pod(pod_id)
                if after is None:
                    # a KNOWN id reading 404 right after our own acknowledged
                    # delete is gone; otherwise one 404 proves nothing — it
                    # must persist across minEmptyReads passes
                    row["observed"] = "absent"
                    streak = int(absent_streaks.get(pod_id, 0)) + 1
                    absent_streaks[pod_id] = streak
                    row["verified"] = row.get("delete") == "ok" or (
                        streak >= self.policy.min_empty_reads
                    )
                else:
                    absent_streaks.pop(pod_id, None)
                    status = str(after.get("desiredStatus") or "")
                    row["observed"] = status or "unknown"
                    row["verified"] = status in STOPPED_STATUSES
            except RunPodUnavailable as exc:
                absent_streaks.pop(pod_id, None)
                row["observed"] = f"read-failed:{type(exc).__name__}"
                row["verified"] = False
            row["_absent"] = absent_streaks.get(pod_id)
            all_verified = all_verified and bool(row["verified"])
            attempt["pods"].append(row)
        volumes = self._volumes_preserved(op)
        attempt["volumes"] = volumes
        streaks = {
            str(p["id"]): r.pop("_absent")
            for p, r in zip(pods, attempt["pods"], strict=True)
            if r.get("_absent")
        }
        for row in attempt["pods"]:
            row.pop("_absent", None)

        def fn(current: dict[str, Any]) -> None:
            shutdown = dict(current.get("shutdown") or {})
            attempts = [*list(shutdown.get("attempts") or []), attempt]
            shutdown["attempts"] = attempts[-20:]
            shutdown["absentReads"] = streaks
            shutdown["volumesPreserved"] = volumes["preserved"]
            if all_verified:
                shutdown["verifiedAt"] = fmt(now)
                current["state"] = "stopped-verified"
                for orphan in current.get("orphans") or []:
                    orphan["state"] = "stopped-verified"
            else:
                current["state"] = "shutdown-pending"
            current["shutdown"] = shutdown

        op = self._mutate(op_id, fn)
        if op.get("state") == "shutdown-pending":
            self._ledger_hold(op, "shutdown-pending")
        return StepResult(
            str(op.get("state")), "verified" if all_verified else "unverified", attempt
        )

    def _volumes_preserved(self, op: dict[str, Any]) -> dict[str, Any]:
        """Re-read every bound network volume. Nothing here can delete one
        (the provider protocol has no volume mutation at all); a volume that
        reads absent is an evidence alarm, an unreadable one is unknown."""
        rows: list[dict[str, Any]] = []
        for volume in (op.get("intent") or {}).get("preservedVolumes") or []:
            row: dict[str, Any] = {"purpose": volume.get("purpose"), "present": None}
            try:
                record = self.client.get_network_volume(str(volume.get("volumeId") or ""))
                row["present"] = record is not None
            except RunPodUnavailable as exc:
                row["detail"] = f"read-failed:{type(exc).__name__}"
            rows.append(row)
        preserved: bool | None
        if any(r["present"] is False for r in rows):
            preserved = False
        elif any(r["present"] is None for r in rows):
            preserved = None
        else:
            preserved = True
        return {"preserved": preserved, "volumes": rows, "mutated": False}

    # ── settle ───────────────────────────────────────────────────────

    def settle(self, op_id: str) -> dict[str, Any]:
        """A verifiably stopped operation's final accounted spend. The
        reservation is SETTLED (never released): the Pod ran and its spend
        stays counted until a provider measurement replaces it."""
        op = self.store.read(op_id)
        if op is None:
            raise OperationConflict(f"operation-unknown:{op_id}")
        if op.get("state") != "stopped-verified":
            raise OperationConflict(f"settle-refused:{op.get('state')}")
        verified_at = parse_ts((op.get("shutdown") or {}).get("verifiedAt")) or self.clock()
        final, basis = self.accrued_usd(op, verified_at)
        final = max(final, float((op.get("spend") or {}).get("accruedUsd") or 0.0))
        reservation_id = (op.get("budget") or {}).get("reservationId")
        evidence = {
            "verified": True,
            "operationId": op_id,
            "verifiedAt": fmt(verified_at),
            "pods": [
                pod_ref(str(p.get("id"))) for p in [op.get("pod"), *(op.get("orphans") or [])] if p
            ],
            "volumesPreserved": (op.get("shutdown") or {}).get("volumesPreserved"),
        }
        if reservation_id:
            self.ledger.settle(str(reservation_id), final, str(basis.get("basis")), evidence)

        def fn(current: dict[str, Any]) -> None:
            spend = dict(current.get("spend") or {})
            spend["finalUsd"] = round(final, 6)
            spend["accruedUsd"] = round(max(float(spend.get("accruedUsd") or 0.0), final), 6)
            spend["since"] = basis.get("since")
            spend["asOf"] = fmt(verified_at)
            spend["basis"] = basis.get("basis")
            current["spend"] = spend
            current["state"] = "settled"
            current["closure"] = {"verdict": "settled", "at": fmt(self.clock())}
            if current.get("executor"):
                current["executor"]["releasedAt"] = current["executor"].get("releasedAt") or fmt(
                    self.clock()
                )

        return self._mutate(op_id, fn)


# ── the executor ──────────────────────────────────────────────────────


@dataclass
class ExecutionResult:
    outcome: str  # ok | refused | hold | failed | blocked_real_env
    detail: str
    operation: dict[str, Any] | None = None
    adopted: bool = False
    issues: list[str] = field(default_factory=list)

    @property
    def pod_id(self) -> str | None:
        pod = (self.operation or {}).get("pod") or {}
        return str(pod.get("id")) if pod.get("id") else None


class _ClaimKeeper:
    """A daemon thread that renews one executor claim every ``interval``
    real seconds until stopped, or until the claim is lost (fenced by a
    newer executor or closed by the supervisor). A transient store error is
    retried on the next beat; the claim's TTL absorbs a few misses."""

    def __init__(self, executor: FundedCreateExecutor, op_id: str, interval: float) -> None:
        self.executor = executor
        self.op_id = op_id
        self.interval = float(interval)
        self.beats = 0
        self.lost: str | None = None
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    def start(self) -> None:
        if self.interval <= 0:
            return
        self._thread = threading.Thread(
            target=self._loop, name=f"claim-keeper:{self.op_id}", daemon=True
        )
        self._thread.start()

    def _loop(self) -> None:
        while not self._stop.wait(self.interval):
            try:
                self.executor._heartbeat(self.op_id)
                self.beats += 1
            except OperationConflict as exc:
                self.lost = str(exc)
                return
            except (OSError, ValueError):
                continue

    def stop(self) -> None:
        self._stop.set()
        if self._thread is not None and self._thread is not threading.current_thread():
            self._thread.join(timeout=max(self.interval, 1.0) + 5.0)


class FundedCreateExecutor(OperationController):
    """The ONE accountable executor of a funded create. See the module
    docstring for the protocol; :meth:`run` is resumable at every state."""

    actor = "executor"

    def __init__(
        self,
        store: OperationStore,
        client: RunPodClient,
        ledger: BudgetLedger,
        *,
        lane: str = "real",
        policy: OperationPolicy | None = None,
        clock: Clock | None = None,
        sleep: Callable[[float], None] | None = None,
        on_wait: Callable[[], object] | None = None,
        identity: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(store, client, ledger, policy=policy, clock=clock)
        if lane not in ("real", "rehearsal"):
            raise ValueError(f"unknown-lane:{lane}")
        if lane == "rehearsal" and getattr(client, "pods", None) is None:
            raise ValueError("rehearsal-lane-needs-the-in-memory-plane")
        self.lane = lane
        self.sleep: Callable[[float], None] = sleep or _real_sleep
        self.on_wait = on_wait
        self.identity = dict(identity or local_identity())
        self.executor_id = uuid.uuid4().hex

    # ── claim ────────────────────────────────────────────────────────

    def _guard(self, op: dict[str, Any]) -> None:
        claim = op.get("executor") or {}
        if claim.get("executorId") != self.executor_id or claim.get("releasedAt"):
            raise OperationConflict("executor-claim-lost")

    def _claim(self, op_id: str) -> bool:
        now = self.clock()

        def fn(op: dict[str, Any]) -> None:
            claim = op.get("executor") or {}
            if claim and claim.get("executorId") != self.executor_id and executor_live(op, now):
                raise OperationConflict("operation-in-progress")
            previous = claim.get("executorId") if claim else None
            if previous and previous != self.executor_id:
                # the previous executor is gone: a send it never resolved is
                # potentially applied, resolved at the end of its bounded call
                resolve_abandoned_sends(op, now, "executor-lost-during-send")
            op["executor"] = {
                "executorId": self.executor_id,
                "host": self.identity.get("host"),
                "pid": self.identity.get("pid"),
                "claimedAt": fmt(now),
                "heartbeatAt": fmt(now),
                "ttlSeconds": self.policy.executor_ttl_seconds,
                "releasedAt": None,
                "tookOverFrom": previous,
            }

        try:
            self.store.mutate(op_id, fn, by=self.actor, at=now)
        except OperationConflict:
            return False
        return True

    def _heartbeat(self, op_id: str) -> None:
        now = self.clock()

        def fn(op: dict[str, Any]) -> None:
            op["executor"]["heartbeatAt"] = fmt(now)

        self._mutate(op_id, fn)

    @contextlib.contextmanager
    def _keeper(self, op_id: str) -> Iterator[_ClaimKeeper]:
        """Heartbeat the claim from a daemon thread for as long as this
        executor drives the operation — above all while a provider call
        blocks (a paged list-before-POST lookup plus the POST can outlast the
        claim TTL). The thread dies with the process, so a dead executor's
        claim still goes stale; a lost claim stops the keeper at once."""
        keeper = _ClaimKeeper(self, op_id, self.policy.executor_heartbeat_seconds)
        keeper.start()
        try:
            yield keeper
        finally:
            keeper.stop()

    def _release_claim(self, op_id: str) -> None:
        def fn(op: dict[str, Any]) -> None:
            claim = op.get("executor") or {}
            if claim.get("executorId") == self.executor_id:
                claim["releasedAt"] = fmt(self.clock())

        with contextlib.suppress(OperationConflict):
            self.store.mutate(op_id, fn, by=self.actor)

    def _wait(self, seconds: float, op_id: str) -> None:
        if self.on_wait is not None:
            self.on_wait()
        if seconds > 0:
            self.sleep(seconds)
        self._heartbeat(op_id)

    # ── cancellation ─────────────────────────────────────────────────

    def _record_cancel(self, op_id: str, reason: str) -> None:
        """Best effort on the way out of a cancelled dispatch: the request is
        recorded durably; an intent that never sent anything is closed (its
        reservation released); anything that MAY have been sent stays
        ``reconcile-pending`` for the supervisor, the claim handed over."""
        now = self.clock()

        def fn(op: dict[str, Any]) -> None:
            op["cancelRequested"] = {"at": fmt(now), "by": "dispatch", "reason": reason}
            for attempt in op.get("attempts") or []:
                if attempt.get("outcome") == "sending":
                    # interrupted INSIDE the call: the POST may have left up
                    # to this instant, so the window starts here
                    attempt["outcome"] = "ambiguous"
                    attempt["cause"] = "dispatch-cancelled-during-send"
                    attempt["resolvedAt"] = fmt(now)
                    op["state"] = "reconcile-pending"

        def release(op: dict[str, Any]) -> None:
            claim = op.get("executor") or {}
            if claim.get("executorId") == self.executor_id and not claim.get("releasedAt"):
                claim["releasedAt"] = fmt(now)

        with contextlib.suppress(OperationConflict, OSError):
            op = self.store.mutate(op_id, fn, by=self.actor, at=now)
            if op.get("state") in ("intent-recorded", "acknowledged") and not [
                a for a in op.get("attempts") or [] if a.get("outcome") != "not-sent"
            ]:
                # still holding the claim: close it ourselves (never-attempted)
                self.close_not_created(op_id, "never-attempted", "dispatch-cancelled")
        with contextlib.suppress(OperationConflict, OSError):
            self.store.mutate(op_id, release, by=self.actor)

    # ── the run ──────────────────────────────────────────────────────

    def run(self, config: DeploymentConfig, spec: dict[str, Any]) -> ExecutionResult:
        try:
            op, _created = record_intent(
                self.store,
                self.ledger,
                config,
                spec,
                policy=self.policy,
                lane=self.lane,
                now=self.clock(),
            )
        except BudgetRefused as exc:
            return ExecutionResult("refused", str(exc), None, issues=[str(exc)])
        except OperationConflict as exc:
            return ExecutionResult("refused", str(exc), None, issues=[str(exc)])
        op_id = str(op["operationId"])
        if op.get("state") == "running":
            return ExecutionResult("ok", "adopted: the operation is already running", op, True)
        if not self._claim(op_id):
            return ExecutionResult(
                "hold",
                f"operation-in-progress:{op_id}: another live executor owns this create; "
                "nothing was sent by this caller",
                self.store.read(op_id),
            )
        try:
            with self._keeper(op_id):
                return self._drive(op_id, spec)
        except KeyboardInterrupt:
            self._record_cancel(op_id, "KeyboardInterrupt/SIGTERM")
            raise
        except OperationConflict as exc:
            return ExecutionResult(
                "hold",
                f"{exc}: the operation moved on under another owner (supervisor or a newer "
                "executor); its durable record is authoritative",
                self.store.read(op_id),
                issues=[str(exc)],
            )

    def _drive(self, op_id: str, spec: dict[str, Any]) -> ExecutionResult:
        adopted = False
        inline_started = self.clock()
        while True:
            op = self.store.read(op_id)
            assert op is not None
            state = str(op.get("state"))
            if state in ("intent-recorded", "acknowledged"):
                refused = self._await_admission(op_id)
                if refused is not None:
                    return refused
                result = self._attempt(op_id, spec)
                if result is not None:
                    return result
                continue
            if state in ("create-in-flight", "reconcile-pending"):
                step = self.reconcile_step(op_id)
                if step.detail == "found":
                    adopted = adopted or self._adopted(op_id)
                    continue
                if step.detail == "absent-verified":
                    op = self.store.read(op_id) or op
                    sent = [a for a in op.get("attempts") or [] if a.get("outcome") != "not-sent"]
                    if len(sent) < self.policy.max_create_attempts and not op.get(
                        "cancelRequested"
                    ):
                        self._rearm(op_id)
                        continue
                    closed = self.close_not_created(
                        op_id, "absent-verified", "create-not-applied-after-verified-absence"
                    )
                    self._release_claim(op_id)
                    return ExecutionResult(
                        "failed",
                        "create-not-applied: absence verified over the visibility window after "
                        f"{len(sent)} attempt(s); {self._release_note(closed)}",
                        closed,
                    )
                if (self.clock() - inline_started).total_seconds() >= (
                    self.policy.inline_reconcile_budget_seconds
                ):
                    self._release_claim(op_id)
                    return ExecutionResult(
                        "hold",
                        "create-outcome-unknown: reconcile-pending — the budget stays reserved and "
                        "the supervisor keeps reconciling; never re-run the create by hand",
                        self.store.read(op_id),
                        issues=["reconcile-pending"],
                    )
                self._wait(self.policy.read_interval_seconds, op_id)
                continue
            if state == "created-unverified":
                step = self.observe_step(op_id)
                if step.state == "created-unverified":
                    self._wait(self.policy.observation_interval_seconds, op_id)
                continue
            if state == "running":
                self._release_claim(op_id)
                op = self.store.read(op_id)
                return ExecutionResult(
                    "ok", "adopted" if adopted else "created", op, adopted=adopted
                )
            if state in ("quarantined", "shutdown-pending"):
                if state == "quarantined":
                    self.request_shutdown(op_id, "post-create-quarantine")
                step = self.shutdown_step(op_id, delete=True)
                if step.state == "stopped-verified":
                    continue
                self._release_claim(op_id)
                op = self.store.read(op_id)
                issues = list(((op or {}).get("quarantine") or {}).get("issues") or [])
                return ExecutionResult(
                    "hold",
                    "shutdown-pending: the compensating stop/delete is NOT verified; the "
                    "reservation stays held and the supervisor keeps retrying — "
                    + "; ".join(f"refused:{i}" for i in issues),
                    op,
                    issues=issues,
                )
            if state == "stopped-verified":
                settled = self.settle(op_id)
                issues = list((settled.get("quarantine") or {}).get("issues") or [])
                self._release_claim(op_id)
                detail = "; ".join(f"refused:{i}" for i in issues) or "stopped before admission"
                return ExecutionResult("refused", detail, settled, issues=issues)
            # closed states
            return ExecutionResult(
                "failed" if state == "closed-not-created" else "refused",
                f"{state}:{(op.get('closure') or {}).get('reason')}",
                op,
            )

    def _adopted(self, op_id: str) -> bool:
        op = self.store.read(op_id) or {}
        return (op.get("pod") or {}).get("boundBy") == "reconciliation"

    def _rearm(self, op_id: str) -> None:
        """After VERIFIED absence: back to admission for a bounded re-attempt.
        The absence verdict stays on record until a new send resets it.
        Compare-and-set: only from ``reconcile-pending`` with that verdict,
        no Pod bound and no cancellation — an owner that meanwhile found a
        Pod, or is stopping one at its deadline, is never rewound into a
        state that could send another create."""

        def fn(op: dict[str, Any]) -> None:
            if (
                op.get("state") not in ("create-in-flight", "reconcile-pending")
                or (op.get("reconcile") or {}).get("verdict") != "absent-verified"
                or (op.get("pod") or {}).get("id")
                or op.get("orphans")
                or op.get("cancelRequested")
            ):
                raise OperationConflict(f"rearm-refused:{op.get('state')}")
            op["state"] = "acknowledged"

        self._mutate(op_id, fn)

    def _close_refused(self, op_id: str, issues: list[str]) -> ExecutionResult:
        op = self.store.read(op_id) or {}
        sent = [a for a in op.get("attempts") or [] if a.get("outcome") != "not-sent"]
        verdict = "absent-verified" if sent else "never-attempted"
        closed = self.close_not_created(
            op_id, verdict, "admission-refused:" + ";".join(issues)[:300]
        )
        return ExecutionResult(
            "refused",
            "; ".join(issues)
            + " — nothing (further) was sent; the intent is closed and "
            + self._release_note(closed),
            closed,
            issues=issues,
        )

    def _await_admission(self, op_id: str) -> ExecutionResult | None:
        waited = 0.0
        waits = 0
        while True:
            op = self.store.read(op_id)
            assert op is not None
            issues = admission_issues(self.store, op, self.clock(), executor_identity=self.identity)
            if not issues:
                return None
            permanent = [
                i
                for i in issues
                if i.startswith(
                    (
                        "intent-admission-expired",
                        "shutdown-deadline-passed",
                        "cancel",
                        "supervisor-not-independent",
                        "budget-reservation-missing",
                        "supervisor-ack-required:no-supervisor",
                        "operation-store-unreadable",
                    )
                )
            ]
            if permanent or (waits > 0 and waited >= self.policy.ack_wait_seconds):
                return self._close_refused(op_id, issues)
            self._wait(self.policy.ack_poll_seconds, op_id)
            waits += 1
            waited += self.policy.ack_poll_seconds

    def _attempt(self, op_id: str, spec: dict[str, Any]) -> ExecutionResult | None:
        now = self.clock()

        def mark(op: dict[str, Any]) -> None:
            if op.get("state") not in ("intent-recorded", "acknowledged"):
                raise OperationConflict(f"state-moved:{op.get('state')}")
            issues = admission_issues(self.store, op, now, executor_identity=self.identity)
            if op.get("specDigest") != _digest(spec):
                # the ack covers specDigest: what is POSTed must be exactly
                # the request the intent recorded and the owner acknowledged
                issues.append(
                    "spec-digest-mismatch: the request this dispatch would send is not the one "
                    "the intent recorded and the supervisor acknowledged"
                )
            if issues:
                raise AdmissionRefused(issues)
            sent = [a for a in op.get("attempts") or [] if a.get("outcome") != "not-sent"]
            if len(sent) >= self.policy.max_create_attempts:
                raise OperationConflict("max-create-attempts-reached")
            op.setdefault("attempts", []).append(
                {
                    "attempt": len(op.get("attempts") or []) + 1,
                    # the call STARTS here (the transport may look up first);
                    # it cannot outlast callBoundAt on the pinned transport
                    "sentAt": fmt(now),
                    "callBoundAt": fmt(
                        now + timedelta(seconds=self.policy.create_call_max_seconds)
                    ),
                    "outcome": "sending",
                }
            )
            op["state"] = "create-in-flight"
            # a new send invalidates any earlier absence proof
            rec = dict(op.get("reconcile") or {})
            rec["verdict"] = None
            rec["emptyStreak"] = 0
            op["reconcile"] = rec
            spend = dict(op.get("spend") or {})
            spend["since"] = spend.get("since") or fmt(now)
            op["spend"] = spend

        try:
            op = self._mutate(op_id, mark)
        except AdmissionRefused as exc:
            return self._close_refused(op_id, exc.issues)
        except OperationConflict as exc:
            return ExecutionResult("hold", str(exc), self.store.read(op_id), issues=[str(exc)])
        # the reservation is HELD from the instant a POST may leave
        self._ledger_hold(op, "reconcile-pending")
        key = str(op["idempotencyKey"])
        try:
            pod = self.client.create_pod(spec, key)
        except RunPodNotSent as exc:
            self._resolve_attempt(op_id, "not-sent", type(exc).__name__)
            closed = self.close_not_created(op_id, "not-sent", f"not-sent:{exc}"[:300])
            return ExecutionResult(
                "blocked_real_env",
                f"nothing was sent (control plane unreachable, unconfigured or the request "
                f"refused before sending): {exc}",
                closed,
            )
        except RunPodProviderError as exc:
            # a definitive refusal — still reconciled before the budget moves
            self._resolve_attempt(op_id, "refused-by-provider", f"http-{exc.status}")
            return None
        except (RunPodResponseLost, RunPodUnavailable) as exc:
            status = getattr(exc, "status", None)
            self._resolve_attempt(
                op_id, "ambiguous", f"{type(exc).__name__}" + (f":http-{status}" if status else "")
            )
            return None
        except Exception as exc:
            # anything else after the send began is POTENTIALLY APPLIED
            self._resolve_attempt(op_id, "ambiguous", f"unexpected:{type(exc).__name__}")
            return None
        pod_id = str((pod or {}).get("id") or "")
        bound = _bound_pod_ids(self.store)
        if not pod_id:
            self._resolve_attempt(op_id, "ambiguous", "success-without-pod-id")
            return None
        if pod_id in bound and bound[pod_id] != op_id:
            # the transport's list-before-POST returned a Pod ANOTHER
            # (settled) operation accounts for: nothing new was created
            self._resolve_attempt(op_id, "not-sent", "key-held-by-a-settled-pod")
            closed = self.close_not_created(
                op_id, "not-sent", "idempotency-key-held-by-an-accounted-pod: use a new key"
            )
            return ExecutionResult(
                "refused",
                "idempotency-key-held-by-an-accounted-pod: a stopped Pod of a settled operation "
                "still carries this key; delete it or roll a new idempotency key",
                closed,
            )

        def accept(op: dict[str, Any]) -> None:
            state = str(op.get("state"))
            last = op["attempts"][-1]
            if last.get("outcome") != "sending" and last.get("resolvedAt"):
                # an owner resolved this send as abandoned while it ran
                last["abandonedResolution"] = {
                    "cause": last.get("cause"),
                    "at": last.get("resolvedAt"),
                }
            last["outcome"] = "accepted"
            last["resolvedAt"] = fmt(self.clock())
            bound = (op.get("pod") or {}).get("id")
            if state in ("create-in-flight", "reconcile-pending"):
                if not bound:
                    op["pod"] = {**_pod_facts(pod), "boundBy": "create-response"}
                elif str(bound) != pod_id:
                    op.setdefault("orphans", []).append(
                        {**_pod_facts(pod), "detectedAt": fmt(self.clock()), "state": "detected"}
                    )
                op["state"] = "created-unverified"
                return
            # the owner moved this operation on while the call was in flight
            # (reconciled it, quarantined it, is stopping it): the late
            # response is RECORDED, never allowed to rewind the state
            known = {str(bound)} | {str(o.get("id")) for o in op.get("orphans") or []}
            if pod_id not in known:
                op.setdefault("orphans", []).append(
                    {**_pod_facts(pod), "detectedAt": fmt(self.clock()), "state": "detected"}
                )
            last["lateResponse"] = {"at": fmt(self.clock()), "stateWas": state}

        op = self._mutate(op_id, accept)
        reservation_id = (op.get("budget") or {}).get("reservationId")
        if reservation_id:
            with contextlib.suppress(BudgetRefused):
                self.ledger.attach_pod(str(reservation_id), pod_id)
        return None

    def _resolve_attempt(self, op_id: str, outcome: str, cause: str) -> None:
        now = self.clock()

        def fn(op: dict[str, Any]) -> None:
            last = op["attempts"][-1]
            earlier = parse_ts(last.get("resolvedAt"))
            if earlier is not None:
                # resolved as ABANDONED by an owner while this call was still
                # running: keep the later instant, and the reads taken before
                # this call returned prove nothing about it
                last["abandonedResolution"] = {"cause": last.get("cause"), "at": fmt(earlier)}
                rec = dict(op.get("reconcile") or {})
                rec["emptyStreak"] = 0
                op["reconcile"] = rec
            last["outcome"] = outcome
            last["cause"] = cause
            last["resolvedAt"] = fmt(max(now, earlier) if earlier is not None else now)
            if outcome != "not-sent" and op.get("state") == "create-in-flight":
                op["state"] = "reconcile-pending"

        self._mutate(op_id, fn)


def _real_sleep(seconds: float) -> None:
    import time

    time.sleep(seconds)


def summarize(op: dict[str, Any] | None) -> dict[str, Any] | None:
    """The operator/receipt projection of an operation: bounded ids, no
    provider Pod id, no volume id."""
    if not op:
        return None
    budget = op.get("budget") or {}
    pod = op.get("pod") or {}
    return {
        "operationId": op.get("operationId"),
        "generation": op.get("generation"),
        "lane": op.get("lane"),
        "state": op.get("state"),
        "deployment": op.get("deployment"),
        "idempotencyKey": op.get("idempotencyKey"),
        "attempts": [
            {k: a.get(k) for k in ("attempt", "sentAt", "outcome", "cause", "resolution")}
            for a in op.get("attempts") or []
        ],
        "reconcileVerdict": (op.get("reconcile") or {}).get("verdict"),
        "reconcileReads": (op.get("reconcile") or {}).get("readCount"),
        "podRef": pod_ref(str(pod.get("id") or "")) if pod.get("id") else None,
        "orphanRefs": [pod_ref(str(o.get("id"))) for o in op.get("orphans") or []],
        "shutdownDeadline": op.get("shutdownDeadline"),
        "reservationId": budget.get("reservationId"),
        "estimatedUsd": budget.get("estimatedUsd"),
        "spend": op.get("spend"),
        "supervisorAcknowledged": bool(op.get("supervisorAck")),
        "cancelRequested": bool(op.get("cancelRequested")),
        "closure": op.get("closure"),
    }
