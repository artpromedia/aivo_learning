"""CC-24 — URL / network policy: SSRF, DNS rebinding, redirects, size, credentials.

Every server here is a loopback fixture; every hostname is a resolver-stub
name that resolves nowhere else. Planted attacks are asserted to FAIL CLOSED
with a redacted, typed refusal.
"""

from __future__ import annotations

import hashlib
import io
import os
import ssl
import sys
import threading
import time
from pathlib import Path

import pytest

from aivo_ml.acquisition.url_policy import (
    AuthHeaderSpec,
    FetchRequest,
    FixtureOverrides,
    NetworkPolicy,
    PinnedHTTPSConnection,
    RateLimiter,
    SafeFetcher,
    UrlRefused,
    check_address,
    query_digest,
    resolve_and_screen,
    validate_url,
)

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "downloader"))
import harness as hx

TOKEN = "hf_FIXTUREtoken0123456789abcdefXYZ"  # synthetic, token-SHAPED on purpose


def policy_for(server: hx.FixtureServer, **overrides):
    mapping = overrides.pop("mapping", None)
    kwargs = {
        "allowed_hosts": (server.hostport(), server.hostport(hx.OTHER_HOST)),
        "allowed_path_prefixes": ("/",),
        "allowed_content_types": ("text/plain", "application/json"),
        "max_redirects": 3,
        "max_object_bytes": 1024 * 1024,
        "fixture_overrides": hx.fixture_overrides(mapping),
    }
    kwargs.update(overrides)
    return NetworkPolicy(**kwargs)


def fetch(fetcher: SafeFetcher, url: str, cancel=None, max_bytes=None):
    sink = io.BytesIO()
    outcome = fetcher.fetch(FetchRequest(url), sink, cancel, max_bytes)
    return outcome, sink.getvalue()


# ── Address policy (twin of ip-policy.test.ts) ───────────────────────


@pytest.mark.parametrize(
    "address,expected",
    [
        ("127.0.0.1", "loopback"),
        ("127.8.9.10", "loopback"),
        ("::1", "loopback"),
        ("169.254.169.254", "link-local"),
        ("169.254.0.1", "link-local"),
        ("fe80::1", "link-local"),
        ("10.0.0.1", "rfc1918-private"),
        ("172.16.0.1", "rfc1918-private"),
        ("172.31.255.255", "rfc1918-private"),
        ("192.168.1.1", "rfc1918-private"),
        ("100.64.0.1", "carrier-grade-nat"),
        ("224.0.0.251", "multicast"),
        ("240.0.0.1", "reserved"),
        ("255.255.255.255", "broadcast"),
        ("0.0.0.0", "this-network"),
        ("192.0.2.55", "test-net"),
        ("198.51.100.1", "test-net"),
        ("203.0.113.9", "test-net"),
        ("198.18.0.1", "benchmarking"),
        ("2001:db8::1", "documentation"),
        ("fc00::1", "unique-local"),
        ("fd12:3456::1", "unique-local"),
        ("ff02::1", "multicast"),
        ("::", "unspecified"),
        ("::ffff:127.0.0.1", "v4-mapped:loopback"),
        ("::ffff:10.0.0.1", "v4-mapped:rfc1918-private"),
        ("::ffff:169.254.169.254", "v4-mapped:link-local"),
        ("64:ff9b::a00:1", "nat64:rfc1918-private"),
        ("::10.0.0.1", "v4-compatible-deprecated"),
        ("::93.184.216.34", "v4-compatible-deprecated"),
        ("not-an-ip", "unparseable-address"),
        ("300.1.1.1", "unparseable-address"),
        ("fe80::1%eth0", "scoped-address"),
    ],
)
def test_address_policy_is_default_deny(address, expected):
    assert check_address(address) == expected


@pytest.mark.parametrize(
    "address",
    [
        "93.184.216.34",
        "151.101.0.204",
        "172.32.0.1",
        "100.128.0.1",
        "2606:4700::6810:85e5",
        "::ffff:93.184.216.34",
    ],
)
def test_public_unicast_is_allowed(address):
    assert check_address(address) is None


# ── URL validation ───────────────────────────────────────────────────


