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
  * **Training admission recomputed at the entry point (CC-29).** The
    config's ``baseApprovalState`` and the embedded preflight report are
    CLAIMS. Before any training work the entry point re-runs
    :func:`aivo_ml.acquisition.candidate_registry.training_admission`
    over the registry record and the signed snapshot document it was
    handed (``GovernedRunInputs``): a rejected registry record, a signed
    rejection on the ladder, a forged state without its chain, or a
    snapshot admitted for OTHER bytes than the config binds is refused
    with a receipt — the rejection alternate path is closed here, not
    only in preflight.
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
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import TYPE_CHECKING, Any

from aivo_ml.acquisition.receipts import (
    SigningRequired,
    sign_document,
    verify_document_signature,
)
from aivo_ml.receipts import SigningKeyring

if TYPE_CHECKING:  # runtime import is lazy: adapter_run imports this module
    from aivo_ml.training.adapter_run import (
        AdapterExample,
        ExperimentPlan,
        HeldOutGroups,
        TokenizerLike,
        TrainingSignals,
    )
    from aivo_ml.training.campaign_request import ImmutableCampaignRequest
    from aivo_ml.training.materialize import MaterializedInputs
    from aivo_ml.training.preflight import PreflightReport
    from aivo_ml.training.recipe import TrainingRecipe
    from aivo_ml.training.stop_conditions import ExternalSignals

#: The approved SHARED adapter tasks. Adding one is a reviewed change.
SHARED_ADAPTER_TASKS: tuple[str, ...] = ("pedagogy", "ela", "stem", "parent-educator", "safety")

