#!/usr/bin/env python3
"""Offline evaluator & qualification scorecard for LJ WS7 handwriting/math-ink models.

Evaluates a predictions JSON mapping (`{case_id: {"text": "...", "confidence": 0.92}}`
or list of `{"id": ..., "text": ..., "confidence": ...}`) against the synthetic
`dataset.json`, emitting:
  - Per-slice exact-match accuracy and character error rate (CER) by `ageBand`,
    `locale`, and `itemType`.
  - Overall exact-match accuracy, mean CER, and low-confidence deferral rate.
  - A deterministic `scorecardId` (`hw-ink-eval-v1-<sha12>`) suitable for
    `AIVO_HANDWRITING_QUALIFICATION_ID` once an owned model passes the
    qualification bar (`docs/runbooks/owned-handwriting-reader.md`).

Note: Running this script on synthetic predictions never claims a live model was
qualified; `qualified` is true only when `modelId` is non-synthetic and every
threshold is met.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any

DEFAULT_DATASET = Path(__file__).resolve().parent / "dataset.json"

QUALIFICATION_THRESHOLDS = {
    "minExactMatch": 0.90,
    "maxMeanCer": 0.08,
    "minSliceExactMatch": 0.80,
}


def normalize_answer(text: str) -> str:
    return re.sub(r"\s+", "", text.strip().lower())


def levenshtein(a: str, b: str) -> int:
    if a == b:
        return 0
    if not a:
        return len(b)
    if not b:
        return len(a)
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, start=1):
        curr = [i]
        for j, cb in enumerate(b, start=1):
            cost = 0 if ca == cb else 1
            curr.append(min(curr[-1] + 1, prev[j] + 1, prev[j - 1] + cost))
        prev = curr
    return prev[-1]


def character_error_rate(expected: str, predicted: str) -> float:
    exp = normalize_answer(expected)
    pred = normalize_answer(predicted)
    if not exp:
        return 0.0 if not pred else 1.0
    return round(levenshtein(exp, pred) / len(exp), 4)


def _index_predictions(raw: Any) -> dict[str, dict[str, Any]]:
    if isinstance(raw, dict):
        if "predictions" in raw and isinstance(raw["predictions"], list):
            return {str(row["id"]): dict(row) for row in raw["predictions"]}
        return {str(k): (dict(v) if isinstance(v, dict) else {"text": str(v)}) for k, v in raw.items()}
    if isinstance(raw, list):
        return {str(row["id"]): dict(row) for row in raw}
    raise ValueError("Predictions must be a dict or list of prediction objects")


def score_predictions(
    dataset: dict[str, Any],
    predictions_raw: Any,
    *,
    model_id: str = "unqualified-offline-dry-run",
    model_version: str = "0.0.0",
) -> dict[str, Any]:
    preds = _index_predictions(predictions_raw)
    cases: list[dict[str, Any]] = list(dataset.get("cases", []))
    if not cases:
        raise ValueError("Dataset contains no evaluation cases")

    per_case: list[dict[str, Any]] = []
    slices: dict[str, dict[str, list[dict[str, Any]]]] = {
        "ageBand": defaultdict(list),
        "locale": defaultdict(list),
        "itemType": defaultdict(list),
    }

    for case in cases:
        cid = str(case["id"])
        expected = str(case["expectedText"])
        pred = preds.get(cid, {})
        predicted_text = str(pred.get("text", ""))
        confidence = float(pred.get("confidence", 0.0))
        exact = normalize_answer(expected) == normalize_answer(predicted_text)
        cer = character_error_rate(expected, predicted_text)
        row = {
            "id": cid,
            "ageBand": case["ageBand"],
            "locale": case["locale"],
            "itemType": case["itemType"],
            "expectedText": expected,
            "predictedText": predicted_text,
            "confidence": round(max(0.0, min(1.0, confidence)), 4),
            "exactMatch": exact,
            "cer": cer,
            "deferred": confidence < 0.85,
        }
        per_case.append(row)
        slices["ageBand"][str(case["ageBand"])].append(row)
        slices["locale"][str(case["locale"])].append(row)
        slices["itemType"][str(case["itemType"])].append(row)

    def summarize(rows: list[dict[str, Any]]) -> dict[str, Any]:
        total = len(rows)
        exact_hits = sum(1 for r in rows if r["exactMatch"])
        mean_cer = round(sum(float(r["cer"]) for r in rows) / total, 4) if total else 0.0
        deferred = sum(1 for r in rows if r["deferred"])
        return {
            "count": total,
            "exactMatchRate": round(exact_hits / total, 4) if total else 0.0,
            "meanCer": mean_cer,
            "deferralRate": round(deferred / total, 4) if total else 0.0,
        }

    overall = summarize(per_case)
    slice_metrics: dict[str, dict[str, dict[str, Any]]] = {
        dim: {bucket: summarize(rows) for bucket, rows in sorted(buckets.items())}
        for dim, buckets in slices.items()
    }

    min_slice_exact = min(
        metrics["exactMatchRate"]
        for buckets in slice_metrics.values()
        for metrics in buckets.values()
    )
    thresholds_met = (
        overall["exactMatchRate"] >= QUALIFICATION_THRESHOLDS["minExactMatch"]
        and overall["meanCer"] <= QUALIFICATION_THRESHOLDS["maxMeanCer"]
        and min_slice_exact >= QUALIFICATION_THRESHOLDS["minSliceExactMatch"]
    )

    canonical_fingerprint_input = json.dumps(
        {
            "dataset": dataset.get("dataset"),
            "version": dataset.get("version"),
            "modelId": model_id,
            "modelVersion": model_version,
            "overall": overall,
            "slices": slice_metrics,
        },
        sort_keys=True,
    ).encode("utf-8")
    digest = hashlib.sha256(canonical_fingerprint_input).hexdigest()[:12]
    scorecard_id = f"hw-ink-eval-v{dataset.get('version', 1)}-{digest}"

    return {
        "scorecardId": scorecard_id,
        "dataset": dataset.get("dataset"),
        "datasetVersion": dataset.get("version"),
        "requestSchema": dataset.get("requestSchema"),
        "model": {"id": model_id, "version": model_version},
        "thresholds": QUALIFICATION_THRESHOLDS,
        "overall": overall,
        "slices": slice_metrics,
        "thresholdsMet": thresholds_met,
        "qualified": bool(thresholds_met and not model_id.startswith("unqualified")),
        "cases": per_case,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path, default=DEFAULT_DATASET)
    parser.add_argument("--predictions", type=Path, required=True)
    parser.add_argument("--model-id", default="unqualified-offline-dry-run")
    parser.add_argument("--model-version", default="0.0.0")
    parser.add_argument("--out", type=Path, default=None)
    args = parser.parse_args(argv)

    dataset = json.loads(args.dataset.read_text(encoding="utf-8"))
    predictions = json.loads(args.predictions.read_text(encoding="utf-8"))
    report = score_predictions(
        dataset,
        predictions,
        model_id=args.model_id,
        model_version=args.model_version,
    )
    serialized = json.dumps(report, indent=2, ensure_ascii=False) + "\n"
    if args.out:
        args.out.write_text(serialized, encoding="utf-8")
    else:
        sys.stdout.write(serialized)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
