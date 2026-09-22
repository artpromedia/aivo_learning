"""Training-source card registry tests (CC-11).

Every fixture is SYNTHETIC (non-resolvable hosts, invented digests). The
cards under tests/fixtures/source-cards/ are SHARED with the TypeScript
contract suite; expected.json is the parity anchor produced by the TS
reference implementation and reproduced here value for value.
"""

from __future__ import annotations

import copy
import hashlib
import json
import subprocess
import sys
from pathlib import Path

import pytest

from aivo_ml.corpus.manifest import CorpusManifest, CorpusShard, CorpusSource
from aivo_ml.corpus.release_gates import DatasetReleaseRefused, release_dataset
from aivo_ml.corpus.rights import RightsLedger, SourceRights
from aivo_ml.corpus.source_cards import (
    SOURCE_CARD_CLASSIFICATIONS,
    SOURCE_CARD_CLASSIFICATIONS_DIGEST,
    DecisionRefused,
    SchemaUnsupported,
    SourceCardLedger,
    card_digest,
    card_issues,
    classifications_digest,
    decision_blockers,
    derived_state,
    effective_rights,
    evidence_digest,
    hierarchy_blockers,
    load_card_schema,
    make_decision,
    raw_zone_download_blockers,
    schema_issues,
    suggest_classification,
    training_inclusion_blockers,
    validate_card,
    verify_decision,
)
from aivo_ml.receipts import SigningKeyring

ML_ROOT = Path(__file__).resolve().parents[1]
FIXTURES = ML_ROOT / "tests" / "fixtures" / "source-cards"
EXPECTED = json.loads((FIXTURES / "expected.json").read_text(encoding="utf-8"))
NOW = EXPECTED["nowIso"]
KEYRING = SigningKeyring(keys={1: "test-source-card-key"}, active_version=1)
LEGAL_A, LEGAL_B, ADMIN_C, AUDITOR = "u-legal-a", "u-legal-b", "u-admin-c", "u-auditor"


@pytest.fixture(scope="module")
def schema():
    return load_card_schema()


def fixture(name: str) -> dict:
    return json.loads((FIXTURES / f"{name}.json").read_text(encoding="utf-8"))


def decided(card: dict, classification: str = "TRAINING_CANDIDATE", ancestors=None) -> dict:
    """Two distinct authorized, signed approvals on `card` (helper)."""
    for who, role, when in (
        (LEGAL_A, "legal-compliance", "2026-08-31T12:00:00Z"),
        (ADMIN_C, "platform-admin", "2026-08-31T13:00:00Z"),
    ):
        event = make_decision(
            card,
            "classify",
            who,
            role,
            "Reviewed the verbatim licence snapshot.",
            when,
            classification=classification,
            ancestors=ancestors,
            keyring=KEYRING,
        )
        card.setdefault("decisions", []).append(event)
    return card


def ledger_with_chain() -> tuple[SourceCardLedger, dict, dict, dict]:
    """collection → document → embedded asset (third-party photo), imported."""
    ledger = SourceCardLedger(schema=load_card_schema())
    collection, doc, figure = (
        fixture("gb-nc-2014-collection"),
        fixture("gb-nc-2014-maths-ks1"),
        fixture("gb-nc-2014-maths-ks1-figure"),
    )
    for card in (collection, doc, figure):
        assert ledger.import_card(card, "u-importer", NOW).outcome == "created"
    return ledger, collection, doc, figure


def decide_twice(
    ledger: SourceCardLedger, source_id: str, version: str, classification="TRAINING_CANDIDATE"
):
    ledger.decide(
        source_id,
        version,
        LEGAL_A,
        "legal-compliance",
        "ok",
        "2026-08-31T12:00:00Z",
        classification,
        keyring=KEYRING,
    )
    ledger.decide(
        source_id,
        version,
        ADMIN_C,
        "platform-admin",
        "ok",
        "2026-08-31T13:00:00Z",
        classification,
        keyring=KEYRING,
    )


# ── Parity with the TypeScript reference ─────────────────────────────


def test_classification_vocabulary_is_closed_and_pins_the_twin_digest():
    assert SOURCE_CARD_CLASSIFICATIONS == (
        "TRAINING_CANDIDATE",
        "REFERENCE_OR_RAG_ONLY",
        "KT_POLICY_RESEARCH_CANDIDATE",
        "EVALUATION_ONLY",
        "HOLD_RIGHTS_UNCLEAR",
        "REJECTED",
    )
    assert classifications_digest() == SOURCE_CARD_CLASSIFICATIONS_DIGEST


def test_python_validator_uses_the_same_schema_file_the_typescript_contract_generates(schema):
    assert schema["$id"].endswith("/TrainingSourceCard.schema.json")
    assert "TrainingSourceCard" in schema["definitions"]
    enum = schema["definitions"]["TrainingSourceCard"]["properties"]["automation"]["properties"][
        "suggestedClassification"
    ]["enum"]
    assert tuple(enum) == SOURCE_CARD_CLASSIFICATIONS


@pytest.mark.parametrize("name", sorted(EXPECTED["cards"]))
def test_schema_parity_with_typescript_expected_json(name, schema):
    card = fixture(name)
    exp = EXPECTED["cards"][name]
    issues = validate_card(card, schema)
    if not exp["valid"]:
        assert issues, "the TS reference rejects this card; Python must too"
        return
    assert issues == []
    assert suggest_classification(card, NOW) == exp["suggestedClassification"]
    assert card_issues(card, NOW) == exp["issues"]
    assert card_digest(card) == exp["cardDigest"]
    assert evidence_digest(card) == exp["evidenceDigest"]


def test_every_fixture_on_disk_is_anchored():
    names = sorted(p.stem for p in FIXTURES.glob("*.json") if p.name != "expected.json")
    assert names == sorted(EXPECTED["cards"])


def test_schema_validator_refuses_unknown_keywords_instead_of_ignoring_them():
    with pytest.raises(SchemaUnsupported):
        schema_issues({"type": "object", "if": {}, "then": {}}, {})


