#!/usr/bin/env python3
"""DEV DRY-RUN of the aivo_educore_sft release over the real input bundle.

Everything here is a REHEARSAL in a throwaway directory with a THROWAWAY
key and dev identities — it proves the bundle passes the type-level checks
and every gate, so the human signing session doesn't burn time on
mechanical refusals. Nothing it produces may be committed or seeded.
"""

from __future__ import annotations

import json
import secrets
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ML_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML_DIR / "src"))

BUNDLE = ML_DIR / "build" / "cc28-release-inputs"
DEV_KEY = secrets.token_hex(32)


def main() -> int:
    from aivo_ml.corpus.source_cards import (
        SourceCardLedger,
        card_digest,
        load_card_schema,
        load_cards_from_path,
    )
    from aivo_ml.receipts import SigningKeyring

    # content-addressed store keys are ~200 chars; keep the root tiny (MAX_PATH)
    short_root = Path("C:/t") if sys.platform == "win32" else None
    if short_root is not None:
        short_root.mkdir(exist_ok=True)
    work = Path(tempfile.mkdtemp(prefix="cc28-", dir=short_root))
    print(f"dry-run dir: {work}")
    bundle = work / "inputs"
    shutil.copytree(BUNDLE, bundle)

    # Two DEV decisions on a copy of the card (the real ones are two humans).
    keyring = SigningKeyring(keys={1: DEV_KEY}, active_version=1)
    ledger = SourceCardLedger(schema=load_card_schema())
    [(_card_path, card)] = list(load_cards_from_path(bundle / "source-cards"))
    outcome = ledger.import_card(card, "cli:dev-dry-run-importer", "2026-09-05T20:00:00Z")
    assert outcome.outcome == "created", outcome
    for who, role, when in (
        ("dev-dry-run-legal", "legal-compliance", "2026-09-05T20:01:00Z"),
        ("dev-dry-run-admin", "platform-admin", "2026-09-05T20:02:00Z"),
    ):
        ledger.decide(
            card["sourceId"],
            card["version"],
            who,
            role,
            "DEV DRY-RUN decision — not a real classification.",
            when,
            classification="TRAINING_CANDIDATE",
            keyring=keyring,
        )
    ledger.export_cards(bundle / "source-cards")

    # Records must bind to the DECIDED card's digest.
    stored = ledger.current(card["sourceId"], card["version"])
    new_digest = card_digest(stored["card"])
    records_path = bundle / "records.jsonl"
    lines = []
    for line in records_path.read_text(encoding="utf-8").splitlines():
        rec = json.loads(line)
        rec["sourceCardDigest"] = new_digest
        lines.append(json.dumps(rec, sort_keys=True, ensure_ascii=False))
    records_path.write_text("\n".join(lines) + "\n", encoding="utf-8")

    env = {"AIVO_TRAINING_RECEIPT_KEY_V1": DEV_KEY}
    import os

    env = {**os.environ, **env}
    cmd = [
        sys.executable,
        str(ML_DIR / "scripts" / "release_dataset.py"),
        "release",
        "--request",
        str(bundle / "request.json"),
        "--records",
        str(records_path),
        "--rights",
        str(bundle / "rights-ledger.json"),
        "--manifest",
        str(bundle / "corpus-manifest.json"),
        "--cards",
        str(bundle / "source-cards"),
        "--receipts",
        str(bundle / "receipts"),
        "--eval-items",
        str(bundle / "eval-items.jsonl"),
        "--store",
        f"local:{work / 'store'}",
        "--out",
        str(work / "release"),
    ]
    print("+", " ".join(cmd[1:]))
    proc = subprocess.run(  # noqa: S603 — our own CLI over the rehearsal bundle
        cmd, env=env, capture_output=True, text=True, check=False
    )
    print(proc.stdout)
    if proc.stderr.strip():
        print(proc.stderr, file=sys.stderr)
    print(f"exit={proc.returncode}  (dry-run artifacts in {work} — throwaway)")
    return proc.returncode


if __name__ == "__main__":
    raise SystemExit(main())
