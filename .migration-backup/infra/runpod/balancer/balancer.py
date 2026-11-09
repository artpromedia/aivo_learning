"""Runtime-side balancer for ONE pool's replica set (ADR 0023 / C09).

The gateway resolves ONE runtime URL per model id — this process is that
URL. It runs in-cluster, labeled `app.aivo.dev/role: model-runtime`, so
the gateway's existing default-deny NetworkPolicy already permits the hop
and the gateway needs NO egress amendment: this balancer is the single,
reviewable egress point to the RunPod ingresses of its pool.

Identity (C09): the balancer is configured with the EXPECTED identity of
its pool (``AIVO_BALANCER_EXPECTED_MODEL_ID`` / ``_MODEL_VERSION`` /
``_ARTIFACT_DIGEST`` / ``_STAGE`` / ``_POOL``, ``_BUNDLE_DIGEST`` optional).
A replica is traffic-eligible ONLY while its ``/healthz`` is 200 and names
that identity exactly; anything else is ``quarantined:<reason>`` — never
selected for traffic, still reachable through ``/replica/<name>/…`` for
operators. Every ``/invoke`` response is asserted against the expected
identity too: a replica that answers with another artifact is quarantined
on the spot and the request fails over. Selection (fewest in flight) can
therefore never cross model, version, bundle, stage or pool.

``GET /healthz`` reports the aggregate: ``status`` ∈ {``ok``,
``degraded-redundancy`` (one eligible replica of ≥ 2), ``no-capacity``
(none eligible), ``mixed-identity`` (none eligible and the healthy
replicas disagree with each other)}; the top-level ``modelId`` /
``modelVersion`` / ``artifactDigest`` / ``bundleDigest`` / ``stage`` /
``pool`` come ONLY from traffic-eligible replicas (null when none), and
HTTP 200 only for ``ok`` / ``degraded-redundancy``.

Auth (C09-c): outbound, every hop carries ``x-aivo-runtime-token`` from
``AIVO_BALANCER_UPSTREAM_TOKEN_<NAME>`` (or the shared
``AIVO_BALANCER_UPSTREAM_TOKEN``); an upstream off the cluster must be
``https`` and is an ORIGIN (no path secret — the ``/t/<token>`` lane is
retired); optional client certificate / key / CA for mutual TLS
(``AIVO_BALANCER_CLIENT_CERT_FILE`` / ``_KEY_FILE`` / ``_CA_FILE``; a
cert without its key refuses to start). Inbound, ``AIVO_BALANCER_INBOUND_TOKEN``
(comma-separated for rotation overlap) gates ``/invoke`` and
``/replica/*``; ``/healthz`` and ``/ping`` stay open for the kubelet.

Drain (C04 contract b): ``POST /admin/upstreams/<name>/drain`` and
``/resume`` with ``x-aivo-balancer-admin-token`` (``AIVO_BALANCER_ADMIN_TOKEN``;
without it the admin routes do not exist — 404) withdraw / reopen
admission for one upstream: ``{"upstream", "admission": "withdrawn"|"open",
"inflight"}``; 401 on a bad token, 404 on an unknown upstream. A withdrawn
upstream is excluded from traffic and reported as such.

Bounds preserved: a bounded queue + concurrency (``AIVO_BALANCER_MAX_CONCURRENCY``,
``_MAX_QUEUE_DEPTH``, ``_MAX_QUEUE_WAIT_SECONDS``), the caller's
``x-aivo-deadline-ms`` propagated (minus the time already spent) and
honoured — an exhausted deadline is 504, never a late retry —, the request
id forwarded, idempotent retry only on connect failure / 5xx (a failed
generation has no side effects), and a client that disconnects while its
upstream call is pending cancels it (plain TCP; counted, never failed over).

Mixed upstreams (SG-1): ``AIVO_BALANCER_UPSTREAM_MODE=mixed`` lets ONE
balancer front a warm Pod baseline plus approved RunPod Serverless
overflow for the SAME binding. Each upstream declares its transport
(``AIVO_BALANCER_UPSTREAM_TRANSPORT_<NAME>`` = ``pod`` | ``runpod-serverless``;
default ``pod``) and its measured concurrency headroom
(``AIVO_BALANCER_UPSTREAM_MAX_INFLIGHT[_<NAME>]``, REQUIRED in mixed mode:
a ready endpoint is never infinite capacity). A serverless upstream starts
in ``standby``: it is never probed and never routed to — polling an idle
Serverless endpoint can wake and bill a worker — until the out-of-band
scaling authority that actually started its workers flips it ``active``
(``POST /admin/upstreams/<name>/activate`` / ``/standby``). Learners never
wait through a cold start here: the qualification-only
``warm_for_request`` path does not exist in mixed mode, and a cold or
standby upstream is simply not a candidate. Every probe derives the
replica's honest readiness ``phase`` from its own claims
(``readiness{static,live,ready}`` + ``status``): ``validating-model`` →
``loading`` → ``ready`` / ``draining`` — an HTTP answer alone is never
inference readiness, on any transport. When a forward times out or the
caller disconnects mid-call, the runtime may still be generating, so the
slot is held as an ABANDONED LEASE for
``AIVO_BALANCER_ABANDON_GRACE_SECONDS`` before the headroom returns
(conservative accounting under uncertainty). The qualification mode
(``runpod-serverless``) keeps its original contract unreduced: one
endpoint, shadow stage, declared-synthetic bodies only, no background
prober, bounded on-demand cold start. This balancer buffers the full
upstream response before answering — token streaming does NOT exist on
this path and must not be promised.

Privacy: log upstream names, statuses and latencies — never prompt or
completion content, never a token. Stdlib-only on purpose.
"""

from __future__ import annotations

import hmac
import http.client
import json
import logging
import os
import re
import select
import socket
import ssl
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import urlsplit

logging.basicConfig(level=logging.INFO, format="%(message)s")
logger = logging.getLogger("aivo-runtime-balancer")

TOKEN_HEADER = "x-aivo-runtime-token"  # noqa: S105 — a header NAME
ADMIN_TOKEN_HEADER = "x-aivo-balancer-admin-token"  # noqa: S105 — a header NAME
REQUEST_ID_HEADER = "x-aivo-request-id"
DEADLINE_HEADER = "x-aivo-deadline-ms"

STATUS_OK = "ok"
STATUS_DEGRADED = "degraded-redundancy"
STATUS_NO_CAPACITY = "no-capacity"
STATUS_MIXED = "mixed-identity"
SERVING_STATUSES = (STATUS_OK, STATUS_DEGRADED)

