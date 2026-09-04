"""CC-26 — crosswalk domain: similarity output is a candidate, never an
equivalence; learner-facing mappings need a curriculum-expert review with
exact version evidence; records are immutable and versioned; a version
change invalidates mappings and downstream pins; rights are never widened.

Runs the real domain over the synthetic golden scenario (three authorities,
ten synthetic standards) — no published standard, no learner data.
"""

from __future__ import annotations

import copy
import json
from dataclasses import replace
from datetime import date

import pytest

from curriculum_svc import crosswalk_candidates
from curriculum_svc.authority_graph import parse_graph
from curriculum_svc.catalogue import load_catalogue_from_dict
from curriculum_svc.coverage import CoverageProviders, authority_coverage
from curriculum_svc.crosswalk_candidates import (
    ALGORITHM_VERSION,
    EmbeddingModelNotApprovedError,
    embedding_hook_status,
    generate_candidates,
    language_assessment,
    propose_candidate,
    score_pair,
    standards_for_edition,
)
from curriculum_svc.crosswalk_golden import (
    AS_OF,
    AS_OF_AFTER,
    GENERATOR,
    REVIEWER_A,
    REVIEWER_B,
    ROLE,
    T0,
    T1,
    T2,
    T3,
    synthetic_catalogue_raw,
    synthetic_graph,
)
from curriculum_svc.crosswalks import (
    CANDIDATE_CONFIDENCE_BANDS,
    CROSSWALK_REVIEWER_ROLES,
    DISPUTE_RESOLUTION_QUORUM,
    LEARNER_FACING_RELATIONS,
    NO_DIFFERENCE,
    RIGHTS_INDEPENDENCE,
    CrosswalkConflictError,
    CrosswalkError,
    CrosswalkLedger,
    CrosswalkReviewError,
    crosswalked_count_provider,
    invalidated_pins,
    ledger_from_records,
    record_from_dict,
    validate_record,
)

ALL_DIFFS = {
    "sequence": NO_DIFFERENCE,
    "depth": NO_DIFFERENCE,
    "terminology": NO_DIFFERENCE,
    "jurisdiction_specific": NO_DIFFERENCE,
}


@pytest.fixture(scope="module")
def world():
    graph_before = parse_graph(synthetic_graph(False))
    graph_after = parse_graph(synthetic_graph(True))
    catalogue = load_catalogue_from_dict(copy.deepcopy(synthetic_catalogue_raw()))
    return graph_before, graph_after, catalogue


@pytest.fixture
def ledger(world):
    graph, _after, cat = world
    ledger = CrosswalkLedger()
    for target in ("zz-moe:2016", "yy-men:2020"):
        run = generate_candidates(
            cat, graph, "xx-moe:2014", target, generated_by=GENERATOR, generated_at_utc=T0
        )
        for c in run.candidates:
            ledger.add(c, graph)
    return ledger


def _find(ledger: CrosswalkLedger, source_id: str, target_id: str):
    for r in ledger.current():
        if r.source.standard_id == source_id and r.target.standard_id == target_id:
            return r
    raise AssertionError(f"no current record {source_id} -> {target_id}")


def _keys(value, out=None):
    out = [] if out is None else out
    if isinstance(value, dict):
        for k, v in value.items():
            out.append(k.lower())
            _keys(v, out)
    elif isinstance(value, list):
        for v in value:
            _keys(v, out)
    return out


# ── Similarity output is visibly a candidate ──────────────────────────


def test_candidates_are_visibly_candidates_and_never_equivalences(world):
    graph, _after, cat = world
    run = generate_candidates(
        cat, graph, "xx-moe:2014", "zz-moe:2016", generated_by=GENERATOR, generated_at_utc=T0
    )
    assert run.candidates, "the synthetic scenario must produce candidates"
    body = run.to_dict()
    assert body["kind"] == "crosswalk_candidates"
    assert body["embeddingHook"]["enabled"] is False
    assert "not an equivalence" in body["note"] and "candidate" in body["note"]
    for c in run.candidates:
        assert c.status == "candidate"
        assert c.relation == "needs_review"
        assert c.confidence_band in CANDIDATE_CONFIDENCE_BANDS
        assert c.review is None and c.review_events == ()
        assert c.learner_facing_eligible is False
        assert c.candidate_score is not None and c.candidate_score.embedding_model_version is None
        assert c.model_version is None
        assert c.algorithm_version == ALGORITHM_VERSION
        assert any("asserts no relation" in line for line in c.candidate_score.explanation)
        wire = c.to_dict()
        assert wire["status"] == "candidate" and wire["relation"] == "needs_review"
        assert wire["confidenceBand"].startswith("candidate_")
        assert wire["learnerFacingEligible"] is False and wire["review"] is None
        # Explainable: every published weight appears as a component.
        assert set(wire["candidateScore"]["components"]) == {
            name for name, _w in crosswalk_candidates.SCORE_WEIGHTS
        }
    # Deterministic: the same inputs give byte-identical records.
    again = generate_candidates(
        cat, graph, "xx-moe:2014", "zz-moe:2016", generated_by=GENERATOR, generated_at_utc=T0
    )
    assert [c.crosswalk_id for c in again.candidates] == [c.crosswalk_id for c in run.candidates]