#: aivo-ali-<task>[-<pool>]-v<semver>. The optional pool segment names the
#: ADR 0024 pool whose base the adapter is trained on (``tutor`` =
#: aivo-tutor, ``reasoner`` = aivo-reasoner): the two pools have different
#: bases, so the same task needs one adapter per base.
ADAPTER_POOLS: tuple[str, ...] = ("tutor", "reasoner")
ADAPTER_NAME_RE = re.compile(
    r"^aivo-ali-(?P<task>[a-z][a-z-]*?[a-z])(?:-(?P<pool>tutor|reasoner))?"
    r"-v(?P<version>\d+\.\d+(?:\.\d+)?)$"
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
    # CC-38: Qwen3.5 mixture-of-experts (``qwen3_5_moe``) — parity with
    # candidate_registry.MODEL_TYPE_ARCHITECTURES / LORA_TARGET_MODULE_ALLOWLIST
    # is test-pinned. Routed-expert projections are NOT on this list: a
    # bare-name target list adapts attention + the shared expert only, which
    # the registry's coverage report exposes as ``partial``.
    "qwen3_5_moe": ("q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"),
    # Reviewed for the deferred third comparator Qwen/Qwen3-8B-Base (CC-29
    # owner decision): a dense text-only Qwen3ForCausalLM stack, the same
    # seven projections. Parity with
    # candidate_registry.MODEL_TYPE_ARCHITECTURES["qwen3"] is test-pinned.
    "qwen3": ("q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"),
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


RUN_STATUSES: tuple[str, ...] = (
    "dry_run",
    "completed",
    "failed",
    "cancelled",
    "stopped",
    "refused",
    "blocked_real_env",
)


@dataclass
class GovernedRunInputs:
    """CC-30: what a REAL run needs beyond the config — the pinned
    experiment plan, the preflight report (every prerequisite verified),
    the source/template/skill-separated example sets and the run
    controls. ``tokenizer`` None means the snapshot's own tokenizer
    (``AutoTokenizer``, offline) behind :class:`HFTokenizerAdapter`."""

    plan: ExperimentPlan
    preflight: PreflightReport
    train_examples: Sequence[AdapterExample]
    validation_examples: Sequence[AdapterExample]
    heldout: HeldOutGroups
    tokenizer: TokenizerLike | None = None
    signals: TrainingSignals | None = None
    external: ExternalSignals | None = None
    resume_from: Path | None = None
    #: CC-29 admission evidence — the canonical registry record
    #: (``ml/acquisition-candidates/<slug>.json``) and the signed snapshot
    #: document (``ml/approvals/<slug>/00-snapshot.json``). The entry point
    #: recomputes ``training_admission`` from these itself; the preflight
    #: report's ``base-snapshot`` check is not taken on trust. Both None
    #: means no admission evidence: a real run is refused.
    registry_record: Mapping[str, Any] | None = None
    snapshot_document: Mapping[str, Any] | None = None
    #: C05: the SEALED materialization the examples above came from. A real
    #: run refuses ``None`` (``inputs-not-materialized``), re-verifies the
    #: seal before anything is loaded and again before dataset construction,
    #: and trains on the materialization's examples — never on a list a
    #: caller handed in beside it.
    materialization: MaterializedInputs | None = None
    #: C06: the immutable campaign request the release authority is signed
    #: over; a real run refuses ``None`` and any drift from plan / config /
    #: materialization / recipe (``campaign-request-drift:<field>``).
    campaign_request: ImmutableCampaignRequest | None = None
    #: C06: the closed recipe and its signed compatibility receipt (the
    #: FP8 recipe starts ``unverified`` and refuses until probed).
    recipe: TrainingRecipe | None = None
    compatibility_receipt: Mapping[str, Any] | None = None
    #: ``--stage matrix``: the bounded run's signed completed receipt and the
    #: authorized hyperparameter grid; a matrix plan without them is refused.
    bounded_receipt: Mapping[str, Any] | None = None
    matrix_grid: Mapping[str, Sequence[Any]] | None = None
    #: How the examples were admitted (``materialized`` or, for a dry run
    #: fed from a fixture JSONL, ``fixture-dry-run-only``).
    inputs_admission: str = "materialized"
    #: Problems the entry point met while RESOLVING these inputs (a recipe
    #: not in the registry, a materialization that failed or was blocked,
    #: a store transport that is unavailable): carried on every receipt and
    #: refusing a real run, so nothing is silently downgraded to None.
    resolution_issues: Sequence[str] = ()
    #: C07: called for every checkpoint the loop writes (path, sidecar
    #: manifest) — the campaign runner persists both remotely on the plan's
    #: cadence with readback verification. None = nothing beyond the disk.
    on_checkpoint: Callable[[Path, Mapping[str, Any]], None] | None = None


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
            f"adapter-name-invalid:{name}: expected aivo-ali-<task>[-<pool>]-v<semver> "
            f"(pool one of {', '.join(ADAPTER_POOLS)})"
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
        issues.append("no-target-modules-resolved: nothing outside the vision tower matched")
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


#: Config keys that describe WHERE a run writes, not WHAT it trains: outside
#: the config digest (hyperparameters pin, release authority) and outside
#: the per-entity policy scan (CC-30).
CONFIG_NON_PINNED_KEYS: frozenset[str] = frozenset({"outputDir"})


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
    #: C06: the SFT config's ``training.gradientCheckpointing`` — threaded
    #: through to the recipe check and the loader instead of being dropped.
    gradient_checkpointing: bool = True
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
            "gradientCheckpointing": self.gradient_checkpointing,
            "outputDir": self.output_dir,
        }

    def training_options(self) -> dict[str, Any]:
        """The ``training`` options a recipe must agree with."""
        return {
            "precision": self.precision,
            "quantization": self.quantization,
            "gradientCheckpointing": self.gradient_checkpointing,
        }

    def pinned_dict(self) -> dict[str, Any]:
        """The training-relevant projection: everything in :meth:`to_dict`
        except ``outputDir``, which is a HOST LOCATION (where the run writes),
        not a training dimension — a release authority bound to the config
        must not depend on the Pod's filesystem layout, and a path token
        such as ``/home/user`` is not a per-entity dimension."""
        return {k: v for k, v in self.to_dict().items() if k not in CONFIG_NON_PINNED_KEYS}

    def digest(self) -> str:
        return _digest(self.pinned_dict())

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
    extra: dict[str, Any] | None = None,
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
    for key, value in (extra or {}).items():
        payload.setdefault(key, value)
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
    run_inputs: GovernedRunInputs | None = None,
) -> dict[str, Any]:
    """Plan (dry run) or execute one governed QLoRA SFT run.

    DRY RUN (the default): validates the full configuration, verifies
    target-module candidates, and returns a signed ``dry_run`` receipt.
    No GPU, no weights, no dataset bytes are touched. With ``run_inputs``
    the CC-30 preflight report is embedded and every failing check is an
    issue on the receipt.

    REAL RUN: requires ``dry_run=False`` AND ``release_authority=True``
    AND a config with no validation issues and no release blockers AND
    (CC-29) ``training_admission`` recomputed here over the registry record
    and signed snapshot document in ``run_inputs`` — admitted — AND
    (CC-30) a preflight report whose every check is PASS. When
    torch/peft/CUDA are absent the outcome is ``blocked_real_env`` with a
    receipt — honest, never a silent skip and never a pass. On a real
    host, ``run_inputs`` (plan + preflight + admission evidence + separated
    example sets) is required; without it the run is refused before any
    weight is loaded. Every refusal is one signed ``refused`` receipt
    naming all the reasons at once; the admission verdict rides on it as
    ``trainingAdmission``.
    """
    started_at = _now()
    issues = config.validate(keyring)
    issues.extend(_plan_config_drift(config, run_inputs))
    # CC-29: the rejection alternate path closes HERE, before any training
    # work — not only in a preflight report the caller could have stale.
    admission_issues, admission = _training_admission(config, run_inputs, keyring)
    issues.extend(admission_issues)
    extra = _run_inputs_receipt_fields(run_inputs, admission)

    if dry_run:
        modules = verify_target_modules(config.architecture_family)
        preflight_issues = _preflight_issues(run_inputs)
        scope_issues = _scope_issues(config, run_inputs, keyring)
        return _receipt(
            config,
            "dry_run",
            started_at,
            issues + modules["issues"] + preflight_issues + scope_issues,
            metrics={"targetModuleCandidates": modules["targetModules"]},
            keyring=keyring,
            allow_unsigned=allow_unsigned,
            extra=extra,
        )

    if not release_authority:
        issues.append(
            "release-authority-required: a real training run requires the "
            "explicit release-authority acknowledgement"
        )
    issues.extend(config.release_blockers())
    issues.extend(_preflight_issues(run_inputs))
    # C05/C06: the sealed inputs, the closed recipe with its compatibility
    # receipt, the immutable campaign request and (matrix) the bounded
    # lineage — refused HERE, before the dependency and CUDA gates, so a
    # direct call cannot skip them any more than the CLI can.
    issues.extend(_scope_issues(config, run_inputs, keyring))
    if run_inputs is not None and run_inputs.inputs_admission != "materialized":
        issues.append(
            f"inputs-admission-refused:{run_inputs.inputs_admission}: only materialized "
            "release inputs may train; a fixture JSONL is dry-run only"
        )
    if issues:
        return _receipt(
            config,
            "refused",
            started_at,
            issues,
            keyring=keyring,
            allow_unsigned=allow_unsigned,
            extra=extra,
        )

    try:
        import peft  # noqa: F401
        import torch  # noqa: F401
        import transformers  # noqa: F401
    except ImportError as exc:
        # ``exc.name`` is None when the dependency IS installed but refuses to
        # import — transformers raising a version conflict from inside its
        # own import (CC-02: a user-site tokenizers shadowing the image's).
        # The receipt names the conflict; "dependency-unavailable:None" would
        # send the operator looking for a package that is present.
        missing = exc.name or (str(exc).strip().splitlines() or [type(exc).__name__])[0]
        return _receipt(
            config,
            "blocked_real_env",
            started_at,
            [f"dependency-unavailable:{missing}: real QLoRA training cannot run here"],
            keyring=keyring,
            allow_unsigned=allow_unsigned,
            extra=extra,
        )
    if not _cuda_available():
        return _receipt(
            config,
            "blocked_real_env",
            started_at,
            ["no-cuda-device: real QLoRA training requires a GPU"],
            keyring=keyring,
            allow_unsigned=allow_unsigned,
            extra=extra,
        )
    if run_inputs is None:
        # A GPU host with no plan / preflight / separated example sets: the
        # governed loop cannot run, and nothing else may.
        return _receipt(
            config,
            "refused",
            started_at,
            [
                "run-inputs-required: a real run needs a pinned experiment plan, a PASS "
                "preflight report and source/template/skill-separated example sets"
            ],
            keyring=keyring,
            allow_unsigned=allow_unsigned,
            extra=extra,
        )

    return _execute_real_run(config, started_at, keyring, allow_unsigned, run_inputs, extra)