PLACEHOLDER_DIGEST = "sha256:" + "0" * 64
_NAME_RE = re.compile(r"^[a-z0-9][a-z0-9-]*$")
_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_CLUSTER_SUFFIXES = (".svc", ".svc.cluster.local", ".local", "localhost")
_LOOPBACK = ("127.0.0.1", "::1", "localhost")
_TRAFFIC_PATHS = ("/invoke", "/generate")

IDENTITY_FIELDS: tuple[tuple[str, str], ...] = (
    ("modelId", "AIVO_BALANCER_EXPECTED_MODEL_ID"),
    ("modelVersion", "AIVO_BALANCER_EXPECTED_MODEL_VERSION"),
    ("artifactDigest", "AIVO_BALANCER_EXPECTED_ARTIFACT_DIGEST"),
    ("bundleDigest", "AIVO_BALANCER_EXPECTED_BUNDLE_DIGEST"),
    ("stage", "AIVO_BALANCER_EXPECTED_STAGE"),
    ("pool", "AIVO_BALANCER_EXPECTED_POOL"),
)
OPTIONAL_IDENTITY_FIELDS = frozenset({"bundleDigest"})


def _is_cluster_host(host: str) -> bool:
    host = host.lower()
    return host in _LOOPBACK or any(
        host == s.lstrip(".") or host.endswith(s) for s in _CLUSTER_SUFFIXES
    )


def _tokens(raw: str) -> tuple[str, ...]:
    return tuple(t.strip() for t in raw.split(",") if t.strip())


# ═══════════════════════════════════════════════════════════════════════
# Configuration
# ═══════════════════════════════════════════════════════════════════════


class Config:
    """Everything from the environment, validated once (issue-list
    convention); ``main`` refuses to start on any issue."""

    def __init__(self, env: dict[str, str]) -> None:
        self.issues: list[str] = []
        self.port = self._int(env, "AIVO_BALANCER_PORT", 9090)
        self.forward_timeout = self._float(env, "AIVO_BALANCER_TIMEOUT_SECONDS", 300.0)
        self.probe_timeout = self._float(env, "AIVO_BALANCER_PROBE_TIMEOUT_SECONDS", 5.0)
        self.probe_interval = self._float(env, "AIVO_BALANCER_PROBE_INTERVAL_SECONDS", 15.0)
        self.failure_threshold = self._int(env, "AIVO_BALANCER_FAILURE_THRESHOLD", 3)
        self.cooldown = self._float(env, "AIVO_BALANCER_COOLDOWN_SECONDS", 15.0)
        self.max_concurrency = self._int(env, "AIVO_BALANCER_MAX_CONCURRENCY", 64)
        self.max_queue_depth = self._int(env, "AIVO_BALANCER_MAX_QUEUE_DEPTH", 128)
        self.max_queue_wait = self._float(env, "AIVO_BALANCER_MAX_QUEUE_WAIT_SECONDS", 30.0)
        self.max_body_bytes = self._int(env, "AIVO_BALANCER_MAX_BODY_BYTES", 32 * 1024 * 1024)
        self.inbound_tokens = _tokens(env.get("AIVO_BALANCER_INBOUND_TOKEN", ""))
        self.admin_tokens = _tokens(env.get("AIVO_BALANCER_ADMIN_TOKEN", ""))
        self.client_cert = env.get("AIVO_BALANCER_CLIENT_CERT_FILE", "").strip()
        self.client_key = env.get("AIVO_BALANCER_CLIENT_KEY_FILE", "").strip()
        self.ca_file = env.get("AIVO_BALANCER_CA_FILE", "").strip()
        if bool(self.client_cert) != bool(self.client_key):
            self.issues.append("client-tls-partial-config: cert and key go together")
        for name, path in (
            ("cert", self.client_cert),
            ("key", self.client_key),
            ("ca", self.ca_file),
        ):
            if path and not os.path.isfile(path):
                self.issues.append(f"client-tls-file-missing:{name}")
        self.expected = self._expected_identity(env)
        mode = env.get("AIVO_BALANCER_UPSTREAM_MODE", "pods")
        self.serverless = mode == "runpod-serverless"
        self.mixed = mode == "mixed"
        if mode not in ("pods", "runpod-serverless", "mixed"):
            self.issues.append("upstream-mode-invalid")
        self.upstreams = self._upstreams(env)
        self.serverless_api_key = env.get("AIVO_BALANCER_RUNPOD_API_KEY", "").strip()
        self.cold_start_timeout = self._float(
            env, "AIVO_BALANCER_COLD_START_TIMEOUT_SECONDS", 120.0
        )
        self.abandon_grace = self._float(env, "AIVO_BALANCER_ABANDON_GRACE_SECONDS", 30.0)
        if self.mixed:
            self._validate_mixed(env)
        if self.serverless:
            if not self.serverless_api_key:
                self.issues.append("missing:AIVO_BALANCER_RUNPOD_API_KEY")
            if not self.inbound_tokens:
                self.issues.append("serverless-inbound-token-required")
            if len(self.upstreams) != 1:
                self.issues.append("serverless-qualification-one-endpoint-required")
            if (self.expected.get("modelId"), self.expected.get("pool")) not in (
                ("aivo-tutor", "default-tutoring"),
                ("aivo-reasoner", "advanced-reasoning"),
            ) or self.expected.get("stage") != "shadow":
                self.issues.append("serverless-qualification-dual-model-shadow-only")
            if not 0 < self.cold_start_timeout <= 120:
                self.issues.append("serverless-cold-start-bound:must-be-at-most-120")
            self.max_body_bytes = min(self.max_body_bytes, 30_000_000)
            for upstream in self.upstreams.values():
                if upstream.transport != "runpod-serverless":
                    self.issues.append(f"serverless-qualification-transport-fixed:{upstream.name}")
                self._check_serverless_origin(upstream)

    def _check_serverless_origin(self, upstream: Upstream) -> None:
        parts = urlsplit(upstream.base_url)
        if (
            parts.scheme != "https"
            or not re.fullmatch(r"[a-z0-9-]+\.api\.runpod\.ai", parts.hostname or "")
            or parts.port not in (None, 443)
        ):
            self.issues.append(f"serverless-endpoint-origin-invalid:{upstream.name}")

    def _validate_mixed(self, env: dict[str, str]) -> None:
        """Mixed mode fronts live-ish capacity: it demands the warm Pod
        baseline, inbound auth, provider auth for every serverless upstream
        and an EXPLICIT measured-concurrency bound per upstream."""
        if not self.inbound_tokens:
            self.issues.append("mixed-inbound-token-required")
        if not any(u.transport == "pod" for u in self.upstreams.values()):
            self.issues.append("mixed-mode-requires-a-warm-pod-upstream")
        for upstream in self.upstreams.values():
            if upstream.max_inflight < 1:
                self.issues.append(f"mixed-max-inflight-required:{upstream.name}")
            if upstream.transport == "runpod-serverless":
                self._check_serverless_origin(upstream)
                if not env.get("AIVO_BALANCER_RUNPOD_API_KEY", "").strip():
                    self.issues.append("missing:AIVO_BALANCER_RUNPOD_API_KEY")

    def _int(self, env: dict[str, str], name: str, default: int) -> int:
        raw = env.get(name, "").strip()
        if not raw:
            return default
        if not raw.isdigit() or int(raw) < 1:
            self.issues.append(f"bound-not-positive:{name}")
            return default
        return int(raw)

    def _float(self, env: dict[str, str], name: str, default: float) -> float:
        raw = env.get(name, "").strip()
        if not raw:
            return default
        try:
            value = float(raw)
        except ValueError:
            self.issues.append(f"bound-not-a-number:{name}")
            return default
        if value <= 0:
            self.issues.append(f"bound-not-positive:{name}")
            return default
        return value

    def _expected_identity(self, env: dict[str, str]) -> dict[str, str | None]:
        expected: dict[str, str | None] = {}
        for field, var in IDENTITY_FIELDS:
            value = env.get(var, "").strip()
            if not value:
                if field not in OPTIONAL_IDENTITY_FIELDS:
                    self.issues.append(f"expected-identity-missing:{var}")
                expected[field] = None
                continue
            if field.endswith("Digest") and not _DIGEST_RE.match(value):
                self.issues.append(f"expected-identity-invalid:{var}")
            if value == PLACEHOLDER_DIGEST:
                self.issues.append(f"expected-identity-placeholder:{var}")
            if "placeholder" in value.lower() or "<set-me" in value:
                self.issues.append(f"expected-identity-placeholder:{var}")
            expected[field] = value
        return expected

    def _upstreams(self, env: dict[str, str]) -> dict[str, Upstream]:
        raw = env.get("AIVO_BALANCER_UPSTREAMS", "")
        shared = env.get("AIVO_BALANCER_UPSTREAM_TOKEN", "").strip()
        shared_max_inflight = self._int(env, "AIVO_BALANCER_UPSTREAM_MAX_INFLIGHT", 0)
        upstreams: dict[str, Upstream] = {}
        for entry in (part.strip() for part in raw.split(",") if part.strip()):
            name, _, url = entry.partition("=")
            if not _NAME_RE.match(name):
                self.issues.append(f"upstream-name-invalid:{name[:32]!r}")
                continue
            parts = urlsplit(url)
            if parts.scheme not in ("http", "https") or not parts.hostname:
                self.issues.append(f"upstream-url-invalid:{name}")
                continue
            if parts.path not in ("", "/") or parts.query or parts.fragment or parts.username:
                self.issues.append(
                    f"upstream-url-carries-path:{name}: an upstream is an origin, never a path secret"
                )
                continue
            if parts.scheme == "http" and not _is_cluster_host(parts.hostname):
                self.issues.append(f"upstream-not-https-off-cluster:{name}")
                continue
            suffix = name.upper().replace("-", "_")
            token = env.get("AIVO_BALANCER_UPSTREAM_TOKEN_" + suffix, "").strip() or shared
            if not token and not self.client_cert:
                self.issues.append(f"upstream-token-missing:{name}")
            default_transport = "runpod-serverless" if self.serverless else "pod"
            transport = (
                env.get("AIVO_BALANCER_UPSTREAM_TRANSPORT_" + suffix, "").strip()
                or default_transport
            )
            if transport not in ("pod", "runpod-serverless"):
                self.issues.append(f"upstream-transport-invalid:{name}")
                transport = default_transport
            if transport == "runpod-serverless" and not (self.serverless or self.mixed):
                self.issues.append(f"upstream-transport-needs-serverless-or-mixed-mode:{name}")
            max_inflight = self._int(
                env, "AIVO_BALANCER_UPSTREAM_MAX_INFLIGHT_" + suffix, shared_max_inflight
            )
            upstreams[name] = Upstream(
                name,
                url,
                token,
                transport=transport,
                max_inflight=max_inflight,
                # A serverless upstream in mixed mode starts in standby: it
                # is never probed (a probe can wake and bill a worker) until
                # the authority that started its workers activates it.
                activation="standby"
                if self.mixed and transport == "runpod-serverless"
                else "active",
            )
        if not upstreams and not any(i.startswith("upstream-") for i in self.issues):
            self.issues.append("missing:AIVO_BALANCER_UPSTREAMS")
        return upstreams


