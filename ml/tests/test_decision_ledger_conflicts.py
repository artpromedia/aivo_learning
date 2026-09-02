"""CC-23 — conflicting licence claims: both pieces of evidence recorded, the
NARROWER permission chosen pending an authorized reviewer."""

from __future__ import annotations

import copy
import json
from pathlib import Path

import pytest

from aivo_ml.corpus.decision_ledger import conflict_resolution as cr
from aivo_ml.corpus.decision_ledger.consolidate import _proposed_decision
from aivo_ml.corpus.source_cards import (
    CLASSIFICATION_NARROWNESS,
    effective_rights,
    suggest_classification,
)

FIXTURES = Path(__file__).resolve().parent / "fixtures" / "source-cards"
NOW = "2026-09-01T00:00:00Z"


def fixture(name: str) -> dict:
    return json.loads((FIXTURES / f"{name}.json").read_text(encoding="utf-8"))


def test_narrower_follows_the_cc11_ordering_and_refuses_unknowns():
    assert cr.narrower("TRAINING_CANDIDATE", "HOLD_RIGHTS_UNCLEAR") == "HOLD_RIGHTS_UNCLEAR"
    assert cr.narrower("REFERENCE_OR_RAG_ONLY", "EVALUATION_ONLY") == "EVALUATION_ONLY"
    assert (
        cr.narrower(None, "REJECTED") == "REJECTED" and cr.narrower("REJECTED", None) == "REJECTED"
    )
    assert cr.narrowest(["TRAINING_CANDIDATE", None, "REFERENCE_OR_RAG_ONLY"]) == (
        "REFERENCE_OR_RAG_ONLY"
    )
    assert cr.narrowest([]) is None
    with pytest.raises(ValueError):
        cr.narrower("TRAINING_CANDIDATE", "APPROVED")
    assert CLASSIFICATION_NARROWNESS[0] == "REJECTED"


def test_classification_token_takes_the_first_closed_vocabulary_word():
    text = "HOLD_RIGHTS_UNCLEAR → REFERENCE_OR_RAG_ONLY at most until terms are retrieved"
    assert cr.classification_token(text) == "HOLD_RIGHTS_UNCLEAR"
    assert cr.classification_token("pending — no reviewer") is None
    assert cr.classification_token(None) is None


def test_matrix_claim_vs_evidence_records_both_and_narrower_wins(tmp_path):
    matrix = tmp_path / "matrix.csv"
    matrix.write_text(
        "source_id,source_name,evidence_domain,initial_classification,fanout_prompt\n"
        "SRC-901,Fixture authority,fixture.example.invalid,TRAINING_CANDIDATE,CC-14\n"
        "SRC-902,Unrelated,other.invalid,REJECTED,CC-14\n"
        "SRC-903,No domain,official state portals,REJECTED,CC-14\n",
        encoding="utf-8",
    )
    rows = cr.load_matrix(matrix)
    assert [r.domains for r in rows] == [("fixture.example.invalid",), ("other.invalid",), ()]
    card = fixture("ccss-terms-ambiguous")  # evidence: HOLD_RIGHTS_UNCLEAR
    suggestion = suggest_classification(card, NOW)
    assert suggestion == "HOLD_RIGHTS_UNCLEAR"
    conflicts = cr.matrix_conflicts(card, suggestion, rows, mission="cc-14")
    assert len(conflicts) == 1
    (c,) = conflicts
    assert c.kind == "matrix-vs-evidence" and c.resolution == "HOLD_RIGHTS_UNCLEAR"
    doc = c.to_dict()
    assert doc["status"] == "PENDING_HUMAN_REVIEW" and doc["returnToPublisher"] is True
    origins = {claim["origin"]: claim["classification"] for claim in doc["claims"]}
    assert origins == {
        "matrix:SRC-901": "TRAINING_CANDIDATE",
        "evidence:automation": "HOLD_RIGHTS_UNCLEAR",
    }
    assert doc["claims"][0]["evidence"]["rowDigest"].startswith("sha256:")
    assert (
        doc["claims"][1]["evidence"]["licenceSnapshotSha256"]
        == card["licence"]["snapshot"]["sha256"]
    )
    # a generic host never binds a row to another mission's cards
    assert cr.matrix_conflicts(card, suggestion, rows, mission="cc-20") == []
    # agreement is not a conflict
    assert cr.matrix_conflicts(card, "TRAINING_CANDIDATE", rows, mission="cc-14") == []


def test_mission_recommendation_wider_than_evidence_is_recorded_and_loses():
    card = fixture("robots-disallows")  # evidence: REJECTED
    rec = cr.MissionRecommendation(
        "cc-20", card["sourceId"], "REFERENCE_OR_RAG_ONLY", "REFERENCE_OR_RAG_ONLY if …", "x.json"
    )
    c = cr.mission_conflict(card, "REJECTED", rec)
    assert c is not None and c.resolution == "REJECTED"
    assert c.to_dict()["facts"]["missionWiderThanEvidence"] is True
    assert cr.mission_conflict(card, "REJECTED", None) is None
    same = cr.MissionRecommendation("cc-20", card["sourceId"], "REJECTED", "REJECTED", "x.json")
    assert cr.mission_conflict(card, "REJECTED", same) is None


