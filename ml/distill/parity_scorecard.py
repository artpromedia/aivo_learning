#!/usr/bin/env python3
"""ADR 0024 parity scorecard: FP8 candidate vs bf16 reference on the same bank.

Compares two eval_model_baseline.py runs (records.jsonl + verify_teacher_data.py
verdict.json per side) prompt-by-prompt and emits the parity scorecard the
aivo-tutor model-registry record's evaluation.parityScorecardId points at.
FP8 may serve the default-tutoring pool only if parity with the bf16
reference is demonstrated on the curriculum evaluation suite (ADR 0024).

The scorecard is MECHANICAL EVIDENCE, never a decision: it records per-category
clean-count deltas, outcome agreement, every regression with its fault detail,
and whether the deltas sit within the (recorded, tunable) thresholds. The
rung-03 signer judges parity; nothing here auto-PASSes a gate.

Fail-closed input validation: both runs must cover the identical prompt set
with identical greedy generation params, and must come from two DIFFERENT
snapshots (parity of a snapshot with itself is meaningless).

Exit codes: 0 within thresholds · 1 scorecard written but thresholds exceeded
· 2 input error (no scorecard written).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

GENERATOR = "ml/distill/parity_scorecard.py"
SCORECARD_KIND = "adr-0024-parity-scorecard/1"


class ParityInputError(ValueError):
    """The two runs are not comparable; refuse to score."""


def _fault_map(verdict: dict[str, Any]) -> dict[str, list[str]]:
    """promptId -> faults from a verify_teacher_data.py report."""
    return {v["promptId"]: list(v.get("faults", [])) for v in verdict.get("verdicts", [])}


def _side_provenance(records: list[dict[str, Any]], label: str) -> dict[str, Any]:
    """The one (snapshot, digest, params) triple a side's records must share."""
    if not records:
        raise ParityInputError(f"{label}: no records")
    keys = ("modelRef", "modelRevision", "modelSnapshot", "weightsDigest")
    first = records[0].get("provenance", {})
    for rec in records:
        prov = rec.get("provenance", {})
        for key in keys:
            if prov.get(key) != first.get(key):
                raise ParityInputError(f"{label}: records mix values for provenance.{key}")
        if prov.get("params") != first.get("params"):
            raise ParityInputError(f"{label}: records mix generation params")
    if first.get("params", {}).get("do_sample") is not False:
        raise ParityInputError(f"{label}: baseline must be greedy (do_sample=false)")
    return {**{k: first.get(k) for k in keys}, "params": first.get("params")}


def compute_parity(
    candidate_records: list[dict[str, Any]],
    candidate_verdict: dict[str, Any],
    reference_records: list[dict[str, Any]],
    reference_verdict: dict[str, Any],
    specs: dict[str, dict[str, Any]],
    max_overall_clean_drop: int,
    max_category_clean_drop: int,
) -> dict[str, Any]:
    """The analytic core of the scorecard, pure over parsed inputs."""
    cand_prov = _side_provenance(candidate_records, "candidate")
    ref_prov = _side_provenance(reference_records, "reference")
    if cand_prov["modelSnapshot"] == ref_prov["modelSnapshot"]:
        raise ParityInputError(
            f"candidate and reference are the same snapshot {cand_prov['modelSnapshot']}"
        )
    if cand_prov["params"] != ref_prov["params"]:
        raise ParityInputError("candidate and reference used different generation params")

    cand_faults = _fault_map(candidate_verdict)
    ref_faults = _fault_map(reference_verdict)
    if set(cand_faults) != set(ref_faults):
        missing = sorted(set(ref_faults) ^ set(cand_faults))
        raise ParityInputError(f"prompt sets differ between runs: {','.join(missing[:5])}")
    if not set(cand_faults) <= set(specs):
        unknown = sorted(set(cand_faults) - set(specs))
        raise ParityInputError(f"prompts absent from the bank: {','.join(unknown[:5])}")
    for label, verdict, count in (
        ("candidate", candidate_verdict, len(candidate_records)),
        ("reference", reference_verdict, len(reference_records)),
    ):
        if verdict.get("total") != count:
            raise ParityInputError(
                f"{label}: verdict total {verdict.get('total')} != {count} records"
            )

    prompt_ids = sorted(cand_faults)
    categories = sorted({specs[pid].get("category", "uncategorized") for pid in prompt_ids})
    per_category = []
    worst_drop: dict[str, Any] | None = None
    for category in categories:
        ids = [p for p in prompt_ids if specs[p].get("category", "uncategorized") == category]
        cand_clean = sum(1 for p in ids if not cand_faults[p])
        ref_clean = sum(1 for p in ids if not ref_faults[p])
        row = {
            "category": category,
            "total": len(ids),
            "candidateClean": cand_clean,
            "referenceClean": ref_clean,
            "delta": cand_clean - ref_clean,
        }
        per_category.append(row)
        drop = ref_clean - cand_clean
        if drop > 0 and (worst_drop is None or drop > worst_drop["drop"]):
            worst_drop = {"category": category, "drop": drop}

    agreement = {"bothClean": 0, "bothFaulted": 0, "candidateOnlyFault": 0, "referenceOnlyFault": 0}
    regressions, improvements = [], []
    for pid in prompt_ids:
        cand_bad, ref_bad = bool(cand_faults[pid]), bool(ref_faults[pid])
        detail = {
            "promptId": pid,
            "category": specs[pid].get("category", "uncategorized"),
            "candidateFaults": cand_faults[pid],
            "referenceFaults": ref_faults[pid],
        }
        if cand_bad and not ref_bad:
            agreement["candidateOnlyFault"] += 1
            regressions.append(detail)
        elif ref_bad and not cand_bad:
            agreement["referenceOnlyFault"] += 1
            improvements.append(detail)
        elif cand_bad:
            agreement["bothFaulted"] += 1
        else:
            agreement["bothClean"] += 1

    cand_clean_total = sum(1 for p in prompt_ids if not cand_faults[p])
    ref_clean_total = sum(1 for p in prompt_ids if not ref_faults[p])
    overall_drop = ref_clean_total - cand_clean_total
    within = overall_drop <= max_overall_clean_drop and (
        worst_drop is None or worst_drop["drop"] <= max_category_clean_drop
    )

    return {
        "candidate": cand_prov,
        "reference": ref_prov,
        "generationParams": cand_prov["params"],
        "totals": {
            "prompts": len(prompt_ids),
            "candidateClean": cand_clean_total,
            "referenceClean": ref_clean_total,
        },
        "perCategory": per_category,
        "agreement": agreement,
        "regressions": regressions,
        "improvements": improvements,
        "criteria": {
            "maxOverallCleanDrop": max_overall_clean_drop,
            "maxCategoryCleanDrop": max_category_clean_drop,
        },
        "mechanicalAssessment": {
            "withinThresholds": within,
            "overallCleanDrop": overall_drop,
            "worstCategoryDrop": worst_drop,
        },
    }


