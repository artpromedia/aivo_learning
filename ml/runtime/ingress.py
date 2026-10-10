"""The Aivo inference INGRESS — the only door into a serving replica (C08/C09).

One authenticated, bounded process in front of a loopback vLLM:

  * ``POST /invoke`` — the gateway contract (``ml/src/aivo_ml/runtime.py``):
    the EXISTING adapter functions (:mod:`adapter`: ``build_runtime_payload``
    → vLLM on loopback → ``normalize_runtime_response`` → attribution)
    with the pool's ``RuntimeBounds``; returns ``{text, modelId,
    modelVersion, artifactDigest, bundleDigest, deploymentId, stage,
    finishReason, reasoningRedacted, thinkingMode, usage, attribution}``.
  * ``GET /healthz`` — the aligned identity DTO the balancer and the
    gateway read: ``{status, modelId, modelVersion, artifactDigest,
    bundleDigest, deploymentId, stage, pool, modalities, limits,
    loadedRuntime, readiness{static,live,ready}, checks[]}``. The digests
    are NEVER echoed from env: ``artifactDigest`` / ``bundleDigest`` are
    the VERIFIED values of the static startup report (the snapshot the
    bytes hashed to, the bundle the verifier accepted) and ``loadedRuntime``
    is process state (vLLM reachable, ``/v1/models`` lists the served
    name). 503 until identity and every required check pass.
  * ``GET /ping`` — process liveness only. Everything else is 404: the raw
    ``/v1/*`` routes never leave loopback.

Auth (contract C09-c): ``x-aivo-runtime-token`` compared with
``hmac.compare_digest`` against the configured token(s) — a comma-separated
list so a rotation overlaps (current + next) without dropping a replica;
mutual TLS when ``--tls-client-ca-file`` is set. No path secrets, no
optional unauthenticated startup: without a token the process REFUSES to
start (``ingress-auth-required``) unless ``--allow-unauthenticated-loopback``
AND the bind address is loopback (the k8s topology, where the mTLS
runtime-proxy is the pod's declared ingress).

Readiness (C08): ``--live-verify`` runs the LIVE phase of the startup gate
(``startup_validation.validate_startup(phase="live")`` with the REAL probes
of :mod:`smoke`) in-process, through this very listener on loopback, and
flips ``ready`` only when the merged report is ready. Liveness (``/ping``)
and qualified traffic readiness (``/healthz`` 200) are separate facts.

Bounded like the runtime-proxy: ``--max-concurrency`` in flight, a bounded
wait queue, a queue-wait ceiling, a body ceiling, a per-request deadline
from ``x-aivo-deadline-ms`` (or the default), request correlation via
``x-aivo-request-id``, cancellation when the client disconnects while the
engine call is pending (where the socket makes that detectable — plain TCP).
Log lines carry method, path, status, latency and counts — never a body.

This module also hosts :class:`ReleaseTarget`, the parser of the
``aivo.release-target/1`` document the C01 compiler emits: the supervisor
and the ingress take EVERY input from it (env may only supply the secret
VALUES it references by name); an unknown or missing field refuses
before anything starts.

Stdlib only (``http.server``, ``http.client``, ``ssl``, ``hmac``).
"""

from __future__ import annotations

import argparse
import hmac
import http.client
import json
import logging
import os
import secrets
import select
import signal
import socket
import ssl
import sys
import threading
import time
import uuid
from collections.abc import Callable
from dataclasses import dataclass, field
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import TYPE_CHECKING, Any
from urllib.parse import urlsplit

if TYPE_CHECKING:
    # mypy maps ml/runtime as the ``runtime`` package (ml/pyproject.toml
    # ``files``); the Pod and the tests import the modules by bare name
    # (PYTHONPATH=/opt/aivo/ml/runtime). One import block per mapping.
    from runtime import adapter, smoke, startup_validation as sv, vllm_config
else:
    import adapter
    import smoke
    import startup_validation as sv
    import vllm_config

logger = logging.getLogger("aivo-runtime-ingress")

RELEASE_TARGET_KIND = "aivo.release-target/1"
INGRESS_VERSION = "aivo-ingress/1.0.0"

#: Header contract (twin of smoke.py; one vocabulary across the hops).
TOKEN_HEADER = smoke.TOKEN_HEADER
REQUEST_ID_HEADER = smoke.REQUEST_ID_HEADER
DEADLINE_HEADER = smoke.DEADLINE_HEADER
VERIFICATION_HEADER = smoke.VERIFICATION_HEADER
CACHE_SALT_HEADER = "x-aivo-cache-salt"

LOOPBACK_HOSTS: tuple[str, ...] = ("127.0.0.1", "localhost", "::1")
DEPLOYMENT_STAGES: tuple[str, ...] = ("offline", "shadow", "staging", "canary", "production")

DEFAULT_RUN_DIR = "/var/run/aivo"
DEFAULT_TOKEN_ENV = "AIVO_RUNTIME_INGRESS_TOKEN"  # noqa: S105 — an env var NAME, never a value
DEFAULT_TLS_ENV_PREFIX = "AIVO_RUNTIME_TLS"
STATIC_REPORT_FILE = "startup-static.json"
LIVE_REPORT_FILE = "startup-report.json"
READY_FILE = "ready"
DRAINING_FILE = "draining"

_DIGEST_PREFIX = "sha256:"
_UNRESOLVED_SECRET_MARKERS = ("{{", "RUNPOD_SECRET_", "<set-me", "PLACEHOLDER")


_SAFE_ID_CHARS = frozenset("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_.:")


class SignalSafeStop:
    """Signal-safe: unlike threading.Event.set(), this takes no lock the interrupted thread might hold."""

    def __init__(self) -> None:
        self._set = False

    def set(self) -> None:
        self._set = True

    def is_set(self) -> bool:
        return self._set

    def wait(self, timeout: float) -> bool:
        deadline = time.monotonic() + max(0.0, timeout)
        while not self.is_set():
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                return self.is_set()
            time.sleep(min(0.05, remaining))
        return True


def safe_id(value: Any, limit: int = 128) -> str:
    """A caller-supplied correlation value reduced to a safe token (no
    header injection, bounded) — or empty."""
    text = str(value or "")[:limit]
    return text if text and all(c in _SAFE_ID_CHARS for c in text) else ""


def _is_digest(value: Any) -> bool:
    return (
        isinstance(value, str)
        and value.startswith(_DIGEST_PREFIX)
        and len(value) == len(_DIGEST_PREFIX) + 64
        and all(c in "0123456789abcdef" for c in value[len(_DIGEST_PREFIX) :])
    )


# ═══════════════════════════════════════════════════════════════════════
# The release target (C01 → C08/C09 contract)
# ═══════════════════════════════════════════════════════════════════════

_TOP_LEVEL_FIELDS: frozenset[str] = frozenset(
    {
        "kind",
        "image",
        "modelId",
        "modelVersion",
        "digests",
        "snapshotPath",
        "stage",
        "pool",
        "gpu",
        "storageBindings",
        "endpoint",
        "bounds",
        "sourceSha",
        "deploymentId",
    }
)
_REQUIRED_TOP_LEVEL: tuple[str, ...] = (
    "image",
    "modelId",
    "modelVersion",
    "digests",
    "snapshotPath",
    "stage",
    "pool",
    "gpu",
    "storageBindings",
    "endpoint",
    "bounds",
    "sourceSha",
    "deploymentId",
)
_REQUIRED_BOUNDS: tuple[str, ...] = (
    "AIVO_MAX_MODEL_LEN",
    "AIVO_MAX_NUM_BATCHED_TOKENS",
    "AIVO_MAX_NUM_SEQS",
    "AIVO_MAX_OUTPUT_TOKENS",
    "AIVO_MAX_PROMPT_CHARS",
    "AIVO_MAX_IMAGES",
    "AIVO_MAX_IMAGE_BYTES",
    "AIVO_THINKING_MODES",
    "AIVO_DEFAULT_THINKING_MODE",
    "AIVO_REASONING_PARSER",
    "AIVO_QUANTIZATION",
    "AIVO_GPU_MEMORY_UTILIZATION",
)


