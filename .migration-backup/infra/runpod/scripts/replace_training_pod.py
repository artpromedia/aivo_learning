"""Operator-only replacement of one stopped training Pod on its existing volume.

Never runs on a Pod, never prints credentials, and refuses before spending
unless: the original is stopped on the source volume, no other AIVO Pod
exists, the 750 GB US-KS-2 volume is intact, the pinned image digest is
pullable, and the live datacenter quote is at or under the approved price.
After creation it re-inspects the Pod and STOPS it on any drift (price,
image, volume, GPU); an optional watchdog stops it at a wall-clock limit.

P09: ``--execute`` is a FUNDED create, so it runs through the same
accountable executor as ``deploy.py create``
(:class:`aivo_runpod.operations.FundedCreateExecutor`): a durable intent and
budget reservation (``--state-dir`` / ``--budget-ledger``) are written before
the POST, a resident supervisor (``deploy.py supervisor run`` on a separate
host/process) must acknowledge the exact operation and its shutdown
deadline, the POST is sent once, a 5xx or lost response is reconciled by
name + tag before anything else, every post-create property must be
POSITIVELY observed (an omitted GPU, data center or cloud flag is drift, not
compliance), and a drifted Pod is stopped with its reservation held until the
stop is verified, then settled. Without the operation store it refuses.
"""

from __future__ import annotations

import argparse
import base64
import dataclasses
import json
import os
import re
import sys
import tempfile
import time
from datetime import UTC, datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT / "infra" / "runpod"))

from aivo_runpod.budget import BudgetLedger  # noqa: E402
from aivo_runpod.client import (  # noqa: E402
    FakeRunPodClient,
    RunPodCreateAmbiguous,
    RunPodNotSent,
    RunPodProviderError,
    RunPodResponseLost,
    RunPodUnavailable,
    normalize_pod_record,
)
from aivo_runpod.config import DeploymentConfig  # noqa: E402
from aivo_runpod.lifecycle import DeploymentLifecycle  # noqa: E402
from aivo_runpod.operations import (  # noqa: E402
    FundedCreateExecutor,
    OperationController,
    OperationPolicy,
    OperationStore,
    summarize,
)
from aivo_runpod.qualification import sign_if_possible  # noqa: E402
from aivo_runpod.redact import pod_summary  # noqa: E402
from aivo_runpod.sync import load_config_file  # noqa: E402

DATA_CENTER = "US-KS-2"
VOLUME_GB = 750
MAX_GPU_PRICE = Decimal("1.59")
REPLACEMENT_NAME = "aivo-ali-training-a100-replacement"
ORIGINAL_NAME = "aivo-ali-training-a100"
GPU_TYPE_ID = "NVIDIA A100-SXM4-80GB"
REGISTRY_AUTH_NAME = "ghcr-artpromedia-pull"
CONFIG_PATH = REPO_ROOT / "infra/runpod/deployments/aivo-ali-training-a100.json"
REST = "https://rest.runpod.io/v1"
GRAPHQL = "https://api.runpod.io/graphql"
SECRET_ENV = frozenset(
    {
        "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY",
        "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY",
        "AIVO_TRAINING_RECEIPT_KEY_V3",
    }
)
_DIGEST_RE = re.compile(r"^[^@]+@sha256:[0-9a-f]{64}$")


class ReplacementRefused(ValueError):
    """A replacement prerequisite or post-create safety check failed."""


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def redact(text: str, limit: int = 300) -> str:
    """Provider error bodies may carry ids/addresses/urls; keep only the shape."""
    text = re.sub(r"https?://\S+", "<url>", text)
    text = re.sub(r"\b(?:\d{1,3}\.){3}\d{1,3}\b", "<addr>", text)
    text = re.sub(r"\b[a-z0-9]{14}\b", "<id>", text)
    return text[:limit]


def checked_price(value: Any) -> Decimal:
    try:
        price = Decimal(str(value))
    except InvalidOperation:
        raise ReplacementRefused("price-unavailable") from None
    if not price.is_finite() or price <= 0 or price > MAX_GPU_PRICE:
        raise ReplacementRefused("price-outside-approved-limit")
    return price


