"""Spend enforcement BEFORE and AROUND a paid create (C04).

The pack's C04 finding: a $99/hour Pod came back against a $2.50/hour
declaration and every price/time/idle/spend field was dropped. Now:

  * :func:`validate_price` — the provider's CURRENT quote for the exact
    GPU type / data center / Secure Cloud must be at or under the
    template's ``costCeilingUsdPerHour`` AND fresh (``observedAt`` within
    ``max_quote_age_seconds``) AND available: ``price-exceeds-ceiling``,
    ``price-quote-stale``, ``capacity-unavailable``, ``price-unavailable``
    refuse before any POST;
  * :class:`BudgetLedger` — a durable JSON ledger under an ``fcntl`` file
    lock: :meth:`reserve` respects ``aggregateCapUsd`` across CONCURRENT
    reservations (threads or processes), is idempotent per campaign id,
    :meth:`release` frees, :meth:`record_measured` replaces the estimate
    with the provider-measured cost;
  * :func:`conservative_reservation` — RunPod on-demand Pods carry NO
    provider-guaranteed cost cap (``providerCapGuaranteed: false``,
    always), so the reservation is ceiling x max run hours + a storage
    estimate, and the lifecycle verifies the created Pod's ``costPerHr``
    promptly and shuts it down when it exceeds the ceiling;
  * :func:`reconcile_create` — after a lost POST response the Pod list is
    consulted by idempotency key BEFORE any retry: one request can never
    produce two paid Pods.

P09 (F7 probe (b): a failed stop AND delete still released the budget):
a reservation now carries its funded ``operationId``, an ``accruedUsd``
that only ever grows, and a ``holdReason`` (``reconcile-pending`` /
``quarantined`` / ``shutdown-pending``). While a Pod might exist it counts
``max(estimate, accrued)`` against the cap and :meth:`BudgetLedger.release`
REFUSES it: a reservation with an attached Pod, a hold, or an operation id
is freed only with evidence that nothing was ever created
(``never-attempted`` / ``not-sent`` / ``absent-verified``); a Pod that did
run is :meth:`BudgetLedger.settle`-d with evidence that it is verifiably
stopped/deleted, and keeps counting its accounted spend (``settledUsd``,
later replaceable by ``measuredSpendUsd``) — never zero.

Spend vocabulary in every receipt: ``requestedSpendUsd`` (what the
template asks for), ``estimatedSpendUsd`` (the conservative reservation),
``accruedUsd`` (conservative spend so far), ``settledUsd`` (final accounted
spend of a verifiably stopped Pod), ``measuredSpendUsd`` (provider billing;
null until measured). Nothing here calls a quote a "hard cap". Stdlib-only.
"""

from __future__ import annotations

import contextlib
import errno
import fcntl
import json
import os
import uuid
from collections.abc import Iterator
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import TYPE_CHECKING, Any

from aivo_runpod.client import RunPodClient, RunPodUnavailable, scrub

if TYPE_CHECKING:
    from aivo_runpod.config import DeploymentConfig

LEDGER_KIND = "runpod-budget-ledger/1"
DEFAULT_MAX_QUOTE_AGE_SECONDS = 300.0
#: An inference Pod has no maxRunHours; its reservation covers this horizon.
DEFAULT_SERVING_RESERVATION_HOURS = 24.0
#: Network-volume storage rate used ONLY for the conservative estimate; it
#: is recorded in the reservation as an assumption, never as a measurement.
NETWORK_VOLUME_USD_PER_GB_MONTH = 0.07
HOURS_PER_MONTH = 730.0
#: RunPod on-demand Pods: the quote is a price, not a guaranteed ceiling.
PROVIDER_CAP_GUARANTEED = False

RESERVATION_STATUSES: tuple[str, ...] = ("reserved", "measured", "settled", "released")
#: Why a reservation is held while a Pod might exist (P09).
HOLD_REASONS: tuple[str, ...] = ("reconcile-pending", "quarantined", "shutdown-pending")
#: Evidence verdicts that prove NO Pod was ever created from a reservation.
RELEASABLE_VERDICTS: tuple[str, ...] = ("never-attempted", "not-sent", "absent-verified")