class Upstream:
    def __init__(
        self,
        name: str,
        base_url: str,
        token: str,
        *,
        transport: str = "pod",
        max_inflight: int = 0,
        activation: str = "active",
    ) -> None:
        self.name = name
        self.base_url = base_url.rstrip("/")
        self.token = token
        self.transport = transport  # "pod" | "runpod-serverless"
        #: Measured concurrency bound (0 = unbounded, pods/qualification
        #: back-compat only; mixed mode requires a positive bound).
        self.max_inflight = max_inflight
        #: "active" | "standby" — a standby serverless upstream is never
        #: probed and never routed to (probing can wake and bill a worker).
        self.activation = activation
        self.inflight = 0
        #: Monotonic expiries of ABANDONED leases: forwards whose outcome is
        #: unknown (timeout / caller gone) may still occupy the runtime, so
        #: their slots stay counted against headroom until the lease lapses.
        self.abandoned: list[float] = []
        self.consecutive_failures = 0
        self.down_until = 0.0
        self.admission = "open"  # | "withdrawn"
        self.quarantine: str | None = None
        #: A response-identity quarantine is STICKY: the replica answered
        #: traffic with another artifact; only an operator resume lifts it
        #: (a healthz that claims the right identity again is not enough).
        self.quarantine_sticky = False
        self.probe: dict[str, Any] = {"status": "unprobed"}
        self.probed_at = 0.0

    @property
    def off_cluster(self) -> bool:
        return not _is_cluster_host(urlsplit(self.base_url).hostname or "")

    def effective_inflight(self, now: float) -> int:
        """Live forwards plus unexpired abandoned leases (prunes in place;
        call under the balancer lock)."""
        self.abandoned = [expiry for expiry in self.abandoned if expiry > now]
        return self.inflight + len(self.abandoned)

    def headroom(self, now: float) -> int | None:
        """Free admission slots under the measured bound; None = unbounded."""
        if self.max_inflight < 1:
            return None
        return self.max_inflight - self.effective_inflight(now)

    def eligibility(self, now: float) -> str:
        if self.activation != "active":
            return "standby"
        if self.admission != "open":
            return "withdrawn"
        if self.quarantine:
            return f"quarantined:{self.quarantine}"
        if self.probe.get("status") != "ok":
            return f"unhealthy:{self.probe.get('reason', 'unprobed')}"
        if self.down_until > now:
            return "cooldown"
        return "eligible"

    def phase(self, now: float) -> str:
        """The honest lifecycle phase, for operators and the gateway's read
        models. Traffic eligibility stays `eligibility`; this never widens it."""
        if self.activation != "active":
            return "standby"
        if self.quarantine:
            return "quarantined"
        if self.admission != "open":
            return "draining" if self.effective_inflight(now) else "drained"
        probed = self.probe.get("phase")
        if isinstance(probed, str) and probed:
            return probed
        return "unobserved" if self.probe.get("status") == "unprobed" else "unhealthy"


