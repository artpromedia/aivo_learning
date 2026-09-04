"""CC-23 — the acquisition plan draft against the CC-24 verifier: schema-valid
but refused as emitted (no approvals, no signature, no pinned digest, no
decided card); a discovery identity can never approve; two-person approval
with separation of duties; unlisted (source, version, digest) combinations
refused; the fixture flow through to a signed plan and a fetchable entry.
Synthetic fixtures + a test-only keyring; no network."""

from __future__ import annotations

import copy
import json
from pathlib import Path

import pytest

from aivo_ml.acquisition.corpus_downloader import (
    CorpusAcquisitionRefused,
    RunOptions,
    acquire_corpus,
)
from aivo_ml.acquisition.landing_zone import LandingZone, LocalRawObjectStore
from aivo_ml.acquisition.plan_verification import (
    PlanEntry,
    entry_card_blockers,
    load_plan_schema,
    make_plan_approval,
    plan_digest,
    validate_plan_document,
    verify_plan,
)
from aivo_ml.acquisition.receipts import find_credential_material
from aivo_ml.corpus.decision_ledger.consolidate import DiscoveryContext, consolidate
from aivo_ml.corpus.decision_ledger.plan_builder import (
    DECISION_OPTIONS,
    FIRST_WAVE_MAX_TOTAL_BYTES,
    MODEL_FAMILIES,
    Candidate,
    build_entry,
    build_plan_draft,
    draft_structural_issues,
    grade_bands_from_text,
    option_for_classification,
    pinned_asset,
    refused_uses,
    select_first_wave,
    unwrap_plan,
)
from aivo_ml.corpus.decision_ledger.signatures import (
    ApprovalPolicyRefused,
    approval_policy_issues,
    approve,
    assemble_signed_plan,
    empty_slot,
    forbidden_identities,
    ledger_binding_issues,
    required_roles_for,
    slot_issues,
    verify_signed_plan,
)
from aivo_ml.corpus.source_cards import SourceCardLedger, schema_issues
from aivo_ml.receipts import SigningKeyring

ML_ROOT = Path(__file__).resolve().parents[1]
FIXTURES = ML_ROOT / "tests" / "fixtures" / "source-cards"
NOW = "2026-09-01T00:00:00Z"
LATER = "2026-09-01T12:00:00Z"
KEYRING = SigningKeyring(keys={1: "test-cc23-decision-ledger-key"}, active_version=1)
OTHER_KEYRING = SigningKeyring(keys={1: "another-key"}, active_version=1)
LEGAL_A, ADMIN_C, CURRICULUM_D, PRIVACY_E, MLDATA_F = (
    "u-legal-a",
    "u-admin-c",
    "u-curriculum-d",
    "u-privacy-e",
    "u-mldata-f",
)
COLLECTION, DOCUMENT, FIGURE = (
    "gb-dfe-nc-2014",
    "gb-dfe-nc-2014-maths-ks1",
    "gb-dfe-nc-2014-maths-ks1-fig2",
)
VERSION = "2014-09-01"


def fixture(name: str) -> dict:
    return json.loads((FIXTURES / f"{name}.json").read_text(encoding="utf-8"))


def pinned(card: dict) -> dict:
    """The card's retrieval evidence fingerprints ITS asset (finalUrl == assetUrl)."""
    out = copy.deepcopy(card)
    out["retrievalEvidence"]["finalUrl"] = out.get("assetUrl") or out["sourceUrl"]
    return out


@pytest.fixture(scope="module")
def run(tmp_path_factory):
    cards = tmp_path_factory.mktemp("cards")
    for name, card in (
        ("collection", fixture("gb-nc-2014-collection")),
        ("document", pinned(fixture("gb-nc-2014-maths-ks1"))),
        ("figure", fixture("gb-nc-2014-maths-ks1-figure")),
        ("kt", fixture("kt-research-dataset")),
    ):
        (cards / f"{name}.json").write_text(json.dumps(card), encoding="utf-8")
    return consolidate([cards], now=NOW, context=DiscoveryContext(), require_pinned=True)


