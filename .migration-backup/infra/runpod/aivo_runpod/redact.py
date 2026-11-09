"""Redact a raw RunPod Pod/template record for the commit-safe evidence
bundle (CC-02 §2).

ALLOWLIST, not denylist: only the fields the qualification checklist needs
survive — cloud type, region/data center, GPU type/count/VRAM, image
reference + digest, disks, volume kind/size/mount, port COUNT and auth
method, cost per hour, interruptibility, spend/idle controls, secret
NAMES, timestamps and desired/runtime state. Everything else (Pod id,
machine/host ids, public IP, SSH/public/private port numbers, endpoint
URLs, template/registry-auth ids, env VALUES, anything key-shaped) is
dropped, and a final :func:`leak_scan` proves none of the stripped
identifier values survived. The output carries a ``privateEvidenceRef``
and the sha256 of the canonical raw record so release authority can check
the private original without an identifier in Git.

Stdlib-only.
"""

from __future__ import annotations

import hashlib
import json
import re
from datetime import UTC, datetime
from typing import Any

from aivo_runpod.config import is_known_secret_name, secret_class

REDACTION_VERSION = 1

#: Raw keys whose VALUES must never appear in the redacted output.
SENSITIVE_KEYS: frozenset[str] = frozenset(
    {
        "id",
        "podId",
        "pod_id",
        "machineId",
        "machine_id",
        "hostId",
        "host_id",
        "publicIp",
        "public_ip",
        "ip",
        "sshPort",
        "ssh_port",
        "publicPort",
        "privatePort",
        "apiKey",
        "api_key",
        "token",
        "uuid",
        "gpuUuid",
        "networkVolumeId",
        "templateId",
        "containerRegistryAuthId",
        "endpoint",
        "endpointUrl",
        "url",
        "proxyUrl",
        "sshCommand",
    }
)

_IPV4_RE = re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b")
_CREDENTIAL_RE = re.compile(
    r"rpa_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|hf_[A-Za-z0-9]{16,}|sk-[A-Za-z0-9]{16,}"
    r"|-----BEGIN[A-Z ]*PRIVATE KEY-----|(?i:bearer\s+[A-Za-z0-9._\-]{8,})"
)
_DIGEST_RE = re.compile(r"sha256:[0-9a-f]{64}")
_SECRET_REF_RE = re.compile(r"^\{\{\s*RUNPOD_SECRET_([A-Z0-9_]+)\s*\}\}$")


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def canonical_sha256(payload: Any) -> str:
    return (
        "sha256:"
        + hashlib.sha256(
            json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode(
                "utf-8"
            )
        ).hexdigest()
    )


def _first(record: dict[str, Any], *keys: str) -> Any:
    for key in keys:
        if key in record and record[key] is not None:
            return record[key]
    return None


def _cloud_type(raw: Any) -> str | None:
    if raw is None:
        return None
    text = str(raw).upper()
    if "SECURE" in text:
        return "SECURE_CLOUD"
    if "COMMUNITY" in text:
        return "COMMUNITY_CLOUD"
    return text


def _image(record: dict[str, Any]) -> dict[str, Any]:
    ref = _first(record, "imageName", "image", "containerImage")
    digest = None
    repository = None
    if isinstance(ref, str):
        match = _DIGEST_RE.search(ref)
        digest = match.group(0) if match else None
        repository = ref.split("@", 1)[0].split(":", 1)[0] if ref else None
    env = record.get("env") or {}
    if isinstance(env, dict) and not digest:
        candidate = env.get("AIVO_RUNTIME_IMAGE_DIGEST")
        if isinstance(candidate, str) and _DIGEST_RE.fullmatch(candidate):
            digest = candidate
    tag_only = bool(isinstance(ref, str) and ref and not digest)
    return {
        "repository": repository,
        "digest": digest,
        "pinnedByDigest": bool(digest),
        "tagOnlyReference": tag_only,
        "latestTag": bool(isinstance(ref, str) and ":latest" in ref.lower()),
    }