def volume_id(pod: dict[str, Any]) -> str | None:
    return pod.get("networkVolumeId") or (pod.get("networkVolume") or {}).get("id")


def validate_source(
    pods: list[dict[str, Any]],
    volumes: list[dict[str, Any]],
    original_pod_id: str,
    source_volume_id: str,
) -> None:
    originals = [pod for pod in pods if pod.get("id") == original_pod_id]
    if len(originals) != 1:
        raise ReplacementRefused("original-pod-not-found")
    original = originals[0]
    if (
        original.get("name") != "aivo-ali-training-a100"
        or original.get("desiredStatus") != "EXITED"
        or volume_id(original) != source_volume_id
        or original.get("volumeMountPath") != "/workspace"
    ):
        raise ReplacementRefused("original-pod-must-remain-stopped-on-source-volume")
    for pod in pods:
        if pod.get("id") == original_pod_id:
            continue
        if (
            str(pod.get("name", "")).lower().startswith("aivo")
            or volume_id(pod) == source_volume_id
            or (pod.get("env") or {}).get("AIVO_WORKLOAD") == "training"
        ):
            raise ReplacementRefused("another-pod-already-exists")
    sources = [volume for volume in volumes if volume.get("id") == source_volume_id]
    if (
        len(sources) != 1
        or sources[0].get("size") != VOLUME_GB
        or sources[0].get("dataCenterId") != DATA_CENTER
    ):
        raise ReplacementRefused("source-volume-size-or-datacenter-mismatch")


def validate_quote(quote: dict[str, Any]) -> Decimal:
    checked_price(quote.get("securePrice"))
    local = quote.get("lowestPrice") or {}
    if str(local.get("stockStatus", "")).lower() not in {"low", "medium", "high"}:
        raise ReplacementRefused("no-compatible-stock")
    return checked_price(local.get("uninterruptablePrice"))


def rendered_spec() -> dict[str, Any]:
    """The governed template's control-plane spec (pure render, no network)."""
    config = load_config_file(CONFIG_PATH)
    spec = DeploymentLifecycle(FakeRunPodClient(), Path(tempfile.mkdtemp())).render_spec(config)
    if config.workload != "training" or spec["gpuTypeId"] != GPU_TYPE_ID:
        raise ReplacementRefused("template-is-not-the-a100-training-workload")
    if not _DIGEST_RE.match(spec["imageName"]):
        raise ReplacementRefused("template-image-not-digest-pinned")
    return spec


def validate_image_manifest(status: int, returned_digest: str | None, expected_image: str) -> None:
    """The registry must serve EXACTLY the pinned digest to the pull credential."""
    if status in (401, 403):
        raise ReplacementRefused("image-pull-credential-denied")
    if status != 200 or returned_digest != expected_image.split("@", 1)[1]:
        raise ReplacementRefused("image-manifest-mismatch-or-unavailable")


def build_payload(
    spec: dict[str, Any], source_volume_id: str, registry_auth_id: str
) -> dict[str, Any]:
    env = dict(spec["env"])
    env["AIVO_IDEMPOTENCY_KEY"] = REPLACEMENT_NAME + "-v1"
    for name in SECRET_ENV:
        if not str(env.get(name, "")).startswith("{{ RUNPOD_SECRET_"):
            raise ReplacementRefused("secret-must-be-a-server-side-reference")
    # any receipt-key version, not just the active one: a rotated-out literal is still a secret
    for name, value in env.items():
        if re.fullmatch(r"AIVO_TRAINING_RECEIPT_KEY_V\d+", name) and not str(value).startswith(
            "{{ RUNPOD_SECRET_"
        ):
            raise ReplacementRefused("secret-must-be-a-server-side-reference")
    # On-demand create has no price field; price is enforced by the quote check and post-create drift stop.
    return {
        "name": REPLACEMENT_NAME,
        "cloudType": "SECURE",
        "computeType": "GPU",
        "gpuTypeIds": [GPU_TYPE_ID],
        "gpuCount": 1,
        "dataCenterIds": [DATA_CENTER],
        "imageName": spec["imageName"],
        "containerDiskInGb": spec["containerDiskGb"],
        "networkVolumeId": source_volume_id,
        "volumeMountPath": "/workspace",
        "containerRegistryAuthId": registry_auth_id,
        "dockerStartCmd": ["bash", "-lc", "sleep infinity"],
        "interruptible": False,
        "supportPublicIp": True,
        "ports": ["22/tcp"],
        "env": env,
    }


