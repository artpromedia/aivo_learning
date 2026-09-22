"""Application drain state machine (C04).

The pack's C04 finding: ``drain`` sent ``DRAINING`` and the real client
translated it to ``resume_pod`` — a drain RESUMED the Pod. Draining is not
a provider state. It is an application process with durable state:

    requested → admission-withdrawn → inflight-settled | inflight-cancelled
              → stopped → (deleted)

  * admission is withdrawn on EVERY balancer replica through an
    :class:`AdmissionController`; one replica failing to acknowledge is
    ``admission-partial`` — outcome refused, nothing stopped;
  * in-flight work is polled until zero or a BOUNDED wait; then the
    policy either cancels (stop anyway, recorded as ``inflight-cancelled``)
    or holds (``inflight-wait-exhausted``: resume later);
  * the Pod is STOPPED by id with ``client.stop_pod`` — never
    ``start_pod`` (tests assert the fake never sees it) — then optionally
    deleted, only the intended id, never by name;
  * state is persisted after every step, and :func:`resume_drain`
    reconciles the provider's outcome after a crash or timeout (a Pod
    already EXITED / TERMINATED is not stopped again).

:class:`HttpBalancerAdmission` talks to the C09 balancer endpoints
(``POST /admin/upstreams/<name>/drain|resume``, ``GET /healthz``) with the
admin token read from the environment at call time; :class:`FakeAdmission`
proves every path with N balancer replicas; :class:`NullAdmission` is the
training-Pod case (nothing admits work to a training Pod). Stdlib-only.
"""

from __future__ import annotations

import hashlib
import json
import os
import time
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import TYPE_CHECKING, Any, Protocol

from aivo_runpod.client import RunPodClient, RunPodUnavailable, scrub
from aivo_runpod.redact import pod_summary

if TYPE_CHECKING:
    from aivo_runpod.config import DeploymentConfig

DRAIN_KIND = "runpod-drain-state/1"
DRAIN_STATES: tuple[str, ...] = (
    "requested",
    "admission-withdrawn",
    "admission-partial",
    "inflight-settled",
    "inflight-cancelled",
    "stopped",
    "deleted",
)
DRAIN_OUTCOMES: tuple[str, ...] = ("ok", "refused", "hold", "failed", "blocked_real_env")
ADMIN_TOKEN_ENV = "AIVO_BALANCER_ADMIN_TOKEN"  # noqa: S105 — an env NAME, never a value
ADMIN_TOKEN_HEADER = "x-aivo-balancer-admin-token"  # noqa: S105 — a header NAME


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


# ── admission control ─────────────────────────────────────────────────


@dataclass
class AdmissionAck:
    """The aggregate answer of every balancer replica for one action."""

    replica: str
    action: str
    acked: bool
    results: list[dict[str, Any]] = field(default_factory=list)

    @property
    def failed(self) -> list[str]:
        return [r["balancer"] for r in self.results if not r.get("acked")]

    def to_dict(self) -> dict[str, Any]:
        return {
            "replica": self.replica,
            "action": self.action,
            "acked": self.acked,
            "results": [dict(r) for r in self.results],
        }


class AdmissionController(Protocol):
    def withdraw(self, replica: str) -> AdmissionAck: ...

    def restore(self, replica: str) -> AdmissionAck: ...

    def inflight(self, replica: str) -> int: ...


class AdmissionUnavailable(RuntimeError):
    """A balancer replica could not be reached or refused the admin token."""


