"""Shared SYNTHETIC fixtures for the CC-28 release-family tests.

Everything here is invented: card ids, licences, texts, learner surrogates,
event times, receipt digests. No real learner content, no real corpus.
The testkit builds, per family, a request whose gates all PASS on the
fixture (the happy path), so every test that plants a defect mutates ONE
thing and proves ONE refusal.
"""

from __future__ import annotations

import hashlib
import json
from collections.abc import Sequence
from dataclasses import replace
from pathlib import Path
from typing import Any

from aivo_ml.corpus.manifest import CorpusManifest, CorpusShard, CorpusSource
from aivo_ml.corpus.release_families import (
    RELEASE_FAMILIES,
    FamilyReleaseRequest,
    ReleaseFamily,
    digest_of,
)
from aivo_ml.corpus.rights import RightsLedger, SourceRights
from aivo_ml.corpus.source_cards import (
    SourceCardLedger,
    card_digest,
    load_card_schema,
    load_cards_from_path,
    validate_card,
)
from aivo_ml.receipts import SigningKeyring

FIX = Path(__file__).resolve().parent
CARDS = FIX / "source-cards"
#: The fixture clock is FIXED for determinism, so every fixture request is an
#: explicit, recorded clock OVERRIDE (never a wall-clock claim): the local
#: ledger and the registry accept it only under their dev posture, which the
#: tests set on purpose.
NOW = "2026-09-02T00:00:00Z"
KEY_ENV = {"AIVO_TRAINING_RECEIPT_KEY_V1": "test-release-families-key"}
KEYRING = SigningKeyring(keys={1: KEY_ENV["AIVO_TRAINING_RECEIPT_KEY_V1"]}, active_version=1)
IMPORTER = "cli:fixture-import"
LEGAL_A, LEGAL_B, ADMIN_C = "u-legal-a", "u-legal-b", "u-admin-c"
RELEASER = "u-releaser"

#: (source card id, rights source id) pairs per family — two sources each so
#: the source-dominance cap (0.6) has something to measure.
FAMILY_SOURCES: dict[str, tuple[tuple[str, str], ...]] = {
    "curriculum_reference_graph": (
        ("fx-rel-standards-a", "fx.standards.a"),
        ("fx-rel-standards-b", "fx.standards.b"),
    ),
    "aivo_educore_sft": (
        ("fx-rel-oer-lessons-a", "fx.oer.a"),
        ("fx-rel-oer-lessons-b", "fx.oer.b"),
    ),
    "aivo_embed_pairs": (
        ("fx-rel-oer-lessons-a", "fx.oer.a"),
        ("fx-rel-oer-lessons-b", "fx.oer.b"),
    ),
    "aivo_kt_event_sequences": (
        ("fx-rel-kt-logs-a", "fx.kt.a"),
        ("fx-rel-kt-logs-b", "fx.kt.b"),
    ),
    "aivo_policy_logged_decisions": (
        ("fx-rel-kt-logs-a", "fx.kt.a"),
        ("fx-rel-kt-logs-b", "fx.kt.b"),
    ),
    "evaluation_only_suites": (
        ("fx-rel-eval-suite-a", "fx.eval.a"),
        ("fx-rel-eval-suite-b", "fx.eval.b"),
    ),
}

#: Synthetic acquisition (CC-24) and extraction (CC-25) receipts, digested
#: exactly as the real ones are (canonical JSON, sha256:).
ACQUISITION_RECEIPT = {
    "receiptId": "fx-acq-0001",
    "candidateId": "fx-release-fixture",
    "outcome": "completed",
    "files": [{"path": "raw/fixture", "sha256": "0" * 64, "byteSize": 1}],
}
EXTRACTION_RECEIPT = {
    "receiptVersion": "1.0.0",
    "derivedVersionId": "dv-fixture-0001",
    "outcome": "completed",
    "outputs": [],
}
ACQUISITION_DIGEST = digest_of(ACQUISITION_RECEIPT)
EXTRACTION_DIGEST = digest_of(EXTRACTION_RECEIPT)

