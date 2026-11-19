"""Preflight for a REAL adapter training run (CC-30).

``run_qlora`` already refuses a real run without release authority, a
released dataset receipt and an ``approved_for_adaptation`` state on the
config. Those are CLAIMS on a config object. Preflight verifies the
EVIDENCE behind every claim, and every pin the run must be reproducible
from, and refuses real execution unless ALL of it holds:

  * CC-02/CC-03  the Pod qualification bundle is a signed ``PASS`` measured
                 on a real Pod (``hostRole == pod``);
  * CC-04        the evaluation suite pinned for the post-run gate resolves
                 to the pinned digest and the generation adapter self-tests;
  * CC-28        the SFT dataset comes from a SIGNED, ``released`` release
                 receipt of the ``aivo_educore_sft`` family (never a
                 reference / evaluation / interaction family), whose manifest
                 carries the pinned dataset digest, plus the signed dataset
                 receipt the config binds;
  * CC-29        the base snapshot passes ``training_admission`` (the full
                 four-reviewer ladder to ``approved_for_adaptation``, a
                 registry record that is not rejected) and its weights /
                 tokenizer digests are the pinned ones; the model is in
                 ``APPROVED_BASE_MODELS``;
  * pins         base snapshot, dataset release, tokenizer, code SHA,
                 container digest, CUDA / PyTorch / dependency versions,
                 seed, hyperparameters, prompt / schema versions and the
                 release-authority principal — each present AND agreeing
                 with what this host actually is;
  * authority    a signed release-authority document bound to THIS config
                 digest, by a human principal (never a tool identity);
  * policy       no per-learner / tenant / school / district dimension
                 anywhere in the run's configuration;
  * GPU          a CUDA device.

Every check is one of PASS / FAIL / HOLD / BLOCKED_REAL_ENV with a precise
reason; ``may_execute`` is True only when every check is PASS. A missing
prerequisite is HOLD (someone must produce it), an environment fact this
host cannot supply is BLOCKED_REAL_ENV, and a contradiction (tamper, wrong
family, digest drift) is FAIL. The report is what the run receipt embeds.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import UTC, datetime
from importlib import metadata as importlib_metadata
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.approvals import is_tool_identity
from aivo_ml.acquisition.receipts import verify_document_signature
from aivo_ml.acquisition.service import acquiring_build_sha, acquiring_container_digest
from aivo_ml.receipts import SigningKeyring, keyring_from_env
from aivo_ml.training.config import APPROVED_BASE_MODELS

PREFLIGHT_KIND = "adapter-preflight-report/1"
CHECK_STATUSES: tuple[str, ...] = ("PASS", "FAIL", "HOLD", "BLOCKED_REAL_ENV")

#: The release family the SFT adapter may train on. Reference, evaluation,
#: KT/policy and interaction-research families are NOT training data.
SFT_RELEASE_FAMILY = "aivo_educore_sft"
RELEASE_RECEIPT_KIND = "aivo.release-receipt/1"
POD_QUALIFICATION_KIND = "runpod-pod-qualification-summary"
AMD_HOST_QUALIFICATION_KIND = "amd-host-qualification-summary"
ACCELERATOR_VENDORS: tuple[str, ...] = ("nvidia", "amd")
RELEASE_AUTHORITY_KIND = "adapter-release-authority/1"

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_SHA_RE = re.compile(r"^[0-9a-f]{40}$")

#: Every pin a real run must carry, and who resolves it when it is null.
#:   environment — read from the qualified Pod (BLOCKED_REAL_ENV here);
#:   process     — produced by another mission / a human (HOLD here).
PIN_RESOLUTION: dict[str, str] = {
    "baseSnapshotDigest": "process",
    "baseModelRef": "process",
    "datasetReleaseId": "process",
    "datasetManifestDigest": "process",
    "tokenizerDigest": "process",
    "codeSha": "environment",
    "containerDigest": "environment",
    "cudaVersion": "environment",
    "torchVersion": "environment",
    "dependencies": "process",
    "seed": "process",
    "hyperparametersDigest": "process",
    "promptVersion": "process",
    "schemaVersion": "process",
    "releaseAuthorityPrincipal": "process",
    "evalSuiteVersion": "process",
    "evalSuiteDigest": "process",
}
PIN_FIELDS: tuple[str, ...] = tuple(PIN_RESOLUTION)


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _canonical(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def digest_of(payload: Any) -> str:
    return "sha256:" + hashlib.sha256(_canonical(payload).encode("utf-8")).hexdigest()


def _norm_digest(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    text = value.strip().lower()
    if re.fullmatch(r"[0-9a-f]{64}", text):
        text = "sha256:" + text
    return text if _DIGEST_RE.match(text) else None


@dataclass(frozen=True)
class RunPins:
    """Everything a run must be reproducible from. ``None`` = unresolved."""

    base_snapshot_digest: str | None = None
    base_model_ref: str | None = None
    dataset_release_id: str | None = None
    dataset_manifest_digest: str | None = None
    tokenizer_digest: str | None = None
    code_sha: str | None = None
    container_digest: str | None = None
    cuda_version: str | None = None
    torch_version: str | None = None
    dependencies: dict[str, str] | None = None
    seed: int | None = None
    hyperparameters_digest: str | None = None
    prompt_version: str | None = None
    schema_version: str | None = None
    release_authority_principal: str | None = None
    eval_suite_version: str | None = None
    eval_suite_digest: str | None = None
    #: Optional vendor selector (None defaults to NVIDIA/CUDA for backward compatibility).
    accelerator_vendor: str | None = None
    #: Optional ROCm/HIP runtime version pin used when accelerator_vendor == "amd".
    hip_version: str | None = None

    def target_vendor(self) -> str:
        if self.accelerator_vendor is not None:
            return self.accelerator_vendor.strip().lower()
        if self.hip_version is not None and self.cuda_version is None:
            return "amd"
        return "nvidia"

    def to_dict(self) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "baseSnapshotDigest": self.base_snapshot_digest,
            "baseModelRef": self.base_model_ref,
            "datasetReleaseId": self.dataset_release_id,
            "datasetManifestDigest": self.dataset_manifest_digest,
            "tokenizerDigest": self.tokenizer_digest,
            "codeSha": self.code_sha,
            "containerDigest": self.container_digest,
            "cudaVersion": self.cuda_version,
            "torchVersion": self.torch_version,
            "dependencies": dict(self.dependencies) if self.dependencies is not None else None,
            "seed": self.seed,
            "hyperparametersDigest": self.hyperparameters_digest,
            "promptVersion": self.prompt_version,
            "schemaVersion": self.schema_version,
            "releaseAuthorityPrincipal": self.release_authority_principal,
            "evalSuiteVersion": self.eval_suite_version,
            "evalSuiteDigest": self.eval_suite_digest,
        }
        if self.accelerator_vendor is not None or self.hip_version is not None:
            payload["acceleratorVendor"] = self.target_vendor()
            payload["hipVersion"] = self.hip_version
        return payload

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> RunPins:
        deps = raw.get("dependencies")
        seed = raw.get("seed")
        return cls(
            base_snapshot_digest=raw.get("baseSnapshotDigest"),
            base_model_ref=raw.get("baseModelRef"),
            dataset_release_id=raw.get("datasetReleaseId"),
            dataset_manifest_digest=raw.get("datasetManifestDigest"),
            tokenizer_digest=raw.get("tokenizerDigest"),
            code_sha=raw.get("codeSha"),
            container_digest=raw.get("containerDigest"),
            cuda_version=raw.get("cudaVersion"),
            torch_version=raw.get("torchVersion"),
            dependencies={str(k): str(v) for k, v in deps.items()}
            if isinstance(deps, Mapping)
            else None,
            seed=int(seed) if seed is not None else None,
            hyperparameters_digest=raw.get("hyperparametersDigest"),
            prompt_version=raw.get("promptVersion"),
            schema_version=raw.get("schemaVersion"),
            release_authority_principal=raw.get("releaseAuthorityPrincipal"),
            eval_suite_version=raw.get("evalSuiteVersion"),
            eval_suite_digest=raw.get("evalSuiteDigest"),
            accelerator_vendor=raw.get("acceleratorVendor"),
            hip_version=raw.get("hipVersion"),
        )

    def digest(self) -> str:
        return digest_of(self.to_dict())

    def unresolved(self) -> list[str]:
        data = self.to_dict()
        vendor = self.target_vendor()
        missing: list[str] = []
        for name, value in data.items():
            # On AMD ROCm/HIP hosts, hipVersion replaces cudaVersion as the runtime pin.
            if vendor == "amd" and name == "cudaVersion":
                continue
            if vendor == "nvidia" and name == "hipVersion":
                continue
            if value in (None, "", {}):
                missing.append(name)
        return missing

    def shape_issues(self) -> list[str]:
        """Pins that ARE present but malformed."""
        issues: list[str] = []
        for name in (
            "baseSnapshotDigest",
            "datasetManifestDigest",
            "tokenizerDigest",
            "hyperparametersDigest",
            "evalSuiteDigest",
        ):
            value = self.to_dict()[name]
            if value is not None and _norm_digest(value) is None:
                issues.append(f"pin-malformed:{name}")
        if self.code_sha is not None and not _SHA_RE.match(self.code_sha):
            issues.append("pin-malformed:codeSha")
        if self.container_digest is not None and _norm_digest(self.container_digest) is None:
            issues.append("pin-malformed:containerDigest")
        if self.seed is not None and self.seed <= 0:
            issues.append("pin-malformed:seed")
        if self.dependencies is not None and not self.dependencies:
            issues.append("pin-malformed:dependencies")
        if (
            self.accelerator_vendor is not None
            and self.accelerator_vendor.strip().lower() not in ACCELERATOR_VENDORS
        ):
            issues.append(f"pin-malformed:acceleratorVendor:{self.accelerator_vendor!r}")
        return issues


@dataclass(frozen=True)
class EnvironmentProbe:
    """What THIS host actually is. Read once, from the real runtime; tests
    construct one by hand to exercise every branch."""

    torch_version: str | None
    cuda_version: str | None
    cuda_available: bool
    gpu_name: str | None
    git_sha: str
    container_digest: str
    installed: dict[str, str | None]
    hip_version: str | None = None
    rocm_version: str | None = None
    accelerator_vendor: str | None = None
    hip_kernel_self_test_passed: bool | None = None
    usable_gpu_memory_mib: int | None = None

    def resolved_vendor(self) -> str | None:
        if self.accelerator_vendor is not None:
            return self.accelerator_vendor.strip().lower()
        if self.hip_version is not None:
            return "amd"
        if self.cuda_version is not None:
            return "nvidia"
        return None

    @classmethod
    def read(cls, dependency_names: tuple[str, ...] = ()) -> EnvironmentProbe:
        torch_version: str | None = None
        cuda_version: str | None = None
        hip_version: str | None = None
        rocm_version: str | None = None
        accelerator_vendor: str | None = None
        cuda_available = False
        gpu_name: str | None = None
        hip_kernel_ok: bool | None = None
        usable_mem_mib: int | None = None
        try:
            import torch

            torch_version = torch.__version__
            cuda_version = torch.version.cuda
            hip_version = getattr(torch.version, "hip", None)
            if hip_version:
                accelerator_vendor = "amd"
                rocm_version = os.environ.get("ROCM_VERSION") or hip_version.split("-")[0]
            elif cuda_version:
                accelerator_vendor = "nvidia"
            cuda_available = bool(torch.cuda.is_available())
            if cuda_available:
                props = torch.cuda.get_device_properties(0)
                gpu_name = props.name
                usable_mem_mib = int(getattr(props, "total_memory", 0)) // (1024 * 1024) or None
                if accelerator_vendor == "amd":
                    # Execute a minimal real HIP kernel matmul on device 0 to prove
                    # ROCm/HIP kernels actually compile and execute on this host.
                    try:
                        lhs = torch.ones((4, 4), device="cuda:0", dtype=torch.float32)
                        rhs = torch.ones((4, 4), device="cuda:0", dtype=torch.float32)
                        out = torch.matmul(lhs, rhs)
                        torch.cuda.synchronize()
                        hip_kernel_ok = bool(float(out[0, 0].item()) == 4.0)
                    except Exception:
                        hip_kernel_ok = False
        except ImportError:
            pass
        installed: dict[str, str | None] = {}
        for name in dependency_names:
            try:
                installed[name] = importlib_metadata.version(name)
            except importlib_metadata.PackageNotFoundError:
                installed[name] = None
        return cls(
            torch_version=torch_version,
            cuda_version=cuda_version,
            cuda_available=cuda_available,
            gpu_name=gpu_name,
            git_sha=acquiring_build_sha(),
            container_digest=acquiring_container_digest(),
            installed=installed,
            hip_version=hip_version,
            rocm_version=rocm_version,
            accelerator_vendor=accelerator_vendor,
            hip_kernel_self_test_passed=hip_kernel_ok,
            usable_gpu_memory_mib=usable_mem_mib,
        )

    def to_dict(self) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "torchVersion": self.torch_version,
            "cudaVersion": self.cuda_version,
            "cudaAvailable": self.cuda_available,
            "gpuName": self.gpu_name,
            "gitSha": self.git_sha,
            "containerDigest": self.container_digest,
            "installed": dict(self.installed),
        }
        if (
            self.hip_version is not None
            or self.rocm_version is not None
            or self.accelerator_vendor is not None
            or self.hip_kernel_self_test_passed is not None
            or self.usable_gpu_memory_mib is not None
        ):
            payload["acceleratorVendor"] = self.resolved_vendor()
            payload["hipVersion"] = self.hip_version
            payload["rocmVersion"] = self.rocm_version
            payload["hipKernelSelfTestPassed"] = self.hip_kernel_self_test_passed
            payload["usableGpuMemoryMiB"] = self.usable_gpu_memory_mib
        return payload


@dataclass(frozen=True)
class PreflightCheck:
    check: str
    status: str
    reasons: tuple[str, ...] = ()

    def __post_init__(self) -> None:
        if self.status not in CHECK_STATUSES:
            raise ValueError(f"unknown check status {self.status!r}")

    def to_dict(self) -> dict[str, Any]:
        return {"check": self.check, "status": self.status, "reasons": list(self.reasons)}


@dataclass
class PreflightReport:
    checks: list[PreflightCheck]
    pins: RunPins
    environment: EnvironmentProbe
    generated_at: str = field(default_factory=_now)

    @property
    def status(self) -> str:
        statuses = {c.status for c in self.checks}
        if "FAIL" in statuses:
            return "FAIL"
        if "BLOCKED_REAL_ENV" in statuses:
            return "BLOCKED_REAL_ENV"
        if "HOLD" in statuses:
            return "HOLD"
        return "PASS"

    @property
    def may_execute(self) -> bool:
        return bool(self.checks) and all(c.status == "PASS" for c in self.checks)

    def failing(self) -> list[PreflightCheck]:
        return [c for c in self.checks if c.status != "PASS"]

    def reasons(self) -> list[str]:
        return [f"{c.check}:{r}" for c in self.failing() for r in (c.reasons or (c.status,))]

    def to_dict(self) -> dict[str, Any]:
        body = {
            "kind": PREFLIGHT_KIND,
            "status": self.status,
            "mayExecute": self.may_execute,
            "generatedAt": self.generated_at,
            "checks": [c.to_dict() for c in self.checks],
            "pins": self.pins.to_dict(),
            "pinsDigest": self.pins.digest(),
            "environment": self.environment.to_dict(),
        }
        body["digest"] = digest_of(body)
        return body


@dataclass
class PreflightInputs:
    """Everything preflight looks at. ``None`` = not supplied (HOLD)."""

    pins: RunPins
    adapter_config: Mapping[str, Any]
    adapter_config_digest: str
    adapter_name: str
    pod_qualification: Mapping[str, Any] | None = None
    release_receipt: Mapping[str, Any] | None = None
    release_manifest: Mapping[str, Any] | None = None
    dataset_receipt: Mapping[str, Any] | None = None
    snapshot_document: Mapping[str, Any] | None = None
    registry_record: Mapping[str, Any] | None = None
    release_authority: Mapping[str, Any] | None = None
    keyring: SigningKeyring | None = None
    environment: EnvironmentProbe | None = None
    requirements_file: Path | None = None
    #: The experiment plan (``ExperimentPlan.to_dict()``) the loop will run;
    #: None when preflight is run without one (legacy dry run).
    experiment_plan: Mapping[str, Any] | None = None
    #: C06: the immutable campaign request (``ImmutableCampaignRequest.to_dict()``)
    #: the release authority is signed over; None = not resolved (HOLD).
    campaign_request: Mapping[str, Any] | None = None
    #: C05: the sealed materialization descriptor (``aivo.materialized-inputs/1``)
    #: or, when materialization did not succeed, its redacted report
    #: (``aivo.materialization-report/1``); None = not materialized (HOLD).
    materialization: Mapping[str, Any] | None = None
    #: C06: the closed recipe (``TrainingRecipe.to_dict()``) and its signed
    #: compatibility receipt; None = not pinned / not probed (HOLD).
    recipe: Mapping[str, Any] | None = None
    compatibility_receipt: Mapping[str, Any] | None = None


# ── per-entity policy ──────────────────────────────────────────────────

_TOKEN_RE = re.compile(r"[a-z0-9]+")

#: ``family`` is a per-entity marker (a learner's household) — except as the
#: taxonomy word in ``templateFamily`` / ``skillFamily`` / ``architectureFamily``
#: / ``releaseFamily``. Only these qualifiers exempt it; ``familyId``,
#: ``family-smith`` and a bare ``family`` stay flagged.
PER_ENTITY_TAXONOMY_QUALIFIERS: frozenset[str] = frozenset(
    {"template", "skill", "architecture", "release", "model", "adapter", "dataset", "font"}
)


def find_per_entity_dimensions(payload: Any, path: str = "$") -> list[str]:
    """Every key or string value that carries a per-entity dimension.

    Matching is on TOKENS (``learner_id``, ``learnerId``, ``tenant-acme``,
    ``school``), not raw substrings, so ``focused`` is not flagged for
    ``user`` while ``per-user`` is. Multi-token markers (``parent-id``)
    match as phrases.
    """
    from aivo_ml.training.qlora import PER_ENTITY_MARKERS

    hits: list[str] = []
    single = {m for m in PER_ENTITY_MARKERS if "-" not in m}
    phrases = [tuple(m.split("-")) for m in PER_ENTITY_MARKERS if "-" in m]

    def flag(text: str, where: str) -> None:
        # camelCase boundaries become token boundaries: learnerId -> learner, id
        split = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", "_", text)
        tokens = _TOKEN_RE.findall(split.lower())
        found: set[str] = set()
        for index, word in enumerate(tokens):
            if word not in single:
                continue
            if (
                word == "family"
                and index > 0
                and tokens[index - 1] in PER_ENTITY_TAXONOMY_QUALIFIERS
            ):
                continue
            found.add(word)
        for phrase in phrases:
            n = len(phrase)
            if any(tuple(tokens[i : i + n]) == phrase for i in range(len(tokens) - n + 1)):
                found.add("-".join(phrase))
        for marker in sorted(found):
            hits.append(f"{where}:{marker}")

    if isinstance(payload, Mapping):
        for key, value in payload.items():
            here = f"{path}.{key}"
            flag(str(key), here)
            hits.extend(find_per_entity_dimensions(value, here))
    elif isinstance(payload, list | tuple):
        for index, value in enumerate(payload):
            hits.extend(find_per_entity_dimensions(value, f"{path}[{index}]"))
    elif isinstance(payload, str):
        flag(payload, path)
    return hits


# ── the checks ─────────────────────────────────────────────────────────


#: (config key, plan key) pairs that must agree when both are declared —
#: the plan is what the loop runs, the config is what the receipt, the
#: hyperparameters pin and the release authority are bound to.
PLAN_CONFIG_BOUND_FIELDS: tuple[tuple[str, str], ...] = (
    ("gradientAccumulation", "gradientAccumulation"),
    ("batchSize", "batchSize"),
    ("sequenceLength", "sequenceLength"),
    ("loraR", "loraR"),
    ("loraAlpha", "loraAlpha"),
    ("loraDropout", "loraDropout"),
    ("seed", "seed"),
    ("learningRate", "learningRate"),
)


def plan_config_drift_issues(
    adapter_config: Mapping[str, Any], experiment_plan: Mapping[str, Any] | None
) -> list[str]:
    """``plan-config-drift:<field>:<plan>!=<config>`` for every bound field
    the two disagree on. A matrix point with another learning rate or rank
    therefore needs its own config (and its own release authority) — the
    receipt's pinned schedule is always the schedule that ran."""
    if experiment_plan is None:
        return []
    issues: list[str] = []
    for config_key, plan_key in PLAN_CONFIG_BOUND_FIELDS:
        if config_key not in adapter_config or plan_key not in experiment_plan:
            continue
        config_value = adapter_config[config_key]
        plan_value = experiment_plan[plan_key]
        if isinstance(config_value, bool) or isinstance(plan_value, bool):
            same = config_value == plan_value
        elif isinstance(config_value, int | float) and isinstance(plan_value, int | float):
            same = float(config_value) == float(plan_value)
        else:
            same = config_value == plan_value
        if not same:
            issues.append(f"plan-config-drift:{plan_key}:{plan_value!r}!={config_value!r}")
    return issues