# ── Decision options ────────────────────────────────────────────────


def test_every_option_maps_to_a_classification_purpose_and_families_and_refuses_broader_uses():
    assert set(DECISION_OPTIONS) == {
        "reference_rag",
        "generative_training",
        "embedding_pairs",
        "kt_policy_research",
        "evaluation_only",
        "hold",
        "rejection",
    }
    for option in DECISION_OPTIONS.values():
        assert option.card_classification in (
            "TRAINING_CANDIDATE",
            "REFERENCE_OR_RAG_ONLY",
            "KT_POLICY_RESEARCH_CANDIDATE",
            "EVALUATION_ONLY",
            "HOLD_RIGHTS_UNCLEAR",
            "REJECTED",
        )
        assert set(option.model_families) <= set(MODEL_FAMILIES)
        assert option.fetchable == (option.plan_purpose is not None)
    assert refused_uses("generative_training", "model_training", "aivo-educore") == []
    assert refused_uses("generative_training", "model_training", "aivo-kt")
    assert refused_uses("generative_training", "kt_policy_research", "aivo-educore")
    assert refused_uses("reference_rag", "model_training", "aivo-educore")
    assert refused_uses("reference_rag", "reference_retrieval", "aivo-embed") == []
    assert refused_uses("evaluation_only", "model_training", "aivo-educore")
    assert refused_uses("kt_policy_research", "kt_policy_research", "aivo-kt") == []
    assert refused_uses("kt_policy_research", "model_training", "aivo-kt")
    assert "option-permits-nothing:hold" in refused_uses(
        "hold", "reference_retrieval", "aivo-educore"
    )
    assert refused_uses("rejection", "evaluation", "aivo-safety")
    assert refused_uses("generative_training", "model_training", "aivo-unknown")
    assert refused_uses("no-such-option", "model_training", "aivo-educore")
    assert option_for_classification("REFERENCE_OR_RAG_ONLY").key == "reference_rag"
    with pytest.raises(ValueError):
        option_for_classification("APPROVED")


# ── The draft is CC-24 schema-valid and refused as emitted ──────────


def test_draft_is_schema_valid_bounded_pinned_and_source_version_specific(run):
    plan = run.plan
    assert plan is not None and run.envelope is not None
    schema = load_plan_schema()
    assert schema_issues(schema, plan, schema) == []
    assert draft_structural_issues(plan) == []
    assert set(validate_plan_document(plan)) == {
        "approvals:empty",
        "approvals:training-acquisition-needs-2-distinct-rights-reviewers:0",
    }
    (entry,) = plan["entries"]
    card = run.registry.current(DOCUMENT, VERSION)["card"]
    assert entry["sourceCardId"] == DOCUMENT and entry["sourceCardVersion"] == VERSION
    assert (
        entry["sourceCardDigest"]
        == run.registry.current(DOCUMENT, VERSION)["registry"]["cardDigest"]
    )
    assert entry["licenceSnapshotSha256"] == card["licence"]["snapshot"]["sha256"]
    obj = entry["connector"]["config"]["objects"][0]
    assert (
        obj["url"] == card["assetUrl"]
        and obj["expectedSha256"] == card["retrievalEvidence"]["contentSha256"]
    )
    assert entry["purpose"] == "model_training" and entry["modelFamilies"] == ["aivo-educore"]
    assert entry["expectedExclusions"] == [FIGURE]  # the rejected figure is excluded by id
    assert entry["budgets"]["maxDocuments"] == 1 and entry["budgets"]["concurrency"] == 1
    assert (
        entry["budgets"]["maxBytes"]
        <= plan["budgets"]["maxTotalBytes"]
        <= FIRST_WAVE_MAX_TOTAL_BYTES
    )
    assert (
        entry["stopConditions"]["stopOnChecksumMismatch"]
        and entry["stopConditions"]["stopOnTermsChange"]
    )
    assert entry["termsCheck"]["expectedSha256"] == card["licence"]["snapshot"]["sha256"]
    assert "MEASURED at discovery" in entry["notes"]
    env = run.envelope
    assert env["status"] == "NOT_APPROVED" and env["pinnedDigest"] is None
    assert env["planPayloadDigest"] == plan_digest(plan)
    assert env["plan"]["sourceDecisionLedgerDigest"] == run.ledger_digest
    assert env["entryGate"] == {
        "evaluatedAtUtc": NOW,
        "entries": 1,
        "blocked": 1,
        "fetchable": 0,
        "blockerKinds": {
            "no-effective-classification": 1,
            "raw-zone:ancestor": 1,
            "raw-zone:self": 1,
            "training-gate:ancestor": 1,
            "training-gate:self": 1,
        },
    }
    assert {d["sourceId"] for d in env["deferred"]} == {COLLECTION, FIGURE, "kt-research-logs-2019"}
    assert find_credential_material(env) == []


