"""Third line of defence against private reasoning reaching a learner.

The runtime adapters (ml/runtime/adapter.py, infra/runpod/serving/adapter.py)
drop ``reasoning_content`` and ``<think>`` blocks before a result leaves the
runtime layer; this module re-applies the same rules on what the gateway
hands ai-svc, so a misconfigured or older runtime can never leak reasoning
through this service. The regexes are TWINS of the runtime's
(tests/test_dual_model_routing.py asserts parity by loading the runtime
module from the repository)."""

from __future__ import annotations

import re
from typing import Any

_THINK_BLOCK_RE = re.compile(r"<think>.*?</think>", re.DOTALL | re.IGNORECASE)
_THINK_OPEN_RE = re.compile(r"<think>.*\Z", re.DOTALL | re.IGNORECASE)
_THINK_STRAY_CLOSE_RE = re.compile(r"</think>", re.IGNORECASE)
REASONING_RESPONSE_KEYS: frozenset[str] = frozenset(
    {"reasoning_content", "reasoning", "thinking", "thought", "thoughts"}
)


def strip_private_reasoning(text: str) -> tuple[str, bool]:
    if not text:
        return "", False
    cleaned, terminated = _THINK_BLOCK_RE.subn("", text)
    cleaned, unterminated = _THINK_OPEN_RE.subn("", cleaned)
    cleaned, stray = _THINK_STRAY_CLOSE_RE.subn("", cleaned)
    redacted = (terminated + unterminated + stray) > 0
    return (cleaned.strip() if redacted else cleaned), redacted


def extract_text(output: Any) -> tuple[str, dict[str, Any]]:
    """``(visible text, usage)`` from a gateway ``output`` — the runtime's
    structured result (``{"text", "usage", ...}``) or a legacy plain string.
    Reasoning-shaped keys are dropped structurally, never read."""
    usage: dict[str, Any] = {}
    if isinstance(output, dict):
        text = str(output.get("text") or "")
        raw_usage = output.get("usage")
        if isinstance(raw_usage, dict):
            usage = {str(k): v for k, v in raw_usage.items()}
        for key in REASONING_RESPONSE_KEYS:
            output.pop(key, None)
    else:
        text = str(output or "")
    visible, _ = strip_private_reasoning(text)
    return visible, usage