def _ports(record: dict[str, Any]) -> dict[str, Any]:
    raw = _first(record, "ports")
    entries: list[str] = []
    if isinstance(raw, str):
        entries = [p.strip() for p in raw.split(",") if p.strip()]
    elif isinstance(raw, list):
        for item in raw:
            if isinstance(item, dict):
                proto = str(item.get("type") or item.get("protocol") or "tcp")
                entries.append(f"?/{proto}")
            else:
                entries.append(str(item))
    runtime_ports = (
        ((record.get("runtime") or {}).get("ports"))
        if isinstance(record.get("runtime"), dict)
        else None
    )
    public_count = 0
    if isinstance(runtime_ports, list):
        public_count = sum(1 for p in runtime_ports if isinstance(p, dict) and p.get("isIpPublic"))
    protocols = sorted({e.split("/", 1)[1].lower() if "/" in e else "tcp" for e in entries})
    auth: list[str] = []
    for proto in protocols:
        if proto == "tcp" and any(e.startswith("22/") for e in entries):
            auth.append("ssh-key")
        elif proto == "http":
            auth.append("unknown-http-auth")
        else:
            auth.append("unknown")
    return {
        "count": len(entries),
        "protocols": protocols,
        "publicCount": public_count,
        "authMethods": sorted(set(auth)),
        "unauthenticatedPublicSuspected": public_count > 0 and "unknown-http-auth" in auth,
    }


def _env_names(record: dict[str, Any]) -> dict[str, Any]:
    env = record.get("env")
    names: list[str] = []
    secret_refs: list[str] = []
    inline_secret_named: list[str] = []
    items: list[tuple[Any, Any]]
    if isinstance(env, dict):
        items = list(env.items())
    elif isinstance(env, list):
        items = [(e.get("key"), e.get("value")) for e in env if isinstance(e, dict)]
    else:
        items = []
    for raw_key, value in items:
        if not raw_key:
            continue
        key = str(raw_key)
        names.append(key)
        text = str(value) if value is not None else ""
        match = _SECRET_REF_RE.match(text.strip())
        if match:
            secret_refs.append(match.group(1))
        elif text.strip() and (
            is_known_secret_name(key) or re.search(r"(_KEY|_SECRET|_TOKEN|PASSWORD)(_V\d+)?$", key)
        ):
            inline_secret_named.append(key)
    return {
        "envNames": sorted(names),
        "secretNames": sorted(secret_refs),
        "secretClasses": {name: secret_class(name) for name in sorted(secret_refs)},
        "inlineSecretNamedEnv": sorted(inline_secret_named),
    }


def _volume(record: dict[str, Any]) -> dict[str, Any]:
    network = _first(record, "networkVolumeId", "networkVolume")
    volume_gb = _first(record, "volumeInGb", "volumeGb")
    return {
        "kind": "network-volume" if network else ("local-pod-volume" if volume_gb else "none"),
        "sizeGb": volume_gb,
        "mountPath": _first(record, "volumeMountPath"),
        "containerDiskGb": _first(record, "containerDiskInGb", "containerDiskGb"),
        "portable": bool(network),
    }


def _gpu(record: dict[str, Any]) -> dict[str, Any]:
    machine_raw = record.get("machine")
    machine: dict[str, Any] = machine_raw if isinstance(machine_raw, dict) else {}
    runtime_raw = record.get("runtime")
    runtime: dict[str, Any] = runtime_raw if isinstance(runtime_raw, dict) else {}
    gpus_raw = runtime.get("gpus")
    gpus: list[Any] = gpus_raw if isinstance(gpus_raw, list) else []
    vram = _first(record, "gpuMemoryInGb", "vramGb") or machine.get("gpuMemoryInGb")
    return {
        "typeId": _first(record, "gpuTypeId", "gpuType"),
        "displayName": machine.get("gpuDisplayName") or _first(record, "gpuDisplayName"),
        "count": _first(record, "gpuCount"),
        "vramGb": vram,
        "runtimeGpuCount": len(gpus) if gpus else None,
        "vcpuCount": _first(record, "vcpuCount"),
        "memoryInGb": _first(record, "memoryInGb"),
    }


