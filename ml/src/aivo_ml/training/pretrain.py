"""Distributed pretraining with checkpointing and recovery (GL-A8-7, Track B).

The training loop, plus the two operational properties the charter asks
for by name — distributed execution and recovery — and the one this
program adds: the run tells the truth about itself.

**Recovery.** A checkpoint stores model weights, optimizer state, the step
counter and the data-iteration position. Resuming restores all four, so a
resumed run continues rather than silently restarting its schedule on old
weights — a failure mode that produces a plausible loss curve and a model
that saw its early data twice.

**Distribution.** `torchrun` sets RANK/WORLD_SIZE/LOCAL_RANK in the
environment; :func:`distributed_context` reads them and initializes the
process group, wrapping the model in DistributedDataParallel and sharding
the data by rank. With world_size 1 — the default, and what the tests
exercise — it is a no-op passthrough, so single-process and distributed
runs execute the same code path rather than two divergent ones.

**Honest status.** Every exit writes a :class:`TrainingReceipt`. A crash
writes `failed` with the exception as its reason; an interrupt writes
`aborted`; only a loop that reached `max_steps` writes `completed`. The
status is derived from what happened, and nothing here can emit a
`completed` receipt for a run that did not complete — which is what makes
the promotion gate downstream mean anything.

NOTHING IN THIS REPOSITORY HAS BEEN TRAINED WITH THIS HARNESS AT SCALE.
It is exercised on tiny CPU models in tests. See ml/README.md.
"""

from __future__ import annotations

import contextlib
import hashlib
import json
import logging
import os
import time
from collections.abc import Iterator, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Protocol

from aivo_ml.checkpoints import load_payload, save_payload
from aivo_ml.receipts import TrainingInputs, TrainingReceipt, TrainingRun
from aivo_ml.training.config import TrainingConfig, learning_rate_at, require_valid
from aivo_ml.training.model import _torch, build_model

logger = logging.getLogger("aivo-ml.pretrain")


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


@dataclass
class DistributedInfo:
    rank: int = 0
    world_size: int = 1
    local_rank: int = 0
    backend: str = "gloo"

    @property
    def is_distributed(self) -> bool:
        return self.world_size > 1

    @property
    def is_main(self) -> bool:
        """Only the main process writes checkpoints, receipts and logs."""
        return self.rank == 0


def distributed_info_from_env(env: dict[str, str] | None = None) -> DistributedInfo:
    """Read torchrun's environment. Defaults to single-process."""
    source = env if env is not None else dict(os.environ)

    def _int(name: str, default: int) -> int:
        try:
            return int(source.get(name, default))
        except (TypeError, ValueError):
            return default

    world_size = max(1, _int("WORLD_SIZE", 1))
    return DistributedInfo(
        rank=_int("RANK", 0),
        world_size=world_size,
        local_rank=_int("LOCAL_RANK", 0),
        # NCCL for GPU collectives, gloo on CPU. Chosen from what is
        # actually available rather than assumed.
        backend=source.get("AIVO_DDP_BACKEND", "") or "gloo",
    )


@contextlib.contextmanager
def distributed_context(info: DistributedInfo) -> Iterator[DistributedInfo]:
    """Initialize and tear down the process group.

    A no-op at world_size 1, so the single-process path is the same code
    the distributed path runs.
    """
    if not info.is_distributed:
        yield info
        return
    torch = _torch()
    backend = info.backend
    if backend == "gloo" and torch.cuda.is_available():
        backend = "nccl"
    torch.distributed.init_process_group(
        backend=backend, rank=info.rank, world_size=info.world_size
    )
    try:
        if torch.cuda.is_available():
            torch.cuda.set_device(info.local_rank)
        yield info
    finally:
        torch.distributed.destroy_process_group()


# ── Data ─────────────────────────────────────────────────────────────


class SequenceDataset(Protocol):
    """What the loop actually needs from a dataset: fixed-length training
    sequences and a rank shard. TokenDataset satisfies it in memory;
    aivo_ml.corpus.shards.MemmapTokenDataset satisfies it over
    memory-mapped content-addressed shard files (equivalence pinned by
    test) — the loop cannot tell them apart, by design."""

    seq_len: int

    def __len__(self) -> int: ...

    def __getitem__(self, index: int) -> list[int]: ...

    def shard(self, rank: int, world_size: int) -> SequenceDataset: ...