def test_schema_issues_are_precise_paths(schema):
    card = fixture("gb-nc-2014-collection")
    card["licence"]["modelTraining"] = "yes-please"
    card["retrievalEvidence"]["contentSha256"] = "nothex"
    card["extra"] = 1
    issues = validate_card(card, schema)
    assert any(i.startswith("$.licence.modelTraining:not-in-enum:'yes-please'") for i in issues)
    assert any(i.startswith("$.retrievalEvidence.contentSha256:does-not-match") for i in issues)
    assert "$.extra:unknown-field" in issues


# ── Named negative cases ─────────────────────────────────────────────


def test_missing_evidence(schema):
    card = fixture("invalid-missing-evidence")
    issues = validate_card(card, schema)
    assert "$.retrievalEvidence:required" in issues
    good = fixture("gb-nc-2014-collection")
    del good["licence"]["snapshot"]
    assert "$.licence.snapshot:required" in validate_card(good, schema)
    assert "evidence.licence_snapshot_missing" in card_issues(good, NOW)
    assert suggest_classification(good, NOW) != "TRAINING_CANDIDATE"


def test_ambiguous_licence():
    card = fixture("ccss-terms-ambiguous")
    issues = card_issues(card, NOW)
    assert "licence.model_training_unclear" in issues
    assert "licence.ambiguous" in issues
    assert suggest_classification(card, NOW) == "HOLD_RIGHTS_UNCLEAR"
    blockers = decision_blockers(
        card, "TRAINING_CANDIDATE", LEGAL_A, "legal-compliance", card_digest(card), NOW
    )
    assert "decision-contradicts-evidence:licence.model_training_unclear" in blockers
    assert training_inclusion_blockers(card, NOW)  # undecided ⇒ blocked


def test_expired_terms():
    card = fixture("expired-commercial-grant")
    assert "terms.expired" in card_issues(card, NOW)
    assert "terms.expired" not in card_issues(card, "2025-06-01T00:00:00Z")
    inside = "2025-06-01T00:00:00Z"  # a grant recorded INSIDE the window …
    for who, role in ((LEGAL_A, "legal-compliance"), (ADMIN_C, "platform-admin")):
        card["decisions"].append(
            make_decision(
                card,
                "classify",
                who,
                role,
                "ok",
                inside,
                classification="TRAINING_CANDIDATE",
                keyring=KEYRING,
            )
        )
    assert training_inclusion_blockers(card, inside) == []
    assert "self:terms.expired" in training_inclusion_blockers(card, NOW)  # … blocks after expiry
    assert "decision-contradicts-evidence:terms.expired" in decision_blockers(
        card, "TRAINING_CANDIDATE", LEGAL_B, "legal-compliance", card_digest(card), NOW
    )


def test_conflicting_child_item_licence():
    ledger, collection, doc, figure = ledger_with_chain()
    decide_twice(ledger, collection["sourceId"], collection["version"])
    decide_twice(ledger, doc["sourceId"], doc["version"])
    eff = effective_rights(figure, [doc, collection], NOW)
    assert eff["modelTraining"] == "prohibited"
    assert eff["noDerivatives"] == "applies"
    assert eff["chain"] == [figure["sourceId"], doc["sourceId"], collection["sourceId"]]
    blockers = ledger.inclusion_blockers(figure["sourceId"], figure["version"], NOW)
    assert "self:licence.model_training_prohibited" in blockers
    assert "effective:model-training-prohibited" in blockers
    # A wrapper licence can never widen the item: even forcing a decision on
    # the figure is refused by the evidence.
    with pytest.raises(DecisionRefused) as exc:
        ledger.decide(
            figure["sourceId"],
            figure["version"],
            LEGAL_A,
            "legal-compliance",
            "x",
            NOW,
            "TRAINING_CANDIDATE",
            keyring=KEYRING,
        )
    assert any("licence.model_training_prohibited" in i for i in exc.value.issues)


def test_no_derivatives(schema):
    card = fixture("im-nd-edition")
    assert "licence.no_derivatives" in card_issues(card, NOW)
    assert suggest_classification(card, NOW) == "REJECTED"
    card["licence"]["noDerivatives"] = "does_not_apply"
    card["licence"]["modelTraining"] = "permitted"
    issues = validate_card(card, schema)
    assert "licence:contradiction:CC-BY-ND-4.0-requires-noDerivatives-applies" in issues
    assert "licence:contradiction:CC-BY-ND-4.0-cannot-permit-model-training" in issues


def test_noncommercial(schema):
    card = fixture("oak-pre-2022-lesson")
    assert "licence.noncommercial" in card_issues(card, NOW)
    assert suggest_classification(card, NOW) == "REJECTED"
    card["licence"]["commercialUse"] = "permitted"
    assert (
        "licence:contradiction:CC-BY-NC-4.0-cannot-permit-commercial-use-or-model-training"
        in validate_card(card, schema)
    )


def test_trademark_only_restrictions():
    card = fixture("ngss-trademark-only")
    assert card_issues(card, NOW) == [
        "licence.attribution_required",
        "licence.trademark_restricted",
    ]
    assert suggest_classification(card, NOW) == "HOLD_RIGHTS_UNCLEAR"
    assert "decision-contradicts-evidence:licence.trademark_restricted" in decision_blockers(
        card, "TRAINING_CANDIDATE", LEGAL_A, "legal-compliance", card_digest(card), NOW
    )
    # Narrowing to reference-only on the same evidence is allowed.
    assert (
        decision_blockers(
            card, "REFERENCE_OR_RAG_ONLY", LEGAL_A, "legal-compliance", card_digest(card), NOW
        )
        == []
    )


def test_third_party_exclusions():
    unresolved = fixture("third-party-unresolved")
    assert suggest_classification(unresolved, NOW) == "HOLD_RIGHTS_UNCLEAR"
    assert "decision-contradicts-evidence:third_party.unresolved" in decision_blockers(
        unresolved, "TRAINING_CANDIDATE", LEGAL_A, "legal-compliance", card_digest(unresolved), NOW
    )
    resolved = fixture("gb-nc-2014-maths-ks1")  # exclusion recorded ⇒ candidate
    assert "third_party.excluded" in card_issues(resolved, NOW)
    assert suggest_classification(resolved, NOW) == "TRAINING_CANDIDATE"


