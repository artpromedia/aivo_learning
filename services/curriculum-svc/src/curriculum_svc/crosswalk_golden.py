"""
Golden crosswalk cases (CC-26) — one deterministic scenario, replayed by
the Python suite and validated by the TypeScript contract suite.

The scenario runs the REAL domain code over a synthetic authority graph
and catalogue (no production standards, no learner data) and records every
wire-shaped record it produces, in order:

* candidate generation between an English edition (``xx-moe:2014``), a
  second English edition on a different grade scheme (``zz-moe:2016``) and a
  multilingual French edition (``yy-men:2020``);
* a *false friend* (same label, different concept) that a reviewer rejects;
* a *same label / different depth* pair approved as ``narrower`` with the
  depth difference stated;
* a *one-to-many* mapping (one source, two approved targets, two relations);
* reviewer *disagreement* (``equivalent`` vs ``broader``) recorded as
  ``reviewed_disputed`` until a DIFFERENT expert concurs (the disputing
  reviewer repeating themselves is a recorded refusal), and an *abstention*;
* *translation uncertainty*: the French pair cannot be approved until the
  reviewer verifies the translation;
* a *version change*: a successor edition supersedes ``xx-moe:2014``; the
  learner-facing read drops the affected mappings immediately, the impact
  analysis names the downstream pins, the stale rows are written, and a
  stale record refuses in-place review.

``python -m curriculum_svc.crosswalk_golden`` rewrites
``data/crosswalk_golden_cases.json``; ``--check`` verifies the committed
file is byte-identical to a fresh build (a CI gate, mirrored by
``tests/test_crosswalks_golden.py``).
"""

from __future__ import annotations

import copy
import json
import sys
from datetime import date
from importlib import resources
from pathlib import Path
from typing import Any

from curriculum_svc.authority_graph import AuthorityGraph, parse_graph
from curriculum_svc.catalogue import Catalogue, load_catalogue_from_dict
from curriculum_svc.crosswalk_candidates import ALGORITHM_VERSION, generate_candidates
from curriculum_svc.crosswalks import (
    CROSSWALK_SCHEMA_VERSION,
    NO_DIFFERENCE,
    CrosswalkLedger,
    CrosswalkReviewError,
    invalidated_pins,
)

GOLDEN_ARTIFACT = "crosswalk_golden_cases.json"

GENERATOR = "svc:candidate-generator"
REVIEWER_A = "reviewer-a"
REVIEWER_B = "reviewer-b"
ROLE = "curriculum_expert"
T0 = "2026-09-01T20:00:00Z"
T1 = "2026-09-01T20:05:00Z"
T2 = "2026-09-01T20:10:00Z"
T3 = "2026-09-01T20:15:00Z"
T4 = "2026-09-01T20:20:00Z"
AS_OF = date(2026, 9, 1)
AS_OF_AFTER = date(2027, 10, 1)


