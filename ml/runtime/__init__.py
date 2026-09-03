"""Aivo private model runtime layer (Prompt 03).

The runtime half of the serving plane: a hardened vLLM configuration
(:mod:`vllm_config`), the 16-step startup validation that gates readiness
(:mod:`startup_validation`), and the adapter that translates the EXISTING
Aivo invocation contract into vLLM endpoints (:mod:`adapter`).

This package is NOT a gateway. It has no authentication, no alias
resolution, no tenant logic and no routing decisions — ``model-serving-svc``
remains the single application-facing inference boundary and calls into
this layer with an already-verified request.

Loaded as a plain directory on the Pod (``PYTHONPATH=/opt/aivo/ml``), so
the modules import each other by module name rather than as a package.
"""

from __future__ import annotations

RUNTIME_LAYER_VERSION = "aivo-runtime/1.0.0"

__all__ = ["RUNTIME_LAYER_VERSION"]
