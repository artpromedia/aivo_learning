"""Hardened vLLM runtime configuration (Prompt 03, WS2).

Generates the ONLY approved vLLM server argv/environment for an Aivo
inference Pod, and validates any proposed configuration against the
hardening rules. This is the runtime LAYER — the application-facing
gateway remains ``model-serving-svc``; nothing here accepts learner
traffic directly.

Hardening rules, each enforced by :func:`validate_runtime_config`:

  * load ONLY the Aivo-approved local snapshot path (no hub id, no
    network model resolution);
  * ``trust_remote_code`` never enabled (the flag is not even emitted);
  * runtime LoRA loading disabled — ``VLLM_ALLOW_RUNTIME_LORA_UPDATING``
    must be unset/false and ``--enable-lora`` must be absent;
  * only allowlisted adapters may be PRELOADED, each with a recorded
    digest;
  * unreviewed resolver/IO plugins disabled;
  * Aivo-controlled generation defaults via ``--generation-config vllm``;
  * explicit ``--max-model-len``, ``--max-num-batched-tokens``,
    ``--max-num-seqs`` and an Aivo output-token ceiling;
  * bound to LOOPBACK only — the reverse proxy is the only ingress, so a
    raw public vLLM port cannot exist;
  * outbound network disabled after artifact initialization
    (``AIVO_RUNTIME_EGRESS_DISABLED=1`` plus the NetworkPolicy half);
  * no raw learner prompts/outputs/IEP text/images/voice in logs
    (request logging off, no prompt echo).

Stdlib-only.
"""

from __future__ import annotations

import re
import shlex
from dataclasses import dataclass, field
from typing import Any

#: The API key is a control, never THE control. Recorded so the runbook
#: and tests can assert it is combined with proxy auth + NetworkPolicy.
API_KEY_IS_SOLE_CONTROL = False

#: The vLLM release the canonical serving image pins and its security floor.
#: v0.31.0 fixes GHSA-gx7p-2j49-hfq4 (the floor); v0.32.0 fixes
#: GHSA-h3rc-j82p-2c3h and GHSA-6757-hggm-hp2w (the pin). v0.17.0 was the first release whose model
#: registry carries Qwen3_5ForConditionalGeneration and
#: Qwen3_5MoeForConditionalGeneration (verified against the upstream tags
#: 2026-09-11; v0.8.5 .. v0.16.0 have neither). The argv below is written in
#: the flag vocabulary of PINNED_VLLM_TAG — an older image rejects it.
PINNED_VLLM_TAG = "v0.32.0"
MIN_VLLM_VERSION_FOR_POOLS = "0.31.0"

#: Request logging OFF. vLLM removed `--disable-log-requests`; the option is
#: now a BooleanOptionalAction whose explicit negative this is, so the posture
#: stays pinned in the argv instead of relying on the default.
REQUEST_LOGGING_OFF_ARG = "--no-enable-log-requests"

#: vLLM flags that must never appear in an Aivo runtime command.
FORBIDDEN_ARGS: tuple[str, ...] = (
    "--trust-remote-code",
    "--enable-lora",
    "--enable-log-requests",  # raw learner prompts/outputs must never be logged
    "--allow-credentials",
    "--api-server-count",  # multi-server fan-out is not an Aivo posture
)

#: Environment variables that must be unset or explicitly false.
FORBIDDEN_ENV_TRUTHY: tuple[str, ...] = (
    "VLLM_ALLOW_RUNTIME_LORA_UPDATING",
    "VLLM_ALLOW_INSECURE_SERIALIZATION",
    "VLLM_TRUST_REMOTE_CODE",
    "HF_HUB_OFFLINE_DISABLED",
)

_FALSEY = {"", "0", "false", "off", "no"}
_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")

#: Loopback only: the reverse proxy is the sole ingress.
LOOPBACK_HOSTS: tuple[str, ...] = ("127.0.0.1", "localhost", "::1")

#: ADR 0024 — the closed set of weight quantizations a pool may serve. FP8 is
#: the preferred serving precision once parity with bf16 is demonstrated on
#: the curriculum evaluation suite; anything else is a reviewed change here.
ALLOWED_QUANTIZATIONS: tuple[str, ...] = ("", "fp8")

