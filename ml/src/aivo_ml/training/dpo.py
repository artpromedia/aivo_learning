"""Direct preference optimization (Phase 5 — the "preference" half of
post-training).

DPO against a frozen reference copy of the starting policy: the loss
rewards raising the chosen response's likelihood RELATIVE to the
reference while lowering the rejected one's, so the policy cannot drift
arbitrarily far from what supervised training established. Every exit
writes a receipt; only a finished plan writes `completed`.
"""

from __future__ import annotations

import copy
import hashlib
import json
import logging
import time
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from aivo_ml.checkpoints import load_payload, save_payload
from aivo_ml.receipts import TrainingInputs, TrainingReceipt, TrainingRun
from aivo_ml.tokenizer.bpe import BpeTokenizer
from aivo_ml.training.config import TrainingConfig, learning_rate_at, require_valid
from aivo_ml.training.model import _torch, build_model
from aivo_ml.training.pretrain import artifact_digest

logger = logging.getLogger("aivo-ml.dpo")


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


@dataclass(frozen=True)
class PreferencePair:
    """One comparison: same prompt, a preferred and a dispreferred answer."""

    prompt: str
    chosen: str
    rejected: str


def sequence_logprob(model, input_ids, prompt_len: int):
    """Sum log-probability of the RESPONSE tokens under the model.

    Positions before `prompt_len` are the prompt — conditioning, not
    behavior — so they contribute nothing to the score.
    """
    torch = _torch()
    logits = model(input_ids)["logits"]
    log_probs = torch.log_softmax(logits[:, :-1], dim=-1)
    targets = input_ids[:, 1:]
    gathered = log_probs.gather(-1, targets.unsqueeze(-1)).squeeze(-1)
    mask = torch.zeros_like(gathered)
    mask[:, max(0, prompt_len - 1) :] = 1.0
    return (gathered * mask).sum(dim=-1)


def dpo_loss(policy_chosen, policy_rejected, ref_chosen, ref_rejected, beta: float):
    """The DPO objective. Returns (loss, implied reward margin)."""
    torch = _torch()
    chosen_ratio = policy_chosen - ref_chosen
    rejected_ratio = policy_rejected - ref_rejected
    margin = chosen_ratio - rejected_ratio
    loss = -torch.nn.functional.logsigmoid(beta * margin).mean()
    return loss, float(margin.mean().item())


@dataclass
class DpoResult:
    receipt: TrainingReceipt
    artifact_path: Path | None
    steps_completed: int
    final_loss: float | None
    final_margin: float | None


