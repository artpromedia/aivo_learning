"""Safe on-Pod environment probe (CC-02 §3).

Measures what the qualification checklist needs — UTC time, kernel and
OS release, repository SHA and dirty count, ``nvidia-smi`` (name / count /
VRAM / driver; GPU UUIDs redacted), torch + CUDA, CPU, RAM, disks and
mount types for the checkpoint paths, resource limits — and prints the
REQUIRED ENVIRONMENT NAMES WITH PRESENCE-ONLY BOOLEANS. No value of any
environment variable is ever read into the document.

Two structural guarantees, not conventions:

  * :func:`trace_guard` refuses to run under shell tracing (``set -x``:
    ``SHELLOPTS`` carrying ``xtrace`` or ``BASH_XTRACEFD`` set), the
    classic way a secret value ends up in a log;
  * :func:`leak_scan` runs over the finished document: if the VALUE of any
    secret-named variable in the process environment (or any
    credential-shaped string) appears in the output, the probe refuses to
    write it and exits non-zero.

Commands run through an injectable :class:`CommandRunner`, so every parser
is unit-tested against recorded outputs without a GPU. Stdlib-only; torch
is imported lazily and its absence is BLOCKED_REAL_ENV.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import resource
import subprocess
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Protocol

from aivo_runpod.config import is_known_secret_name

PROBE_VERSION = 1

#: Names a TRAINING Pod must carry (presence only). Values never read.
#: A ``…_V<N>`` entry is a VERSION PATTERN (mirrors
#: ``config._VERSIONED_SECRET_RES``): receipt keys rotate by version, so
#: any ``AIVO_TRAINING_RECEIPT_KEY_V<digits>`` satisfies it.
VERSIONED_SUFFIX = "_V<N>"
REQUIRED_ENV_NAMES: tuple[str, ...] = (
    "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY",
    "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY",
    "AIVO_TRAINING_RECEIPT_KEY_V<N>",
    "AIVO_RUNTIME_IMAGE_DIGEST",
    "AIVO_MODEL_SNAPSHOT_DIGEST",
)
OPTIONAL_ENV_NAMES: tuple[str, ...] = (
    "HF_TOKEN",
    "AIVO_GHCR_READ_TOKEN",
    "AIVO_MODEL_SNAPSHOT_OBJECT_KEY",
    "AIVO_PRINCIPAL",
    "AIVO_IDEMPOTENCY_KEY",
)
#: Present on a training Pod = an identity-model violation (FAIL). Any
#: version of the SERVING receipt key counts.
FORBIDDEN_ON_TRAINING_POD: tuple[str, ...] = (
    "AIVO_RUNPOD_API_KEY",
    "AIVO_MODEL_OBJECT_STORE_ACCESS_KEY",
    "AIVO_MODEL_OBJECT_STORE_SECRET_KEY",
    "AIVO_SERVING_RECEIPT_KEY_V<N>",
    "AIVO_RUNTIME_PROXY_TOKEN",
)

_SECRET_NAMED_RE = re.compile(r"(_KEY|_SECRET|_TOKEN|PASSWORD|PASSWD|CREDENTIAL)S?(_V\d+)?$", re.I)


def name_pattern(label: str) -> re.Pattern[str]:
    """``NAME`` → exact match; ``NAME_V<N>`` → ``^NAME_V\\d+$``."""
    if label.endswith(VERSIONED_SUFFIX):
        return re.compile("^" + re.escape(label[: -len(VERSIONED_SUFFIX)]) + r"_V\d+$")
    return re.compile("^" + re.escape(label) + "$")


def env_names_matching(label: str, environ: dict[str, str]) -> list[str]:
    """Names in ``environ`` that match ``label`` AND carry a non-empty value
    (names only — the values are never returned)."""
    pattern = name_pattern(label)
    return sorted(name for name, value in environ.items() if pattern.match(name) and value)


CREDENTIAL_SHAPE_RE = re.compile(
    r"rpa_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|hf_[A-Za-z0-9]{16,}|sk-[A-Za-z0-9]{16,}"
    r"|-----BEGIN[A-Z ]*PRIVATE KEY-----|(?i:bearer\s+[A-Za-z0-9._\-]{8,})"
)
_CREDENTIAL_SHAPE_RE = CREDENTIAL_SHAPE_RE
_IPV4_RE = re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b")
NVIDIA_SMI_FIELDS = (
    "index",
    "name",
    "uuid",
    "memory.total",
    "driver_version",
    "pstate",
    "temperature.gpu",
    "power.limit",
)


class ProbeRefused(RuntimeError):
    """The probe must not run / must not write its output."""


@dataclass(frozen=True)
class CommandResult:
    returncode: int
    stdout: str = ""
    stderr: str = ""

    @property
    def ok(self) -> bool:
        return self.returncode == 0


class CommandRunner(Protocol):
    def __call__(self, argv: list[str]) -> CommandResult: ...


def subprocess_runner(argv: list[str], timeout_s: float = 60.0) -> CommandResult:
    """The real runner: no shell, bounded, tool-absent → returncode 127."""
    try:
        completed = subprocess.run(  # noqa: S603 — fixed argv, no shell, no user input
            argv, check=False, capture_output=True, text=True, timeout=timeout_s
        )
    except FileNotFoundError:
        return CommandResult(127, "", f"not-found:{argv[0]}")
    except subprocess.TimeoutExpired:
        return CommandResult(124, "", f"timeout:{argv[0]}")
    except OSError as exc:
        return CommandResult(126, "", f"{type(exc).__name__}:{argv[0]}")
    return CommandResult(completed.returncode, completed.stdout or "", completed.stderr or "")


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


# ── Guards ─────────────────────────────────────────────────────────────


def trace_guard(environ: dict[str, str]) -> list[str]:
    """Reasons the probe must NOT run (shell tracing would echo values)."""
    reasons: list[str] = []
    shellopts = environ.get("SHELLOPTS", "")
    if "xtrace" in {opt.strip() for opt in shellopts.split(":")}:
        reasons.append("shell-tracing-enabled: SHELLOPTS carries xtrace (set -x)")
    if environ.get("BASH_XTRACEFD", "").strip():
        reasons.append("shell-tracing-enabled: BASH_XTRACEFD is set")
    if environ.get("AIVO_PROBE_DUMP_ENV", "").strip():
        reasons.append("env-dump-requested: the probe never prints environment values")
    return reasons


def is_secret_named(name: str) -> bool:
    return is_known_secret_name(name) or bool(_SECRET_NAMED_RE.search(name))


def leak_scan(document: Any, environ: dict[str, str], min_len: int = 6) -> list[str]:
    """Secret VALUES (by env name) or credential-shaped strings in a doc."""
    text = json.dumps(document, sort_keys=True, ensure_ascii=False)
    hits: list[str] = []
    for name, raw_value in environ.items():
        if not is_secret_named(name):
            continue
        value = (raw_value or "").strip()
        if len(value) >= min_len and value in text:
            hits.append(f"env-value-leaked:{name}")
    if _CREDENTIAL_SHAPE_RE.search(text):
        hits.append("credential-shaped-string-in-output")
    return hits


# ── Parsers (pure) ─────────────────────────────────────────────────────


def parse_nvidia_smi_csv(text: str) -> list[dict[str, Any]]:
    """``--query-gpu=<fields> --format=csv,noheader,nounits`` rows.

    UUIDs are REDACTED to a sha256 prefix: AIVO treats them as operational
    identifiers (they are stable per physical card)."""
    devices: list[dict[str, Any]] = []
    for line in text.splitlines():
        if not line.strip():
            continue
        cols = [c.strip() for c in line.split(",")]
        if len(cols) < len(NVIDIA_SMI_FIELDS):
            continue
        row = dict(zip(NVIDIA_SMI_FIELDS, cols, strict=False))

        def num(value: str) -> float | None:
            try:
                return float(value)
            except ValueError:
                return None

        uuid = row.get("uuid", "")
        devices.append(
            {
                "index": int(num(row["index"]) or 0),
                "name": row["name"],
                "uuidSha256Prefix": hashlib.sha256(uuid.encode("utf-8")).hexdigest()[:12]
                if uuid
                else None,
                "uuid": "«redacted»",
                "memoryTotalMiB": num(row["memory.total"]),
                "driverVersion": row["driver_version"],
                "pstate": row["pstate"],
                "temperatureC": num(row["temperature.gpu"]),
                "powerLimitW": num(row["power.limit"]),
            }
        )
    return devices


def parse_key_value(text: str, sep: str = ":") -> dict[str, str]:
    out: dict[str, str] = {}
    for line in text.splitlines():
        if sep in line:
            key, _, value = line.partition(sep)
            out[key.strip()] = value.strip()
    return out


def parse_os_release(text: str) -> dict[str, str]:
    keep = ("NAME", "VERSION_ID", "PRETTY_NAME", "ID")
    out: dict[str, str] = {}
    for line in text.splitlines():
        if "=" in line:
            key, _, value = line.partition("=")
            if key.strip() in keep:
                out[key.strip()] = value.strip().strip('"')
    return out


def parse_meminfo(text: str) -> dict[str, int | None]:
    values = parse_key_value(text)

    def kib(key: str) -> int | None:
        raw = values.get(key, "").split()
        try:
            return int(raw[0]) * 1024
        except (IndexError, ValueError):
            return None

    return {"totalBytes": kib("MemTotal"), "availableBytes": kib("MemAvailable")}


def parse_df(text: str) -> list[dict[str, Any]]:
    """``df -B1 --output=fstype,size,used,avail,target`` rows (no source
    column on purpose: a device path / NFS address is operational)."""
    rows: list[dict[str, Any]] = []
    for line in text.splitlines()[1:]:
        cols = line.split()
        if len(cols) < 5:
            continue
        try:
            rows.append(
                {
                    "fstype": cols[0],
                    "sizeBytes": int(cols[1]),
                    "usedBytes": int(cols[2]),
                    "availBytes": int(cols[3]),
                    "target": cols[4],
                }
            )
        except ValueError:
            continue
    return rows


def redact_mount_options(options: str) -> str:
    """Drop option values that carry addresses/ids (addr=, clientaddr=, ...)."""
    kept: list[str] = []
    for opt in options.split(","):
        key = opt.split("=", 1)[0]
        if key in (
            "addr",
            "clientaddr",
            "mountaddr",
            "mountproto",
            "mounthost",
            "mountvers",
            "device",
        ) or _IPV4_RE.search(opt):
            kept.append(f"{key}=«redacted»")
        else:
            kept.append(opt)
    return ",".join(kept)


def classify_mount_source(fstype: str, source: str) -> str:
    fs = (fstype or "").lower()
    if fs in (
        "nfs",
        "nfs4",
        "cifs",
        "smb3",
        "ceph",
        "fuse.ceph",
        "glusterfs",
        "lustre",
        "fuse.juicefs",
        # RunPod US-KS-2 network volumes are MooseFS-backed.
        "mfs",
        "fuse.mfs",
        "moosefs",
    ):
        return "network-volume"
    # RunPod also surfaces MooseFS as plain ``fuse`` with an ``mfs#host:port``
    # source (observed on US-KS-2 after a Pod restart).
    if fs.startswith("fuse") and source.split("#", 1)[0].lower() in ("mfs", "moosefs"):
        return "network-volume"
    if fs in ("overlay", "tmpfs"):
        return "container-disk"
    if fs in ("ext4", "xfs", "btrfs") and source.startswith("/dev/"):
        return "local-pod-volume"
    return "unknown"


def parse_findmnt_json(text: str) -> dict[str, Any] | None:
    try:
        doc = json.loads(text)
    except json.JSONDecodeError:
        return None
    entries = doc.get("filesystems") or []
    if not entries:
        return None
    entry = entries[0]
    source = str(entry.get("source") or "")
    fstype = str(entry.get("fstype") or "")
    return {
        "target": entry.get("target"),
        "fstype": fstype,
        "sourceKind": classify_mount_source(fstype, source),
        "sourceSha256Prefix": hashlib.sha256(source.encode("utf-8")).hexdigest()[:12]
        if source
        else None,
        "optionsRedacted": redact_mount_options(str(entry.get("options") or "")),
    }


# ── Sections ───────────────────────────────────────────────────────────


def torch_section() -> dict[str, Any]:
    try:
        import torch  # lazy
    except ImportError:
        return {"status": "BLOCKED_REAL_ENV", "reason": "torch not installed"}
    info: dict[str, Any] = {
        "status": "measured",
        "version": torch.__version__,
        "cudaVersion": torch.version.cuda,
        "cudaAvailable": bool(torch.cuda.is_available()),
        "deviceCount": int(torch.cuda.device_count()) if torch.cuda.is_available() else 0,
        "devices": [],
    }
    if info["cudaAvailable"]:
        for i in range(info["deviceCount"]):
            props = torch.cuda.get_device_properties(i)
            info["devices"].append(
                {
                    "index": i,
                    "name": props.name,
                    "totalMemoryBytes": int(props.total_memory),
                    "capability": list(torch.cuda.get_device_capability(i)),
                }
            )
    return info


def limits_section() -> dict[str, Any]:
    out: dict[str, Any] = {}
    for label, res in (
        ("nofile", resource.RLIMIT_NOFILE),
        ("nproc", resource.RLIMIT_NPROC),
        ("memlock", resource.RLIMIT_MEMLOCK),
        ("stack", resource.RLIMIT_STACK),
    ):
        try:
            soft, hard = resource.getrlimit(res)
            out[label] = {"soft": soft, "hard": hard}
        except (OSError, ValueError):
            out[label] = None
    return out


def _git(runner: CommandRunner, cwd: Path) -> dict[str, Any]:
    head = runner(["git", "-C", str(cwd), "rev-parse", "HEAD"])
    if not head.ok or not re.match(r"^[0-9a-f]{40}$", head.stdout.strip()):
        return {
            "status": "BLOCKED_REAL_ENV",
            "reason": head.stderr.strip()[:120] or "git unavailable",
            "sha": None,
        }
    status = runner(["git", "-C", str(cwd), "status", "--porcelain"])
    dirty = [line for line in status.stdout.splitlines() if line.strip()] if status.ok else []
    return {
        "status": "measured",
        "sha": head.stdout.strip(),
        "dirtyFiles": len(dirty),
        "clean": not dirty,
    }


def run_probe(
    runner: CommandRunner,
    environ: dict[str, str],
    cwd: Path,
    host_role: str = "local-rehearsal",
    workspace_paths: tuple[str, ...] = ("/workspace", "/models"),
    read_file: Any = None,
) -> dict[str, Any]:
    """The whole probe as one document. Refuses under shell tracing."""
    reasons = trace_guard(environ)
    if reasons:
        raise ProbeRefused("; ".join(reasons))

    def _read(path: str) -> str:
        if read_file is not None:
            return str(read_file(path))
        try:
            return Path(path).read_text(encoding="utf-8")
        except OSError:
            return ""

    uname = runner(["uname", "-srm"])
    kernel: dict[str, Any] = {"status": "BLOCKED_REAL_ENV"}
    if uname.ok:
        parts = uname.stdout.split()
        if len(parts) >= 3:
            kernel = {
                "status": "measured",
                "sysname": parts[0],
                "release": parts[1],
                "machine": parts[2],
            }

    smi = runner(
        [
            "nvidia-smi",
            "--query-gpu=" + ",".join(NVIDIA_SMI_FIELDS),
            "--format=csv,noheader,nounits",
        ]
    )
    gpu: dict[str, Any]
    if smi.returncode == 127:
        gpu = {
            "status": "BLOCKED_REAL_ENV",
            "reason": "nvidia-smi not found",
            "count": 0,
            "devices": [],
        }
    elif not smi.ok:
        gpu = {
            "status": "FAIL",
            "reason": f"nvidia-smi exit {smi.returncode}: {smi.stderr.strip()[:120]}",
            "count": 0,
            "devices": [],
        }
    else:
        devices = parse_nvidia_smi_csv(smi.stdout)
        gpu = {
            "status": "measured" if devices else "FAIL",
            "count": len(devices),
            "devices": devices,
            "driverVersion": devices[0]["driverVersion"] if devices else None,
            "reason": None if devices else "nvidia-smi reported no GPU",
        }

    lscpu = runner(["lscpu"])
    cpu: dict[str, Any] = {"status": "BLOCKED_REAL_ENV"}
    if lscpu.ok:
        kv = parse_key_value(lscpu.stdout)
        cpu = {
            "status": "measured",
            "model": kv.get("Model name"),
            "architecture": kv.get("Architecture"),
            "cpus": int(kv["CPU(s)"]) if kv.get("CPU(s)", "").isdigit() else None,
            "threadsPerCore": int(kv["Thread(s) per core"])
            if kv.get("Thread(s) per core", "").isdigit()
            else None,
        }

    meminfo = _read("/proc/meminfo")
    memory = (
        {"status": "measured", **parse_meminfo(meminfo)}
        if meminfo
        else {"status": "BLOCKED_REAL_ENV"}
    )

    df = runner(["df", "-B1", "--output=fstype,size,used,avail,target", "/", *workspace_paths])
    disks = parse_df(df.stdout) if df.ok else []
    if not df.ok:
        # A missing mount point makes df exit non-zero while still printing the rest.
        disks = parse_df(df.stdout)

    mounts: list[dict[str, Any]] = []
    for path in workspace_paths:
        fm = runner(["findmnt", "-J", "-T", path])
        parsed = parse_findmnt_json(fm.stdout) if fm.ok else None
        mounts.append(
            parsed
            if parsed
            else {"target": path, "status": "absent", "fstype": None, "sourceKind": None}
        )

    presence = {label: bool(env_names_matching(label, environ)) for label in REQUIRED_ENV_NAMES}
    optional = {label: bool(env_names_matching(label, environ)) for label in OPTIONAL_ENV_NAMES}
    forbidden = sorted(
        name for label in FORBIDDEN_ON_TRAINING_POD for name in env_names_matching(label, environ)
    )
    signing_key_names = env_names_matching("AIVO_TRAINING_RECEIPT_KEY_V<N>", environ)

    torch_info = torch_section()
    repo = _git(runner, cwd)

    status_reasons: list[str] = []
    if gpu["status"] == "BLOCKED_REAL_ENV":
        status_reasons.append("gpu:BLOCKED_REAL_ENV")
    elif gpu["status"] == "FAIL":
        status_reasons.append("gpu:FAIL")
    if torch_info["status"] == "BLOCKED_REAL_ENV":
        status_reasons.append("torch:BLOCKED_REAL_ENV")
    elif not torch_info.get("cudaAvailable"):
        status_reasons.append(
            "torch-cuda:FAIL" if gpu["status"] == "measured" else "torch-cuda:BLOCKED_REAL_ENV"
        )
    elif gpu["status"] == "measured" and torch_info.get("deviceCount") != gpu["count"]:
        status_reasons.append("torch-device-count-mismatch:FAIL")
    if not any(m.get("sourceKind") == "network-volume" for m in mounts):
        status_reasons.append("persistent-network-volume:not-mounted")
    if forbidden:
        status_reasons.append("forbidden-env-present:FAIL")
    missing = [n for n, present in presence.items() if not present]
    if missing:
        status_reasons.append(f"required-env-missing:{len(missing)}")
    if host_role != "pod":
        status_reasons.append("host-role:local-rehearsal (never PASS for a Pod gate)")
    if any(r.endswith(":FAIL") for r in status_reasons):
        status = "FAIL"
    elif any("BLOCKED_REAL_ENV" in r for r in status_reasons) or host_role != "pod":
        status = "BLOCKED_REAL_ENV"
    elif status_reasons:
        status = "HOLD"
    else:
        status = "PASS"

    return {
        "kind": "runpod-environment-probe",
        "probeVersion": PROBE_VERSION,
        "hostRole": host_role,
        "utc": _now(),
        "status": status,
        "statusReasons": status_reasons,
        "kernel": kernel,
        "osRelease": parse_os_release(_read("/etc/os-release")),
        "repo": repo,
        "gpu": gpu,
        "torch": torch_info,
        "cpu": cpu,
        "memory": memory,
        "disks": disks,
        "mounts": mounts,
        "limits": limits_section(),
        "requiredEnvPresenceOnly": presence,
        "optionalEnvPresenceOnly": optional,
        "forbiddenEnvPresent": forbidden,
        "signingKeyNamesPresent": signing_key_names,
        "redaction": {
            "gpuUuids": "redacted (sha256 prefix only)",
            "hostname": "not collected (uname -srm)",
            "mountSources": "hashed; address options redacted",
            "envValues": "never read; names + presence only",
            "envInventory": "not recorded; only the AIVO-required/optional/forbidden names above",
        },
    }


def leak_checked(document: dict[str, Any], environ: dict[str, str]) -> dict[str, Any]:
    """Leak-scan the document and return it WITH its ``leakScan`` block.
    Refuses (raises) when any secret value leaked.

    The scan covers EVERY secret-named variable in the process environment,
    but the document records only how many were scanned: the host's
    credential inventory (which tokens an operator host holds) is
    operational disclosure and is never evidence.

    Idempotent: a document that already carries ``leakScan`` is re-scanned
    but not rewritten, so a SIGNATURE taken over the returned document
    stays valid through :func:`write_probe`'s guard scan."""
    hits = leak_scan(document, environ)
    if hits:
        raise ProbeRefused("refusing to write probe output: " + "; ".join(hits))
    if "leakScan" in document:
        return document
    return {
        **document,
        "leakScan": {
            "outcome": "clean",
            "scannedEnvNameCount": sum(1 for n in environ if is_secret_named(n)),
            "scope": "every secret-named variable in the process environment (names not recorded)"
            " + credential-shaped strings",
        },
    }


def write_probe(document: dict[str, Any], path: Path, environ: dict[str, str]) -> list[str]:
    """Guard-scan then write. The caller signs AFTER :func:`leak_checked`
    (so the signature covers ``leakScan``); this final scan adds nothing
    to an already-checked document and refuses on any hit."""
    document = leak_checked(document, environ)
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(document, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return []


def default_host_role(environ: dict[str, str]) -> str:
    return (
        "pod" if environ.get("RUNPOD_POD_ID") or environ.get("AIVO_POD_ID") else "local-rehearsal"
    )


def probe_environ() -> dict[str, str]:
    return dict(os.environ)
