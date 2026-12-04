"""Sign a release SERVING-EVALUATION AUTHORITY for an offline-only pool.

The authority lets ``qualify_serving_candidate.py`` measure an offline-only
pool (aivo-reasoner) through the gateway on SYNTHETIC content, nothing above
shadow, for a bounded window. It binds the approved snapshot's snapshotId,
weightsDigest and document digest; it lifts no serving ceiling and admits no
learner. The release reviewer runs this in their own shell:

  export AIVO_TRAINING_RECEIPT_KEY_V4=...   # never an argument, never pasted
  python ml/scripts/authorize_serving_evaluation.py sign \\
      --model-id aivo-reasoner --snapshot-doc ml/approvals/qwen3.8-27b/00-snapshot.json \\
      --reviewer you@example.com \\
      --out ml/approvals/qwen3.8-27b/05-serving-evaluation-authority.json
  python ml/scripts/authorize_serving_evaluation.py verify \\
      --model-id aivo-reasoner --snapshot-doc ml/approvals/qwen3.8-27b/00-snapshot.json \\
      --record ml/approvals/qwen3.8-27b/05-serving-evaluation-authority.json
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

ML_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.acquisition.receipts import sign_document  # noqa: E402
from aivo_ml.evals.serving_qualification import (  # noqa: E402
    OFFLINE_ONLY_POOLS,
    SERVING_EVALUATION_AUTHORITY_KIND,
    SERVING_EVALUATION_AUTHORITY_SCOPE,
    SERVING_EVALUATION_AUTHORITY_SIGNER,
    CandidateIdentity,
    serving_evaluation_authority_issues,
)
from aivo_ml.receipts import keyring_from_env  # noqa: E402

MAX_DAYS = 30


def _candidate(model_id: str, snapshot_doc: str) -> CandidateIdentity:
    raw = Path(snapshot_doc).read_bytes()
    return CandidateIdentity.from_snapshot_document(model_id, json.loads(raw), raw)


def cmd_sign(args: argparse.Namespace) -> int:
    if args.model_id not in OFFLINE_ONLY_POOLS:
        print(f"REFUSED: {args.model_id} is not an offline-only pool; it needs no authority")
        return 1
    if not 1 <= args.days <= MAX_DAYS:
        print(f"REFUSED: --days must be 1..{MAX_DAYS}")
        return 1
    ring = keyring_from_env()
    if ring is None:
        print("REFUSED: no AIVO_TRAINING_RECEIPT_KEY_V<N> in this shell — nothing will be written")
        return 2
    out = Path(args.out)
    if out.exists():
        print(f"REFUSED: {out} exists — re-signing hides an edit; remove it deliberately first")
        return 1
    candidate = _candidate(args.model_id, args.snapshot_doc)
    blockers = candidate.blockers()
    if blockers or not candidate.snapshot_id:
        print(f"REFUSED: the snapshot document does not bind the candidate: {blockers}")
        return 1
    print(f"\n{OFFLINE_ONLY_POOLS[args.model_id]}\n")
    print(f"snapshot={candidate.snapshot_id} weights={candidate.weights_digest}")
    print(f"scope={json.dumps(SERVING_EVALUATION_AUTHORITY_SCOPE)}")
    rationale = ""
    while not rationale:
        rationale = input("\nrationale (your own words, required): ").strip()
    now = datetime.now(UTC)
    body = {
        "kind": SERVING_EVALUATION_AUTHORITY_KIND,
        "modelId": args.model_id,
        "reviewKind": "release",
        "reviewer": args.reviewer,
        "snapshotId": candidate.snapshot_id,
        "weightsDigest": candidate.weights_digest,
        "snapshotDocumentDigest": candidate.snapshot_document_digest,
        "scope": SERVING_EVALUATION_AUTHORITY_SCOPE,
        "decidedAt": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "expiresAt": (now + timedelta(days=args.days)).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "rationale": rationale,
        "note": "measurement authority only: lifts no serving ceiling, admits no learner",
    }
    print("\nThe claim your signature goes onto:")
    print(json.dumps(body, indent=2))
    if input("\ntype 'sign' to sign, anything else aborts: ").strip() != "sign":
        print("aborted — nothing written")
        return 1
    signed = {**body, "signature": sign_document(body, SERVING_EVALUATION_AUTHORITY_SIGNER, ring)}
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(signed, indent=2) + "\n", encoding="utf-8")
    print(f"signed authority written: {out}")
    return 0


def cmd_verify(args: argparse.Namespace) -> int:
    record = json.loads(Path(args.record).read_text(encoding="utf-8"))
    issues = serving_evaluation_authority_issues(
        args.model_id, record, _candidate(args.model_id, args.snapshot_doc), keyring_from_env()
    )
    print(json.dumps({"outcome": "valid" if not issues else "invalid", "issues": issues}, indent=2))
    return 0 if not issues else 1


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = ap.add_subparsers(dest="command")
    for name in ("sign", "verify"):
        p = sub.add_parser(name)
        p.add_argument("--model-id", required=True)
        p.add_argument("--snapshot-doc", required=True)
        if name == "sign":
            p.add_argument("--reviewer", required=True)
            p.add_argument("--out", required=True)
            p.add_argument("--days", type=int, default=14)
        else:
            p.add_argument("--record", required=True)
    args = ap.parse_args(argv)
    if args.command == "verify":
        return cmd_verify(args)
    if args.command == "sign":
        return cmd_sign(args)
    ap.print_help()
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