class ReleaseTargetError(ValueError):
    """The document cannot drive a start (issue-list convention)."""

    def __init__(self, issues: list[str]):
        super().__init__("release target refused: " + "; ".join(issues))
        self.issues = issues


@dataclass(frozen=True)
class ReleaseTarget:
    """Every input of one replica, digest-pinned. Nothing here is a secret:
    ``auth_ref`` / ``tls_ref`` are NAMES the environment resolves."""

    image_repository: str
    image_digest: str
    model_id: str
    model_version: str
    weights_digest: str
    tokenizer_digest: str
    manifest_digest: str
    bundle_digest: str
    snapshot_path: str
    stage: str
    pool: str
    gpu_profile: str
    data_center_id: str
    storage_bindings: tuple[dict[str, Any], ...]
    ingress_port: int
    auth_ref: str
    tls_ref: str
    bounds: dict[str, str]
    source_sha: str
    deployment_id: str

    # ── derived ───────────────────────────────────────────────────────

    @property
    def vision_enabled(self) -> bool:
        return int(self.bounds.get("AIVO_MAX_IMAGES", "0")) > 0

    @property
    def modalities(self) -> list[str]:
        return ["text", "image"] if self.vision_enabled else ["text"]

    @property
    def thinking_modes(self) -> tuple[str, ...]:
        return tuple(m.strip() for m in self.bounds["AIVO_THINKING_MODES"].split(",") if m.strip())

    def runtime_bounds(self) -> adapter.RuntimeBounds:
        """The adapter ceilings — never looser than the compiled bounds."""
        return adapter.RuntimeBounds(
            max_output_tokens=int(self.bounds["AIVO_MAX_OUTPUT_TOKENS"]),
            max_input_chars=int(self.bounds["AIVO_MAX_PROMPT_CHARS"]),
            max_images=int(self.bounds["AIVO_MAX_IMAGES"]),
            max_image_bytes=int(self.bounds["AIVO_MAX_IMAGE_BYTES"]),
            thinking_modes=self.thinking_modes,
            default_thinking_mode=self.bounds["AIVO_DEFAULT_THINKING_MODE"],
        )

    def limits(self) -> dict[str, int]:
        return {
            "maxOutputTokens": int(self.bounds["AIVO_MAX_OUTPUT_TOKENS"]),
            "maxPromptChars": int(self.bounds["AIVO_MAX_PROMPT_CHARS"]),
            "maxImages": int(self.bounds["AIVO_MAX_IMAGES"]),
        }

    def vllm_runtime_config(
        self, snapshot_dir: str, port: int = 8000
    ) -> vllm_config.VllmRuntimeConfig:
        """The hardened vLLM configuration for this replica (validated by the
        caller with ``vllm_config.validate_runtime_config``)."""
        return vllm_config.VllmRuntimeConfig(
            model_snapshot_dir=snapshot_dir,
            served_model_name=self.model_id,
            weights_digest=self.weights_digest,
            max_model_len=int(self.bounds["AIVO_MAX_MODEL_LEN"]),
            max_num_batched_tokens=int(self.bounds["AIVO_MAX_NUM_BATCHED_TOKENS"]),
            max_num_seqs=int(self.bounds["AIVO_MAX_NUM_SEQS"]),
            max_output_tokens=int(self.bounds["AIVO_MAX_OUTPUT_TOKENS"]),
            gpu_memory_utilization=float(self.bounds["AIVO_GPU_MEMORY_UTILIZATION"]),
            port=port,
            vision_enabled=self.vision_enabled,
            limit_mm_per_prompt_image=int(self.bounds["AIVO_MAX_IMAGES"]) or 1,
            quantization=self.bounds.get("AIVO_QUANTIZATION", ""),
            reasoning_parser=self.bounds.get("AIVO_REASONING_PARSER", ""),
            model_id=self.model_id,
            model_version=self.model_version,
            bundle_digest=self.bundle_digest,
            deployment_id=self.deployment_id,
        )

    def startup_inputs(
        self,
        *,
        replica_name: str,
        snapshot_dir: str,
        snapshot_document_path: str = "",
        bundle_dir: str = "",
        revocation_list_path: str = "",
        required_approval_state: str = "approved_for_adaptation",
    ) -> sv.StartupInputs:
        return sv.StartupInputs(
            deployment_id=self.deployment_id,
            replica_name=replica_name,
            snapshot_dir=snapshot_dir,
            expected_weights_digest=self.weights_digest,
            expected_image_digest=self.image_digest,
            served_model_name=self.model_id,
            vision_enabled=self.vision_enabled,
            expected_manifest_digest=self.manifest_digest,
            snapshot_document_path=snapshot_document_path,
            required_approval_state=required_approval_state,
            bundle_dir=bundle_dir if self.bundle_digest else "",
            expected_bundle_digest=self.bundle_digest,
            revocation_list_path=revocation_list_path,
            served_model_version=self.model_version,
        )

    def identity(self) -> dict[str, Any]:
        """The EXPECTED identity (what the binding says). The served identity
        the healthz DTO reports is derived from the verified report."""
        return {
            "modelId": self.model_id,
            "modelVersion": self.model_version,
            "artifactDigest": self.weights_digest,
            "bundleDigest": self.bundle_digest or None,
            "deploymentId": self.deployment_id,
            "stage": self.stage,
            "pool": self.pool,
        }

    def to_document(self) -> dict[str, Any]:
        return {
            "kind": RELEASE_TARGET_KIND,
            "image": {"repository": self.image_repository, "digest": self.image_digest},
            "modelId": self.model_id,
            "modelVersion": self.model_version,
            "digests": {
                "weights": self.weights_digest,
                "tokenizer": self.tokenizer_digest,
                "manifest": self.manifest_digest,
                "bundle": self.bundle_digest or None,
            },
            "snapshotPath": self.snapshot_path,
            "stage": self.stage,
            "pool": self.pool,
            "gpu": {"profile": self.gpu_profile, "dataCenterId": self.data_center_id},
            "storageBindings": list(self.storage_bindings),
            "endpoint": {
                "ingressPort": self.ingress_port,
                "authRef": self.auth_ref,
                "tlsRef": self.tls_ref or None,
            },
            "bounds": dict(self.bounds),
            "sourceSha": self.source_sha,
            "deploymentId": self.deployment_id,
        }


