"""Loopback fixture server + plan / ledger factories for the CC-24 downloader tests.

Everything is SYNTHETIC: a ThreadingHTTPServer bound to 127.0.0.1:0, hostnames
that never resolve anywhere (``fixture.test`` … — a resolver stub maps them),
invented digests, a test-only signing key. No test reaches the network; the
fixture seam (:class:`FixtureOverrides`) is what a production-like environment
refuses to construct.
"""

from __future__ import annotations

import copy
import gzip
import hashlib
import io
import json
import shutil
import ssl
import struct
import subprocess
import tarfile
import threading
import time
import zipfile
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs

from aivo_ml.acquisition.plan_verification import make_plan_approval, plan_digest, sign_plan
from aivo_ml.acquisition.url_policy import FixtureOverrides
from aivo_ml.corpus.source_cards import SourceCardLedger, card_digest, load_card_schema
from aivo_ml.receipts import SigningKeyring

ML_ROOT = Path(__file__).resolve().parents[3]
CARD_FIXTURES = ML_ROOT / "tests" / "fixtures" / "source-cards"
KEYRING = SigningKeyring(keys={1: "test-cc24-downloader-key"}, active_version=1)


def _iso(instant: datetime) -> str:
    return instant.strftime("%Y-%m-%dT%H:%M:%SZ")


def shift_iso(iso: str, **delta: int) -> str:
    """``iso`` moved by a :class:`timedelta` (``days=``, ``hours=`` …)."""
    parsed = datetime.strptime(iso, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=UTC)
    return _iso(parsed + timedelta(**delta))


#: The fixture clock is ANCHORED TO THE REAL CLOCK at import: ``acquire_corpus``
#: (and the CLI) verify the plan window against ``datetime.now`` unless a test
#: passes its own ``now``, so fixed instants would silently expire every
#: end-to-end proof. Ordering preserved: card decisions (-8 h / -7 h) < plan
#: issue and ledger import (-1 h) < any instant a run observes < plan expiry
#: (+90 days, inside the 180-day rule). ``test_harness_clock_is_anchored_to_the_real_clock``
#: guards this.
REAL_NOW = _iso(datetime.now(UTC))
DECIDED_LEGAL_AT = shift_iso(REAL_NOW, hours=-8)
DECIDED_ADMIN_AT = shift_iso(REAL_NOW, hours=-7)
NOW = shift_iso(REAL_NOW, hours=-1)
PLAN_VALID_UNTIL = shift_iso(REAL_NOW, days=90)
LEGAL_A, LEGAL_B, ADMIN_C = "u-legal-a", "u-legal-b", "u-admin-c"
FIXTURE_HOST = "fixture.test"
OTHER_HOST = "other.test"
LOOPBACK = "127.0.0.1"
COLLECTION = "gb-dfe-nc-2014"
COLLECTION_VERSION = "2014-09-01"
DOCUMENT = "gb-dfe-nc-2014-maths-ks1"
FIGURE = "gb-dfe-nc-2014-maths-ks1-fig2"

DEFAULT_CONTENT_TYPES = (
    "text/plain",
    "text/html",
    "application/json",
    "application/gzip",
    "application/zip",
    "application/octet-stream",
)
DEFAULT_ENTRY_BUDGETS: dict[str, Any] = {
    "maxDocuments": 100,
    "maxBytes": 64 * 1024 * 1024,
    "maxObjectBytes": 8 * 1024 * 1024,
    "maxRequests": 200,
    "rateLimitPerMinute": 6000,
    "concurrency": 1,
    "maxRetries": 2,
}
DEFAULT_PLAN_BUDGETS: dict[str, Any] = {
    "maxTotalBytes": 256 * 1024 * 1024,
    "maxTotalDocuments": 1000,
    "maxTotalRequests": 2000,
}


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


# ── Fixture HTTP server ──────────────────────────────────────────────