@dataclass
class HttpBalancerAdmission:
    """Every balancer replica in ``base_urls`` must acknowledge. The admin
    token is read from ``token_env`` at CALL time; it is never stored."""

    base_urls: list[str]
    token_env: str = ADMIN_TOKEN_ENV
    timeout_seconds: float = 10.0

    def _token(self) -> str:
        token = os.environ.get(self.token_env, "").strip()
        if not token:
            raise AdmissionUnavailable(f"{self.token_env} is not configured")
        return token

    def _label(self, index: int) -> str:
        return f"balancer-{index}"

    def _request(self, base_url: str, method: str, path: str) -> tuple[int, dict[str, Any]]:
        url = base_url.rstrip("/") + path
        if not url.startswith(("http://", "https://")):
            raise AdmissionUnavailable("balancer url must be http(s)")
        request = urllib.request.Request(url, method=method)  # noqa: S310 — http(s) checked above
        if method == "POST":
            request.add_header(ADMIN_TOKEN_HEADER, self._token())
            request.data = b"{}"
            request.add_header("content-type", "application/json")
        try:
            with urllib.request.urlopen(request, timeout=self.timeout_seconds) as response:  # noqa: S310 — operator-supplied http(s) balancer url
                status = response.status
                payload = json.loads(response.read().decode("utf-8") or "{}")
        except urllib.error.HTTPError as exc:
            try:
                payload = json.loads(exc.read().decode("utf-8") or "{}")
            except (ValueError, OSError):
                payload = {}
            return exc.code, payload if isinstance(payload, dict) else {}
        except (urllib.error.URLError, OSError, ValueError) as exc:
            raise AdmissionUnavailable(f"{type(exc).__name__}") from None
        return status, payload if isinstance(payload, dict) else {}

    def _action(self, replica: str, action: str, expected: str) -> AdmissionAck:
        results: list[dict[str, Any]] = []
        for index, base_url in enumerate(self.base_urls):
            row: dict[str, Any] = {"balancer": self._label(index), "acked": False}
            try:
                status, payload = self._request(
                    base_url, "POST", f"/admin/upstreams/{replica}/{action}"
                )
                row["status"] = status
                row["admission"] = payload.get("admission")
                row["inflight"] = payload.get("inflight")
                row["acked"] = status == 200 and payload.get("admission") == expected
                if not row["acked"]:
                    row["detail"] = f"http-{status}:{payload.get('admission')}"
            except AdmissionUnavailable as exc:
                row["detail"] = f"unreachable:{exc}"
            results.append(row)
        return AdmissionAck(
            replica, action, bool(results) and all(r["acked"] for r in results), results
        )

    def withdraw(self, replica: str) -> AdmissionAck:
        return self._action(replica, "drain", "withdrawn")

    def restore(self, replica: str) -> AdmissionAck:
        return self._action(replica, "resume", "open")

    def inflight(self, replica: str) -> int:
        """The MAXIMUM in-flight count any balancer replica still reports
        for this upstream; an unreachable balancer is an error, never zero."""
        counts: list[int] = []
        for base_url in self.base_urls:
            status, payload = self._request(base_url, "GET", "/healthz")
            upstream = (payload.get("upstreams") or {}).get(replica)
            if status not in (200, 503) or not isinstance(upstream, dict):
                raise AdmissionUnavailable(f"healthz-without-upstream:{replica}:http-{status}")
            counts.append(int(upstream.get("inflight") or 0))
        if not counts:
            raise AdmissionUnavailable("no-balancer-replicas")
        return max(counts)


@dataclass
class FakeAdmission:
    """N balancer replicas in memory. ``inflight_sequence`` is consumed one
    value per poll (the last value repeats); ``fail_withdraw_on`` names
    balancer indexes that refuse to acknowledge."""

    replicas: int = 2
    inflight_sequence: list[int] = field(default_factory=lambda: [0])
    fail_withdraw_on: set[int] = field(default_factory=set)
    fail_inflight_on: set[int] = field(default_factory=set)
    admission: dict[tuple[int, str], str] = field(default_factory=dict)
    calls: list[tuple[str, str]] = field(default_factory=list)
    _polls: int = 0

    def _ack(self, replica: str, action: str, target: str, failing: set[int]) -> AdmissionAck:
        self.calls.append((action, replica))
        results: list[dict[str, Any]] = []
        for index in range(self.replicas):
            if index in failing:
                results.append(
                    {"balancer": f"balancer-{index}", "acked": False, "detail": "http-503"}
                )
                continue
            self.admission[(index, replica)] = target
            results.append(
                {"balancer": f"balancer-{index}", "acked": True, "admission": target, "inflight": 0}
            )
        return AdmissionAck(replica, action, all(r["acked"] for r in results), results)

    def withdraw(self, replica: str) -> AdmissionAck:
        return self._ack(replica, "drain", "withdrawn", self.fail_withdraw_on)

    def restore(self, replica: str) -> AdmissionAck:
        return self._ack(replica, "resume", "open", set())

    def inflight(self, replica: str) -> int:
        self.calls.append(("inflight", replica))
        if self.fail_inflight_on:
            raise AdmissionUnavailable("balancer unreachable")
        index = min(self._polls, len(self.inflight_sequence) - 1)
        self._polls += 1
        return int(self.inflight_sequence[index])

    def withdrawn_everywhere(self, replica: str) -> bool:
        return all(self.admission.get((i, replica)) == "withdrawn" for i in range(self.replicas))