def release_target_from_document(document: Any) -> ReleaseTarget:
    """Parse + validate ``aivo.release-target/1``. Every problem at once."""
    issues: list[str] = []
    if not isinstance(document, dict):
        raise ReleaseTargetError(["not-an-object"])
    if document.get("kind") != RELEASE_TARGET_KIND:
        issues.append(f"kind:{document.get('kind')!r}!={RELEASE_TARGET_KIND}")
    unknown = sorted(set(document) - _TOP_LEVEL_FIELDS)
    if unknown:
        issues.append("unknown-fields:" + ",".join(unknown))
    missing = [name for name in _REQUIRED_TOP_LEVEL if name not in document]
    if missing:
        issues.append("missing-fields:" + ",".join(missing))
    if issues:
        raise ReleaseTargetError(issues)

    def obj(name: str) -> dict[str, Any]:
        value = document.get(name)
        if not isinstance(value, dict):
            issues.append(f"{name}:not-an-object")
            return {}
        return value

    def text(container: dict[str, Any], key: str, label: str, *, required: bool = True) -> str:
        value = container.get(key)
        if value is None or value == "":
            if required:
                issues.append(f"{label}:missing")
            return ""
        if not isinstance(value, str):
            issues.append(f"{label}:not-a-string")
            return ""
        if any(marker in value for marker in _UNRESOLVED_SECRET_MARKERS):
            issues.append(f"{label}:unresolved-placeholder")
        return value

    image = obj("image")
    image_repository = text(image, "repository", "image.repository")
    image_digest = text(image, "digest", "image.digest")
    if image_digest and not _is_digest(image_digest):
        issues.append("image.digest:invalid")
    model_id = text(document, "modelId", "modelId")
    model_version = text(document, "modelVersion", "modelVersion")
    digests = obj("digests")
    weights = text(digests, "weights", "digests.weights")
    tokenizer = text(digests, "tokenizer", "digests.tokenizer")
    manifest = text(digests, "manifest", "digests.manifest")
    bundle = text(digests, "bundle", "digests.bundle", required=False)
    for label, value in (
        ("digests.weights", weights),
        ("digests.tokenizer", tokenizer),
        ("digests.manifest", manifest),
    ):
        if value and not _is_digest(value):
            issues.append(f"{label}:invalid")
        if value == sv.PLACEHOLDER_DIGEST:
            issues.append(f"{label}:placeholder")
    if bundle and not _is_digest(bundle):
        issues.append("digests.bundle:invalid")
    if image_digest == sv.PLACEHOLDER_DIGEST:
        issues.append("image.digest:placeholder")
    snapshot_path = text(document, "snapshotPath", "snapshotPath")
    stage = text(document, "stage", "stage")
    if stage and stage not in DEPLOYMENT_STAGES:
        issues.append(f"stage:unknown:{stage}")
    pool = text(document, "pool", "pool")
    gpu = obj("gpu")
    gpu_profile = text(gpu, "profile", "gpu.profile")
    data_center = text(gpu, "dataCenterId", "gpu.dataCenterId")
    bindings = document.get("storageBindings")
    if not isinstance(bindings, list) or not all(isinstance(b, dict) for b in bindings):
        issues.append("storageBindings:not-a-list-of-objects")
        bindings = []
    endpoint = obj("endpoint")
    port_raw = endpoint.get("ingressPort")
    if isinstance(port_raw, bool) or not isinstance(port_raw, int) or not 1 <= port_raw <= 65535:
        issues.append("endpoint.ingressPort:invalid")
        port_raw = 0
    auth_ref = text(endpoint, "authRef", "endpoint.authRef")
    tls_ref = text(endpoint, "tlsRef", "endpoint.tlsRef", required=False)
    bounds_raw = obj("bounds")
    bounds: dict[str, str] = {}
    for key, value in bounds_raw.items():
        if (
            not isinstance(key, str)
            or isinstance(value, bool)
            or not isinstance(value, (str, int, float))
        ):
            issues.append(f"bounds.{key}:invalid")
            continue
        bounds[key] = str(value)
    for key in _REQUIRED_BOUNDS:
        if key not in bounds:
            issues.append(f"bounds.{key}:missing")
    for key in (
        "AIVO_MAX_MODEL_LEN",
        "AIVO_MAX_NUM_BATCHED_TOKENS",
        "AIVO_MAX_NUM_SEQS",
        "AIVO_MAX_OUTPUT_TOKENS",
        "AIVO_MAX_PROMPT_CHARS",
        "AIVO_MAX_IMAGE_BYTES",
    ):
        if key in bounds and (not bounds[key].isdigit() or int(bounds[key]) <= 0):
            issues.append(f"bounds.{key}:not-positive")
    if "AIVO_MAX_IMAGES" in bounds and not bounds["AIVO_MAX_IMAGES"].isdigit():
        issues.append("bounds.AIVO_MAX_IMAGES:not-an-integer")
    if "AIVO_GPU_MEMORY_UTILIZATION" in bounds:
        try:
            utilisation = float(bounds["AIVO_GPU_MEMORY_UTILIZATION"])
        except ValueError:
            utilisation = 0.0
        if not 0.0 < utilisation <= 0.98:
            issues.append("bounds.AIVO_GPU_MEMORY_UTILIZATION:out-of-range")
    modes = tuple(m.strip() for m in bounds.get("AIVO_THINKING_MODES", "").split(",") if m.strip())
    if "AIVO_THINKING_MODES" in bounds and (
        not modes or any(m not in adapter.THINKING_MODES for m in modes)
    ):
        issues.append("bounds.AIVO_THINKING_MODES:invalid")
    if "AIVO_DEFAULT_THINKING_MODE" in bounds and bounds["AIVO_DEFAULT_THINKING_MODE"] not in modes:
        issues.append("bounds.AIVO_DEFAULT_THINKING_MODE:not-allowed")
    if bounds.get("AIVO_QUANTIZATION", "") not in vllm_config.ALLOWED_QUANTIZATIONS:
        issues.append("bounds.AIVO_QUANTIZATION:not-allowed")
    if bounds.get("AIVO_REASONING_PARSER", "") not in vllm_config.ALLOWED_REASONING_PARSERS:
        issues.append("bounds.AIVO_REASONING_PARSER:not-allowed")
    source_sha = text(document, "sourceSha", "sourceSha")
    deployment_id = text(document, "deploymentId", "deploymentId")
    if deployment_id and "placeholder" in deployment_id.lower():
        issues.append("deploymentId:placeholder")
    if issues:
        raise ReleaseTargetError(sorted(set(issues)))
    return ReleaseTarget(
        image_repository=image_repository,
        image_digest=image_digest,
        model_id=model_id,
        model_version=model_version,
        weights_digest=weights,
        tokenizer_digest=tokenizer,
        manifest_digest=manifest,
        bundle_digest=bundle,
        snapshot_path=snapshot_path,
        stage=stage,
        pool=pool,
        gpu_profile=gpu_profile,
        data_center_id=data_center,
        storage_bindings=tuple(bindings),
        ingress_port=int(port_raw),
        auth_ref=auth_ref,
        tls_ref=tls_ref,
        bounds=bounds,
        source_sha=source_sha,
        deployment_id=deployment_id,
    )


def load_release_target(path: str | Path) -> ReleaseTarget:
    try:
        document = json.loads(Path(path).read_text(encoding="utf-8"))
    except OSError as exc:
        raise ReleaseTargetError([f"unreadable:{type(exc).__name__}"]) from exc
    except ValueError as exc:
        raise ReleaseTargetError([f"not-json:{type(exc).__name__}"]) from exc
    return release_target_from_document(document)


#: The explicit-flag twin of the document (tests, operator rehearsal). Each
#: entry: (flag, document path, required).
RELEASE_TARGET_FLAGS: tuple[tuple[str, tuple[str, ...], bool], ...] = (
    ("--image-repository", ("image", "repository"), True),
    ("--image-digest", ("image", "digest"), True),
    ("--model-id", ("modelId",), True),
    ("--model-version", ("modelVersion",), True),
    ("--weights-digest", ("digests", "weights"), True),
    ("--tokenizer-digest", ("digests", "tokenizer"), True),
    ("--manifest-digest", ("digests", "manifest"), True),
    ("--bundle-digest", ("digests", "bundle"), False),
    ("--snapshot-path", ("snapshotPath",), True),
    ("--stage", ("stage",), True),
    ("--pool", ("pool",), True),
    ("--gpu-profile", ("gpu", "profile"), True),
    ("--data-center-id", ("gpu", "dataCenterId"), True),
    ("--ingress-port", ("endpoint", "ingressPort"), True),
    ("--auth-ref", ("endpoint", "authRef"), True),
    ("--tls-ref", ("endpoint", "tlsRef"), False),
    ("--source-sha", ("sourceSha",), True),
    ("--deployment-id", ("deploymentId",), True),
)


