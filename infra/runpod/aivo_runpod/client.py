"""RunPod provider boundary (Prompt 03 WS1; redefined by C03/C04).

One :class:`RunPodClient` protocol, three implementations:

  * ``aivo_runpod.restv2.RunPodRestV2Client`` (C01) — the ONLY real
    transport: REST v2, normalized records, bounded retries;
  * :class:`FakeRunPodClient` — an in-memory control plane that is
    faithful about everything the lifecycle, drain, budget and watchdog
    paths depend on: the transport's list-before-POST lookup by key (the
    provider itself never deduplicates a create), explicit
    ``stop``/``start``/``delete`` transitions (never an arbitrary
    ``update``), unknown-id refusals, network-volume records, GPU price
    quotes, lost / 503-after-acceptance create responses with delayed
    list visibility, and per-operation provider failures;
  * :class:`RunPodSdkClient` — the RETIRED legacy SDK/v1 lane. The class
    name stays importable for callers; every mutation raises
    :class:`RunPodUnavailable` naming the replacement. Trivial reads
    (``get_pod`` / ``list_pods``) remain for the on-Pod control-plane
    cross-check.

Provider semantics made explicit (the pack's C04 finding: ``drain`` was
translated to ``resume``): there is NO ``update_pod``. A Pod is stopped,
started (an explicit operator resume — the drain state machine never
calls it) or deleted, by id, never by name.

Every normalized Pod record carries :data:`POD_RECORD_KEYS`; a field the
provider omitted is ``None`` — the reconciler treats a missing critical
field as ``unknown``, never as "in sync". The provider's ``createdAt`` /
``startedAt`` (and ``uptimeSeconds`` when a source reports it) are KEPT
(P09): the out-of-workload supervisor and watchdog anchor runtime and spend
on the provider's clock, so a lost local state file or a recreated lease can
never reset a Pod's maximum runtime or accumulated spend.

Create outcomes are typed (P09): :class:`RunPodNotSent` (provably never
sent — nothing can have been applied), :class:`RunPodCreateAmbiguous` (the
provider answered a create with a status that does not prove
non-application: 408/429/5xx or an unreadable body — potentially applied),
:class:`RunPodResponseLost` (no response read) and
:class:`RunPodProviderError` (a definitive refusal). Only the first proves
nothing exists; every other outcome is reconciled before anything else.

Credential discipline: the API key is read from the environment at CALL
time only (``AIVO_RUNPOD_API_KEY``); it is never stored on an instance,
never logged, never included in a receipt. Every returned record is
scrubbed of key-shaped material before it leaves this module.
"""

from __future__ import annotations

import os
import re
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Any, Protocol

RUNPOD_API_KEY_ENV = "AIVO_RUNPOD_API_KEY"

#: Observed Pod statuses (provider vocabulary). ``DRAINING`` is NOT a
#: provider state: draining is an application state machine
#: (:mod:`aivo_runpod.drain`) that ends in ``EXITED`` / ``TERMINATED``.
POD_STATES: tuple[str, ...] = (
    "PENDING",
    "RUNNING",
    "EXITED",
    "TERMINATED",
    "FAILED",
)

#: The only desired statuses a Pod can be asked for.
DESIRED_STATUSES: tuple[str, ...] = ("RUNNING", "EXITED", "TERMINATED")

CLOUD_TYPES: tuple[str, ...] = ("SECURE", "COMMUNITY")

#: Keys of every normalized Pod record (``None`` when the provider omitted one).
POD_RECORD_KEYS: tuple[str, ...] = (
    "id",
    "name",
    "desiredStatus",
    "status",
    "imageName",
    "gpuTypeId",
    "gpuCount",
    "cloudType",
    "dataCenterId",
    "networkVolumeId",
    "volumeInGb",
    "volumeMountPath",
    "containerDiskInGb",
    "costPerHr",
    "ports",
    "env",
    "idempotencyKey",
    "observedAt",
    # P09: provider timestamps the supervisor/watchdog anchor runtime and
    # spend on (a restarted controller must never restart the clock)
    "createdAt",
    "startedAt",
    "uptimeSeconds",
)

