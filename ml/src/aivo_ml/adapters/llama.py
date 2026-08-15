"""Llama 3.1 adapter (registry entry ``llama_3_1``).

Same load-path shape as the Qwen adapter — the mechanics live in the
shared base — with Llama's config expectations: ``LlamaForCausalLM``
architecture, ``llama`` model type, rope theta in the 3.1 range.

CPU-proof status (honest): config validation and architecture-mismatch
refusal are exercised on CPU against the repo-owned CONFIG-ONLY
``tiny-llama31`` fixture (no weights exist for it by design). The
weight-loading path is shared code proven on the Qwen fixture; no Llama
weights of any scale have been loaded in this repo.
"""
from __future__ import annotations

from aivo_ml.adapters.base import ArchitectureAdapter


class Llama31Adapter(ArchitectureAdapter):
    family = "llama_3_1"
    expected_architectures = ("LlamaForCausalLM",)
    expected_model_types = ("llama",)
    expected_tokenizer_classes = (
        "LlamaTokenizer",
        "LlamaTokenizerFast",
        "PreTrainedTokenizerFast",
    )
    max_context_length = 131072
    rope_theta_range = (1.0, 100_000_000.0)