def add_release_target_arguments(parser: argparse.ArgumentParser) -> None:
    """``--release-target FILE`` or the explicit flag set (mutually exclusive)."""
    parser.add_argument("--release-target", default="", help="the aivo.release-target/1 document")
    group = parser.add_argument_group(
        "explicit release-target fields (instead of --release-target)"
    )
    for flag, _path, _required in RELEASE_TARGET_FLAGS:
        group.add_argument(flag, default=None)
    group.add_argument(
        "--bound",
        action="append",
        default=[],
        metavar="KEY=VALUE",
        help="a runtime bound (repeatable): AIVO_MAX_OUTPUT_TOKENS=2048 …",
    )
    group.add_argument("--storage-binding", action="append", default=[], metavar="JSON")


def release_target_from_args(args: argparse.Namespace) -> ReleaseTarget:
    """The document from ``--release-target`` or from the explicit flags."""
    explicit = [
        flag for flag, _p, _r in RELEASE_TARGET_FLAGS if getattr(args, _dest(flag)) is not None
    ]
    if args.release_target:
        if explicit or args.bound:
            raise ReleaseTargetError(["release-target-and-explicit-flags-both-given"])
        return load_release_target(args.release_target)
    if not explicit:
        raise ReleaseTargetError(
            ["release-target-missing: pass --release-target FILE or the explicit flags"]
        )
    document: dict[str, Any] = {"kind": RELEASE_TARGET_KIND, "storageBindings": [], "bounds": {}}
    for flag, path, _required in RELEASE_TARGET_FLAGS:
        value = getattr(args, _dest(flag))
        if value is None:
            continue
        node = document
        for key in path[:-1]:
            node = node.setdefault(key, {})
        node[path[-1]] = int(value) if path[-1] == "ingressPort" and str(value).isdigit() else value
    for entry in args.bound:
        key, sep, value = str(entry).partition("=")
        if not sep or not key:
            raise ReleaseTargetError([f"bound-malformed:{entry}"])
        document["bounds"][key] = value
    for raw in args.storage_binding:
        try:
            document["storageBindings"].append(json.loads(raw))
        except ValueError as exc:
            raise ReleaseTargetError([f"storage-binding-not-json:{type(exc).__name__}"]) from exc
    return release_target_from_document(document)


def _dest(flag: str) -> str:
    return flag.lstrip("-").replace("-", "_")


def resolve_tokens(env: dict[str, str], auth_ref: str) -> tuple[str, ...]:
    """The token values the environment holds under the NAME ``auth_ref``
    (comma-separated: current + next during a rotation). An unresolved
    RunPod secret reference is refused, never accepted as a token."""
    raw = env.get(auth_ref, "")
    if any(marker in raw for marker in ("{{", "RUNPOD_SECRET_")):
        raise ReleaseTargetError([f"ingress-auth-unresolved-secret-ref:{auth_ref}"])
    return tuple(t.strip() for t in raw.split(",") if t.strip())


# ═══════════════════════════════════════════════════════════════════════
# Ingress configuration + state
# ═══════════════════════════════════════════════════════════════════════


@dataclass(frozen=True)
class IngressConfig:
    bind_host: str = "0.0.0.0"
    bind_port: int = 9090
    engine_url: str = "http://127.0.0.1:8000"
    tokens: tuple[str, ...] = ()
    allow_unauthenticated_loopback: bool = False
    tls_cert_file: str = ""
    tls_key_file: str = ""
    tls_client_ca_file: str = ""
    max_concurrency: int = 32
    max_queue_depth: int = 64
    max_queue_wait_seconds: float = 30.0
    max_body_bytes: int = 32 * 1024 * 1024
    default_deadline_ms: int = 120_000
    engine_probe_timeout_seconds: float = 5.0
    run_dir: str = DEFAULT_RUN_DIR

    @property
    def bound_to_loopback(self) -> bool:
        return self.bind_host in LOOPBACK_HOSTS

    @property
    def mtls(self) -> bool:
        return bool(self.tls_client_ca_file)

    @property
    def scheme(self) -> str:
        return "https" if self.tls_cert_file else "http"

    def issues(self) -> list[str]:
        """Every reason this configuration must not serve."""
        issues: list[str] = []
        engine = urlsplit(self.engine_url)
        if engine.scheme != "http" or engine.hostname not in LOOPBACK_HOSTS:
            issues.append(f"engine-not-loopback:{self.engine_url}")
        if not self.tokens and not self.mtls:
            if not self.allow_unauthenticated_loopback:
                issues.append(
                    "ingress-auth-required: no token resolved and no client CA; "
                    "--allow-unauthenticated-loopback is accepted only on a loopback bind"
                )
            elif not self.bound_to_loopback:
                issues.append(f"unauthenticated-bind-not-loopback:{self.bind_host}")
        if bool(self.tls_cert_file) != bool(self.tls_key_file):
            issues.append("tls-partial-config: cert and key go together")
        if self.tls_client_ca_file and not self.tls_cert_file:
            issues.append("tls-client-ca-without-server-cert")
        for name, value in (
            ("max_concurrency", self.max_concurrency),
            ("max_queue_depth", self.max_queue_depth),
            ("max_body_bytes", self.max_body_bytes),
            ("default_deadline_ms", self.default_deadline_ms),
        ):
            if value < 1:
                issues.append(f"bound-not-positive:{name}")
        if not 0 <= self.bind_port <= 65535:  # 0 = ephemeral (tests, rehearsal)
            issues.append(f"bind-port-invalid:{self.bind_port}")
        return issues


@dataclass
class IngressState:
    """Everything the handler reads; mutated only under ``lock``."""

    lock: threading.Lock = field(default_factory=threading.Lock)
    verification_token: str = field(default_factory=lambda: secrets.token_urlsafe(32))
    static_report: sv.StartupReport | None = None
    live_report: sv.StartupReport | None = None
    checks: list[dict[str, str]] = field(default_factory=list)
    ready: bool = False
    draining: bool = False
    inflight: int = 0
    queued: int = 0
    counters: dict[str, int] = field(default_factory=dict)
    #: Verified served identity (from the static report), None until proven.
    verified_artifact_digest: str | None = None
    verified_bundle_digest: str | None = None
    #: Process state of the engine, refreshed by /healthz (bounded TTL).
    engine: dict[str, Any] = field(default_factory=dict)
    engine_checked_at: float = 0.0
    launched_dtype: str = ""
    launched_quantization: str = ""


class EngineUnreachable(Exception):
    pass


class EngineTimeout(Exception):
    pass


class ClientGone(Exception):
    pass


def _client_disconnected(sock: socket.socket | None) -> bool:
    """A plain-TCP client that closed its side becomes readable with EOF.
    Undetectable through TLS (no peek) — then never claimed."""
    if sock is None or isinstance(sock, ssl.SSLSocket):
        return False
    try:
        readable, _w, _x = select.select([sock], [], [], 0)
        if not readable:
            return False
        return sock.recv(1, socket.MSG_PEEK) == b""
    except (OSError, ValueError):
        return True