def dpo(
    config: TrainingConfig,
    tokenizer: BpeTokenizer,
    pairs: Sequence[PreferencePair],
    inputs: TrainingInputs,
    output_dir: str | Path,
    model_id: str = "aivo-educore",
    model_version: str = "0.0.0-dev",
    init_from: str | Path | None = None,
    beta: float = 0.1,
    init_from_digest: str | None = None,
) -> DpoResult:
    """Run preference post-training; never raises on a training failure.

    ``init_from`` goes through the shared digest-verified, weights-only
    loader; ``init_from_digest`` is the SFT receipt's ``artifactDigest``
    when the caller holds it."""
    require_valid(config)
    if beta <= 0:
        raise ValueError("beta must be positive")
    torch = _torch()

    run = TrainingRun(status="not-started", steps_planned=config.max_steps)
    receipt = TrainingReceipt(
        model_id=model_id,
        model_version=model_version,
        track=config.track,
        artifact_digest="",
        inputs=inputs,
        run=run,
        notes="post-training:dpo",
    )
    result = DpoResult(receipt, None, 0, None, None)
    out_dir = Path(output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    try:
        torch.manual_seed(config.seed)
        if not pairs:
            raise ValueError("no preference pairs")
        encoded: list[tuple[list[int], list[int], int]] = []
        for pair in pairs:
            prompt_ids = tokenizer.encode(pair.prompt, add_bos=True)
            chosen = (prompt_ids + tokenizer.encode(pair.chosen, add_eos=True))[
                : config.seq_len + 1
            ]
            rejected = (prompt_ids + tokenizer.encode(pair.rejected, add_eos=True))[
                : config.seq_len + 1
            ]
            if len(chosen) <= len(prompt_ids) or len(rejected) <= len(prompt_ids):
                continue  # a fully-truncated response cannot be compared
            encoded.append((chosen, rejected, len(prompt_ids)))
        if not encoded:
            raise ValueError("no preference pair fits seq_len")

        policy = build_model(config.model)
        if init_from is not None:
            payload = load_payload(Path(init_from), init_from_digest)
            policy.load_state_dict(payload["model"])
        # The reference is the STARTING policy, frozen.
        reference = copy.deepcopy(policy)
        for parameter in reference.parameters():
            parameter.requires_grad_(False)
        reference.eval()

        optimizer = torch.optim.AdamW(
            policy.parameters(),
            lr=config.optimizer.learning_rate,
            weight_decay=config.optimizer.weight_decay,
            betas=(config.optimizer.beta1, config.optimizer.beta2),
        )

        run.status = "running"
        run.started_at = _now()
        policy.train()
        started = time.monotonic()
        pad_id = tokenizer.special_id("<|pad|>")
        loss_value: float | None = None
        margin_value: float | None = None

        for step in range(config.max_steps):
            lr = learning_rate_at(config, step)
            for group in optimizer.param_groups:
                group["lr"] = lr
            index_seed = f"aivo-dpo/{config.seed}/{step}".encode()
            index = int.from_bytes(hashlib.sha256(index_seed).digest()[:8], "big")
            chosen_ids, rejected_ids, prompt_len = encoded[index % len(encoded)]
            width = max(len(chosen_ids), len(rejected_ids))
            chosen_row = chosen_ids + [pad_id] * (width - len(chosen_ids))
            rejected_row = rejected_ids + [pad_id] * (width - len(rejected_ids))
            chosen_tensor = torch.tensor([chosen_row], dtype=torch.long)
            rejected_tensor = torch.tensor([rejected_row], dtype=torch.long)

            optimizer.zero_grad(set_to_none=True)
            policy_chosen = sequence_logprob(policy, chosen_tensor, prompt_len)
            policy_rejected = sequence_logprob(policy, rejected_tensor, prompt_len)
            with torch.no_grad():
                ref_chosen = sequence_logprob(reference, chosen_tensor, prompt_len)
                ref_rejected = sequence_logprob(reference, rejected_tensor, prompt_len)
            loss, margin_value = dpo_loss(
                policy_chosen, policy_rejected, ref_chosen, ref_rejected, beta
            )
            loss.backward()
            torch.nn.utils.clip_grad_norm_(policy.parameters(), config.optimizer.grad_clip)
            optimizer.step()
            loss_value = float(loss.item())
            run.steps_completed = step + 1
            run.tokens_seen += int(chosen_tensor.numel() + rejected_tensor.numel())
            if step % config.log_every == 0 or step == config.max_steps - 1:
                logger.info(
                    json.dumps(
                        {
                            "event": "dpo-step",
                            "step": step,
                            "loss": round(loss_value, 6),
                            "margin": round(margin_value, 6),
                        }
                    )
                )

        run.final_loss = loss_value
        result.final_loss = loss_value
        result.final_margin = margin_value
        artifact = out_dir / "model.pt"
        save_payload(artifact, {"config": config.model.__dict__, "model": policy.state_dict()})
        receipt.artifact_digest = artifact_digest(artifact)
        result.artifact_path = artifact
        run.finished_at = _now()
        run.status = "completed"
        logger.info(
            json.dumps(
                {
                    "event": "dpo-completed",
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
        logger.exception(json.dumps({"event": "dpo-failed", "reason": run.failure_reason}))

    result.steps_completed = run.steps_completed
    return result
