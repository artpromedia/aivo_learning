"""Serving-plane observability rules (Prompt 03, WS6).

Instrumentation with two non-negotiable privacy rules made STRUCTURAL:

  * **No prompt payloads in traces.** :func:`safe_span_attributes` strips
    any attribute whose value could be learner content — only ids,
    digests, classifications, counts and durations survive.
  * **No raw identifiers as metric labels.** :func:`assert_safe_labels`
    refuses any label key OR value that looks like a raw tenant, learner,
    email or school identifier; the allowed label set is a closed,
    low-cardinality vocabulary.

This module defines the metric/label CONTRACT and validates it; the OTel
and Prometheus exporters (wired on the Pod) consume these helpers so a
payload or identifier can never reach a backend by construction.
"""

from __future__ import annotations

import re
from typing import Any

#: The closed, low-cardinality label vocabulary. Anything else is refused.
ALLOWED_METRIC_LABELS: tuple[str, ...] = (
    "workload_class",
    "le",
    "model_id",
    "model_version",
    "deployment_id",
    "replica",
    "stage",
    "model_task",
    "policy_version",
    "role_class",
    "auth_mode",
    "response_classification",
    "safety_result",
    "schema_result",
    "outcome",
    "gpu_profile",
    # CC-10: the closed SHED_REASONS vocabulary (request_controls.py).
    "shed_reason",
    # ADR 0024: the serving pool (default-tutoring | advanced-reasoning |
    # hosted-fallback | deterministic-fallback), the thinking mode a request
    # ran in, and the registry's DERIVED readiness state — all closed sets.
    "pool",
    "thinking_mode",
    "readiness_status",
)

#: The metric families the plane exports (names only; values at runtime).
METRIC_FAMILIES: tuple[str, ...] = (
    "aivo_shared_capacity_probes_total",
    "aivo_shared_capacity_wait_seconds",
    "aivo_shared_capacity_active",
    "aivo_shared_capacity_queued",
    "aivo_shared_capacity_oldest_wait_seconds",
    "aivo_shared_capacity_active_tenants",
    "aivo_shared_capacity_peak_tenant_active",
    "aivo_shared_capacity_observed_at_seconds",
    "aivo_model_requests_total",
    "aivo_model_request_latency_ms",
    "aivo_model_queue_time_ms",
    "aivo_model_admission_shed_total",
    "aivo_model_ttft_ms",
    "aivo_model_tokens_total",
    "aivo_gpu_utilization_pct",
    "aivo_gpu_memory_bytes",
    "aivo_kv_cache_utilization_pct",
    "aivo_schema_failures_total",
    "aivo_safety_failures_total",
    "aivo_cross_tenant_denials_total",
    "aivo_egress_denials_total",
    "aivo_authorization_failures_total",
    "aivo_rollback_events_total",
    "aivo_cost_usd_total",
    "aivo_shadow_comparisons_total",
    "aivo_canary_stage_percent",
    # ADR 0024: exported by GET /metrics (metrics.py) — the registry's derived
    # readiness per model, the serving state the readiness plane derives, and
    # the kill-switch posture. Gauges, never content.
    "aivo_model_registry_readiness",
    "aivo_model_serving_state",
    "aivo_model_kill_switch_engaged",
)

#: Value/key shapes that indicate a raw identifier leaked into a label.
_IDENTIFIER_LABEL_RE = re.compile(
    r"(?i)(tenant_?id|tenant_?uuid|learner|student|email|@|school_?id|district_?id|"
    r"user_?id|parent|guardian)"
)
#: A UUID or long opaque value as a label VALUE is high-cardinality PII risk.
_HIGH_CARDINALITY_VALUE_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$|^\S+@\S+$"
)

#: Trace-attribute keys that would carry learner content.
_PAYLOAD_ATTR_RE = re.compile(
    r"(?i)(prompt|completion|message|content|text|image|voice|audio|iep|"
    r"answer|transcript|body)"
)


class UnsafeLabelError(ValueError):
    """A metric label would leak a raw identifier or high-cardinality PII."""


