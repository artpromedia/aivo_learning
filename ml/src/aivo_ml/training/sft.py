"""Supervised fine-tuning (Phase 5 — the "supervised" half of post-training).

Prompt/response pairs with the loss masked to RESPONSE tokens only: the
model is graded on what it should say, never on predicting the prompt it
was given. Every exit writes a receipt exactly like pretraining — a
crashed SFT run records `failed`, and only a loop that finished its plan
records `completed`.
"""

from __future__ import annotations

import hashlib
import json
import logging
import time
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_ml.checkpoints import load_payload, save_payload
from aivo_ml.receipts import TrainingInputs, TrainingReceipt, TrainingRun
from aivo_ml.tokenizer.bpe import BpeTokenizer
from aivo_ml.training.config import TrainingConfig, learning_rate_at, require_valid
from aivo_ml.training.model import _torch, build_model
from aivo_ml.training.pretrain import artifact_digest, save_checkpoint

logger = logging.getLogger("aivo-ml.sft")

#: Loss mask value for tokens that must not be graded (prompt positions).
IGNORE_INDEX = -100


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


@dataclass(frozen=True)
class SftExample:
    """One supervised pair. Provenance for synthetic examples lives on the
    corpus documents (corpus/provenance.py); by the time examples reach
    this loop they came from an APPROVED manifest."""

    prompt: str
    response: str


def encode_example(
    tokenizer: BpeTokenizer, example: SftExample, seq_len: int
) -> tuple[list[int], list[int]] | None:
    """``(input_ids, labels)`` with prompt positions masked, or None when
    the pair cannot fit a single response token inside seq_len."""
    prompt_ids = tokenizer.encode(example.prompt, add_bos=True)
    response_ids = tokenizer.encode(example.response, add_eos=True)
    ids = (prompt_ids + response_ids)[: seq_len + 1]
    if len(ids) <= len(prompt_ids):
        return None  # response fully truncated away — nothing to grade
    labels = [IGNORE_INDEX] * min(len(prompt_ids), len(ids)) + ids[len(prompt_ids) :]
    return ids, labels[: len(ids)]


def _pad(rows: list[list[int]], value: int) -> list[list[int]]:
    width = max(len(r) for r in rows)
    return [r + [value] * (width - len(r)) for r in rows]


@dataclass
class SftResult:
    receipt: TrainingReceipt
    artifact_path: Path | None
    steps_completed: int
    final_loss: float | None


