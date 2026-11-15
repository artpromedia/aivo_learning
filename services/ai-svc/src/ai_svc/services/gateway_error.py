"""Honest gateway-failure reasons (shared by every fallback site).

`gateway_error:Exception` cost a certification run its diagnosis: the
generic every-model-failed error CARRIES the last provider error in its
message ("All models failed. Last error: AuthenticationError ..."), and
flattening it to the class name reduced "credentials rejected" to noise.

Kept in its own dependency-free module (not llm_gateway) so callers can
import it at module level — the gateway itself is imported lazily and is
replaced wholesale by test fakes.
"""
from __future__ import annotations

import re

_KEY_RE = re.compile(r"sk-[A-Za-z0-9_-]{8,}")

# Code-owned outcomes only: never copy model output, identities, or provider
# exception payloads out of the attempted route into learner/eval responses.
_DIAGNOSTIC_OUTCOMES = frozenset({
    "skipped_breaker", "third_party_ai_permission_missing", "input_transfer_blocked",
    "anthropic_unavailable", "anthropic_validation_failed", "dual_model_unavailable",
    "self_hosted_fell_back", "skipped_self_hosted_unconfigured",
    "ai_kill_switch_engaged",
})


def gateway_error_reason(exc: BaseException, limit: int = 200) -> str:
    """`gateway_error:<class>:<collapsed, redacted, truncated message>`.

    Keeps the `gateway_error:` prefix contract; appends the actual cause so
    an operator reads "credentials rejected", never just "Exception".
    Anything key-shaped is redacted before it can reach a log or an eval
    evidence file.
    """
    message = " ".join(str(exc).split())
    message = _KEY_RE.sub("sk-***", message)[:limit]
    base = f"gateway_error:{type(exc).__name__}"
    reason = f"{base}:{message}" if message else base
    attempted = getattr(exc, "attempted", None)
    if isinstance(attempted, list):
        outcomes: list[str] = []
        for entry in attempted:
            if not isinstance(entry, dict):
                continue
            outcome = entry.get("outcome")
            if isinstance(outcome, str) and outcome in _DIAGNOSTIC_OUTCOMES and outcome not in outcomes:
                outcomes.append(outcome)
        if outcomes:
            reason += f" [routing_outcomes={','.join(outcomes)}]"
    return reason

