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

Independent named re-review workflow (EP-15)
--------------------------------------------

Every ledger row has a review KIND. The 15 rows shipped on 2026-08-12
carry no ``kind`` field; they are reclassified ON READ as
``delegated_operator`` (the ledger file is append-only history and is
never rewritten). Three more kinds exist for real future runs:
``operator_ratification`` (a named human operator ratifies the delegated
approval, binding to the digest they saw), ``independent_sme`` (a named
subject-matter expert, with tutor/domain scope, verdict and notes), and
``legal_review``.

``ratify``
    Records an operator ratification. Refuses unless the named identity
    is a real one (non-empty, not the delegated pipeline pseudonym) and
    the ``--digest`` the human saw matches both the manifest and the
    actual file bytes.

``sme-review``
    Records an independent SME review. Refuses an identity that matches
    the delegated approver or any ratifier for that dataset —
    independent means independent.

``status``
    Per-manifest review posture: which kinds are present, which absent,
    and whether the posture is complete for PRODUCTION.

A manifest's posture is complete for PRODUCTION only when an
``operator_ratification`` AND an approving ``independent_sme`` (by an
identity DISTINCT from both the delegated approver and the ratifier)
exist for its current digest. The shipped delegated approvals alone cap
at shadow — this restates the manifests' own ``review_basis`` honestly
in code (:func:`review_posture_blockers`). Ledger rows are NEVER
fabricated: the repo ships with only the 15 delegated rows, and
ratification/SME rows can only come from real future runs.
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


# ── Review kinds + posture (EP-15) ────────────────────────────────────

REVIEW_KINDS: tuple[str, ...] = (
    "delegated_operator",       # the 15 shipped 2026-08-12 rows (kind-less on disk)
    "operator_ratification",    # named human operator ratifies, binding a digest
    "independent_sme",          # named SME, tutor/domain scope, verdict, notes
    "legal_review",             # counsel review of rights posture
)

DELEGATED_KIND = "delegated_operator"


def row_kind(row: dict[str, Any]) -> str:
    """A row's review kind, reclassifying on read: the shipped 2026-08-12
    rows predate the ``kind`` field and are delegated_operator by
    definition. The ledger file itself is never rewritten."""
    return str(row.get("kind") or DELEGATED_KIND)


def load_ledger(path: Path | None = None) -> list[dict[str, Any]]:
    path = LEDGER_PATH if path is None else path
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text().splitlines() if line.strip()]


def _ledger_rows(ledger: Path | list[dict[str, Any]]) -> list[dict[str, Any]]:
    return load_ledger(ledger) if isinstance(ledger, Path) else list(ledger)


def review_posture_blockers(
    manifest_name: str,
    ledger: Path | list[dict[str, Any]],
    artifact_digest: str | None = None,
) -> list[str]:
    """Issue-list validator: why this manifest's review posture is NOT
    complete for PRODUCTION. Empty list = complete.

    Complete requires, bound to the manifest's CURRENT artifact digest:
    an ``operator_ratification`` row AND an approving ``independent_sme``
    row whose identity is DISTINCT from both the delegated approver and
    every ratifier. Delegated approval alone caps at shadow — the
    manifests' own ``review_basis`` says so and this function enforces
    it. Fail-closed: rows binding a stale digest do not count.
    """
    if artifact_digest is None:
        artifact_digest = _load_manifest(manifest_name).get("artifact_digest")
    issues: list[str] = []
    rows = [r for r in _ledger_rows(ledger) if r.get("dataset") == manifest_name]
    if not rows:
        issues.append("no-review-of-any-kind")

    current: dict[str, list[dict[str, Any]]] = {kind: [] for kind in REVIEW_KINDS}
    for row in rows:
        kind = row_kind(row)
        if kind not in REVIEW_KINDS:
            issues.append(f"unknown-review-kind:{kind}")
            continue
        if row.get("artifact_digest") != artifact_digest:
            issues.append(
                f"{kind}-binds-stale-digest:"
                f"{str(row.get('artifact_digest'))[:12]}"
            )
            continue
        current[kind].append(row)

    delegated_ids = {str(r.get("reviewer")) for r in current[DELEGATED_KIND]}
    ratifier_ids = {str(r.get("reviewer")) for r in current["operator_ratification"]}

    if not current["operator_ratification"]:
        issues.append("missing-operator-ratification")

    independent_smes: list[dict[str, Any]] = []
    for row in current["independent_sme"]:
        reviewer = str(row.get("reviewer"))
        if reviewer in delegated_ids or reviewer in ratifier_ids:
            issues.append(f"independent-sme-identity-not-distinct:{reviewer}")
            continue
        if row.get("decision") == "rejected":
            issues.append(f"independent-sme-rejected:{reviewer}")
            continue
        independent_smes.append(row)
    if not independent_smes:
        issues.append("missing-independent-sme")

    if issues:
        issues.append("review-posture-incomplete:capped-at-shadow")
    return issues