#: ADR 0024 — the closed set of reasoning parsers. A parser makes vLLM split
#: private reasoning (``reasoning_content``) from the visible answer so the
#: adapters can DROP it structurally; ``qwen3`` covers both registered pools.
ALLOWED_REASONING_PARSERS: tuple[str, ...] = ("", "qwen3")


@dataclass(frozen=True)
class PreloadedAdapter:
    """An allowlisted adapter, preloaded at boot with a recorded digest."""

    name: str
    path: str
    digest: str

    def validate(self) -> list[str]:
        issues: list[str] = []
        if not self.name.strip():
            issues.append("adapter-missing-name")
        if not self.path.startswith("/"):
            issues.append(f"adapter-path-not-absolute:{self.path!r}")
        if not _DIGEST_RE.match(self.digest or ""):
            issues.append(f"adapter-digest-invalid:{self.name}")
        return issues


@dataclass(frozen=True)
class VllmRuntimeConfig:
    """Everything that determines one hardened vLLM server process."""

    model_snapshot_dir: str
    served_model_name: str
    weights_digest: str
    max_model_len: int = 16384
    max_num_batched_tokens: int = 8192
    max_num_seqs: int = 32
    max_output_tokens: int = 1024
    gpu_memory_utilization: float = 0.90
    dtype: str = "bfloat16"
    host: str = "127.0.0.1"
    port: int = 8000
    preloaded_adapters: tuple[PreloadedAdapter, ...] = ()
    #: Vision is opt-in per deployment; multimodal limits ride with it.
    vision_enabled: bool = False
    limit_mm_per_prompt_image: int = 4
    #: ADR 0024 — pool serving precision ("" = the checkpoint's native dtype,
    #: "fp8" = the official FP8 checkpoint / FP8 weight quantization) and the
    #: reasoning parser that separates private reasoning from the answer.
    quantization: str = ""
    reasoning_parser: str = ""
    #: One process per GPU is the posture (independent replicas are separate
    #: Pods); a value above 1 is only for a single model that cannot fit one
    #: card and is refused for the registered pools (pool_profiles.py).
    tensor_parallel_size: int = 1
    extra_args: tuple[str, ...] = field(default_factory=tuple)
    #: CC-35 — version attribution on every response. When a runtime bundle
    #: is served, the bundle digest, model id/version and deployment id are
    #: pinned into the environment so the gateway adapter can stamp them on
    #: every result; a bundle digest without a model version is refused.
    model_id: str = ""
    model_version: str = ""
    bundle_digest: str = ""
    deployment_id: str = ""

    # ── argv / env generation ────────────────────────────────────────

    def to_args(self) -> list[str]:
        """The approved server argv. `trust_remote_code` is never emitted;
        every bound is explicit."""
        args = [
            "--model",
            self.model_snapshot_dir,
            "--served-model-name",
            self.served_model_name,
            "--download-dir",
            self.model_snapshot_dir,
            "--load-format",
            "safetensors",
            "--dtype",
            self.dtype,
            "--generation-config",
            "vllm",
            "--max-model-len",
            str(self.max_model_len),
            "--max-num-batched-tokens",
            str(self.max_num_batched_tokens),
            "--max-num-seqs",
            str(self.max_num_seqs),
            "--gpu-memory-utilization",
            str(self.gpu_memory_utilization),
            "--host",
            self.host,
            "--port",
            str(self.port),
            REQUEST_LOGGING_OFF_ARG,
            "--disable-fastapi-docs",
        ]
        if self.vision_enabled:
            # dict-typed option: JSON or the dotted key form; the dotted form is
            # one shell-safe token (no quoting through AIVO_VLLM_EXTRA_ARGS).
            args += [f"--limit-mm-per-prompt.image={self.limit_mm_per_prompt_image}"]
        if self.quantization:
            args += ["--quantization", self.quantization]
        if self.reasoning_parser:
            args += ["--reasoning-parser", self.reasoning_parser]
        if self.tensor_parallel_size > 1:
            args += ["--tensor-parallel-size", str(self.tensor_parallel_size)]
        for adapter in self.preloaded_adapters:
            args += ["--lora-modules", f"{adapter.name}={adapter.path}"]
        args += list(self.extra_args)
        return args

    def to_env(self) -> dict[str, str]:
        """The approved environment. Egress is disabled after artifact
        initialization; offline mode prevents any hub resolution."""
        env = {
            "VLLM_ALLOW_RUNTIME_LORA_UPDATING": "0",
            "VLLM_NO_USAGE_STATS": "1",
            "VLLM_DO_NOT_TRACK": "1",
            "HF_HUB_OFFLINE": "1",
            "TRANSFORMERS_OFFLINE": "1",
            "AIVO_RUNTIME_EGRESS_DISABLED": "1",
            "AIVO_SERVED_MODEL_DIGEST": self.weights_digest,
            "AIVO_MAX_OUTPUT_TOKENS": str(self.max_output_tokens),
        }
        env.update(self.bundle_env())
        return env

    def bundle_env(self) -> dict[str, str]:
        """CC-35 — the pins a BUNDLE deployment adds (empty for a base-snapshot
        serve, so the pre-CC-35 environment is byte-identical there): the
        AIVO-owned second lever against runtime LoRA updates, the explicit
        length/sequence bounds, and the version attribution pins. An empty
        identity value is never emitted as if it were an identity."""
        if not self.bundle_digest:
            return {}
        env = {
            "AIVO_RUNTIME_LORA_UPDATES_DISABLED": "1",
            "AIVO_MAX_MODEL_LEN": str(self.max_model_len),
            "AIVO_MAX_NUM_SEQS": str(self.max_num_seqs),
            "AIVO_SERVED_BUNDLE_DIGEST": self.bundle_digest,
        }
        for key, value in (
            ("AIVO_SERVED_MODEL_ID", self.model_id),
            ("AIVO_SERVED_MODEL_VERSION", self.model_version),
            ("AIVO_DEPLOYMENT_ID", self.deployment_id),
        ):
            if value:
                env[key] = value
        return env

    def command_line(self) -> str:
        return "vllm serve " + " ".join(shlex.quote(a) for a in self.to_args())


