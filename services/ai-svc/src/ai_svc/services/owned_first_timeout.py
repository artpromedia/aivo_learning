"""One owned-first timeout per surface (serving plan A7, finding E2E-12).

When a request may use a hosted backup (the legacy Anthropic fallback or the
interim test bridge), the gateway gives the owned model this long before it
considers the backup. One setting holds the value for every surface::

    AIVO_OWNED_FIRST_TIMEOUT_SECONDS = (
        "tutoring=5,hints=5,explanations=5,lesson_generation=150,other=5"
    )

A bare number applies to every surface. A surface that is not named keeps
``DEFAULT_SECONDS``. The setting replaces two older knobs that each covered
one hosted path and no surface: ``AIVO_ANTHROPIC_FALLBACK_OWNED_TIMEOUT_SECONDS``
and ``AIVO_TEST_BRIDGE_OWNED_TIMEOUT_SECONDS``. Either one still being set
refuses boot, so a stale value can never be read as "configured".

The timeout only decides when the gateway *considers* the backup. Whether the
backup may serve the request is a separate policy check (tenant listing,
guardian consent, the hosted window). When that check refuses, the gateway
keeps waiting for the owned model instead of abandoning it.
"""

from __future__ import annotations

import math
import os
from collections.abc import Mapping

from .._observability import inc_counter
from .anthropic_fallback import is_lesson_generation_purpose
from .anthropic_test_bridge import resolve_bridge_role

ENV = "AIVO_OWNED_FIRST_TIMEOUT_SECONDS"
REPLACED_ENVS: tuple[str, ...] = (
    "AIVO_ANTHROPIC_FALLBACK_OWNED_TIMEOUT_SECONDS",
    "AIVO_TEST_BRIDGE_OWNED_TIMEOUT_SECONDS",
)

SURFACE_TUTORING = "tutoring"
SURFACE_HINTS = "hints"
SURFACE_EXPLANATIONS = "explanations"
SURFACE_LESSON_GENERATION = "lesson_generation"
SURFACE_OTHER = "other"
SURFACES: tuple[str, ...] = (
    SURFACE_TUTORING,
    SURFACE_HINTS,
    SURFACE_EXPLANATIONS,
    SURFACE_LESSON_GENERATION,
    SURFACE_OTHER,
)

#: What both replaced knobs defaulted to, so an unset surface behaves as before.
DEFAULT_SECONDS = 5.0
#: Above the longest owned runtime deadline in use (150 s for lesson generation).
MAX_SECONDS = 600.0

#: Counts every owned-first timeout that fired, by surface and by what the
#: gateway did next. Labels are closed vocabularies; no tenant or learner.
METRIC = "aivo_owned_first_timeout_total"
OUTCOME_HOSTED_BACKUP = "hosted_backup"
OUTCOME_OWNED_KEPT = "owned_kept"
_OUTCOMES: tuple[str, ...] = (OUTCOME_HOSTED_BACKUP, OUTCOME_OWNED_KEPT)

#: Routing task types (routing/taxonomy.py TASK_TYPES) by surface. A task that
#: is not listed is ``other``.
_SURFACE_BY_TASK: dict[str, str] = {
    "tutor_conversation": SURFACE_TUTORING,
    "encouragement": SURFACE_TUTORING,
    "hint": SURFACE_HINTS,
    "curriculum_question": SURFACE_EXPLANATIONS,
    "complex_stem": SURFACE_EXPLANATIONS,
    "multi_step_reasoning": SURFACE_EXPLANATIONS,
    "misconception_diagnosis": SURFACE_EXPLANATIONS,
    "grade_level_rewrite": SURFACE_EXPLANATIONS,
    "accessibility_adaptation": SURFACE_EXPLANATIONS,
    "summarization": SURFACE_EXPLANATIONS,
    "translation": SURFACE_EXPLANATIONS,
    "lesson_delivery": SURFACE_LESSON_GENERATION,
    "practice_generation": SURFACE_LESSON_GENERATION,
}


class OwnedFirstTimeoutConfigError(RuntimeError):
    """The setting is malformed, or a replaced knob is still set."""


