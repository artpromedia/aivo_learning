"""Hetzner → RunPod network bridge helpers (C09).

RunPod's private networking (global networking / internal DNS) connects
same-account Pods to each other. It does NOT give the Hetzner application
cluster a route to a Pod, and neither do UDP/WireGuard (unsupported in
the documented Pod environment), Kubernetes projected service-account
tokens (they authenticate to the cluster's API server, not to a Pod) or
NetworkPolicy (it shapes traffic inside the cluster; the Pod is outside
it). The SUPPORTED bridge is therefore an ordinary authenticated TCP/TLS
hop from the in-cluster balancer to the Pod's ingress:

  * the RunPod HTTP proxy hostname ``https://<podId>-<port>.proxy.runpod.net``
    (TLS terminated by RunPod's proxy, the ingress token header as the
    credential), or
  * a Pod public TCP port with TLS terminated by the ingress itself
    (``AIVO_RUNTIME_TLS_CERT_FILE`` / ``_KEY_FILE``, optional client CA for
    mutual TLS).

Both hops are authenticated by the ``x-aivo-runtime-token`` header (or a
verified client certificate), never by a secret in the URL path.

This module holds the shared, read-only probes both halves use:
``verify_bridge`` from the cluster side (DNS, TCP, TLS, ``/ping``,
``/healthz`` refused without the token and answered with it, identity
equal to the expected digest, raw ``/v1/*`` refused) and
``pod_side_binding`` from the Pod (the ingress bound as declared, the raw
engine port on loopback only). Output is a ``bridge-verification`` record
with names and statuses only — never a token, never an address the record
was not asked to name.

Stdlib only.
"""

from __future__ import annotations

import http.client
import json
import socket
import ssl
import time
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any
from urllib.parse import urlsplit

if TYPE_CHECKING:
    from runtime import smoke
else:
    import smoke

BRIDGE_RECORD_KIND = "aivo.bridge-verification/1"
RUNPOD_PROXY_SUFFIX = ".proxy.runpod.net"
DEFAULT_INGRESS_PORT = 9090
CLUSTER_SUFFIXES: tuple[str, ...] = (".svc", ".svc.cluster.local", ".local", "localhost")


def runpod_proxy_url(pod_id: str, port: int = DEFAULT_INGRESS_PORT) -> str:
    """The RunPod HTTP-proxy hostname for a Pod port (never a path secret)."""
    if not pod_id or any(c for c in pod_id if not (c.isalnum() or c in "-")):
        raise ValueError("pod id must be alphanumeric")
    return f"https://{pod_id}-{port}{RUNPOD_PROXY_SUFFIX}"


def is_cluster_host(host: str) -> bool:
    host = host.lower()
    return host in ("127.0.0.1", "::1") or any(
        host == s.lstrip(".") or host.endswith(s) for s in CLUSTER_SUFFIXES
    )


def endpoint_issues(url: str) -> list[str]:
    """Why a runtime endpoint URL is not an acceptable bridge target: only
    an origin (no path secret, no userinfo, no query), https off-cluster."""
    issues: list[str] = []
    parts = urlsplit(url)
    if parts.scheme not in ("http", "https"):
        issues.append(f"scheme-not-http:{parts.scheme or 'none'}")
    if not parts.hostname:
        issues.append("host-missing")
        return issues
    if parts.path not in ("", "/"):
        issues.append("path-secret-refused: an upstream is an origin, never a path")
    if parts.query or parts.fragment:
        issues.append("query-refused")
    if parts.username or parts.password:
        issues.append("userinfo-refused")
    if parts.scheme == "http" and not is_cluster_host(parts.hostname):
        issues.append(f"https-required-off-cluster:{parts.hostname}")
    return issues


@dataclass(frozen=True)
class BridgeTarget:
    """One ingress as seen from the cluster. ``token`` is used, never
    recorded."""

    url: str
    expected_artifact_digest: str
    expected_model_id: str = ""
    expected_model_version: str = ""
    expected_stage: str = ""
    expected_bundle_digest: str = ""
    token: str = ""
    ca_file: str = ""
    client_cert_file: str = ""
    client_key_file: str = ""
    timeout_seconds: float = 5.0

    @property
    def host(self) -> str:
        return urlsplit(self.url).hostname or ""

    @property
    def port(self) -> int:
        parts = urlsplit(self.url)
        return parts.port or (443 if parts.scheme == "https" else 80)

    @property
    def scheme(self) -> str:
        return urlsplit(self.url).scheme


def _check(name: str, status: str, detail: str) -> dict[str, str]:
    return {"check": name, "status": status, "detail": detail}