EVAL_ITEMS: list[tuple[str, str]] = [
    (
        "fx-eval-1",
        "Name the process by which green plants convert light into stored chemical energy.",
    ),
    ("fx-eval-2", "A rectangle has sides of 7 and 4 units; compute its perimeter in units."),
]


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


# ── Cards ───────────────────────────────────────────────────────────


def load_fixture_ledger() -> SourceCardLedger:
    schema = load_card_schema()
    ledger = SourceCardLedger(schema=schema)
    for path, card in load_cards_from_path(CARDS):
        issues = validate_card(card, schema)
        assert not issues, (path.name, issues)
        outcome = ledger.import_card(card, IMPORTER, NOW)
        assert outcome.outcome == "created", (path.name, outcome)
    return ledger


def grant(ledger: SourceCardLedger, source_id: str, version: str = "2026-01") -> None:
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


def narrow(
    ledger: SourceCardLedger,
    source_id: str,
    classification: str,
    version: str = "2026-01",
    when: str = "2026-08-31T12:00:00Z",
) -> None:
    ledger.decide(
        source_id,
        version,
        LEGAL_A,
        "legal-compliance",
        f"Narrowing to {classification}.",
        when,
        classification=classification,
        keyring=KEYRING,
    )


def revoke(ledger: SourceCardLedger, source_id: str, version: str = "2026-01") -> None:
    ledger.decide(
        source_id,
        version,
        LEGAL_B,
        "legal-compliance",
        "Rights holder withdrew permission.",
        "2026-09-01T14:00:00Z",
        kind="revoke",
        keyring=KEYRING,
    )


def decided_fixture_ledger() -> SourceCardLedger:
    """The decisions the happy path assumes, per family."""
    ledger = load_fixture_ledger()
    grant(ledger, "fx-rel-oer-lessons-a")
    grant(ledger, "fx-rel-oer-lessons-b")
    narrow(ledger, "fx-rel-standards-a", "REFERENCE_OR_RAG_ONLY")
    grant(ledger, "fx-rel-standards-b")
    narrow(ledger, "fx-rel-kt-logs-a", "KT_POLICY_RESEARCH_CANDIDATE")
    narrow(ledger, "fx-rel-kt-logs-b", "KT_POLICY_RESEARCH_CANDIDATE")
    narrow(ledger, "fx-rel-eval-suite-a", "EVALUATION_ONLY")
    narrow(ledger, "fx-rel-eval-suite-b", "EVALUATION_ONLY")
    return ledger


# ── Rights + manifest ───────────────────────────────────────────────


def rights_for(family: ReleaseFamily, source_id: str, card_id: str, **over: Any) -> SourceRights:
    purposes: dict[str, tuple[str, ...]] = {
        "training": ("model_training", "evaluation"),
        "reference": ("reference_retrieval",),
        "interaction_research": ("kt_policy_research",),
        "evaluation": ("evaluation",),
    }
    child = "possible" if family.purpose_class == "interaction_research" else "none"
    consent = (
        "school-authorization"
        if family.purpose_class == "interaction_research"
        else "not-applicable-no-personal-data"
    )
    fields: dict[str, Any] = {
        "source_id": source_id,
        "owner": f"Fixture owner {card_id}",
        "origin": "fixture-generator",
        "license_or_grant": "CC-BY-4.0",
        "commercial_training_permission": "granted",
        "child_data_status": child,
        "consent_basis": consent,
        "permitted_purposes": purposes[family.purpose_class],
        "retention_rule": "delete-after-5-years",
        "deletion_rule": "cascade-on-request-within-30-days",
        "jurisdiction": "US",
        "reviewer": "privacy.reviewer",
        "review_date": "2026-08-28",
        "source_hash": sha256_hex(f"source:{source_id}".encode()),
        "source_card_id": card_id,
        "source_card_version": "2026-01",
    }
    fields.update(over)
    return SourceRights(**fields)