def test_the_generator_cannot_produce_a_reviewed_record(world, ledger):
    graph, _after, _cat = world
    candidate = ledger.current()[0]
    for mutation in (
        {"status": "reviewed_approved", "relation": "equivalent"},
        {"relation": "equivalent"},
        {"confidence_band": "reviewed_confirmed"},
        {"status": "reviewed_approved"},
        {"status": "stale_needs_review"},
    ):
        bad = replace(candidate, **mutation)
        assert validate_record(bad, graph), mutation
        with pytest.raises(CrosswalkError):
            ledger.add(bad, graph)
        assert bad.learner_facing_eligible is False or mutation.get("status") == "reviewed_approved"
    # A hand-built "approved" record without a review event is refused too.
    forged = replace(
        candidate,
        status="reviewed_approved",
        relation="equivalent",
        confidence_band="reviewed_confirmed",
    )
    issues = validate_record(forged, graph)
    assert "reviewed:decisive-review-event-required" in issues
    # Grade proximity alone never proposes a pair; subject mismatch never does.
    src = standards_for_edition(_cat, graph, "xx-moe:2014")[0]
    tgt = replace(
        standards_for_edition(_cat, graph, "zz-moe:2016")[0],
        label="Zzz",
        summary="Qqq",
        strand=None,
        standard_code="zz.other",
    )
    assert score_pair(src, tgt) is None
    assert score_pair(src, replace(tgt, subject="ela")) is None


def test_false_friend_same_label_different_concept_is_rejected_not_equated(world, ledger):
    graph, _after, _cat = world
    ff = _find(ledger, "xx.math.g3.fractions", "zz.math.y4.fractions")
    assert ff.source.label == ff.target.label
    assert ff.confidence_band == "candidate_strong"  # the lexical score is fooled
    assert ff.relation == "needs_review"  # but the record still asserts nothing
    rejected = ledger.review(
        ff.crosswalk_id,
        reviewer=REVIEWER_A,
        reviewer_role=ROLE,
        verdict="reject",
        rationale="Same label, different concept (identify vs add/subtract).",
        reviewed_at_utc=T1,
        graph=graph,
    )
    assert rejected.status == "reviewed_rejected" and rejected.relation == "no_match"
    assert rejected.confidence_band == "reviewed_rejected"
    assert rejected.learner_facing_eligible is False
    assert rejected.supersedes_crosswalk_id == ff.crosswalk_id
    assert ledger.get(ff.crosswalk_id).superseded_by_crosswalk_id == rejected.crosswalk_id
    assert ledger.learner_facing(graph, as_of=AS_OF) == []


def test_same_label_different_depth_requires_the_depth_to_be_stated(world, ledger):
    graph, _after, _cat = world
    pv = _find(ledger, "xx.math.g1.place-value", "zz.math.y2.place-value")
    assert pv.source.label == pv.target.label
    with pytest.raises(CrosswalkReviewError, match="depth"):
        ledger.review(
            pv.crosswalk_id,
            reviewer=REVIEWER_A,
            reviewer_role=ROLE,
            verdict="approve",
            relation="narrower",
            rationale="deeper in ZZ",
            reviewed_at_utc=T1,
            graph=graph,
            sequence=NO_DIFFERENCE,
            terminology=NO_DIFFERENCE,
            jurisdiction_specific=NO_DIFFERENCE,
        )
    approved = ledger.review(
        pv.crosswalk_id,
        reviewer=REVIEWER_A,
        reviewer_role=ROLE,
        verdict="approve",
        relation="narrower",
        rationale="deeper in ZZ",
        reviewed_at_utc=T1,
        graph=graph,
        sequence=NO_DIFFERENCE,
        depth="ZZ partitions to 100; XX represents two-digit numbers",
        terminology=NO_DIFFERENCE,
        jurisdiction_specific=NO_DIFFERENCE,
    )
    assert approved.status == "reviewed_approved" and approved.relation == "narrower"
    assert approved.confidence_band == "reviewed_qualified"
    assert approved.differences.depth.startswith("ZZ partitions")
    assert approved.learner_facing_eligible is True
    # The native grade labels survive verbatim next to their projection.
    gp = approved.differences.grade_phase
    assert (gp.source_grade_band, gp.target_grade_band) == ("Grade 1", "Year 2")
    assert gp.same_band is True and gp.band_distance == 0
    assert "age-anchored" in gp.note


def test_one_to_many_mappings_and_phase_differences_are_preserved(world, ledger):
    graph, _after, _cat = world
    a = _find(ledger, "xx.math.g1.place-value", "zz.math.y2.place-value")
    b = _find(ledger, "xx.math.g1.place-value", "zz.math.y1.place-value-20")
    ledger.review(
        a.crosswalk_id,
        reviewer=REVIEWER_A,
        reviewer_role=ROLE,
        verdict="approve",
        relation="narrower",
        rationale="r",
        reviewed_at_utc=T1,
        graph=graph,
        **{**ALL_DIFFS, "depth": "to 100 in ZZ"},
    )
    abstained = ledger.review(
        b.crosswalk_id,
        reviewer=REVIEWER_B,
        reviewer_role=ROLE,
        verdict="abstain",
        rationale="outside my phase",
        reviewed_at_utc=T1,
        graph=graph,
    )
    assert abstained.status == "candidate" and abstained.abstentions == 1
    assert abstained.relation == "needs_review" and abstained.review is None
    second = ledger.review(
        abstained.crosswalk_id,
        reviewer=REVIEWER_A,
        reviewer_role=ROLE,
        verdict="approve",
        relation="broader",
        rationale="ZZ Y1 stops at 20",
        reviewed_at_utc=T2,
        graph=graph,
        **{**ALL_DIFFS, "sequence": "a year earlier in ZZ", "depth": "within 20"},
    )
    facing = ledger.learner_facing(graph, as_of=AS_OF, standard_id="xx.math.g1.place-value")
    assert sorted(r.target.standard_id for r in facing) == [
        "zz.math.y1.place-value-20",
        "zz.math.y2.place-value",
    ]
    assert {r.relation for r in facing} == {"narrower", "broader"}
    gp = second.differences.grade_phase
    assert gp.same_band is False and gp.band_distance == 1
    assert (gp.source_grade_band, gp.target_grade_band) == ("Grade 1", "Year 1")
    assert second.abstentions == 1 and second.review_events[0].verdict == "abstain"


