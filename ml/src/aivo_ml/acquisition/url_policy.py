"""URL / network policy for corpus acquisition (CC-24) — default-deny.

Python twin of ``packages/curriculum-sync/src/net/{ip-policy,safe-fetch}.ts``
(the SSRF-hardened authority fetcher the curriculum connectors already
use). Everything a corpus fetch may do is bounded by a :class:`NetworkPolicy`
that the SIGNED acquisition plan carries per source:

  * exact scheme / host (optional ``:port``) / path-prefix / method /
    content-type allowlists — no wildcards, ever;
  * EVERY DNS answer of EVERY hop is screened against the address policy
    (loopback, link-local incl. every cloud metadata endpoint, RFC1918,
    carrier-grade NAT, reserved / test / benchmark / documentation ranges,
    multicast, broadcast, IPv6 unique-local, and the IPv4-mapped / NAT64
    embeddings of all of the above) — ONE blocked answer fails the fetch;
  * DNS rebinding is prevented structurally: the socket connects to the
    exact screened address while the ``Host`` header and TLS SNI /
    certificate check stay on the hostname (:class:`PinnedHTTPSConnection`);
  * every redirect target is re-validated from scratch (scheme, host,
    path, DNS) with a bounded hop count; the credential header (injected
    by environment-variable NAME, never by value) is stripped the moment a
    redirect leaves the original host;
  * connect / read / total timeouts; the body is streamed through an
    incremental sha256 with the byte cap enforced BEFORE each chunk is
    written; ``Accept-Encoding: identity`` is requested and any other
    ``Content-Encoding`` is refused rather than transparently decoded (a
    compressed transport would defeat the byte cap — archive FILES are
    inspected separately by :mod:`archive_guard`);
  * path safety: percent-decoded segments may not contain ``..``, ``.``,
    empty segments, backslashes, NUL or control characters;
  * failures leave as a typed, REDACTED :class:`UrlRefused` — its ``meta``
    never carries header values, query strings or bodies.

The fixture seam (:class:`FixtureOverrides`: plain-http fixture servers on
explicitly allowed loopback addresses, a resolver stub) is REFUSED when the
environment looks like production or staging — the relaxed posture cannot
exist there.

Stdlib-only.
"""

from __future__ import annotations

import hashlib
import ipaddress
import logging
import os
import re
import socket
import ssl
import threading
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from http.client import HTTPConnection, HTTPResponse, HTTPSConnection
from typing import Any, BinaryIO
from urllib.parse import unquote, urlsplit, urlunsplit

logger = logging.getLogger("aivo_ml.acquisition.url_policy")

URL_POLICY_VERSION = "1.1.0"

DEFAULT_USER_AGENT = "AIVO-corpus-acquisition/2.0 (rights-gated; plan-bound)"
DEFAULT_CONNECT_TIMEOUT_S = 10.0
DEFAULT_READ_TIMEOUT_S = 60.0
DEFAULT_TOTAL_TIMEOUT_S = 600.0
DEFAULT_MAX_REDIRECTS = 3
STREAM_CHUNK_BYTES = 64 * 1024

#: Redirect statuses we follow (re-validating every hop). 307/308 keep the
#: method; everything else is only followed for GET.
REDIRECT_STATUSES: frozenset[int] = frozenset({301, 302, 303, 307, 308})
#: Transient statuses a bounded retry may repeat.
RETRYABLE_STATUSES: frozenset[int] = frozenset({408, 425, 429, 500, 502, 503, 504})
#: Cap on an honoured ``Retry-After`` (seconds) — a hostile server cannot
#: park the run indefinitely.
MAX_RETRY_AFTER_S = 120.0

#: Response headers copied into the receipt for reproducibility. Nothing
#: else leaves the response — no cookies, no ``Server``, no auth echoes.
REPRODUCIBILITY_HEADERS: tuple[str, ...] = (
    "date",
    "content-type",
    "content-length",
    "etag",
    "last-modified",
    "cache-control",
    "expires",
    "content-encoding",
    "content-disposition",
    "vary",
    "age",
)

URL_REFUSAL_CODES: tuple[str, ...] = (
    "url_unparseable",
    "insecure_scheme",
    "credentials_in_url",
    "host_not_allowlisted",
    "path_traversal",
    "path_not_allowlisted",
    "method_not_allowlisted",
    "dns_resolution_failed",
    "private_address_blocked",
    "connect_timeout",
    "response_timeout",
    "too_many_redirects",
    "redirect_invalid",
    "http_status",
    "media_type_mismatch",
    "body_too_large",
    "unsupported_content_encoding",
    "connection_error",
    "cancelled",
    "not_modified",
    "fixture_overrides_forbidden",
    "auth_env_missing",
)