class BudgetRefused(ValueError):
    """A reservation or price check that the approved plan forbids."""


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _write_all(fd: int, data: bytes) -> None:
    """``os.write`` may write FEWER bytes than asked (a full disk, a signal,
    a quota): keep writing the remainder, and fail loudly on no progress —
    a short write must never be fsynced and renamed into place."""
    view = memoryview(data)
    while view:
        written = os.write(fd, view)
        if written <= 0:
            raise OSError(errno.EIO, f"short-write: {len(view)} of {len(data)} bytes unwritten")
        view = view[written:]


def durable_write_json(path: Path, doc: dict[str, Any]) -> None:
    """tmp → write ALL bytes → fsync → rename → fsync(dir): a crash or a
    failed write leaves the old document (the temp file is removed), a
    returned write is the complete new one and survives power loss."""
    durable_write_bytes(path, (json.dumps(doc, indent=2, sort_keys=True) + "\n").encode("utf-8"))


def durable_write_bytes(path: Path, data: bytes) -> None:
    """:func:`durable_write_json` for raw bytes."""
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f"{path.name}.{os.getpid()}.tmp")
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    try:
        try:
            _write_all(fd, data)
            os.fsync(fd)
        finally:
            os.close(fd)
    except BaseException:
        with contextlib.suppress(OSError):
            os.unlink(tmp)
        raise
    os.replace(tmp, path)
    with contextlib.suppress(OSError):
        dir_fd = os.open(path.parent, os.O_RDONLY)
        try:
            os.fsync(dir_fd)
        finally:
            os.close(dir_fd)


def _parse_utc(value: Any) -> datetime | None:
    if not isinstance(value, str) or not value:
        return None
    try:
        return datetime.strptime(value, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=UTC)
    except ValueError:
        try:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
        return parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)


# ── reservations ──────────────────────────────────────────────────────


@dataclass
class Reservation:
    reservation_id: str
    campaign_id: str
    deployment: str
    requested_usd: float | None
    estimated_usd: float
    hourly_rate: float
    max_hours: float
    storage_usd: float
    status: str = "reserved"
    pod_id: str | None = None
    measured_usd: float | None = None
    created_at: str = field(default_factory=_now)
    updated_at: str = field(default_factory=_now)
    provider_cap_guaranteed: bool = PROVIDER_CAP_GUARANTEED
    assumptions: dict[str, Any] = field(default_factory=dict)
    # ── P09 ──────────────────────────────────────────────────────────
    operation_id: str | None = None
    accrued_usd: float = 0.0
    settled_usd: float | None = None
    hold_reason: str | None = None
    settlement: dict[str, Any] | None = None
    release_evidence: dict[str, Any] | None = None
    over_cap: bool = False
    extra_pod_ids: list[str] = field(default_factory=list)

    def counted_usd(self) -> float:
        """What this reservation holds against the aggregate cap. While a
        Pod might exist that is never less than the estimate; after a
        verified stop it is the accounted (settled / measured) spend."""
        if self.status == "released":
            return 0.0
        if self.measured_usd is not None:
            return max(float(self.measured_usd), 0.0)
        if self.status == "settled":
            return max(float(self.settled_usd or 0.0), 0.0)
        return max(float(self.estimated_usd), float(self.accrued_usd or 0.0))

    def to_dict(self) -> dict[str, Any]:
        return {
            "reservationId": self.reservation_id,
            "campaignId": self.campaign_id,
            "deployment": self.deployment,
            "requestedSpendUsd": self.requested_usd,
            "estimatedSpendUsd": self.estimated_usd,
            "measuredSpendUsd": self.measured_usd,
            "hourlyRateUsd": self.hourly_rate,
            "maxHours": self.max_hours,
            "storageUsd": self.storage_usd,
            "status": self.status,
            "podId": self.pod_id,
            "createdAt": self.created_at,
            "updatedAt": self.updated_at,
            "providerCapGuaranteed": self.provider_cap_guaranteed,
            "assumptions": dict(self.assumptions),
            "operationId": self.operation_id,
            "accruedUsd": self.accrued_usd,
            "settledUsd": self.settled_usd,
            "holdReason": self.hold_reason,
            "settlement": dict(self.settlement) if self.settlement else None,
            "releaseEvidence": dict(self.release_evidence) if self.release_evidence else None,
            "overCap": self.over_cap,
            "extraPodIds": list(self.extra_pod_ids),
            "countedUsd": round(self.counted_usd(), 6),
        }

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> Reservation:
        return cls(
            reservation_id=str(raw.get("reservationId") or ""),
            campaign_id=str(raw.get("campaignId") or ""),
            deployment=str(raw.get("deployment") or ""),
            requested_usd=raw.get("requestedSpendUsd"),
            estimated_usd=float(raw.get("estimatedSpendUsd") or 0.0),
            hourly_rate=float(raw.get("hourlyRateUsd") or 0.0),
            max_hours=float(raw.get("maxHours") or 0.0),
            storage_usd=float(raw.get("storageUsd") or 0.0),
            status=str(raw.get("status") or "reserved"),
            pod_id=raw.get("podId"),
            measured_usd=raw.get("measuredSpendUsd"),
            created_at=str(raw.get("createdAt") or _now()),
            updated_at=str(raw.get("updatedAt") or _now()),
            provider_cap_guaranteed=bool(raw.get("providerCapGuaranteed", False)),
            assumptions=dict(raw.get("assumptions") or {}),
            operation_id=raw.get("operationId"),
            accrued_usd=float(raw.get("accruedUsd") or 0.0),
            settled_usd=raw.get("settledUsd"),
            hold_reason=raw.get("holdReason"),
            settlement=dict(raw["settlement"]) if raw.get("settlement") else None,
            release_evidence=dict(raw["releaseEvidence"]) if raw.get("releaseEvidence") else None,
            over_cap=bool(raw.get("overCap", False)),
            extra_pod_ids=[str(p) for p in raw.get("extraPodIds") or []],
        )

    @property
    def closed(self) -> bool:
        return self.status in ("released", "settled")