def test_cc24_verifier_refuses_the_draft_and_its_envelope(run):
    plan, env = run.plan, run.envelope
    issues = verify_plan(plan, plan_digest(plan), NOW, KEYRING)
    assert "plan-invalid:approvals:empty" in issues
    assert any("needs-2-distinct-rights-reviewers:0" in i for i in issues)
    assert verify_plan(env, plan_digest(plan), NOW, KEYRING)[0].startswith("plan-invalid:")
    assert unwrap_plan(env) == plan and unwrap_plan(plan) == plan
    # even with the approvals gate bypassed, an unsigned / unpinned plan never verifies
    forged = dict(plan)
    forged["approvals"] = [
        make_plan_approval(plan, LEGAL_A, "legal-compliance", NOW, keyring=KEYRING),
        make_plan_approval(plan, ADMIN_C, "platform-admin", NOW, keyring=KEYRING),
    ]
    issues = verify_plan(forged, None, NOW, KEYRING)
    assert any(i.startswith("plan-digest-not-pinned") for i in issues)
    assert any(i.startswith("plan-unsigned") for i in issues)
    policy = verify_signed_plan(plan, plan_digest(plan), NOW, KEYRING, run.required_roles)
    assert "policy:approvals:empty" in policy and any(
        i.startswith("policy:routed-role-unsigned:") for i in policy
    )


def test_downloader_refuses_the_draft_before_any_request_and_writes_a_failed_receipt(run, tmp_path):
    plan = run.plan
    zone = LandingZone(LocalRawObjectStore(tmp_path / "zone"))
    with pytest.raises(CorpusAcquisitionRefused) as info:
        acquire_corpus(
            plan,
            plan_digest(plan),
            run.registry,
            zone,
            tmp_path / "run",
            keyring=KEYRING,
            options=RunOptions(fixture_mode=True, now=lambda: NOW),
        )
    assert any("approvals:empty" in i for i in info.value.issues)
    receipt = json.loads((tmp_path / "run" / "receipt.json").read_text(encoding="utf-8"))
    assert receipt["outcome"] == "failed" and receipt["issues"]
    assert not list((tmp_path / "zone").rglob("raw/*"))


def test_every_entry_is_blocked_by_the_live_card_gate_until_a_decision_exists(run):
    for raw in run.plan["entries"]:
        blockers, card = entry_card_blockers(PlanEntry.from_dict(raw), run.registry, NOW)
        assert card is not None
        assert "raw-zone:self:no-policy-decision:awaiting_review" in blockers
        assert "raw-zone:ancestor:gb-dfe-nc-2014:no-policy-decision:awaiting_review" in blockers
        assert any("training-gate:self:no-decision" in b for b in blockers)


# ── Who may approve ─────────────────────────────────────────────────