_HOST_RE = re.compile(
    r"^(?=.{1,253}$)[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$"
)
_CONTROL_RE = re.compile(r"[\x00-\x1f\x7f]")


# ── Address policy (twin of ip-policy.ts) ────────────────────────────

_V4_RANGES: tuple[tuple[str, str], ...] = (
    ("0.0.0.0/8", "this-network"),
    ("10.0.0.0/8", "rfc1918-private"),
    ("100.64.0.0/10", "carrier-grade-nat"),
    ("127.0.0.0/8", "loopback"),
    ("169.254.0.0/16", "link-local"),
    ("172.16.0.0/12", "rfc1918-private"),
    ("192.0.0.0/24", "ietf-protocol-assignments"),
    ("192.0.2.0/24", "test-net"),
    ("192.88.99.0/24", "6to4-relay-deprecated"),
    ("192.168.0.0/16", "rfc1918-private"),
    ("198.18.0.0/15", "benchmarking"),
    ("198.51.100.0/24", "test-net"),
    ("203.0.113.0/24", "test-net"),
    ("224.0.0.0/4", "multicast"),
    ("240.0.0.0/4", "reserved"),
    ("255.255.255.255/32", "broadcast"),
)
_V6_RANGES: tuple[tuple[str, str], ...] = (
    ("::/128", "unspecified"),
    ("::1/128", "loopback"),
    ("64:ff9b:1::/48", "nat64-local"),
    ("100::/64", "discard"),
    ("2001:db8::/32", "documentation"),
    ("2001::/32", "teredo"),
    ("2002::/16", "6to4"),
    ("fc00::/7", "unique-local"),
    ("fe80::/10", "link-local"),
    ("ff00::/8", "multicast"),
)
_V4_NETS = tuple((ipaddress.ip_network(cidr), label) for cidr, label in _V4_RANGES)
_V6_NETS = tuple((ipaddress.ip_network(cidr), label) for cidr, label in _V6_RANGES)
_NAT64_NET = ipaddress.ip_network("64:ff9b::/96")
_V4_COMPAT_NET = ipaddress.ip_network("::/96")
_BROADCAST_V4 = ipaddress.ip_address("255.255.255.255")


def _screen_v4(addr: ipaddress.IPv4Address) -> str | None:
    if addr == _BROADCAST_V4:
        return "broadcast"
    for net, label in _V4_NETS:
        if addr in net:
            return label
    return None


def check_address(raw: str) -> str | None:
    """The blocked-range label for ``raw``, or None when it is plain public
    unicast. Anything unparseable is BLOCKED ("unparseable-address") — the
    policy never guesses."""
    text = raw.strip()
    if "%" in text:  # scope id — never on a public address
        return "scoped-address"
    try:
        addr = ipaddress.ip_address(text)
    except ValueError:
        return "unparseable-address"
    if isinstance(addr, ipaddress.IPv4Address):
        return _screen_v4(addr)
    v6 = addr
    if v6.ipv4_mapped is not None:
        inner = _screen_v4(v6.ipv4_mapped)
        return f"v4-mapped:{inner}" if inner else None
    if v6 in _NAT64_NET:
        embedded = ipaddress.IPv4Address(int(v6) & 0xFFFFFFFF)
        inner = _screen_v4(embedded)
        return f"nat64:{inner}" if inner else None
    if (
        v6 in _V4_COMPAT_NET
        and v6 != ipaddress.IPv6Address("::")
        and v6 != ipaddress.IPv6Address("::1")
    ):
        return "v4-compatible-deprecated"
    for net, label in _V6_NETS:
        if v6 in net:
            return label
    return None


# ── Errors ───────────────────────────────────────────────────────────


class UrlRefused(RuntimeError):
    """Typed, REDACTED refusal. ``meta`` never holds header values, query
    strings, bodies or credentials — only hosts, codes and counts."""

    def __init__(
        self,
        code: str,
        meta: dict[str, Any] | None = None,
        retryable: bool = False,
        transferred: int = 0,
    ):
        if code not in URL_REFUSAL_CODES:
            raise ValueError(f"unknown refusal code {code!r}")
        self.code = code
        self.meta = dict(meta or {})
        self.retryable = retryable
        #: Body bytes ACCEPTED into the sink before the refusal (never more
        #: than the cap): what a byte budget must charge for a refused stream.
        self.transferred = transferred
        detail = ",".join(f"{k}={v}" for k, v in sorted(self.meta.items()))
        super().__init__(f"url-policy:{code}" + (f"[{detail}]" if detail else ""))


# ── Policy ───────────────────────────────────────────────────────────


def is_production_like() -> bool:
    """ANY of the environment markers naming production/staging counts."""
    values = [(os.environ.get(name) or "").lower() for name in ("NODE_ENV", "ENV", "AIVO_ENV")]
    return any(value in ("production", "prod", "staging") for value in values)


