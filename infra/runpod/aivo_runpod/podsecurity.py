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

§9c is enforceability-aware (podsecurity v2). A reached canary is never
PASS by itself. When the Pod can also be shown to hold NO egress-control
mechanism — no ``CAP_NET_ADMIN`` (iptables/nftables), no unprivileged user
+ network namespace (a sandbox), no platform egress policy (RunPod has no
NetworkPolicy equivalent) — the requirement is unsatisfiable by the
workload, and the check HOLDs for a SIGNED operator egress-posture record
whose compensating controls are re-measured here (no hosted-provider
credential on the Pod, offline training environment). Reached with an
enforcement mechanism available, or with a hosted-provider credential
present, stays FAIL: that is a misconfiguration, not a platform limit.
"""

from __future__ import annotations

import ctypes
import errno
import http.client
import ipaddress
import json
import os
import re
import socket
import sys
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

PODSECURITY_VERSION = 2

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
#: () -> ("available" | "unavailable" | "unknown", detail)
UsernsProbe = Callable[[], tuple[str, str]]

#: RunPod offers a Pod no egress policy to configure — no Kubernetes
#: NetworkPolicy equivalent (recorded in
#: docs/aivo-model-program/evidence/cc-09/deploy-mechanism.json
#: ``networkPolicyEquivalent``). Injected into egress_check so a platform
#: that DOES is a one-constant change, and a planted True is FAIL-tested.
PLATFORM_EGRESS_POLICY_AVAILABLE = False
PLATFORM_EGRESS_POLICY_SOURCE = (
    "docs/aivo-model-program/evidence/cc-09/deploy-mechanism.json networkPolicyEquivalent"
)
#: capabilities(7) bit of CAP_NET_ADMIN — what iptables / nftables need.
CAP_NET_ADMIN_BIT = 12
PROC_SELF_STATUS = "/proc/self/status"
#: clone(2) flags of the user + network namespace pair an unprivileged
#: egress sandbox would need.
_CLONE_NEWUSER = 0x10000000
_CLONE_NEWNET = 0x40000000

#: Hosted-LLM provider credentials. On a Pod whose egress cannot be denied,
#: any of these present turns "could reach a provider" into "could USE one"
#: — FAIL, whatever the posture record says. HF_TOKEN is deliberately absent
#: (the training principal's own secret, for weight downloads).
HOSTED_PROVIDER_CREDENTIAL_NAMES: tuple[str, ...] = (
    "OPENAI_API_KEY",
    "AZURE_OPENAI_API_KEY",
    "ANTHROPIC_API_KEY",
    "GOOGLE_API_KEY",
    "GEMINI_API_KEY",
    "MISTRAL_API_KEY",
    "COHERE_API_KEY",
    "GROQ_API_KEY",
    "TOGETHER_API_KEY",
    "OPENROUTER_API_KEY",
    "XAI_API_KEY",
    "DEEPSEEK_API_KEY",
    "PERPLEXITY_API_KEY",
    "FIREWORKS_API_KEY",
    "REPLICATE_API_TOKEN",
)
#: The offline posture the pinned image bakes in (imagedigest.dockerfile_posture
#: requires it in the Dockerfile) — re-measured in the RUNNING environment.
OFFLINE_ENVIRONMENT_FLAGS: tuple[tuple[str, str], ...] = (
    ("HF_HUB_OFFLINE", "1"),
    ("TRANSFORMERS_OFFLINE", "1"),
)

#: The operator egress-posture record (infra/k8s/model-serving/egress-posture.json).
EGRESS_POSTURE_KIND = "training-pod-egress-posture/1"
EGRESS_POSTURE_PLATFORM = "runpod"
EGRESS_POSTURE_SIGNER = "infra.runpod.egress-posture"
EGRESS_CONTROL_FACTS: tuple[str, ...] = ("platformPolicy", "podCapabilities", "userNamespaces")
ACCEPTANCE_FIELDS: tuple[str, ...] = (
    "acceptedAtUtc",
    "acceptedBy",
    "role",
    "reviewByUtc",
    "rationale",
)
#: Every compensating control an accepted posture must name — each one is
#: something this program enforces elsewhere, never a promise.
REQUIRED_COMPENSATING_CONTROLS: tuple[str, ...] = (
    "no-hosted-provider-credentials",
    "offline-training-environment",
    "no-hosted-llm-client-in-image",
    "signed-receipts-on-every-exit",
    "wrong-scope-replay-tamper-refusals",
)

#: §9d: secret-NAMED variables that are not secrets, each with the reason
#: the reviewer accepted it. The name heuristic stays strict; this is the
#: reviewed exception list, recorded by name AND justification in the
#: output. A real credential never belongs here: AIVO_RUNPOD_API_KEY and
#: every serving secret stay FORBIDDEN on a training Pod regardless.
BENIGN_SECRET_NAMED_ENV: dict[str, str] = {
    "AIVO_IDEMPOTENCY_KEY": (
        "the template's control-plane idempotency tag (a map key, not a credential): "
        "infra/runpod/deployments/*.json idempotencyKey"
    ),
    "AIVO_MODEL_SNAPSHOT_OBJECT_KEY": (
        "the object-store KEY (path) of the pinned base snapshot — content-addressed, "
        "no secret: the template's snapshotObjectKey"
    ),
    "PUBLIC_KEY": (
        "the operator's SSH PUBLIC key, injected by RunPod for its key-authenticated SSH "
        "proxy — public by definition"
    ),
    "RUNPOD_API_KEY": (
        "injected by the RunPod platform on every Pod for its own agent (Pod-scoped, cannot "
        "be removed by the workload); NOT AIVO's control-plane key, which is "
        "AIVO_RUNPOD_API_KEY and stays FORBIDDEN on a training Pod"
    ),
}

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


def userns_egress_sandbox_probe() -> tuple[str, str]:
    """The real probe: can THIS process build an unprivileged user + network
    namespace — the only egress sandbox a capability-less Pod could build?
    Tried in a forked child so a success never touches the caller's own
    namespaces; only the child's exit status (an errno name) comes back."""
    try:
        libc = ctypes.CDLL(None, use_errno=True)
        unshare = libc.unshare
    except (OSError, AttributeError) as exc:
        return "unknown", f"libc:{type(exc).__name__}"
    try:
        pid = os.fork()
    except OSError as exc:
        return "unknown", f"fork:{type(exc).__name__}"
    if pid == 0:  # the child: never returns
        rc = unshare(_CLONE_NEWUSER | _CLONE_NEWNET)
        os._exit(0 if rc == 0 else (ctypes.get_errno() or 255))
    _, status = os.waitpid(pid, 0)
    code = os.waitstatus_to_exitcode(status)
    if code == 0:
        return "available", "unshare-user-net-succeeded"
    if code < 0:
        return "unknown", f"child-signal:{-code}"
    return "unavailable", "unshare:" + errno.errorcode.get(code, str(code))


