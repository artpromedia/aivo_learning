"""CC-23 — consolidation over the CC-11 synthetic fixtures: every card through
the validator, checks with real outputs per source, HOLD / REJECTED sources
visible with evidence, contamination identity screen, idempotency, and the
CLI end to end. Nothing reaches the network."""

from __future__ import annotations

import copy
import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

from aivo_ml.corpus.decision_ledger.consolidate import (
    CHECK_NAMES,
    CHECK_STATUSES,
    DECISION_STATUS_PENDING,
    DiscoveryContext,
    consolidate,
    ledger_digest,
    write_bundle,
)
from aivo_ml.corpus.decision_ledger.plan_builder import DECISION_OPTIONS
from aivo_ml.corpus.source_cards import SourceCardLedger, load_card_schema
from aivo_ml.evals.registry import EvaluationRegistry

ML_ROOT = Path(__file__).resolve().parents[1]
FIXTURES = ML_ROOT / "tests" / "fixtures" / "source-cards"
CLI = ML_ROOT / "scripts" / "consolidate_source_decisions.py"
NOW = "2026-09-01T00:00:00Z"
LATER = "2026-09-01T12:00:00Z"
BASE_SHA = "1118c73a3d206b7e4e6f977187fa5679efc1ab5e"


def fixture(name: str) -> dict:
    return json.loads((FIXTURES / f"{name}.json").read_text(encoding="utf-8"))


def scratch_registry(tmp_path: Path) -> EvaluationRegistry:
    """A registry that registers ONE benchmark whose source card id is a fixture id."""
    root = tmp_path / "eval-registry"
    (root / "benchmarks").mkdir(parents=True)
    (root / "suites").mkdir()
    (root / "holdouts").mkdir()
    committed = json.loads(
        (ML_ROOT / "evals" / "registry" / "benchmarks" / "gsm8k.json").read_text(encoding="utf-8")
    )
    entry = dict(committed)
    entry["sourceCardId"] = "fixture-gsm8k-mirror"
    entry["sourceCardVersion"] = "2026-09"
    (root / "benchmarks" / "gsm8k.json").write_text(json.dumps(entry), encoding="utf-8")
    return EvaluationRegistry.load(root)


#: Fixture cards authored with the shared placeholder asset URL; unrelated cards
#: get their own asset location in :func:`fixture_dir` so the module run keeps a
#: plan (the collision itself is asserted by
#: ``test_a_shared_asset_url_with_a_rejected_source_caps_the_candidate``).
_PLACEHOLDER_ASSET_CARDS = ("oak-pre-2022-lesson", "third-party-unresolved")


def fixture_dir(target: Path) -> Path:
    """A copy of every fixture card where unrelated cards no longer share the
    placeholder asset URL ``https://fixture.example.invalid/asset``."""
    target.mkdir(parents=True, exist_ok=True)
    for path in sorted(FIXTURES.glob("*.json")):
        if path.name == "expected.json":
            continue
        card = json.loads(path.read_text(encoding="utf-8"))
        if path.stem in _PLACEHOLDER_ASSET_CARDS and isinstance(card, dict):
            card["assetUrl"] = f"https://fixture.example.invalid/assets/{path.stem}.pdf"
        (target / path.name).write_text(json.dumps(card), encoding="utf-8")
    return target


@pytest.fixture(scope="module")
def cards_dir(tmp_path_factory) -> Path:
    return fixture_dir(tmp_path_factory.mktemp("fixtures"))


@pytest.fixture(scope="module")
def run(cards_dir, tmp_path_factory):
    cards = cards_dir
    result = consolidate(
        [cards],
        now=NOW,
        context=DiscoveryContext(),
        base_sha=BASE_SHA,
        require_pinned=False,
        repo_root=ML_ROOT.parent,
    )
    out = tmp_path_factory.mktemp("bundle")
    digests = write_bundle(result, out, BASE_SHA)
    return result, out, digests


def test_every_card_goes_through_the_cc11_validator_and_invalid_cards_are_recorded(run):
    result, _out, _ = run
    ledger = result.ledger
    assert ledger["summary"]["cardsSeen"] == 13 and ledger["summary"]["rows"] == 12
    (rejected,) = ledger["rejectedCards"]
    assert (
        rejected["sourceId"] == "broken-card"
        and "$.retrievalEvidence:required" in rejected["issues"]
    )
    assert all(
        i["outcome"] == "created" for i in ledger["imports"] if i["sourceId"] != "broken-card"
    )
    states = {row["registry"]["state"] for row in ledger["rows"]}
    assert states == {"awaiting_review"}
    assert {row["decisionStatus"] for row in ledger["rows"]} == {DECISION_STATUS_PENDING}
    assert all(
        row["humanDecision"] is None and row["effectivePermittedUses"] == []
        for row in ledger["rows"]
    )
    assert (
        ledger["summary"]["approvedForAnyUse"] == 0
        and ledger["summary"]["humanDecisionsRecorded"] == 0
    )
    assert ledger["registryDigest"] == result.registry.digest()
    assert set(CHECK_NAMES) <= set(ledger["rows"][0]["checks"])