#: The HEADED auto-classes, in order of preference. ``AutoModel`` maps a
#: config to the BASE model class (``Qwen2_5_VLModel``, ``Mistral3Model``,
#: …) — a model WITHOUT ``lm_head`` whose forward returns
#: ``last_hidden_state`` and never ``logits`` — so the loop's loss could not
#: be computed from it. Every current candidate is a vision-language
#: ``*ForConditionalGeneration`` checkpoint, which
#: ``AutoModelForImageTextToText`` instantiates; a text-only family falls
#: back to ``AutoModelForCausalLM``. The receipt records which one loaded.
HEADED_MODEL_LOADERS: tuple[str, ...] = ("AutoModelForImageTextToText", "AutoModelForCausalLM")


def load_headed_base_model(transformers: Any, snapshot_dir: str, **kwargs: Any) -> tuple[Any, str]:
    """``(model, loader_name)``: the first headed auto-class that accepts the
    snapshot's config. A loader that is absent from the installed
    ``transformers`` or that refuses the config (``ValueError`` — HF's
    "Unrecognized configuration class") is skipped; when none loads, the
    last error propagates (the envelope receipts it as ``failed``)."""
    last_error: Exception | None = None
    for name in HEADED_MODEL_LOADERS:
        loader = getattr(transformers, name, None)
        if loader is None:
            continue
        try:
            return loader.from_pretrained(snapshot_dir, **kwargs), name
        except ValueError as exc:
            last_error = exc
    raise RuntimeError(
        "no headed auto-class accepted the snapshot config "
        f"(tried {', '.join(HEADED_MODEL_LOADERS)}): {last_error}"
    )