def _verify_digest_binding(dataset: str, manifest: dict[str, Any], digest_seen: str) -> str | None:
    """A named review binds to bytes. Returns a refusal reason or None."""
    manifest_digest = manifest.get("artifact_digest")
    if not manifest_digest:
        return f"{dataset} has no artifact digest to bind the review to"
    if digest_seen != manifest_digest:
        return (f"{dataset} digest-seen mismatch — you reviewed {digest_seen[:12]}…, "
                f"the manifest binds {str(manifest_digest)[:12]}…")
    if dataset == SHARED_MIXTURE_NAME:
        member_digests = {}
        for tutor in TUTOR_KEYS:
            member = _load_manifest(f"{tutor}-agent")
            actual = _file_digest(DATA_DIR / f"{tutor}-agent.jsonl")
            if actual != member.get("artifact_digest"):
                return f"mixture member {tutor}-agent digest mismatch against file bytes"
            member_digests[tutor] = actual
        payload = "\n".join(f"{t}:{member_digests[t]}" for t in sorted(member_digests))
        if hashlib.sha256(payload.encode()).hexdigest() != manifest_digest:
            return "mixture digest no longer binds its members' digests"
        return None
    data_path = DATA_DIR / f"{dataset}.jsonl"
    if not data_path.exists():
        return f"{dataset} has no data file at {data_path}"
    actual = _file_digest(data_path)
    if actual != manifest_digest:
        return (f"{dataset} file bytes hash to {actual[:12]}…, not the manifest's "
                f"{str(manifest_digest)[:12]}… — rebuild or investigate first")
    return None


def cmd_ratify(args: argparse.Namespace) -> int:
    dataset = args.dataset
    if dataset not in TUTOR_AGENT_DATASET_NAMES:
        print(f"REFUSED: unknown dataset {dataset!r}")
        return 1
    operator = args.operator.strip()
    if not operator:
        print("REFUSED: --operator must be a named human identity; ratification "
              "exists to replace the delegated pseudonym, not repeat it.")
        return 1
    manifest = _load_manifest(dataset)
    rows = load_ledger()
    delegated_ids = {str(r.get("reviewer")) for r in rows
                     if r.get("dataset") == dataset and row_kind(r) == DELEGATED_KIND}
    if operator in delegated_ids:
        print(f"REFUSED: {operator!r} is the delegated pipeline identity for "
              f"{dataset}; a ratification must come from a named human.")
        return 1
    reason = _verify_digest_binding(dataset, manifest, args.digest)
    if reason:
        print(f"REFUSED: {reason}")
        return 1
    now = datetime.now(UTC)
    _append_ledger({
        "dataset": dataset,
        "kind": "operator_ratification",
        "reviewer": operator,
        "review_date": (args.date or now.date().isoformat()),
        "reviewed_at": now.isoformat(),
        "decision": "ratified",
        "artifact_digest": args.digest,
    })
    print(f"ratified {dataset} by {operator}: digest {args.digest[:12]}…, ledger row appended")
    return 0