@pytest.mark.parametrize(
    "url,code",
    [
        ("http://fixture.test:1/a", "insecure_scheme"),
        ("ftp://fixture.test:1/a", "insecure_scheme"),
        ("https://user:pw@fixture.test:1/a", "credentials_in_url"),
        ("https://evil.test:1/a", "host_not_allowlisted"),
        ("https://fixture.test:2/a", "host_not_allowlisted"),
        ("https://fixture.test:1/a/../etc/passwd", "path_traversal"),
        ("https://fixture.test:1/a/%2e%2e/etc/passwd", "path_traversal"),
        ("https://fixture.test:1/a/%252e%252e/x", "path_traversal"),
        ("https://fixture.test:1/a//b", "path_traversal"),
        ("https://fixture.test:1/a/./b", "path_traversal"),
        ("https://fixture.test:1/a%5cb", "path_traversal"),
        ("https://fixture.test:1/a%00b", "path_traversal"),
        ("https://fixture.test:1/other/x", "path_not_allowlisted"),
        ("https://fixture.test:1/allowedish", "path_not_allowlisted"),
    ],
)
def test_validate_url_refuses_planted_shapes(url, code):
    policy = NetworkPolicy(
        allowed_hosts=("fixture.test:1",),
        allowed_path_prefixes=("/a/", "/allowed"),
        allowed_content_types=("text/plain",),
    )
    with pytest.raises(UrlRefused) as exc:
        validate_url(url, policy)
    assert exc.value.code == code
    assert TOKEN not in str(exc.value)


def test_validate_url_accepts_exact_host_port_and_prefix_and_drops_query_from_canonical():
    policy = NetworkPolicy(
        allowed_hosts=("fixture.test:8443", "bulk.example"),
        allowed_path_prefixes=("/cache/epub/",),
        allowed_content_types=("text/plain",),
    )
    target = validate_url("https://fixture.test:8443/cache/epub/11/pg11.txt?token=SECRET", policy)
    assert target.hostport == "fixture.test:8443"
    assert target.canonical_url == "https://fixture.test:8443/cache/epub/11/pg11.txt"
    assert "SECRET" not in target.canonical_url
    assert query_digest(target.query) == query_digest("token=SECRET")
    # default port form is accepted for a bare allowlisted host
    assert validate_url("https://bulk.example/cache/epub/x", policy).hostport == "bulk.example"
    with pytest.raises(UrlRefused):
        validate_url("https://bulk.example:8443/cache/epub/x", policy)


def test_policy_refuses_wildcards_http_scheme_and_bad_bounds():
    policy = NetworkPolicy(
        allowed_hosts=("*.example",),
        allowed_path_prefixes=("relative",),
        allowed_content_types=("nonsense",),
        allowed_schemes=("https", "http"),
        allowed_methods=("DELETE",),
        max_redirects=99,
        max_object_bytes=0,
    )
    issues = policy.validate()
    for needle in (
        "allowedHosts:invalid",
        "allowedPathPrefixes:invalid",
        "allowedContentTypes:invalid",
        "allowedSchemes:refused:'http'",
        "allowedMethods",
        "maxRedirects",
        "maxObjectBytes",
    ):
        assert any(needle in i for i in issues), (needle, issues)


# ── DNS screening + rebinding ────────────────────────────────────────


def test_one_blocked_dns_answer_fails_the_whole_fetch():
    policy = NetworkPolicy(
        allowed_hosts=("dual.test",),
        allowed_path_prefixes=("/",),
        allowed_content_types=("text/plain",),
        fixture_overrides=FixtureOverrides(
            resolver=hx.resolver_for({"dual.test": ["93.184.216.34", "10.0.0.5"]})
        ),
    )
    with pytest.raises(UrlRefused) as exc:
        resolve_and_screen("dual.test", policy)
    assert exc.value.code == "private_address_blocked"
    assert exc.value.meta["range"] == "rfc1918-private"


def test_dns_failure_and_empty_answers_are_refused():
    policy = NetworkPolicy(
        allowed_hosts=("nx.test", "empty.test"),
        allowed_path_prefixes=("/",),
        allowed_content_types=("text/plain",),
        fixture_overrides=FixtureOverrides(resolver=hx.resolver_for({"empty.test": []})),
    )
    for host in ("nx.test", "empty.test"):
        with pytest.raises(UrlRefused) as exc:
            resolve_and_screen(host, policy)
        assert exc.value.code == "dns_resolution_failed"


