"""RunPod client boundary (Prompt 03, WS1).

Two implementations behind one protocol:

  * :class:`RunPodSdkClient` — the OFFICIAL ``runpod`` Python SDK, imported
    LAZILY so this module stays importable without it. We deliberately do
    NOT introduce an unmaintained unofficial Terraform provider to claim
    "Terraform support"; the official SDK is the supported control plane,
    driven by the typed configs in :mod:`config` and the lifecycle in
    :mod:`lifecycle`.
  * :class:`FakeRunPodClient` — a local, in-memory fake with the same
    protocol, so every lifecycle path (plan/create/inspect/update/drain/
    terminate, idempotency, cost ceilings, failure receipts) is fully
    exercised in CI with no credentials and no spend.

Credential discipline: the API key is read from the environment at CALL
time only (``AIVO_RUNPOD_API_KEY``); it is never stored on the instance,
never logged, never included in a receipt or evidence bundle. Every
returned record is scrubbed of key-shaped material before it leaves this
module.
"""

from __future__ import annotations

import os
import re
from dataclasses import dataclass, field
from typing import Any, Protocol

RUNPOD_API_KEY_ENV = "AIVO_RUNPOD_API_KEY"

POD_STATES: tuple[str, ...] = (
    "PENDING",
    "RUNNING",
    "DRAINING",
    "TERMINATED",
    "FAILED",
)

#: Credential-shaped material that must never appear in a returned record.
_CREDENTIAL_RE = re.compile(
    r"rpa_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|(?i:bearer\s+[A-Za-z0-9._\-]{8,})"
)


class RunPodUnavailable(RuntimeError):
    """The real control plane cannot be reached / is not configured.

    Always surfaced as BLOCKED_REAL_ENV by the lifecycle layer — never as
    a success and never as an invented deployment.
    """


def scrub(record: Any) -> Any:
    """Remove credential-shaped strings from anything we return/persist."""
    if isinstance(record, str):
        return _CREDENTIAL_RE.sub("«redacted»", record)
    if isinstance(record, dict):
        return {k: scrub(v) for k, v in record.items()}
    if isinstance(record, list):
        return [scrub(v) for v in record]
    return record


class RunPodClient(Protocol):
    """The full control-plane surface the lifecycle may use."""

    def create_pod(self, spec: dict[str, Any], idempotency_key: str) -> dict[str, Any]: ...

    def get_pod(self, pod_id: str) -> dict[str, Any] | None: ...

    def list_pods(self, name_prefix: str = "") -> list[dict[str, Any]]: ...

    def update_pod(self, pod_id: str, changes: dict[str, Any]) -> dict[str, Any]: ...

    def terminate_pod(self, pod_id: str) -> dict[str, Any]: ...


@dataclass
class FakeRunPodClient:
    """In-memory RunPod control plane for tests and dry runs.

    Deliberately faithful about the properties the lifecycle depends on:
    idempotency by key, state transitions, and unknown-pod handling.
    """

    pods: dict[str, dict[str, Any]] = field(default_factory=dict)
    _by_key: dict[str, str] = field(default_factory=dict)
    _counter: int = 0
    fail_next_create: bool = False

    def create_pod(self, spec: dict[str, Any], idempotency_key: str) -> dict[str, Any]:
        if self.fail_next_create:
            self.fail_next_create = False
            raise RunPodUnavailable("simulated control-plane failure")
        if idempotency_key in self._by_key:
            return scrub(dict(self.pods[self._by_key[idempotency_key]]))
        self._counter += 1
        pod_id = f"fake-pod-{self._counter:04d}"
        record = {
            "id": pod_id,
            "name": spec.get("name"),
            "desiredStatus": "RUNNING",
            "lastStatus": "PENDING",
            "imageName": spec.get("imageName"),
            "gpuTypeId": spec.get("gpuTypeId"),
            "gpuCount": spec.get("gpuCount"),
            "cloudType": spec.get("cloudType"),
            "dataCenterId": (spec.get("dataCenterIds") or [None])[0],
            "costPerHr": spec.get("costCeilingUsdPerHour"),
            "idempotencyKey": idempotency_key,
        }
        self.pods[pod_id] = record
        self._by_key[idempotency_key] = pod_id
        return scrub(dict(record))

    def get_pod(self, pod_id: str) -> dict[str, Any] | None:
        record = self.pods.get(pod_id)
        return scrub(dict(record)) if record else None

    def list_pods(self, name_prefix: str = "") -> list[dict[str, Any]]:
        return [
            scrub(dict(p))
            for p in self.pods.values()
            if str(p.get("name", "")).startswith(name_prefix)
        ]

    def update_pod(self, pod_id: str, changes: dict[str, Any]) -> dict[str, Any]:
        record = self.pods.get(pod_id)
        if record is None:
            raise RunPodUnavailable(f"unknown pod: {pod_id}")
        record.update(changes)
        return scrub(dict(record))

    def terminate_pod(self, pod_id: str) -> dict[str, Any]:
        record = self.pods.get(pod_id)
        if record is None:
            raise RunPodUnavailable(f"unknown pod: {pod_id}")
        record["desiredStatus"] = "TERMINATED"
        record["lastStatus"] = "TERMINATED"
        return scrub(dict(record))

    # Test seam: advance a Pod to RUNNING as the real plane eventually does.
    def mark_running(self, pod_id: str) -> None:
        self.pods[pod_id]["lastStatus"] = "RUNNING"