def test_discovery_and_tool_identities_can_never_approve(run):
    plan = run.plan
    forbidden = forbidden_identities(run.ledger, plan)
    assert {
        "CC-14",
        "CC-21",
        "source-card-extractor/1",
        run.ledger["consolidator"],
        plan["issuedBy"],
    } <= forbidden
    for who in (
        "CC-14",
        "cc14-discovery-extractor/1",
        "cli:consolidate_source_decisions",
        run.ledger["consolidator"],
        plan["issuedBy"],
    ):
        with pytest.raises(ApprovalPolicyRefused) as info:
            approve(plan, who, "legal-compliance", NOW, "looks fine", KEYRING, forbidden)
        assert any("cannot-approve" in i for i in info.value.issues), who
    # a forged approval carrying a discovery identity is refused by the policy even when
    # someone signs it with the shared key
    forged = make_plan_approval(plan, "CC-14", "legal-compliance", NOW, keyring=KEYRING)
    issues = approval_policy_issues(plan, [forged], run.required_roles, forbidden)
    assert any("discovery-identity-cannot-approve:CC-14" in i for i in issues)
    with pytest.raises(ApprovalPolicyRefused):
        approve(plan, LEGAL_A, "legal-compliance", NOW, "   ", KEYRING)  # hollow rationale
    with pytest.raises(ApprovalPolicyRefused):
        approve(plan, LEGAL_A, "chief-everything", NOW, "ok", KEYRING)  # unknown role
    with pytest.raises(ApprovalPolicyRefused):
        approve(plan, "legal@example.invalid", "legal-compliance", NOW, "ok", KEYRING)
    with pytest.raises(ApprovalPolicyRefused) as info:
        approve(plan, LEGAL_A, "legal-compliance", NOW, "ok", None)  # no key: fails closed
    assert any(i.startswith("signing-unavailable") for i in info.value.issues)


def test_empty_slots_are_never_approvals(run):
    plan = run.plan
    slot = empty_slot(plan, "legal-compliance", 0)
    assert (
        slot["signature"] is None
        and slot["approver"] is None
        and slot["status"].startswith("EMPTY")
    )
    assert "slot-empty-not-an-approval" in slot_issues(slot, plan)
    assert "approvals[0]:slot-empty-not-an-approval" in approval_policy_issues(plan, [slot])
    with pytest.raises(ValueError):
        empty_slot(plan, "root", 0)
    for s in run.slots:
        assert s["signature"] is None
    assert {s["role"] for s in run.slots} == set(run.required_roles)