def _engine_request(
    engine_url: str,
    method: str,
    path: str,
    payload: dict[str, Any] | None,
    timeout: float,
    request_id: str,
    client_sock: socket.socket | None = None,
) -> tuple[int, bytes]:
    """One bounded call to the loopback engine. Cancelled (the engine
    connection torn down) the moment the client is seen to disconnect."""
    parts = urlsplit(engine_url)
    conn = http.client.HTTPConnection(
        parts.hostname or "127.0.0.1", parts.port or 8000, timeout=timeout
    )
    headers = {"content-type": "application/json", REQUEST_ID_HEADER: request_id}
    body = None if payload is None else json.dumps(payload).encode("utf-8")
    outcome: dict[str, Any] = {}

    def call() -> None:
        try:
            conn.request(method, path, body=body, headers=headers)
            response = conn.getresponse()
            outcome["status"] = response.status
            outcome["body"] = response.read()
        except TimeoutError as exc:
            outcome["error"] = exc
        except (OSError, http.client.HTTPException) as exc:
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
            raise EngineTimeout()
    conn.close()
    error = outcome.get("error")
    if isinstance(error, TimeoutError):
        raise EngineTimeout() from error
    if error is not None:
        raise EngineUnreachable(type(error).__name__) from error
    return int(outcome["status"]), bytes(outcome["body"])


# ═══════════════════════════════════════════════════════════════════════
# The server
# ═══════════════════════════════════════════════════════════════════════