ResolverFn = Callable[[str], list[str]]


@dataclass(frozen=True)
class FixtureOverrides:
    """Test seam. REFUSED in production-like environments.

    ``allowed_addresses`` are exact addresses (e.g. ``127.0.0.1``) that a
    fixture server may live on despite the address policy — NOT a blanket
    "allow private": every other private/loopback answer stays blocked, so
    the redirect-to-private and rebinding defences are still exercised.
    ``allow_insecure_http`` downgrades the TRANSPORT to plain http for those
    addresses only (fixture servers have no CA); URLs stay https and the
    plan's scheme allowlist is never widened.
    """

    allow_insecure_http: bool = False
    allowed_addresses: tuple[str, ...] = ()
    resolver: ResolverFn | None = None

    def validate(self) -> list[str]:
        issues: list[str] = []
        if is_production_like():
            issues.append("fixture-overrides-forbidden-in-production-like-environment")
        for addr in self.allowed_addresses:
            try:
                ipaddress.ip_address(addr)
            except ValueError:
                issues.append(f"fixture-allowed-address-unparseable:{addr!r}")
        return issues

    def to_dict(self) -> dict[str, Any]:
        """Recorded on receipts: the POSTURE, never the addresses (no IPs in evidence)."""
        return {
            "allowInsecureHttp": self.allow_insecure_http,
            "allowedAddressCount": len(self.allowed_addresses),
            "resolverStub": self.resolver is not None,
        }


@dataclass(frozen=True)
class AuthHeaderSpec:
    """A credential injected by environment-variable NAME. The value is
    read at request time, sent only to the ORIGINAL allowlisted host, and
    never stored, logged or echoed in an error."""

    header_name: str
    env_var: str

    def validate(self) -> list[str]:
        issues: list[str] = []
        if not re.match(r"^[A-Za-z][A-Za-z0-9-]{0,63}$", self.header_name or ""):
            issues.append(f"auth.headerName:invalid:{self.header_name!r}")
        if not re.match(r"^[A-Z][A-Z0-9_]{2,127}$", self.env_var or ""):
            issues.append(f"auth.envVar:invalid:{self.env_var!r}")
        return issues

    def to_dict(self) -> dict[str, Any]:
        return {"headerName": self.header_name, "envVar": self.env_var}


