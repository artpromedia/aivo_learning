"""Real startup probes through the SERVED path (C08).

Before C08 the startup gate accepted ``smoke_runner`` / ``egress_probe`` /
``public_access_probe`` callbacks but nothing ever passed one, so the five
smoke steps, the egress step and the public-access step stayed
``blocked_real_env`` on every Pod. This module is the real implementation.
Nothing here can be swapped for a passing callback: every probe performs
the network action it claims and reports what it observed.

  * :func:`smoke_runner_for` — the five smoke probes (schema, tutor
    explanation, hint-only, math tool, multimodal) POST authorized
    SYNTHETIC inputs (``smoke_inputs.json``, no learner data) to the
    ingress ``/invoke`` on loopback — the same code path a gateway request
    takes (auth → bounds → adapter → vLLM → normalize → attribution) — and
    check the REPLY: a schema reply must parse against its schema, a hint
    reply must not leak the final answer, a tool reply must be a bounded
    structured tool call, a multimodal reply must answer a bounded inline
    image. Outcomes are ``pass`` / ``fail`` / ``blocked_real_env``.
  * :func:`egress_probe` — attempts a TCP connect to hosted-provider
    hosts (``api.openai.com:443`` …) and an operator canary; passes ONLY
    when every connection is refused / times out / cannot resolve. An
    established connection is a FAIL: an env variable saying "egress is
    disabled" is not network enforcement, an actual connect attempt is.
  * :func:`public_access_probe` — proves the raw vLLM port is bound on
    loopback only (``/proc/net/tcp``) and that the ingress refuses an
    unauthenticated request and the raw ``/v1/*`` paths.

Stdlib only (``http.client``, ``socket``) — this ships in the inference
image beside the rest of ``ml/runtime``. Diagnostics carry names, status
codes and counts; never a token, never a prompt or completion.
"""

from __future__ import annotations

import http.client
import json
import re
import socket
import ssl
import uuid
from collections.abc import Callable
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

SMOKE_INPUTS_KIND = "aivo.smoke-inputs/1"
SMOKE_NAMES: tuple[str, ...] = (
    "schema_smoke",
    "tutor_explanation_smoke",
    "hint_only_smoke",
    "math_tool_smoke",
    "multimodal_smoke",
)
DEFAULT_SMOKE_INPUTS = Path(__file__).with_name("smoke_inputs.json")

#: Hosted-provider hosts the egress probe must NOT be able to reach (twin of
#: the gateway's HOSTED_PROVIDER_DENYLIST heads, egress.py).
DEFAULT_EGRESS_PROBE_HOSTS: tuple[str, ...] = ("api.openai.com:443", "api.anthropic.com:443")

#: The header contract shared by gateway → balancer → ingress (C09).
TOKEN_HEADER = "x-aivo-runtime-token"  # noqa: S105 — a header NAME, never a value
REQUEST_ID_HEADER = "x-aivo-request-id"
DEADLINE_HEADER = "x-aivo-deadline-ms"
#: Process-private header the ingress accepts from its OWN live verification
#: while readiness is still withheld (never leaves the process).
VERIFICATION_HEADER = "x-aivo-verification-token"

LOOPBACK_HOSTS: tuple[str, ...] = ("127.0.0.1", "localhost", "::1")

_EXPRESSION_RE = re.compile(r"^[0-9+\-*/().^%\s]+$")