def validate_created(
    created: dict[str, Any], spec: dict[str, Any], source_volume_id: str
) -> list[str]:
    """Drift between what was approved and what the control plane allocated."""
    drift: list[str] = []
    try:
        checked_price(created.get("costPerHr"))
    except ReplacementRefused as exc:
        drift.append(str(exc))
    if created.get("imageName") != spec["imageName"]:
        drift.append("image-drift")
    if volume_id(created) != source_volume_id or created.get("volumeMountPath") != "/workspace":
        drift.append("volume-drift")
    if created.get("gpuCount") != 1:
        drift.append("gpu-count-drift")
    machine = created.get("machine") or {}
    gpu = machine.get("gpuTypeId") or created.get("gpuTypeId")
    # P09: an OMITTED property is not compliance — it must be observed
    if gpu is None:
        drift.append("gpu-type-unobserved")
    elif gpu != GPU_TYPE_ID:
        drift.append("gpu-type-drift")
    dc = machine.get("dataCenterId") or created.get("dataCenterId")
    if dc is None:
        drift.append("datacenter-unobserved")
    elif dc != DATA_CENTER:
        drift.append("datacenter-drift")
    secure = machine.get("secureCloud")
    if secure is None and created.get("cloudType") is not None:
        secure = str(created.get("cloudType")).upper() in ("SECURE", "SECURE_CLOUD")
    if secure is None:
        drift.append("secure-cloud-unobserved")
    elif secure is False:
        drift.append("not-secure-cloud")
    return drift


class ControlPlane:
    """Live REST/GraphQL boundary; only reached from ``main``."""

    def __init__(self, api_key: str) -> None:
        import requests

        self._requests = requests
        self._headers = {"Authorization": "Bearer " + api_key}
        self._api_key = api_key

    def _rest(self, method: str, path: str, **kwargs: Any) -> Any:
        response = self._requests.request(
            method, REST + path, headers=self._headers, timeout=(15, 90), **kwargs
        )
        if response.status_code >= 400:
            raise ReplacementRefused(
                f"control-plane-http-{response.status_code}:{path}:{redact(response.text)}"
            )
        return response.json() if response.content else {}

    def pods(self) -> list[dict[str, Any]]:
        return list(self._rest("GET", "/pods"))

    def pod(self, pod_id: str) -> dict[str, Any]:
        return dict(self._rest("GET", f"/pods/{pod_id}"))

    def volumes(self) -> list[dict[str, Any]]:
        return list(self._rest("GET", "/networkvolumes"))

    def registry_auth_id(self) -> str:
        matches = [
            entry["id"]
            for entry in self._rest("GET", "/containerregistryauth")
            if entry.get("name") == REGISTRY_AUTH_NAME
        ]
        if len(matches) != 1:
            raise ReplacementRefused("registry-credential-not-found")
        return str(matches[0])

    def quote(self) -> dict[str, Any]:
        query = (
            "query($g:GpuTypeFilter,$i:GpuLowestPriceInput){gpuTypes(input:$g){securePrice "
            "lowestPrice(input:$i){stockStatus uninterruptablePrice}}}"
        )
        variables: dict[str, Any] = {
            "g": {"id": GPU_TYPE_ID},
            "i": {"gpuCount": 1, "dataCenterId": DATA_CENTER, "secureCloud": True},
        }
        response = self._requests.post(
            GRAPHQL,
            params={"api_key": self._api_key},
            json={"query": query, "variables": variables},
            timeout=(15, 60),
        )
        types = (
            (response.json().get("data") or {}).get("gpuTypes")
            if response.status_code == 200
            else None
        ) or []
        if len(types) != 1:
            raise ReplacementRefused("quote-unavailable")
        return dict(types[0])

    def create(self, payload: dict[str, Any]) -> dict[str, Any]:
        return dict(self._rest("POST", "/pods", json=payload))

    def stop(self, pod_id: str) -> None:
        self._rest("POST", f"/pods/{pod_id}/stop")

    def delete(self, pod_id: str) -> None:
        self._rest("DELETE", f"/pods/{pod_id}")


