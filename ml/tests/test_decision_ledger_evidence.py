"""CC-23 — the COMMITTED evidence bundle under docs/aivo-model-program/evidence/cc-23
is internally consistent (plan → ledger → registry → coverage digests chain, every
listed evidence file matches its digest), is NOT_APPROVED, and is refused by the
CC-24 downloader as committed. These tests read the repository's own files; they
fail loudly when the bundle is missing or was edited by hand.

Scope: only files under the bundle directory are digest-checked and the card
counts are the ones the ledger RECORDED at generation time (``inputs.cardRoots``)
— a later re-issue of a discovery card or an edit to the decision_ledger code
does not fail this suite. Regenerate the bundle with the exact command in
docs/aivo-model-program/evidence/cc-23/verification.md §2 (same ``--now``
reproduces every digest), then refresh ``artifact-digests.json``."""

from __future__ import annotations

import csv
import hashlib
import json
import re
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
    plan_digest,
    verify_plan,
)
from aivo_ml.acquisition.receipts import find_credential_material
from aivo_ml.corpus.decision_ledger.consolidate import DECISION_STATUS_PENDING, ledger_digest
from aivo_ml.corpus.decision_ledger.plan_builder import COVERAGE_COLUMNS, coverage_digest
from aivo_ml.corpus.decision_ledger.signatures import (
    ledger_binding_issues,
    required_roles_for,
    verify_signed_plan,
)
from aivo_ml.corpus.source_cards import SourceCardLedger, load_card_schema
from aivo_ml.receipts import SigningKeyring

REPO = Path(__file__).resolve().parents[2]
BUNDLE = REPO / "docs" / "aivo-model-program" / "evidence" / "cc-23"
BUNDLE_REL = "docs/aivo-model-program/evidence/cc-23/"
KEYRING = SigningKeyring(keys={1: "any-key-nobody-signed-with"}, active_version=1)
_EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")


@pytest.fixture(scope="module")
def bundle():
    if not (BUNDLE / "approved-acquisition-plan.json").exists():
        pytest.fail(f"CC-23 evidence bundle missing under {BUNDLE}")
    env = json.loads((BUNDLE / "approved-acquisition-plan.json").read_text(encoding="utf-8"))
    ledger = json.loads((BUNDLE / "source-decision-ledger.json").read_text(encoding="utf-8"))
    registry = SourceCardLedger.load(BUNDLE / "source-card-registry.json", load_card_schema())
    return env, ledger, registry


def test_committed_plan_is_not_approved_unsigned_and_unpinned(bundle):
    env, ledger, _ = bundle
    plan = env["plan"]
    assert env["status"] == "NOT_APPROVED" and env["pinnedDigest"] is None
    assert plan["approvals"] == [] and "signature" not in plan
    assert env["planPayloadDigest"] == plan_digest(plan)
    assert plan["sourceDecisionLedgerDigest"] == ledger_digest(ledger)
    assert env["entryGate"]["fetchable"] == 0 and env["entryGate"]["blocked"] == env["entryGate"][
        "entries"
    ] == len(plan["entries"])
    assert env["requiredApprovalRoles"] and env["distinctRightsReviewersRequired"] == 2
    assert plan["notes"].startswith("STATUS: NOT_APPROVED")
    # the committed plan is BOUND to the committed ledger (the digest inside the payload)
    # and the seats the envelope names are exactly the ledger's routed roles
    assert ledger_binding_issues(plan, ledger) == []
    assert list(required_roles_for(env, ledger)) == env["requiredApprovalRoles"]
    assert env["requiredApprovalRoles"] == ledger["reviewerRoles"]["requiredForThisPlan"]


def test_committed_plan_is_refused_by_the_cc24_verifier_and_downloader(bundle, tmp_path):
    env, ledger, registry = bundle
    plan = env["plan"]
    now = plan["issuedAtUtc"]
    # the envelope is not a plan document at all; the bare plan carries no approvals
    envelope_issues = verify_plan(env, plan_digest(plan), now, KEYRING)
    assert envelope_issues and any(i.startswith("plan-invalid:") for i in envelope_issues)
    assert "plan-invalid:approvals:empty" in verify_plan(plan, plan_digest(plan), now, KEYRING)
    assert "plan-invalid:approvals:empty" in verify_plan(plan, plan_digest(plan), now, None)
    policy = verify_signed_plan(
        plan, None, now, None, env["requiredApprovalRoles"], ledger["toolIdentities"]
    )
    assert "policy:approvals:empty" in policy
    zone = LandingZone(LocalRawObjectStore(tmp_path / "zone"))
    with pytest.raises(CorpusAcquisitionRefused):
        acquire_corpus(
            plan,
            plan_digest(plan),
            registry,
            zone,
            tmp_path / "run",
            keyring=KEYRING,
            options=RunOptions(fixture_mode=True, now=lambda: now),
        )
    receipt = json.loads((tmp_path / "run" / "receipt.json").read_text(encoding="utf-8"))
    assert receipt["outcome"] == "failed"
    for raw in plan["entries"]:
        blockers, card = entry_card_blockers(PlanEntry.from_dict(raw), registry, now)
        assert card is not None and "raw-zone:self:no-policy-decision:awaiting_review" in blockers


