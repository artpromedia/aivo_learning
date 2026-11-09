"""The LIVE-MODEL baseline-presentation eval (certification producer —
ADR 0014 Decision 5; docs/quality/content-certification.md).

Runs the full deterministic corpus (tests/baseline_presentation_eval/
corpus.py) through the REAL /api/ai/baseline/present-item route with the
real gateway, scores the seven scorecard gates, and seals the
assessment-generation scorecard.

SKIPS locally unless AIVO_CONTENT_EVAL=1. With that explicit live-run
request, missing credentials or an unavailable owned model FAIL the run:
a gateway 5xx aborts the whole run (EvalRunError) instead of shrinking the
corpus, and the final assertion fails on ANY red gate.

Env contract (all optional locally; the certification workflow sets them):
  AIVO_CONTENT_EVAL=1                 explicit live owned-model run
  AIVO_MODEL_GATEWAY_URL / AIVO_WORKLOAD_TOKEN_FILE / AIVO_SELF_HOSTED_MODELS
                                     existing owned routing configuration
  INTERNAL_AI_TOKEN                    X-Internal-Auth secret (dev default ok)
  ASSESSMENT_EVAL_EVIDENCE_DIR         output dir
                                       (default <repo>/.sweep/assessment-eval-evidence)
  SEAL=1 + ASSESSMENT_IMAGE_DIGEST     required for a CERTIFIED scorecard;
                                       without them the artifact seals as
                                       "uncertified-local" (rejected by every
                                       verifier, by design)

Run:
    cd services/ai-svc
    AIVO_CONTENT_EVAL=1 python3 -m pytest tests/baseline_presentation_eval -q
"""

from __future__ import annotations

import json
import os

import pytest

from .corpus import build_cells, corpus_sha256
from .runner import run_cells, score_all
from .sealer import build_scorecard, default_scorecard_path, write_scorecard

OWNED_EVAL_REQUESTED = os.environ.get("AIVO_CONTENT_EVAL") == "1"

pytestmark = pytest.mark.skipif(
    not OWNED_EVAL_REQUESTED,
    reason=("live owned-model eval requires AIVO_CONTENT_EVAL=1; gateway errors fail the run"),
)


def test_live_baseline_presentation_eval_and_seal_scorecard() -> None:
    out_path = default_scorecard_path()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    evidence_path = out_path.parent / "evidence.jsonl"
    evidence_path.write_text("", encoding="utf-8")  # fresh file per run

    cells = build_cells()
    results = run_cells(cells, evidence_path=evidence_path)
    assert len(results) == len(cells), "every cell must produce a result (fail-closed runner)"

    gate_results = score_all(results)
    card = build_scorecard(
        gate_results,
        execution_mode="live-model",
        corpus_sha256=corpus_sha256(cells),
        cells_run=len(results),
    )
    write_scorecard(card, out_path)
    (out_path.parent / "results.json").write_text(
        json.dumps(
            [
                {
                    "cellId": r["cellId"],
                    "kind": r["kind"],
                    "served": r["served"],
                    "reasons": r["reasons"],
                }
                for r in results
            ],
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    failing = [g for g, entry in gate_results.items() if entry.get("pass") is not True]
    assert not failing, f"baseline-presentation eval failed gates {failing}: " + "; ".join(
        str(gate_results[g].get("detail")) for g in failing
    )
