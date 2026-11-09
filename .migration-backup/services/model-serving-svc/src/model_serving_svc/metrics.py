"""Prometheus text exporter for the gateway (ADR 0024, closes the CC-10 HOLD
"no /metrics exporter on the gateway").

Every series passes ``observability.assert_safe_labels`` before it is
rendered, so a raw identifier, a prompt or a high-cardinality value can
never become a label by construction. What is exported:

  * the admission counters (``aivo_model_requests_total``,
    ``aivo_model_admission_shed_total``, ``aivo_model_queue_time_ms``)
    the invoke route records per model id;
  * the governed registry's DERIVED readiness per model
    (``aivo_model_registry_readiness``) — the same derivation the
    model-registry read model publishes, never an asserted value;
  * the kill-switch posture per model (``aivo_model_kill_switch_engaged``).

The live serving state per model (``aivo_model_serving_state``) is
recorded by the readiness plane when it probes a runtime; this exporter
only renders what was observed, it never probes on scrape.
"""

from __future__ import annotations

import logging
from typing import Any

from model_serving_svc import kill_switch, observability
from model_serving_svc.contracts import AIVO_MODEL_FAMILY

logger = logging.getLogger("model-serving-svc.metrics")

_SERVING_STATES: tuple[str, ...] = ("live", "degraded", "unavailable")
_serving_state: dict[str, str] = {}


def record_serving_state(model_id: str, state: str) -> None:
    """The readiness plane's last observed serving state for a model."""
    if state not in _SERVING_STATES:
        raise observability.UnsafeLabelError(f"unknown-serving-state:{state}")
    observability.assert_safe_labels({"model_id": model_id, "outcome": state})
    _serving_state[model_id] = state


def reset_serving_state_for_tests() -> None:
    _serving_state.clear()


def _labels(labels: dict[str, str]) -> str:
    observability.assert_safe_labels(labels)
    body = ",".join(f'{k}="{_escape(v)}"' for k, v in sorted(labels.items()))
    return "{" + body + "}" if body else ""


def _escape(value: str) -> str:
    return str(value).replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n")


def _registry_readiness() -> list[tuple[dict[str, str], float]]:
    """(labels, value) per registered pool model: 1 for the derived readiness
    state, rendered ONLY from the governed registry. Unavailable registry =
    no series (never a fabricated state)."""
    try:
        from aivo_ml.model_registry import registry_view
    except ImportError:  # pragma: no cover - the ml package is a declared dependency
        return []
    try:
        rows = registry_view()
    except (OSError, ValueError) as exc:
        logger.warning("model registry unreadable for /metrics: %s", type(exc).__name__)
        return []
    series: list[tuple[dict[str, str], float]] = []
    for row in rows:
        model_id = str(row.get("modelId") or "")
        if model_id not in AIVO_MODEL_FAMILY:
            continue
        series.append(
            (
                {
                    "model_id": model_id,
                    "pool": str(row.get("pool") or "unknown"),
                    "readiness_status": str(row.get("readinessStatus") or "not_registered"),
                },
                1.0,
            )
        )
    return series


def render_metrics() -> str:
    """The Prometheus text exposition of everything the gateway exports."""
    snapshot = observability.admission_snapshot()
    lines: list[str] = []

    lines.append("# TYPE aivo_model_requests_total counter")
    for row in snapshot["aivo_model_requests_total"]:
        labels = {k: str(v) for k, v in row.items() if k != "value"}
        lines.append(f"aivo_model_requests_total{_labels(labels)} {float(row['value'])}")

    lines.append("# TYPE aivo_model_admission_shed_total counter")
    for row in snapshot["aivo_model_admission_shed_total"]:
        labels = {k: str(v) for k, v in row.items() if k != "value"}
        lines.append(f"aivo_model_admission_shed_total{_labels(labels)} {float(row['value'])}")

    lines.append("# TYPE aivo_model_queue_time_ms summary")
    for model_id, stats in snapshot["aivo_model_queue_time_ms"].items():
        base = _labels({"model_id": model_id})
        lines.append(f"aivo_model_queue_time_ms_count{base} {float(stats['count'])}")
        lines.append(f"aivo_model_queue_time_ms_sum{base} {float(stats['totalMs'])}")
        lines.append(f"aivo_model_queue_time_ms_max{base} {float(stats['maxMs'])}")

    lines.append("# TYPE aivo_model_registry_readiness gauge")
    for labels, value in _registry_readiness():
        lines.append(f"aivo_model_registry_readiness{_labels(labels)} {value}")

    lines.append("# TYPE aivo_model_serving_state gauge")
    for model_id, state in sorted(_serving_state.items()):
        for candidate in _SERVING_STATES:
            labels = {"model_id": model_id, "outcome": candidate}
            lines.append(
                f"aivo_model_serving_state{_labels(labels)} {1.0 if candidate == state else 0.0}"
            )

    lines.append("# TYPE aivo_model_kill_switch_engaged gauge")
    engaged = set(kill_switch.snapshot().get("engagedModels") or [])
    for model_id in AIVO_MODEL_FAMILY:
        labels = {"model_id": model_id}
        lines.append(
            f"aivo_model_kill_switch_engaged{_labels(labels)} {1.0 if model_id in engaged else 0.0}"
        )
    from model_serving_svc.capacity_metrics import text_lines
    lines.extend(text_lines(_labels))
    return "\n".join(lines) + "\n"


def metrics_payload() -> dict[str, Any]:
    """A JSON view of the same series (for tests and the admin console)."""
    return {
        "text": render_metrics(),
        "families": list(observability.METRIC_FAMILIES),
        "allowedLabels": list(observability.ALLOWED_METRIC_LABELS),
    }