def parse_cap_eff(status_text: str) -> int | None:
    """``CapEff`` of a ``/proc/<pid>/status`` text, or None when absent."""
    for line in status_text.splitlines():
        if line.startswith("CapEff:"):
            try:
                return int(line.split(":", 1)[1].strip(), 16)
            except ValueError:
                return None
    return None


def enforcement_inventory(
    read_file: ReadFile,
    userns_probe: UsernsProbe,
    platform_policy_available: bool = PLATFORM_EGRESS_POLICY_AVAILABLE,
) -> dict[str, Any]:
    """Which egress-control mechanisms THIS Pod could use. ``enforceable``
    is True when any is available, False when every one is provably absent,
    None when one could not be measured (fail-closed: unknown ≠ absent)."""
    cap_eff = parse_cap_eff(read_file(PROC_SELF_STATUS))
    net_admin = None if cap_eff is None else bool((cap_eff >> CAP_NET_ADMIN_BIT) & 1)
    userns, userns_detail = userns_probe()
    available = [
        name
        for name, held in (
            ("cap-net-admin", net_admin is True),
            ("user-namespaces", userns == "available"),
            ("platform-egress-policy", platform_policy_available),
        )
        if held
    ]
    unknown = [
        name
        for name, held in (
            ("cap-net-admin", net_admin is None),
            ("user-namespaces", userns not in ("available", "unavailable")),
        )
        if held
    ]
    return {
        "capNetAdmin": net_admin,
        "userNamespaces": userns,
        "userNamespacesDetail": userns_detail,
        "platformEgressPolicy": platform_policy_available,
        "platformEgressPolicySource": PLATFORM_EGRESS_POLICY_SOURCE,
        "available": available,
        "unknown": unknown,
        "enforceable": True if available else (None if unknown else False),
    }


