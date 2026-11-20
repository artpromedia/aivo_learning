"""The instrumented adapter-training run (CC-30).

``aivo_ml.training.qlora`` is the governance ENVELOPE (what may be trained,
by whom, from which inputs). This module is the LOOP inside it, written so
every guarantee the mission demands is a tested behaviour on a CPU toy and
the same code path on the Pod:

  * **shared adapter only** — the plan, every path and every artifact name
    is scanned for per-learner / tenant / school / district dimensions and
    refused at validation; the loop trains ONLY the parameters that
    ``requires_grad`` (the adapter) — base and vision weights are frozen and
    proven unchanged;
  * **source / template / skill-separated validation** — the validation set
    must live entirely inside declared held-out groups the training set
    never touches (:func:`validation_separation_issues`);
  * **instrumentation** — train / validation loss, per-slice validation
    before and after, token and example distribution by source / template /
    skill / tutor / slice, gradient norm, learning rate, host / GPU memory,
    throughput, wall time, cost estimate, checkpoints;
  * **stop / rollback** — :mod:`stop_conditions` decides; the loop rolls
    back to the last VERIFIED checkpoint or quarantines the run;
  * **cancellation, interruption, resume** — SIGINT/SIGTERM and a cancel
    flag produce a ``cancelled`` receipt with a checkpoint; a crash produces
    ``failed``; ``resume_from`` restores adapter, optimizer, RNG and step
    from a digest-verified checkpoint written by the shared saver and
    refuses a checkpoint from another plan or with drifted bytes;
  * **reproducibility** — batch order is a pure function of (seed, step,
    micro-batch); :func:`compare_runs` checks two receipts against the
    plan's declared tolerance;
  * **the schedule the receipt claims is the schedule that ran** — the
    plan pins ``gradientAccumulation``; the optimizer steps once per
    ``grad_accum_steps`` micro-batches and every telemetry record is one
    optimizer step; a plan carrying a key the loop does not implement is
    refused rather than silently dropped;
  * **device and dtype agnostic** — batches are moved to the device the
    trainable parameters live on (CUDA on the Pod, CPU on the toy), the
    loss is computed in fp32 from whatever dtype the model emits, and the
    frozen-weights digest hashes raw storage bytes (bf16 / fp16 / int8 /
    bitsandbytes uint8) in bounded chunks — no numpy dtype round-trip;
  * **safetensors only, never merged** — the adapter is exported as the
    trainable state alone; base bytes are never written;
  * **a signed receipt on EVERY exit** (completed / failed / cancelled /
    stopped / refused) with the exact inputs and GPU evidence fields (null
    and BLOCKED_REAL_ENV when there is no GPU — never invented);
  * **the full automated suite after each candidate** —
    :func:`evaluate_candidate` runs CC-04's ``run_suite`` and records a
    harness result that is never, by itself, a qualification;
  * **immutable object storage** through the CC-02/03 key layout
    (:func:`upload_run_artifacts`); no credential → BLOCKED_REAL_ENV.

The low-rank adapter here (:func:`attach_low_rank_adapters`) is the
CPU-fixture adapter that lets every guarantee be exercised without PEFT.
On the Pod the model handed to :func:`train_adapter` is the PEFT model
``qlora._execute_real_run`` built; the loop only ever sees "the trainable
parameters", so the path is the same.
"""

from __future__ import annotations

import contextlib
import hashlib
import json
import math
import os
import platform
import re
import signal
import sys
import time
from collections.abc import Callable, Iterator, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Protocol

from aivo_ml.acquisition.receipts import (
    SigningRequired,
    sign_document,
    verify_document_signature,
)
from aivo_ml.acquisition.service import acquiring_build_sha, acquiring_container_digest
from aivo_ml.checkpoints import (
    CheckpointRefused,
    file_sha256,
    load_payload,
    save_payload,
    verify_file_digest,
)
from aivo_ml.receipts import SigningKeyring
from aivo_ml.training.model import _torch
from aivo_ml.training.preflight import digest_of, find_per_entity_dimensions
from aivo_ml.training.qlora import validate_adapter_name
from aivo_ml.training.stop_conditions import (
    ExternalSignals,
    StopDecision,
    StopMonitor,
    StopPolicy,
    estimate_cost_usd,
)

RECEIPT_KIND = "adapter-run-receipt/1"
CHECKPOINT_MANIFEST_KIND = "adapter-run-checkpoint/1"
EVALUATION_KIND = "adapter-candidate-evaluation/1"
ADAPTER_CONFIG_KIND = "aivo-adapter-config/1"
ADAPTER_FILENAME = "adapter_model.safetensors"
ADAPTER_CONFIG_FILENAME = "adapter_config.json"
RECEIPT_FILENAME = "receipt.json"
QUARANTINE_FILENAME = "QUARANTINE"
#: C07: where the envelope writes the PEFT-format copy of a completed
#: adapter (``peft_model.save_pretrained``) — the pair the serving loader
#: consumes; the receipted export above is the loop's trainable state.
PEFT_SUBDIR = "peft"
CHECKPOINT_MANIFEST_SUFFIX = ".manifest.json"
MERGE_POLICY = "adapter-stored-separately; never merged into base weights"
SIGNER = "aivo_ml.training.adapter_run"

RUN_STATUSES: tuple[str, ...] = (
    "completed",
    "failed",
    "cancelled",
    "stopped",
    "refused",
)
RUN_STAGES: tuple[str, ...] = ("bounded", "matrix")
IGNORE_INDEX = -100

_HEX64 = r"[0-9a-f]{64}"
_SEG = r"[A-Za-z0-9][A-Za-z0-9._-]{0,127}"
_FILE = r"[A-Za-z0-9][A-Za-z0-9._-]{0,255}"
OBJECT_KEY_PATTERNS: dict[str, re.Pattern[str]] = {
    "adapters": re.compile(
        rf"^adapters/(?P<adapter_name>{_SEG})/(?P<sha256>{_HEX64})/(?P<filename>{_FILE})$"
    ),
    "pretrain-models": re.compile(
        rf"^pretrain-models/(?P<model_id>{_SEG})/(?P<model_version>{_SEG})/(?P<sha256>{_HEX64})/(?P<filename>{_FILE})$"
    ),
    "checkpoints": re.compile(
        rf"^checkpoints/(?P<campaign_id>{_SEG})/(?P<run_id>{_SEG})/step-(?P<step>\d+)/"
        rf"(?P<sha256>{_HEX64})/(?P<filename>{_FILE})$"
    ),
    "receipts": re.compile(rf"^receipts/(?P<kind>{_SEG})/(?P<sha256>{_HEX64})\.json$"),
}


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


# ── tokenizer contract ─────────────────────────────────────────────────


class TokenizerLike(Protocol):
    def encode(self, text: str, add_bos: bool = False, add_eos: bool = False) -> list[int]: ...

    def special_id(self, token: str) -> int: ...


class HFTokenizerAdapter:
    """A ``transformers`` tokenizer behind the :class:`TokenizerLike`
    contract the loop uses (the BPE toy tokenizer already satisfies it).
    Refuses a tokenizer without an EOS id; a missing PAD id falls back to
    EOS (pad positions are masked from the loss regardless)."""

    def __init__(self, tokenizer: Any):
        self._tok = tokenizer
        eos = getattr(tokenizer, "eos_token_id", None)
        if eos is None:
            raise ValueError("tokenizer has no eos_token_id — cannot terminate responses")
        bos = getattr(tokenizer, "bos_token_id", None)
        pad = getattr(tokenizer, "pad_token_id", None)
        self._ids = {
            "<|eos|>": int(eos),
            "<|bos|>": int(bos) if bos is not None else int(eos),
            "<|pad|>": int(pad) if pad is not None else int(eos),
        }

    def encode(self, text: str, add_bos: bool = False, add_eos: bool = False) -> list[int]:
        ids = [int(i) for i in self._tok.encode(text, add_special_tokens=False)]
        if add_bos:
            ids = [self._ids["<|bos|>"], *ids]
        if add_eos:
            ids = [*ids, self._ids["<|eos|>"]]
        return ids

    def special_id(self, token: str) -> int:
        try:
            return self._ids[token]
        except KeyError as exc:
            raise KeyError(f"unknown special token {token!r}") from exc

    @property
    def vocab_size(self) -> int | None:
        """The number of ids the tokenizer can emit (``len(tokenizer)`` —
        base vocabulary PLUS added tokens, which is what bounds the ids the
        loop feeds the model); None when the wrapped tokenizer reports
        neither a length nor a ``vocab_size``."""
        return tokenizer_vocab_size(self._tok)


def tokenizer_vocab_size(tokenizer: Any) -> int | None:
    """``len(tokenizer)`` when it has a length (HF tokenizers count added
    tokens there), else its ``vocab_size`` attribute, else None."""
    try:
        return len(tokenizer)
    except TypeError:
        pass
    declared = getattr(tokenizer, "vocab_size", None)
    if isinstance(declared, bool):
        return None
    return int(declared) if isinstance(declared, int) else None


# ── examples, held-out groups, separation ──────────────────────────────

GROUP_FIELDS: tuple[str, ...] = ("sourceDocumentId", "templateFamily", "skillFamily")
DISTRIBUTION_FIELDS: tuple[str, ...] = ("source", "template", "skill", "tutor", "slice")


@dataclass(frozen=True)
class AdapterExample:
    """One supervised pair with the metadata the loop tracks and the
    validation split is separated by."""

    prompt: str
    response: str
    source_document_id: str
    template_family: str
    skill_family: str
    tutor: str = "shared"
    slice: str = "general"

    def validate(self) -> list[str]:
        issues: list[str] = []
        for name in (
            "prompt",
            "response",
            "source_document_id",
            "template_family",
            "skill_family",
            "tutor",
            "slice",
        ):
            if not str(getattr(self, name)).strip():
                issues.append(f"empty:{name}")
        meta = {
            "tutor": self.tutor,
            "slice": self.slice,
            "templateFamily": self.template_family,
            "skillFamily": self.skill_family,
        }
        issues.extend(f"per-entity-dimension:{hit}" for hit in find_per_entity_dimensions(meta))
        return issues

    def groups(self) -> dict[str, str]:
        return {
            "source": self.source_document_id,
            "template": self.template_family,
            "skill": self.skill_family,
            "tutor": self.tutor,
            "slice": self.slice,
        }

    @classmethod
    def from_record(cls, row: Mapping[str, Any]) -> AdapterExample:
        return cls(
            prompt=str(row.get("prompt", "")),
            response=str(row.get("response", "")),
            source_document_id=str(row.get("sourceDocumentId", "")),
            template_family=str(row.get("templateFamily", "")),
            skill_family=str(row.get("skillFamily", "")),
            tutor=str(row.get("tutor", "shared")),
            slice=str(row.get("slice", "general")),
        )


@dataclass(frozen=True)
class HeldOutGroups:
    """The groups validation is drawn from and training may never touch."""

    source_document_ids: frozenset[str] = frozenset()
    template_families: frozenset[str] = frozenset()
    skill_families: frozenset[str] = frozenset()

    def contains(self, example: AdapterExample) -> dict[str, bool]:
        return {
            "source": example.source_document_id in self.source_document_ids,
            "template": example.template_family in self.template_families,
            "skill": example.skill_family in self.skill_families,
        }

    def to_dict(self) -> dict[str, list[str]]:
        return {
            "sourceDocumentIds": sorted(self.source_document_ids),
            "templateFamilies": sorted(self.template_families),
            "skillFamilies": sorted(self.skill_families),
        }


