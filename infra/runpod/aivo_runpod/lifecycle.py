"""RunPod deployment lifecycle (Prompt 03, WS1; C03/C04 hardening).

plan → create → inspect → update → drain → terminate, all fail-closed:

  * every operation starts from a VALID :class:`DeploymentConfig` (the
    typed config refuses non-Secure-Cloud, unpinned digests, writable
    serving caches, missing region/DC constraints, inline secrets and —
    since C03 — incoherent or unpinned storage bindings);
  * ``plan`` is a pure dry run — it never touches the control plane;
  * ``create`` SPENDS, so before ANY POST it requires: execute-clean
    validation, the replica cap, an ACTIVE WATCHDOG LEASE
    (``watchdog-lease-required``), a BUDGET LEDGER, the provider's current
    price at or under the ceiling and fresh (``budget.validate_price``),
    a reservation under the aggregate cap, and every network storage
    binding VERIFIED against the provider
    (``storage_bindings.verify_storage_before_create``). The POST carries
    the EXACT ``networkVolumeId`` — never ``volumeInGb``, never a bucket.
    A lost response is RECONCILED by idempotency key before any retry;
    the created Pod's ``costPerHr`` and volume are re-read and a Pod over
    the ceiling (or on the wrong volume) is stopped and deleted
    (``post-create-price-exceeded``);
  * ``update`` refuses everything: no supported in-place mutation exists
    (``unsupported-update:<fields>``) and an unapplied change is never
    reported as applied;
  * ``drain`` is the application state machine in :mod:`aivo_runpod.drain`
    (withdraw admission on every balancer replica → bounded in-flight
    settle → ``stop_pod``; never ``start_pod``);
  * every operation writes a signed receipt (success OR failure) with the
    ALLOWLIST projection of a Pod record (:func:`aivo_runpod.redact.pod_summary`)
    and the spend vocabulary ``requestedSpendUsd`` / ``estimatedSpendUsd`` /
    ``measuredSpendUsd`` (``providerCapGuaranteed: false``);
  * an unreachable control plane is ``BLOCKED_REAL_ENV`` with the exact
    operator command — never invented evidence, never a silent pass.
"""

from __future__ import annotations

import contextlib
import json
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_runpod.budget import (
    BudgetLedger,
    BudgetRefused,
    Reservation,
    conservative_reservation,
    reconcile_create,
    validate_price,
)
from aivo_runpod.client import (
    RunPodClient,
    RunPodResponseLost,
    RunPodUnavailable,
    scrub,
)
from aivo_runpod.config import GPU_PROFILES, DeploymentConfig
from aivo_runpod.drain import AdmissionController, DrainPolicy, run_drain
from aivo_runpod.redact import leak_scan, pod_summary
from aivo_runpod.storage_bindings import (
    StorageVerification,
    pod_volume_binding,
    runtime_bindings_env,
    verify_storage_before_create,
)
from aivo_runpod.watchdog import lease_status

OPERATIONS: tuple[str, ...] = ("plan", "create", "inspect", "update", "drain", "terminate")

OUTCOMES: tuple[str, ...] = ("ok", "refused", "failed", "hold", "blocked_real_env")

#: In-place Pod mutations this lifecycle supports. EMPTY on purpose: the
#: provider offers stop/start/delete, and identity (image, model, GPU,
#: volume, DC) changes are a NEW deployment. Any requested change refuses.
SUPPORTED_MUTABLE_CHANGES: frozenset[str] = frozenset()

#: Identity fields; named in the refusal so the operator rolls a new deployment.
IMMUTABLE_UPDATE_FIELDS: frozenset[str] = frozenset(
    {
        "imageName",
        "imageDigest",
        "modelSnapshotDigest",
        "gpuTypeId",
        "networkVolumeId",
        "dataCenterId",
    }
)


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


@dataclass
class LifecycleResult:
    operation: str
    outcome: str
    detail: str = ""
    pod: dict[str, Any] | None = None
    receipt: dict[str, Any] | None = None
    operator_command: str | None = None

    def to_dict(self) -> dict[str, Any]:
        """What the CLI prints: the Pod ALLOWLIST projection, never the raw
        record (a Pod id on stdout is a Pod id in a log)."""
        return {
            "operation": self.operation,
            "outcome": self.outcome,
            "detail": self.detail,
            "pod": pod_summary(self.pod),
            "receipt": self.receipt,
            "operatorCommand": self.operator_command,
        }