def synthetic_graph(with_successor: bool) -> dict[str, Any]:
    """Three synthetic authorities. ``with_successor`` adds ``xx-moe:2027``
    superseding ``xx-moe:2014`` — a new row; the 2014 row is closed by its
    ``effectiveTo`` only."""
    xx_editions: list[dict[str, Any]] = [
        {
            "versionId": "xx-moe:2014",
            "edition": "2014",
            "effectiveFrom": "2014-09-01",
            "effectiveTo": "2027-09-01" if with_successor else None,
            "supersedesVersionId": None,
            "languages": ["en-XX"],
            "gradeSchemeId": "US-K12",
            "sourceCardIds": ["xx-moe-2014-maths"],
            "evidence": "synthetic",
        }
    ]
    if with_successor:
        xx_editions.append(
            {
                "versionId": "xx-moe:2027",
                "edition": "2027",
                "effectiveFrom": "2027-09-01",
                "effectiveTo": None,
                "supersedesVersionId": "xx-moe:2014",
                "languages": ["en-XX"],
                "gradeSchemeId": "US-K12",
                "sourceCardIds": [],
                "evidence": "synthetic",
            }
        )
    return {
        "schemaVersion": 1,
        "graphVersion": "cag-crosswalkgold01" if with_successor else "cag-crosswalkgold00",
        "generatedAt": "2026-09-01T00:00:00Z",
        "countries": [
            {"code": "XX", "name": "Testland", "defaultAuthorityId": "xx-moe"},
            {"code": "ZZ", "name": "Otherland", "defaultAuthorityId": "zz-moe"},
            {"code": "YY", "name": "Francoland", "defaultAuthorityId": "yy-men"},
        ],
        "subdivisions": [],
        "frameworkFamilies": [
            {
                "familyId": "xx-nc",
                "displayName": "Testland National Curriculum",
                "legacyFrameworkCode": "XX-NC",
                "ownerAuthorityId": "xx-moe",
            },
            {
                "familyId": "zz-nc",
                "displayName": "Otherland National Curriculum",
                "legacyFrameworkCode": "ZZ-NC",
                "ownerAuthorityId": "zz-moe",
            },
            {
                "familyId": "yy-prog",
                "displayName": "Programmes de Francoland",
                "legacyFrameworkCode": "YY-PROG",
                "ownerAuthorityId": "yy-men",
            },
        ],
        "authorities": [
            {
                "authorityId": "xx-moe",
                "displayName": "Testland Ministry of Education",
                "authorityType": "national",
                "jurisdictionPath": ["XX"],
                "parentAuthorityId": None,
                "frameworkFamilyId": "xx-nc",
                "frameworkFamilyName": "Testland National Curriculum",
                "legacyFrameworkCode": "XX-NC",
                "languages": ["en-XX"],
                "gradeSchemeId": "US-K12",
                "subjects": ["math"],
                "subjectsEvidence": "synthetic golden scenario",
                "editions": xx_editions,
                "syncSourceIds": [],
                "sourceCardIds": [],
                "notes": "synthetic",
                "selectable": True,
            },
            {
                "authorityId": "zz-moe",
                "displayName": "Otherland Ministry of Education",
                "authorityType": "national",
                "jurisdictionPath": ["ZZ"],
                "parentAuthorityId": None,
                "frameworkFamilyId": "zz-nc",
                "frameworkFamilyName": "Otherland National Curriculum",
                "legacyFrameworkCode": "ZZ-NC",
                "languages": ["en-ZZ"],
                "gradeSchemeId": "GB-KS",
                "subjects": ["math"],
                "subjectsEvidence": "synthetic golden scenario",
                "editions": [
                    {
                        "versionId": "zz-moe:2016",
                        "edition": "2016",
                        "effectiveFrom": "2016-09-01",
                        "effectiveTo": None,
                        "supersedesVersionId": None,
                        "languages": ["en-ZZ"],
                        "gradeSchemeId": "GB-KS",
                        "sourceCardIds": ["zz-moe-2016-maths"],
                        "evidence": "synthetic",
                    }
                ],
                "syncSourceIds": [],
                "sourceCardIds": [],
                "notes": "synthetic",
                "selectable": True,
            },
            {
                "authorityId": "yy-men",
                "displayName": "Ministère de l'Éducation de Francoland",
                "authorityType": "national",
                "jurisdictionPath": ["YY"],
                "parentAuthorityId": None,
                "frameworkFamilyId": "yy-prog",
                "frameworkFamilyName": "Programmes de Francoland",
                "legacyFrameworkCode": "YY-PROG",
                "languages": ["fr-YY", "en-YY"],
                "gradeSchemeId": "US-K12",
                "subjects": ["math"],
                "subjectsEvidence": "synthetic golden scenario",
                "editions": [
                    {
                        "versionId": "yy-men:2020",
                        "edition": "2020",
                        "effectiveFrom": "2020-09-01",
                        "effectiveTo": None,
                        "supersedesVersionId": None,
                        "languages": ["fr-YY", "en-YY"],
                        "gradeSchemeId": "US-K12",
                        "sourceCardIds": [],
                        "evidence": "synthetic",
                    }
                ],
                "syncSourceIds": [],
                "sourceCardIds": [],
                "notes": "synthetic",
                "selectable": True,
            },
        ],
        "aliases": [],
        "unmappedGradeSchemeIds": [],
    }


def _skill(
    sid: str,
    label: str,
    summary: str,
    grade: str,
    bands: list[str],
    source: str,
    prerequisites: list[str] | None = None,
) -> dict[str, Any]:
    return {
        "id": sid,
        "subject": "math",
        "gradeBand": grade,
        "normalizedGradeBands": bands,
        "label": label,
        "summary": summary,
        "prerequisites": prerequisites or [],
        "source": source,
    }