# ── P09: the funded-create protocol over this control plane ───────────

_HTTP_STATUS_RE = re.compile(r"control-plane-http-(\d{3})")
_DEFINITIVE_REFUSALS = frozenset({400, 401, 403, 404, 409, 422})


def normalize_plane_pod(raw: Any) -> dict[str, Any] | None:
    """A control-plane Pod record flattened onto the normalized keys the
    executor observes (``machine.*`` → gpuTypeId / dataCenterId / cloudType)."""
    if not isinstance(raw, dict) or not raw.get("id"):
        return None
    flat = dict(raw)
    machine_value = raw.get("machine")
    machine: dict[str, Any] = machine_value if isinstance(machine_value, dict) else {}
    if machine.get("gpuTypeId") and not flat.get("gpuTypeId"):
        flat["gpuTypeId"] = machine["gpuTypeId"]
    if machine.get("dataCenterId") and not flat.get("dataCenterId"):
        flat["dataCenterId"] = machine["dataCenterId"]
    if machine.get("secureCloud") is not None and not flat.get("cloudType"):
        flat["cloudType"] = "SECURE" if machine["secureCloud"] else "COMMUNITY"
    flat["networkVolumeId"] = volume_id(raw)
    return normalize_pod_record(flat)


class ReplacementPlaneClient:
    """The executor's provider protocol over this script's control plane.
    ``create_pod`` POSTs exactly the ACKNOWLEDGED request — the spec's
    ``createBody``, which the operation's ``specDigest`` (and so the
    supervisor's ack) covers byte for byte — once, and only when it is the
    replacement's reviewed payload; it types every outcome: a 4xx refusal
    is definitive; a 5xx, an unreadable success or a transport failure is
    POTENTIALLY APPLIED."""

    def __init__(self, plane: Any, payload: dict[str, Any] | None = None) -> None:
        self.plane = plane
        self.payload = payload
        self.observed: list[dict[str, Any]] = []

    def create_pod(self, spec: dict[str, Any], idempotency_key: str) -> dict[str, Any]:
        if self.payload is None:
            raise RunPodNotSent("this client never creates (supervisor / reconciliation only)")
        body = spec.get("createBody")
        if not isinstance(body, dict) or body != self.payload:
            # the digest the owner acknowledged covers spec["createBody"]:
            # anything else would be an unacknowledged request
            raise RunPodNotSent("create-body-is-not-the-acknowledged-reviewed-payload")
        if (body.get("env") or {}).get("AIVO_IDEMPOTENCY_KEY") != idempotency_key:
            raise RunPodNotSent("payload-tag-does-not-match-the-intent")
        try:
            created = self.plane.create(dict(body))
        except ReplacementRefused as exc:
            match = _HTTP_STATUS_RE.search(str(exc))
            status = int(match.group(1)) if match else None
            if status in _DEFINITIVE_REFUSALS:
                raise RunPodProviderError(str(exc)[:300], status=status) from None
            raise RunPodCreateAmbiguous(str(exc)[:300], status=status) from None
        except Exception as exc:
            raise RunPodResponseLost(f"create: {type(exc).__name__}") from None
        record = normalize_plane_pod(created)
        if record is None:
            raise RunPodCreateAmbiguous("create answered without a Pod id; potentially applied")
        return record

    def list_pods(self, name_prefix: str = "") -> list[dict[str, Any]]:
        try:
            pods = self.plane.pods()
        except Exception as exc:
            raise RunPodUnavailable(f"list: {type(exc).__name__}") from None
        out = [normalize_plane_pod(p) for p in pods]
        return [p for p in out if p and str(p.get("name") or "").startswith(name_prefix)]

    def get_pod(self, pod_id: str) -> dict[str, Any] | None:
        try:
            raw = self.plane.pod(pod_id)
        except ReplacementRefused as exc:
            if "control-plane-http-404" in str(exc):
                return None
            raise RunPodUnavailable(f"get: {str(exc)[:120]}") from None
        except Exception as exc:
            raise RunPodUnavailable(f"get: {type(exc).__name__}") from None
        if isinstance(raw, dict):
            self.observed.append(dict(raw))
        return normalize_plane_pod(raw)

    def stop_pod(self, pod_id: str) -> dict[str, Any]:
        try:
            self.plane.stop(pod_id)
        except Exception as exc:
            raise RunPodUnavailable(f"stop: {type(exc).__name__}") from None
        return self.get_pod(pod_id) or {}

    def start_pod(self, pod_id: str) -> dict[str, Any]:
        raise RunPodUnavailable("start is never used by a replacement")

    def delete_pod(self, pod_id: str) -> dict[str, Any]:
        delete = getattr(self.plane, "delete", None)
        if delete is None:
            raise RunPodUnavailable("delete: not supported by this control plane")
        try:
            delete(pod_id)
        except Exception as exc:
            raise RunPodUnavailable(f"delete: {type(exc).__name__}") from None
        return {"id": pod_id, "desiredStatus": "TERMINATED"}

    def get_network_volume(self, volume_id_: str) -> dict[str, Any] | None:
        try:
            volumes = self.plane.volumes()
        except Exception as exc:
            raise RunPodUnavailable(f"volumes: {type(exc).__name__}") from None
        match = [v for v in volumes if v.get("id") == volume_id_]
        return {"id": volume_id_, **match[0]} if match else None

    def list_network_volumes(self) -> list[dict[str, Any]]:
        return list(self.plane.volumes())

    def gpu_availability(
        self, gpu_type_id: str, data_center_id: str, cloud_type: str = "SECURE"
    ) -> dict[str, Any]:
        raise RunPodUnavailable("quotes come from validate_quote in this script")

    def get_registry_auth(self, auth_id: str) -> dict[str, Any] | None:
        raise RunPodUnavailable("registry auth is resolved by name in this script")


