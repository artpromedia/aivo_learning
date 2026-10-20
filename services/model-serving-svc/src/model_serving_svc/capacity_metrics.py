"""Bounded aggregate capacity telemetry. Never accepts tenant/learner labels."""

from __future__ import annotations

import threading
import time
from typing import Any

_CLASSES = ("interactive", "background")
_STATES = (
    "active",
    "queued",
    "released",
    "expired",
    "queue_full",
    "tenant_queue_full",
    "policy_mismatch",
    "unavailable",
    "cancelled",
    "timeout",
    "runtime_unconfirmed",
)
_BOUNDS = (0.01, 0.05, 0.1, 0.25, 0.5, 1.0, 2.0, 5.0, 10.0, 30.0, 60.0)
_lock = threading.Lock()
_probes: dict[tuple[str, str], int] = {}
_waits: dict[str, dict[str, Any]] = {}
_pool: dict[tuple[str, str], float] = {}
_as_of = 0.0


def probe(work: str, state: str, wait: float | None = None) -> None:
    if work not in _CLASSES or state not in _STATES:
        raise ValueError("unapproved_capacity_metric_dimension")
    with _lock:
        key = (work, state)
        _probes[key] = _probes.get(key, 0) + 1
        if wait is not None:
            row = _waits.setdefault(
                work, {"count": 0, "sum": 0.0, "bins": [0] * len(_BOUNDS)}
            )
            row["count"] += 1
            row["sum"] += max(0.0, wait)
            for i, bound in enumerate(_BOUNDS):
                if wait <= bound:
                    row["bins"][i] += 1


def observe_pool(rows: list[Any]) -> None:
    global _as_of  # process-local last observation, shared SQL is the authority
    with _lock:
        for work in _CLASSES:
            for field in (
                "active",
                "queued",
                "oldest_wait_seconds",
                "active_tenants",
                "peak_tenant_active",
            ):
                _pool[(work, field)] = 0.0
        for row in rows:
            work = row["workload_class"]
            if work not in _CLASSES or row["state"] not in ("active", "queued"):
                continue
            _pool[(work, row["state"])] = float(row["n"])
            if row["state"] == "queued":
                _pool[(work, "oldest_wait_seconds")] = float(row["age"] or 0)
            _pool[(work, "active_tenants")] = float(row["active_tenants"])
            _pool[(work, "peak_tenant_active")] = float(row["peak_tenant_active"])
        _as_of = time.time()


def text_lines(labels: Any) -> list[str]:
    with _lock:
        lines = ["# TYPE aivo_shared_capacity_probes_total counter"]
        for (work, state), n in sorted(_probes.items()):
            lines.append(
                f"aivo_shared_capacity_probes_total{labels({'workload_class': work, 'outcome': state})} {n}"
            )
        lines.append("# TYPE aivo_shared_capacity_wait_seconds histogram")
        for work, row in sorted(_waits.items()):
            for bound, n in [
                *zip(_BOUNDS, row["bins"], strict=True),
                ("+Inf", row["count"]),
            ]:
                lines.append(
                    f"aivo_shared_capacity_wait_seconds_bucket{labels({'workload_class': work, 'le': str(bound)})} {n}"
                )
            for suffix, value in (("count", row["count"]), ("sum", row["sum"])):
                lines.append(
                    f"aivo_shared_capacity_wait_seconds_{suffix}{labels({'workload_class': work})} {value}"
                )
        for (work, field), value in sorted(_pool.items()):
            lines.append(
                f"aivo_shared_capacity_{field}{labels({'workload_class': work})} {value}"
            )
        lines.append(f"aivo_shared_capacity_observed_at_seconds {_as_of}")
        return lines
