"""Contract parity for ``teaching-contract/1``.

The shared golden corpus
(packages/aivo-intelligence-contracts/schemas/golden/teaching-contract.cases.json)
is generated from real output of the TypeScript builder and is the single
reference: every ``cases[].contract`` must be accepted by the Python twin with
both digests recomputed byte for byte; every ``rejectCases[].contract`` must be
rejected with exactly its ``rule``; every ``gradeNormalizations`` row must
normalize identically; and the closed vocabularies the twin restates are
diffed against the ones the corpus carries from TypeScript.

Run with:  python3 -m pytest tests/test_teaching_contract_parity.py -q
"""
from __future__ import annotations

import copy
import json
from pathlib import Path
from typing import Any

import pytest

from ai_svc.contracts import teaching_contract as tc

REPO_ROOT = Path(__file__).resolve().parents[3]
GOLDEN_PATH = (
    REPO_ROOT / "packages" / "aivo-intelligence-contracts" / "schemas" / "golden"
    / "teaching-contract.cases.json"
)
GOLDEN: dict[str, Any] = json.loads(GOLDEN_PATH.read_text())
CASES = GOLDEN["cases"]
REJECT_CASES = GOLDEN["rejectCases"]


def test_corpus_is_for_this_contract_version() -> None:
    assert GOLDEN["contractVersion"] == tc.CONTRACT_VERSION
    assert len(CASES) >= 15 and len(REJECT_CASES) >= 12


@pytest.mark.parametrize("case", CASES, ids=[c["id"] for c in CASES])
def test_accepts_every_case_and_reproduces_both_digests(case: dict[str, Any]) -> None:
    contract = case["contract"]
    assert tc.teaching_contract_issues(contract) == []
    assert contract["digest"] == tc.compute_digest(contract)
    assert contract["supports"]["fingerprint"] == tc.compute_supports_fingerprint(
        contract["supports"]
    )


@pytest.mark.parametrize("case", REJECT_CASES, ids=[c["id"] for c in REJECT_CASES])
def test_rejects_every_reject_case_with_exactly_its_rule(case: dict[str, Any]) -> None:
    codes = sorted({i["code"] for i in tc.teaching_contract_issues(case["contract"])})
    assert codes == [case["rule"]]


@pytest.mark.parametrize(
    "row", GOLDEN["gradeNormalizations"], ids=[repr(r["input"]) for r in GOLDEN["gradeNormalizations"]]
)
def test_normalizes_every_grade_spelling_as_typescript_does(row: dict[str, Any]) -> None:
    assert tc.normalize_exact_grade(row["input"]) == row["exactGrade"]


def test_vocabularies_match_typescript() -> None:
    v = GOLDEN["vocabulary"]
    assert list(tc.EXACT_GRADES) == v["exactGrades"]
    assert list(tc.TEACHING_SUBJECT_SOURCES) == v["subjectSources"]
    assert list(tc.ENROLLED_GRADE_SOURCES) == v["enrolledGradeSources"]
    assert list(tc.TEACHING_OBJECTIVE_KINDS) == v["objectiveKinds"]
    assert list(tc.TEACHING_SCORING_MODES) == v["scoringModes"]
    assert list(tc.TEACHING_SCORING_REASONS) == v["scoringReasons"]
    assert list(tc.TEACHING_PLAN_STATUSES) == v["planStatuses"]
    assert list(tc.TEACHING_SUPPORT_AUTHORITIES) == v["supportAuthorities"]
    assert list(tc.TEACHING_SUPPORT_ENFORCEMENTS) == v["supportEnforcements"]
    assert list(tc.PRIOR_RESPONSE_CLASSES) == v["priorResponseClasses"]
    assert list(tc.COURSE_REVIEW_STATUSES) == v["courseReviewStatuses"]
    assert list(tc.TEACHING_CONTRACT_ISSUE_CODES) == v["issueCodes"]
    assert {k: list(s) for k, s in tc.TUTOR_SUBJECTS.items()} == v["tutorSubjects"]


def test_pre_k_is_never_kindergarten_and_unknown_is_never_a_grade() -> None:
    for spelling in ("PRE_K", "PreK", "preK", "prek", "Pre-K", "pre-k", "PRE-K", "PK", "pre k"):
        assert tc.normalize_exact_grade(spelling) == "PRE_K"
    for unknown in (None, "", "  ", "unknown", "13", "-1", "5.5", True, False, 2.5, [], {}):
        assert tc.normalize_exact_grade(unknown) is None
    assert tc.normalize_exact_grade(3.0) == "3"
    assert tc.operational_band_for_exact_grade("PRE_K") == "K"
    assert tc.operational_band_for_exact_grade("11") == "11"


def test_non_objects_are_rejected_without_raising() -> None:
    for value in (None, 3, "contract", [], {}):
        assert [i["code"] for i in tc.teaching_contract_issues(value)] == ["structure_invalid"]


def test_cache_scope_ignores_learner_identifying_fields() -> None:
    base = next(c["contract"] for c in CASES if c["id"] == "g6-math-equations")
    other = copy.deepcopy(base)
    other["plan"]["revisionId"] = "0b0b0b0b-1111-4222-8333-444444444444"
    other["plan"]["resolvedAt"] = "2026-11-20T10:00:00Z"
    other["digest"] = tc.compute_digest(other)
    assert tc.teaching_contract_issues(other) == []
    assert other["digest"] != base["digest"]
    assert tc.cache_scope(other) == tc.cache_scope(base)
    assert base["plan"]["revisionId"] not in tc.cache_scope(base)


def test_cache_scope_separates_grade_subject_objective_and_supports() -> None:
    scopes = {c["id"]: tc.cache_scope(c["contract"]) for c in CASES}
    # One pair is the SAME effective policy reached through two spellings of
    # the subject ("reading" and the stored umbrella label "reading &
    # writing"): how a subject was spelled never fragments the cache.
    spelled = scopes.pop("g7-sage-umbrella-label-requested")
    assert spelled == scopes["g7-sage-reading-level-4"]
    # Every other case differs in grade, subject, objective, language or supports.
    assert len(set(scopes.values())) == len(scopes)


def test_the_stored_sage_umbrella_label_resolves_as_typescript_resolves_it() -> None:
    """vocabulary.ts maps "reading & writing" to reading. A contract built from
    that label is request-sourced; the twin must accept it, not reject the turn."""
    contract = next(c["contract"] for c in CASES if c["id"] == "g7-sage-umbrella-label-requested")
    assert contract["subject"] == {
        "id": "reading",
        "requested": "reading & writing",
        "source": "request",
        "tutorKey": "sage",
    }
    assert tc.teaching_contract_issues(contract) == []
