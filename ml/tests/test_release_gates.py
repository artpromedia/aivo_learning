"""Dataset rights + privacy release-gate tests (Prompt 02, WS2).

Every fixture here is SYNTHETIC — invented names, ids and texts that
exist only in this file. No real learner content anywhere.
"""

from __future__ import annotations

import hashlib

import pytest

from aivo_ml.corpus.manifest import CorpusManifest, CorpusShard, CorpusSource
from aivo_ml.corpus.release_gates import (
    DatasetReleaseRefused,
    release_dataset,
    scan_document_identifiers,
)
from aivo_ml.corpus.rights import RightsLedger, SourceRights

KEY = {"AIVO_TRAINING_RECEIPT_KEY_V1": "test-key-release-gates"}


@pytest.fixture(autouse=True)
def _signing_key(monkeypatch):
    for name, value in KEY.items():
        monkeypatch.setenv(name, value)


def _shard(text: str) -> CorpusShard:
    return CorpusShard(
        path="shards/a.jsonl",
        sha256=hashlib.sha256(text.encode()).hexdigest(),
        bytes_=len(text.encode()),
        documents=1,
    )


def make_source(source_id="synthetic.lessons", license="CC0-1.0", origin="synthetic"):
    return CorpusSource(
        id=source_id,
        title="Synthetic lesson texts (test fixture)",
        license=license,
        provenance="generated-by-tests://synthetic",
        data_origin=origin,
        shards=(_shard("synthetic"),),
    )


def make_rights(source_id="synthetic.lessons", **overrides):
    defaults = dict(  # noqa: C408 — kwargs style mirrors SourceRights signature
        source_id=source_id,
        owner="Aivo (synthetic fixture)",
        origin="synthetic-generator",
        license_or_grant="CC0-1.0",
        commercial_training_permission="granted",
        child_data_status="none",
        consent_basis="not-applicable-no-personal-data",
        permitted_purposes=("model_training", "evaluation"),
        retention_rule="delete-after-5-years",
        deletion_rule="cascade-on-request-within-30-days",
        jurisdiction="US",
        reviewer="privacy.reviewer",
        review_date="2026-08-28",
        source_hash="a" * 64,
    )
    defaults.update(overrides)
    return SourceRights(**defaults)


CLEAN_DOCS = [
    ("doc-1", "Photosynthesis converts light energy into chemical energy in plants."),
    ("doc-2", "A fraction names equal parts of a whole; the denominator counts the parts."),
]
EVAL_ITEMS = [("eval-1", "Name the process by which plants convert light into stored energy.")]


def run_release(manifest=None, ledger=None, docs=None, evals=None, **kwargs):
    if manifest is None:
        manifest = CorpusManifest(
            name="synthetic-corpus", version="1.0.0", sources=(make_source(),)
        )
    if ledger is None:
        ledger = RightsLedger()
        ledger.add(make_rights())
    return release_dataset(
        manifest,
        ledger,
        docs if docs is not None else CLEAN_DOCS,
        evals if evals is not None else EVAL_ITEMS,
        dataset_name="aivo-ali-sft",
        dataset_version="0.1.0-test",
        **kwargs,
    )


# ── Happy path ────────────────────────────────────────────────────────


def test_clean_release_produces_all_eight_artifacts_signed():
    bundle = run_release()
    for artifact in (
        "deIdentificationReport",
        "rightsLedger",
        "exclusionManifest",
        "dedupReport",
        "contaminationReport",
        "memorizationRiskReport",
        "datasetManifest",
        "datasetReceipt",
    ):
        assert artifact in bundle, artifact
    receipt = bundle["datasetReceipt"]
    assert receipt["outcome"] == "released"
    assert receipt["signature"] is not None
    assert receipt["signature"]["alg"] == "hmac-sha256"
    assert bundle["datasetManifest"]["dataOrigin"] == "synthetic"


# ── Rights gates fail closed ──────────────────────────────────────────


def test_missing_rights_record_blocks_release():
    ledger = RightsLedger()  # empty: no record for the source
    with pytest.raises(DatasetReleaseRefused) as exc:
        run_release(ledger=ledger)
    assert any("missing-rights-record" in i for i in exc.value.issues)


def test_unclear_commercial_permission_blocks_release():
    ledger = RightsLedger()
    ledger.add(make_rights(commercial_training_permission="unclear"))
    with pytest.raises(DatasetReleaseRefused) as exc:
        run_release(ledger=ledger)
    assert any("commercial-training-permission-not-granted" in i for i in exc.value.issues)


def test_revoked_source_blocks_release():
    ledger = RightsLedger()
    ledger.add(make_rights(revoked=True))
    with pytest.raises(DatasetReleaseRefused) as exc:
        run_release(ledger=ledger)
    assert any("source-revoked" in i for i in exc.value.issues)


