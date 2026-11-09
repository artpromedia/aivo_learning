"""Sign a drafted approval record with the operator's own signing key.

The approval ladder requires a dated, attributable, SIGNED decision. Records
are authored by a human (reviewer + rationale) and this applies that human's
key to their own text; it decides nothing and can create nothing.

It fails closed and refuses to:
  * sign a record that is already signed (re-signing hides an edit),
  * sign without AIVO_TRAINING_RECEIPT_KEY_V<N> (no key, no signature),
  * sign a hollow attestation (empty reviewer / rationale / decidedAt), or
    one whose snapshotId+weightsDigest do not match the snapshot it advances.

The claim being attested is printed BEFORE signing, so the signer sees exactly
what their name is going onto.

Usage:
  # the key is read from the environment; it is never passed as an argument
  export AIVO_TRAINING_RECEIPT_KEY_V1=...        # set by the signer, in their own shell
  python3 ml/scripts/sign_approval.py \
      --record   ml/approvals/qwen3.5-9b-base/01-security.json \
      --snapshot ml/approvals/qwen3.5-9b-base/00-snapshot.json \
      [--out FILE]        # defaults to signing in place
      [--yes]             # skip the interactive confirmation
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ML_ROOT = Path(__file__).resolve().parents[1]
if str(ML_ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.acquisition.approvals import (  # noqa: E402
    REQUIRED_REVIEW_KIND,
    ApprovalRecord,
    next_state,
)
from aivo_ml.receipts import keyring_from_env  # noqa: E402


def _fail(msg: str) -> int:
    print(f"REFUSED: {msg}", file=sys.stderr)
    return 1


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--record", required=True)
    ap.add_argument("--snapshot", required=True)
    ap.add_argument("--out")
    ap.add_argument("--yes", action="store_true")
    args = ap.parse_args(argv)

    record_path = Path(args.record)
    raw = json.loads(record_path.read_text(encoding="utf-8"))
    snapshot = json.loads(Path(args.snapshot).read_text(encoding="utf-8"))

    if raw.get("signature") is not None:
        return _fail(f"{record_path.name} is already signed — refusing to re-sign.")

    missing = [f for f in ("reviewer", "rationale", "decidedAt") if not str(raw.get(f, "")).strip()]
    if missing:
        return _fail(f"record is not a real attestation — empty {', '.join(missing)}.")

    # The signature binds to bytes: refuse if the record points elsewhere.
    for field, key in (("snapshotId", "snapshotId"), ("weightsDigest", "weightsDigest")):
        if raw.get(field) != snapshot.get(key):
            return _fail(
                f"{field} mismatch — record says {raw.get(field)!r}, "
                f"snapshot says {snapshot.get(key)!r}. An approval must not be "
                f"re-pointed at different bytes."
            )

    expected_from = snapshot.get("approvalState")
    if raw.get("fromState") != expected_from:
        return _fail(
            f"fromState {raw.get('fromState')!r} does not match the snapshot's "
            f"current state {expected_from!r} — rungs advance one at a time."
        )
    expected_to = next_state(expected_from or "")
    if raw.get("toState") != expected_to:
        return _fail(f"toState {raw.get('toState')!r} is not the next rung ({expected_to!r}).")
    expected_kind = REQUIRED_REVIEW_KIND.get(str(raw.get("toState")))
    if raw.get("reviewKind") != expected_kind:
        return _fail(
            f"reviewKind {raw.get('reviewKind')!r} cannot advance to "
            f"{raw.get('toState')!r} — that rung requires a {expected_kind!r} review."
        )

    keyring = keyring_from_env()
    if keyring is None:
        return _fail(
            "no AIVO_TRAINING_RECEIPT_KEY_V<N> in the environment. Signing fails "
            "closed by design — export the key in your own shell and re-run."
        )

    print("You are about to SIGN this decision, in your name:\n")
    print(f"  reviewer   : {raw['reviewer']}")
    print(f"  review kind: {raw['reviewKind']}")
    print(f"  advances   : {raw['fromState']} -> {raw['toState']}")
    print(f"  snapshot   : {raw['snapshotId']}")
    print(f"  weights    : {raw['weightsDigest']}")
    print(f"  decided at : {raw['decidedAt']}")
    print(f"  rationale  : {raw['rationale']}\n")

    if not args.yes:
        try:
            if input("Type 'sign' to confirm: ").strip().lower() != "sign":
                return _fail("not confirmed.")
        except EOFError:
            return _fail("no TTY to confirm on; re-run with --yes if you intend to sign.")

    record = ApprovalRecord(
        snapshot_id=raw["snapshotId"],
        weights_digest=raw["weightsDigest"],
        from_state=raw["fromState"],
        to_state=raw["toState"],
        review_kind=raw["reviewKind"],
        reviewer=raw["reviewer"],
        decided_at=raw["decidedAt"],
        rationale=raw["rationale"],
    )
    record.sign(keyring)

    out = Path(args.out) if args.out else record_path
    out.write_text(json.dumps(record.to_dict(), indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(f"signed -> {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
