"""Pod-side security checks for checklist §9 (CC-02): minimal /
authenticated ports, secret references, no shell-history leakage, outbound
deny-by-default, wrong-scope / replay / tamper refusals, rotation drill.

Every check is a pure function over INJECTED inputs — a ``read_file``, an
``environ``, an ``egress_probe``, the storage record, the object-storage
policy — so each one is unit-tested against planted defects (an open
notebook listener, a token in ``~/.bash_history``, a successful egress,
a secret outside the principal) without a Pod. ``qualification_steps.py
security`` wires the real inputs on the Pod.

Nothing operational is recorded: listeners are port + scope (loopback /
any / external — never the address), shell history is a hit COUNT (never
a line), secrets are NAMES (and, off-Pod, only a count of the host's
foreign secret-named variables), the egress probe records the public
target name and an exception type (never a proxy address). Stdlib-only.
"""

from __future__ import annotations

import http.client
import ipaddress
import json
import re
import socket
import urllib.parse
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_runpod.config import PRINCIPALS, DeploymentConfig, is_known_secret_name
from aivo_runpod.probe import (
    CREDENTIAL_SHAPE_RE,
    FORBIDDEN_ON_TRAINING_POD,
    env_names_matching,
    is_secret_named,
)

PODSECURITY_VERSION = 1

#: Listening sockets are read from procfs (the container's own network
#: namespace) — no external tool, always present on Linux.
PROC_NET_TCP_FILES: tuple[str, ...] = ("/proc/net/tcp", "/proc/net/tcp6")
_LISTEN_STATE = "0A"

#: Shell / REPL history files scanned under $HOME (plus $HISTFILE).
HISTORY_FILES: tuple[str, ...] = (
    ".bash_history",
    ".zsh_history",
    ".sh_history",
    ".python_history",
    ".node_repl_history",
)
#: An inline assignment of a secret-named (or Pod-identifier) variable in
#: history is a leak even when the value has no recognisable shape.
_INLINE_SECRET_ASSIGN_RE = re.compile(
    r"(?:^|[\s;&|(])(?:export\s+)?"
    r"([A-Za-z_][A-Za-z0-9_]*(?:_KEY|_SECRET|_TOKEN|PASSWORD|PASSWD|CREDENTIAL)S?(?:_V\d+)?"
    r"|AIVO_POD_ID|RUNPOD_POD_ID)=\S+"
)

#: Hosted-provider endpoints a training Pod must NOT reach (public names).
DENIED_EGRESS_TARGETS: tuple[tuple[str, int], ...] = (
    ("api.openai.com", 443),
    ("api.anthropic.com", 443),
)
EGRESS_TIMEOUT_S = 3.0

#: (host, port, timeout_s, environ) -> ("reached" | "denied", detail)
EgressProbe = Callable[[str, int, float, dict[str, str]], tuple[str, str]]
ReadFile = Callable[[str], str]

_IPV4_RE = re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b")
_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_ISO_UTC_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$")
_STATUS_ORDER = ("FAIL", "BLOCKED_REAL_ENV", "HOLD", "PASS")


def read_text_or_empty(path: str) -> str:
    """The real ``read_file``: missing / unreadable → ``""``."""
    try:
        return Path(path).read_text(encoding="utf-8", errors="replace")
    except OSError:
        return ""


def worst(statuses: list[str]) -> str:
    for status in _STATUS_ORDER:
        if status in statuses:
            return status
    return "PASS"


# ── §9a listening ports ────────────────────────────────────────────────


def decode_proc_address(hex_addr: str) -> str | None:
    """procfs little-endian hex → dotted/colon address (IPv4 8 hex, IPv6 32)."""
    try:
        if len(hex_addr) == 8:
            return str(ipaddress.IPv4Address(bytes.fromhex(hex_addr)[::-1]))
        if len(hex_addr) == 32:
            raw = b"".join(bytes.fromhex(hex_addr[i : i + 8])[::-1] for i in range(0, 32, 8))
            return str(ipaddress.IPv6Address(raw))
    except ValueError:
        return None
    return None