@dataclass
class Route:
    body: bytes = b""
    status: int = 200
    content_type: str = "text/plain"
    headers: dict[str, str] = field(default_factory=dict)
    #: Streamed body (close-delimited) with an optional per-chunk delay.
    chunks: list[bytes] | None = None
    chunk_delay_s: float = 0.0
    #: Respond ``fail_status`` this many times before serving the route.
    fail_times: int = 0
    fail_status: int = 500
    omit_content_length: bool = False
    #: Body per value of ``variant_param`` in the query (``None`` = parameter
    #: absent) — cursor-paginated API fixtures. An unknown value is a 404.
    variants: dict[str | None, bytes] | None = None
    variant_param: str | None = None
    #: Called with the recorded request BEFORE the response is written — e.g.
    #: to set a cancellation event exactly when a given page is requested.
    on_request: Callable[[dict[str, Any]], None] | None = None


class _Handler(BaseHTTPRequestHandler):
    server_version = "fixture/1"

    def log_message(self, *args: Any) -> None:  # silence
        return

    def do_GET(self) -> None:
        self.server.app.handle(self)  # type: ignore[attr-defined]

    do_POST = do_GET
    do_HEAD = do_GET


class FixtureServer:
    """Routes keyed by path; every request is recorded (method, path, query, headers).
    With ``tls_context`` the listener speaks TLS (a self-signed fixture
    certificate) so the REAL pinned HTTPS path can be exercised offline."""

    def __init__(self, tls_context: ssl.SSLContext | None = None) -> None:
        self.routes: dict[str, Route] = {}
        self.requests: list[dict[str, Any]] = []
        self._lock = threading.Lock()
        self._server = ThreadingHTTPServer((LOOPBACK, 0), _Handler)
        self._server.app = self  # type: ignore[attr-defined]
        self._server.daemon_threads = True
        if tls_context is not None:
            self._server.socket = tls_context.wrap_socket(self._server.socket, server_side=True)
        self.port = int(self._server.server_address[1])
        self._thread = threading.Thread(target=self._server.serve_forever, daemon=True)

    def __enter__(self) -> FixtureServer:
        self._thread.start()
        return self

    def __exit__(self, *exc: object) -> None:
        self._server.shutdown()
        self._server.server_close()

    def hostport(self, host: str = FIXTURE_HOST) -> str:
        return f"{host}:{self.port}"

    def url(self, path: str, host: str = FIXTURE_HOST) -> str:
        return f"https://{host}:{self.port}{path}"

    def add(self, path: str, body: bytes = b"", **kwargs: Any) -> Route:
        route = Route(body=body, **kwargs)
        self.routes[path] = route
        return route

    def redirect(self, path: str, location: str, status: int = 302) -> Route:
        return self.add(path, status=status, headers={"Location": location})

    def count(self, path: str) -> int:
        with self._lock:
            return sum(1 for r in self.requests if r["path"] == path)

    def requests_for(self, path: str) -> list[dict[str, Any]]:
        with self._lock:
            return [r for r in self.requests if r["path"] == path]

    def handle(self, h: BaseHTTPRequestHandler) -> None:
        path, _, query = h.path.partition("?")
        recorded = {
            "method": h.command,
            "path": path,
            "query": query,
            "host": h.headers.get("Host"),
            "headers": {k.lower(): v for k, v in h.headers.items()},
        }
        with self._lock:
            self.requests.append(recorded)
            route = self.routes.get(path)
            fail = False
            if route is not None and route.fail_times > 0:
                route.fail_times -= 1
                fail = True
        if route is not None and route.on_request is not None:
            route.on_request(recorded)
        if route is None:
            body = b"not found"
            h.send_response(404)
            h.send_header("Content-Type", "text/plain")
            h.send_header("Content-Length", str(len(body)))
            h.end_headers()
            h.wfile.write(body)
            return
        if fail:
            h.send_response(route.fail_status)
            h.send_header("Content-Type", "text/plain")
            h.send_header("Content-Length", "0")
            if route.fail_status == 503:
                h.send_header("Retry-After", "1")
            h.end_headers()
            return
        body = route.body
        if route.variants is not None:
            value = parse_qs(query).get(route.variant_param or "", [None])[0]
            if value not in route.variants:
                h.send_response(404)
                h.send_header("Content-Length", "0")
                h.end_headers()
                return
            body = route.variants[value]
        h.send_response(route.status)
        h.send_header("Content-Type", route.content_type)
        for name, value in route.headers.items():
            h.send_header(name, value)
        if route.chunks is None:
            if not route.omit_content_length:
                h.send_header("Content-Length", str(len(body)))
            h.end_headers()
            if h.command != "HEAD":
                h.wfile.write(body)
            return
        h.end_headers()
        for chunk in route.chunks:
            try:
                h.wfile.write(chunk)
                h.wfile.flush()
            except (BrokenPipeError, ConnectionResetError):
                return
            if route.chunk_delay_s:
                time.sleep(route.chunk_delay_s)