@dataclass
class NullAdmission:
    """A training Pod: nothing admits work to it, so there is nothing to
    withdraw and no in-flight requests — the stop is the drain."""

    def withdraw(self, replica: str) -> AdmissionAck:
        return AdmissionAck(
            replica,
            "drain",
            True,
            [{"balancer": "none", "acked": True, "admission": "not-applicable"}],
        )

    def restore(self, replica: str) -> AdmissionAck:
        return AdmissionAck(
            replica,
            "resume",
            True,
            [{"balancer": "none", "acked": True, "admission": "not-applicable"}],
        )

    def inflight(self, replica: str) -> int:
        return 0


# ── policy and durable state ──────────────────────────────────────────


@dataclass(frozen=True)
class DrainPolicy:
    max_inflight_wait_seconds: float = 300.0
    poll_seconds: float = 5.0
    cancel_after_wait: bool = False
    delete_after_stop: bool = False

    def to_dict(self) -> dict[str, Any]:
        return {
            "maxInflightWaitSeconds": self.max_inflight_wait_seconds,
            "pollSeconds": self.poll_seconds,
            "cancelAfterWait": self.cancel_after_wait,
            "deleteAfterStop": self.delete_after_stop,
        }

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> DrainPolicy:
        return cls(
            max_inflight_wait_seconds=float(raw.get("maxInflightWaitSeconds", 300.0)),
            poll_seconds=float(raw.get("pollSeconds", 5.0)),
            cancel_after_wait=bool(raw.get("cancelAfterWait", False)),
            delete_after_stop=bool(raw.get("deleteAfterStop", False)),
        )


def state_file_for(state_dir: Path, pod_id: str) -> Path:
    """Named by a fingerprint of the Pod id: a directory listing never
    shows a provider identifier; the record itself carries the id."""
    return Path(state_dir) / f"drain-{hashlib.sha256(pod_id.encode('utf-8')).hexdigest()[:16]}.json"