def _check_adapter_policy(inputs: PreflightInputs) -> PreflightCheck:
    from aivo_ml.training.qlora import CONFIG_NON_PINNED_KEYS, validate_adapter_name

    reasons = [*validate_adapter_name(inputs.adapter_name)]
    # outputDir is a host location, not a training dimension: a Pod path such
    # as /home/user/... must not refuse the run. Adapter name, run/campaign
    # ids, artifact keys and every other config field stay in the scan.
    scanned = {k: v for k, v in inputs.adapter_config.items() if k not in CONFIG_NON_PINNED_KEYS}
    reasons.extend(f"per-entity-dimension:{hit}" for hit in find_per_entity_dimensions(scanned))
    if inputs.experiment_plan is not None:
        reasons.extend(
            f"per-entity-dimension:{hit}"
            for hit in find_per_entity_dimensions(inputs.experiment_plan, "$.plan")
        )
    return PreflightCheck("adapter-policy", "FAIL" if reasons else "PASS", tuple(reasons))


def _check_pins_present(inputs: PreflightInputs) -> PreflightCheck:
    pins = inputs.pins
    malformed = pins.shape_issues()
    if malformed:
        return PreflightCheck("pins", "FAIL", tuple(malformed))
    unresolved = pins.unresolved()
    if not unresolved:
        return PreflightCheck("pins", "PASS")
    env_blocked = [n for n in unresolved if PIN_RESOLUTION.get(n, "environment") == "environment"]
    status = "BLOCKED_REAL_ENV" if env_blocked and len(env_blocked) == len(unresolved) else "HOLD"
    return PreflightCheck(
        "pins",
        status,
        tuple(f"pin-unresolved:{n}:{PIN_RESOLUTION.get(n, 'environment')}" for n in unresolved),
    )