def self_signed_cert(directory: Path, hostname: str = FIXTURE_HOST) -> tuple[Path, Path]:
    """A throwaway self-signed certificate for ``hostname`` (SAN = that DNS
    name), minted AT TEST TIME — never committed. ``openssl`` CLI first, the
    ``cryptography`` package when importable; raises when neither exists, so
    a test FAILS loudly instead of skipping."""
    cert, key = directory / "fixture-tls.crt", directory / "fixture-tls.key"
    openssl = shutil.which("openssl")
    if openssl:
        subprocess.run(  # fixed argv, test-only key material
            [
                openssl,
                "req",
                "-x509",
                "-newkey",
                "rsa:2048",
                "-nodes",
                "-keyout",
                str(key),
                "-out",
                str(cert),
                "-days",
                "2",
                "-subj",
                f"/CN={hostname}",
                "-addext",
                f"subjectAltName=DNS:{hostname}",
            ],
            check=True,
            capture_output=True,
        )
        return cert, key
    try:
        from cryptography import x509
        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import rsa
    except ImportError:  # pragma: no cover - toolchain without openssl AND cryptography
        raise RuntimeError(
            "cannot mint the fixture TLS certificate: no `openssl` CLI and no `cryptography`"
        ) from None
    private = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, hostname)])
    now = datetime.now(UTC)
    certificate = (
        x509.CertificateBuilder()
        .subject_name(name)
        .issuer_name(name)
        .public_key(private.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - timedelta(minutes=5))
        .not_valid_after(now + timedelta(days=2))
        .add_extension(x509.SubjectAlternativeName([x509.DNSName(hostname)]), critical=False)
        .sign(private, hashes.SHA256())
    )
    cert.write_bytes(certificate.public_bytes(serialization.Encoding.PEM))
    key.write_bytes(
        private.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )
    )
    return cert, key


# ── Resolver stub + fixture overrides ────────────────────────────────


def resolver_for(mapping: dict[str, list[str]]) -> Callable[[str], list[str]]:
    calls: list[str] = []

    def resolve(host: str) -> list[str]:
        calls.append(host)
        if host not in mapping:
            raise OSError("nxdomain (fixture)")
        return list(mapping[host])

    resolve.calls = calls  # type: ignore[attr-defined]
    return resolve


def default_mapping() -> dict[str, list[str]]:
    return {FIXTURE_HOST: [LOOPBACK], OTHER_HOST: [LOOPBACK]}


def fixture_overrides(mapping: dict[str, list[str]] | None = None) -> FixtureOverrides:
    return FixtureOverrides(
        allow_insecure_http=True,
        allowed_addresses=(LOOPBACK,),
        resolver=resolver_for(mapping if mapping is not None else default_mapping()),
    )


# ── Cards + ledger ───────────────────────────────────────────────────


def load_card(name: str) -> dict[str, Any]:
    return json.loads((CARD_FIXTURES / f"{name}.json").read_text(encoding="utf-8"))


