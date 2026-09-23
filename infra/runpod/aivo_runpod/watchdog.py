"""Deadline / idle / spend watchdog that runs OUTSIDE the GPU workload (C04).

A controller on the operator host or a CI job — never inside the Pod it
guards — with all of its state on disk so it survives its own death:

  * a LEASE (``lease.json``: ``leaseId``, ``expiresAt``, ``renewedAt``) —
    a liveness token for THIS per-Pod watchdog only. P09: a lease file
    proves nobody is running (``watchdog start`` writes it and exits), so it
    no longer admits a funded create; admission is the resident
    supervisor's acknowledgment of the exact operation
    (:mod:`aivo_runpod.supervisor`, :mod:`aivo_runpod.operations`).
    Recreating a lease never resets a Pod's runtime or spend: both are
    anchored on the provider's ``createdAt`` / ``startedAt`` (kept by
    ``client.normalize_pod_record`` since P09) and the persisted state;
  * :meth:`WatchdogController.tick` renews the lease, reads the provider's
    Pod record, derives spend three ways — provider-side (uptime x
    ``costPerHr``), a CONSERVATIVE interim estimate when the provider
    omits a cost (uptime x ceiling), plus a storage estimate from the
    bindings — and checks the deadline (``maxRunHours``), idle
    (``idleShutdownMinutes`` since the last heartbeat/activity timestamp),
    spend (``maxTotalSpendUsd``) and crash (provider status FAILED);
  * on a breach it runs the DRAIN state machine (never ``start_pod``),
    verifies cleanup (Pod EXITED/TERMINATED, every bound network volume
    still present — volumes are never deleted), and writes a receipt,
    signed when a receipt key is configured;
  * :meth:`WatchdogController.resume` continues an interrupted cleanup
    from the persisted state.

Spend fields are always ``requestedSpendUsd`` / ``estimatedSpendUsd`` /
``measuredSpendUsd``; the provider guarantees no cap
(``providerCapGuaranteed: false``). Stdlib-only.
"""

from __future__ import annotations

import json
import os
import time
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import TYPE_CHECKING, Any

from aivo_runpod.budget import (
    NETWORK_VOLUME_USD_PER_GB_MONTH,
    PROVIDER_CAP_GUARANTEED,
    BudgetLedger,
    BudgetRefused,
    estimate_storage_usd,
)
from aivo_runpod.client import RunPodClient, RunPodUnavailable, scrub
from aivo_runpod.drain import (
    AdmissionController,
    DrainPolicy,
    DrainResult,
    NullAdmission,
    resume_drain,
    run_drain,
    state_file_for,
)
from aivo_runpod.redact import pod_summary

if TYPE_CHECKING:
    from aivo_runpod.config import DeploymentConfig

LEASE_FILENAME = "lease.json"
LEASE_KIND = "runpod-watchdog-lease/1"
STATE_FILENAME = "watchdog.json"
STATE_KIND = "runpod-watchdog-state/1"
RECEIPT_KIND = "runpod-watchdog-receipt/1"
DEFAULT_LEASE_TTL_SECONDS = 900
BREACH_KINDS: tuple[str, ...] = ("deadline", "idle", "spend", "crash", "missing")


def _now_dt() -> datetime:
    return datetime.now(UTC)


def _fmt(moment: datetime) -> str:
    return moment.strftime("%Y-%m-%dT%H:%M:%SZ")


def _parse(value: Any) -> datetime | None:
    if not isinstance(value, str) or not value:
        return None
    try:
        return datetime.strptime(value, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=UTC)
    except ValueError:
        pass
    try:  # provider timestamps may carry fractional seconds or an offset
        parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError:
        return None
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)


def _write_json(path: Path, doc: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(scrub(doc), indent=2, sort_keys=True) + "\n", encoding="utf-8")
    os.replace(tmp, path)


# ── lease ─────────────────────────────────────────────────────────────