@dataclass(frozen=True)
class NetworkPolicy:
    """What ONE plan entry's fetches may do. Closed and exact."""

    allowed_hosts: tuple[str, ...]
    allowed_path_prefixes: tuple[str, ...]
    allowed_content_types: tuple[str, ...]
    allowed_schemes: tuple[str, ...] = ("https",)
    allowed_methods: tuple[str, ...] = ("GET",)
    max_redirects: int = DEFAULT_MAX_REDIRECTS
    max_object_bytes: int = 256 * 1024 * 1024
    connect_timeout_seconds: float = DEFAULT_CONNECT_TIMEOUT_S
    read_timeout_seconds: float = DEFAULT_READ_TIMEOUT_S
    total_timeout_seconds: float = DEFAULT_TOTAL_TIMEOUT_S
    user_agent: str = DEFAULT_USER_AGENT
    auth: AuthHeaderSpec | None = None
    fixture_overrides: FixtureOverrides | None = None

    def validate(self) -> list[str]:
        issues: list[str] = []
        if not self.allowed_schemes:
            issues.append("network.allowedSchemes:empty")
        for scheme in self.allowed_schemes:
            if scheme != "https":
                # Plans allow https ONLY. The fixture seam never widens the
                # URL scheme; it only downgrades the TRANSPORT to a fixture
                # address that was explicitly allowed (see FixtureOverrides).
                issues.append(f"network.allowedSchemes:refused:{scheme!r}")
        if not self.allowed_hosts:
            issues.append("network.allowedHosts:empty")
        for host in self.allowed_hosts:
            name, _, port = host.partition(":")
            if not _HOST_RE.match(name) or (port and not port.isdigit()):
                issues.append(f"network.allowedHosts:invalid:{host!r}")
            if "*" in host:
                issues.append(f"network.allowedHosts:wildcard-refused:{host!r}")
        if not self.allowed_path_prefixes:
            issues.append("network.allowedPathPrefixes:empty")
        for prefix in self.allowed_path_prefixes:
            if not prefix.startswith("/") or _path_issue(prefix):
                issues.append(f"network.allowedPathPrefixes:invalid:{prefix!r}")
        if not self.allowed_content_types:
            issues.append("network.allowedContentTypes:empty")
        for ct in self.allowed_content_types:
            if not re.match(r"^[a-z0-9!#$&^_.+-]+/[a-z0-9!#$&^_.+-]+$", ct):
                issues.append(f"network.allowedContentTypes:invalid:{ct!r}")
        if not self.allowed_methods or any(
            m not in ("GET", "HEAD", "POST") for m in self.allowed_methods
        ):
            issues.append("network.allowedMethods:only-GET-HEAD-POST")
        if not 0 <= self.max_redirects <= 10:
            issues.append("network.maxRedirects:out-of-range(0..10)")
        if self.max_object_bytes <= 0:
            issues.append("network.maxObjectBytes:non-positive")
        for name, value in (
            ("connectTimeoutSeconds", self.connect_timeout_seconds),
            ("readTimeoutSeconds", self.read_timeout_seconds),
            ("totalTimeoutSeconds", self.total_timeout_seconds),
        ):
            if not 0 < value <= 3600:
                issues.append(f"network.{name}:out-of-range(0..3600]")
        if not self.user_agent.strip() or _CONTROL_RE.search(self.user_agent):
            issues.append("network.userAgent:invalid")
        if self.auth is not None:
            issues.extend(self.auth.validate())
        if self.fixture_overrides is not None:
            issues.extend(self.fixture_overrides.validate())
        return issues

    def require_valid(self) -> None:
        issues = self.validate()
        if issues:
            if any("forbidden-in-production" in i for i in issues):
                raise UrlRefused("fixture_overrides_forbidden", {"issues": len(issues)})
            raise ValueError("invalid network policy: " + "; ".join(issues))

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {
            "urlPolicyVersion": URL_POLICY_VERSION,
            "allowedSchemes": list(self.allowed_schemes),
            "allowedHosts": list(self.allowed_hosts),
            "allowedPathPrefixes": list(self.allowed_path_prefixes),
            "allowedContentTypes": list(self.allowed_content_types),
            "allowedMethods": list(self.allowed_methods),
            "maxRedirects": self.max_redirects,
            "maxObjectBytes": self.max_object_bytes,
            "connectTimeoutSeconds": self.connect_timeout_seconds,
            "readTimeoutSeconds": self.read_timeout_seconds,
            "totalTimeoutSeconds": self.total_timeout_seconds,
            "userAgent": self.user_agent,
            "auth": self.auth.to_dict() if self.auth else None,
        }
        if self.fixture_overrides is not None:
            out["fixtureOverrides"] = self.fixture_overrides.to_dict()
        return out


# ── URL validation ───────────────────────────────────────────────────


@dataclass(frozen=True)
class Target:
    scheme: str
    hostname: str
    port: int
    path: str
    query: str

    @property
    def hostport(self) -> str:
        default = 443 if self.scheme == "https" else 80
        return self.hostname if self.port == default else f"{self.hostname}:{self.port}"

    @property
    def canonical_url(self) -> str:
        """scheme + host + path ONLY — the query (which may carry tokens)
        is never stored; its digest is (see :func:`query_digest`)."""
        return urlunsplit((self.scheme, self.hostport, self.path, "", ""))

    @property
    def request_uri(self) -> str:
        return self.path + (f"?{self.query}" if self.query else "")


def _path_issue(path: str) -> str | None:
    if not path.startswith("/"):
        return "relative"
    if "\\" in path:
        return "backslash"
    if _CONTROL_RE.search(path):
        return "control-character"
    decoded = path
    for _ in range(3):  # double / triple encoding
        nxt = unquote(decoded)
        if nxt == decoded:
            break
        decoded = nxt
    if "\\" in decoded or _CONTROL_RE.search(decoded):
        return "encoded-backslash-or-control"
    for segment in decoded.split("/")[1:]:
        if segment in (".", ".."):
            return "dot-segment"
    if "//" in decoded[1:]:
        return "empty-segment"
    return None


def path_under_prefix(path: str, prefix: str) -> bool:
    """Segment-aware prefix match: ``/a`` covers ``/a`` and ``/a/…``, never ``/ab``."""
    if prefix == "/":
        return True
    base = prefix.rstrip("/")
    return path == base or path.startswith(base + "/")


def query_digest(query: str) -> str | None:
    """sha256 of the canonical (sorted) query string — the receipt stores
    the digest, the signed plan holds the query itself."""
    if not query:
        return None
    pairs = sorted(query.split("&"))
    return hashlib.sha256("&".join(pairs).encode("utf-8")).hexdigest()