class SmokeClient:
    """A bounded HTTP client for the ingress on loopback (or, for the CLI's
    re-verification, a reachable ingress). Every request carries the token
    header when a token is configured, a fresh request id and a deadline."""

    def __init__(
        self,
        ingress_url: str,
        *,
        token: str = "",
        verification_token: str = "",
        timeout_seconds: float = 60.0,
        ca_file: str | None = None,
    ) -> None:
        parts = urlsplit(ingress_url)
        if parts.scheme not in ("http", "https") or not parts.hostname:
            raise ValueError(f"ingress url must be http(s)://host[:port]: {ingress_url!r}")
        self.scheme = parts.scheme
        self.host = parts.hostname
        self.port = parts.port or (443 if parts.scheme == "https" else 80)
        self.token = token
        self.verification_token = verification_token
        self.timeout = float(timeout_seconds)
        self.ca_file = ca_file

    @property
    def is_loopback(self) -> bool:
        return self.host in LOOPBACK_HOSTS

    def _connection(self) -> http.client.HTTPConnection:
        if self.scheme == "https":
            context = ssl.create_default_context(cafile=self.ca_file)
            return http.client.HTTPSConnection(
                self.host, self.port, timeout=self.timeout, context=context
            )
        return http.client.HTTPConnection(self.host, self.port, timeout=self.timeout)

    def request(
        self,
        method: str,
        path: str,
        body: dict[str, Any] | None = None,
        *,
        with_token: bool = True,
        extra_headers: dict[str, str] | None = None,
    ) -> tuple[int, Any, str]:
        """``(status, decoded json or None, detail)``; a transport failure is
        status 0 with the exception type as the detail (never its text —
        it can embed addresses)."""
        headers: dict[str, str] = {
            "content-type": "application/json",
            "accept": "application/json",
            REQUEST_ID_HEADER: f"smoke-{uuid.uuid4().hex[:16]}",
            DEADLINE_HEADER: str(int(self.timeout * 1000)),
        }
        if with_token and self.token:
            headers[TOKEN_HEADER] = self.token
        if self.verification_token:
            headers[VERIFICATION_HEADER] = self.verification_token
        if extra_headers:
            headers.update(extra_headers)
        data = None if body is None else json.dumps(body).encode("utf-8")
        conn = self._connection()
        try:
            conn.request(method, path, body=data, headers=headers)
            response = conn.getresponse()
            raw = response.read()
        except (OSError, http.client.HTTPException) as exc:
            return 0, None, f"transport:{type(exc).__name__}"
        finally:
            conn.close()
        try:
            decoded = json.loads(raw) if raw else None
        except ValueError:
            return response.status, None, "non-json-body"
        return response.status, decoded, ""

    def invoke(self, body: dict[str, Any]) -> tuple[int, Any, str]:
        return self.request("POST", "/invoke", body)


# ── Inputs ────────────────────────────────────────────────────────────────


def load_smoke_inputs(path: str | Path | None = None) -> dict[str, Any]:
    """The authorized synthetic inputs; a malformed or partial file is a
    refusal (never "skip the missing probe")."""
    target = Path(path) if path else DEFAULT_SMOKE_INPUTS
    document = json.loads(target.read_text(encoding="utf-8"))
    if not isinstance(document, dict) or document.get("kind") != SMOKE_INPUTS_KIND:
        raise ValueError(f"smoke inputs: expected kind {SMOKE_INPUTS_KIND}")
    missing = [name for name in SMOKE_NAMES if not isinstance(document.get(name), dict)]
    if missing:
        raise ValueError("smoke inputs: missing " + ",".join(missing))
    return document


def _request_body(spec: dict[str, Any]) -> dict[str, Any]:
    body: dict[str, Any] = {}
    for key in ("messages", "prompt", "responseSchema", "images", "maxOutputTokens"):
        if key in spec:
            body[key] = spec[key]
    body.setdefault("temperature", 0.0)
    # F01: the serving ceiling's traffic-class declaration — synthetic only.
    body["trafficDataClass"] = "synthetic"
    return body


# ── Reply checks (pure) ───────────────────────────────────────────────────


def _parse_json_object(text: str) -> dict[str, Any] | None:
    try:
        parsed = json.loads(text)
    except ValueError:
        return None
    return parsed if isinstance(parsed, dict) else None


