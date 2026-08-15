"""Controlled base-model acquisition CLI (EduCore Production, Phase 3).

Three modes, none of which grants any approval:

  register-intent  Emit a BaseModelCandidate-shaped JSON from a spec file
                   (ml/acquisition-candidates/*.json) WITHOUT network:
                   approvalState "metadata_unverified", metadataVerified
                   false, no digests — registration records identity and
                   intent only (educore-production.ts BaseModelCandidate).

  acquire          Run aivo_ml.acquisition.acquire() against a provider.
                   --revision is REQUIRED and must be an immutable 40-hex
                   commit sha; branch/tag names like "main" are refused
                   before any byte moves. Every attempt writes a receipt.

  verify           Re-verify an existing cache directory OFFLINE:
                   recompute every sha256 from bytes against the sidecar
                   acquisition_manifest.json. No network at all.

Usage:
  python3 scripts/acquire_base_model.py register-intent --spec ml/acquisition-candidates/qwen3-8b.json [--out FILE]
  python3 scripts/acquire_base_model.py acquire --candidate FILE --revision <40-hex-sha> --cache-root DIR [--provider huggingface|localdir] [--local-root DIR]
  python3 scripts/acquire_base_model.py verify --cache-dir DIR [--max-total-bytes N]

CPU-proof status (honest): register-intent and verify are pure-local and
exercised by tests; acquire is exercised end-to-end over the localdir
provider only — the huggingface provider path has never been run against
the live hub from this repository.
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

from aivo_ml.acquisition.cache import verify_cache  # noqa: E402
from aivo_ml.acquisition.policy import (  # noqa: E402
    IMMUTABLE_REVISION_RE,
    AcquisitionPolicy,
)
from aivo_ml.acquisition.providers import (  # noqa: E402
    HuggingFaceProvider,
    LocalDirProvider,
)
from aivo_ml.acquisition.service import AcquisitionRefused, acquire  # noqa: E402

CANDIDATES_DIR = ML_ROOT / "acquisition-candidates"


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def cmd_register_intent(args: argparse.Namespace) -> int:
    spec = json.loads(Path(args.spec).read_text(encoding="utf-8"))
    slug = spec.get("candidateSlug") or Path(args.spec).stem
    registered_at = _now()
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
        "parameterCountM": spec.get("parameterCountM"),
        "contextLength": spec.get("contextLength"),
        "tokenizerRef": spec.get("tokenizerRef"),
        "licenseIdentifier": spec.get("licenseIdentifier", "unverified"),
        "approvalState": "metadata_unverified",
        "metadataVerified": False,
        "registeredAt": registered_at,
        "notes": spec.get("notes", []),
    }
    if spec.get("commerciallyBlockedDefault"):
        candidate["commerciallyBlockedDefault"] = True
    output = json.dumps(candidate, indent=2, sort_keys=True) + "\n"
    if args.out:
        Path(args.out).write_text(output, encoding="utf-8")
    else:
        sys.stdout.write(output)
    return 0


def cmd_acquire(args: argparse.Namespace) -> int:
    if not IMMUTABLE_REVISION_RE.match(args.revision or ""):
        print(
            f"refused: --revision {args.revision!r} is not an immutable 40-hex "
            "commit sha (branch/tag names like 'main' are mutable)",
            file=sys.stderr,
        )
        return 2
    candidate = json.loads(Path(args.candidate).read_text(encoding="utf-8"))
    policy = AcquisitionPolicy()
    if args.provider == "localdir":
        if not args.local_root:
            print("refused: --provider localdir requires --local-root", file=sys.stderr)
            return 2
        provider = LocalDirProvider(Path(args.local_root))
    else:
        provider = HuggingFaceProvider()
    try:
        snapshot, receipt = acquire(
            candidate, provider, policy, Path(args.cache_root), revision=args.revision
        )
    except AcquisitionRefused as exc:
        print("acquisition refused (receipt written):", file=sys.stderr)
        for issue in exc.issues:
            print(f"  - {issue}", file=sys.stderr)
        return 1
    print(json.dumps({"snapshot": snapshot, "receiptId": receipt.receipt_id}, indent=2, sort_keys=True))
    return 0


def cmd_verify(args: argparse.Namespace) -> int:
    issues = verify_cache(Path(args.cache_dir), max_total_bytes=args.max_total_bytes)
    if issues:
        for issue in issues:
            print(f"  - {issue}", file=sys.stderr)
        return 1
    print("cache verified: every manifested file matches its recorded sha256")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = parser.add_subparsers(dest="mode", required=True)

    reg = sub.add_parser("register-intent", help="emit an intent-only candidate JSON (no network)")
    reg.add_argument("--spec", required=True, help="candidate spec file (ml/acquisition-candidates/*.json)")
    reg.add_argument("--out", help="write to file instead of stdout")
    reg.set_defaults(func=cmd_register_intent)

    acq = sub.add_parser("acquire", help="acquire one candidate at an immutable revision")
    acq.add_argument("--candidate", required=True, help="registered candidate JSON file")
    acq.add_argument("--revision", required=True, help="immutable 40-hex commit sha (mutable refs refused)")
    acq.add_argument("--cache-root", required=True, help="content-addressed cache root")
    acq.add_argument("--provider", choices=("huggingface", "localdir"), default="huggingface")
    acq.add_argument("--local-root", help="repo tree root for --provider localdir")
    acq.set_defaults(func=cmd_acquire)

    ver = sub.add_parser("verify", help="re-verify a cache dir offline")
    ver.add_argument("--cache-dir", required=True, help="snapshot dir containing acquisition_manifest.json")
    ver.add_argument("--max-total-bytes", type=int, default=None)
    ver.set_defaults(func=cmd_verify)
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    return int(args.func(args))


if __name__ == "__main__":
    raise SystemExit(main())
