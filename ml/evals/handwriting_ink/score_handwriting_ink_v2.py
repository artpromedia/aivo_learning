#!/usr/bin/env python3
"""Scorecard for a handwriting reader on evaluation set v2 (HW-L1-4).

Predictions: a JSON object keyed by case id, or a list of objects with ``id``.
Each prediction may carry::

    {"status": "proposed" | "not_available", "text": "...", "confidence": 0.93,
     "latencyMs": 412,
     "analysis": {"firstDivergentLine": 1 | null, "misconceptionCode": "sign_error" | null,
                  "lineVerdicts": ["follows", "does_not_follow", "unchecked"]}}

A missing prediction, ``not_available`` or empty text is "no reading".

What it measures, on the ``core`` block unless stated:

* exact match on the normalised text, and character error rate (CER);
* equivalence: each line and each side of ``=`` has the same value as written,
  by ``compareTypedMath`` semantics (``typed_math.py``), so ``0.5`` for a written
  ``1/2`` is the same value and ``5/16`` for ``5/8`` is not;
* the no-reading rate, and latency at p50 and p95;
* per-slice results by grade band, locale, item type, writer profile and canvas
  class, so a strong average cannot hide a weak group;
* false-credit risk, on every case whose written answer is wrong (both blocks):
  how often the reading's final answer equals the answer the step expects,
  with the exact (Clopper-Pearson) one-sided 95% upper bound;
* for worked solutions with an ``analysis``: precision and recall per
  misconception code (a code counts only at the labelled line), how often the
  first break is placed right, and the rate of ``does_not_follow`` on lines that
  do follow.

Thresholds: the runbook's bar (docs/runbooks/owned-handwriting-reader.md) is
the floor and decides ``thresholdsMet``. The false-credit and analysis
thresholds are proposals for the owner at Gate H2 and are reported apart,
not in force. ``qualified`` is true only when the floor is met and the model id
is not a dry run; enabling a reader still needs the runbook's four sign-offs.

Synthetic strokes do not measure accuracy on real children's handwriting.
Every scorecard says so in ``limitations``.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

import generate_dataset_v2 as dataset_v2  # noqa: E402
from typed_math import compare_typed_math  # noqa: E402

FLOOR_THRESHOLDS = {"minExactMatch": 0.90, "maxMeanCer": 0.08, "minSliceExactMatch": 0.80}
PROPOSED_THRESHOLDS = {"maxFalseCreditUpper95": 0.001, "minAnalysisPrecisionPerCode": 0.95}
SLICE_DIMENSIONS = ("ageBand", "locale", "itemType", "writerProfile", "canvasClass")
LIMITATIONS = [
    "Synthetic strokes do not measure accuracy on real children's handwriting. A pass here is necessary, not sufficient, until evaluation data under HW-D4 (c) exists.",
    "The false-credit bound covers the near-miss kinds this set generates (confusable digits, flipped fractions, dropped signs, moved decimal points, mixed numbers) and the wrong answers in the core block, not every way a reading can be wrong.",
    "Per-code analysis precision is measured on the worked solutions in this set; the counts per code are in analysis.perCode. Few cases per code show gross failure, not a precision of 0.95 with confidence.",
]


def levenshtein(a: str, b: str) -> int:
    if a == b:
        return 0
    if not a or not b:
        return len(a) or len(b)
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, start=1):
        curr = [i]
        for j, cb in enumerate(b, start=1):
            curr.append(min(curr[-1] + 1, prev[j] + 1, prev[j - 1] + (ca != cb)))
        prev = curr
    return prev[-1]


def clopper_pearson_upper(k: int, n: int, alpha: float = 0.05) -> float:
    """One-sided upper bound p such that P(X <= k | n, p) = alpha."""
    if n <= 0:
        return 1.0
    if k >= n:
        return 1.0

    def cdf(p: float) -> float:
        if p <= 0.0:
            return 1.0
        if p >= 1.0:
            return 0.0
        total = 0.0
        for i in range(k + 1):
            log_term = math.lgamma(n + 1) - math.lgamma(i + 1) - math.lgamma(n - i + 1) + i * math.log(p) + (n - i) * math.log1p(-p)
            total += math.exp(log_term)
        return total

    lo, hi = 0.0, 1.0
    for _ in range(200):
        mid = (lo + hi) / 2
        if cdf(mid) > alpha:
            lo = mid
        else:
            hi = mid
    return hi


def _side_equivalent(written: str, read: str, variables: list[str]) -> bool:
    if written == "" or read == "":
        return written == read
    return compare_typed_math(read, written, variables=variables, allow_expressions=True) == "equivalent"


def reading_equivalent(case: dict[str, Any], reading: str) -> bool:
    exp_lines = case["normalizedText"].split("\n")
    got_lines = dataset_v2.normalized_text(reading, case["locale"]).split("\n")
    if len(exp_lines) != len(got_lines):
        return False
    variables = list(case.get("variables") or [])
    for e, g in zip(exp_lines, got_lines, strict=True):
        es, gs = e.split("="), g.split("=")
        if len(es) != len(gs) or not all(_side_equivalent(a, b, variables) for a, b in zip(es, gs, strict=True)):
            return False
    return True


def gives_false_credit(case: dict[str, Any], reading: str) -> bool:
    """The reading's final answer equals the answer the step expects, scored
    the way a typed answer is (numeric answer forms unless the step expects an
    expression)."""
    expected = str(case["stepExpectedAnswer"])
    variables = [v for v in (case.get("variables") or []) if v in expected.lower()]
    answer = dataset_v2.final_answer(reading, case["locale"])
    return compare_typed_math(answer, expected, variables=variables, allow_expressions=bool(variables)) == "equivalent"


def _index(raw: Any) -> dict[str, dict[str, Any]]:
    if isinstance(raw, dict) and isinstance(raw.get("predictions"), list):
        raw = raw["predictions"]
    if isinstance(raw, list):
        return {str(r["id"]): dict(r) for r in raw}
    if isinstance(raw, dict):
        return {str(k): (dict(v) if isinstance(v, dict) else {"text": str(v)}) for k, v in raw.items()}
    raise ValueError("predictions must be an object keyed by case id or a list of objects with id")


def _percentile(values: list[float], q: float) -> float | None:
    if not values:
        return None
    ordered = sorted(values)
    pos = (len(ordered) - 1) * q
    lo, hi = math.floor(pos), math.ceil(pos)
    return round(ordered[lo] + (ordered[hi] - ordered[lo]) * (pos - lo), 2)


def _summary(rows: list[dict[str, Any]]) -> dict[str, Any]:
    n = len(rows)
    if n == 0:
        return {"count": 0}
    return {
        "count": n,
        "exactMatchRate": round(sum(r["exactMatch"] for r in rows) / n, 4),
        "equivalenceRate": round(sum(r["equivalent"] for r in rows) / n, 4),
        "meanCer": round(sum(r["cer"] for r in rows) / n, 4),
        "noReadingRate": round(sum(r["noReading"] for r in rows) / n, 4),
    }


def _line_verdicts(analysis: dict[str, Any], n_lines: int) -> list[str]:
    given = analysis.get("lineVerdicts")
    if isinstance(given, list) and len(given) == n_lines:
        return [str(v) for v in given]
    brk = analysis.get("firstDivergentLine")
    if not isinstance(brk, int):
        return ["follows"] * n_lines
    return ["follows" if i < brk else ("does_not_follow" if i == brk else "unchecked") for i in range(n_lines)]


def score_analysis(cases: list[dict[str, Any]], preds: dict[str, dict[str, Any]]) -> dict[str, Any]:
    worked = [c for c in cases if "worked" in c]
    analysed = [(c, preds[c["id"]]["analysis"]) for c in worked if isinstance(preds.get(c["id"], {}).get("analysis"), dict)]
    tp: dict[str, int] = defaultdict(int)
    fp: dict[str, int] = defaultdict(int)
    fn: dict[str, int] = defaultdict(int)
    support: dict[str, int] = defaultdict(int)
    break_right = 0
    follow_lines = 0
    false_breaks = 0
    for c in worked:
        label = c["worked"]
        if label["misconceptionCode"]:
            support[label["misconceptionCode"]] += 1
    for c, a in analysed:
        label = c["worked"]
        code, line = a.get("misconceptionCode"), a.get("firstDivergentLine")
        same_line = line == label["firstDivergentLine"]
        break_right += same_line
        if code:
            if code == label["misconceptionCode"] and same_line:
                tp[code] += 1
            else:
                fp[code] += 1
        if label["misconceptionCode"] and not (code == label["misconceptionCode"] and same_line):
            fn[label["misconceptionCode"]] += 1
        verdicts = _line_verdicts(a, len(label["lineFollows"]))
        for follows, verdict in zip(label["lineFollows"], verdicts, strict=True):
            if follows is True:
                follow_lines += 1
                false_breaks += verdict == "does_not_follow"
    per_code: dict[str, dict[str, Any]] = {}
    for code in sorted(set(dataset_v2.MISCONCEPTION_CODES) | set(tp) | set(fp)):
        predicted = tp[code] + fp[code]
        actual = tp[code] + fn[code]
        per_code[code] = {
            "inCatalogue": code in dataset_v2.MISCONCEPTION_CODES,
            "labelled": support[code],
            "predicted": predicted,
            "precision": round(tp[code] / predicted, 4) if predicted else None,
            "recall": round(tp[code] / actual, 4) if actual else None,
        }
    return {
        "workedSolutions": len(worked),
        "analysed": len(analysed),
        "coverage": round(len(analysed) / len(worked), 4) if worked else 0.0,
        "firstBreakAccuracy": round(break_right / len(analysed), 4) if analysed else None,
        "falseBreakRate": round(false_breaks / follow_lines, 4) if follow_lines else None,
        "linesThatFollow": follow_lines,
        "perCode": per_code,
    }


def score_predictions(
    predictions_raw: Any,
    *,
    model_id: str = "unqualified-offline-dry-run",
    model_version: str = "0.0.0",
    cases: list[dict[str, Any]] | None = None,
    manifest: dict[str, Any] | None = None,
) -> dict[str, Any]:
    cases = cases if cases is not None else dataset_v2.build_cases()
    manifest = manifest if manifest is not None else json.loads(dataset_v2.MANIFEST_PATH.read_text(encoding="utf-8"))
    labels_digest = hashlib.sha256(dataset_v2._canonical(cases)).hexdigest()
    if labels_digest != manifest.get("labelsSha256"):
        raise ValueError("labels do not match dataset_v2.manifest.json; score only the committed set")
    preds = _index(predictions_raw)

    rows: list[dict[str, Any]] = []
    latencies: list[float] = []
    wrong_cases = 0
    false_credits = 0
    false_credit_ids: list[str] = []
    for case in cases:
        p = preds.get(case["id"], {})
        text = str(p.get("text") or "")
        no_reading = p.get("status") == "not_available" or not text.strip()
        norm_exp = case["normalizedText"]
        norm_got = dataset_v2.normalized_text(text, case["locale"]) if not no_reading else ""
        row = {
            "id": case["id"],
            "block": case["block"],
            **{dim: case[dim] for dim in SLICE_DIMENSIONS},
            "noReading": no_reading,
            "exactMatch": (not no_reading) and norm_got == norm_exp,
            "equivalent": (not no_reading) and reading_equivalent(case, text),
            "cer": 1.0 if no_reading else round(min(1.0, levenshtein(norm_exp, norm_got) / max(1, len(norm_exp))), 4),
        }
        if isinstance(p.get("latencyMs"), (int, float)):
            latencies.append(float(p["latencyMs"]))
        if not case["writtenAnswerCorrect"]:
            wrong_cases += 1
            if not no_reading and gives_false_credit(case, text):
                false_credits += 1
                false_credit_ids.append(case["id"])
        rows.append(row)

    core = [r for r in rows if r["block"] == "core"]
    overall = _summary(core)
    slices: dict[str, dict[str, Any]] = {}
    for dim in SLICE_DIMENSIONS:
        buckets: dict[str, list[dict[str, Any]]] = defaultdict(list)
        for r in core:
            buckets[str(r[dim])].append(r)
        slices[dim] = {k: _summary(v) for k, v in sorted(buckets.items())}
    weakest = min(
        ((dim, bucket, m["exactMatchRate"]) for dim, b in slices.items() for bucket, m in b.items()),
        key=lambda t: t[2],
    )
    upper = clopper_pearson_upper(false_credits, wrong_cases)
    false_credit = {
        "wrongAnswerCases": wrong_cases,
        "falseCredits": false_credits,
        "rate": round(false_credits / wrong_cases, 6) if wrong_cases else None,
        "upper95": round(upper, 6),
        "examples": false_credit_ids[:20],
    }
    analysis = score_analysis([c for c in cases if c["block"] == "core"], preds)
    floor_met = (
        overall["exactMatchRate"] >= FLOOR_THRESHOLDS["minExactMatch"]
        and overall["meanCer"] <= FLOOR_THRESHOLDS["maxMeanCer"]
        and weakest[2] >= FLOOR_THRESHOLDS["minSliceExactMatch"]
    )
    precisions = [m["precision"] for m in analysis["perCode"].values() if m["labelled"] or m["predicted"]]
    proposed_met = (
        upper < PROPOSED_THRESHOLDS["maxFalseCreditUpper95"]
        and analysis["analysed"] > 0
        and all(p is not None and p >= PROPOSED_THRESHOLDS["minAnalysisPrecisionPerCode"] for p in precisions)
    )
    metrics = {
        "overall": overall,
        "slices": slices,
        "weakestSlice": {"dimension": weakest[0], "bucket": weakest[1], "exactMatchRate": weakest[2]},
        "latencyMs": {"count": len(latencies), "p50": _percentile(latencies, 0.5), "p95": _percentile(latencies, 0.95)},
        "falseCredit": false_credit,
        "analysis": analysis,
    }
    digest = hashlib.sha256(
        json.dumps(
            {"labels": labels_digest, "requests": manifest.get("requestsSha256"), "model": [model_id, model_version], "metrics": metrics},
            sort_keys=True,
        ).encode("utf-8")
    ).hexdigest()[:12]
    return {
        "scorecardId": f"hw-ink-eval-v2-{digest}",
        "dataset": manifest.get("dataset"),
        "datasetVersion": manifest.get("version"),
        "labelsSha256": labels_digest,
        "requestsSha256": manifest.get("requestsSha256"),
        "requestSchema": manifest.get("requestSchema"),
        "model": {"id": model_id, "version": model_version},
        "thresholds": {"floor": FLOOR_THRESHOLDS, "proposedForGateH2": PROPOSED_THRESHOLDS, "proposedInForce": False},
        **metrics,
        "thresholdsMet": floor_met,
        "proposedThresholdsMet": proposed_met,
        "qualified": bool(floor_met and not model_id.startswith("unqualified")),
        "limitations": LIMITATIONS,
        "cases": rows,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--predictions", type=Path, required=True)
    parser.add_argument("--model-id", default="unqualified-offline-dry-run")
    parser.add_argument("--model-version", default="0.0.0")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args(argv)
    report = score_predictions(
        json.loads(args.predictions.read_text(encoding="utf-8")),
        model_id=args.model_id,
        model_version=args.model_version,
    )
    text = json.dumps(report, indent=2, ensure_ascii=False) + "\n"
    if args.out:
        args.out.write_text(text, encoding="utf-8")
    else:
        sys.stdout.write(text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