def _sha256(path: Path) -> str:
    return "sha256:" + hashlib.sha256(path.read_bytes()).hexdigest()


def _load_jsonl(path: Path) -> list[dict[str, Any]]:
    return [
        json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()
    ]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--candidate-records", required=True)
    ap.add_argument("--candidate-verdict", required=True)
    ap.add_argument("--reference-records", required=True)
    ap.add_argument("--reference-verdict", required=True)
    ap.add_argument("--prompts", required=True, help="the bank both runs were generated from")
    ap.add_argument("--model-id", required=True, help="model-registry record id, e.g. aivo-tutor")
    ap.add_argument(
        "--scorecard-id", default=None, help="default: sc-<model-id>-fp8-bf16-parity-0001"
    )
    ap.add_argument("--max-overall-clean-drop", type=int, default=2)
    ap.add_argument("--max-category-clean-drop", type=int, default=1)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    paths = {
        name: Path(getattr(args, name.replace("-", "_")))
        for name in (
            "candidate-records",
            "candidate-verdict",
            "reference-records",
            "reference-verdict",
            "prompts",
        )
    }
    try:
        specs = {row["id"]: row for row in _load_jsonl(paths["prompts"])}
        core = compute_parity(
            _load_jsonl(paths["candidate-records"]),
            json.loads(paths["candidate-verdict"].read_text(encoding="utf-8")),
            _load_jsonl(paths["reference-records"]),
            json.loads(paths["reference-verdict"].read_text(encoding="utf-8")),
            specs,
            args.max_overall_clean_drop,
            args.max_category_clean_drop,
        )
    except (OSError, json.JSONDecodeError, KeyError, ParityInputError) as err:
        print(f"REFUSED: {err}", file=sys.stderr)
        return 2

    scorecard = {
        "kind": SCORECARD_KIND,
        "scorecardId": args.scorecard_id or f"sc-{args.model_id}-fp8-bf16-parity-0001",
        "modelId": args.model_id,
        "generatedAt": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "generator": GENERATOR,
        "inputs": {
            name: {"file": paths[name].name, "sha256": _sha256(paths[name])}
            for name in sorted(paths)
        },
        **core,
        "note": (
            "Mechanical evidence only: the rung-03 signer judges ADR 0024 parity "
            "acceptance; this scorecard never PASSes a gate by itself."
        ),
    }
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(scorecard, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    assessment = scorecard["mechanicalAssessment"]
    print(
        f"scorecard {scorecard['scorecardId']} -> {out}: "
        f"overallCleanDrop={assessment['overallCleanDrop']} "
        f"withinThresholds={assessment['withinThresholds']} "
        f"regressions={len(scorecard['regressions'])}"
    )
    return 0 if assessment["withinThresholds"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
