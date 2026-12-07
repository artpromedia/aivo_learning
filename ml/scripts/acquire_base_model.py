"""Controlled base-model acquisition CLI (Secure Intake, Prompt 02).

Five modes, none of which grants adaptation approval:

  register-intent  Emit a candidate record from a spec file
                   (ml/acquisition-candidates/*.json) WITHOUT network:
                   approvalState "metadata_unverified", metadataVerified
                   false, no digests — registration records identity and
                   intent only.

  acquire          Run aivo_ml.acquisition.acquire() against a provider.
                   --revision is REQUIRED and must be an immutable full
                   40-hex commit sha; "main"/"master"/"latest", tags and
                   short shas are refused before any byte moves. Every
                   attempt writes a signed receipt (--allow-unsigned is a
                   recorded dev-only escape hatch). CC-29: the candidate is
                   resolved against the canonical registry by slug AND
                   modelRef AND repository name (any revision) — a rejected
                   record reached any of those ways refuses, an
                   UNREGISTERED candidate refuses, and a signed rejection
                   rung in an existing ml/approvals/<slug>/00-snapshot.json
                   refuses — all before a listing is requested.

  verify           Re-verify an existing snapshot directory OFFLINE:
                   recompute every sha256 from bytes against the sidecar
                   acquisition_manifest.json. No network at all.

  verify-offline   Load the snapshot in a subprocess with outbound
                   network DISABLED (socket stubbed + HF_HUB_OFFLINE).
                   PASS / FAIL / BLOCKED_REAL_ENV, honestly.

  approve          Apply ONE signed approval record (a dated, attributable
                   human decision from a JSON file) to a snapshot
                   document, advancing exactly one rung of the ladder —
                   or recording a terminal REJECTION. Acquisition itself
                   can never do this. CC-29: GOVERNED — the reviewer may
                   not be acquisition tooling, the acquiring operator, the
                   snapshot signer, or a reviewer who already signed
                   another rung of the same snapshot.

  CC-29 additions (all metadata / offline; none moves a weight byte):

  recheck-upstream Re-check a registry record against the CURRENT upstream
                   repository: HEAD vs pinned revision, listing with LFS
                   sha256 per weight shard, small metadata files hashed,
                   config/tokenizer/licence facts, index census, drift
                   against the record, cross-check against the acquired
                   snapshot. --write merges the block into the record.
  validate-registry Validate every committed record (closed architecture
                   and target-module allowlists, provenance, pairing,
                   no faked acquisition, no asserted licence).
  verify-ladder    Recompute the ladder state a snapshot document supports
                   (signatures, chain, distinct reviewers, self-approval,
                   rejection) and the bake-off / training admission.

Usage:
  python3 scripts/acquire_base_model.py register-intent --spec ml/acquisition-candidates/qwen3.5-9b-base.json [--out FILE]
  python3 scripts/acquire_base_model.py acquire --candidate FILE --revision <40-hex-sha> --cache-root DIR [--provider huggingface|localdir] [--local-root DIR] [--allow-unsigned] [--registry-dir DIR] [--approvals-dir DIR] [--operator ID]
  python3 scripts/acquire_base_model.py verify --cache-dir DIR [--max-total-bytes N]
  python3 scripts/acquire_base_model.py verify-offline --cache-dir DIR [--load-weights] [--full] [--out FILE]
  python3 scripts/acquire_base_model.py approve --snapshot FILE --record FILE --out FILE [--excluded-reviewer ID ...]
  python3 scripts/acquire_base_model.py recheck-upstream (--candidate FILE | --all) --out DIR [--write] [--registry-dir DIR] [--approvals-dir DIR] [--fixture FILE] [--now T]
  python3 scripts/acquire_base_model.py validate-registry [--registry-dir DIR] [--out FILE]
  python3 scripts/acquire_base_model.py verify-ladder --snapshot FILE [--registry-record FILE] [--out FILE]
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

ML_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.acquisition.approvals import (  # noqa: E402
    ApprovalRecord,
    ApprovalRefused,
    apply_approval_governed,
    verify_ladder,
)
from aivo_ml.acquisition.cache import verify_cache  # noqa: E402
from aivo_ml.acquisition.candidate_registry import (  # noqa: E402
    benchmark_admission,
    load_snapshot_document,
    resolve_registry_record,
    training_admission,
    validate_registry,
)
from aivo_ml.acquisition.offline_load import (  # noqa: E402
    verify_offline_load,
    verify_offline_load_full,
)
from aivo_ml.acquisition.policy import AcquisitionPolicy  # noqa: E402
from aivo_ml.acquisition.providers import HuggingFaceProvider, LocalDirProvider  # noqa: E402
from aivo_ml.acquisition.service import AcquisitionRefused, acquire  # noqa: E402
from aivo_ml.acquisition.upstream_recheck import (  # noqa: E402
    HttpsHubMetadataClient,
    StaticHubMetadataClient,
    recheck_block_for_record,
    recheck_candidate,
)
from aivo_ml.acquisition.video_layout import video_layout_for_record  # noqa: E402
from aivo_ml.receipts import keyring_from_env  # noqa: E402

CANDIDATES_DIR = ML_ROOT / "acquisition-candidates"
APPROVALS_DIR = ML_ROOT / "approvals"


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def cmd_register_intent(args: argparse.Namespace) -> int:
    spec = json.loads(Path(args.spec).read_text(encoding="utf-8"))
    slug = spec.get("candidateSlug") or Path(args.spec).stem
    candidate = {
        "candidateId": "cand-"
        + hashlib.sha256(f"{slug}\n{spec.get('modelRef', '')}".encode()).hexdigest()[:16],
        "modelRef": spec.get("modelRef"),
        "provider": spec.get("provider"),
        # Intent-only registration: NO revision exists yet and none is
        # invented. Acquisition later demands an explicit 40-hex sha.
        "immutableRevision": spec.get("revision"),
        "displayName": spec.get("displayName"),
        "architectureFamily": spec.get("architectureFamily"),
        "modelType": spec.get("modelType"),
        "trainingStage": spec.get("trainingStage"),
        "evaluationTrack": spec.get("evaluationTrack"),
        "parameterCountM": spec.get("parameterCountM"),
        "contextLength": spec.get("contextLength"),
        "tokenizerRef": spec.get("tokenizerRef"),
        "licenseIdentifier": spec.get("licenseIdentifier", "unverified"),
        "approvalState": "metadata_unverified",
        "metadataVerified": False,
        "registeredAt": _now(),
        "notes": spec.get("notes", []),
    }
    text = json.dumps(candidate, indent=2, sort_keys=True) + "\n"
    if args.out:
        Path(args.out).write_text(text, encoding="utf-8")
    else:
        sys.stdout.write(text)
    return 0


def cmd_acquire(args: argparse.Namespace) -> int:
    candidate = json.loads(Path(args.candidate).read_text(encoding="utf-8"))
    if args.provider == "localdir":
        if not args.local_root:
            print("--local-root is required with --provider localdir", file=sys.stderr)
            return 2
        provider = LocalDirProvider(Path(args.local_root))
    else:
        provider = HuggingFaceProvider()
    # CC-38: the 64 GiB default quota is a policy field; a larger snapshot
    # (the 35B-A3B bf16 listing is ~67 GiB) needs the operator to raise it
    # EXPLICITLY on the command line — the policy still validates the value
    # and the receipt records the policy that was in force.
    policy = (
        AcquisitionPolicy(max_total_bytes=args.max_total_bytes)
        if args.max_total_bytes is not None
        else AcquisitionPolicy()
    )
    policy_issues = policy.validate()
    if policy_issues:
        print(json.dumps({"outcome": "failed", "issues": policy_issues}, indent=2))
        return 2
    registry_dir = Path(args.registry_dir) if args.registry_dir else CANDIDATES_DIR
    approvals_dir = Path(args.approvals_dir) if args.approvals_dir else APPROVALS_DIR
    # CC-29: the record is resolved by slug AND modelRef AND repository across
    # EVERY committed record (a rejection reached under another slug, revision
    # or spelling still refuses); an unregistered candidate is refused; an
    # existing snapshot document with a signed rejection rung refuses too.
    # The refusals are handed to acquire() so the failed receipt is written
    # and no listing is ever requested.
    record, registry_issues = resolve_registry_record(candidate, registry_dir)
    prior_snapshot = (
        load_snapshot_document(str(record.get("candidateSlug")), approvals_dir)
        if record is not None and record.get("candidateSlug")
        else None
    )
    layout = video_layout_for_record(record)
    base_snapshot = None
    if layout is not None and layout.base_slug:
        base_snapshot = load_snapshot_document(layout.base_slug, approvals_dir)
    try:
        snapshot, _receipt = acquire(
            candidate,
            provider,
            policy,
            Path(args.cache_root),
            revision=args.revision,
            keyring=keyring_from_env(),
            allow_unsigned=args.allow_unsigned,
            registry_record=record,
            operator=args.operator,
            registry_issues=registry_issues,
            prior_snapshot=prior_snapshot,
            base_snapshot=base_snapshot,
        )
    except AcquisitionRefused as exc:
        print(json.dumps({"outcome": "failed", "issues": exc.issues}, indent=2))
        return 1
    print(json.dumps({"outcome": "completed", "snapshot": snapshot}, indent=2, sort_keys=True))
    return 0


def cmd_verify(args: argparse.Namespace) -> int:
    issues = verify_cache(
        Path(args.cache_dir),
        max_total_bytes=args.max_total_bytes,
    )
    if issues:
        print(json.dumps({"verified": False, "issues": issues}, indent=2))
        return 1
    print(json.dumps({"verified": True, "issues": []}))
    return 0


def cmd_verify_offline(args: argparse.Namespace) -> int:
    if args.full:
        doc = verify_offline_load_full(Path(args.cache_dir), load_weights=args.load_weights)
        outcome = doc["outcome"]
    else:
        result = verify_offline_load(Path(args.cache_dir), load_weights=args.load_weights)
        doc = result.to_dict()
        outcome = result.outcome
    if args.out:
        write_json(Path(args.out), doc)
    print(json.dumps(doc, indent=2, sort_keys=True))
    # BLOCKED_REAL_ENV is an honest non-answer, not a pass: exit non-zero
    # for anything but PASS so automation cannot mistake it for success.
    return 0 if outcome == "PASS" else 1


def cmd_approve(args: argparse.Namespace) -> int:
    snapshot = json.loads(Path(args.snapshot).read_text(encoding="utf-8"))
    raw = json.loads(Path(args.record).read_text(encoding="utf-8"))
    record = ApprovalRecord(
        snapshot_id=raw.get("snapshotId", ""),
        weights_digest=raw.get("weightsDigest", ""),
        from_state=raw.get("fromState", ""),
        to_state=raw.get("toState", ""),
        review_kind=raw.get("reviewKind", ""),
        reviewer=raw.get("reviewer", ""),
        decided_at=raw.get("decidedAt", ""),
        rationale=raw.get("rationale", ""),
        signature=raw.get("signature"),
    )
    try:
        # CC-29: the governed path — separation of duties is enforced here,
        # and a ladder assembled any other way is recomputed by every consumer.
        advanced = apply_approval_governed(
            snapshot, record, excluded_reviewers=args.excluded_reviewer or ()
        )
    except ApprovalRefused as exc:
        print(json.dumps({"approved": False, "issues": exc.issues}, indent=2))
        return 1
    Path(args.out).write_text(
        json.dumps(advanced, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    print(json.dumps({"approved": True, "approvalState": advanced["approvalState"]}))
    return 0


# ── CC-29 ─────────────────────────────────────────────────────────────


def _load_fixture_client(path: Path) -> StaticHubMetadataClient:
    """An offline replay client: {"info": {repo: doc}, "trees": {"repo@rev": [...]},
    "files": {"repo@rev:path": "<utf-8 text>"}}."""
    doc = json.loads(path.read_text(encoding="utf-8"))
    trees = {tuple(k.split("@", 1)): v for k, v in (doc.get("trees") or {}).items()}
    files = {}
    for key, text in (doc.get("files") or {}).items():
        repo_rev, _, file_path = key.partition(":")
        repo, _, rev = repo_rev.partition("@")
        files[(repo, rev, file_path)] = str(text).encode("utf-8")
    return StaticHubMetadataClient(doc.get("info") or {}, trees, files)  # type: ignore[arg-type]


def cmd_recheck_upstream(args: argparse.Namespace) -> int:
    registry_dir = Path(args.registry_dir) if args.registry_dir else CANDIDATES_DIR
    approvals_dir = Path(args.approvals_dir) if args.approvals_dir else APPROVALS_DIR
    if bool(args.candidate) == bool(args.all):
        print("exactly one of --candidate FILE or --all is required", file=sys.stderr)
        return 2
    paths = [Path(args.candidate)] if args.candidate else sorted(registry_dir.glob("*.json"))
    client = _load_fixture_client(Path(args.fixture)) if args.fixture else HttpsHubMetadataClient()
    now = (lambda: args.now) if args.now else _now
    summary: dict[str, Any] = {}
    worst = 0
    for path in paths:
        record = json.loads(path.read_text(encoding="utf-8"))
        slug = str(record.get("candidateSlug") or path.stem)
        snapshot = load_snapshot_document(slug, approvals_dir)
        result = recheck_candidate(record, client, now=now, snapshot=snapshot)
        output = Path(args.out)
        out = (
            output
            if args.candidate and output.suffix == ".json"
            else output / f"{slug}.recheck.json"
        )
        write_json(out, result)
        layout = video_layout_for_record(record)
        write_record = args.write and (layout is None or result["status"] == "PASS")
        if write_record:
            if layout is not None and record.get("revision") is None:
                record["revision"] = result["pinnedRevision"]
                record["revisionProvenance"] = {
                    "resolvedFrom": f"https://huggingface.co/api/models/{layout.repo}",
                    "resolvedAt": result["recheckedAtUtc"],
                    "method": "HEAD commit sha reported by the Hugging Face model API",
                }
            record["upstreamRecheck"] = recheck_block_for_record(result)
            path.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
        summary[slug] = {
            "status": result["status"],
            "pinnedRevisionIsHead": result.get("pinnedRevisionIsHead"),
            "weightFilesDigestPinned": result.get("weightFilesDigestPinned"),
            "issues": result["issues"],
            "driftFindings": result["driftFindings"],
            "out": str(out),
            "written": bool(write_record),
        }
        if result["status"] != "PASS":
            worst = 1
    print(
        json.dumps(
            {"command": "recheck-upstream", "weightsDownloaded": False, "candidates": summary},
            indent=2,
            sort_keys=True,
        )
    )
    return worst


def cmd_validate_registry(args: argparse.Namespace) -> int:
    report = validate_registry(Path(args.registry_dir) if args.registry_dir else CANDIDATES_DIR)
    if args.out:
        write_json(Path(args.out), report)
    print(json.dumps(report, indent=2, sort_keys=True))
    return 0 if report["valid"] else 1


def cmd_verify_ladder(args: argparse.Namespace) -> int:
    snapshot = json.loads(Path(args.snapshot).read_text(encoding="utf-8"))
    record = (
        json.loads(Path(args.registry_record).read_text(encoding="utf-8"))
        if args.registry_record
        else None
    )
    keyring = keyring_from_env()
    verdict = verify_ladder(snapshot, keyring)
    report = {
        "command": "verify-ladder",
        "snapshotId": snapshot.get("snapshotId"),
        "ladder": verdict.to_dict(),
        "bakeoffAdmission": benchmark_admission(record, snapshot, keyring).to_dict(),
        "trainingAdmission": training_admission(record, snapshot, keyring).to_dict(),
        "keyringPresent": keyring is not None,
    }
    if args.out:
        write_json(Path(args.out), report)
    print(json.dumps(report, indent=2, sort_keys=True))
    return 0 if not verdict.structural_issues and verdict.signature_verifiable else 1


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("register-intent")
    p.add_argument("--spec", required=True)
    p.add_argument("--out")
    p.set_defaults(fn=cmd_register_intent)

    p = sub.add_parser("acquire")
    p.add_argument("--candidate", required=True)
    p.add_argument("--revision", required=True)
    p.add_argument("--cache-root", required=True)
    p.add_argument("--provider", choices=("huggingface", "localdir"), default="huggingface")
    p.add_argument("--local-root")
    p.add_argument("--allow-unsigned", action="store_true")
    p.add_argument("--registry-dir")
    p.add_argument(
        "--approvals-dir",
        help="where ml/approvals/<slug>/00-snapshot.json lives (a signed rejection there refuses)",
    )
    p.add_argument(
        "--operator", help="the human running the acquisition (recorded; may never approve it)"
    )
    p.add_argument(
        "--max-total-bytes",
        type=int,
        default=None,
        help="raise the acquisition quota for this run (explicit, validated, recorded)",
    )
    p.set_defaults(fn=cmd_acquire)

    p = sub.add_parser("verify")
    p.add_argument("--cache-dir", required=True)
    p.add_argument("--max-total-bytes", type=int, default=None)
    p.set_defaults(fn=cmd_verify)

    p = sub.add_parser("verify-offline")
    p.add_argument("--cache-dir", required=True)
    p.add_argument("--load-weights", action="store_true")
    p.add_argument(
        "--full", action="store_true", help="structural + transformers loaders, one document"
    )
    p.add_argument("--out")
    p.set_defaults(fn=cmd_verify_offline)

    p = sub.add_parser("approve")
    p.add_argument("--snapshot", required=True)
    p.add_argument("--record", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--excluded-reviewer", action="append")
    p.set_defaults(fn=cmd_approve)

    p = sub.add_parser("recheck-upstream")
    p.add_argument("--candidate")
    p.add_argument("--all", action="store_true")
    p.add_argument("--out", required=True)
    p.add_argument(
        "--write", action="store_true", help="merge the upstreamRecheck block into the record"
    )
    p.add_argument("--registry-dir")
    p.add_argument("--approvals-dir")
    p.add_argument("--fixture", help="offline replay document instead of the live registry")
    p.add_argument("--now")
    p.set_defaults(fn=cmd_recheck_upstream)

    p = sub.add_parser("validate-registry")
    p.add_argument("--registry-dir")
    p.add_argument("--out")
    p.set_defaults(fn=cmd_validate_registry)

    p = sub.add_parser("verify-ladder")
    p.add_argument("--snapshot", required=True)
    p.add_argument("--registry-record")
    p.add_argument("--out")
    p.set_defaults(fn=cmd_verify_ladder)
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    return int(args.fn(args))


if __name__ == "__main__":
    raise SystemExit(main())
