"""CC-26 — golden crosswalk cases: reproducible from the domain, and in
parity with the frozen TypeScript contract through its generated JSON
Schema artifact.

The committed `data/crosswalk_golden_cases.json` must equal a fresh build
byte for byte (a stale artifact is a hard failure), every record in it must
validate against `CurriculumCrosswalkRecord.schema.json`, and the artifact
must refuse the same tampered records the Python domain refuses. A missing
artifact is a hard failure, never a skip: parity is the claim.
"""

from __future__ import annotations

import copy
import json
from pathlib import Path

import jsonschema
import pytest

from curriculum_svc.crosswalk_candidates import ALGORITHM_VERSION
from curriculum_svc.crosswalk_golden import (
    artifact_path,
    build_golden,
    bundled_golden,
    render,
)
from curriculum_svc.crosswalks import (
    CANDIDATE_CONFIDENCE_BANDS,
    CROSSWALK_RELATIONS,
    CROSSWALK_STATUSES,
    EVIDENCE_LOCATOR_KINDS,
    LEARNER_FACING_RELATIONS,
    REVIEW_VERDICTS,
    REVIEWED_CONFIDENCE_BANDS,
    RIGHTS_INDEPENDENCE,
    STALE_REASON_KINDS,
    ledger_from_records,
)

_REPO_ROOT = Path(__file__).resolve().parents[3]
_SCHEMA = (
    _REPO_ROOT
    / "packages"
    / "aivo-intelligence-contracts"
    / "schemas"
    / "CurriculumCrosswalkRecord.schema.json"
)


def _schema() -> dict:
    assert _SCHEMA.exists(), (
        f"{_SCHEMA} is missing — run `cd packages/aivo-intelligence-contracts && npx tsc && "
        "node scripts/generate-json-schemas.mjs`"
    )
    return json.loads(_SCHEMA.read_text(encoding="utf-8"))


def _validator() -> jsonschema.Draft7Validator:
    return jsonschema.Draft7Validator(_schema())


GOLDEN = bundled_golden()
RECORDS = {r["crosswalkId"]: r for r in GOLDEN["records"]}


def test_committed_golden_cases_match_a_fresh_build():
    assert artifact_path().read_text(encoding="utf-8") == render(build_golden())
    assert GOLDEN["algorithmVersion"] == ALGORITHM_VERSION
    assert len(GOLDEN["records"]) >= 30


@pytest.mark.parametrize("record_id", sorted(RECORDS), ids=lambda i: i)
def test_every_golden_record_validates_against_the_frozen_json_schema(record_id):
    errors = sorted(_validator().iter_errors(RECORDS[record_id]), key=str)
    assert errors == [], "\n".join(e.message for e in errors)


def test_the_json_schema_vocabulary_mirrors_the_python_producer():
    body = _schema()["definitions"]["CurriculumCrosswalkRecord"]
    props = body["properties"]
    assert props["relation"]["enum"] == list(CROSSWALK_RELATIONS)
    assert props["status"]["enum"] == list(CROSSWALK_STATUSES)
    assert props["confidenceBand"]["enum"] == list(CANDIDATE_CONFIDENCE_BANDS) + list(
        REVIEWED_CONFIDENCE_BANDS
    )
    assert body["additionalProperties"] is False
    assert props["rights"]["properties"]["independence"]["const"] == RIGHTS_INDEPENDENCE
    assert props["rights"]["additionalProperties"] is False

    # No property KEY anywhere in the artifact names a training right
    # (the fixed `rights.independence` marker is a value, not a key).
    def keys(node, out):
        if isinstance(node, dict):
            for k, v in node.items():
                if k == "properties" and isinstance(v, dict):
                    out.extend(v.keys())
                keys(v, out)
        elif isinstance(node, list):
            for v in node:
                keys(v, out)
        return out

    assert not [k for k in keys(props, []) if "training" in k.lower()]
    assert props["reviewEvents"]["items"]["properties"]["reviewerRole"]["enum"] == [
        "curriculum_expert"
    ]
    assert props["reviewEvents"]["items"]["properties"]["verdict"]["enum"] == list(REVIEW_VERDICTS)
    assert props["evidenceLocators"]["items"]["properties"]["kind"]["enum"] == list(
        EVIDENCE_LOCATOR_KINDS
    )
    stale_kind = props["staleReason"]["anyOf"][0]["properties"]["kind"]["enum"]
    assert stale_kind == list(STALE_REASON_KINDS)
    # The cross-field rules are carried into the artifact.
    assert any("needs_review" in json.dumps(clause) for clause in body["allOf"])


