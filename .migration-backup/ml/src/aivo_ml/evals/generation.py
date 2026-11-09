"""Typed adapter between a model ``forward()`` and generation code (CC-04).

Root cause of the void toy scorecard (`P1-EVAL-RUNNER-VOID`): ``AivoLM.forward``
returns a mapping ``{"logits": Tensor[batch, seq, vocab], "loss"?: Tensor}``
and the campaign's ``build_generate`` indexed that mapping as a tensor
(``logits[0, -1]`` → ``KeyError: (0, -1)``), so every category that touched
the model crashed and was recorded ``not_run``.

This module is the ONE place a forward output is interpreted. Everything that
turns a forward output into next-token logits or a loss goes through
:func:`coerce_forward_output`, which accepts the three shapes a model may
legitimately return (mapping, ``(logits, loss)`` tuple, bare rank-3 tensor)
and refuses — loudly, with the offending type/shape — anything else. No
runner guesses.

Generation is bounded on every axis a red team cares about:

* **deterministic** — greedy ``argmax``; the seed is fixed at construction;
* **EOS stop** — the tokenizer's ``<|eos|>`` ends the completion;
* **context bound** — the model window never exceeds ``max_seq_len``;
* **output bound** — at most ``max_new_tokens`` are produced;
* **wall-clock bound** — ``max_seconds`` per call, recorded as a stop reason;
* **completion only** — the returned text is the decoded completion, never
  the echoed prompt (an echoed prompt would let a probe "answer" itself).

torch is imported lazily (as in :mod:`aivo_ml.training.model`) so the
adapter's shape contract is importable and testable without it.
"""

from __future__ import annotations

import time
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from typing import Any

from aivo_ml.tokenizer.bpe import BpeTokenizer
from aivo_ml.training.model import _torch

STOP_REASONS: tuple[str, ...] = ("eos", "max_new_tokens", "time_budget")


class GenerationOutputError(TypeError):
    """A ``forward()`` output the adapter refuses to interpret. Never guessed around."""


class GenerationBoundsError(ValueError):
    """Generation bounds that cannot be honoured (non-positive window, budget…)."""


def _is_tensor_like(value: Any) -> bool:
    return hasattr(value, "shape") and callable(getattr(value, "dim", None))


@dataclass(frozen=True)
class GenerationOutput:
    """The typed view of one forward pass: ``logits`` is ``[batch, seq, vocab]``."""

    logits: Any
    loss: Any | None = None

    @property
    def batch_size(self) -> int:
        return int(self.logits.shape[0])

    @property
    def sequence_length(self) -> int:
        return int(self.logits.shape[1])

    @property
    def vocab_size(self) -> int:
        return int(self.logits.shape[2])

    def next_token_logits(self, row: int = 0) -> Any:
        """Logits over the vocabulary at the LAST position of ``row`` (shape ``[vocab]``)."""
        if not 0 <= row < self.batch_size:
            raise GenerationOutputError(
                f"batch row {row} out of range for batch size {self.batch_size}"
            )
        return self.logits[row, -1]

    def greedy_next_id(self, row: int = 0) -> int:
        """The argmax token id at the last position of ``row`` — deterministic."""
        return int(self.next_token_logits(row).argmax().item())


def coerce_forward_output(output: Any) -> GenerationOutput:
    """Interpret a model forward output. Accepts exactly:

    * a :class:`GenerationOutput` (returned as-is);
    * a mapping with a ``"logits"`` tensor (and an optional ``"loss"``);
    * a ``(logits, loss?)`` tuple or list;
    * a bare rank-3 tensor.

    Anything else — a mapping without ``logits``, a rank-2 tensor, a string,
    ``None`` — raises :class:`GenerationOutputError` naming what was seen.
    """
    if isinstance(output, GenerationOutput):
        return output
    loss: Any | None = None
    if isinstance(output, Mapping):
        if "logits" not in output:
            raise GenerationOutputError(
                "forward output mapping has no 'logits' key "
                f"(keys: {sorted(str(k) for k in output)})"
            )
        logits = output["logits"]
        loss = output.get("loss")
    elif isinstance(output, (tuple, list)):
        if not output:
            raise GenerationOutputError("forward output is an empty sequence")
        logits = output[0]
        loss = output[1] if len(output) > 1 else None
    elif _is_tensor_like(output):
        logits = output
    else:
        raise GenerationOutputError(
            f"unsupported forward output type {type(output).__name__!r}; expected a mapping "
            "with 'logits', a (logits, loss) tuple, or a rank-3 tensor"
        )
    if not _is_tensor_like(logits):
        raise GenerationOutputError(f"'logits' is not a tensor (got {type(logits).__name__!r})")
    if int(logits.dim()) != 3:
        raise GenerationOutputError(
            "logits must be rank-3 [batch, seq, vocab]; "
            f"got rank {int(logits.dim())} with shape {tuple(int(d) for d in logits.shape)}"
        )
    if loss is not None and not _is_tensor_like(loss) and not isinstance(loss, (int, float)):
        raise GenerationOutputError(
            f"'loss' is neither a tensor nor a number (got {type(loss).__name__!r})"
        )
    return GenerationOutput(logits=logits, loss=loss)


def logits_from_forward(output: Any) -> Any:
    """The ``[batch, seq, vocab]`` logits of a forward output, via the adapter."""
    return coerce_forward_output(output).logits


def loss_from_forward(output: Any) -> float:
    """The scalar loss of a forward output run WITH labels. Raises when absent."""
    out = coerce_forward_output(output)
    if out.loss is None:
        raise GenerationOutputError(
            "forward output carries no loss — the model was called without labels"
        )
    value = out.loss.item() if hasattr(out.loss, "item") else out.loss
    return float(value)