def _parse_utc(value: Any) -> datetime | None:
    if not isinstance(value, str) or not _ISO_UTC_RE.match(value):
        return None
    return datetime.strptime(value, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=UTC)


def validate_egress_posture(record: Any, config: DeploymentConfig) -> list[str]:
    """Structural issues in an egress-posture record (FAIL-class): the
    wrong kind / platform / workload / template, an incomplete statement of
    the platform's limits, a compensating control that is missing or names
    no enforcement, or a credential shape / IP anywhere in the record."""
    if not isinstance(record, dict):
        return ["posture-record-not-an-object"]
    issues: list[str] = []
    if record.get("kind") != EGRESS_POSTURE_KIND:
        issues.append(f"posture-kind:{record.get('kind')!r}")
    if record.get("platform") != EGRESS_POSTURE_PLATFORM:
        issues.append(f"posture-platform:{record.get('platform')!r}")
    if record.get("workload") != config.workload:
        issues.append(f"posture-workload:{record.get('workload')!r}!={config.workload}")
    templates = record.get("templates")
    if not isinstance(templates, list) or config.name not in templates:
        issues.append(f"posture-not-for-this-template:{config.name}")
    control = record.get("egressControl")
    if not isinstance(control, dict) or not all(
        isinstance(control.get(fact), str) and control[fact].strip()
        for fact in EGRESS_CONTROL_FACTS
    ):
        issues.append("posture-egressControl-incomplete:" + ",".join(EGRESS_CONTROL_FACTS))
    controls = record.get("compensatingControls")
    rows = [c for c in controls if isinstance(c, dict)] if isinstance(controls, list) else []
    ids = {str(c.get("id")) for c in rows}
    missing = [name for name in REQUIRED_COMPENSATING_CONTROLS if name not in ids]
    if missing:
        issues.append("posture-compensating-control-missing:" + ",".join(missing))
    for row in rows:
        enforced_by = row.get("enforcedBy")
        if not isinstance(enforced_by, str) or not enforced_by.strip():
            issues.append(f"posture-control-without-enforcement:{row.get('id')}")
    text = json.dumps(record, sort_keys=True)
    if CREDENTIAL_SHAPE_RE.search(text):
        issues.append("credential-shaped-string-in-posture-record")
    if _IPV4_RE.search(text):
        issues.append("ipv4-address-in-posture-record")
    return issues


def _verify_posture_signature(
    body: dict[str, Any], signature: Any, environ: dict[str, str]
) -> list[str]:
    """The receipt keyring's verdict on the record's signature block. Uses
    the same HMAC construction as every receipt (aivo_ml, imported lazily
    like ``qualification.sign_if_possible``). ``signature-unverifiable:*``
    means no keyring here — HOLD, never PASS."""
    if not isinstance(signature, dict):
        return ["signature-not-an-object"]
    ml_src = Path(__file__).resolve().parents[3] / "ml" / "src"
    if str(ml_src) not in sys.path:
        sys.path.insert(0, str(ml_src))
    try:
        from aivo_ml.acquisition.receipts import verify_document_signature
        from aivo_ml.receipts import keyring_from_env
    except ImportError:
        return ["signature-unverifiable:verifier-unavailable"]
    ring = keyring_from_env(environ)
    if ring is None:
        return ["signature-unverifiable:no-receipt-keyring-in-environment"]
    return verify_document_signature(body, signature, ring)


