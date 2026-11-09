#!/usr/bin/env python3
"""Walk ONE authorized reviewer through signing ONE source-card decision.

The aivo_educore_sft release admits only records whose card carries TWO
distinct signed TRAINING_CANDIDATE decisions (roles legal-compliance and
platform-admin, different humans, never the importer). This wrapper
decides NOTHING: it loads/creates the card registry, shows the exact
claim, requires a typed 'sign', records the decision through
SourceCardLedger.decide (which enforces the conflict rules and signs with
AIVO_TRAINING_RECEIPT_KEY_V<N> from the environment), then re-exports the
decided card into the release bundle and re-binds every record's
sourceCardDigest to it.

    # each reviewer, in their own shell, with the key exported:
    python ml/distill/decide_source_card.py --reviewer you@example.com --role legal-compliance
    python ml/distill/decide_source_card.py --reviewer other@example.com --role platform-admin

State: ml/distill/source-card-registry.json (COMMIT after each decision).
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from datetime import UTC, datetime
from pathlib import Path

ML_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML_DIR / "src"))

from aivo_ml.corpus.source_cards import (  # noqa: E402
    DecisionRefused,
    SourceCardLedger,
    card_digest,
    load_card_schema,
    load_cards_from_path,
)
from aivo_ml.receipts import keyring_from_env  # noqa: E402

REGISTRY = ML_DIR / "distill" / "source-card-registry.json"
BUNDLE = ML_DIR / "build" / "cc28-release-inputs"
SOURCE_ID = "ministral3-instruct-distill-v2"
CARD_VERSION = "2026-09"
ROLES = ("legal-compliance", "platform-admin")


def fail(msg: str) -> int:
    print(f"REFUSED: {msg}", file=sys.stderr)
    return 1


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--reviewer", required=True, help="your real identity (e.g. email)")
    ap.add_argument("--role", required=True, choices=ROLES)
    ap.add_argument(
        "--rationale", default=None, help="your own verified judgment (prompted if omitted)"
    )
    args = ap.parse_args()

    keyring = keyring_from_env()
    if keyring is None:
        return fail(
            "no AIVO_TRAINING_RECEIPT_KEY_V<N> in the environment — a decision is never recorded unsigned"
        )
    key_value = next(
        v for k, v in os.environ.items() if k.startswith("AIVO_TRAINING_RECEIPT_KEY_V") and v
    )
    # a pasted placeholder ('<key>') signs garbage the release then refuses
    if not re.fullmatch(r"[0-9a-fA-F]{64,}", key_value):
        return fail(
            "AIVO_TRAINING_RECEIPT_KEY_V<N> does not look like the real key (expected hex) — paste the value from Vault, not a placeholder"
        )
    if "@" in args.reviewer:
        return fail(
            "card decisions require an OPAQUE reviewer id, not an email "
            "(card_issues: decidedBy:email-forbidden) — use e.g. 'patrick.ukata'"
        )

    now = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    schema = load_card_schema()
    if REGISTRY.exists():
        ledger = SourceCardLedger.load(REGISTRY, schema=schema)
    else:
        ledger = SourceCardLedger(schema=schema)
        cards = load_cards_from_path(BUNDLE / "source-cards")
        if len(cards) != 1:
            return fail(
                f"expected exactly one card in {BUNDLE / 'source-cards'} — run build_release_inputs.py first"
            )
        outcome = ledger.import_card(cards[0][1], "cli:decide-source-card", now)
        if outcome.outcome not in ("created", "duplicate"):
            return fail(f"card import: {outcome}")

    stored = ledger.current(SOURCE_ID, CARD_VERSION)
    if stored is None:
        return fail(f"card {SOURCE_ID}@{CARD_VERSION} not current in the registry")
    prior = stored["card"].get("decisions") or []
    if any(e.get("decidedBy") == args.reviewer for e in prior):
        return fail(
            f"{args.reviewer} already decided on this card — two DISTINCT humans are required"
        )
    if any(e.get("decidedByRole") == args.role for e in prior):
        return fail(
            f"a {args.role} decision is already recorded — the second reviewer takes the other role"
        )

    rationale = args.rationale or input("your rationale (your own verified judgment): ").strip()
    if not rationale or rationale.lower().startswith("draft"):
        return fail("an empty or draft rationale is not a decision")

    print("You are about to SIGN this source-card decision, in your name:", file=sys.stderr)
    for k, v in (
        ("reviewer", args.reviewer),
        ("role", args.role),
        ("decision", "classify -> TRAINING_CANDIDATE"),
        ("card", f"{SOURCE_ID}@{CARD_VERSION}"),
        ("cardDigest", card_digest(stored["card"])),
        ("decidedAt", now),
        ("rationale", rationale),
    ):
        print(f"  {k:12s}: {v}", file=sys.stderr)
    if input("Type 'sign' to confirm: ").strip().lower() != "sign":
        return fail("not confirmed")

    try:
        ledger.decide(
            SOURCE_ID,
            CARD_VERSION,
            args.reviewer,
            args.role,
            rationale,
            now,
            classification="TRAINING_CANDIDATE",
            keyring=keyring,
        )
    except DecisionRefused as exc:
        return fail(f"decision refused: {exc}")

    ledger.save(REGISTRY)
    ledger.export_cards(BUNDLE / "source-cards")

    # Records bind the card digest AS DECIDED — re-bind after every decision.
    stored = ledger.current(SOURCE_ID, CARD_VERSION)
    new_digest = card_digest(stored["card"])
    records = BUNDLE / "records.jsonl"
    if records.exists():
        lines = []
        for line in records.read_text(encoding="utf-8").splitlines():
            rec = json.loads(line)
            rec["sourceCardDigest"] = new_digest
            lines.append(json.dumps(rec, sort_keys=True, ensure_ascii=False))
        records.write_text("\n".join(lines) + "\n", encoding="utf-8")

    decisions = stored["card"].get("decisions") or []
    registry_state = stored["registry"]
    print(
        json.dumps(
            {
                "decided": True,
                "decisions": [
                    {"by": e["decidedBy"], "role": e["decidedByRole"]} for e in decisions
                ],
                "classification": registry_state.get("classification"),
                "trainingEligible": registry_state.get("trainingEligible"),
                "cardDigest": new_digest,
                "registry": str(REGISTRY),
            },
            indent=2,
        )
    )
    if len(decisions) < 2:
        print("NEXT: commit the registry, then the second reviewer runs this with the other role.")
    else:
        print(
            "NEXT: commit the registry, then run the release:\n"
            "  python ml/scripts/release_dataset.py release "
            "--request ml/build/cc28-release-inputs/request.json "
            "--records ml/build/cc28-release-inputs/records.jsonl "
            "--rights ml/build/cc28-release-inputs/rights-ledger.json "
            "--manifest ml/build/cc28-release-inputs/corpus-manifest.json "
            "--cards ml/build/cc28-release-inputs/source-cards "
            "--receipts ml/build/cc28-release-inputs/receipts "
            "--eval-items ml/build/cc28-release-inputs/eval-items.jsonl "
            "--store local:ml/build/cc28-release-store --out ml/build/cc28-release"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