def redact_pod_record(
    raw: dict[str, Any], private_evidence_ref: str, template: dict[str, Any] | None = None
) -> dict[str, Any]:
    """The commit-safe record. Everything not listed here is dropped."""
    if not isinstance(raw, dict):
        raise ValueError("raw-record-not-an-object")
    record: dict[str, Any] = raw
    inner = raw.get("pod")
    if isinstance(inner, dict) and "spec" not in inner:
        record = inner
    nested = record.get("pod")
    if isinstance(nested, dict) and "id" in nested:
        record = nested
    template = template or {}
    interruptible = bool(_first(record, "interruptible", "bidPerGpu"))
    spend = {
        "costPerHourUsd": _first(record, "costPerHr", "costPerHour"),
        "costCeilingUsdPerHour": template.get("costCeilingUsdPerHour"),
        "spendControls": template.get("spendControls"),
        "interruptible": interruptible,
    }
    doc: dict[str, Any] = {
        "kind": "runpod-pod-qualification-record",
        "redactionVersion": REDACTION_VERSION,
        "redactedAt": _now(),
        "privateEvidenceRef": private_evidence_ref,
        "rawRecordSha256": canonical_sha256(raw),
        "name": _first(record, "name", "podName"),
        "purpose": template.get("workload") or _first(record, "workload"),
        "cloudType": _cloud_type(_first(record, "cloudType", "cloud")),
        "dataCenterId": _first(record, "dataCenterId", "dataCenter"),
        "region": template.get("region"),
        "state": {
            "desiredStatus": _first(record, "desiredStatus"),
            "lastStatus": _first(record, "lastStatus", "status"),
            "createdAt": _first(record, "createdAt"),
            "lastStatusChange": _first(record, "lastStatusChange", "updatedAt"),
            "uptimeSeconds": (record.get("runtime") or {}).get("uptimeInSeconds")
            if isinstance(record.get("runtime"), dict)
            else None,
        },
        "gpu": _gpu(record),
        "image": _image(record),
        "storage": _volume(record),
        "ports": _ports(record),
        "spend": spend,
        "identity": {
            "principal": (record.get("env") or {}).get("AIVO_PRINCIPAL")
            if isinstance(record.get("env"), dict)
            else template.get("principal"),
            **_env_names(record),
        },
        "stripped": sorted(SENSITIVE_KEYS),
    }
    hits = leak_scan(doc, raw)
    if hits:
        raise ValueError("redaction incomplete: " + "; ".join(hits))
    doc["leakScan"] = {"outcome": "clean"}
    return doc


#: The ONLY Pod-record fields a lifecycle receipt / CLI output may carry.
POD_SUMMARY_KEYS: tuple[str, ...] = (
    "name",
    "desiredStatus",
    "lastStatus",
    "status",
    "cloudType",
    "dataCenterId",
    "gpuTypeId",
    "gpuCount",
    "costPerHr",
    "idempotencyKey",
)


def strip_sensitive(doc: Any) -> Any:
    """Recursively drop every :data:`SENSITIVE_KEYS` entry."""
    if isinstance(doc, dict):
        return {k: strip_sensitive(v) for k, v in doc.items() if k not in SENSITIVE_KEYS}
    if isinstance(doc, list):
        return [strip_sensitive(v) for v in doc]
    return doc


def pod_summary(pod: dict[str, Any] | None) -> dict[str, Any] | None:
    """ALLOWLIST projection of a control-plane record for lifecycle
    receipts and CLI output (CC-02 review): name, desired/last status,
    cloud type, data center, GPU type/count, hourly cost, idempotency key,
    the image repository + digest, and — for a ``plan`` receipt — the
    rendered ``spec`` with sensitive keys stripped. Pod id, machine id,
    public IP, SSH/public/private ports, endpoint URLs and every other
    field are dropped; :func:`leak_scan` proves it before a write."""
    if not isinstance(pod, dict):
        return None
    out: dict[str, Any] = {k: pod[k] for k in POD_SUMMARY_KEYS if k in pod}
    if isinstance(pod.get("imageName"), str) or isinstance(pod.get("image"), str):
        out["image"] = _image(pod)
    if isinstance(pod.get("spec"), dict):
        out["spec"] = strip_sensitive(pod["spec"])
    out["projection"] = "allowlist (aivo_runpod.redact.pod_summary)"
    return out


_SECRET_NAMED_ENV_RE = re.compile(
    r"(_KEY|_SECRET|_TOKEN|PASSWORD|PASSWD|CREDENTIAL)S?(_V\d+)?$", re.I
)

#: Env names whose VALUES are committed template content (an object-store
#: path, a control-plane idempotency tag), not key material — the narrow
#: VALUE counterpart of podsecurity.BENIGN_SECRET_NAMED_ENV's presence rule.
#: RUNPOD_API_KEY and PUBLIC_KEY are absent on purpose: benign to SEE on a
#: Pod, but their values are real key material and stay stripped. The value
#: checks below still catch a credential smuggled under these names.
_COMMITTED_TEMPLATE_ENV = frozenset({"AIVO_IDEMPOTENCY_KEY", "AIVO_MODEL_SNAPSHOT_OBJECT_KEY"})


