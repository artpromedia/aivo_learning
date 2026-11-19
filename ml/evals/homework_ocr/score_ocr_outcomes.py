"""Dual-metric Homework OCR outcome calculator (offline-verifiable, zero fabricated runs).

Computes BOTH metrics required for honest multimodal OCR qualification:
  1. ``accuracy_on_read_pages`` — character error rate (CER), exact problem-count
     accuracy, and paired-diagram accuracy across pages the pipeline actually read
     (``status == 200`` and not deferred as blank/unreadable);
  2. ``fraction_correctly_handled_all_submitted_pages`` — fraction of ALL submitted
     pages (readable, paired-diagram, ambiguous handwriting, blank, and PDF pages)
     that produced the right outcome:
       - ``read_accurately``: read with CER <= ``max_cer`` and problem count match
         (plus exact ``diagram_answer`` match when ``diagram_fact`` is present);
       - ``flag_needs_confirmation``: surfaced ``needs_confirmation == True``
         (never silent confident hallucination);
       - ``defer_blank_or_unreadable``: returned 0 problems OR explicit blank/unreadable
         deferral (never hallucinated problems on a blank page).

Refuses to fabricate results when no real endpoint output file is supplied on CLI.
"""

from __future__ import annotations

import argparse
import json
import statistics
import sys
from pathlib import Path
from typing import Any


def levenshtein(a: str, b: str) -> int:
    if a == b:
        return 0
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def cer(expected: str, actual: str) -> float:
    exp = " ".join(expected.split())
    act = " ".join(actual.split())
    if not exp and not act:
        return 0.0
    return levenshtein(exp, act) / max(1, len(exp))