def assert_safe_labels(labels: dict[str, str]) -> None:
    """Refuse any label key/value that is not in the safe vocabulary or
    that looks like a raw identifier."""
    problems: list[str] = []
    for key, value in labels.items():
        if key not in ALLOWED_METRIC_LABELS:
            problems.append(f"label-not-allowed:{key}")
        if _IDENTIFIER_LABEL_RE.search(str(key)):
            problems.append(f"identifier-shaped-label-key:{key}")
        if _IDENTIFIER_LABEL_RE.search(str(value)) or _HIGH_CARDINALITY_VALUE_RE.match(str(value)):
            problems.append(f"identifier-shaped-label-value:{key}")
    if problems:
        raise UnsafeLabelError("; ".join(problems))


def safe_span_attributes(attributes: dict[str, Any]) -> dict[str, Any]:
    """Return only the attributes safe to attach to a trace span — no
    prompt/output/media payloads, no raw identifiers."""
    safe: dict[str, Any] = {}
    for key, value in attributes.items():
        if _PAYLOAD_ATTR_RE.search(str(key)):
            continue
        if _IDENTIFIER_LABEL_RE.search(str(key)):
            continue
        if isinstance(value, str) and (
            _IDENTIFIER_LABEL_RE.search(value) or "@" in value or len(value) > 128
        ):
            continue
        safe[key] = value
    return safe


def metric_contract() -> dict[str, Any]:
    """The published metric/label contract (for dashboards + CI checks)."""
    return {
        "metricFamilies": list(METRIC_FAMILIES),
        "allowedLabels": list(ALLOWED_METRIC_LABELS),
        "rules": [
            "no prompt/output/IEP/image/voice payloads in traces",
            "no raw tenant/learner/email/school identifiers as labels",
            "labels are a closed low-cardinality vocabulary",
        ],
    }


# ── Admission counters (CC-10) ─────────────────────────────────────────────
#
# In-process counters behind the metric contract: every label set passes
# assert_safe_labels before it is recorded, so a raw identifier or a prompt
# can never become a series. `shed_reason` is truncated at the first ':' —
# the closed SHED_REASONS vocabulary, never the detail text.

_ADMISSION_OUTCOMES: tuple[str, ...] = ("admitted", "rejected", "shed", "deadline", "cancelled")
_admission_counts: dict[tuple[str, str, str], int] = {}
_queue_wait: dict[str, dict[str, float]] = {}


def record_admission(model_id: str, outcome: str, shed_reason: str | None = None) -> None:
    """Count one admission outcome for a model (closed label vocabulary)."""
    if outcome not in _ADMISSION_OUTCOMES:
        raise UnsafeLabelError(f"unknown-admission-outcome:{outcome}")
    reason = (shed_reason or "none").split(":", 1)[0]
    labels = {"model_id": model_id, "outcome": outcome, "shed_reason": reason}
    assert_safe_labels(labels)
    key = (model_id, outcome, reason)
    _admission_counts[key] = _admission_counts.get(key, 0) + 1


def record_queue_wait(model_id: str, seconds: float) -> None:
    """Aggregate queue-wait time per model (count / total / max, ms)."""
    assert_safe_labels({"model_id": model_id})
    stats = _queue_wait.setdefault(model_id, {"count": 0.0, "totalMs": 0.0, "maxMs": 0.0})
    ms = max(0.0, seconds) * 1000.0
    stats["count"] += 1
    stats["totalMs"] += ms
    stats["maxMs"] = max(stats["maxMs"], ms)


def admission_snapshot() -> dict[str, Any]:
    """The counters as label sets + values (what an exporter scrapes)."""
    shed = [
        {"model_id": m, "outcome": o, "shed_reason": r, "value": v}
        for (m, o, r), v in sorted(_admission_counts.items())
        if o in ("rejected", "shed")
    ]
    requests = [
        {"model_id": m, "outcome": o, "value": v}
        for (m, o, r), v in sorted(_admission_counts.items())
        if o in ("admitted", "deadline", "cancelled")
    ]
    return {
        "aivo_model_admission_shed_total": shed,
        "aivo_model_requests_total": requests,
        "aivo_model_queue_time_ms": {m: dict(s) for m, s in sorted(_queue_wait.items())},
    }


def reset_admission_for_tests() -> None:
    _admission_counts.clear()
    _queue_wait.clear()