def _phase_from_claims(dto: Any) -> str:
    """The replica's OWN lifecycle claim (ingress healthz DTO): verified
    weights/signatures (`readiness.static`), engine load + bounded permitted
    synthetic warmup (`readiness.live`), traffic readiness (`readiness.ready`).
    An HTTP answer with no truthful claim is only `process-alive`."""
    if not isinstance(dto, dict):
        return "process-alive"
    if dto.get("status") == "draining":
        return "draining"
    readiness = dto.get("readiness")
    if not isinstance(readiness, dict):
        return "process-alive"
    if readiness.get("ready") is True:
        return "ready"
    if readiness.get("static") is not True and "static" in readiness:
        return "validating-model"
    if readiness.get("live") is not True and "live" in readiness:
        return "loading"
    return "not-ready"


# ═══════════════════════════════════════════════════════════════════════
# The balancer core
# ═══════════════════════════════════════════════════════════════════════


class ClientGone(Exception):
    pass


class UpstreamTimeout(Exception):
    pass


def _client_disconnected(sock: Any) -> bool:
    if sock is None or isinstance(sock, ssl.SSLSocket):
        return False
    try:
        readable, _w, _x = select.select([sock], [], [], 0)
        return bool(readable) and sock.recv(1, socket.MSG_PEEK) == b""
    except (OSError, ValueError):
        return True