def address_scope(address: str) -> str:
    """``loopback`` (not reachable from the network), ``any`` (wildcard) or
    ``external`` (a specific non-loopback address)."""
    ip: ipaddress.IPv4Address | ipaddress.IPv6Address = ipaddress.ip_address(address)
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
        ip = ip.ipv4_mapped
    if ip.is_unspecified:
        return "any"
    if ip.is_loopback:
        return "loopback"
    return "external"


def parse_proc_net_tcp(text: str) -> list[dict[str, Any]]:
    """LISTEN rows of ``/proc/net/tcp`` / ``tcp6`` as ``{port, scope}`` —
    the address itself is classified and dropped."""
    listeners: list[dict[str, Any]] = []
    for line in text.splitlines()[1:]:
        cols = line.split()
        if len(cols) < 4 or cols[3] != _LISTEN_STATE:
            continue
        addr_hex, _, port_hex = cols[1].rpartition(":")
        address = decode_proc_address(addr_hex)
        if address is None:
            continue
        try:
            port = int(port_hex, 16)
        except ValueError:
            continue
        listeners.append({"port": port, "scope": address_scope(address)})
    return listeners


def listening_ports(
    read_file: ReadFile, config: DeploymentConfig, host_role: str = "pod"
) -> dict[str, Any]:
    """Every listener bound beyond loopback must be covered by a declared
    port policy with an authentication method; anything else is FAIL. The
    per-listener rows are recorded on a Pod only — a rehearsal host's port
    inventory is not evidence (counts are kept)."""
    primary = read_file(PROC_NET_TCP_FILES[0])
    if not primary.strip():
        return {
            "status": "BLOCKED_REAL_ENV",
            "detail": f"{PROC_NET_TCP_FILES[0]} unreadable: listeners cannot be enumerated",
            "listeners": [],
            "uncovered": [],
            "declaredPorts": sorted(set(config.ports) | {p.port for p in config.port_policies}),
        }
    seen: dict[tuple[int, str], dict[str, Any]] = {}
    for path in PROC_NET_TCP_FILES:
        for entry in parse_proc_net_tcp(
            primary if path == PROC_NET_TCP_FILES[0] else read_file(path)
        ):
            seen[(entry["port"], entry["scope"])] = entry
    policies = {p.port: p for p in config.port_policies}
    declared = set(config.ports) | set(policies)
    rows: list[dict[str, Any]] = []
    uncovered: list[int] = []
    for entry in sorted(seen.values(), key=lambda e: (e["port"], e["scope"])):
        policy = policies.get(entry["port"])
        exposed = entry["scope"] != "loopback"
        covered = (not exposed) or (policy is not None and policy.auth != "none")
        rows.append(
            {
                **entry,
                "declared": entry["port"] in declared,
                "auth": policy.auth if policy else None,
                "covered": covered,
            }
        )
        if not covered and entry["port"] not in uncovered:
            uncovered.append(entry["port"])
    uncovered.sort()
    status = "FAIL" if uncovered else "PASS"
    if not uncovered:
        detail = (
            f"{len(rows)} listener(s); every non-loopback listener is covered by an "
            "authenticated port policy"
        )
    elif host_role == "pod":
        detail = "uncovered-listener:" + ",".join(str(p) for p in uncovered)
    else:
        # A rehearsal host's port numbers are its inventory, not evidence.
        detail = f"uncovered-listener-count:{len(uncovered)} (ports not recorded off-Pod)"
    return {
        "status": status,
        "detail": detail,
        "listenerCount": len(rows),
        "nonLoopbackCount": sum(1 for r in rows if r["scope"] != "loopback"),
        "listeners": rows
        if host_role == "pod"
        else "not recorded off-Pod (a host's port inventory is not evidence)",
        "uncovered": uncovered if host_role == "pod" else len(uncovered),
        "declaredPorts": sorted(declared),
    }


# ── §9b shell history ──────────────────────────────────────────────────