def test_checks_produce_real_outputs_per_source(run):
    result, _, _ = run
    rows = {row["sourceId"]: row for row in result.ledger["rows"]}
    ogl = rows["gb-dfe-nc-2014"]["checks"]
    assert ogl["rights"]["status"] == "PASS" and ogl["rights"]["hardBlockers"] == []
    assert ogl["rights"]["grantBlockersToday"] == []
    assert ogl["rights"]["rawZoneBlockersToday"] == ["self:no-policy-decision:awaiting_review"]
    assert ogl["rights"]["effective"]["modelTraining"] == "permitted"
    assert ogl["quality"]["evidenceStore"] == "PASS" and ogl["privacy"]["status"] == "PASS"
    assert ogl["contamination"]["contentScreen"] == "BLOCKED_REAL_ENV"
    nd = rows["im-k5-math-v3-nd"]["checks"]
    assert (
        nd["rights"]["status"] == "FAIL"
        and "licence.no_derivatives" in nd["rights"]["hardBlockers"]
    )
    assert any("decision-contradicts-evidence" in b for b in nd["rights"]["grantBlockersToday"])
    robots = rows["platform-z-lessons"]["checks"]
    assert "robots.disallows" in robots["rights"]["hardBlockers"]
    assert "self:robots.disallows" in robots["rights"]["rawZoneBlockersToday"]
    kt = rows["kt-research-logs-2019"]["checks"]
    assert (
        kt["privacy"]["status"] in ("HOLD", "FAIL")
        and "privacy" in rows["kt-research-logs-2019"]["routing"]["requiredRoles"]
    )
    figure = rows["gb-dfe-nc-2014-maths-ks1-fig2"]["checks"]
    assert figure["thirdParty"]["status"] == "PASS" and figure["duplication"]["sharedAssetGroupId"]
    assert figure["duplication"]["status"] == "HOLD"  # fetched once by the document
    for row in result.ledger["rows"]:
        for name, check in row["checks"].items():
            assert check["status"] in CHECK_STATUSES, (row["sourceId"], name)
        assert row["retryIdentity"] and row["cardDigest"].startswith("sha256:")


def test_hold_and_rejected_sources_stay_visible_and_are_never_fetchable(run):
    result, _, _ = run
    rows = {row["sourceId"]: row for row in result.ledger["rows"]}
    held = [r for r in rows.values() if r["proposedDecision"]["option"] in ("hold", "rejection")]
    assert len(held) >= 8
    for row in held:
        assert row["firstWave"]["included"] is False
        assert row["firstWave"]["reason"].startswith("option-not-served-by-corpus-downloader")
        assert DECISION_OPTIONS[row["proposedDecision"]["option"]].fetchable is False
        assert row["proposedDecision"]["permittedUses"] == []
    assert result.ledger["retryIndex"]["heldSources"]
    assert set(result.ledger["retryIndex"]["heldSources"]) >= {
        f"{r['sourceId']}@{r['version']}" for r in held
    }


def test_proposals_are_narrower_than_or_equal_to_the_evidence_and_name_versions(run):
    result, _, _ = run
    for row in result.ledger["rows"]:
        pd = row["proposedDecision"]
        assert pd["exactVersion"] == row["version"]
        assert pd["cardClassification"] == DECISION_OPTIONS[pd["option"]].card_classification
        assert pd["basis"].endswith("never a decision")
        if pd["option"] in ("generative_training", "embedding_pairs"):
            assert "aivo-educore" in pd["modelFamilies"] or "aivo-embed" in pd["modelFamilies"]
            assert pd["planPurpose"] == "model_training"


def test_contamination_identity_screen_forces_the_evaluation_ceiling(tmp_path):
    cards = tmp_path / "cards"
    cards.mkdir()
    mirror = copy.deepcopy(fixture("gb-nc-2014-collection"))
    mirror["sourceId"] = "fixture-gsm8k-mirror"
    mirror["version"] = "2026-09"
    mirror["sourceUrl"] = "https://fixture.example.invalid/gsm8k-train-split"
    (cards / "mirror.json").write_text(json.dumps(mirror), encoding="utf-8")
    result = consolidate(
        [cards],
        now=NOW,
        context=DiscoveryContext(),
        eval_registry=scratch_registry(tmp_path),
        require_pinned=False,
    )
    (row,) = result.ledger["rows"]
    check = row["checks"]["contamination"]
    assert check["status"] == "FAIL" and check["identityScreen"] == "FAIL"
    assert any("benchmark-source-never-a-training-grant" in i for i in check["issues"])
    assert any("evaluation-source-family-overlap" in i for i in check["issues"])
    assert row["proposedDecision"]["cardClassification"] == "EVALUATION_ONLY"
    assert row["proposedDecision"]["grantCeiling"] == "EVALUATION_ONLY"
    assert row["firstWave"]["included"] is False and "ml-data" in row["routing"]["requiredRoles"]
    assert result.plan is None  # nothing fetchable: no plan is emitted, never an empty one


def test_consolidation_is_deterministic_and_idempotent(run, cards_dir):
    result, out, digests = run
    again = consolidate(
        [cards_dir],
        now=NOW,
        context=DiscoveryContext(),
        base_sha=BASE_SHA,
        require_pinned=False,
        repo_root=ML_ROOT.parent,
    )
    assert again.ledger_digest == result.ledger_digest == ledger_digest(result.ledger)
    assert again.registry.digest() == result.registry.digest()
    loaded = SourceCardLedger.load(out / "source-card-registry.json", load_card_schema())
    assert loaded.digest() == result.ledger["registryDigest"]
    assert (out / "source-decision-ledger.json").as_posix() in digests
    reread = json.loads((out / "source-decision-ledger.json").read_text(encoding="utf-8"))
    assert ledger_digest(reread) == result.ledger_digest