class IngressServer:
    """The listener plus its readiness state. ``start()`` serves on a
    background thread; the supervisor and the CLI both use this class."""

    def __init__(
        self,
        target: ReleaseTarget,
        config: IngressConfig,
        *,
        replica_name: str = "",
    ) -> None:
        issues = config.issues()
        if issues:
            raise ReleaseTargetError(issues)
        self.target = target
        self.config = config
        self.replica_name = replica_name or socket.gethostname()
        self.state = IngressState()
        self.bounds = target.runtime_bounds()
        self._concurrency = threading.BoundedSemaphore(config.max_concurrency)
        self._queue_slots = threading.BoundedSemaphore(config.max_queue_depth)
        self._thread: threading.Thread | None = None
        handler = _make_handler(self)
        self._server = ThreadingHTTPServer((config.bind_host, config.bind_port), handler)
        self._server.daemon_threads = True
        tls = self._tls_context()
        if tls is not None:
            self._server.socket = tls.wrap_socket(self._server.socket, server_side=True)

    # ── lifecycle ─────────────────────────────────────────────────────

    @property
    def port(self) -> int:
        return int(self._server.server_address[1])

    @property
    def loopback_url(self) -> str:
        """Where the in-process live verification reaches THIS listener."""
        host = (
            "127.0.0.1"
            if self.config.bind_host in ("0.0.0.0", "", "127.0.0.1")
            else ("::1" if self.config.bind_host in ("::", "::1") else self.config.bind_host)
        )
        return f"{self.config.scheme}://{host}:{self.port}"

    def start(self) -> None:
        self._thread = threading.Thread(target=self._server.serve_forever, daemon=True)
        self._thread.start()
        logger.info(
            json.dumps(
                {
                    "event": "ingress-listening",
                    "port": self.port,
                    "bind": self.config.bind_host,
                    "tls": self.config.scheme == "https",
                    "mtls": self.config.mtls,
                    "authenticated": bool(self.config.tokens) or self.config.mtls,
                    "engine": self.config.engine_url,
                    "modelId": self.target.model_id,
                    "replica": self.replica_name,
                }
            )
        )

    def serve_forever(self) -> None:
        self._server.serve_forever()

    def stop(self) -> None:
        self._server.shutdown()
        self._server.server_close()
        if self._thread is not None:
            self._thread.join(timeout=5.0)

    def _tls_context(self) -> ssl.SSLContext | None:
        if not self.config.tls_cert_file:
            return None
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.minimum_version = ssl.TLSVersion.TLSv1_2
        ctx.load_cert_chain(self.config.tls_cert_file, self.config.tls_key_file)
        if self.config.tls_client_ca_file:
            ctx.load_verify_locations(self.config.tls_client_ca_file)
            ctx.verify_mode = ssl.CERT_REQUIRED
        return ctx

    # ── readiness ─────────────────────────────────────────────────────

    def _run_path(self, name: str) -> Path:
        return Path(self.config.run_dir) / name

    def apply_static_report(self, report: sv.StartupReport) -> list[str]:
        """Bind the static verdict: the served digests become the VERIFIED
        ones only when the report proves them for THIS binding."""
        problems: list[str] = []
        receipt = report.receipt or {}
        for key, expected in (
            ("deploymentId", self.target.deployment_id),
            ("servedModelName", self.target.model_id),
            ("imageDigest", self.target.image_digest),
            ("weightsDigest", self.target.weights_digest),
        ):
            if receipt.get(key) != expected:
                problems.append(f"static-report-identity-mismatch:{key}")
        snapshot_step = report.step("model_snapshot_hashes")
        weights_ok = snapshot_step is not None and snapshot_step.result == "pass"
        bundle_step = report.step("bundle_verification")
        bundle_record = receipt.get("bundle") or {}
        bundle_ok = (
            bundle_step is not None
            and bundle_step.result == "pass"
            and bundle_record.get("bundleDigest") == self.target.bundle_digest
        )
        if (
            self.target.bundle_digest
            and bundle_step is not None
            and bundle_step.result == "pass"
            and not bundle_ok
        ):
            problems.append("static-report-identity-mismatch:bundleDigest")
        with self.state.lock:
            self.state.static_report = report
            self.state.verified_artifact_digest = (
                self.target.weights_digest if weights_ok and not problems else None
            )
            self.state.verified_bundle_digest = (
                self.target.bundle_digest if bundle_ok and not problems else None
            )
            self.state.checks = [s.to_dict() for s in report.steps]
            if problems:
                self.state.checks.append(
                    {
                        "step": "static_report_binding",
                        "result": "fail",
                        "detail": "; ".join(problems),
                    }
                )
        return problems

    def apply_live_report(self, report: sv.StartupReport) -> None:
        """The merged live verdict; readiness flips only on a ready report
        whose static half proved the identity."""
        with self.state.lock:
            self.state.live_report = report
            self.state.checks = [s.to_dict() for s in report.steps]
            identity_proven = self.state.verified_artifact_digest is not None and (
                not self.target.bundle_digest or self.state.verified_bundle_digest is not None
            )
            self.state.ready = bool(report.ready and identity_proven and not self.state.draining)
            ready = self.state.ready
        ready_file = self._run_path(READY_FILE)
        try:
            if ready:
                ready_file.parent.mkdir(parents=True, exist_ok=True)
                ready_file.touch()
            elif ready_file.exists():
                ready_file.unlink()
        except OSError as exc:
            logger.info(json.dumps({"event": "ready-file-error", "error": type(exc).__name__}))
        logger.info(
            json.dumps(
                {
                    "event": "readiness",
                    "ready": ready,
                    "blockers": [
                        b.split(":", 2)[0] + ":" + b.split(":", 2)[1] for b in report.blockers()
                    ],
                }
            )
        )

    def mark_draining(self) -> None:
        with self.state.lock:
            self.state.draining = True
            self.state.ready = False
        try:
            ready_file = self._run_path(READY_FILE)
            if ready_file.exists():
                ready_file.unlink()
        except OSError:
            pass

    def is_draining(self) -> bool:
        return self.state.draining or self._run_path(DRAINING_FILE).exists()

    def run_live_verification(
        self,
        *,
        snapshot_dir: str,
        snapshot_document_path: str = "",
        bundle_dir: str = "",
        revocation_list_path: str = "",
        env: dict[str, str] | None = None,
        egress_hosts: tuple[str, ...] = smoke.DEFAULT_EGRESS_PROBE_HOSTS,
        canary_host: str | None = None,
        smoke_inputs_path: str | None = None,
        smoke_timeout_seconds: float = 60.0,
        receipt_signer: Callable[[dict[str, Any]], dict[str, Any]] | None = None,
    ) -> sv.StartupReport:
        """The live phase through THIS listener (loopback, verification
        token), merged with the applied static report. Never flips ready
        by itself unless the merged report is ready."""
        static = self.state.static_report
        source = dict(env) if env is not None else dict(os.environ)
        inputs = self.target.startup_inputs(
            replica_name=self.replica_name,
            snapshot_dir=snapshot_dir,
            snapshot_document_path=snapshot_document_path,
            bundle_dir=bundle_dir,
            revocation_list_path=revocation_list_path,
        )
        client = smoke.SmokeClient(
            self.loopback_url,
            token=self.config.tokens[0] if self.config.tokens else "",
            verification_token=self.state.verification_token,
            timeout_seconds=smoke_timeout_seconds,
            ca_file=self.config.tls_cert_file or None,
        )
        engine_port = urlsplit(self.config.engine_url).port or 8000
        try:
            report = sv.validate_startup(
                inputs,
                env=source,
                smoke_runner=smoke.smoke_runner_for(
                    client,
                    smoke.load_smoke_inputs(smoke_inputs_path),
                    expected_artifact_digest=self.target.weights_digest,
                ),
                egress_probe=smoke.egress_probe_for(egress_hosts, canary_host),
                public_access_probe=smoke.public_access_probe_for(
                    engine_port, self.loopback_url, token_configured=bool(self.config.tokens)
                ),
                receipt_signer=receipt_signer,
                phase="live",
                static_report=static,
            )
        except sv.StaticReportMismatch as exc:
            report = sv.StartupReport(phase="live")
            report.steps.append(sv.StepResult("static_report_binding", "fail", str(exc)))
        self.apply_live_report(report)
        return report

    # ── engine process state ──────────────────────────────────────────

    def engine_state(self, *, max_age_seconds: float = 2.0) -> dict[str, Any]:
        """vLLM reachable + ``/v1/models`` lists the served name + version
        (bounded TTL so readiness probes do not hammer the engine)."""
        now = time.monotonic()
        with self.state.lock:
            if self.state.engine and now - self.state.engine_checked_at < max_age_seconds:
                return dict(self.state.engine)
        result: dict[str, Any] = {
            "reachable": False,
            "servedModelListed": False,
            "vllmVersion": None,
        }
        timeout = self.config.engine_probe_timeout_seconds
        try:
            status, _body = _engine_request(
                self.config.engine_url, "GET", "/health", None, timeout, "healthz"
            )
            result["reachable"] = 200 <= status < 300
            status, body = _engine_request(
                self.config.engine_url, "GET", "/v1/models", None, timeout, "healthz"
            )
            if status == 200:
                listed = json.loads(body).get("data") or []
                result["servedModelListed"] = any(
                    isinstance(m, dict) and m.get("id") == self.target.model_id for m in listed
                )
            status, body = _engine_request(
                self.config.engine_url, "GET", "/version", None, timeout, "healthz"
            )
            if status == 200:
                version = json.loads(body).get("version")
                result["vllmVersion"] = str(version) if version else None
        except (EngineUnreachable, EngineTimeout, ClientGone, ValueError):
            pass
        with self.state.lock:
            self.state.engine = dict(result)
            self.state.engine_checked_at = time.monotonic()
        return result

    def healthz(self) -> tuple[int, dict[str, Any]]:
        """The aligned DTO; 200 only when qualified for traffic."""
        engine = self.engine_state()
        draining = self.is_draining()
        with self.state.lock:
            ready = (
                self.state.ready
                and not draining
                and engine["reachable"]
                and engine["servedModelListed"]
            )
            static_ready = bool(self.state.static_report and self.state.static_report.static_ready)
            live_ready = bool(self.state.live_report and self.state.live_report.live_ready)
            checks = list(self.state.checks)
            artifact = self.state.verified_artifact_digest
            bundle = self.state.verified_bundle_digest
            inflight = self.state.inflight
            dtype = self.state.launched_dtype
            quantization = self.state.launched_quantization
        status = "draining" if draining else ("ok" if ready else "not-ready")
        dto: dict[str, Any] = {
            "status": status,
            "modelId": self.target.model_id,
            "modelVersion": self.target.model_version,
            "artifactDigest": artifact,
            "bundleDigest": bundle,
            "deploymentId": self.target.deployment_id,
            "stage": self.target.stage,
            "pool": self.target.pool,
            "replica": self.replica_name,
            "modalities": self.target.modalities,
            "thinkingModes": list(self.target.thinking_modes),
            "defaultThinkingMode": self.target.bounds["AIVO_DEFAULT_THINKING_MODE"],
            "limits": self.target.limits(),
            "loadedRuntime": {
                "vllmVersion": engine.get("vllmVersion"),
                "servedModelName": self.target.model_id
                if engine.get("servedModelListed")
                else None,
                "reachable": engine.get("reachable", False),
                "dtype": dtype or None,
                "quantization": quantization or self.target.bounds.get("AIVO_QUANTIZATION") or None,
            },
            "readiness": {"static": static_ready, "live": live_ready, "ready": ready},
            "checks": checks,
            "inflight": inflight,
            "ingressVersion": INGRESS_VERSION,
        }
        return (200 if ready else 503), dto

    # ── auth ──────────────────────────────────────────────────────────

    def authorized(self, headers: Any) -> bool:
        presented = headers.get(TOKEN_HEADER, "")
        if self.config.tokens:
            return any(hmac.compare_digest(presented, token) for token in self.config.tokens)
        if self.config.mtls:
            return True  # the TLS layer required a verified client certificate
        return self.config.allow_unauthenticated_loopback and self.config.bound_to_loopback

    def is_verification(self, headers: Any) -> bool:
        presented = headers.get(VERIFICATION_HEADER, "")
        return bool(presented) and hmac.compare_digest(presented, self.state.verification_token)

    # ── invoke ────────────────────────────────────────────────────────

    def count(self, outcome: str) -> None:
        with self.state.lock:
            self.state.counters[outcome] = self.state.counters.get(outcome, 0) + 1

    def invoke(
        self,
        body: dict[str, Any],
        headers: Any,
        client_sock: socket.socket | None = None,
    ) -> tuple[int, dict[str, Any]]:
        """The served path for one admitted request. Pure w.r.t. the
        listener: the handler feeds it the parsed body and headers."""
        request_id = safe_id(headers.get(REQUEST_ID_HEADER, "")) or uuid.uuid4().hex
        deadline_ms = self.config.default_deadline_ms
        raw_deadline = str(headers.get(DEADLINE_HEADER, "")).strip()
        if raw_deadline.isdigit() and int(raw_deadline) > 0:
            deadline_ms = min(deadline_ms, int(raw_deadline))
        context = {
            "requestId": request_id,
            "cacheSalt": safe_id(headers.get(CACHE_SALT_HEADER, "")),
            "routingReceiptId": safe_id(headers.get("x-aivo-routing-receipt-id", "")),
        }
        try:
            thinking_mode = adapter.resolve_thinking_mode(body, self.bounds)
            endpoint, payload = adapter.build_runtime_payload(
                body, self.target.model_id, self.bounds, context
            )
        except adapter.AdapterRefused as exc:
            return 422, {"error": "invalid_request", "reasons": exc.reasons}
        try:
            status, raw = _engine_request(
                self.config.engine_url,
                "POST",
                endpoint,
                payload,
                deadline_ms / 1000.0,
                request_id,
                client_sock,
            )
        except ClientGone:
            self.count("cancelled")
            return 499, {"error": "client-closed-request"}
        except EngineTimeout:
            self.count("deadline")
            return 504, {"error": "deadline-exceeded", "deadlineMs": deadline_ms}
        except EngineUnreachable as exc:
            self.count("engine_unreachable")
            return 502, {"error": "backend_error", "reason": f"engine-unreachable:{exc}"}
        if status != 200:
            self.count(f"engine_{status // 100}xx")
            return 502, {"error": "backend_error", "reason": f"engine-http-{status}"}
        try:
            completion = json.loads(raw)
        except ValueError:
            return 502, {"error": "backend_error", "reason": "engine-non-json"}
        try:
            result = adapter.normalize_runtime_response(completion)
            result = self._stamp(result, context["routingReceiptId"] or None)
        except adapter.AdapterRefused as exc:
            self.count("refused_result")
            return 502, {"error": "backend_error", "reasons": exc.reasons}
        result["thinkingMode"] = thinking_mode
        result["stage"] = self.target.stage
        self.count("served")
        return 200, result

    def _stamp(self, result: dict[str, Any], receipt_id: str | None) -> dict[str, Any]:
        """Identity on every response: the VERIFIED digests. With a bundle,
        the CC-35 attribution guard (drift refused); without one, the same
        fields with ``bundleDigest`` null."""
        with self.state.lock:
            artifact = self.state.verified_artifact_digest
            bundle = self.state.verified_bundle_digest
        if artifact is None:
            raise adapter.AdapterRefused(["identity-unverified: static report not applied"])
        if bundle:
            attribution = adapter.RuntimeAttribution(
                model_id=self.target.model_id,
                model_version=self.target.model_version,
                artifact_digest=artifact,
                bundle_digest=bundle,
                deployment_id=self.target.deployment_id,
            )
            return adapter.attribute_response(result, attribution, receipt_id)
        identity = {
            "modelId": self.target.model_id,
            "modelVersion": self.target.model_version,
            "artifactDigest": artifact,
            "bundleDigest": None,
            "deploymentId": self.target.deployment_id,
        }
        for key, expected in identity.items():
            declared = result.get(key)
            if declared not in (None, "") and declared != expected:
                raise adapter.AdapterRefused([f"attribution-drift:{key}"])
        stamped = dict(result)
        stamped.update(identity)
        stamped["attribution"] = {**identity, "routingReceiptId": receipt_id}
        return stamped