def test_the_json_schema_refuses_the_records_the_domain_refuses():
    validator = _validator()
    candidate = next(r for r in GOLDEN["records"] if r["status"] == "candidate")
    approved = RECORDS[GOLDEN["namedRecords"]["sameLabelDifferentDepthNarrower"]]
    assert validator.is_valid(candidate) and validator.is_valid(approved)
    for mutation in (
        {"relation": "equivalent"},
        {"confidenceBand": "reviewed_confirmed"},
        {"learnerFacingEligible": True},
        {"trainingEligible": True},
        {"status": "approved"},
        {"review": approved["review"]},
        {"rights": {**candidate["rights"], "modelTrainingUseAllowed": True}},
        {"rights": {**candidate["rights"], "independence": "training_ok"}},
    ):
        assert not validator.is_valid({**candidate, **mutation}), mutation
    for mutation in (
        {"confidenceBand": "candidate_strong"},
        {"relation": "needs_review"},
        {"relation": "no_match"},
        {"review": None},
        {"reviewEvents": [{**approved["reviewEvents"][0], "reviewerRole": "admin"}]},
        {
            "staleReason": {
                "kind": "manual",
                "authorityVersionId": "xx-moe:2014",
                "supersededByVersionId": None,
                "detail": "x",
            }
        },
    ):
        assert not validator.is_valid({**approved, **mutation}), mutation
    disputed = RECORDS[GOLDEN["namedRecords"]["countEquivalentThenDisputed"]]
    assert validator.is_valid(disputed)
    assert not validator.is_valid({**disputed, "learnerFacingEligible": True})
    # Dispute-resolution quorum, as far as JSON Schema can carry it: a
    # confirmed band over a recorded disagreement needs at least three review
    # events (one dissent + two supporters). The distinct-reviewer count is
    # the producer's / Zod's job (see the clause's $comment).
    assert not validator.is_valid(
        {**disputed, "confidenceBand": "reviewed_confirmed", "learnerFacingEligible": True}
    )
    concurred = RECORDS[GOLDEN["namedRecords"]["countConcurred"]]
    assert validator.is_valid(concurred) and len(concurred["reviewEvents"]) == 3
    quorum_clause = next(
        c
        for c in _schema()["definitions"]["CurriculumCrosswalkRecord"]["allOf"]
        if "quorum" in c.get("$comment", "")
    )
    assert quorum_clause["then"]["properties"]["reviewEvents"]["minItems"] == 3
    stale = RECORDS[GOLDEN["staleWritten"][0]]
    assert validator.is_valid(stale)
    assert not validator.is_valid({**stale, "staleReason": None})
    assert not validator.is_valid({**stale, "learnerFacingEligible": True})


def test_golden_records_rebuild_into_the_same_ledger_and_keep_the_invariants():
    ledger = ledger_from_records(copy.deepcopy(GOLDEN["records"]))
    assert [r.crosswalk_id for r in ledger.records()] == list(RECORDS)
    for wire in GOLDEN["records"]:
        rec = ledger.get(wire["crosswalkId"])
        assert rec.to_dict() == wire  # derived links reproduce exactly
    for cid in GOLDEN["learnerFacingBefore"]:
        rec = ledger.get(cid)
        assert rec.learner_facing_eligible and rec.relation in LEARNER_FACING_RELATIONS
        assert rec.review is not None and rec.review.reviewer != rec.generated_by
    for cid in GOLDEN["reviewQueueBefore"]:
        assert ledger.get(cid).status == "candidate"
    assert GOLDEN["learnerFacingAfterGraphChangeBeforeApply"] == []
    assert GOLDEN["learnerFacingAfterApply"] == []
    assert {r["case"] for r in GOLDEN["refusals"]} == {
        "translation_unverified",
        "differences_unassessed",
        "reviewer_role_not_authorized",
        "reviewer_is_generator",
        "stale_record_reviewed_in_place",
        "dispute_self_concurrence",
    }
    self_concur = next(r for r in GOLDEN["refusals"] if r["case"] == "dispute_self_concurrence")
    assert "cannot concur with their own verdict" in self_concur["error"]
    concurred = ledger.get(GOLDEN["namedRecords"]["countConcurred"])
    assert concurred.reviewer_disagreement and concurred.dispute_resolved
    assert (
        len({e.reviewer for e in concurred.decisive_events() if e.relation_asserted == "broader"})
        == 2
    )
    pins = GOLDEN["impactBeforeApply"]["invalidatedPins"]
    assert {p["kind"] for p in pins} == {"authority_pin", "content_pack", "crosswalk"}
    # CC-12 pins and packs are ENUMERATED for their owners, never mutated.
    for impact in (GOLDEN["impactBeforeApply"], GOLDEN["impactAfterApply"]):
        assert impact["pinsMutated"] is False
        assert "never writes" in impact["note"]