def test_bundle_carries_empty_slots_outreach_and_coverage_without_contacts(run):
    result, out, _ = run
    slots = sorted((out / "review-signatures" / "slots").glob("*.json"))
    assert {json.loads(p.read_text())["role"] for p in slots} == set(result.required_roles)
    for p in slots:
        slot = json.loads(p.read_text(encoding="utf-8"))
        assert slot["signature"] is None and slot["approver"] is None
        assert slot["status"].startswith("EMPTY")
    assert not list((out / "review-signatures" / "signed").glob("*.json"))
    index = json.loads((out / "authority-outreach" / "index.json").read_text(encoding="utf-8"))
    assert index["packets"] and index["status"].startswith("DRAFT")
    for entry in index["packets"]:
        text = (out / "authority-outreach" / entry["file"]).read_text(encoding="utf-8")
        assert "@" not in text and "DRAFT REQUEST" in text and "Commercial model training" in text
    csv_text = (out / "coverage-budget.csv").read_text(encoding="utf-8")
    assert csv_text.startswith("sourceId,version,mission,wave,")
    assert "policy:held-out-share" in csv_text and "summary:gradeBand:K-2" in csv_text


def test_a_shared_asset_url_with_a_rejected_source_caps_the_candidate():
    """The raw fixtures share one placeholder asset URL: the OGL document
    points at the same bytes location as the REJECTED Oak lesson, so it is
    linked (hard, ``asset``) and capped at REJECTED — and its parent
    collection, untouched, keeps its own proposal."""
    result = consolidate([FIXTURES], now=NOW, context=DiscoveryContext(), require_pinned=False)
    rows = {row["sourceId"]: row for row in result.ledger["rows"]}
    doc = rows["gb-dfe-nc-2014-maths-ks1"]
    assert doc["proposedDecision"]["automationSuggestion"] == "TRAINING_CANDIDATE"
    assert doc["proposedDecision"]["cardClassification"] == "REJECTED"
    holders = {link["holder"]: link for link in doc["retryOf"]}
    oak = holders["oak-pre-2022-lesson-y4-fractions@2021-03-15"]
    assert (
        oak["caps"] is True and oak["strength"] == "hard" and oak["fingerprintKinds"] == ["asset"]
    )
    assert rows["gb-dfe-nc-2014"]["proposedDecision"]["cardClassification"] == "TRAINING_CANDIDATE"
    assert rows["gb-dfe-nc-2014"]["retryOf"] == []
    # held cards linked to other held cards protect nothing and are not recorded
    assert rows["oak-pre-2022-lesson-y4-fractions"]["retryOf"] == []
    assert result.plan is None  # nothing fetchable is left in this fixture set


def _looks_clean(card: dict) -> dict:
    """The card's OWN licence evidence looks like the OGL fixture's (clean), so
    only a retry link can narrow it."""
    ogl = fixture("gb-nc-2014-collection")
    out = copy.deepcopy(card)
    out["licence"]["identifier"] = ogl["licence"]["identifier"]
    out["licence"]["url"] = ogl["licence"]["url"]
    for fld in (
        "commercialUse",
        "modelTraining",
        "redistribution",
        "attribution",
        "shareAlike",
        "noDerivatives",
        "trademarkRestrictions",
    ):
        out["licence"][fld] = ogl["licence"][fld]
    out["licence"]["robotsOrApiTerms"] = copy.deepcopy(ogl["licence"]["robotsOrApiTerms"])
    out["licence"]["termsEffectiveFrom"] = ogl["licence"]["termsEffectiveFrom"]
    out["automation"] = copy.deepcopy(ogl["automation"])
    return out


def _refetched_twin(held: dict, source_id: str, mirror: str) -> dict:
    """The held source re-carded under another id and a mirror URL with
    RE-FETCHED bytes and terms (every hard fingerprint differs; the work,
    its authority, edition and title do not)."""
    twin = copy.deepcopy(held)
    twin["sourceId"] = source_id
    twin["sourceUrl"] = mirror
    twin["retrievalEvidence"]["finalUrl"] = mirror
    twin["retrievalEvidence"]["contentSha256"] = "d" * 64
    twin["licence"]["snapshot"]["sha256"] = "e" * 64
    twin["licence"]["snapshot"]["evidenceObjectRef"]["sha256"] = "e" * 64
    twin["decisions"] = []
    return twin