def probe_model_logits(model: Any, tokenizer: Any) -> dict[str, Any]:
    """Fail-closed probe run BEFORE PEFT attachment and before the loop: one
    single-token forward (the EOS id, ``no_grad``) through the SAME
    ``logits_from_forward`` path the loop's loss uses. Refuses a model that
    emits no rank-3 logits (``model-emits-no-logits:<error>``) and a model
    whose logits dimension is SMALLER than the tokenizer's id range (an id
    the data can contain would index outside the loss). A logits dimension
    larger than the tokenizer (padded output embeddings — normal for the
    Qwen family) is recorded, not refused."""
    import torch

    from aivo_ml.evals.generation import logits_from_forward
    from aivo_ml.training.adapter_run import _model_device, tokenizer_vocab_size

    issues: list[str] = []
    eos = int(tokenizer.special_id("<|eos|>"))
    tokenizer_vocab = tokenizer_vocab_size(tokenizer)
    logits_vocab: int | None = None
    output_type: str | None = None
    was_training = bool(getattr(model, "training", False))
    if hasattr(model, "eval"):
        model.eval()
    try:
        with torch.no_grad():
            output = model(torch.tensor([[eos]], dtype=torch.long, device=_model_device(model)))
        output_type = type(output).__name__
        logits = logits_from_forward(output)
    except Exception as exc:
        issues.append(
            f"model-emits-no-logits:{type(exc).__name__}: {str(exc)[:200]} — the loop's "
            "loss needs [batch, seq, vocab] logits; load the HEADED model class"
        )
    else:
        logits_vocab = int(logits.size(-1))
    finally:
        if was_training and hasattr(model, "train"):
            model.train()
    if logits_vocab is not None:
        if tokenizer_vocab is not None and logits_vocab < tokenizer_vocab:
            issues.append(
                f"model-vocab-smaller-than-tokenizer:{logits_vocab}<{tokenizer_vocab}: a token "
                "id the data can contain would index outside the model's logits"
            )
        if eos >= logits_vocab:
            issues.append(f"eos-id-outside-model-vocab:{eos}>={logits_vocab}")
    return {
        "issues": issues,
        "logitsVocab": logits_vocab,
        "tokenizerVocab": tokenizer_vocab,
        "forwardOutputType": output_type,
        "probeTokenId": eos,
    }


def _plan_config_drift(config: QLoRAConfig, run_inputs: GovernedRunInputs | None) -> list[str]:
    """The plan the loop runs and the config the receipt/authority are bound
    to must agree on every hyperparameter both declare (gradient
    accumulation, batch size, sequence length, LoRA r/alpha/dropout, seed,
    learning rate) — otherwise the receipt would claim one schedule while
    another ran. Checked here at the envelope as well as in preflight."""
    if run_inputs is None:
        return []
    from aivo_ml.training.preflight import plan_config_drift_issues

    return plan_config_drift_issues(config.to_dict(), run_inputs.plan.to_dict())


def _cuda_available() -> bool:
    """The CUDA gate of :func:`run_qlora`, as its own seam so the envelope
    branches BEHIND it (failed / cancelled / completed receipts) can be
    exercised on a CPU host with a stubbed import surface; the gate itself
    is proven by the ``blocked_real_env`` tests."""
    import torch

    return bool(torch.cuda.is_available())


def _training_admission(
    config: QLoRAConfig,
    run_inputs: GovernedRunInputs | None,
    keyring: SigningKeyring | None,
) -> tuple[list[str], dict[str, Any] | None]:
    """CC-29 admission recomputed at the training entry point.

    ``(issues, verdict_dict)``: every ``training-admission:<reason>`` that
    refuses the run, and the :class:`AdmissionVerdict` as a receipt field.
    The verdict is :func:`training_admission` over the registry record and
    the signed snapshot document carried by ``run_inputs`` — a rejected
    registry record, a signed rejection on the ladder, a forged state
    without its chain, unverifiable signatures, and no evidence at all are
    each refused with the registry's own reason. An ADMITTED snapshot must
    also be the one the config binds: the same ``weightsDigest`` and the
    same ``architectureFamily`` — otherwise the admission proves other
    bytes than the run would load. ``run_inputs`` None keeps the legacy
    dry-run shape (no admission fields); a real run without run_inputs is
    refused separately before any weight is loaded.
    """
    if run_inputs is None:
        return [], None
    from aivo_ml.acquisition.candidate_registry import training_admission

    record = run_inputs.registry_record
    snapshot = run_inputs.snapshot_document
    verdict = training_admission(record, snapshot, keyring)
    issues = [f"training-admission:{i}" for i in verdict.issues]
    if snapshot is not None:
        weights = snapshot.get("weightsDigest")
        if weights != config.base_weights_digest:
            issues.append(
                f"training-admission:snapshot-weights-digest-not-the-config-base:{weights!r}!="
                f"{config.base_weights_digest!r}: the admitted snapshot is not the base this "
                "run would load"
            )
    if record is not None:
        family = record.get("architectureFamily")
        if family != config.architecture_family:
            issues.append(
                f"training-admission:architecture-family-not-the-registry-record:"
                f"{config.architecture_family!r}!={family!r}"
            )
    return issues, verdict.to_dict()


