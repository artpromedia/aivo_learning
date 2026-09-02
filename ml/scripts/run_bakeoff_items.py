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

CC-29: a LIVE run (``--endpoint``) executes ONLY under a signed,
digest-pinned bake-off plan: ``--plan`` + ``--expected-plan-digest`` (the
digest handed to you out of band) + ``--candidate``. The plan must verify,
be READY, and list the candidate as ADMITTED (ladder at license_reviewed
with distinct signed reviewers, not rejected); otherwise the run is
refused (exit 2) before a single request. A dry run may bind to any listed
candidate and records the plan's blockers. The record carries
``planBinding`` and a signed :class:`BakeoffRunReceipt` is written beside
it (``--receipt-out``); ``EXECUTED`` is refused for committed seed items.

A LIVE run additionally requires, and refuses (exit 2) without: ``--items``
(a bank whose ``--item-bank-kind`` is selectable — ``private-holdout`` or
``public-benchmark``; the committed seed items never back a live run — AND
whose computed item-set digest is one the plan PINS under that kind),
``--precision`` listed for the candidate in the plan, ``--served-model-name``
equal to the candidate slug, ``--serving-record`` (written by
``bakeoff_plan.py serving-record``: the exact approved vLLM argv/env for this
candidate and precision; any other serve is refused — the precision is bound,
not labelled), ``--gpu-record`` (the JSON captured on the Pod by
``bakeoff_plan.py capture-gpu-record``, checked against the plan's pinned
``gpuProfile``) and ``--receipt-out``. Then, before the first item, the
endpoint's ``GET /v1/models`` must list the candidate (and its
``max_model_len`` must be the plan's) or the run is refused. These are the
exact fields ``BakeoffRunReceipt.validate`` demands of an EXECUTED receipt,
so a run that starts can always be received.

Operator, on the eval host with vLLM on loopback:

    python3 ml/scripts/run_bakeoff_items.py \
      --plan <plan.json> --expected-plan-digest sha256:<pinned> --candidate <slug> \
      --served-model-name <slug> --precision bf16 \
      --endpoint http://127.0.0.1:8000 \
      --items <private-holdout-bank.json> --item-bank-kind private-holdout \
      --serving-record <evidence>/serving-record-<slug>-bf16.json \
      --gpu-record <evidence>/gpu-record.json \
      --out <evidence>/execution-record.json --receipt-out <evidence>/run-receipt.json
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
import urllib.error
import urllib.request
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from aivo_ml.acquisition.bakeoff_plan import (
    SELECTABLE_ITEM_BANK_KINDS,
    BakeoffRunReceipt,
    execution_binding,
    gpu_record_issues,
    gpu_record_profile_issues,
    item_bank_digest,
    load_bakeoff_suite,
    serving_record_issues,
    write_run_receipt,
)
from aivo_ml.acquisition.receipts import SigningRequired
from aivo_ml.evals.harness import (
    execute_items,
    http_model_runner,
    load_seed_items,
)
from aivo_ml.receipts import keyring_from_env

RECORDED_BY = "ml/scripts/run_bakeoff_items.py"


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _digest(payload: Any) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--served-model-name", required=True)
    parser.add_argument("--endpoint", help="runtime base URL; omit for a dry run")
    parser.add_argument("--items", help="item file (default: committed seed items)")
    parser.add_argument("--out", required=True)
    parser.add_argument(
        "--plan", help="signed, digest-pinned bake-off plan (required with --endpoint)"
    )
    parser.add_argument("--expected-plan-digest", help="the plan digest handed to you out of band")
    parser.add_argument("--candidate", help="candidate slug in the plan")
    parser.add_argument("--precision", default="bf16")
    parser.add_argument("--item-bank-kind", default="synthetic-seed")
    parser.add_argument(
        "--gpu-record",
        help="GPU record JSON captured on the Pod (bakeoff_plan.py capture-gpu-record); "
        "required for a live run",
    )
    parser.add_argument(
        "--serving-record",
        help="serving record JSON written by bakeoff_plan.py serving-record for this "
        "candidate and precision; required for a live run (the precision is bound to it)",
    )
    parser.add_argument("--receipt-out", help="where to write the signed run receipt")
    parser.add_argument("--allow-unsigned", action="store_true")
    return parser


def _refuse(issues: list[str]) -> int:
    print(json.dumps({"outcome": "refused", "issues": issues}, indent=2))
    return 2


def _read_json(path: str, label: str, issues: list[str]) -> Any:
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        issues.append(f"{label}-unreadable:{exc.__class__.__name__}")
        return None