def test_translation_uncertainty_must_be_verified_by_the_reviewer(world, ledger):
    graph, _after, cat = world
    fr = _find(ledger, "xx.math.g1.count-100", "yy.math.cp.compter-100")
    assert fr.target.language is None  # multilingual edition, no pin — never guessed
    assert fr.differences.language.uncertain is True
    assert fr.confidence_band == "candidate_weak"  # capped
    assert any("translation" in line for line in fr.candidate_score.explanation)
    with pytest.raises(CrosswalkReviewError, match="translationVerified"):
        ledger.review(
            fr.crosswalk_id,
            reviewer=REVIEWER_A,
            reviewer_role=ROLE,
            verdict="approve",
            relation="equivalent",
            rationale="same range",
            reviewed_at_utc=T1,
            graph=graph,
            **ALL_DIFFS,
        )
    ok = ledger.review(
        fr.crosswalk_id,
        reviewer=REVIEWER_A,
        reviewer_role=ROLE,
        verdict="approve",
        relation="equivalent",
        rationale="verified against the French text",
        reviewed_at_utc=T1,
        graph=graph,
        translation_verified=True,
        **ALL_DIFFS,
    )
    assert ok.differences.language.translation_verified is True and ok.learner_facing_eligible
    # A pinned language on the multilingual edition is exact; a mismatch stays uncertain.
    pinned = standards_for_edition(cat, graph, "yy-men:2020", language="fr-YY")
    assert {s.language for s in pinned} == {"fr-YY"}
    src = standards_for_edition(cat, graph, "xx-moe:2014")[0]
    assert language_assessment(src, pinned[0]).mismatch is True
    # Regional variants of one language are not a translation problem.
    zz = standards_for_edition(cat, graph, "zz-moe:2016")[0]
    assert language_assessment(src, zz) == language_assessment(src, zz)
    assert language_assessment(src, zz).uncertain is False
    # translationVerified on a certain pair is refused (it would be meaningless).
    with pytest.raises(CrosswalkReviewError, match="uncertain"):
        ledger.review(
            _find(ledger, "xx.math.g1.count-100", "zz.math.y2.count-100").crosswalk_id,
            reviewer=REVIEWER_A,
            reviewer_role=ROLE,
            verdict="approve",
            relation="equivalent",
            rationale="x",
            reviewed_at_utc=T1,
            graph=graph,
            translation_verified=True,
            **ALL_DIFFS,
        )


# ── Review gating ─────────────────────────────────────────────────────


def test_a_candidate_cannot_be_promoted_without_the_reviewer_role(world, ledger):
    graph, _after, _cat = world
    c = _find(ledger, "xx.math.g1.count-100", "zz.math.y2.count-100")
    for role in ("admin", "superadmin", "district_admin", "service", "parent", "teacher", ""):
        with pytest.raises(CrosswalkReviewError, match="may not review"):
            ledger.review(
                c.crosswalk_id,
                reviewer="someone",
                reviewer_role=role,
                verdict="approve",
                relation="equivalent",
                rationale="x",
                reviewed_at_utc=T1,
                graph=graph,
                **ALL_DIFFS,
            )
    assert frozenset({"curriculum_expert"}) == CROSSWALK_REVIEWER_ROLES
    assert ledger.get(c.crosswalk_id).status == "candidate"


def test_the_reviewer_must_differ_from_the_candidate_generator(world, ledger):
    graph, _after, cat = world
    c = _find(ledger, "xx.math.g1.count-100", "zz.math.y2.count-100")
    with pytest.raises(CrosswalkReviewError, match="distinct human identity"):
        ledger.review(
            c.crosswalk_id,
            reviewer=GENERATOR,
            reviewer_role=ROLE,
            verdict="approve",
            relation="equivalent",
            rationale="x",
            reviewed_at_utc=T1,
            graph=graph,
            **ALL_DIFFS,
        )
    # A human proposal is still a candidate, and its proposer may not review it.
    proposal = propose_candidate(
        cat,
        graph,
        "xx-moe:2014",
        "xx.math.g1.fractions-intro",
        "zz-moe:2016",
        "zz.math.y1.fractions-half",
        proposed_by=REVIEWER_B,
        proposed_at_utc=T0,
        rationale="halves appear in both",
    )
    assert proposal.status == "candidate" and proposal.relation == "needs_review"
    assert proposal.confidence_band == "candidate_weak"
    assert proposal.algorithm_version == "manual-proposal/1.0.0"
    added, created = ledger.add(proposal, graph)
    assert created
    with pytest.raises(CrosswalkReviewError, match="distinct human identity"):
        ledger.review(
            added.crosswalk_id,
            reviewer=REVIEWER_B,
            reviewer_role=ROLE,
            verdict="approve",
            relation="overlaps",
            rationale="x",
            reviewed_at_utc=T1,
            graph=graph,
        )
    ok = ledger.review(
        added.crosswalk_id,
        reviewer=REVIEWER_A,
        reviewer_role=ROLE,
        verdict="approve",
        relation="overlaps",
        rationale="both name halves",
        reviewed_at_utc=T1,
        graph=graph,
    )
    # `overlaps` is reviewed but NOT a learner-facing planning relation.
    assert ok.status == "reviewed_approved" and ok.learner_facing_eligible is False
    assert "overlaps" not in LEARNER_FACING_RELATIONS