def test_missing_training_purpose_blocks_release():
    ledger = RightsLedger()
    ledger.add(make_rights(permitted_purposes=("evaluation",)))
    with pytest.raises(DatasetReleaseRefused) as exc:
        run_release(ledger=ledger)
    assert any("purpose-not-permitted" in i for i in exc.value.issues)


def test_child_data_without_authorization_blocks_release():
    ledger = RightsLedger()
    ledger.add(make_rights(child_data_status="possible", consent_basis="license-grant"))
    with pytest.raises(DatasetReleaseRefused) as exc:
        run_release(ledger=ledger)
    assert any("child-data-without-authorization-basis" in i for i in exc.value.issues)


def test_pseudonymous_id_alone_is_not_deidentified():
    ledger = RightsLedger()
    ledger.add(make_rights(pseudonymized_only=True))
    with pytest.raises(DatasetReleaseRefused) as exc:
        run_release(ledger=ledger)
    assert any("pseudonymous-id-is-not-deidentified" in i for i in exc.value.issues)


@pytest.mark.parametrize(
    "field,value,marker",
    [
        ("contains_raw_photographs", True, "raw-photographs-present"),
        ("contains_raw_voice_recordings", True, "raw-voice-recordings-present"),
        ("behavioral_history_granularity", "exact", "exact-behavioral-history-present"),
        ("copyrighted_textbook_review", "unreviewed", "unreviewed-copyrighted-textbook-content"),
        ("unresolved_deletion_requests", 2, "unresolved-deletion-requests"),
    ],
)
def test_structural_rights_flags_block_release(field, value, marker):
    ledger = RightsLedger()
    ledger.add(make_rights(**{field: value}))
    with pytest.raises(DatasetReleaseRefused) as exc:
        run_release(ledger=ledger)
    assert any(marker in i for i in exc.value.issues)


# ── Identifier gates (synthetic fixtures) ─────────────────────────────


@pytest.mark.parametrize(
    "text,expected_class",
    [
        ("Contact jane.doe@example.test for details.", "email"),
        ("Call (555) 123-4567 tomorrow.", "phone-us"),
        ("Learner PIN: 48213 unlocks the tablet.", "learner-pin"),
        ("Student ID: SYN-99213 was absent.", "student-id"),
        ("District ID 4471 covers the area.", "district-id"),
        ("See IEP #20481 for accommodations.", "iep-document-id"),
        ("The learner was diagnosed with a synthetic condition.", "diagnosis-identifiable"),
        ("Dear Parent, please review the attached notes.", "care-team-communication"),
        ("Mrs. Fakename raised a concern.", "learner-name-honorific"),
        ("At 10:32 am he left the room; behavior incident #12.", "exact-behavioral-history"),
        ("attachment: recess_photo.jpg from the classroom.", "raw-media-reference"),
    ],
)
def test_identifier_classes_are_detected_and_block_release(text, expected_class):
    hits = scan_document_identifiers("doc-x", text)
    assert any(h.pattern == expected_class for h in hits), [h.pattern for h in hits]
    with pytest.raises(DatasetReleaseRefused) as exc:
        run_release(docs=[*CLEAN_DOCS, ("doc-x", text)])
    assert any("identifiers-present" in i for i in exc.value.issues)
    excluded = exc.value.bundle["exclusionManifest"]["excluded"]
    assert any(row["docId"] == "doc-x" for row in excluded)


def test_deid_report_masks_excerpts():
    hits = scan_document_identifiers("d", "Contact jane.doe@example.test now")
    assert all("jane.doe@example.test" not in h.masked_excerpt for h in hits)


def test_eval_contamination_blocks_release():
    leaky = [
        *CLEAN_DOCS,
        ("doc-leak", "Name the process by which plants convert light into stored energy."),
    ]
    with pytest.raises(DatasetReleaseRefused) as exc:
        run_release(docs=leaky)
    assert any("evaluation-contamination" in i for i in exc.value.issues)


def test_unsigned_release_fails_closed_without_optin(monkeypatch):
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1", raising=False)
    with pytest.raises(DatasetReleaseRefused) as exc:
        run_release()
    assert any("signing-unavailable" in i for i in exc.value.issues)
    bundle = run_release(allow_unsigned=True)
    assert bundle["datasetReceipt"]["signature"] is None


def test_failure_bundle_still_carries_reports_and_refused_receipt():
    ledger = RightsLedger()
    ledger.add(make_rights(commercial_training_permission="denied"))
    with pytest.raises(DatasetReleaseRefused) as exc:
        run_release(ledger=ledger)
    bundle = exc.value.bundle
    assert bundle["datasetReceipt"]["outcome"] == "refused"
    assert bundle["deIdentificationReport"]["scannedDocuments"] == 2
