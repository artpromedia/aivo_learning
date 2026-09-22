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

Spend vocabulary in every receipt: ``requestedSpendUsd`` (what the
template asks for), ``estimatedSpendUsd`` (the conservative reservation),
``measuredSpendUsd`` (provider billing; null until measured). Nothing here
calls a quote a "hard cap". Stdlib-only.
"""

from __future__ import annotations

import contextlib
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

RESERVATION_STATUSES: tuple[str, ...] = ("reserved", "measured", "released")


class BudgetRefused(ValueError):
    """A reservation or price check that the approved plan forbids."""


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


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

    def counted_usd(self) -> float:
        """What this reservation holds against the aggregate cap."""
        if self.status == "released":
            return 0.0
        if self.measured_usd is not None:
            return max(float(self.measured_usd), 0.0)
        return float(self.estimated_usd)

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
        )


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
        tmp = self.path.with_name(self.path.name + ".tmp")
        tmp.write_text(json.dumps(doc, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        os.replace(tmp, self.path)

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
    ) -> Reservation:
        if not campaign_id.strip():
            raise BudgetRefused("campaign-id-required")
        if estimated_usd <= 0:
            raise BudgetRefused(f"estimated-spend-not-positive:{estimated_usd}")
        with self.lock():
            doc = self._read()
            reservations = self._reservations(doc)
            for existing in reservations:
                if existing.campaign_id == campaign_id and existing.status != "released":
                    return existing  # idempotent: one campaign, one reservation
            cap = float(doc["aggregateCapUsd"])
            outstanding = self._outstanding(reservations)
            if outstanding + estimated_usd > cap + 1e-9:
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
            )
            doc["reservations"] = [*(r.to_dict() for r in reservations), reservation.to_dict()]
            self._write(doc)
            return reservation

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

    def release(self, reservation_id: str) -> Reservation:
        def mutate(r: Reservation) -> None:
            r.status = "released"

        return self._update(
            lambda r: r.reservation_id == reservation_id,
            mutate,
            f"reservation-unknown:{reservation_id}",
        )

    def attach_pod(self, reservation_id: str, pod_id: str) -> Reservation:
        def mutate(r: Reservation) -> None:
            r.pod_id = pod_id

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
        return {
            "kind": "runpod-budget-status",
            "ledger": str(self.path),
            "aggregateCapUsd": cap,
            "outstandingUsd": outstanding,
            "headroomUsd": round(cap - outstanding, 6),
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