def test_dns_rebinding_cannot_move_the_connection_off_the_screened_address():
    """The resolver answers a public address first and loopback second. The
    fetcher screens ONCE per hop and connects to that exact address — the
    second answer never influences where the socket goes; the Host header
    (and TLS SNI) stay on the hostname."""
    answers = iter([["93.184.216.34"], ["127.0.0.1"]])
    calls: list[str] = []

    def rebinding_resolver(host: str) -> list[str]:
        calls.append(host)
        return next(answers)

    connects: list[tuple[str, str, str, int]] = []

    class RefusingConnection:
        def __init__(self, scheme, hostname, address, port, timeout):
            connects.append((scheme, hostname, address, port))

        def putrequest(self, *a, **k):
            raise ConnectionRefusedError("fixture: no route to the public address")

        def close(self):
            return None

    policy = NetworkPolicy(
        allowed_hosts=("rebind.test",),
        allowed_path_prefixes=("/",),
        allowed_content_types=("text/plain",),
        fixture_overrides=FixtureOverrides(resolver=rebinding_resolver),
    )
    fetcher = SafeFetcher(policy, connection_factory=RefusingConnection)  # type: ignore[arg-type]
    with pytest.raises(UrlRefused) as exc:
        fetch(fetcher, "https://rebind.test/x")
    assert exc.value.code == "connection_error" and exc.value.retryable
    assert calls == ["rebind.test"]  # resolved exactly once for the hop
    assert connects == [
        ("https", "rebind.test", "93.184.216.34", 443)
    ]  # pinned to the screened answer


def test_fixture_overrides_are_refused_in_production_like_environments(monkeypatch):
    monkeypatch.setenv("NODE_ENV", "production")
    policy = NetworkPolicy(
        allowed_hosts=("fixture.test:1",),
        allowed_path_prefixes=("/",),
        allowed_content_types=("text/plain",),
        fixture_overrides=FixtureOverrides(
            allow_insecure_http=True, allowed_addresses=("127.0.0.1",)
        ),
    )
    assert any("forbidden-in-production" in i for i in policy.validate())
    with pytest.raises(UrlRefused) as exc:
        SafeFetcher(policy)
    assert exc.value.code == "fixture_overrides_forbidden"
    monkeypatch.setenv("NODE_ENV", "development")
    monkeypatch.setenv("AIVO_ENV", "staging")
    with pytest.raises(UrlRefused):
        SafeFetcher(policy)


# ── Fixture-server behaviour ─────────────────────────────────────────


@pytest.fixture
def server():
    with hx.FixtureServer() as srv:
        yield srv


def test_streams_hashes_and_captures_reproducibility_headers(server):
    body = b"hello corpus\n" * 1000
    server.add(
        "/a/doc.txt",
        body,
        headers={"ETag": '"v1"', "Last-Modified": "Tue, 01 Sep 2026 00:00:00 GMT"},
    )
    fetcher = SafeFetcher(policy_for(server))
    outcome, got = fetch(fetcher, server.url("/a/doc.txt") + "?k=v")
    assert got == body and outcome.sha256 == hx.sha256_hex(body) and outcome.byte_size == len(body)
    assert outcome.status == 200 and outcome.media_type == "text/plain"
    assert outcome.etag == '"v1"' and outcome.last_modified.startswith("Tue")
    assert outcome.final_url == server.url("/a/doc.txt") and outcome.requested_url == server.url(
        "/a/doc.txt"
    )
    assert outcome.query_digest == query_digest("k=v") and "k=v" not in outcome.to_dict().values()
    assert outcome.headers["etag"] == '"v1"' and "set-cookie" not in outcome.headers
    req = server.requests_for("/a/doc.txt")[0]
    assert req["host"] == server.hostport()  # pinned Host header on the hostname, not the address
    assert req["headers"]["accept-encoding"] == "identity"
    assert req["headers"]["user-agent"].startswith("AIVO-corpus-acquisition")
    assert req["query"] == "k=v"


def test_redirect_to_private_address_is_refused_at_the_hop(server):
    mapping = {**hx.default_mapping(), "internal.test": ["10.0.0.5"]}
    server.redirect("/r", "https://internal.test/secret")
    policy = policy_for(server, mapping=mapping, allowed_hosts=(server.hostport(), "internal.test"))
    with pytest.raises(UrlRefused) as exc:
        fetch(SafeFetcher(policy), server.url("/r"))
    assert exc.value.code == "private_address_blocked"
    assert exc.value.meta == {"host": "internal.test", "range": "rfc1918-private", "hop": 1}