def test_changed_terms_create_new_version_and_reopen_review():
    ledger = SourceCardLedger(schema=load_card_schema())
    card = fixture("gb-nc-2014-collection")
    assert ledger.import_card(card, "u-importer", NOW).outcome == "created"
    decide_twice(ledger, card["sourceId"], card["version"])
    current = ledger.current(card["sourceId"], card["version"])
    assert current["registry"]["state"] == "decided" and current["registry"]["trainingEligible"]
    # New terms (licence snapshot changed) ⇒ new evidence digest ⇒ new revision.
    changed = fixture("gb-nc-2014-collection")
    changed["licence"]["snapshot"]["sha256"] = hashlib.sha256(b"new terms").hexdigest()
    outcome = ledger.import_card(changed, "u-importer", "2026-09-02T00:00:00Z")
    assert outcome.outcome == "superseded-previous"
    assert outcome.revision == 2
    assert outcome.superseded_evidence_digest == evidence_digest(card)
    fresh = ledger.current(card["sourceId"], card["version"])
    assert fresh["registry"]["revision"] == 2
    assert fresh["registry"]["state"] == "awaiting_review"
    assert fresh["registry"]["trainingEligible"] is False
    assert fresh["card"]["decisions"] == []  # decisions never carry over
    assert ledger.inclusion_blockers(card["sourceId"], card["version"], NOW) == ["self:no-decision"]
    # New bytes do the same.
    bytes_changed = fixture("gb-nc-2014-collection")
    bytes_changed["retrievalEvidence"]["contentSha256"] = hashlib.sha256(b"new bytes").hexdigest()
    assert (
        ledger.import_card(bytes_changed, "u-importer", "2026-09-03T00:00:00Z").outcome
        == "superseded-previous"
    )
    assert ledger.current(card["sourceId"], card["version"])["registry"]["revision"] == 3


def test_duplicate_import_idempotent():
    ledger = SourceCardLedger(schema=load_card_schema())
    card = fixture("gb-nc-2014-collection")
    first = ledger.import_card(card, "u-importer", NOW)
    assert first.outcome == "created"
    decide_twice(ledger, card["sourceId"], card["version"])
    before = ledger.digest()
    again = ledger.import_card(copy.deepcopy(card), "u-someone-else", "2026-09-05T00:00:00Z")
    assert again.outcome == "duplicate"
    assert again.revision == 1
    assert ledger.digest() == before  # nothing changed: no new row, decisions intact
    assert ledger.current(card["sourceId"], card["version"])["registry"]["trainingEligible"] is True


def test_self_approval_refused():
    ledger = SourceCardLedger(schema=load_card_schema())
    card = fixture("gb-nc-2014-collection")
    ledger.import_card(card, "u-importer", NOW)
    discoverer = card["automation"]["discoveredBy"]
    for actor in (discoverer, "u-importer"):
        with pytest.raises(DecisionRefused) as exc:
            ledger.decide(
                card["sourceId"],
                card["version"],
                actor,
                "legal-compliance",
                "mine",
                NOW,
                "TRAINING_CANDIDATE",
                keyring=KEYRING,
            )
        assert "self-approval-refused:discoverer-or-importer-cannot-decide" in exc.value.issues
    # And the same reviewer cannot supply both approvals.
    ledger.decide(
        card["sourceId"],
        card["version"],
        LEGAL_A,
        "legal-compliance",
        "ok",
        NOW,
        "TRAINING_CANDIDATE",
        keyring=KEYRING,
    )
    with pytest.raises(DecisionRefused) as exc:
        ledger.decide(
            card["sourceId"],
            card["version"],
            LEGAL_A,
            "legal-compliance",
            "again",
            "2026-09-01T01:00:00Z",
            "TRAINING_CANDIDATE",
            keyring=KEYRING,
        )
    assert "duplicate-approver:second-approval-must-differ" in exc.value.issues
    assert (
        ledger.current(card["sourceId"], card["version"])["registry"]["state"]
        == "pending_second_approval"
    )


def test_cross_tenant_operator_authorization_refused():
    """Only authorized rights-reviewer roles may grant training eligibility;
    every other operator seat (auditor, curriculum reviewer, tenant admin)
    is refused for grant-like decisions and never counts as an approval."""
    card = fixture("gb-nc-2014-collection")
    for role in ("auditor", "curriculum-reviewer", "tenant-admin", "ml-platform-engineer"):
        blockers = decision_blockers(
            card, "TRAINING_CANDIDATE", "u-x", role, card_digest(card), NOW
        )
        assert f"role-not-authorized-for-training-grant:{role}" in blockers
        blockers = decision_blockers(
            card, "KT_POLICY_RESEARCH_CANDIDATE", "u-x", role, card_digest(card), NOW
        )
        assert f"role-not-authorized-for-training-grant:{role}" in blockers
    # Two unauthorized "approvals" never make a grant.
    for who, role in ((AUDITOR, "auditor"), ("u-tenant", "tenant-admin")):
        card["decisions"].append(
            {
                "eventId": f"evt-{who}",
                "kind": "classify",
                "sourceId": card["sourceId"],
                "version": card["version"],
                "cardDigest": card_digest(card),
                "classification": "TRAINING_CANDIDATE",
                "decidedBy": who,
                "decidedByRole": role,
                "decidedAtUtc": NOW,
                "rationale": "x",
                "signature": {
                    "alg": "hmac-sha256",
                    "keyVersion": 1,
                    "signer": who,
                    "signedAt": NOW,
                    "payloadSha256": "sha256:" + "a" * 64,
                    "signature": "b" * 64,
                },
            }
        )
    state = derived_state(card, NOW, card_digest(card))
    assert state.training_eligible is False
    assert state.state == "pending_second_approval"


# ── Signing ──────────────────────────────────────────────────────────


def test_decision_signing_fails_closed_without_key(monkeypatch):
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1", raising=False)
    card = fixture("gb-nc-2014-collection")
    with pytest.raises(DecisionRefused) as exc:
        make_decision(
            card, "classify", LEGAL_A, "legal-compliance", "ok", NOW, classification="REJECTED"
        )
    assert any(i.startswith("signing-unavailable") for i in exc.value.issues)