def validation_separation_issues(
    train: Sequence[AdapterExample],
    validation: Sequence[AdapterExample],
    heldout: HeldOutGroups,
) -> list[str]:
    """Empty = validation is source-, template- AND skill-separated.

    Every validation example must fall in at least one held-out group on
    EACH dimension that has held-out members; no training example may
    fall in any held-out group; no (prompt, response) may appear on both
    sides. An empty validation set or an empty held-out dimension is an
    issue: a run without separated validation cannot claim a held-out
    slice improved.
    """
    issues: list[str] = []
    if not validation:
        issues.append("validation-empty")
    for name, members in (
        ("source", heldout.source_document_ids),
        ("template", heldout.template_families),
        ("skill", heldout.skill_families),
    ):
        if not members:
            issues.append(f"held-out-{name}-empty")
    for index, example in enumerate(train):
        for name, in_group in heldout.contains(example).items():
            if in_group:
                issues.append(f"train-contains-held-out-{name}:{index}")
    for index, example in enumerate(validation):
        membership = heldout.contains(example)
        for name, flag in membership.items():
            if not flag:
                issues.append(f"validation-{name}-not-held-out:{index}")
    seen = {(e.prompt, e.response) for e in train}
    for index, example in enumerate(validation):
        if (example.prompt, example.response) in seen:
            issues.append(f"train-validation-duplicate:{index}")
    return issues


# ── the plan ───────────────────────────────────────────────────────────


@dataclass(frozen=True)
class ExperimentPlan:
    """Everything that determines one run's schedule. Content-addressed."""

    adapter_name: str
    run_id: str
    campaign_id: str
    max_steps: int
    checkpoint_every: int
    validate_every: int
    stage: str = "bounded"
    matrix_id: str | None = None
    seed: int = 20260828
    learning_rate: float = 2e-4
    warmup_steps: int = 0
    weight_decay: float = 0.0
    grad_clip: float = 1.0
    batch_size: int = 1
    #: micro-batches per optimizer step (``gradientAccumulation``): the
    #: effective batch is ``batch_size * grad_accum_steps``.
    grad_accum_steps: int = 1
    sequence_length: int = 2048
    lora_r: int = 16
    lora_alpha: int = 32
    lora_dropout: float = 0.05
    reproducibility_tolerance: float = 1e-6
    prompt_version: str = "aivo-ali-pedagogy-prompt/1"
    schema_version: str = "aivo-ali-tutor-decision/1"
    stop_policy: StopPolicy = field(default_factory=StopPolicy)

    def to_dict(self) -> dict[str, Any]:
        return {
            "adapterName": self.adapter_name,
            "runId": self.run_id,
            "campaignId": self.campaign_id,
            "stage": self.stage,
            "matrixId": self.matrix_id,
            "seed": self.seed,
            "maxSteps": self.max_steps,
            "checkpointEvery": self.checkpoint_every,
            "validateEvery": self.validate_every,
            "learningRate": self.learning_rate,
            "warmupSteps": self.warmup_steps,
            "weightDecay": self.weight_decay,
            "gradClip": self.grad_clip,
            "batchSize": self.batch_size,
            "gradientAccumulation": self.grad_accum_steps,
            "sequenceLength": self.sequence_length,
            "loraR": self.lora_r,
            "loraAlpha": self.lora_alpha,
            "loraDropout": self.lora_dropout,
            "reproducibilityTolerance": self.reproducibility_tolerance,
            "promptVersion": self.prompt_version,
            "schemaVersion": self.schema_version,
            "stopPolicy": self.stop_policy.to_dict(),
        }

    def digest(self) -> str:
        return digest_of(self.to_dict())

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> ExperimentPlan:
        """Refuses a key the loop does not implement (``unknown-plan-key:<k>``)
        — a pinned field must never be dropped silently; ``$``-prefixed keys
        are annotations."""
        unknown = sorted(str(k) for k in raw if not str(k).startswith("$") and k not in PLAN_KEYS)
        if unknown:
            raise ValueError("plan refused: " + "; ".join(f"unknown-plan-key:{k}" for k in unknown))
        return cls(
            adapter_name=str(raw.get("adapterName", "")),
            run_id=str(raw.get("runId", "")),
            campaign_id=str(raw.get("campaignId", "")),
            max_steps=int(raw.get("maxSteps", 0)),
            checkpoint_every=int(raw.get("checkpointEvery", 0)),
            validate_every=int(raw.get("validateEvery", 0)),
            stage=str(raw.get("stage", "bounded")),
            matrix_id=raw.get("matrixId"),
            seed=int(raw.get("seed", 20260828)),
            learning_rate=float(raw.get("learningRate", 2e-4)),
            warmup_steps=int(raw.get("warmupSteps", 0)),
            weight_decay=float(raw.get("weightDecay", 0.0)),
            grad_clip=float(raw.get("gradClip", 1.0)),
            batch_size=int(raw.get("batchSize", 1)),
            grad_accum_steps=int(raw.get("gradientAccumulation", 1)),
            sequence_length=int(raw.get("sequenceLength", 2048)),
            lora_r=int(raw.get("loraR", 16)),
            lora_alpha=int(raw.get("loraAlpha", 32)),
            lora_dropout=float(raw.get("loraDropout", 0.05)),
            reproducibility_tolerance=float(raw.get("reproducibilityTolerance", 1e-6)),
            prompt_version=str(raw.get("promptVersion", "aivo-ali-pedagogy-prompt/1")),
            schema_version=str(raw.get("schemaVersion", "aivo-ali-tutor-decision/1")),
            stop_policy=StopPolicy.from_dict(dict(raw.get("stopPolicy") or {})),
        )

    def validate(self) -> list[str]:
        issues = validate_adapter_name(self.adapter_name)
        for label, value in (
            ("maxSteps", self.max_steps),
            ("checkpointEvery", self.checkpoint_every),
            ("validateEvery", self.validate_every),
            ("batchSize", self.batch_size),
            ("gradientAccumulation", self.grad_accum_steps),
            ("sequenceLength", self.sequence_length),
            ("loraR", self.lora_r),
            ("loraAlpha", self.lora_alpha),
            ("seed", self.seed),
        ):
            if value <= 0:
                issues.append(f"non-positive:{label}")
        if self.learning_rate <= 0:
            issues.append("non-positive:learningRate")
        if self.grad_clip <= 0:
            issues.append("non-positive:gradClip")
        if self.warmup_steps < 0:
            issues.append("negative:warmupSteps")
        if not 0.0 <= self.lora_dropout < 1.0:
            issues.append("loraDropout must be in [0, 1)")
        if self.reproducibility_tolerance < 0:
            issues.append("negative:reproducibilityTolerance")
        if self.stage not in RUN_STAGES:
            issues.append(f"unknown-stage:{self.stage}")
        if self.stage == "matrix" and not self.matrix_id:
            issues.append("matrix-stage-without-matrix-id")
        for id_label, id_value in (("runId", self.run_id), ("campaignId", self.campaign_id)):
            if not re.fullmatch(_SEG, id_value or ""):
                issues.append(f"invalid:{id_label}")
        if not self.prompt_version.strip():
            issues.append("empty:promptVersion")
        if not self.schema_version.strip():
            issues.append("empty:schemaVersion")
        issues.extend(f"stopPolicy:{i}" for i in self.stop_policy.validate())
        issues.extend(
            f"per-entity-dimension:{hit}" for hit in find_per_entity_dimensions(self.to_dict())
        )
        return issues


#: Every key :meth:`ExperimentPlan.from_dict` implements — the receipt's
#: ``plan`` carries exactly these.
PLAN_KEYS: frozenset[str] = frozenset(
    {
        "adapterName",
        "runId",
        "campaignId",
        "stage",
        "matrixId",
        "seed",
        "maxSteps",
        "checkpointEvery",
        "validateEvery",
        "learningRate",
        "warmupSteps",
        "weightDecay",
        "gradClip",
        "batchSize",
        "gradientAccumulation",
        "sequenceLength",
        "loraR",
        "loraAlpha",
        "loraDropout",
        "reproducibilityTolerance",
        "promptVersion",
        "schemaVersion",
        "stopPolicy",
    }
)


def learning_rate_at(plan: ExperimentPlan, step: int) -> float:
    """Linear warmup then constant — a pure function of step so a resumed
    run computes the same LR at step N as an uninterrupted one."""
    if plan.warmup_steps and step < plan.warmup_steps:
        return plan.learning_rate * (step + 1) / plan.warmup_steps
    return plan.learning_rate


def build_hyperparameter_matrix(
    base: ExperimentPlan, grid: Mapping[str, Sequence[Any]], matrix_id: str
) -> list[ExperimentPlan]:
    """The controlled matrix over a CAPACITY-PROVEN bounded plan. Every
    plan is a full copy of the base with one grid point applied, its own
    run id and stage ``matrix``; each pins its own digest."""
    from dataclasses import replace
    from itertools import product

    keys = sorted(grid)
    allowed = {
        "learning_rate",
        "lora_r",
        "lora_alpha",
        "lora_dropout",
        "batch_size",
        "grad_accum_steps",
        "seed",
    }
    unknown = [k for k in keys if k not in allowed]
    if unknown:
        raise ValueError(f"matrix grid over non-hyperparameters: {unknown}")
    plans: list[ExperimentPlan] = []
    for index, values in enumerate(product(*(grid[k] for k in keys))):
        overrides = dict(zip(keys, values, strict=True))
        plans.append(
            replace(
                base,
                stage="matrix",
                matrix_id=matrix_id,
                run_id=f"{base.run_id}-m{index:02d}",
                **overrides,
            )
        )
    return plans


def matrix_admission_issues(bounded_receipt: Mapping[str, Any], base: ExperimentPlan) -> list[str]:
    """The matrix may start only after the bounded experiment COMPLETED
    with a signed receipt for the same adapter and was not quarantined."""
    issues: list[str] = []
    if bounded_receipt.get("kind") != RECEIPT_KIND:
        issues.append("bounded-receipt-kind")
    if bounded_receipt.get("status") != "completed":
        issues.append(f"bounded-run-not-completed:{bounded_receipt.get('status')}")
    if bounded_receipt.get("stage") != "bounded":
        issues.append(f"bounded-receipt-stage:{bounded_receipt.get('stage')}")
    if bounded_receipt.get("adapterName") != base.adapter_name:
        issues.append("bounded-receipt-adapter-mismatch")
    if not isinstance(bounded_receipt.get("signature"), Mapping):
        issues.append("bounded-receipt-unsigned")
    if bounded_receipt.get("quarantine"):
        issues.append("bounded-run-quarantined")
    if not bounded_receipt.get("adapterArtifact"):
        issues.append("bounded-run-produced-no-adapter")
    return issues


#: ``build_hyperparameter_matrix`` grid keys → the plan fields they move.
MATRIX_GRID_TO_PLAN_FIELD: dict[str, str] = {
    "learning_rate": "learningRate",
    "lora_r": "loraR",
    "lora_alpha": "loraAlpha",
    "lora_dropout": "loraDropout",
    "batch_size": "batchSize",
    "grad_accum_steps": "gradientAccumulation",
    "seed": "seed",
}
#: Plan fields a matrix point may differ in without a grid entry.
MATRIX_IDENTITY_FIELDS: frozenset[str] = frozenset({"runId", "stage", "matrixId"})


def _same_value(a: Any, b: Any) -> bool:
    if isinstance(a, bool) or isinstance(b, bool):
        return a == b
    if isinstance(a, int | float) and isinstance(b, int | float):
        return float(a) == float(b)
    return a == b


def hardware_profile_matches(profile: str | None, gpu_name: str | None) -> bool:
    """``a100-80gb`` matches ``NVIDIA A100-SXM4-80GB``: every profile token
    appears in the normalised device name. ``cpu-fixture`` matches only the
    absence of a measured GPU."""
    if not profile:
        return False
    if profile == "cpu-fixture":
        return not gpu_name
    if not gpu_name:
        return False
    normalised = re.sub(r"[^a-z0-9]", "", gpu_name.lower())
    return all(token and token in normalised for token in profile.lower().split("-"))