def test_a_refetched_held_source_is_linked_and_capped_never_a_fresh_candidate(tmp_path):
    """Acceptance: a HOLD source cannot be silently retried under another URL —
    not even with new bytes. The twin row carries ``retryOf``, a
    ``retry-of-held-source`` conflict, a proposal no wider than the held twin's
    classification, and is never a first-wave entry."""
    held = fixture("ccss-terms-ambiguous")  # HOLD_RIGHTS_UNCLEAR on its own evidence
    ogl = fixture("gb-nc-2014-collection")  # TRAINING_CANDIDATE
    twin = _looks_clean(
        _refetched_twin(
            held, "ccss-standards-third-attempt", "https://mirror.example.invalid/ccss/"
        )
    )
    cards = tmp_path / "cards"
    cards.mkdir()
    for name, card in (("held", held), ("twin", twin), ("ogl", ogl)):
        (cards / f"{name}.json").write_text(json.dumps(card), encoding="utf-8")
    result = consolidate([cards], now=NOW, context=DiscoveryContext(), require_pinned=False)
    rows = {row["sourceId"]: row for row in result.ledger["rows"]}
    assert set(rows) == {held["sourceId"], twin["sourceId"], ogl["sourceId"]}
    assert rows[held["sourceId"]]["proposedDecision"]["cardClassification"] == "HOLD_RIGHTS_UNCLEAR"
    assert rows[ogl["sourceId"]]["retryOf"] == []  # an unrelated candidate is untouched
    link_row = rows[twin["sourceId"]]
    assert link_row["proposedDecision"]["automationSuggestion"] == "TRAINING_CANDIDATE"
    (link,) = link_row["retryOf"]
    assert link["holder"] == f"{held['sourceId']}@{held['version']}"
    assert link["classification"] == "HOLD_RIGHTS_UNCLEAR" and link["strength"] == "soft"
    assert set(link["fingerprintKinds"]) == {"authority-version", "authority-title"}
    assert link["origin"] == "this-run" and link["caps"] is True
    assert link_row["proposedDecision"]["cardClassification"] == "HOLD_RIGHTS_UNCLEAR"
    assert any(
        n["by"].startswith("conflict:") and n["kind"] == "retry-of-held-source"
        for n in link_row["proposedDecision"]["narrowedFrom"]
    )
    conflicts = {c["conflictId"]: c for c in result.ledger["conflicts"]}
    (retry_conflict,) = [c for c in conflicts.values() if c["kind"] == "retry-of-held-source"]
    assert retry_conflict["conflictId"] in link_row["conflicts"]
    assert set(retry_conflict["sourceIds"]) == {twin["sourceId"], held["sourceId"]}
    assert retry_conflict["resolution"] == "HOLD_RIGHTS_UNCLEAR"
    assert retry_conflict["returnToPublisher"] is True
    assert {c["origin"] for c in retry_conflict["claims"]} == {
        f"card:{twin['sourceId']}",
        f"held:{held['sourceId']}@{held['version']}",
    }
    assert link_row["firstWave"]["included"] is False
    assert link_row["firstWave"]["reason"].startswith("option-not-served-by-corpus-downloader:hold")
    assert link_row["routing"]["riskTier"] == "high"
    # a retitled retry that keeps only the edition label is LINKED and kept out of
    # the first wave, but an edition match alone does not cap the proposal
    retitled = copy.deepcopy(twin)
    retitled["sourceId"] = "ccss-mirror-renamed"
    retitled["title"] = "Standards mirror"
    retitled["assetUrl"] = "https://mirror.example.invalid/ccss/all.pdf"
    retitled["retrievalEvidence"]["finalUrl"] = retitled["assetUrl"]
    retitled["retrievalEvidence"]["contentSha256"] = "a" * 64
    retitled["level"] = "document"
    (cards / "retitled.json").write_text(json.dumps(retitled), encoding="utf-8")
    result2 = consolidate([cards], now=NOW, context=DiscoveryContext(), require_pinned=True)
    row2 = {row["sourceId"]: row for row in result2.ledger["rows"]}["ccss-mirror-renamed"]
    assert row2["proposedDecision"]["cardClassification"] == "TRAINING_CANDIDATE"
    holders = {link["holder"]: link for link in row2["retryOf"]}
    assert set(holders) == {
        f"{held['sourceId']}@{held['version']}",
        f"{twin['sourceId']}@{twin['version']}",
    }
    assert all(
        link["caps"] is False and link["fingerprintKinds"] == ["authority-version"]
        for link in holders.values()
    )
    assert row2["firstWave"]["included"] is False
    assert row2["firstWave"]["reason"].startswith("retry-of-held-source:")
    (c2,) = [c for c in result2.ledger["conflicts"] if "ccss-mirror-renamed" in c["sourceIds"]]
    assert c2["resolution"] is None and c2["resolutionRule"].startswith("authority-and-edition")
    # the capped twin is itself held now: a THIRD attempt is linked to both
    assert f"{twin['sourceId']}@{twin['version']}" in result.ledger["retryIndex"]["heldSources"]
    assert result.ledger["summary"]["retryLinks"] == {
        "rows": 1,
        "hard": 0,
        "soft": 1,
        "previousLedger": 0,
    }
    assert result.ledger["summary"]["conflictsByKind"]["retry-of-held-source"] == 1


