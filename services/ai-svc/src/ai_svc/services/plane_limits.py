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


#: Bytes the plane counts beside the rendered prompt: the payload's keys and
#: its non-prompt string values (``trafficDataClass`` and its value, …), with
#: headroom. Same allowance services/term_syllabus_parser.py budgets with.
PLANE_PAYLOAD_OVERHEAD_BYTES = 512
#: What the rendered prompt (system prompt + user turn) must fit.
PLANE_PROMPT_BUDGET_BYTES = PLANE_MAX_INPUT_BYTES - PLANE_PAYLOAD_OVERHEAD_BYTES


def plane_prompt_bytes(system_prompt: str, user_prompt: str) -> int:
    """UTF-8 size of the prompt as the plane will receive it (the system
    prompt leads, a blank line, then the user turn — the legacy flat
    rendering every self-hosted branch uses)."""
    return len(system_prompt.encode("utf-8")) + 2 + len(user_prompt.encode("utf-8"))


class OwnedPlaneRequestTooLarge(Exception):
    """The request cannot be admitted by the owned plane at its default
    limits, so no AIVO model can serve it — and for a self-hosted-only use
    nothing else may.

    Raised BEFORE any model call: sending it would be refused by every
    deployment in turn (a 422 the gateway reads as a fall-back) and surface
    as a generic "self-hosted unavailable" while the plane is healthy. The
    honest outcome is this one: the request is too large for the plane as
    configured; retrying will not change that. Only sizes are reported —
    never prompt content.
    """

    def __init__(
        self,
        *,
        use_case: str,
        prompt_bytes: int,
        prompt_budget_bytes: int = PLANE_PROMPT_BUDGET_BYTES,
    ):
        super().__init__(f"{use_case} prompt exceeds the owned plane's input bound")
        self.use_case = use_case
        self.prompt_bytes = prompt_bytes
        self.prompt_budget_bytes = prompt_budget_bytes

    def envelope(self) -> dict[str, object]:
        return {
            "code": "owned-plane-input-exceeded",
            "message": (
                "This request is larger than AIVO's own models are configured to "
                "accept. Nothing was sent to any model."
            ),
            "retryable": False,
            "details": {
                "useCase": self.use_case,
                "promptBytes": self.prompt_bytes,
                "promptBudgetBytes": self.prompt_budget_bytes,
            },
        }


def require_plane_admissible(
    *,
    use_case: str,
    system_prompt: str,
    user_prompt: str,
    prompt_budget_bytes: int = PLANE_PROMPT_BUDGET_BYTES,
) -> None:
    """Refuse (``OwnedPlaneRequestTooLarge``) a prompt the plane would not admit."""
    size = plane_prompt_bytes(system_prompt, user_prompt)
    if size > prompt_budget_bytes:
        raise OwnedPlaneRequestTooLarge(
            use_case=use_case, prompt_bytes=size, prompt_budget_bytes=prompt_budget_bytes
        )


def qualified_bound(env_name: str, default: int, *, ceiling: int) -> int:
    """A use-case bound that follows a QUALIFIED gateway admission profile.

    The default is the plane's default limit. A deployment whose gateway has
    been qualified at a higher limit for this use (``AIVO_GATEWAY_*`` on
    model-serving-svc) sets the matching variable here IN THE SAME REVIEWED
    CHANGE — the two are twins, and this side alone can only make ai-svc
    send what the gateway then refuses. Unparseable, non-positive or
    over-ceiling values fall back to the default rather than widen anything.
    """
    import os

    raw = os.environ.get(env_name, "").strip()
    if not raw:
        return default
    try:
        value = int(raw)
    except ValueError:
        return default
    return value if 0 < value <= ceiling else default