class BudgetLedger:
    """Durable JSON ledger with an ``fcntl`` lock: every read-modify-write
    of the reservations runs under ``with ledger.lock():``, so two
    operators (threads or processes) reserving at once cannot both fit
    into the last dollar of the aggregate cap."""

    def __init__(self, path: str | Path, aggregate_cap_usd: float | None = None) -> None:
        self.path = Path(path)
        self._cap_arg = aggregate_cap_usd

    @property
    def lock_path(self) -> Path:
        return self.path.with_name(self.path.name + ".lock")

    @contextlib.contextmanager
    def lock(self) -> Iterator[None]:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.lock_path.open("a+", encoding="utf-8") as handle:
            fcntl.flock(handle.fileno(), fcntl.LOCK_EX)
            try:
                yield
            finally:
                fcntl.flock(handle.fileno(), fcntl.LOCK_UN)

    # ── document ─────────────────────────────────────────────────────

    def _read(self) -> dict[str, Any]:
        if self.path.is_file():
            doc = json.loads(self.path.read_text(encoding="utf-8"))
            if doc.get("kind") != LEDGER_KIND:
                raise BudgetRefused(f"ledger-kind-mismatch:{doc.get('kind')!r}")
            if self._cap_arg is not None and doc.get("aggregateCapUsd") != self._cap_arg:
                raise BudgetRefused(
                    f"ledger-cap-mismatch:{doc.get('aggregateCapUsd')}!={self._cap_arg}: "
                    "an existing ledger's aggregate cap is changed by an explicit edit, "
                    "never by a caller's argument"
                )
            return doc
        if self._cap_arg is None or self._cap_arg <= 0:
            raise BudgetRefused(
                "aggregate-cap-required: a new ledger needs a positive aggregateCapUsd"
            )
        return {
            "kind": LEDGER_KIND,
            "aggregateCapUsd": float(self._cap_arg),
            "providerCapGuaranteed": PROVIDER_CAP_GUARANTEED,
            "createdAt": _now(),
            "reservations": [],
        }

    def _write(self, doc: dict[str, Any]) -> None:
        doc["updatedAt"] = _now()
        durable_write_json(self.path, doc)

    @staticmethod
    def _reservations(doc: dict[str, Any]) -> list[Reservation]:
        return [Reservation.from_dict(r) for r in doc.get("reservations") or []]

    @staticmethod
    def _outstanding(reservations: list[Reservation]) -> float:
        return round(sum(r.counted_usd() for r in reservations), 6)

    # ── operations ───────────────────────────────────────────────────

    def reserve(
        self,
        campaign_id: str,
        estimated_usd: float,
        hourly_rate: float,
        max_hours: float,
        storage_usd: float,
        requested_usd: float | None = None,
        deployment: str = "",
        assumptions: dict[str, Any] | None = None,
        operation_id: str | None = None,
        force_over_cap: bool = False,
    ) -> Reservation:
        """Reserve under the aggregate cap (idempotent per campaign id).

        ``force_over_cap`` exists for ONE caller: the supervisor accounting
        a Pod that ALREADY exists (an orphan). Spend that is happening is
        recorded even past the cap (``overCap: true``, surfaced to the
        operator) — refusing to record it would hide real spend."""
        if not campaign_id.strip():
            raise BudgetRefused("campaign-id-required")
        if estimated_usd <= 0:
            raise BudgetRefused(f"estimated-spend-not-positive:{estimated_usd}")
        with self.lock():
            doc = self._read()
            reservations = self._reservations(doc)
            for existing in reservations:
                if existing.campaign_id == campaign_id and not existing.closed:
                    return existing  # idempotent: one campaign, one reservation
            cap = float(doc["aggregateCapUsd"])
            outstanding = self._outstanding(reservations)
            over_cap = outstanding + estimated_usd > cap + 1e-9
            if over_cap and not force_over_cap:
                raise BudgetRefused(
                    f"budget-aggregate-cap-exceeded:{round(outstanding + estimated_usd, 6)}>{cap}: "
                    f"outstanding {outstanding} + requested {estimated_usd}"
                )
            reservation = Reservation(
                reservation_id=uuid.uuid4().hex,
                campaign_id=campaign_id,
                deployment=deployment,
                requested_usd=requested_usd,
                estimated_usd=float(estimated_usd),
                hourly_rate=float(hourly_rate),
                max_hours=float(max_hours),
                storage_usd=float(storage_usd),
                assumptions=dict(assumptions or {}),
                operation_id=operation_id,
                over_cap=over_cap,
            )
            doc["reservations"] = [*(r.to_dict() for r in reservations), reservation.to_dict()]
            self._write(doc)
            return reservation

    def get(self, reservation_id: str) -> Reservation | None:
        with self.lock():
            doc = self._read()
            for reservation in self._reservations(doc):
                if reservation.reservation_id == reservation_id:
                    return reservation
        return None

    def reservations(self) -> list[Reservation]:
        """Every reservation, read-only (raises :class:`BudgetRefused` /
        ``ValueError`` when the ledger cannot be read — never an empty
        list for an unreadable ledger)."""
        with self.lock():
            return self._reservations(self._read())

    def find_by_campaign(self, campaign_id: str) -> Reservation | None:
        """The OPEN reservation of a campaign (operation), if any."""
        with self.lock():
            doc = self._read()
            for reservation in self._reservations(doc):
                if reservation.campaign_id == campaign_id and not reservation.closed:
                    return reservation
        return None

    def _update(self, predicate: Any, mutate: Any, missing: str) -> Reservation:
        with self.lock():
            doc = self._read()
            reservations = self._reservations(doc)
            target = next((r for r in reservations if predicate(r)), None)
            if target is None:
                raise BudgetRefused(missing)
            mutate(target)
            target.updated_at = _now()
            doc["reservations"] = [r.to_dict() for r in reservations]
            self._write(doc)
            return target

    def release(self, reservation_id: str, evidence: dict[str, Any] | None = None) -> Reservation:
        """Free a reservation — ONLY when no Pod can exist behind it.

        Refused (``reservation-held:…``) while a Pod is attached, while a
        hold is set (reconcile / quarantine / shutdown pending), after a
        settlement, and — for a funded operation's reservation — unless
        ``evidence["verdict"]`` proves nothing was created
        (:data:`RELEASABLE_VERDICTS`). An attempted shutdown, a refused
        create result or an expired lease is never such evidence."""

        def mutate(r: Reservation) -> None:
            if r.status == "released":
                return
            if r.status in ("settled", "measured"):
                raise BudgetRefused(
                    f"reservation-held:{r.status}: accounted spend is never released"
                )
            if r.pod_id or r.extra_pod_ids:
                raise BudgetRefused(
                    "reservation-held:pod-attached: settle it with a verified stop instead"
                )
            verdict = (evidence or {}).get("verdict")
            if r.hold_reason and not (
                r.hold_reason == "reconcile-pending" and verdict in ("absent-verified", "not-sent")
            ):
                # only PROVEN absence clears a reconcile hold; a quarantine or
                # a pending shutdown means a Pod exists and is never released
                raise BudgetRefused(
                    f"reservation-held:{r.hold_reason}: the outcome is not yet verified"
                )
            if r.operation_id and verdict not in RELEASABLE_VERDICTS:
                raise BudgetRefused(
                    f"reservation-held:operation-{r.operation_id}: release needs evidence that "
                    f"nothing was created ({'/'.join(RELEASABLE_VERDICTS)}), got {verdict!r}"
                )
            r.status = "released"
            r.hold_reason = None
            r.release_evidence = dict(evidence) if evidence else {"verdict": "manual-unbound"}

        return self._update(
            lambda r: r.reservation_id == reservation_id,
            mutate,
            f"reservation-unknown:{reservation_id}",
        )

    def attach_pod(self, reservation_id: str, pod_id: str) -> Reservation:
        """Bind a Pod to the reservation. A second, different Pod (an
        orphan of the same intent) is recorded beside it, never replacing
        it: every Pod behind a reservation stays accounted."""

        def mutate(r: Reservation) -> None:
            if not r.pod_id:
                r.pod_id = pod_id
            elif r.pod_id != pod_id and pod_id not in r.extra_pod_ids:
                r.extra_pod_ids.append(pod_id)

        return self._update(
            lambda r: r.reservation_id == reservation_id,
            mutate,
            f"reservation-unknown:{reservation_id}",
        )

    def hold(self, reservation_id: str, reason: str) -> Reservation:
        if reason not in HOLD_REASONS:
            raise BudgetRefused(f"unknown-hold-reason:{reason}")

        def mutate(r: Reservation) -> None:
            if r.closed:
                raise BudgetRefused(f"reservation-closed:{r.status}")
            r.hold_reason = reason

        return self._update(
            lambda r: r.reservation_id == reservation_id,
            mutate,
            f"reservation-unknown:{reservation_id}",
        )

    def clear_hold(self, reservation_id: str, reason: str) -> Reservation:
        """Drop a ``reconcile-pending`` hold once the Pod is bound and
        verified. The reservation stays reserved (a Pod is attached, so it
        still cannot be released — only settled)."""

        def mutate(r: Reservation) -> None:
            if r.hold_reason == reason:
                r.hold_reason = None

        return self._update(
            lambda r: r.reservation_id == reservation_id,
            mutate,
            f"reservation-unknown:{reservation_id}",
        )

    def accrue(self, reservation_id: str, accrued_usd: float) -> Reservation:
        """Record conservative spend so far. Monotonic: a smaller figure
        (a restarted controller, a recreated lease) never lowers it."""
        if accrued_usd < 0:
            raise BudgetRefused(f"accrued-spend-negative:{accrued_usd}")

        def mutate(r: Reservation) -> None:
            r.accrued_usd = round(max(float(r.accrued_usd or 0.0), float(accrued_usd)), 6)

        return self._update(
            lambda r: r.reservation_id == reservation_id,
            mutate,
            f"reservation-unknown:{reservation_id}",
        )

    def extend(
        self, reservation_id: str, add_usd: float, add_hours: float, reason: str
    ) -> Reservation:
        """Reserve MORE for a running serving Pod (no maxRunHours) under the
        aggregate cap — the only way its shutdown deadline moves. Refused
        past the cap: the deadline then stands and the Pod is stopped."""
        if add_usd <= 0 or add_hours <= 0:
            raise BudgetRefused(f"extension-not-positive:{add_usd}/{add_hours}h")
        with self.lock():
            doc = self._read()
            reservations = self._reservations(doc)
            target = next((r for r in reservations if r.reservation_id == reservation_id), None)
            if target is None:
                raise BudgetRefused(f"reservation-unknown:{reservation_id}")
            if target.closed:
                raise BudgetRefused(f"reservation-closed:{target.status}")
            cap = float(doc["aggregateCapUsd"])
            outstanding = self._outstanding(reservations)
            if outstanding + add_usd > cap + 1e-9:
                raise BudgetRefused(
                    f"budget-aggregate-cap-exceeded:{round(outstanding + add_usd, 6)}>{cap}: "
                    f"a serving extension of {add_usd} does not fit"
                )
            target.estimated_usd = round(float(target.estimated_usd) + float(add_usd), 6)
            target.max_hours = round(float(target.max_hours) + float(add_hours), 6)
            extensions = list(target.assumptions.get("extensions") or [])
            extensions.append(
                {"at": _now(), "addUsd": add_usd, "addHours": add_hours, "reason": reason}
            )
            target.assumptions = {**target.assumptions, "extensions": extensions[-50:]}
            target.updated_at = _now()
            doc["reservations"] = [r.to_dict() for r in reservations]
            self._write(doc)
            return target

    def settle(
        self, reservation_id: str, final_usd: float, basis: str, evidence: dict[str, Any]
    ) -> Reservation:
        """Close the reservation of a Pod that is VERIFIABLY stopped/deleted
        (``evidence["verified"] is True``) at its final accounted spend —
        never below what already accrued, never zero for a Pod that ran."""
        if final_usd < 0:
            raise BudgetRefused(f"settled-spend-negative:{final_usd}")
        if evidence.get("verified") is not True:
            raise BudgetRefused(
                "settlement-unverified: only a verified stop/delete settles a reservation"
            )

        def mutate(r: Reservation) -> None:
            if r.status == "released":
                raise BudgetRefused("reservation-closed:released")
            if r.status == "settled":
                return
            r.settled_usd = round(max(float(final_usd), float(r.accrued_usd or 0.0)), 6)
            r.accrued_usd = max(float(r.accrued_usd or 0.0), float(r.settled_usd))
            r.settlement = {"basis": basis, **evidence}
            r.hold_reason = None
            r.status = "settled"

        return self._update(
            lambda r: r.reservation_id == reservation_id,
            mutate,
            f"reservation-unknown:{reservation_id}",
        )

    def record_measured(self, pod_id: str, provider_cost_usd: float) -> Reservation:
        """Replace the estimate with what the provider MEASURED for this Pod."""
        if provider_cost_usd < 0:
            raise BudgetRefused(f"measured-spend-negative:{provider_cost_usd}")

        def mutate(r: Reservation) -> None:
            r.measured_usd = float(provider_cost_usd)
            r.status = "measured"

        return self._update(
            lambda r: r.pod_id == pod_id and r.status != "released",
            mutate,
            f"reservation-for-pod-unknown:{pod_id}",
        )

    def ensure(self) -> dict[str, Any]:
        """Materialise a fresh ledger (needs the cap) or read the existing one."""
        with self.lock():
            doc = self._read()
            if not self.path.is_file():
                self._write(doc)
        return doc

    def status(self) -> dict[str, Any]:
        doc = self.ensure()
        reservations = self._reservations(doc)
        outstanding = self._outstanding(reservations)
        cap = float(doc["aggregateCapUsd"])
        held = [r for r in reservations if r.hold_reason and not r.closed]
        return {
            "kind": "runpod-budget-status",
            "ledger": str(self.path),
            "aggregateCapUsd": cap,
            "outstandingUsd": outstanding,
            "headroomUsd": round(cap - outstanding, 6),
            "heldUsd": round(sum(r.counted_usd() for r in held), 6),
            "heldReservations": len(held),
            "overCap": outstanding > cap + 1e-9,
            "providerCapGuaranteed": PROVIDER_CAP_GUARANTEED,
            "reservations": [scrub(r.to_dict()) for r in reservations],
            "at": _now(),
        }