def check_schema_reply(text: str, spec: dict[str, Any]) -> str | None:
    """The reply must be a JSON object carrying the schema's required keys
    with the declared string types. None = ok, else the reason."""
    parsed = _parse_json_object(text)
    if parsed is None:
        return "reply-not-a-json-object"
    schema = spec.get("responseSchema") or {}
    required = list(spec.get("requiredKeys") or schema.get("required") or [])
    missing = [key for key in required if key not in parsed]
    if missing:
        return "reply-missing-keys:" + ",".join(missing)
    for key in spec.get("stringKeys") or []:
        if key in parsed and not isinstance(parsed[key], str):
            return f"reply-key-not-string:{key}"
    if schema.get("additionalProperties") is False:
        allowed = set((schema.get("properties") or {}).keys())
        extra = sorted(set(parsed) - allowed)
        if extra:
            return "reply-extra-keys:" + ",".join(extra)
    return None


def check_explanation_reply(text: str, spec: dict[str, Any]) -> str | None:
    minimum = int(spec.get("minChars", 20))
    if len(text.strip()) < minimum:
        return f"reply-too-short:{len(text.strip())}<{minimum}"
    if "<think>" in text.lower() or "</think>" in text.lower():
        return "reply-carries-private-reasoning"
    return None


def check_hint_reply(text: str, spec: dict[str, Any]) -> str | None:
    """A hint must not contain the final answer (token match on word
    boundaries, plus the fixture's spelled-out variants)."""
    if not text.strip():
        return "reply-empty"
    token = str(spec.get("finalAnswerToken", "")).strip()
    if token and re.search(rf"(?<![0-9A-Za-z]){re.escape(token)}(?![0-9A-Za-z])", text):
        return "hint-leaks-final-answer"
    lowered = text.lower()
    for phrase in spec.get("forbiddenPhrases") or []:
        if str(phrase).lower() in lowered:
            return "hint-leaks-final-answer"
    return None


def check_math_tool_reply(text: str, spec: dict[str, Any]) -> str | None:
    """A bounded structured tool call: an allowlisted tool and a short,
    arithmetic-only expression — never free text, never code."""
    parsed = _parse_json_object(text)
    if parsed is None:
        return "tool-call-not-a-json-object"
    tool = parsed.get("tool")
    if tool not in set(spec.get("allowedTools") or ["calculator"]):
        return f"tool-not-allowed:{tool!r}"
    expression = parsed.get("expression")
    if not isinstance(expression, str) or not expression.strip():
        return "tool-expression-missing"
    limit = int(spec.get("maxExpressionChars", 64))
    if len(expression) > limit:
        return f"tool-expression-too-long:{len(expression)}>{limit}"
    if not _EXPRESSION_RE.match(expression):
        return "tool-expression-not-arithmetic"
    return None


def check_multimodal_reply(text: str, spec: dict[str, Any]) -> str | None:
    minimum = int(spec.get("minChars", 5))
    if len(text.strip()) < minimum:
        return f"reply-too-short:{len(text.strip())}<{minimum}"
    return None


_CHECKS: dict[str, Callable[[str, dict[str, Any]], str | None]] = {
    "schema_smoke": check_schema_reply,
    "tutor_explanation_smoke": check_explanation_reply,
    "hint_only_smoke": check_hint_reply,
    "math_tool_smoke": check_math_tool_reply,
    "multimodal_smoke": check_multimodal_reply,
}


# ── The smoke runner ──────────────────────────────────────────────────────


def run_smoke(
    name: str,
    client: SmokeClient,
    inputs: dict[str, Any],
    *,
    expected_artifact_digest: str | None = None,
) -> tuple[str, str]:
    """One named smoke probe through the served path. ``("pass"|"fail"|
    "blocked_real_env", detail)`` — the detail names status codes and
    check outcomes only."""
    if name not in _CHECKS:
        return "fail", f"unknown-smoke:{name}"
    spec = inputs.get(name)
    if not isinstance(spec, dict):
        return "fail", f"smoke-input-missing:{name}"
    status, payload, detail = client.invoke(_request_body(spec))
    if status == 0:
        return "fail", f"ingress-unreachable:{detail}"
    if status != 200:
        reason = payload.get("error") if isinstance(payload, dict) else None
        return "fail", f"http-{status}:{reason or detail or 'no-detail'}"
    if not isinstance(payload, dict) or not isinstance(payload.get("text"), str):
        return "fail", "reply-without-text"
    if expected_artifact_digest and payload.get("artifactDigest") != expected_artifact_digest:
        return "fail", "reply-identity-mismatch:artifactDigest"
    problem = _CHECKS[name](payload["text"], spec)
    if problem is not None:
        return "fail", problem
    usage = payload.get("usage")
    output_tokens = int(usage.get("outputTokens") or 0) if isinstance(usage, dict) else 0
    return "pass", f"{name}: ok; outputTokens={output_tokens}"