def _check_pod_qualification(inputs: PreflightInputs) -> PreflightCheck:
    doc = inputs.pod_qualification
    target_vendor = inputs.pins.target_vendor()
    if doc is None:
        return PreflightCheck(
            "pod-qualification",
            "HOLD",
            (
                "pod-qualification-bundle-missing: run infra/runpod/scripts/run_pod_qualification.sh "
                "on the Pod and supply qualification-summary.json",
            ),
        )
    reasons: list[str] = []
    expected_kind = AMD_HOST_QUALIFICATION_KIND if target_vendor == "amd" else POD_QUALIFICATION_KIND
    expected_role = "amd-host" if target_vendor == "amd" else "pod"
    expected_label = "AMD host" if target_vendor == "amd" else "Pod"
    if doc.get("kind") != expected_kind:
        reasons.append(f"pod-qualification-kind:{doc.get('kind')!r}")
    decision = str(doc.get("decision") or "")
    if decision != "PASS":
        reasons.append(f"pod-qualification-decision:{decision or 'missing'}")
    if doc.get("hostRole") != expected_role:
        reasons.append(
            f"pod-qualification-host-role:{doc.get('hostRole')!r}: only a real {expected_label} counts"
        )
    signature = doc.get("signature")
    if not isinstance(signature, Mapping):
        reasons.append("pod-qualification-unsigned")
    elif inputs.keyring is None:
        reasons.append("pod-qualification-signature-unverifiable:no-keyring")
    else:
        payload = {k: v for k, v in doc.items() if k != "signature"}
        reasons.extend(
            f"pod-qualification-signature:{i}"
            for i in verify_document_signature(dict(payload), dict(signature), inputs.keyring)
        )
    if not reasons:
        return PreflightCheck("pod-qualification", "PASS")
    if decision == "BLOCKED_REAL_ENV" or any("no-keyring" in r for r in reasons):
        status = "BLOCKED_REAL_ENV"
    elif decision == "HOLD":
        status = "HOLD"
    else:
        status = "FAIL"
    return PreflightCheck("pod-qualification", status, tuple(reasons))