# ── price validation ──────────────────────────────────────────────────


@dataclass
class PriceCheck:
    outcome: str
    issues: list[str]
    quotes: list[dict[str, Any]]
    ceiling_usd_per_hour: float
    provider_cap_guaranteed: bool = PROVIDER_CAP_GUARANTEED

    @property
    def ok(self) -> bool:
        return self.outcome == "ok"

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": "runpod-price-check",
            "outcome": self.outcome,
            "issues": list(self.issues),
            "ceilingUsdPerHour": self.ceiling_usd_per_hour,
            "providerCapGuaranteed": self.provider_cap_guaranteed,
            "quotes": [dict(q) for q in self.quotes],
        }


def validate_price(
    client: RunPodClient,
    config: DeploymentConfig,
    max_quote_age_seconds: float = DEFAULT_MAX_QUOTE_AGE_SECONDS,
    now: datetime | None = None,
) -> PriceCheck:
    """Every data center the template allows must quote the exact GPU at or
    under the ceiling, fresh, and available. Raises :class:`RunPodUnavailable`
    upward when the provider cannot answer."""
    from aivo_runpod.config import GPU_PROFILES

    profile = GPU_PROFILES.get(config.gpu_profile) or {}
    gpu_type_id = str(profile.get("runpodId") or config.gpu_profile)
    ceiling = float(config.cost_ceiling_usd_per_hour)
    moment = now or datetime.now(UTC)
    issues: list[str] = []
    quotes: list[dict[str, Any]] = []
    for dc in config.data_center_ids:
        quote = client.gpu_availability(gpu_type_id, dc, "SECURE")
        row = {
            "gpuTypeId": gpu_type_id,
            "dataCenterId": dc,
            "available": quote.get("available"),
            "priceUsdPerHour": quote.get("priceUsdPerHour"),
            "observedAt": quote.get("observedAt"),
            "source": quote.get("source"),
        }
        quotes.append(row)
        price = quote.get("priceUsdPerHour")
        if quote.get("available") is False:
            issues.append(f"capacity-unavailable:{gpu_type_id}@{dc}")
        elif quote.get("available") is None:
            issues.append(f"capacity-unknown:{gpu_type_id}@{dc}")
        if price is None:
            issues.append(f"price-unavailable:{gpu_type_id}@{dc}")
        else:
            try:
                price_f = float(price)
            except (TypeError, ValueError):
                issues.append(f"price-malformed:{gpu_type_id}@{dc}")
                price_f = None
            if price_f is not None and price_f > ceiling:
                issues.append(f"price-exceeds-ceiling:{price_f}>{ceiling}")
        observed = _parse_utc(quote.get("observedAt"))
        if observed is None:
            issues.append(f"price-quote-unobserved:{gpu_type_id}@{dc}")
        else:
            age = (moment - observed).total_seconds()
            if age > max_quote_age_seconds or age < -60:
                issues.append(f"price-quote-stale:{int(age)}s>{int(max_quote_age_seconds)}s")
    if not config.data_center_ids:
        issues.append("price-check-no-data-center")
    return PriceCheck("ok" if not issues else "refused", issues, quotes, ceiling)