def test_disagreement_is_disputed_until_a_concurring_review(world, ledger):
    graph, _after, _cat = world
    c = _find(ledger, "xx.math.g1.count-100", "zz.math.y2.count-100")
    first = ledger.review(
        c.crosswalk_id,
        reviewer=REVIEWER_A,
        reviewer_role=ROLE,
        verdict="approve",
        relation="equivalent",
        rationale="same",
        reviewed_at_utc=T1,
        graph=graph,
        **ALL_DIFFS,
    )
    assert first.confidence_band == "reviewed_confirmed" and first.learner_facing_eligible
    second = ledger.review(
        first.crosswalk_id,
        reviewer=REVIEWER_B,
        reviewer_role=ROLE,
        verdict="approve",
        relation="broader",
        rationale="ZZ counts backwards too",
        reviewed_at_utc=T2,
        graph=graph,
    )
    assert second.confidence_band == "reviewed_disputed" and second.reviewer_disagreement
    assert second.learner_facing_eligible is False
    assert ledger.learner_facing(graph, as_of=AS_OF) == []
    third = ledger.review(
        second.crosswalk_id,
        reviewer=REVIEWER_A,
        reviewer_role=ROLE,
        verdict="approve",
        relation="broader",
        rationale="concur",
        reviewed_at_utc=T3,
        graph=graph,
    )
    assert third.confidence_band == "reviewed_confirmed" and third.learner_facing_eligible
    assert third.reviewer_disagreement is True  # history is never erased
    assert [e.relation_asserted for e in third.review_events] == [
        "equivalent",
        "broader",
        "broader",
    ]
    # A reviewer who rejects an approved mapping disputes it too.
    fourth = ledger.review(
        third.crosswalk_id,
        reviewer=REVIEWER_B,
        reviewer_role=ROLE,
        verdict="reject",
        rationale="on reflection, no",
        reviewed_at_utc=T3,
        graph=graph,
    )
    assert fourth.status == "reviewed_rejected" and fourth.relation == "no_match"
    assert fourth.learner_facing_eligible is False


def _review(ledger, record, reviewer, verdict, at, graph, **kw):
    return ledger.review(
        record.crosswalk_id,
        reviewer=reviewer,
        reviewer_role=ROLE,
        verdict=verdict,
        rationale=kw.pop("rationale", "x"),
        reviewed_at_utc=at,
        graph=graph,
        **kw,
    )


def test_a_dispute_is_never_resolved_by_the_disputing_reviewer_alone(world, ledger):
    """Reviewer's P1: the band used to be derived from the LATEST prior
    decisive event only, so an expert could dispute a colleague's approval
    and then "concur" with themselves by submitting the same review twice.
    A disagreement is resolved only when DISPUTE_RESOLUTION_QUORUM DISTINCT
    experts assert the prevailing verdict; a reviewer repeating their own
    verdict is refused outright and nothing is written."""
    graph, _after, _cat = world
    c = _find(ledger, "xx.math.g1.count-100", "zz.math.y2.count-100")
    first = _review(ledger, c, REVIEWER_A, "approve", T1, graph, relation="equivalent", **ALL_DIFFS)
    second = _review(ledger, first, REVIEWER_B, "approve", T2, graph, relation="broader")
    assert second.confidence_band == "reviewed_disputed" and not second.learner_facing_eligible
    assert second.reviewer_disagreement and not second.dispute_resolved
    size = len(ledger)
    # B "concurs" with B — refused, with the rule and the reviewer named.
    with pytest.raises(CrosswalkReviewError, match="cannot concur with their own verdict") as info:
        _review(ledger, second, REVIEWER_B, "approve", T3, graph, relation="broader")
    assert REVIEWER_B in str(info.value) and "approve/broader" in str(info.value)
    assert f"{DISPUTE_RESOLUTION_QUORUM} distinct reviewers" in str(info.value)
    # A re-asserting `equivalent` over B's objection is the same refusal:
    # one expert never out-votes another by repeating themselves.
    with pytest.raises(CrosswalkReviewError, match="cannot concur with their own verdict"):
        _review(ledger, second, REVIEWER_A, "approve", T3, graph, relation="equivalent")
    assert len(ledger) == size
    assert ledger.get(second.crosswalk_id).superseded_by_crosswalk_id is None
    assert ledger.learner_facing(graph, as_of=AS_OF) == []
    # A third, DISTINCT expert concurring with B resolves it: B's verdict
    # prevails with two distinct supporters and A's dissent stays on record.
    third = _review(ledger, second, "reviewer-c", "approve", T3, graph, relation="broader")
    assert third.confidence_band == "reviewed_confirmed" and third.learner_facing_eligible
    assert third.reviewer_disagreement and third.dispute_resolved
    assert {e.reviewer for e in third.decisive_events() if e.relation_asserted == "broader"} == {
        REVIEWER_B,
        "reviewer-c",
    }
    assert [r.crosswalk_id for r in ledger.learner_facing(graph, as_of=AS_OF)] == [
        third.crosswalk_id
    ]
    # A rejection always removes the mapping from learner-facing planning
    # (fail closed) — but the rejecting expert cannot re-assert their own
    # rejection, a prior supporter cannot repeat theirs, and re-approval over
    # the rejection needs two distinct experts behind it.
    fourth = _review(ledger, third, REVIEWER_A, "reject", T3, graph)
    assert fourth.status == "reviewed_rejected" and not fourth.learner_facing_eligible
    with pytest.raises(CrosswalkReviewError, match="cannot concur"):
        _review(ledger, fourth, REVIEWER_A, "reject", T3, graph)
    with pytest.raises(CrosswalkReviewError, match="cannot concur"):
        _review(ledger, fourth, REVIEWER_B, "approve", T3, graph, relation="broader")
    fifth = _review(ledger, fourth, "reviewer-d", "approve", T3, graph, relation="broader")
    assert fifth.confidence_band == "reviewed_confirmed" and fifth.learner_facing_eligible
    assert [e.verdict for e in fifth.review_events] == [
        "approve",
        "approve",
        "approve",
        "reject",
        "approve",
    ]
    # A reviewer changing their OWN mind is a disagreement too (the wire
    # projection `reviewerDisagreement` already says so): disputed until a
    # colleague concurs with the new verdict.
    other = _find(ledger, "xx.math.g1.place-value", "zz.math.y2.place-value")
    mind1 = _review(
        ledger, other, REVIEWER_A, "approve", T1, graph, relation="narrower", **ALL_DIFFS
    )
    mind2 = _review(ledger, mind1, REVIEWER_A, "approve", T2, graph, relation="equivalent")
    assert mind2.confidence_band == "reviewed_disputed" and not mind2.learner_facing_eligible