def replacement_intent_spec(payload: dict[str, Any]) -> dict[str, Any]:
    """The spec the funded operation records, digests (``specDigest``) and
    the supervisor ACKNOWLEDGES: the identity fields the executor observes
    the created Pod against PLUS the complete request body
    (``createBody``: env, ports, disks, mount path, registry credential,
    start command), which :class:`ReplacementPlaneClient` POSTs verbatim.
    Secrets appear only as server-side references (``build_payload``)."""
    return {
        "imageName": payload["imageName"],
        "gpuTypeId": GPU_TYPE_ID,
        "gpuCount": payload["gpuCount"],
        "cloudType": "SECURE",
        "dataCenterIds": list(payload["dataCenterIds"]),
        "createBody": json.loads(json.dumps(payload)),
    }


@dataclasses.dataclass
class FundedAdmission:
    """The durable operation store + budget a resident supervisor owns."""

    store: OperationStore
    ledger: BudgetLedger
    policy: OperationPolicy | None = None
    clock: Any = None
    sleep: Any = None
    on_wait: Any = None
    identity: dict[str, Any] | None = None


def replacement_config(source_volume_id: str) -> DeploymentConfig:
    """The committed training template, re-identified as the replacement:
    its own name + idempotency tag, the approved price as the ceiling, the
    one data center, and checkpoint staging bound to the SOURCE volume."""
    config = load_config_file(CONFIG_PATH)
    bindings = tuple(
        dataclasses.replace(b, resource_id=source_volume_id, data_center_id=DATA_CENTER)
        if b.is_network_volume
        else b
        for b in config.storage_bindings
    )
    return dataclasses.replace(
        config,
        name=REPLACEMENT_NAME,
        idempotency_key=REPLACEMENT_NAME + "-v1",
        cost_ceiling_usd_per_hour=float(MAX_GPU_PRICE),
        data_center_ids=(DATA_CENTER,),
        storage_bindings=bindings,
    )