def validate_url(url: str, policy: NetworkPolicy) -> Target:
    """Scheme, credentials, host allowlist, path safety + prefix allowlist.
    Raises :class:`UrlRefused`; the refusal names hosts and codes only."""
    try:
        parts = urlsplit(url)
    except ValueError:
        raise UrlRefused("url_unparseable") from None
    scheme = (parts.scheme or "").lower()
    if scheme not in policy.allowed_schemes or scheme != "https":
        raise UrlRefused("insecure_scheme", {"scheme": scheme or "none"})
    if parts.username is not None or parts.password is not None or "@" in parts.netloc:
        raise UrlRefused("credentials_in_url")
    try:
        hostname = (parts.hostname or "").lower()
        port = parts.port
    except ValueError:
        raise UrlRefused("url_unparseable") from None
    if not hostname or not _HOST_RE.match(hostname):
        raise UrlRefused("url_unparseable", {"host": hostname[:80] or "none"})
    if port is None:
        port = 443 if scheme == "https" else 80
    hostport = hostname if port == (443 if scheme == "https" else 80) else f"{hostname}:{port}"
    if (
        hostport not in policy.allowed_hosts
        and not (port == (443 if scheme == "https" else 80) and hostname in policy.allowed_hosts)
        and f"{hostname}:{port}" not in policy.allowed_hosts
    ):
        raise UrlRefused("host_not_allowlisted", {"host": hostport})
    path = parts.path or "/"
    issue = _path_issue(path)
    if issue is not None:
        raise UrlRefused("path_traversal", {"host": hostport, "reason": issue})
    if not any(path_under_prefix(path, p) for p in policy.allowed_path_prefixes):
        raise UrlRefused("path_not_allowlisted", {"host": hostport})
    if _CONTROL_RE.search(parts.query or ""):
        raise UrlRefused("url_unparseable", {"host": hostport, "reason": "control-in-query"})
    return Target(scheme=scheme, hostname=hostname, port=port, path=path, query=parts.query or "")


def default_resolver(hostname: str) -> list[str]:
    infos = socket.getaddrinfo(hostname, None, proto=socket.IPPROTO_TCP)
    seen: list[str] = []
    for info in infos:
        addr = str(info[4][0])
        if addr not in seen:
            seen.append(addr)
    return seen


def resolve_and_screen(hostname: str, policy: NetworkPolicy) -> list[str]:
    """Every answer screened; one blocked answer fails the whole fetch."""
    resolver = policy.fixture_overrides.resolver if policy.fixture_overrides else None
    try:
        answers = (resolver or default_resolver)(hostname)
    except (OSError, ValueError):
        raise UrlRefused("dns_resolution_failed", {"host": hostname}) from None
    if not answers:
        raise UrlRefused("dns_resolution_failed", {"host": hostname})
    allowed = set(policy.fixture_overrides.allowed_addresses) if policy.fixture_overrides else set()
    for answer in answers:
        if answer in allowed:
            continue
        blocked = check_address(answer)
        if blocked is not None:
            raise UrlRefused("private_address_blocked", {"host": hostname, "range": blocked})
    return list(answers)


# ── Pinned connections (rebinding defence) ───────────────────────────


class PinnedHTTPSConnection(HTTPSConnection):
    """Connect to the SCREENED address; keep SNI + certificate validation
    on the hostname. ``self.host`` stays the hostname so http.client's own
    bookkeeping (and any error text) never names the address.

    The peer certificate (DER) is captured at handshake time: every fetch is
    a ``Connection: close`` exchange and ``getresponse()`` tears the socket
    down before the caller could ask it, so the digest recorded on the
    receipt comes from here."""

    def __init__(
        self, hostname: str, address: str, port: int, timeout: float, context: ssl.SSLContext
    ):
        super().__init__(hostname, port, timeout=timeout, context=context)
        self._pinned_address = address
        self._pinned_context = context
        self.peer_cert_der: bytes | None = None

    def connect(self) -> None:
        sock = socket.create_connection((self._pinned_address, self.port), self.timeout)
        self.sock = self._pinned_context.wrap_socket(sock, server_hostname=self.host)
        der = self.sock.getpeercert(True)
        self.peer_cert_der = bytes(der) if der else None


class PinnedHTTPConnection(HTTPConnection):
    """Fixture-only plain-http twin (allowed solely through FixtureOverrides)."""

    def __init__(self, hostname: str, address: str, port: int, timeout: float):
        super().__init__(hostname, port, timeout=timeout)
        self._pinned_address = address

    def connect(self) -> None:
        self.sock = socket.create_connection((self._pinned_address, self.port), self.timeout)


ConnectionFactory = Callable[[str, str, str, int, float], HTTPConnection]


def default_connection_factory(
    scheme: str, hostname: str, address: str, port: int, timeout: float
) -> HTTPConnection:
    if scheme == "https":
        context = ssl.create_default_context()
        context.check_hostname = True
        context.verify_mode = ssl.CERT_REQUIRED
        return PinnedHTTPSConnection(hostname, address, port, timeout, context)
    return PinnedHTTPConnection(hostname, address, port, timeout)


