"""RunPod deployment lifecycle (Prompt 03, WS1; C03/C04 hardening).

plan → create → inspect → update → drain → terminate, all fail-closed:

  * every operation starts from a VALID :class:`DeploymentConfig` (the
    typed config refuses non-Secure-Cloud, unpinned digests, writable
    serving caches, missing region/DC constraints, inline secrets and —
    since C03 — incoherent or unpinned storage bindings);
  * ``plan`` is a pure dry run — it never touches the control plane;
  * ``create`` SPENDS, so before ANY POST it requires: execute-clean
    validation, the replica cap, a BUDGET LEDGER, the provider's current
    price at or under the ceiling and fresh (``budget.validate_price``),
    every network storage binding VERIFIED against the provider
    (``storage_bindings.verify_storage_before_create``) and — since P09 —
    the durable operation store (``operation-store-required``). The create
    itself is :class:`aivo_runpod.operations.FundedCreateExecutor`: a
    durable intent + reservation are written BEFORE the POST, a resident
    supervisor (:mod:`aivo_runpod.supervisor`) must have acknowledged the
    exact operation, budget and shutdown deadline (a watchdog lease file
    alone is refused: ``supervisor-ack-required``), the POST is sent once
    and every ambiguous outcome (5xx, lost response) is reconciled by name +
    tag over the provider's visibility window; the created Pod's identity,
    data center, volume and price must each be POSITIVELY observed (an
    unknown quarantines like a mismatch: ``post-create-price-exceeded``,
    ``post-create-price-unknown``, ``post-create-volume-unknown``, …), and a
    quarantined Pod is stopped + deleted with its reservation HELD until
    the stop is verified, then settled — never released. The POST carries
    the EXACT ``networkVolumeId`` — never ``volumeInGb``, never a bucket;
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

import json
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_runpod.budget import (
    BudgetLedger,
    conservative_reservation,
    validate_price,
)
from aivo_runpod.client import (
    RunPodClient,
    RunPodUnavailable,
    scrub,
)
from aivo_runpod.config import GPU_PROFILES, VIDEO_STARTUP_ARGV, DeploymentConfig
from aivo_runpod.drain import AdmissionController, DrainPolicy, run_drain
from aivo_runpod.operations import (
    CLOSED_STATES,
    Clock,
    FundedCreateExecutor,
    OperationConflict,
    OperationController,
    OperationPolicy,
    OperationStore,
    observe_pod,
    operation_has_key,
    summarize,
)
from aivo_runpod.redact import leak_scan, pod_summary
from aivo_runpod.storage_bindings import (
    StorageVerification,
    pod_volume_binding,
    runtime_bindings_env,
    verify_storage_before_create,
)
from aivo_runpod.watchdog import lease_status, replica_set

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
        operations: OperationStore | None = None,
        lane: str = "real",
        operation_policy: OperationPolicy | None = None,
        clock: Clock | None = None,
        sleep: Callable[[float], None] | None = None,
        on_wait: Callable[[], object] | None = None,
        executor_identity: dict[str, Any] | None = None,
    ) -> None:
        self.client = client
        self.receipts_dir = Path(receipts_dir)
        self.watchdog_lease = Path(watchdog_lease) if watchdog_lease else None
        self.budget_ledger = budget_ledger
        self.admission = admission
        self.drain_policy = drain_policy or DrainPolicy()
        self.state_dir = Path(state_dir) if state_dir else self.receipts_dir / "state"
        self.expected_volume_owner = expected_volume_owner
        # P09: the durable operation store a resident supervisor owns, and
        # the executor's timing seams (tests drive a fake clock through them)
        self.operations = operations
        self.lane = lane
        self.operation_policy = operation_policy
        self.clock = clock
        self.sleep = sleep
        self.on_wait = on_wait
        self.executor_identity = executor_identity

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
            "(resident, separate host/process) python3 infra/runpod/scripts/deploy.py supervisor "
            "run --state-dir <state-dir> --budget-ledger <ledger.json>; then export "
            "AIVO_RUNPOD_API_KEY=… && python3 infra/runpod/scripts/deploy.py create "
            "--config <config.json> --state-dir <state-dir> "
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
        # a lease is a per-Pod watchdog liveness token, recorded for the
        # receipt — it is NOT admission (P09: a lease file proves no owner)
        lease = lease_status(self.watchdog_lease, config.name)
        lease["admission"] = "informational: a funded create is admitted by a supervisor ack"
        if self.operations is None:
            issues.append(
                "operation-store-required: a funded create needs the durable operation store "
                "(--state-dir) owned by a resident supervisor (deploy.py supervisor run); a "
                "watchdog lease file alone never admits a create"
            )
        if self.budget_ledger is None:
            issues.append(
                "budget-ledger-required: a durable budget ledger (--budget-ledger) reserves the "
                "campaign spend under the aggregate cap before any create"
            )
        if issues:
            return self._refuse_create(config, issues, watchdogLease=lease)
        assert self.budget_ledger is not None and self.operations is not None

        # 1. current price / capacity against the approved plan (read-only)
        try:
            price = validate_price(self.client, config)
        except RunPodUnavailable as exc:
            return self._blocked_create(config, f"price-check:{exc}", watchdogLease=lease)
        if not price.ok:
            return self._refuse_create(
                config, price.issues, priceCheck=price.to_dict(), watchdogLease=lease
            )
        estimate = conservative_reservation(config)

        # 2. storage identity verified against the provider (read-only)
        try:
            storage = verify_storage_before_create(
                self.client, config, expected_owner=self.expected_volume_owner
            )
        except RunPodUnavailable as exc:
            return self._blocked_create(config, f"storage-verification:{exc}", spend=estimate)
        if not storage.verified:
            return self._refuse_create(
                config,
                storage.issues or [f"storage-not-verified:{storage.summary()}"],
                priceCheck=price.to_dict(),
                spend=estimate,
                storageVerification=storage.to_dict(),
                watchdogLease=lease,
            )

        # 3. the accountable, durable create (intent → ack → one POST →
        #    reconcile → positive observation → quarantine/settle)
        spec = self._render_spec(config)
        executor = FundedCreateExecutor(
            self.operations,
            self.client,
            self.budget_ledger,
            lane=self.lane,
            policy=self.operation_policy
            or (OperationPolicy.rehearsal() if self.lane == "rehearsal" else None),
            clock=self.clock,
            sleep=self.sleep,
            on_wait=self.on_wait,
            identity=self.executor_identity,
        )
        result = executor.run(config, spec)
        return self._create_result(config, result, estimate, price, storage, lease)

    def _create_result(
        self,
        config: DeploymentConfig,
        result: Any,
        estimate: dict[str, Any],
        price: Any,
        storage: StorageVerification,
        lease: dict[str, Any],
    ) -> LifecycleResult:
        op = result.operation or {}
        budget = op.get("budget") or {}
        spend = {
            **estimate,
            "reservationId": budget.get("reservationId"),
            "measuredSpendUsd": None,
            "accruedUsd": (op.get("spend") or {}).get("accruedUsd"),
            "settledUsd": (op.get("spend") or {}).get("finalUsd"),
        }
        verification = dict(op.get("verification") or {})
        if verification:
            checks = verification.get("checks") or {}
            volume = (checks.get("binding.networkVolume") or {}).get("verdict")
            verification["volumeVerdict"] = volume or "not-applicable"
        pod = self._pod_record(op)
        compensation = self._compensation(op)
        extra: dict[str, Any] = {
            "spend": spend,
            "priceCheck": price.to_dict(),
            "storageVerification": storage.to_dict(),
            "postCreateVerification": verification or None,
            "fundedOperation": summarize(op) if op else None,
            "watchdogLease": lease,
        }
        if compensation is not None:
            extra["compensation"] = compensation
        outcome = result.outcome
        if outcome == "ok":
            detail = "pod adopted after lost response" if result.adopted else "pod created"
            receipt = self._receipt("create", config, "ok", detail, pod, **extra)
            return LifecycleResult(
                "create", "ok", "adopted" if result.adopted else "created", pod=pod, receipt=receipt
            )
        command = None
        if outcome in ("hold", "failed"):
            command = (
                "python3 infra/runpod/scripts/deploy.py supervisor alerts --state-dir <state-dir>; "
                "the resident supervisor reconciles/stops/settles it — never re-run the create by hand"
            )
        elif outcome == "blocked_real_env":
            command = self._operator_create_command(config)
        receipt = self._receipt("create", config, outcome, result.detail, pod, **extra)
        return LifecycleResult(
            "create", outcome, result.detail, pod=pod, receipt=receipt, operator_command=command
        )

    def _pod_record(self, op: dict[str, Any]) -> dict[str, Any] | None:
        """The Pod behind the operation: re-read (full record for callers),
        else the facts the durable record holds. Receipts project it through
        the allowlist; the id never reaches a receipt or stdout."""
        facts = op.get("pod") or {}
        pod_id = str(facts.get("id") or "")
        if not pod_id:
            return None
        try:
            record = self.client.get_pod(pod_id)
        except RunPodUnavailable:
            record = None
        if record is not None:
            return record
        intent = op.get("intent") or {}
        return {
            "id": pod_id,
            "name": intent.get("name"),
            "idempotencyKey": intent.get("idempotencyKey"),
            "desiredStatus": facts.get("desiredStatus"),
            "status": facts.get("status"),
            "dataCenterId": facts.get("dataCenterId"),
            "costPerHr": facts.get("costPerHr"),
        }

    @staticmethod
    def _compensation(op: dict[str, Any]) -> dict[str, Any] | None:
        shutdown = op.get("shutdown") or {}
        attempts = shutdown.get("attempts") or []
        if not attempts:
            return None
        rows = [row for attempt in attempts for row in attempt.get("pods") or []]
        return {
            "reason": shutdown.get("reason"),
            "stopped": any(r.get("stop") == "ok" for r in rows)
            or any(r.get("observed") in ("EXITED", "TERMINATED", "absent") for r in rows),
            "deleted": any(r.get("delete") == "ok" for r in rows),
            "verified": bool(shutdown.get("verifiedAt")),
            "verifiedAt": shutdown.get("verifiedAt"),
            "attempts": len(attempts),
            "issues": [
                f"{k}-{v}"
                for r in rows
                for k in ("stop", "delete")
                for v in [r.get(k)]
                if isinstance(v, str) and v.startswith("failed")
            ],
            "volumesPreserved": shutdown.get("volumesPreserved"),
            "podRefs": sorted({str(r.get("ref")) for r in rows if r.get("ref")}),
        }

    def _post_create_verify(
        self, config: DeploymentConfig, pod: dict[str, Any], storage: StorageVerification
    ) -> dict[str, Any]:
        """Positive post-create verification of one Pod record against this
        config (kept for callers of the pre-P09 name): every identity,
        binding and price property must be OBSERVED — unknown is not
        compliant."""
        from aivo_runpod.operations import resource_intent

        intent = resource_intent(config, self._render_spec(config))
        verification = observe_pod({"intent": intent}, pod)
        verification["storageBeforeCreate"] = storage.summary()
        return verification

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
        deleted by this lifecycle.

        P09: a Pod a funded operation accounts for is terminated THROUGH that
        operation — stop + delete, read back, and only a verified stop
        settles its reservation at the accounted spend. A failed or
        unverified shutdown leaves the reservation held (``hold``) for the
        supervisor to retry; it is never reported as terminated."""
        op = self._operation_for_pod(pod_id)
        if op is not None and self.operations is not None and self.budget_ledger is not None:
            return self._terminate_operation(config, op)
        try:
            pod = self.client.delete_pod(pod_id)
        except RunPodUnavailable as exc:
            receipt = self._receipt("terminate", config, "blocked_real_env", str(exc), None)
            return LifecycleResult("terminate", "blocked_real_env", str(exc), receipt=receipt)
        receipt = self._receipt("terminate", config, "ok", "terminated", pod, volumesPreserved=True)
        return LifecycleResult("terminate", "ok", "terminated", pod=pod, receipt=receipt)

    def _operation_for_pod(self, pod_id: str) -> dict[str, Any] | None:
        if self.operations is None or not pod_id:
            return None
        for op in self.operations.open_operations():
            if str((op.get("pod") or {}).get("id") or "") == pod_id:
                return op
        return None

    def _terminate_operation(self, config: DeploymentConfig, op: dict[str, Any]) -> LifecycleResult:
        assert self.operations is not None and self.budget_ledger is not None
        controller = OperationController(
            self.operations,
            self.client,
            self.budget_ledger,
            policy=self.operation_policy
            or (OperationPolicy.rehearsal() if self.lane == "rehearsal" else None),
            clock=self.clock,
        )
        op_id = str(op["operationId"])
        try:
            controller.request_shutdown(op_id, "operator-terminate")
            step = controller.shutdown_step(op_id, delete=True)
            if step.state == "stopped-verified":
                controller.settle(op_id)
        except (OperationConflict, RunPodUnavailable) as exc:
            detail = f"terminate-unverified:{exc}"
            receipt = self._receipt("terminate", config, "hold", detail, None)
            return LifecycleResult("terminate", "hold", detail, receipt=receipt)
        final = self.operations.read(op_id) or op
        settled = final.get("state") in CLOSED_STATES
        pod = self._pod_record(final)
        outcome = "ok" if settled else "hold"
        detail = (
            "terminated; stop verified and the reservation settled at the accounted spend"
            if settled
            else "shutdown-pending: the stop/delete is not verified; the reservation stays held and "
            "the supervisor retries (deploy.py supervisor alerts)"
        )
        receipt = self._receipt(
            "terminate",
            config,
            outcome,
            detail,
            pod,
            volumesPreserved=(final.get("shutdown") or {}).get("volumesPreserved"),
            compensation=self._compensation(final),
            fundedOperation=summarize(final),
        )
        return LifecycleResult("terminate", outcome, detail, pod=pod, receipt=receipt)

    # ── helpers ──────────────────────────────────────────────────────

    def _existing_replicas(self, config: DeploymentConfig) -> list[dict[str, Any]] | None:
        """Live replicas of this config's replica set that are NOT this
        logical allocation (a Pod carrying this config's own key is resumed
        or adopted by its operation, never counted as a second replica),
        plus open operations of the set whose Pods are not listed yet."""
        prefix = config.name.rsplit("-", 1)[0]
        try:
            live = [
                p
                for p in self.client.list_pods(prefix)
                if p.get("desiredStatus") != "TERMINATED"
                and p.get("idempotencyKey") != config.idempotency_key
            ]
        except RunPodUnavailable:
            return None  # create() will surface blocked_real_env itself
        if self.operations is None:
            return live
        listed = {str(p.get("id")) for p in live}
        pending = [
            {"operationId": op.get("operationId"), "pending": True}
            for op in self.operations.open_operations()
            if replica_set(str(op.get("deployment") or "")) == replica_set(config.name)
            and not operation_has_key(op, config.idempotency_key)
            and str((op.get("pod") or {}).get("id") or "") not in listed
        ]
        return [*live, *pending]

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
        spec: dict[str, Any] = {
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
        if config.runtime_kind == "video":
            spec["dockerStartCmd"] = list(VIDEO_STARTUP_ARGV)
            spec["storagePolicy"]["runtimeControls"] = [
                "video_startup.verify_read_only_snapshots",
                "video_backend.verify_video",
            ]
        return spec

    # Backwards-compatible alias for callers of the pre-CC-03 private name.
    _render_spec = render_spec