class DrainStateMachine:
    """Durable JSON state, persisted after EVERY transition (tmp + rename)."""

    def __init__(self, path: Path, doc: dict[str, Any]) -> None:
        self.path = Path(path)
        self.doc = doc

    @classmethod
    def start(
        cls,
        state_dir: Path,
        pod_id: str,
        deployment: str,
        replica: str,
        policy: DrainPolicy,
    ) -> DrainStateMachine:
        path = state_file_for(state_dir, pod_id)
        if path.is_file():
            return cls.load(path)
        doc = {
            "kind": DRAIN_KIND,
            "podId": pod_id,
            "deployment": deployment,
            "replica": replica,
            "policy": policy.to_dict(),
            "state": "requested",
            "outcome": None,
            "detail": "",
            "admission": None,
            "inflight": None,
            "inflightWaitedSeconds": 0.0,
            "history": [{"state": "requested", "at": _now(), "detail": "drain requested"}],
            "startedAt": _now(),
            "updatedAt": _now(),
        }
        machine = cls(path, doc)
        machine._persist()
        return machine

    @classmethod
    def load(cls, path: Path) -> DrainStateMachine:
        doc = json.loads(Path(path).read_text(encoding="utf-8"))
        if doc.get("kind") != DRAIN_KIND:
            raise ValueError(f"drain-state-kind-mismatch:{doc.get('kind')!r}")
        return cls(path, doc)

    @property
    def state(self) -> str:
        return str(self.doc["state"])

    @property
    def pod_id(self) -> str:
        return str(self.doc["podId"])

    @property
    def policy(self) -> DrainPolicy:
        return DrainPolicy.from_dict(self.doc.get("policy") or {})

    def _persist(self) -> None:
        self.doc["updatedAt"] = _now()
        self.path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.path.with_name(self.path.name + ".tmp")
        tmp.write_text(
            json.dumps(scrub(self.doc), indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )
        os.replace(tmp, self.path)

    def transition(self, state: str, detail: str = "", **extra: Any) -> None:
        if state not in DRAIN_STATES:
            raise ValueError(f"unknown-drain-state:{state}")
        self.doc["state"] = state
        self.doc["detail"] = detail
        self.doc.update(extra)
        self.doc["history"].append({"state": state, "at": _now(), "detail": detail})
        self._persist()

    def note(self, detail: str, **extra: Any) -> None:
        """Record progress without changing state (a failed provider call,
        a poll)."""
        self.doc["detail"] = detail
        self.doc.update(extra)
        self.doc["history"].append({"state": self.state, "at": _now(), "detail": detail})
        self._persist()

    def finish(self, outcome: str, detail: str) -> None:
        if outcome not in DRAIN_OUTCOMES:
            raise ValueError(f"unknown-drain-outcome:{outcome}")
        self.doc["outcome"] = outcome
        self.doc["detail"] = detail
        self._persist()

    def to_dict(self) -> dict[str, Any]:
        return scrub(dict(self.doc))


@dataclass
class DrainResult:
    outcome: str
    state: str
    detail: str
    pod: dict[str, Any] | None
    record: dict[str, Any]

    def to_dict(self) -> dict[str, Any]:
        return {
            "outcome": self.outcome,
            "state": self.state,
            "detail": self.detail,
            "pod": pod_summary(self.pod),
            "record": {k: v for k, v in self.record.items() if k != "podId"},
        }


# ── the drain itself ──────────────────────────────────────────────────


def _result(machine: DrainStateMachine, outcome: str, detail: str, pod: Any = None) -> DrainResult:
    machine.finish(outcome, detail)
    return DrainResult(outcome, machine.state, detail, pod, machine.to_dict())


def _withdraw(machine: DrainStateMachine, admission: AdmissionController) -> DrainResult | None:
    replica = str(machine.doc["replica"])
    try:
        ack = admission.withdraw(replica)
    except AdmissionUnavailable as exc:
        ack = AdmissionAck(
            replica, "drain", False, [{"balancer": "?", "acked": False, "detail": str(exc)}]
        )
    machine.doc["admission"] = ack.to_dict()
    if not ack.acked:
        machine.transition(
            "admission-partial",
            f"admission-partial:{','.join(ack.failed) or 'no-balancer'}: not every balancer "
            "replica withdrew admission; nothing was stopped",
        )
        return _result(machine, "refused", machine.doc["detail"])
    machine.transition("admission-withdrawn", "admission withdrawn on every balancer replica")
    return None


def _settle_inflight(
    machine: DrainStateMachine,
    admission: AdmissionController,
    policy: DrainPolicy,
    clock: Any,
    sleep: Any,
) -> DrainResult | None:
    replica = str(machine.doc["replica"])
    started = clock()
    waited_before = float(machine.doc.get("inflightWaitedSeconds") or 0.0)
    while True:
        try:
            count = admission.inflight(replica)
        except AdmissionUnavailable as exc:
            machine.note(f"inflight-unknown:{exc}")
            return _result(
                machine, "hold", f"inflight-unknown:{exc}: balancer unreachable; resume later"
            )
        waited = waited_before + (clock() - started)
        machine.note(f"inflight:{count}", inflight=count, inflightWaitedSeconds=round(waited, 3))
        if count <= 0:
            machine.transition("inflight-settled", "no request in flight")
            return None
        if waited >= policy.max_inflight_wait_seconds:
            if policy.cancel_after_wait:
                machine.transition(
                    "inflight-cancelled",
                    f"inflight-cancelled:{count}: bounded wait of "
                    f"{policy.max_inflight_wait_seconds}s exhausted; policy cancels",
                )
                return None
            return _result(
                machine,
                "hold",
                f"inflight-wait-exhausted:{count}: bounded wait exhausted and the policy does "
                "not cancel; resume the drain later or pass cancel_after_wait",
            )
        sleep(min(policy.poll_seconds, max(0.0, policy.max_inflight_wait_seconds - waited)))


def _stop(machine: DrainStateMachine, client: RunPodClient) -> DrainResult | None:
    pod_id = machine.pod_id
    try:
        current = client.get_pod(pod_id)
    except RunPodUnavailable as exc:
        machine.note(f"stop-read-failed:{type(exc).__name__}")
        return _result(machine, "blocked_real_env", f"stop-read-failed:{exc}")
    if current is None:
        return _result(
            machine, "failed", "pod-unknown: the provider has no such pod; nothing to stop"
        )
    if current.get("desiredStatus") in ("EXITED", "TERMINATED"):
        machine.transition(
            "stopped", f"already-{str(current.get('desiredStatus')).lower()}: stop skipped"
        )
        machine.doc["pod"] = pod_summary(current)
        machine._persist()
        return None
    try:
        stopped = client.stop_pod(pod_id)
    except RunPodUnavailable as exc:
        machine.note(f"stop-failed:{type(exc).__name__}:{exc}")
        return _result(machine, "failed", f"stop-failed:{exc}: state kept; resume retries the stop")
    if stopped.get("desiredStatus") != "EXITED":
        machine.note(f"stop-unconfirmed:{stopped.get('desiredStatus')}")
        return _result(machine, "failed", "stop-unconfirmed: provider did not report EXITED")
    machine.doc["pod"] = pod_summary(stopped)
    machine.transition("stopped", "pod stopped (desiredStatus EXITED)")
    return None


def _delete(machine: DrainStateMachine, client: RunPodClient) -> DrainResult | None:
    try:
        deleted = client.delete_pod(machine.pod_id)
    except RunPodUnavailable as exc:
        machine.note(f"delete-failed:{type(exc).__name__}:{exc}")
        return _result(machine, "failed", f"delete-failed:{exc}: pod is stopped; resume retries")
    machine.doc["pod"] = pod_summary(deleted)
    machine.transition("deleted", "pod deleted by id; network volumes are never deleted here")
    return None


def _continue(
    machine: DrainStateMachine,
    client: RunPodClient,
    admission: AdmissionController,
    policy: DrainPolicy,
    clock: Any,
    sleep: Any,
) -> DrainResult:
    """Advance from the persisted state to the end (or a hold/failure)."""
    if machine.state in ("requested", "admission-partial"):
        refused = _withdraw(machine, admission)
        if refused is not None:
            return refused
    if machine.state == "admission-withdrawn":
        held = _settle_inflight(machine, admission, policy, clock, sleep)
        if held is not None:
            return held
    if machine.state in ("inflight-settled", "inflight-cancelled"):
        failed = _stop(machine, client)
        if failed is not None:
            return failed
    if machine.state == "stopped" and policy.delete_after_stop:
        failed = _delete(machine, client)
        if failed is not None:
            return failed
    pod = machine.doc.get("pod")
    return _result(machine, "ok", f"drain complete: {machine.state}", pod)


def run_drain(
    config: DeploymentConfig,
    pod_id: str,
    client: RunPodClient,
    admission: AdmissionController | None,
    policy: DrainPolicy,
    state_dir: Path,
    clock: Any = time.monotonic,
    sleep: Any = time.sleep,
) -> DrainResult:
    """Drain ONE Pod by id. An inference Pod needs an admission controller
    (its balancer replicas); a training Pod uses :class:`NullAdmission`."""
    if admission is None:
        if config.workload == "training":
            admission = NullAdmission()
        else:
            machine = DrainStateMachine.start(state_dir, pod_id, config.name, config.name, policy)
            return _result(
                machine,
                "refused",
                "admission-controller-required: an inference replica is drained through "
                "every balancer replica (--balancer-urls); nothing was stopped",
            )
    machine = DrainStateMachine.start(state_dir, pod_id, config.name, config.name, policy)
    if machine.doc.get("outcome") == "ok":
        return DrainResult(
            "ok", machine.state, "drain already complete", machine.doc.get("pod"), machine.to_dict()
        )
    return _continue(machine, client, admission, policy, clock, sleep)


def resume_drain(
    state_dir: Path,
    pod_id: str,
    client: RunPodClient,
    admission: AdmissionController | None,
    policy: DrainPolicy | None = None,
    clock: Any = time.monotonic,
    sleep: Any = time.sleep,
) -> DrainResult:
    """After a crash/timeout: reload the persisted state, re-read the Pod,
    and continue. A Pod the provider already reports EXITED/TERMINATED is
    reconciled as ``stopped`` without another stop call."""
    path = state_file_for(state_dir, pod_id)
    if not path.is_file():
        raise FileNotFoundError(f"drain-state-missing:{path.name}")
    machine = DrainStateMachine.load(path)
    effective = policy or machine.policy
    machine.doc["policy"] = effective.to_dict()
    machine.note("resumed")
    if machine.doc.get("outcome") == "ok":
        return DrainResult(
            "ok", machine.state, "drain already complete", machine.doc.get("pod"), machine.to_dict()
        )
    # Provider reconciliation first: what actually happened to the Pod?
    try:
        current = client.get_pod(machine.pod_id)
    except RunPodUnavailable as exc:
        return _result(machine, "blocked_real_env", f"resume-read-failed:{exc}")
    already = current is not None and current.get("desiredStatus") in ("EXITED", "TERMINATED")
    if already and machine.state != "deleted":
        assert current is not None
        machine.doc["pod"] = pod_summary(current)
        if current.get("desiredStatus") == "TERMINATED":
            machine.transition("deleted", "reconciled: provider reports TERMINATED")
        elif machine.state != "stopped":
            machine.transition("stopped", "reconciled: provider reports EXITED; stop skipped")
    if admission is None:
        admission = NullAdmission()
    return _continue(machine, client, admission, effective, clock, sleep)