def test_previous_ledger_seeds_the_retry_index_across_runs(tmp_path):
    """Run 1 holds a source. Run 2 sees only its re-fetched twin (the held card
    was dropped from the discovery output): with ``--previous-ledger`` the twin
    is still linked to the source held THEN and capped; without it the link
    would be lost — so the CLI records which previous ledger it was seeded with."""
    held = fixture("ccss-terms-ambiguous")
    run1 = tmp_path / "run1"
    run1.mkdir()
    (run1 / "held.json").write_text(json.dumps(held), encoding="utf-8")
    first = consolidate([run1], now=NOW, context=DiscoveryContext(), require_pinned=False)
    out1 = tmp_path / "out1"
    write_bundle(first, out1)
    previous = json.loads((out1 / "source-decision-ledger.json").read_text(encoding="utf-8"))

    twin = _looks_clean(
        _refetched_twin(held, "ccss-standards-fourth-attempt", "https://cdn.example.invalid/ccss")
    )
    run2 = tmp_path / "run2"
    run2.mkdir()
    (run2 / "twin.json").write_text(json.dumps(twin), encoding="utf-8")
    second = consolidate(
        [run2],
        now=NOW,
        context=DiscoveryContext(),
        require_pinned=False,
        previous_ledger=previous,
        previous_ledger_ref={"path": "out1/source-decision-ledger.json"},
    )
    (row,) = second.ledger["rows"]
    (link,) = row["retryOf"]
    assert (
        link["origin"] == "previous-ledger"
        and link["holder"] == f"{held['sourceId']}@{held['version']}"
    )
    assert row["proposedDecision"]["cardClassification"] == "HOLD_RIGHTS_UNCLEAR"
    assert second.ledger["inputs"]["previousLedger"]["ledgerDigest"] == ledger_digest(previous)
    assert second.ledger["inputs"]["previousLedger"]["heldSources"] == 1
    assert second.ledger["retryIndex"]["previousLedgerHeldSources"] == 1
    assert second.ledger["summary"]["retryLinks"]["previousLedger"] == 1
    # the SAME source id + version re-issued at another URL with clean-looking
    # evidence is flagged and capped, not re-admitted
    moved = _looks_clean(
        _refetched_twin(held, held["sourceId"], "https://fixture.example.invalid/moved-collection")
    )
    run3 = tmp_path / "run3"
    run3.mkdir()
    (run3 / "moved.json").write_text(json.dumps(moved), encoding="utf-8")
    third = consolidate(
        [run3], now=NOW, context=DiscoveryContext(), require_pinned=False, previous_ledger=previous
    )
    (row,) = third.ledger["rows"]
    assert row["previouslyHeldAs"] == "HOLD_RIGHTS_UNCLEAR"
    assert row["proposedDecision"]["cardClassification"] == "HOLD_RIGHTS_UNCLEAR"
    assert any(
        "source-url-changed" in link["fingerprintKinds"] and link["caps"] for link in row["retryOf"]
    ), row["retryOf"]
    # without the previous ledger the very same twin would start "fresh" — the
    # link is exactly what --previous-ledger exists for
    fresh = consolidate([run2], now=NOW, context=DiscoveryContext(), require_pinned=False)
    assert fresh.ledger["rows"][0]["retryOf"] == []
    assert fresh.ledger["inputs"]["previousLedger"] is None


def test_wave_names_never_assign_domains(tmp_path):
    """A discovery wave called "literature and science" must not tag every card
    in it as science: only per-card evidence places a card; the rest stays
    UNASSIGNED for the curriculum reviewer."""
    plan = {
        "waves": [
            {
                "name": "Public-domain K-12 literature and science (2 carded items)",
                "cards": ["gb-dfe-nc-2014", "oak-pre-2022-lesson-y4-fractions"],
                "estimatedBytes": 10,
                "gradeBandBalance": {"K-5": "Fixture item (2014)", "9-12": "nothing"},
            }
        ]
    }
    root = tmp_path / "evidence" / "cc-14"
    root.mkdir(parents=True)
    (root / "recommended-acquisition-plan.json").write_text(json.dumps(plan), encoding="utf-8")
    (root / "fixture-coverage.csv").write_text(
        "source_card_ids,subjects,grades_stages\noak-pre-2022-lesson-y4-fractions,mathematics,Year 4\n",
        encoding="utf-8",
    )
    ctx = DiscoveryContext.load(tmp_path / "evidence", None, missions=("cc-14",))
    assert ctx.coverage["oak-pre-2022-lesson-y4-fractions"]["domains"] == ["math"]
    assert ctx.coverage["oak-pre-2022-lesson-y4-fractions"]["gradeBands"] == ["3-5"]
    # the wave name placed NO domain; the gradeBandBalance entry naming the item
    # ("(2014)" = the card's numeric tail) placed its grade bands — per-card evidence
    placed = ctx.coverage["gb-dfe-nc-2014"]
    assert placed["domains"] == [] and placed["gradeBands"] == ["K-2", "3-5"]
    assert "gradeBandBalance" in placed["basis"] and "wave name" not in placed["basis"]
    assert ctx.estimates["gb-dfe-nc-2014"]["estimatedBytes"] == 10


def _cli(*args: str, env: dict | None = None) -> subprocess.CompletedProcess:
    return subprocess.run(
        [sys.executable, str(CLI), *args],
        capture_output=True,
        text=True,
        env=env or {**os.environ, "PYTHONPATH": str(ML_ROOT / "src")},
        check=False,
    )