def test_validate_refuses_a_self_concurred_resolution(world, ledger):
    """The band rule is a stored-row invariant, not only a review-time
    check: a row claiming `reviewed_confirmed` / `reviewed_qualified` over a
    disagreement its events do not resolve (or `reviewed_disputed` over one
    they do) is refused by `validate_record`, hence by the ledger and by the
    store on every backend."""
    graph, _after, _cat = world
    c = _find(ledger, "xx.math.g1.count-100", "zz.math.y2.count-100")
    first = _review(ledger, c, REVIEWER_A, "approve", T1, graph, relation="equivalent", **ALL_DIFFS)
    second = _review(ledger, first, REVIEWER_B, "approve", T2, graph, relation="broader")
    ev_a, ev_b = second.review_events
    issue = (
        f"reviewed_approved:disputed-verdict-needs-{DISPUTE_RESOLUTION_QUORUM}-distinct-reviewers"
    )
    # (a) the same two events with the band flipped to confirmed;
    assert issue in validate_record(replace(second, confidence_band="reviewed_confirmed"), graph)
    # (b) a third event by the SAME reviewer (the old loophole) with confirmed;
    self_concur = replace(
        second,
        review_events=(ev_a, ev_b, replace(ev_b, reviewed_at_utc=T3)),
        confidence_band="reviewed_qualified",
    )
    assert issue in validate_record(self_concur, graph)
    with pytest.raises(CrosswalkError, match=issue):
        CrosswalkLedger().add(self_concur)
    # (c) a genuinely resolved record cannot pretend to be disputed either.
    third = _review(ledger, second, "reviewer-c", "approve", T3, graph, relation="broader")
    assert validate_record(third, graph) == []
    assert "reviewed_approved:band-disputed-without-disagreement" in validate_record(
        replace(third, confidence_band="reviewed_disputed"), graph
    )
    # (d) the rows rebuild only when the invariant holds: a tampered wire row
    #     (id/digest honestly recomputed) is refused by the ledger rebuild.
    tampered = self_concur.to_dict()
    with pytest.raises(CrosswalkError, match=issue):
        ledger_from_records([c.to_dict(), first.to_dict(), tampered])


def test_review_refuses_an_edition_that_is_no_longer_current(world, ledger):
    """An un-applied version impact is not a loophole: once the graph says an
    edition is superseded (or expired on the review date), a curriculum
    expert cannot approve, reject or abstain on a record pinned to it — the
    impact must be applied and candidates regenerated under the current
    editions. Nothing is ever recorded against a dead edition."""
    graph_before, graph_after, _cat = world
    c = _find(ledger, "xx.math.g1.count-100", "zz.math.y2.count-100")
    for verdict, extra in (
        ("approve", {"relation": "equivalent", **ALL_DIFFS}),
        ("reject", {}),
        ("abstain", {}),
    ):
        with pytest.raises(CrosswalkReviewError, match="apply the version impact") as info:
            ledger.review(
                c.crosswalk_id,
                reviewer=REVIEWER_A,
                reviewer_role=ROLE,
                verdict=verdict,
                rationale="x",
                reviewed_at_utc=T1,
                graph=graph_after,
                **extra,
            )
        assert "superseded by xx-moe:2027" in str(info.value)
    assert ledger.get(c.crosswalk_id).superseded_by_crosswalk_id is None
    assert ledger.get(c.crosswalk_id).review_events == ()
    # Expiry is judged on the review date: a review dated after `effectiveTo`
    # is refused, one dated while the edition was current is accepted.
    raw = synthetic_graph(False)
    raw["authorities"][0]["editions"][0]["effectiveTo"] = "2026-06-30"
    expiring = parse_graph(raw)
    with pytest.raises(CrosswalkReviewError, match="ceased to be effective"):
        ledger.review(
            c.crosswalk_id,
            reviewer=REVIEWER_A,
            reviewer_role=ROLE,
            verdict="approve",
            relation="equivalent",
            rationale="x",
            reviewed_at_utc=T1,  # 2026-09-01 — after the edition expired
            graph=expiring,
            **ALL_DIFFS,
        )
    dated = ledger.review(
        c.crosswalk_id,
        reviewer=REVIEWER_A,
        reviewer_role=ROLE,
        verdict="approve",
        relation="equivalent",
        rationale="reviewed while the edition was current",
        reviewed_at_utc="2026-06-01T10:00:00Z",
        graph=expiring,
        as_of=date(2026, 6, 1),
        **ALL_DIFFS,
    )
    assert dated.status == "reviewed_approved"
    # ...and the same record under the current graph reviews normally.
    other = _find(ledger, "xx.math.g1.place-value", "zz.math.y2.place-value")
    ok = ledger.review(
        other.crosswalk_id,
        reviewer=REVIEWER_A,
        reviewer_role=ROLE,
        verdict="approve",
        relation="narrower",
        rationale="x",
        reviewed_at_utc=T1,
        graph=graph_before,
        **{**ALL_DIFFS, "depth": "ZZ partitions to 100"},
    )
    assert ok.status == "reviewed_approved"


