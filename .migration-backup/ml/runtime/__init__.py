"""Aivo private model runtime layer (Prompt 03; C08/C09 supervised startup).

The runtime half of the serving plane: a hardened vLLM configuration
(:mod:`vllm_config`), the 17-step startup validation that gates readiness
in two phases (:mod:`startup_validation`), the adapter that translates the
EXISTING Aivo invocation contract into vLLM endpoints (:mod:`adapter`), the
real served-path probes (:mod:`smoke`), the authenticated bounded ingress
that fronts the loopback engine (:mod:`ingress`), the process supervisor
that is the image's entrypoint (:mod:`supervisor`) and the Hetzner → RunPod
bridge probes (:mod:`bridge`).

This package is NOT a gateway. The ingress authenticates a hop and bounds
a request, but has no alias resolution, no tenant logic and no routing
decisions — ``model-serving-svc`` remains the single application-facing
inference boundary and calls into this layer with an already-verified
request.

Loaded as a plain directory on the Pod (``PYTHONPATH=/opt/aivo/ml``), so
the modules import each other by module name rather than as a package.
"""

from __future__ import annotations

RUNTIME_LAYER_VERSION = "aivo-runtime/1.1.0"

__all__ = ["RUNTIME_LAYER_VERSION"]