def sign_egress_posture(body: dict[str, Any], environ: dict[str, str]) -> dict[str, Any] | None:
    """``body`` signed with the training receipt keyring found in ``environ``
    (the SAME keyring the Pod-side check verifies against), or None when
    no keyring / no verifier is available — the caller refuses to write an
    unsigned acceptance."""
    ml_src = Path(__file__).resolve().parents[3] / "ml" / "src"
    if str(ml_src) not in sys.path:
        sys.path.insert(0, str(ml_src))
    try:
        from aivo_ml.acquisition.receipts import sign_document
        from aivo_ml.receipts import keyring_from_env
    except ImportError:
        return None
    ring = keyring_from_env(environ)
    if ring is None:
        return None
    clean = {k: v for k, v in body.items() if k not in ("signature", "unsigned")}
    return {**clean, "signature": sign_document(clean, EGRESS_POSTURE_SIGNER, ring)}


def egress_posture_evaluation(
    record: dict[str, Any] | None,
    config: DeploymentConfig | None,
    environ: dict[str, str],
    now: datetime | None = None,
) -> dict[str, Any]:
    """Whether a signed operator acceptance of the platform's open egress
    exists and holds: missing / not yet accepted / unsigned / unverifiable
    here / review overdue → HOLD; malformed, tampered or for another
    template → FAIL; otherwise PASS with the acceptance summarised."""
    if record is None:
        return {
            "status": "HOLD",
            "detail": "egress-posture-record-missing (infra/k8s/model-serving/egress-posture.json)",
            "issues": [],
            "acceptance": None,
        }
    if config is None:
        return {
            "status": "HOLD",
            "detail": "egress-posture-cannot-be-bound-to-a-template",
            "issues": [],
            "acceptance": None,
        }
    issues = validate_egress_posture(record, config)
    if issues:
        return {"status": "FAIL", "detail": "; ".join(issues), "issues": issues, "acceptance": None}
    acceptance = record.get("acceptance")
    if not isinstance(acceptance, dict) or all(
        acceptance.get(f) is None for f in ACCEPTANCE_FIELDS
    ):
        return {
            "status": "HOLD",
            "detail": "egress-posture-not-accepted (acceptance is null: the program owner has not "
            "signed the record)",
            "issues": [],
            "acceptance": None,
        }
    moment = now or datetime.now(UTC)
    accepted_at = _parse_utc(acceptance.get("acceptedAtUtc"))
    review_by = _parse_utc(acceptance.get("reviewByUtc"))
    if accepted_at is None:
        issues.append("acceptedAtUtc-missing-or-not-utc")
    elif accepted_at > moment:
        issues.append("acceptedAtUtc-in-the-future")
    if review_by is None:
        issues.append("reviewByUtc-missing-or-not-utc")
    elif accepted_at is not None and review_by <= accepted_at:
        issues.append("reviewByUtc-not-after-acceptedAtUtc")
    for field in ("acceptedBy", "role", "rationale"):
        if not isinstance(acceptance.get(field), str) or not acceptance[field].strip():
            issues.append(f"acceptance-{field}-missing")
    if issues:
        return {"status": "FAIL", "detail": "; ".join(issues), "issues": issues, "acceptance": None}
    signature = record.get("signature")
    if not signature:
        return {
            "status": "HOLD",
            "detail": "egress-posture-unsigned (an unsigned record is never PASS evidence)",
            "issues": [],
            "acceptance": None,
        }
    body = {k: v for k, v in record.items() if k != "signature"}
    sig_issues = _verify_posture_signature(body, signature, environ)
    if any(i.startswith("signature-unverifiable:") for i in sig_issues):
        return {
            "status": "HOLD",
            "detail": "; ".join(sig_issues),
            "issues": [],
            "acceptance": None,
        }
    if sig_issues:
        return {
            "status": "FAIL",
            "detail": "egress-posture-signature:" + ";".join(sig_issues),
            "issues": sig_issues,
            "acceptance": None,
        }
    summary = {
        "acceptedBy": acceptance["acceptedBy"],
        "role": acceptance["role"],
        "acceptedAtUtc": acceptance["acceptedAtUtc"],
        "reviewByUtc": acceptance["reviewByUtc"],
        "keyVersion": signature.get("keyVersion"),
    }
    if review_by is not None and review_by <= moment:
        return {
            "status": "HOLD",
            "detail": f"egress-posture-review-overdue:{acceptance['reviewByUtc']} (re-accept "
            "after review)",
            "issues": [],
            "acceptance": summary,
        }
    return {
        "status": "PASS",
        "detail": (
            f"signed egress-posture record accepted by {summary['acceptedBy']} "
            f"({summary['role']}) at {summary['acceptedAtUtc']}, review by "
            f"{summary['reviewByUtc']}, key version {summary['keyVersion']}"
        ),
        "issues": [],
        "acceptance": summary,
    }