# ── conservative reservation ──────────────────────────────────────────


def estimate_storage_usd(
    bindings: Any, hours: float, usd_per_gb_month: float = NETWORK_VOLUME_USD_PER_GB_MONTH
) -> float:
    """Network-volume capacity x rate x horizon. Object-store bindings carry
    no capacity here (billed by the store) and add 0 — recorded as such."""
    gb = sum(
        float(b.capacity_gb or 0)
        for b in bindings
        if getattr(b, "is_network_volume", False) and b.capacity_gb
    )
    return round(gb * usd_per_gb_month * (hours / HOURS_PER_MONTH), 6)


def conservative_reservation(config: DeploymentConfig) -> dict[str, Any]:
    """ceiling x horizon + storage. The provider guarantees no cap, so the
    reservation is what the plan could cost at the ceiling, not the quote."""
    spend = config.spend_controls
    if spend.max_run_hours > 0:
        hours, horizon = float(spend.max_run_hours), "maxRunHours"
    else:
        hours, horizon = DEFAULT_SERVING_RESERVATION_HOURS, "serving-default-24h"
    ceiling = float(config.cost_ceiling_usd_per_hour)
    storage = estimate_storage_usd(config.storage_bindings, hours)
    compute = round(ceiling * hours, 6)
    return {
        "requestedSpendUsd": spend.max_total_spend_usd if spend.max_total_spend_usd > 0 else None,
        "estimatedSpendUsd": round(compute + storage, 6),
        "computeUsd": compute,
        "storageUsd": storage,
        "hourlyRateUsd": ceiling,
        "hours": hours,
        "horizon": horizon,
        "measuredSpendUsd": None,
        "providerCapGuaranteed": PROVIDER_CAP_GUARANTEED,
        "assumptions": {
            "networkVolumeUsdPerGbMonth": NETWORK_VOLUME_USD_PER_GB_MONTH,
            "rate": "costCeilingUsdPerHour (not the quote): the provider guarantees no cap",
        },
    }


# ── lost-response reconciliation ──────────────────────────────────────


def reconcile_create(client: RunPodClient, config: DeploymentConfig) -> dict[str, Any] | None:
    """The Pod the provider ALREADY holds for this idempotency key, or None.

    Consulted before any retry of a create whose response was lost: a
    found Pod is adopted, never duplicated. Raises :class:`RunPodUnavailable`
    upward when the list itself fails (the caller must not retry blindly)."""
    try:
        pods = client.list_pods(config.name)
    except RunPodUnavailable:
        raise
    for pod in pods:
        key = pod.get("idempotencyKey") or (pod.get("env") or {}).get("AIVO_IDEMPOTENCY_KEY")
        if key == config.idempotency_key and pod.get("desiredStatus") != "TERMINATED":
            return scrub(dict(pod))
    return None