@dataclass
class TokenDataset:
    """A flat token stream chunked into fixed-length training sequences.

    Holding the whole stream in memory is right for the corpora this is
    tested on and wrong for a real pretraining corpus; a memory-mapped
    shard reader is the documented next step (ml/README.md). The sequence
    boundaries are computed the same way either way, so replacing the
    backing store does not change what the model sees.
    """

    tokens: Sequence[int]
    seq_len: int

    def __post_init__(self) -> None:
        if self.seq_len < 2:
            raise ValueError("seq_len must be at least 2 to form a next-token target")

    def __len__(self) -> int:
        # +1 because a sequence of length seq_len needs seq_len+1 tokens to
        # produce aligned inputs and labels.
        return max(0, (len(self.tokens) - 1) // self.seq_len)

    def __getitem__(self, index: int) -> list[int]:
        start = index * self.seq_len
        return list(self.tokens[start : start + self.seq_len + 1])

    def shard(self, rank: int, world_size: int) -> TokenDataset:
        """This rank's disjoint slice. Strided so each rank sees the whole
        distribution rather than one contiguous region of the corpus."""
        if world_size <= 1:
            return self
        kept: list[int] = []
        for index in range(rank, len(self), world_size):
            kept.extend(self[index][:-1])
        # Re-append one token so the final sequence has its label.
        if kept:
            kept.append(kept[-1])
        return TokenDataset(tokens=kept, seq_len=self.seq_len)


def batches(
    dataset: SequenceDataset, batch_size: int, seed: int, start_index: int = 0
) -> Iterator[tuple[int, list[list[int]]]]:
    """Yield ``(next_index, batch)`` in a deterministic shuffled order.

    `next_index` is what a checkpoint stores, so a resumed run continues
    from the same position in the same permutation. Deriving the
    permutation from `seed` rather than from RNG state means recovery does
    not depend on serializing a generator.
    """
    total = len(dataset)
    if total == 0:
        return
    order = list(range(total))
    # Deterministic Fisher-Yates from a seeded hash stream.
    for i in range(total - 1, 0, -1):
        digest = hashlib.sha256(f"aivo-shuffle/{seed}/{i}".encode()).digest()
        j = int.from_bytes(digest[:8], "big") % (i + 1)
        order[i], order[j] = order[j], order[i]

    index = start_index
    while True:
        batch: list[list[int]] = []
        while len(batch) < batch_size:
            batch.append(dataset[order[index % total]])
            index += 1
        yield index, batch


# ── Checkpointing ────────────────────────────────────────────────────


@dataclass
class Checkpoint:
    step: int
    data_index: int
    config_digest: str


def save_checkpoint(
    path: str | Path,
    model: Any,
    optimizer: Any,
    step: int,
    data_index: int,
    config: TrainingConfig,
) -> Path:
    """Write a resumable checkpoint atomically.

    Atomic because a checkpoint half-written when a node died is worse than
    no checkpoint: recovery would load truncated weights and report a
    successful resume.
    """
    target = Path(path)
    module: Any = model.module if hasattr(model, "module") else model
    payload = {
        "step": step,
        "dataIndex": data_index,
        "configDigest": config.digest(),
        "model": module.state_dict(),
        "optimizer": optimizer.state_dict(),
    }
    # Shared saver (aivo_ml.checkpoints): atomic write + digest sidecar, so
    # the hardened loader can verify the bytes before deserializing them.
    save_payload(target, payload)
    return target


def load_checkpoint(
    path: str | Path,
    model: Any,
    optimizer: Any,
    config: TrainingConfig,
    expected_digest: str | None = None,
) -> Checkpoint:
    """Restore weights, optimizer state, step and data position.

    Refuses a checkpoint from a different config: resuming step 400 of a
    different architecture or schedule would produce a model whose receipt
    describes a run that never happened. The bytes are digest-verified and
    deserialized weights-only by the shared loader (NEW-TORCH-LOAD-PICKLE);
    ``expected_digest`` (from a manifest/receipt) overrides the sidecar.
    """
    payload = load_payload(Path(path), expected_digest)
    stored = payload.get("configDigest")
    if stored != config.digest():
        raise ValueError(
            f"checkpoint was written under config {stored}, but this run is "
            f"{config.digest()} — refusing to resume across a config change"
        )
    module = model.module if hasattr(model, "module") else model
    module.load_state_dict(payload["model"])
    optimizer.load_state_dict(payload["optimizer"])
    return Checkpoint(
        step=int(payload["step"]),
        data_index=int(payload["dataIndex"]),
        config_digest=stored,
    )


def artifact_digest(path: str | Path) -> str:
    """`sha256:<hex>` of a weights file, streamed."""
    digest = hashlib.sha256()
    with Path(path).open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return "sha256:" + digest.hexdigest()


# ── The loop ─────────────────────────────────────────────────────────


@dataclass
class PretrainResult:
    receipt: TrainingReceipt
    artifact_path: Path | None
    steps_completed: int
    final_loss: float | None
    #: Loss at each logged step — the evidence a run actually learned.
    loss_history: list[tuple[int, float]]


def pretrain(
    config: TrainingConfig,
    dataset: SequenceDataset,
    inputs: TrainingInputs,
    output_dir: str | Path,
    model_id: str = "aivo-educore",
    model_version: str = "0.0.0-dev",
    resume_from: str | Path | None = None,
    info: DistributedInfo | None = None,
) -> PretrainResult:
    """Run pretraining and return the run's honest receipt.

    Never raises on a training failure: it records `failed` with the reason
    and returns. An exception that escapes here would leave the run with no
    record at all, and a missing record is indistinguishable from a run
    that was never started.
    """
    require_valid(config)
    torch = _torch()
    dist_info = info or distributed_info_from_env()

    run = TrainingRun(
        status="not-started",
        steps_planned=config.max_steps,
        world_size=dist_info.world_size,
    )
    receipt = TrainingReceipt(
        model_id=model_id,
        model_version=model_version,
        track=config.track,
        artifact_digest="",
        inputs=inputs,
        run=run,
    )
    result = PretrainResult(receipt, None, 0, None, [])

    out_dir = Path(output_dir)
    if dist_info.is_main:
        out_dir.mkdir(parents=True, exist_ok=True)

    with distributed_context(dist_info):
        try:
            torch.manual_seed(config.seed + dist_info.rank)
            shard = dataset.shard(dist_info.rank, dist_info.world_size)
            if len(shard) == 0:
                raise ValueError(
                    "dataset produced no training sequences — check seq_len against the corpus size"
                )

            model = build_model(config.model)
            optimizer = torch.optim.AdamW(
                model.parameters(),
                lr=config.optimizer.learning_rate,
                weight_decay=config.optimizer.weight_decay,
                betas=(config.optimizer.beta1, config.optimizer.beta2),
            )

            start_step, data_index = 0, 0
            if resume_from is not None and Path(resume_from).exists():
                restored = load_checkpoint(resume_from, model, optimizer, config)
                start_step, data_index = restored.step, restored.data_index
                logger.info(
                    json.dumps({"event": "resumed", "step": start_step, "dataIndex": data_index})
                )

            if dist_info.is_distributed:
                model = torch.nn.parallel.DistributedDataParallel(model)

            run.status = "running"
            run.started_at = _now()
            model.train()
            stream = batches(shard, config.batch_size, config.seed, data_index)
            started = time.monotonic()
            step = start_step
            loss_value: float | None = None

            for step in range(start_step, config.max_steps):
                lr = learning_rate_at(config, step)
                for group in optimizer.param_groups:
                    group["lr"] = lr

                optimizer.zero_grad(set_to_none=True)
                accumulated = 0.0
                for _ in range(config.grad_accum_steps):
                    data_index, batch = next(stream)
                    tensor = torch.tensor(batch, dtype=torch.long)
                    out = model(tensor, labels=tensor)
                    # Scale so the accumulated gradient matches one large
                    # batch rather than the sum of several.
                    loss = out["loss"] / config.grad_accum_steps
                    loss.backward()
                    accumulated += float(loss.item())

                torch.nn.utils.clip_grad_norm_(model.parameters(), config.optimizer.grad_clip)
                optimizer.step()
                loss_value = accumulated
                run.steps_completed = step + 1
                run.tokens_seen += (
                    config.batch_size
                    * config.grad_accum_steps
                    * config.seq_len
                    * dist_info.world_size
                )

                if step % config.log_every == 0 or step == config.max_steps - 1:
                    result.loss_history.append((step, loss_value))
                    if dist_info.is_main:
                        logger.info(
                            json.dumps(
                                {
                                    "event": "step",
                                    "step": step,
                                    "loss": round(loss_value, 6),
                                    "lr": lr,
                                }
                            )
                        )
                if (
                    dist_info.is_main
                    and config.checkpoint_every
                    and (step + 1) % config.checkpoint_every == 0
                ):
                    save_checkpoint(
                        out_dir / "checkpoint.pt",
                        model,
                        optimizer,
                        step + 1,
                        data_index,
                        config,
                    )

            run.final_loss = loss_value
            result.final_loss = loss_value
            result.steps_completed = run.steps_completed

            if dist_info.is_main:
                save_checkpoint(
                    out_dir / "checkpoint.pt",
                    model,
                    optimizer,
                    run.steps_completed,
                    data_index,
                    config,
                )
                artifact = out_dir / "model.pt"
                module = model.module if hasattr(model, "module") else model
                save_payload(
                    artifact, {"config": config.model.__dict__, "model": module.state_dict()}
                )
                receipt.artifact_digest = artifact_digest(artifact)
                result.artifact_path = artifact

            run.finished_at = _now()
            # The only place `completed` is ever written, and only after the
            # loop reached its planned step count.
            run.status = "completed"
            logger.info(
                json.dumps(
                    {
                        "event": "completed",
                        "steps": run.steps_completed,
                        "seconds": round(time.monotonic() - started, 3),
                        "finalLoss": loss_value,
                    }
                )
            )

        except KeyboardInterrupt:
            run.status = "aborted"
            run.failure_reason = "interrupted"
            run.finished_at = _now()
        except Exception as exc:  # a crash must still produce a record
            run.status = "failed"
            run.failure_reason = f"{type(exc).__name__}: {exc}"
            run.finished_at = _now()
            logger.exception(json.dumps({"event": "failed", "reason": run.failure_reason}))

    result.steps_completed = run.steps_completed
    return result