def _make_handler(server: IngressServer) -> type[BaseHTTPRequestHandler]:
    config = server.config
    state = server.state

    class Handler(BaseHTTPRequestHandler):
        server_version = "aivo-ingress"
        protocol_version = "HTTP/1.1"

        def log_message(self, format: str, *args: object) -> None:
            """The default access log prints the request line; replaced by
            the bounded JSON line in ``_finish``."""

        # ── responses ─────────────────────────────────────────────────

        def _reply(
            self, status: int, payload: dict[str, Any], *, retry_after: int | None = None
        ) -> None:
            data = json.dumps(payload).encode("utf-8")
            try:
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                self.send_header(
                    REQUEST_ID_HEADER, safe_id(self.headers.get(REQUEST_ID_HEADER, "")) or "-"
                )
                if retry_after is not None:
                    self.send_header("Retry-After", str(retry_after))
                self.end_headers()
                self.wfile.write(data)
            except (BrokenPipeError, ConnectionResetError, OSError):
                server.count("cancelled")
                self.close_connection = True

        def _path(self) -> str:
            return self.path.split("?", 1)[0]

        def _log(self, status: int, started: float) -> None:
            logger.info(
                json.dumps(
                    {
                        "event": "ingress",
                        "method": self.command,
                        "path": self._path(),
                        "status": status,
                        "ms": int((time.monotonic() - started) * 1000),
                        "requestId": safe_id(self.headers.get(REQUEST_ID_HEADER, "")) or "-",
                    }
                )
            )

        # ── GET ───────────────────────────────────────────────────────

        def do_GET(self) -> None:
            started = time.monotonic()
            path = self._path()
            if path == "/ping":
                self._reply(200, {"status": "ok", "ingressVersion": INGRESS_VERSION})
                return
            if path != "/healthz":
                server.count("refused_path")
                self._reply(404, {"error": "not_found"})
                self._log(404, started)
                return
            if not (server.authorized(self.headers) or server.is_verification(self.headers)):
                server.count("unauthorized")
                self._reply(401, {"error": "unauthorized"})
                self._log(401, started)
                return
            status, dto = server.healthz()
            self._reply(status, dto, retry_after=5 if status != 200 else None)
            self._log(status, started)

        # ── POST ──────────────────────────────────────────────────────

        def do_POST(self) -> None:
            started = time.monotonic()
            if self._path() != "/invoke":
                server.count("refused_path")
                self._reply(404, {"error": "not_found"})
                self._log(404, started)
                return
            verification = server.is_verification(self.headers)
            if not server.authorized(self.headers):
                server.count("unauthorized")
                self.close_connection = True
                self._reply(401, {"error": "unauthorized"})
                self._log(401, started)
                return
            if server.is_draining():
                server.count("refused_draining")
                self._reply(503, {"error": "draining"}, retry_after=30)
                self._log(503, started)
                return
            if not state.ready and not verification:
                server.count("refused_not_ready")
                blockers = [
                    c["step"]
                    for c in state.checks
                    if c.get("result") not in ("pass", "not_applicable")
                ]
                self._reply(503, {"error": "not-ready", "blockers": blockers[:20]}, retry_after=10)
                self._log(503, started)
                return
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0 or length > config.max_body_bytes:
                server.count("refused_body_size")
                self.close_connection = True
                self._reply(413, {"error": "body-size"})
                self._log(413, started)
                return
            raw = self.rfile.read(length)
            try:
                body = json.loads(raw)
            except ValueError:
                self._reply(400, {"error": "invalid_json"})
                self._log(400, started)
                return
            if not isinstance(body, dict):
                self._reply(400, {"error": "invalid_json", "reason": "body must be an object"})
                self._log(400, started)
                return
            self._bounded(body, started)

        def _bounded(self, body: dict[str, Any], started: float) -> None:
            if not server._queue_slots.acquire(blocking=False):
                server.count("refused_queue_full")
                self._reply(503, {"error": "queue-full"}, retry_after=2)
                self._log(503, started)
                return
            with state.lock:
                state.queued += 1
            try:
                admitted = server._concurrency.acquire(timeout=config.max_queue_wait_seconds)
            finally:
                with state.lock:
                    state.queued -= 1
                server._queue_slots.release()
            if not admitted:
                server.count("refused_queue_wait")
                self._reply(503, {"error": "queue-wait"}, retry_after=5)
                self._log(503, started)
                return
            with state.lock:
                state.inflight += 1
            try:
                status, payload = server.invoke(body, self.headers, self.connection)
                if status == 499:
                    self.close_connection = True
                else:
                    self._reply(status, payload, retry_after=5 if status == 503 else None)
                self._log(status, started)
            finally:
                with state.lock:
                    state.inflight -= 1
                server._concurrency.release()

    return Handler


# ═══════════════════════════════════════════════════════════════════════
# CLI
# ═══════════════════════════════════════════════════════════════════════


def _wait_for_engine(server: IngressServer, seconds: float, stop: SignalSafeStop) -> bool:
    deadline = time.monotonic() + seconds
    while not stop.is_set():
        engine = server.engine_state(max_age_seconds=0.0)
        if engine["reachable"] and engine["servedModelListed"]:
            return True
        if time.monotonic() >= deadline:
            return False
        stop.wait(1.0)
    return False