def test_two_person_rule_and_separation_of_duties(run):
    plan = run.plan
    roles = run.required_roles
    forbidden = forbidden_identities(run.ledger, plan)
    legal = approve(plan, LEGAL_A, "legal-compliance", NOW, "rights reviewed", KEYRING, forbidden)
    admin = approve(plan, ADMIN_C, "platform-admin", NOW, "second rights seat", KEYRING, forbidden)
    curriculum = approve(
        plan, CURRICULUM_D, "curriculum", NOW, "placement reviewed", KEYRING, forbidden
    )
    privacy = approve(plan, PRIVACY_E, "privacy", NOW, "no personal data", KEYRING, forbidden)
    mldata = approve(plan, MLDATA_F, "ml-data", NOW, "budgets + contamination", KEYRING, forbidden)
    everyone = [legal, admin, curriculum, privacy, mldata]
    needed = [a for a in everyone if a["role"] in roles]
    # one rights reviewer is not enough for a training entry
    with pytest.raises(ApprovalPolicyRefused) as info:
        assemble_signed_plan(
            plan,
            [a for a in needed if a["role"] != "platform-admin"],
            "u-issuer-z",
            KEYRING,
            LATER,
            roles,
            forbidden,
        )
    assert any("needs-2-distinct-rights-reviewers:1" in i for i in info.value.issues)
    # the same person may not hold two seats
    both = approve(plan, LEGAL_A, "platform-admin", NOW, "me again", KEYRING, forbidden)
    with pytest.raises(ApprovalPolicyRefused) as info:
        assemble_signed_plan(
            plan,
            [*[a for a in needed if a["role"] != "platform-admin"], both],
            "u-issuer-z",
            KEYRING,
            LATER,
            roles,
            forbidden,
        )
    assert any(i.startswith("approver-holds-multiple-roles:u-legal-a") for i in info.value.issues)
    # the issuer may not also approve
    with pytest.raises(ApprovalPolicyRefused) as info:
        assemble_signed_plan(plan, needed, LEGAL_A, KEYRING, LATER, roles, forbidden)
    assert any("issuer-or-tool-cannot-approve:u-legal-a" in i for i in info.value.issues)
    # every routed role must have signed
    with pytest.raises(ApprovalPolicyRefused) as info:
        assemble_signed_plan(plan, [legal, admin], "u-issuer-z", KEYRING, LATER, roles, forbidden)
    assert any(i.startswith("routed-role-unsigned:") for i in info.value.issues)
    # no key: fails closed
    with pytest.raises(ApprovalPolicyRefused):
        assemble_signed_plan(plan, needed, "u-issuer-z", None, LATER, roles, forbidden)
    # the happy path: signed, pinned, verified by CC-24 and by the policy
    signed, digest = assemble_signed_plan(
        plan, needed, "u-issuer-z", KEYRING, LATER, roles, forbidden
    )
    assert verify_plan(signed, digest, LATER, KEYRING) == []
    assert verify_signed_plan(signed, digest, LATER, KEYRING, roles, forbidden) == []
    assert signed["signature"]["signer"] == "u-issuer-z" and len(signed["approvals"]) == len(needed)
    assert "slotKind" not in signed["approvals"][0]
    with pytest.raises(ApprovalPolicyRefused):
        assemble_signed_plan(
            signed, needed, "u-issuer-z", KEYRING, LATER, roles, forbidden
        )  # never re-sign
    # tamper after signing: refused; another key: refused; wrong pin: refused
    tampered = copy.deepcopy(signed)
    tampered["entries"][0]["notes"] = "edited after signing"
    assert any("plan-digest-mismatch" in i for i in verify_plan(tampered, digest, LATER, KEYRING))
    assert any("signature-mismatch" in i for i in verify_plan(signed, digest, LATER, OTHER_KEYRING))
    assert any(
        "plan-digest-mismatch" in i
        for i in verify_plan(signed, "sha256:" + "0" * 64, LATER, KEYRING)
    )
    assert any("unverifiable" in i for i in verify_plan(signed, digest, LATER, None))


def test_the_plan_is_bound_to_its_ledger_and_an_empty_role_set_never_approves(run):
    """The routed roles come from the ledger the plan was drafted from, and the
    ledger is bound to the plan by ``plan.sourceDecisionLedgerDigest`` (inside
    the signed payload). No ledger, another ledger — even a more permissive
    one — or an empty role set is a refusal; the policy never falls back to
    ``roles = []``."""
    plan, env, ledger = run.plan, run.envelope, run.ledger
    assert ledger_binding_issues(plan, ledger) == []
    assert ledger_binding_issues(plan, None) == [
        "ledger:missing (the ledger the plan was drafted from is required)"
    ]
    assert ledger_binding_issues(plan, {"kind": "something-else"})[0].startswith(
        "ledger:not-a-source-decision-ledger"
    )
    permissive = copy.deepcopy(ledger)
    permissive["reviewerRoles"]["requiredForThisPlan"] = ["legal-compliance"]
    (issue,) = ledger_binding_issues(plan, permissive)
    assert (
        issue.startswith("ledger:digest-mismatch:") and plan["sourceDecisionLedgerDigest"] in issue
    )
    unbound = dict(plan, sourceDecisionLedgerDigest="")
    assert ledger_binding_issues(unbound, ledger) == ["ledger:plan-names-no-ledger-digest"]
    # roles: the UNION of the envelope's seats and the ledger's, in reviewer-role order
    assert required_roles_for(env, ledger) == run.required_roles
    assert required_roles_for(plan, ledger) == run.required_roles  # a bare plan: ledger only
    dropped = dict(env, requiredApprovalRoles=["curriculum"])
    assert required_roles_for(dropped, ledger) == run.required_roles
    assert required_roles_for(dropped, None) == ("curriculum",)
    assert required_roles_for(plan, None) == ()
    # an empty role set is a policy refusal on its own
    forbidden = forbidden_identities(ledger, plan)
    signed_by = [
        approve(plan, LEGAL_A, "legal-compliance", NOW, "rights reviewed", KEYRING, forbidden),
        approve(plan, ADMIN_C, "platform-admin", NOW, "second rights seat", KEYRING, forbidden),
    ]
    issues = approval_policy_issues(plan, signed_by, (), forbidden)
    assert any(i.startswith("required-roles-empty") for i in issues)
    with pytest.raises(ApprovalPolicyRefused) as info:
        assemble_signed_plan(plan, signed_by, "u-issuer-z", KEYRING, LATER, (), forbidden)
    assert any(i.startswith("required-roles-empty") for i in info.value.issues)
    assert any(
        i.startswith("policy:required-roles-empty")
        for i in verify_signed_plan(plan, plan_digest(plan), NOW, KEYRING, (), forbidden)
    )