def _check_eval_generation(inputs: PreflightInputs) -> PreflightCheck:
    pins = inputs.pins
    if not pins.eval_suite_version or not pins.eval_suite_digest:
        return PreflightCheck("eval-generation", "HOLD", ("eval-suite-pin-missing",))
    reasons: list[str] = []
    try:
        from aivo_ml.evals.suite import get_suite

        suite = get_suite(pins.eval_suite_version)
        actual = suite.digest()
        if actual != pins.eval_suite_digest:
            reasons.append(f"eval-suite-digest-drift:{actual}!={pins.eval_suite_digest}")
    except (KeyError, ValueError, FileNotFoundError) as exc:
        reasons.append(f"eval-suite-unresolvable:{type(exc).__name__}: {str(exc)[:120]}")
    try:
        import torch

        from aivo_ml.evals.generation import GenerationOutputError, coerce_forward_output

        logits = torch.zeros(1, 2, 3)
        coerce_forward_output({"logits": logits})
        coerce_forward_output((logits, None))
        coerce_forward_output(logits)
        try:
            coerce_forward_output("not-a-forward-output")
        except GenerationOutputError:
            pass
        else:
            reasons.append("generation-adapter-accepted-garbage")
    except ImportError as exc:
        return PreflightCheck(
            "eval-generation",
            "BLOCKED_REAL_ENV",
            (*reasons, f"generation-adapter-self-test-unavailable:{exc.name}"),
        )
    except Exception as exc:
        reasons.append(f"generation-adapter-self-test-failed:{type(exc).__name__}")
    return PreflightCheck("eval-generation", "FAIL" if reasons else "PASS", tuple(reasons))