def _live_run_issues(args: argparse.Namespace, binding: dict[str, Any]) -> list[str]:
    """Everything a live run needs so that its EXECUTED receipt can validate;
    checked BEFORE any request so a run that starts can always be received."""
    issues: list[str] = []
    if not args.items:
        issues.append("live-run-without-items: the committed seed items never back a live run")
    if args.item_bank_kind not in SELECTABLE_ITEM_BANK_KINDS:
        issues.append(
            f"item-bank-kind-not-selectable:{args.item_bank_kind}: a live run needs one of "
            + ",".join(SELECTABLE_ITEM_BANK_KINDS)
        )
    if args.items:
        bank = _read_json(args.items, "items", issues)
        declared = bank.get("itemBankKind") if isinstance(bank, dict) else None
        if declared is not None and declared != args.item_bank_kind:
            issues.append(f"item-bank-kind-mismatch:file={declared}:flag={args.item_bank_kind}")
        if isinstance(bank, dict):
            # The bank's item set must be one the PLAN pins under this kind —
            # a relabelled seed bank (or any unpinned set) never backs a run.
            pinned = {
                str(p.get("itemSetDigest")): str(p.get("kind"))
                for p in binding.get("itemBanks") or []
            }
            digest = item_bank_digest([i for i in bank.get("items") or [] if isinstance(i, dict)])
            if digest not in pinned:
                issues.append(
                    f"item-bank-not-pinned-in-plan:{digest}: the plan pins "
                    f"{sorted(pinned) or 'no bank'}"
                )
            elif pinned[digest] != args.item_bank_kind:
                issues.append(
                    f"item-bank-kind-not-pinned-kind:{args.item_bank_kind}!={pinned[digest]}"
                )
    variants = list(binding.get("precisionVariants") or [])
    if args.precision not in variants:
        issues.append(f"precision-not-in-plan:{args.precision}: plan lists {','.join(variants)}")
    if args.served_model_name != args.candidate:
        issues.append(
            f"served-model-name-not-candidate:{args.served_model_name}!={args.candidate}: the "
            "execution record must name the candidate it exercised"
        )
    if not args.receipt_out:
        issues.append("live-run-without-receipt-out: a live run must leave a signed receipt")
    expected_serve = (binding.get("servingSpecs") or {}).get(args.precision)
    if not args.serving_record:
        issues.append(
            "live-run-without-serving-record: write it with bakeoff_plan.py serving-record — "
            "the served precision is bound to the plan's argv, never typed in"
        )
    elif expected_serve is not None:
        serving = _read_json(args.serving_record, "serving-record", issues)
        if serving is not None:
            issues.extend(
                serving_record_issues(serving, expected_serve, str(binding.get("planDigest")))
            )
    if not args.gpu_record:
        issues.append(
            "live-run-without-gpu-record: capture it with bakeoff_plan.py capture-gpu-record"
        )
    else:
        gpu = _read_json(args.gpu_record, "gpu-record", issues)
        if gpu is not None:
            issues.extend(gpu_record_issues(gpu))
            if not gpu_record_issues(gpu):
                issues.extend(gpu_record_profile_issues(gpu, binding.get("gpuProfile")))
    return issues


