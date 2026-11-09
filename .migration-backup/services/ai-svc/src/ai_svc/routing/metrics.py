"""Bounded-cardinality counters for dual-model routing.

Labels are drawn ONLY from the closed vocabularies in :mod:`taxonomy`
(pool, task type, mode, stage, verdict, thinking mode, a reason code) — a
tenant, learner, session or model revision is never a label. Values are
counts and durations; content never enters this module.
"""

from __future__ import annotations

from .._observability import inc_counter, record_histogram
from .taxonomy import (
    DECISION_MODES,
    REASON_CODES,
    SERVED_POOLS,
    TASK_TYPES,
    THINKING_MODES,
    VALIDATION_STAGES,
    RoutingDecision,
)

DECISIONS = "aivo_dual_model_decisions_total"
SERVED = "aivo_dual_model_served_total"
ESCALATIONS = "aivo_dual_model_escalations_total"
VALIDATION = "aivo_dual_model_validation_stage_total"
REVIEW_QUEUED = "aivo_dual_model_review_queued_total"
FALLBACKS = "aivo_dual_model_fallback_total"
LATENCY = "aivo_dual_model_latency_seconds"
REASONING_TOKENS = "aivo_dual_model_reasoning_tokens_total"

_VERDICTS = ("pass", "fail", "warn", "skip")
_OUTCOMES = ("served", "fallback", "review_queued", "unavailable")


def _closed(value: str | None, vocabulary: tuple[str, ...], fallback: str = "other") -> str:
    return value if value in vocabulary else fallback


def _reason(code: str) -> str:
    base = code.split(":", 1)[0]
    return base if base in REASON_CODES else "other"


def record_decision(decision: RoutingDecision) -> None:
    inc_counter(
        DECISIONS,
        {
            "mode": _closed(decision.mode, DECISION_MODES),
            "pool": _closed(decision.pool, SERVED_POOLS, "none"),
            "task_type": _closed(decision.task_type, TASK_TYPES),
            "reason": _reason(decision.reason_codes[-1] if decision.reason_codes else "other"),
            "thinking_mode": _closed(decision.thinking_mode, THINKING_MODES),
        },
    )


def record_outcome(
    *, outcome: str, pool: str | None, task_type: str, latency_seconds: float | None = None
) -> None:
    labels = {
        "outcome": _closed(outcome, _OUTCOMES),
        "pool": _closed(pool, SERVED_POOLS, "none"),
        "task_type": _closed(task_type, TASK_TYPES),
    }
    inc_counter(SERVED, labels)
    if latency_seconds is not None:
        record_histogram(
            LATENCY, latency_seconds, {"pool": labels["pool"], "task_type": labels["task_type"]}
        )


def record_escalation(*, task_type: str, cause: str) -> None:
    inc_counter(
        ESCALATIONS,
        {
            "task_type": _closed(task_type, TASK_TYPES),
            "reason": _closed(cause, (*VALIDATION_STAGES, "unavailable", "malformed_output")),
        },
    )


def record_validation(*, stage: str, verdict: str, pool: str | None, task_type: str) -> None:
    inc_counter(
        VALIDATION,
        {
            "stage": _closed(stage, VALIDATION_STAGES),
            "verdict": _closed(verdict, _VERDICTS),
            "pool": _closed(pool, SERVED_POOLS, "none"),
            "task_type": _closed(task_type, TASK_TYPES),
        },
    )


def record_review_queued(*, task_type: str, durable: bool) -> None:
    inc_counter(
        REVIEW_QUEUED,
        {"task_type": _closed(task_type, TASK_TYPES), "durable": "true" if durable else "false"},
    )


def record_fallback(*, task_type: str, kind: str) -> None:
    inc_counter(
        FALLBACKS,
        {
            "task_type": _closed(task_type, TASK_TYPES),
            "kind": _closed(kind, ("hosted", "deterministic")),
        },
    )


def record_reasoning_tokens(*, pool: str | None, tokens: int) -> None:
    if tokens > 0:
        inc_counter(REASONING_TOKENS, {"pool": _closed(pool, SERVED_POOLS, "none")}, float(tokens))