def test_decision_signature_is_verified_and_tamper_is_detected():
    card = fixture("gb-nc-2014-collection")
    event = make_decision(
        card,
        "classify",
        LEGAL_A,
        "legal-compliance",
        "ok",
        NOW,
        classification="REJECTED",
        keyring=KEYRING,
    )
    assert verify_decision(event, KEYRING) == []
    tampered = copy.deepcopy(event)
    tampered["classification"] = "TRAINING_CANDIDATE"
    assert "decision.signature:payload-digest-mismatch" in verify_decision(tampered, KEYRING)
    re_attributed = copy.deepcopy(event)
    re_attributed["signature"]["signer"] = ADMIN_C
    assert "decision.signature:signature-mismatch" in verify_decision(re_attributed, KEYRING)
    other_key = SigningKeyring(keys={1: "someone-elses-key"}, active_version=1)
    assert "decision.signature:signature-mismatch" in verify_decision(event, other_key)
    unsigned = {k: v for k, v in event.items() if k != "signature"}
    assert any("signature:required" in i for i in verify_decision(unsigned, KEYRING))


# ── Gates ────────────────────────────────────────────────────────────


def test_reference_and_evaluation_only_never_pass_training_gate():
    for cls in ("REFERENCE_OR_RAG_ONLY", "EVALUATION_ONLY", "HOLD_RIGHTS_UNCLEAR", "REJECTED"):
        card = decided(fixture("gb-nc-2014-collection"), cls)
        for purpose in ("generative_training", "kt_policy_research"):
            assert (
                f"self:classification-never-passes-training-gate:{cls}"
                in training_inclusion_blockers(card, NOW, purpose)
            )
    kt = decided(fixture("kt-research-dataset"), "KT_POLICY_RESEARCH_CANDIDATE")
    assert (
        "self:classification-never-passes-training-gate:KT_POLICY_RESEARCH_CANDIDATE"
        in training_inclusion_blockers(kt, NOW, "generative_training")
    )
    assert training_inclusion_blockers(kt, NOW, "kt_policy_research") == []
    assert training_inclusion_blockers(decided(fixture("gb-nc-2014-collection")), NOW) == []


def test_collection_cannot_launder_ineligible_item():
    ledger, collection, doc, figure = ledger_with_chain()
    decide_twice(ledger, collection["sourceId"], collection["version"])
    decide_twice(ledger, doc["sourceId"], doc["version"])
    blockers = ledger.inclusion_blockers(collection["sourceId"], collection["version"], NOW)
    assert any(
        b.startswith(f"descendant-ineligible-not-excluded:{figure['sourceId']}:") for b in blockers
    )
    # Explicit exclusion by id is the ONLY way through.
    assert (
        ledger.inclusion_blockers(
            collection["sourceId"],
            collection["version"],
            NOW,
            excluded_source_ids=[figure["sourceId"]],
        )
        == []
    )
    # An undecided document is also "ineligible" — no inheritance of eligibility.
    fresh, coll2, doc2, fig2 = ledger_with_chain()
    decide_twice(fresh, coll2["sourceId"], coll2["version"])
    blockers = fresh.inclusion_blockers(
        coll2["sourceId"], coll2["version"], NOW, excluded_source_ids=[fig2["sourceId"]]
    )
    assert any(
        b.startswith(f"descendant-ineligible-not-excluded:{doc2['sourceId']}:") for b in blockers
    )


def test_revocation_propagation():
    ledger, collection, doc, figure = ledger_with_chain()
    decide_twice(ledger, collection["sourceId"], collection["version"])
    decide_twice(ledger, doc["sourceId"], doc["version"])
    excluded = [figure["sourceId"]]  # the third-party figure is excluded at extraction
    assert (
        ledger.inclusion_blockers(
            doc["sourceId"], doc["version"], NOW, excluded_source_ids=excluded
        )
        == []
    )
    event = ledger.decide(
        collection["sourceId"],
        collection["version"],
        LEGAL_B,
        "legal-compliance",
        "Rights holder withdrew permission.",
        "2026-09-01T00:00:00Z",
        kind="revoke",
        keyring=KEYRING,
    )
    assert event["kind"] == "revoke" and verify_decision(event, KEYRING) == []
    assert (
        ledger.current(collection["sourceId"], collection["version"])["registry"]["state"]
        == "revoked"
    )
    child = ledger.current(doc["sourceId"], doc["version"])["registry"]
    assert child["state"] == "revoked" and child["trainingEligible"] is False
    assert child["revokedViaAncestor"] == f"{collection['sourceId']}@{collection['version']}"
    assert ledger.inclusion_blockers(
        doc["sourceId"], doc["version"], NOW, excluded_source_ids=excluded
    ) == [f"self:revoked:{collection['sourceId']}@{collection['version']}"]
    # Revocation is terminal for that revision — no further decisions.
    with pytest.raises(DecisionRefused) as exc:
        ledger.decide(
            collection["sourceId"],
            collection["version"],
            LEGAL_A,
            "legal-compliance",
            "undo",
            "2026-09-02T00:00:00Z",
            "TRAINING_CANDIDATE",
            keyring=KEYRING,
        )
    assert "card-revoked" in exc.value.issues


def test_revocation_inherited_from_an_ancestor_is_sticky():
    """A descendant revoked THROUGH its ancestor carries no revoke event of
    its own; its own classify events must never re-derive it to decided,
    and no further decision is accepted on it."""
    ledger, collection, doc, _figure = ledger_with_chain()
    decide_twice(ledger, collection["sourceId"], collection["version"])
    decide_twice(ledger, doc["sourceId"], doc["version"])
    ledger.decide(
        collection["sourceId"],
        collection["version"],
        LEGAL_B,
        "legal-compliance",
        "Rights holder withdrew permission.",
        "2026-09-01T00:00:00Z",
        kind="revoke",
        keyring=KEYRING,
    )
    child = ledger.current(doc["sourceId"], doc["version"])
    assert child["registry"]["state"] == "revoked"
    assert not any(d.get("kind") == "revoke" for d in child["card"].get("decisions", []))
    # The registry refresh keeps it revoked even though its OWN events say "decided".
    ledger._refresh(child, "2026-09-02T00:00:00Z")
    assert child["registry"]["state"] == "revoked"
    assert child["registry"]["classification"] is None
    assert child["registry"]["trainingEligible"] is False
    assert (
        derived_state(child["card"], "2026-09-02T00:00:00Z").state == "decided"
    )  # own events alone
    with pytest.raises(DecisionRefused) as exc:
        ledger.decide(
            doc["sourceId"],
            doc["version"],
            LEGAL_B,
            "legal-compliance",
            "narrow it",
            "2026-09-02T00:00:00Z",
            "REFERENCE_OR_RAG_ONLY",
            keyring=KEYRING,
        )
    assert "card-revoked" in exc.value.issues
    via = f"{collection['sourceId']}@{collection['version']}"
    assert f"revoked-via-ancestor:{via}" in exc.value.issues
    assert ledger.inclusion_blockers(doc["sourceId"], doc["version"], "2026-09-02T00:00:00Z") == [
        f"self:revoked:{via}"
    ]