def probe_dns(host: str) -> tuple[str, str]:
    try:
        infos = socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        return "blocked_real_env", f"dns-failure:{exc.errno}"
    families = sorted({("v6" if fam == socket.AF_INET6 else "v4") for fam, *_rest in infos})
    return ("pass" if infos else "blocked_real_env"), f"resolved:{len(infos)}:{','.join(families)}"


def probe_tcp(host: str, port: int, timeout: float = 5.0) -> tuple[str, str]:
    outcome = smoke.tcp_connect_outcome(host, port, timeout)
    return ("pass" if outcome == "connected" else "blocked_real_env"), f"tcp:{outcome}"


def probe_tls(
    host: str,
    port: int,
    *,
    ca_file: str = "",
    client_cert_file: str = "",
    client_key_file: str = "",
    timeout: float = 5.0,
) -> tuple[str, str]:
    """The certificate chain verifies against the CA store (system or the
    given CA), the SNI hostname matches, TLS >= 1.2."""
    context = ssl.create_default_context(cafile=ca_file or None)
    context.minimum_version = ssl.TLSVersion.TLSv1_2
    if client_cert_file:
        context.load_cert_chain(client_cert_file, client_key_file or None)
    try:
        with (
            socket.create_connection((host, port), timeout=timeout) as raw,
            context.wrap_socket(raw, server_hostname=host) as tls,
        ):
            cert = tls.getpeercert() or {}
            version = tls.version() or "unknown"
    except ssl.SSLCertVerificationError as exc:
        return "fail", f"tls-verify-failed:{exc.verify_code}"
    except ssl.SSLError as exc:
        return "fail", f"tls-error:{exc.reason or type(exc).__name__}"
    except OSError as exc:
        return "blocked_real_env", f"tls-connect:{type(exc).__name__}"
    not_after = cert.get("notAfter")
    days = ""
    if isinstance(not_after, str):
        try:
            expires = ssl.cert_time_to_seconds(not_after)
            days = f";expires-in-days:{int((expires - time.time()) // 86400)}"
        except ValueError:
            days = ""
    return "pass", f"tls:{version}{days}"


def _http(target: BridgeTarget, path: str, *, with_token: bool) -> tuple[int, Any, str]:
    headers = {"accept": "application/json", smoke.REQUEST_ID_HEADER: "bridge-verify"}
    if with_token and target.token:
        headers[smoke.TOKEN_HEADER] = target.token
    conn: http.client.HTTPConnection
    if target.scheme == "https":
        context = ssl.create_default_context(cafile=target.ca_file or None)
        if target.client_cert_file:
            context.load_cert_chain(target.client_cert_file, target.client_key_file or None)
        conn = http.client.HTTPSConnection(
            target.host, target.port, timeout=target.timeout_seconds, context=context
        )
    else:
        conn = http.client.HTTPConnection(target.host, target.port, timeout=target.timeout_seconds)
    try:
        conn.request("GET", path, headers=headers)
        response = conn.getresponse()
        raw = response.read()
    except (OSError, http.client.HTTPException) as exc:
        return 0, None, f"transport:{type(exc).__name__}"
    finally:
        conn.close()
    try:
        return response.status, (json.loads(raw) if raw else None), ""
    except ValueError:
        return response.status, None, "non-json"


def identity_issues(target: BridgeTarget, dto: Any) -> list[str]:
    """The healthz DTO must name the expected identity exactly."""
    if not isinstance(dto, dict):
        return ["healthz-not-an-object"]
    issues: list[str] = []
    expectations = [
        ("artifactDigest", target.expected_artifact_digest),
        ("modelId", target.expected_model_id),
        ("modelVersion", target.expected_model_version),
        ("stage", target.expected_stage),
        ("bundleDigest", target.expected_bundle_digest),
    ]
    for key, expected in expectations:
        if not expected:
            continue
        if dto.get(key) != expected:
            issues.append(f"{key}-mismatch")
    readiness = dto.get("readiness")
    if isinstance(readiness, dict) and readiness.get("ready") is not True:
        issues.append("not-ready")
    return issues