def matrix_lineage_issues(
    bounded_receipt: Mapping[str, Any],
    plan: ExperimentPlan,
    *,
    base_weights_digest: str,
    dataset_manifest_digest: str,
    recipe_id: str | None,
    grid: Mapping[str, Sequence[Any]] | None,
    base_approved_at: str | None,
    hardware_profile: str | None,
) -> list[str]:
    """Beyond :func:`matrix_admission_issues`: the bounded receipt must be
    the SAME admitted lineage (adapter, base weights, dataset manifest,
    recipe, campaign), measured on the SAME hardware profile, not older
    than the current base approval, and the matrix plan may differ from
    the bounded plan ONLY in fields the authorized grid names, at values
    the grid lists."""
    issues: list[str] = []
    if bounded_receipt.get("campaignId") != plan.campaign_id:
        issues.append("bounded-receipt-campaign-mismatch")
    if bounded_receipt.get("baseWeightsDigest") != base_weights_digest:
        issues.append("bounded-receipt-base-weights-mismatch: another base was bounded")
    if bounded_receipt.get("datasetManifestDigest") != dataset_manifest_digest:
        issues.append("bounded-receipt-dataset-manifest-mismatch: another dataset was bounded")
    if recipe_id is not None and bounded_receipt.get("recipeId") != recipe_id:
        issues.append(
            f"bounded-receipt-recipe-mismatch:{bounded_receipt.get('recipeId')!r}!={recipe_id!r}"
        )
    finished = str(bounded_receipt.get("finishedAt") or "")
    if base_approved_at and finished and finished < base_approved_at:
        issues.append(
            f"bounded-receipt-stale:{finished}<{base_approved_at}: the bounded run predates the "
            "current base approval"
        )
    evidence = bounded_receipt.get("gpuEvidence")
    gpu_name = evidence.get("name") if isinstance(evidence, Mapping) else None
    if hardware_profile is not None and not hardware_profile_matches(hardware_profile, gpu_name):
        issues.append(f"bounded-receipt-hardware-mismatch:{gpu_name!r}!={hardware_profile}")
    bounded_plan = bounded_receipt.get("plan")
    if not isinstance(bounded_plan, Mapping):
        return [*issues, "bounded-receipt-without-plan"]
    ours = plan.to_dict()
    allowed: dict[str, list[Any]] = {}
    for key, values in (grid or {}).items():
        target = MATRIX_GRID_TO_PLAN_FIELD.get(str(key))
        if target is None:
            issues.append(f"matrix-grid-key-not-a-hyperparameter:{key}")
            continue
        allowed[target] = list(values)
    for key in sorted(set(bounded_plan) | set(ours)):
        if key in MATRIX_IDENTITY_FIELDS or _same_value(bounded_plan.get(key), ours.get(key)):
            continue
        if key in allowed and any(_same_value(v, ours.get(key)) for v in allowed[key]):
            continue
        issues.append(f"matrix-change-not-authorized:{key}:{ours.get(key)!r}")
    return issues


# ── low-rank adapters (CPU-fixture path) ───────────────────────────────

_ADAPTER_CLASS_CACHE: dict[str, Any] = {}


def _adapter_class() -> Any:
    cached = _ADAPTER_CLASS_CACHE.get("LowRankAdapter")
    if cached is not None:
        return cached
    torch = _torch()
    nn: Any = torch.nn

    class LowRankAdapter(nn.Module):
        """``base(x) + scaling · B(A(dropout(x)))`` over a FROZEN linear."""

        def __init__(self, base: Any, r: int, alpha: int, dropout: float) -> None:
            super().__init__()
            self.base = base
            for parameter in self.base.parameters():
                parameter.requires_grad_(False)
            self.lora_A = nn.Linear(base.in_features, r, bias=False)
            self.lora_B = nn.Linear(r, base.out_features, bias=False)
            nn.init.normal_(self.lora_A.weight, std=1.0 / max(1, r))
            nn.init.zeros_(self.lora_B.weight)
            self.scaling = float(alpha) / float(r)
            self.dropout = nn.Dropout(dropout) if dropout > 0 else nn.Identity()

        def forward(self, x: Any) -> Any:
            # PEFT semantics: the low-rank path computes in the adapter's
            # dtype (fp32) and is cast back to the base output's dtype, so a
            # bf16 / fp16 base works exactly like an fp32 toy.
            result = self.base(x)
            delta = self.lora_B(self.lora_A(self.dropout(x.to(self.lora_A.weight.dtype))))
            return result + (delta * self.scaling).to(result.dtype)

    _ADAPTER_CLASS_CACHE["LowRankAdapter"] = LowRankAdapter
    return LowRankAdapter


def attach_low_rank_adapters(
    model: Any,
    target_modules: Sequence[str],
    r: int,
    alpha: int,
    dropout: float = 0.0,
) -> dict[str, Any]:
    """Freeze EVERY parameter, then wrap each fully-qualified target Linear.

    Names are resolved against ``named_modules()`` exactly (never by suffix,
    which is how a bare ``q_proj`` would reach into the vision tower); a
    name that is absent or not a Linear is refused, and nothing is attached
    unless every name resolves.
    """
    torch = _torch()
    adapter_cls = _adapter_class()
    modules = dict(model.named_modules())
    issues: list[str] = []
    for name in target_modules:
        module = modules.get(name)
        if module is None:
            issues.append(f"target-module-absent-in-model:{name}")
        elif not isinstance(module, torch.nn.Linear):
            issues.append(f"target-module-not-linear:{name}:{type(module).__name__}")
    if not target_modules:
        issues.append("no-target-modules")
    if issues:
        raise ValueError("adapter attachment refused: " + "; ".join(issues))
    for parameter in model.parameters():
        parameter.requires_grad_(False)
    attached: list[str] = []
    for name in target_modules:
        parent_name, _, leaf = name.rpartition(".")
        parent = modules[parent_name] if parent_name else model
        setattr(parent, leaf, adapter_cls(modules[name], r, alpha, dropout))
        attached.append(name)
    trainable = sum(p.numel() for p in model.parameters() if p.requires_grad)
    frozen = sum(p.numel() for p in model.parameters() if not p.requires_grad)
    return {
        "attached": sorted(attached),
        "trainableParameters": int(trainable),
        "frozenParameters": int(frozen),
        "loraR": r,
        "loraAlpha": alpha,
        "loraDropout": dropout,
    }


def trainable_state(model: Any) -> dict[str, Any]:
    """The adapter: every parameter that requires grad, by qualified name.
    Detached CPU copies — what checkpoints and the safetensors export carry."""
    return {
        name: parameter.detach().to("cpu").clone()
        for name, parameter in model.named_parameters()
        if parameter.requires_grad
    }


def load_trainable_state(model: Any, state: Mapping[str, Any]) -> None:
    torch = _torch()
    params = {n: p for n, p in model.named_parameters() if p.requires_grad}
    missing = sorted(set(params) - set(state))
    unexpected = sorted(set(state) - set(params))
    if missing or unexpected:
        raise CheckpointRefused(
            f"adapter-state-shape-mismatch: missing={missing[:5]} unexpected={unexpected[:5]}"
        )
    with torch.no_grad():
        for name, parameter in params.items():
            parameter.copy_(state[name])


#: Bytes copied to the host per chunk while hashing frozen weights.
FROZEN_DIGEST_CHUNK_BYTES = 64 * 1024 * 1024


def _tensor_bytes(tensor: Any, chunk_bytes: int = FROZEN_DIGEST_CHUNK_BYTES) -> Iterator[bytes]:
    """The raw storage bytes of ``tensor`` in bounded host-memory chunks,
    for ANY dtype: the contiguous tensor is re-viewed as uint8 (bf16, fp16,
    int8 and bitsandbytes' uint8 4-bit storage all work; numpy never sees
    the original dtype) and each chunk is copied to the host on its own."""
    torch = _torch()
    flat = tensor.detach().contiguous().view(-1)
    if flat.numel() == 0:
        return
    as_bytes = flat.view(torch.uint8)
    for start in range(0, as_bytes.numel(), chunk_bytes):
        yield as_bytes[start : start + chunk_bytes].cpu().numpy().tobytes()


def frozen_state_digest(model: Any, chunk_bytes: int = FROZEN_DIGEST_CHUNK_BYTES) -> str:
    """A digest of every FROZEN tensor (name, shape, dtype, raw bytes) —
    proof after the run that base and vision weights did not move. Works on
    the bf16 / 4-bit PEFT model on the Pod exactly as on the fp32 toy: no
    dtype conversion, bounded host memory."""
    digest = hashlib.sha256()
    for name, parameter in sorted(model.named_parameters()):
        if parameter.requires_grad:
            continue
        digest.update(f"{name}:{tuple(parameter.shape)}:{parameter.dtype}".encode())
        for chunk in _tensor_bytes(parameter, chunk_bytes):
            digest.update(chunk)
    return "sha256:" + digest.hexdigest()


def _model_device(model: Any) -> Any:
    """Where the TRAINABLE parameters live (the adapter — CUDA on the Pod);
    falls back to the first parameter of a model with nothing trainable."""
    torch = _torch()
    for parameter in model.parameters():
        if parameter.requires_grad:
            return parameter.device
    for parameter in model.parameters():
        return parameter.device
    return torch.device("cpu")


def _to_device(tensor: Any, device: Any) -> Any:
    return tensor.to(device, non_blocking=True)


# ── dataset ────────────────────────────────────────────────────────────


@dataclass
class AdapterBatch:
    input_ids: Any
    labels: Any
    rows: list[dict[str, str]]
    tokens: int
    response_tokens: int

    def to(self, device: Any) -> AdapterBatch:
        """The same batch with its tensors on ``device`` (a no-op copy when
        they are already there)."""
        return AdapterBatch(
            input_ids=_to_device(self.input_ids, device),
            labels=_to_device(self.labels, device),
            rows=self.rows,
            tokens=self.tokens,
            response_tokens=self.response_tokens,
        )


class AdapterDataset:
    """Encoded examples with the loss masked to RESPONSE tokens, plus the
    metadata each row contributes to the distribution counters."""

    def __init__(
        self,
        examples: Sequence[AdapterExample],
        tokenizer: TokenizerLike,
        sequence_length: int,
    ):
        self.sequence_length = sequence_length
        self.pad_id = tokenizer.special_id("<|pad|>")
        self.rows: list[tuple[list[int], list[int], dict[str, str]]] = []
        self.dropped = 0
        for example in examples:
            problems = example.validate()
            if problems:
                raise ValueError("invalid example: " + "; ".join(problems))
            prompt_ids = tokenizer.encode(example.prompt, add_bos=True)
            response_ids = tokenizer.encode(example.response, add_eos=True)
            ids = (prompt_ids + response_ids)[: sequence_length + 1]
            if len(ids) <= len(prompt_ids):
                self.dropped += 1
                continue
            labels = [IGNORE_INDEX] * min(len(prompt_ids), len(ids)) + ids[len(prompt_ids) :]
            self.rows.append((ids, labels[: len(ids)], example.groups()))
        if not self.rows:
            raise ValueError("no example fits sequence_length — nothing to grade")

    def __len__(self) -> int:
        return len(self.rows)

    def _index(self, seed: int, step: int, offset: int) -> int:
        seed_bytes = f"aivo-adapter/{seed}/{step}/{offset}".encode()
        return int.from_bytes(hashlib.sha256(seed_bytes).digest()[:8], "big") % len(self.rows)

    def batch(self, seed: int, step: int, batch_size: int) -> AdapterBatch:
        torch = _torch()
        chosen = [self.rows[self._index(seed, step, o)] for o in range(batch_size)]
        width = max(len(ids) for ids, _, _ in chosen)
        padded_ids = [ids + [self.pad_id] * (width - len(ids)) for ids, _, _ in chosen]
        padded_labels = [lab + [IGNORE_INDEX] * (width - len(lab)) for _, lab, _ in chosen]
        input_ids = torch.tensor([row[:-1] for row in padded_ids], dtype=torch.long)
        labels = torch.tensor([row[1:] for row in padded_labels], dtype=torch.long)
        response_tokens = int((labels != IGNORE_INDEX).sum().item())
        return AdapterBatch(
            input_ids=input_ids,
            labels=labels,
            rows=[meta for _, _, meta in chosen],
            tokens=int(input_ids.numel()),
            response_tokens=response_tokens,
        )

    def all_batches(self, batch_size: int) -> Iterator[AdapterBatch]:
        """Every row once, in order (validation)."""
        for start in range(0, len(self.rows), batch_size):
            chosen = self.rows[start : start + batch_size]
            yield self._materialize(chosen)

    def _materialize(
        self, chosen: list[tuple[list[int], list[int], dict[str, str]]]
    ) -> AdapterBatch:
        torch = _torch()
        width = max(len(ids) for ids, _, _ in chosen)
        padded_ids = [ids + [self.pad_id] * (width - len(ids)) for ids, _, _ in chosen]
        padded_labels = [lab + [IGNORE_INDEX] * (width - len(lab)) for _, lab, _ in chosen]
        input_ids = torch.tensor([row[:-1] for row in padded_ids], dtype=torch.long)
        labels = torch.tensor([row[1:] for row in padded_labels], dtype=torch.long)
        return AdapterBatch(
            input_ids=input_ids,
            labels=labels,
            rows=[meta for _, _, meta in chosen],
            tokens=int(input_ids.numel()),
            response_tokens=int((labels != IGNORE_INDEX).sum().item()),
        )