def manifest_for(family: ReleaseFamily, sources: Sequence[tuple[str, str]]) -> CorpusManifest:
    entries = []
    for card_id, source_id in sources:
        text = f"fixture shard for {source_id}"
        entries.append(
            CorpusSource(
                id=source_id,
                title=f"Fixture source {source_id}",
                license="CC-BY-4.0",
                provenance=f"https://fixture.example.invalid/{card_id}",
                data_origin="real",
                shards=(
                    CorpusShard(
                        path=f"shards/{source_id}.jsonl",
                        sha256=sha256_hex(text.encode()),
                        bytes_=len(text.encode()),
                        documents=3,
                    ),
                ),
            )
        )
    return CorpusManifest(
        name=f"fx-{family.family_id.replace('_', '-')}",
        version="1.0.0",
        sources=tuple(entries),
        manifest_kind=family.manifest_kind,
    )


# ── Records ─────────────────────────────────────────────────────────

_SUBJECTS = ("math", "science")
_GRADES = ("3-5", "6-8")

#: Six genuinely different lesson topics so no two fixture texts are
#: near-duplicates of each other (the dedup gate is real).
_TOPICS = (
    (
        "comparing fractions with unlike denominators",
        "Draw both fractions on one number line marked in twelfths; which lands further right, and why does the denominator decide the size of each step?",
        "seven twelfths",
    ),
    (
        "why the moon shows phases",
        "Hold a ball beside a lamp and walk it around your head; how much of the lit half can you see from each position?",
        "the sunlit half faces away",
    ),
    (
        "finding the area of a right triangle",
        "Cut a rectangle along its diagonal; each half keeps how much of the whole area, and how would you write that as a formula?",
        "half of base times height",
    ),
    (
        "what makes a sentence a complete thought",
        "Read the clause aloud and ask who is doing what; if either answer is missing, what would you add?",
        "a subject and a verb",
    ),
    (
        "how water moves through the water cycle",
        "Trace one drop from a puddle upward and back; name each change of state it goes through on the way.",
        "evaporation then condensation",
    ),
    (
        "estimating sums by rounding",
        "Round each addend to the nearest ten first; how far can the estimate drift from the exact sum, and does it matter here?",
        "about one hundred forty",
    ),
)


def _envelope(
    family: ReleaseFamily,
    ledger: SourceCardLedger,
    i: int,
    card_id: str,
    source_id: str,
    **over: Any,
) -> dict[str, Any]:
    stored = ledger.current(card_id, "2026-01")
    assert stored is not None, card_id
    env: dict[str, Any] = {
        "recordKind": family.record_kind,
        "recordId": f"{family.record_kind}-{i:04d}",
        "releasePurpose": family.release_purpose,
        "sourceCardId": card_id,
        "sourceCardVersion": "2026-01",
        "sourceCardDigest": card_digest(stored["card"]),
        "rightsSourceId": source_id,
        "acquisitionReceiptDigest": ACQUISITION_DIGEST,
        "extractionReceiptDigest": EXTRACTION_DIGEST,
        "sourceDocumentId": f"doc-{card_id}-{i:02d}",
        "templateFamily": f"tpl-{i % 3}",
        "skillFamily": f"skill-{i % 3}",
        "learnerSurrogate": None,
        "tenantSurrogate": None,
        "eventTime": None,
        "language": "en",
        "gradeBand": _GRADES[i % 2],
        "subject": _SUBJECTS[i % 2],
        "jurisdiction": "US",
        "authorityId": f"auth-{card_id}",
        "dataOrigin": "real",
    }
    env.update(over)
    return env