def resolve_surface(
    *,
    purpose: str | None = None,
    prompt_version: str | None = None,
    task_type: str | None = None,
) -> str:
    """The surface a gateway request belongs to.

    Lesson generation and leveling are recognised first, from the caller's
    purpose or prompt family, because they are the long generations a short
    timeout would cut off. Homework coaching is a hint surface whatever task
    type it carries. Everything else follows the routing task type.
    """
    if any(is_lesson_generation_purpose(value) for value in (purpose, prompt_version)):
        return SURFACE_LESSON_GENERATION
    role = resolve_bridge_role(purpose=purpose, prompt_version=prompt_version, task_type=None)
    if role in {"lesson_generation", "leveling"}:
        return SURFACE_LESSON_GENERATION
    if role == "homework":
        return SURFACE_HINTS
    return _SURFACE_BY_TASK.get((task_type or "").strip(), SURFACE_OTHER)


def _seconds(raw: str, *, where: str) -> float:
    try:
        value = float(raw)
    except ValueError:
        raise OwnedFirstTimeoutConfigError(
            f"{ENV}: {where} must be a number of seconds, got {raw!r}"
        ) from None
    if not math.isfinite(value) or not 0 < value <= MAX_SECONDS:
        raise OwnedFirstTimeoutConfigError(
            f"{ENV}: {where} must be greater than zero and at most {MAX_SECONDS:g}"
        )
    return value


def owned_first_timeouts(env: Mapping[str, str] | None = None) -> dict[str, float]:
    """Seconds per surface. Raises on a malformed value or a replaced knob."""
    e = os.environ if env is None else env
    stale = [name for name in REPLACED_ENVS if (e.get(name) or "").strip()]
    if stale:
        raise OwnedFirstTimeoutConfigError(
            f"{', '.join(stale)} was replaced by {ENV} (one value per surface: "
            f"{', '.join(SURFACES)}). Remove the old setting and set {ENV}."
        )
    timeouts = dict.fromkeys(SURFACES, DEFAULT_SECONDS)
    raw = (e.get(ENV) or "").strip()
    if not raw:
        return timeouts
    if "=" not in raw:
        return dict.fromkeys(SURFACES, _seconds(raw, where="the value"))
    seen: set[str] = set()
    for part in raw.split(","):
        entry = part.strip()
        if not entry:
            continue
        name, sep, value = entry.partition("=")
        surface = name.strip().lower()
        if not sep or surface not in SURFACES:
            raise OwnedFirstTimeoutConfigError(
                f"{ENV}: {entry!r} is not surface=seconds; surfaces are {', '.join(SURFACES)}"
            )
        if surface in seen:
            raise OwnedFirstTimeoutConfigError(f"{ENV}: {surface} is set more than once")
        seen.add(surface)
        timeouts[surface] = _seconds(value.strip(), where=surface)
    return timeouts


def owned_first_timeout_seconds(
    *,
    purpose: str | None = None,
    prompt_version: str | None = None,
    task_type: str | None = None,
    env: Mapping[str, str] | None = None,
) -> tuple[str, float]:
    """``(surface, seconds)`` for one gateway request."""
    surface = resolve_surface(purpose=purpose, prompt_version=prompt_version, task_type=task_type)
    return surface, owned_first_timeouts(env)[surface]


def record_owned_first_timeout(surface: str, outcome: str) -> None:
    """Count one fired timeout: ``hosted_backup`` when the gateway moved on to
    the backup, ``owned_kept`` when policy refused the backup and the owned
    generation was awaited instead."""
    inc_counter(
        METRIC,
        {
            "surface": surface if surface in SURFACES else SURFACE_OTHER,
            "outcome": outcome if outcome in _OUTCOMES else "other",
        },
    )


def assert_owned_first_timeouts_valid(env: Mapping[str, str] | None = None) -> dict[str, float]:
    """Boot guard: a bad setting stops the service instead of the first request."""
    return owned_first_timeouts(env)


__all__ = [
    "DEFAULT_SECONDS",
    "ENV",
    "MAX_SECONDS",
    "METRIC",
    "REPLACED_ENVS",
    "SURFACES",
    "OwnedFirstTimeoutConfigError",
    "assert_owned_first_timeouts_valid",
    "owned_first_timeout_seconds",
    "owned_first_timeouts",
    "record_owned_first_timeout",
    "resolve_surface",
]