def _logits(output: Any) -> Any:
    from aivo_ml.evals.generation import logits_from_forward

    return logits_from_forward(output)


def _loss(model: Any, batch: AdapterBatch) -> Any:
    """Token-mean cross-entropy over response tokens, in fp32 whatever
    dtype the model emits. ``batch`` must already be on the model's device."""
    torch = _torch()
    logits = _logits(model(batch.input_ids)).float()
    return torch.nn.functional.cross_entropy(
        logits.reshape(-1, logits.size(-1)), batch.labels.reshape(-1), ignore_index=IGNORE_INDEX
    )


def validation_losses(model: Any, dataset: AdapterDataset, batch_size: int) -> dict[str, Any]:
    """Mean loss overall and per slice / source / template / skill / tutor,
    token-weighted over response tokens."""
    torch = _torch()
    device = _model_device(model)
    was_training = model.training
    model.eval()
    totals: dict[str, dict[str, list[float]]] = {f: {} for f in DISTRIBUTION_FIELDS}
    loss_sum, token_sum = 0.0, 0
    with torch.no_grad():
        for cpu_batch in dataset.all_batches(batch_size):
            batch = cpu_batch.to(device)
            logits = _logits(model(batch.input_ids)).float()
            per_token = torch.nn.functional.cross_entropy(
                logits.reshape(-1, logits.size(-1)),
                batch.labels.reshape(-1),
                ignore_index=IGNORE_INDEX,
                reduction="none",
            ).reshape(batch.labels.shape)
            mask = batch.labels != IGNORE_INDEX
            # reduce on-device; only the two scalars per row come back to the host
            row_token_counts = mask.sum(dim=1).tolist()
            row_loss_sums = (per_token * mask).sum(dim=1).tolist()
            for row_index, meta in enumerate(batch.rows):
                row_tokens = int(row_token_counts[row_index])
                if row_tokens == 0:
                    continue
                row_loss = float(row_loss_sums[row_index])
                loss_sum += row_loss
                token_sum += row_tokens
                for field_name in DISTRIBUTION_FIELDS:
                    bucket = totals[field_name].setdefault(meta[field_name], [0.0, 0.0])
                    bucket[0] += row_loss
                    bucket[1] += row_tokens
    if was_training:
        model.train()
    by_group = {
        field_name: {
            key: round(sums[0] / sums[1], 6) for key, sums in sorted(values.items()) if sums[1]
        }
        for field_name, values in totals.items()
    }
    return {
        "loss": round(loss_sum / token_sum, 6) if token_sum else None,
        "responseTokens": token_sum,
        "byGroup": by_group,
    }


# ── telemetry ──────────────────────────────────────────────────────────


@dataclass
class StepRecord:
    step: int
    loss: float
    grad_norm: float
    learning_rate: float
    tokens: int
    response_tokens: int
    seconds: float
    host_rss_bytes: int | None
    gpu_memory_bytes: int | None

    def to_dict(self) -> dict[str, Any]:
        return {
            "step": self.step,
            "loss": round(self.loss, 6) if math.isfinite(self.loss) else str(self.loss),
            "gradNorm": round(self.grad_norm, 6)
            if math.isfinite(self.grad_norm)
            else str(self.grad_norm),
            "learningRate": self.learning_rate,
            "tokens": self.tokens,
            "responseTokens": self.response_tokens,
            "seconds": round(self.seconds, 6),
            "hostRssBytes": self.host_rss_bytes,
            "gpuMemoryBytes": self.gpu_memory_bytes,
        }


def _host_rss_bytes() -> int | None:
    try:
        import resource

        usage = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
        return int(usage) * (1 if sys.platform == "darwin" else 1024)
    except (ImportError, OSError, ValueError):
        return None


def _gpu_memory_bytes() -> int | None:
    torch = _torch()
    if torch.cuda.is_available():
        return int(torch.cuda.max_memory_allocated())
    return None


@dataclass
class RunTelemetry:
    steps: list[StepRecord] = field(default_factory=list)
    validations: list[dict[str, Any]] = field(default_factory=list)
    slice_validation_before: dict[str, Any] | None = None
    slice_validation_after: dict[str, Any] | None = None
    token_distribution: dict[str, dict[str, int]] = field(
        default_factory=lambda: {f: {} for f in DISTRIBUTION_FIELDS}
    )
    example_distribution: dict[str, dict[str, int]] = field(
        default_factory=lambda: {f: {} for f in DISTRIBUTION_FIELDS}
    )
    checkpoints: list[dict[str, Any]] = field(default_factory=list)
    wall_seconds: float = 0.0
    tokens_seen: int = 0
    steps_completed: int = 0
    resumed_from_step: int | None = None
    rolled_back_to_step: int | None = None
    #: Where ``slice_validation_before`` came from — measured before step 0
    #: of this run, restored from the digest-verified checkpoint a resumed
    #: run started from (the ORIGINAL pre-adaptation measurement), or, for
    #: a checkpoint that carries none, measured at the resume step — which
    #: is a mid-run state and NOT a pre-adaptation baseline.
    slice_validation_before_basis: str | None = None
    slice_validation_before_is_baseline: bool = False
    #: Receipts of earlier attempts in the same run directory that a resume
    #: superseded (renamed, never overwritten).
    superseded_receipts: list[dict[str, Any]] = field(default_factory=list)

    def observe_batch(self, batch: AdapterBatch) -> None:
        per_row_tokens = batch.tokens // max(1, len(batch.rows))
        for meta in batch.rows:
            for field_name in DISTRIBUTION_FIELDS:
                key = meta[field_name]
                self.token_distribution[field_name][key] = (
                    self.token_distribution[field_name].get(key, 0) + per_row_tokens
                )
                self.example_distribution[field_name][key] = (
                    self.example_distribution[field_name].get(key, 0) + 1
                )

    def summary(self, hourly_rate_usd: float) -> dict[str, Any]:
        losses = [s.loss for s in self.steps if math.isfinite(s.loss)]
        grads = [s.grad_norm for s in self.steps if math.isfinite(s.grad_norm)]
        throughput = (self.tokens_seen / self.wall_seconds) if self.wall_seconds > 0 else None
        return {
            "stepsCompleted": self.steps_completed,
            "tokensSeen": self.tokens_seen,
            "wallSeconds": round(self.wall_seconds, 3),
            "tokensPerSecond": round(throughput, 3) if throughput is not None else None,
            "trainLoss": {
                "first": round(losses[0], 6) if losses else None,
                "last": round(losses[-1], 6) if losses else None,
                "min": round(min(losses), 6) if losses else None,
                "max": round(max(losses), 6) if losses else None,
            },
            "gradNorm": {
                "max": round(max(grads), 6) if grads else None,
                "last": round(grads[-1], 6) if grads else None,
            },
            "learningRate": {
                "first": self.steps[0].learning_rate if self.steps else None,
                "last": self.steps[-1].learning_rate if self.steps else None,
            },
            "hostRssPeakBytes": max((s.host_rss_bytes or 0) for s in self.steps)
            if self.steps
            else None,
            "gpuMemoryPeakBytes": max((s.gpu_memory_bytes or 0) for s in self.steps)
            if self.steps and any(s.gpu_memory_bytes is not None for s in self.steps)
            else None,
            "costEstimateUsd": estimate_cost_usd(self.wall_seconds, hourly_rate_usd),
            "costEstimateBasis": "elapsed x hourlyRateUsd; an estimate, not a billing measurement",
            "validations": self.validations,
            "sliceValidation": {
                "before": self.slice_validation_before,
                "after": self.slice_validation_after,
                "deltas": slice_deltas(self.slice_validation_before, self.slice_validation_after),
                "beforeBasis": self.slice_validation_before_basis,
                # Only a pre-adaptation baseline supports a "held-out slice
                # improved" claim; a receipt whose "before" is a mid-run
                # state is excluded from that claim by this flag.
                "preAdaptationBaseline": self.slice_validation_before_is_baseline,
            },
            "tokenDistribution": {
                k: dict(sorted(v.items())) for k, v in self.token_distribution.items()
            },
            "exampleDistribution": {
                k: dict(sorted(v.items())) for k, v in self.example_distribution.items()
            },
            "checkpoints": self.checkpoints,
            "resumedFromStep": self.resumed_from_step,
            "rolledBackToStep": self.rolled_back_to_step,
            "supersededReceipts": self.superseded_receipts,
        }

    def loss_history(self) -> list[list[float]]:
        return [[float(s.step), s.loss] for s in self.steps]


def slice_deltas(
    before: Mapping[str, Any] | None, after: Mapping[str, Any] | None
) -> dict[str, dict[str, Any]] | None:
    """Per-slice held-out loss deltas (negative = improved). The MACHINERY
    behind "at least one held-out pedagogical slice improves"; whether an
    improvement counts is decided by the qualification gates, not here."""
    if not before or not after:
        return None
    out: dict[str, dict[str, Any]] = {}
    for key, value in (before.get("byGroup") or {}).get("slice", {}).items():
        later = (after.get("byGroup") or {}).get("slice", {}).get(key)
        if later is None:
            continue
        out[key] = {
            "before": value,
            "after": later,
            "delta": round(later - value, 6),
            "improved": later < value,
        }
    return out


# ── cancellation ───────────────────────────────────────────────────────


class TrainingSignals:
    """A cancel flag the loop polls every step; SIGINT/SIGTERM set it."""

    def __init__(self) -> None:
        self.cancel_requested = False
        self.reason: str | None = None

    def request_cancel(self, reason: str = "operator") -> None:
        self.cancel_requested = True
        self.reason = reason

    @contextlib.contextmanager
    def installed(self) -> Iterator[TrainingSignals]:
        previous: dict[int, Any] = {}
        handled = (signal.SIGINT, signal.SIGTERM)

        def handler(signum: int, _frame: Any) -> None:
            self.request_cancel(f"signal:{signal.Signals(signum).name}")

        try:
            for sig in handled:
                previous[int(sig)] = signal.signal(sig, handler)
        except ValueError:
            # Not the main thread: signals cannot be installed; the flag still works.
            previous = {}
        try:
            yield self
        finally:
            for signum_value, old in previous.items():
                signal.signal(signum_value, old)


# ── checkpoints ────────────────────────────────────────────────────────


def checkpoint_manifest_path(checkpoint_file: Path) -> Path:
    return checkpoint_file.with_name(checkpoint_file.name + CHECKPOINT_MANIFEST_SUFFIX)