def fixture_records(family_id: str, ledger: SourceCardLedger) -> list[dict[str, Any]]:
    family = RELEASE_FAMILIES[family_id]
    sources = FAMILY_SOURCES[family_id]
    out: list[dict[str, Any]] = []
    for i in range(6):
        card_id, source_id = sources[i % 2]
        if family_id == "aivo_educore_sft":
            out.append(
                _envelope(
                    family,
                    ledger,
                    i,
                    card_id,
                    source_id,
                    tutor=("nova", "sage")[i % 2],
                    generator=("template-v1", "template-v2")[i % 2],
                    content={
                        "prompt": f"A learner is stuck on {_TOPICS[i][0]} and asks the tutor for a hint.",
                        "response": _TOPICS[i][1],
                        "referenceAnswer": _TOPICS[i][2],
                        "learnerAnswerCorrect": False,
                    },
                )
            )
        elif family_id == "aivo_embed_pairs":
            out.append(
                _envelope(
                    family,
                    ledger,
                    i,
                    card_id,
                    source_id,
                    generator=("pair-miner-v1", "pair-miner-v2")[i % 2],
                    content={
                        "anchor": f"Lesson on {_TOPICS[i][0]}: {_TOPICS[i][1]}",
                        "positive": f"Objective: learners can explain {_TOPICS[i][0]} in their own words.",
                    },
                )
            )
        elif family_id == "curriculum_reference_graph":
            out.append(
                _envelope(
                    family,
                    ledger,
                    i,
                    card_id,
                    source_id,
                    jurisdiction=("GB", "US")[i % 2],
                    content={
                        "nodeId": f"{card_id}@2026-01#STD.{i}",
                        "parentNodeId": f"{card_id}@2026-01#STD" if i % 2 else None,
                        "code": f"STD.{i}",
                        "label": f"Standard {i}: {_TOPICS[i][0]}",
                        "objectiveText": f"Learners can explain {_TOPICS[i][0]}: {_TOPICS[i][1]}",
                        "notes": None,
                    },
                )
            )
        elif family_id in ("aivo_kt_event_sequences", "aivo_policy_logged_decisions"):
            tenant = "tn-01" if i < 3 else "tn-02"
            base = 3 if i < 3 else 7
            content = (
                {
                    "events": [
                        {
                            "skillId": f"skill-{i % 3}",
                            "correct": bool((i + j) % 2),
                            "latencyMs": 1000 + 100 * i + 10 * j,
                        }
                        for j in range(4)
                    ]
                }
                if family_id == "aivo_kt_event_sequences"
                else {
                    "state": {"mastery": round(0.3 + 0.1 * i, 2)},
                    "action": f"scaffold-{i % 3}",
                    "propensity": 0.25,
                    "outcome": {"reward": round(0.1 * i, 2)},
                }
            )
            out.append(
                _envelope(
                    family,
                    ledger,
                    i,
                    card_id,
                    source_id,
                    templateFamily=None,
                    skillFamily=f"skill-{i % 3}",
                    learnerSurrogate=f"ls-{i:03d}",
                    tenantSurrogate=tenant,
                    eventTime=f"2026-0{base}-0{(i % 3) + 1}T10:00:00Z",
                    content=content,
                )
            )
        elif family_id == "evaluation_only_suites":
            out.append(
                _envelope(
                    family,
                    ledger,
                    i,
                    card_id,
                    source_id,
                    content={
                        "item": f"Held-out item {i} on {_TOPICS[i][0]}: {_TOPICS[i][1]}",
                        "answer": _TOPICS[i][2],
                        "rubric": "exact-phrase",
                    },
                )
            )
    return out


# ── Requests ────────────────────────────────────────────────────────


def fixture_request(
    family_id: str,
    ledger: SourceCardLedger | None = None,
    version: str = "1.0.0",
    **over: Any,
) -> FamilyReleaseRequest:
    family = RELEASE_FAMILIES[family_id]
    ledger = ledger if ledger is not None else decided_fixture_ledger()
    sources = FAMILY_SOURCES[family_id]
    rights = RightsLedger()
    for card_id, source_id in sources:
        rights.add(rights_for(family, source_id, card_id))
    records = fixture_records(family_id, ledger)
    training_hashes: tuple[str, ...] = ()
    if family.purpose_class == "evaluation":
        training_hashes = tuple(
            sha256_hex(f"training text {i}".encode()) for i in range(3)
        )  # nothing in the eval set overlaps
    fields: dict[str, Any] = {
        "family_id": family_id,
        "dataset_name": f"fx-{family_id.replace('_', '-')}",
        "dataset_version": version,
        "records": records,
        "manifest": manifest_for(family, sources),
        "rights": rights,
        "source_cards": ledger,
        "known_receipt_digests": (ACQUISITION_DIGEST, EXTRACTION_DIGEST),
        "eval_items": list(EVAL_ITEMS) if family.purpose_class != "evaluation" else [],
        "training_document_hashes": training_hashes,
        "releaser": RELEASER,
        "now": NOW,
        "clock_source": "override",
    }
    fields.update(over)
    return FamilyReleaseRequest(**fields)