def test_an_abstention_records_no_assessment(world, ledger):
    """`abstain` appends the abstention and nothing else: a relation, a
    difference statement or a translation verdict offered with it is
    refused, so an abstaining (non-decisive) reviewer can never rewrite the
    recorded differences of an approved, learner-facing mapping."""
    graph, _after, _cat = world
    c = _find(ledger, "xx.math.g1.count-100", "zz.math.y2.count-100")
    approved = ledger.review(
        c.crosswalk_id,
        reviewer=REVIEWER_A,
        reviewer_role=ROLE,
        verdict="approve",
        relation="equivalent",
        rationale="same",
        reviewed_at_utc=T1,
        graph=graph,
        **ALL_DIFFS,
    )
    assert approved.learner_facing_eligible and approved.differences.depth == NO_DIFFERENCE
    for offered in (
        {"depth": "ZZ goes deeper"},
        {"sequence": "a year earlier"},
        {"terminology": "x"},
        {"jurisdiction_specific": "x"},
        {"relation": "broader"},
        {"translation_verified": False},
    ):
        with pytest.raises(CrosswalkReviewError, match="abstention records no assessment"):
            ledger.review(
                approved.crosswalk_id,
                reviewer=REVIEWER_B,
                reviewer_role=ROLE,
                verdict="abstain",
                rationale="not my phase",
                reviewed_at_utc=T2,
                graph=graph,
                **offered,
            )
    assert ledger.get(approved.crosswalk_id).superseded_by_crosswalk_id is None
    abstained = ledger.review(
        approved.crosswalk_id,
        reviewer=REVIEWER_B,
        reviewer_role=ROLE,
        verdict="abstain",
        rationale="not my phase",
        reviewed_at_utc=T2,
        graph=graph,
    )
    assert abstained.status == "reviewed_approved" and abstained.relation == "equivalent"
    assert abstained.confidence_band == approved.confidence_band
    assert abstained.differences == approved.differences
    assert abstained.learner_facing_eligible is True and abstained.abstentions == 1
    assert abstained.review == approved.review  # the decisive review is unchanged
    # On a candidate the abstention keeps it a candidate, still unassessed.
    other = _find(ledger, "xx.math.g1.place-value", "zz.math.y2.place-value")
    kept = ledger.review(
        other.crosswalk_id,
        reviewer=REVIEWER_B,
        reviewer_role=ROLE,
        verdict="abstain",
        rationale="not my phase",
        reviewed_at_utc=T2,
        graph=graph,
    )
    assert kept.status == "candidate" and kept.relation == "needs_review"
    assert kept.differences == other.differences and kept.abstentions == 1


# ── Immutable, versioned, content-addressed ───────────────────────────


def test_records_are_immutable_and_content_addressed(world, ledger):
    graph, _after, _cat = world
    c = ledger.current()[0]
    assert c.crosswalk_id == "cw-" + c.record_digest[len("sha256:") :][:32]
    same, created = ledger.add(c, graph)
    assert created is False and same is ledger.get(c.crosswalk_id)
    n = len(ledger)
    reviewed = ledger.review(
        c.crosswalk_id,
        reviewer=REVIEWER_A,
        reviewer_role=ROLE,
        verdict="abstain",
        rationale="later",
        reviewed_at_utc=T1,
        graph=graph,
    )
    assert len(ledger) == n + 1 and reviewed.record_version == c.record_version + 1
    # The predecessor's stored content is untouched; only the derived link appears.
    old = ledger.get(c.crosswalk_id)
    assert old.record_digest == c.record_digest and old.stored_payload() == c.stored_payload()
    assert old.superseded_by_crosswalk_id == reviewed.crosswalk_id
    # A second successor of the same predecessor is a conflict — through
    # review (the predecessor is superseded) and through a raw add.
    with pytest.raises(CrosswalkConflictError, match="superseded by"):
        ledger.review(
            c.crosswalk_id,
            reviewer=REVIEWER_B,
            reviewer_role=ROLE,
            verdict="abstain",
            rationale="me too",
            reviewed_at_utc=T2,
            graph=graph,
        )
    rival = replace(reviewed, generated_at_utc="2026-09-01T20:00:01Z")
    assert rival.crosswalk_id != reviewed.crosswalk_id
    with pytest.raises(CrosswalkConflictError, match="already superseded"):
        ledger.add(rival, graph)
    # A successor naming an unknown predecessor is a conflict.
    orphan = replace(reviewed, supersedes_crosswalk_id="cw-" + "0" * 32, record_version=2)
    with pytest.raises(CrosswalkConflictError, match="unknown record"):
        CrosswalkLedger().add(orphan)
    # Tamper: altering stored content under the stored id / digest is refused.
    wire = reviewed.to_dict()
    tampered = json.loads(json.dumps(wire))
    tampered["relation"] = "equivalent"
    tampered["status"] = "reviewed_approved"
    with pytest.raises(CrosswalkError, match="altered under its id"):
        record_from_dict(tampered)
    smuggled = json.loads(json.dumps(wire))
    smuggled["trainingEligible"] = True
    with pytest.raises(CrosswalkError, match="unknown crosswalk record keys"):
        record_from_dict(smuggled)
    # The chain is readable oldest-first and round-trips through the wire shape.
    assert [r.crosswalk_id for r in ledger.chain(reviewed.crosswalk_id)] == [
        c.crosswalk_id,
        reviewed.crosswalk_id,
    ]
    rebuilt = ledger_from_records([r.to_dict() for r in ledger.records()])
    assert [r.crosswalk_id for r in rebuilt.records()] == [r.crosswalk_id for r in ledger.records()]
    assert rebuilt.get(c.crosswalk_id).superseded_by_crosswalk_id == reviewed.crosswalk_id


# ── Version change ────────────────────────────────────────────────────