# ── Fetching ─────────────────────────────────────────────────────────


@dataclass(frozen=True)
class FetchRequest:
    url: str
    method: str = "GET"
    body: bytes | None = None
    body_content_type: str | None = None
    if_none_match: str | None = None
    if_modified_since: str | None = None


@dataclass
class FetchOutcome:
    status: int
    requested_url: str
    query_digest: str | None
    final_url: str
    redirect_hosts: list[str]
    sha256: str
    byte_size: int
    media_type: str
    declared_content_length: int | None
    etag: str | None
    last_modified: str | None
    headers: dict[str, str]
    retrieved_at: str
    tls_peer_cert_sha256: str | None = None
    attempts: int = 1
    retry_history: list[dict[str, Any]] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "httpStatus": self.status,
            "requestedUrl": self.requested_url,
            "queryDigest": self.query_digest,
            "finalUrl": self.final_url,
            "redirectHosts": list(self.redirect_hosts),
            "sha256": self.sha256,
            "byteSize": self.byte_size,
            "mediaType": self.media_type,
            "declaredContentLength": self.declared_content_length,
            "etag": self.etag,
            "lastModified": self.last_modified,
            "headers": dict(self.headers),
            "retrievedAtUtc": self.retrieved_at,
            "tlsPeerCertSha256": self.tls_peer_cert_sha256,
            "attempts": self.attempts,
            "retryHistory": [dict(r) for r in self.retry_history],
        }


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def bare_media_type(content_type: str | None) -> str:
    return (content_type or "").split(";", 1)[0].strip().lower()