_NO_ENFORCEMENT = "no-enforcement-mechanism:cap-net-admin,user-namespaces,platform-egress-policy"


def egress_check(
    probe: EgressProbe,
    environ: dict[str, str],
    host_role: str,
    targets: tuple[tuple[str, int], ...] = DENIED_EGRESS_TARGETS,
    *,
    read_file: ReadFile = read_text_or_empty,
    userns_probe: UsernsProbe = userns_egress_sandbox_probe,
    egress_posture: dict[str, Any] | None = None,
    config: DeploymentConfig | None = None,
    platform_policy_available: bool = PLATFORM_EGRESS_POLICY_AVAILABLE,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Outbound deny-by-default, enforceability-aware.

    * no canary reached → PASS (deny-by-default holds);
    * reached + an enforcement mechanism available (or not measurable) →
      FAIL: deny-by-default is configurable here and is not configured;
    * reached + a hosted-provider credential present → FAIL, whatever the
      posture record says (the threat is realised, not accepted);
    * reached + provably no mechanism → the signed operator egress-posture
      record decides (HOLD until it exists, is accepted, signed and
      verifiable here; FAIL when malformed or tampered), and its
      compensating controls are re-measured: the offline environment
      flags must be in force (else HOLD) → PASS records ``acceptedRisk``.
    """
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
            "enforcement": None,
            "posture": None,
            "acceptedRisk": False,
        }
    probes: list[dict[str, Any]] = []
    for host, port in targets:
        outcome, detail = probe(host, port, EGRESS_TIMEOUT_S, environ)
        probes.append({"host": host, "port": port, "outcome": outcome, "detail": detail})
    reached = [p["host"] for p in probes if p["outcome"] == "reached"]
    enforcement = enforcement_inventory(read_file, userns_probe, platform_policy_available)
    base: dict[str, Any] = {
        "probes": probes,
        "proxyConfigured": proxy_configured,
        "enforcement": enforcement,
        "posture": None,
        "acceptedRisk": False,
    }
    if not reached:
        return {
            **base,
            "status": "PASS",
            "detail": f"{len(probes)} denied target(s) unreachable (deny-by-default holds)",
        }
    head = "egress-reached:" + ",".join(reached)
    if enforcement["enforceable"] is True:
        return {
            **base,
            "status": "FAIL",
            "detail": f"{head}; enforcement-available:{','.join(enforcement['available'])} — "
            "deny-by-default is configurable on this Pod and is not configured",
        }
    if enforcement["enforceable"] is None:
        return {
            **base,
            "status": "FAIL",
            "detail": f"{head}; enforceability-unknown:{','.join(enforcement['unknown'])} — "
            "cannot prove the platform prevents enforcement",
        }
    providers = sorted(
        n for n in HOSTED_PROVIDER_CREDENTIAL_NAMES if (environ.get(n) or "").strip()
    )
    if providers:
        return {
            **base,
            "status": "FAIL",
            "detail": f"{head}; {_NO_ENFORCEMENT}; hosted-provider-credential-present:"
            + ",".join(providers),
        }
    posture = egress_posture_evaluation(egress_posture, config, environ, now)
    base["posture"] = posture
    if posture["status"] != "PASS":
        return {
            **base,
            "status": posture["status"],
            "detail": f"{head}; {_NO_ENFORCEMENT}; {posture['detail']}",
        }
    offline_missing = [
        name
        for name, want in OFFLINE_ENVIRONMENT_FLAGS
        if (environ.get(name) or "").strip() != want
    ]
    if offline_missing:
        return {
            **base,
            "status": "HOLD",
            "detail": f"{head}; {_NO_ENFORCEMENT}; compensating-control-not-in-force:"
            "offline-training-environment:" + ",".join(offline_missing),
        }
    return {
        **base,
        "status": "PASS",
        "acceptedRisk": True,
        "detail": f"{head}; {_NO_ENFORCEMENT}; accepted-risk: {posture['detail']}; compensating "
        "controls in force: no hosted-provider credential, offline training environment",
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
    # Secret-NAMED variables that are not AIVO secrets: the reviewed benign
    # list is recorded with its justification; everything else is foreign.
    benign = {
        n: BENIGN_SECRET_NAMED_ENV[n]
        for n in sorted(environ)
        if environ[n] and n in BENIGN_SECRET_NAMED_ENV and not is_known_secret_name(n)
    }
    foreign = sorted(
        n
        for n, v in environ.items()
        if v and is_secret_named(n) and not is_known_secret_name(n) and n not in benign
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
    detail = "; ".join(issues) or (
        "present secret names are a subset of principal + receipt-signing; "
        "every referenced secret present; nothing forbidden"
    )
    if benign and status != "FAIL":
        detail += f"; {len(benign)} benign secret-named variable(s) on the reviewed allowlist"
    off_pod = "not recorded off-Pod (a host's credential inventory is not evidence)"
    return {
        "status": status,
        "detail": detail,
        "principal": config.principal,
        "presentKnownSecretNames": present_known,
        "notHeldByPrincipal": not_held,
        "forbiddenPresent": forbidden,
        "referencedSecretNames": referenced,
        "referencedAbsent": referenced_absent,
        "foreignSecretNamedCount": len(foreign),
        "foreignSecretNamedNames": foreign if host_role == "pod" else off_pod,
        "benignSecretNamedCount": len(benign),
        "benignSecretNamedNames": benign if host_role == "pod" else off_pod,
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
    egress_posture: dict[str, Any] | None = None,
    userns_probe: UsernsProbe = userns_egress_sandbox_probe,
    platform_policy_available: bool = PLATFORM_EGRESS_POLICY_AVAILABLE,
) -> dict[str, Any]:
    """Every Pod-side check with one combined status. Off-Pod the local
    measurements are recorded but the combined status is BLOCKED_REAL_ENV:
    a rehearsal host's ports, history and network are not the Pod's."""
    checks = {
        "listeningPorts": listening_ports(read_file, config, host_role),
        "shellHistory": shell_history_scan(read_file, environ, home),
        "outboundDenyByDefault": egress_check(
            egress_probe,
            environ,
            host_role,
            read_file=read_file,
            userns_probe=userns_probe,
            egress_posture=egress_posture,
            config=config,
            platform_policy_available=platform_policy_available,
        ),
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
        "listener, zero secret lines in shell history, every denied egress target unreachable — "
        "or reached with NO enforcement mechanism on the Pod (no CAP_NET_ADMIN, no user "
        "namespace, no platform egress policy), no hosted-provider credential, the offline "
        "environment in force and a SIGNED operator egress-posture record accepting the "
        "platform limit (reached with a mechanism available is FAIL) — secret names a subset of "
        "principal + receipt-signing plus the reviewed benign allowlist with nothing forbidden, "
        "refusals proven with a credentialed round trip, rotation drill recorded",
    }