def test_proposed_decision_only_ever_narrows_and_records_each_step():
    card = fixture("ccss-terms-ambiguous")
    rec = cr.MissionRecommendation(
        "cc-13", card["sourceId"], "REJECTED", "REJECTED (robots)", "b.json"
    )
    proposed, narrowed = _proposed_decision("HOLD_RIGHTS_UNCLEAR", rec, [], contamination_hit=False)
    assert proposed == "REJECTED" and narrowed[0]["by"] == "mission:cc-13"
    wider = cr.MissionRecommendation(
        "cc-13", card["sourceId"], "TRAINING_CANDIDATE", "TC", "b.json"
    )
    proposed, narrowed = _proposed_decision(
        "HOLD_RIGHTS_UNCLEAR", wider, [], contamination_hit=False
    )
    assert proposed == "HOLD_RIGHTS_UNCLEAR" and narrowed == []
    proposed, narrowed = _proposed_decision("TRAINING_CANDIDATE", None, [], contamination_hit=True)
    assert proposed == "EVALUATION_ONLY" and narrowed[0]["by"].startswith("contamination:")
    # a HOLD stays HOLD under a contamination hit (EVALUATION_ONLY would widen it)
    proposed, _ = _proposed_decision("HOLD_RIGHTS_UNCLEAR", None, [], contamination_hit=True)
    assert proposed == "HOLD_RIGHTS_UNCLEAR"


def test_sibling_claims_only_between_independent_cards_for_the_same_bytes_or_edition():
    root = fixture("gb-nc-2014-collection")  # OGL, TRAINING_CANDIDATE
    twin = copy.deepcopy(root)
    twin["sourceId"] = "gb-dfe-nc-2014-as-seen-by-another-mission"
    twin["licence"]["identifier"] = "custom-terms"
    twin["licence"]["modelTraining"] = "unclear"
    suggestions = {root["sourceId"]: "TRAINING_CANDIDATE", twin["sourceId"]: "HOLD_RIGHTS_UNCLEAR"}
    (c,) = cr.sibling_conflicts([root, twin], suggestions)
    assert c.kind == "sibling-claims" and c.resolution == "HOLD_RIGHTS_UNCLEAR"
    assert c.to_dict()["facts"]["narrowestFacts"]["modelTraining"] == "unclear"
    assert set(c.source_ids) == {root["sourceId"], twin["sourceId"]}
    # a different edition on the same landing page is a different source
    edition = copy.deepcopy(twin)
    edition["version"] = "2015-01-01"
    edition["retrievalEvidence"]["contentSha256"] = "d" * 64
    assert (
        cr.sibling_conflicts(
            [root, edition], suggestions | {edition["sourceId"]: "HOLD_RIGHTS_UNCLEAR"}
        )
        == []
    )
    # parent / child and two children of one parent are hierarchy, not siblings
    doc = fixture("gb-nc-2014-maths-ks1")
    figure = fixture("gb-nc-2014-maths-ks1-figure")
    assert (
        cr.sibling_conflicts(
            [root, doc, figure],
            {
                root["sourceId"]: "TRAINING_CANDIDATE",
                doc["sourceId"]: "TRAINING_CANDIDATE",
                figure["sourceId"]: "REJECTED",
            },
        )
        == []
    )
    sib_a, sib_b = copy.deepcopy(doc), copy.deepcopy(doc)
    sib_b["sourceId"] = "gb-dfe-nc-2014-maths-ks2"
    sib_b["licence"]["identifier"] = "custom-terms"
    assert (
        cr.sibling_conflicts(
            [sib_a, sib_b],
            {sib_a["sourceId"]: "TRAINING_CANDIDATE", sib_b["sourceId"]: "HOLD_RIGHTS_UNCLEAR"},
        )
        == []
    )


def test_wrapper_vs_item_conflict_names_the_narrowed_fields():
    figure = fixture("gb-nc-2014-maths-ks1-figure")  # custom-terms inside OGL
    doc = fixture("gb-nc-2014-maths-ks1")
    root = fixture("gb-nc-2014-collection")
    wide = copy.deepcopy(root)
    wide["licence"]["modelTraining"] = "permitted"
    eff = effective_rights(wide, [figure], NOW)  # a restrictive ancestor for the test
    c = cr.wrapper_conflict(wide, eff, [figure])
    assert c is not None and c.kind == "wrapper-vs-item"
    assert "modelTraining" in c.to_dict()["facts"]["narrowedFields"]
    assert cr.wrapper_conflict(doc, effective_rights(doc, [root], NOW), [root]) is None