def test_redirect_to_cloud_metadata_and_unlisted_hosts_refused(server):
    server.redirect("/meta", "https://169.254.169.254/latest/meta-data/")
    server.redirect("/unlisted", "https://evil.test/x")
    server.redirect("/scheme", "http://fixture.test/x")
    fetcher = SafeFetcher(policy_for(server))
    # an IP-literal host is never allowlisted (and would be screened by the address policy anyway)
    for path, code in (
        ("/meta", "host_not_allowlisted"),
        ("/unlisted", "host_not_allowlisted"),
        ("/scheme", "insecure_scheme"),
    ):
        with pytest.raises(UrlRefused) as exc:
            fetch(fetcher, server.url(path))
        assert exc.value.code == code, path
        assert exc.value.meta["hop"] == 1


def test_redirect_chain_over_max_is_refused_and_relative_locations_are_revalidated(server):
    server.redirect("/r1", "/r2")
    server.redirect("/r2", "/r3")
    server.redirect("/r3", "/end")
    server.add("/end", b"fin")
    with pytest.raises(UrlRefused) as exc:
        fetch(SafeFetcher(policy_for(server, max_redirects=2)), server.url("/r1"))
    assert exc.value.code == "too_many_redirects" and exc.value.meta["max"] == 2
    outcome, got = fetch(SafeFetcher(policy_for(server, max_redirects=3)), server.url("/r1"))
    assert got == b"fin" and outcome.final_url == server.url("/end")
    assert outcome.redirect_hosts == [server.hostport()] * 3
    server.redirect("/trav", "/../../etc/passwd")
    with pytest.raises(UrlRefused) as exc:
        fetch(SafeFetcher(policy_for(server)), server.url("/trav"))
    assert exc.value.code == "path_traversal"
    server.add("/noloc", status=302)
    with pytest.raises(UrlRefused) as exc:
        fetch(SafeFetcher(policy_for(server)), server.url("/noloc"))
    assert exc.value.code == "redirect_invalid"


def test_credential_rides_only_to_the_origin_host_and_is_stripped_on_redirect(server, monkeypatch):
    monkeypatch.setenv("AIVO_TEST_ACQ_TOKEN", TOKEN)
    server.redirect("/start", server.url("/landing", hx.OTHER_HOST))
    server.add("/landing", b"other host body")
    policy = policy_for(server, auth=AuthHeaderSpec("Authorization", "AIVO_TEST_ACQ_TOKEN"))
    outcome, got = fetch(SafeFetcher(policy), server.url("/start"))
    assert got == b"other host body"
    first, second = server.requests_for("/start")[0], server.requests_for("/landing")[0]
    assert first["headers"]["authorization"] == TOKEN  # origin host: credential present
    assert "authorization" not in second["headers"]  # cross-host redirect: stripped
    assert TOKEN not in str(outcome.to_dict())
    # a redirect BACK to the origin host never re-attaches it either
    server.redirect("/bounce", server.url("/back", hx.OTHER_HOST))
    server.redirect("/back", server.url("/home"))
    server.add("/home", b"home")
    fetch(SafeFetcher(policy), server.url("/bounce"))
    assert "authorization" not in server.requests_for("/home")[0]["headers"]


def test_missing_credential_env_is_refused_before_any_request(server, monkeypatch):
    monkeypatch.delenv("AIVO_TEST_ACQ_TOKEN", raising=False)
    server.add("/x", b"x")
    policy = policy_for(server, auth=AuthHeaderSpec("Authorization", "AIVO_TEST_ACQ_TOKEN"))
    with pytest.raises(UrlRefused) as exc:
        fetch(SafeFetcher(policy), server.url("/x"))
    assert exc.value.code == "auth_env_missing" and exc.value.meta == {
        "envVar": "AIVO_TEST_ACQ_TOKEN"
    }
    assert server.count("/x") == 0