def cmd_sme_review(args: argparse.Namespace) -> int:
    dataset = args.dataset
    if dataset not in TUTOR_AGENT_DATASET_NAMES:
        print(f"REFUSED: unknown dataset {dataset!r}")
        return 1
    reviewer = args.reviewer.strip()
    if not reviewer:
        print("REFUSED: --reviewer identity must be non-empty.")
        return 1
    if args.verdict not in ("approve", "reject"):
        print(f"REFUSED: unknown verdict {args.verdict!r}")
        return 1
    if not args.scope.strip():
        print("REFUSED: --scope must name the tutor/domain the SME actually reviewed.")
        return 1
    rows = load_ledger()
    prior_ids = {str(r.get("reviewer")) for r in rows
                 if r.get("dataset") == dataset
                 and row_kind(r) in (DELEGATED_KIND, "operator_ratification")}
    if reviewer in prior_ids:
        print(f"REFUSED: {reviewer!r} already approved or ratified {dataset}; "
              "an independent SME must be a DISTINCT identity.")
        return 1
    manifest = _load_manifest(dataset)
    digest = str(manifest.get("artifact_digest") or "")
    reason = _verify_digest_binding(dataset, manifest, digest)
    if reason:
        print(f"REFUSED: {reason}")
        return 1
    _append_ledger({
        "dataset": dataset,
        "kind": "independent_sme",
        "reviewer": reviewer,
        "scope": args.scope.strip(),
        "reviewed_at": datetime.now(UTC).isoformat(),
        "decision": "approved" if args.verdict == "approve" else "rejected",
        "notes": args.notes,
        "artifact_digest": digest,
    })
    print(f"recorded independent SME review of {dataset} by {reviewer} "
          f"({args.verdict}): ledger row appended")
    return 0


def cmd_status(args: argparse.Namespace) -> int:
    rows = load_ledger()
    for dataset in TUTOR_AGENT_DATASET_NAMES:
        manifest = _load_manifest(dataset)
        digest = manifest.get("artifact_digest")
        mine = [r for r in rows if r.get("dataset") == dataset]
        kinds_present = sorted({row_kind(r) for r in mine})
        kinds_absent = [k for k in REVIEW_KINDS if k not in kinds_present]
        blockers = review_posture_blockers(dataset, mine, artifact_digest=digest)
        posture = "COMPLETE-FOR-PRODUCTION" if not blockers else "capped-at-shadow"
        print(f"{dataset}: posture={posture}")
        print(f"    present: {', '.join(kinds_present) or '—'}")
        print(f"    absent:  {', '.join(kinds_absent) or '—'}")
        for blocker in blockers:
            print(f"    blocker: {blocker}")
    return 0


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
    p_ratify = sub.add_parser(
        "ratify", help="named human operator ratifies a delegated approval")
    p_ratify.add_argument("--dataset", required=True)
    p_ratify.add_argument("--operator", required=True,
                          help="named human operator identity (not the pipeline pseudonym)")
    p_ratify.add_argument("--digest", required=True,
                          help="the artifact digest the human actually reviewed")
    p_ratify.add_argument("--date", default=None,
                          help="ISO date the review was performed (default: today)")
    p_ratify.set_defaults(func=cmd_ratify)
    p_sme = sub.add_parser(
        "sme-review", help="record an independent subject-matter-expert review")
    p_sme.add_argument("--dataset", required=True)
    p_sme.add_argument("--reviewer", required=True,
                       help="named SME identity, distinct from approver and ratifier")
    p_sme.add_argument("--scope", required=True,
                       help="tutor/domain scope actually reviewed (e.g. 'nova: math 3-8')")
    p_sme.add_argument("--verdict", required=True, choices=("approve", "reject"))
    p_sme.add_argument("--notes", default="")
    p_sme.set_defaults(func=cmd_sme_review)
    p_status = sub.add_parser("status", help="per-manifest review posture")
    p_status.set_defaults(func=cmd_status)
    args = parser.parse_args(argv)
    return int(args.func(args))


if __name__ == "__main__":
    raise SystemExit(main())