class Balancer:
    def __init__(self, config: Config) -> None:
        self.config = config
        self.upstreams = config.upstreams
        self.expected = config.expected
        self.lock = threading.Lock()
        self._concurrency = threading.BoundedSemaphore(config.max_concurrency)
        self._queue_slots = threading.BoundedSemaphore(config.max_queue_depth)
        self.counters: dict[str, int] = {}
        self._tls: ssl.SSLContext | None = None
        if any(u.base_url.startswith("https://") for u in self.upstreams.values()):
            self._tls = ssl.create_default_context(cafile=config.ca_file or None)
            if config.client_cert:
                self._tls.load_cert_chain(config.client_cert, config.client_key)
        self._stop = threading.Event()

    # ── transport ─────────────────────────────────────────────────────

    def count(self, outcome: str) -> None:
        with self.lock:
            self.counters[outcome] = self.counters.get(outcome, 0) + 1

    def request(
        self,
        upstream: Upstream,
        method: str,
        path: str,
        body: bytes | None,
        timeout: float,
        headers: dict[str, str] | None = None,
        client_sock: Any = None,
    ) -> tuple[int, bytes]:
        """One bounded call. Raises ``OSError``/``http.client.HTTPException``
        on transport failure, ``UpstreamTimeout``, or ``ClientGone`` when the
        caller disconnected while the call was pending."""
        parts = urlsplit(upstream.base_url)
        host = parts.hostname or ""
        port = parts.port or (443 if parts.scheme == "https" else 80)
        conn: http.client.HTTPConnection
        if parts.scheme == "https":
            conn = http.client.HTTPSConnection(host, port, timeout=timeout, context=self._tls)
        else:
            conn = http.client.HTTPConnection(host, port, timeout=timeout)
        request_headers = {"content-type": "application/json", "accept": "application/json"}
        if upstream.token:
            request_headers[TOKEN_HEADER] = upstream.token
        request_headers.update(headers or {})
        if upstream.transport == "runpod-serverless" and self.config.serverless_api_key:
            request_headers["Authorization"] = f"Bearer {self.config.serverless_api_key}"
        outcome: dict[str, Any] = {}

        def call() -> None:
            try:
                conn.request(method, path, body=body, headers=request_headers)
                response = conn.getresponse()
                outcome["status"] = response.status
                outcome["body"] = response.read()
            except Exception as exc:  # classified by the caller
                outcome["error"] = exc

        worker = threading.Thread(target=call, daemon=True)
        worker.start()
        started = time.monotonic()
        while worker.is_alive():
            worker.join(0.05)
            if worker.is_alive() and _client_disconnected(client_sock):
                conn.close()
                worker.join(1.0)
                raise ClientGone()
            if time.monotonic() - started > timeout + 1.0:
                conn.close()
                worker.join(1.0)
                raise UpstreamTimeout()
        conn.close()
        error = outcome.get("error")
        if isinstance(error, TimeoutError):
            raise UpstreamTimeout() from error
        if isinstance(error, Exception):
            raise error
        return int(outcome["status"]), bytes(outcome["body"])

    # ── identity ──────────────────────────────────────────────────────

    def identity_issues(self, dto: Any) -> list[str]:
        """Why a replica's claim is not this pool's identity. Absence of a
        claim is never agreement."""
        if not isinstance(dto, dict):
            return ["healthz-not-an-object"]
        issues: list[str] = []
        for field, _var in IDENTITY_FIELDS:
            expected = self.expected.get(field)
            reported = dto.get(field)
            if expected is None:
                if field in OPTIONAL_IDENTITY_FIELDS:
                    continue
                issues.append(f"{field}-unconfigured")
                continue
            if reported != expected:
                issues.append(f"{field}-mismatch")
        return issues

    def response_identity_issues(self, payload: Any, upstream: Upstream | None = None) -> list[str]:
        """The per-response assertion: ``artifactDigest`` must be claimed
        and equal; the other fields must agree WHEN claimed (and must be
        claimed at all on a serverless transport, where the provider's
        routing layer sits between us and the worker)."""
        if not isinstance(payload, dict):
            return ["response-not-an-object"]
        strict = self.config.serverless or (
            upstream is not None and upstream.transport == "runpod-serverless"
        )
        issues: list[str] = []
        if payload.get("artifactDigest") != self.expected["artifactDigest"]:
            issues.append("artifactDigest-mismatch")
        for field in ("modelId", "modelVersion", "stage", "bundleDigest"):
            expected = self.expected.get(field)
            claimed = payload.get(field)
            if (
                expected is not None
                and claimed != expected
                and (strict or claimed not in (None, ""))
            ):
                issues.append(f"{field}-mismatch")
        return issues

    # ── probes ────────────────────────────────────────────────────────

    def probe(
        self, upstream: Upstream, *, timeout: float | None = None, client_sock: Any = None
    ) -> dict[str, Any]:
        try:
            status, payload = self.request(
                upstream,
                "GET",
                "/healthz",
                None,
                timeout if timeout is not None else self.config.probe_timeout,
                client_sock=client_sock,
            )
        except (UpstreamTimeout, ClientGone):
            result: dict[str, Any] = {
                "status": "unhealthy",
                "reason": "probe-timeout",
                "phase": "unreachable",
            }
        except (OSError, http.client.HTTPException) as exc:
            result = {"status": "unhealthy", "reason": type(exc).__name__, "phase": "unreachable"}
        else:
            try:
                dto = json.loads(payload)
            except ValueError:
                dto = None
            identity = (
                {field: dto.get(field) for field, _v in IDENTITY_FIELDS}
                if isinstance(dto, dict)
                else {}
            )
            phase = _phase_from_claims(dto)
            readiness = dto.get("readiness") if isinstance(dto, dict) else None
            if status in (401, 403):
                result = {
                    "status": "unhealthy",
                    "reason": f"http-{status}:auth",
                    "phase": "process-alive",
                }
            elif isinstance(readiness, dict) and readiness.get("ready") is False:
                # The ingress answers 503 + readiness.ready=false while its
                # checks are open: the honest reason is "not ready".
                result = {
                    "status": "unhealthy",
                    "reason": "not-ready",
                    "identity": identity,
                    "phase": phase,
                }
            elif status != 200:
                result = {
                    "status": "unhealthy",
                    "reason": f"http-{status}",
                    "identity": identity,
                    "phase": phase,
                }
            elif not isinstance(readiness, dict) or readiness.get("ready") is not True:
                # 200 without a truthful readiness claim is never inference
                # readiness — a /ping-style answer alone advertises nothing,
                # on ANY transport.
                result = {
                    "status": "unhealthy",
                    "reason": "not-ready",
                    "identity": identity,
                    "phase": phase,
                }
            elif dto is None:
                result = {
                    "status": "unhealthy",
                    "reason": "bad-healthz-payload",
                    "phase": "process-alive",
                }
            else:
                issues = self.identity_issues(dto)
                if issues:
                    result = {
                        "status": "quarantined",
                        "reason": ";".join(issues),
                        "identity": identity,
                        "phase": phase,
                    }
                else:
                    result = {"status": "ok", "identity": identity, "phase": phase}
        with self.lock:
            upstream.probe = result
            upstream.probed_at = time.monotonic()
            if result["status"] == "quarantined" and not upstream.quarantine_sticky:
                upstream.quarantine = str(result["reason"])
            elif result["status"] == "ok" and not upstream.quarantine_sticky:
                upstream.quarantine = None
                upstream.consecutive_failures = 0
                upstream.down_until = 0.0
        return result

    def probe_all(self) -> None:
        for upstream in list(self.upstreams.values()):
            # A standby serverless upstream is NEVER probed: on a serverless
            # endpoint the probe itself can wake and bill a worker. The
            # scaling authority activates it only after its workers exist.
            if upstream.activation != "active":
                continue
            self.probe(upstream)

    def _probe_loop(self) -> None:
        while not self._stop.is_set():
            self.probe_all()
            self._stop.wait(self.config.probe_interval)

    def start_prober(self) -> None:
        if self.config.serverless:
            return
        threading.Thread(target=self._probe_loop, daemon=True).start()

    def warm_for_request(self, deadline_at: float, client_sock: Any) -> None:
        """Only authenticated synthetic invokes may wake a qualification worker."""
        upstream = next(iter(self.upstreams.values()))
        with self.lock:
            if upstream.admission != "open" or upstream.quarantine:
                return
            upstream.probe = {"status": "unprobed"}
        cold_deadline = min(deadline_at, time.monotonic() + self.config.cold_start_timeout)
        started = time.monotonic()
        for attempt in range(3):
            remaining = cold_deadline - time.monotonic()
            if remaining <= 0 or _client_disconnected(client_sock):
                break
            result = self.probe(upstream, timeout=remaining, client_sock=client_sock)
            if result["status"] in ("ok", "quarantined"):
                break
            if result.get("reason") not in ("probe-timeout", "http-502", "http-503", "not-ready"):
                break
            if attempt < 2:
                delay_end = min(cold_deadline, time.monotonic() + 2.0)
                while time.monotonic() < delay_end and not _client_disconnected(client_sock):
                    self._stop.wait(min(0.1, max(0.0, delay_end - time.monotonic())))
        logger.info(
            json.dumps(
                {
                    "event": "serverless-on-demand-probe",
                    "upstream": upstream.name,
                    "status": upstream.probe["status"],
                    "latencySeconds": round(time.monotonic() - started, 4),
                }
            )
        )

    # ── selection ─────────────────────────────────────────────────────

    def _stale(self, upstream: Upstream, now: float) -> bool:
        """A mixed-mode serverless observation decays: without a fresh probe
        the endpoint's workers may have scaled away, and a stale `ok` must
        not keep advertising ready capacity."""
        return (
            self.config.mixed
            and upstream.transport == "runpod-serverless"
            and now - upstream.probed_at > 3 * self.config.probe_interval
        )

    def candidates(self) -> tuple[list[Upstream], int]:
        """(traffic order, saturated-ready count). Traffic order: eligible
        only (never standby, withdrawn, quarantined, unhealthy or stale) AND
        with free measured headroom, fewest in flight first; cooldown last.
        A ready upstream whose headroom is spent is counted, not selected —
        ready is never infinite capacity."""
        now = time.monotonic()
        with self.lock:
            ready = [
                u
                for u in self.upstreams.values()
                if u.eligibility(now) in ("eligible", "cooldown") and not self._stale(u, now)
            ]
            pool = [u for u in ready if (h := u.headroom(now)) is None or h > 0]
            saturated = len(ready) - len(pool)
            return (
                # At equal load the warm Pod baseline is preferred; overflow
                # absorbs what the baseline cannot take, never the reverse.
                sorted(
                    pool,
                    key=lambda u: (
                        u.down_until > now,
                        u.effective_inflight(now),
                        u.transport != "pod",
                        u.name,
                    ),
                ),
                saturated,
            )

    def record(self, upstream: Upstream, ok: bool) -> None:
        with self.lock:
            if ok:
                upstream.consecutive_failures = 0
                upstream.down_until = 0.0
            else:
                upstream.consecutive_failures += 1
                if upstream.consecutive_failures >= self.config.failure_threshold:
                    upstream.down_until = time.monotonic() + self.config.cooldown

    def quarantine(self, upstream: Upstream, reason: str) -> None:
        with self.lock:
            upstream.quarantine = reason
            upstream.quarantine_sticky = True
        logger.info(
            json.dumps({"event": "quarantined", "upstream": upstream.name, "reason": reason})
        )

    # ── aggregate health ──────────────────────────────────────────────

    def healthz(self, *, refresh: bool = True) -> tuple[int, dict[str, Any]]:
        if refresh and not self.config.serverless:
            self.probe_all()
        now = time.monotonic()
        report: dict[str, dict[str, Any]] = {}
        eligible: list[Upstream] = []
        healthy_digests: set[str] = set()
        with self.lock:
            for name, upstream in sorted(self.upstreams.items()):
                eligibility = upstream.eligibility(now)
                if (
                    self.config.serverless
                    and now - upstream.probed_at >= self.config.probe_interval
                ):
                    eligibility = "unverified-idle"
                elif eligibility == "eligible" and self._stale(upstream, now):
                    eligibility = "stale-observation"
                identity = upstream.probe.get("identity") or {}
                if upstream.probe.get("status") in ("ok", "quarantined") and identity.get(
                    "artifactDigest"
                ):
                    healthy_digests.add(str(identity["artifactDigest"]))
                upstream.effective_inflight(now)  # prune lapsed abandon leases
                report[name] = {
                    "status": upstream.probe.get("status", "unprobed"),
                    "eligibility": eligibility,
                    "phase": upstream.phase(now),
                    "transport": upstream.transport,
                    "activation": upstream.activation,
                    "admission": upstream.admission,
                    "inflight": upstream.inflight,
                    "abandonedLeases": len(upstream.abandoned),
                    "maxInflight": upstream.max_inflight or None,
                    "headroom": upstream.headroom(now),
                    "reason": upstream.probe.get("reason"),
                    "identity": identity,
                    **(
                        {"observationAgeSeconds": max(0.0, now - upstream.probed_at)}
                        if upstream.transport == "runpod-serverless" and upstream.probed_at
                        else {}
                    ),
                }
                if eligibility in ("eligible", "cooldown"):
                    eligible.append(upstream)
        configured = len(self.upstreams)
        if eligible:
            status = STATUS_OK if len(eligible) >= 2 or configured == 1 else STATUS_DEGRADED
        elif len(healthy_digests) >= 2:
            status = STATUS_MIXED
        else:
            status = STATUS_NO_CAPACITY
        aggregate: dict[str, str | None] = {
            field: (self.expected.get(field) if eligible else None) for field, _v in IDENTITY_FIELDS
        }
        dto: dict[str, Any] = {
            "status": status,
            **aggregate,
            "readiness": {"ready": status in SERVING_STATUSES},
            "expected": dict(self.expected),
            "eligible": len(eligible),
            "configured": configured,
            "mixedArtifacts": len(healthy_digests) > 1,
            "upstreams": report,
        }
        return (200 if status in SERVING_STATUSES else 503), dto

    # ── admin ─────────────────────────────────────────────────────────

    def admin(self, name: str, action: str) -> tuple[int, dict[str, Any]]:
        upstream = self.upstreams.get(name)
        if upstream is None or action not in ("drain", "resume", "activate", "standby"):
            return 404, {"error": "not_found"}
        if action in ("activate", "standby"):
            # The activation lane exists for serverless upstreams only: it is
            # how the out-of-band scaling authority consents to probing (and
            # thus billing) an endpoint whose workers it actually started.
            if upstream.transport != "runpod-serverless" or not self.config.mixed:
                return 409, {"error": "not-a-mixed-serverless-upstream", "upstream": name}
            with self.lock:
                upstream.activation = "active" if action == "activate" else "standby"
                if action == "standby":
                    # Forget the last observation: a re-activation must prove
                    # readiness afresh before any traffic.
                    upstream.probe = {"status": "unprobed"}
                    upstream.probed_at = 0.0
                activation = upstream.activation
                inflight = upstream.inflight
            logger.info(
                json.dumps({"event": "activation", "upstream": name, "activation": activation})
            )
            return 200, {"upstream": name, "activation": activation, "inflight": inflight}
        with self.lock:
            upstream.admission = "withdrawn" if action == "drain" else "open"
            if action == "resume":
                # An operator resume is the one path out of a sticky
                # (response-identity) quarantine; the next probe re-decides.
                upstream.quarantine_sticky = False
                upstream.quarantine = None
            inflight = upstream.inflight
            admission = upstream.admission
            phase = upstream.phase(time.monotonic())
        logger.info(json.dumps({"event": "admission", "upstream": name, "admission": admission}))
        return 200, {"upstream": name, "admission": admission, "inflight": inflight, "phase": phase}

    # ── auth ──────────────────────────────────────────────────────────

    def inbound_authorized(self, headers: Any) -> bool:
        if not self.config.inbound_tokens:
            return True
        presented = headers.get(TOKEN_HEADER, "")
        return any(hmac.compare_digest(presented, t) for t in self.config.inbound_tokens)

    def admin_authorized(self, headers: Any) -> bool:
        presented = headers.get(ADMIN_TOKEN_HEADER, "")
        return any(hmac.compare_digest(presented, t) for t in self.config.admin_tokens)