def test_oversized_body_is_refused_before_and_during_streaming(server):
    big = b"x" * (2 * 1024 * 1024)
    server.add("/declared", big)  # Content-Length declared
    server.add("/undeclared", chunks=[big[: 1024 * 1024], big[1024 * 1024 :]])  # close-delimited
    fetcher = SafeFetcher(policy_for(server, max_object_bytes=1024 * 1024))
    with pytest.raises(UrlRefused) as exc:
        fetch(fetcher, server.url("/declared"))
    assert exc.value.code == "body_too_large" and exc.value.meta["declared"] == len(big)
    sink = io.BytesIO()
    with pytest.raises(UrlRefused) as exc:
        fetcher.fetch(FetchRequest(server.url("/undeclared")), sink)
    assert exc.value.code == "body_too_large"
    assert len(sink.getvalue()) <= 1024 * 1024  # the guard runs BEFORE the chunk is written
    # a caller-supplied cap below the policy cap wins
    server.add("/small", b"y" * 4096)
    with pytest.raises(UrlRefused):
        fetch(fetcher, server.url("/small"), max_bytes=1000)


def test_content_type_encoding_status_and_not_modified_are_typed_refusals(server):
    server.add("/bin", b"\x00\x01", content_type="application/x-msdownload")
    server.add("/gz", b"\x1f\x8b", headers={"Content-Encoding": "gzip"})
    server.add("/busy", fail_times=5, fail_status=503)
    server.add("/gone", status=404)
    server.add("/same", status=304)
    fetcher = SafeFetcher(policy_for(server))
    expectations = {
        "/bin": ("media_type_mismatch", False),
        "/gz": ("unsupported_content_encoding", False),
        "/busy": ("http_status", True),
        "/gone": ("http_status", False),
        "/same": ("not_modified", False),
    }
    for path, (code, retryable) in expectations.items():
        with pytest.raises(UrlRefused) as exc:
            fetch(fetcher, server.url(path))
        assert exc.value.code == code and exc.value.retryable is retryable, path
    with pytest.raises(UrlRefused) as exc:
        fetch(fetcher, server.url("/busy"))
    assert exc.value.meta["retryAfterSeconds"] == 1.0


def test_cancellation_mid_stream_stops_the_read(server):
    server.add("/slow", chunks=[b"a" * 1024] * 50, chunk_delay_s=0.02)
    cancel = threading.Event()
    threading.Timer(0.1, cancel.set).start()
    with pytest.raises(UrlRefused) as exc:
        fetch(SafeFetcher(policy_for(server)), server.url("/slow"), cancel=cancel)
    assert exc.value.code == "cancelled"
    assert 0 < exc.value.meta["bytes"] < 50 * 1024


def test_method_allowlist_and_method_downgrade_on_303(server):
    server.add("/x", b"x")
    with pytest.raises(UrlRefused) as exc:
        SafeFetcher(policy_for(server)).fetch(
            FetchRequest(server.url("/x"), method="POST"), io.BytesIO()
        )
    assert exc.value.code == "method_not_allowlisted"
    server.redirect("/post-here", "/x", status=303)
    fetcher = SafeFetcher(policy_for(server, allowed_methods=("GET", "POST")))
    fetcher.fetch(FetchRequest(server.url("/post-here"), method="POST", body=b"q=1"), io.BytesIO())
    assert server.requests_for("/post-here")[0]["method"] == "POST"
    assert server.requests_for("/x")[-1]["method"] == "GET"


def test_refusal_metadata_never_carries_secrets_or_queries(server):
    server.add("/x", b"x", content_type="application/x-evil")
    with pytest.raises(UrlRefused) as exc:
        fetch(SafeFetcher(policy_for(server)), server.url("/x") + f"?token={TOKEN}")
    text = str(exc.value) + repr(exc.value.meta)
    assert TOKEN not in text and "token=" not in text
    with pytest.raises(ValueError):
        UrlRefused("made-up-code")


def test_rate_limiter_is_a_token_bucket_with_injectable_clock():
    now = [0.0]
    slept: list[float] = []

    def sleep(s: float) -> None:
        slept.append(s)
        now[0] += s

    limiter = RateLimiter(2, clock=lambda: now[0], sleep=sleep)
    limiter.acquire()
    limiter.acquire()
    limiter.acquire()  # third start within the minute must wait for the window
    assert limiter.waits == 1 and slept and 59.0 <= slept[0] <= 60.0
    with pytest.raises(ValueError):
        RateLimiter(0)