def verify_image_with_github_token(expected_image: str, token: str) -> None:
    import requests

    repository, digest = expected_image.removeprefix("ghcr.io/").split("@", 1)
    basic = base64.b64encode(("x:" + token).encode()).decode()
    grant = requests.get(
        "https://ghcr.io/token",
        params={"scope": f"repository:{repository}:pull", "service": "ghcr.io"},
        headers={"Authorization": "Basic " + basic},
        timeout=(15, 30),
    )
    if grant.status_code != 200:
        raise ReplacementRefused("image-pull-credential-denied")
    manifest = requests.head(
        f"https://ghcr.io/v2/{repository}/manifests/{digest}",
        headers={
            "Authorization": "Bearer " + str(grant.json().get("token", "")),
            "Accept": ", ".join(
                (
                    "application/vnd.oci.image.index.v1+json",
                    "application/vnd.oci.image.manifest.v1+json",
                    "application/vnd.docker.distribution.manifest.v2+json",
                    "application/vnd.docker.distribution.manifest.list.v2+json",
                )
            ),
        },
        timeout=(15, 30),
    )
    validate_image_manifest(
        manifest.status_code, manifest.headers.get("Docker-Content-Digest"), expected_image
    )


def write_record(directory: Path, name: str, payload: dict[str, Any]) -> Path:
    if directory.resolve().is_relative_to(REPO_ROOT.resolve()):
        raise ReplacementRefused("records-must-live-outside-repository")
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    record = sign_if_possible(
        {"kind": "runpod-training-replacement/1", "at": _now(), **payload},
        "infra.runpod.training-replacement",
    )
    target = directory / name
    with target.open("x", encoding="utf-8") as handle:
        json.dump(record, handle, indent=2, sort_keys=True)
        handle.write("\n")
    os.chmod(target, 0o600)
    return target


def watchdog(
    plane: Any,
    pod_id: str,
    max_hours: float,
    poll_s: float = 300.0,
    clock: Any = time.monotonic,
    sleep: Any = time.sleep,
) -> str:
    """Stop the replacement at the wall-clock limit or on price drift. Blocks."""
    deadline = clock() + max_hours * 3600
    while True:
        pod = plane.pod(pod_id)
        if pod.get("desiredStatus") != "RUNNING":
            return "already-stopped"
        try:
            checked_price(pod.get("costPerHr"))
        except ReplacementRefused:
            plane.stop(pod_id)
            return "stopped-on-price-drift"
        if clock() >= deadline:
            plane.stop(pod_id)
            return "stopped-at-time-limit"
        sleep(min(poll_s, max(1.0, deadline - clock())))


def _stopped_outcome(op: dict[str, Any]) -> str:
    """``created-then-stopped`` only once the stop is VERIFIED (and the
    budget settled); otherwise the stop is still owed — say so."""
    return "created-then-stopped" if op.get("state") == "settled" else "created-stop-unverified"