def test_unresolved_parent_refuses_grant_decisions_and_the_training_gate():
    """A card naming a parent that was never imported (or is ambiguous, or
    names another edition) cannot be GRANTED, not only blocked at the gate:
    narrowest-wins cannot be evaluated against a parent nobody has seen.
    Narrowing decisions never need the parent."""
    doc = fixture("gb-nc-2014-maths-ks1")
    collection = fixture("gb-nc-2014-collection")
    assert hierarchy_blockers(doc, None) == ["hierarchy:parent-missing:gb-dfe-nc-2014"]
    assert hierarchy_blockers(doc, [fixture("ccss-terms-ambiguous")]) == [
        "hierarchy:parent-missing:gb-dfe-nc-2014"
    ]
    wrong_edition = fixture("gb-nc-2014-collection")
    wrong_edition["version"] = "2020-01-01"
    assert hierarchy_blockers(doc, [wrong_edition]) == [
        "hierarchy:parent-version-mismatch:gb-dfe-nc-2014@2014-09-01"
    ]
    assert hierarchy_blockers(doc, [collection]) == []
    assert hierarchy_blockers(collection, None) == []  # a root has no hierarchy
    for cls in ("TRAINING_CANDIDATE", "KT_POLICY_RESEARCH_CANDIDATE"):
        blockers = decision_blockers(
            doc, cls, LEGAL_A, "legal-compliance", card_digest(doc), NOW, ancestors=None
        )
        assert "hierarchy:parent-missing:gb-dfe-nc-2014" in blockers, cls
    assert "hierarchy:parent-version-mismatch:gb-dfe-nc-2014@2014-09-01" in decision_blockers(
        doc,
        "TRAINING_CANDIDATE",
        LEGAL_A,
        "legal-compliance",
        card_digest(doc),
        NOW,
        ancestors=[wrong_edition],
    )
    for cls in ("REJECTED", "HOLD_RIGHTS_UNCLEAR", "REFERENCE_OR_RAG_ONLY", "EVALUATION_ONLY"):
        assert (
            decision_blockers(doc, cls, LEGAL_A, "legal-compliance", card_digest(doc), NOW) == []
        ), cls
    # Through the ledger: the document imported ALONE cannot be granted …
    ledger = SourceCardLedger(schema=load_card_schema())
    assert ledger.import_card(fixture("gb-nc-2014-maths-ks1"), "u-importer", NOW).outcome == (
        "created"
    )
    with pytest.raises(DecisionRefused) as exc:
        ledger.decide(
            doc["sourceId"],
            doc["version"],
            LEGAL_A,
            "legal-compliance",
            "ok",
            NOW,
            "TRAINING_CANDIDATE",
            keyring=KEYRING,
        )
    assert "hierarchy:parent-missing:gb-dfe-nc-2014" in exc.value.issues
    assert ledger.inclusion_blockers(doc["sourceId"], doc["version"], NOW)[0] == (
        "hierarchy:parent-missing:gb-dfe-nc-2014"
    )
    # … a narrowing decision is recorded …
    ledger.decide(
        doc["sourceId"],
        doc["version"],
        LEGAL_A,
        "legal-compliance",
        "hold until the collection is carded",
        NOW,
        "HOLD_RIGHTS_UNCLEAR",
        keyring=KEYRING,
    )
    assert ledger.current(doc["sourceId"], doc["version"])["registry"]["state"] == "decided"
    # … and once the parent is imported, the grant path opens.
    assert ledger.import_card(collection, "u-importer", NOW).outcome == "created"
    ledger.decide(
        doc["sourceId"],
        doc["version"],
        LEGAL_A,
        "legal-compliance",
        "ok",
        "2026-09-01T01:00:00Z",
        "TRAINING_CANDIDATE",
        keyring=KEYRING,
    )
    assert ledger.current(doc["sourceId"], doc["version"])["registry"]["state"] == (
        "pending_second_approval"
    )
    # Ambiguous parent: two current editions and no parentVersion ⇒ unresolved.
    ambiguous = SourceCardLedger(schema=load_card_schema())
    loose = fixture("gb-nc-2014-maths-ks1")
    del loose["parentVersion"]
    second = fixture("gb-nc-2014-collection")
    second["version"] = "2020-01-01"
    for card in (loose, fixture("gb-nc-2014-collection"), second):
        assert ambiguous.import_card(card, "u-importer", NOW).outcome == "created"
    assert ambiguous.ancestors(loose) == []
    with pytest.raises(DecisionRefused) as exc:
        ambiguous.decide(
            loose["sourceId"],
            loose["version"],
            LEGAL_A,
            "legal-compliance",
            "ok",
            NOW,
            "TRAINING_CANDIDATE",
            keyring=KEYRING,
        )
    assert "hierarchy:parent-missing:gb-dfe-nc-2014" in exc.value.issues


