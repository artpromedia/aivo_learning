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
        chunk = digest[(k * 8) % 56:(k * 8) % 56 + 8]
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
        print(f"{dataset}: status={manifest.get('status')} review={state} "
              f"examples={manifest.get('example_count')} "
              f"digest={(manifest.get('artifact_digest') or '—')[:12]}")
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
        print(f"REFUSED: {dataset} artifact digest mismatch — manifest says "
              f"{manifest.get('artifact_digest')}, file bytes hash to {actual}. "
              "Rebuild or investigate before approving.")
        return 1

    # Stamp every example as approved; the approval covers the whole
    # digest-verified artifact, and per-example reviewerState must agree
    # with the manifest counts the coverage gate reads.
    examples = [json.loads(line) for line in data_path.read_text().splitlines()]
    for ex in examples:
        ex["reviewerState"] = "approved"
    lines = [json.dumps(ex, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
             for ex in examples]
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
    _append_ledger({
        "dataset": dataset,
        "artifact_digest": new_digest,
        "reviewer": reviewer,
        "reviewed_at": datetime.now(UTC).isoformat(),
        "decision": "approved",
        "sample_sha256": _sample_sha256(sample),
    })
    print(f"approved {dataset}: digest {new_digest[:12]}…, ledger row appended")
    return 0


def _approve_mixture(manifest: dict[str, Any], reviewer: str) -> int:
    member_digests: dict[str, str] = {}
    for tutor in TUTOR_KEYS:
        member = _load_manifest(f"{tutor}-agent")
        if member.get("human_review_state") != "approved":
            print(f"REFUSED: mixture requires every member approved; "
                  f"{tutor}-agent is {member.get('human_review_state')!r}")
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
    _append_ledger({
        "dataset": SHARED_MIXTURE_NAME,
        "artifact_digest": digest,
        "reviewer": reviewer,
        "reviewed_at": datetime.now(UTC).isoformat(),
        "decision": "approved",
        "sample_sha256": hashlib.sha256((payload + "\n").encode()).hexdigest(),
    })
    print(f"approved {SHARED_MIXTURE_NAME}: digest {digest[:12]}…, ledger row appended")
    return 0


def cmd_approve(args: argparse.Namespace) -> int:
    dataset = args.dataset
    if dataset not in TUTOR_AGENT_DATASET_NAMES:
        print(f"REFUSED: unknown dataset {dataset!r}")
        return 1
    reviewer = args.reviewer.strip()
    if not reviewer:
        print("REFUSED: --reviewer identity must be non-empty; approvals are "
              "attributable or they are nothing.")
        return 1
    manifest = _load_manifest(dataset)
    if manifest.get("human_review_state") == "approved":
        print(f"{dataset} is already approved; nothing to do.")
        return 0
    if manifest.get("status") not in ("built", "approved"):
        print(f"REFUSED: {dataset} status is {manifest.get('status')!r}; only built "
              "datasets can be approved.")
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


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    p_list = sub.add_parser("list", help="show manifests + deterministic review samples")
    p_list.add_argument("--samples", type=int, default=3)
    p_list.set_defaults(func=cmd_list)
    p_approve = sub.add_parser("approve", help="record a human approval")
    p_approve.add_argument("--dataset", required=True)
    p_approve.add_argument("--reviewer", required=True,
                           help="attributable reviewer identity recorded in the ledger")
    p_approve.set_defaults(func=cmd_approve)
    args = parser.parse_args(argv)
    return int(args.func(args))


if __name__ == "__main__":
    raise SystemExit(main())
