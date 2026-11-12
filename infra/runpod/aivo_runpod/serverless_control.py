"""Shutdown-only supervision of an explicitly enrolled Serverless campaign.

Never creates endpoints, raises worker limits, invokes models, or deletes data.
Accounting is conservative, not a provider-guaranteed cap or final invoice.
"""

from __future__ import annotations

import contextlib
import fcntl
import hashlib
import json
import math
import os
import re
import time
from collections.abc import Callable, Iterator
from datetime import UTC, datetime
from http.client import HTTPException
from pathlib import Path
from typing import Any, Protocol
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

from aivo_runpod.budget import BudgetLedger, Reservation, durable_write_json

KIND = "aivo.serverless-control-plan/1"
STATE_KIND = "aivo.serverless-control-state/1"
POLL_SECONDS = 10
STALE_SECONDS = 60
# RunPod REST allows 450 requests/hour and 5400/day per account key, shared by
# every tool using that key. A 10s loop issuing ~5 REST calls exhausted it and
# turned every later readback into a 429, so verification could never complete.
ACTIVE_POLL_SECONDS = 30
SETTLED_POLL_SECONDS = 45  # must stay below STALE_SECONDS (heartbeat-gap check)
BILLING_REFRESH_SECONDS = 300
TEMPLATE_REFRESH_SECONDS = 600
API_BASE = "https://rest.runpod.io/v1"
GRAPHQL_URL = "https://api.runpod.io/graphql"
HEALTH_BASE = "https://api.runpod.ai/v2"
# Serverless /health worker states that hold (and bill) a GPU; "throttled" waits for one.
BILLED_WORKER_STATES = ("idle", "initializing", "running", "unhealthy")
MAX_BYTES = 4 * 1024 * 1024
MODELS = {"aivo-tutor", "aivo-reasoner"}
GPU_TYPES = {"NVIDIA A100 80GB PCIe", "NVIDIA A100-SXM4-80GB"}


class ControlRefused(ValueError):
    pass


class ProviderUnavailable(RuntimeError):
    pass


def number(value: Any, label: str, *, minimum: float = 0) -> float:
    if type(value) not in (int, float):
        raise ControlRefused(f"invalid-number:{label}")
    try:
        result = float(value)
    except OverflowError as exc:
        raise ControlRefused(f"invalid-number:{label}") from exc
    if not math.isfinite(result) or result < minimum:
        raise ControlRefused(f"invalid-number:{label}")
    return result


def timestamp(value: Any) -> float:
    if not isinstance(value, str):
        raise ControlRefused("invalid-timestamp")
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            raise ValueError("timezone-required")
        return parsed.timestamp()
    except ValueError as exc:
        raise ControlRefused("invalid-timestamp") from exc


def utc(value: float) -> str:
    return datetime.fromtimestamp(value, UTC).isoformat()