def _check_dataset_release(inputs: PreflightInputs) -> PreflightCheck:
    receipt = inputs.release_receipt
    if receipt is None:
        return PreflightCheck(
            "dataset-release",
            "HOLD",
            (
                "release-receipt-missing: no CC-28 signed release receipt supplied "
                "(ml/scripts/release_dataset.py release … + two approvals)",
            ),
        )
    reasons: list[str] = []
    blocked = False
    if receipt.get("receiptKind") != RELEASE_RECEIPT_KIND:
        reasons.append(f"release-receipt-kind:{receipt.get('receiptKind')!r}")
    family = receipt.get("family")
    if family != SFT_RELEASE_FAMILY:
        reasons.append(
            f"release-family-not-sft:{family!r}: only {SFT_RELEASE_FAMILY} may train the adapter"
        )
    if receipt.get("outcome") != "released":
        reasons.append(f"release-outcome:{receipt.get('outcome')!r}")
    signature = receipt.get("signature")
    if not isinstance(signature, Mapping):
        reasons.append("release-receipt-unsigned")
    elif inputs.keyring is None:
        blocked = True
        reasons.append("release-receipt-signature-unverifiable:no-keyring")
    else:
        payload = {k: v for k, v in receipt.items() if k not in ("signature", "unsignedAllowed")}
        reasons.extend(
            f"release-receipt-signature:{i}"
            for i in verify_document_signature(dict(payload), dict(signature), inputs.keyring)
        )
    pins = inputs.pins
    if pins.dataset_release_id and receipt.get("releaseId") != pins.dataset_release_id:
        reasons.append(
            f"release-id-not-pinned:{receipt.get('releaseId')!r}!={pins.dataset_release_id!r}"
        )
    manifest = inputs.release_manifest
    if manifest is None:
        reasons.append("release-manifest-missing")
    else:
        if receipt.get("releaseManifestDigest") != digest_of(dict(manifest)):
            reasons.append("release-manifest-digest-mismatch: the manifest is not the one signed")
        if manifest.get("family") != SFT_RELEASE_FAMILY:
            reasons.append(f"release-manifest-family-not-sft:{manifest.get('family')!r}")
        manifest_digest = _norm_digest(manifest.get("datasetManifestDigest"))
        if pins.dataset_manifest_digest and manifest_digest != _norm_digest(
            pins.dataset_manifest_digest
        ):
            reasons.append("dataset-manifest-digest-not-pinned")
    dataset_receipt = inputs.dataset_receipt
    if dataset_receipt is None:
        reasons.append("dataset-receipt-missing")
    else:
        if dataset_receipt.get("outcome") != "released":
            reasons.append(f"dataset-receipt-outcome:{dataset_receipt.get('outcome')!r}")
        ds_sig = dataset_receipt.get("signature")
        if not isinstance(ds_sig, Mapping):
            reasons.append("dataset-receipt-unsigned")
        elif inputs.keyring is None:
            blocked = True
            reasons.append("dataset-receipt-signature-unverifiable:no-keyring")
        else:
            payload = {k: v for k, v in dataset_receipt.items() if k != "signature"}
            reasons.extend(
                f"dataset-receipt-signature:{i}"
                for i in verify_document_signature(dict(payload), dict(ds_sig), inputs.keyring)
            )
        if pins.dataset_manifest_digest and _norm_digest(
            dataset_receipt.get("datasetManifestDigest")
        ) != _norm_digest(pins.dataset_manifest_digest):
            reasons.append("dataset-receipt-manifest-digest-not-pinned")
        if receipt.get("datasetReceiptDigest") is not None:
            expected = digest_of({k: v for k, v in dataset_receipt.items() if k != "signature"})
            if receipt.get("datasetReceiptDigest") not in (
                expected,
                digest_of(dict(dataset_receipt)),
            ):
                reasons.append("dataset-receipt-not-the-one-the-release-bound")
    if not reasons:
        return PreflightCheck("dataset-release", "PASS")
    hard = [r for r in reasons if "unverifiable" not in r]
    status = "FAIL" if hard else ("BLOCKED_REAL_ENV" if blocked else "FAIL")
    return PreflightCheck("dataset-release", status, tuple(reasons))