def _preflight_issues(run_inputs: GovernedRunInputs | None) -> list[str]:
    """Every failing preflight check as an issue; none when no preflight
    was supplied (the dry-run keeps its historical shape) — a REAL run
    without run_inputs is refused separately."""
    if run_inputs is None:
        return []
    report = run_inputs.preflight
    if report.may_execute:
        return []
    return [f"preflight:{reason}" for reason in report.reasons()] or [
        f"preflight:{report.status}: no check passed"
    ]


def _latest_approval_at(snapshot_document: Mapping[str, Any] | None) -> str | None:
    """The instant of the base snapshot's newest signed rung (the current
    approval a bounded receipt must not predate)."""
    if not snapshot_document:
        return None
    instants = [
        str(a.get("decidedAt") or "")
        for a in snapshot_document.get("approvals") or []
        if isinstance(a, Mapping) and a.get("decidedAt")
    ]
    return max(instants) if instants else None


def _matrix_issues(
    config: QLoRAConfig, run_inputs: GovernedRunInputs, keyring: SigningKeyring | None
) -> list[str]:
    """``--stage matrix`` (CLI or direct call): the bounded run's signed,
    completed, non-quarantined receipt for the SAME admitted lineage and
    only authorized hyperparameter changes."""
    from aivo_ml.training.adapter_run import (
        matrix_admission_issues,
        matrix_lineage_issues,
        receipt_signature_issues,
    )

    receipt = run_inputs.bounded_receipt
    if receipt is None:
        return [
            "bounded-receipt-required: a matrix run needs the bounded run's signed completed "
            "receipt (--bounded-receipt)"
        ]
    recipe = run_inputs.recipe
    issues = [f"matrix-admission:{i}" for i in matrix_admission_issues(receipt, run_inputs.plan)]
    issues.extend(f"matrix-admission:{i}" for i in receipt_signature_issues(receipt, keyring))
    if run_inputs.matrix_grid is None:
        issues.append("matrix-admission:matrix-grid-missing")
    issues.extend(
        f"matrix-admission:{i}"
        for i in matrix_lineage_issues(
            receipt,
            run_inputs.plan,
            base_weights_digest=config.base_weights_digest,
            dataset_manifest_digest=config.dataset_manifest_digest,
            recipe_id=recipe.recipe_id if recipe is not None else None,
            grid=run_inputs.matrix_grid,
            base_approved_at=_latest_approval_at(run_inputs.snapshot_document),
            hardware_profile=recipe.hardware_profile if recipe is not None else None,
        )
    )
    return issues


def _scope_issues(
    config: QLoRAConfig, run_inputs: GovernedRunInputs | None, keyring: SigningKeyring | None
) -> list[str]:
    """C05/C06 at the entry point: sealed materialization, closed recipe +
    compatibility receipt, immutable campaign request, matrix lineage.
    None when there are no run inputs (the legacy dry-run shape; a real run
    without run inputs is refused separately)."""
    if run_inputs is None:
        return []
    from aivo_ml.training.campaign_request import campaign_request_drift_issues
    from aivo_ml.training.materialize import reverify_sealed
    from aivo_ml.training.recipe import compatibility_issues, sft_config_option_issues

    issues: list[str] = [f"input-resolution:{i}" for i in run_inputs.resolution_issues]
    pins = run_inputs.preflight.pins
    materialization = run_inputs.materialization
    if materialization is None:
        issues.append(
            "inputs-not-materialized: a real run trains only on inputs materialized from the "
            "signed release (train_qlora.py --release-id … --materialize-dir …)"
        )
    else:
        if materialization.dataset_manifest_digest != config.dataset_manifest_digest:
            issues.append(
                f"materialization-dataset-digest-mismatch:{materialization.dataset_manifest_digest}"
                f"!={config.dataset_manifest_digest}"
            )
        if pins.dataset_release_id and materialization.release_id != pins.dataset_release_id:
            issues.append(
                f"materialization-release-id-not-pinned:{materialization.release_id}!="
                f"{pins.dataset_release_id}"
            )
        issues.extend(reverify_sealed(materialization.descriptor_path))
        if (
            list(run_inputs.train_examples) != list(materialization.train_examples)
            or list(run_inputs.validation_examples) != list(materialization.validation_examples)
            or run_inputs.heldout != materialization.heldout
        ):
            issues.append(
                "examples-not-from-materialization: the run inputs carry examples or held-out "
                "groups that are not the sealed materialization's"
            )
    recipe = run_inputs.recipe
    if recipe is None:
        issues.append("recipe-required: a real run needs a closed training recipe (--recipe-id)")
    else:
        issues.extend(sft_config_option_issues(config.training_options(), recipe))
        if recipe.architecture_family != config.architecture_family:
            issues.append(
                f"recipe-architecture-mismatch:{recipe.architecture_family}!="
                f"{config.architecture_family}"
            )
        issues.extend(
            compatibility_issues(
                recipe,
                run_inputs.compatibility_receipt,
                expected_weights_digest=config.base_weights_digest,
                keyring=keyring,
            )
        )
    request = run_inputs.campaign_request
    if request is None:
        issues.append(
            "campaign-request-required: a real run needs the immutable campaign request the "
            "release authority is signed over"
        )
    else:
        issues.extend(f"campaign-request:{i}" for i in request.validate())
        issues.extend(
            campaign_request_drift_issues(
                request,
                plan=run_inputs.plan.to_dict(),
                config_digest=config.digest(),
                base_weights_digest=config.base_weights_digest,
                base_tokenizer_digest=pins.tokenizer_digest,
                dataset_release_id=pins.dataset_release_id,
                dataset_manifest_digest=config.dataset_manifest_digest,
                release_manifest_digest=(
                    materialization.release_manifest_digest if materialization else None
                ),
                materialization_digest=materialization.digest if materialization else None,
                container_digest=pins.container_digest,
                recipe_id=recipe.recipe_id if recipe else None,
                recipe_version=recipe.version if recipe else None,
            )
        )
    if run_inputs.plan.stage == "matrix":
        issues.extend(_matrix_issues(config, run_inputs, keyring))
    return sorted(dict.fromkeys(issues))