def shell_history_scan(read_file: ReadFile, environ: dict[str, str], home: str) -> dict[str, Any]:
    """COUNT of history lines carrying a credential shape, an inline
    assignment of a secret-named variable, or the VALUE of a secret-named
    variable from the environment. Lines are never recorded."""
    candidates: list[str] = []
    histfile = environ.get("HISTFILE", "").strip()
    if histfile:
        candidates.append(histfile)
    candidates += [str(Path(home) / name) for name in HISTORY_FILES]
    secret_values = [
        (value or "").strip()
        for name, value in environ.items()
        if is_secret_named(name) and len((value or "").strip()) >= 6
    ]
    scanned: list[str] = []
    hits = 0
    for path in dict.fromkeys(candidates):
        text = read_file(path)
        if not text:
            continue
        scanned.append(Path(path).name)
        for line in text.splitlines():
            if (
                CREDENTIAL_SHAPE_RE.search(line)
                or _INLINE_SECRET_ASSIGN_RE.search(line)
                or any(value in line for value in secret_values)
            ):
                hits += 1
    status = "FAIL" if hits else "PASS"
    detail = (
        f"{hits} history line(s) carry a secret assignment / credential shape / secret value"
        if hits
        else (
            f"{len(scanned)} history file(s) scanned, no secret material"
            if scanned
            else "no shell history file exists"
        )
    )
    return {"status": status, "detail": detail, "filesScanned": scanned, "hitCount": hits}


# ── §9c outbound deny-by-default ───────────────────────────────────────


def socket_egress_probe(
    host: str, port: int, timeout_s: float, environ: dict[str, str]
) -> tuple[str, str]:
    """The real probe: a raw TCP connect, then an HTTP CONNECT through the
    configured proxy when one is set. Deny-by-default means BOTH fail. The
    proxy address is never recorded — only the exception type."""
    try:
        with socket.create_connection((host, port), timeout=timeout_s):
            pass
        return "reached", "tcp-connect-succeeded"
    except OSError as exc:
        direct = f"tcp:{type(exc).__name__}"
    proxy = (environ.get("HTTPS_PROXY") or environ.get("https_proxy") or "").strip()
    if not proxy:
        return "denied", direct
    try:
        parsed = urllib.parse.urlsplit(proxy if "://" in proxy else "http://" + proxy)
        conn = http.client.HTTPConnection(
            parsed.hostname or "", parsed.port or 3128, timeout=timeout_s
        )
        conn.set_tunnel(host, port)
        conn.connect()
        conn.close()
        return "reached", "proxy-connect-succeeded"
    except (OSError, http.client.HTTPException, ValueError) as exc:
        return "denied", f"{direct};proxy:{type(exc).__name__}"


def egress_check(
    probe: EgressProbe,
    environ: dict[str, str],
    host_role: str,
    targets: tuple[tuple[str, int], ...] = DENIED_EGRESS_TARGETS,
) -> dict[str, Any]:
    proxy_configured = any(
        (environ.get(name) or "").strip()
        for name in ("HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy")
    )
    if host_role != "pod":
        return {
            "status": "BLOCKED_REAL_ENV",
            "detail": "egress is probed on the Pod only; a rehearsal host's network says nothing "
            "about the Pod",
            "probes": [],
            "proxyConfigured": proxy_configured,
        }
    probes: list[dict[str, Any]] = []
    for host, port in targets:
        outcome, detail = probe(host, port, EGRESS_TIMEOUT_S, environ)
        probes.append({"host": host, "port": port, "outcome": outcome, "detail": detail})
    reached = [p["host"] for p in probes if p["outcome"] == "reached"]
    return {
        "status": "FAIL" if reached else "PASS",
        "detail": (
            "egress-reached:" + ",".join(reached)
            if reached
            else f"{len(probes)} denied target(s) unreachable (deny-by-default holds)"
        ),
        "probes": probes,
        "proxyConfigured": proxy_configured,
    }


# ── §9d secret references ──────────────────────────────────────────────