def _check_base_snapshot(inputs: PreflightInputs) -> PreflightCheck:
    from aivo_ml.acquisition.candidate_registry import training_admission

    snapshot = inputs.snapshot_document
    record = inputs.registry_record
    if snapshot is None and record is None:
        return PreflightCheck(
            "base-snapshot",
            "HOLD",
            ("snapshot-document-missing: no CC-29 approved_for_adaptation snapshot supplied",),
        )
    verdict = training_admission(record, snapshot, inputs.keyring)
    reasons = [f"admission:{i}" for i in verdict.issues]
    pins = inputs.pins
    if snapshot is not None:
        if pins.base_snapshot_digest and _norm_digest(
            snapshot.get("weightsDigest")
        ) != _norm_digest(pins.base_snapshot_digest):
            reasons.append("base-weights-digest-not-pinned")
        if pins.tokenizer_digest and _norm_digest(snapshot.get("tokenizerDigest")) != _norm_digest(
            pins.tokenizer_digest
        ):
            reasons.append("tokenizer-digest-not-pinned")
        model_ref = snapshot.get("modelRef") or (record or {}).get("modelRef")
        if pins.base_model_ref and model_ref != pins.base_model_ref:
            reasons.append(f"base-model-ref-not-pinned:{model_ref!r}!={pins.base_model_ref!r}")
        if model_ref not in APPROVED_BASE_MODELS:
            reasons.append(
                f"base-model-not-in-approved-registry:{model_ref!r}: APPROVED_BASE_MODELS changes "
                "only in the same commit as the signed release rung"
            )
    if not reasons:
        return PreflightCheck("base-snapshot", "PASS")
    if verdict.status == "FAIL" or any(
        r.startswith(("base-weights", "tokenizer-digest", "base-model-ref")) for r in reasons
    ):
        status = "FAIL"
    elif verdict.status == "BLOCKED_REAL_ENV":
        status = "BLOCKED_REAL_ENV"
    else:
        status = "HOLD"
    return PreflightCheck("base-snapshot", status, tuple(reasons))


def _check_code_and_container(inputs: PreflightInputs, env: EnvironmentProbe) -> PreflightCheck:
    pins = inputs.pins
    reasons: list[str] = []
    blocked = False
    if pins.code_sha is None:
        reasons.append("code-sha-pin-missing")
    elif env.git_sha == "unknown":
        blocked = True
        reasons.append("code-sha-unknown-on-host")
    elif env.git_sha != pins.code_sha:
        reasons.append(f"code-sha-drift:{env.git_sha}!={pins.code_sha}")
    if pins.container_digest is None:
        reasons.append("container-digest-pin-missing")
    elif _norm_digest(env.container_digest) is None:
        blocked = True
        reasons.append(
            f"container-digest-not-recorded:{env.container_digest}: AIVO_RUNTIME_IMAGE_DIGEST "
            "is set by the pinned training image only"
        )
    elif _norm_digest(env.container_digest) != _norm_digest(pins.container_digest):
        reasons.append("container-digest-drift")
    if not reasons:
        return PreflightCheck("code-and-container", "PASS")
    if any("drift" in r for r in reasons):
        status = "FAIL"
    elif blocked:
        status = "BLOCKED_REAL_ENV"
    else:
        status = "HOLD"
    return PreflightCheck("code-and-container", status, tuple(reasons))


def parse_requirement_pins(text: str) -> dict[str, str]:
    pins: dict[str, str] = {}
    for raw_line in text.splitlines():
        line = raw_line.split("#", 1)[0].strip()
        if not line or "==" not in line:
            continue
        name, version = line.split("==", 1)
        pins[name.strip().lower()] = version.strip()
    return pins


def _check_runtime_stack(inputs: PreflightInputs, env: EnvironmentProbe) -> PreflightCheck:
    pins = inputs.pins
    target_vendor = pins.target_vendor()
    observed_vendor = env.resolved_vendor()
    reasons: list[str] = []
    blocked = False
    if pins.torch_version is None:
        reasons.append("torch-version-pin-missing")
    elif env.torch_version is None:
        blocked = True
        reasons.append("torch-not-installed")
    elif env.torch_version != pins.torch_version:
        reasons.append(f"torch-version-drift:{env.torch_version}!={pins.torch_version}")
    if observed_vendor is not None and observed_vendor != target_vendor:
        reasons.append(
            f"accelerator-vendor-mismatch:expected={target_vendor}:observed={observed_vendor}"
        )
    if target_vendor == "amd":
        if pins.hip_version is None:
            reasons.append("hip-version-pin-missing")
        elif env.hip_version is None:
            blocked = True
            reasons.append(
                "rocm-hip-unavailable-on-host: torch build has no ROCm/HIP runtime version"
            )
        elif env.hip_version != pins.hip_version:
            reasons.append(f"hip-version-drift:{env.hip_version}!={pins.hip_version}")
    elif pins.cuda_version is None:
        reasons.append("cuda-version-pin-missing")
    elif env.cuda_version is None:
        blocked = True
        reasons.append("cuda-unavailable-on-host: a CPU torch build has no CUDA version")
    elif env.cuda_version != pins.cuda_version:
        reasons.append(f"cuda-version-drift:{env.cuda_version}!={pins.cuda_version}")
    if pins.dependencies is None:
        reasons.append("dependency-pins-missing")
    else:
        requirements = inputs.requirements_file
        if requirements is not None and requirements.is_file():
            declared = parse_requirement_pins(requirements.read_text(encoding="utf-8"))
            for name, version in pins.dependencies.items():
                expected = declared.get(name.lower())
                if expected is None:
                    reasons.append(f"dependency-pin-not-in-requirements:{name}")
                elif expected != version:
                    reasons.append(
                        f"dependency-pin-disagrees-with-requirements:{name}:{version}!={expected}"
                    )
        for name, version in pins.dependencies.items():
            installed = env.installed.get(name)
            if installed is None:
                blocked = True
                reasons.append(f"dependency-not-installed:{name}=={version}")
            elif installed != version:
                reasons.append(f"dependency-version-drift:{name}:{installed}!={version}")
    if not reasons:
        return PreflightCheck("runtime-stack", "PASS")
    if any(
        "drift" in r
        or "disagrees" in r
        or "not-in-requirements" in r
        or "vendor-mismatch" in r
        for r in reasons
    ):
        status = "FAIL"
    elif blocked:
        status = "BLOCKED_REAL_ENV"
    else:
        status = "HOLD"
    return PreflightCheck("runtime-stack", status, tuple(reasons))


def _check_gpu(env: EnvironmentProbe, pins: RunPins | None = None) -> PreflightCheck:
    target_vendor = pins.target_vendor() if pins is not None else "nvidia"
    observed_vendor = env.resolved_vendor()
    if target_vendor == "amd":
        if observed_vendor == "nvidia":
            return PreflightCheck(
                "gpu",
                "FAIL",
                ("accelerator-vendor-mismatch:expected=amd:observed=nvidia",),
            )
        if not env.cuda_available or env.hip_version is None:
            return PreflightCheck(
                "gpu",
                "BLOCKED_REAL_ENV",
                ("no-rocm-hip-device: real AMD adapter training requires a ROCm/HIP GPU",),
            )
        if env.hip_kernel_self_test_passed is False:
            return PreflightCheck(
                "gpu",
                "FAIL",
                ("rocm-hip-kernel-self-test-failed: HIP tensor kernel execution failed",),
            )
        if env.hip_kernel_self_test_passed is not True:
            return PreflightCheck(
                "gpu",
                "BLOCKED_REAL_ENV",
                ("rocm-hip-kernel-self-test-unverified: run real ROCm/HIP kernel probe",),
            )
        return PreflightCheck("gpu", "PASS")
    if observed_vendor == "amd":
        return PreflightCheck(
            "gpu",
            "FAIL",
            ("accelerator-vendor-mismatch:expected=nvidia:observed=amd",),
        )
    if env.cuda_available:
        return PreflightCheck("gpu", "PASS")
    return PreflightCheck(
        "gpu", "BLOCKED_REAL_ENV", ("no-cuda-device: real adapter training requires a GPU",)
    )