def bind_card_to_server(
    card: dict[str, Any],
    server: FixtureServer,
    asset_path: str,
    body: bytes,
    etag: str | None = None,
    host: str = FIXTURE_HOST,
) -> dict[str, Any]:
    """The card's retrieval evidence describes the fixture server's bytes —
    what the reviewers saw when they decided."""
    bound = copy.deepcopy(card)
    url = server.url(asset_path, host)
    bound["sourceUrl"] = url
    if bound.get("level") != "collection":
        bound["assetUrl"] = url
    evidence = bound["retrievalEvidence"]
    evidence["finalUrl"] = url
    evidence["contentSha256"] = sha256_hex(body)
    evidence["contentLength"] = len(body)
    if etag is not None:
        evidence["etag"] = etag
    return bound


def make_ledger(
    cards: list[dict[str, Any]], decisions: dict[str, str] | None = None
) -> SourceCardLedger:
    """Import cards; decide the named ones TWICE (legal + admin), in order."""
    ledger = SourceCardLedger(schema=load_card_schema())
    for card in cards:
        outcome = ledger.import_card(card, "u-importer", NOW)
        assert outcome.outcome == "created", outcome.issues
    for sid, classification in (decisions or {}).items():
        version = next(v for (s, v, _d) in ledger.revisions if s == sid)
        for who, role, when in (
            (LEGAL_A, "legal-compliance", DECIDED_LEGAL_AT),
            (ADMIN_C, "platform-admin", DECIDED_ADMIN_AT),
        ):
            ledger.decide(
                sid, version, who, role, "Reviewed.", when, classification, keyring=KEYRING
            )
    return ledger


def card_of(ledger: SourceCardLedger, source_id: str, version: str) -> dict[str, Any]:
    stored = ledger.current(source_id, version)
    assert stored is not None
    return stored["card"]


# ── Plan factories ───────────────────────────────────────────────────


def network_for(
    server: FixtureServer,
    hosts: tuple[str, ...] = (FIXTURE_HOST,),
    prefixes: tuple[str, ...] = ("/",),
    content_types: tuple[str, ...] = DEFAULT_CONTENT_TYPES,
    max_redirects: int = 3,
    auth: dict[str, str] | None = None,
) -> dict[str, Any]:
    net: dict[str, Any] = {
        "allowedSchemes": ["https"],
        "allowedHosts": [server.hostport(h) for h in hosts],
        "allowedPathPrefixes": list(prefixes),
        "allowedMethods": ["GET"],
        "allowedContentTypes": list(content_types),
        "maxRedirects": max_redirects,
        "connectTimeoutSeconds": 5,
        "readTimeoutSeconds": 10,
        "totalTimeoutSeconds": 60,
    }
    if auth is not None:
        net["auth"] = auth
    return net


def bulk_object(server: FixtureServer, ref: str, path: str, **extra: Any) -> dict[str, Any]:
    return {"objectRef": ref, "url": server.url(path), **extra}


def entry_for(
    ledger: SourceCardLedger,
    source_id: str,
    version: str,
    server: FixtureServer,
    objects: list[dict[str, Any]] | None = None,
    purpose: str = "model_training",
    entry_id: str | None = None,
    connector: dict[str, Any] | None = None,
    budgets: dict[str, Any] | None = None,
    network: dict[str, Any] | None = None,
    **extra: Any,
) -> dict[str, Any]:
    card = card_of(ledger, source_id, version)
    licence = card["licence"]
    entry: dict[str, Any] = {
        "entryId": entry_id or f"e-{source_id}",
        "sourceCardId": source_id,
        "sourceCardVersion": version,
        "sourceCardDigest": card_digest(card),
        "licenceSnapshotSha256": licence["snapshot"]["sha256"],
        "purpose": purpose,
        "modelFamilies": ["aivo-educore"],
        "authorityId": source_id,
        "authorityVersion": version,
        "connector": connector
        or {"kind": "http_bulk", "version": "1.0.0", "config": {"objects": objects or []}},
        "network": network or network_for(server),
        "budgets": budgets or dict(DEFAULT_ENTRY_BUDGETS),
        "expectedExclusions": [],
    }
    entry.update(extra)
    return entry


