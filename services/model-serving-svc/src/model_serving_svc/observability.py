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
)

#: The metric families the plane exports (names only; values at runtime).
METRIC_FAMILIES: tuple[str, ...] = (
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