#: Keys of a normalized network-volume record.
VOLUME_RECORD_KEYS: tuple[str, ...] = ("id", "name", "sizeGb", "dataCenterId", "observedAt")

#: Credential-shaped material that must never appear in a returned record.
_CREDENTIAL_RE = re.compile(
    r"rpa_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|(?i:bearer\s+[A-Za-z0-9._\-]{8,})"
)

_RETIRED = "legacy SDK lane retired; use aivo_runpod.restv2.RunPodRestV2Client"


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


class RunPodUnavailable(RuntimeError):
    """The real control plane cannot be reached / is not configured.

    Always surfaced as BLOCKED_REAL_ENV by the lifecycle layer — never as
    a success and never as an invented deployment.
    """


class RunPodProviderError(RunPodUnavailable):
    """The provider answered with an error (4xx/5xx) — status, code and
    request id are kept for the receipt; the body is never echoed."""

    def __init__(
        self,
        message: str,
        status: int | None = None,
        code: str | None = None,
        request_id: str | None = None,
    ) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
        self.request_id = request_id

    def to_dict(self) -> dict[str, Any]:
        return {
            "status": self.status,
            "code": self.code,
            "message": scrub(self.message),
            "requestId": self.request_id,
        }


class RunPodResponseLost(RunPodUnavailable):
    """A POST whose response never arrived. The provider MAY have acted:
    the caller must reconcile (list by idempotency key) before any retry —
    a blind retry can create a second paid Pod."""


class RunPodCreateAmbiguous(RunPodResponseLost):
    """The provider ANSWERED a create, but with a status that does not prove
    the create was not applied (408, 429, 5xx, a 2xx without a readable Pod
    record). A gateway 503 can follow an accepted create, so this is a
    potentially-applied outcome exactly like a lost response: never retried
    by the transport, always reconciled by the intent's name + tag first."""

    def __init__(
        self,
        message: str,
        status: int | None = None,
        code: str | None = None,
        request_id: str | None = None,
    ) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.request_id = request_id


class RunPodNotSent(RunPodUnavailable):
    """The request provably never left this process: no API key was
    configured, or the connection was refused / the name did not resolve
    before a single byte was sent. Nothing can have been applied."""


def scrub(record: Any) -> Any:
    """Remove credential-shaped strings from anything we return/persist."""
    if isinstance(record, str):
        return _CREDENTIAL_RE.sub("«redacted»", record)
    if isinstance(record, dict):
        return {k: scrub(v) for k, v in record.items()}
    if isinstance(record, list):
        return [scrub(v) for v in record]
    return record


def normalize_pod_record(raw: dict[str, Any] | None) -> dict[str, Any] | None:
    """Project any provider-shaped record onto :data:`POD_RECORD_KEYS`.

    Unknown keys are dropped, absent keys become ``None``; ``lastStatus``
    is accepted as ``status``. Pure — used by the fake, the REST v2
    transport and tests alike so every consumer sees one shape."""
    if raw is None:
        return None
    out: dict[str, Any] = dict.fromkeys(POD_RECORD_KEYS)
    for key in POD_RECORD_KEYS:
        if raw.get(key) is not None:
            out[key] = raw[key]
    if out["status"] is None and raw.get("lastStatus") is not None:
        out["status"] = raw["lastStatus"]
    if out["idempotencyKey"] is None and isinstance(raw.get("env"), dict):
        out["idempotencyKey"] = raw["env"].get("AIVO_IDEMPOTENCY_KEY")
    if out["observedAt"] is None:
        out["observedAt"] = _now()
    return scrub(out)


