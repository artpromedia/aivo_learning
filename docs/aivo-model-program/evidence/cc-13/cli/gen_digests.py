#!/usr/bin/env python3
"""CC-13 artifact-digests.json generator: sha256 of every bundle file (except the digest file itself),
the pinned schema/graph inputs, and every card's CLI cardDigest/evidenceDigest (from cli/validate.json)."""
from __future__ import annotations

import hashlib
import json
from datetime import UTC, datetime
from pathlib import Path

REPO = Path("/home/user/AIVO-LEARNING-ENTERPRISE-READY")
OUT = REPO / "docs/aivo-model-program/evidence/cc-13"
DIGEST_FILE = OUT / "artifact-digests.json"


def sha(p: Path) -> str:
    return "sha256:" + hashlib.sha256(p.read_bytes()).hexdigest()


def main() -> None:
    files = sorted(p for p in OUT.rglob("*") if p.is_file() and p != DIGEST_FILE)
    file_digests = {str(p.relative_to(REPO)): sha(p) for p in files}
    graph = json.loads((REPO / "services/curriculum-svc/src/curriculum_svc/data/curriculum_authorities.json").read_text())
    validate = json.loads((OUT / "cli/validate.json").read_text())
    card_digests = {}
    for c in validate["cards"]:
        sid = Path(c["file"]).stem
        card_digests[sid] = {"cardDigest": c["cardDigest"], "evidenceDigest": c["evidenceDigest"]}
    doc = {
        "baseSha": "1118c73a3d206b7e4e6f977187fa5679efc1ab5e",
        "mission": "CC-13",
        "generatedAtUtc": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "fileCount": len(file_digests),
        "fileDigests": file_digests,
        "inputsPinned": {
            "packages/curriculum-source-contract/schemas/TrainingSourceCard.schema.json": sha(REPO / "packages/curriculum-source-contract/schemas/TrainingSourceCard.schema.json"),
            "services/curriculum-svc/src/curriculum_svc/data/curriculum_authorities.json": sha(REPO / "services/curriculum-svc/src/curriculum_svc/data/curriculum_authorities.json"),
            "graphVersion": graph["graphVersion"],
        },
        "sourceCardDigests": dict(sorted(card_digests.items())),
        "fetchedBytes": "NOT COMMITTED — per-fetch sha256 in fetch-log/*.json; evidenceStoreStatus BLOCKED_REAL_ENV; card evidenceObjectRef URIs use the self-describing blocked-real-env:// scheme",
    }
    DIGEST_FILE.write_text(json.dumps(doc, indent=1) + "\n")
    print(len(file_digests), "files digested;", len(card_digests), "cards")


if __name__ == "__main__":
    main()
