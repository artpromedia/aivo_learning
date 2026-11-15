"""Global AI kill switch (B8): one env var refuses every model call.

Owner-accepted default (2026-11-15): a global kill switch, and NO hard
self-hosted-only boot guard while the temporary production Anthropic
fallback (``2fb7e2a9a``, docs/devops/anthropic-fallback.md) is in use.

``AIVO_AI_KILL_SWITCH``:

  unset, empty, ``0``, ``false``, ``off``, ``no``   off (today's behaviour)
  ``1``, ``true``, ``on``, ``yes``                  ENGAGED
  anything else                                     ENGAGED (fail closed: a
                                                    typo in an emergency
                                                    lever must not leave
                                                    model traffic flowing)

While engaged, ai-svc sends nothing to any model: not to the self-hosted
plane (pools, the lesson ladder, OCR, owned media, shadow fan-out) and not
to a hosted vendor (the Anthropic fallback, the legacy litellm chains). Text
callers get the typed :class:`~ai_svc.routing.errors.AiKillSwitchEngaged`,
a ``SelfHostedUnavailable`` subclass, so every route that already answers
``SelfHostedUnavailable`` with a retryable 503 ``dependency-unavailable``
envelope handles it unchanged; OCR and media callers get their own existing
typed refusals with reason ``ai_kill_switch_engaged``.

The value is read on every call (no cache), so a pod restart with the new
environment is the only step; nothing else in the service changes.
"""

from __future__ import annotations

import os

from ..routing.errors import AiKillSwitchEngaged

KILL_SWITCH_ENV = "AIVO_AI_KILL_SWITCH"
#: The routing-receipt / attempted-ladder outcome and the refusal reason.
KILL_SWITCH_OUTCOME = "ai_kill_switch_engaged"

_OFF = frozenset({"", "0", "false", "off", "no"})


def ai_kill_switch_engaged() -> bool:
    """True when ``AIVO_AI_KILL_SWITCH`` is set to anything but an off value."""
    return os.environ.get(KILL_SWITCH_ENV, "").strip().lower() not in _OFF


def refuse_if_ai_killed(*, task_type: str | None = None, model: str | None = None) -> None:
    """Raise :class:`AiKillSwitchEngaged` when the switch is engaged."""
    if ai_kill_switch_engaged():
        entry: dict[str, str] = {"outcome": KILL_SWITCH_OUTCOME}
        if model:
            entry["model"] = model
        raise AiKillSwitchEngaged(task_type=task_type, attempted=[entry])


__all__ = [
    "KILL_SWITCH_ENV",
    "KILL_SWITCH_OUTCOME",
    "AiKillSwitchEngaged",
    "ai_kill_switch_engaged",
    "refuse_if_ai_killed",
]