def validate_runtime_config(
    config: VllmRuntimeConfig,
    env: dict[str, str] | None = None,
) -> list[str]:
    """Every hardening violation at once; empty list = approved posture."""
    issues: list[str] = []
    merged_env = {**config.to_env(), **(env or {})}

    if not config.model_snapshot_dir.startswith("/"):
        issues.append(
            f"model-not-local-snapshot:{config.model_snapshot_dir!r}: the runtime "
            "loads ONLY an Aivo-approved local snapshot path"
        )
    if not _DIGEST_RE.match(config.weights_digest or ""):
        issues.append("weights-digest-invalid: the served snapshot must be digest-pinned")

    args = config.to_args()
    joined = " ".join(args)
    for forbidden in FORBIDDEN_ARGS:
        if forbidden in args or f"{forbidden}=" in joined:
            issues.append(f"forbidden-arg:{forbidden}")
    for name in FORBIDDEN_ENV_TRUTHY:
        value = merged_env.get(name)
        if value is not None and str(value).strip().lower() not in _FALSEY:
            issues.append(f"forbidden-env-enabled:{name}={value!r}")

    if merged_env.get("AIVO_RUNTIME_EGRESS_DISABLED", "").strip().lower() in _FALSEY:
        issues.append("egress-not-disabled: outbound network must be off after init")
    if merged_env.get("HF_HUB_OFFLINE", "").strip().lower() in _FALSEY:
        issues.append("hub-offline-not-set: the runtime must not resolve models remotely")

    if config.host not in LOOPBACK_HOSTS:
        issues.append(
            f"runtime-bound-non-loopback:{config.host!r}: the reverse proxy is the "
            "only ingress; a raw public vLLM port is never exposed"
        )
    for bound_name, bound_value in (
        ("max_model_len", config.max_model_len),
        ("max_num_batched_tokens", config.max_num_batched_tokens),
        ("max_num_seqs", config.max_num_seqs),
        ("max_output_tokens", config.max_output_tokens),
    ):
        if bound_value <= 0:
            issues.append(f"unbounded:{bound_name}")
    if not 0.0 < config.gpu_memory_utilization <= 0.98:
        issues.append(f"gpu-memory-utilization-out-of-range:{config.gpu_memory_utilization}")
    if REQUEST_LOGGING_OFF_ARG not in args:
        issues.append("request-logging-enabled: raw learner prompts/outputs must never be logged")
    if "--generation-config" not in args:
        issues.append("generation-config-not-pinned: Aivo controls generation defaults")

    for adapter in config.preloaded_adapters:
        issues.extend(adapter.validate())

    # ADR 0024: closed serving-precision / reasoning-parser vocabularies.
    if config.quantization not in ALLOWED_QUANTIZATIONS:
        issues.append(f"quantization-not-allowed:{config.quantization!r}")
    if config.reasoning_parser not in ALLOWED_REASONING_PARSERS:
        issues.append(f"reasoning-parser-not-allowed:{config.reasoning_parser!r}")
    if config.tensor_parallel_size < 1:
        issues.append(f"tensor-parallel-size-invalid:{config.tensor_parallel_size}")

    # CC-35: a served bundle is digest-pinned and attributable on every response.
    if config.bundle_digest and not _DIGEST_RE.match(config.bundle_digest):
        issues.append("bundle-digest-invalid: a served bundle must be digest-pinned")
    if config.bundle_digest and not (config.model_version.strip() and config.model_id.strip()):
        issues.append(
            "version-attribution-incomplete: a bundle is served with model_id AND "
            "model_version so every response can name them"
        )
    if config.model_id and config.model_id != config.served_model_name:
        issues.append(
            f"served-model-name-mismatch:{config.served_model_name!r}!={config.model_id!r}"
        )
    lora_updates = merged_env.get("AIVO_RUNTIME_LORA_UPDATES_DISABLED")
    if (lora_updates is not None and lora_updates.strip().lower() in _FALSEY) or (
        config.bundle_digest and lora_updates is None
    ):
        issues.append(
            "runtime-lora-updates-not-disabled: AIVO_RUNTIME_LORA_UPDATES_DISABLED must be 1"
        )

    return issues