def test_version_change_invalidates_mappings_and_downstream_pins(world, ledger):
    graph_before, graph_after, cat = world
    c = _find(ledger, "xx.math.g1.count-100", "zz.math.y2.count-100")
    approved = ledger.review(
        c.crosswalk_id,
        reviewer=REVIEWER_A,
        reviewer_role=ROLE,
        verdict="approve",
        relation="equivalent",
        rationale="same",
        reviewed_at_utc=T1,
        graph=graph_before,
        **ALL_DIFFS,
    )
    assert [r.crosswalk_id for r in ledger.learner_facing(graph_before, as_of=AS_OF)] == [
        approved.crosswalk_id
    ]
    # The successor edition exists: the mapping vanishes from learner-facing
    # reads BEFORE any stale row is written — nothing is carried forward silently.
    assert ledger.learner_facing(graph_after, as_of=AS_OF_AFTER) == []
    assert ledger.get(approved.crosswalk_id).status == "reviewed_approved"
    affected = ledger.stale_scan(graph_after, as_of=AS_OF_AFTER)
    assert approved.crosswalk_id in {r.crosswalk_id for r, _ in affected}
    reasons = {reason.kind for _r, reason in affected}
    assert reasons == {"source_edition_superseded"}
    impact = invalidated_pins(
        ledger, graph_after, cat, as_of=AS_OF_AFTER, authority_version_id="xx-moe:2014"
    )
    kinds = {(p["kind"], p.get("id") or p.get("crosswalkId")) for p in impact["invalidatedPins"]}
    assert ("authority_pin", "district:xx-d1:xx-moe:") in kinds
    assert ("content_pack", "xx-math-2014") in kinds
    assert ("crosswalk", approved.crosswalk_id) in kinds
    assert impact["affectedEditions"] == ["xx-moe:2014"]
    # The unaffected edition reports nothing.
    quiet = invalidated_pins(
        ledger, graph_after, cat, as_of=AS_OF_AFTER, authority_version_id="zz-moe:2016"
    )
    assert quiet["affectedCrosswalks"] == 0 and quiet["invalidatedPins"] == []
    stale = ledger.mark_stale(graph_after, as_of=AS_OF_AFTER)
    assert len(stale) == len(affected) and all(r.status == "stale_needs_review" for r in stale)
    mine = next(r for r in stale if r.supersedes_crosswalk_id == approved.crosswalk_id)
    assert mine.stale_reason.superseded_by_version_id == "xx-moe:2027"
    assert mine.learner_facing_eligible is False and mine.relation == "equivalent"
    assert mine.review_events == approved.review_events  # history carried
    assert mine.graph_version == graph_after.graph_version
    # Idempotent: applying again writes nothing.
    assert ledger.mark_stale(graph_after, as_of=AS_OF_AFTER) == []
    # A stale record is never reviewed in place.
    with pytest.raises(CrosswalkReviewError, match="regenerate"):
        ledger.review(
            mine.crosswalk_id,
            reviewer=REVIEWER_A,
            reviewer_role=ROLE,
            verdict="approve",
            relation="equivalent",
            rationale="x",
            reviewed_at_utc=T2,
            graph=graph_after,
            **ALL_DIFFS,
        )
    # Generating candidates for the superseded edition is refused up front,
    # and a regenerated candidate never duplicates a lineage in review.
    from curriculum_svc.crosswalk_candidates import EditionNotCurrentError

    with pytest.raises(EditionNotCurrentError, match="superseded by xx-moe:2027"):
        generate_candidates(
            cat,
            graph_after,
            "xx-moe:2014",
            "zz-moe:2016",
            generated_by=GENERATOR,
            generated_at_utc=T2,
        )
    with pytest.raises(EditionNotCurrentError):
        propose_candidate(
            cat,
            graph_after,
            "zz-moe:2016",
            "zz.math.y2.count-100",
            "xx-moe:2014",
            "xx.math.g1.count-100",
            proposed_by=REVIEWER_B,
            proposed_at_utc=T2,
            rationale="x",
        )
    rerun = generate_candidates(
        cat,
        graph_before,
        "xx-moe:2014",
        "zz-moe:2016",
        generated_by=GENERATOR,
        generated_at_utc=T3,
    )
    fresh = next(r for r in rerun.candidates if r.lineage_id == approved.lineage_id)
    assert fresh.crosswalk_id != c.crosswalk_id  # different generatedAtUtc
    kept, created = ledger.add_candidate(fresh, graph_before)
    assert created is False and kept.status == "stale_needs_review"
    with pytest.raises(CrosswalkError, match="first-version candidates only"):
        ledger.add_candidate(approved, graph_before)
    # Expiry (effectiveTo passed) without a successor is also a change.
    raw = synthetic_graph(False)
    raw["authorities"][0]["editions"][0]["effectiveTo"] = "2026-01-01"
    expired = parse_graph(raw)
    fresh = CrosswalkLedger([c])
    assert [reason.kind for _r, reason in fresh.stale_scan(expired, as_of=AS_OF)] == [
        "source_edition_expired"
    ]
    # An edition missing from the graph altogether is fail-closed as well.
    gone = parse_graph(
        {
            **synthetic_graph(False),
            "authorities": synthetic_graph(False)["authorities"][1:],
            "countries": synthetic_graph(False)["countries"][1:],
            "frameworkFamilies": synthetic_graph(False)["frameworkFamilies"][1:],
        }
    )
    assert fresh.learner_facing(gone, as_of=AS_OF) == []
    # A manual stale mark needs an edition and a reason, and marks only that edition.
    with pytest.raises(CrosswalkError, match="authorityVersionId"):
        CrosswalkLedger([c]).mark_stale(graph_before, as_of=AS_OF, manual_reason="withdrawn")
    manual = CrosswalkLedger([c]).mark_stale(
        graph_before, as_of=AS_OF, authority_version_id="zz-moe:2016", manual_reason="withdrawn"
    )
    assert [r.stale_reason.kind for r in manual] == ["manual"]


# ── Rights separation ─────────────────────────────────────────────────


def test_rights_are_never_widened_by_alignment(world, ledger):
    graph, _after, _cat = world
    for r in ledger.records():
        wire = r.to_dict()
        keys = _keys(wire)
        assert not any("training" in k for k in keys), keys
        assert not any("eligib" in k and k != "learnerfacingeligible" for k in keys)
        assert wire["rights"]["independence"] == RIGHTS_INDEPENDENCE
        for ref in wire["rights"]["sourceCardDecisionRefs"]:
            assert set(ref) == {"sourceCardId", "sourceCardVersion", "decisionEventId"}
    # A reference-only (or any) carded edition may be mapped: the card is
    # referenced by id; no classification is copied and none is implied.
    c = _find(ledger, "xx.math.g1.count-100", "zz.math.y2.count-100")
    assert {ref.source_card_id for ref in c.rights.source_card_decision_refs} == {
        "xx-moe-2014-maths",
        "zz-moe-2016-maths",
    }
    approved = ledger.review(
        c.crosswalk_id,
        reviewer=REVIEWER_A,
        reviewer_role=ROLE,
        verdict="approve",
        relation="equivalent",
        rationale="same",
        reviewed_at_utc=T1,
        graph=graph,
        **ALL_DIFFS,
    )
    assert approved.rights == c.rights
    # The dataclass has no training attribute to widen.
    assert not any("training" in f.lower() for f in approved.__dataclass_fields__)
    with pytest.raises(CrosswalkError, match="unknown rights keys"):
        record_from_dict(
            {
                **approved.to_dict(),
                "rights": {**approved.to_dict()["rights"], "modelTrainingUseAllowed": True},
            }
        )
    with pytest.raises(CrosswalkError, match="independence"):
        record_from_dict(
            {
                **approved.to_dict(),
                "rights": {**approved.to_dict()["rights"], "independence": "training_ok"},
            }
        )