def test_revocation_is_edition_exact():
    """Revoking one edition of a source id never touches another edition or
    the cards under it — exact edition/version semantics, both for the
    descendant walk and for the ledger state."""
    ledger = SourceCardLedger(schema=load_card_schema())
    old_coll, old_doc = fixture("gb-nc-2014-collection"), fixture("gb-nc-2014-maths-ks1")
    new_coll, new_doc = fixture("gb-nc-2014-collection"), fixture("gb-nc-2014-maths-ks1")
    new_coll["version"] = "2020-01-01"
    new_coll["retrievalEvidence"]["contentSha256"] = hashlib.sha256(b"2020 bytes").hexdigest()
    new_doc["version"] = "2020-01-01"
    new_doc["parentVersion"] = "2020-01-01"
    new_doc["retrievalEvidence"]["contentSha256"] = hashlib.sha256(b"2020 doc").hexdigest()
    for card in (old_coll, old_doc, new_coll, new_doc):
        assert ledger.import_card(card, "u-importer", NOW).outcome == "created"
    for card in (old_coll, old_doc, new_coll, new_doc):
        decide_twice(ledger, card["sourceId"], card["version"])
    assert [c["version"] for c in ledger.descendants("gb-dfe-nc-2014", "2014-09-01")] == [
        "2014-09-01"
    ]
    assert [c["version"] for c in ledger.descendants("gb-dfe-nc-2014", "2020-01-01")] == [
        "2020-01-01"
    ]
    assert sorted(c["version"] for c in ledger.descendants("gb-dfe-nc-2014")) == [
        "2014-09-01",
        "2020-01-01",
    ]
    ledger.decide(
        "gb-dfe-nc-2014",
        "2014-09-01",
        LEGAL_B,
        "legal-compliance",
        "2014 edition withdrawn",
        "2026-09-01T00:00:00Z",
        kind="revoke",
        keyring=KEYRING,
    )
    old = ledger.current("gb-dfe-nc-2014-maths-ks1", "2014-09-01")["registry"]
    assert old["state"] == "revoked" and old["revokedViaAncestor"] == "gb-dfe-nc-2014@2014-09-01"
    new = ledger.current("gb-dfe-nc-2014-maths-ks1", "2020-01-01")["registry"]
    assert new["state"] == "decided" and new["trainingEligible"] is True
    assert ledger.current("gb-dfe-nc-2014", "2020-01-01")["registry"]["state"] == "decided"
    assert ledger.inclusion_blockers("gb-dfe-nc-2014-maths-ks1", "2020-01-01", NOW) == []
    assert ledger.inclusion_blockers("gb-dfe-nc-2014-maths-ks1", "2014-09-01", NOW) == [
        "self:revoked:gb-dfe-nc-2014@2014-09-01"
    ]
    # A child naming NO parent version is claimed by every edition (conservative).
    loose = fixture("gb-nc-2014-maths-ks1")
    loose["version"] = "loose"
    del loose["parentVersion"]
    loose["retrievalEvidence"]["contentSha256"] = hashlib.sha256(b"loose").hexdigest()
    assert ledger.import_card(loose, "u-importer", NOW).outcome == "created"
    assert "loose" in [c["version"] for c in ledger.descendants("gb-dfe-nc-2014", "2020-01-01")]
    ledger.decide(
        "gb-dfe-nc-2014",
        "2020-01-01",
        LEGAL_B,
        "legal-compliance",
        "2020 edition withdrawn",
        "2026-09-02T00:00:00Z",
        kind="revoke",
        keyring=KEYRING,
    )
    assert ledger.current("gb-dfe-nc-2014-maths-ks1", "loose")["registry"]["state"] == "revoked"
    assert ledger.current("gb-dfe-nc-2014-maths-ks1", "2020-01-01")["registry"]["state"] == (
        "revoked"
    )


def test_expired_decision_is_not_effective_and_review_reopens():
    """A TRAINING_CANDIDATE grant with expiresAtUtc lapses: the events stop
    counting, the derived state falls back to awaiting_review and the
    training gate closes — nothing but a NEW decision re-opens it."""
    card = fixture("gb-nc-2014-collection")
    inside = "2026-08-31T12:00:00Z"
    for who, role in ((LEGAL_A, "legal-compliance"), (ADMIN_C, "platform-admin")):
        card.setdefault("decisions", []).append(
            make_decision(
                card,
                "classify",
                who,
                role,
                "ok",
                inside,
                classification="TRAINING_CANDIDATE",
                expires_at_utc="2026-09-01T00:00:00Z",
                keyring=KEYRING,
            )
        )
    live = derived_state(card, "2026-08-31T23:59:59Z", card_digest(card))
    assert live.state == "decided" and live.training_eligible is True
    assert training_inclusion_blockers(card, "2026-08-31T23:59:59Z") == []
    lapsed = derived_state(card, "2026-09-01T00:00:01Z", card_digest(card))
    assert lapsed.state == "awaiting_review" and lapsed.training_eligible is False
    assert len([n for n in lapsed.notes if n.startswith("decision-not-effective:")]) == 2
    assert "self:no-decision" in training_inclusion_blockers(card, "2026-09-01T00:00:01Z")


_RAW_ZONE_GATE = "raw_zone_download_blockers"
#: Modules that fetch corpus bytes over the network TODAY without consulting the
#: raw-zone gate. This is the documented HOLD (CC-11 verification.md): the
#: acquisition ledger mission (CC-23/24) must route every corpus fetch through
#: `raw_zone_download_blockers` and then delete its entry here. Adding a new
#: entry is a review decision, not a convenience.
_UNGATED_LEGACY_FETCHERS = frozenset({"ml/scripts/acquire_licensed_corpus.py"})
#: Modules that talk to the GOVERNED model-serving gateway (JSON over HTTP)
#: and persist evidence RECORDS, never corpus bytes: the C11 serving
#: qualifier (reads the committed CCSS corpus from the repository, posts
#: synthetic prompts to the gateway) and the C12 operator workflow (registry
#: readback / registration / rollback / kill switch). They match the
#: downloader heuristic only lexically; the assertion below pins that they
#: name no corpus object class and no corpus download endpoint.
_GATEWAY_CLIENTS = frozenset(
    {"ml/scripts/qualify_serving_candidate.py", "ml/src/aivo_ml/orchestration/steps.py"}
)
_CORPUS_DOWNLOAD_MARKERS = ("raw-sources/", "released-shards/", "gutenberg", "wikipedia")


