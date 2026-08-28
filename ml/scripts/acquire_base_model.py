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
                   recorded dev-only escape hatch).

  verify           Re-verify an existing snapshot directory OFFLINE:
                   recompute every sha256 from bytes against the sidecar
                   acquisition_manifest.json. No network at all.

  verify-offline   Load the snapshot in a subprocess with outbound
                   network DISABLED (socket stubbed + HF_HUB_OFFLINE).
                   PASS / FAIL / BLOCKED_REAL_ENV, honestly.

  approve          Apply ONE signed approval record (a dated, attributable
                   human decision from a JSON file) to a snapshot
                   document, advancing exactly one rung of the ladder.
                   Acquisition itself can never do this.

Usage:
  python3 scripts/acquire_base_model.py register-intent --spec ml/acquisition-candidates/qwen3.5-9b-base.json [--out FILE]
  python3 scripts/acquire_base_model.py acquire --candidate FILE --revision <40-hex-sha> --cache-root DIR [--provider huggingface|localdir] [--local-root DIR] [--allow-unsigned]
  python3 scripts/acquire_base_model.py verify --cache-dir DIR [--max-total-bytes N]
  python3 scripts/acquire_base_model.py verify-offline --cache-dir DIR [--load-weights]
  python3 scripts/acquire_base_model.py approve --snapshot FILE --record FILE --out FILE
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from datetime import UTC, datetime
from pathlib import Path

ML_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.acquisition.approvals import (  # noqa: E402
    ApprovalRecord,
    ApprovalRefused,
    apply_approval,
)
from aivo_ml.acquisition.cache import verify_cache  # noqa: E402
from aivo_ml.acquisition.offline_load import verify_offline_load  # noqa: E402
from aivo_ml.acquisition.policy import AcquisitionPolicy  # noqa: E402
from aivo_ml.acquisition.providers import HuggingFaceProvider, LocalDirProvider  # noqa: E402
from aivo_ml.acquisition.service import AcquisitionRefused, acquire  # noqa: E402

CANDIDATES_DIR = ML_ROOT / "acquisition-candidates"


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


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
    policy = AcquisitionPolicy()
    try:
        snapshot, _receipt = acquire(
            candidate,
            provider,
            policy,
            Path(args.cache_root),
            revision=args.revision,
            allow_unsigned=args.allow_unsigned,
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
    result = verify_offline_load(Path(args.cache_dir), load_weights=args.load_weights)
    print(json.dumps(result.to_dict(), indent=2))
    # BLOCKED_REAL_ENV is an honest non-answer, not a pass: exit non-zero
    # for anything but PASS so automation cannot mistake it for success.
    return 0 if result.outcome == "PASS" else 1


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
        advanced = apply_approval(snapshot, record)
    except ApprovalRefused as exc:
        print(json.dumps({"approved": False, "issues": exc.issues}, indent=2))
        return 1
    Path(args.out).write_text(
        json.dumps(advanced, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    print(json.dumps({"approved": True, "approvalState": advanced["approvalState"]}))
    return 0


def main(argv: list[str] | None = None) -> int:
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
    p.set_defaults(fn=cmd_acquire)

    p = sub.add_parser("verify")
    p.add_argument("--cache-dir", required=True)
    p.add_argument("--max-total-bytes", type=int, default=None)
    p.set_defaults(fn=cmd_verify)

    p = sub.add_parser("verify-offline")
    p.add_argument("--cache-dir", required=True)
    p.add_argument("--load-weights", action="store_true")
    p.set_defaults(fn=cmd_verify_offline)

    p = sub.add_parser("approve")
    p.add_argument("--snapshot", required=True)
    p.add_argument("--record", required=True)
    p.add_argument("--out", required=True)
    p.set_defaults(fn=cmd_approve)

    args = parser.parse_args(argv)
    return args.fn(args)


if __name__ == "__main__":
    raise SystemExit(main())