class RunPodClient(Protocol):
    """The full provider surface the lifecycle, drain, budget and watchdog
    modules may use. No ``update_pod``: mutations are explicit actions."""

    def create_pod(self, spec: dict[str, Any], idempotency_key: str) -> dict[str, Any]: ...

    def get_pod(self, pod_id: str) -> dict[str, Any] | None: ...

    def list_pods(self, name_prefix: str = "") -> list[dict[str, Any]]: ...

    def stop_pod(self, pod_id: str) -> dict[str, Any]: ...

    def start_pod(self, pod_id: str) -> dict[str, Any]: ...  # explicit resume; never from drain

    def delete_pod(self, pod_id: str) -> dict[str, Any]: ...

    def get_network_volume(self, volume_id: str) -> dict[str, Any] | None: ...

    def list_network_volumes(self) -> list[dict[str, Any]]: ...

    def gpu_availability(
        self, gpu_type_id: str, data_center_id: str, cloud_type: str = "SECURE"
    ) -> dict[str, Any]: ...

    def get_registry_auth(self, auth_id: str) -> dict[str, Any] | None: ...


@dataclass
class FakeRunPodClient:
    """In-memory RunPod control plane for tests and dry runs.

    Faithful about: the transport's list-before-POST lookup by key (a
    VISIBLE live Pod carrying the key is returned; a Pod still invisible to
    ``list_pods`` is NOT — the provider itself never deduplicates creates);
    explicit RUNNING→EXITED (stop),
    EXITED→RUNNING (start), any→TERMINATED (delete) transitions; refusal
    of ``stop``/``start``/``delete`` on an unknown id; network-volume
    records (``volumes``); GPU quotes (``prices``, keyed by
    ``(gpuTypeId, dataCenterId)``); a lost POST response
    (``lose_next_create_response`` records the Pod, then raises
    :class:`RunPodResponseLost`); per-operation provider failures
    (``fail_next[op] = n`` raises :class:`RunPodProviderError` for the
    next ``n`` calls); and a ``calls`` log so a test can assert that
    ``start_pod`` was never invoked.

    P09 seams: ``create_script`` (one entry consumed per ``create_pod``:
    ``ok`` · ``accept-then-503`` · ``reject-503`` · ``accept-then-lost`` ·
    ``reject-lost`` · ``refuse-400`` · ``not-sent``), ``visibility_delay_reads``
    (an accepted-but-unanswered Pod stays out of that many ``list_pods``
    calls), ``post_create_overrides`` (what the created record REPORTS — a
    ``None`` is an omitted field, e.g. no price or no volume) and ``clock``
    (the provider's ``createdAt`` / ``startedAt``).
    """

    pods: dict[str, dict[str, Any]] = field(default_factory=dict)
    volumes: dict[str, dict[str, Any]] = field(default_factory=dict)
    prices: dict[tuple[str, str], float] = field(default_factory=dict)
    registry_auths: dict[str, dict[str, Any]] = field(default_factory=dict)
    unavailable: set[tuple[str, str]] = field(default_factory=set)
    #: Overrides the ``observedAt`` of every quote (stale-quote tests).
    quote_observed_at: str | None = None
    #: What the provider REPORTS as costPerHr after create (post-create tests).
    post_create_cost_per_hr: float | None = None
    fail_next_create: bool = False
    lose_next_create_response: bool = False
    fail_next: dict[str, int] = field(default_factory=dict)
    calls: list[tuple[str, str]] = field(default_factory=list)
    #: P09: scripted create outcomes, consumed one per ``create_pod`` call.
    create_script: list[str] = field(default_factory=list)
    #: P09: list calls an accepted-but-unanswered Pod stays invisible for.
    visibility_delay_reads: int = 0
    #: P09: seconds (on ``clock``) an accepted-but-unanswered Pod stays unlisted.
    visibility_delay_seconds: float = 0.0
    #: P09: fields the created record reports (``None`` = the provider omits it).
    post_create_overrides: dict[str, Any] = field(default_factory=dict)
    #: P09: the provider clock for ``createdAt`` / ``startedAt``.
    clock: Any = None
    _hidden: dict[str, int] = field(default_factory=dict)
    _hidden_until: dict[str, datetime] = field(default_factory=dict)
    _by_key: dict[str, str] = field(default_factory=dict)
    _counter: int = 0

    # ── helpers ──────────────────────────────────────────────────────

    def _maybe_fail(self, operation: str, pod_id: str) -> None:
        self.calls.append((operation, pod_id))
        remaining = self.fail_next.get(operation, 0)
        if remaining > 0:
            self.fail_next[operation] = remaining - 1
            raise RunPodProviderError(
                f"simulated provider failure: {operation}", status=503, code="ServiceUnavailable"
            )

    def _known(self, pod_id: str) -> dict[str, Any]:
        record = self.pods.get(pod_id)
        if record is None:
            raise RunPodProviderError(f"unknown pod: {pod_id}", status=404, code="NotFound")
        return record

    def _moment(self) -> datetime:
        return self.clock() if self.clock is not None else datetime.now(UTC)

    def _stamp(self) -> str:
        return self._moment().strftime("%Y-%m-%dT%H:%M:%SZ")

    def _invisible(self, pod_id: str, *, consume: bool) -> bool:
        until = self._hidden_until.get(pod_id)
        if until is not None and self._moment() < until:
            return True
        if self._hidden.get(pod_id, 0) > 0:
            if consume:
                self._hidden[pod_id] -= 1
            return True
        return False

    # ── pods ─────────────────────────────────────────────────────────

    def create_pod(self, spec: dict[str, Any], idempotency_key: str) -> dict[str, Any]:
        self.calls.append(("create_pod", idempotency_key))
        if self.fail_next_create:
            self.fail_next_create = False
            raise RunPodNotSent("simulated control-plane failure before the request was sent")
        behaviour = self.create_script.pop(0) if self.create_script else "ok"
        if behaviour == "not-sent":
            raise RunPodNotSent("simulated: connection refused before any byte was sent")
        # the transport's list-before-POST lookup: only a VISIBLE live Pod
        # carrying the key is found (the provider never deduplicates itself)
        for pod_id, existing in self.pods.items():
            if (
                existing.get("idempotencyKey") == idempotency_key
                and existing.get("desiredStatus") != "TERMINATED"
                and not self._invisible(pod_id, consume=False)
            ):
                return normalize_pod_record(existing) or {}
        if behaviour == "reject-503":
            raise RunPodCreateAmbiguous(
                "simulated 503 before acceptance", status=503, code="ServiceUnavailable"
            )
        if behaviour == "reject-lost":
            raise RunPodResponseLost("simulated lost create response (not applied)")
        if behaviour == "refuse-400":
            raise RunPodProviderError("simulated validation refusal", status=400, code="BadRequest")
        self._counter += 1
        pod_id = f"fake-pod-{self._counter:04d}"
        gpu = spec.get("gpuTypeId")
        dc = (spec.get("dataCenterIds") or [None])[0]
        cost = self.post_create_cost_per_hr
        if cost is None:
            cost = self.prices.get((str(gpu), str(dc)), spec.get("costCeilingUsdPerHour"))
        env = dict(spec.get("env") or {})
        env["AIVO_IDEMPOTENCY_KEY"] = idempotency_key
        record = normalize_pod_record(
            {
                "id": pod_id,
                "name": spec.get("name"),
                "desiredStatus": "RUNNING",
                "status": "PENDING",
                "imageName": spec.get("imageName"),
                "gpuTypeId": gpu,
                "gpuCount": spec.get("gpuCount"),
                "cloudType": spec.get("cloudType", "SECURE"),
                "dataCenterId": dc,
                "networkVolumeId": spec.get("networkVolumeId"),
                "volumeInGb": spec.get("volumeInGb"),
                "volumeMountPath": spec.get("volumeMountPath"),
                "containerDiskInGb": spec.get("containerDiskInGb", spec.get("containerDiskGb")),
                "costPerHr": cost,
                "ports": list(spec.get("ports") or []),
                "env": env,
                "idempotencyKey": idempotency_key,
                "createdAt": self._stamp(),
            }
        )
        assert record is not None
        for key, value in self.post_create_overrides.items():
            if key in record:
                record[key] = value  # an override to None is an OMITTED field
        self.pods[pod_id] = record
        self._by_key[idempotency_key] = pod_id
        if behaviour.startswith("accept-then-") and self.visibility_delay_reads > 0:
            self._hidden[pod_id] = self.visibility_delay_reads
        if behaviour.startswith("accept-then-") and self.visibility_delay_seconds > 0:
            self._hidden_until[pod_id] = self._moment() + timedelta(
                seconds=self.visibility_delay_seconds
            )
        if behaviour == "accept-then-503":
            raise RunPodCreateAmbiguous(
                "simulated 503 after the create was accepted", status=503, code="ServiceUnavailable"
            )
        if behaviour == "accept-then-lost" or self.lose_next_create_response:
            self.lose_next_create_response = False
            raise RunPodResponseLost("simulated lost create response")
        return dict(record)

    def get_pod(self, pod_id: str) -> dict[str, Any] | None:
        self._maybe_fail("get_pod", pod_id)
        record = self.pods.get(pod_id)
        return normalize_pod_record(record) if record else None

    def list_pods(self, name_prefix: str = "") -> list[dict[str, Any]]:
        self._maybe_fail("list_pods", name_prefix)
        visible: list[dict[str, Any]] = []
        for pod_id, record in self.pods.items():
            if self._invisible(pod_id, consume=True):
                continue  # delayed visibility: absent from THIS read
            if str(record.get("name") or "").startswith(name_prefix):
                visible.append(normalize_pod_record(record))  # type: ignore[arg-type]
        return visible

    def stop_pod(self, pod_id: str) -> dict[str, Any]:
        self._maybe_fail("stop_pod", pod_id)
        record = self._known(pod_id)
        if record["desiredStatus"] == "TERMINATED":
            raise RunPodProviderError("pod is terminated", status=400, code="PodTerminated")
        record["desiredStatus"] = "EXITED"
        record["status"] = "EXITED"
        record["observedAt"] = _now()
        return normalize_pod_record(record)  # type: ignore[return-value]

    def start_pod(self, pod_id: str) -> dict[str, Any]:
        self._maybe_fail("start_pod", pod_id)
        record = self._known(pod_id)
        if record["desiredStatus"] != "EXITED":
            raise RunPodProviderError("pod is not stopped", status=400, code="PodNotStopped")
        record["desiredStatus"] = "RUNNING"
        record["status"] = "RUNNING"
        record["observedAt"] = _now()
        return normalize_pod_record(record)  # type: ignore[return-value]

    def delete_pod(self, pod_id: str) -> dict[str, Any]:
        self._maybe_fail("delete_pod", pod_id)
        record = self._known(pod_id)
        record["desiredStatus"] = "TERMINATED"
        record["status"] = "TERMINATED"
        record["observedAt"] = _now()
        return normalize_pod_record(record)  # type: ignore[return-value]

    #: Kept for callers of the pre-C04 name; identical to :meth:`delete_pod`.
    def terminate_pod(self, pod_id: str) -> dict[str, Any]:
        return self.delete_pod(pod_id)

    # ── volumes / quotes / registry ──────────────────────────────────

    def get_network_volume(self, volume_id: str) -> dict[str, Any] | None:
        self._maybe_fail("get_network_volume", volume_id)
        record = self.volumes.get(volume_id)
        if record is None:
            return None
        out = {k: record.get(k) for k in VOLUME_RECORD_KEYS}
        out.update({k: v for k, v in record.items() if k not in VOLUME_RECORD_KEYS})
        out["id"] = record.get("id", volume_id)
        out["observedAt"] = record.get("observedAt") or _now()
        return scrub(out)

    def list_network_volumes(self) -> list[dict[str, Any]]:
        self._maybe_fail("list_network_volumes", "")
        return [self.get_network_volume(v) for v in self.volumes]  # type: ignore[misc]

    def gpu_availability(
        self, gpu_type_id: str, data_center_id: str, cloud_type: str = "SECURE"
    ) -> dict[str, Any]:
        self._maybe_fail("gpu_availability", f"{gpu_type_id}@{data_center_id}")
        key = (gpu_type_id, data_center_id)
        price = self.prices.get(key)
        available: bool | None
        if key in self.unavailable:
            available = False
        elif price is None:
            available = None
        else:
            available = True
        return {
            "available": available,
            "priceUsdPerHour": price,
            "observedAt": self.quote_observed_at or _now(),
            "source": f"fake:{cloud_type}",
        }

    def get_registry_auth(self, auth_id: str) -> dict[str, Any] | None:
        self._maybe_fail("get_registry_auth", auth_id)
        record = self.registry_auths.get(auth_id)
        return scrub(dict(record)) if record else None

    # Test seam: advance a Pod to RUNNING as the real plane eventually does.
    def mark_running(self, pod_id: str) -> None:
        self.pods[pod_id]["status"] = "RUNNING"
        if self.pods[pod_id].get("startedAt") is None:
            self.pods[pod_id]["startedAt"] = self._stamp()

    # Rehearsal seam (``deploy.py --fake``): the in-memory plane OWNS the
    # resources a config declares — every pinned network binding as a
    # volume of its capacity in its data center, and a quote AT the ceiling
    # for each data center — so the whole create path is exercised. The
    # quotes are labelled ``fake:`` in every receipt; never a real observation.
    def seed_rehearsal(self, config: Any) -> None:
        from aivo_runpod.config import GPU_PROFILES  # lazy: keeps this module leaf-like

        for binding in getattr(config, "storage_bindings", ()):
            if binding.is_network_volume and binding.pinned:
                self.volumes.setdefault(
                    binding.resource_id,
                    {
                        "id": binding.resource_id,
                        "name": f"rehearsal-{binding.purpose}",
                        "sizeGb": binding.capacity_gb,
                        "dataCenterId": binding.data_center_id,
                    },
                )
        gpu = str(GPU_PROFILES.get(config.gpu_profile, {}).get("runpodId", config.gpu_profile))
        for dc in config.data_center_ids:
            self.prices.setdefault((gpu, dc), float(config.cost_ceiling_usd_per_hour))


