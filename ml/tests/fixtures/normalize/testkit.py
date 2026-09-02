"""Shared helpers for the CC-25 normalization tests.

Everything here is SYNTHETIC: fixture cards on ``*.example.invalid``
hosts, a test-only signing key, opaque reviewer ids. Nothing resolves and
nothing is a real learner, teacher or rights holder.
"""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path
from typing import Any

from aivo_ml.corpus.normalize.pipeline import RawObject, RawSnapshotManifest
from aivo_ml.corpus.source_cards import (
    SourceCardLedger,
    load_card_schema,
    load_cards_from_path,
    validate_card,
)
from aivo_ml.receipts import SigningKeyring

FIX = Path(__file__).resolve().parent
RAW = FIX / "raw"
CARDS = FIX / "source-cards"
EXPECTED = FIX / "expected"
if str(FIX) not in sys.path:
    sys.path.insert(0, str(FIX))

from build_fixtures import BAKERY_URL, HOST, make_card  # noqa: E402
from golden import FIXTURE_LICENCE, FIXTURE_MEDIA, golden_view  # noqa: E402

NOW = "2026-09-01T00:00:00Z"
KEYRING = SigningKeyring(keys={1: "test-normalize-key"}, active_version=1)
KEY_ENV = {"AIVO_TRAINING_RECEIPT_KEY_V1": "test-normalize-key"}
LEGAL_A, LEGAL_B, ADMIN_C = "u-legal-a", "u-legal-b", "u-admin-c"
IMPORTER = "cli:fixture-import"

#: (raw file, media type, card id, card version, authority id, authority version)
E2E_OBJECTS: tuple[tuple[str, str, str, str, str, str], ...] = (
    (
        "fractions-lesson.html",
        "text/html",
        "fx-oer-fractions-lesson",
        "2026-01",
        "fx-oer-collective",
        "2026-01",
    ),
    (
        "standards.json",
        "application/json",
        "fx-standards-json",
        "2024-09-01",
        "fx-standards-authority",
        "2024-09-01",
    ),
    (
        "gutenberg-style.txt",
        "text/plain",
        "fx-pd-gutenberg-style",
        "2000-01-01",
        "fx-pd-archive",
        "2000-01-01",
    ),
    ("ocr-scan.txt", "text/plain", "fx-ocr-scan", "2024-09-01", "fx-oer-collective", "2024-09-01"),
    (
        "curriculum-guide.pdf",
        "application/pdf",
        "fx-pdf-guide",
        "2024-09-01",
        "fx-oer-collective",
        "2024-09-01",
    ),
    (
        "reference-only-standards.json",
        "application/json",
        "fx-ref-only-standards",
        "2025-01-01",
        "fx-ref-only-authority",
        "2025-01-01",
    ),
)
STRUCTURALLY_IMPORTANT = {"standards.json", "standards.xml", "standards.csv"}

__all__ = [
    "ADMIN_C",
    "BAKERY_URL",
    "CARDS",
    "E2E_OBJECTS",
    "EXPECTED",
    "FIX",
    "FIXTURE_LICENCE",
    "FIXTURE_MEDIA",
    "HOST",
    "IMPORTER",
    "KEYRING",
    "KEY_ENV",
    "LEGAL_A",
    "LEGAL_B",
    "NOW",
    "RAW",
    "decided_fixture_ledger",
    "fixture_manifest",
    "golden_view",
    "grant",
    "load_fixture_ledger",
    "make_card",
    "narrow",
    "raw_object",
    "read_jsonl",
    "revoke",
    "sha256_hex",
    "synthetic_object",
]


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def load_fixture_ledger() -> SourceCardLedger:
    schema = load_card_schema()
    ledger = SourceCardLedger(schema=schema)
    for path, card in load_cards_from_path(CARDS):
        issues = validate_card(card, schema)
        assert not issues, (path.name, issues)
        outcome = ledger.import_card(card, IMPORTER, NOW)
        assert outcome.outcome == "created", (path.name, outcome)
    return ledger


def grant(ledger: SourceCardLedger, source_id: str, version: str) -> None:
    """Two distinct authorized, signed TRAINING_CANDIDATE approvals."""
    for who, role, when in (
        (LEGAL_A, "legal-compliance", "2026-08-31T12:00:00Z"),
        (ADMIN_C, "platform-admin", "2026-08-31T13:00:00Z"),
    ):
        ledger.decide(
            source_id,
            version,
            who,
            role,
            "Reviewed the verbatim licence snapshot.",
            when,
            classification="TRAINING_CANDIDATE",
            keyring=KEYRING,
        )


def narrow(ledger: SourceCardLedger, source_id: str, version: str, classification: str) -> None:
    ledger.decide(
        source_id,
        version,
        LEGAL_A,
        "legal-compliance",
        f"Narrowing to {classification}.",
        "2026-08-31T12:00:00Z",
        classification=classification,
        keyring=KEYRING,
    )


