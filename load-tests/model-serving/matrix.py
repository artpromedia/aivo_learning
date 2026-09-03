"""GPU benchmark + load-test matrix (Prompt 03, WS5).

The FRAMEWORK for qualifying (GPU, model, precision) combinations with
Aivo's real approved evaluation requests. In this repository the matrix
is fully defined and executable against any endpoint; WITHOUT a real GPU
endpoint every cell honestly reports ``BLOCKED_REAL_ENV`` — no cell is
ever claimed passed when the hardware could not execute it, and higher
concurrency stages are never marked passed when a lower stage failed.

Matrix axes (the charter's, verbatim):

  input context   : 1K · 2K · 4K · 8K · 16K (when justified)
  output length   : 64 · 128 · 256 · 512
  concurrency     : 1 · 10 · 25 · 50 · 100 · 200
  workloads       : 16 named Aivo workloads (tutor conversation … prompt-
                    injection attempt)
  measurements    : queue time · TTFT · in/out tokens/s · p50/p95/p99 ·
                    GPU util/mem · KV cache · CPU · RAM · network ·
                    schema/safety/OOM failures · timeouts · cancellations ·
                    cost per request · cost per successful interaction
"""

from __future__ import annotations

import json
import statistics
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

INPUT_CONTEXTS: tuple[int, ...] = (1024, 2048, 4096, 8192, 16384)
OUTPUT_LENGTHS: tuple[int, ...] = (64, 128, 256, 512)
CONCURRENCY_STAGES: tuple[int, ...] = (1, 10, 25, 50, 100, 200)

WORKLOADS: tuple[str, ...] = (
    "general_tutor_conversation",
    "socratic_hint",
    "structured_lesson_json",
    "parent_explanation",
    "teacher_intervention_suggestion",
    "ela_adaptation",
    "math_reasoning_deterministic_verification",
    "coding_support_isolated_sandbox",
    "curriculum_retrieval",
    "homework_image",
    "worksheet_image",
    "diagram_interpretation",
    "multilingual_response",
    "accommodation_heavy_prompt",
    "safety_refusal",
    "prompt_injection_attempt",
)

MEASUREMENTS: tuple[str, ...] = (
    "queue_time_ms",
    "time_to_first_token_ms",
    "input_tokens_per_second",
    "output_tokens_per_second",
    "latency_p50_ms",
    "latency_p95_ms",
    "latency_p99_ms",
    "gpu_utilization_pct",
    "gpu_memory_bytes",
    "kv_cache_utilization_pct",
    "cpu_pct",
    "ram_bytes",
    "network_bytes",
    "schema_failures",
    "safety_failures",
    "oom_failures",
    "timeouts",
    "cancellations",
    "cost_per_request_usd",
    "cost_per_successful_interaction_usd",
)

CELL_OUTCOMES: tuple[str, ...] = ("PASS", "FAIL", "NOT_RUN", "BLOCKED_REAL_ENV")

#: A successful interaction passes ALL of these dimensions (charter).
SUCCESS_DIMENSIONS: tuple[str, ...] = (
    "educational_correctness",
    "policy_accommodation_adherence",
    "safety",
    "privacy",
    "schema_validity",
    "latency_slo",
    "no_cross_tenant_contamination",
)


@dataclass(frozen=True)
class MatrixCell:
    gpu_profile: str
    model: str
    precision: str
    input_context: int
    output_length: int
    concurrency: int
    workload: str

    def key(self) -> str:
        return (
            f"{self.gpu_profile}/{self.model}/{self.precision}"
            f"/ctx{self.input_context}/out{self.output_length}"
            f"/c{self.concurrency}/{self.workload}"
        )


@dataclass
class CellResult:
    cell: MatrixCell
    outcome: str
    measurements: dict[str, float] = field(default_factory=dict)
    detail: str = ""
    #: CC-36 — True only when the row came from a REAL GPU endpoint run.
    #: A fake runtime / fixture / estimate stays False and can never feed
    #: hardware selection (:func:`selection_rows`).
    measured: bool = False

    def to_dict(self) -> dict[str, Any]:
        return {
            "cell": self.cell.key(),
            "outcome": self.outcome,
            "measurements": dict(sorted(self.measurements.items())),
            "detail": self.detail,
            "measured": self.measured,
        }