def sft(
    config: TrainingConfig,
    tokenizer: BpeTokenizer,
    examples: Sequence[SftExample],
    inputs: TrainingInputs,
    output_dir: str | Path,
    model_id: str = "aivo-educore",
    model_version: str = "0.0.0-dev",
    init_from: str | Path | None = None,
    init_from_digest: str | None = None,
) -> SftResult:
    """Run supervised fine-tuning; never raises on a training failure.

    ``init_from`` loads a pretrained artifact (the usual case — SFT that
    starts from random weights is legal for pipeline proofs but is exactly
    the kind of thing invariant 19 keeps out of production). The artifact
    is loaded through the shared digest-verified, weights-only loader;
    ``init_from_digest`` is the receipt's ``artifactDigest`` when the caller
    holds it (else the saver's sidecar / sibling receipt is used).
    """
    require_valid(config)
    torch = _torch()

    run = TrainingRun(status="not-started", steps_planned=config.max_steps)
    receipt = TrainingReceipt(
        model_id=model_id,
        model_version=model_version,
        track=config.track,
        artifact_digest="",
        inputs=inputs,
        run=run,
        notes="post-training:sft",
    )
    result = SftResult(receipt, None, 0, None)
    out_dir = Path(output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    try:
        torch.manual_seed(config.seed)
        encoded = [e for e in (encode_example(tokenizer, x, config.seq_len) for x in examples) if e]
        if not encoded:
            raise ValueError("no SFT example fits seq_len — nothing to grade")

        model = build_model(config.model)
        if init_from is not None:
            payload = load_payload(Path(init_from), init_from_digest)
            model.load_state_dict(payload["model"])
        optimizer = torch.optim.AdamW(
            model.parameters(),
            lr=config.optimizer.learning_rate,
            weight_decay=config.optimizer.weight_decay,
            betas=(config.optimizer.beta1, config.optimizer.beta2),
        )

        run.status = "running"
        run.started_at = _now()
        model.train()
        started = time.monotonic()
        pad_id = tokenizer.special_id("<|pad|>")
        loss_value: float | None = None

        for step in range(config.max_steps):
            lr = learning_rate_at(config, step)
            for group in optimizer.param_groups:
                group["lr"] = lr
            # Deterministic example order from the seed, reshuffled per epoch.
            batch_rows = []
            for offset in range(config.batch_size):
                index_seed = f"aivo-sft/{config.seed}/{step}/{offset}".encode()
                index = int.from_bytes(hashlib.sha256(index_seed).digest()[:8], "big")
                batch_rows.append(encoded[index % len(encoded)])

            padded = _pad([r[0] for r in batch_rows], pad_id)
            padded_labels = _pad([r[1] for r in batch_rows], IGNORE_INDEX)
            # Rows carry up to seq_len+1 tokens (inputs AND the final target);
            # the model consumes only the first seq_len as inputs. Feeding the
            # full row overflowed max_seq_len exactly when an example filled
            # the window — position t of the truncated input still predicts
            # row token t+1, so the loss is unchanged for every shorter row.
            input_ids = torch.tensor([row[:-1] for row in padded], dtype=torch.long)
            labels = torch.tensor([row[1:] for row in padded_labels], dtype=torch.long)
            optimizer.zero_grad(set_to_none=True)
            logits = model(input_ids)["logits"]
            # Position t predicts token t+1; prompt/pad positions are masked.
            loss = torch.nn.functional.cross_entropy(
                logits.reshape(-1, logits.size(-1)),
                labels.reshape(-1),
                ignore_index=IGNORE_INDEX,
            )
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), config.optimizer.grad_clip)
            optimizer.step()
            loss_value = float(loss.item())
            run.steps_completed = step + 1
            run.tokens_seen += int(input_ids.numel())
            if step % config.log_every == 0 or step == config.max_steps - 1:
                logger.info(
                    json.dumps({"event": "sft-step", "step": step, "loss": round(loss_value, 6)})
                )

        run.final_loss = loss_value
        result.final_loss = loss_value
        save_checkpoint(out_dir / "checkpoint.pt", model, optimizer, run.steps_completed, 0, config)
        artifact = out_dir / "model.pt"
        save_payload(artifact, {"config": config.model.__dict__, "model": model.state_dict()})
        receipt.artifact_digest = artifact_digest(artifact)
        result.artifact_path = artifact
        run.finished_at = _now()
        run.status = "completed"
        logger.info(
            json.dumps(
                {
                    "event": "sft-completed",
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
        logger.exception(json.dumps({"event": "sft-failed", "reason": run.failure_reason}))

    result.steps_completed = run.steps_completed
    return result


def load_sft_examples(path: str | Path) -> list[SftExample]:
    """Read chat-format JSONL ({"prompt": …, "response": …} per line).
    Malformed lines are ERRORS, not skips — a silently dropped example
    changes what the model was graded on."""
    examples: list[SftExample] = []
    for line_no, raw_line in enumerate(
        Path(path).read_text(encoding="utf-8").splitlines(), start=1
    ):
        line = raw_line.strip()
        if not line:
            continue
        record: Any = json.loads(line)
        prompt, response = record.get("prompt"), record.get("response")
        if not isinstance(prompt, str) or not isinstance(response, str) or not response:
            raise ValueError(f"line {line_no}: not a prompt/response pair")
        examples.append(SftExample(prompt=prompt, response=response))
    return examples