BALANCER: Balancer | None = None


def _forward_headers(headers: Any, remaining_ms: int | None) -> dict[str, str]:
    out: dict[str, str] = {}
    request_id = str(headers.get(REQUEST_ID_HEADER, "") or "")[:128]
    if request_id and re.match(r"^[A-Za-z0-9._:-]+$", request_id):
        out[REQUEST_ID_HEADER] = request_id
    if remaining_ms is not None:
        out[DEADLINE_HEADER] = str(max(1, remaining_ms))
    return out


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *_args: Any) -> None:  # request lines never reach the log
        pass

    @property
    def balancer(self) -> Balancer:
        assert BALANCER is not None  # set by main() before serving
        return BALANCER

    def _reply(
        self, status: int, payload: bytes | dict[str, Any], *, retry_after: int | None = None
    ) -> bool:
        data = payload if isinstance(payload, bytes) else json.dumps(payload).encode("utf-8")
        try:
            self.send_response(status)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(data)))
            if retry_after is not None:
                self.send_header("retry-after", str(retry_after))
            self.end_headers()
            self.wfile.write(data)
            return True
        except (BrokenPipeError, ConnectionResetError, OSError):
            self.balancer.count("cancelled")
            self.close_connection = True
            return False

    def _path(self) -> str:
        return self.path.split("?", 1)[0]

    def _replica_route(self) -> tuple[Upstream, str] | None:
        if self.balancer.config.serverless:
            return None
        parts = self._path().split("/")
        if len(parts) >= 4 and parts[1] == "replica" and parts[2] in self.balancer.upstreams:
            return self.balancer.upstreams[parts[2]], "/" + "/".join(parts[3:])
        return None

    def _admin_route(self) -> tuple[str, str] | None:
        parts = self._path().split("/")
        if len(parts) == 5 and parts[1] == "admin" and parts[2] == "upstreams":
            return parts[3], parts[4]
        return None

    def _deadline(self) -> tuple[float, float | None]:
        """(started, deadline_at|None) from the caller's relative budget."""
        started = time.monotonic()
        raw = str(self.headers.get(DEADLINE_HEADER, "")).strip()
        if raw.isdigit() and int(raw) > 0:
            return started, started + int(raw) / 1000.0
        return started, None

    # ── GET ───────────────────────────────────────────────────────────

    def do_GET(self) -> None:
        path = self._path()
        if path == "/ping":  # liveness — never depends on RunPod
            self._reply(200, {"status": "ok"})
            return
        if path == "/healthz":
            status, dto = self.balancer.healthz()
            self._reply(status, dto, retry_after=5 if status != 200 else None)
            return
        replica = self._replica_route()
        if replica is not None:
            if not self.balancer.inbound_authorized(self.headers):
                self._reply(401, {"error": "unauthorized"})
                return
            upstream, sub = replica
            if sub != "/healthz":
                self._reply(404, {"error": "not_found"})
                return
            try:
                status, payload = self.balancer.request(
                    upstream, "GET", sub, None, self.balancer.config.probe_timeout
                )
                self._reply(status, payload)
            except (UpstreamTimeout, OSError, http.client.HTTPException) as exc:
                self._reply(502, {"error": "backend_error", "reason": type(exc).__name__})
            except ClientGone:
                self.balancer.count("cancelled")
            return
        self._reply(404, {"error": "not_found"})

    # ── POST ──────────────────────────────────────────────────────────

    def do_POST(self) -> None:
        admin = self._admin_route()
        if admin is not None:
            if not self.balancer.config.admin_tokens:
                self._reply(
                    404, {"error": "not_found"}
                )  # admin routes do not exist without a token
                return
            if not self.balancer.admin_authorized(self.headers):
                self._reply(401, {"error": "unauthorized"})
                return
            status, dto = self.balancer.admin(*admin)
            self._reply(status, dto)
            return
        replica = self._replica_route()
        path = self._path()
        if replica is None and path not in _TRAFFIC_PATHS:
            self._reply(404, {"error": "not_found"})
            return
        if replica is not None and replica[1] not in _TRAFFIC_PATHS:
            self._reply(404, {"error": "not_found"})
            return
        if not self.balancer.inbound_authorized(self.headers):
            self.close_connection = True
            self._reply(401, {"error": "unauthorized"})
            return
        try:
            length = int(self.headers.get("content-length") or 0)
        except ValueError:
            self.close_connection = True
            self._reply(400, {"error": "invalid-content-length"})
            return
        if length <= 0 or length > self.balancer.config.max_body_bytes:
            self.close_connection = True
            self._reply(413, {"error": "body-size"})
            return
        deadline_at = None
        if self.balancer.config.serverless:
            started, caller_deadline = self._deadline()
            deadline_at = min(
                caller_deadline or float("inf"), started + self.balancer.config.forward_timeout
            )
        if deadline_at is None:
            body = self.rfile.read(length)
        else:
            chunks: list[bytes] = []
            received = 0
            previous_timeout = self.connection.gettimeout()
            try:
                while received < length:
                    remaining = deadline_at - time.monotonic()
                    if remaining <= 0:
                        raise TimeoutError
                    self.connection.settimeout(remaining)
                    chunk = self.rfile.read1(min(65536, length - received))
                    if not chunk:
                        self.close_connection = True
                        self._reply(400, {"error": "incomplete-body"})
                        return
                    chunks.append(chunk)
                    received += len(chunk)
            except TimeoutError:
                self.close_connection = True
                self.balancer.count("deadline")
                self._reply(504, {"error": "deadline-exceeded"})
                return
            except OSError:
                self.close_connection = True
                self.balancer.count("cancelled")
                return
            finally:
                self.connection.settimeout(previous_timeout)
            body = b"".join(chunks)
        if self.balancer.config.serverless:
            try:
                payload = json.loads(body)
            except ValueError:
                self._reply(422, {"error": "invalid-json"})
                return
            if (
                path != "/invoke"
                or not isinstance(payload, dict)
                or payload.get("trafficDataClass") != "synthetic"
            ):
                self._reply(403, {"error": "serverless-qualification-synthetic-only"})
                return
        self._bounded(body, replica, deadline_at=deadline_at)

    def _bounded(
        self,
        body: bytes,
        replica: tuple[Upstream, str] | None,
        *,
        deadline_at: float | None = None,
    ) -> None:
        balancer = self.balancer
        if not balancer._queue_slots.acquire(blocking=False):
            balancer.count("refused_queue_full")
            self._reply(503, {"error": "queue-full"}, retry_after=2)
            return
        try:
            wait = balancer.config.max_queue_wait
            if deadline_at is not None:
                wait = max(0.0, min(wait, deadline_at - time.monotonic()))
            admitted = balancer._concurrency.acquire(timeout=wait)
        finally:
            balancer._queue_slots.release()
        if not admitted:
            if deadline_at is not None and time.monotonic() >= deadline_at:
                balancer.count("deadline")
                self._reply(504, {"error": "deadline-exceeded"})
                return
            balancer.count("refused_queue_wait")
            self._reply(503, {"error": "queue-wait"}, retry_after=5)
            return
        try:
            if replica is not None:
                upstream, path = replica
                self._proxy_one(upstream, path, body, direct=True)
                return
            self._route(body, deadline_at=deadline_at)
        finally:
            balancer._concurrency.release()

    def _route(self, body: bytes, *, deadline_at: float | None = None) -> None:
        balancer = self.balancer
        _started, caller_deadline = self._deadline()
        if deadline_at is None:
            deadline_at = caller_deadline
        if balancer.config.serverless:
            deadline_at = min(
                deadline_at or float("inf"), _started + balancer.config.forward_timeout
            )
            balancer.warm_for_request(deadline_at, self.connection)
            if _client_disconnected(self.connection):
                balancer.count("cancelled")
                self.close_connection = True
                return
            if time.monotonic() >= deadline_at:
                balancer.count("deadline")
                self._reply(504, {"error": "deadline-exceeded"})
                return
        candidates, saturated = balancer.candidates()
        if not candidates and not saturated and not balancer.config.serverless:
            # Nothing verified yet (cold start) or everything quarantined /
            # withdrawn: one synchronous probe pass, then decide honestly.
            balancer.probe_all()
            candidates, saturated = balancer.candidates()
        if not candidates:
            if saturated:
                # Ready capacity exists but its measured headroom is spent:
                # an honest bounded busy, never a queue into a cold start.
                balancer.count("refused_no_headroom")
                self._reply(
                    503,
                    {"error": "backend_error", "reason": "no-headroom", "saturated": saturated},
                    retry_after=1,
                )
                return
            _status, dto = balancer.healthz(refresh=False)
            balancer.count("refused_no_capacity")
            self._reply(
                503,
                {
                    "error": "backend_error",
                    "reason": dto["status"],
                    "eligible": 0,
                    "configured": dto["configured"],
                },
                retry_after=5,
            )
            return
        # Try each eligible upstream at most once, best-ranked first.
        for upstream in candidates:
            if deadline_at is not None and time.monotonic() >= deadline_at:
                balancer.count("deadline")
                self._reply(504, {"error": "deadline-exceeded"})
                return
            if self._proxy_one(upstream, self._path(), body, deadline_at=deadline_at):
                return
        self._reply(502, {"error": "backend_error", "reason": "all-upstreams-failed"})

    def _proxy_one(
        self,
        upstream: Upstream,
        path: str,
        body: bytes,
        *,
        direct: bool = False,
        deadline_at: float | None = None,
    ) -> bool:
        """Forward once. True = a response was sent (or the client is gone);
        False = the upstream failed with nothing sent, so the caller may try
        the next one. In ``direct`` mode (a /replica route) failures ARE sent
        — an operator wants the replica's true failure, not a failover."""
        balancer = self.balancer
        remaining_ms: int | None = None
        timeout = balancer.config.forward_timeout
        if deadline_at is not None:
            remaining = deadline_at - time.monotonic()
            remaining_ms = int(remaining * 1000)
            timeout = max(0.05, min(timeout, remaining))
        elif direct:
            raw = str(self.headers.get(DEADLINE_HEADER, "")).strip()
            if raw.isdigit() and int(raw) > 0:
                remaining_ms = int(raw)
                timeout = min(timeout, int(raw) / 1000.0)
        with balancer.lock:
            upstream.inflight += 1
        started = time.monotonic()
        outcome: int | str = "unknown"
        sent = False
        abandoned = False
        try:
            status, payload = balancer.request(
                upstream,
                "POST",
                path,
                body,
                timeout,
                _forward_headers(self.headers, remaining_ms),
                self.connection,
            )
            outcome = status
            if status == 200:
                try:
                    decoded = json.loads(payload)
                except ValueError:
                    decoded = None
                issues = balancer.response_identity_issues(decoded, upstream)
                if issues:
                    balancer.quarantine(upstream, "response-identity:" + ";".join(issues))
                    balancer.record(upstream, False)
                    outcome = "identity-refused"
                    if direct:
                        sent = self._reply(
                            502,
                            {
                                "error": "backend_error",
                                "reason": "identity-mismatch",
                                "issues": issues,
                            },
                        )
                    return sent
                balancer.record(upstream, True)
                sent = self._reply(200, payload)
            elif status < 500:
                # The caller's error (422 bad prompt…) — passthrough, no retry.
                balancer.record(upstream, True)
                sent = self._reply(status, payload or b'{"error": "invalid_request"}')
            else:
                balancer.record(upstream, False)
                if direct:
                    sent = self._reply(status, payload or b'{"error": "backend_error"}')
        except ClientGone:
            balancer.count("cancelled")
            outcome = "cancelled"
            abandoned = True  # the runtime may still be generating
            self.close_connection = True
            sent = True  # the caller is gone: nothing to fail over for
        except UpstreamTimeout:
            balancer.record(upstream, False)
            outcome = "timeout"
            abandoned = True  # completion unknown: the slot stays leased
            if deadline_at is not None and time.monotonic() >= deadline_at - 0.05:
                balancer.count("deadline")
                sent = self._reply(504, {"error": "deadline-exceeded", "upstream": upstream.name})
            elif direct:
                sent = self._reply(504, {"error": "deadline-exceeded", "upstream": upstream.name})
        except (OSError, http.client.HTTPException) as exc:
            balancer.record(upstream, False)
            outcome = type(exc).__name__
            if direct:
                sent = self._reply(
                    502, {"error": "backend_error", "reason": "upstream-unreachable"}
                )
        finally:
            with balancer.lock:
                upstream.inflight -= 1
                if abandoned:
                    # Conservative lease: an abandoned/unknown-outcome forward
                    # may still occupy the runtime, so its headroom slot is
                    # held until the grace lapses — never resold immediately.
                    upstream.abandoned.append(time.monotonic() + balancer.config.abandon_grace)
        if abandoned:
            balancer.count("abandoned_lease")
        logger.info(
            json.dumps(
                {
                    "event": "forward",
                    "upstream": upstream.name,
                    "outcome": outcome,
                    "direct": direct,
                    "latencySeconds": round(time.monotonic() - started, 4),
                }
            )
        )
        return sent


