"""Content-pack authoring lifecycle (Workstream A4, GL-A4-5).

A pack moves through draft → in_review → approved, and any state can be
retired (the tombstone that replaces a hard delete). Only `approved` packs
are SERVED; everything else is authored-but-invisible. Transitions are a
closed graph — an illegal jump (e.g. draft → approved, skipping review) is
rejected, so "approved" always means a human review actually happened.
"""
from __future__ import annotations

LIFECYCLE_STATES = ("draft", "in_review", "approved", "retired")

# The ONLY served state. Everything else is authored-but-invisible.
SERVED_STATE = "approved"

# Allowed transitions. Retire is reachable from every live state; a retired
# pack can be restored to draft (never straight back to served — it re-earns
# approval through review).
_TRANSITIONS: dict[str, frozenset[str]] = {
    "draft": frozenset({"in_review", "retired"}),
    "in_review": frozenset({"approved", "draft", "retired"}),
    "approved": frozenset({"in_review", "retired"}),
    "retired": frozenset({"draft"}),
}


class LifecycleError(ValueError):
    """Raised for an unknown state or an illegal transition."""


def is_valid_state(state: str) -> bool:
    return state in LIFECYCLE_STATES


def can_transition(current: str, target: str) -> bool:
    if current not in _TRANSITIONS or not is_valid_state(target):
        return False
    return target in _TRANSITIONS[current]


def assert_transition(current: str, target: str) -> None:
    if not is_valid_state(current):
        raise LifecycleError(f"unknown current lifecycle state: {current}")
    if not is_valid_state(target):
        raise LifecycleError(f"unknown target lifecycle state: {target}")
    if current == target:
        raise LifecycleError(f"no-op transition: already {current}")
    if not can_transition(current, target):
        allowed = ", ".join(sorted(_TRANSITIONS.get(current, frozenset())))
        raise LifecycleError(
            f"illegal transition {current} -> {target}; allowed from {current}: {allowed or 'none'}"
        )


def is_served(state: str) -> bool:
    """Whether a pack in this state is visible to serving."""
    return state == SERVED_STATE