def probe_served_model(
    endpoint: str, candidate: str, expected_max_model_len: int | None, timeout: float = 30.0
) -> tuple[dict[str, Any] | None, list[str]]:
    """``GET /v1/models`` on the loopback runtime BEFORE the first item: the
    candidate must be served under its own name and the runtime's
    ``max_model_len`` (when reported) must be the plan's bound."""
    url = endpoint.rstrip("/") + "/v1/models"
    try:
        with urllib.request.urlopen(url, timeout=timeout) as resp:  # noqa: S310 — loopback
            body = json.loads(resp.read().decode("utf-8"))
    except (urllib.error.URLError, OSError, ValueError) as exc:
        return None, [f"served-model-probe-failed:{exc.__class__.__name__}"]
    models = body.get("data") if isinstance(body, dict) else None
    if not isinstance(models, list):
        return None, ["served-model-probe-failed:no-model-list"]
    served = next((m for m in models if isinstance(m, dict) and m.get("id") == candidate), None)
    if served is None:
        ids = sorted(str(m.get("id")) for m in models if isinstance(m, dict))
        return None, [f"served-model-not-candidate:{candidate}: endpoint serves {ids}"]
    reported = served.get("max_model_len")
    if (
        expected_max_model_len is not None
        and reported is not None
        and int(reported) != int(expected_max_model_len)
    ):
        return None, [f"served-max-model-len-not-plan:{reported}!={expected_max_model_len}"]
    return {"id": served.get("id"), "maxModelLen": reported}, []


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)

    started_at = _now()
    binding: dict[str, Any] | None = None
    gpu_record: dict[str, Any] = {}
    served_runtime: dict[str, Any] | None = None
    if args.endpoint and not args.plan:
        print(
            json.dumps(
                {
                    "outcome": "refused",
                    "issues": [
                        "live-run-without-plan: a real endpoint may only be exercised under a "
                        "signed, digest-pinned bake-off plan (--plan/--expected-plan-digest/--candidate)"
                    ],
                },
                indent=2,
            )
        )
        return 2
    if args.plan:
        if not args.candidate:
            print(
                json.dumps(
                    {"outcome": "refused", "issues": ["--candidate is required with --plan"]},
                    indent=2,
                )
            )
            return 2
        plan = json.loads(Path(args.plan).read_text(encoding="utf-8"))
        binding, issues = execution_binding(
            plan,
            args.expected_plan_digest,
            args.candidate,
            keyring_from_env(),
            live=bool(args.endpoint),
            suite=load_bakeoff_suite(),
        )
        if binding is None:
            return _refuse(issues)
        if args.endpoint:
            live_issues = _live_run_issues(args, binding)
            if live_issues:
                return _refuse(live_issues)
            gpu_record = json.loads(Path(args.gpu_record).read_text(encoding="utf-8"))
            serving = binding["servingSpecs"][args.precision]
            served_model, probe_issues = probe_served_model(
                args.endpoint, str(args.candidate), serving.get("maxModelLen")
            )
            if probe_issues:
                return _refuse(probe_issues)
            served_runtime = {
                "servingArgvDigest": serving["servingArgvDigest"],
                "dtype": serving["dtype"],
                "quantization": serving["quantization"],
                "servedWeightFormat": serving.get("servedWeightFormat"),
                "servingRecord": str(args.serving_record),
                "modelsEndpoint": served_model,
            }

    loaded = load_seed_items(Path(args.items) if args.items else None)
    if loaded["issues"]:
        print(json.dumps({"outcome": "refused", "issues": loaded["issues"]}, indent=2))
        return 2

    runner = http_model_runner(args.endpoint) if args.endpoint else None
    record = execute_items(
        loaded["items"], args.served_model_name, runner, item_bank_kind=args.item_bank_kind
    )
    doc = record.to_dict()
    if binding is not None:
        doc["planBinding"] = binding
    if served_runtime is not None:
        doc["servedRuntime"] = served_runtime
    Path(args.out).write_text(json.dumps(doc, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    summary: dict[str, Any] = {
        "outcome": record.outcome,
        "itemsExecuted": sum(record.items_executed.values()),
        "imageItemsExecuted": sum(record.image_items_executed.values()),
        "refused": len(record.refused_items),
        "out": args.out,
    }
    if binding is not None and args.receipt_out:
        finished_at = _now()
        issues_for_receipt: list[str] = []
        if not record.executed:
            issues_for_receipt.append("no-endpoint: dry run, nothing executed (BLOCKED_REAL_ENV)")
            if binding.get("planStatus") != "READY":
                issues_for_receipt.append(f"plan-status:{binding.get('planStatus')}")
        receipt = BakeoffRunReceipt(
            receipt_id="bake-"
            + hashlib.sha256(
                f"{binding['planDigest']}\n{args.candidate}\n{args.precision}\n{started_at}".encode()
            ).hexdigest()[:16],
            plan_id=str(binding["planId"]),
            plan_digest=str(binding["planDigest"]),
            candidate_slug=str(args.candidate),
            snapshot_id=str(binding.get("snapshotId") or ""),
            weights_digest=str(binding.get("weightsDigest") or ""),
            precision=args.precision,
            runtime_image_digest=binding.get("runtimeImageDigest"),
            execution_record_digest=_digest(doc) if record.executed else None,
            item_set_digest=record.item_set_digest or None,
            item_bank_kind=args.item_bank_kind,
            started_at=started_at,
            finished_at=finished_at,
            outcome="EXECUTED" if record.executed else "BLOCKED_REAL_ENV",
            gpu_record=gpu_record,
            issues=issues_for_receipt,
            recorded_by=RECORDED_BY,
            serving_argv_digest=(served_runtime or {}).get("servingArgvDigest"),
            served_dtype=(served_runtime or {}).get("dtype"),
            served_quantization=(served_runtime or {}).get("quantization"),
            gpu_profile=binding.get("gpuProfile") if record.executed else None,
        )
        try:
            notes = write_run_receipt(
                Path(args.receipt_out),
                receipt,
                RECORDED_BY,
                keyring_from_env(),
                args.allow_unsigned,
            )
        except SigningRequired:
            print(
                json.dumps(
                    {
                        "outcome": "refused",
                        "issues": [
                            "signing-unavailable: no AIVO_TRAINING_RECEIPT_KEY_V<N>; pass --allow-unsigned for a dev dry run"
                        ],
                    },
                    indent=2,
                )
            )
            return 2
        summary["receiptOut"] = args.receipt_out
        summary["receiptOutcome"] = receipt.outcome
        summary["receiptNotes"] = notes
    print(json.dumps(summary, indent=2, sort_keys=True))
    return 0 if record.executed else 1


if __name__ == "__main__":
    raise SystemExit(main())
