"""Decoder-only transformer LM (Workstream A8, GL-A8-7).

The architecture Track B trains from scratch and Track A adapts. Standard
pre-norm decoder blocks with causal self-attention, learned position
embeddings and optional weight tying — deliberately conventional, because
the novel parts of this program are the provenance controls, not the
attention variant.

torch is imported lazily inside this module's factory so that the corpus,
tokenizer and receipt stages — which are the parts that gate what may be
trained at all — remain importable and testable on a machine with no
deep-learning stack installed. A missing torch raises a clear error rather
than degrading to a stub that pretends to train.
"""
from __future__ import annotations

import math
from typing import Any

from aivo_ml.training.config import ModelConfig


class TorchUnavailable(RuntimeError):
    """torch is not installed. Never substituted with a fake model."""


def _torch() -> Any:
    try:
        import torch
    except ImportError as exc:  # pragma: no cover - environment dependent
        raise TorchUnavailable(
            "torch is required for training; install ml/requirements.txt. "
            "No stub model is provided — a fake training run is worse than none."
        ) from exc
    return torch


def build_model(config: ModelConfig) -> Any:
    """Instantiate the LM described by `config`."""
    issues = config.validate()
    if issues:
        raise ValueError("invalid model config: " + "; ".join(issues))

    torch = _torch()
    nn: Any = torch.nn
    module_base: Any = nn.Module

    class CausalSelfAttention(module_base):
        def __init__(self, cfg: ModelConfig) -> None:
            super().__init__()
            self.num_heads = cfg.num_heads
            self.head_dim = cfg.head_dim
            self.qkv = nn.Linear(cfg.hidden_size, 3 * cfg.hidden_size, bias=False)
            self.proj = nn.Linear(cfg.hidden_size, cfg.hidden_size, bias=False)
            self.dropout = cfg.dropout

        def forward(self, x: Any) -> Any:
            batch, seq, hidden = x.shape
            qkv = self.qkv(x).view(batch, seq, 3, self.num_heads, self.head_dim)
            q, k, v = (t.transpose(1, 2) for t in qkv.unbind(dim=2))
            out = torch.nn.functional.scaled_dot_product_attention(
                q, k, v, is_causal=True, dropout_p=self.dropout if self.training else 0.0
            )
            out = out.transpose(1, 2).contiguous().view(batch, seq, hidden)
            return self.proj(out)

    class Block(module_base):
        def __init__(self, cfg: ModelConfig) -> None:
            super().__init__()
            self.norm1 = nn.LayerNorm(cfg.hidden_size)
            self.attn = CausalSelfAttention(cfg)
            self.norm2 = nn.LayerNorm(cfg.hidden_size)
            self.ffn = nn.Sequential(
                nn.Linear(cfg.hidden_size, cfg.effective_ffn_size, bias=False),
                nn.GELU(),
                nn.Linear(cfg.effective_ffn_size, cfg.hidden_size, bias=False),
                nn.Dropout(cfg.dropout),
            )

        def forward(self, x: Any) -> Any:
            x = x + self.attn(self.norm1(x))
            return x + self.ffn(self.norm2(x))

    class AivoLM(module_base):
        def __init__(self, cfg: ModelConfig) -> None:
            super().__init__()
            self.config = cfg
            self.token_embedding = nn.Embedding(cfg.vocab_size, cfg.hidden_size)
            self.position_embedding = nn.Embedding(cfg.max_seq_len, cfg.hidden_size)
            self.drop = nn.Dropout(cfg.dropout)
            self.blocks = nn.ModuleList([Block(cfg) for _ in range(cfg.num_layers)])
            self.norm = nn.LayerNorm(cfg.hidden_size)
            self.lm_head = nn.Linear(cfg.hidden_size, cfg.vocab_size, bias=False)
            if cfg.tie_embeddings:
                self.lm_head.weight = self.token_embedding.weight
            self.apply(self._init_weights)

        @staticmethod
        def _init_weights(module: Any) -> None:
            if isinstance(module, nn.Linear):
                torch.nn.init.normal_(module.weight, mean=0.0, std=0.02)
                if module.bias is not None:
                    torch.nn.init.zeros_(module.bias)
            elif isinstance(module, nn.Embedding):
                torch.nn.init.normal_(module.weight, mean=0.0, std=0.02)

        def forward(
            self, input_ids: Any, labels: Any | None = None
        ) -> dict[str, Any]:
            _, seq = input_ids.shape
            if seq > self.config.max_seq_len:
                raise ValueError(
                    f"sequence length {seq} exceeds max_seq_len {self.config.max_seq_len}"
                )
            positions = torch.arange(seq, device=input_ids.device)
            x = self.drop(self.token_embedding(input_ids) + self.position_embedding(positions))
            for block in self.blocks:
                x = block(x)
            logits = self.lm_head(self.norm(x))
            out: dict[str, Any] = {"logits": logits}
            if labels is not None:
                # Next-token prediction: position t predicts token t+1.
                out["loss"] = torch.nn.functional.cross_entropy(
                    logits[:, :-1].reshape(-1, logits.size(-1)),
                    labels[:, 1:].reshape(-1),
                )
            return out

        def parameter_count(self) -> int:
            """The REAL count, from instantiated weights.

            Tied embeddings are counted once — `set` of ids rather than a
            sum over parameters(), which would double-count the tied matrix
            and overstate the model.
            """
            seen: dict[int, int] = {}
            for param in self.parameters():
                seen[id(param)] = param.numel()
            return sum(seen.values())

    return AivoLM(config)


def count_parameters(model: Any) -> int:
    if hasattr(model, "parameter_count"):
        return int(model.parameter_count())
    seen: dict[int, int] = {id(p): p.numel() for p in model.parameters()}
    return sum(seen.values())


def perplexity(loss: float) -> float:
    """Perplexity from a mean cross-entropy loss, in nats.

    Guarded: an overflowing loss returns infinity rather than raising, so a
    diverged run reports an honest "infinitely bad" instead of crashing the
    logger and losing the evidence of the divergence.
    """
    try:
        return math.exp(loss)
    except OverflowError:
        return math.inf
