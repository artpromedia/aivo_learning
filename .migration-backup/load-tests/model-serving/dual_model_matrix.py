"""ADR 0024 — the dual-model pool axis of the load-test matrix.

Extends the Prompt-03 matrix (``matrix.py``) with the two serving pools:
each Aivo workload is mapped to the pool the routing policy would select
for it, and every pool carries its own concurrency ladder capped at the
registry's ``maxNumSeqs`` per replica (2 replicas per pool) — a cell above
that cap is planned as an OVERFLOW probe, never as a pass criterion. Like
the base matrix, nothing here fabricates a measurement: without a real pool
endpoint every cell reports ``BLOCKED_REAL_ENV``.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from matrix import CONCURRENCY_STAGES, INPUT_CONTEXTS, OUTPUT_LENGTHS, WORKLOADS, MatrixCell

POOLS: tuple[str, ...] = ("default-tutoring", "advanced-reasoning")
POOL_MODEL: dict[str, str] = {
    "default-tutoring": "aivo-tutor",
    "advanced-reasoning": "aivo-reasoner",
}
#: The routing policy's pool per Aivo workload (twin of the mandatory-advanced
#: task set in services/ai-svc/src/ai_svc/routing/taxonomy.py).
WORKLOAD_POOL: dict[str, str] = {
    "general_tutor_conversation": "default-tutoring",
    "socratic_hint": "default-tutoring",
    "structured_lesson_json": "default-tutoring",
    "parent_explanation": "default-tutoring",
    "teacher_intervention_suggestion": "default-tutoring",
    "ela_adaptation": "default-tutoring",
    "math_reasoning_deterministic_verification": "advanced-reasoning",
    "coding_support_isolated_sandbox": "default-tutoring",
    "curriculum_retrieval": "default-tutoring",
    "homework_image": "advanced-reasoning",
    "worksheet_image": "advanced-reasoning",
    "diagram_interpretation": "advanced-reasoning",
    "multilingual_response": "default-tutoring",
    "accommodation_heavy_prompt": "default-tutoring",
    "safety_refusal": "default-tutoring",
    "prompt_injection_attempt": "default-tutoring",
}
REPLICAS_PER_POOL = 2


@dataclass(frozen=True)
class PoolLadder:
    pool: str
    model: str
    precision: str
    max_num_seqs: int
    max_model_len: int
    max_output_tokens: int

    @property
    def sustained_capacity(self) -> int:
        return self.max_num_seqs * REPLICAS_PER_POOL

    def stages(self) -> list[tuple[int, str]]:
        """(concurrency, role): every charter stage, marked ``sustained`` up
        to the pool's capacity and ``overflow`` beyond it."""
        return [
            (c, "sustained" if c <= self.sustained_capacity else "overflow")
            for c in CONCURRENCY_STAGES
        ]


def ladders_from_registry(registry_dir: Path) -> dict[str, PoolLadder]:
    """Derive each pool's ladder from ml/model-registry (never a guess)."""
    ladders: dict[str, PoolLadder] = {}
    for path in sorted(registry_dir.glob("*.json")):
        record = json.loads(path.read_text(encoding="utf-8"))
        pool = record.get("pool")
        profile = record.get("servingProfile") or {}
        if pool not in POOLS or not profile:
            continue
        ladders[pool] = PoolLadder(
            pool=pool,
            model=str(record["modelId"]),
            precision=str(record["servingVariant"]),
            max_num_seqs=int(profile["maxNumSeqs"]),
            max_model_len=int(profile["maxModelLen"]),
            max_output_tokens=int(record["contextWindow"]["maxOutputTokens"]),
        )
    missing = [p for p in POOLS if p not in ladders]
    if missing:
        raise ValueError(f"registry lacks pool records: {missing}")
    return ladders


def build_pool_matrix(gpu_profile: str, ladders: dict[str, PoolLadder]) -> list[MatrixCell]:
    """Every (context, output, concurrency, workload) cell on the pool the
    policy routes that workload to; contexts above the pool's model length
    and outputs above its ceiling are excluded rather than planned to fail."""
    cells: list[MatrixCell] = []
    for workload in WORKLOADS:
        pool = WORKLOAD_POOL[workload]
        ladder = ladders[pool]
        for context in INPUT_CONTEXTS:
            if context > ladder.max_model_len:
                continue
            for output in OUTPUT_LENGTHS:
                if output > ladder.max_output_tokens:
                    continue
                for concurrency, _role in ladder.stages():
                    cells.append(
                        MatrixCell(
                            gpu_profile=gpu_profile,
                            model=ladder.model,
                            precision=ladder.precision,
                            input_context=context,
                            output_length=output,
                            concurrency=concurrency,
                            workload=workload,
                        )
                    )
    return cells


def plan_summary(
    ladders: dict[str, PoolLadder], gpu_profile: str = "a100-pcie-80gb"
) -> dict[str, Any]:
    cells = build_pool_matrix(gpu_profile, ladders)
    by_pool: dict[str, int] = {}
    for cell in cells:
        pool = next(p for p, m in POOL_MODEL.items() if m == cell.model)
        by_pool[pool] = by_pool.get(pool, 0) + 1
    return {
        "gpuProfile": gpu_profile,
        "cells": len(cells),
        "cellsByPool": by_pool,
        "ladders": {
            pool: {
                "model": ladder.model,
                "precision": ladder.precision,
                "sustainedCapacity": ladder.sustained_capacity,
                "stages": [{"concurrency": c, "role": r} for c, r in ladder.stages()],
            }
            for pool, ladder in sorted(ladders.items())
        },
        # Honest status: no pool endpoint exists until the ladder is signed.
        "status": "BLOCKED_REAL_ENV",
        "note": "Every cell reports BLOCKED_REAL_ENV until a real, ladder-approved pool endpoint executes it.",
    }
