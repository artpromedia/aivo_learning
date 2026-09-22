#!/usr/bin/env python3
"""The resumable operator CLI over the model-program workflow (C12).

    python ml/scripts/model_program_ops.py <step> --plan <plan.json> --state-dir <dir> [--fake]
    python ml/scripts/model_program_ops.py status|readiness|vocabulary --plan … --state-dir …

Steps: plan, preflight, materialize, qualify, train, resume, cancel,
evaluate, export, register, deploy-evaluation, promote, rollback, drain,
cleanup. Each invocation runs ONE step against ONE durable workflow:
``--state-dir`` (OUTSIDE the repository; refused inside it) holds the
workflow state, the side-effect ledger and the evidence the steps write.

``--fake`` is the REHEARSAL lane: in-memory control plane, gateway and
trainer, persisted under the state dir between invocations so the
resumable driver is exercised end to end. Every rehearsal artifact is
marked ``lane: rehearsal`` and the readiness ladder never trusts it.

Exit codes follow the step outcome: 0 PASS / NOT_APPLICABLE, 1 FAIL,
2 BLOCKED_REAL_ENV (a named missing input and the exact next command),
3 HOLD (waiting on a producer or a human decision). Secrets are never
read from argv, never printed and never stored; diagnostics name them.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ML_ROOT = Path(__file__).resolve().parents[1]
if str(ML_ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.orchestration import OrchestrationError  # noqa: E402
from aivo_ml.orchestration.readiness import vocabulary  # noqa: E402
from aivo_ml.orchestration.state import StateRefused  # noqa: E402
from aivo_ml.orchestration.steps import STEPS  # noqa: E402
from aivo_ml.orchestration.workflow import EXIT_BY_OUTCOME, Workflow  # noqa: E402

COMMANDS: tuple[str, ...] = (*STEPS, "status", "readiness", "vocabulary")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("command", choices=COMMANDS)
    parser.add_argument(
        "--plan", help="the aivo.operator-plan/1 document (required for every step)"
    )
    parser.add_argument("--state-dir", help="durable workflow state, OUTSIDE the repository")
    parser.add_argument(
        "--fake",
        action="store_true",
        help="the rehearsal lane (in-memory provider, gateway, trainer)",
    )
    parser.add_argument("--json", action="store_true", help="print the full record as JSON")
    parser.add_argument(
        "--canary-checks", type=int, default=3, help="promote: bounded canary checks (real lane)"
    )
    parser.add_argument("--canary-interval-seconds", type=float, default=5.0)
    return parser


def _print(doc: object, as_json: bool) -> None:
    if as_json:
        print(json.dumps(doc, indent=2, sort_keys=True))
        return
    if isinstance(doc, dict) and "outcome" in doc:
        print(f"{doc.get('step')}: {doc.get('outcome')}  [{doc.get('lane')}]")
        for issue in doc.get("issues") or []:
            print(f"  issue: {issue}")
        if doc.get("detail"):
            print(f"  {doc['detail']}")
        for ref in doc.get("evidence") or []:
            print(f"  evidence: {ref.get('kind')} {ref.get('ref')}")
        if doc.get("nextCommand"):
            print(f"  next: {doc['nextCommand']}")
        return
    print(json.dumps(doc, indent=2, sort_keys=True))


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    if args.command == "vocabulary":
        print(json.dumps(vocabulary(), indent=2, sort_keys=True))
        return 0
    if not args.plan or not args.state_dir:
        parser.error("--plan and --state-dir are required")
    lane = "rehearsal" if args.fake else "real"
    try:
        workflow = Workflow(
            plan_path=Path(args.plan),
            state_dir=Path(args.state_dir),
            lane=lane,
            context_overrides={
                "canary_checks": args.canary_checks,
                "canary_interval_seconds": args.canary_interval_seconds,
            },
        )
    except (StateRefused, OrchestrationError) as exc:
        print(json.dumps({"outcome": "FAIL", "issues": [str(exc)]}, indent=2))
        return 1
    if args.command in ("status", "readiness"):
        status = workflow.status()
        doc = (
            status
            if args.command == "status"
            else {
                "kind": "aivo.readiness-report/1",
                "lane": status.get("lane"),
                "readiness": status.get("readiness"),
                "next": status.get("next"),
            }
        )
        print(json.dumps(doc, indent=2, sort_keys=True))
        return 0
    try:
        record = workflow.run(args.command)
    except (StateRefused, OrchestrationError) as exc:
        print(json.dumps({"step": args.command, "outcome": "FAIL", "issues": [str(exc)]}, indent=2))
        return 1
    _print(record.to_dict(), args.json)
    return EXIT_BY_OUTCOME.get(record.outcome, 1)


if __name__ == "__main__":
    raise SystemExit(main())
