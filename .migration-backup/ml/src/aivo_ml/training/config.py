"""Architecture and run configuration (Workstream A8, GL-A8-7).

Covers both charter tracks, because they differ in what they start from
rather than in what they need configured:

  * **Track B** trains from scratch on the licensed corpus. `base_model`
    is None and the architecture fields are the design.
  * **Track A** continues pretraining from a benchmarked open-weight base.
    `base_model` names the checkpoint and `base_model_license` names the
    terms it comes under — required, because a permissive corpus does not
    launder a base model we are not allowed to build on.

Configs are content-addressed. `digest()` covers every field, so a
training receipt binds the artifact to the exact architecture and schedule
that produced it, and changing a hyperparameter necessarily changes the
identity of what comes out.

Validation is an issue list and is genuinely restrictive: a config that
cannot train (zero layers, a head count that does not divide the hidden
size) is caught here rather than at step 0 of a multi-day distributed run.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import asdict, dataclass, field

#: Open-weight bases approved for Track A adaptation, with the license each
#: comes under. An empty registry is the honest default: a base appears
#: here only after its terms were read and a benchmark was run. Nothing in
#: the pipeline will adapt a base that is not on this list.
APPROVED_BASE_MODELS: dict[str, str] = {
    # snap-5b9bf5ae07ab6056, CC-29 ladder signed in this same commit (rung 4/4)
    "hf:Qwen/Qwen2.5-7B-Instruct": "Apache-2.0",
    # ADR 0024 pool bases, snap-9f501f45adbd4c67 (aivo-reasoner) and
    # snap-96d162d6e5fee7b0 (aivo-tutor); four distinct rungs signed 2026-09-13/14,
    # release rung landed in this same commit (rung 4/4)
    "hf:Qwen/Qwen3.8-27B": "Apache-2.0",
    "hf:Qwen/Qwen3.5-35B-A3B-FP8": "Apache-2.0",
}


@dataclass(frozen=True)
class ModelConfig:
    """Decoder-only transformer LM architecture."""

    vocab_size: int
    hidden_size: int = 256
    num_layers: int = 4
    num_heads: int = 4
    #: Feed-forward inner width. Defaults to 4x hidden when left at 0.
    ffn_size: int = 0
    max_seq_len: int = 512
    dropout: float = 0.0
    tie_embeddings: bool = True

    @property
    def effective_ffn_size(self) -> int:
        return self.ffn_size or self.hidden_size * 4

    @property
    def head_dim(self) -> int:
        return self.hidden_size // self.num_heads

    def parameter_estimate(self) -> int:
        """Approximate parameter count, for capacity planning.

        Named an ESTIMATE because it is arithmetic over the config, not a
        count of an instantiated model. `aivo_ml.training.model` exposes the
        real count once weights exist.
        """
        embed = self.vocab_size * self.hidden_size
        attn = 4 * self.hidden_size * self.hidden_size
        ffn = 2 * self.hidden_size * self.effective_ffn_size
        norms = 4 * self.hidden_size
        per_layer = attn + ffn + norms
        total = embed + self.num_layers * per_layer + self.hidden_size
        if not self.tie_embeddings:
            total += embed
        return total

    def validate(self) -> list[str]:
        issues: list[str] = []
        if self.vocab_size <= 0:
            issues.append("vocab_size must be positive")
        if self.hidden_size <= 0:
            issues.append("hidden_size must be positive")
        if self.num_layers <= 0:
            issues.append("num_layers must be positive")
        if self.num_heads <= 0:
            issues.append("num_heads must be positive")
        elif self.hidden_size % self.num_heads:
            issues.append(
                f"hidden_size {self.hidden_size} is not divisible by num_heads {self.num_heads}"
            )
        if self.max_seq_len <= 0:
            issues.append("max_seq_len must be positive")
        if not 0.0 <= self.dropout < 1.0:
            issues.append("dropout must be in [0, 1)")
        return issues


@dataclass(frozen=True)
class OptimizerConfig:
    learning_rate: float = 3e-4
    weight_decay: float = 0.1
    beta1: float = 0.9
    beta2: float = 0.95
    grad_clip: float = 1.0
    warmup_steps: int = 100
    #: "cosine" | "linear" | "constant"
    schedule: str = "cosine"
    min_lr_ratio: float = 0.1

    def validate(self) -> list[str]:
        issues: list[str] = []
        if self.learning_rate <= 0:
            issues.append("learning_rate must be positive")
        if self.schedule not in ("cosine", "linear", "constant"):
            issues.append(f"unknown schedule {self.schedule!r}")
        if not 0.0 <= self.min_lr_ratio <= 1.0:
            issues.append("min_lr_ratio must be in [0, 1]")
        if self.warmup_steps < 0:
            issues.append("warmup_steps must be non-negative")
        return issues


@dataclass(frozen=True)
class TrainingConfig:
    """A complete, reproducible training run specification."""

    run_name: str
    model: ModelConfig
    optimizer: OptimizerConfig = field(default_factory=OptimizerConfig)
    batch_size: int = 8
    seq_len: int = 128
    max_steps: int = 100
    #: Steps between checkpoints. Recovery granularity — see pretrain.py.
    checkpoint_every: int = 50
    log_every: int = 10
    seed: int = 1
    #: Track A only: the base checkpoint being adapted.
    base_model: str | None = None
    base_model_license: str | None = None
    #: Gradient accumulation, so an effective batch larger than device
    #: memory is expressible rather than silently unreachable.
    grad_accum_steps: int = 1

    @property
    def track(self) -> str:
        return "track-a" if self.base_model else "track-b"

    @property
    def effective_batch_size(self) -> int:
        return self.batch_size * self.grad_accum_steps

    def validate(self) -> list[str]:
        issues = [f"model: {i}" for i in self.model.validate()]
        issues += [f"optimizer: {i}" for i in self.optimizer.validate()]
        if not self.run_name.strip():
            issues.append("run_name is required")
        if self.batch_size <= 0:
            issues.append("batch_size must be positive")
        if self.seq_len <= 0:
            issues.append("seq_len must be positive")
        elif self.seq_len > self.model.max_seq_len:
            issues.append(
                f"seq_len {self.seq_len} exceeds model.max_seq_len {self.model.max_seq_len}"
            )
        if self.max_steps <= 0:
            issues.append("max_steps must be positive")
        if self.checkpoint_every <= 0:
            issues.append("checkpoint_every must be positive")
        if self.grad_accum_steps <= 0:
            issues.append("grad_accum_steps must be positive")

        if self.base_model is not None:
            # Track A: the base must be one we approved, under stated terms.
            if self.base_model not in APPROVED_BASE_MODELS:
                issues.append(
                    f"base_model {self.base_model!r} is not in APPROVED_BASE_MODELS — "
                    "benchmark it and record its license before adapting it"
                )
            if not (self.base_model_license or "").strip():
                issues.append("base_model_license is required when base_model is set")
        elif self.base_model_license:
            issues.append("base_model_license set without a base_model")
        return issues

    def to_dict(self) -> dict:
        return {
            "runName": self.run_name,
            "track": self.track,
            "model": asdict(self.model),
            "optimizer": asdict(self.optimizer),
            "batchSize": self.batch_size,
            "seqLen": self.seq_len,
            "maxSteps": self.max_steps,
            "checkpointEvery": self.checkpoint_every,
            "logEvery": self.log_every,
            "seed": self.seed,
            "baseModel": self.base_model,
            "baseModelLicense": self.base_model_license,
            "gradAccumSteps": self.grad_accum_steps,
        }

    def digest(self) -> str:
        canonical = json.dumps(self.to_dict(), sort_keys=True, separators=(",", ":"))
        return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()

    @classmethod
    def from_dict(cls, raw: dict) -> TrainingConfig:
        """Rebuild a config from its `to_dict` document (the shape a
        training campaign pins). `track` is ignored on input — it is
        DERIVED from base_model, never asserted."""
        model_raw = raw.get("model") or {}
        optimizer_raw = raw.get("optimizer") or {}
        return cls(
            run_name=raw.get("runName", ""),
            model=ModelConfig(**model_raw),
            optimizer=OptimizerConfig(**optimizer_raw),
            batch_size=int(raw.get("batchSize", 8)),
            seq_len=int(raw.get("seqLen", 128)),
            max_steps=int(raw.get("maxSteps", 100)),
            checkpoint_every=int(raw.get("checkpointEvery", 50)),
            log_every=int(raw.get("logEvery", 10)),
            seed=int(raw.get("seed", 1)),
            base_model=raw.get("baseModel"),
            base_model_license=raw.get("baseModelLicense"),
            grad_accum_steps=int(raw.get("gradAccumSteps", 1)),
        )


class ConfigRejected(RuntimeError):
    def __init__(self, issues: list[str]):
        super().__init__("invalid training config: " + "; ".join(issues))
        self.issues = issues


def require_valid(config: TrainingConfig) -> TrainingConfig:
    """Fail-closed gate. A multi-day run should not start on a bad config."""
    issues = config.validate()
    if issues:
        raise ConfigRejected(issues)
    return config


def learning_rate_at(config: TrainingConfig, step: int) -> float:
    """The LR schedule, as a pure function of step.

    Pure so it is testable without a training loop, and so a resumed run
    computes the same LR at step N as an uninterrupted one would — a
    schedule that depends on optimizer state is a silent source of
    divergence after recovery.
    """
    opt = config.optimizer
    peak = opt.learning_rate
    if step < opt.warmup_steps:
        return peak * (step + 1) / max(1, opt.warmup_steps)
    if opt.schedule == "constant":
        return peak
    decay_steps = max(1, config.max_steps - opt.warmup_steps)
    progress = min(1.0, (step - opt.warmup_steps) / decay_steps)
    floor = peak * opt.min_lr_ratio
    if opt.schedule == "linear":
        return floor + (peak - floor) * (1.0 - progress)
    import math

    return floor + (peak - floor) * 0.5 * (1.0 + math.cos(math.pi * progress))