def synthetic_catalogue_raw() -> dict[str, Any]:
    """Synthetic standards chosen to exercise the test categories. Nothing
    here is a real published standard."""
    return {
        "schemaVersion": 2,
        "generatedAt": "2026-09-01T00:00:00Z",
        "curriculumVersion": "cv-0123456789abcdef",
        "districts": [
            {
                "id": "xx-d1",
                "name": "Testland District 1",
                "state": "",
                "country": "XX",
                "region": None,
                "zipCodes": [],
            },
            {
                "id": "zz-d1",
                "name": "Otherland District 1",
                "state": "",
                "country": "ZZ",
                "region": None,
                "zipCodes": [],
            },
            {
                "id": "yy-d1",
                "name": "Francoland District 1",
                "state": "",
                "country": "YY",
                "region": None,
                "zipCodes": [],
            },
        ],
        "skills": [
            _skill(
                "xx.math.g1.count-100",
                "Count to 100",
                "Count to 100 by ones and by tens starting from any number.",
                "Grade 1",
                ["1"],
                "XX NC Mathematics Grade 1 — Strand: Number and counting",
            ),
            _skill(
                "xx.math.g1.place-value",
                "Place value: tens and ones",
                "Represent two-digit numbers as tens and ones.",
                "Grade 1",
                ["1"],
                "XX NC Mathematics Grade 1 — Strand: Number and place value",
                ["xx.math.g1.count-100"],
            ),
            _skill(
                "xx.math.g1.fractions-intro",
                "Fractions: halves and quarters",
                "Recognise a half and a quarter of a shape.",
                "Grade 1",
                ["1"],
                "XX NC Mathematics Grade 1 — Strand: Fractions",
            ),
            _skill(
                "xx.math.g3.fractions",
                "Fractions: halves, quarters and thirds",
                "Identify and compare simple fractions 1/2, 1/3 and 1/4 of shapes and sets.",
                "Grade 3",
                ["3"],
                "XX NC Mathematics Grade 3 — Strand: Fractions",
            ),
            _skill(
                "zz.math.y2.count-100",
                "Count to 100",
                "Count to and across 100, forwards and backwards, from any given number.",
                "Year 2",
                ["1"],
                "ZZ NC Mathematics Year 2 — Strand: Number and counting",
            ),
            _skill(
                "zz.math.y2.place-value",
                "Place value: tens and ones",
                "Recognise the place value of each digit in a two-digit number and partition numbers to 100.",
                "Year 2",
                ["1"],
                "ZZ NC Mathematics Year 2 — Strand: Number and place value",
            ),
            _skill(
                "zz.math.y1.place-value-20",
                "Place value within 20",
                "Read, write and represent numbers to 20 as tens and ones.",
                "Year 1",
                ["K"],
                "ZZ NC Mathematics Year 1 — Strand: Number and place value",
            ),
            _skill(
                "zz.math.y1.fractions-half",
                "Recognise a half",
                "Find half of an object, shape or quantity.",
                "Year 1",
                ["K"],
                "ZZ NC Mathematics Year 1 — Strand: Fractions",
            ),
            _skill(
                "zz.math.y4.fractions",
                "Fractions: halves, quarters and thirds",
                "Add and subtract fractions with the same denominator within one whole; recognise equivalent fractions.",
                "Year 4",
                ["3"],
                "ZZ NC Mathematics Year 4 — Strand: Fractions",
            ),
            _skill(
                "yy.math.cp.compter-100",
                "Compter jusqu'à 100",
                "Dénombrer, constituer et comparer des collections jusqu'à 100.",
                "CP",
                ["1"],
                "YY Programmes Mathématiques CP — Strand: Nombres et calculs",
            ),
        ],
        "contentPacks": [
            {
                "id": "xx-math-2014",
                "title": "Testland Mathematics (2014)",
                "subject": "math",
                "gradeBand": "K-12",
                "normalizedGradeBands": ["1", "3"],
                "frameworkCode": "XX-NC",
                "districtIds": ["xx-d1"],
                "skillIds": [
                    "xx.math.g1.count-100",
                    "xx.math.g1.place-value",
                    "xx.math.g1.fractions-intro",
                    "xx.math.g3.fractions",
                ],
                "authorityVersionId": "xx-moe:2014",
            },
            {
                "id": "zz-math-2016",
                "title": "Otherland Mathematics (2016)",
                "subject": "math",
                "gradeBand": "K-12",
                "normalizedGradeBands": ["K", "1", "3"],
                "frameworkCode": "ZZ-NC",
                "districtIds": ["zz-d1"],
                "skillIds": [
                    "zz.math.y2.count-100",
                    "zz.math.y2.place-value",
                    "zz.math.y1.place-value-20",
                    "zz.math.y1.fractions-half",
                    "zz.math.y4.fractions",
                ],
            },
            {
                "id": "yy-math-2020",
                "title": "Mathématiques de Francoland (2020)",
                "subject": "math",
                "gradeBand": "K-12",
                "normalizedGradeBands": ["1"],
                "frameworkCode": "YY-PROG",
                "districtIds": ["yy-d1"],
                "skillIds": ["yy.math.cp.compter-100"],
            },
        ],
        "authorityPins": [
            {
                "scopeType": "district",
                "scopeId": "xx-d1",
                "authorityId": "xx-moe",
                "authorityVersionId": "xx-moe:2014",
                "assignedBy": "golden",
            }
        ],
    }