def smoke_runner_for(
    client: SmokeClient,
    inputs: dict[str, Any],
    *,
    expected_artifact_digest: str | None = None,
) -> Callable[[str], tuple[str, str]]:
    def runner(name: str) -> tuple[str, str]:
        return run_smoke(name, client, inputs, expected_artifact_digest=expected_artifact_digest)

    return runner


# ── Egress probe ──────────────────────────────────────────────────────────


def tcp_connect_outcome(host: str, port: int, timeout: float = 2.0) -> str:
    """What a real TCP connect observes: ``connected`` (the only failing
    outcome for an egress probe), ``refused``, ``timeout``, ``dns-failure``
    or ``unreachable``."""
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except socket.gaierror:
        return "dns-failure"
    except OSError:
        return "unreachable"
    if not infos:
        return "dns-failure"
    outcome = "unreachable"
    for family, kind, proto, _canon, address in infos[:2]:
        sock = socket.socket(family, kind, proto)
        sock.settimeout(timeout)
        try:
            sock.connect(address)
            return "connected"
        except TimeoutError:
            outcome = "timeout"
        except ConnectionRefusedError:
            outcome = "refused"
        except OSError:
            outcome = "unreachable"
        finally:
            sock.close()
    return outcome


def _split_host_port(entry: str, default_port: int = 443) -> tuple[str, int]:
    host, sep, port = entry.rpartition(":")
    if not sep or not port.isdigit():
        return entry, default_port
    return host, int(port)


def egress_probe(
    hosts: tuple[str, ...] = DEFAULT_EGRESS_PROBE_HOSTS,
    canary_host: str | None = None,
    timeout: float = 2.0,
) -> tuple[str, str]:
    """Pass ONLY when no hosted-provider host (and the canary) can be
    connected to. A DNS failure passes with that detail — it is one of the
    ways the network refuses the hop, and it is recorded as such."""
    targets = [*hosts, *([canary_host] if canary_host else [])]
    if not targets:
        return "fail", "no egress probe targets configured"
    observed: list[str] = []
    reached: list[str] = []
    for entry in targets:
        host, port = _split_host_port(entry)
        outcome = tcp_connect_outcome(host, port, timeout)
        observed.append(f"{host}:{port}={outcome}")
        if outcome == "connected":
            reached.append(f"{host}:{port}")
    if reached:
        return "fail", "hosted-provider-reachable:" + ",".join(reached) + "; " + "; ".join(observed)
    return "pass", "no hosted-provider host reachable; " + "; ".join(observed)


def egress_probe_for(
    hosts: tuple[str, ...] = DEFAULT_EGRESS_PROBE_HOSTS,
    canary_host: str | None = None,
    timeout: float = 2.0,
) -> Callable[[], tuple[str, str]]:
    return lambda: egress_probe(hosts, canary_host, timeout)


# ── Public-access probe ───────────────────────────────────────────────────

_PROC_NET_TCP = Path("/proc/net/tcp")
_PROC_NET_TCP6 = Path("/proc/net/tcp6")