class SafeFetcher:
    """The ONLY network capability a connector receives (mirrors safe-fetch.ts)."""

    def __init__(
        self,
        policy: NetworkPolicy,
        connection_factory: ConnectionFactory | None = None,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        policy.require_valid()
        self.policy = policy
        self._factory = connection_factory or default_connection_factory
        self._clock = clock

    # -- credential handling ------------------------------------------

    def _auth_header(self) -> tuple[str, str] | None:
        spec = self.policy.auth
        if spec is None:
            return None
        value = os.environ.get(spec.env_var)
        if not value:
            raise UrlRefused("auth_env_missing", {"envVar": spec.env_var})
        return spec.header_name, value

    # -- one fetch (bounded redirects) --------------------------------

    def fetch(
        self,
        request: FetchRequest,
        sink: BinaryIO,
        cancel: threading.Event | None = None,
        max_bytes: int | None = None,
    ) -> FetchOutcome:
        """Stream the response body into ``sink`` while hashing. Raises
        :class:`UrlRefused` (redacted); ``retryable`` marks transient
        failures a bounded retry may repeat."""
        policy = self.policy
        cap = (
            min(max_bytes, policy.max_object_bytes)
            if max_bytes is not None
            else policy.max_object_bytes
        )
        method = request.method.upper()
        if method not in policy.allowed_methods:
            raise UrlRefused("method_not_allowlisted", {"method": method})
        start = self._clock()
        target = validate_url(request.url, policy)
        origin_host = target.hostname
        requested_url = target.canonical_url
        qdigest = query_digest(target.query)
        redirect_hosts: list[str] = []
        auth = self._auth_header()
        auth_allowed = True
        body = request.body
        body_ct = request.body_content_type
        hop = 0
        while True:
            if cancel is not None and cancel.is_set():
                raise UrlRefused("cancelled", {"host": target.hostport})
            if self._clock() - start > policy.total_timeout_seconds:
                raise UrlRefused(
                    "response_timeout", {"host": target.hostport, "phase": "total"}, retryable=True
                )
            try:
                addresses = resolve_and_screen(target.hostname, policy)
            except UrlRefused as exc:
                if hop:
                    raise UrlRefused(exc.code, {**exc.meta, "hop": hop}) from None
                raise
            address = addresses[0]
            fixture = policy.fixture_overrides
            # Fixture seam: plain-http TRANSPORT to an explicitly allowed
            # fixture address only; the URL, Host header and every record
            # stay https. Refused in production-like environments.
            transport = (
                "http"
                if fixture is not None
                and fixture.allow_insecure_http
                and address in fixture.allowed_addresses
                else target.scheme
            )
            conn = self._factory(
                transport, target.hostname, address, target.port, policy.connect_timeout_seconds
            )
            headers: dict[str, str] = {
                "Host": target.hostport,
                "User-Agent": policy.user_agent,
                "Accept-Encoding": "identity",
                "Connection": "close",
            }
            if request.if_none_match:
                headers["If-None-Match"] = request.if_none_match
            if request.if_modified_since:
                headers["If-Modified-Since"] = request.if_modified_since
            # The credential rides ONLY to the original host, and only until
            # the chain first leaves it: a redirect to any other host —
            # allowlisted or not — drops it for the REST of the fetch, so a
            # bounce back to the origin can never re-attach it.
            if auth is not None and auth_allowed and target.hostname == origin_host:
                headers[auth[0]] = auth[1]
            if body is not None:
                headers["Content-Length"] = str(len(body))
                if body_ct:
                    headers["Content-Type"] = body_ct
            logger.info(
                "acquisition.fetch hop=%d host=%s method=%s path_sha256=%s",
                hop,
                target.hostport,
                method,
                hashlib.sha256(target.path.encode("utf-8")).hexdigest()[:16],
            )
            try:
                conn.putrequest(
                    method, target.request_uri, skip_host=True, skip_accept_encoding=True
                )
                for name, value in headers.items():
                    conn.putheader(name, value)
                conn.endheaders(message_body=body)
                conn.sock.settimeout(policy.read_timeout_seconds)  # type: ignore[union-attr]
                response = conn.getresponse()
            except TimeoutError:
                conn.close()
                raise UrlRefused(
                    "connect_timeout", {"host": target.hostport}, retryable=True
                ) from None
            except ssl.SSLError as exc:
                conn.close()
                raise UrlRefused(
                    "connection_error",
                    {"host": target.hostport, "reason": "tls:" + type(exc).__name__},
                ) from None
            except OSError as exc:
                conn.close()
                raise UrlRefused(
                    "connection_error",
                    {"host": target.hostport, "reason": type(exc).__name__},
                    retryable=True,
                ) from None
            try:
                tls_digest = _peer_cert_sha256(conn)
                status = response.status
                if status in REDIRECT_STATUSES:
                    location = response.getheader("Location")
                    response.read(0)
                    if not location:
                        raise UrlRefused(
                            "redirect_invalid", {"host": target.hostport, "status": status}
                        )
                    hop += 1
                    if hop > policy.max_redirects:
                        raise UrlRefused(
                            "too_many_redirects",
                            {"host": target.hostport, "max": policy.max_redirects},
                        )
                    next_url = _resolve_redirect(target, location)
                    redirect_hosts.append(target.hostport)
                    if status in (301, 302, 303) and method != "GET":
                        method, body, body_ct = "GET", None, None  # RFC 9110 §15.4
                    try:
                        target = validate_url(next_url, policy)
                    except UrlRefused as exc:
                        # Every hop is re-validated from scratch; a hostile
                        # Location leaves as its own code (host / address / path).
                        raise UrlRefused(exc.code, {**exc.meta, "hop": hop}) from None
                    if target.hostname != origin_host:
                        auth_allowed = False
                    continue
                if status == 304:
                    raise UrlRefused("not_modified", {"host": target.hostport})
                if status != 200:
                    retry_after = _retry_after(response.getheader("Retry-After"))
                    meta: dict[str, Any] = {"host": target.hostport, "status": status}
                    if retry_after is not None:
                        meta["retryAfterSeconds"] = retry_after
                    raise UrlRefused("http_status", meta, retryable=status in RETRYABLE_STATUSES)
                encoding = (response.getheader("Content-Encoding") or "identity").strip().lower()
                if encoding not in ("", "identity"):
                    raise UrlRefused(
                        "unsupported_content_encoding",
                        {"host": target.hostport, "encoding": encoding[:32]},
                    )
                media_type = bare_media_type(response.getheader("Content-Type"))
                if media_type not in policy.allowed_content_types:
                    raise UrlRefused(
                        "media_type_mismatch",
                        {"host": target.hostport, "mediaType": media_type[:64] or "none"},
                    )
                declared = _int_header(response.getheader("Content-Length"))
                if declared is not None and declared > cap:
                    raise UrlRefused(
                        "body_too_large",
                        {"host": target.hostport, "declared": declared, "cap": cap},
                    )
                digest, size = self._stream(response, sink, cap, cancel, start, target.hostport)
                headers_out = {
                    name: value
                    for name, value in ((h, response.getheader(h)) for h in REPRODUCIBILITY_HEADERS)
                    if value is not None
                }
                return FetchOutcome(
                    status=status,
                    requested_url=requested_url,
                    query_digest=qdigest,
                    final_url=target.canonical_url,
                    redirect_hosts=redirect_hosts,
                    sha256=digest,
                    byte_size=size,
                    media_type=media_type,
                    declared_content_length=declared,
                    etag=response.getheader("ETag"),
                    last_modified=response.getheader("Last-Modified"),
                    headers=headers_out,
                    retrieved_at=_now(),
                    tls_peer_cert_sha256=tls_digest,
                )
            finally:
                conn.close()

    def _stream(
        self,
        response: HTTPResponse,
        sink: BinaryIO,
        cap: int,
        cancel: threading.Event | None,
        start: float,
        hostport: str,
    ) -> tuple[str, int]:
        digest = hashlib.sha256()
        written = 0
        while True:
            if cancel is not None and cancel.is_set():
                raise UrlRefused(
                    "cancelled", {"host": hostport, "bytes": written}, transferred=written
                )
            if self._clock() - start > self.policy.total_timeout_seconds:
                raise UrlRefused(
                    "response_timeout",
                    {"host": hostport, "phase": "body"},
                    retryable=True,
                    transferred=written,
                )
            try:
                # read1: at most one raw read, so a cancellation or timeout is
                # observed per network chunk rather than per 64 KiB of buffer.
                # Never more than ``cap + 1`` bytes are read in total: the one
                # byte past the cap is the overflow probe of a close-delimited
                # or chunked body, and it is never accepted into the sink.
                chunk = response.read1(min(STREAM_CHUNK_BYTES, cap - written + 1))
            except TimeoutError:
                raise UrlRefused(
                    "response_timeout",
                    {"host": hostport, "phase": "read"},
                    retryable=True,
                    transferred=written,
                ) from None
            except OSError as exc:
                raise UrlRefused(
                    "connection_error",
                    {"host": hostport, "reason": type(exc).__name__},
                    retryable=True,
                    transferred=written,
                ) from None
            if not chunk:
                break
            # The sink never holds more than ``cap`` bytes: a chunk that would
            # overflow is cut at the cap — the part that fits DID cross the
            # wire and is accepted (and charged, via ``transferred``); the rest
            # is the overflow that refuses the body.
            keep = chunk[: cap - written]
            sink.write(keep)
            digest.update(keep)
            written += len(keep)
            if len(keep) < len(chunk):
                raise UrlRefused(
                    "body_too_large", {"host": hostport, "cap": cap}, transferred=written
                )
        return digest.hexdigest(), written


def _resolve_redirect(current: Target, location: str) -> str:
    loc = location.strip()
    if _CONTROL_RE.search(loc):
        raise UrlRefused(
            "redirect_invalid", {"host": current.hostport, "reason": "control-character"}
        )
    parts = urlsplit(loc)
    if parts.scheme and parts.netloc:
        return loc
    if loc.startswith("//"):
        return f"{current.scheme}:{loc}"
    if loc.startswith("/"):
        return urlunsplit((current.scheme, current.hostport, parts.path, parts.query, ""))
    base_dir = current.path.rsplit("/", 1)[0] + "/"
    return urlunsplit((current.scheme, current.hostport, base_dir + parts.path, parts.query, ""))


def _int_header(value: str | None) -> int | None:
    if value is None:
        return None
    try:
        parsed = int(value.strip())
    except ValueError:
        return None
    return parsed if parsed >= 0 else None


def _retry_after(value: str | None) -> float | None:
    if value is None:
        return None
    try:
        seconds = float(value.strip())
    except ValueError:
        return MAX_RETRY_AFTER_S  # HTTP-date form: honour the cap, not the date
    return max(0.0, min(seconds, MAX_RETRY_AFTER_S))


def _peer_cert_sha256(conn: HTTPConnection) -> str | None:
    """sha256 of the peer's DER certificate. A pinned HTTPS connection captured
    it at handshake time (the socket is already closed by the time a
    ``Connection: close`` response has been read); any other TLS socket is
    asked directly while it is still up."""
    der = getattr(conn, "peer_cert_der", None)
    if der is None:
        sock = getattr(conn, "sock", None)
        getpeercert = getattr(sock, "getpeercert", None)
        if getpeercert is None:
            return None
        try:
            der = getpeercert(True)
        except (ValueError, OSError):  # pragma: no cover - only on a torn-down TLS socket
            return None
    return hashlib.sha256(der).hexdigest() if der else None


# ── Rate limiting ────────────────────────────────────────────────────


class RateLimiter:
    """Token bucket per host: at most ``per_minute`` request starts in any
    sliding minute. Injectable clock/sleep so tests never actually wait."""

    def __init__(
        self,
        per_minute: int,
        clock: Callable[[], float] = time.monotonic,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        if per_minute <= 0:
            raise ValueError("rate limit must be positive")
        self.per_minute = per_minute
        self._clock = clock
        self._sleep = sleep
        self._starts: list[float] = []
        self._lock = threading.Lock()
        self.waits: int = 0

    def acquire(self) -> None:
        while True:
            with self._lock:
                now = self._clock()
                self._starts = [t for t in self._starts if now - t < 60.0]
                if len(self._starts) < self.per_minute:
                    self._starts.append(now)
                    return
                wait = 60.0 - (now - self._starts[0])
                self.waits += 1
            self._sleep(max(wait, 0.001))