def test_https_transport_is_used_for_addresses_outside_the_fixture_allowlist(server):
    """The fixture seam downgrades transport ONLY for allowed fixture addresses;
    any other screened address gets the real TLS connection class."""
    from aivo_ml.acquisition.url_policy import (
        PinnedHTTPConnection,
        PinnedHTTPSConnection,
        default_connection_factory,
    )

    assert isinstance(
        default_connection_factory("https", "h.test", "93.184.216.34", 443, 1.0),
        PinnedHTTPSConnection,
    )
    assert isinstance(
        default_connection_factory("http", "h.test", "127.0.0.1", 80, 1.0), PinnedHTTPConnection
    )
    seen: list[str] = []
    real = default_connection_factory

    def spy(scheme, hostname, address, port, timeout):
        seen.append(scheme)
        return real(scheme, hostname, address, port, timeout)

    server.add("/x", b"x")
    fetch(SafeFetcher(policy_for(server), connection_factory=spy), server.url("/x"))
    assert seen == ["http"]  # loopback fixture address → plain transport
    policy = policy_for(
        server, mapping={hx.FIXTURE_HOST: ["93.184.216.34"]}, connect_timeout_seconds=0.2
    )
    start = time.monotonic()
    with pytest.raises(UrlRefused) as exc:
        fetch(SafeFetcher(policy, connection_factory=spy), server.url("/x"))
    assert seen[-1] == "https" and exc.value.code in ("connect_timeout", "connection_error")
    assert time.monotonic() - start < 10
    assert os.environ.get("NODE_ENV") != "production"


# ── The REAL pinned TLS path, offline (review-round-2 P2) ────────────


def test_pinned_https_connection_verifies_the_hostname_and_records_the_peer_certificate(
    tmp_path,
):
    """Planted defect: `tlsPeerCertSha256` was always null — the digest was
    read after `getresponse()` had already closed the `Connection: close`
    socket. The pinned connection now captures the DER certificate at
    handshake time. Exercised against a loopback TLS listener with a
    certificate minted at test time (never committed): the socket goes to
    the SCREENED address while SNI + validation stay on the hostname, and a
    hostname the certificate does not name is refused."""
    cert, key = hx.self_signed_cert(tmp_path, hx.FIXTURE_HOST)
    server_ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    server_ctx.load_cert_chain(str(cert), str(key))
    client_ctx = ssl.create_default_context(cafile=str(cert))
    client_ctx.check_hostname = True
    client_ctx.verify_mode = ssl.CERT_REQUIRED
    seen: list[tuple[str, str, str]] = []

    def factory(scheme, hostname, address, port, timeout):
        seen.append((scheme, hostname, address))
        return PinnedHTTPSConnection(hostname, address, port, timeout, client_ctx)

    overrides = FixtureOverrides(
        allow_insecure_http=False,
        allowed_addresses=(hx.LOOPBACK,),
        resolver=hx.resolver_for(hx.default_mapping()),
    )
    with hx.FixtureServer(tls_context=server_ctx) as server:
        server.add("/x", b"tls ok\n")
        policy = policy_for(server, fixture_overrides=overrides)
        outcome, body = fetch(SafeFetcher(policy, connection_factory=factory), server.url("/x"))
        assert outcome.status == 200 and body == b"tls ok\n"
        der = ssl.PEM_cert_to_DER_cert(cert.read_text(encoding="utf-8"))
        assert outcome.tls_peer_cert_sha256 == hashlib.sha256(der).hexdigest()
        assert outcome.to_dict()["tlsPeerCertSha256"] == outcome.tls_peer_cert_sha256
        # https transport, SNI / validation on the hostname, socket to the screened address
        assert seen == [("https", hx.FIXTURE_HOST, hx.LOOPBACK)]
        assert server.requests[-1]["host"] == server.hostport()
        # the same listener addressed under a name the certificate does not carry
        policy2 = policy_for(
            server, allowed_hosts=(server.hostport(hx.OTHER_HOST),), fixture_overrides=overrides
        )
        with pytest.raises(UrlRefused) as exc:
            fetch(SafeFetcher(policy2, connection_factory=factory), server.url("/x", hx.OTHER_HOST))
        assert exc.value.code == "connection_error"
        assert exc.value.meta["reason"] == "tls:SSLCertVerificationError"
        assert server.count("/x") == 1  # the refused handshake never became a request