def _fetches_corpus(text: str) -> bool:
    """A corpus DOWNLOADER fetches over the network AND persists what it
    fetched AND talks about corpus material. (The runner protocol client and
    the eval harness fetch JSON from the governed API and persist nothing.)"""
    does_fetch = any(
        marker in text for marker in ("urllib.request.urlopen(", "requests.get(", "httpx.")
    )
    persists = any(marker in text for marker in (".write_bytes(", ".write_text(", '"wb"'))
    corpus_words = ("corpus", "raw zone", "raw_zone", "gutenberg", "wikipedia", "shard")
    return does_fetch and persists and any(word in text.lower() for word in corpus_words)


def test_planted_defect_every_corpus_fetcher_consults_the_raw_zone_gate():
    """Planted-defect guard for the raw-zone half of acceptance criterion 1:
    any module under aivo_ml or ml/scripts that downloads corpus bytes must
    import `raw_zone_download_blockers`. The only exemptions are the
    documented legacy fetchers above (a HOLD, not a PASS)."""
    repo = ML_ROOT.parent
    candidates = sorted(
        {*(ML_ROOT / "src" / "aivo_ml").rglob("*.py"), *(ML_ROOT / "scripts").glob("*.py")}
    )
    offenders: list[str] = []
    seen_exempt: set[str] = set()
    seen_gateway: set[str] = set()
    for path in candidates:
        rel = path.relative_to(repo).as_posix()
        text = path.read_text(encoding="utf-8")
        if path.name == "source_cards.py" or not _fetches_corpus(text):
            continue
        if _RAW_ZONE_GATE in text:
            continue
        if rel in _UNGATED_LEGACY_FETCHERS:
            seen_exempt.add(rel)
            continue
        if rel in _GATEWAY_CLIENTS:
            leaks = [m for m in _CORPUS_DOWNLOAD_MARKERS if m in text.lower()]
            assert leaks == [], f"gateway client {rel} names corpus download material: {leaks}"
            seen_gateway.add(rel)
            continue
        offenders.append(rel)
    assert offenders == [], f"corpus fetchers that bypass the raw-zone gate: {offenders}"
    # The exemption list must describe reality: a stale entry is a lie in the evidence.
    assert seen_exempt == set(_UNGATED_LEGACY_FETCHERS), (
        f"stale raw-zone exemption(s): {set(_UNGATED_LEGACY_FETCHERS) - seen_exempt}"
    )
    assert seen_gateway == set(_GATEWAY_CLIENTS), (
        f"stale gateway-client entry(ies): {set(_GATEWAY_CLIENTS) - seen_gateway}"
    )


def test_raw_zone_download_requires_a_policy_decision():
    card = fixture("gb-nc-2014-collection")
    assert "self:no-policy-decision:awaiting_review" in raw_zone_download_blockers(card, NOW)
    assert (
        raw_zone_download_blockers(
            decided(fixture("gb-nc-2014-collection"), "REFERENCE_OR_RAG_ONLY"), NOW
        )
        == []
    )
    assert "self:classification-forbids-download:REJECTED" in raw_zone_download_blockers(
        decided(fixture("gb-nc-2014-collection"), "REJECTED"), NOW
    )
    robots = decided(fixture("robots-disallows"), "REFERENCE_OR_RAG_ONLY")
    assert "self:robots.disallows" in raw_zone_download_blockers(robots, NOW)


# ── Release-gate integration (release_gates.py) ──────────────────────

KEY_ENV = {"AIVO_TRAINING_RECEIPT_KEY_V1": "test-key-source-cards"}


def _corpus_source(source_id: str, origin: str) -> CorpusSource:
    return CorpusSource(
        id=source_id,
        title="Synthetic fixture text",
        license="public-domain",
        provenance="fixture://synthetic",
        data_origin=origin,
        shards=(CorpusShard(path="shards/a.jsonl", sha256="a" * 64, bytes_=8, documents=1),),
    )


def _rights(source_id: str, **overrides) -> SourceRights:
    base = {
        "source_id": source_id,
        "owner": "Fixture owner",
        "origin": "fixture",
        "license_or_grant": "public-domain",
        "commercial_training_permission": "granted",
        "child_data_status": "none",
        "consent_basis": "not-applicable-no-personal-data",
        "permitted_purposes": ("model_training",),
        "retention_rule": "delete-after-5-years",
        "deletion_rule": "cascade",
        "jurisdiction": "GB",
        "reviewer": "privacy.reviewer",
        "review_date": "2026-08-28",
        "source_hash": "b" * 64,
    }
    base.update(overrides)
    return SourceRights(**base)


DOCS = [("doc-1", "Photosynthesis converts light energy into chemical energy in plants.")]
EVALS = [("eval-1", "Name the process by which plants store light energy.")]


def _release(manifest, ledger, cards, **kw):
    return release_dataset(
        manifest, ledger, DOCS, EVALS, "fixture-ds", "0.0.1", source_cards=cards, now=NOW, **kw
    )


def test_release_gate_requires_source_cards_for_real_sources(monkeypatch):
    for k, v in KEY_ENV.items():
        monkeypatch.setenv(k, v)
    manifest = CorpusManifest(name="c", version="1", sources=(_corpus_source("real-src", "real"),))
    rights = RightsLedger()
    rights.add(_rights("real-src"))
    with pytest.raises(DatasetReleaseRefused) as exc:
        _release(manifest, rights, None)
    assert any(i.startswith("source-card-ledger-missing") for i in exc.value.issues)
    assert "real-src:source-card-missing" in exc.value.issues
    assert exc.value.bundle["sourceCardGateReport"]["verdicts"][0]["verdict"] == "blocked"
    # A synthetic source is governed by provenance.py, not by cards.
    synthetic = CorpusManifest(
        name="c", version="1", sources=(_corpus_source("synth", "synthetic"),)
    )
    synth_rights = RightsLedger()
    synth_rights.add(_rights("synth"))
    bundle = _release(synthetic, synth_rights, None)
    assert bundle["datasetReceipt"]["outcome"] == "released"
    assert bundle["sourceCardGateReport"]["verdicts"][0]["verdict"].startswith("not-card-governed")


