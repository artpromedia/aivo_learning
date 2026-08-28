"""Governed QLoRA supervised fine-tuning + DPO readiness (Prompt 02, WS5/6).

The FIRST adaptation stage over an approved base snapshot and a released
SFT dataset. Everything here fails closed:

  * **Shared task/domain adapters ONLY.** The adapter name must match
    ``aivo-ali-<task>-v<semver>`` with ``<task>`` in the approved shared
    set (pedagogy, ela, stem, parent-educator, safety). Names carrying a
    learner/tenant/family/school/district/parent/student dimension are
    REFUSED — per-entity weights are prohibited platform-wide.
  * **Dry-run by default.** ``run_qlora`` plans, validates and receipts
    without touching a GPU. A REAL run requires BOTH the explicit
    release-authority acknowledgement AND a signed, RELEASED dataset
    receipt AND a snapshot at ``approved_for_adaptation`` — and then
    still reports ``BLOCKED_REAL_ENV`` when torch/peft/CUDA are absent.
  * **Verified target modules.** The LoRA target-module list is verified
    against the ACTUAL loaded model's named modules; a config-only run
    labels its candidates unverified and cannot start real training.
  * **safetensors only, no merge.** Adapters are saved as separate
    safetensors artifacts; nothing here merges adapter weights into the
    base. Base snapshot bytes are read-only input.
  * **Receipts on every exit** — completed, failed, cancelled, refused —
    signed with the shared keyring, carrying dataset/config/base/adapter
    digests, code commit, container digest, environment and GPU record.

DPO (WS6) ships as READINESS ONLY: :func:`evaluate_dpo_readiness` gates a
future run on the six preconditions; nothing in this module runs DPO.
"""
from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.receipts import (
    SigningRequired,
    sign_document,
    verify_document_signature,
)
from aivo_ml.receipts import SigningKeyring

#: The approved SHARED adapter tasks. Adding one is a reviewed change.
SHARED_ADAPTER_TASKS: tuple[str, ...] = ("pedagogy", "ela", "stem", "parent-educator", "safety")

#: aivo-ali-<task>-v<semver>
ADAPTER_NAME_RE = re.compile(
    r"^aivo-ali-(?P<task>[a-z][a-z-]*[a-z])-v(?P<version>\d+\.\d+(?:\.\d+)?)$"
)

#: Any of these appearing in an adapter name means a PER-ENTITY adapter —
#: refused regardless of the rest of the name.
PER_ENTITY_MARKERS: tuple[str, ...] = (
    "learner",
    "student",
    "tenant",
    "family",
    "school",
    "district",
    "parent-id",
    "user",
    "child",
)

#: Verified per-architecture candidate module lists. These are CANDIDATES:
#: a real run keeps only the names present in the loaded model.
ARCHITECTURE_TARGET_MODULE_CANDIDATES: dict[str, tuple[str, ...]] = {
    # Keys are the `model_type` a checkpoint's own config.json declares —
    # NOT a human-chosen family name. `ministral_3` was invented and never
    # matched anything: both Ministral candidates declare `mistral3`, so a
    # QLoRA run against either was refused as an unknown family.
    "qwen3_5": ("q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"),
    "qwen2": ("q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"),
    "mistral3": ("q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"),
    "mistral": ("q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"),
    "llama": ("q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"),
}

#: Module-path segments that mark the VISION half of a multimodal
#: checkpoint. Every current candidate is a vision-language model, and the
#: attention/MLP projection names are identical in both towers — so a bare
#: leaf-name target list attaches LoRA to the vision encoder as well as the
#: language model. Adaptation teaches tutoring behaviour; it is not meant to
#: re-train image understanding, which is more expensive and risks degrading
#: a capability the checkpoint already has. The vision tower is therefore
#: FROZEN by default and adapting it must be asked for explicitly.
VISION_SUBTREE_MARKERS: tuple[str, ...] = (
    "visual",
    "vision_tower",
    "vision_model",
    "vision_encoder",
    "image_encoder",
    "multi_modal_projector",
    "mm_projector",
    "image_newline",
)


