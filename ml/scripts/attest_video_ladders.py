"""Verify DV8 video approval ladders off the pod and print document pins.

Run only where the acquisition receipt key already lives (Vault host). The key
is read from stdin, never from arguments or files, and is never written out.
For each snapshot document this verifies every signature with the key and
prints the SHA-256 of the exact document bytes. The evaluation-only worker,
which never receives the key, loads only documents matching these pins.

    vault-model-plane-keys.sh get AIVO_TRAINING_RECEIPT_KEY_V4 \
      | python3 ml/scripts/attest_video_ladders.py --key-version 4 DOC [DOC ...]
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from aivo_ml.acquisition.approvals import verify_ladder
from aivo_ml.receipts import SigningKeyring

EVALUATION_STATES = {"license_reviewed", "benchmark_qualified", "approved_for_adaptation"}


def attest(paths: list[Path], keyring: SigningKeyring) -> list[dict[str, str]]:
    rows = []
    for path in paths:
        raw = path.read_bytes()
        document = json.loads(raw)
        verdict = verify_ladder(document, keyring)
        if (
            not verdict.signature_verifiable
            or verdict.issues
            or verdict.verified_state not in EVALUATION_STATES
        ):
            raise ValueError(
                f"{path}: ladder not verified: {verdict.issues or verdict.verified_state}"
            )
        rows.append(
            {
                "document": str(path),
                "candidateId": str(document.get("candidateId")),
                "snapshotId": str(document.get("snapshotId")),
                "weightsDigest": str(document.get("weightsDigest")),
                "verifiedState": verdict.verified_state,
                "documentDigest": "sha256:" + hashlib.sha256(raw).hexdigest(),
            }
        )
    return rows


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--key-version", type=int, required=True)
    parser.add_argument("documents", nargs="+", type=Path)
    args = parser.parse_args()
    key = sys.stdin.readline().rstrip("\r\n")
    if not key:
        print("refused: no key on stdin", file=sys.stderr)
        return 2
    keyring = SigningKeyring(keys={args.key_version: key}, active_version=args.key_version)
    del key
    try:
        rows = attest(args.documents, keyring)
    except (OSError, ValueError) as exc:
        print(f"refused: {exc}", file=sys.stderr)
        return 1
    print(
        json.dumps(
            {"schema": "aivo.video.offpod-ladder-attestation/1", "documents": rows}, indent=2
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