def secret_name_check(
    environ: dict[str, str], config: DeploymentConfig, host_role: str
) -> dict[str, Any]:
    """Secret NAMES present must be exactly what the principal (plus the
    receipt-signing principal) holds and what the template references."""
    principal = PRINCIPALS.get(config.principal)
    signing = PRINCIPALS["aivo-receipt-signing"]
    present_known = sorted(n for n, v in environ.items() if v and is_known_secret_name(n))
    not_held = [
        n
        for n in present_known
        if not (principal is not None and principal.holds(n)) and not signing.holds(n)
    ]
    forbidden = (
        sorted(n for label in FORBIDDEN_ON_TRAINING_POD for n in env_names_matching(label, environ))
        if config.workload == "training"
        else []
    )
    referenced = sorted(s.env_var for s in config.secrets)
    referenced_absent = [n for n in referenced if not (environ.get(n) or "").strip()]
    foreign = sorted(
        n for n, v in environ.items() if v and is_secret_named(n) and not is_known_secret_name(n)
    )
    issues: list[str] = []
    if forbidden:
        issues.append("forbidden-secret-present:" + ",".join(forbidden))
    if not_held:
        issues.append("secret-not-held-by-principal:" + ",".join(not_held))
    if referenced_absent:
        issues.append("referenced-secret-absent:" + ",".join(referenced_absent))
    if issues:
        status = "FAIL"
    elif foreign:
        status = "HOLD"
        issues.append(
            f"foreign-secret-named-env-present:{len(foreign)} (not an AIVO secret; justify or remove)"
        )
    else:
        status = "PASS"
    return {
        "status": status,
        "detail": "; ".join(issues)
        or "present secret names are a subset of principal + receipt-signing; "
        "every referenced secret present; nothing forbidden",
        "principal": config.principal,
        "presentKnownSecretNames": present_known,
        "notHeldByPrincipal": not_held,
        "forbiddenPresent": forbidden,
        "referencedSecretNames": referenced,
        "referencedAbsent": referenced_absent,
        "foreignSecretNamedCount": len(foreign),
        "foreignSecretNamedNames": foreign
        if host_role == "pod"
        else "not recorded off-Pod (a host's credential inventory is not evidence)",
    }


# ── §9e wrong-scope / replay / tamper refusals (from the storage step) ──

_SELF_TEST_CHECKS: dict[str, str] = {
    "wrongScopeRefused": "servingWriteRefused",
    "replayRefused": "overwriteRefused",
    "tamperRefused": "corruptedRefused",
    "wrongDigestRefused": "wrongDigestRefused",
    "mutableKeyRefused": "mutableKeyRefused",
}


def refusal_evidence(storage_record: dict[str, Any] | None) -> dict[str, Any]:
    """Derived from ``storage-persistence.json``: the verifier self-test
    proves the refusals (real code, local), the credentialed round trip
    proves the Pod's own material against the authoritative store."""
    if not isinstance(storage_record, dict):
        return {
            "status": "BLOCKED_REAL_ENV",
            "detail": "storage-persistence.json not present; run the storage step first",
            "checks": {},
            "source": "storage-persistence.json",
        }
    phases = storage_record.get("phases") or {}
    self_test = ((phases.get("self-test") or {}).get("checks")) or {}
    checks = {label: bool(self_test.get(key)) for label, key in _SELF_TEST_CHECKS.items()}
    round_trip = (storage_record.get("phaseStatuses") or {}).get("round-trip")
    checks["credentialedRoundTrip"] = round_trip == "PASS"
    if self_test and not all(checks[label] for label in _SELF_TEST_CHECKS):
        status = "FAIL"
        detail = "self-test refusals failed: " + ",".join(
            label for label in _SELF_TEST_CHECKS if not checks[label]
        )
    elif not self_test:
        status, detail = "BLOCKED_REAL_ENV", "storage self-test phase not recorded"
    elif round_trip != "PASS":
        status = "BLOCKED_REAL_ENV" if round_trip in (None, "BLOCKED_REAL_ENV") else "FAIL"
        detail = f"credentialed round trip against the authoritative store: {round_trip}"
    else:
        status, detail = "PASS", "wrong-scope, replay, tamper and mutable-key refusals proven; "
        "credentialed round trip verified"
    return {
        "status": status,
        "detail": detail,
        "checks": checks,
        "source": "storage-persistence.json",
        "missingSecretRefusal": "unit-tested (S3 store without credentials → BLOCKED_REAL_ENV, "
        "never a silent skip)",
    }


# ── §9f rotation / revocation drill (object-storage-policy.json) ───────

ROTATION_DRILL_CHECKS: tuple[str, ...] = (
    "expiredOrRevokedKeyRefused",
    "wrongScopeRefused",
    "replayRefused",
    "missingSecretRefused",
    "rotationWindowHandledByRunningJob",
)