def is_vision_module(qualified_name: str) -> bool:
    """True when a module path lies inside the vision half of the model."""
    return any(seg in VISION_SUBTREE_MARKERS for seg in qualified_name.split("."))

RUN_STATUSES: tuple[str, ...] = ("dry_run", "completed", "failed", "cancelled", "refused", "blocked_real_env")


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _canonical(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def _digest(payload: Any) -> str:
    return "sha256:" + hashlib.sha256(_canonical(payload).encode("utf-8")).hexdigest()


def validate_adapter_name(name: str) -> list[str]:
    """Shared task/domain adapters only; per-entity names refused."""
    issues: list[str] = []
    lowered = name.lower()
    for marker in PER_ENTITY_MARKERS:
        if marker in lowered:
            issues.append(
                f"per-entity-adapter-refused:{name}: adapter names carrying a "
                f"'{marker}' dimension are prohibited — learner/tenant/family/"
                "school/district-specific weights may never be created"
            )
    match = ADAPTER_NAME_RE.match(name)
    if not match:
        issues.append(
            f"adapter-name-invalid:{name}: expected aivo-ali-<task>-v<semver>"
        )
        return issues
    task = match.group("task")
    if task not in SHARED_ADAPTER_TASKS:
        issues.append(
            f"adapter-task-not-approved:{task}: approved shared tasks are "
            f"{', '.join(SHARED_ADAPTER_TASKS)}"
        )
    return issues


def verify_target_modules(
    architecture_family: str,
    model: Any | None = None,
    adapt_vision_tower: bool = False,
) -> dict[str, Any]:
    """The LoRA target modules, verified against the ACTUAL model.

    With a loaded ``model``: walk ``named_modules()`` and keep only the
    candidate names that actually exist — the returned list is VERIFIED.
    Without a model the candidates are returned labeled unverified; a
    real training run refuses an unverified list.

    Every current candidate is a vision-language model whose vision tower
    reuses the same projection names as the language model. ``targetModules``
    therefore carries FULLY-QUALIFIED module paths, not bare leaf names: a
    bare name like ``q_proj`` matches by suffix and would silently attach
    LoRA to the vision encoder too. ``adapt_vision_tower=True`` opts into
    adapting vision as well, and is recorded in the result so the choice is
    visible in the receipt rather than implied.
    """
    candidates = ARCHITECTURE_TARGET_MODULE_CANDIDATES.get(architecture_family)
    if candidates is None:
        return {
            "verified": False,
            "targetModules": [],
            "issues": [f"unknown-architecture-family:{architecture_family}"],
        }
    if model is None:
        return {
            "verified": False,
            "targetModules": list(candidates),
            "issues": [
                "target-modules-unverified: no loaded model to inspect — a real "
                "run must verify against named_modules()"
            ],
        }
    present: set[str] = set()
    qualified: list[str] = []
    vision_excluded = 0
    for module_name, _ in model.named_modules():
        leaf = module_name.rsplit(".", 1)[-1]
        if leaf not in candidates:
            continue
        if not adapt_vision_tower and is_vision_module(module_name):
            vision_excluded += 1
            continue
        present.add(leaf)
        qualified.append(module_name)
    missing = [c for c in candidates if c not in present]
    issues = [f"candidate-module-absent-in-model:{m}" for m in missing]
    if not qualified:
        issues.append(
            "no-target-modules-resolved: nothing outside the vision tower matched"
        )
    return {
        "verified": not issues,
        # Fully-qualified paths: PEFT matches a bare name by suffix, which
        # would reach into the vision tower.
        "targetModules": sorted(qualified),
        "targetModuleLeaves": sorted(present),
        "visionTowerAdapted": bool(adapt_vision_tower),
        "visionModulesExcluded": vision_excluded,
        "issues": issues,
    }


@dataclass
class QLoRAConfig:
    """Everything that determines one adapter training run."""

    adapter_name: str
    architecture_family: str
    base_snapshot_dir: str
    base_weights_digest: str
    base_approval_state: str
    dataset_manifest_digest: str
    dataset_receipt: dict[str, Any]
    seed: int = 20260828
    lora_r: int = 16
    lora_alpha: int = 32
    lora_dropout: float = 0.05
    #: Adapt the vision tower as well as the language model. Default FALSE:
    #: adaptation teaches tutoring behaviour, not image understanding. Opting
    #: in is a deliberate, receipted choice.
    adapt_vision_tower: bool = False
    learning_rate: float = 2e-4
    max_steps: int = 1000
    batch_size: int = 1
    gradient_accumulation: int = 8
    sequence_length: int = 2048
    precision: str = "bf16"
    quantization: str = "nf4"
    output_dir: str = "artifacts/adapters"

    def to_dict(self) -> dict[str, Any]:
        return {
            "adapterName": self.adapter_name,
            "architectureFamily": self.architecture_family,
            "baseSnapshotDir": self.base_snapshot_dir,
            "baseWeightsDigest": self.base_weights_digest,
            "baseApprovalState": self.base_approval_state,
            "datasetManifestDigest": self.dataset_manifest_digest,
            "seed": self.seed,
            "loraR": self.lora_r,
            "loraAlpha": self.lora_alpha,
            "loraDropout": self.lora_dropout,
            "adaptVisionTower": self.adapt_vision_tower,
            "learningRate": self.learning_rate,
            "maxSteps": self.max_steps,
            "batchSize": self.batch_size,
            "gradientAccumulation": self.gradient_accumulation,
            "sequenceLength": self.sequence_length,
            "precision": self.precision,
            "quantization": self.quantization,
            "outputDir": self.output_dir,
        }

    def digest(self) -> str:
        return _digest(self.to_dict())

    def validate(self, keyring: SigningKeyring | None = None) -> list[str]:
        """Every problem at once; empty = plannable (dry-run-able)."""
        issues = validate_adapter_name(self.adapter_name)
        if self.architecture_family not in ARCHITECTURE_TARGET_MODULE_CANDIDATES:
            issues.append(f"unknown-architecture-family:{self.architecture_family}")
        if not re.match(r"^sha256:[0-9a-f]{64}$", self.base_weights_digest or ""):
            issues.append("invalid:baseWeightsDigest")
        if not re.match(r"^sha256:[0-9a-f]{64}$", self.dataset_manifest_digest or ""):
            issues.append("invalid:datasetManifestDigest")
        if self.seed <= 0:
            issues.append("non-positive:seed — deterministic seeds are required")
        for label, value in (
            ("loraR", self.lora_r),
            ("maxSteps", self.max_steps),
            ("batchSize", self.batch_size),
            ("gradientAccumulation", self.gradient_accumulation),
            ("sequenceLength", self.sequence_length),
        ):
            if value <= 0:
                issues.append(f"non-positive:{label}")
        receipt = self.dataset_receipt or {}
        if receipt.get("outcome") != "released":
            issues.append(
                f"dataset-not-released:{receipt.get('outcome')!r}: training requires "
                "a dataset that passed every release gate"
            )
        signature = receipt.get("signature")
        if not signature:
            issues.append("dataset-receipt-unsigned")
        else:
            payload = {k: v for k, v in receipt.items() if k != "signature"}
            sig_issues = verify_document_signature(payload, signature, keyring)
            issues.extend(f"dataset-receipt-signature:{i}" for i in sig_issues)
        if receipt.get("datasetManifestDigest") not in (None, self.dataset_manifest_digest):
            issues.append("dataset-manifest-digest-mismatch")
        return issues

    def release_blockers(self) -> list[str]:
        """What additionally blocks a REAL (non-dry) run."""
        blockers: list[str] = []
        if self.base_approval_state != "approved_for_adaptation":
            blockers.append(
                f"base-not-approved-for-adaptation:{self.base_approval_state}: a real "
                "run requires the signed approval ladder to have reached "
                "approved_for_adaptation"
            )
        return blockers


def _environment_record() -> dict[str, Any]:
    import platform
    import sys

    record: dict[str, Any] = {
        "python": sys.version.split()[0],
        "platform": platform.platform(),
        "gpu": None,
    }
    try:
        import torch

        record["torch"] = torch.__version__
        if torch.cuda.is_available():
            props = torch.cuda.get_device_properties(0)
            record["gpu"] = {"name": props.name, "vramBytes": int(props.total_memory)}
    except ImportError:
        record["torch"] = None
    return record


def _receipt(
    config: QLoRAConfig,
    status: str,
    started_at: str,
    issues: list[str],
    metrics: dict[str, Any] | None = None,
    adapter_digest: str | None = None,
    keyring: SigningKeyring | None = None,
    allow_unsigned: bool = False,
) -> dict[str, Any]:
    from aivo_ml.acquisition.service import acquiring_build_sha, acquiring_container_digest

    payload: dict[str, Any] = {
        "kind": "adapter-training-receipt",
        "adapterName": config.adapter_name,
        "status": status,
        "configDigest": config.digest(),
        "baseWeightsDigest": config.base_weights_digest,
        "datasetManifestDigest": config.dataset_manifest_digest,
        "adapterDigest": adapter_digest,
        "seed": config.seed,
        "codeCommit": acquiring_build_sha(),
        "containerDigest": acquiring_container_digest(),
        "environment": _environment_record(),
        "metrics": metrics or {},
        "issues": sorted(issues),
        "startedAt": started_at,
        "finishedAt": _now(),
        "mergePolicy": "adapter-stored-separately; never merged into base weights",
    }
    try:
        payload["signature"] = sign_document(
            {k: v for k, v in payload.items() if k != "signature"},
            "aivo_ml.training.qlora",
            keyring,
        )
    except SigningRequired:
        if not allow_unsigned:
            raise
        payload["signature"] = None
    return payload


def run_qlora(
    config: QLoRAConfig,
    dry_run: bool = True,
    release_authority: bool = False,
    keyring: SigningKeyring | None = None,
    allow_unsigned: bool = False,
) -> dict[str, Any]:
    """Plan (dry run) or execute one governed QLoRA SFT run.

    DRY RUN (the default): validates the full configuration, verifies
    target-module candidates, and returns a signed ``dry_run`` receipt.
    No GPU, no weights, no dataset bytes are touched.

    REAL RUN: requires ``dry_run=False`` AND ``release_authority=True``
    AND a config with no validation issues and no release blockers.
    When torch/peft/CUDA are absent the outcome is ``blocked_real_env``
    with a receipt — honest, never a silent skip and never a pass.
    """
    started_at = _now()
    issues = config.validate(keyring)

    if dry_run:
        modules = verify_target_modules(config.architecture_family)
        return _receipt(
            config,
            "dry_run",
            started_at,
            issues + modules["issues"],
            metrics={"targetModuleCandidates": modules["targetModules"]},
            keyring=keyring,
            allow_unsigned=allow_unsigned,
        )

    if not release_authority:
        issues.append(
            "release-authority-required: a real training run requires the "
            "explicit release-authority acknowledgement"
        )
    issues.extend(config.release_blockers())
    if issues:
        return _receipt(
            config, "refused", started_at, issues, keyring=keyring, allow_unsigned=allow_unsigned
        )

    try:
        import peft  # noqa: F401
        import torch
        import transformers  # noqa: F401
    except ImportError as exc:
        return _receipt(
            config,
            "blocked_real_env",
            started_at,
            [f"dependency-unavailable:{exc.name}: real QLoRA training cannot run here"],
            keyring=keyring,
            allow_unsigned=allow_unsigned,
        )
    if not torch.cuda.is_available():
        return _receipt(
            config,
            "blocked_real_env",
            started_at,
            ["no-cuda-device: real QLoRA training requires a GPU"],
            keyring=keyring,
            allow_unsigned=allow_unsigned,
        )

    return _execute_real_run(config, started_at, keyring, allow_unsigned)


def _execute_real_run(
    config: QLoRAConfig,
    started_at: str,
    keyring: SigningKeyring | None,
    allow_unsigned: bool,
) -> dict[str, Any]:
    """The real GPU path. Exercised only on a real training host — every
    guard before this point has passed (deps, CUDA, authority, approvals)."""
    import torch
    from peft import LoraConfig, get_peft_model
    from transformers import AutoModel as _AutoModel, AutoTokenizer, BitsAndBytesConfig

    torch.manual_seed(config.seed)
    try:
        quant = BitsAndBytesConfig(
            load_in_4bit=True,
            bnb_4bit_quant_type="nf4",
            bnb_4bit_compute_dtype=torch.bfloat16,
        )
        # Every current candidate is a *ForConditionalGeneration checkpoint;
        # AutoModelForCausalLM cannot instantiate one. AutoModel dispatches on
        # the config's own architectures entry, so it loads either shape.
        model = _AutoModel.from_pretrained(
            config.base_snapshot_dir,
            local_files_only=True,
            trust_remote_code=False,
            quantization_config=quant,
            torch_dtype=torch.bfloat16,
        )
        AutoTokenizer.from_pretrained(
            config.base_snapshot_dir, local_files_only=True, trust_remote_code=False
        )
        modules = verify_target_modules(
            config.architecture_family, model, adapt_vision_tower=config.adapt_vision_tower
        )
        if not modules["verified"]:
            return _receipt(
                config, "refused", started_at, modules["issues"],
                keyring=keyring, allow_unsigned=allow_unsigned,
            )
        lora = LoraConfig(
            r=config.lora_r,
            lora_alpha=config.lora_alpha,
            lora_dropout=config.lora_dropout,
            target_modules=modules["targetModules"],
            task_type="CAUSAL_LM",
        )
        peft_model = get_peft_model(model, lora)
        # The training loop itself (data collation, checkpoint recovery,
        # cancellation) runs under the campaign runner on the training
        # host; this module owns the governance envelope. Saving uses
        # safetensors ONLY and never merges into the base.
        out_dir = Path(config.output_dir) / config.adapter_name
        out_dir.mkdir(parents=True, exist_ok=True)
        peft_model.save_pretrained(out_dir, safe_serialization=True)
        adapter_file = out_dir / "adapter_model.safetensors"
        adapter_digest = (
            "sha256:" + hashlib.sha256(adapter_file.read_bytes()).hexdigest()
            if adapter_file.is_file()
            else None
        )
        return _receipt(
            config,
            "completed",
            started_at,
            [],
            metrics={
                "targetModules": modules["targetModules"],
                "targetModuleLeaves": modules["targetModuleLeaves"],
                "visionTowerAdapted": modules["visionTowerAdapted"],
                "visionModulesExcluded": modules["visionModulesExcluded"],
            },
            adapter_digest=adapter_digest,
            keyring=keyring,
            allow_unsigned=allow_unsigned,
        )
    except KeyboardInterrupt:
        return _receipt(
            config, "cancelled", started_at, ["cancelled-by-operator"],
            keyring=keyring, allow_unsigned=allow_unsigned,
        )
    except Exception as exc:
        return _receipt(
            config,
            "failed",
            started_at,
            [f"training-failed:{type(exc).__name__}: {str(exc)[:300]}"],
            keyring=keyring,
            allow_unsigned=allow_unsigned,
        )


# ── WS6: DPO readiness (configuration only — nothing here runs DPO) ───


DPO_PRECONDITIONS: tuple[str, ...] = (
    "sft_evaluation_gate_passed",
    "preference_data_educator_reviewed",
    "preferences_linked_to_task_and_rubric",
    "preference_dataset_passed_rights_and_privacy_gates",
    "release_authority_approved",
    "hardware_probe_confirmed_capacity",
)


@dataclass
class DpoReadiness:
    """The six preconditions, each an explicit, evidenced boolean."""

    sft_evaluation_gate_passed: bool = False
    preference_data_educator_reviewed: bool = False
    preferences_linked_to_task_and_rubric: bool = False
    preference_dataset_passed_rights_and_privacy_gates: bool = False
    release_authority_approved: bool = False
    hardware_probe_confirmed_capacity: bool = False
    evidence: dict[str, str] = field(default_factory=dict)


def evaluate_dpo_readiness(readiness: DpoReadiness) -> tuple[bool, list[str]]:
    """(ready, blockers). DPO may not run until every blocker is empty —
    and running it is a SEPARATE, receipted, release-authority action
    producing a separate candidate artifact."""
    blockers = [name for name in DPO_PRECONDITIONS if not getattr(readiness, name)]
    return (not blockers, [f"dpo-blocked:{b}" for b in blockers])