def main() -> int:
    global BALANCER  # noqa: PLW0603 — one process, one balancer
    config = Config(dict(os.environ))
    if "--self-check" in sys.argv:
        print(
            json.dumps(
                {"selfCheck": "ok" if not config.issues else "refused", "issues": config.issues}
            )
        )
        return 0 if not config.issues else 2
    if config.issues:
        logger.error(json.dumps({"event": "refusing-to-start", "issues": config.issues}))
        return 2
    BALANCER = Balancer(config)
    server = ThreadingHTTPServer(("0.0.0.0", config.port), Handler)  # cluster-internal service port
    server.daemon_threads = True
    BALANCER.start_prober()
    logger.info(
        json.dumps(
            {
                "event": "balancer-serving",
                "port": config.port,
                "mode": "runpod-serverless"
                if config.serverless
                else ("mixed" if config.mixed else "pods"),
                "upstreams": sorted(config.upstreams),
                "transports": {u.name: u.transport for u in config.upstreams.values()},
                "expected": {k: v for k, v in config.expected.items() if k != "artifactDigest"}
                | {"artifactDigest": config.expected.get("artifactDigest")},
                "inboundAuth": bool(config.inbound_tokens),
                "adminRoutes": bool(config.admin_tokens),
                "clientTls": bool(config.client_cert),
                "failureThreshold": config.failure_threshold,
                "cooldownSeconds": config.cooldown,
            }
        )
    )
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        BALANCER._stop.set()
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
