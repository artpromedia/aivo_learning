"""model-serving-svc admission bounds, mirrored for ai-svc's callers.

The plane refuses a request over its default tenant limits with a 422 that
carries no terminal-refusal envelope, so ``try_self_hosted`` reads it as a
fall-back and the caller would see ``SelfHostedUnavailable`` while the plane
is up. Every request that must be served therefore fits the plane's DEFAULTS
(model_serving_svc/request_controls.py TenantLimits and guardrails/policy.py
DEFAULT_MAX_SCHEMA_DEPTH; production sets no override). Python services share
no library, so these are twin literals:
tests/test_term_syllabus_plane_admission.py and
tests/test_chat_plane_admission.py run the real plane admission against the
payloads ai-svc builds and fail if the twins drift.
"""

from __future__ import annotations

from typing import Annotated

from pydantic import AfterValidator

#: TenantLimits.max_input_tokens — measured by the plane as the UTF-8 byte
#: length of every string (keys included) outside the schema.
PLANE_MAX_INPUT_BYTES = 8192
#: TenantLimits.max_output_tokens — the largest ``maxNewTokens`` admitted.
PLANE_MAX_OUTPUT_TOKENS = 1024
#: TenantLimits.max_schema_depth / guardrails DEFAULT_MAX_SCHEMA_DEPTH.
PLANE_MAX_SCHEMA_DEPTH = 8


def clamp_output_tokens(requested: int) -> int:
    """``requested`` held to what the plane admits (1..PLANE_MAX_OUTPUT_TOKENS).

    The plane refuses a cap below 1 as invalid and one above its ceiling as
    over-bound; either way every aivo-* model falls back and the turn 503s."""
    return max(1, min(requested, PLANE_MAX_OUTPUT_TOKENS))


#: A request-model ``max_tokens`` for a child-facing chat path: whatever a
#: caller sends is clamped to the plane's output ceiling, never refused.
PlaneOutputTokens = Annotated[int, AfterValidator(clamp_output_tokens)]
