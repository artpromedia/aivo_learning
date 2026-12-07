#!/usr/bin/env python3
"""Baseline bake-off plan, legal-review requests and selection decision (CC-29).

    python3 ml/scripts/bakeoff_plan.py build   --out PLAN.json [--registry DIR] [--approvals DIR]
                                                [--runtime-pins FILE] [--item-banks FILE]
                                                [--evaluation-registry DIR] [--issued-by ID]
                                                [--plan-id ID] [--now T]
    python3 ml/scripts/bakeoff_plan.py sign    --plan PLAN.json --signer ID [--out FILE]
    python3 ml/scripts/bakeoff_plan.py verify  --plan PLAN.json --expected-digest sha256:<hex>
    python3 ml/scripts/bakeoff_plan.py legal-request --out DIR [--registry DIR] [--approvals DIR] [--now T]
    python3 ml/scripts/bakeoff_plan.py select  --plan PLAN.json --expected-digest sha256:<hex>
                                                --scorecards DIR --receipts DIR --out FILE [--now T]
    python3 ml/scripts/bakeoff_plan.py serving-record --plan PLAN.json --expected-digest sha256:<hex>
                                                --candidate SLUG --precision bf16 --out FILE [--now T]
    python3 ml/scripts/bakeoff_plan.py validate-suite
    python3 ml/scripts/bakeoff_plan.py capture-gpu-record --out FILE [--now T]     (Pod only)

Every command but ``capture-gpu-record`` is OFFLINE. ``capture-gpu-record``
runs ``nvidia-smi`` on the Pod and writes the GPU record every EXECUTED run
receipt binds; without a GPU it is BLOCKED_REAL_ENV (exit 2, nothing
written) — a GPU record is never typed in. ``build`` reads the canonical registry
(ml/acquisition-candidates), the signed snapshots (ml/approvals) and the
committed suite definition (ml/evals/bakeoff), admits candidates through
the ladder (separation of duties) and emits a digest-pinned plan whose
status is READY only with operator-supplied runtime pins, item-bank pins
resolved against the evaluation registry (``--item-banks``: kind,
itemSetDigest, registryId) and admitted candidates — otherwise
BLOCKED_REAL_ENV / HOLD with the exact reasons. ``serving-record`` writes,
from a verified plan, the exact approved vLLM argv/env for one (candidate,
precision) and its digest — the run script refuses any other serve, so a
receipt's precision is bound to what was launched, never typed in.
``sign`` needs AIVO_TRAINING_RECEIPT_KEY_V<N> in the environment and fails
closed without it (exit 2, nothing written). ``verify`` refuses a plan
whose expected digest was not handed in. ``select`` never approves: it is
HOLD with the exact missing evidence, or a selection PENDING two further
distinct signed rungs.

Exit codes: 0 = clean; 1 = the document says something is wrong (refused,
HOLD, FAIL); 2 = usage error or BLOCKED_REAL_ENV (no signing key).
"""

from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