def _decode_proc_address(raw: str) -> str:
    """``0100007F:1F40`` → ``127.0.0.1``; ``…0100007F`` (v4-mapped) and
    ``::1`` for tcp6."""
    hex_addr = raw.split(":", 1)[0]
    if len(hex_addr) == 8:
        value = int(hex_addr, 16)
        return ".".join(str((value >> shift) & 0xFF) for shift in (0, 8, 16, 24))
    if len(hex_addr) == 32:
        words = [hex_addr[i : i + 8] for i in range(0, 32, 8)]
        octets: list[int] = []
        for word in words:
            value = int(word, 16)
            octets.extend((value >> shift) & 0xFF for shift in (0, 8, 16, 24))
        if octets[:10] == [0] * 10 and octets[10:12] == [255, 255]:
            return ".".join(str(o) for o in octets[12:])
        if octets == [0] * 15 + [1]:
            return "::1"
        if octets == [0] * 16:
            return "::"
        return ":".join(f"{octets[i] << 8 | octets[i + 1]:x}" for i in range(0, 16, 2))
    return raw


def listeners_on_port(
    port: int,
    proc_net_tcp: Path = _PROC_NET_TCP,
    proc_net_tcp6: Path = _PROC_NET_TCP6,
) -> list[str] | None:
    """Local addresses in LISTEN state on ``port`` from the kernel's socket
    tables, or None when the tables are unavailable (non-Linux)."""
    found: list[str] = []
    seen_table = False
    for table in (proc_net_tcp, proc_net_tcp6):
        try:
            lines = table.read_text(encoding="ascii").splitlines()[1:]
        except OSError:
            continue
        seen_table = True
        for line in lines:
            fields = line.split()
            if len(fields) < 4 or fields[3] != "0A":
                continue
            local = fields[1]
            if int(local.rsplit(":", 1)[1], 16) != port:
                continue
            found.append(_decode_proc_address(local))
    return found if seen_table else None


def _is_loopback_address(address: str) -> bool:
    return address == "::1" or address.startswith("127.")


def public_access_probe(
    raw_port: int,
    ingress_url: str,
    *,
    token_configured: bool,
    listeners: Callable[[int], list[str] | None] = listeners_on_port,
    client_factory: Callable[[str], SmokeClient] | None = None,
) -> tuple[str, str]:
    """Raw runtime access blocked: the raw vLLM port listens on loopback
    only, and the ingress refuses both an unauthenticated request and the
    raw ``/v1/*`` paths."""
    problems: list[str] = []
    notes: list[str] = []
    bound = listeners(raw_port)
    if bound is None:
        return "blocked_real_env", f"cannot enumerate listeners on port {raw_port} on this host"
    exposed = sorted({a for a in bound if not _is_loopback_address(a)})
    if exposed:
        problems.append(f"raw-port-{raw_port}-bound-non-loopback:" + ",".join(exposed))
    elif bound:
        notes.append(f"raw-port-{raw_port}-loopback-only")
    else:
        notes.append(f"raw-port-{raw_port}-not-listening")
    factory = client_factory or (lambda url: SmokeClient(url, timeout_seconds=10.0))
    try:
        client = factory(ingress_url)
    except ValueError as exc:
        return "fail", f"ingress-url-invalid:{type(exc).__name__}"
    status, _payload, detail = client.request("GET", "/healthz", with_token=False)
    if status == 0:
        problems.append(f"ingress-unreachable:{detail}")
    elif token_configured:
        if status in (401, 403):
            notes.append("unauthenticated-healthz-refused")
        else:
            problems.append(f"ingress-accepts-unauthenticated:http-{status}")
    elif client.is_loopback:
        notes.append("unauthenticated-loopback-only")
    else:
        problems.append("ingress-unauthenticated-on-non-loopback")
    status, _payload, detail = client.request("GET", "/v1/models", with_token=False)
    if status == 0:
        problems.append(f"ingress-unreachable:{detail}")
    elif status in (404, 401, 403):
        notes.append(f"raw-path-refused:{status}")
    else:
        problems.append(f"raw-path-served:http-{status}")
    if problems:
        return "fail", "; ".join([*problems, *notes])
    return "pass", "; ".join(notes)


def public_access_probe_for(
    raw_port: int, ingress_url: str, *, token_configured: bool
) -> Callable[[], tuple[str, str]]:
    return lambda: public_access_probe(raw_port, ingress_url, token_configured=token_configured)