def with_records(
    request: FamilyReleaseRequest, records: list[dict[str, Any]]
) -> FamilyReleaseRequest:
    request.records = records
    return request


def write_request_files(request: FamilyReleaseRequest, root: Path) -> dict[str, Path]:
    """Materialise a request for the CLI: records.jsonl, rights.json,
    manifest.json, cards dir (with decisions), receipts, eval items."""
    root.mkdir(parents=True, exist_ok=True)
    paths = {
        "records": root / "records.jsonl",
        "rights": root / "rights-ledger.json",
        "manifest": root / "corpus-manifest.json",
        "cards": root / "source-cards",
        "receipts": root / "receipts",
        "eval": root / "eval-items.jsonl",
        "request": root / "request.json",
    }
    paths["records"].write_text(
        "".join(json.dumps(r, sort_keys=True, ensure_ascii=False) + "\n" for r in request.records),
        encoding="utf-8",
    )
    paths["rights"].write_text(
        json.dumps(request.rights.to_dict(), indent=2, sort_keys=True) + "\n"
    )
    request.manifest.save(paths["manifest"])
    request.source_cards.export_cards(paths["cards"])
    paths["receipts"].mkdir(exist_ok=True)
    (paths["receipts"] / "acquisition.json").write_text(
        json.dumps(ACQUISITION_RECEIPT, sort_keys=True)
    )
    (paths["receipts"] / "extraction.json").write_text(
        json.dumps(EXTRACTION_RECEIPT, sort_keys=True)
    )
    paths["eval"].write_text(
        "".join(json.dumps({"id": i, "text": t}) + "\n" for i, t in request.eval_items),
        encoding="utf-8",
    )
    paths["request"].write_text(
        json.dumps(
            {
                "family": request.family_id,
                "datasetName": request.dataset_name,
                "datasetVersion": request.dataset_version,
                "releaser": request.releaser,
                "caps": request.caps,
                "evalShare": request.eval_share,
                "previousReleaseId": request.previous_release_id,
                "trainingDocumentHashes": list(request.training_document_hashes),
            },
            indent=2,
            sort_keys=True,
        )
        + "\n"
    )
    return paths


def clone_request(request: FamilyReleaseRequest, **over: Any) -> FamilyReleaseRequest:
    return replace(request, **over)


def resigned_plan(
    plan: dict[str, Any], keyring: SigningKeyring = KEYRING, **manifest_over: Any
) -> dict[str, Any]:
    """A seed plan whose release manifest was changed and whose receipt was
    RE-SIGNED with the key — what a releaser holding the shared key could
    produce. Receipt binding therefore HOLDS, and only the rule under test
    (a cross-family predecessor, an override clock, …) can refuse it."""
    from aivo_ml.acquisition.receipts import sign_document
    from aivo_ml.corpus.release_families import RELEASE_SIGNER
    from aivo_ml.corpus.seeding import seed_plan_digest

    out: dict[str, Any] = json.loads(json.dumps(plan))
    manifest = out["releaseManifest"]
    manifest.update(manifest_over)
    digest = digest_of(manifest)
    receipt = {k: v for k, v in out["receipt"].items() if k not in ("signature", "unsignedAllowed")}
    receipt["releaseManifestDigest"] = digest
    for key, value in manifest_over.items():
        if key in receipt:
            receipt[key] = value
    out["receipt"] = {
        **receipt,
        "signature": sign_document(receipt, RELEASE_SIGNER, keyring, NOW),
        "unsignedAllowed": False,
    }
    out["releaseManifestDigest"] = digest
    for key, value in manifest_over.items():
        if key in out:
            out[key] = value
    out.pop("seedDigest", None)
    out["seedDigest"] = seed_plan_digest(out)
    return out