def test_cli_consolidate_verify_and_refused_uses_end_to_end(tmp_path):
    cards = tmp_path / "cards"
    cards.mkdir()
    for name in (
        "gb-nc-2014-collection",
        "gb-nc-2014-maths-ks1",
        "gb-nc-2014-maths-ks1-figure",
        "oak-pre-2022-lesson",
    ):
        card = fixture(name)
        if name == "oak-pre-2022-lesson":  # its own asset location (see fixture_dir)
            card["assetUrl"] = "https://fixture.example.invalid/assets/oak.pdf"
        (cards / f"{name}.json").write_text(json.dumps(card), encoding="utf-8")
    out = tmp_path / "out"
    base = (
        "--json",
        "--now",
        NOW,
        "consolidate",
        "--cards",
        str(cards),
        "--out",
        str(out),
        "--discovery-root",
        str(tmp_path / "nowhere"),
        "--allow-unpinned",
        "--base-sha",
        BASE_SHA,
    )
    # the chain must be declared: neither --previous-ledger nor --first-ledger is a usage
    # error (exit 2), nothing is written
    res = _cli(*base)
    assert res.returncode == 2 and "--first-ledger" in res.stderr and not out.exists()
    res = _cli(*base, "--first-ledger")
    assert res.returncode == 0, res.stderr
    report = json.loads(res.stdout)
    assert report["planStatus"] == "NOT_APPROVED" and report["pinnedDigest"] is None
    assert report["summary"]["rows"] == 4 and report["summary"]["cardsRejected"] == 0
    assert report["chainMode"] == "first-ledger" and report["previousLedger"] is None
    envelope = json.loads((out / "approved-acquisition-plan.json").read_text(encoding="utf-8"))
    assert envelope["status"] == "NOT_APPROVED" and envelope["plan"]["approvals"] == []
    assert "signature" not in envelope["plan"]
    assert (
        envelope["entryGate"]["fetchable"] == 0
        and envelope["entryGate"]["blocked"] == envelope["entryGate"]["entries"]
    )
    ledger_file = out / "source-decision-ledger.json"
    assert json.loads(ledger_file.read_text(encoding="utf-8"))["inputs"]["chainMode"] == (
        "first-ledger"
    )
    before = ledger_file.read_bytes()
    # --first-ledger can never overwrite an existing ledger (its holds would leave the chain)
    res = _cli(*base, "--first-ledger")
    assert res.returncode == 2 and "already exists" in res.stderr
    assert ledger_file.read_bytes() == before
    # --previous-ledger naming a DIFFERENT ledger than the one about to be overwritten
    other = tmp_path / "other-ledger.json"
    other_doc = json.loads(before)
    other_doc["generatedAtUtc"] = LATER
    other.write_text(json.dumps(other_doc), encoding="utf-8")
    res = _cli(*base, "--previous-ledger", str(other))
    assert res.returncode == 2 and "is not the ledger passed as --previous-ledger" in res.stderr
    assert ledger_file.read_bytes() == before
    # chaining from the ledger in place is the legitimate re-consolidation
    res = _cli(*base, "--previous-ledger", str(ledger_file))
    assert res.returncode == 0, res.stderr
    chained = json.loads(res.stdout)
    assert chained["chainMode"] == "previous-ledger"
    assert chained["previousLedger"]["ledgerDigest"] == report["sourceDecisionLedgerDigest"]

    res = _cli(
        "--json",
        "--now",
        NOW,
        "verify",
        "--plan",
        str(out / "approved-acquisition-plan.json"),
        "--ledger",
        str(out / "source-decision-ledger.json"),
    )
    assert res.returncode == 1
    verdict = json.loads(res.stdout)
    assert verdict["verdict"] == "REFUSED"
    assert "envelope:status-NOT_APPROVED" in verdict["issues"]
    assert "cc24:plan-invalid:approvals:empty" in verdict["issues"]

    # an invalid card makes the run report a problem (exit 1) but never drops it silently
    (cards / "invalid-missing-evidence.json").write_text(
        json.dumps(fixture("invalid-missing-evidence")), encoding="utf-8"
    )
    res = _cli(
        "--json",
        "--now",
        NOW,
        "consolidate",
        "--cards",
        str(cards),
        "--out",
        str(tmp_path / "out2"),
        "--discovery-root",
        str(tmp_path / "nowhere"),
        "--allow-unpinned",
        "--first-ledger",
    )
    assert res.returncode == 1 and json.loads(res.stdout)["summary"]["cardsRejected"] == 1

    res = _cli(
        "--json",
        "refused-uses",
        "--option",
        "reference_rag",
        "--purpose",
        "model_training",
        "--family",
        "aivo-educore",
    )
    assert res.returncode == 1 and json.loads(res.stdout)["permitted"] is False
    res = _cli(
        "--json",
        "refused-uses",
        "--option",
        "generative_training",
        "--purpose",
        "model_training",
        "--family",
        "aivo-educore",
    )
    assert res.returncode == 0 and json.loads(res.stdout)["permitted"] is True

    # approve without a key: BLOCKED_REAL_ENV (exit 2), nothing written
    env = {k: v for k, v in os.environ.items() if not k.startswith("AIVO_TRAINING_RECEIPT_KEY_V")}
    env["PYTHONPATH"] = str(ML_ROOT / "src")
    res = _cli(
        "approve",
        "--plan",
        str(out / "approved-acquisition-plan.json"),
        "--approver",
        "u-legal-a",
        "--role",
        "legal-compliance",
        "--rationale",
        "reviewed",
        "--out",
        str(tmp_path / "sig.json"),
        "--yes",
        env=env,
    )
    assert (
        res.returncode == 2
        and "BLOCKED_REAL_ENV" in res.stderr
        and not (tmp_path / "sig.json").exists()
    )
    # check-retry: a re-submission of a rejected source under another URL is refused
    retry = copy.deepcopy(fixture("oak-pre-2022-lesson"))
    retry["assetUrl"] = "https://fixture.example.invalid/assets/oak.pdf"
    retry["sourceId"] = "oak-pre-2022-lesson-y4-fractions-mirror"
    retry["sourceUrl"] = "https://www.fixture.example.invalid/another/path"
    (tmp_path / "retry.json").write_text(json.dumps(retry), encoding="utf-8")
    res = _cli(
        "--json",
        "check-retry",
        "--registry",
        str(out / "source-card-registry.json"),
        "--ledger",
        str(out / "source-decision-ledger.json"),
        "--card",
        str(tmp_path / "retry.json"),
    )
    assert res.returncode == 1
    assert any(
        i.startswith("retry-of-held-source") for i in json.loads(res.stdout)["cards"][0]["issues"]
    )
    # … and so is a RE-FETCHED twin (new bytes, new terms, mirror URL): possible retry
    refetched = _refetched_twin(
        fixture("oak-pre-2022-lesson"),
        "oak-lesson-y4-fractions-cdn",
        "https://cdn.example.invalid/oak/y4",
    )
    refetched["assetUrl"] = "https://cdn.example.invalid/oak/y4.pdf"
    (tmp_path / "refetched.json").write_text(json.dumps(refetched), encoding="utf-8")
    res = _cli(
        "--json",
        "check-retry",
        "--ledger",
        str(out / "source-decision-ledger.json"),
        "--card",
        str(tmp_path / "refetched.json"),
    )
    assert res.returncode == 1
    report = json.loads(res.stdout)
    assert report["indexBasis"].startswith("fingerprints as recorded")
    issues = report["cards"][0]["issues"]
    assert any(i.startswith("possible-retry-of-held-source:authority-title:") for i in issues)
    assert not any(i.startswith("retry-of-held-source:") for i in issues)
    # a legitimate new child of the held lesson is governed by its chain, not flagged
    child = copy.deepcopy(refetched)
    child["sourceId"] = "oak-pre-2022-lesson-y4-fractions-worksheet"
    child["title"] = "Worksheet"
    child["parentSourceId"] = "oak-pre-2022-lesson-y4-fractions"
    child["parentVersion"] = refetched["version"]
    (tmp_path / "child.json").write_text(json.dumps(child), encoding="utf-8")
    res = _cli(
        "--json",
        "check-retry",
        "--ledger",
        str(out / "source-decision-ledger.json"),
        "--card",
        str(tmp_path / "child.json"),
    )
    assert res.returncode == 0, res.stdout
    assert json.loads(res.stdout)["cards"][0]["relativesExcluded"] == [
        "oak-pre-2022-lesson-y4-fractions"
    ]