class DeploymentLifecycle:
    """Drives one deployment config through the control plane."""

    def __init__(
        self,
        client: RunPodClient,
        receipts_dir: Path,
        *,
        watchdog_lease: Path | str | None = None,
        budget_ledger: BudgetLedger | None = None,
        admission: AdmissionController | None = None,
        drain_policy: DrainPolicy | None = None,
        state_dir: Path | None = None,
        expected_volume_owner: str | None = None,
    ) -> None:
        self.client = client
        self.receipts_dir = Path(receipts_dir)
        self.watchdog_lease = Path(watchdog_lease) if watchdog_lease else None
        self.budget_ledger = budget_ledger
        self.admission = admission
        self.drain_policy = drain_policy or DrainPolicy()
        self.state_dir = Path(state_dir) if state_dir else self.receipts_dir / "state"
        self.expected_volume_owner = expected_volume_owner

    # ── receipts ─────────────────────────────────────────────────────

    def _receipt(
        self,
        operation: str,
        config: DeploymentConfig,
        outcome: str,
        detail: str,
        pod: dict[str, Any] | None,
        **extra: Any,
    ) -> dict[str, Any]:
        raw_pod = scrub(pod) if pod else None
        projected = pod_summary(raw_pod)
        payload: dict[str, Any] = {
            "kind": "runpod-lifecycle-receipt",
            "operation": operation,
            "outcome": outcome,
            "detail": detail,
            "configDigest": config.digest(),
            "deploymentName": config.name,
            "idempotencyKey": config.idempotency_key,
            "pod": projected,
            "podRedaction": "allowlist projection; ids, addresses, ports and endpoints dropped"
            if projected is not None
            else None,
            "at": _now(),
        }
        payload.update(scrub(extra))
        if projected is not None and isinstance(raw_pod, dict):
            hits = leak_scan({"pod": projected}, raw_pod)
            if hits:
                # Never persist a projection that still carries a stripped
                # value: withhold the field and record the refusal instead.
                payload["pod"] = None
                payload["podRedaction"] = "refused: " + "; ".join(hits)
        try:
            import sys

            ml_src = Path(__file__).resolve().parents[3] / "ml" / "src"
            if str(ml_src) not in sys.path:
                sys.path.insert(0, str(ml_src))
            from aivo_ml.acquisition.receipts import SigningRequired, sign_document

            try:
                payload["signature"] = sign_document(payload, "infra.runpod.lifecycle")
            except SigningRequired:
                payload["signature"] = None
                payload["unsigned"] = "no AIVO_TRAINING_RECEIPT_KEY_V<N> configured"
        except ImportError:
            payload["signature"] = None
            payload["unsigned"] = "signer unavailable"
        self.receipts_dir.mkdir(parents=True, exist_ok=True)
        name = f"{config.name}-{operation}-{payload['at'].replace(':', '')}.json"
        (self.receipts_dir / name).write_text(
            json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )
        return payload

    # ── operations ───────────────────────────────────────────────────

    def plan(self, config: DeploymentConfig) -> LifecycleResult:
        """Pure dry run: validate + render the control-plane spec. Never
        touches the network."""
        issues = config.validate()
        if issues:
            receipt = self._receipt("plan", config, "refused", "; ".join(issues), None)
            return LifecycleResult("plan", "refused", "; ".join(issues), receipt=receipt)
        spec = self._render_spec(config)
        receipt = self._receipt(
            "plan",
            config,
            "ok",
            "dry-run plan rendered",
            {"spec": spec},
            spend=conservative_reservation(config),
        )
        return LifecycleResult("plan", "ok", "dry-run plan", pod={"spec": spec}, receipt=receipt)

    def _operator_create_command(self, config: DeploymentConfig) -> str:
        profile = GPU_PROFILES.get(config.gpu_profile, {})
        return (
            "export AIVO_RUNPOD_API_KEY=… && python3 infra/runpod/scripts/deploy.py create "
            "--config <config.json> --watchdog-lease <state-dir>/lease.json "
            f"--budget-ledger <ledger.json>  # profile {config.gpu_profile}, "
            f"ceiling ${config.cost_ceiling_usd_per_hour}/h, vram "
            f"{profile.get('vramBytes', 0) // 1024**3}GB"
        )

    def _refuse_create(
        self, config: DeploymentConfig, issues: list[str], **extra: Any
    ) -> LifecycleResult:
        detail = "; ".join(issues)
        receipt = self._receipt("create", config, "refused", detail, None, **extra)
        return LifecycleResult("create", "refused", detail, receipt=receipt)

    def _blocked_create(
        self, config: DeploymentConfig, detail: str, **extra: Any
    ) -> LifecycleResult:
        receipt = self._receipt("create", config, "blocked_real_env", detail, None, **extra)
        return LifecycleResult(
            "create",
            "blocked_real_env",
            detail,
            receipt=receipt,
            operator_command=self._operator_create_command(config),
        )

    def create(self, config: DeploymentConfig) -> LifecycleResult:
        # A create SPENDS: execute mode. Null/placeholder/tag-only digests,
        # unapproved registries, missing snapshot keys and unpinned storage
        # bindings refuse here — before anything else is even looked at.
        issues = config.validate_for_execute()
        existing = self._existing_replicas(config)
        if existing is not None and len(existing) >= config.max_replicas:
            issues.append(f"max-replicas-reached:{len(existing)}>={config.max_replicas}")
        lease = lease_status(self.watchdog_lease, config.name)
        if not lease["active"]:
            issues.append(
                f"watchdog-lease-required:{lease['reason']}: execute admission needs an active "
                "watchdog lease (deploy.py watchdog start …; pass --watchdog-lease)"
            )
        if self.budget_ledger is None:
            issues.append(
                "budget-ledger-required: a durable budget ledger (--budget-ledger) reserves the "
                "campaign spend under the aggregate cap before any create"
            )
        if issues:
            return self._refuse_create(config, issues, watchdogLease=lease)
        assert self.budget_ledger is not None

        # 1. current price / capacity against the approved plan
        try:
            price = validate_price(self.client, config)
        except RunPodUnavailable as exc:
            return self._blocked_create(config, f"price-check:{exc}", watchdogLease=lease)
        if not price.ok:
            return self._refuse_create(
                config, price.issues, priceCheck=price.to_dict(), watchdogLease=lease
            )

        # 2. durable reservation under the aggregate cap
        estimate = conservative_reservation(config)
        try:
            reservation = self.budget_ledger.reserve(
                campaign_id=config.idempotency_key,
                estimated_usd=float(estimate["estimatedSpendUsd"]),
                hourly_rate=float(estimate["hourlyRateUsd"]),
                max_hours=float(estimate["hours"]),
                storage_usd=float(estimate["storageUsd"]),
                requested_usd=estimate["requestedSpendUsd"],
                deployment=config.name,
                assumptions=dict(estimate["assumptions"]),
            )
        except BudgetRefused as exc:
            return self._refuse_create(
                config, [str(exc)], priceCheck=price.to_dict(), spend=estimate, watchdogLease=lease
            )
        spend = {**estimate, "reservationId": reservation.reservation_id}

        # 3. storage identity verified against the provider BEFORE any POST
        try:
            storage = verify_storage_before_create(
                self.client, config, expected_owner=self.expected_volume_owner
            )
        except RunPodUnavailable as exc:
            self._release(reservation)
            return self._blocked_create(config, f"storage-verification:{exc}", spend=spend)
        if not storage.verified:
            self._release(reservation)
            return self._refuse_create(
                config,
                storage.issues or [f"storage-not-verified:{storage.summary()}"],
                priceCheck=price.to_dict(),
                spend=spend,
                storageVerification=storage.to_dict(),
                watchdogLease=lease,
            )

        # 4. the POST — exact network volume id, reconciled on a lost response
        spec = self._render_spec(config)
        try:
            pod, adoption = self._post_with_reconcile(spec, config)
        except RunPodUnavailable as exc:
            self._release(reservation)
            return self._blocked_create(
                config, str(exc), spend=spend, storageVerification=storage.to_dict()
            )
        if pod is None:
            self._release(reservation)
            detail = (
                "create-response-lost-unreconciled: the provider answered neither the create "
                "nor the reconciliation; inspect the account before any retry"
            )
            receipt = self._receipt("create", config, "failed", detail, None, spend=spend)
            return LifecycleResult(
                "create",
                "failed",
                detail,
                receipt=receipt,
                operator_command="python3 infra/runpod/scripts/deploy.py sync --config <config.json>",
            )

        # 5. prompt post-create verification with compensating shutdown
        verification = self._post_create_verify(config, pod, storage)
        if verification["issues"]:
            compensation = self._compensate(str(pod.get("id") or ""))
            self._release(reservation)
            detail = "; ".join(f"refused:{i}" for i in verification["issues"])
            receipt = self._receipt(
                "create",
                config,
                "refused",
                detail,
                pod,
                spend={**spend, "measuredSpendUsd": None},
                postCreateVerification=verification,
                compensation=compensation,
                storageVerification=storage.to_dict(),
            )
            return LifecycleResult("create", "refused", detail, pod=pod, receipt=receipt)
        with contextlib.suppress(BudgetRefused):
            self.budget_ledger.attach_pod(reservation.reservation_id, str(pod.get("id") or ""))
        receipt = self._receipt(
            "create",
            config,
            "ok",
            "pod created or idempotently reused"
            if not adoption
            else "pod adopted after lost response",
            pod,
            spend={**spend, "measuredSpendUsd": None},
            priceCheck=price.to_dict(),
            storageVerification=storage.to_dict(),
            postCreateVerification=verification,
            watchdogLease=lease,
        )
        return LifecycleResult(
            "create", "ok", "created" if not adoption else "adopted", pod=pod, receipt=receipt
        )

    def _release(self, reservation: Reservation) -> None:
        if self.budget_ledger is None:
            return
        with contextlib.suppress(BudgetRefused):
            self.budget_ledger.release(reservation.reservation_id)

    def _post_with_reconcile(
        self, spec: dict[str, Any], config: DeploymentConfig
    ) -> tuple[dict[str, Any] | None, bool]:
        """POST once; on a lost response reconcile by idempotency key
        BEFORE any retry, then retry at most once. ``(pod, adopted)``."""
        try:
            return self.client.create_pod(spec, config.idempotency_key), False
        except RunPodResponseLost:
            found = reconcile_create(self.client, config)
            if found is not None:
                return found, True
            try:
                return self.client.create_pod(spec, config.idempotency_key), False
            except RunPodResponseLost:
                found = reconcile_create(self.client, config)
                return (found, True) if found is not None else (None, False)

    def _post_create_verify(
        self, config: DeploymentConfig, pod: dict[str, Any], storage: StorageVerification
    ) -> dict[str, Any]:
        """Re-read the created Pod: the reported price must be at or under
        the ceiling and the attached volume must be the bound one."""
        pod_id = str(pod.get("id") or "")
        observed: dict[str, Any] | None = None
        try:
            observed = self.client.get_pod(pod_id) if pod_id else None
        except RunPodUnavailable:
            observed = None
        record = observed or pod
        issues: list[str] = []
        ceiling = float(config.cost_ceiling_usd_per_hour)
        cost = record.get("costPerHr")
        if isinstance(cost, (int, float)) and float(cost) > ceiling:
            issues.append(f"post-create-price-exceeded:{float(cost)}>{ceiling}")
        binding = pod_volume_binding(config.storage_bindings, config.workload)
        reported = record.get("networkVolumeId")
        if binding is not None and reported is not None and reported != binding.resource_id:
            issues.append(f"post-create-volume-mismatch:{binding.purpose}")
        return {
            "kind": "post-create-verification",
            "reRead": observed is not None,
            "costPerHr": cost,
            "ceilingUsdPerHour": ceiling,
            "providerCapGuaranteed": False,
            "volumeVerdict": "verified"
            if binding is not None and reported == binding.resource_id
            else ("unknown" if reported is None else "mismatch"),
            "storageBeforeCreate": storage.summary(),
            "issues": issues,
        }

    def _compensate(self, pod_id: str) -> dict[str, Any]:
        """Compensating shutdown of a Pod that violated the plan: stop, then
        delete, by id. Volumes are never touched."""
        outcome: dict[str, Any] = {"podId": None, "stopped": False, "deleted": False, "issues": []}
        if not pod_id:
            outcome["issues"].append("no-pod-id")
            return outcome
        try:
            self.client.stop_pod(pod_id)
            outcome["stopped"] = True
        except RunPodUnavailable as exc:
            outcome["issues"].append(f"stop-failed:{exc}")
        try:
            self.client.delete_pod(pod_id)
            outcome["deleted"] = True
        except RunPodUnavailable as exc:
            outcome["issues"].append(f"delete-failed:{exc}")
        outcome["volumesPreserved"] = True
        return outcome

    def inspect(self, config: DeploymentConfig, pod_id: str) -> LifecycleResult:
        try:
            pod = self.client.get_pod(pod_id)
        except RunPodUnavailable as exc:
            receipt = self._receipt("inspect", config, "blocked_real_env", str(exc), None)
            return LifecycleResult("inspect", "blocked_real_env", str(exc), receipt=receipt)
        if pod is None:
            receipt = self._receipt("inspect", config, "failed", f"unknown pod {pod_id}", None)
            return LifecycleResult("inspect", "failed", f"unknown pod {pod_id}", receipt=receipt)
        receipt = self._receipt("inspect", config, "ok", "", pod)
        return LifecycleResult("inspect", "ok", "", pod=pod, receipt=receipt)

    def update(
        self, config: DeploymentConfig, pod_id: str, changes: dict[str, Any]
    ) -> LifecycleResult:
        """No in-place mutation is supported. Every requested change is
        refused BEFORE the control plane is touched; nothing is ever
        reported as applied that was not."""
        fields = sorted(changes)
        unsupported = [f for f in fields if f not in SUPPORTED_MUTABLE_CHANGES]
        immutable = sorted(IMMUTABLE_UPDATE_FIELDS.intersection(fields))
        detail = f"refused:unsupported-update:{unsupported or fields}: the provider offers stop/start/delete only"
        if immutable:
            detail += f"; immutable-fields:{immutable}: roll a new deployment instead"
        receipt = self._receipt(
            "update", config, "refused", detail, None, requestedChanges=fields, applied=[]
        )
        return LifecycleResult("update", "refused", detail, receipt=receipt)

    def drain(
        self,
        config: DeploymentConfig,
        pod_id: str,
        *,
        admission: AdmissionController | None = None,
        policy: DrainPolicy | None = None,
        state_dir: Path | None = None,
    ) -> LifecycleResult:
        """The application drain (:mod:`aivo_runpod.drain`): admission is
        withdrawn on every balancer replica, in-flight work settles under
        a bounded policy, then the Pod is STOPPED by id. Never resumes."""
        result = run_drain(
            config,
            pod_id,
            self.client,
            admission if admission is not None else self.admission,
            policy or self.drain_policy,
            state_dir or self.state_dir,
        )
        receipt = self._receipt(
            "drain",
            config,
            result.outcome,
            result.detail,
            result.pod,
            drainState=result.state,
            drainRecord={k: v for k, v in result.record.items() if k not in ("podId", "pod")},
        )
        return LifecycleResult(
            "drain",
            result.outcome,
            result.detail,
            pod=result.pod,
            receipt=receipt,
            operator_command=(
                "python3 infra/runpod/scripts/deploy.py drain --config <config.json> "
                '--pod-id "$AIVO_POD_ID" --balancer-urls <url,url> --state-dir <state-dir>'
                if result.outcome in ("hold", "failed", "blocked_real_env")
                else None
            ),
        )

    def terminate(self, config: DeploymentConfig, pod_id: str) -> LifecycleResult:
        """Delete by id. Network volumes persist independently and are never
        deleted by this lifecycle."""
        try:
            pod = self.client.delete_pod(pod_id)
        except RunPodUnavailable as exc:
            receipt = self._receipt("terminate", config, "blocked_real_env", str(exc), None)
            return LifecycleResult("terminate", "blocked_real_env", str(exc), receipt=receipt)
        receipt = self._receipt("terminate", config, "ok", "terminated", pod, volumesPreserved=True)
        return LifecycleResult("terminate", "ok", "terminated", pod=pod, receipt=receipt)

    # ── helpers ──────────────────────────────────────────────────────

    def _existing_replicas(self, config: DeploymentConfig) -> list[dict[str, Any]] | None:
        prefix = config.name.rsplit("-", 1)[0]
        try:
            return [
                p for p in self.client.list_pods(prefix) if p.get("desiredStatus") != "TERMINATED"
            ]
        except RunPodUnavailable:
            return None  # create() will surface blocked_real_env itself

    def render_spec(self, config: DeploymentConfig) -> dict[str, Any]:
        """The control-plane request this config renders to. Pure.

        The image reference is the WORKLOAD's approved repository at the
        pinned digest. Secrets ride as ``{{ RUNPOD_SECRET_<name> }}``
        references — RunPod substitutes values server-side; no value exists
        in this spec. Storage is the EXACT bound network volume id (null
        while the template is unpinned — never ``volumeInGb``, never a
        bucket) plus the declared policy; ``providerEnforced: false`` is
        recorded truthfully because RunPod does not enforce a read-only
        mount — the in-Pod controls (``cache_sync.seal_cache_dir`` /
        ``serving_uid_cannot_write``) do.
        """
        profile = GPU_PROFILES[config.gpu_profile]
        env = dict(config.env)
        env["AIVO_RUNTIME_IMAGE_DIGEST"] = config.image_digest
        env["AIVO_MODEL_SNAPSHOT_DIGEST"] = config.model_snapshot_digest
        env["AIVO_PRINCIPAL"] = config.principal
        if config.snapshot_object_key:
            env["AIVO_MODEL_SNAPSHOT_OBJECT_KEY"] = config.snapshot_object_key
        if config.storage_bindings:
            env["AIVO_STORAGE_BINDINGS"] = runtime_bindings_env(config.storage_bindings)
        for ref in config.secrets:
            env[ref.env_var] = "{{ RUNPOD_SECRET_" + ref.secret_name + " }}"
        volume = pod_volume_binding(config.storage_bindings, config.workload)
        policy_bindings: list[dict[str, Any]] = []
        for binding in config.storage_bindings:
            row = binding.runtime_view()
            row["principal"] = binding.principal
            row["capacityGb"] = binding.capacity_gb
            # the raw id rides under a key the receipt projection strips
            row["networkVolumeId" if binding.is_network_volume else "bucket"] = binding.resource_id
            policy_bindings.append(row)
        return {
            "name": config.name,
            "imageName": config.image_reference(),
            "gpuTypeId": profile["runpodId"],
            "gpuCount": config.gpu_count,
            "cloudType": "SECURE",
            "dataCenterIds": list(config.data_center_ids),
            "containerDiskGb": config.container_disk_gb,
            "networkVolumeId": volume.resource_id if volume is not None else None,
            "volumeMountPath": (volume.mount_path if volume is not None else None)
            or config.volume_mount_path,
            "volumeReadOnly": config.volume_read_only,
            "volumeKind": config.volume_kind,
            "storagePolicy": {
                "bindings": policy_bindings,
                "readOnlyMounts": [
                    b.mount_path
                    for b in config.storage_bindings
                    if b.is_network_volume and b.access_mode == "ro" and b.mount_path
                ],
                "providerEnforced": False,
                "runtimeControls": [
                    "cache_sync.seal_cache_dir",
                    "cache_sync.verify_sealed_cache",
                    "cache_sync.serving_uid_cannot_write",
                ],
            },
            "interruptible": config.interruptible,
            "ports": list(config.ports),
            "portPolicies": [p.to_dict() for p in config.port_policies],
            "costCeilingUsdPerHour": config.cost_ceiling_usd_per_hour,
            "spendControls": config.spend_controls.to_dict(),
            "principal": config.principal,
            "env": env,
        }

    # Backwards-compatible alias for callers of the pre-CC-03 private name.
    _render_spec = render_spec