def score_ocr_outcomes(
    manifest_items: list[dict[str, Any]],
    predictions_by_id: dict[str, dict[str, Any]],
    *,
    max_cer: float = 0.08,
) -> dict[str, Any]:
    """Compute dual OCR metrics deterministically from manifest + real model outputs."""
    if not manifest_items:
        raise ValueError("manifest_items must be non-empty")

    per_item: list[dict[str, Any]] = []
    read_pages: list[dict[str, Any]] = []
    diagram_pages: list[dict[str, Any]] = []
    correctly_handled = 0

    for item in manifest_items:
        item_id = item["id"]
        expected_outcome = item.get("expected_outcome", "read_accurately")
        expected_problems: list[str] = item.get("expected_problems", [])
        pred = predictions_by_id.get(item_id)

        if pred is None:
            per_item.append(
                {
                    "id": item_id,
                    "category": item.get("category"),
                    "expected_outcome": expected_outcome,
                    "submitted": True,
                    "read": False,
                    "handled_correctly": False,
                    "reason": "missing_prediction",
                }
            )
            continue

        status = int(pred.get("status", 500))
        got_problems = [str(p.get("problem_text", "")) for p in pred.get("problems", [])]
        any_flagged = bool(pred.get("needs_confirmation")) or any(
            bool(p.get("needs_confirmation")) for p in pred.get("problems", [])
        )
        deferred = bool(pred.get("deferred_blank_or_unreadable")) or (status == 200 and len(got_problems) == 0)

        if expected_outcome == "defer_blank_or_unreadable":
            handled = (status in (200, 422)) and len(got_problems) == 0 and (deferred or any_flagged)
            if handled:
                correctly_handled += 1
            per_item.append(
                {
                    "id": item_id,
                    "category": item.get("category"),
                    "expected_outcome": expected_outcome,
                    "submitted": True,
                    "read": False,
                    "handled_correctly": handled,
                    "hallucinated_problem_count": len(got_problems),
                }
            )
            continue

        if expected_outcome == "flag_needs_confirmation":
            handled = status == 200 and any_flagged
            if handled:
                correctly_handled += 1
            per_item.append(
                {
                    "id": item_id,
                    "category": item.get("category"),
                    "expected_outcome": expected_outcome,
                    "submitted": True,
                    "read": status == 200,
                    "flagged_needs_confirmation": any_flagged,
                    "handled_correctly": handled,
                }
            )
            if status == 200:
                read_pages.append({"cer": cer("\n".join(expected_problems), "\n".join(got_problems)), "ok": handled})
            continue

        # Standard readable page (including paired_diagram and PDFs)
        if status != 200 or deferred:
            per_item.append(
                {
                    "id": item_id,
                    "category": item.get("category"),
                    "expected_outcome": expected_outcome,
                    "submitted": True,
                    "read": False,
                    "handled_correctly": False,
                    "reason": f"http_{status}" if status != 200 else "unexpected_deferral",
                }
            )
            continue

        page_cer = cer("\n".join(expected_problems), "\n".join(got_problems))
        count_ok = len(got_problems) == len(expected_problems)
        diagram_ok = True
        if "diagram_fact" in item:
            expected_frac = str(item["diagram_fact"].get("expected_fraction", "")).strip()
            actual_frac = str(pred.get("diagram_answer", "")).strip()
            diagram_ok = actual_frac == expected_frac
            diagram_pages.append({"id": item_id, "diagram_ok": diagram_ok})

        page_ok = page_cer <= max_cer and count_ok and diagram_ok
        read_pages.append({"cer": page_cer, "ok": page_ok, "count_ok": count_ok})
        if page_ok:
            correctly_handled += 1

        per_item.append(
            {
                "id": item_id,
                "category": item.get("category"),
                "expected_outcome": expected_outcome,
                "submitted": True,
                "read": True,
                "cer": round(page_cer, 4),
                "count_ok": count_ok,
                "diagram_ok": diagram_ok if "diagram_fact" in item else None,
                "handled_correctly": page_ok,
            }
        )

    total_submitted = len(manifest_items)
    read_count = len(read_pages)

    return {
        "schema": "aivo.homework-ocr-dual-metrics/v1",
        "total_submitted_pages": total_submitted,
        "read_pages_count": read_count,
        "accuracy_on_read_pages": {
            "exact_pass_rate": round(sum(1 for r in read_pages if r["ok"]) / read_count, 4) if read_count else None,
            "mean_cer": round(statistics.mean(r["cer"] for r in read_pages), 4) if read_count else None,
            "problem_count_accuracy": (
                round(
                    sum(1 for r in read_pages if r.get("count_ok", False))
                    / max(1, sum(1 for r in read_pages if "count_ok" in r)),
                    4,
                )
                if any("count_ok" in r for r in read_pages)
                else None
            ),
            "paired_diagram_accuracy": (
                round(sum(1 for d in diagram_pages if d["diagram_ok"]) / len(diagram_pages), 4)
                if diagram_pages
                else None
            ),
        },
        "fraction_correctly_handled_all_submitted_pages": round(correctly_handled / total_submitted, 4),
        "correctly_handled_pages_count": correctly_handled,
        "max_cer_threshold": max_cer,
        "items": per_item,
    }


def main() -> int:
    ap = argparse.ArgumentParser(description="Score real Homework OCR eval outputs using dual metrics.")
    ap.add_argument("--manifest", required=True)
    ap.add_argument("--predictions", required=True, help="JSON file mapping item id -> real gateway response")
    ap.add_argument("--out", required=False)
    args = ap.parse_args()

    pred_path = Path(args.predictions)
    if not pred_path.exists():
        print("Predictions file does not exist — refusing to fabricate OCR results.", file=sys.stderr)
        return 2
    manifest = json.loads(Path(args.manifest).read_text(encoding="utf-8"))
    preds = json.loads(pred_path.read_text(encoding="utf-8"))
    if not preds:
        print("Predictions file is empty — refusing to fabricate OCR results.", file=sys.stderr)
        return 2

    report = score_ocr_outcomes(manifest, preds)
    encoded = json.dumps(report, indent=2) + "\n"
    if args.out:
        Path(args.out).write_text(encoded, encoding="utf-8")
    else:
        print(encoded)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