def test_release_gate_passes_with_eligible_card_chain_and_blocks_reference_only(monkeypatch):
    for k, v in KEY_ENV.items():
        monkeypatch.setenv(k, v)
    cards, collection, doc, figure = ledger_with_chain()
    decide_twice(cards, collection["sourceId"], collection["version"])
    decide_twice(cards, doc["sourceId"], doc["version"])
    manifest = CorpusManifest(name="c", version="1", sources=(_corpus_source("real-src", "real"),))
    rights = RightsLedger()
    # The document has an ineligible embedded asset (the third-party
    # figure): even document-level inclusion must exclude it by id.
    rights.add(
        _rights(
            "real-src",
            source_card_id=doc["sourceId"],
            source_card_version=doc["version"],
            excluded_source_ids=(figure["sourceId"],),
        )
    )
    bundle = _release(manifest, rights, cards)
    assert bundle["datasetReceipt"]["outcome"] == "released"
    assert bundle["sourceCardGateReport"]["verdicts"][0]["verdict"] == "eligible"
    assert bundle["sourceCardGateReport"]["ledgerDigest"] == cards.digest()
    # Collection-level inclusion must exclude the ineligible figure by id.
    coll_rights = RightsLedger()
    coll_rights.add(
        _rights(
            "real-src",
            source_card_id=collection["sourceId"],
            source_card_version=collection["version"],
        )
    )
    with pytest.raises(DatasetReleaseRefused) as exc:
        _release(manifest, coll_rights, cards)
    assert any("descendant-ineligible-not-excluded" in i for i in exc.value.issues)
    excl = RightsLedger()
    excl.add(
        _rights(
            "real-src",
            source_card_id=collection["sourceId"],
            source_card_version=collection["version"],
            excluded_source_ids=(figure["sourceId"],),
        )
    )
    assert _release(manifest, excl, cards)["datasetReceipt"]["outcome"] == "released"
    # REFERENCE_OR_RAG_ONLY / EVALUATION_ONLY can never be released for training.
    for cls in ("REFERENCE_OR_RAG_ONLY", "EVALUATION_ONLY"):
        ref_cards = SourceCardLedger(schema=load_card_schema())
        ref = fixture("gb-nc-2014-collection")
        ref_cards.import_card(ref, "u-importer", NOW)
        decide_twice(ref_cards, ref["sourceId"], ref["version"], cls)
        ref_rights = RightsLedger()
        ref_rights.add(
            _rights("real-src", source_card_id=ref["sourceId"], source_card_version=ref["version"])
        )
        with pytest.raises(DatasetReleaseRefused) as exc:
            _release(manifest, ref_rights, ref_cards)
        assert any(
            f"classification-never-passes-training-gate:{cls}" in i for i in exc.value.issues
        )


# ── CLI (offline) ────────────────────────────────────────────────────


def _cli(*args: str, env: dict | None = None) -> subprocess.CompletedProcess:
    return subprocess.run(
        [sys.executable, str(ML_ROOT / "scripts" / "source_cards.py"), *args],
        capture_output=True,
        text=True,
        env=env,
        check=False,
    )


def test_cli_validate_import_export_round_trip(tmp_path):
    good = tmp_path / "cards"
    good.mkdir()
    for name in ("gb-nc-2014-collection", "gb-nc-2014-maths-ks1", "oak-pre-2022-lesson"):
        (good / f"{name}.json").write_text(json.dumps(fixture(name)), encoding="utf-8")
    res = _cli("--json", "--now", NOW, "validate", str(good))
    assert res.returncode == 0, res.stderr
    report = json.loads(res.stdout)
    assert report["summary"] == {"ok": 3, "failed": 0}
    assert {r["evidenceSuggestion"] for r in report["cards"]} == {"TRAINING_CANDIDATE", "REJECTED"}

    bad = tmp_path / "bad"
    bad.mkdir()
    (bad / "invalid-missing-evidence.json").write_text(
        json.dumps(fixture("invalid-missing-evidence")), encoding="utf-8"
    )
    (bad / "not-json.json").write_text("{", encoding="utf-8")
    res = _cli("--now", NOW, "validate", str(bad))
    assert res.returncode == 1
    assert "$.retrievalEvidence:required" in res.stdout
    assert "json:" in res.stdout

    registry = tmp_path / "registry.json"
    res = _cli("--json", "--now", NOW, "import", str(good), "--registry", str(registry))
    assert res.returncode == 0, res.stderr
    first = json.loads(res.stdout)
    assert {r["outcome"] for r in first["cards"]} == {"created"}
    res = _cli("--json", "--now", NOW, "import", str(good), "--registry", str(registry))
    second = json.loads(res.stdout)
    assert {r["outcome"] for r in second["cards"]} == {"duplicate"}
    assert second["registryDigest"] == first["registryDigest"]

    out = tmp_path / "export"
    res = _cli("--json", "export", "--registry", str(registry), str(out))
    assert res.returncode == 0, res.stderr
    exported = sorted(p.name for p in out.glob("*.json"))
    assert exported == [
        "gb-dfe-nc-2014-maths-ks1@2014-09-01.json",
        "gb-dfe-nc-2014@2014-09-01.json",
        "oak-pre-2022-lesson-y4-fractions@2021-03-15.json",
    ]
    res = _cli("--json", "--now", NOW, "validate", str(out))
    assert res.returncode == 0

    # Strict mode refuses a card whose recorded suggestion overstates the evidence.
    overstated = tmp_path / "overstated"
    overstated.mkdir()
    card = fixture("oak-pre-2022-lesson")
    card["automation"]["suggestedClassification"] = "TRAINING_CANDIDATE"
    (overstated / "oak.json").write_text(json.dumps(card), encoding="utf-8")
    res = _cli("--now", NOW, "validate", "--strict", str(overstated))
    assert res.returncode == 1
    assert "may not overstate" in res.stdout


def test_cli_refuses_when_schema_artifact_is_missing(tmp_path):
    res = _cli(
        "validate",
        str(FIXTURES / "gb-nc-2014-collection.json"),
        env={"AIVO_SOURCE_CARD_SCHEMA": str(tmp_path / "missing.json"), "PATH": "/usr/bin:/bin"},
    )
    assert res.returncode == 2
    assert "REFUSED" in res.stderr