def _check_hyperparameters(inputs: PreflightInputs) -> PreflightCheck:
    pins = inputs.pins
    reasons: list[str] = []
    if pins.hyperparameters_digest is None:
        reasons.append("hyperparameters-pin-missing")
    elif _norm_digest(pins.hyperparameters_digest) != _norm_digest(inputs.adapter_config_digest):
        reasons.append(
            f"hyperparameters-digest-drift:{inputs.adapter_config_digest}!={pins.hyperparameters_digest}"
        )
    config_seed = inputs.adapter_config.get("seed")
    if pins.seed is None:
        reasons.append("seed-pin-missing")
    elif config_seed is not None and int(config_seed) != pins.seed:
        reasons.append(f"seed-drift:{config_seed}!={pins.seed}")
    for name in ("prompt_version", "schema_version"):
        if getattr(pins, name) is None:
            reasons.append(f"{name.replace('_', '-')}-pin-missing")
    reasons.extend(plan_config_drift_issues(inputs.adapter_config, inputs.experiment_plan))
    reasons.extend(_campaign_request_reasons(inputs))
    if not reasons:
        return PreflightCheck("hyperparameters", "PASS")
    status = "FAIL" if any("drift" in r or "malformed" in r for r in reasons) else "HOLD"
    return PreflightCheck("hyperparameters", status, tuple(reasons))


def _campaign_request_reasons(inputs: PreflightInputs) -> list[str]:
    """C06: the immutable campaign request must exist and agree with the
    plan, the config digest, the pins, the materialization and the recipe —
    steps, stage, campaign, caps and optimizer included. A changed
    ``maxSteps`` or cap is ``campaign-request-drift:<field>`` (FAIL), an
    unresolved request is HOLD."""
    from aivo_ml.training.campaign_request import (
        ImmutableCampaignRequest,
        campaign_request_drift_issues,
    )

    raw = inputs.campaign_request
    if raw is None:
        return [
            "campaign-request-missing: resolve the immutable campaign request "
            "(train_qlora.py --campaign-request-out) and bind the release authority to it"
        ]
    try:
        request = ImmutableCampaignRequest.from_dict(raw)
    except ValueError as exc:
        return [f"campaign-request-malformed:{str(exc)[:120]}"]
    pins = inputs.pins
    materialization = inputs.materialization or {}
    descriptor = (
        materialization.get("descriptor")
        if materialization.get("kind") == "aivo.materialization-report/1"
        else materialization
    )
    recipe = inputs.recipe or {}
    reasons = [f"campaign-request:{i}" for i in request.validate()]
    reasons.extend(
        campaign_request_drift_issues(
            request,
            plan=inputs.experiment_plan,
            config_digest=_norm_digest(inputs.adapter_config_digest),
            base_weights_digest=_norm_digest(pins.base_snapshot_digest),
            base_tokenizer_digest=_norm_digest(pins.tokenizer_digest),
            dataset_release_id=pins.dataset_release_id,
            dataset_manifest_digest=_norm_digest(pins.dataset_manifest_digest),
            materialization_digest=(descriptor or {}).get("contentDigest")
            if isinstance(descriptor, Mapping)
            else None,
            container_digest=_norm_digest(pins.container_digest),
            recipe_id=recipe.get("recipeId"),
            recipe_version=recipe.get("version"),
        )
    )
    return reasons


def _check_release_authority(inputs: PreflightInputs) -> PreflightCheck:
    doc = inputs.release_authority
    if doc is None:
        return PreflightCheck(
            "release-authority",
            "HOLD",
            (
                "release-authority-missing: a signed adapter-release-authority/1 document bound to "
                "this config digest is required",
            ),
        )
    reasons: list[str] = []
    blocked = False
    if doc.get("kind") != RELEASE_AUTHORITY_KIND:
        reasons.append(f"release-authority-kind:{doc.get('kind')!r}")
    if doc.get("adapterName") != inputs.adapter_name:
        reasons.append("release-authority-adapter-mismatch")
    if _norm_digest(doc.get("configDigest")) != _norm_digest(inputs.adapter_config_digest):
        reasons.append(
            "release-authority-config-digest-mismatch: authority was given for another config"
        )
    approver = str(doc.get("approver") or "")
    if not approver.strip():
        reasons.append("release-authority-approver-missing")
    elif is_tool_identity(approver):
        reasons.append(f"release-authority-approver-is-a-tool:{approver}")
    principal = inputs.pins.release_authority_principal
    if principal and approver and approver != principal:
        reasons.append(f"release-authority-principal-not-pinned:{approver}!={principal}")
    signature = doc.get("signature")
    if not isinstance(signature, Mapping):
        reasons.append("release-authority-unsigned")
    elif inputs.keyring is None:
        blocked = True
        reasons.append("release-authority-signature-unverifiable:no-keyring")
    else:
        payload = {k: v for k, v in doc.items() if k != "signature"}
        reasons.extend(
            f"release-authority-signature:{i}"
            for i in verify_document_signature(dict(payload), dict(signature), inputs.keyring)
        )
    # C06: the authority covers the FULL effective scope — steps, caps,
    # stage, campaign, optimizer, recipe, inputs — through the immutable
    # campaign request digest beside the config digest.
    from aivo_ml.training.campaign_request import (
        ImmutableCampaignRequest,
        release_authority_binding_issues,
    )

    request_digest: str | None = None
    if inputs.campaign_request is not None:
        try:
            request_digest = ImmutableCampaignRequest.from_dict(inputs.campaign_request).digest()
        except ValueError:
            request_digest = None
    reasons.extend(release_authority_binding_issues(doc, request_digest))
    if not reasons:
        return PreflightCheck("release-authority", "PASS")
    hard = [r for r in reasons if "unverifiable" not in r]
    return PreflightCheck(
        "release-authority",
        "FAIL" if hard else ("BLOCKED_REAL_ENV" if blocked else "HOLD"),
        tuple(reasons),
    )