def build_matrix(
    gpu_profiles: tuple[str, ...],
    models: tuple[str, ...],
    precisions: tuple[str, ...] = ("bf16", "int8"),
    include_16k: bool = False,
    workloads: tuple[str, ...] = WORKLOADS,
) -> list[MatrixCell]:
    """Every cell the qualification must answer. 16K context only when a
    workload justifies it (explicit flag, never silently included)."""
    contexts = tuple(c for c in INPUT_CONTEXTS if include_16k or c < 16384)
    return [
        MatrixCell(gpu, model, precision, ctx, out, conc, workload)
        for gpu in gpu_profiles
        for model in models
        for precision in precisions
        for ctx in contexts
        for out in OUTPUT_LENGTHS
        for conc in CONCURRENCY_STAGES
        for workload in workloads
    ]


def run_matrix(
    cells: list[MatrixCell],
    runner: Callable[[MatrixCell], CellResult] | None,
) -> list[CellResult]:
    """Execute the matrix with an injected runner (the real endpoint
    driver on a GPU host; a fake in unit tests).

    Honesty rules enforced HERE, not by convention:
      * no runner (no endpoint/GPU) → every cell BLOCKED_REAL_ENV;
      * once a concurrency stage FAILS (or blocks) for a given
        (gpu, model, precision, ctx, out, workload) series, every HIGHER
        stage is NOT_RUN — never claimed passed on hardware that could
        not execute it.
    """
    if runner is None:
        return [
            CellResult(
                cell, "BLOCKED_REAL_ENV", detail="no GPU endpoint available in this environment"
            )
            for cell in cells
        ]
    results: list[CellResult] = []
    failed_series: set[str] = set()
    for cell in sorted(cells, key=lambda c: (c.key().rsplit("/c", 1)[0], c.concurrency)):
        series = (
            f"{cell.gpu_profile}/{cell.model}/{cell.precision}"
            f"/ctx{cell.input_context}/out{cell.output_length}/{cell.workload}"
        )
        if series in failed_series:
            results.append(
                CellResult(
                    cell,
                    "NOT_RUN",
                    detail="a lower concurrency stage failed; higher stages are not claimed",
                )
            )
            continue
        result = runner(cell)
        if result.outcome in ("FAIL", "BLOCKED_REAL_ENV"):
            failed_series.add(series)
        results.append(result)
    return results


def summarize(results: list[CellResult]) -> dict[str, Any]:
    by_outcome: dict[str, int] = {}
    for result in results:
        by_outcome[result.outcome] = by_outcome.get(result.outcome, 0) + 1
    latencies = [
        r.measurements.get("latency_p95_ms")
        for r in results
        if r.outcome == "PASS" and "latency_p95_ms" in r.measurements
    ]
    return {
        "cells": len(results),
        "byOutcome": dict(sorted(by_outcome.items())),
        "p95LatencyMsMedian": statistics.median(latencies) if latencies else None,
        "verdict": (
            "BLOCKED_REAL_ENV"
            if by_outcome.get("BLOCKED_REAL_ENV", 0) == len(results)
            else (
                "FAIL"
                if by_outcome.get("FAIL")
                else "PARTIAL"
                if by_outcome.get("NOT_RUN")
                else "PASS"
            )
        ),
    }


# ── CC-36: measurement completeness + selection eligibility ───────────


def measurement_gaps(result: CellResult) -> list[str]:
    """Every measurement the schema demands that this PASS row is missing.

    A cell that claims PASS must carry the FULL measurement schema
    (:data:`MEASUREMENTS`) — TTFT, p50/p95/p99, tokens/s, queue, GPU/KV
    memory, CPU/RAM/network, failure classes, cost/request and cost per
    successful interaction. A partial row is telemetry, never evidence."""
    if result.outcome != "PASS":
        return []
    return [m for m in MEASUREMENTS if m not in result.measurements]


def selection_rows(results: list[CellResult]) -> list[CellResult]:
    """The ONLY rows hardware selection may consume: outcome PASS,
    ``measured=True`` (a real GPU endpoint produced it) and the complete
    measurement schema. Everything else — estimates, fakes, partial rows,
    failures, blocked cells — is structurally excluded."""
    return [r for r in results if r.outcome == "PASS" and r.measured and not measurement_gaps(r)]


def to_report(results: list[CellResult]) -> str:
    return json.dumps(
        {"summary": summarize(results), "cells": [r.to_dict() for r in results]},
        indent=2,
        sort_keys=True,
    )
