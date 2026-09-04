"""RunPod deployment lifecycle (Prompt 03, WS1).

plan → create → inspect → update → drain → terminate, all fail-closed:

  * every operation starts from a VALID :class:`DeploymentConfig` (the
    typed config refuses non-Secure-Cloud, unpinned digests, writable
    serving caches, missing region/DC constraints, inline secrets);
  * ``plan`` is a pure dry run — it never touches the control plane;
  * ``create`` enforces the cost ceiling and max-replica count BEFORE the
    call, and is idempotent by the config's idempotency key;
  * every operation writes a signed receipt (success OR failure) into the
    receipts directory — a failed create leaves evidence, never silence;
  * a receipt (and the CLI output) carries only the ALLOWLIST projection
    of a Pod record (:func:`aivo_runpod.redact.pod_summary`) — never the
    Pod id, public IP, SSH/public ports or endpoints — and a leak scan
    against the raw record runs before every write: on a hit the ``pod``
    field is withheld and the refusal is recorded;
  * an unreachable control plane (no key, no SDK, transport failure) is
    reported as ``BLOCKED_REAL_ENV`` with the exact operator command that
    would unblock it — never invented evidence, never a silent pass.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_runpod.client import RunPodClient, RunPodUnavailable, scrub
from aivo_runpod.config import GPU_PROFILES, DeploymentConfig
from aivo_runpod.redact import leak_scan, pod_summary

OPERATIONS: tuple[str, ...] = ("plan", "create", "inspect", "update", "drain", "terminate")

OUTCOMES: tuple[str, ...] = ("ok", "refused", "failed", "blocked_real_env")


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

    def __init__(self, client: RunPodClient, receipts_dir: Path) -> None:
        self.client = client
        self.receipts_dir = Path(receipts_dir)

    # ── receipts ─────────────────────────────────────────────────────

    def _receipt(
        self,
        operation: str,
        config: DeploymentConfig,
        outcome: str,
        detail: str,
        pod: dict[str, Any] | None,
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
        receipt = self._receipt("plan", config, "ok", "dry-run plan rendered", {"spec": spec})
        return LifecycleResult("plan", "ok", "dry-run plan", pod={"spec": spec}, receipt=receipt)

    def create(self, config: DeploymentConfig) -> LifecycleResult:
        # A create SPENDS: it is execute mode, so null/placeholder/tag-only
        # digests, unapproved registries and missing snapshot keys refuse here.
        issues = config.validate_for_execute()
        profile = GPU_PROFILES.get(config.gpu_profile, {})
        # Cost ceiling + replica cap enforced BEFORE any control-plane call.
        existing = self._existing_replicas(config)
        if existing is not None and len(existing) >= config.max_replicas:
            issues.append(f"max-replicas-reached:{len(existing)}>={config.max_replicas}")
        if issues:
            receipt = self._receipt("create", config, "refused", "; ".join(issues), None)
            return LifecycleResult("create", "refused", "; ".join(issues), receipt=receipt)
        spec = self._render_spec(config)
        try:
            pod = self.client.create_pod(spec, config.idempotency_key)
        except RunPodUnavailable as exc:
            receipt = self._receipt("create", config, "blocked_real_env", str(exc), None)
            return LifecycleResult(
                "create",
                "blocked_real_env",
                str(exc),
                receipt=receipt,
                operator_command=(
                    "export AIVO_RUNPOD_API_KEY=… && python3 infra/runpod/scripts/"
                    f"deploy.py create --config <config.json>  # profile {config.gpu_profile}, "
                    f"ceiling ${config.cost_ceiling_usd_per_hour}/h, vram "
                    f"{profile.get('vramBytes', 0) // 1024**3}GB"
                ),
            )
        receipt = self._receipt("create", config, "ok", "pod created or idempotently reused", pod)
        return LifecycleResult("create", "ok", "created", pod=pod, receipt=receipt)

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
        # Updates never mutate identity: image/model/adapters change via a
        # NEW deployment (rolling), not in place.
        forbidden = {"imageName", "imageDigest", "modelSnapshotDigest", "gpuTypeId"}
        touched = forbidden.intersection(changes)
        if touched:
            detail = f"immutable-fields:{sorted(touched)}: roll a new deployment instead"
            receipt = self._receipt("update", config, "refused", detail, None)
            return LifecycleResult("update", "refused", detail, receipt=receipt)
        try:
            pod = self.client.update_pod(pod_id, changes)
        except RunPodUnavailable as exc:
            receipt = self._receipt("update", config, "blocked_real_env", str(exc), None)
            return LifecycleResult("update", "blocked_real_env", str(exc), receipt=receipt)
        receipt = self._receipt("update", config, "ok", json.dumps(sorted(changes)), pod)
        return LifecycleResult("update", "ok", "", pod=pod, receipt=receipt)

    def drain(self, config: DeploymentConfig, pod_id: str) -> LifecycleResult:
        """Mark DRAINING: the replica finishes accepted work, admits no new
        requests (the gateway drops it from rotation), then terminates."""
        try:
            pod = self.client.update_pod(pod_id, {"desiredStatus": "DRAINING"})
        except RunPodUnavailable as exc:
            receipt = self._receipt("drain", config, "blocked_real_env", str(exc), None)
            return LifecycleResult("drain", "blocked_real_env", str(exc), receipt=receipt)
        receipt = self._receipt("drain", config, "ok", "draining", pod)
        return LifecycleResult("drain", "ok", "draining", pod=pod, receipt=receipt)

    def terminate(self, config: DeploymentConfig, pod_id: str) -> LifecycleResult:
        try:
            pod = self.client.terminate_pod(pod_id)
        except RunPodUnavailable as exc:
            receipt = self._receipt("terminate", config, "blocked_real_env", str(exc), None)
            return LifecycleResult("terminate", "blocked_real_env", str(exc), receipt=receipt)
        receipt = self._receipt("terminate", config, "ok", "terminated", pod)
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
        pinned digest (CC-03: a training Pod was previously rendered with
        the inference image). Secrets ride as ``{{ RUNPOD_SECRET_<name> }}``
        references — RunPod substitutes values server-side; no value exists
        in this spec.
        """
        profile = GPU_PROFILES[config.gpu_profile]
        env = dict(config.env)
        env["AIVO_RUNTIME_IMAGE_DIGEST"] = config.image_digest
        env["AIVO_MODEL_SNAPSHOT_DIGEST"] = config.model_snapshot_digest
        env["AIVO_PRINCIPAL"] = config.principal
        if config.snapshot_object_key:
            env["AIVO_MODEL_SNAPSHOT_OBJECT_KEY"] = config.snapshot_object_key
        for ref in config.secrets:
            env[ref.env_var] = "{{ RUNPOD_SECRET_" + ref.secret_name + " }}"
        return {
            "name": config.name,
            "imageName": config.image_reference(),
            "gpuTypeId": profile["runpodId"],
            "gpuCount": config.gpu_count,
            "cloudType": "SECURE",
            "dataCenterIds": list(config.data_center_ids),
            "containerDiskGb": config.container_disk_gb,
            "volumeGb": config.volume_gb,
            "volumeMountPath": config.volume_mount_path,
            "volumeReadOnly": config.volume_read_only,
            "volumeKind": config.volume_kind,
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