@dataclass
class Lease:
    lease_id: str
    deployment: str
    created_at: str
    renewed_at: str
    expires_at: str
    ttl_seconds: int
    pod_id: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": LEASE_KIND,
            "leaseId": self.lease_id,
            "deployment": self.deployment,
            "createdAt": self.created_at,
            "renewedAt": self.renewed_at,
            "expiresAt": self.expires_at,
            "ttlSeconds": self.ttl_seconds,
            "podId": self.pod_id,
            "controller": "outside-the-workload (operator host / CI job)",
        }

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> Lease:
        if raw.get("kind") != LEASE_KIND:
            raise ValueError(f"lease-kind-mismatch:{raw.get('kind')!r}")
        return cls(
            lease_id=str(raw.get("leaseId") or ""),
            deployment=str(raw.get("deployment") or ""),
            created_at=str(raw.get("createdAt") or ""),
            renewed_at=str(raw.get("renewedAt") or ""),
            expires_at=str(raw.get("expiresAt") or ""),
            ttl_seconds=int(raw.get("ttlSeconds") or 0),
            pod_id=raw.get("podId"),
        )


def lease_path(state_dir: Path) -> Path:
    return Path(state_dir) / LEASE_FILENAME


def replica_set(deployment: str) -> str:
    """``aivo-ali-inference-a`` → ``aivo-ali-inference`` (the lifecycle's
    replica-cap prefix): a lease covers the set, a watchdog covers one Pod."""
    return deployment.rsplit("-", 1)[0] if "-" in deployment else deployment


def start_lease(
    state_dir: Path,
    deployment: str,
    ttl_seconds: int = DEFAULT_LEASE_TTL_SECONDS,
    now: datetime | None = None,
) -> Lease:
    """A fresh lease id (uuid4 — a generated handle, not evidence)."""
    if ttl_seconds <= 0:
        raise ValueError("lease-ttl-not-positive")
    moment = now or _now_dt()
    lease = Lease(
        lease_id=uuid.uuid4().hex,
        deployment=deployment,
        created_at=_fmt(moment),
        renewed_at=_fmt(moment),
        expires_at=_fmt(moment + timedelta(seconds=ttl_seconds)),
        ttl_seconds=ttl_seconds,
    )
    _write_json(lease_path(state_dir), lease.to_dict())
    return lease


def read_lease(path: Path) -> Lease | None:
    path = Path(path)
    if path.is_dir():
        path = lease_path(path)
    if not path.is_file():
        return None
    try:
        return Lease.from_dict(json.loads(path.read_text(encoding="utf-8")))
    except (ValueError, OSError):
        return None


def renew_lease(state_dir: Path, now: datetime | None = None, pod_id: str | None = None) -> Lease:
    lease = read_lease(lease_path(state_dir))
    if lease is None:
        raise FileNotFoundError("lease-missing")
    moment = now or _now_dt()
    lease.renewed_at = _fmt(moment)
    lease.expires_at = _fmt(moment + timedelta(seconds=lease.ttl_seconds))
    if pod_id:
        lease.pod_id = pod_id
    _write_json(lease_path(state_dir), lease.to_dict())
    return lease


def lease_status(
    path: Path | str | None, deployment: str | None = None, now: datetime | None = None
) -> dict[str, Any]:
    """``{active, leaseId, expiresAt, reason}`` — active only for a readable,
    unexpired lease (of the named deployment when one is given)."""
    if path is None:
        return {"active": False, "leaseId": None, "expiresAt": None, "reason": "lease-not-given"}
    lease = read_lease(Path(path))
    if lease is None:
        return {"active": False, "leaseId": None, "expiresAt": None, "reason": "lease-unreadable"}
    expires = _parse(lease.expires_at)
    moment = now or _now_dt()
    status: dict[str, Any] = {
        "active": False,
        "leaseId": lease.lease_id,
        "expiresAt": lease.expires_at,
        "deployment": lease.deployment,
        "reason": "",
    }
    if expires is None:
        status["reason"] = "lease-expiry-unreadable"
    elif expires <= moment:
        status["reason"] = "lease-expired"
    elif deployment and replica_set(lease.deployment) != replica_set(deployment):
        # one watchdog lease covers one replica set (aivo-ali-inference-a/-b)
        status["reason"] = f"lease-deployment-mismatch:{lease.deployment}!={deployment}"
    else:
        status["active"] = True
        status["reason"] = "active"
    return status