def revoke(ledger: SourceCardLedger, source_id: str, version: str) -> None:
    ledger.decide(
        source_id,
        version,
        LEGAL_B,
        "legal-compliance",
        "Rights holder withdrew permission.",
        "2026-08-31T14:00:00Z",
        kind="revoke",
        keyring=KEYRING,
    )


def decided_fixture_ledger() -> SourceCardLedger:
    """The fixture cards with the decisions the golden end-to-end run assumes."""
    ledger = load_fixture_ledger()
    grant(ledger, "fx-oer-collection", "2026-01")
    grant(ledger, "fx-oer-fractions-lesson", "2026-01")
    narrow(ledger, "fx-oer-fractions-lesson-bakery-photo", "2026-01", "REJECTED")
    grant(ledger, "fx-standards-authority", "2024-09-01")
    for suffix in ("json", "xml", "csv"):
        grant(ledger, f"fx-standards-{suffix}", "2024-09-01")
    grant(ledger, "fx-pd-gutenberg-style", "2000-01-01")
    grant(ledger, "fx-ocr-scan", "2024-09-01")
    grant(ledger, "fx-pdf-guide", "2024-09-01")
    narrow(ledger, "fx-ref-only-standards", "2025-01-01", "REFERENCE_OR_RAG_ONLY")
    return ledger


def raw_object(
    name: str,
    media_type: str,
    source_card_id: str,
    source_card_version: str,
    authority_id: str,
    authority_version: str,
    root: Path = FIX,
    **over: Any,
) -> RawObject:
    digest = sha256_hex((root / "raw" / name).read_bytes())
    fields: dict[str, Any] = {
        "object_key": f"raw/{digest}",
        "path": f"raw/{name}",
        "sha256": digest,
        "media_type": media_type,
        "source_card_id": source_card_id,
        "source_card_version": source_card_version,
        "authority_id": authority_id,
        "authority_version": authority_version,
        "declared_language": "en",
        "structurally_important": name in STRUCTURALLY_IMPORTANT,
    }
    fields.update(over)
    return RawObject(**fields)


def fixture_manifest(
    names: tuple[str, ...] | None = None, snapshot_id: str = "snap-fixture-001"
) -> RawSnapshotManifest:
    wanted = set(names) if names is not None else {row[0] for row in E2E_OBJECTS}
    objects = tuple(raw_object(*row) for row in E2E_OBJECTS if row[0] in wanted)
    return RawSnapshotManifest(snapshot_id=snapshot_id, objects=objects)


def read_jsonl(run_dir: Path, receipt: dict[str, Any], name: str) -> list[dict[str, Any]]:
    paths = {o["name"]: o["path"] for o in receipt["outputs"]}
    text = (run_dir / paths[name]).read_text(encoding="utf-8")
    return [json.loads(line) for line in text.splitlines() if line.strip()]


def synthetic_object(
    snapshot_root: Path,
    ledger: SourceCardLedger,
    source_id: str,
    data: bytes,
    media_type: str,
    licence_identifier: str = "CC-BY-4.0",
    version: str = "2026-01",
    authority_id: str = "fx-synthetic-authority",
    authority_version: str = "2026-01",
    third_party: list[dict[str, str]] | None = None,
    parent: tuple[str, str] | None = None,
    level: str = "document",
    asset_url: str | None = None,
    **over: Any,
) -> RawObject:
    """Write ``data`` under the snapshot root, card it (contentSha256 = the
    bytes), import the card, and return the manifest object for it.
    Decisions are the caller's business (``grant`` / ``narrow`` / ``revoke``)."""
    raw_dir = snapshot_root / "raw"
    raw_dir.mkdir(parents=True, exist_ok=True)
    suffix = {"text/plain": "txt", "text/html": "html", "application/json": "json"}.get(
        media_type, "bin"
    )
    name = f"{source_id}.{suffix}"
    (raw_dir / name).write_bytes(data)
    card = make_card(
        source_id,
        version,
        level,
        f"Synthetic {source_id}",
        licence_identifier,
        sha256_hex(data),
        media_type,
        len(data),
        {"name": "Fixture Synthetic Authority", "kind": "open_educational_publisher"},
        parent=parent,
        asset_url=asset_url or f"{HOST}/synthetic/{name}",
        third_party=third_party,
    )
    issues = validate_card(card, ledger.schema)
    assert not issues, issues
    outcome = ledger.import_card(card, IMPORTER, NOW)
    assert outcome.outcome == "created", outcome
    return raw_object(
        name,
        media_type,
        source_id,
        version,
        authority_id,
        authority_version,
        root=snapshot_root,
        **over,
    )