class RunPodSdkClient:
    """The OFFICIAL RunPod SDK, imported lazily.

    Never exercised in CI (no credentials, no spend); the lifecycle paths
    are proven against :class:`FakeRunPodClient`, which implements the
    same protocol. Any real call without a configured key raises
    :class:`RunPodUnavailable`, which the lifecycle reports as
    BLOCKED_REAL_ENV.
    """

    def __init__(self) -> None:
        self._sdk: Any | None = None

    @staticmethod
    def _api_key() -> str:
        key = os.environ.get(RUNPOD_API_KEY_ENV, "").strip()
        if not key:
            raise RunPodUnavailable(
                f"{RUNPOD_API_KEY_ENV} is not configured; the RunPod control plane "
                "is unavailable in this environment"
            )
        return key

    def _api(self) -> Any:
        if self._sdk is None:
            try:
                import runpod  # lazy: keeps this module importable everywhere
            except ImportError as exc:
                raise RunPodUnavailable(
                    "the official `runpod` SDK is not installed in this environment"
                ) from exc
            runpod.api_key = self._api_key()
            self._sdk = runpod
        return self._sdk

    def create_pod(self, spec: dict[str, Any], idempotency_key: str) -> dict[str, Any]:
        self._api()  # fail closed early when key/SDK are absent
        # Idempotency: a Pod already carrying this key is returned as-is.
        for pod in self.list_pods(str(spec.get("name", ""))):
            if pod.get("env", {}).get("AIVO_IDEMPOTENCY_KEY") == idempotency_key:
                return pod
        env = dict(spec.get("env") or {})
        env["AIVO_IDEMPOTENCY_KEY"] = idempotency_key
        # The SDK's create_pod cannot attach a registry credential or an
        # existing network volume; the REST plane (rest.runpod.io/v1) can —
        # the same call infra/runpod/provision.mjs drives.
        payload: dict[str, Any] = {
            "name": spec["name"],
            "cloudType": spec.get("cloudType", "SECURE"),
            "gpuTypeIds": [spec["gpuTypeId"]],
            "gpuCount": spec.get("gpuCount", 1),
            "imageName": spec["imageName"],
            "containerDiskInGb": spec.get("containerDiskGb", 60),
            "volumeMountPath": spec.get("volumeMountPath", "/models"),
            "env": env,
        }
        # checkpoint volume must live in the Pod's DC; it may differ from the
        # S3 store bucket (cross-DC snapshot fetch is over the public endpoint)
        network_volume = (
            os.environ.get("RUNPOD_NETWORK_VOLUME_ID", "").strip()
            or str(env.get("AIVO_OBJECT_STORE_BUCKET") or "").strip()
        )
        if network_volume:
            payload["networkVolumeId"] = network_volume
        elif spec.get("volumeGb"):
            payload["volumeInGb"] = spec["volumeGb"]
        if spec.get("dataCenterIds"):
            payload["dataCenterIds"] = list(spec["dataCenterIds"])
        if spec.get("ports"):
            payload["ports"] = [str(p) for p in spec["ports"]]
        registry_auth_id = os.environ.get("RUNPOD_REGISTRY_AUTH_ID", "").strip()
        if registry_auth_id:
            payload["containerRegistryAuthId"] = registry_auth_id
        # operator qualification sessions need a long-lived container; the
        # image's default CMD (safe probe) runs once and exits
        start_cmd = os.environ.get("RUNPOD_DOCKER_START_CMD", "").strip()
        if start_cmd:
            payload["dockerStartCmd"] = ["bash", "-lc", start_cmd]
        try:
            import requests  # lazy; ships with the runpod SDK

            response = requests.post(
                "https://rest.runpod.io/v1/pods",
                json=payload,
                headers={"Authorization": f"Bearer {self._api_key()}"},
                timeout=120,
            )
            if response.status_code >= 400:
                raise RunPodUnavailable(
                    f"create_pod failed: HTTP {response.status_code}: {response.text[:300]}"
                )
            created = response.json()
        except RunPodUnavailable:
            raise
        except Exception as exc:  # SDK/transport failures are control-plane failures
            raise RunPodUnavailable(f"create_pod failed: {type(exc).__name__}") from None
        return scrub(dict(created or {}))

    def get_pod(self, pod_id: str) -> dict[str, Any] | None:
        runpod = self._api()
        try:
            record = runpod.get_pod(pod_id)
        except Exception as exc:
            raise RunPodUnavailable(f"get_pod failed: {type(exc).__name__}") from None
        if not record:
            return None
        merged = dict(record)
        for key, value in self._governance_fields(pod_id).items():
            merged.setdefault(key, value)
        return scrub(merged)

    def _governance_fields(self, pod_id: str) -> dict[str, Any]:
        """The reconciliation fields the SDK projection omits (cloud type,
        network volume, spend), from one GraphQL query that a POD-SCOPED key
        may run against its own pod. Best-effort: an empty dict on any
        failure — the reconciler then judges the SDK record alone."""
        query = (
            f'query{{pod(input:{{podId:"{pod_id}"}}){{desiredStatus costPerHr containerDiskInGb '
            "volumeInGb volumeMountPath networkVolumeId "
            "machine{secureCloud dataCenterId gpuDisplayName}}}"
        )
        try:
            import json as _json
            import urllib.request

            request = urllib.request.Request(
                "https://api.runpod.io/graphql",
                data=_json.dumps({"query": query}).encode(),
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {self._api_key()}",
                    "User-Agent": "aivo-runpod-client/1.0",
                },
            )
            with urllib.request.urlopen(request, timeout=30) as response:  # noqa: S310 — fixed https URL
                document = _json.load(response)
        except Exception:  # supplement only; never blocks the read
            return {}
        pod = ((document.get("data") or {}).get("pod")) or {}
        if not isinstance(pod, dict):
            return {}
        machine = pod.get("machine") if isinstance(pod.get("machine"), dict) else {}
        out: dict[str, Any] = {k: v for k, v in pod.items() if k != "machine" and v is not None}
        if machine:
            out["machine"] = machine
            secure = machine.get("secureCloud")
            if secure is not None:
                out["cloudType"] = "SECURE" if secure else "COMMUNITY"
            if machine.get("dataCenterId"):
                out["dataCenterId"] = machine["dataCenterId"]
        return out

    def list_pods(self, name_prefix: str = "") -> list[dict[str, Any]]:
        runpod = self._api()
        try:
            records = runpod.get_pods() or []
        except Exception as exc:
            raise RunPodUnavailable(f"get_pods failed: {type(exc).__name__}") from None
        return [scrub(dict(r)) for r in records if str(r.get("name", "")).startswith(name_prefix)]

    def update_pod(self, pod_id: str, changes: dict[str, Any]) -> dict[str, Any]:
        # The SDK exposes stop/resume rather than a general update; the
        # lifecycle only uses it for drain/stop transitions.
        runpod = self._api()
        try:
            if changes.get("desiredStatus") == "TERMINATED":
                return scrub(dict(runpod.stop_pod(pod_id) or {}))
            return scrub(dict(runpod.resume_pod(pod_id, 1) or {}))
        except Exception as exc:
            raise RunPodUnavailable(f"update_pod failed: {type(exc).__name__}") from None

    def terminate_pod(self, pod_id: str) -> dict[str, Any]:
        runpod = self._api()
        try:
            return scrub(dict(runpod.terminate_pod(pod_id) or {}))
        except Exception as exc:
            raise RunPodUnavailable(f"terminate_pod failed: {type(exc).__name__}") from None