# ── Unlisted combinations and the decided flow ──────────────────────


def test_unlisted_source_version_or_digest_is_refused_by_the_entry_gate(run):
    (raw,) = run.plan["entries"]
    registry = run.registry
    wrong_version = PlanEntry.from_dict({**raw, "sourceCardVersion": "2015-01-01"})
    assert entry_card_blockers(wrong_version, registry, NOW)[0] == [
        f"source-card-missing-or-ambiguous:{DOCUMENT}@2015-01-01"
    ]
    unknown = PlanEntry.from_dict(
        {**raw, "sourceCardId": "not-in-the-ledger", "authorityId": "not-in-the-ledger"}
    )
    assert entry_card_blockers(unknown, registry, NOW)[0][0].startswith(
        "source-card-missing-or-ambiguous"
    )
    other_revision = PlanEntry.from_dict({**raw, "sourceCardDigest": "sha256:" + "1" * 64})
    assert any(
        "source-card-digest-mismatch" in b
        for b in entry_card_blockers(other_revision, registry, NOW)[0]
    )
    other_terms = PlanEntry.from_dict({**raw, "licenceSnapshotSha256": "2" * 64})
    assert any(
        "terms-digest-mismatch" in b for b in entry_card_blockers(other_terms, registry, NOW)[0]
    )


def test_decided_cards_make_the_signed_entry_fetchable_and_a_new_evidence_revision_stops_it(run):
    (raw,) = run.plan["entries"]
    registry = SourceCardLedger.from_dict(
        json.loads(json.dumps(run.registry.to_dict())), run.registry.schema
    )
    for sid in (COLLECTION, DOCUMENT):
        for who, role, when in (
            (LEGAL_A, "legal-compliance", NOW),
            (ADMIN_C, "platform-admin", LATER),
        ):
            registry.decide(
                sid,
                VERSION,
                who,
                role,
                "Reviewed the licence snapshot.",
                when,
                "TRAINING_CANDIDATE",
                keyring=KEYRING,
            )
    registry.decide(
        FIGURE,
        VERSION,
        LEGAL_A,
        "legal-compliance",
        "All rights reserved figure.",
        LATER,
        "REJECTED",
        keyring=KEYRING,
    )
    blockers, _ = entry_card_blockers(PlanEntry.from_dict(raw), registry, LATER)
    assert blockers == []
    # a re-issued card (new evidence revision) is another digest: the signed entry is stale
    card = copy.deepcopy(registry.current(DOCUMENT, VERSION)["card"])
    card["retrievalEvidence"]["contentSha256"] = "e" * 64
    card["decisions"] = []
    assert registry.import_card(card, "u-importer", LATER).outcome == "superseded-previous"
    blockers, _ = entry_card_blockers(PlanEntry.from_dict(raw), registry, LATER)
    assert any("source-card-digest-mismatch" in b for b in blockers)