def _live_verify_loop(
    server: IngressServer, args: argparse.Namespace, stop: SignalSafeStop
) -> None:
    """Background: wait for the engine, bind the static report, run the live
    phase until it passes (retrying with a bounded period), write the
    merged report next to the static one."""
    static_path = Path(args.static_report or (Path(args.run_dir) / STATIC_REPORT_FILE))
    while not stop.is_set():
        if not _wait_for_engine(server, args.engine_wait_seconds, stop):
            with server.state.lock:
                server.state.checks = [
                    {
                        "step": "engine_reachable",
                        "result": "fail",
                        "detail": "engine not reachable or served name not listed",
                    }
                ]
            logger.info(json.dumps({"event": "live-verify", "outcome": "engine-not-ready"}))
            stop.wait(args.live_retry_seconds)
            continue
        try:
            static = sv.StartupReport.from_dict(json.loads(static_path.read_text(encoding="utf-8")))
        except (OSError, ValueError) as exc:
            with server.state.lock:
                server.state.checks = [
                    {
                        "step": "static_report",
                        "result": "fail",
                        "detail": f"static report unreadable: {type(exc).__name__}",
                    }
                ]
            logger.info(json.dumps({"event": "live-verify", "outcome": "static-report-unreadable"}))
            stop.wait(args.live_retry_seconds)
            continue
        problems = server.apply_static_report(static)
        if problems:
            logger.info(
                json.dumps(
                    {
                        "event": "live-verify",
                        "outcome": "static-report-refused",
                        "problems": problems,
                    }
                )
            )
            stop.wait(args.live_retry_seconds)
            continue
        report = server.run_live_verification(
            snapshot_dir=args.snapshot_dir,
            snapshot_document_path=args.snapshot_document,
            bundle_dir=args.bundle_dir,
            revocation_list_path=args.revocation_list,
            egress_hosts=tuple(h.strip() for h in args.egress_probe_hosts.split(",") if h.strip()),
            canary_host=args.canary_host or None,
            smoke_inputs_path=args.smoke_inputs or None,
            smoke_timeout_seconds=args.smoke_timeout_seconds,
        )
        try:
            out = Path(args.run_dir) / LIVE_REPORT_FILE
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_text(
                json.dumps(report.to_dict(), indent=2, sort_keys=True) + "\n", encoding="utf-8"
            )
        except OSError as exc:
            logger.info(
                json.dumps({"event": "live-report-write-error", "error": type(exc).__name__})
            )
        if report.ready:
            logger.info(json.dumps({"event": "live-verify", "outcome": "ready"}))
            return
        logger.info(
            json.dumps(
                {
                    "event": "live-verify",
                    "outcome": "not-ready",
                    "blockers": [b.split(":", 1)[0] for b in report.blockers()],
                    "retryInSeconds": args.live_retry_seconds,
                }
            )
        )
        stop.wait(args.live_retry_seconds)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    add_release_target_arguments(parser)
    parser.add_argument(
        "--bind", default="", help="HOST:PORT (default 0.0.0.0:<endpoint.ingressPort>)"
    )
    parser.add_argument("--engine-url", default="http://127.0.0.1:8000", help="the loopback vLLM")
    parser.add_argument(
        "--replica",
        default=os.environ.get("AIVO_REPLICA_NAME", ""),
        help="replica name (must equal the static phase's --replica)",
    )
    parser.add_argument("--run-dir", default=DEFAULT_RUN_DIR)
    parser.add_argument("--snapshot-dir", default="/models/current")
    parser.add_argument("--snapshot-document", default="/etc/aivo/snapshot.approved.json")
    parser.add_argument("--bundle-dir", default="")
    parser.add_argument("--revocation-list", default="")
    parser.add_argument(
        "--auth-env",
        default="",
        help="NAME of the env var holding the token(s); default endpoint.authRef",
    )
    parser.add_argument("--allow-unauthenticated-loopback", action="store_true")
    parser.add_argument("--tls-cert-file", default="")
    parser.add_argument("--tls-key-file", default="")
    parser.add_argument("--tls-client-ca-file", default="")
    parser.add_argument(
        "--live-verify",
        action="store_true",
        help="run the live startup phase in-process before flipping ready",
    )
    parser.add_argument(
        "--static-report",
        default="",
        help="the static phase's report file (default <run-dir>/startup-static.json)",
    )
    parser.add_argument("--engine-wait-seconds", type=float, default=900.0)
    parser.add_argument("--live-retry-seconds", type=float, default=60.0)
    parser.add_argument("--egress-probe-hosts", default=",".join(smoke.DEFAULT_EGRESS_PROBE_HOSTS))
    parser.add_argument("--canary-host", default="")
    parser.add_argument("--smoke-inputs", default="")
    parser.add_argument("--smoke-timeout-seconds", type=float, default=60.0)
    parser.add_argument("--max-concurrency", type=int, default=32)
    parser.add_argument("--max-queue-depth", type=int, default=64)
    parser.add_argument("--max-queue-wait-seconds", type=float, default=30.0)
    parser.add_argument("--max-body-bytes", type=int, default=32 * 1024 * 1024)
    parser.add_argument("--default-deadline-ms", type=int, default=120_000)
    parser.add_argument(
        "--launched-dtype",
        default="",
        help="what the supervisor started vLLM with (reported, never asserted)",
    )
    return parser


def config_from_args(
    args: argparse.Namespace, target: ReleaseTarget, env: dict[str, str]
) -> IngressConfig:
    host, port = "0.0.0.0", target.ingress_port
    if args.bind:
        raw_host, _sep, raw_port = args.bind.rpartition(":")
        if not raw_port.isdigit():
            raise ReleaseTargetError([f"bind-malformed:{args.bind}"])
        host, port = (raw_host or "0.0.0.0"), int(raw_port)
    tokens = resolve_tokens(env, args.auth_env or target.auth_ref)
    prefix = target.tls_ref or DEFAULT_TLS_ENV_PREFIX
    return IngressConfig(
        bind_host=host,
        bind_port=port,
        engine_url=args.engine_url,
        tokens=tokens,
        allow_unauthenticated_loopback=args.allow_unauthenticated_loopback,
        tls_cert_file=args.tls_cert_file or env.get(f"{prefix}_CERT_FILE", ""),
        tls_key_file=args.tls_key_file or env.get(f"{prefix}_KEY_FILE", ""),
        tls_client_ca_file=args.tls_client_ca_file or env.get(f"{prefix}_CLIENT_CA_FILE", ""),
        max_concurrency=args.max_concurrency,
        max_queue_depth=args.max_queue_depth,
        max_queue_wait_seconds=args.max_queue_wait_seconds,
        max_body_bytes=args.max_body_bytes,
        default_deadline_ms=args.default_deadline_ms,
        run_dir=args.run_dir,
    )


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    args = build_parser().parse_args(argv)
    env = dict(os.environ)
    try:
        target = release_target_from_args(args)
        config = config_from_args(args, target, env)
        server = IngressServer(target, config, replica_name=args.replica)
    except ReleaseTargetError as exc:
        logger.error(json.dumps({"event": "refusing-to-start", "issues": exc.issues}))
        return 2
    except OSError as exc:
        logger.error(
            json.dumps({"event": "refusing-to-start", "issues": [f"bind:{type(exc).__name__}"]})
        )
        return 2
    server.state.launched_dtype = args.launched_dtype
    server.state.launched_quantization = target.bounds.get("AIVO_QUANTIZATION", "")
    stop = SignalSafeStop()

    def _on_signal(_signum: int, _frame: Any) -> None:
        stop.set()

    signal.signal(signal.SIGTERM, _on_signal)
    signal.signal(signal.SIGINT, _on_signal)
    if args.live_verify:
        threading.Thread(target=_live_verify_loop, args=(server, args, stop), daemon=True).start()
    else:
        logger.info(
            json.dumps({"event": "live-verify", "outcome": "disabled: readiness stays withheld"})
        )
    server.start()
    try:
        while not stop.is_set():
            stop.wait(0.5)
            if server.is_draining() and not server.state.draining:
                server.mark_draining()
    except KeyboardInterrupt:
        pass
    finally:
        stop.set()
        server.stop()
    return 0


if __name__ == "__main__":
    sys.exit(main())