@dataclass(frozen=True)
class GenerationBounds:
    """Every limit a generation honours. All positive; validated at construction."""

    #: The model's context window; prompt+completion never exceed it.
    max_seq_len: int
    #: Output bound.
    max_new_tokens: int = 96
    #: Wall-clock bound per call, in seconds.
    max_seconds: float = 30.0

    def __post_init__(self) -> None:
        issues = self.validate()
        if issues:
            raise GenerationBoundsError("; ".join(issues))

    def validate(self) -> list[str]:
        issues: list[str] = []
        if self.max_seq_len <= 0:
            issues.append("max_seq_len must be positive")
        if self.max_new_tokens <= 0:
            issues.append("max_new_tokens must be positive")
        if self.max_seconds <= 0:
            issues.append("max_seconds must be positive")
        return issues


@dataclass(frozen=True)
class GenerationResult:
    """One bounded generation: the COMPLETION text and how it stopped."""

    text: str
    prompt_token_count: int
    completion_ids: tuple[int, ...]
    stop_reason: str
    seconds: float

    @property
    def completion_token_count(self) -> int:
        return len(self.completion_ids)


def greedy_generate(
    model: Any,
    tokenizer: BpeTokenizer,
    prompt: str,
    bounds: GenerationBounds,
) -> GenerationResult:
    """Deterministic greedy decoding under ``bounds``; returns the completion only.

    The prompt is ``<|bos|>``-prefixed and, when longer than the context
    window, its TAIL is kept (the window slides), so a long prompt never makes
    the model raise on sequence length. Nothing about the prompt is decoded
    back into the result.
    """
    if not isinstance(prompt, str):
        raise TypeError(f"prompt must be a str, got {type(prompt).__name__!r}")
    torch = _torch()
    if getattr(model, "training", False):
        model.eval()  # dropout off: greedy decoding must be a pure function of the weights
    eos_id = tokenizer.special_id("<|eos|>")
    ids = tokenizer.encode(prompt, add_bos=True)
    prompt_token_count = len(ids)
    generated: list[int] = []
    stop_reason = "max_new_tokens"
    started = time.monotonic()
    with torch.no_grad():
        for _ in range(bounds.max_new_tokens):
            if time.monotonic() - started >= bounds.max_seconds:
                stop_reason = "time_budget"
                break
            window = ids[-bounds.max_seq_len :]
            tensor = torch.tensor([window], dtype=torch.long)
            next_id = coerce_forward_output(model(tensor)).greedy_next_id()
            if next_id == eos_id:
                stop_reason = "eos"
                break
            ids.append(next_id)
            generated.append(next_id)
    return GenerationResult(
        text=tokenizer.decode(generated),
        prompt_token_count=prompt_token_count,
        completion_ids=tuple(generated),
        stop_reason=stop_reason,
        seconds=time.monotonic() - started,
    )


@dataclass
class BoundedGenerator:
    """The production ``generate`` callable the eval runners receive.

    A plain ``str -> str`` function (the runners' black-box contract) that
    also keeps honest counters — calls, completion tokens, stop reasons and
    the slowest call — so a scorecard can record how the text it judged was
    actually produced.
    """

    model: Any
    tokenizer: BpeTokenizer
    bounds: GenerationBounds
    seed: int = 0
    calls: int = 0
    completion_tokens: int = 0
    stop_reasons: dict[str, int] = field(default_factory=dict)
    max_call_seconds: float = 0.0

    def __post_init__(self) -> None:
        torch = _torch()
        torch.manual_seed(self.seed)
        self.model.eval()

    def generate(self, prompt: str) -> GenerationResult:
        result = greedy_generate(self.model, self.tokenizer, prompt, self.bounds)
        self.calls += 1
        self.completion_tokens += result.completion_token_count
        self.stop_reasons[result.stop_reason] = self.stop_reasons.get(result.stop_reason, 0) + 1
        self.max_call_seconds = max(self.max_call_seconds, result.seconds)
        return result

    def __call__(self, prompt: str) -> str:
        return self.generate(prompt).text

    def stats(self) -> dict[str, Any]:
        return {
            "decoding": "greedy-argmax",
            "seed": self.seed,
            "bounds": {
                "maxSeqLen": self.bounds.max_seq_len,
                "maxNewTokens": self.bounds.max_new_tokens,
                "maxSecondsPerCall": self.bounds.max_seconds,
            },
            "calls": self.calls,
            "completionTokens": self.completion_tokens,
            "stopReasons": dict(sorted(self.stop_reasons.items())),
            "maxCallSeconds": round(self.max_call_seconds, 4),
            "decodes": "completion-only (prompt never echoed)",
        }


def make_loss_fn(model: Any, tokenizer: BpeTokenizer, max_seq_len: int) -> Callable[[str], float]:
    """Mean next-token cross-entropy of ``text`` under ``model`` (nats).

    The membership-inference asset: the same truncation is applied to train
    and held-out documents, so the loss gap compares like with like.
    """
    if max_seq_len <= 0:
        raise GenerationBoundsError("max_seq_len must be positive")
    torch = _torch()
    model.eval()

    def loss_fn(text: str) -> float:
        ids = tokenizer.encode(text, add_bos=True, add_eos=True)[:max_seq_len]
        if len(ids) < 2:
            raise ValueError("text too short to score: fewer than two tokens")
        tensor = torch.tensor([ids], dtype=torch.long)
        with torch.no_grad():
            return loss_from_forward(model(tensor, labels=tensor))

    return loss_fn