def _run_inputs_receipt_fields(
    run_inputs: GovernedRunInputs | None, admission: dict[str, Any] | None = None
) -> dict[str, Any]:
    if run_inputs is None:
        return {}
    report = run_inputs.preflight.to_dict()
    materialization = run_inputs.materialization
    recipe = run_inputs.recipe
    request = run_inputs.campaign_request
    heldout = materialization.heldout if materialization is not None else run_inputs.heldout
    return {
        "planDigest": run_inputs.plan.digest(),
        "trainingAdmission": admission,
        "runId": run_inputs.plan.run_id,
        "campaignId": run_inputs.plan.campaign_id,
        "stage": run_inputs.plan.stage,
        "preflight": report,
        "preflightDigest": report["digest"],
        "preflightStatus": report["status"],
        "preflightMayExecute": report["mayExecute"],
        "pins": report["pins"],
        "heldOutGroups": heldout.to_dict(),
        "inputsAdmission": run_inputs.inputs_admission,
        "materializedInputsDigest": materialization.digest if materialization else None,
        "materialization": materialization.summary() if materialization else None,
        "campaignRequestDigest": request.digest() if request is not None else None,
        "recipeId": recipe.recipe_id if recipe is not None else None,
        "recipeVersion": recipe.version if recipe is not None else None,
        "recipeDigest": recipe.digest() if recipe is not None else None,
    }