def test_first_wave_selection_defers_unpinned_duplicates_shared_assets_and_unserved_options():
    doc = fixture("gb-nc-2014-maths-ks1")

    def cand(**kw) -> Candidate:
        base = {
            "source_id": doc["sourceId"],
            "version": doc["version"],
            "card": doc,
            "option": "generative_training",
            "mission": "cc-14",
            "descendants": 0,
            "duplicate_of": None,
            "shared_asset_canonical": True,
            "contamination_hit": False,
        }
        base.update(kw)
        return Candidate(**base)

    included, deferred = select_first_wave([cand()], require_pinned=True)
    assert included == [] and deferred[0].reason.startswith("asset-bytes-not-fingerprinted")
    included, deferred = select_first_wave([cand(card=pinned(doc))])
    assert len(included) == 1 and deferred == []
    for kw, needle in (
        ({"option": "hold"}, "option-not-served"),
        ({"option": "evaluation_only"}, "option-not-served"),
        ({"contamination_hit": True}, "contamination-screen-hit"),
        ({"duplicate_of": "x@1"}, "duplicate-of:x@1"),
        ({"shared_asset_canonical": False}, "shared-asset"),
    ):
        _, deferred = select_first_wave([cand(card=pinned(doc), **kw)])
        assert deferred and needle in deferred[0].reason, kw
    collection = fixture("gb-nc-2014-collection")
    _, deferred = select_first_wave(
        [cand(card=collection, source_id=collection["sourceId"], descendants=2)]
    )
    assert deferred[0].reason.startswith("collection-landing-page-not-corpus-bytes")
    # a collection landing page is navigation, not corpus bytes — even with no
    # descendant card on record and even when its bytes were fingerprinted
    lonely = copy.deepcopy(collection)
    lonely["retrievalEvidence"]["finalUrl"] = lonely["sourceUrl"]
    _, deferred = select_first_wave(
        [cand(card=lonely, source_id=lonely["sourceId"], descendants=0)]
    )
    assert deferred[0].reason.startswith("collection-landing-page-not-corpus-bytes")
    # a collection card that itself names a bulk asset (a dump file) can be pinned
    dump = copy.deepcopy(lonely)
    dump["assetUrl"] = "https://fixture.example.invalid/dump.tar"
    dump["retrievalEvidence"]["finalUrl"] = dump["assetUrl"]
    included, deferred = select_first_wave([cand(card=dump, source_id=dump["sourceId"])])
    assert len(included) == 1 and deferred == []
    assert pinned_asset(dump, 0)[2] == "collection-bulk-asset:assetUrl"
    # an embedded asset is fetched with its document, never on its own
    figure = fixture("gb-nc-2014-maths-ks1-figure")
    figure["assetUrl"] = "https://fixture.example.invalid/figure-only.png"
    figure["retrievalEvidence"]["finalUrl"] = figure["assetUrl"]
    _, deferred = select_first_wave([cand(card=figure, source_id=figure["sourceId"])])
    assert deferred[0].reason.startswith("embedded-asset-fetched-with-its-document")
    # an entry whose ancestor the ledger proposes to hold waits for that decision
    _, deferred = select_first_wave(
        [cand(card=pinned(doc), ancestor_held="gb-dfe-nc-2014@2014-09-01:HOLD_RIGHTS_UNCLEAR")]
    )
    assert deferred[0].reason.startswith("ancestor-proposed-held:gb-dfe-nc-2014@2014-09-01")
    # a (possible) retry of a held source is never a first-wave entry
    _, deferred = select_first_wave([cand(card=pinned(doc), retry_of=("held-twin@1",))])
    assert deferred[0].reason.startswith("retry-of-held-source:held-twin@1")
    with pytest.raises(ValueError):
        build_entry(cand(option="hold"), doc["assetUrl"])
    with pytest.raises(ValueError):
        build_plan_draft([], "sha256:" + "a" * 64, NOW, "issuer", "acq-plan-x")


def test_grade_band_parsing_is_conservative():
    assert grade_bands_from_text("K-8") == ["K-2", "3-5", "6-8"]
    assert grade_bands_from_text("Years 3-7") == ["3-5", "6-8"]
    assert grade_bands_from_text("9-12") == ["9-12"]
    assert grade_bands_from_text("Prep \u2013 Year 12") == ["K-2", "3-5", "6-8", "9-12"]
    assert grade_bands_from_text("mathematics") == []