class RunPodSdkClient:
    """The RETIRED legacy SDK / REST v1 lane.

    Kept importable for callers; every MUTATION raises
    :class:`RunPodUnavailable` naming the replacement
    (``aivo_runpod.restv2.RunPodRestV2Client``). The two trivial reads the
    on-Pod control-plane cross-check uses (``get_pod`` with its
    governance-field supplement, ``list_pods``) remain; without a key or
    the SDK they raise :class:`RunPodUnavailable` (BLOCKED_REAL_ENV).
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

    # ── mutations: retired ───────────────────────────────────────────

    def create_pod(self, spec: dict[str, Any], idempotency_key: str) -> dict[str, Any]:
        raise RunPodUnavailable(_RETIRED)

    def stop_pod(self, pod_id: str) -> dict[str, Any]:
        raise RunPodUnavailable(_RETIRED)

    def start_pod(self, pod_id: str) -> dict[str, Any]:
        raise RunPodUnavailable(_RETIRED)

    def delete_pod(self, pod_id: str) -> dict[str, Any]:
        raise RunPodUnavailable(_RETIRED)

    def terminate_pod(self, pod_id: str) -> dict[str, Any]:
        raise RunPodUnavailable(_RETIRED)

    def get_network_volume(self, volume_id: str) -> dict[str, Any] | None:
        raise RunPodUnavailable(_RETIRED)

    def list_network_volumes(self) -> list[dict[str, Any]]:
        raise RunPodUnavailable(_RETIRED)

    def gpu_availability(
        self, gpu_type_id: str, data_center_id: str, cloud_type: str = "SECURE"
    ) -> dict[str, Any]:
        raise RunPodUnavailable(_RETIRED)

    def get_registry_auth(self, auth_id: str) -> dict[str, Any] | None:
        raise RunPodUnavailable(_RETIRED)

    # ── trivial reads (on-Pod control-plane cross-check) ─────────────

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
