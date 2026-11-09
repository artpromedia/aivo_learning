"""Training-source card registry (CC-11) against the real migrated schema
(DATABASE_URL required; migration 0250 applied on top of 0214).

Proves, end to end over the DB-backed API: idempotent import + supersede on
changed evidence, signed append-only two-person decisions, self-approval
and unauthorized-role refusal, the 0250 manifest gate refusing an external
source without an eligible card chain (and the collection-laundering
check), revocation propagation through the 0214 tombstone path to
manifests and campaigns, and the append-only decision table.

Every card is a SYNTHETIC fixture shared with the ml + TS suites.
"""

from __future__ import annotations

import copy
import hashlib
import json
import os
import time
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError

TOKEN = {"x-service-token": "test-token"}
RUNNER = {"x-runner-token": "runner-token"}

IMPORTER = "11111111-1111-4111-8111-111111111111"
LEGAL_A = "22222222-2222-4222-8222-222222222222"
ADMIN_B = "33333333-3333-4333-8333-333333333333"
AUDITOR = "44444444-4444-4444-8444-444444444444"

REPO_ROOT = Path(__file__).resolve().parents[3]
FIXTURES = REPO_ROOT / "ml" / "tests" / "fixtures" / "source-cards"

TABLES = [
    "training_source_card_decisions",
    "training_source_cards",
    "training_campaign_events",
    "training_campaign_manifests",
    "training_campaigns",
    "base_model_registry",
    "synthetic_generation_runs",
    "training_source_revocations",
    "training_dataset_approvals",
    "training_dataset_reports",
    "training_dataset_shards",
    "training_dataset_manifest_sources",
    "training_dataset_manifests",
    "training_use_grants",
    "training_sources",
]


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")
    monkeypatch.setenv("AIVO_TRAINING_RUNNER_TOKEN", "runner-token")
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "test-receipt-key")


@pytest.fixture()
def db():
    """The real migrated schema. Every registry-backed test depends on this
    fixture (directly or through `client`); the pure RBAC-parity test below
    does not and runs everywhere."""
    url = os.environ.get("DATABASE_URL")
    if not url:
        pytest.skip("DATABASE_URL required (registry-backed tests)")
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql+psycopg2://", 1)
    elif url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+psycopg2://", 1)
    engine = create_engine(url)
    with engine.begin() as conn:
        for user_id, name in (
            (IMPORTER, "Discovery Importer"),
            (LEGAL_A, "Legal Reviewer A"),
            (ADMIN_B, "Platform Admin B"),
            (AUDITOR, "Auditor C"),
        ):
            conn.execute(
                text(
                    """INSERT INTO users (id, name, role) VALUES
                       (CAST(:id AS uuid), :name, 'PLATFORM_ADMIN')
                       ON CONFLICT (id) DO NOTHING"""
                ),
                {"id": user_id, "name": name},
            )
        conn.execute(text(f"TRUNCATE {', '.join(TABLES)} CASCADE"))
    yield engine
    engine.dispose()


@pytest.fixture()
def client(db):
    from model_serving_svc.main import app

    with TestClient(app) as c:
        yield c


def fixture(name: str) -> dict:
    return json.loads((FIXTURES / f"{name}.json").read_text(encoding="utf-8"))


def _import(client, *cards, actor=IMPORTER, expect=200):
    res = client.post(
        "/api/model-serving/internal/model-program/source-cards/import",
        json={"cards": list(cards), "actorId": actor},
        headers=TOKEN,
    )
    assert res.status_code == expect, res.text
    return res.json()


def _get(client, card_id):
    res = client.get(f"/api/model-serving/model-program/source-cards/{card_id}")
    assert res.status_code == 200, res.text
    return res.json()


def _decide(
    client, card_id, actor, role, classification, rationale="Reviewed the snapshot.", **extra
):
    seen = extra.pop("cardDigestSeen", None) or _get(client, card_id)["sourceCard"]["card_digest"]
    return client.post(
        f"/api/model-serving/internal/model-program/source-cards/{card_id}/decide",
        json={
            "actorId": actor,
            "actorRole": role,
            "classification": classification,
            "rationale": rationale,
            "cardDigestSeen": seen,
            **extra,
        },
        headers=TOKEN,
    )


def _grant_training(client, card_id):
    res = _decide(client, card_id, LEGAL_A, "legal-compliance", "TRAINING_CANDIDATE")
    assert res.status_code == 200, res.text
    assert res.json()["state"] == "pending_second_approval"
    res = _decide(client, card_id, ADMIN_B, "platform-admin", "TRAINING_CANDIDATE")
    assert res.status_code == 200, res.text
    assert res.json()["state"] == "decided" and res.json()["trainingEligible"] is True
    return res.json()


def _import_chain(client):
    out = _import(
        client,
        fixture("gb-nc-2014-collection"),
        fixture("gb-nc-2014-maths-ks1"),
        fixture("gb-nc-2014-maths-ks1-figure"),
    )
    by_source = {r["sourceId"]: r for r in out["results"]}
    return (
        by_source["gb-dfe-nc-2014"]["cardId"],
        by_source["gb-dfe-nc-2014-maths-ks1"]["cardId"],
        by_source["gb-dfe-nc-2014-maths-ks1-fig2"]["cardId"],
    )


def _bound_provenance(card: dict) -> dict:
    """provenance that BINDS a 0214 registration to `card`: the card's own
    URL and retrieval digest, plus the card id/version it names."""
    return {
        "url": card["sourceUrl"],
        "contentSha256": card["retrievalEvidence"]["contentSha256"],
        "sourceCardId": card["sourceId"],
        "sourceCardVersion": card["version"],
    }


def _register_external_source(client, card: dict, snapshot_extra=None, **overrides):
    """Register an external-class training source bound to `card` (same URL,
    licence-snapshot digest and retrieval digest the card holds)."""
    body = {
        "sourceKey": f"oer:{card['sourceId']}-{uuid.uuid4().hex[:6]}",
        "sourceClass": "open_license",
        "title": "External open-licence corpus",
        "rightsHolder": "Crown copyright",
        "licenseIdentifier": "public-domain",
        "licenseSnapshot": {
            "licenseIdentifier": card["licence"]["identifier"],
            "textSha256": card["licence"]["snapshot"]["sha256"],
            **(snapshot_extra or {}),
        },
        "provenance": _bound_provenance(card),
        "dataOrigin": "real",
        "actorId": IMPORTER,
    }
    body.update(overrides)
    res = client.post("/api/model-serving/internal/model-program/sources", json=body, headers=TOKEN)
    assert res.status_code == 200, res.text
    return res.json()["sourceId"]


