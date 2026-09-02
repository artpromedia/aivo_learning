#!/usr/bin/env python3
"""Human review queue for the tutor-agent datasets.

Two commands:

``list``
    Shows every manifest's review state plus, for pending datasets, a
    DETERMINISTIC sample of examples (indices derived from the artifact
    digest) so the human reviews the same slice anyone else would.

``approve --dataset X --reviewer "<identity>"``
    Records a human approval. Refuses unless every required report is clean
    AND the manifest's artifact digest matches the actual file bytes — an
    approval must bind to exactly the bytes that were reviewed. On success it
    stamps every example ``reviewerState: "approved"``, updates the manifest
    (human_review_state/approval_decision/status/counts/digest), and APPENDS
    a row to REVIEW_LEDGER.jsonl. The ledger is append-only history: rows are
    never rewritten, and ``reviewed_at`` is a real timestamp (the one place a
    wall clock is correct — it records when the human acted).

The mixture dataset has no file of its own; approving it requires all 14
member datasets to be approved first, verifies each member's digest against
its file bytes, and binds the mixture digest over the members' digests.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

ML_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML_DIR / "src"))

from aivo_ml.corpus.tutor_agent import (  # noqa: E402
    REQUIRED_REPORTS,
    SHARED_MIXTURE_NAME,
    TUTOR_AGENT_DATASET_NAMES,
    TUTOR_KEYS,
)

DATASET_DIR = ML_DIR / "datasets" / "tutor-agent"
DATA_DIR = DATASET_DIR / "data"
LEDGER_PATH = DATASET_DIR / "REVIEW_LEDGER.jsonl"


def _manifest_path(dataset: str) -> Path:
    return DATASET_DIR / f"{dataset}.manifest.json"


def _load_manifest(dataset: str) -> dict[str, Any]:
    path = _manifest_path(dataset)
    if not path.exists():
        raise SystemExit(f"no manifest for dataset {dataset!r} at {path}")
    return json.loads(path.read_text())


def _save_manifest(dataset: str, manifest: dict[str, Any]) -> None:
    _manifest_path(dataset).write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n")


def _file_digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _unclean_reports(manifest: dict[str, Any]) -> list[str]:
    reports = manifest.get("reports") or {}
    return [kind for kind in REQUIRED_REPORTS if reports.get(kind) not in ("clean", "resolved")]


def _sample_indices(digest: str, count: int, n: int) -> list[int]:
    """Deterministic sample positions derived from the artifact digest, so
    the sampled slice is bound to the exact bytes under review."""
    if count <= 0:
        return []
    out: list[int] = []
    for k in range(n * 3):  # oversample, then dedupe preserving order
        chunk = digest[(k * 8) % 56 : (k * 8) % 56 + 8]
        idx = int(chunk, 16) % count
        if idx not in out:
            out.append(idx)
        if len(out) >= n:
            break
    return out


def _sample_lines(dataset: str, digest: str, n: int) -> list[str]:
    lines = (DATA_DIR / f"{dataset}.jsonl").read_text().splitlines()
    return [lines[i] for i in _sample_indices(digest, len(lines), n)]


def _sample_sha256(sample: list[str]) -> str:
    return hashlib.sha256(("\n".join(sample) + "\n").encode()).hexdigest()


def cmd_list(args: argparse.Namespace) -> int:
    for dataset in TUTOR_AGENT_DATASET_NAMES:
        manifest = _load_manifest(dataset)
        state = manifest.get("human_review_state")
        print(
            f"{dataset}: status={manifest.get('status')} review={state} "
            f"examples={manifest.get('example_count')} "
            f"digest={(manifest.get('artifact_digest') or '—')[:12]}"
        )
        if state == "approved" or dataset == SHARED_MIXTURE_NAME:
            continue
        digest = manifest.get("artifact_digest")
        if not digest:
            print("    (no artifact digest — not yet built)")
            continue
        for line in _sample_lines(dataset, digest, args.samples):
            ex = json.loads(line)
            action = (ex.get("selectedAction") or {}).get("kind")
            tool = (ex.get("toolCall") or {}).get("toolId")
            target = f"action={action}" if action else f"tool={tool}"
            print(f"    sample {ex['exampleId']} [{ex['functioningLevel']}] {target}")
            print(f"      prompt: {ex['observation']['prompt'][:90]}")
            print(f"      learner: {ex['observation']['learnerResponse'][:70]}")
    return 0


def _append_ledger(row: dict[str, Any]) -> None:
    with LEDGER_PATH.open("a") as handle:
        handle.write(json.dumps(row, sort_keys=True) + "\n")


def _approve_tutor_dataset(dataset: str, manifest: dict[str, Any], reviewer: str) -> int:
    data_path = DATA_DIR / f"{dataset}.jsonl"
    if not data_path.exists():
        print(f"REFUSED: {dataset} has no data file at {data_path}")
        return 1
    actual = _file_digest(data_path)
    if actual != manifest.get("artifact_digest"):
        print(
            f"REFUSED: {dataset} artifact digest mismatch — manifest says "
            f"{manifest.get('artifact_digest')}, file bytes hash to {actual}. "
            "Rebuild or investigate before approving."
        )
        return 1

    # Stamp every example as approved; the approval covers the whole
    # digest-verified artifact, and per-example reviewerState must agree
    # with the manifest counts the coverage gate reads.
    examples = [json.loads(line) for line in data_path.read_text().splitlines()]
    for ex in examples:
        ex["reviewerState"] = "approved"
    lines = [
        json.dumps(ex, sort_keys=True, separators=(",", ":"), ensure_ascii=True) for ex in examples
    ]
    payload = "\n".join(lines) + "\n"
    data_path.write_text(payload)
    new_digest = hashlib.sha256(payload.encode()).hexdigest()

    manifest["counts"]["approved_examples"] = manifest["counts"]["examples"]
    manifest["human_review_state"] = "approved"
    manifest["approval_decision"] = "approved"
    manifest["status"] = "approved"
    manifest["artifact_digest"] = new_digest
    manifest["token_count"] = sum(len(line.split()) for line in lines)
    _save_manifest(dataset, manifest)

    sample = _sample_lines(dataset, new_digest, 5)
    _append_ledger(
        {
            "dataset": dataset,
            "artifact_digest": new_digest,
            "reviewer": reviewer,
            "reviewed_at": datetime.now(UTC).isoformat(),
            "decision": "approved",
            "sample_sha256": _sample_sha256(sample),
        }
    )
    print(f"approved {dataset}: digest {new_digest[:12]}…, ledger row appended")
    return 0


def _approve_mixture(manifest: dict[str, Any], reviewer: str) -> int:
    member_digests: dict[str, str] = {}
    for tutor in TUTOR_KEYS:
        member = _load_manifest(f"{tutor}-agent")
        if member.get("human_review_state") != "approved":
            print(
                f"REFUSED: mixture requires every member approved; "
                f"{tutor}-agent is {member.get('human_review_state')!r}"
            )
            return 1
        if _unclean_reports(member):
            print(f"REFUSED: member {tutor}-agent has unclean reports")
            return 1
        data_path = DATA_DIR / f"{tutor}-agent.jsonl"
        actual = _file_digest(data_path)
        if actual != member.get("artifact_digest"):
            print(f"REFUSED: member {tutor}-agent digest mismatch against file bytes")
            return 1
        member_digests[tutor] = actual

    payload = "\n".join(f"{t}:{member_digests[t]}" for t in sorted(member_digests))
    digest = hashlib.sha256(payload.encode()).hexdigest()
    manifest["counts"]["approved_examples"] = manifest["counts"]["examples"]
    manifest["human_review_state"] = "approved"
    manifest["approval_decision"] = "approved"
    manifest["status"] = "approved"
    manifest["artifact_digest"] = digest
    _save_manifest(SHARED_MIXTURE_NAME, manifest)

    # The mixture's reviewed "sample" is the member digest list itself —
    # the mixture owns no example bytes of its own.
    _append_ledger(
        {
            "dataset": SHARED_MIXTURE_NAME,
            "artifact_digest": digest,
            "reviewer": reviewer,
            "reviewed_at": datetime.now(UTC).isoformat(),
            "decision": "approved",
            "sample_sha256": hashlib.sha256((payload + "\n").encode()).hexdigest(),
        }
    )
    print(f"approved {SHARED_MIXTURE_NAME}: digest {digest[:12]}…, ledger row appended")
    return 0


def cmd_approve(args: argparse.Namespace) -> int:
    dataset = args.dataset
    if dataset not in TUTOR_AGENT_DATASET_NAMES:
        print(f"REFUSED: unknown dataset {dataset!r}")
        return 1
    reviewer = args.reviewer.strip()
    if not reviewer:
        print(
            "REFUSED: --reviewer identity must be non-empty; approvals are "
            "attributable or they are nothing."
        )
        return 1
    manifest = _load_manifest(dataset)
    if manifest.get("human_review_state") == "approved":
        print(f"{dataset} is already approved; nothing to do.")
        return 0
    if manifest.get("status") not in ("built", "approved"):
        print(
            f"REFUSED: {dataset} status is {manifest.get('status')!r}; only built "
            "datasets can be approved."
        )
        return 1
    unclean = _unclean_reports(manifest)
    if unclean:
        print(f"REFUSED: {dataset} has unclean reports: {', '.join(unclean)}")
        return 1
    if not manifest.get("artifact_digest"):
        print(f"REFUSED: {dataset} has no artifact digest to bind the approval to")
        return 1
    if dataset == SHARED_MIXTURE_NAME:
        return _approve_mixture(manifest, reviewer)
    return _approve_tutor_dataset(dataset, manifest, reviewer)


# ── SFT corpus item-level review (CC-27) ─────────────────────────────
# The pedagogy/SFT corpus is reviewed ITEM by ITEM by educators: every
# decision is a signed, digest-bound row in SFT_REVIEW_LEDGER.jsonl
# (aivo_ml.corpus.sft_corpus.review). Approving stamps nothing here — the
# next `scripts/build_sft_corpus.py build` applies the ledger and only
# then may an item become a release candidate.
#
# Approval is deliberately NOT a bulk affordance: `sft-approve` takes only
# explicitly named example ids, at most SFT_APPROVE_MAX_BATCH per invocation
# (override with --max-batch, still per named id). Rejection may be bulk
# (`sft-reject --all-pending`): refusing everything is the safe direction.

SFT_OUT_DIR = ML_DIR / "build" / "sft-corpus"
SFT_APPROVE_MAX_BATCH = 25


def _sft_verified_path(out: Path) -> Path:
    from aivo_ml.corpus.sft_corpus.review import DATASET_NAME

    return out / f"{DATASET_NAME}.verified.jsonl"


def _sft_load_items(out: Path) -> dict[str, dict[str, Any]]:
    path = _sft_verified_path(out)
    if not path.exists():
        raise SystemExit(f"no verified SFT corpus at {path}; run scripts/build_sft_corpus.py build")
    items: dict[str, dict[str, Any]] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.strip():
            item = json.loads(line)
            items[str(item["exampleId"])] = item
    return items


def cmd_sft_list(args: argparse.Namespace) -> int:
    from aivo_ml.corpus.sft_corpus.example_contract import example_digest

    out = Path(args.out)
    items = _sft_load_items(out)
    pending = [it for it in items.values() if it["reviewer"]["state"] == "pending"]
    states: dict[str, int] = {}
    for it in items.values():
        states[it["reviewer"]["state"]] = states.get(it["reviewer"]["state"], 0) + 1
    print(f"SFT corpus: {len(items)} verified item(s); review states {states}")
    digest = _file_digest(_sft_verified_path(out))
    for idx in _sample_indices(digest, len(pending), args.samples):
        it = pending[idx]
        print(
            f"  {it['exampleId']} [{it['tutorKey']}/{it['gradeBand']}/{it['functioningLevel']}]"
            f" {it['interactionType']} digest={example_digest(it)[7:19]}"
        )
        print(f"    task: {it['observation']['taskPrompt'][:90]}")
        print(f"    response: {it['selected']['responseText'][:110]!r}")
    return 0


def _sft_decide(args: argparse.Namespace, decision: str) -> int:
    from aivo_ml.corpus.sft_corpus.review import LEDGER_FILENAME, ReviewRefused, record_decision
    from aivo_ml.receipts import keyring_from_env

    out = Path(args.out)
    items = _sft_load_items(out)
    if args.example_id:
        chosen = [items[i] for i in args.example_id if i in items]
        missing = [i for i in args.example_id if i not in items]
        if missing:
            print(f"REFUSED: unknown example id(s): {', '.join(missing)}")
            return 1
    elif getattr(args, "all_pending", False):
        chosen = [it for it in items.values() if it["reviewer"]["state"] == "pending"]
    else:
        hint = "or pass --all-pending" if decision == "rejected" else "(one per item reviewed)"
        print(f"REFUSED: name --example-id … {hint}")
        return 1
    if not chosen:
        print("nothing to decide")
        return 0
    max_batch = getattr(args, "max_batch", None)
    if decision == "approved" and max_batch is not None and len(chosen) > max_batch:
        print(
            f"REFUSED: {len(chosen)} approvals in one invocation exceeds --max-batch {max_batch}; "
            "approval is a per-item review, not a bulk stamp. Name fewer ids per run."
        )
        return 1
    ledger = Path(args.ledger) if args.ledger else out / LEDGER_FILENAME
    keyring = keyring_from_env()
    if keyring is None and not args.allow_unsigned_dev:
        print(
            "REFUSED: no AIVO_TRAINING_RECEIPT_KEY_V<N> configured; review decisions are signed. "
            "(--allow-unsigned-dev records unsigned rows the build will IGNORE.)"
        )
        return 1
    written = 0
    for item in chosen:
        try:
            record_decision(
                ledger,
                item,
                decision,
                args.role,
                args.reviewer,
                args.notes,
                keyring,
                allow_unsigned=args.allow_unsigned_dev,
            )
        except ReviewRefused as refused:
            print(f"REFUSED {item['exampleId']}: {'; '.join(refused.issues)}")
            return 1
        written += 1
    print(
        f"{decision}: {written} decision row(s) appended to {ledger}; "
        "re-run scripts/build_sft_corpus.py build to apply them"
    )
    return 0


def cmd_sft_approve(args: argparse.Namespace) -> int:
    return _sft_decide(args, "approved")


def cmd_sft_reject(args: argparse.Namespace) -> int:
    return _sft_decide(args, "rejected")


def _add_sft_decision_args(parser: argparse.ArgumentParser, decision: str) -> None:
    parser.add_argument("--out", default=str(SFT_OUT_DIR))
    parser.add_argument("--ledger", default=None)
    parser.add_argument("--example-id", action="append", default=[])
    if decision == "rejected":
        parser.add_argument("--all-pending", action="store_true")
    else:
        parser.add_argument(
            "--max-batch",
            type=int,
            default=SFT_APPROVE_MAX_BATCH,
            help="most approvals one invocation may record (each still a named id)",
        )
    parser.add_argument(
        "--role",
        required=True,
        help="educator | curriculum_sme | child_safety_reviewer | accessibility_specialist",
    )
    parser.add_argument(
        "--reviewer", required=True, help="pseudonymous reviewer reference recorded in the ledger"
    )
    parser.add_argument("--notes", default=None)
    parser.add_argument("--allow-unsigned-dev", action="store_true")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    p_list = sub.add_parser("list", help="show manifests + deterministic review samples")
    p_list.add_argument("--samples", type=int, default=3)
    p_list.set_defaults(func=cmd_list)
    p_approve = sub.add_parser("approve", help="record a human approval")
    p_approve.add_argument("--dataset", required=True)
    p_approve.add_argument(
        "--reviewer", required=True, help="attributable reviewer identity recorded in the ledger"
    )
    p_approve.set_defaults(func=cmd_approve)
    p_sft_list = sub.add_parser("sft-list", help="SFT corpus: pending items (deterministic sample)")
    p_sft_list.add_argument("--out", default=str(SFT_OUT_DIR))
    p_sft_list.add_argument("--samples", type=int, default=5)
    p_sft_list.set_defaults(func=cmd_sft_list)
    p_sft_approve = sub.add_parser(
        "sft-approve", help="SFT corpus: record signed approvals for NAMED items only"
    )
    _add_sft_decision_args(p_sft_approve, "approved")
    p_sft_approve.set_defaults(func=cmd_sft_approve)
    p_sft_reject = sub.add_parser("sft-reject", help="SFT corpus: record signed rejections")
    _add_sft_decision_args(p_sft_reject, "rejected")
    p_sft_reject.set_defaults(func=cmd_sft_reject)
    args = parser.parse_args(argv)
    return int(args.func(args))


if __name__ == "__main__":
    raise SystemExit(main())