def digest(plan: dict[str, Any]) -> str:
    return hashlib.sha256(
        json.dumps(plan, sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()


def validate_plan(plan: dict[str, Any]) -> None:
    if not isinstance(plan, dict) or set(plan) != {
        "kind",
        "campaignId",
        "budgetUsd",
        "maxRunSeconds",
        "shutdownGraceSeconds",
        "incrementalStorageReserveUsd",
        "endpoints",
    }:
        raise ControlRefused("plan-fields")
    if plan.get("kind") != KIND:
        raise ControlRefused("plan-kind")
    if not isinstance(plan["campaignId"], str) or not re.fullmatch(
        r"[a-z0-9-]{1,64}", plan["campaignId"]
    ):
        raise ControlRefused("campaign-id")
    cap = number(plan.get("budgetUsd"), "budgetUsd", minimum=0.01)
    duration = number(plan.get("maxRunSeconds"), "maxRunSeconds", minimum=600)
    grace = number(plan.get("shutdownGraceSeconds"), "shutdownGraceSeconds", minimum=300)
    if cap > 100 or duration > 14400 or grace >= duration:
        raise ControlRefused("outside-approved-100usd-four-hour-envelope")
    number(plan.get("incrementalStorageReserveUsd"), "incrementalStorageReserveUsd")
    endpoints = plan.get("endpoints")
    if not isinstance(endpoints, list) or not 1 <= len(endpoints) <= 2:
        raise ControlRefused("one-or-two-endpoints-required")
    ids, models = set(), set()
    rate = 0.0
    for endpoint in endpoints:
        if not isinstance(endpoint, dict) or set(endpoint) != {
            "modelId",
            "endpointId",
            "templateId",
            "volumeId",
            "gpuTypeId",
            "dataCenterId",
            "image",
            "priceObservedAt",
            "rateCeilingUsdPerHour",
        }:
            raise ControlRefused("invalid-endpoint")
        for field in (
            "modelId",
            "endpointId",
            "templateId",
            "volumeId",
            "gpuTypeId",
            "dataCenterId",
            "image",
        ):
            if not isinstance(endpoint[field], str):
                raise ControlRefused(f"invalid-endpoint-field:{field}")
        for field in ("endpointId", "templateId", "volumeId"):
            if not re.fullmatch(r"[a-zA-Z0-9-]{1,64}", endpoint[field]):
                raise ControlRefused(f"invalid-endpoint-field:{field}")
        model = endpoint.get("modelId")
        if model not in MODELS or model in models or endpoint["endpointId"] in ids:
            raise ControlRefused("duplicate-or-unsupported-model-endpoint")
        ids.add(endpoint["endpointId"])
        models.add(model)
        if endpoint.get("gpuTypeId") not in GPU_TYPES or endpoint.get("dataCenterId") != "US-KS-2":
            raise ControlRefused("unapproved-gpu-or-data-center")
        if not re.fullmatch(
            r"ghcr\.io/artpromedia/aivo-ali-inference@sha256:[0-9a-f]{64}",
            str(endpoint.get("image", "")),
        ):
            raise ControlRefused("immutable-inference-image-required")
        timestamp(endpoint.get("priceObservedAt"))
        rate += number(endpoint.get("rateCeilingUsdPerHour"), "rateCeilingUsdPerHour", minimum=0.01)
    if rate * duration / 3600 + plan["incrementalStorageReserveUsd"] > cap:
        raise ControlRefused("worst-case-reservation-exceeds-budget")


class Provider(Protocol):
    def endpoint(self, endpoint_id: str) -> dict[str, Any]: ...
    def disable(self, endpoint_id: str) -> None: ...
    def billed(self, endpoint_id: str, start: float, end: float) -> float: ...


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class ServerlessClient:
    """Fixed-origin, bounded reads plus the ONE shutdown-only PATCH."""

    def __init__(self, clock: Callable[[], float] = time.monotonic) -> None:
        self.clock = clock
        self._template_images: dict[str, tuple[float, Any]] = {}
        # A network volume cannot move between data centers.
        self._volume_data_centers: dict[str, Any] = {}

    def _request(
        self, method: str, path: str, body: bytes | None = None, base: str = API_BASE
    ) -> Any:
        key = os.environ.get("AIVO_RUNPOD_API_KEY", "")
        if not key or any(c.isspace() for c in key):
            raise ProviderUnavailable("provider-key-missing-or-invalid")
        if base not in (API_BASE, GRAPHQL_URL, HEALTH_BASE):
            raise ControlRefused("provider-origin-not-pinned")
        request = Request(  # noqa: S310 - fixed HTTPS origins; redirects refused
            base + path,
            data=body,
            headers={
                "Authorization": f"Bearer {key}",
                "Accept": "application/json",
                "Content-Type": "application/json",
                "User-Agent": "aivo-runpod-serverless-control/1",
            },
            method=method,
        )
        try:
            with build_opener(_NoRedirect()).open(request, timeout=5) as response:
                if response.status != 200:
                    raise ProviderUnavailable(f"provider-http:{response.status}")
                content = response.read(MAX_BYTES + 1)
            if len(content) > MAX_BYTES:
                raise ProviderUnavailable("provider-response-too-large")
            return json.loads(content)
        except HTTPError as exc:
            status = exc.code
            exc.close()
            raise ProviderUnavailable(f"provider-http:{status}") from None
        except (URLError, OSError, ValueError, HTTPException) as exc:
            raise ProviderUnavailable(f"provider-read:{type(exc).__name__}") from None

    @staticmethod
    def _id(value: str) -> str:
        if not re.fullmatch(r"[a-zA-Z0-9-]{1,64}", value):
            raise ControlRefused("invalid-endpoint-id")
        return value

    def endpoint(self, endpoint_id: str) -> dict[str, Any]:
        value = self._request(
            "GET", f"/endpoints/{self._id(endpoint_id)}?includeWorkers=true&includeTemplate=true"
        )
        if not isinstance(value, dict) or value.get("id") != endpoint_id:
            raise ProviderUnavailable("provider-endpoint-identity")
        # The v1 endpoint read omits the template image, the data-center pin and
        # an empty worker list; fill each from its authoritative read so the
        # unchanged observation_issues still compares every field.
        template = value.get("template")
        template_id = value.get("templateId")
        if (
            isinstance(template, dict)
            and "imageName" not in template
            and isinstance(template_id, str)
        ):
            cached = self._template_images.get(template_id)
            if cached is None or self.clock() - cached[0] >= TEMPLATE_REFRESH_SECONDS:
                read = self._request("GET", f"/templates/{self._id(template_id)}")
                if isinstance(read, dict) and read.get("id") == template_id:
                    cached = (self.clock(), read.get("imageName"))
                    self._template_images[template_id] = cached
                else:
                    cached = None
            if cached is not None:
                value["template"] = {**template, "imageName": cached[1]}
        volumes = value.get("networkVolumeIds")
        if volumes is None:
            volumes = [value.get("networkVolumeId")]
        # A network-volume endpoint can only place workers in the volume's data center.
        if (
            value.get("dataCenterIds") is None
            and isinstance(volumes, list)
            and len(volumes) == 1
            and isinstance(volumes[0], str)
        ):
            if volumes[0] not in self._volume_data_centers:
                read = self._request("GET", f"/networkvolumes/{self._id(volumes[0])}")
                if isinstance(read, dict) and read.get("id") == volumes[0]:
                    self._volume_data_centers[volumes[0]] = read.get("dataCenterId")
            if volumes[0] in self._volume_data_centers:
                value["dataCenterIds"] = [self._volume_data_centers[volumes[0]]]
        if value.get("workers") is None:
            value["workers"] = self._workers(endpoint_id)
        return value

    def _workers(self, endpoint_id: str) -> list[dict[str, Any]]:
        query = b'{"query":"query{ myself { endpoints { id pods { id costPerHr } } } }"}'
        read = self._request("POST", "", query, base=GRAPHQL_URL)
        try:
            endpoints = read["data"]["myself"]["endpoints"]
            (match,) = [e for e in endpoints if isinstance(e, dict) and e.get("id") == endpoint_id]
            pods = match["pods"]
        except (KeyError, TypeError, ValueError):
            raise ProviderUnavailable("provider-workers-shape") from None
        if not isinstance(pods, list) or not all(isinstance(p, dict) for p in pods):
            raise ProviderUnavailable("provider-workers-shape")
        workers = [{"id": p.get("id"), "costPerHr": p.get("costPerHr")} for p in pods]
        health = self._request("GET", f"/{self._id(endpoint_id)}/health", base=HEALTH_BASE)
        counts = health.get("workers") if isinstance(health, dict) else None
        if not isinstance(counts, dict):
            raise ProviderUnavailable("provider-health-shape")
        billed = 0
        for state in BILLED_WORKER_STATES:
            count = counts.get(state, 0)
            if type(count) is not int or count < 0:
                raise ProviderUnavailable("provider-health-shape")
            billed += count
        # Workers the health view counts but the pod list misses are unpriced,
        # which the controller treats as a shutdown trigger.
        workers.extend({"id": "unobserved"} for _ in range(billed - len(workers)))
        return workers

    def disable(self, endpoint_id: str) -> None:
        self._request(
            "PATCH",
            f"/endpoints/{self._id(endpoint_id)}",
            b'{"workersMin":0,"workersMax":0}',
        )

    def billed(self, endpoint_id: str, start: float, end: float) -> float:
        query = urlencode(
            {
                "endpointId": self._id(endpoint_id),
                "startTime": utc(start),
                "endTime": utc(end),
                "bucketSize": "hour",
                "grouping": "endpointId",
            }
        )
        records = self._request("GET", f"/billing/endpoints?{query}")
        if not isinstance(records, list):
            raise ProviderUnavailable("provider-billing-shape")
        total = 0.0
        for record in records:
            if not isinstance(record, dict) or record.get("endpointId") != endpoint_id:
                raise ProviderUnavailable("provider-billing-identity")
            total += number(record.get("amount"), "provider-billing-amount")
        return total


def poll_seconds(report: dict[str, Any]) -> int:
    """Resident loop interval that keeps REST reads inside the provider quota."""
    if report.get("status") in {"SUPERVISING", "SHUTDOWN_PENDING"}:
        return ACTIVE_POLL_SECONDS
    return SETTLED_POLL_SECONDS


def observation_issues(expected: dict[str, Any], actual: dict[str, Any]) -> list[str]:
    issues = []
    for field, value in {
        "id": expected["endpointId"],
        "templateId": expected["templateId"],
        "gpuCount": 1,
        "gpuTypeIds": [expected["gpuTypeId"]],
        "dataCenterIds": [expected["dataCenterId"]],
    }.items():
        if actual.get(field) != value or (
            field == "gpuCount" and type(actual.get(field)) is not int
        ):
            issues.append(f"endpoint-mismatch:{field}")
    volumes = actual.get("networkVolumeIds")
    if volumes is None:
        volumes = [actual.get("networkVolumeId")]
    if volumes != [expected["volumeId"]]:
        issues.append("endpoint-mismatch:volume")
    template = actual.get("template")
    if not isinstance(template, dict) or template.get("imageName") != expected["image"]:
        issues.append("endpoint-mismatch:image")
    if (
        type(actual.get("workersMin")) is not int
        or actual["workersMin"] != 0
        or type(actual.get("workersMax")) is not int
        or actual["workersMax"] not in (0, 1)
    ):
        issues.append("endpoint-mismatch:worker-limits")
    if not isinstance(actual.get("workers"), list):
        issues.append("endpoint-workers-unobserved")
    elif len(actual["workers"]) > 1:
        issues.append("endpoint-worker-count-exceeded")
    return issues


class Controller:
    def __init__(
        self,
        plan: dict[str, Any],
        state_dir: Path,
        ledger: BudgetLedger,
        provider: Provider,
        clock: Callable[[], float] = time.time,
    ) -> None:
        validate_plan(plan)
        self.plan, self.directory, self.ledger, self.provider, self.clock = (
            plan,
            state_dir,
            ledger,
            provider,
            clock,
        )
        self.path = state_dir / "state.json"
        self.campaign = "serverless:" + plan["campaignId"]
        self.failed_closed = False
        # Endpoints whose latest readback, taken after an earlier tick already
        # sent shutdown, was a clean 0/0 with no workers; the PATCH is re-sent
        # once a readback stops confirming that.
        self.confirmed_zero: set[str] = set()
        self.billing: dict[str, tuple[float, float]] = {}

    @contextlib.contextmanager
    def lock(self) -> Iterator[None]:
        self.directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        with (self.directory / "controller.lock").open("a+") as handle:
            try:
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError as exc:
                raise ControlRefused("controller-already-owned") from exc
            try:
                yield
            finally:
                fcntl.flock(handle, fcntl.LOCK_UN)

    def prepare(self) -> dict[str, Any]:
        with self.lock():
            if self.path.exists():
                raise ControlRefused("campaign-already-prepared-never-reset")
            now = self.clock()
            for endpoint in self.plan["endpoints"]:
                age = now - timestamp(endpoint["priceObservedAt"])
                if not 0 <= age <= 300:
                    raise ControlRefused("price-observation-stale")
                actual = self.provider.endpoint(endpoint["endpointId"])
                if (
                    observation_issues(endpoint, actual)
                    or actual["workersMax"] != 0
                    or actual["workers"]
                ):
                    raise ControlRefused("prepare-requires-matching-paused-empty-endpoints")
                self.provider.billed(endpoint["endpointId"], now, now)
            if self.ledger.path.exists() and self.ledger.find_by_campaign(self.campaign):
                raise ControlRefused("campaign-reservation-exists-recover-with-run")
            state = {
                "kind": STATE_KIND,
                "planDigest": digest(self.plan),
                "startedAt": now,
                "deadlineAt": now + self.plan["maxRunSeconds"],
                "lastSeenAt": now,
                "shutdownRequested": False,
                "zeroSince": None,
                "stoppedVerified": False,
                "stoppedAt": None,
                "accruedUsd": self.plan["incrementalStorageReserveUsd"],
                "measuredUsd": 0.0,
                "rateUsdPerHour": sum(e["rateCeilingUsdPerHour"] for e in self.plan["endpoints"]),
                "issues": [],
            }
            reservation = self.ledger.reserve(
                self.campaign,
                self.plan["budgetUsd"],
                state["rateUsdPerHour"],
                self.plan["maxRunSeconds"] / 3600,
                self.plan["incrementalStorageReserveUsd"],
                requested_usd=self.plan["budgetUsd"],
                operation_id=self.campaign,
                deployment="serverless-synthetic-qualification",
                assumptions={"serverlessPlan": self.plan, "initialState": state},
            )
            state["reservationId"] = reservation.reservation_id
            durable_write_json(self.path, state)
            return {**self.report(state), "status": "PREPARED_NOT_SUPERVISED"}

    def _state(self) -> dict[str, Any]:
        state = json.loads(self.path.read_text())
        if (
            not isinstance(state, dict)
            or state.get("kind") != STATE_KIND
            or state.get("planDigest") != digest(self.plan)
        ):
            raise ControlRefused("state-plan-mismatch")
        for key in (
            "startedAt",
            "deadlineAt",
            "lastSeenAt",
            "accruedUsd",
            "measuredUsd",
            "rateUsdPerHour",
        ):
            number(state.get(key), key)
        for key in ("shutdownRequested", "stoppedVerified"):
            if type(state.get(key)) is not bool:
                raise ControlRefused("invalid-state-flag")
        for key in ("zeroSince", "stoppedAt"):
            if state.get(key) is not None:
                number(state[key], key)
        if not isinstance(state.get("issues"), list):
            raise ControlRefused("invalid-state-issues")
        if state["deadlineAt"] != state["startedAt"] + self.plan["maxRunSeconds"] or not isinstance(
            state.get("reservationId"), str
        ):
            raise ControlRefused("invalid-state-deadline-or-reservation")
        return state

    def _reservation(self, state: dict[str, Any]) -> Reservation:
        if not self.ledger.path.is_file():
            raise ControlRefused("budget-ledger-missing")
        reservation = self.ledger.get(state["reservationId"])
        if (
            reservation is None
            or reservation.closed
            or reservation.operation_id != self.campaign
            or digest(reservation.assumptions.get("serverlessPlan", {})) != digest(self.plan)
            or reservation.estimated_usd != self.plan["budgetUsd"]
            or reservation.assumptions.get("initialState", {}).get("startedAt")
            != state["startedAt"]
            or reservation.assumptions.get("initialState", {}).get("deadlineAt")
            != state["deadlineAt"]
        ):
            raise ControlRefused("budget-reservation-mismatch")
        return reservation

    def _disable(self) -> list[str]:
        issues = []
        endpoints = self.plan["endpoints"]
        if self.ledger.path.is_file():
            try:
                record = self.ledger.find_by_campaign(self.campaign)
                if self.path.is_file():
                    try:
                        saved = json.loads(self.path.read_text())
                    except (OSError, ValueError) as exc:
                        issues.append(f"shutdown-state-unavailable:{type(exc).__name__}")
                    else:
                        if isinstance(saved, dict) and isinstance(saved.get("reservationId"), str):
                            record = self.ledger.get(saved["reservationId"]) or record
                if (
                    record is not None
                    and record.operation_id
                    and record.operation_id.startswith("serverless:")
                ):
                    original = record.assumptions.get("serverlessPlan")
                    if not isinstance(original, dict):
                        raise ControlRefused("shutdown-plan-unavailable")
                    validate_plan(original)
                    endpoints = original["endpoints"]
            except (OSError, ValueError, KeyError) as exc:
                issues.append(f"shutdown-scope-recovery-unavailable:{type(exc).__name__}")
        for endpoint in endpoints:
            if endpoint["endpointId"] in self.confirmed_zero:
                continue
            try:
                self.provider.disable(endpoint["endpointId"])
            except (ProviderUnavailable, ControlRefused) as exc:
                issues.append(f"shutdown-unconfirmed:{endpoint['modelId']}:{type(exc).__name__}")
        return issues

    def tick(self, *, stop: bool = False) -> dict[str, Any]:
        """Caller holds the process lock throughout the resident run."""
        try:
            state = self._state()
            reservation = self._reservation(state)
        except (OSError, ValueError, KeyError) as exc:
            self.failed_closed = True
            return {
                "status": "ALERT",
                "issues": [f"durable-state-unavailable:{type(exc).__name__}", *self._disable()],
                "activationAuthorized": False,
                "providerCapGuaranteed": False,
                "stoppedVerified": False,
            }
        now = self.clock()
        already_stopping = state["shutdownRequested"]
        issues: list[str] = []
        if now < state["lastSeenAt"] or now - state["lastSeenAt"] > STALE_SECONDS:
            issues.append("controller-heartbeat-gap-or-clock-reversal")
        shutdown = stop or self.failed_closed or state["shutdownRequested"] or bool(issues)
        if now >= state["deadlineAt"] - self.plan["shutdownGraceSeconds"]:
            shutdown = True
        accounting_end = state["stoppedAt"] if state["stoppedVerified"] else now
        if accounting_end is None:
            accounting_end = now
        elapsed = max(0, math.ceil(accounting_end - state["startedAt"]))
        state["accruedUsd"] = max(
            state["accruedUsd"],
            reservation.accrued_usd,
            self.plan["incrementalStorageReserveUsd"] + elapsed * state["rateUsdPerHour"] / 3600,
        )
        margin = state["rateUsdPerHour"] * self.plan["shutdownGraceSeconds"] / 3600
        shutdown |= state["accruedUsd"] + margin >= self.plan["budgetUsd"]
        if shutdown:
            state["shutdownRequested"] = True
            try:
                durable_write_json(self.path, state)
            except OSError:
                issues.append("shutdown-intent-write-failed")
            issues.extend(self._disable())

        all_zero = True
        billed, observed_rate = 0.0, 0.0
        for endpoint in self.plan["endpoints"]:
            endpoint_id, model = endpoint["endpointId"], endpoint["modelId"]
            self.confirmed_zero.discard(endpoint_id)
            try:
                actual = self.provider.endpoint(endpoint_id)
                mismatch = observation_issues(endpoint, actual)
                issues.extend(f"{model}:{issue}" for issue in mismatch)
                zero = (
                    not mismatch
                    and actual["workersMin"] == actual["workersMax"] == 0
                    and actual["workers"] == []
                )
                if zero and already_stopping:
                    self.confirmed_zero.add(endpoint_id)
                all_zero &= zero
                worker_rate = 0.0
                for worker in actual.get("workers", []):
                    if not isinstance(worker, dict):
                        raise ControlRefused("invalid-worker")
                    worker_rate += number(worker.get("costPerHr"), "worker-rate", minimum=0.001)
                observed_rate += max(endpoint["rateCeilingUsdPerHour"], worker_rate)
                if worker_rate > endpoint["rateCeilingUsdPerHour"]:
                    issues.append(f"{model}:worker-price-over-ceiling")
                end = max(now, state["lastSeenAt"])
                cached = self.billing.get(endpoint_id)
                # Billing is hour-bucketed and lags; accrual already charges
                # elapsed time at the rate ceiling, so a bounded refresh is safe.
                if cached is None or not 0 <= end - cached[0] < BILLING_REFRESH_SECONDS:
                    cached = (end, self.provider.billed(endpoint_id, state["startedAt"], end))
                    self.billing[endpoint_id] = cached
                billed += cached[1]
            except (ProviderUnavailable, ControlRefused, TypeError) as exc:
                all_zero = False
                issues.append(f"{model}:observation-unavailable:{type(exc).__name__}")
        state["rateUsdPerHour"] = max(state["rateUsdPerHour"], observed_rate)
        state["measuredUsd"] = max(state["measuredUsd"], billed)
        if not all_zero or issues:
            elapsed = max(elapsed, math.ceil(now - state["startedAt"]))
            state["stoppedAt"] = None
        state["accruedUsd"] = max(
            state["accruedUsd"],
            state["measuredUsd"],
            self.plan["incrementalStorageReserveUsd"] + elapsed * state["rateUsdPerHour"] / 3600,
        )
        margin = state["rateUsdPerHour"] * self.plan["shutdownGraceSeconds"] / 3600
        if issues or state["accruedUsd"] + margin >= self.plan["budgetUsd"]:
            state["shutdownRequested"] = True
            if issues:
                state["zeroSince"] = None
            issues.extend(self._disable())
        elif state["shutdownRequested"] and not all_zero:
            issues.extend(self._disable())
        if state["shutdownRequested"] and all_zero and not issues:
            if state["zeroSince"] is None:
                state["zeroSince"] = now
            state["stoppedVerified"] = now - state["zeroSince"] >= POLL_SECONDS
            if state["stoppedVerified"] and state["stoppedAt"] is None:
                state["stoppedAt"] = now
        else:
            state["zeroSince"] = None
            state["stoppedVerified"] = False
            state["stoppedAt"] = None
        state["lastSeenAt"] = max(now, state["lastSeenAt"])
        state["issues"] = sorted(set(issues))
        state["accruedUsd"] = round(state["accruedUsd"], 6)
        try:
            self.ledger.accrue(state["reservationId"], state["accruedUsd"])
            durable_write_json(self.path, state)
        except (OSError, ValueError) as exc:
            self.failed_closed = True
            state["stoppedVerified"] = False
            state["issues"].extend(
                [f"accounting-write-failed:{type(exc).__name__}", *self._disable()]
            )
        return self.report(state)

    def status(self) -> dict[str, Any]:
        state = self._state()
        self._reservation(state)
        report = self.report(state)
        try:
            with self.lock():
                return {
                    **report,
                    "status": "ALERT",
                    "issues": [*report["issues"], "no-resident-owner"],
                }
        except ControlRefused as exc:
            if str(exc) != "controller-already-owned":
                raise
        return report

    def report(self, state: dict[str, Any]) -> dict[str, Any]:
        fresh = 0 <= self.clock() - state["lastSeenAt"] <= STALE_SECONDS
        status = "SUPERVISING"
        if state["stoppedVerified"]:
            status = "STOPPED_VERIFIED_BILLING_HELD"
        elif state["shutdownRequested"]:
            status = "SHUTDOWN_PENDING"
        if state["issues"] or not fresh:
            status = "ALERT"
        return {
            "status": status,
            "issues": state["issues"],
            "heartbeatFresh": fresh,
            "deadlineAt": utc(state["deadlineAt"]),
            "accruedUsd": state["accruedUsd"],
            "measuredUsd": state["measuredUsd"],
            "stoppedVerified": state["stoppedVerified"],
            "activationAuthorized": False,
            "providerCapGuaranteed": False,
            "budgetReservationHeld": True,
        }