def validate_rotation_record(tested: Any) -> list[str]:
    """Issues in ``rotationAndRevocation.tested`` (identities runbook §5.6)."""
    if not isinstance(tested, dict):
        return ["rotation-record-not-an-object"]
    issues: list[str] = []
    drilled = tested.get("drilledAtUtc")
    if not isinstance(drilled, str) or not _ISO_UTC_RE.match(drilled):
        issues.append("drilledAtUtc-missing-or-not-utc")
    else:
        when = datetime.strptime(drilled, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=UTC)
        if when > datetime.now(UTC):
            issues.append("drilledAtUtc-in-the-future")
    checks = tested.get("checks")
    if not isinstance(checks, dict):
        issues.append("checks-missing")
    else:
        for name in ROTATION_DRILL_CHECKS:
            if checks.get(name) is not True:
                issues.append(f"drill-check-not-true:{name}")
    digests = tested.get("receiptDigests")
    if (
        not isinstance(digests, list)
        or not digests
        or not all(isinstance(d, str) and _DIGEST_RE.match(d) for d in digests)
    ):
        issues.append("receiptDigests-missing-or-not-sha256")
    text = json.dumps(tested, sort_keys=True)
    if CREDENTIAL_SHAPE_RE.search(text):
        issues.append("credential-shaped-string-in-rotation-record")
    if _IPV4_RE.search(text):
        issues.append("ipv4-address-in-rotation-record")
    return issues


def rotation_drill_check(policy: dict[str, Any] | None) -> dict[str, Any]:
    rotation = (policy or {}).get("rotationAndRevocation") or {}
    tested = rotation.get("tested")
    if tested is None:
        return {
            "status": "HOLD",
            "detail": "object-storage-policy.json rotationAndRevocation.tested is null: the "
            "rotation/revocation drill (RUNPOD_IDENTITIES_AND_STORAGE.md §5) is not recorded",
            "record": None,
            "issues": [],
        }
    issues = validate_rotation_record(tested)
    return {
        "status": "FAIL" if issues else "PASS",
        "detail": "; ".join(issues) or "rotation/revocation drill recorded with signed receipts",
        "record": {
            "drilledAtUtc": tested.get("drilledAtUtc"),
            "checks": tested.get("checks"),
            "receiptDigestCount": len(tested.get("receiptDigests") or []),
        }
        if not issues
        else None,
        "issues": issues,
    }


# ── all of §9 on one Pod ───────────────────────────────────────────────


def pod_side_checks(
    config: DeploymentConfig,
    environ: dict[str, str],
    read_file: ReadFile,
    egress_probe: EgressProbe,
    home: str,
    storage_record: dict[str, Any] | None,
    policy: dict[str, Any] | None,
    host_role: str,
) -> dict[str, Any]:
    """Every Pod-side check with one combined status. Off-Pod the local
    measurements are recorded but the combined status is BLOCKED_REAL_ENV:
    a rehearsal host's ports, history and network are not the Pod's."""
    checks = {
        "listeningPorts": listening_ports(read_file, config, host_role),
        "shellHistory": shell_history_scan(read_file, environ, home),
        "outboundDenyByDefault": egress_check(egress_probe, environ, host_role),
        "secretReferences": secret_name_check(environ, config, host_role),
        "scopeReplayTamperRefusals": refusal_evidence(storage_record),
        "rotationRevocationDrill": rotation_drill_check(policy),
    }
    statuses = [c["status"] for c in checks.values()]
    summary = "; ".join(
        f"{name}:{c['status']}" + ("" if c["status"] == "PASS" else f" ({c['detail']})")
        for name, c in checks.items()
    )
    if host_role == "pod":
        status = worst(statuses)
    else:
        status = "BLOCKED_REAL_ENV"
        summary = "measured on a rehearsal host, not Pod evidence — " + summary
    return {
        "podSecurityVersion": PODSECURITY_VERSION,
        "status": status,
        "detail": summary,
        "checks": checks,
        "rule": "PASS only on hostRole=pod when every check is PASS: no uncovered non-loopback "
        "listener, zero secret lines in shell history, every denied egress target unreachable, "
        "secret names a subset of principal + receipt-signing with nothing forbidden, refusals proven with "
        "a credentialed round trip, rotation drill recorded",
    }
