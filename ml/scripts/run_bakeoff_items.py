#!/usr/bin/env python3
"""Execute aivo_ali items against a runtime endpoint (bake-off step 1 of 2).

Step 1 (this script) EXECUTES items — text ones as plain chat, text+image
ones with the digest-pinned fixture embedded — and writes the execution
record: responses, per-category counts, and imageItemsExecuted, which is
what the evaluator's modality rule checks. Step 2 (grading against rubrics
by the educational reviewer) turns the record into category_results; this
script never grades, so it can never manufacture a pass.

Without --endpoint the record is an honest BLOCKED_REAL_ENV with zero
counts. Committed seed items prove the harness shape only — the suite
forbids selection on them; real held-out banks attach by digest.

Operator, on the eval host with vLLM on loopback:

    python3 ml/scripts/run_bakeoff_items.py \
      --served-model-name aivo-ali-candidate \
      --endpoint http://127.0.0.1:8000 \
      --out /tmp/execution-record.json
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from aivo_ml.evals.harness import (
    execute_items,
    http_model_runner,
    load_seed_items,
)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--served-model-name", required=True)
    parser.add_argument("--endpoint", help="runtime base URL; omit for a dry run")
    parser.add_argument("--items", help="item file (default: committed seed items)")
    parser.add_argument("--out", required=True)
    args = parser.parse_args(argv)

    loaded = load_seed_items(Path(args.items) if args.items else None)
    if loaded["issues"]:
        print(json.dumps({"outcome": "refused", "issues": loaded["issues"]}, indent=2))
        return 2

    runner = http_model_runner(args.endpoint) if args.endpoint else None
    record = execute_items(loaded["items"], args.served_model_name, runner)
    Path(args.out).write_text(
        json.dumps(record.to_dict(), indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    summary = {
        "outcome": record.outcome,
        "itemsExecuted": sum(record.items_executed.values()),
        "imageItemsExecuted": sum(record.image_items_executed.values()),
        "refused": len(record.refused_items),
        "out": args.out,
    }
    print(json.dumps(summary, indent=2, sort_keys=True))
    return 0 if record.executed else 1


if __name__ == "__main__":
    raise SystemExit(main())