def run(
    plane: Any,
    original_pod_id: str,
    source_volume_id: str,
    records_dir: Path,
    *,
    execute: bool,
    watchdog_hours: float,
    verify_image: Any,
    funded: FundedAdmission | None = None,
) -> tuple[int, dict[str, Any]]:
    spec = rendered_spec()
    validate_source(plane.pods(), plane.volumes(), original_pod_id, source_volume_id)
    verify_image(spec["imageName"])
    registry_auth_id = plane.registry_auth_id()
    price = validate_quote(plane.quote())
    payload = build_payload(spec, source_volume_id, registry_auth_id)
    result: dict[str, Any] = {
        "outcome": "dry_run",
        "quotedPricePerHour": str(price),
        "dataCenter": DATA_CENTER,
        "image": spec["imageName"],
        "sourceVolumeGb": VOLUME_GB,
    }
    if not execute:
        return 0, result
    if funded is None:
        raise ReplacementRefused(
            "funded-operation-required: --execute needs --state-dir and --budget-ledger owned by "
            "a resident supervisor (deploy.py supervisor run); nothing was created"
        )
    config = replacement_config(source_volume_id)
    intent_spec = replacement_intent_spec(payload)
    client = ReplacementPlaneClient(plane, payload)
    executor = FundedCreateExecutor(
        funded.store,
        client,
        funded.ledger,
        lane="real",
        policy=funded.policy,
        clock=funded.clock,
        sleep=funded.sleep,
        on_wait=funded.on_wait,
        identity=funded.identity,
    )
    outcome = executor.run(config, intent_spec)
    op = outcome.operation or {}
    first = client.observed[0] if client.observed else {}
    drift = validate_created(first, spec, source_volume_id) if first else []
    if outcome.outcome == "ok":
        op_id = str(op.get("operationId"))
        pod_id = str(outcome.pod_id or "")
        observed = plane.pod(pod_id)
        drift = validate_created(observed, spec, source_volume_id)
        if drift:
            # the replacement-specific checks (mount path, SXM GPU) found drift
            # the generic observation did not: stop it under the SAME budget
            controller = OperationController(
                funded.store, client, funded.ledger, policy=funded.policy, clock=funded.clock
            )
            controller.request_shutdown(op_id, "replacement-drift")
            step = controller.shutdown_step(op_id, delete=False)
            if step.state == "stopped-verified":
                controller.settle(op_id)
            op = funded.store.read(op_id) or op
        result = {
            "outcome": _stopped_outcome(op) if drift else "created",
            "drift": drift,
            "pod": pod_summary(observed),
            "quotedPricePerHour": str(price),
            "operation": summarize(op),
        }
    else:
        issues = list(outcome.issues)
        result = {
            "outcome": _stopped_outcome(op)
            if op.get("shutdown")
            else f"funded-create-{outcome.outcome}",
            "drift": sorted({*drift, *issues}),
            "detail": outcome.detail[:400],
            "quotedPricePerHour": str(price),
            "operation": summarize(op),
        }
    write_record(records_dir, f"replacement-{_now().replace(':', '')}.json", result)
    if result["outcome"] != "created":
        return (2 if outcome.outcome == "blocked_real_env" else 1), result
    if watchdog_hours > 0:
        # an EXTRA in-process stop at a wall-clock limit; the resident
        # supervisor owns the durable deadline and spend regardless
        result["watchdog"] = watchdog(plane, str(outcome.pod_id), watchdog_hours)
        write_record(records_dir, f"watchdog-{_now().replace(':', '')}.json", result)
    return 0, result


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--original-pod-id", required=True)
    parser.add_argument("--source-volume-id", required=True)
    parser.add_argument("--records-dir", type=Path, required=True)
    parser.add_argument("--execute", action="store_true", help="create; default is a dry run")
    parser.add_argument(
        "--watchdog-hours", type=float, default=0.0, help="after create, stop at this limit"
    )
    parser.add_argument(
        "--state-dir",
        type=Path,
        help="--execute: the durable operation store a resident supervisor owns (P09)",
    )
    parser.add_argument("--budget-ledger", type=Path, help="--execute: the durable budget ledger")
    parser.add_argument("--aggregate-cap-usd", type=float)
    args = parser.parse_args(argv)
    try:
        if os.environ.get("RUNPOD_POD_ID"):
            raise ReplacementRefused("operator-only-command")
        api_key = os.environ.get("AIVO_RUNPOD_API_KEY", "").strip()
        github_token = os.environ.get("AIVO_REGISTRY_TOKEN", "").strip()
        if not api_key or not github_token:
            print(json.dumps({"outcome": "blocked_real_env", "reason": "missing-credentials"}))
            return 2
        funded = None
        if args.execute:
            if not args.state_dir or not args.budget_ledger:
                raise ReplacementRefused(
                    "funded-operation-required: --execute needs --state-dir and --budget-ledger "
                    "owned by a resident supervisor (deploy.py supervisor run)"
                )
            for path in (args.state_dir, args.budget_ledger):
                if path.resolve().is_relative_to(REPO_ROOT.resolve()):
                    raise ReplacementRefused("state-must-live-outside-repository")
            funded = FundedAdmission(
                OperationStore(args.state_dir),
                BudgetLedger(args.budget_ledger, args.aggregate_cap_usd),
                policy=OperationPolicy.from_contract(),
            )
        code, result = run(
            ControlPlane(api_key),
            args.original_pod_id,
            args.source_volume_id,
            args.records_dir,
            execute=args.execute,
            watchdog_hours=args.watchdog_hours,
            verify_image=lambda image: verify_image_with_github_token(image, github_token),
            funded=funded,
        )
        print(json.dumps(result, indent=2, sort_keys=True))
        return code
    except ReplacementRefused as exc:
        print(json.dumps({"outcome": "refused", "reason": str(exc)}))
        return 1
    except Exception as exc:  # provider bodies may carry ids/addresses: name only
        print(json.dumps({"outcome": "failed", "reason": type(exc).__name__}))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