def test_cli_finalize_with_a_synthetic_key_and_verify_needs_the_out_of_band_pin(tmp_path):
    """The digest pin is only meaningful when it comes from OUTSIDE the file
    under test: ``verify`` without ``--expected-digest`` is REFUSED even for a
    correctly finalized envelope (whose own ``pinnedDigest`` would trivially
    match itself); with the digest ``finalize`` printed it is VERIFIED; with a
    wrong one it is REFUSED. Synthetic key, synthetic reviewers, no network."""
    cards = tmp_path / "cards"
    cards.mkdir()
    doc = copy.deepcopy(fixture("gb-nc-2014-maths-ks1"))
    doc["retrievalEvidence"]["finalUrl"] = doc["assetUrl"]
    for name, card in (("collection", fixture("gb-nc-2014-collection")), ("document", doc)):
        (cards / f"{name}.json").write_text(json.dumps(card), encoding="utf-8")
    out = tmp_path / "out"
    res = _cli(
        "--json",
        "--now",
        NOW,
        "consolidate",
        "--cards",
        str(cards),
        "--out",
        str(out),
        "--discovery-root",
        str(tmp_path / "nowhere"),
        "--base-sha",
        BASE_SHA,
        "--first-ledger",
    )
    assert res.returncode == 0, res.stderr
    envelope = out / "approved-acquisition-plan.json"
    ledger = out / "source-decision-ledger.json"
    roles = json.loads(envelope.read_text(encoding="utf-8"))["requiredApprovalRoles"]
    assert len(roles) >= 3
    env = {**os.environ, "PYTHONPATH": str(ML_ROOT / "src")}
    env = {k: v for k, v in env.items() if not k.startswith("AIVO_TRAINING_RECEIPT_KEY_V")}
    env["AIVO_TRAINING_RECEIPT_KEY_V1"] = "synthetic-test-key-never-a-real-secret"
    signed_dir = out / "review-signatures" / "signed"
    # a plan copied away from its ledger, and a ledger that is NOT the plan's
    orphan_dir = tmp_path / "orphan"
    orphan_dir.mkdir()
    orphan = orphan_dir / "plan.json"
    orphan.write_text(envelope.read_text(encoding="utf-8"), encoding="utf-8")
    other_ledger = tmp_path / "other-ledger.json"
    other_doc = json.loads(ledger.read_text(encoding="utf-8"))
    other_doc["reviewerRoles"]["requiredForThisPlan"] = ["legal-compliance"]  # more permissive
    other_ledger.write_text(json.dumps(other_doc), encoding="utf-8")

    def approve(role: str, who: str, plan: Path, *extra: str) -> subprocess.CompletedProcess:
        return _cli(
            "--now",
            NOW,
            "approve",
            "--plan",
            str(plan),
            "--approver",
            who,
            "--role",
            role,
            "--rationale",
            f"reviewed as {role}",
            "--out",
            str(signed_dir / f"plan.{role}.{who}.json"),
            "--yes",
            *extra,
            env=env,
        )

    # approve binds the plan to its ledger: none reachable → usage error (exit 2); another
    # ledger (even a more permissive one) → refused (exit 1); nothing is written either way
    res = approve("legal-compliance", "u-orphan", orphan)
    assert res.returncode == 2 and "no source-decision-ledger.json" in res.stderr, res.stderr
    res = approve("legal-compliance", "u-orphan", orphan, "--ledger", str(other_ledger))
    assert res.returncode == 1 and "ledger:digest-mismatch" in res.stderr, res.stderr
    assert not list(signed_dir.glob("*.json"))
    # the sibling ledger is the default binding: --ledger is not needed to be safe
    for i, role in enumerate(roles[:2]):
        res = approve(role, f"u-reviewer-{i}", envelope)
        assert res.returncode == 0, res.stderr

    def finalize(plan: Path, target: Path, *extra: str) -> subprocess.CompletedProcess:
        return _cli(
            "--json",
            "--now",
            LATER,
            "finalize",
            "--plan",
            str(plan),
            "--approvals",
            str(signed_dir),
            "--signer",
            "u-issuer-z",
            "--out",
            str(target),
            *extra,
            env=env,
        )

    final = out / "final.json"
    # the review's reproduction: two seats signed, finalize WITHOUT --ledger — the sibling
    # ledger binds and every routed role is still required (never `roles = []`)
    res = finalize(envelope, final)
    assert res.returncode == 1 and "routed-role-unsigned:" in res.stderr, res.stderr
    assert not final.exists()
    # no ledger reachable → exit 2; the wrong ledger → exit 1; nothing written
    res = finalize(orphan, orphan_dir / "final.json")
    assert res.returncode == 2 and "no source-decision-ledger.json" in res.stderr
    res = finalize(orphan, orphan_dir / "final.json", "--ledger", str(other_ledger))
    assert res.returncode == 1 and "ledger:digest-mismatch" in res.stderr
    assert not (orphan_dir / "final.json").exists()
    for i, role in enumerate(roles[2:], start=2):
        res = approve(role, f"u-reviewer-{i}", envelope, "--ledger", str(ledger))
        assert res.returncode == 0, res.stderr
    res = finalize(envelope, final, "--ledger", str(ledger))
    assert res.returncode == 0, res.stderr
    report = json.loads(res.stdout)
    pinned = report["pinnedDigest"]
    assert pinned.startswith("sha256:")
    assert report["ledgerBound"] is True and report["requiredRoles"] == roles
    assert json.loads(final.read_text(encoding="utf-8"))["pinnedDigest"] == pinned

    def verify(*extra: str, plan: Path = final) -> tuple[int, dict]:
        r = _cli(
            "--json",
            "--now",
            LATER,
            "verify",
            "--plan",
            str(plan),
            *extra,
            env=env,
        )
        return r.returncode, json.loads(r.stdout)

    code, report = verify()
    assert code == 1 and report["verdict"] == "REFUSED"
    assert report["pinSource"] == "none" and report["expectedDigest"] is None
    assert any(i.startswith("pin:expected-digest-not-supplied") for i in report["issues"])
    assert "cc24:plan-digest-not-pinned: pass the digest CC-23 published" in report["issues"]
    code, report = verify("--expected-digest", "sha256:" + "0" * 64)
    assert code == 1 and any("plan-digest-mismatch" in i for i in report["issues"])
    assert report["envelopePinMatchesExpected"] is False
    code, report = verify("--expected-digest", pinned)
    assert code == 0 and report["verdict"] == "VERIFIED" and report["issues"] == []
    assert report["pinSource"] == "out-of-band:--expected-digest"
    assert report["envelopePinMatchesExpected"] is True
    assert report["ledgerBound"] is True and report["requiredRoles"] == roles
    assert report["ledgerSource"].startswith("default:")
    # the right pin does not rescue a plan whose ledger is missing or swapped
    orphan_final = orphan_dir / "final.json"
    orphan_final.write_text(final.read_text(encoding="utf-8"), encoding="utf-8")
    code, report = verify("--expected-digest", pinned, plan=orphan_final)
    assert code == 1 and report["ledgerBound"] is False
    assert any(i.startswith("ledger:missing:") for i in report["issues"])
    code, report = verify("--expected-digest", pinned, "--ledger", str(other_ledger))
    assert code == 1 and any(i.startswith("ledger:digest-mismatch:") for i in report["issues"])
    assert report["requiredRoles"] == roles  # the envelope's seats are still enforced
    # a re-signed file that rewrites its own pinnedDigest still fails the out-of-band pin
    tampered = json.loads(final.read_text(encoding="utf-8"))
    tampered["plan"]["entries"][0]["notes"] = "edited after signing"
    tampered["pinnedDigest"] = "sha256:" + "1" * 64
    (out / "tampered.json").write_text(json.dumps(tampered), encoding="utf-8")
    code, report = verify("--expected-digest", pinned, plan=out / "tampered.json")
    assert code == 1 and any("plan-digest-mismatch" in i for i in report["issues"])
    # … and rewriting the ledger digest inside the payload breaks the binding AND the signature
    swapped = json.loads(final.read_text(encoding="utf-8"))
    swapped["plan"]["sourceDecisionLedgerDigest"] = "sha256:" + "2" * 64
    (out / "swapped.json").write_text(json.dumps(swapped), encoding="utf-8")
    code, report = verify("--expected-digest", pinned, plan=out / "swapped.json")
    assert code == 1
    assert any(i.startswith("ledger:digest-mismatch:") for i in report["issues"])
    assert any("signature-mismatch" in i for i in report["issues"])