def test_committed_ledger_covers_every_recorded_card_and_decides_nothing(bundle):
    _, ledger, registry = bundle
    roots = ledger["inputs"]["cardRoots"]
    assert roots and all((REPO / r["path"]).is_dir() for r in roots), roots
    files = sum(int(r["cardFiles"]) for r in roots)
    assert files > 0 and ledger["summary"]["cardsSeen"] == files
    assert ledger["summary"]["rows"] + ledger["summary"]["cardsRejected"] == files
    assert ledger["summary"]["byMission"] == {
        Path(r["path"]).parent.name: int(r["cardFiles"]) for r in roots
    }
    assert ledger["registryDigest"] == registry.digest()
    assert {r["decisionStatus"] for r in ledger["rows"]} == {DECISION_STATUS_PENDING}
    assert all(
        r["humanDecision"] is None and r["effectivePermittedUses"] == [] for r in ledger["rows"]
    )
    assert (
        ledger["summary"]["approvedForAnyUse"] == 0
        and ledger["summary"]["humanDecisionsRecorded"] == 0
    )
    assert all(
        row["registry"]["state"] == "awaiting_review" for row in registry.to_dict()["revisions"]
    )
    # the first ledger of the chain, declared as such (--first-ledger); every later
    # consolidation must be seeded with this one (--previous-ledger)
    assert ledger["inputs"]["chainMode"] == "first-ledger"
    assert ledger["inputs"]["previousLedger"] is None
    assert ledger["reviewerRoles"]["requiredForThisPlan"]
    held = set(ledger["retryIndex"]["heldSources"])
    assert held == {
        f"{r['sourceId']}@{r['version']}"
        for r in ledger["rows"]
        if r["proposedDecision"]["option"] in ("hold", "rejection")
    }
    # every retry link on a row names a held source; a linked row is never a
    # first-wave entry and carries the conflict; a CAPPING link (hard fingerprint
    # or authority + title) leaves the row no wider than its held twin, an
    # edition-only link is recorded for the reviewer without capping
    narrowness = ["REJECTED", "HOLD_RIGHTS_UNCLEAR"]
    for r in ledger["rows"]:
        for link in r["retryOf"]:
            assert link["holder"] in held and link["classification"] in narrowness
            assert set(link["fingerprintKinds"]) <= {
                "evidence",
                "content",
                "asset",
                "source-url-changed",
                "authority-version",
                "authority-title",
                "host-title",
            }
            if link["caps"]:
                assert r["proposedDecision"]["cardClassification"] in narrowness
            else:
                assert link["fingerprintKinds"] == ["authority-version"]
            assert r["firstWave"]["included"] is False
            assert any(c.startswith("conflict-") for c in r["conflicts"])
    assert ledger["summary"]["retryLinks"]["rows"] == len(
        [r for r in ledger["rows"] if r["retryOf"]]
    )


def test_committed_bundle_carries_no_signatures_contacts_or_credentials(bundle):
    env, ledger, _ = bundle
    for slot in (BUNDLE / "review-signatures" / "slots").glob("*.json"):
        doc = json.loads(slot.read_text(encoding="utf-8"))
        assert doc["signature"] is None and doc["approver"] is None
    assert not list((BUNDLE / "review-signatures" / "signed").glob("*.json"))
    for packet in (BUNDLE / "authority-outreach").glob("*.md"):
        text = packet.read_text(encoding="utf-8")
        assert not _EMAIL_RE.search(text), packet
        assert "DRAFT REQUEST" in text
    for doc in (env, ledger):
        assert find_credential_material(doc) == []
    digests = json.loads((BUNDLE / "artifact-digests.json").read_text(encoding="utf-8"))
    evidence_files = {
        rel: d for rel, d in digests["fileDigests"].items() if rel.startswith(BUNDLE_REL)
    }
    assert {
        BUNDLE_REL + "approved-acquisition-plan.json",
        BUNDLE_REL + "source-decision-ledger.json",
        BUNDLE_REL + "source-card-registry.json",
        BUNDLE_REL + "coverage-budget.csv",
    } <= set(evidence_files)
    for rel, expected in evidence_files.items():
        path = REPO / rel
        assert path.exists(), rel
        assert expected == "sha256:" + hashlib.sha256(path.read_bytes()).hexdigest(), rel


def test_committed_coverage_budget_matches_the_ledger(bundle):
    _, ledger, _ = bundle
    with (BUNDLE / "coverage-budget.csv").open(encoding="utf-8", newline="") as fh:
        reader = csv.DictReader(fh)
        assert tuple(reader.fieldnames or ()) == COVERAGE_COLUMNS
        rows = list(reader)
    assert coverage_digest(rows) == ledger["summary"]["coverageDigest"]
    first = [r for r in rows if r["wave"] == "first"]
    assert len(first) == ledger["summary"]["firstWaveEntries"]
    for r in first:
        assert (
            int(r["maxBytes"]) > 0
            and r["bytesBasis"]
            and r["rateBasis"]
            and r["prerequisiteDecisions"]
        )
    assert any(r["sourceId"] == "policy:held-out-share" for r in rows)