def make_plan(
    entries: list[dict[str, Any]],
    plan_id: str = "acq-plan-test",
    budgets: dict[str, Any] | None = None,
    approvers: tuple[tuple[str, str], ...] = (
        (LEGAL_A, "legal-compliance"),
        (ADMIN_C, "platform-admin"),
    ),
    signer: str = "cc-23-consolidation",
    keyring: SigningKeyring | None = KEYRING,
    issued: str = NOW,
    valid_until: str = PLAN_VALID_UNTIL,
) -> tuple[dict[str, Any], str]:
    doc: dict[str, Any] = {
        "planVersion": "1.0.0",
        "planId": plan_id,
        "issuedAtUtc": issued,
        "validUntilUtc": valid_until,
        "issuedBy": signer,
        "sourceDecisionLedgerDigest": "sha256:" + "ab" * 32,
        "budgets": budgets or dict(DEFAULT_PLAN_BUDGETS),
        "approvals": [],
        "entries": entries,
    }
    doc["approvals"] = [
        make_plan_approval(doc, approver, role, issued, keyring=keyring)
        for approver, role in approvers
    ]
    signed = sign_plan(doc, signer, keyring, issued)
    return signed, plan_digest(signed)


# ── Payload builders ─────────────────────────────────────────────────


def gzip_bomb(mebibytes: int = 64) -> bytes:
    """A few tens of KiB that inflate to ``mebibytes`` MiB of zeros."""
    return gzip.compress(b"\x00" * (mebibytes * 1024 * 1024), compresslevel=9)


def zip_bytes(members: dict[str, bytes], compression: int = zipfile.ZIP_DEFLATED) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=compression) as archive:
        for name, data in members.items():
            archive.writestr(name, data)
    return buffer.getvalue()


def tar_bytes(members: dict[str, bytes]) -> bytes:
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode="w") as archive:
        for name, data in members.items():
            info = tarfile.TarInfo(name)
            info.size = len(data)
            archive.addfile(info, io.BytesIO(data))
    return buffer.getvalue()


# Crafted / corrupt archives (what a hostile or broken upstream can serve).
_CRAFT_NAME = "doc.txt"
_CRAFT_DATA = b"stored member, crafted fixture\n" * 4


def zip_bad_crc() -> bytes:
    """One STORED member whose data was flipped after the CRC was written."""
    data = bytearray(zip_bytes({_CRAFT_NAME: _CRAFT_DATA}, zipfile.ZIP_STORED))
    data[30 + len(_CRAFT_NAME)] ^= 0xFF  # local header (30 B) + name, first data byte
    return bytes(data)


def zip_forged_sizes() -> bytes:
    """Central-directory compressed / uncompressed sizes larger than the member."""
    data = bytearray(zip_bytes({_CRAFT_NAME: _CRAFT_DATA}, zipfile.ZIP_STORED))
    cd = data.find(b"PK\x01\x02")
    (compressed,) = struct.unpack_from("<I", data, cd + 20)
    struct.pack_into("<I", data, cd + 20, compressed + 64)
    struct.pack_into("<I", data, cd + 24, compressed + 64)
    return bytes(data)


def zip_name_mismatch() -> bytes:
    """Local-header file name differs from the central directory's."""
    data = bytearray(zip_bytes({_CRAFT_NAME: _CRAFT_DATA}, zipfile.ZIP_STORED))
    data[30] = ord("x")
    return bytes(data)


def tar_truncated() -> bytes:
    """A valid header whose member data ends early (mid-stream cut)."""
    return tar_bytes({_CRAFT_NAME: b"x" * 2000})[: 512 + 100]


def targz_truncated() -> bytes:
    compressed = gzip.compress(tar_bytes({_CRAFT_NAME: b"x" * 2000}))
    return compressed[: len(compressed) // 2]


def gzip_multi_member_bomb(mebibytes: int = 8) -> bytes:
    """A tiny first member followed by a bomb member: one logical stream to
    every gzip reader, so the guard must count BOTH."""
    return gzip.compress(b"small") + gzip_bomb(mebibytes)


def load_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))