# ── Embedding hook ────────────────────────────────────────────────────


class _FakeEmbedding:
    model_version = "fake-embed/0"

    def embed(self, texts):
        return [[1.0, 0.0] for _ in texts]


def test_embedding_hook_is_disabled_until_a_model_is_approved(world, monkeypatch):
    graph, _after, cat = world
    status = embedding_hook_status()
    assert status.enabled is False and status.approved_models == ()
    assert "HOLD" in status.reason
    assert crosswalk_candidates.APPROVED_EMBEDDING_MODELS == ()
    with pytest.raises(EmbeddingModelNotApprovedError):
        generate_candidates(
            cat,
            graph,
            "xx-moe:2014",
            "zz-moe:2016",
            generated_by=GENERATOR,
            generated_at_utc=T0,
            embedding=_FakeEmbedding(),
        )
    # With an approved model the hook is real: a semantic component appears
    # and the model version is recorded — and the output is STILL a candidate.
    monkeypatch.setattr(crosswalk_candidates, "APPROVED_EMBEDDING_MODELS", ("fake-embed/0",))
    run = generate_candidates(
        cat,
        graph,
        "xx-moe:2014",
        "zz-moe:2016",
        generated_by=GENERATOR,
        generated_at_utc=T0,
        embedding=_FakeEmbedding(),
    )
    assert run.embedding.enabled is True and run.embedding.model_version == "fake-embed/0"
    for c in run.candidates:
        assert c.model_version == "fake-embed/0"
        assert dict(c.candidate_score.components)["semantic"] == 1.0
        assert c.status == "candidate" and c.relation == "needs_review"
    # A different, unapproved model is still refused.
    other = _FakeEmbedding()
    other.model_version = "fake-embed/1"
    with pytest.raises(EmbeddingModelNotApprovedError):
        generate_candidates(
            cat,
            graph,
            "xx-moe:2014",
            "zz-moe:2016",
            generated_by=GENERATOR,
            generated_at_utc=T0,
            embedding=other,
        )


# ── Coverage provider (CC-12 hook) ────────────────────────────────────


def test_coverage_crosswalked_counts_only_learner_facing_mappings(world, ledger):
    graph, _after, cat = world
    before = authority_coverage(
        cat,
        "xx-moe",
        graph,
        CoverageProviders(crosswalked=crosswalked_count_provider(ledger, graph, as_of=AS_OF)),
    )
    assert before["totals"]["crosswalked"] == 0  # candidates count for nothing
    c = _find(ledger, "xx.math.g1.count-100", "zz.math.y2.count-100")
    ledger.review(
        c.crosswalk_id,
        reviewer=REVIEWER_A,
        reviewer_role=ROLE,
        verdict="approve",
        relation="equivalent",
        rationale="same",
        reviewed_at_utc=T1,
        graph=graph,
        **ALL_DIFFS,
    )
    after = authority_coverage(
        cat,
        "xx-moe",
        graph,
        CoverageProviders(crosswalked=crosswalked_count_provider(ledger, graph, as_of=AS_OF)),
    )
    assert after["totals"]["crosswalked"] == 1
    cell = next(x for x in after["cells"] if x["gradeBand"] == "1")
    assert cell["counts"]["crosswalked"] == 1
    # The target authority's cell counts the same mapping once, from its side.
    zz = authority_coverage(
        cat,
        "zz-moe",
        graph,
        CoverageProviders(crosswalked=crosswalked_count_provider(ledger, graph, as_of=AS_OF)),
    )
    assert zz["totals"]["crosswalked"] == 1


# ── Validation matrix ─────────────────────────────────────────────────


@pytest.mark.parametrize(
    ("mutation", "issue"),
    [
        ({"relation": "kinda"}, "relation:not-in-enum"),
        ({"status": "approved"}, "status:not-in-enum"),
        ({"confidence_band": "high"}, "confidenceBand:not-in-enum"),
        ({"generated_by": ""}, "generatedBy:required"),
        ({"record_version": 2}, "recordVersion:must-agree-with-supersedesCrosswalkId"),
        ({"algorithm_version": ""}, "algorithmVersion:required"),
    ],
)
def test_validate_refuses_every_invariant_breach(world, ledger, mutation, issue):
    graph, _after, _cat = world
    bad = replace(ledger.current()[0], **mutation)
    assert any(i.startswith(issue) for i in validate_record(bad, graph)), validate_record(
        bad, graph
    )


def test_validate_refuses_self_mapping_and_unknown_editions(world, ledger):
    graph, _after, _cat = world
    c = ledger.current()[0]
    assert "source:equals-target" in validate_record(replace(c, target=c.source))
    foreign = replace(c, target=replace(c.target, authority_version_id="zz-moe:2099"))
    assert any(
        i.startswith("target:unknown-authority-version") for i in validate_record(foreign, graph)
    )
    wrong_owner = replace(c, target=replace(c.target, authority_id="yy-men"))
    assert any("authorityVersionId" in i for i in validate_record(wrong_owner, graph))
    assert isinstance(AS_OF, date)
