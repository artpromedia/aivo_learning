"""Qwen dense adapter — serves BOTH Qwen registry entries.

``qwen3_dense`` and ``qwen2_5_dense`` (twin literals of
``ARCHITECTURE_FAMILIES`` in educore-production.ts) share one reviewed
implementation class because the dense Qwen generations differ only in
the config class names and rope defaults — but they are DISTINCT registry
entries with distinct expected ``architectures``: a Qwen2 checkpoint
presented as ``qwen3_dense`` (or vice versa) is an architecture mismatch
and is refused, not coerced.

CPU-proof status (honest): exercised on CPU against the repo-owned
``tiny-qwen2`` fixture (random weights, toy scale) — full load, verify,
fingerprint and export paths. No production Qwen base has ever been
loaded; ``qwen3_dense`` shares the code path but has no loadable fixture
weights in this repo yet.
"""
from __future__ import annotations

from typing import ClassVar

from aivo_ml.adapters.base import ArchitectureAdapter


class QwenDenseAdapter(ArchitectureAdapter):
    """Shared Qwen dense implementation; per-entry constants in __init__."""

    _BY_FAMILY: ClassVar[dict[str, tuple[tuple[str, ...], tuple[str, ...]]]] = {
        "qwen3_dense": (("Qwen3ForCausalLM",), ("qwen3",)),
        "qwen2_5_dense": (("Qwen2ForCausalLM",), ("qwen2",)),
    }

    expected_tokenizer_classes = (
        "Qwen2Tokenizer",
        "Qwen2TokenizerFast",
        "PreTrainedTokenizerFast",
    )
    max_context_length = 131072
    rope_theta_range = (1.0, 100_000_000.0)

    def __init__(self, family: str):
        if family not in self._BY_FAMILY:
            raise ValueError(f"QwenDenseAdapter serves {sorted(self._BY_FAMILY)}, not {family!r}")
        self.family = family
        self.expected_architectures, self.expected_model_types = self._BY_FAMILY[family]
