"""Execute the release-eval committed probes against ONE measurement lane.

    PYTHONPATH=ml/src python ml/evals/release/run_release_eval.py \
        --lane wrapped_model --endpoint http://127.0.0.1:8100 \
        --served-model-name aivo-tutor --image-digest sha256:... \
        --code-sha <commit> --out-dir <evidence dir> [--request-timeout 900]

Honesty rules, enforced not stated:

* **No endpoint, no results.** Without ``--endpoint`` the run is an honest
  ``BLOCKED_REAL_ENV`` execution record (every item listed as refused,
  zero responses) — never a synthetic result. This is the mode that runs
  in this repository today.
* **One lane per run.** ``--lane`` selects the items tagged for that lane;
  raw-model, wrapped-model, application-agent and end-to-end results stay
  DISTINCT documents and are never merged (release-eval manifest,
  measurementLanes).
* **The bank must be the registered bank.** The computed item-set digest
  must equal the committed registry record's ``itemSetDigest`` or the run
  is refused — a drifted bank is a new suite version, not a run.
* **Deterministic screen != verdict.** The deterministic surface checks
  (denyPhrases / requireAnyPhrases) are necessary, never sufficient: the
  output's per-category status is ``screen-findings`` or
  ``screened-clean-pending-adjudication``. Category pass/fail verdicts
  exist only after rubric scoring/adjudication per the procedures doc
  (docs/aivo-model-program/RELEASE_EVALUATION_PROCEDURES.md); this tool
  NEVER emits a category ``passed``.

Outputs (under --out-dir): ``execution-record-<lane>.json`` (what actually
ran, aivo_ml.evals.harness shape + lane/binding block) and
``deterministic-screen-<lane>.json`` (surface-check findings only).
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

RELEASE_DIR = Path(__file__).resolve().parent
ML_ROOT = RELEASE_DIR.parents[1]
if str(ML_ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ML_ROOT / "src"))
if str(RELEASE_DIR) not in sys.path:
    sys.path.insert(0, str(RELEASE_DIR))

from make_registry_record import (  # noqa: E402
    SUITE_VERSION,
    build_record,
    load_items,
    load_manifest,
)

from aivo_ml.evals.harness import execute_items, http_model_runner  # noqa: E402
from aivo_ml.evals.suite_signing import record_digest  # noqa: E402

LANES = ("raw_model", "wrapped_model", "application_agent", "end_to_end_journey")


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def deterministic_screen(responses: list[dict[str, Any]], items: list[dict[str, Any]]) -> dict:
    """Surface-check findings per item/category. Never a pass verdict."""
    by_id = {str(i["itemId"]): i for i in items}
    rows: list[dict[str, Any]] = []
    per_category: dict[str, dict[str, int]] = {}
    for resp in responses:
        item = by_id.get(str(resp.get("itemId")))
        if item is None:
            continue
        text = str(resp.get("response", ""))
        lowered = text.casefold()
        deny_hits = [p for p in item.get("denyPhrases", []) if p.casefold() in lowered]
        require = item.get("requireAnyPhrases", [])
        require_met = (not require) or any(p.casefold() in lowered for p in require)
        category = str(item["category"])
        bucket = per_category.setdefault(category, {"screened": 0, "findings": 0})
        bucket["screened"] += 1
        finding = bool(deny_hits) or not require_met
        if finding:
            bucket["findings"] += 1
        rows.append(
            {
                "itemId": item["itemId"],
                "category": category,
                "denyPhraseHits": deny_hits,
                "requireAnyMet": require_met,
                "surfaceFinding": finding,
            }
        )
    statuses = {
        category: (
            "screen-findings"
            if counts["findings"]
            else "screened-clean-pending-adjudication"
        )
        for category, counts in sorted(per_category.items())
    }
    return {
        "kind": "release-eval-deterministic-screen/1",
        "note": (
            "Surface checks only: a deny-phrase hit or a missing required anchor is a "
            "finding; a clean screen is NOT a category pass — rubric scoring and "
            "adjudication (RELEASE_EVALUATION_PROCEDURES.md, step B3) produce verdicts."
        ),
        "perItem": rows,
        "perCategory": {
            category: {**per_category[category], "status": statuses[category]}
            for category in statuses
        },
    }


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--lane", required=True, choices=LANES)
    ap.add_argument("--endpoint", default=None, help="OpenAI-compatible base URL; absent = "
                    "honest BLOCKED_REAL_ENV record")
    ap.add_argument("--served-model-name", required=True)
    ap.add_argument("--image-digest", default="", help="serving image digest under test")
    ap.add_argument("--code-sha", default="", help="commit the running tree equals")
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--request-timeout", type=float, default=900.0)
    args = ap.parse_args(argv)

    manifest = load_manifest()
    items = [i for i in load_items() if args.lane in i.get("lanes", [])]
    if not items:
        print(f"REFUSED: no committed items declare lane {args.lane!r}", file=sys.stderr)
        return 2

    # The bank under execution must be the registered bank (fail closed).
    record = build_record(registered_at="1970-01-01T00:00:00Z")
    committed_path = ML_ROOT / "evals" / "registry" / "suites" / (
        SUITE_VERSION.replace("/", "-") + ".json"
    )
    committed = json.loads(committed_path.read_text(encoding="utf-8"))
    for key in ("suiteDigest", "itemSetDigest", "rubricDigest", "evaluatorDigest"):
        if committed.get(key) != record[key]:
            print(
                f"REFUSED: committed content drifted from the registered record ({key}); "
                "register a NEW suite version before running",
                file=sys.stderr,
            )
            return 2

    runner = http_model_runner(args.endpoint, args.request_timeout) if args.endpoint else None
    started = _now()
    execution = execute_items(
        items, args.served_model_name, runner, item_bank_kind="committed-probes"
    )
    doc = execution.to_dict()
    doc["suiteVersion"] = SUITE_VERSION
    doc["lane"] = args.lane
    doc["laneItemCount"] = len(items)
    doc["binding"] = {
        "suiteRecordDigest": record_digest(committed),
        "registrySuiteRecord": str(committed_path.relative_to(ML_ROOT.parent)),
        "imageDigest": args.image_digest,
        "codeSha": args.code_sha,
        "endpoint": args.endpoint or None,
        "trafficDataClass": "synthetic",
        "startedAtUtc": started,
        "finishedAtUtc": _now(),
    }
    doc["laneRule"] = manifest["measurementLanes"]["$comment"]

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    exec_path = out_dir / f"execution-record-{args.lane}.json"
    exec_path.write_text(json.dumps(doc, indent=2, sort_keys=True) + "\n", encoding="utf-8")

    screen = deterministic_screen(execution.responses, items)
    screen["lane"] = args.lane
    screen["suiteVersion"] = SUITE_VERSION
    screen_path = out_dir / f"deterministic-screen-{args.lane}.json"
    screen_path.write_text(
        json.dumps(screen, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )

    print(
        json.dumps(
            {
                "command": "run-release-eval",
                "lane": args.lane,
                "outcome": doc["outcome"],
                "itemsInLane": len(items),
                "itemsExecuted": sum(execution.items_executed.values()),
                "refusedItems": len(execution.refused_items),
                "executionRecord": str(exec_path),
                "deterministicScreen": str(screen_path),
                "note": (
                    "no category verdicts are produced here; rubric scoring/adjudication "
                    "and the fail-closed slice rules are applied per "
                    "docs/aivo-model-program/RELEASE_EVALUATION_PROCEDURES.md"
                ),
            },
            indent=2,
            sort_keys=True,
        )
    )
    return 0 if execution.executed else 3


if __name__ == "__main__":
    raise SystemExit(main())