def _check_materialized_inputs(inputs: PreflightInputs) -> PreflightCheck:
    """C05: the sealed materialization descriptor names THIS release (the
    pinned release id and dataset manifest digest, the receipt's manifest
    digest); a failed / blocked materialization report is the reason."""
    doc = inputs.materialization
    if doc is None:
        return PreflightCheck(
            "materialized-inputs",
            "HOLD",
            (
                "materialized-inputs-missing: materialize the released shards "
                "(train_qlora.py --release-id … --release-source … --materialize-dir …)",
            ),
        )
    if doc.get("kind") == "aivo.materialization-report/1":
        outcome = str(doc.get("outcome") or "")
        descriptor = doc.get("descriptor")
        if outcome != "materialized" or not isinstance(descriptor, Mapping):
            reasons = [f"materialization-{outcome or 'unknown'}"]
            reasons.extend(f"materialization:{i}" for i in doc.get("issues") or [])
            reasons.extend(f"missing-object:{k}" for k in doc.get("missingObjects") or [])
            status = "BLOCKED_REAL_ENV" if outcome == "blocked_real_env" else "FAIL"
            return PreflightCheck("materialized-inputs", status, tuple(reasons))
        doc = descriptor
    reasons = []
    if doc.get("kind") != "aivo.materialized-inputs/1":
        reasons.append(f"materialization-kind:{doc.get('kind')!r}")
    pins = inputs.pins
    if pins.dataset_release_id and doc.get("releaseId") != pins.dataset_release_id:
        reasons.append(
            f"materialization-release-id-not-pinned:{doc.get('releaseId')!r}!="
            f"{pins.dataset_release_id!r}"
        )
    if pins.dataset_manifest_digest and _norm_digest(
        doc.get("datasetManifestDigest")
    ) != _norm_digest(pins.dataset_manifest_digest):
        reasons.append("materialization-dataset-manifest-not-pinned")
    receipt = inputs.release_receipt
    if receipt is not None and doc.get("releaseManifestDigest") != receipt.get(
        "releaseManifestDigest"
    ):
        reasons.append("materialization-release-manifest-not-the-receipts")
    if not _DIGEST_RE.match(str(doc.get("contentDigest") or "")):
        reasons.append("materialization-content-digest-malformed")
    return PreflightCheck("materialized-inputs", "FAIL" if reasons else "PASS", tuple(reasons))


def _check_recipe(inputs: PreflightInputs) -> PreflightCheck:
    """C06: a closed recipe for this architecture whose every option the
    config agrees with, and whose compatibility is VERIFIED by a signed
    probe receipt for these exact weights on this hardware profile."""
    from aivo_ml.training.recipe import (
        TrainingRecipe,
        compatibility_issues,
        sft_config_option_issues,
    )

    raw = inputs.recipe
    if raw is None:
        return PreflightCheck(
            "recipe",
            "HOLD",
            ("recipe-missing: pin scope.recipe (recipeId + version) in the run config",),
        )
    try:
        recipe = TrainingRecipe.from_dict(raw)
    except ValueError as exc:
        return PreflightCheck("recipe", "FAIL", (f"recipe-malformed:{str(exc)[:120]}",))
    reasons = list(recipe.validate())
    config = inputs.adapter_config
    options = {
        k: config[k] for k in ("precision", "quantization", "gradientCheckpointing") if k in config
    }
    reasons.extend(sft_config_option_issues(options, recipe))
    family = config.get("architectureFamily")
    if family and recipe.architecture_family != family:
        reasons.append(f"recipe-architecture-mismatch:{recipe.architecture_family}!={family}")
    expected = _norm_digest(inputs.pins.base_snapshot_digest) or _norm_digest(
        config.get("baseWeightsDigest")
    )
    reasons.extend(
        compatibility_issues(
            recipe,
            inputs.compatibility_receipt,
            expected_weights_digest=expected or "",
            keyring=inputs.keyring,
        )
    )
    if not reasons:
        return PreflightCheck("recipe", "PASS")
    if any("unverifiable" in r for r in reasons):
        status = "BLOCKED_REAL_ENV"
    elif all(
        r.startswith(("recipe-compatibility-unverified", "recipe-compatibility-receipt-missing"))
        for r in reasons
    ):
        status = "HOLD"
    else:
        status = "FAIL"
    return PreflightCheck("recipe", status, tuple(reasons))


def run_preflight(inputs: PreflightInputs) -> PreflightReport:
    """Every check, every time — the report names ALL problems at once."""
    dependency_names = tuple((inputs.pins.dependencies or {}).keys())
    env = inputs.environment or EnvironmentProbe.read(dependency_names)
    checks = [
        _check_adapter_policy(inputs),
        _check_pins_present(inputs),
        _check_pod_qualification(inputs),
        _check_eval_generation(inputs),
        _check_dataset_release(inputs),
        _check_base_snapshot(inputs),
        _check_code_and_container(inputs, env),
        _check_runtime_stack(inputs, env),
        _check_hyperparameters(inputs),
        _check_materialized_inputs(inputs),
        _check_recipe(inputs),
        _check_release_authority(inputs),
        _check_gpu(env, inputs.pins),
    ]
    return PreflightReport(checks=checks, pins=inputs.pins, environment=env)


def load_optional_json(path: str | Path | None) -> dict[str, Any] | None:
    if path is None:
        return None
    target = Path(path)
    return json.loads(target.read_text(encoding="utf-8"))


def default_keyring() -> SigningKeyring | None:
    return keyring_from_env(dict(os.environ))


__all__ = [
    "ACCELERATOR_VENDORS",
    "AMD_HOST_QUALIFICATION_KIND",
    "CHECK_STATUSES",
    "PIN_FIELDS",
    "PIN_RESOLUTION",
    "POD_QUALIFICATION_KIND",
    "PREFLIGHT_KIND",
    "RELEASE_AUTHORITY_KIND",
    "RELEASE_RECEIPT_KIND",
    "SFT_RELEASE_FAMILY",
    "EnvironmentProbe",
    "PreflightCheck",
    "PreflightInputs",
    "PreflightReport",
    "RunPins",
    "default_keyring",
    "digest_of",
    "find_per_entity_dimensions",
    "load_optional_json",
    "parse_requirement_pins",
    "run_preflight",
]