def _execute_real_run(
    config: QLoRAConfig,
    started_at: str,
    keyring: SigningKeyring | None,
    allow_unsigned: bool,
    run_inputs: GovernedRunInputs,
    inputs_fields: dict[str, Any],
) -> dict[str, Any]:
    """The real GPU path. Exercised only on a real training host — every
    guard before this point has passed (deps, CUDA, authority, admission,
    preflight). ``inputs_fields`` are the exact-input receipt fields the
    entry point computed (plan, preflight, admission verdict, held-out
    groups); every exit below carries them."""
    import peft as peft_module
    import torch
    import transformers
    from peft import LoraConfig, get_peft_model
    from transformers import AutoTokenizer, BitsAndBytesConfig

    # CC-30: the instrumented loop (aivo_ml.training.adapter_run) runs
    # INSIDE this governance envelope — instrumentation, stop/rollback,
    # cancellation, digest-verified checkpoints, signed run receipt on
    # every exit. Saving uses safetensors ONLY and never merges into
    # the base.
    from aivo_ml.training.adapter_run import (
        PEFT_SUBDIR,
        AdapterDataset,
        HFTokenizerAdapter,
        ReceiptContext,
        train_adapter,
        validation_separation_issues,
    )
    from aivo_ml.training.materialize import reverify_sealed
    from aivo_ml.training.recipe import RecipeFramework, apply_recipe
    from aivo_ml.training.snapshot_binding import verify_snapshot_binding

    materialization = run_inputs.materialization
    recipe = run_inputs.recipe
    request = run_inputs.campaign_request
    if materialization is None or recipe is None or request is None:
        # run_qlora refused these already; the real path never proceeds
        # on an unbound scope whatever called it.
        return _receipt(
            config,
            "refused",
            started_at,
            ["governed-scope-unbound: materialization, recipe and campaign request are required"],
            keyring=keyring,
            allow_unsigned=allow_unsigned,
            extra=inputs_fields,
        )

    torch.manual_seed(config.seed)
    try:
        # C05 (1/3): the sealed inputs, re-hashed BEFORE any weight is opened.
        seal = reverify_sealed(materialization.descriptor_path)
        if seal:
            return _receipt(
                config,
                "refused",
                started_at,
                seal,
                keyring=keyring,
                allow_unsigned=allow_unsigned,
                extra=inputs_fields,
            )
        # C05 (2/3): the snapshot directory IS the approved bytes — every
        # manifest file, no extras, no escapes, tokenizer/config files
        # individually, the weights + signed ladder — before any HF load.
        binding = verify_snapshot_binding(
            config.base_snapshot_dir,
            run_inputs.snapshot_document,
            config.base_weights_digest,
            run_inputs.preflight.pins.tokenizer_digest,
            keyring,
            architecture_family=config.architecture_family,
        )
        binding_fields = {**inputs_fields, "snapshotBinding": binding.to_dict()}
        if not binding.ok:
            return _receipt(
                config,
                "refused",
                started_at,
                [f"snapshot-binding:{i}" for i in binding.issues],
                keyring=keyring,
                allow_unsigned=allow_unsigned,
                extra=binding_fields,
            )
        # C06: load under the closed recipe — quantization, compute dtype,
        # attention backend and device placement are its loader kwargs.
        load_kwargs = recipe.loader_kwargs(torch)
        quant_kwargs = recipe.quantization_kwargs(torch)
        if quant_kwargs is not None:
            load_kwargs["quantization_config"] = BitsAndBytesConfig(**quant_kwargs)
        # The HEADED model (lm_head, forward -> logits): every current
        # candidate is a *ForConditionalGeneration checkpoint, loaded by
        # AutoModelForImageTextToText; a text-only family falls back to
        # AutoModelForCausalLM. AutoModel would hand back the headless base
        # model (last_hidden_state only) and the loop could compute no loss.
        model, loader_name = load_headed_base_model(
            transformers,
            config.base_snapshot_dir,
            local_files_only=True,
            trust_remote_code=False,
            **load_kwargs,
        )
        applied = apply_recipe(
            model, recipe, RecipeFramework(torch=torch, peft=peft_module, transformers=transformers)
        )
        recipe_fields = {**binding_fields, "appliedRecipe": applied.to_dict()}
        if not applied.ok:
            return _receipt(
                config,
                "refused",
                started_at,
                applied.issues,
                metrics={"modelLoader": loader_name},
                keyring=keyring,
                allow_unsigned=allow_unsigned,
                extra=recipe_fields,
            )
        tokenizer = run_inputs.tokenizer or HFTokenizerAdapter(
            AutoTokenizer.from_pretrained(
                config.base_snapshot_dir, local_files_only=True, trust_remote_code=False
            )
        )
        modules = verify_target_modules(
            config.architecture_family, model, adapt_vision_tower=config.adapt_vision_tower
        )
        if not modules["verified"]:
            return _receipt(
                config,
                "refused",
                started_at,
                modules["issues"],
                metrics={"modelLoader": loader_name},
                keyring=keyring,
                allow_unsigned=allow_unsigned,
                extra=recipe_fields,
            )
        # Fail closed BEFORE PEFT attachment: the loaded model must emit the
        # logits the loop's loss consumes, over at least the tokenizer's ids.
        probe = probe_model_logits(model, tokenizer)
        probe_fields = {k: v for k, v in probe.items() if k != "issues"}
        if probe["issues"]:
            return _receipt(
                config,
                "refused",
                started_at,
                probe["issues"],
                metrics={"modelLoader": loader_name, **probe_fields},
                keyring=keyring,
                allow_unsigned=allow_unsigned,
                extra=recipe_fields,
            )
        lora = LoraConfig(
            r=config.lora_r,
            lora_alpha=config.lora_alpha,
            lora_dropout=config.lora_dropout,
            target_modules=modules["targetModules"],
            task_type="CAUSAL_LM",
        )
        peft_model = get_peft_model(model, lora)
        # The examples are the MATERIALIZATION's — never a list handed in
        # beside it (run_qlora refused any such disagreement already).
        separation = validation_separation_issues(
            materialization.train_examples,
            materialization.validation_examples,
            materialization.heldout,
        )
        if separation:
            return _receipt(
                config,
                "refused",
                started_at,
                [f"validation-separation:{i}" for i in separation],
                metrics={"modelLoader": loader_name, **probe_fields},
                keyring=keyring,
                allow_unsigned=allow_unsigned,
                extra=recipe_fields,
            )
        # C05 (3/3): the seal again, immediately before dataset construction.
        seal = reverify_sealed(materialization.descriptor_path)
        if seal:
            return _receipt(
                config,
                "refused",
                started_at,
                seal,
                metrics={"modelLoader": loader_name, **probe_fields},
                keyring=keyring,
                allow_unsigned=allow_unsigned,
                extra=recipe_fields,
            )
        plan = run_inputs.plan
        dataset = AdapterDataset(materialization.train_examples, tokenizer, plan.sequence_length)
        validation = AdapterDataset(
            materialization.validation_examples, tokenizer, plan.sequence_length
        )
        context = ReceiptContext(
            config_digest=config.digest(),
            base_weights_digest=config.base_weights_digest,
            dataset_manifest_digest=config.dataset_manifest_digest,
            tokenizer_digest=run_inputs.preflight.pins.tokenizer_digest,
            pins=run_inputs.preflight.pins.to_dict(),
            preflight=run_inputs.preflight.to_dict(),
            heldout=materialization.heldout,
            attachment={
                "attached": modules["targetModules"],
                "targetModuleLeaves": modules["targetModuleLeaves"],
                "visionTowerAdapted": modules["visionTowerAdapted"],
                "visionModulesExcluded": modules["visionModulesExcluded"],
                "loraR": config.lora_r,
                "loraAlpha": config.lora_alpha,
                "loraDropout": config.lora_dropout,
            },
            materialization_digest=materialization.digest,
            campaign_request_digest=request.digest(),
            recipe_id=recipe.recipe_id,
            recipe_version=recipe.version,
            snapshot_binding=binding.to_dict(),
            applied_recipe=applied.to_dict(),
        )
        inputs_fields = recipe_fields
        out_dir = Path(config.output_dir) / config.adapter_name / plan.run_id
        result = train_adapter(
            peft_model,
            dataset,
            plan,
            out_dir=out_dir,
            context=context,
            validation=validation,
            signals=run_inputs.signals,
            external=run_inputs.external,
            resume_from=run_inputs.resume_from,
            keyring=keyring,
            allow_unsigned=allow_unsigned,
            on_checkpoint=run_inputs.on_checkpoint,
        )
        adapter_digest: str | None = None
        peft_digest: str | None = None
        peft_config_digest: str | None = None
        if result.status == "completed":
            # The PEFT-format copy (loadable by peft — and by the serving
            # loader, C07) next to the receipted trainable-state export; both
            # safetensors, neither merged.
            peft_dir = out_dir / PEFT_SUBDIR
            peft_dir.mkdir(parents=True, exist_ok=True)
            peft_model.save_pretrained(str(peft_dir), safe_serialization=True)
            peft_file = peft_dir / "adapter_model.safetensors"
            peft_config_file = peft_dir / "adapter_config.json"
            peft_digest = (
                "sha256:" + hashlib.sha256(peft_file.read_bytes()).hexdigest()
                if peft_file.is_file()
                else None
            )
            peft_config_digest = (
                "sha256:" + hashlib.sha256(peft_config_file.read_bytes()).hexdigest()
                if peft_config_file.is_file()
                else None
            )
            adapter_digest = (result.adapter_artifact or {}).get("sha256")
        run_receipt = result.receipt
        return _receipt(
            config,
            result.status,
            started_at,
            list(run_receipt.get("issues") or []),
            metrics={
                "modelLoader": loader_name,
                **probe_fields,
                "targetModules": modules["targetModules"],
                "targetModuleLeaves": modules["targetModuleLeaves"],
                "visionTowerAdapted": modules["visionTowerAdapted"],
                "visionModulesExcluded": modules["visionModulesExcluded"],
                **(run_receipt.get("metrics") or {}),
            },
            adapter_digest=adapter_digest,
            keyring=keyring,
            allow_unsigned=allow_unsigned,
            extra={
                **inputs_fields,
                "adapterRunReceiptDigest": _digest(
                    {k: v for k, v in run_receipt.items() if k != "signature"}
                ),
                # relative to config.output_dir: receipts carry no host paths
                "adapterRunDir": f"{config.adapter_name}/{plan.run_id}",
                "peftAdapterDigest": peft_digest,
                "peftAdapterConfigDigest": peft_config_digest,
                "stopDecision": run_receipt.get("stopDecision"),
                "quarantine": run_receipt.get("quarantine"),
                "gpuEvidence": run_receipt.get("gpuEvidence"),
            },
        )
    except KeyboardInterrupt:
        # every exit carries the exact inputs — the cancelled path included
        return _receipt(
            config,
            "cancelled",
            started_at,
            ["cancelled-by-operator"],
            keyring=keyring,
            allow_unsigned=allow_unsigned,
            extra=inputs_fields,
        )
    except Exception as exc:
        return _receipt(
            config,
            "failed",
            started_at,
            [f"training-failed:{type(exc).__name__}: {str(exc)[:300]}"],
            keyring=keyring,
            allow_unsigned=allow_unsigned,
            extra=inputs_fields,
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