def verify_bridge(target: BridgeTarget) -> dict[str, Any]:
    """The cluster-side half: read-only probes, names/status only."""
    checks: list[dict[str, str]] = []
    for issue in endpoint_issues(target.url):
        checks.append(_check("endpoint-shape", "fail", issue))
    if not target.token and not target.client_cert_file:
        checks.append(
            _check(
                "credential-present",
                "blocked_real_env",
                "no token env resolved and no client certificate",
            )
        )
    else:
        checks.append(
            _check("credential-present", "pass", "token" if target.token else "client-certificate")
        )
    status, detail = probe_dns(target.host)
    checks.append(_check("dns-resolves", status, detail))
    reachable = status == "pass"
    if reachable:
        status, detail = probe_tcp(target.host, target.port, target.timeout_seconds)
        checks.append(_check("tcp-connects", status, detail))
        reachable = status == "pass"
    if reachable and target.scheme == "https":
        status, detail = probe_tls(
            target.host,
            target.port,
            ca_file=target.ca_file,
            client_cert_file=target.client_cert_file,
            client_key_file=target.client_key_file,
            timeout=target.timeout_seconds,
        )
        checks.append(_check("tls-verifies", status, detail))
        reachable = status == "pass"
    if reachable:
        code, _body, detail = _http(target, "/ping", with_token=False)
        checks.append(
            _check(
                "ping-200",
                "pass" if code == 200 else "fail",
                f"http-{code}{(':' + detail) if detail else ''}",
            )
        )
        code, _body, detail = _http(target, "/healthz", with_token=False)
        if code in (401, 403):
            checks.append(_check("healthz-without-token-refused", "pass", f"http-{code}"))
        elif code == 0:
            checks.append(_check("healthz-without-token-refused", "blocked_real_env", detail))
        else:
            checks.append(
                _check(
                    "healthz-without-token-refused",
                    "fail",
                    f"http-{code}: unauthenticated identity served",
                )
            )
        code, body, detail = _http(target, "/healthz", with_token=True)
        if code == 200:
            checks.append(_check("healthz-with-token-200", "pass", "http-200"))
            issues = identity_issues(target, body)
            checks.append(
                _check(
                    "identity-matches",
                    "pass" if not issues else "fail",
                    "exact" if not issues else ";".join(issues),
                )
            )
        elif code == 503 and isinstance(body, dict):
            checks.append(
                _check(
                    "healthz-with-token-200",
                    "fail",
                    "http-503:" + str(body.get("status") or "not-ready"),
                )
            )
            issues = identity_issues(target, body)
            checks.append(
                _check(
                    "identity-matches",
                    "fail" if issues else "pass",
                    ";".join(issues) or "exact-but-not-ready",
                )
            )
        else:
            checks.append(
                _check(
                    "healthz-with-token-200",
                    "fail" if code else "blocked_real_env",
                    f"http-{code}{(':' + detail) if detail else ''}",
                )
            )
        code, _body, detail = _http(target, "/v1/models", with_token=True)
        checks.append(
            _check(
                "raw-path-refused",
                "pass"
                if code in (404, 401, 403)
                else ("blocked_real_env" if code == 0 else "fail"),
                f"http-{code}",
            )
        )
    return _record(
        "cluster-side", {"host": target.host, "port": target.port, "scheme": target.scheme}, checks
    )


def pod_side_binding(
    ingress_port: int, raw_port: int, *, expect_public_ingress: bool = True
) -> dict[str, Any]:
    """The Pod-side half: the ingress listens on the declared port on a
    non-loopback interface (when it is the public ingress) and the raw
    engine port on loopback only."""
    checks: list[dict[str, str]] = []
    listeners = smoke.listeners_on_port(ingress_port)
    if listeners is None:
        checks.append(
            _check(
                "ingress-bound-as-declared",
                "blocked_real_env",
                "cannot enumerate listeners on this host",
            )
        )
    elif not listeners:
        checks.append(
            _check("ingress-bound-as-declared", "fail", f"nothing listens on {ingress_port}")
        )
    else:
        public = [a for a in listeners if not (a == "::1" or a.startswith("127."))]
        if expect_public_ingress and not public:
            checks.append(
                _check(
                    "ingress-bound-as-declared",
                    "fail",
                    f"port {ingress_port} bound on loopback only",
                )
            )
        else:
            checks.append(
                _check(
                    "ingress-bound-as-declared",
                    "pass",
                    f"port {ingress_port} bound:{len(listeners)}",
                )
            )
    raw = smoke.listeners_on_port(raw_port)
    if raw is None:
        checks.append(
            _check(
                "raw-port-loopback-only",
                "blocked_real_env",
                "cannot enumerate listeners on this host",
            )
        )
    else:
        exposed = [a for a in raw if not (a == "::1" or a.startswith("127."))]
        checks.append(
            _check(
                "raw-port-loopback-only",
                "fail" if exposed else "pass",
                f"port {raw_port} non-loopback listeners:{len(exposed)}",
            )
        )
    return _record("pod-side", {"ingressPort": ingress_port, "rawPort": raw_port}, checks)


def _record(side: str, target: dict[str, Any], checks: list[dict[str, str]]) -> dict[str, Any]:
    statuses = {c["status"] for c in checks}
    if "fail" in statuses:
        overall = "fail"
    elif "blocked_real_env" in statuses:
        overall = "blocked_real_env"
    else:
        overall = "pass"
    return {
        "kind": BRIDGE_RECORD_KIND,
        "side": side,
        "checkedAt": datetime.now(UTC).isoformat(),
        "target": target,
        "checks": checks,
        "status": overall,
    }
