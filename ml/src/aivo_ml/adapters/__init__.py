"""Reviewed per-architecture adapters + the CLOSED registry.

``ADAPTERS`` is keyed by the ``ARCHITECTURE_FAMILIES`` twin literals —
exactly one reviewed adapter instance per family, no generic entry.
``qwen3_dense`` and ``qwen2_5_dense`` share the implementation class but
are distinct registry entries with distinct architecture expectations.
Unknown family → :func:`adapter_for` raises
:class:`~aivo_ml.adapters.base.UnreviewedArchitecture` (a ``KeyError``):
an unreviewed architecture cannot load, fail-closed.

Stdlib-importable; heavy imports stay lazy inside adapter methods.
"""
from __future__ import annotations

from aivo_ml.adapters.base import (
    ARCHITECTURE_FAMILIES,
    AdapterRefusal,
    ArchitectureAdapter,
    UnreviewedArchitecture,
    house_digest,
    parse_structured_output,
    snapshot_digests,
)
from aivo_ml.adapters.llama import Llama31Adapter
from aivo_ml.adapters.mistral import Mistral7bAdapter
from aivo_ml.adapters.qwen import QwenDenseAdapter

#: The closed registry. Adding an entry is a reviewed contract change
#: (a new family in educore-production.ts plus a new reviewed subclass).
ADAPTERS: dict[str, ArchitectureAdapter] = {
    "qwen3_dense": QwenDenseAdapter("qwen3_dense"),
    "qwen2_5_dense": QwenDenseAdapter("qwen2_5_dense"),
    "llama_3_1": Llama31Adapter(),
    "mistral_7b": Mistral7bAdapter(),
}
if tuple(ADAPTERS) != ARCHITECTURE_FAMILIES:  # registry mirrors the twin literal
    raise RuntimeError("ADAPTERS registry drifted from ARCHITECTURE_FAMILIES")


def adapter_for(
    family: object, adapters: dict[str, ArchitectureAdapter] | None = None
) -> ArchitectureAdapter:
    """Fail-closed registry lookup — unknown family raises, never defaults."""
    registry = ADAPTERS if adapters is None else adapters
    try:
        return registry[family]  # type: ignore[index]
    except KeyError:
        raise UnreviewedArchitecture(family) from None


__all__ = [
    "ADAPTERS",
    "ARCHITECTURE_FAMILIES",
    "AdapterRefusal",
    "ArchitectureAdapter",
    "Llama31Adapter",
    "Mistral7bAdapter",
    "QwenDenseAdapter",
    "UnreviewedArchitecture",
    "adapter_for",
    "house_digest",
    "parse_structured_output",
    "snapshot_digests",
]