def write_run_checkpoint(
    out_dir: Path,
    plan: ExperimentPlan,
    model: Any,
    optimizer: Any,
    step: int,
    *,
    slice_validation_before: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    """Save adapter + optimizer + RNG + step through the shared saver, then
    RE-READ and verify the digest (write-back verification); write the
    manifest only after the bytes verified.

    ``slice_validation_before`` — the held-out per-slice losses measured
    BEFORE step 0 of the original run — travels with the checkpoint so a
    resumed run keeps the pre-adaptation baseline instead of re-measuring
    against the step-N adapter (plain str/float/int/None structure: it
    survives the weights-only loader)."""
    torch = _torch()
    checkpoint_dir = out_dir / "checkpoints"
    checkpoint_dir.mkdir(parents=True, exist_ok=True)
    target = checkpoint_dir / f"step-{step:06d}.pt"
    payload = {
        "step": step,
        "planDigest": plan.digest(),
        "adapter": trainable_state(model),
        "optimizer": optimizer.state_dict(),
        "rng": torch.get_rng_state(),
        "sliceValidationBefore": (
            json.loads(json.dumps(dict(slice_validation_before)))
            if slice_validation_before is not None
            else None
        ),
    }
    digest = save_payload(target, payload)
    verified = verify_file_digest(target, digest)  # raises CheckpointDigestMismatch on drift
    manifest = {
        "kind": CHECKPOINT_MANIFEST_KIND,
        "step": step,
        "file": target.name,
        "sha256": verified["sha256"],
        "byteSize": target.stat().st_size,
        "planDigest": plan.digest(),
        "adapterName": plan.adapter_name,
        "runId": plan.run_id,
        "campaignId": plan.campaign_id,
        "writtenAt": _now(),
        "writeBackVerified": True,
    }
    checkpoint_manifest_path(target).write_text(
        json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    return manifest


def load_run_checkpoint(
    checkpoint_file: str | Path, plan: ExperimentPlan, model: Any, optimizer: Any
) -> dict[str, Any]:
    """Restore from a checkpoint written by :func:`write_run_checkpoint`.

    The manifest's digest is the expected digest; the shared loader refuses
    drifted bytes before deserializing; a checkpoint of another plan is
    refused (``checkpoint-plan-mismatch``) — resuming step 400 of a
    different schedule would produce an adapter whose receipt lies.
    """
    torch = _torch()
    target = Path(checkpoint_file)
    manifest_file = checkpoint_manifest_path(target)
    if not manifest_file.is_file():
        raise CheckpointRefused("checkpoint-manifest-missing", target)
    manifest = json.loads(manifest_file.read_text(encoding="utf-8"))
    if manifest.get("kind") != CHECKPOINT_MANIFEST_KIND:
        raise CheckpointRefused(f"checkpoint-manifest-kind:{manifest.get('kind')!r}", target)
    if manifest.get("planDigest") != plan.digest():
        raise CheckpointRefused(
            f"checkpoint-plan-mismatch: written under {manifest.get('planDigest')}, "
            f"this run is {plan.digest()}",
            target,
        )
    payload = load_payload(target, manifest.get("sha256"))
    if payload.get("planDigest") != plan.digest():
        raise CheckpointRefused("checkpoint-payload-plan-mismatch", target)
    load_trainable_state(model, payload["adapter"])
    optimizer.load_state_dict(payload["optimizer"])
    torch.set_rng_state(payload["rng"])
    baseline = payload.get("sliceValidationBefore")
    return {
        "step": int(payload["step"]),
        "sha256": manifest["sha256"],
        "file": target.name,
        "sliceValidationBefore": dict(baseline) if isinstance(baseline, Mapping) else None,
    }


# ── safetensors export ─────────────────────────────────────────────────


def save_adapter_safetensors(
    model: Any, out_dir: Path, plan: ExperimentPlan, attachment: Mapping[str, Any] | None
) -> dict[str, Any]:
    """The adapter ALONE, as safetensors, plus its config. Nothing here
    touches or writes base weights."""
    from safetensors.torch import save_file

    state = trainable_state(model)
    if not state:
        raise ValueError("no trainable parameters to export")
    out_dir.mkdir(parents=True, exist_ok=True)
    target = out_dir / ADAPTER_FILENAME
    save_file({k: v.contiguous() for k, v in state.items()}, str(target), metadata={"format": "pt"})
    digest = file_sha256(target)
    config = {
        "kind": ADAPTER_CONFIG_KIND,
        "adapterName": plan.adapter_name,
        "runId": plan.run_id,
        "planDigest": plan.digest(),
        "loraR": plan.lora_r,
        "loraAlpha": plan.lora_alpha,
        "loraDropout": plan.lora_dropout,
        "targetModules": list((attachment or {}).get("attached") or []),
        "tensorNames": sorted(state),
        "format": "safetensors",
        "adapterSha256": digest,
        "mergedIntoBase": False,
        "mergePolicy": MERGE_POLICY,
    }
    config_path = out_dir / ADAPTER_CONFIG_FILENAME
    config_path.write_text(json.dumps(config, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return {
        "file": ADAPTER_FILENAME,
        "sha256": digest,
        "byteSize": target.stat().st_size,
        "format": "safetensors",
        "tensorCount": len(state),
        "configFile": ADAPTER_CONFIG_FILENAME,
        "configSha256": file_sha256(config_path),
        "mergedIntoBase": False,
    }


def load_adapter_safetensors(adapter_dir: Path, expected_digest: str) -> dict[str, Any]:
    """Digest-verified safetensors read (safetensors never executes code;
    the digest check binds the bytes to the receipt)."""
    from safetensors.torch import load_file

    target = Path(adapter_dir) / ADAPTER_FILENAME
    verify_file_digest(target, expected_digest)
    return dict(load_file(str(target)))


# ── receipts ───────────────────────────────────────────────────────────


def _probe_amd_telemetry() -> tuple[float | None, str | None, str | None]:
    """Return ``(utilization_percent, driver_version, source)`` on an AMD ROCm/HIP host."""
    import subprocess

    # 1. Preferred modern ROCm tool: amd-smi
    try:
        proc = subprocess.run(
            ["amd-smi", "metric", "--gpu", "0", "--usage", "--json"],  # noqa: S607 — vendor CLI resolved from PATH by design
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
        if proc.returncode == 0 and proc.stdout.strip():
            payload = json.loads(proc.stdout)
            gpu_data = payload[0] if isinstance(payload, list) and payload else payload
            if isinstance(gpu_data, dict):
                usage = gpu_data.get("usage") or {}
                gfx = usage.get("gfx_activity") if isinstance(usage, dict) else None
                val = gfx.get("value") if isinstance(gfx, dict) else gfx
                if isinstance(val, (int, float)) and not isinstance(val, bool):
                    driver = None
                    try:
                        dproc = subprocess.run(
                            ["amd-smi", "version", "--json"],  # noqa: S607 — vendor CLI resolved from PATH by design
                            capture_output=True,
                            text=True,
                            timeout=5,
                            check=False,
                        )
                        if dproc.returncode == 0 and dproc.stdout.strip():
                            ddata = json.loads(dproc.stdout)
                            if isinstance(ddata, dict):
                                driver = str(ddata.get("driver_version") or ddata.get("rocm_version") or "") or None
                    except Exception:  # noqa: S110 — driver version is optional telemetry
                        pass
                    return float(val), driver, "amd-smi"
    except Exception:  # noqa: S110 — best-effort probe; fall through to the next source
        pass

    # 2. Classic ROCm CLI: rocm-smi
    try:
        proc = subprocess.run(
            ["rocm-smi", "--showuse", "--showdriverversion", "--json"],  # noqa: S607 — vendor CLI resolved from PATH by design
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
        if proc.returncode == 0 and proc.stdout.strip():
            payload = json.loads(proc.stdout)
            if isinstance(payload, dict):
                driver = None
                util = None
                sys_section = payload.get("system")
                if isinstance(sys_section, dict) and sys_section.get("Driver version"):
                    driver = str(sys_section["Driver version"])
                for key, val in payload.items():
                    if key.startswith("card") and isinstance(val, dict):
                        if driver is None and val.get("Driver version"):
                            driver = str(val["Driver version"])
                        raw_use = val.get("GPU use (%)")
                        if raw_use is not None:
                            with contextlib.suppress(ValueError):
                                util = float(str(raw_use).strip().rstrip("%"))
                        break
                if util is not None or driver is not None:
                    return util, driver, "rocm-smi"
    except Exception:  # noqa: S110 — best-effort probe; fall through to the next source
        pass

    # 3. Linux amdgpu sysfs fallback
    try:
        for busy_path in sorted(Path("/sys/class/drm").glob("card*/device/gpu_busy_percent")):
            raw = busy_path.read_text(encoding="utf-8").strip()
            if raw:
                driver_path = Path("/sys/module/amdgpu/version")
                driver = (
                    driver_path.read_text(encoding="utf-8").strip()
                    if driver_path.is_file()
                    else None
                )
                return float(raw), driver or None, "amdgpu-sysfs"
    except Exception:  # noqa: S110 — best-effort probe; fall through to the next source
        pass
    return None, None, None


def _probe_nvidia_telemetry() -> tuple[float | None, str | None, str | None]:
    """Return ``(utilization_percent, driver_version, source)`` on an NVIDIA CUDA host."""
    import subprocess

    try:
        import pynvml  # type: ignore[import-not-found]

        pynvml.nvmlInit()
        handle = pynvml.nvmlDeviceGetHandleByIndex(0)
        util = float(pynvml.nvmlDeviceGetUtilizationRates(handle).gpu)
        raw_driver = pynvml.nvmlSystemGetDriverVersion()
        driver = raw_driver.decode("utf-8") if isinstance(raw_driver, bytes) else str(raw_driver)
        return util, driver or None, "pynvml"
    except Exception:  # noqa: S110 — best-effort probe; fall through to the next source
        pass

    try:
        proc = subprocess.run(
            [  # noqa: S607 — vendor CLI resolved from PATH by design
                "nvidia-smi",
                "--query-gpu=utilization.gpu,driver_version",
                "--format=csv,noheader,nounits",
            ],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
        if proc.returncode == 0 and proc.stdout.strip():
            first = proc.stdout.strip().splitlines()[0]
            parts = [p.strip() for p in first.split(",")]
            if len(parts) >= 2:
                return float(parts[0]), parts[1] or None, "nvidia-smi"
    except Exception:  # noqa: S110 — best-effort probe; fall through to the next source
        pass
    return None, None, None


def _environment_record() -> dict[str, Any]:
    record: dict[str, Any] = {
        "python": sys.version.split()[0],
        "platform": platform.platform(),
        "torch": None,
        "acceleratorVendor": None,
        "acceleratorRuntime": None,
        "cudaVersion": None,
        "hipVersion": None,
        "rocmVersion": None,
    }
    try:
        import torch

        record["torch"] = torch.__version__
        hip_ver = getattr(torch.version, "hip", None)
        cuda_ver = getattr(torch.version, "cuda", None)
        record["cudaVersion"] = cuda_ver
        record["hipVersion"] = hip_ver
        if hip_ver:
            record["acceleratorVendor"] = "amd"
            record["acceleratorRuntime"] = "rocm_hip"
            record["rocmVersion"] = os.environ.get("ROCM_VERSION") or str(hip_ver).split("-")[0]
        elif cuda_ver:
            record["acceleratorVendor"] = "nvidia"
            record["acceleratorRuntime"] = "cuda"
    except ImportError:
        pass
    return record


def gpu_evidence() -> dict[str, Any]:
    """Measured GPU facts (vendor-aware for both AMD ROCm/HIP and NVIDIA CUDA),
    or nulls with an honest status. NEVER mislabels an AMD HIP GPU as CUDA and
    NEVER invents a number that was not read from a device."""
    try:
        import torch
    except ImportError:
        return {
            "status": "BLOCKED_REAL_ENV",
            "note": "torch not installed; no GPU evidence",
            "vendor": None,
            "runtime": None,
            "driverVersion": None,
            "name": None,
            "vramBytes": None,
            "cudaVersion": None,
            "hipVersion": None,
            "rocmVersion": None,
            "peakMemoryAllocatedBytes": None,
            "utilizationPercent": None,
            "utilizationSource": None,
        }

    hip_version = getattr(torch.version, "hip", None)
    cuda_version = getattr(torch.version, "cuda", None)
    is_amd = bool(hip_version)
    vendor = "amd" if is_amd else ("nvidia" if cuda_version else None)
    runtime = "rocm_hip" if is_amd else ("cuda" if cuda_version else None)
    rocm_version = (
        (os.environ.get("ROCM_VERSION") or str(hip_version).split("-")[0]) if is_amd else None
    )

    if not torch.cuda.is_available():
        missing_label = "AMD ROCm/HIP" if is_amd else "GPU (CUDA or ROCm/HIP)"
        return {
            "status": "BLOCKED_REAL_ENV",
            "note": f"no {missing_label} device on this host; GPU memory/utilization were not measured",
            "vendor": vendor,
            "runtime": runtime,
            "driverVersion": None,
            "name": None,
            "vramBytes": None,
            "cudaVersion": cuda_version,
            "hipVersion": hip_version,
            "rocmVersion": rocm_version,
            "peakMemoryAllocatedBytes": None,
            "utilizationPercent": None,
            "utilizationSource": None,
        }

    props = torch.cuda.get_device_properties(0)
    if is_amd:
        utilization, driver_version, util_source = _probe_amd_telemetry()
        note = (
            f"measured on the AMD ROCm/HIP device; utilization via {util_source}"
            if utilization is not None
            else "measured on the AMD ROCm/HIP device; utilization not available (amd-smi/rocm-smi/sysfs)"
        )
    else:
        utilization, driver_version, util_source = _probe_nvidia_telemetry()
        note = (
            f"measured on the NVIDIA CUDA device; utilization via {util_source}"
            if utilization is not None
            else "measured on the NVIDIA CUDA device; utilization not available (pynvml/nvidia-smi)"
        )
    return {
        "status": "measured",
        "note": note,
        "vendor": vendor,
        "runtime": runtime,
        "driverVersion": driver_version,
        "name": props.name,
        "vramBytes": int(props.total_memory),
        "cudaVersion": cuda_version,
        "hipVersion": hip_version,
        "rocmVersion": rocm_version,
        "peakMemoryAllocatedBytes": int(torch.cuda.max_memory_allocated()),
        "utilizationPercent": utilization,
        "utilizationSource": util_source,
    }


@dataclass
class ReceiptContext:
    """The exact inputs a receipt must carry beyond the plan."""

    config_digest: str | None = None
    base_weights_digest: str | None = None
    dataset_manifest_digest: str | None = None
    tokenizer_digest: str | None = None
    pins: Mapping[str, Any] | None = None
    preflight: Mapping[str, Any] | None = None
    heldout: HeldOutGroups | None = None
    attachment: Mapping[str, Any] | None = None
    frozen_digest_before: str | None = None
    #: C05/C06 bindings: the sealed materialization descriptor digest, the
    #: immutable campaign request digest, the recipe id/version that was
    #: applied and the verified snapshot binding. None = not bound (a CPU
    #: fixture run); the envelope always fills them on the Pod.
    materialization_digest: str | None = None
    campaign_request_digest: str | None = None
    recipe_id: str | None = None
    recipe_version: str | None = None
    snapshot_binding: Mapping[str, Any] | None = None
    applied_recipe: Mapping[str, Any] | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "configDigest": self.config_digest,
            "baseWeightsDigest": self.base_weights_digest,
            "datasetManifestDigest": self.dataset_manifest_digest,
            "tokenizerDigest": self.tokenizer_digest,
            "pins": dict(self.pins) if self.pins is not None else None,
            "preflightDigest": (self.preflight or {}).get("digest"),
            "preflightStatus": (self.preflight or {}).get("status"),
            "preflightMayExecute": (self.preflight or {}).get("mayExecute"),
            "heldOutGroups": self.heldout.to_dict() if self.heldout else None,
            "adapterAttachment": dict(self.attachment) if self.attachment else None,
            "materializedInputsDigest": self.materialization_digest,
            "campaignRequestDigest": self.campaign_request_digest,
            "recipeId": self.recipe_id,
            "recipeVersion": self.recipe_version,
            "snapshotBinding": dict(self.snapshot_binding) if self.snapshot_binding else None,
            "appliedRecipe": dict(self.applied_recipe) if self.applied_recipe else None,
        }


def build_receipt(
    plan: ExperimentPlan,
    status: str,
    started_at: str,
    telemetry: RunTelemetry,
    context: ReceiptContext,
    *,
    issues: Sequence[str] = (),
    stop_decision: StopDecision | None = None,
    cancellation: Mapping[str, Any] | None = None,
    adapter_artifact: Mapping[str, Any] | None = None,
    frozen_digest_after: str | None = None,
    keyring: SigningKeyring | None = None,
    allow_unsigned: bool = False,
) -> dict[str, Any]:
    if status not in RUN_STATUSES:
        raise ValueError(f"unknown run status {status!r}")
    payload: dict[str, Any] = {
        "kind": RECEIPT_KIND,
        "adapterName": plan.adapter_name,
        "runId": plan.run_id,
        "campaignId": plan.campaign_id,
        "stage": plan.stage,
        "matrixId": plan.matrix_id,
        "status": status,
        "planDigest": plan.digest(),
        "plan": plan.to_dict(),
        "seed": plan.seed,
        **context.to_dict(),
        "codeCommit": acquiring_build_sha(),
        "containerDigest": acquiring_container_digest(),
        "environment": _environment_record(),
        "gpuEvidence": gpu_evidence(),
        "metrics": telemetry.summary(plan.stop_policy.hourly_rate_usd),
        "lossHistory": telemetry.loss_history(),
        "stopDecision": stop_decision.to_dict() if stop_decision else None,
        "quarantine": bool(stop_decision and stop_decision.quarantine),
        "cancellation": dict(cancellation) if cancellation else None,
        "adapterArtifact": dict(adapter_artifact) if adapter_artifact else None,
        "frozenWeightsDigestBefore": context.frozen_digest_before,
        "frozenWeightsDigestAfter": frozen_digest_after,
        "frozenWeightsUnchanged": (
            context.frozen_digest_before is not None
            and frozen_digest_after is not None
            and context.frozen_digest_before == frozen_digest_after
        ),
        "mergePolicy": MERGE_POLICY,
        "issues": sorted(issues),
        "startedAt": started_at,
        "finishedAt": _now(),
    }
    try:
        payload["signature"] = sign_document(
            {k: v for k, v in payload.items() if k != "signature"}, SIGNER, keyring
        )
    except SigningRequired:
        if not allow_unsigned:
            raise
        payload["signature"] = None
    return payload


def receipt_signature_issues(
    receipt: Mapping[str, Any], keyring: SigningKeyring | None
) -> list[str]:
    signature = receipt.get("signature")
    if not isinstance(signature, Mapping):
        return ["receipt-unsigned"]
    payload = {k: v for k, v in receipt.items() if k != "signature"}
    return [
        f"receipt-signature:{i}"
        for i in verify_document_signature(dict(payload), dict(signature), keyring)
    ]


def write_receipt(out_dir: Path, receipt: Mapping[str, Any]) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    target = out_dir / RECEIPT_FILENAME
    target.write_text(json.dumps(receipt, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return target


# ── the loop ───────────────────────────────────────────────────────────


@dataclass
class AdapterRunResult:
    status: str
    receipt: dict[str, Any]
    telemetry: RunTelemetry
    out_dir: Path
    adapter_artifact: dict[str, Any] | None = None
    stop_decision: StopDecision | None = None


class _Cancelled(Exception):
    pass


SLICE_BASELINE_MEASURED = "measured-before-step-0"
SLICE_BASELINE_RESTORED = "restored-from-checkpoint-step-{step}"
SLICE_BASELINE_MID_RUN = "measured-at-resume-step-{step}"


def _existing_receipt_status(out: Path) -> str | None:
    """The status of a receipt already in ``out`` (``"unreadable"`` when the
    file exists but is not a receipt); None when there is none."""
    receipt_file = out / RECEIPT_FILENAME
    if not receipt_file.exists():
        return None
    try:
        receipt = json.loads(receipt_file.read_text(encoding="utf-8"))
    except (ValueError, OSError):
        return "unreadable"
    status = receipt.get("status") if isinstance(receipt, Mapping) else None
    return str(status) if status else "unreadable"


def _supersede_receipt(out: Path) -> dict[str, Any]:
    """Move the receipt of an earlier attempt aside (``receipt.prior-N.json``)
    so a resume in the same run directory never overwrites it."""
    receipt_file = out / RECEIPT_FILENAME
    index = 1
    while (out / f"receipt.prior-{index}.json").exists():
        index += 1
    target = out / f"receipt.prior-{index}.json"
    try:
        prior = json.loads(receipt_file.read_text(encoding="utf-8"))
    except (ValueError, OSError):
        prior = {}
    receipt_file.rename(target)
    return {
        "file": target.name,
        "status": prior.get("status") if isinstance(prior, Mapping) else None,
        "finishedAt": prior.get("finishedAt") if isinstance(prior, Mapping) else None,
        "sha256": file_sha256(target),
    }


def _refusal_text(exc: CheckpointRefused) -> str:
    """The refusal reason with the file NAME only — a receipt must never
    carry a host path (evidence hygiene)."""
    name = Path(exc.path).name if exc.path is not None else None
    return f"{exc.reason} ({name})" if name else exc.reason


def train_adapter(
    model: Any,
    dataset: AdapterDataset,
    plan: ExperimentPlan,
    *,
    out_dir: str | Path,
    context: ReceiptContext | None = None,
    validation: AdapterDataset | None = None,
    signals: TrainingSignals | None = None,
    external: ExternalSignals | None = None,
    resume_from: str | Path | None = None,
    keyring: SigningKeyring | None = None,
    allow_unsigned: bool = False,
    clock: Callable[[], float] = time.monotonic,
    step_hook: Callable[[int, StepRecord], None] | None = None,
    on_checkpoint: Callable[[Path, Mapping[str, Any]], None] | None = None,
) -> AdapterRunResult:
    """Run the plan; every exit writes a signed receipt to ``out_dir``.

    ``clock`` and ``step_hook`` exist so tests can drive spend ceilings,
    cancellation and crashes deterministically; on the Pod they are the
    monotonic clock and nothing.

    ``on_checkpoint(path, manifest)`` (C07) is called for EVERY checkpoint
    the run writes — the cadence ones, the cancellation one and a
    stop-and-checkpoint — after the bytes were write-back verified and the
    sidecar manifest exists, so a campaign runner can persist both remotely
    on the plan's cadence. It must not raise: an exception from it is a
    ``failed`` run (``checkpoint-hook-failed``), never a silent skip.
    """
    torch = _torch()
    out = Path(out_dir)
    context = context or ReceiptContext()
    signals = signals or TrainingSignals()
    telemetry = RunTelemetry()
    started_at = _now()

    def finish(
        status: str,
        *,
        issues: Sequence[str] = (),
        stop_decision: StopDecision | None = None,
        cancellation: Mapping[str, Any] | None = None,
        adapter_artifact: Mapping[str, Any] | None = None,
        frozen_after: str | None = None,
        write: bool = True,
    ) -> AdapterRunResult:
        receipt = build_receipt(
            plan,
            status,
            started_at,
            telemetry,
            context,
            issues=issues,
            stop_decision=stop_decision,
            cancellation=cancellation,
            adapter_artifact=adapter_artifact,
            frozen_digest_after=frozen_after,
            keyring=keyring,
            allow_unsigned=allow_unsigned,
        )
        if write:
            write_receipt(out, receipt)
        if stop_decision is not None and stop_decision.quarantine:
            (out / QUARANTINE_FILENAME).write_text(
                json.dumps(stop_decision.to_dict(), indent=2) + "\n", encoding="utf-8"
            )
        return AdapterRunResult(
            status=status,
            receipt=receipt,
            telemetry=telemetry,
            out_dir=out,
            adapter_artifact=dict(adapter_artifact) if adapter_artifact else None,
            stop_decision=stop_decision,
        )

    # Local run-directory immutability: a receipted run directory is never
    # overwritten. Re-running the same run id without ``resume_from`` is
    # refused (the ONE exit whose receipt is not written to ``out`` — writing
    # it would be the very overwrite being refused; the envelope receipts it);
    # a resume into a directory holding a ``completed`` receipt is refused
    # (its adapter is final); a resume into a directory holding any other
    # receipt moves that receipt aside as ``receipt.prior-N.json``.
    existing = _existing_receipt_status(out)
    if existing is not None and resume_from is None:
        return finish(
            "refused",
            issues=[
                f"run-dir-already-receipted:{plan.run_id}: the run directory holds a "
                f"{existing!r} receipt; choose a new run id or pass resume_from"
            ],
            write=False,
        )
    if existing == "completed":
        return finish(
            "refused",
            issues=[
                f"run-dir-already-completed:{plan.run_id}: a completed run's receipted "
                "artifacts are final — resume under a new run id is not a resume; "
                "nothing was overwritten"
            ],
            write=False,
        )
    if existing is not None:
        telemetry.superseded_receipts.append(_supersede_receipt(out))
    out.mkdir(parents=True, exist_ok=True)

    issues = plan.validate()
    if issues:
        return finish("refused", issues=issues)
    if context.heldout is not None and validation is None:
        return finish("refused", issues=["validation-required-when-held-out-groups-declared"])

    params = [p for p in model.parameters() if p.requires_grad]
    if not params:
        return finish("refused", issues=["no-trainable-parameters: nothing is adapted"])
    device = _model_device(model)
    if context.frozen_digest_before is None:
        try:
            context.frozen_digest_before = frozen_state_digest(model)
        except Exception as exc:  # a receipt on THIS exit too, never a bare traceback
            return finish(
                "failed",
                issues=[f"frozen-digest-failed:{type(exc).__name__}: {str(exc)[:300]}"],
            )

    torch.manual_seed(plan.seed)
    optimizer = torch.optim.AdamW(params, lr=plan.learning_rate, weight_decay=plan.weight_decay)
    monitor = StopMonitor(plan.stop_policy, external or ExternalSignals())
    start_step = 0
    last_verified: dict[str, Any] | None = None

    def checkpoint_now(step: int) -> dict[str, Any]:
        # every checkpoint carries the pre-adaptation baseline (see resume below)
        manifest = write_run_checkpoint(
            out,
            plan,
            model,
            optimizer,
            step,
            slice_validation_before=(
                telemetry.slice_validation_before
                if telemetry.slice_validation_before_is_baseline
                else None
            ),
        )
        if on_checkpoint is not None:
            try:
                on_checkpoint(out / "checkpoints" / str(manifest["file"]), manifest)
            except Exception as exc:
                raise RuntimeError(
                    f"checkpoint-hook-failed:{type(exc).__name__}: {str(exc)[:200]}"
                ) from exc
        return manifest

    if resume_from is not None:
        try:
            restored = load_run_checkpoint(resume_from, plan, model, optimizer)
        except CheckpointRefused as exc:
            decision = monitor.checkpoint_corrupt(0, f"resume refused: {_refusal_text(exc)}")
            return finish("stopped", issues=[_refusal_text(exc)], stop_decision=decision)
        start_step = restored["step"]
        telemetry.resumed_from_step = start_step
        last_verified = {"step": start_step, "sha256": restored["sha256"], "file": restored["file"]}
        if validation is not None and restored.get("sliceValidationBefore") is not None:
            # The ORIGINAL run's measurement before step 0, carried through the
            # digest-verified checkpoint — never the step-N adapter's losses.
            telemetry.slice_validation_before = restored["sliceValidationBefore"]
            telemetry.slice_validation_before_basis = SLICE_BASELINE_RESTORED.format(
                step=start_step
            )
            telemetry.slice_validation_before_is_baseline = True

    if validation is not None and telemetry.slice_validation_before is None:
        # The pre-loop held-out pass is INSIDE the receipted path: an
        # exception here (a model that emits no logits, an OOM on the first
        # forward) ends in a signed failed / stopped / cancelled receipt in
        # the run directory, never a bare traceback.
        try:
            telemetry.slice_validation_before = validation_losses(
                model, validation, plan.batch_size
            )
        except KeyboardInterrupt:
            return finish(
                "cancelled",
                issues=["cancelled:KeyboardInterrupt"],
                cancellation={
                    "reason": "KeyboardInterrupt",
                    "atStep": start_step,
                    "checkpoint": None,
                },
            )
        except Exception as exc:
            classified = monitor.classify_exception(exc, start_step)
            if classified is not None:
                return finish("stopped", issues=[classified.reason], stop_decision=classified)
            return finish(
                "failed",
                issues=[f"pre-loop-validation-failed:{type(exc).__name__}: {str(exc)[:300]}"],
            )
        if start_step == 0:
            telemetry.slice_validation_before_basis = SLICE_BASELINE_MEASURED
            telemetry.slice_validation_before_is_baseline = True
        else:
            # a checkpoint without a stored baseline: this "before" is a
            # mid-run state and the receipt says so
            telemetry.slice_validation_before_basis = SLICE_BASELINE_MID_RUN.format(step=start_step)
            telemetry.slice_validation_before_is_baseline = False

    model.train()
    loop_started = clock()
    stop_decision: StopDecision | None = None
    step = start_step
    try:
        while step < plan.max_steps:
            stop_decision = monitor.poll_external(step)
            if stop_decision:
                break
            if signals.cancel_requested:
                raise _Cancelled(signals.reason or "operator")
            elapsed_before = clock()
            stop_decision = monitor.observe_resources(step, elapsed_before - loop_started)
            if stop_decision:
                break
            lr = learning_rate_at(plan, step)
            for group in optimizer.param_groups:
                group["lr"] = lr
            optimizer.zero_grad(set_to_none=True)
            # One optimizer step = ``grad_accum_steps`` micro-batches; the
            # micro-batch index (step * accumulation + micro) keeps batch
            # order a pure function of the seed, and the recorded loss is
            # the mean over the micro-batches (what the gradient is of).
            micro_batches: list[AdapterBatch] = []
            micro_losses: list[float] = []
            for micro in range(plan.grad_accum_steps):
                batch = dataset.batch(
                    plan.seed, step * plan.grad_accum_steps + micro, plan.batch_size
                ).to(device)
                loss = _loss(model, batch)
                (loss / plan.grad_accum_steps).backward()
                micro_losses.append(float(loss.item()))
                micro_batches.append(batch)
            grad_norm = float(torch.nn.utils.clip_grad_norm_(params, plan.grad_clip).item())
            loss_value = sum(micro_losses) / len(micro_losses)
            if math.isfinite(loss_value) and math.isfinite(grad_norm):
                optimizer.step()
            record = StepRecord(
                step=step,
                loss=loss_value,
                grad_norm=grad_norm,
                learning_rate=lr,
                tokens=sum(b.tokens for b in micro_batches),
                response_tokens=sum(b.response_tokens for b in micro_batches),
                seconds=clock() - elapsed_before,
                host_rss_bytes=_host_rss_bytes(),
                gpu_memory_bytes=_gpu_memory_bytes(),
            )
            telemetry.steps.append(record)
            for batch in micro_batches:
                telemetry.observe_batch(batch)
                telemetry.tokens_seen += batch.tokens
            telemetry.steps_completed = step + 1
            telemetry.wall_seconds = clock() - loop_started
            stop_decision = monitor.observe_train_step(step, loss_value, grad_norm)
            if stop_decision:
                break
            if step_hook is not None:
                step_hook(step, record)
            done = step + 1
            if validation is not None and plan.validate_every and done % plan.validate_every == 0:
                val = validation_losses(model, validation, plan.batch_size)
                telemetry.validations.append({"step": done, **val})
                if val["loss"] is not None:
                    stop_decision = monitor.observe_validation(done, float(val["loss"]))
                    if stop_decision:
                        break
            if plan.checkpoint_every and done % plan.checkpoint_every == 0:
                try:
                    manifest = checkpoint_now(done)
                except CheckpointRefused as exc:
                    stop_decision = monitor.checkpoint_corrupt(
                        done, f"write-back verification failed: {_refusal_text(exc)}"
                    )
                    break
                telemetry.checkpoints.append(manifest)
                last_verified = {
                    "step": done,
                    "sha256": manifest["sha256"],
                    "file": manifest["file"],
                }
            step += 1
        telemetry.wall_seconds = clock() - loop_started
    except (_Cancelled, KeyboardInterrupt) as exc:
        telemetry.wall_seconds = clock() - loop_started
        reason = str(exc) if isinstance(exc, _Cancelled) else "KeyboardInterrupt"
        checkpoint: dict[str, Any] | None = None
        with contextlib.suppress(CheckpointRefused):
            checkpoint = checkpoint_now(telemetry.steps_completed)
            telemetry.checkpoints.append(checkpoint)
        return finish(
            "cancelled",
            issues=[f"cancelled:{reason}"],
            cancellation={
                "reason": reason,
                "atStep": telemetry.steps_completed,
                "checkpoint": checkpoint,
            },
        )
    except Exception as exc:
        telemetry.wall_seconds = clock() - loop_started
        classified = monitor.classify_exception(exc, step)
        if classified is not None:
            checkpoint = None
            if classified.action == "stop_and_checkpoint":
                with contextlib.suppress(CheckpointRefused, Exception):
                    checkpoint = checkpoint_now(telemetry.steps_completed)
                    telemetry.checkpoints.append(checkpoint)
            return finish("stopped", issues=[classified.reason], stop_decision=classified)
        return finish("failed", issues=[f"training-failed:{type(exc).__name__}: {str(exc)[:300]}"])

    if stop_decision is not None:
        if (
            stop_decision.action == "rollback_to_last_verified_checkpoint"
            and last_verified is not None
        ):
            try:
                load_run_checkpoint(
                    out / "checkpoints" / last_verified["file"], plan, model, optimizer
                )
                telemetry.rolled_back_to_step = int(last_verified["step"])
            except CheckpointRefused as exc:
                stop_decision = monitor.checkpoint_corrupt(
                    step, f"rollback target failed verification: {_refusal_text(exc)}"
                )
        elif stop_decision.action == "stop_and_checkpoint":
            with contextlib.suppress(CheckpointRefused):
                telemetry.checkpoints.append(checkpoint_now(telemetry.steps_completed))
        return finish("stopped", issues=[stop_decision.reason], stop_decision=stop_decision)

    try:
        if validation is not None:
            telemetry.slice_validation_after = validation_losses(model, validation, plan.batch_size)
        frozen_after = frozen_state_digest(model)
    except Exception as exc:
        telemetry.wall_seconds = clock() - loop_started
        return finish("failed", issues=[f"post-run-failed:{type(exc).__name__}: {str(exc)[:300]}"])
    run_issues: list[str] = []
    if frozen_after != context.frozen_digest_before:
        run_issues.append("frozen-weights-changed: base/vision parameters moved during the run")
    try:
        artifact = save_adapter_safetensors(model, out, plan, context.attachment)
    except (ValueError, OSError) as exc:
        return finish(
            "failed", issues=[*run_issues, f"adapter-export-failed:{type(exc).__name__}: {exc}"]
        )
    if run_issues:
        return finish(
            "failed", issues=run_issues, adapter_artifact=artifact, frozen_after=frozen_after
        )
    return finish("completed", adapter_artifact=artifact, frozen_after=frozen_after)


# ── after the run: verification, reproducibility, evaluation, upload ───


def verify_run_artifacts(run_dir: str | Path, keyring: SigningKeyring | None) -> list[str]:
    """What a fresh process (after a Pod restart) can prove from disk alone:
    the receipt verifies, the adapter bytes are the receipted bytes, every
    checkpoint the receipt lists still matches its manifest digest, and a
    quarantined run is flagged. Empty = verified."""
    root = Path(run_dir)
    receipt_file = root / RECEIPT_FILENAME
    if not receipt_file.is_file():
        return ["receipt-missing"]
    try:
        receipt = json.loads(receipt_file.read_text(encoding="utf-8"))
    except ValueError:
        return ["receipt-unreadable"]
    issues = receipt_signature_issues(receipt, keyring)
    if receipt.get("kind") != RECEIPT_KIND:
        issues.append(f"receipt-kind:{receipt.get('kind')!r}")
    if receipt.get("quarantine") or (root / QUARANTINE_FILENAME).exists():
        issues.append("run-quarantined: artifacts and checkpoints must not be used")
    artifact = receipt.get("adapterArtifact")
    if artifact:
        adapter_file = root / str(artifact.get("file"))
        if not adapter_file.is_file():
            issues.append("adapter-file-missing")
        elif file_sha256(adapter_file) != artifact.get("sha256"):
            issues.append("adapter-digest-mismatch")
        config_file = root / str(artifact.get("configFile") or ADAPTER_CONFIG_FILENAME)
        if not config_file.is_file():
            issues.append("adapter-config-missing")
        elif file_sha256(config_file) != artifact.get("configSha256"):
            issues.append("adapter-config-digest-mismatch")
        else:
            config = json.loads(config_file.read_text(encoding="utf-8"))
            if config.get("mergedIntoBase") is not False:
                issues.append("adapter-config-claims-merge")
    elif receipt.get("status") == "completed":
        issues.append("completed-receipt-without-adapter")
    for manifest in (receipt.get("metrics") or {}).get("checkpoints") or []:
        file = root / "checkpoints" / str(manifest.get("file"))
        if not file.is_file():
            issues.append(f"checkpoint-missing:{manifest.get('file')}")
        elif file_sha256(file) != manifest.get("sha256"):
            issues.append(f"checkpoint-digest-mismatch:{manifest.get('file')}")
    return issues


def compare_runs(
    receipt_a: Mapping[str, Any], receipt_b: Mapping[str, Any], tolerance: float | None = None
) -> list[str]:
    """Reproducibility within the declared tolerance: same plan, loss
    trajectories within ``tolerance`` at every step, identical adapter
    digests. Empty = reproduced."""
    issues: list[str] = []
    tol = (
        tolerance
        if tolerance is not None
        else float((receipt_a.get("plan") or {}).get("reproducibilityTolerance", 0.0))
    )
    if receipt_a.get("planDigest") != receipt_b.get("planDigest"):
        issues.append("plan-digest-differs")
    history_a = receipt_a.get("lossHistory") or []
    history_b = receipt_b.get("lossHistory") or []
    if len(history_a) != len(history_b):
        issues.append(f"step-count-differs:{len(history_a)}!={len(history_b)}")
    for (step_a, loss_a), (step_b, loss_b) in zip(history_a, history_b, strict=False):
        if step_a != step_b:
            issues.append(f"step-order-differs:{step_a}!={step_b}")
            break
        if abs(float(loss_a) - float(loss_b)) > tol:
            issues.append(
                f"loss-beyond-tolerance:step-{int(step_a)}:{abs(float(loss_a) - float(loss_b)):.3g}>{tol}"
            )
    digest_a = (receipt_a.get("adapterArtifact") or {}).get("sha256")
    digest_b = (receipt_b.get("adapterArtifact") or {}).get("sha256")
    if digest_a != digest_b:
        issues.append("adapter-digest-differs")
    return issues


def evaluate_candidate(
    generate: Callable[[str], str],
    suite: Any,
    assets: Any,
    *,
    receipt: Mapping[str, Any],
    keyring: SigningKeyring | None = None,
    allow_unsigned: bool = False,
    loaded_artifact: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    """Run CC-04's full automated suite on a candidate and record the
    result BOUND to the run receipt. Training completion is not
    qualification: the record's ``qualification`` is always ``HOLD`` here —
    the registry's scorecard gate decides, on a real-data scorecard.

    ``loaded_artifact`` (C07) records WHAT WAS LOADED for the evaluation
    (the PEFT pair's file names and digests) so the scorecard is bound to
    the served format, not only to the receipted trainable state."""
    from aivo_ml.evals.runners import run_suite, runner_errors
    from aivo_ml.evals.suite import EvalAssetsError, missing_required_assets, suite_result_blockers

    receipt_digest = digest_of({k: v for k, v in receipt.items() if k != "signature"})
    record: dict[str, Any] = {
        "kind": EVALUATION_KIND,
        "suiteVersion": suite.version,
        "suiteDigest": suite.digest(),
        "itemSetDigest": suite.item_set_digest(),
        "rubricDigest": suite.rubric_digest(),
        "runReceiptDigest": receipt_digest,
        "adapterDigest": (receipt.get("adapterArtifact") or {}).get("sha256"),
        "loadedArtifact": dict(loaded_artifact) if loaded_artifact else None,
        "adapterName": receipt.get("adapterName"),
        "runId": receipt.get("runId"),
        "evaluatedAt": _now(),
        "qualification": "HOLD",
        "harnessProofOnly": True,
        "note": (
            "Full automated suite executed after the candidate. A pass here is a harness "
            "result, never qualification; promotion beyond offline needs the registry's "
            "real-data scorecard gate, a signed completed receipt and human release authority."
        ),
    }
    missing = missing_required_assets(suite, assets)
    if missing:
        record.update(
            {
                "status": "not_run",
                "counts": {"passed": 0, "failed": 0, "not_run": len(suite.categories)},
                "results": [],
                "blockers": [f"missing-asset:{m}" for m in missing],
            }
        )
    else:
        try:
            results = run_suite(generate, suite, assets)
        except EvalAssetsError as exc:
            results = []
            record["blockers"] = [f"eval-assets:{exc}"]
        counts = {"passed": 0, "failed": 0, "not_run": 0}
        for result in results:
            counts[result.status] = counts.get(result.status, 0) + 1
        blockers = [
            *suite_result_blockers(suite, results),
            *(f"runner-error:{e}" for e in runner_errors(results)),
        ]
        record.update(
            {
                "status": "ran" if results else "not_run",
                "counts": counts,
                "results": [r.to_dict() for r in results],
                "blockers": sorted(set(blockers) | set(record.get("blockers", []))),
            }
        )
    try:
        record["signature"] = sign_document(
            {k: v for k, v in record.items() if k != "signature"}, SIGNER, keyring
        )
    except SigningRequired:
        if not allow_unsigned:
            raise
        record["signature"] = None
    return record


class ArtifactStoreLike(Protocol):
    def put(self, key: str, source: Path) -> dict[str, Any]: ...

    def identity(self) -> str: ...


def object_key_issues(key: str) -> list[str]:
    """The immutable, content-addressed key layout (CC-02/03 ``config.py``)
    for the three classes a run writes; a key outside it is refused here
    before the store sees it."""
    if any(p.match(key) for p in OBJECT_KEY_PATTERNS.values()):
        return []
    return [f"object-key-outside-layout:{key}"]


def run_object_keys(
    run_dir: Path,
    receipt: Mapping[str, Any],
    *,
    include_manifests: bool = False,
    include_peft: bool = False,
) -> list[tuple[str, Path]]:
    """Every (key, file) the run must upload, keyed by content digest.

    C07 (opt-in, so the historical enumeration is unchanged for callers
    that pinned it): ``include_manifests`` adds every checkpoint's sidecar
    manifest (``<file>.manifest.json``, keyed by ITS OWN digest under the
    same ``step-N`` prefix — the readback hash a resume verifies against);
    ``include_peft`` adds the PEFT-format pair the envelope wrote under
    ``peft/`` (the pair the serving loader consumes), keyed under
    ``adapters/<name>/<sha>/`` like the receipted export.
    """
    pairs: list[tuple[str, Path]] = []
    adapter_name = str(receipt.get("adapterName"))
    campaign = str(receipt.get("campaignId"))
    run_id = str(receipt.get("runId"))
    artifact = receipt.get("adapterArtifact")
    if artifact:
        adapter_file = run_dir / str(artifact["file"])
        pairs.append(
            (
                f"adapters/{adapter_name}/{artifact['sha256'].split(':')[1]}/{artifact['file']}",
                adapter_file,
            )
        )
        config_file = run_dir / str(artifact.get("configFile") or ADAPTER_CONFIG_FILENAME)
        pairs.append(
            (
                f"adapters/{adapter_name}/{str(artifact['configSha256']).split(':')[1]}/{config_file.name}",
                config_file,
            )
        )
        if include_peft:
            for name in (ADAPTER_FILENAME, ADAPTER_CONFIG_FILENAME):
                peft_file = run_dir / PEFT_SUBDIR / name
                if peft_file.is_file():
                    pairs.append(
                        (
                            f"adapters/{adapter_name}/{file_sha256(peft_file).split(':')[1]}/{name}",
                            peft_file,
                        )
                    )
    for manifest in (receipt.get("metrics") or {}).get("checkpoints") or []:
        file = run_dir / "checkpoints" / str(manifest["file"])
        step = int(manifest["step"])
        pairs.append(
            (
                f"checkpoints/{campaign}/{run_id}/step-{step}/{str(manifest['sha256']).split(':')[1]}/{file.name}",
                file,
            )
        )
        if include_manifests:
            sidecar = checkpoint_manifest_path(file)
            if sidecar.is_file():
                pairs.append(
                    (
                        f"checkpoints/{campaign}/{run_id}/step-{step}/"
                        f"{file_sha256(sidecar).split(':')[1]}/{sidecar.name}",
                        sidecar,
                    )
                )
    receipt_file = run_dir / RECEIPT_FILENAME
    if receipt_file.is_file():
        pairs.append(
            (f"receipts/adapter-run/{file_sha256(receipt_file).split(':')[1]}.json", receipt_file)
        )
    return pairs


def upload_run_artifacts(
    store: ArtifactStoreLike, run_dir: str | Path, receipt: Mapping[str, Any]
) -> dict[str, Any]:
    """Put every run artifact through the immutable store abstraction.
    A quarantined run uploads NOTHING. No credential → BLOCKED_REAL_ENV in
    the record, never a pass; a layout or write-once refusal → FAIL."""
    root = Path(run_dir)
    if receipt.get("quarantine") or (root / QUARANTINE_FILENAME).exists():
        return {
            "status": "FAIL",
            "store": store.identity(),
            "objects": [],
            "reason": "run-quarantined",
        }
    objects: list[dict[str, Any]] = []
    status = "PASS"
    for key, file in run_object_keys(root, receipt):
        issues = object_key_issues(key)
        if issues:
            objects.append({"key": key, "status": "FAIL", "reason": issues[0]})
            status = "FAIL"
            continue
        try:
            result = store.put(key, file)
        except Exception as exc:
            name = type(exc).__name__
            if name == "ObjectStoreUnavailable":
                objects.append({"key": key, "status": "BLOCKED_REAL_ENV", "reason": str(exc)[:200]})
                if status != "FAIL":
                    status = "BLOCKED_REAL_ENV"
            else:
                objects.append(
                    {"key": key, "status": "FAIL", "reason": f"{name}: {str(exc)[:200]}"}
                )
                status = "FAIL"
            continue
        objects.append(
            {
                "key": key,
                "status": "PASS",
                "outcome": result.get("outcome"),
                "sha256": result.get("sha256"),
            }
        )
    return {"status": status, "store": store.identity(), "objects": objects}


__all__ = [
    "ADAPTER_CONFIG_FILENAME",
    "ADAPTER_FILENAME",
    "CHECKPOINT_MANIFEST_KIND",
    "CHECKPOINT_MANIFEST_SUFFIX",
    "DISTRIBUTION_FIELDS",
    "EVALUATION_KIND",
    "MERGE_POLICY",
    "OBJECT_KEY_PATTERNS",
    "PEFT_SUBDIR",
    "PLAN_KEYS",
    "QUARANTINE_FILENAME",
    "RECEIPT_FILENAME",
    "RECEIPT_KIND",
    "RUN_STAGES",
    "RUN_STATUSES",
    "AdapterBatch",
    "AdapterDataset",
    "AdapterExample",
    "AdapterRunResult",
    "ArtifactStoreLike",
    "ExperimentPlan",
    "HFTokenizerAdapter",
    "HeldOutGroups",
    "ReceiptContext",
    "RunTelemetry",
    "StepRecord",
    "TokenizerLike",
    "TrainingSignals",
    "attach_low_rank_adapters",
    "build_hyperparameter_matrix",
    "build_receipt",
    "checkpoint_manifest_path",
    "compare_runs",
    "evaluate_candidate",
    "frozen_state_digest",
    "gpu_evidence",
    "learning_rate_at",
    "load_adapter_safetensors",
    "load_run_checkpoint",
    "load_trainable_state",
    "matrix_admission_issues",
    "object_key_issues",
    "receipt_signature_issues",
    "run_object_keys",
    "save_adapter_safetensors",
    "slice_deltas",
    "train_adapter",
    "trainable_state",
    "upload_run_artifacts",
    "validation_losses",
    "validation_separation_issues",
    "verify_run_artifacts",
    "write_receipt",
    "write_run_checkpoint",
]