def _env_value_sensitive(name: str, value: str) -> bool:
    name_sensitive = name not in _COMMITTED_TEMPLATE_ENV and bool(
        is_known_secret_name(name) or _SECRET_NAMED_ENV_RE.search(name)
    )
    return bool(
        name_sensitive or _CREDENTIAL_RE.search(value) or _IPV4_RE.search(value) or "://" in value
    )


def _sensitive_values(raw: Any, path: str = "$") -> list[tuple[str, str]]:
    """(path, value) for every sensitive key + every env VALUE in the raw record."""
    out: list[tuple[str, str]] = []
    if isinstance(raw, dict):
        for key, value in raw.items():
            if (
                key in SENSITIVE_KEYS
                and isinstance(value, (str, int, float))
                and str(value).strip()
            ):
                out.append((f"{path}.{key}", str(value)))
            if key == "env":
                # Config-shaped env (AIVO_WORKLOAD=training) is not a secret;
                # secret-NAMED, credential-shaped, address- or URL-bearing values are.
                if isinstance(value, dict):
                    out.extend(
                        (f"{path}.env.{k}", str(v))
                        for k, v in value.items()
                        if v not in (None, "") and _env_value_sensitive(str(k), str(v))
                    )
                elif isinstance(value, list):
                    out.extend(
                        (f"{path}.env[{i}]", str(e.get("value")))
                        for i, e in enumerate(value)
                        if isinstance(e, dict)
                        and e.get("value") not in (None, "")
                        and _env_value_sensitive(str(e.get("key") or ""), str(e.get("value")))
                    )
            else:
                out.extend(_sensitive_values(value, f"{path}.{key}"))
    elif isinstance(raw, list):
        for i, item in enumerate(raw):
            out.extend(_sensitive_values(item, f"{path}[{i}]"))
    return out


#: Numeric leaves whose coincidence with a stripped number is meaningless
#: (counts, sizes, durations) — every other numeric leaf must not equal a
#: stripped port/id number.
_COUNT_LIKE_KEYS: frozenset[str] = frozenset(
    {
        "count",
        "gpuCount",
        "publicCount",
        "runtimeGpuCount",
        "vcpuCount",
        "memoryInGb",
        "vramGb",
        "sizeGb",
        "containerDiskGb",
        "uptimeSeconds",
        "costPerHourUsd",
        "costCeilingUsdPerHour",
        "redactionVersion",
        "maxRunHours",
        "idleShutdownMinutes",
        "maxTotalSpendUsd",
    }
)
_NUMBER_RE = re.compile(r"^-?\d+(?:\.\d+)?$")


def _numeric_leaves(doc: Any, path: str = "$") -> list[tuple[str, float]]:
    out: list[tuple[str, float]] = []
    if isinstance(doc, bool):
        return out
    if isinstance(doc, (int, float)):
        return [(path, float(doc))]
    if isinstance(doc, dict):
        for key, value in doc.items():
            out.extend(_numeric_leaves(value, f"{path}.{key}"))
    elif isinstance(doc, list):
        for i, item in enumerate(doc):
            out.extend(_numeric_leaves(item, f"{path}[{i}]"))
    return out


def leak_scan(redacted: dict[str, Any], raw: dict[str, Any]) -> list[str]:
    """Every stripped identifier / env value / credential / IP that survived.

    String values are searched as substrings of the serialized output;
    NUMERIC values (ports, numeric ids) are compared against the numeric
    leaves of the output — never against the text, where a port ``22``
    would collide with the ``:22:`` of a timestamp."""
    text = json.dumps(redacted, sort_keys=True, ensure_ascii=False)
    numeric = [
        value
        for path, value in _numeric_leaves(redacted)
        if path.rsplit(".", 1)[-1] not in _COUNT_LIKE_KEYS
    ]
    hits: list[str] = []
    for path, value in _sensitive_values(raw):
        if value.startswith("{{") and value.endswith("}}"):
            continue  # a secret REFERENCE, not a value
        if value.lower() in ("true", "false", "none", "null"):
            continue
        if _NUMBER_RE.match(value):
            if any(float(value) == leaf for leaf in numeric):
                hits.append(f"stripped-value-survived:{path}")
        elif len(value) >= 4 and value in text:
            hits.append(f"stripped-value-survived:{path}")
    if _CREDENTIAL_RE.search(text):
        hits.append("credential-shaped-string-in-output")
    if _IPV4_RE.search(text):
        hits.append("ipv4-address-in-output")
    return hits