def _grant(client, source_id):
    res = client.post(
        f"/api/model-serving/internal/model-program/sources/{source_id}/grants",
        json={
            "scope": {"familyMembers": ["aivo-educore"], "uses": ["pretrain"]},
            "evidenceReference": "AGR-OGL-2026-001",
            "actorId": IMPORTER,
        },
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text


class _DbRefused:
    """The untouched 0214 build route does not catch the 0250 trigger's
    IntegrityError, so the TestClient re-raises it; this stands in for the
    refused response (the manifest-source row is never written)."""

    status_code = 500

    def __init__(self, text: str):
        self.text = text


def _build_manifest(client, source_id, name=None):
    res = client.post(
        "/api/model-serving/internal/model-program/manifests",
        json={
            "datasetName": name or f"ds-{uuid.uuid4().hex[:8]}",
            "version": 1,
            "actorId": IMPORTER,
        },
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    manifest_id = res.json()["manifestId"]
    try:
        build = client.post(
            f"/api/model-serving/internal/model-program/manifests/{manifest_id}/build",
            json={
                "manifestDigest": "sha256:" + uuid.uuid4().hex * 2,
                "sources": [{"sourceId": source_id, "documentCount": 10, "tokenCount": 1000}],
                "shards": [
                    {"shardIndex": 0, "sha256": "c" * 64, "byteSize": 4096, "storageKey": "shard-0"}
                ],
                "actorId": IMPORTER,
            },
            headers=TOKEN,
        )
    except IntegrityError as exc:
        return manifest_id, _DbRefused(str(exc.orig))
    return manifest_id, build


# ── Import ───────────────────────────────────────────────────────────


def test_duplicate_import_idempotent(client):
    card = fixture("gb-nc-2014-collection")
    first = _import(client, card)["results"][0]
    assert first["outcome"] == "created" and first["state"] == "awaiting_review"
    assert first["suggestedClassification"] == "TRAINING_CANDIDATE"
    again = _import(client, copy.deepcopy(card), actor=LEGAL_A)["results"][0]
    assert again["outcome"] == "duplicate"
    assert again["cardId"] == first["cardId"] and again["revision"] == 1
    listing = client.get("/api/model-serving/model-program/source-cards").json()
    assert len(listing["sourceCards"]) == 1


def test_changed_terms_create_new_version_and_reopen_review(client):
    card = fixture("gb-nc-2014-collection")
    card_id = _import(client, card)["results"][0]["cardId"]
    _grant_training(client, card_id)
    changed = fixture("gb-nc-2014-collection")
    changed["licence"]["snapshot"]["sha256"] = hashlib.sha256(b"new terms").hexdigest()
    res = _import(client, changed)["results"][0]
    assert res["outcome"] == "superseded-previous"
    assert res["supersededCardIds"] == [card_id] and res["revision"] == 2
    assert res["state"] == "awaiting_review"
    old = _get(client, card_id)
    assert old["sourceCard"]["state"] == "superseded"
    assert old["sourceCard"]["training_eligible"] is False
    new = _get(client, res["cardId"])
    assert new["decisions"] == []  # decisions never carry over
    assert "self:no-decision" in new["gate"]["blockers"]
    # Deciding the superseded revision is refused.
    res = _decide(
        client,
        card_id,
        LEGAL_A,
        "legal-compliance",
        "REJECTED",
        cardDigestSeen=old["sourceCard"]["card_digest"],
    )
    assert res.status_code == 409
    assert any("card-superseded" in i for i in res.json()["detail"]["issues"])


def test_missing_evidence_import_is_all_or_nothing(client):
    good = fixture("gb-nc-2014-collection")
    bad = fixture("invalid-missing-evidence")
    res = client.post(
        "/api/model-serving/internal/model-program/source-cards/import",
        json={"cards": [good, bad], "actorId": IMPORTER},
        headers=TOKEN,
    )
    assert res.status_code == 422
    detail = res.json()["detail"]
    assert detail["error"] == "import_rejected"
    assert detail["invalidCards"][0]["index"] == 1
    assert "$.retrievalEvidence:required" in detail["invalidCards"][0]["issues"]
    assert client.get("/api/model-serving/model-program/source-cards").json()["sourceCards"] == []


# ── Decisions ────────────────────────────────────────────────────────


def test_two_person_signed_grant_is_append_only_and_attributable(client, db):
    card_id = _import(client, fixture("gb-nc-2014-collection"))["results"][0]["cardId"]
    detail = _get(client, card_id)
    assert detail["sourceCard"]["state"] == "awaiting_review"
    assert detail["sourceCard"]["suggested_classification"] == "TRAINING_CANDIDATE"
    granted = _grant_training(client, card_id)
    assert sorted(granted["approvers"]) == sorted([LEGAL_A, ADMIN_B])
    detail = _get(client, card_id)
    assert detail["sourceCard"]["classification"] == "TRAINING_CANDIDATE"
    assert detail["sourceCard"]["training_eligible"] is True
    assert detail["gate"]["blockers"] == []
    assert [d["signatureVerification"] for d in detail["decisions"]] == ["verified", "verified"]
    assert {d["decided_by"] for d in detail["decisions"]} == {LEGAL_A, ADMIN_B}
    for d in detail["decisions"]:
        assert d["event"]["signature"]["alg"] == "hmac-sha256"
        assert d["card_digest_seen"] == detail["sourceCard"]["card_digest"]
    # Append-only: the decision table refuses UPDATE and DELETE.
    with db.begin() as conn, pytest.raises(IntegrityError):
        conn.execute(text("UPDATE training_source_card_decisions SET rationale = 'edited'"))
    with db.begin() as conn, pytest.raises(IntegrityError):
        conn.execute(text("DELETE FROM training_source_card_decisions"))
    with db.begin() as conn:
        assert (
            conn.execute(text("SELECT count(*) FROM training_source_card_decisions")).scalar_one()
            == 2
        )


def test_self_approval_refused(client):
    card = fixture("gb-nc-2014-collection")
    card["automation"]["discoveredBy"] = LEGAL_A  # the discoverer is a reviewer
    card_id = _import(client, card)["results"][0]["cardId"]
    res = _decide(client, card_id, LEGAL_A, "legal-compliance", "TRAINING_CANDIDATE")
    assert res.status_code == 409
    assert (
        "self-approval-refused:discoverer-or-importer-cannot-decide"
        in res.json()["detail"]["issues"]
    )
    res = _decide(client, card_id, IMPORTER, "platform-admin", "REJECTED")
    assert res.status_code == 409
    assert (
        "self-approval-refused:discoverer-or-importer-cannot-decide"
        in res.json()["detail"]["issues"]
    )
    # The same reviewer cannot supply both approvals.
    assert (
        _decide(client, card_id, ADMIN_B, "platform-admin", "TRAINING_CANDIDATE").status_code == 200
    )
    res = _decide(client, card_id, ADMIN_B, "platform-admin", "TRAINING_CANDIDATE")
    assert res.status_code == 409
    assert "duplicate-approver:second-approval-must-differ" in res.json()["detail"]["issues"]
    assert _get(client, card_id)["sourceCard"]["state"] == "pending_second_approval"


def test_cross_tenant_operator_authorization_refused(client):
    card_id = _import(client, fixture("gb-nc-2014-collection"))["results"][0]["cardId"]
    digest = _get(client, card_id)["sourceCard"]["card_digest"]
    # An auditor / curriculum reviewer / tenant admin seat is refused outright.
    for role in ("auditor", "curriculum-reviewer", "tenant-admin", "ml-platform-engineer"):
        res = _decide(client, card_id, AUDITOR, role, "TRAINING_CANDIDATE", cardDigestSeen=digest)
        assert res.status_code == 403, res.text
        assert any("actorRole:not-authorized" in i for i in res.json()["detail"]["issues"])
    # A body cannot claim a role the session does not hold.
    res = client.post(
        f"/api/model-serving/internal/model-program/source-cards/{card_id}/decide",
        json={
            "actorId": AUDITOR,
            "actorRole": "legal-compliance",
            "classification": "REJECTED",
            "rationale": "x",
            "cardDigestSeen": digest,
        },
        headers={**TOKEN, "x-aivo-active-role": "auditor"},
    )
    assert res.status_code == 403
    assert any("does-not-match-session-role" in i for i in res.json()["detail"]["issues"])
    # The runner credential can never reach a rights decision; no credential is 401.
    res = client.post(
        f"/api/model-serving/internal/model-program/source-cards/{card_id}/decide",
        json={
            "actorId": LEGAL_A,
            "actorRole": "legal-compliance",
            "classification": "REJECTED",
            "rationale": "x",
            "cardDigestSeen": digest,
        },
        headers=RUNNER,
    )
    assert res.status_code in (401, 403), res.text
    res = client.post(
        f"/api/model-serving/internal/model-program/source-cards/{card_id}/decide",
        json={
            "actorId": LEGAL_A,
            "actorRole": "legal-compliance",
            "classification": "REJECTED",
            "rationale": "x",
            "cardDigestSeen": digest,
        },
    )
    assert res.status_code == 401, res.text
    assert _get(client, card_id)["decisions"] == []


def test_decision_cannot_widen_the_evidence(client):
    for name, code in (
        ("ccss-terms-ambiguous", "decision-contradicts-evidence:licence.model_training_unclear"),
        ("oak-pre-2022-lesson", "decision-contradicts-evidence:licence.noncommercial"),
        ("im-nd-edition", "decision-contradicts-evidence:licence.no_derivatives"),
        ("expired-commercial-grant", "decision-contradicts-evidence:terms.expired"),
        ("ngss-trademark-only", "decision-contradicts-evidence:licence.trademark_restricted"),
        ("third-party-unresolved", "decision-contradicts-evidence:third_party.unresolved"),
    ):
        card_id = _import(client, fixture(name))["results"][0]["cardId"]
        res = _decide(client, card_id, LEGAL_A, "legal-compliance", "TRAINING_CANDIDATE")
        assert res.status_code == 409, name
        assert code in res.json()["detail"]["issues"], name
        # Narrowing on the same evidence is recorded.
        assert (
            _decide(
                client, card_id, LEGAL_A, "legal-compliance", "REFERENCE_OR_RAG_ONLY"
            ).status_code
            == 200
        )
        detail = _get(client, card_id)
        assert detail["sourceCard"]["classification"] == "REFERENCE_OR_RAG_ONLY"
        assert (
            "self:classification-never-passes-training-gate:REFERENCE_OR_RAG_ONLY"
            in detail["gate"]["blockers"]
        )


def test_stale_digest_and_missing_signing_key_fail_closed(client, monkeypatch):
    card_id = _import(client, fixture("gb-nc-2014-collection"))["results"][0]["cardId"]
    res = _decide(
        client,
        card_id,
        LEGAL_A,
        "legal-compliance",
        "REJECTED",
        cardDigestSeen="sha256:" + "0" * 64,
    )
    assert res.status_code == 409
    assert "card-digest-seen-mismatch" in res.json()["detail"]["issues"]
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1")
    res = _decide(client, card_id, LEGAL_A, "legal-compliance", "REJECTED")
    assert res.status_code == 503
    assert any("signing-unavailable" in i for i in res.json()["detail"]["issues"])
    assert _get(client, card_id)["decisions"] == []


# ── Manifest gate (0250 trigger) ─────────────────────────────────────


def test_external_source_cannot_enter_manifest_without_eligible_card(client, db):
    collection_id, doc_id, figure_id = _import_chain(client)
    # 1. A registration without a card id is refused by the validator.
    res = client.post(
        "/api/model-serving/internal/model-program/sources",
        json={
            "sourceKey": "oer:no-card",
            "sourceClass": "open_license",
            "title": "x",
            "rightsHolder": "x",
            "licenseIdentifier": "public-domain",
            "licenseSnapshot": {"licenseIdentifier": "OGL-UK-3.0"},
            "provenance": {"url": "https://fixture.example.invalid/x"},
            "dataOrigin": "real",
            "actorId": IMPORTER,
        },
        headers=TOKEN,
    )
    assert res.status_code == 422
    assert "provenance.sourceCardId:required-for-open_license" in res.json()["detail"]["issues"]
    # 2. Undecided card ⇒ the DB gate refuses the manifest row.
    source_id = _register_external_source(client, fixture("gb-nc-2014-maths-ks1"))
    _grant(client, source_id)
    with db.begin() as conn, pytest.raises(IntegrityError) as exc:
        conn.execute(
            text(
                """INSERT INTO training_dataset_manifests (dataset_name, version, data_origin, created_by)
                   VALUES ('gate-probe', 1, 'real', CAST(:actor AS uuid)) RETURNING id"""
            ),
            {"actor": IMPORTER},
        )
        mid = conn.execute(
            text("SELECT id FROM training_dataset_manifests WHERE dataset_name = 'gate-probe'")
        ).scalar_one()
        conn.execute(
            text(
                """INSERT INTO training_dataset_manifest_sources (manifest_id, source_id, license_snapshot)
                   VALUES (:mid, CAST(:sid AS uuid), '{}'::jsonb)"""
            ),
            {"mid": mid, "sid": source_id},
        )
    assert "source-card-gate" in str(exc.value.orig)
    assert "undecided" in str(exc.value.orig)
    # 3. Deciding the document alone is not enough: its parent collection is undecided.
    _grant_training(client, doc_id)
    with db.begin() as conn, pytest.raises(IntegrityError) as exc:
        mid = conn.execute(
            text(
                """INSERT INTO training_dataset_manifests (dataset_name, version, data_origin, created_by)
                   VALUES ('gate-probe-2', 1, 'real', CAST(:actor AS uuid)) RETURNING id"""
            ),
            {"actor": IMPORTER},
        ).scalar_one()
        conn.execute(
            text(
                """INSERT INTO training_dataset_manifest_sources (manifest_id, source_id, license_snapshot)
                   VALUES (:mid, CAST(:sid AS uuid), '{}'::jsonb)"""
            ),
            {"mid": mid, "sid": source_id},
        )
    assert "gb-dfe-nc-2014:awaiting_review" in str(exc.value.orig)
    # 4. Decided chain, but the third-party figure under the document is
    #    REJECTED and not excluded ⇒ the document cannot launder it.
    _grant_training(client, collection_id)
    assert _decide(client, figure_id, LEGAL_A, "legal-compliance", "REJECTED").status_code == 200
    manifest_id, res = _build_manifest(client, source_id)
    # The untouched 0214 build route surfaces the DB gate as a server error —
    # the row is NOT created (fail closed), which is what the assertion below proves.
    assert res.status_code >= 400
    assert (
        "cannot launder ineligible item(s) [gb-dfe-nc-2014-maths-ks1-fig2:decided:REJECTED]"
        in res.text
    )
    with db.begin() as conn:
        assert (
            conn.execute(
                text(
                    "SELECT count(*) FROM training_dataset_manifest_sources WHERE manifest_id = :mid"
                ),
                {"mid": manifest_id},
            ).scalar_one()
            == 0
        )
    # 5. Excluding the figure by id lets the eligible document through.
    excluded = _register_external_source(
        client,
        fixture("gb-nc-2014-maths-ks1"),
        snapshot_extra={"excludedSourceIds": ["gb-dfe-nc-2014-maths-ks1-fig2"]},
    )
    _grant(client, excluded)
    manifest_id, res = _build_manifest(client, excluded)
    assert res.status_code == 200, res.text
    detail = client.get(f"/api/model-serving/model-program/manifests/{manifest_id}").json()
    assert [s["source_id"] for s in detail["sources"]] == [excluded]


def test_reference_only_card_never_passes_the_manifest_gate(client, db):
    collection_id, doc_id, figure_id = _import_chain(client)
    _grant_training(client, collection_id)
    assert _decide(client, figure_id, LEGAL_A, "legal-compliance", "REJECTED").status_code == 200
    assert (
        _decide(client, doc_id, LEGAL_A, "legal-compliance", "REFERENCE_OR_RAG_ONLY").status_code
        == 200
    )
    source_id = _register_external_source(
        client,
        fixture("gb-nc-2014-maths-ks1"),
        snapshot_extra={"excludedSourceIds": ["gb-dfe-nc-2014-maths-ks1-fig2"]},
    )
    _grant(client, source_id)
    manifest_id, res = _build_manifest(client, source_id)
    assert res.status_code >= 400
    assert "gb-dfe-nc-2014-maths-ks1:decided:REFERENCE_OR_RAG_ONLY" in res.text
    with db.begin() as conn:
        assert (
            conn.execute(
                text(
                    "SELECT count(*) FROM training_dataset_manifest_sources WHERE manifest_id = :mid"
                ),
                {"mid": manifest_id},
            ).scalar_one()
            == 0
        )
    # Internal classes keep their own evidence path (DATA_RIGHTS_PLAN §2.2).
    res = client.post(
        "/api/model-serving/internal/model-program/sources",
        json={
            "sourceKey": f"repo:seeds-{uuid.uuid4().hex[:6]}",
            "sourceClass": "repository_owned",
            "title": "Repository-owned seeds",
            "rightsHolder": "AIVO Learning",
            "licenseIdentifier": "commercial-grant",
            "agreementReference": "AIVO-OWNER-ATTEST-2026-001",
            "licenseSnapshot": {"licenseIdentifier": "commercial-grant"},
            "provenance": {"repoPath": "ml/fixtures", "commit": "0" * 40},
            "dataOrigin": "synthetic",
            "actorId": IMPORTER,
        },
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    repo_source = res.json()["sourceId"]
    _grant(client, repo_source)
    _manifest_id, res = _build_manifest(client, repo_source)
    assert res.status_code == 200, res.text


# ── Revocation propagation ───────────────────────────────────────────


def test_revoke_propagates_through_0214_tombstone_path(client, db):
    collection_id, doc_id, figure_id = _import_chain(client)
    _grant_training(client, collection_id)
    _grant_training(client, doc_id)
    assert _decide(client, figure_id, LEGAL_A, "legal-compliance", "REJECTED").status_code == 200
    source_id = _register_external_source(
        client,
        fixture("gb-nc-2014-maths-ks1"),
        snapshot_extra={"excludedSourceIds": ["gb-dfe-nc-2014-maths-ks1-fig2"]},
    )
    _grant(client, source_id)
    manifest_id, res = _build_manifest(client, source_id)
    assert res.status_code == 200, res.text
    # Reports + approval so a campaign can pin the manifest.
    digests = {}
    for kind in ("dedup", "contamination", "quality", "pii", "distribution"):
        digest = "sha256:" + uuid.uuid4().hex * 2
        digests[kind] = digest
        res = client.post(
            f"/api/model-serving/internal/model-program/manifests/{manifest_id}/reports",
            json={
                "reportKind": kind,
                "reportDigest": digest,
                "status": "clean",
                "summary": {"findings": 0},
                "actorId": IMPORTER,
            },
            headers=TOKEN,
        )
        assert res.status_code == 200, res.text
    manifest = client.get(f"/api/model-serving/model-program/manifests/{manifest_id}").json()[
        "manifest"
    ]
    res = client.post(
        f"/api/model-serving/internal/model-program/manifests/{manifest_id}/decision",
        json={
            "decision": "approved",
            "manifestDigestSeen": manifest["manifest_digest"],
            "reportDigestsSeen": digests,
            "actorId": ADMIN_B,
        },
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    from model_serving_svc.routes.model_program import _digest_of

    config = {"maxSteps": 4}
    res = client.post(
        "/api/model-serving/internal/model-program/campaigns",
        json={
            "campaignName": f"revoke-{uuid.uuid4().hex[:6]}",
            "familyMember": "aivo-educore",
            "modelVersion": "0.1.0-sctest",
            "track": "track-b",
            "config": config,
            "configDigest": _digest_of(config),
            "evalSuiteVersion": "edu-eval/1.0.0",
            "codeSha": "b" * 40,
            "manifests": [{"manifestId": manifest_id, "role": "pretrain"}],
            "actorId": IMPORTER,
        },
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    campaign_id = res.json()["campaignId"]

    # Revoke the COLLECTION: descendants, the training source, the manifest and the campaign all carry it.
    res = client.post(
        f"/api/model-serving/internal/model-program/source-cards/{collection_id}/revoke",
        json={
            "actorId": LEGAL_A,
            "actorRole": "legal-compliance",
            "reason": "Rights holder withdrew permission.",
        },
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["state"] == "revoked"
    assert body["event"]["kind"] == "revoke"
    assert set(body["revokedDescendantCardIds"]) == {doc_id, figure_id}
    assert body["tombstonedTrainingSourceIds"] == [source_id]
    assert body["flaggedManifestIds"] == [manifest_id]
    assert body["flaggedCampaignIds"] == [campaign_id]
    assert _get(client, doc_id)["sourceCard"]["state"] == "revoked"
    with db.begin() as conn:
        assert (
            conn.execute(
                text("SELECT tombstoned FROM training_sources WHERE id = CAST(:s AS uuid)"),
                {"s": source_id},
            ).scalar_one()
            is True
        )
        assert (
            conn.execute(
                text(
                    "SELECT count(*) FROM training_source_revocations WHERE source_id = CAST(:s AS uuid)"
                ),
                {"s": source_id},
            ).scalar_one()
            == 1
        )
        assert (
            conn.execute(
                text(
                    "SELECT count(*) FROM training_use_grants WHERE source_id = CAST(:s AS uuid) AND revoked_at IS NULL"
                ),
                {"s": source_id},
            ).scalar_one()
            == 0
        )
        assert (
            conn.execute(
                text(
                    "SELECT contains_revoked_source FROM training_dataset_manifests WHERE id = CAST(:m AS uuid)"
                ),
                {"m": manifest_id},
            ).scalar_one()
            is True
        )
        assert (
            conn.execute(
                text(
                    "SELECT contains_revoked_source FROM training_campaigns WHERE id = CAST(:c AS uuid)"
                ),
                {"c": campaign_id},
            ).scalar_one()
            is True
        )
        assert (
            conn.execute(
                text(
                    "SELECT count(*) FROM training_campaign_events WHERE campaign_id = CAST(:c AS uuid) AND actor = 'system:source-card-revocation'"
                ),
                {"c": campaign_id},
            ).scalar_one()
            == 1
        )
    # A revoked card is terminal; the tombstoned source cannot enter a new manifest.
    res = _decide(client, collection_id, ADMIN_B, "platform-admin", "TRAINING_CANDIDATE")
    assert res.status_code == 409
    _mid, res = _build_manifest(client, source_id)
    assert res.status_code == 422
    assert any("source-tombstoned" in i for i in res.json()["detail"]["issues"])


def _insert_manifest_source(conn, source_id, name, license_snapshot=None):
    mid = conn.execute(
        text(
            """INSERT INTO training_dataset_manifests (dataset_name, version, data_origin, created_by)
               VALUES (:name, 1, 'real', CAST(:actor AS uuid)) RETURNING id"""
        ),
        {"name": name, "actor": IMPORTER},
    ).scalar_one()
    conn.execute(
        text(
            """INSERT INTO training_dataset_manifest_sources (manifest_id, source_id, license_snapshot)
               VALUES (:mid, CAST(:sid AS uuid), CAST(:snap AS jsonb))"""
        ),
        {"mid": mid, "sid": source_id, "snap": json.dumps(license_snapshot or {})},
    )
    return mid


def _ineligibility(conn, card_id, at=None):
    return conn.execute(
        text(
            "SELECT training_source_card_ineligibility(CAST(:cid AS uuid), "
            "coalesce(CAST(:at AS timestamptz), now()))"
        ),
        {"cid": card_id, "at": at},
    ).scalar_one()


EXCLUDE_FIGURE = {"excludedSourceIds": ["gb-dfe-nc-2014-maths-ks1-fig2"]}


def test_expired_grant_and_expired_terms_never_pass_the_manifest_gate(client, db):
    """The DB gate is LIVE: a TRAINING_CANDIDATE grant that has lapsed (the
    decisions' expiresAtUtc, or the licence terms window) is refused at
    INSERT even though the frozen columns still say eligible; reads report
    the lapse; refresh flips the recorded state and is idempotent."""
    collection_id, doc_id, figure_id = _import_chain(client)
    _grant_training(client, collection_id)
    assert _decide(client, figure_id, LEGAL_A, "legal-compliance", "REJECTED").status_code == 200
    # Both approvals on the document expire two seconds from now.
    expires = (datetime.now(UTC) + timedelta(seconds=2)).strftime("%Y-%m-%dT%H:%M:%SZ")
    for actor, role in ((LEGAL_A, "legal-compliance"), (ADMIN_B, "platform-admin")):
        res = _decide(client, doc_id, actor, role, "TRAINING_CANDIDATE", expiresAtUtc=expires)
        assert res.status_code == 200, res.text
    assert res.json()["state"] == "decided" and res.json()["trainingEligible"] is True
    source_id = _register_external_source(
        client, fixture("gb-nc-2014-maths-ks1"), snapshot_extra=EXCLUDE_FIGURE
    )
    _grant(client, source_id)
    with db.begin() as conn:
        assert _ineligibility(conn, doc_id) is None  # eligible right now
    time.sleep(3)
    with db.begin() as conn:
        # Frozen columns still say eligible; the live rule does not.
        assert (
            conn.execute(
                text(
                    "SELECT training_eligible FROM training_source_cards WHERE id = CAST(:c AS uuid)"
                ),
                {"c": doc_id},
            ).scalar_one()
            is True
        )
        assert _ineligibility(conn, doc_id) == "no-effective-decision"
    with db.begin() as conn, pytest.raises(IntegrityError) as exc:
        _insert_manifest_source(conn, source_id, "lapsed-grant-probe", EXCLUDE_FIGURE)
    assert "source-card-gate" in str(exc.value.orig)
    assert "gb-dfe-nc-2014-maths-ks1:decided:TRAINING_CANDIDATE:no-effective-decision" in str(
        exc.value.orig
    )
    # Reads never show a lapsed grant as eligible.
    row = client.get(
        "/api/model-serving/model-program/source-cards?source_id=gb-dfe-nc-2014-maths-ks1"
    ).json()["sourceCards"][0]
    assert row["training_eligible"] is True and row["training_eligible_now"] is False
    assert row["ineligibility_reason"] == "no-effective-decision"
    detail = _get(client, doc_id)
    assert detail["trainingEligibleNow"] is False
    assert "self:no-decision" in detail["gate"]["blockers"]
    # Refresh re-derives the recorded state; a second run changes nothing.
    res = client.post(
        "/api/model-serving/internal/model-program/source-cards/refresh",
        json={"actorId": IMPORTER},
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    changed = {c["cardId"]: c for c in res.json()["changed"]}
    assert changed[doc_id]["from"]["trainingEligible"] is True
    assert changed[doc_id]["to"] == {
        "state": "awaiting_review",
        "classification": None,
        "trainingEligible": False,
    }
    assert collection_id not in changed and figure_id not in changed
    res = client.post(
        "/api/model-serving/internal/model-program/source-cards/refresh",
        json={"actorId": IMPORTER},
        headers=TOKEN,
    )
    assert res.json()["changed"] == []
    assert _get(client, doc_id)["sourceCard"]["state"] == "awaiting_review"

    # Terms expiry: a grant recorded INSIDE the terms window lapses with the terms.
    probe = fixture("gb-nc-2014-collection")
    probe["sourceId"] = "gb-dfe-nc-2014-terms-probe"
    tomorrow = (datetime.now(UTC) + timedelta(days=1)).strftime("%Y-%m-%d")
    probe["licence"]["termsEffectiveUntil"] = tomorrow
    probe_id = _import(client, probe)["results"][0]["cardId"]
    _grant_training(client, probe_id)
    probe_source = _register_external_source(client, probe)
    _grant(client, probe_source)
    with db.begin() as conn:
        assert _ineligibility(conn, probe_id) is None
        later = (datetime.now(UTC) + timedelta(days=3)).strftime("%Y-%m-%dT%H:%M:%SZ")
        # The SAME rule the gate applies, evaluated past the window: the
        # stored facts are immutable, so the calendar is what moves.
        assert _ineligibility(conn, probe_id, later) == f"terms-expired:{tomorrow}"
        _insert_manifest_source(conn, probe_source, "terms-probe-inside-window")  # accepted
    # A card whose terms ALREADY lapsed, carrying a grant recorded out of band
    # (the decide route refuses it — this is the registry-tamper path): the
    # gate at now() refuses it although the frozen columns say eligible.
    yesterday = (datetime.now(UTC) - timedelta(days=1)).strftime("%Y-%m-%d")
    lapsed = fixture("gb-nc-2014-collection")
    lapsed["sourceId"] = "gb-dfe-nc-2014-lapsed-probe"
    lapsed["licence"]["termsEffectiveUntil"] = yesterday
    lapsed_id = _import(client, lapsed)["results"][0]["cardId"]
    res = _decide(client, lapsed_id, LEGAL_A, "legal-compliance", "TRAINING_CANDIDATE")
    assert (
        res.status_code == 409
        and "decision-contradicts-evidence:terms.expired" in (res.json()["detail"]["issues"])
    )
    lapsed_source = _register_external_source(client, lapsed)
    _grant(client, lapsed_source)
    with db.begin() as conn:
        _grant_out_of_band(conn, lapsed_id)
        two_days_ago = (datetime.now(UTC) - timedelta(days=2)).strftime("%Y-%m-%dT%H:%M:%SZ")
        assert _ineligibility(conn, lapsed_id, two_days_ago) is None  # inside the window
        assert _ineligibility(conn, lapsed_id) == f"terms-expired:{yesterday}"
    with db.begin() as conn, pytest.raises(IntegrityError) as exc:
        _insert_manifest_source(conn, lapsed_source, "terms-probe-after-window")
    assert f"terms-expired:{yesterday}" in str(exc.value.orig)
    row = client.get(
        "/api/model-serving/model-program/source-cards?source_id=gb-dfe-nc-2014-lapsed-probe"
    ).json()["sourceCards"][0]
    assert row["training_eligible"] is True and row["training_eligible_now"] is False
    assert row["ineligibility_reason"] == f"terms-expired:{yesterday}"
    assert _get(client, lapsed_id)["trainingEligibleNow"] is False


def test_source_binding_prevents_laundering_through_an_unrelated_card(client, db):
    """Naming somebody else's decided card is not evidence: the registration
    must carry the card's URL, licence-snapshot digest and retrieval digest,
    and the gate compares them at INSERT."""
    from model_serving_svc.model_program import source_card_binding_issues

    collection_id, doc_id, figure_id = _import_chain(client)
    _grant_training(client, collection_id)
    _grant_training(client, doc_id)
    assert _decide(client, figure_id, LEGAL_A, "legal-compliance", "REJECTED").status_code == 200
    doc = fixture("gb-nc-2014-maths-ks1")
    # 1. The binding evidence is REQUIRED at registration.
    res = client.post(
        "/api/model-serving/internal/model-program/sources",
        json={
            "sourceKey": "oer:completely-different-corpus",
            "sourceClass": "open_license",
            "title": "x",
            "rightsHolder": "x",
            "licenseIdentifier": "public-domain",
            "licenseSnapshot": {"licenseIdentifier": "OGL-UK-3.0"},
            "provenance": {"sourceCardId": doc["sourceId"], "sourceCardVersion": doc["version"]},
            "dataOrigin": "real",
            "actorId": IMPORTER,
        },
        headers=TOKEN,
    )
    assert res.status_code == 422, res.text
    issues = res.json()["detail"]["issues"]
    for code in (
        "provenance.url:required-for-card-binding",
        "provenance.contentSha256:required-for-card-binding",
        "licenseSnapshot.textSha256:required-for-card-binding",
    ):
        assert code in issues
    # 2. Each mismatch is refused at INSERT, precisely.
    probes = {
        "provenance.url": {
            "provenance": {
                **_bound_provenance(doc),
                "url": "https://elsewhere.example.invalid/completely-different-corpus",
            }
        },
        "provenance.contentSha256": {
            "provenance": {**_bound_provenance(doc), "contentSha256": "f" * 64}
        },
        "licenseSnapshot.textSha256": {
            "licenseSnapshot": {
                "licenseIdentifier": "OGL-UK-3.0",
                "textSha256": "e" * 64,
                **EXCLUDE_FIGURE,
            }
        },
    }
    keys = {}
    for needle, overrides in probes.items():
        sid = _register_external_source(client, doc, snapshot_extra=EXCLUDE_FIGURE, **overrides)
        keys[needle] = sid
        _grant(client, sid)
        with db.begin() as conn, pytest.raises(IntegrityError) as exc:
            _insert_manifest_source(conn, sid, f"bind-{needle}", EXCLUDE_FIGURE)
        message = str(exc.value.orig)
        assert "does not describe source" in message and needle in message, message
    # 3. The card reports every registration naming it with its binding issues.
    bound = {
        b["trainingSourceId"]: b["bindingIssues"]
        for b in _get(client, doc_id)["boundTrainingSources"]
    }
    assert bound[keys["provenance.url"]] == [
        "provenance.url:does-not-match-card-sourceUrl-or-assetUrl"
    ]
    assert bound[keys["provenance.contentSha256"]] == [
        "provenance.contentSha256:does-not-match-card-retrieval-evidence"
    ]
    assert bound[keys["licenseSnapshot.textSha256"]] == [
        "licenseSnapshot.textSha256:does-not-match-card-licence-snapshot"
    ]
    # 4. A properly bound registration passes (through the untouched build route).
    good = _register_external_source(client, doc, snapshot_extra=EXCLUDE_FIGURE)
    _grant(client, good)
    _manifest_id, res = _build_manifest(client, good)
    assert res.status_code == 200, res.text
    assert _get(client, doc_id)["boundTrainingSources"][-1] == {
        "trainingSourceId": good,
        "sourceKey": mock_key(client, good),
        "sourceClass": "open_license",
        "tombstoned": False,
        "bindingIssues": [],
    }
    # 5. The pure rule is precise and digest-dialect tolerant.
    reg = {
        "provenance": _bound_provenance(doc),
        "licenseSnapshot": {"textSha256": "sha256:" + doc["licence"]["snapshot"]["sha256"].upper()},
    }
    assert source_card_binding_issues(reg, doc) == []
    assert source_card_binding_issues(
        {**reg, "provenance": {**_bound_provenance(doc), "sourceCardId": "somebody-else"}}, doc
    ) == ["provenance.sourceCardId:names-a-different-card"]
    assert source_card_binding_issues({}, doc) == [
        "provenance.sourceCardId:names-a-different-card",
        "provenance.url:does-not-match-card-sourceUrl-or-assetUrl",
        "licenseSnapshot.textSha256:does-not-match-card-licence-snapshot",
        "provenance.contentSha256:does-not-match-card-retrieval-evidence",
    ]


def _grant_out_of_band(conn, card_id):
    """Two classify TRAINING_CANDIDATE rows appended DIRECTLY to the decision
    table (bypassing the decide route and its blockers) plus the frozen
    columns set to eligible — the registry-tamper path. The live rule and
    the gate must still refuse whatever the route would have refused."""
    source_id, version, digest = conn.execute(
        text(
            "SELECT source_id, version, card_digest FROM training_source_cards "
            "WHERE id = CAST(:c AS uuid)"
        ),
        {"c": card_id},
    ).one()
    now = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    for actor, role in ((LEGAL_A, "legal-compliance"), (ADMIN_B, "platform-admin")):
        event_id = f"oob-{uuid.uuid4().hex}"
        # Shape-valid but UNSIGNED-by-the-keyring event: the read reports its
        # signature as INVALID (tamper-evident), and the live rule still judges it.
        signature = {
            "alg": "hmac-sha256",
            "keyVersion": 1,
            "signer": actor,
            "signedAt": now,
            "payloadSha256": "sha256:" + "a" * 64,
            "signature": "b" * 64,
        }
        event = {
            "eventId": event_id,
            "kind": "classify",
            "sourceId": source_id,
            "version": version,
            "cardDigest": digest,
            "classification": "TRAINING_CANDIDATE",
            "decidedBy": actor,
            "decidedByRole": role,
            "decidedAtUtc": now,
            "rationale": "out of band",
            "signature": signature,
        }
        conn.execute(
            text(
                """INSERT INTO training_source_card_decisions
                    (card_id, event_id, kind, classification, card_digest_seen, decided_by,
                     decided_by_role, rationale, signature, event)
                   VALUES (CAST(:c AS uuid), :eid, 'classify', 'TRAINING_CANDIDATE', :seen,
                           CAST(:actor AS uuid), :role, 'out of band',
                           CAST(:signature AS jsonb), CAST(:event AS jsonb))"""
            ),
            {
                "c": card_id,
                "eid": event_id,
                "seen": digest,
                "actor": actor,
                "role": role,
                "signature": json.dumps(signature),
                "event": json.dumps(event),
            },
        )
    conn.execute(
        text(
            """UPDATE training_source_cards
               SET state = 'decided', classification = 'TRAINING_CANDIDATE',
                   training_eligible = true, updated_at = now()
               WHERE id = CAST(:c AS uuid)"""
        ),
        {"c": card_id},
    )


def _second_edition(name: str, version: str, parent_version: str | None = None) -> dict:
    """The same sourceId at another exact edition (new bytes ⇒ new evidence)."""
    card = fixture(name)
    card["version"] = version
    if parent_version is not None:
        card["parentVersion"] = parent_version
    card["retrievalEvidence"]["contentSha256"] = hashlib.sha256(
        f"{name}@{version}".encode()
    ).hexdigest()
    return card


def test_unresolved_parent_never_passes_decide_or_the_manifest_gate(client, db):
    """A card naming a parent that was never imported (or is ambiguous)
    cannot be GRANTED, and — independently of the decide route — can never
    pass the DB manifest gate; the read reports one consistent verdict."""
    doc = fixture("gb-nc-2014-maths-ks1")
    doc_id = _import(client, doc)["results"][0]["cardId"]  # the collection is NOT imported
    # 1. Grant-like decisions are refused while the parent is unresolved.
    for cls in ("TRAINING_CANDIDATE", "KT_POLICY_RESEARCH_CANDIDATE"):
        res = _decide(client, doc_id, LEGAL_A, "legal-compliance", cls)
        assert res.status_code == 409, res.text
        assert "hierarchy:parent-missing:gb-dfe-nc-2014" in res.json()["detail"]["issues"]
    assert _get(client, doc_id)["decisions"] == []
    # 2. The DB half, independent of the route: a grant appended out of band
    #    still never passes — the live rule checks the parent exists.
    source_id = _register_external_source(client, doc)
    _grant(client, source_id)
    with db.begin() as conn:
        _grant_out_of_band(conn, doc_id)
        assert _ineligibility(conn, doc_id) == "parent-missing:gb-dfe-nc-2014@2014-09-01"
    with db.begin() as conn, pytest.raises(IntegrityError) as exc:
        _insert_manifest_source(conn, source_id, "orphan-probe")
    assert "parent-missing:gb-dfe-nc-2014@2014-09-01" in str(exc.value.orig)
    # 3. One consistent read: never "eligible now" while a gate blocker stands.
    detail = _get(client, doc_id)
    assert detail["sourceCard"]["training_eligible"] is True  # the frozen column
    assert detail["trainingEligibleNow"] is False
    assert detail["ineligibilityReason"] == "parent-missing:gb-dfe-nc-2014@2014-09-01"
    assert "hierarchy:parent-missing:gb-dfe-nc-2014" in detail["gate"]["blockers"]
    assert detail["ancestors"] == []
    assert {d["signatureVerification"] for d in detail["decisions"]} == {"INVALID"}
    row = client.get(
        "/api/model-serving/model-program/source-cards?source_id=gb-dfe-nc-2014-maths-ks1"
    ).json()["sourceCards"][0]
    assert row["training_eligible_now"] is False
    assert row["ineligibility_reason"] == "parent-missing:gb-dfe-nc-2014@2014-09-01"
    # 4. Importing the parent resolves the hierarchy; the chain is then judged
    #    — by the gate AND by the per-card live rule the reads use, so the
    #    list can never call a card eligible while its ancestor is not.
    collection_id = _import(client, fixture("gb-nc-2014-collection"))["results"][0]["cardId"]
    with db.begin() as conn:
        assert (
            _ineligibility(conn, doc_id)
            == "ancestor:gb-dfe-nc-2014:recorded-state:awaiting_review:undecided"
        )
    with db.begin() as conn, pytest.raises(IntegrityError) as exc:
        _insert_manifest_source(conn, source_id, "undecided-parent-probe")
    assert "gb-dfe-nc-2014:awaiting_review:undecided" in str(exc.value.orig)
    row = client.get(
        "/api/model-serving/model-program/source-cards?source_id=gb-dfe-nc-2014-maths-ks1"
    ).json()["sourceCards"][0]
    assert row["training_eligible_now"] is False and row["ineligibility_reason"].startswith(
        "ancestor:gb-dfe-nc-2014:"
    )
    _grant_training(client, collection_id)
    with db.begin() as conn:
        assert _ineligibility(conn, doc_id) is None
    assert _get(client, doc_id)["trainingEligibleNow"] is True
    with db.begin() as conn:
        _insert_manifest_source(conn, source_id, "resolved-chain-probe")  # accepted
    # 5. Ambiguous parent: two current editions and no parentVersion ⇒ unresolved.
    loose = fixture("gb-nc-2014-maths-ks1")
    loose["version"] = "loose"
    del loose["parentVersion"]
    loose["retrievalEvidence"]["contentSha256"] = hashlib.sha256(b"loose").hexdigest()
    loose_id = _import(client, loose, _second_edition("gb-nc-2014-collection", "2020-01-01"))[
        "results"
    ][0]["cardId"]
    with db.begin() as conn:
        assert _ineligibility(conn, loose_id) == "parent-ambiguous:gb-dfe-nc-2014"
    res = _decide(client, loose_id, LEGAL_A, "legal-compliance", "TRAINING_CANDIDATE")
    assert res.status_code == 409
    assert "hierarchy:parent-missing:gb-dfe-nc-2014" in res.json()["detail"]["issues"]
    # Narrowing never needs the parent.
    assert (
        _decide(client, loose_id, LEGAL_A, "legal-compliance", "HOLD_RIGHTS_UNCLEAR").status_code
        == 200
    )


def test_revocation_is_edition_exact_across_bound_sources(client, db):
    """Revoking one edition of a source id never tombstones a training source
    bound to ANOTHER edition, nor the cards under that edition."""
    old_coll, old_doc = fixture("gb-nc-2014-collection"), fixture("gb-nc-2014-maths-ks1")
    new_coll = _second_edition("gb-nc-2014-collection", "2020-01-01")
    new_doc = _second_edition("gb-nc-2014-maths-ks1", "2020-01-01", parent_version="2020-01-01")
    out = _import(client, old_coll, old_doc, new_coll, new_doc)
    ids = {(r["sourceId"], r["version"]): r["cardId"] for r in out["results"]}
    for card_id in ids.values():
        _grant_training(client, card_id)
    src_old = _register_external_source(client, old_doc)
    src_new = _register_external_source(client, new_doc)
    for sid in (src_old, src_new):
        _grant(client, sid)
    with db.begin() as conn:
        manifest_new = _insert_manifest_source(conn, src_new, "new-edition-manifest")
    # Descendants are reported per edition.
    assert [
        d["version"] for d in _get(client, ids[("gb-dfe-nc-2014", "2014-09-01")])["descendants"]
    ] == ["2014-09-01"]
    assert [
        d["version"] for d in _get(client, ids[("gb-dfe-nc-2014", "2020-01-01")])["descendants"]
    ] == ["2020-01-01"]
    # Revoke the 2014 edition only.
    res = client.post(
        f"/api/model-serving/internal/model-program/source-cards/{ids[('gb-dfe-nc-2014', '2014-09-01')]}/revoke",
        json={"actorId": LEGAL_A, "actorRole": "legal-compliance", "reason": "2014 withdrawn"},
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["revokedDescendantCardIds"] == [ids[("gb-dfe-nc-2014-maths-ks1", "2014-09-01")]]
    assert body["tombstonedTrainingSourceIds"] == [src_old]
    assert body["flaggedManifestIds"] == []
    with db.begin() as conn:
        tombstoned = dict(
            conn.execute(
                text(
                    "SELECT id::text, tombstoned FROM training_sources WHERE id = ANY(CAST(:ids AS uuid[]))"
                ),
                {"ids": [src_old, src_new]},
            ).all()
        )
        assert tombstoned == {src_old: True, src_new: False}
        assert _ineligibility(conn, ids[("gb-dfe-nc-2014-maths-ks1", "2020-01-01")]) is None
        assert _ineligibility(conn, ids[("gb-dfe-nc-2014", "2020-01-01")]) is None
        assert _ineligibility(conn, ids[("gb-dfe-nc-2014-maths-ks1", "2014-09-01")]) == "revoked"
        assert (
            conn.execute(
                text(
                    "SELECT contains_revoked_source FROM training_dataset_manifests WHERE id = :m"
                ),
                {"m": manifest_new},
            ).scalar_one()
            is False
        )
        manifest_new_2 = _insert_manifest_source(conn, src_new, "new-edition-still-fine")
    for key in (("gb-dfe-nc-2014", "2020-01-01"), ("gb-dfe-nc-2014-maths-ks1", "2020-01-01")):
        card = _get(client, ids[key])
        assert card["sourceCard"]["state"] == "decided" and card["trainingEligibleNow"] is True
    # Revoking the 2020 edition reaches ITS document and ITS bound source.
    res = client.post(
        f"/api/model-serving/internal/model-program/source-cards/{ids[('gb-dfe-nc-2014', '2020-01-01')]}/revoke",
        json={"actorId": LEGAL_A, "actorRole": "legal-compliance", "reason": "2020 withdrawn"},
        headers=TOKEN,
    )
    assert res.status_code == 200, res.text
    assert res.json()["revokedDescendantCardIds"] == [
        ids[("gb-dfe-nc-2014-maths-ks1", "2020-01-01")]
    ]
    assert res.json()["tombstonedTrainingSourceIds"] == [src_new]
    assert res.json()["flaggedManifestIds"] == sorted([str(manifest_new), str(manifest_new_2)])


def test_card_facts_are_immutable_at_the_db_layer(client, db):
    """The facts a decision binds to can never be edited under it: every
    UPDATE touching a fact column is refused; only the derived registry
    columns are writable. (The reviewer's reproduction — flip
    licence.modelTraining to prohibited after a grant and watch the gate
    still accept — is structurally impossible.)"""
    card = fixture("gb-nc-2014-collection")
    card_id = _import(client, card)["results"][0]["cardId"]
    _grant_training(client, card_id)
    source_id = _register_external_source(client, card)
    _grant(client, source_id)
    tampers = {
        "card": """UPDATE training_source_cards
                   SET card = jsonb_set(card, '{licence,modelTraining}', '"prohibited"')
                   WHERE id = CAST(:c AS uuid)""",
        "evidence_digest": "UPDATE training_source_cards SET evidence_digest = 'sha256:' || repeat('0', 64) WHERE id = CAST(:c AS uuid)",
        "card_digest": "UPDATE training_source_cards SET card_digest = 'sha256:' || repeat('0', 64) WHERE id = CAST(:c AS uuid)",
        "version": "UPDATE training_source_cards SET version = '2099-01-01' WHERE id = CAST(:c AS uuid)",
        "parent_version": "UPDATE training_source_cards SET parent_version = '2099-01-01' WHERE id = CAST(:c AS uuid)",
        "level": "UPDATE training_source_cards SET level = 'document' WHERE id = CAST(:c AS uuid)",
        "discovered_by": "UPDATE training_source_cards SET discovered_by = 'somebody-else' WHERE id = CAST(:c AS uuid)",
        "imported_by": "UPDATE training_source_cards SET imported_by = CAST(:other AS uuid) WHERE id = CAST(:c AS uuid)",
    }
    for column, statement in tampers.items():
        with db.begin() as conn, pytest.raises(IntegrityError) as exc:
            conn.execute(text(statement), {"c": card_id, "other": AUDITOR})
        assert "facts are immutable" in str(exc.value.orig), column
    # Derived columns stay writable (this is what decide/revoke/refresh do).
    with db.begin() as conn:
        conn.execute(
            text("UPDATE training_source_cards SET updated_at = now() WHERE id = CAST(:c AS uuid)"),
            {"c": card_id},
        )
    detail = _get(client, card_id)
    assert detail["card"]["licence"]["modelTraining"] == "permitted"
    assert detail["trainingEligibleNow"] is True and detail["gate"]["blockers"] == []
    with db.begin() as conn:
        _insert_manifest_source(conn, source_id, "untampered")  # accepted


def _ts_block(text_: str, start: str) -> str:
    """The TypeScript declaration starting at `start`, up to its closing
    `]`/`}` at column 0 (`] as const;`, `};`)."""
    import re

    begin = text_.index(start)
    end = re.compile(r"\n[\]}]").search(text_, begin)
    assert end is not None, start
    return text_[begin : end.start()]


def test_wire_role_map_mirrors_the_platform_admin_rbac_sources():
    """WIRE_ROLE_TO_RIGHTS_REVIEWER_ROLE must be DERIVED from the three files
    that define the wire dialect — never a guess: `@aivo/security` Role enum
    (what `session.role` can be) ∩ PLATFORM_ADMIN_ROLES, platformRoleFromWire
    (wire → family) and FAMILY_TO_INTEL (family → intel seat), keeping only
    the seats in RIGHTS_REVIEWER_ROLES. Drift on any side fails here."""
    import re

    from model_serving_svc.model_program import (
        RIGHTS_REVIEWER_ROLES,
        WIRE_ROLE_TO_RIGHTS_REVIEWER_ROLE,
        resolve_session_reviewer_role,
    )

    roles_ts = (REPO_ROOT / "apps/platform-admin/src/lib/rbac/roles.ts").read_text()
    intel_ts = (REPO_ROOT / "apps/platform-admin/src/lib/rbac/intel.ts").read_text()
    security_roles = (REPO_ROOT / "packages/security/src/roles.ts").read_text()
    platform_ts = (REPO_ROOT / "packages/security/src/platform.ts").read_text()

    enum_members = dict(re.findall(r'^\s*([A-Z_]+) = "([A-Z_]+)",', security_roles, re.M))
    platform_roles = set(
        re.findall(r"Role\.([A-Z_]+),", _ts_block(platform_ts, "export const PLATFORM_ADMIN_ROLES"))
    )
    wire_to_family = dict(
        re.findall(
            r'case "([A-Z_]+)": return "([a-z]+)";',
            _ts_block(roles_ts, "export function platformRoleFromWire"),
        )
    )
    family_to_intel = dict(
        re.findall(
            r'^\s*([a-z]+): "([a-z-]+)",', _ts_block(intel_ts, "const FAMILY_TO_INTEL"), re.M
        )
    )
    assert enum_members and platform_roles and wire_to_family and family_to_intel
    expected = {
        wire: family_to_intel[family]
        for wire, family in wire_to_family.items()
        if wire in platform_roles
        and enum_members.get(wire) == wire
        and family_to_intel.get(family) in RIGHTS_REVIEWER_ROLES
    }
    assert expected == {"PLATFORM_ADMIN": "platform-admin", "SECURITY": "legal-compliance"}
    assert expected == WIRE_ROLE_TO_RIGHTS_REVIEWER_ROLE
    # The console's display label is not a wire role anywhere in the stack.
    assert "PLATFORM_SECOPS" not in enum_members and "PLATFORM_SECOPS" not in wire_to_family
    assert resolve_session_reviewer_role("PLATFORM_SECOPS") is None
    assert resolve_session_reviewer_role("SECURITY") == "legal-compliance"
    assert resolve_session_reviewer_role("PLATFORM_ADMIN") == "platform-admin"
    # Every other platform family is the read-only auditor or has no intel seat.
    for wire in platform_roles - set(expected):
        assert resolve_session_reviewer_role(wire) is None, wire


def mock_key(client, training_source_id):
    """The registered source_key of a 0214 training source (from the read API)."""
    rows = client.get("/api/model-serving/model-program/sources").json()["sources"]
    return next(r["source_key"] for r in rows if str(r["id"]) == training_source_id)


def _decide_via_bff(client, card_id, actor, wire_role, role, classification, **body_extra):
    """A decision proxied by the platform-admin BFF, which forwards the
    server-authoritative session identity: x-aivo-user (user id) and
    x-aivo-active-role in the UPPERCASE wire dialect."""
    return client.post(
        f"/api/model-serving/internal/model-program/source-cards/{card_id}/decide",
        json={
            "actorId": actor,
            "actorRole": role,
            "classification": classification,
            "rationale": "Reviewed the verbatim licence snapshot.",
            "cardDigestSeen": _get(client, card_id)["sourceCard"]["card_digest"],
            **body_extra,
        },
        headers={**TOKEN, "x-aivo-user": actor, "x-aivo-active-role": wire_role},
    )


def test_bff_wire_role_dialect_and_session_user_binding(client):
    """The governed human path: the BFF's UPPERCASE wire role maps onto the
    reviewer seat it carries, the body's actorId must be the session user,
    and every other family / mismatch is refused."""
    card_id = _import(client, fixture("gb-nc-2014-collection"))["results"][0]["cardId"]
    digest = _get(client, card_id)["sourceCard"]["card_digest"]
    # Role.SECURITY (Security & Trust) carries the legal-compliance seat —
    # roles.ts platformRoleFromWire("SECURITY") → "security", intel.ts
    # FAMILY_TO_INTEL.security → "legal-compliance".
    res = _decide_via_bff(
        client, card_id, LEGAL_A, "SECURITY", "legal-compliance", "TRAINING_CANDIDATE"
    )
    assert res.status_code == 200, res.text
    assert res.json()["state"] == "pending_second_approval"
    assert res.json()["event"]["decidedBy"] == LEGAL_A
    assert res.json()["event"]["decidedByRole"] == "legal-compliance"
    # A body cannot decide as somebody else: actorId must be the session user.
    res = client.post(
        f"/api/model-serving/internal/model-program/source-cards/{card_id}/decide",
        json={
            "actorId": ADMIN_B,
            "actorRole": "platform-admin",
            "classification": "TRAINING_CANDIDATE",
            "rationale": "x",
            "cardDigestSeen": digest,
        },
        headers={**TOKEN, "x-aivo-user": LEGAL_A, "x-aivo-active-role": "PLATFORM_ADMIN"},
    )
    assert res.status_code == 403, res.text
    assert "actorId:does-not-match-session-user" in res.json()["detail"]["issues"]
    # A body cannot claim a seat the session does not hold, in either dialect.
    # `PLATFORM_SECOPS` is the console's DISPLAY label for the Security family
    # (ROLES.security.short) — it never travels on the wire and is refused.
    for wire, claimed in (
        ("DEVOPS", "legal-compliance"),
        ("ENGINEERING", "platform-admin"),
        ("SUPPORT", "legal-compliance"),
        ("PLATFORM_SECOPS", "legal-compliance"),
        ("PLATFORM_SRE", "legal-compliance"),
        ("SECURITY", "platform-admin"),
        ("PLATFORM_ADMIN", "legal-compliance"),
        ("auditor", "legal-compliance"),
        ("", "platform-admin"),
    ):
        res = _decide_via_bff(client, card_id, ADMIN_B, wire, claimed, "TRAINING_CANDIDATE")
        assert res.status_code == 403, (wire, claimed, res.text)
        assert any(
            i.startswith("actorRole:does-not-match-session-role")
            for i in res.json()["detail"]["issues"]
        )
    assert _get(client, card_id)["sourceCard"]["state"] == "pending_second_approval"
    # The second approval through the PLATFORM_ADMIN dialect completes the grant.
    res = _decide_via_bff(
        client, card_id, ADMIN_B, "PLATFORM_ADMIN", "platform-admin", "TRAINING_CANDIDATE"
    )
    assert res.status_code == 200, res.text
    assert res.json()["state"] == "decided" and res.json()["trainingEligible"] is True
    # Revocation through the BFF dialect, attributed to the session user.
    res = client.post(
        f"/api/model-serving/internal/model-program/source-cards/{card_id}/revoke",
        json={"actorId": LEGAL_A, "actorRole": "legal-compliance", "reason": "withdrawn"},
        headers={**TOKEN, "x-aivo-user": LEGAL_A, "x-aivo-active-role": "SECURITY"},
    )
    assert res.status_code == 200, res.text
    detail = _get(client, card_id)
    # Three events can share a wall-clock second (ordering ties on id), so
    # compare the attributed set, not the order.
    assert sorted((d["kind"], d["decided_by"]) for d in detail["decisions"]) == sorted(
        [("classify", LEGAL_A), ("classify", ADMIN_B), ("revoke", LEGAL_A)]
    )
    assert all(d["signatureVerification"] == "verified" for d in detail["decisions"])
    assert detail["sourceCard"]["state"] == "revoked"


def test_propagated_revocation_is_sticky(client, db):
    """A descendant revoked THROUGH its ancestor has no revoke event of its
    own: the registry must keep it revoked (never re-derive 'decided' from
    its own events) and refuse further decisions on it."""
    collection_id, doc_id, figure_id = _import_chain(client)
    _grant_training(client, collection_id)
    _grant_training(client, doc_id)
    res = client.post(
        f"/api/model-serving/internal/model-program/source-cards/{collection_id}/revoke",
        json={
            "actorId": LEGAL_A,
            "actorRole": "legal-compliance",
            "reason": "Rights holder withdrew permission.",
        },
        headers={**TOKEN, "x-aivo-user": LEGAL_A, "x-aivo-active-role": "SECURITY"},
    )
    assert res.status_code == 200, res.text
    assert {doc_id, figure_id} <= set(res.json()["revokedDescendantCardIds"])
    doc = _get(client, doc_id)
    assert doc["sourceCard"]["state"] == "revoked" and doc["sourceCard"]["revoked_at"]
    assert not any(d["kind"] == "revoke" for d in doc["decisions"])  # inherited, no own event
    assert doc["trainingEligibleNow"] is False and doc["ineligibilityReason"] == "revoked"
    # Its own two TRAINING_CANDIDATE events alone would say "decided".
    res = _decide(client, doc_id, LEGAL_A, "legal-compliance", "REFERENCE_OR_RAG_ONLY")
    assert res.status_code == 409, res.text
    assert any(i.startswith("card-revoked") for i in res.json()["detail"]["issues"])
    res = client.post(
        "/api/model-serving/internal/model-program/source-cards/refresh",
        json={"actorId": IMPORTER},
        headers=TOKEN,
    )
    assert res.status_code == 200 and doc_id not in {c["cardId"] for c in res.json()["changed"]}
    after = _get(client, doc_id)["sourceCard"]
    assert after["state"] == "revoked" and after["classification"] is None
    assert after["training_eligible"] is False
    res = client.post(
        f"/api/model-serving/internal/model-program/source-cards/{doc_id}/revoke",
        json={"actorId": ADMIN_B, "actorRole": "platform-admin", "reason": "again"},
        headers=TOKEN,
    )
    assert res.status_code == 409 and "card-already-revoked" in res.json()["detail"]["issues"]
    with db.begin() as conn:
        assert _ineligibility(conn, doc_id) == "revoked"


def test_list_and_get_expose_real_fields_only(client):
    card_id = _import(client, fixture("kt-research-dataset"))["results"][0]["cardId"]
    listing = client.get(
        "/api/model-serving/model-program/source-cards?state=awaiting_review"
    ).json()
    row = listing["sourceCards"][0]
    assert row["id"] == card_id
    assert row["licence_identifier"] == "CC-BY-4.0"
    assert row["child_data"] == "possible" and row["model_training"] == "permitted"
    assert row["jurisdiction_path"] == ["US"]
    assert row["decision_count"] == 0
    assert (
        row["suggested_classification"] == "HOLD_RIGHTS_UNCLEAR" and row["classification"] is None
    )
    assert "privacy.child_data_possible" in row["automation_issues"]
    assert (
        client.get("/api/model-serving/model-program/source-cards?state=bogus").status_code == 422
    )
    detail = _get(client, card_id)
    assert detail["effectiveRights"]["childData"] == "possible"
    assert detail["gate"]["blockers"]  # undecided
    assert (
        client.get(f"/api/model-serving/model-program/source-cards/{uuid.uuid4()}").status_code
        == 404
    )