def _find(ledger: CrosswalkLedger, source_id: str, target_id: str):
    for r in ledger.current():
        if r.source.standard_id == source_id and r.target.standard_id == target_id:
            return r
    raise LookupError(f"no current record {source_id} -> {target_id}")


def build_golden() -> dict[str, Any]:
    graph_before: AuthorityGraph = parse_graph(synthetic_graph(False))
    graph_after: AuthorityGraph = parse_graph(synthetic_graph(True))
    catalogue: Catalogue = load_catalogue_from_dict(copy.deepcopy(synthetic_catalogue_raw()))
    ledger = CrosswalkLedger()
    steps: list[dict[str, Any]] = []
    refusals: list[dict[str, Any]] = []

    run_zz = generate_candidates(
        catalogue,
        graph_before,
        "xx-moe:2014",
        "zz-moe:2016",
        generated_by=GENERATOR,
        generated_at_utc=T0,
        max_per_standard=3,
    )
    run_yy = generate_candidates(
        catalogue,
        graph_before,
        "xx-moe:2014",
        "yy-men:2020",
        generated_by=GENERATOR,
        generated_at_utc=T0,
        max_per_standard=3,
    )
    for run in (run_zz, run_yy):
        for c in run.candidates:
            ledger.add(c, graph_before)
        steps.append(
            {
                "step": "generate_candidates",
                "source": run.source_version_id,
                "target": run.target_version_id,
                "candidates": [c.crosswalk_id for c in run.candidates],
                "embeddingHook": run.embedding.to_dict(),
                "skippedNoSignal": run.skipped_no_signal,
                "skippedBelowThreshold": run.skipped_below_threshold,
            }
        )

    def review(record, reviewer, verdict, at, **kw):
        new = ledger.review(
            record.crosswalk_id,
            reviewer=reviewer,
            reviewer_role=ROLE,
            verdict=verdict,
            reviewed_at_utc=at,
            graph=graph_before,
            **kw,
        )
        steps.append(
            {
                "step": "review",
                "of": record.crosswalk_id,
                "by": reviewer,
                "verdict": verdict,
                "relation": kw.get("relation"),
                "result": new.crosswalk_id,
                "status": new.status,
                "confidenceBand": new.confidence_band,
            }
        )
        return new

    def refused(label: str, fn, *args, **kw):
        try:
            fn(*args, **kw)
        except CrosswalkReviewError as exc:
            refusals.append({"case": label, "error": str(exc)})
            return
        raise AssertionError(f"{label}: expected a refusal")

    # 1. Disagreement, then concurrence: equivalent → broader → broader.
    count = _find(ledger, "xx.math.g1.count-100", "zz.math.y2.count-100")
    count_a = review(
        count,
        REVIEWER_A,
        "approve",
        T1,
        relation="equivalent",
        rationale="Both expect counting to 100 in ones; the ZZ standard adds counting backwards.",
        sequence=NO_DIFFERENCE,
        depth=NO_DIFFERENCE,
        terminology="'count to and across 100' (ZZ) vs 'count to 100 by ones and tens' (XX)",
        jurisdiction_specific=NO_DIFFERENCE,
    )
    count_b = review(
        count_a,
        REVIEWER_B,
        "approve",
        T2,
        relation="broader",
        rationale="Counting backwards across 100 is not required by XX; XX is broader only in tens counting — ZZ is the broader expectation.",
        depth="ZZ requires counting backwards and across 100; XX does not",
    )
    # The disputing reviewer cannot resolve the dispute by repeating
    # themselves: a recorded refusal, nothing written.
    refused(
        "dispute_self_concurrence",
        ledger.review,
        count_b.crosswalk_id,
        reviewer=REVIEWER_B,
        reviewer_role=ROLE,
        verdict="approve",
        relation="broader",
        rationale="I still say broader.",
        reviewed_at_utc=T3,
        graph=graph_before,
    )
    count_c = review(
        count_b,
        REVIEWER_A,
        "approve",
        T3,
        relation="broader",
        rationale="Concur with reviewer-b: ZZ Year 2 is broader than XX Grade 1.",
    )

    # 2. Same label, different depth → narrower, depth stated.
    pv = _find(ledger, "xx.math.g1.place-value", "zz.math.y2.place-value")
    pv_a = review(
        pv,
        REVIEWER_A,
        "approve",
        T1,
        relation="narrower",
        rationale="Same label; ZZ additionally requires partitioning numbers to 100.",
        sequence=NO_DIFFERENCE,
        depth="XX stops at representing two-digit numbers; ZZ requires partitioning to 100",
        terminology=NO_DIFFERENCE,
        jurisdiction_specific=NO_DIFFERENCE,
    )

    # 3. One-to-many: the same source maps to a second target after an abstention.
    pv20 = _find(ledger, "xx.math.g1.place-value", "zz.math.y1.place-value-20")
    pv20_abstain = review(
        pv20,
        REVIEWER_B,
        "abstain",
        T1,
        rationale="Outside my phase expertise (early years); abstaining.",
    )
    pv20_a = review(
        pv20_abstain,
        REVIEWER_A,
        "approve",
        T2,
        relation="broader",
        rationale="XX Grade 1 place value covers numbers to 99; ZZ Year 1 stops at 20.",
        sequence="ZZ teaches this a year earlier (Year 1 ≈ K)",
        depth="ZZ within 20 only",
        terminology=NO_DIFFERENCE,
        jurisdiction_specific=NO_DIFFERENCE,
    )

    # 4. False friend: identical label, different concept → rejected.
    ff = _find(ledger, "xx.math.g3.fractions", "zz.math.y4.fractions")
    ff_r = review(
        ff,
        REVIEWER_A,
        "reject",
        T1,
        rationale="Same label, different concept: XX identifies and compares unit fractions; ZZ adds and subtracts fractions with the same denominator.",
    )

    # 5. Translation uncertainty: refused until verified.
    fr = _find(ledger, "xx.math.g1.count-100", "yy.math.cp.compter-100")
    refused(
        "translation_unverified",
        ledger.review,
        fr.crosswalk_id,
        reviewer=REVIEWER_A,
        reviewer_role=ROLE,
        verdict="approve",
        relation="equivalent",
        rationale="Same counting range.",
        reviewed_at_utc=T1,
        graph=graph_before,
        sequence=NO_DIFFERENCE,
        depth=NO_DIFFERENCE,
        terminology=NO_DIFFERENCE,
        jurisdiction_specific=NO_DIFFERENCE,
    )
    refused(
        "differences_unassessed",
        ledger.review,
        fr.crosswalk_id,
        reviewer=REVIEWER_A,
        reviewer_role=ROLE,
        verdict="approve",
        relation="equivalent",
        rationale="Same counting range.",
        reviewed_at_utc=T1,
        graph=graph_before,
        translation_verified=True,
    )
    refused(
        "reviewer_role_not_authorized",
        ledger.review,
        fr.crosswalk_id,
        reviewer="platform-admin-1",
        reviewer_role="admin",
        verdict="approve",
        relation="equivalent",
        rationale="x",
        reviewed_at_utc=T1,
        graph=graph_before,
    )
    refused(
        "reviewer_is_generator",
        ledger.review,
        fr.crosswalk_id,
        reviewer=GENERATOR,
        reviewer_role=ROLE,
        verdict="approve",
        relation="equivalent",
        rationale="x",
        reviewed_at_utc=T1,
        graph=graph_before,
    )
    fr_a = review(
        fr,
        REVIEWER_A,
        "approve",
        T2,
        relation="equivalent",
        rationale="'Compter jusqu'à 100' — count up to 100; verified against the French programme text.",
        translation_verified=True,
        sequence=NO_DIFFERENCE,
        depth="YY also expects building and comparing collections",
        terminology="French 'dénombrer' covers counting a collection, not counting by tens",
        jurisdiction_specific=NO_DIFFERENCE,
    )

    learner_facing_before = [
        r.crosswalk_id for r in ledger.learner_facing(graph_before, as_of=AS_OF)
    ]
    review_queue = [r.crosswalk_id for r in ledger.review_queue()]

    # 6. Version change: xx-moe:2027 supersedes xx-moe:2014.
    learner_facing_after_graph_change = [
        r.crosswalk_id for r in ledger.learner_facing(graph_after, as_of=AS_OF_AFTER)
    ]
    impact = invalidated_pins(
        ledger, graph_after, catalogue, as_of=AS_OF_AFTER, authority_version_id="xx-moe:2014"
    )
    stale = ledger.mark_stale(graph_after, as_of=AS_OF_AFTER)
    steps.append(
        {
            "step": "mark_stale",
            "graph": graph_after.graph_version,
            "written": [r.crosswalk_id for r in stale],
        }
    )
    refused(
        "stale_record_reviewed_in_place",
        ledger.review,
        stale[0].crosswalk_id,
        reviewer=REVIEWER_A,
        reviewer_role=ROLE,
        verdict="approve",
        relation="equivalent",
        rationale="x",
        reviewed_at_utc=T4,
        graph=graph_after,
    )
    learner_facing_after_apply = [
        r.crosswalk_id for r in ledger.learner_facing(graph_after, as_of=AS_OF_AFTER)
    ]
    impact_after = invalidated_pins(
        ledger, graph_after, catalogue, as_of=AS_OF_AFTER, authority_version_id="xx-moe:2014"
    )

    return {
        "schemaVersion": CROSSWALK_SCHEMA_VERSION,
        "algorithmVersion": ALGORITHM_VERSION,
        "graphVersionBefore": graph_before.graph_version,
        "graphVersionAfter": graph_after.graph_version,
        "curriculumVersion": catalogue.curriculum_version,
        "generator": GENERATOR,
        "reviewers": [REVIEWER_A, REVIEWER_B],
        "reviewerRole": ROLE,
        "steps": steps,
        "refusals": refusals,
        "records": [r.to_dict() for r in ledger.records()],
        "namedRecords": {
            "countEquivalentThenDisputed": count_b.crosswalk_id,
            "countConcurred": count_c.crosswalk_id,
            "sameLabelDifferentDepthNarrower": pv_a.crosswalk_id,
            "oneToManySecondTarget": pv20_a.crosswalk_id,
            "falseFriendRejected": ff_r.crosswalk_id,
            "translationVerifiedEquivalent": fr_a.crosswalk_id,
        },
        "learnerFacingBefore": learner_facing_before,
        "reviewQueueBefore": review_queue,
        "learnerFacingAfterGraphChangeBeforeApply": learner_facing_after_graph_change,
        "impactBeforeApply": impact,
        "staleWritten": [r.crosswalk_id for r in stale],
        "learnerFacingAfterApply": learner_facing_after_apply,
        "impactAfterApply": impact_after,
    }


def render(golden: dict[str, Any]) -> str:
    return json.dumps(golden, indent=1, ensure_ascii=False, sort_keys=False) + "\n"


def artifact_path() -> Path:
    return Path(str(resources.files("curriculum_svc.data").joinpath(GOLDEN_ARTIFACT)))


def bundled_golden() -> dict[str, Any]:
    return json.loads(artifact_path().read_text(encoding="utf-8"))


def main(argv: list[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    text = render(build_golden())
    path = artifact_path()
    if "--check" in args:
        current = path.read_text(encoding="utf-8") if path.exists() else ""
        if current != text:
            print(
                f"STALE: {path} does not match a fresh build; run python -m curriculum_svc.crosswalk_golden"
            )
            return 1
        print(f"✓ {path.name} in sync ({len(json.loads(text)['records'])} records)")
        return 0
    path.write_text(text, encoding="utf-8")
    print(f"wrote {path} ({len(json.loads(text)['records'])} records)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
