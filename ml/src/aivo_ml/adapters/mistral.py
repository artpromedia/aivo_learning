"""Mistral 7B adapter (registry entry ``mistral_7b``).

Same load-path shape as the Qwen adapter — the mechanics live in the
shared base — with Mistral's config expectations: ``MistralForCausalLM``
architecture, ``mistral`` model type.

CPU-proof status (honest): config validation and architecture-mismatch
refusal are exercised on CPU against the repo-owned CONFIG-ONLY
``tiny-mistral7b`` fixture (no weights exist for it by design). The
weight-loading path is shared code proven on the Qwen fixture; no
Mistral weights of any scale have been loaded in this repo.
"""
from __future__ import annotations

from aivo_ml.adapters.base import ArchitectureAdapter


class Mistral7bAdapter(ArchitectureAdapter):
    family = "mistral_7b"
    expected_architectures = ("MistralForCausalLM",)
    expected_model_types = ("mistral",)
    expected_tokenizer_classes = (
        "LlamaTokenizer",
        "LlamaTokenizerFast",
        "PreTrainedTokenizerFast",
    )
    max_context_length = 32768
    rope_theta_range = (1.0, 100_000_000.0)