ML_ROOT = Path(__file__).resolve().parents[1]
if str(ML_ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.acquisition.approvals import verify_ladder  # noqa: E402
from aivo_ml.acquisition.bakeoff_plan import (  # noqa: E402
    NVIDIA_SMI_QUERY,
    BakeoffRunReceipt,
    bakeoff_plan_digest,
    bakeoff_suite_issues,
    build_bakeoff_plan,
    execution_binding,
    gpu_record_from_nvidia_smi,
    load_bakeoff_suite,
    selection_decision,
    sign_bakeoff_plan,
    verify_bakeoff_plan,
)
from aivo_ml.acquisition.candidate_registry import (  # noqa: E402
    load_registry,
    load_snapshot_document,
)
from aivo_ml.acquisition.legal_review import build_legal_review_request  # noqa: E402
from aivo_ml.acquisition.receipts import SigningRequired  # noqa: E402
from aivo_ml.acquisition.video_layout import video_layout_for_record  # noqa: E402
from aivo_ml.evals.aivo_ali import CandidateScorecard, load_suite  # noqa: E402
from aivo_ml.evals.registry import EvaluationRegistry  # noqa: E402
from aivo_ml.receipts import keyring_from_env  # noqa: E402


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _emit(payload: Any) -> None:
    print(json.dumps(payload, indent=2, sort_keys=True))


def _write(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def _load_json(path: str) -> Any:
    return json.loads(Path(path).read_text(encoding="utf-8"))


def _registry(args: argparse.Namespace) -> tuple[dict[str, dict[str, Any]], list[str]]:
    return load_registry(Path(args.registry) if args.registry else None)


def _snapshots(records: dict[str, Any], args: argparse.Namespace) -> dict[str, Any]:
    root = Path(args.approvals) if args.approvals else None
    return {slug: load_snapshot_document(slug, root) for slug in records}


def cmd_validate_suite(args: argparse.Namespace) -> int:
    suite = load_bakeoff_suite()
    issues = bakeoff_suite_issues(suite, load_suite())
    _emit({"command": "validate-suite", "valid": not issues, "issues": issues})
    return 0 if not issues else 1


def cmd_build(args: argparse.Namespace) -> int:
    records, load_issues = _registry(args)
    if load_issues:
        _emit({"command": "build", "outcome": "refused", "issues": load_issues})
        return 1
    snapshots = _snapshots(records, args)
    pins = _load_json(args.runtime_pins) if args.runtime_pins else None
    banks = _load_json(args.item_banks) if args.item_banks else None
    if banks is not None and not isinstance(banks, list):
        _emit({"command": "build", "outcome": "refused", "issues": ["item-banks-not-a-list"]})
        return 1
    registry = (
        EvaluationRegistry.load(Path(args.evaluation_registry))
        if args.evaluation_registry
        else None
    )
    now = (lambda: args.now) if args.now else _now
    plan = build_bakeoff_plan(
        records,
        snapshots,
        load_bakeoff_suite(),
        load_suite(),
        pins,
        issued_by=args.issued_by,
        now=now,
        keyring=keyring_from_env(),
        plan_id=args.plan_id,
        item_bank_pins=banks,
        evaluation_registry=registry,
    )
    _write(Path(args.out), plan)
    _emit(
        {
            "command": "build",
            "out": args.out,
            "planId": plan["planId"],
            "status": plan["status"],
            "pinnedDigest": plan["pinnedDigest"],
            "statusReasons": plan["statusReasons"],
            "candidates": {c["candidateSlug"]: c["status"] for c in plan["candidates"]},
            "itemBanks": plan["itemBanks"],
            "signed": False,
        }
    )
    return 0 if plan["status"] == "READY" else 1


def cmd_serving_record(args: argparse.Namespace) -> int:
    """The exact approved serve for one (candidate, precision) of a VERIFIED
    plan, written for the run script to bind. Refused (exit 2, nothing
    written) unless the plan verifies, is READY and admits the candidate —
    a serving record for a plan that cannot back a live run is never made."""
    plan = _load_json(args.plan)
    binding, issues = execution_binding(
        plan,
        args.expected_digest,
        args.candidate,
        keyring_from_env(),
        live=True,
        suite=load_bakeoff_suite(),
    )
    if binding is None:
        _emit({"command": "serving-record", "outcome": "refused", "issues": issues})
        return 2
    serve = (binding.get("servingSpecs") or {}).get(args.precision)
    if serve is None:
        _emit(
            {
                "command": "serving-record",
                "outcome": "refused",
                "issues": [
                    f"precision-not-in-plan:{args.precision}: plan lists "
                    + ",".join(binding.get("precisionVariants") or [])
                ],
            }
        )
        return 2
    record = {
        "recordKind": "bakeoff-serving-record",
        "planId": binding["planId"],
        "planDigest": binding["planDigest"],
        "generatedAtUtc": args.now or _now(),
        **serve,
        "commandLine": " ".join(f"{k}={v}" for k, v in serve["env"].items())
        + " vllm serve "
        + " ".join(serve["argv"]),
    }
    _write(Path(args.out), record)
    _emit(
        {
            "command": "serving-record",
            "out": args.out,
            "candidateSlug": args.candidate,
            "precision": args.precision,
            "dtype": serve["dtype"],
            "quantization": serve["quantization"],
            "servingArgvDigest": serve["servingArgvDigest"],
            "commandLine": record["commandLine"],
        }
    )
    return 0


def cmd_sign(args: argparse.Namespace) -> int:
    plan = _load_json(args.plan)
    keyring = keyring_from_env()
    if keyring is None:
        _emit(
            {
                "command": "sign",
                "outcome": "BLOCKED_REAL_ENV",
                "issues": ["no AIVO_TRAINING_RECEIPT_KEY_V<N> in the environment; nothing written"],
            }
        )
        return 2
    try:
        signed = sign_bakeoff_plan(plan, args.signer, keyring)
    except (ValueError, SigningRequired) as exc:
        _emit({"command": "sign", "outcome": "refused", "issues": [str(exc)]})
        return 1
    out = Path(args.out) if args.out else Path(args.plan)
    _write(out, signed)
    _emit(
        {"command": "sign", "out": str(out), "pinnedDigest": signed["pinnedDigest"], "signed": True}
    )
    return 0


def cmd_verify(args: argparse.Namespace) -> int:
    plan = _load_json(args.plan)
    issues = verify_bakeoff_plan(
        plan, args.expected_digest, keyring_from_env(), load_bakeoff_suite()
    )
    _emit(
        {
            "command": "verify",
            "verified": not issues,
            "computedDigest": bakeoff_plan_digest(plan) if isinstance(plan, dict) else None,
            "expectedDigest": args.expected_digest,
            "issues": issues,
        }
    )
    return 0 if not issues else 1


def cmd_legal_request(args: argparse.Namespace) -> int:
    records, load_issues = _registry(args)
    if load_issues:
        _emit({"command": "legal-request", "outcome": "refused", "issues": load_issues})
        return 1
    video_review_required = sorted(
        slug for slug, record in records.items() if video_layout_for_record(record) is not None
    )
    text_records = {
        slug: record for slug, record in records.items() if slug not in video_review_required
    }
    snapshots = _snapshots(text_records, args)
    keyring = keyring_from_env()
    now = (lambda: args.now) if args.now else _now
    written: dict[str, Any] = {}
    for slug, record in sorted(text_records.items()):
        snapshot = snapshots.get(slug)
        ladder = verify_ladder(snapshot, keyring) if snapshot else None
        request = build_legal_review_request(
            record, record.get("upstreamRecheck"), snapshot, ladder, now
        )
        path = Path(args.out) / f"{slug}.legal-review-request.json"
        _write(path, request)
        written[slug] = {
            "path": str(path),
            "requestDigest": request["requestDigest"],
            "openFindings": request["openFindings"],
            "decision": request["decision"],
        }
    _emit(
        {
            "command": "legal-request",
            "requests": written,
            "videoReviewRequired": video_review_required,
            "decisionsRecorded": 0,
        }
    )
    return 0


def _load_scorecards(directory: str) -> list[CandidateScorecard]:
    cards: list[CandidateScorecard] = []
    for path in sorted(Path(directory).glob("*.json")):
        raw = _load_json(str(path))
        cards.append(
            CandidateScorecard(
                candidate_slug=str(raw.get("candidateSlug") or ""),
                training_stage=str(raw.get("trainingStage") or ""),
                evaluation_track=str(raw.get("evaluationTrack") or ""),
                precision=str(raw.get("precision") or ""),
                suite_version=str(raw.get("suiteVersion") or ""),
                executed=bool(raw.get("executed", False)),
                execution_evidence=str(raw.get("executionEvidence") or ""),
                category_results=dict(raw.get("categoryResults") or {}),
                image_items_executed=dict(raw.get("imageItemsExecuted") or {}),
                operational=dict(raw.get("operational") or {}),
                successful_response_rate=raw.get("successfulResponseRate"),
                cost_per_successful_response=raw.get("costPerSuccessfulResponse"),
            )
        )
    return cards


def _load_receipts(directory: str) -> list[BakeoffRunReceipt]:
    return [
        BakeoffRunReceipt.from_dict(_load_json(str(p)))
        for p in sorted(Path(directory).glob("*.json"))
    ]


def cmd_select(args: argparse.Namespace) -> int:
    plan = _load_json(args.plan)
    keyring = keyring_from_env()
    plan_issues = verify_bakeoff_plan(plan, args.expected_digest, keyring, load_bakeoff_suite())
    now = (lambda: args.now) if args.now else _now
    cards = _load_scorecards(args.scorecards) if args.scorecards else []
    receipts = _load_receipts(args.receipts) if args.receipts else []
    decision = selection_decision(plan, cards, load_suite(), receipts, keyring, now)
    if plan_issues:
        decision["holdReasons"] = [f"plan:{p}" for p in plan_issues] + decision["holdReasons"]
        decision["decision"] = "HOLD"
        decision["selectedCandidate"] = None
    _write(Path(args.out), decision)
    _emit(
        {
            "command": "select",
            "out": args.out,
            "decision": decision["decision"],
            "selectedCandidate": decision["selectedCandidate"],
            "holdReasons": decision["holdReasons"],
            "candidates": {
                slug: v["missingEvidence"] for slug, v in decision["candidates"].items()
            },
        }
    )
    return 0 if decision["decision"] == "SELECTED_FOR_SFT_PENDING_APPROVAL" else 1


def cmd_capture_gpu_record(args: argparse.Namespace) -> int:
    """The GPU record from nvidia-smi on THIS host; BLOCKED_REAL_ENV without one."""
    binary = shutil.which(NVIDIA_SMI_QUERY[0])
    if binary is None:
        _emit(
            {
                "command": "capture-gpu-record",
                "outcome": "BLOCKED_REAL_ENV",
                "issues": ["nvidia-smi not found: no GPU on this host; nothing written"],
                "query": list(NVIDIA_SMI_QUERY),
            }
        )
        return 2
    proc = subprocess.run(  # noqa: S603 — fixed argv, no shell
        [binary, *NVIDIA_SMI_QUERY[1:]], capture_output=True, text=True, check=False, timeout=60
    )
    if proc.returncode != 0:
        _emit(
            {
                "command": "capture-gpu-record",
                "outcome": "BLOCKED_REAL_ENV",
                "issues": [f"nvidia-smi exit {proc.returncode}: {proc.stderr.strip()[:300]}"],
            }
        )
        return 2
    try:
        record = gpu_record_from_nvidia_smi(proc.stdout, args.now or _now())
    except ValueError as exc:
        _emit({"command": "capture-gpu-record", "outcome": "refused", "issues": [str(exc)]})
        return 1
    _write(Path(args.out), record)
    _emit({"command": "capture-gpu-record", "out": args.out, "record": record})
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("validate-suite")
    p.set_defaults(fn=cmd_validate_suite)

    p = sub.add_parser("build")
    p.add_argument("--out", required=True)
    p.add_argument("--registry")
    p.add_argument("--approvals")
    p.add_argument("--runtime-pins")
    p.add_argument(
        "--item-banks",
        help="JSON list of {kind, itemSetDigest, registryId} pins resolved against the "
        "evaluation registry; without it the plan is BLOCKED_REAL_ENV",
    )
    p.add_argument("--evaluation-registry", help="evaluation registry dir (default: committed)")
    p.add_argument("--issued-by", default="ml/scripts/bakeoff_plan.py")
    p.add_argument("--plan-id")
    p.add_argument("--now")
    p.set_defaults(fn=cmd_build)

    p = sub.add_parser("sign")
    p.add_argument("--plan", required=True)
    p.add_argument("--signer", required=True)
    p.add_argument("--out")
    p.set_defaults(fn=cmd_sign)

    p = sub.add_parser("verify")
    p.add_argument("--plan", required=True)
    p.add_argument("--expected-digest", "--expected-plan-digest", dest="expected_digest")
    p.set_defaults(fn=cmd_verify)

    p = sub.add_parser("legal-request")
    p.add_argument("--out", required=True)
    p.add_argument("--registry")
    p.add_argument("--approvals")
    p.add_argument("--now")
    p.set_defaults(fn=cmd_legal_request)

    p = sub.add_parser("select")
    p.add_argument("--plan", required=True)
    p.add_argument("--expected-digest", "--expected-plan-digest", dest="expected_digest")
    p.add_argument("--scorecards")
    p.add_argument("--receipts")
    p.add_argument("--out", required=True)
    p.add_argument("--now")
    p.set_defaults(fn=cmd_select)

    p = sub.add_parser("capture-gpu-record")
    p.add_argument("--out", required=True)
    p.add_argument("--now")
    p.set_defaults(fn=cmd_capture_gpu_record)

    p = sub.add_parser("serving-record")
    p.add_argument("--plan", required=True)
    p.add_argument("--expected-digest", "--expected-plan-digest", dest="expected_digest")
    p.add_argument("--candidate", required=True)
    p.add_argument("--precision", default="bf16")
    p.add_argument("--out", required=True)
    p.add_argument("--now")
    p.set_defaults(fn=cmd_serving_record)
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    return int(args.fn(args))


if __name__ == "__main__":
    raise SystemExit(main())