# ── controller ────────────────────────────────────────────────────────


def read_last_activity(activity_file: Path | None) -> datetime | None:
    """The last heartbeat: a JSON ``{"at": "<UTC>"}`` or the file's mtime."""
    if activity_file is None:
        return None
    path = Path(activity_file)
    if not path.is_file():
        return None
    try:
        doc = json.loads(path.read_text(encoding="utf-8"))
        parsed = _parse(doc.get("at")) if isinstance(doc, dict) else None
        if parsed is not None:
            return parsed
    except (ValueError, OSError):
        pass
    try:
        return datetime.fromtimestamp(path.stat().st_mtime, tz=UTC)
    except OSError:
        return None


class WatchdogController:
    """One Pod, one state directory, one lease. Every tick persists."""

    def __init__(
        self,
        config: DeploymentConfig,
        pod_id: str,
        client: RunPodClient,
        state_dir: Path,
        *,
        admission: AdmissionController | None = None,
        drain_policy: DrainPolicy | None = None,
        ledger: BudgetLedger | None = None,
        activity_file: Path | None = None,
        receipts_dir: Path | None = None,
        clock: Any = None,
    ) -> None:
        self.config = config
        self.pod_id = pod_id
        self.client = client
        self.state_dir = Path(state_dir)
        self.admission = admission
        self.drain_policy = drain_policy or DrainPolicy(
            max_inflight_wait_seconds=120.0, poll_seconds=5.0, cancel_after_wait=True
        )
        self.ledger = ledger
        self.activity_file = Path(activity_file) if activity_file else None
        self.receipts_dir = Path(receipts_dir) if receipts_dir else self.state_dir / "receipts"
        self._clock = clock or _now_dt
        self.state_path = self.state_dir / STATE_FILENAME
        self.state = self._load_state()

    # ── state ────────────────────────────────────────────────────────

    def _load_state(self) -> dict[str, Any]:
        if self.state_path.is_file():
            doc = json.loads(self.state_path.read_text(encoding="utf-8"))
            if doc.get("kind") == STATE_KIND and doc.get("podId") == self.pod_id:
                return doc
        now = _fmt(self._clock())
        return {
            "kind": STATE_KIND,
            "deployment": self.config.name,
            "workload": self.config.workload,
            "podId": self.pod_id,
            "startedAt": now,
            "ticks": 0,
            "lastTickAt": None,
            "limits": {
                "maxRunHours": self.config.spend_controls.max_run_hours,
                "idleShutdownMinutes": self.config.spend_controls.idle_shutdown_minutes,
                "maxTotalSpendUsd": self.config.spend_controls.max_total_spend_usd,
                "costCeilingUsdPerHour": self.config.cost_ceiling_usd_per_hour,
            },
            "spend": None,
            "breaches": [],
            "cleanup": None,
            "outcome": "watching",
        }

    def _persist(self) -> None:
        _write_json(self.state_path, self.state)

    # ── spend derivation ─────────────────────────────────────────────

    def _anchor(self, pod: dict[str, Any] | None, now: datetime) -> datetime:
        """The EARLIEST credible start of this Pod's billing: the provider's
        ``createdAt`` / ``startedAt`` (persisted the first time they are
        seen) and this state's own ``startedAt``. A wiped state file or a
        recreated lease cannot move it later; a timestamp in the future
        (clock skew) is ignored rather than trusted."""
        record = pod or {}
        for key, state_key in (
            ("createdAt", "providerCreatedAt"),
            ("startedAt", "providerStartedAt"),
        ):
            if record.get(key) and not self.state.get(state_key):
                self.state[state_key] = record.get(key)
        candidates = [
            _parse(self.state.get("startedAt")),
            _parse(self.state.get("providerCreatedAt")),
            _parse(self.state.get("providerStartedAt")),
            _parse(record.get("createdAt")),
            _parse(record.get("startedAt")),
        ]
        valid = [c for c in candidates if c is not None and c <= now]
        return min(valid) if valid else now

    def _uptime_hours(self, pod: dict[str, Any] | None, now: datetime) -> float:
        reported = (pod or {}).get("uptimeSeconds")
        anchored = max((now - self._anchor(pod, now)).total_seconds(), 0.0) / 3600.0
        if isinstance(reported, (int, float)) and not isinstance(reported, bool) and reported >= 0:
            # never LESS than the anchored uptime: a provider counter that
            # restarted with the container must not shorten the deadline
            return max(float(reported) / 3600.0, anchored)
        return anchored

    def _spend(self, pod: dict[str, Any] | None, uptime_hours: float) -> dict[str, Any]:
        ceiling = float(self.config.cost_ceiling_usd_per_hour)
        cost = (pod or {}).get("costPerHr")
        provider_side = None
        if isinstance(cost, (int, float)):
            provider_side = round(float(cost) * uptime_hours, 6)
        conservative = round(ceiling * uptime_hours, 6)
        storage = estimate_storage_usd(self.config.storage_bindings, uptime_hours)
        measured = None
        if self.ledger is not None:
            try:
                for row in self.ledger.status()["reservations"]:
                    if row.get("podId") == self.pod_id and row.get("measuredSpendUsd") is not None:
                        measured = float(row["measuredSpendUsd"])
            except (BudgetRefused, OSError, ValueError):
                measured = None
        basis = provider_side if provider_side is not None else conservative
        requested = self.config.spend_controls.max_total_spend_usd or None
        return {
            "uptimeHours": round(uptime_hours, 6),
            "providerCostPerHr": cost,
            "providerSideEstimateUsd": provider_side,
            "conservativeInterimUsd": conservative,
            "storageEstimateUsd": storage,
            "storageRateAssumptionUsdPerGbMonth": NETWORK_VOLUME_USD_PER_GB_MONTH,
            "requestedSpendUsd": requested,
            "estimatedSpendUsd": round(basis + storage, 6),
            "estimateBasis": "provider-costPerHr" if provider_side is not None else "ceiling",
            "measuredSpendUsd": measured,
            "providerCapGuaranteed": PROVIDER_CAP_GUARANTEED,
        }

    # ── checks ───────────────────────────────────────────────────────

    def _breaches(
        self, pod: dict[str, Any] | None, spend: dict[str, Any], now: datetime
    ) -> list[dict[str, Any]]:
        breaches: list[dict[str, Any]] = []
        limits = self.state["limits"]
        if pod is None:
            breaches.append({"kind": "missing", "detail": "provider reports no such pod"})
            return breaches
        status = str(pod.get("status") or "").upper()
        if status == "FAILED":
            breaches.append({"kind": "crash", "detail": "provider status FAILED"})
        max_hours = float(limits.get("maxRunHours") or 0)
        if max_hours > 0 and spend["uptimeHours"] >= max_hours:
            breaches.append(
                {
                    "kind": "deadline",
                    "detail": f"uptime {spend['uptimeHours']}h >= maxRunHours {max_hours}h",
                }
            )
        max_spend = float(limits.get("maxTotalSpendUsd") or 0)
        if max_spend > 0 and spend["estimatedSpendUsd"] >= max_spend:
            breaches.append(
                {
                    "kind": "spend",
                    "detail": f"estimated {spend['estimatedSpendUsd']} >= maxTotalSpendUsd {max_spend} "
                    f"(basis {spend['estimateBasis']}, provider cap not guaranteed)",
                }
            )
        idle_minutes = int(limits.get("idleShutdownMinutes") or 0)
        if idle_minutes > 0:
            last = read_last_activity(self.activity_file)
            started = self._anchor(pod, now)
            reference = max(last, started) if last is not None else started
            idle_for = (now - reference).total_seconds() / 60.0
            if idle_for >= idle_minutes:
                breaches.append(
                    {
                        "kind": "idle",
                        "detail": f"no activity for {round(idle_for, 1)}min >= idleShutdownMinutes {idle_minutes}"
                        + ("" if last is not None else " (no heartbeat ever observed)"),
                    }
                )
        return breaches

    # ── cleanup ──────────────────────────────────────────────────────

    def _drain(self, resume: bool) -> DrainResult:
        admission = self.admission
        if admission is None and self.config.workload == "training":
            admission = NullAdmission()
        if resume and state_file_for(self.state_dir, self.pod_id).is_file():
            return resume_drain(
                self.state_dir, self.pod_id, self.client, admission, self.drain_policy
            )
        return run_drain(
            self.config, self.pod_id, self.client, admission, self.drain_policy, self.state_dir
        )

    def verify_cleanup(self) -> dict[str, Any]:
        """Pod EXITED/TERMINATED and every bound network volume still present."""
        report: dict[str, Any] = {
            "kind": "runpod-cleanup-verification",
            "at": _fmt(self._clock()),
            "podStopped": None,
            "podDesiredStatus": None,
            "volumes": [],
            "volumesPreserved": None,
            "verified": False,
            "issues": [],
        }
        try:
            pod = self.client.get_pod(self.pod_id)
        except RunPodUnavailable as exc:
            report["issues"].append(f"pod-read-failed:{exc}")
            return report
        if pod is None:
            report["podStopped"] = True
            report["podDesiredStatus"] = "absent"
        else:
            report["podDesiredStatus"] = pod.get("desiredStatus")
            report["podStopped"] = pod.get("desiredStatus") in ("EXITED", "TERMINATED")
            if not report["podStopped"]:
                report["issues"].append(f"pod-still-{str(pod.get('desiredStatus')).lower()}")
        preserved = True
        for binding in self.config.storage_bindings:
            if not binding.is_network_volume or not binding.pinned:
                continue
            row: dict[str, Any] = {"purpose": binding.purpose, "present": None}
            try:
                record = self.client.get_network_volume(binding.resource_id or "")
                row["present"] = record is not None
            except RunPodUnavailable as exc:
                row["present"] = None
                row["detail"] = f"read-failed:{exc}"
            if row["present"] is not True:
                preserved = False
                report["issues"].append(f"volume-not-confirmed:{binding.purpose}")
            report["volumes"].append(row)
        report["volumesPreserved"] = preserved
        report["verified"] = bool(report["podStopped"]) and preserved
        return report

    def _receipt(self, reason: str, drain: DrainResult, cleanup: dict[str, Any]) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "kind": RECEIPT_KIND,
            "deployment": self.config.name,
            "configDigest": self.config.digest(),
            "reason": reason,
            "breaches": list(self.state.get("breaches") or []),
            "spend": self.state.get("spend"),
            "drain": {k: v for k, v in drain.to_dict().items() if k != "record"},
            "drainState": drain.state,
            "cleanup": cleanup,
            "volumesPreserved": cleanup.get("volumesPreserved"),
            "pod": pod_summary(drain.pod),
            "providerCapGuaranteed": PROVIDER_CAP_GUARANTEED,
            "at": _fmt(self._clock()),
        }
        try:
            from aivo_runpod.qualification import sign_if_possible

            payload = sign_if_possible(payload, "infra.runpod.watchdog")
        except ImportError:
            payload["signature"] = None
            payload["unsigned"] = "signer unavailable"
        attempt = int(self.state.get("cleanupAttempts") or 0) + 1
        self.state["cleanupAttempts"] = attempt
        payload["cleanupAttempt"] = attempt
        name = f"{self.config.name}-watchdog-{payload['at'].replace(':', '')}-{attempt}.json"
        _write_json(self.receipts_dir / name, payload)
        return payload

    def _cleanup(self, reason: str, resume: bool = False) -> dict[str, Any]:
        drain = self._drain(resume)
        cleanup = (
            self.verify_cleanup()
            if drain.outcome in ("ok", "hold", "failed")
            else {
                "kind": "runpod-cleanup-verification",
                "verified": False,
                "issues": [f"drain-{drain.outcome}:{drain.detail}"],
                "volumesPreserved": None,
            }
        )
        receipt = self._receipt(reason, drain, cleanup)
        self.state["cleanup"] = {
            "reason": reason,
            "drainOutcome": drain.outcome,
            "drainState": drain.state,
            "drainDetail": drain.detail,
            "verification": cleanup,
            "receipt": receipt.get("at"),
        }
        self.state["outcome"] = "cleaned-up" if cleanup.get("verified") else "cleanup-pending"
        self._persist()
        return self.state["cleanup"]

    # ── public ───────────────────────────────────────────────────────

    def tick(self, now: datetime | None = None) -> dict[str, Any]:
        moment = now or self._clock()
        if self.state.get("outcome") == "cleaned-up":
            return {"outcome": "cleaned-up", "detail": "already cleaned up", "state": self.state}
        try:
            renew_lease(self.state_dir, moment, pod_id=self.pod_id)
        except FileNotFoundError:
            self.state["outcome"] = "lease-missing"
            self._persist()
            return {
                "outcome": "lease-missing",
                "detail": "start the watchdog lease first",
                "state": self.state,
            }
        try:
            pod = self.client.get_pod(self.pod_id)
        except RunPodUnavailable as exc:
            self.state["ticks"] = int(self.state.get("ticks") or 0) + 1
            self.state["lastTickAt"] = _fmt(moment)
            self.state["lastError"] = f"{type(exc).__name__}:{exc}"
            self._persist()
            return {"outcome": "blocked_real_env", "detail": str(exc), "state": self.state}
        uptime = self._uptime_hours(pod, moment)
        spend = self._spend(pod, uptime)
        previous = (self.state.get("spend") or {}).get("estimatedSpendUsd")
        if isinstance(previous, (int, float)) and float(previous) > spend["estimatedSpendUsd"]:
            # accumulated spend never goes DOWN (a restarted controller or a
            # provider that stops reporting a price must not un-spend money)
            spend["estimatedSpendUsd"] = float(previous)
            spend["estimateBasis"] = f"{spend['estimateBasis']}+monotonic-carry"
        self.state["ticks"] = int(self.state.get("ticks") or 0) + 1
        self.state["lastTickAt"] = _fmt(moment)
        self.state["spend"] = spend
        self.state["pod"] = pod_summary(pod)
        self.state.pop("lastError", None)
        if pod is not None and pod.get("desiredStatus") in ("EXITED", "TERMINATED"):
            self.state["outcome"] = "pod-stopped"
            self._persist()
            return {
                "outcome": "pod-stopped",
                "detail": "provider reports the pod stopped",
                "state": self.state,
            }
        breaches = self._breaches(pod, spend, moment)
        if not breaches:
            self.state["outcome"] = "watching"
            self._persist()
            return {"outcome": "watching", "detail": "within limits", "state": self.state}
        self.state["breaches"] = [{**b, "at": _fmt(moment)} for b in breaches]
        self._persist()
        reason = ",".join(b["kind"] for b in breaches)
        cleanup = self._cleanup(reason)
        return {
            "outcome": self.state["outcome"],
            "detail": reason,
            "cleanup": cleanup,
            "state": self.state,
        }

    def resume(self) -> dict[str, Any]:
        """Continue an interrupted cleanup; otherwise just tick."""
        pending = self.state.get("cleanup")
        if self.state.get("outcome") == "cleanup-pending" and pending:
            cleanup = self._cleanup(str(pending.get("reason") or "resume"), resume=True)
            return {
                "outcome": self.state["outcome"],
                "detail": "resumed cleanup",
                "cleanup": cleanup,
                "state": self.state,
            }
        return self.tick()

    def run(
        self, interval_seconds: float, max_ticks: int | None = None, sleep: Any = time.sleep
    ) -> dict[str, Any]:
        """Loop ``tick`` until the Pod is stopped/cleaned up (or ``max_ticks``)."""
        last: dict[str, Any] = {"outcome": "not-started"}
        ticks = 0
        while max_ticks is None or ticks < max_ticks:
            last = self.tick()
            ticks += 1
            if last["outcome"] in ("cleaned-up", "pod-stopped", "lease-missing"):
                break
            sleep(interval_seconds)
        return last