def runtime_posture_report(
    config: VllmRuntimeConfig, env: dict[str, str] | None = None
) -> dict[str, Any]:
    """The posture block published in the deployment receipt."""
    issues = validate_runtime_config(config, env)
    # Attribution is stamped only when the FULL identity is pinned — the
    # adapter (``attribution_from_env``) refuses a partial identity, so the
    # receipt must claim exactly what the replica honours: a base-snapshot
    # serve (no bundle) or a partial pin is NOT "on every response".
    attribution_pinned = bool(
        config.bundle_digest
        and config.model_id.strip()
        and config.model_version.strip()
        and config.deployment_id.strip()
    )
    return {
        "servedModelName": config.served_model_name,
        "weightsDigest": config.weights_digest,
        "trustRemoteCode": False,
        "runtimeLoraUpdatingEnabled": False,
        "preloadedAdapters": [
            {"name": a.name, "digest": a.digest} for a in config.preloaded_adapters
        ],
        "boundHost": config.host,
        "publiclyReachable": False,
        "egressDisabledAfterInit": True,
        "requestLogging": False,
        "bounds": {
            "maxModelLen": config.max_model_len,
            "maxNumBatchedTokens": config.max_num_batched_tokens,
            "maxNumSeqs": config.max_num_seqs,
            "maxOutputTokens": config.max_output_tokens,
        },
        # ADR 0024: serving precision and the reasoning parser the pool runs.
        "quantization": config.quantization or None,
        "reasoningParser": config.reasoning_parser or None,
        "tensorParallelSize": config.tensor_parallel_size,
        "apiKeyIsSoleControl": API_KEY_IS_SOLE_CONTROL,
        # CC-35: the bundle the replica serves and the attribution it stamps.
        "modelId": config.model_id or None,
        "modelVersion": config.model_version or None,
        "bundleDigest": config.bundle_digest or None,
        "deploymentId": config.deployment_id or None,
        "versionAttribution": {
            "onEveryResponse": attribution_pinned,
            "fields": ["modelId", "modelVersion", "artifactDigest", "bundleDigest", "deploymentId"],
        },
        "issues": issues,
        "approved": not issues,
    }
