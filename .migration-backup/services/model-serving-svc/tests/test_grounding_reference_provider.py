"""B21 cross-service — what curriculum-svc's grounding reference provider
returns is exactly what this gateway's grounding guardrail accepts: zero
parse issues, inside the default bounds, attachable, citable, and judged by
the same coverage matrix. The provider module is stdlib-only, so it is
imported here from its own source tree."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

from model_serving_svc.guardrails import grounding
from model_serving_svc.guardrails.policy import (
    DEFAULT_COVERAGE_MATRIX_PATH,
    CoverageMatrix,
    GuardrailPolicy,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT / "services" / "curriculum-svc" / "src"))

from curriculum_svc import grounding_references as provider  # noqa: E402

POOL = "aivo-tutor"


@pytest.fixture(scope="module")
def built():
    provider.reset_for_tests()
    index = provider.ReferenceIndex(provider.registry_path({}))
    matrix = provider.CoverageMatrix.load(provider.coverage_matrix_path({}))
    return index, matrix


def _select(built, query: str, codes=(), **scope):
    index, matrix = built
    base = {"subject": "math", "grade_band": "3-5", "language": "en", "jurisdiction": "US",
            "curriculum": "us-ccss"}
    base.update(scope)
    return provider.select_references(
        index, matrix, POOL, provider.Scope.of(**base), query=query, standard_codes=codes
    )


def test_twins_match_the_gateway():
    assert provider.STANDARDS_CODE_RE.pattern == grounding.STANDARDS_CODE_RE.pattern
    for text in ("", "Fluently add and subtract within 1000.", "é ü — 3/4"):
        assert provider.passage_digest(text) == grounding.passage_digest(text)
    assert GuardrailPolicy().max_references == provider.MAX_REFERENCES
    assert GuardrailPolicy().max_reference_bytes == provider.MAX_REFERENCE_BYTES


@pytest.mark.parametrize(
    ("query", "codes"),
    [
        ("how do I add 345 and 278", ("3.NBT.A.2",)),
        ("compare fractions with the same denominator", ()),
        ("area of a rectangle by multiplying side lengths", ("CCSS.Math.Content.3.MD.C.7",)),
        ("add subtract multiply divide whole numbers fractions decimals place value", ()),
    ],
)
def test_provider_output_passes_the_grounding_guardrail(built, query, codes):
    selection = _select(built, query, codes)
    assert selection.coverage == "evaluated-limited"
    refs, issues = grounding.parse_references(selection.references)
    assert issues == []
    assert len(refs) == len(selection.references) > 0
    assert grounding.reference_bounds_issues(refs, GuardrailPolicy()) == []

    body = {"messages": [{"role": "user", "content": query}],
            "curriculumReferences": selection.references, "curriculumScope": selection.scope}
    forward = grounding.attach_references(body, refs)
    assert "curriculumReferences" not in forward and "curriculumScope" not in forward
    block = forward["messages"][0]["content"]
    assert all(ref.passage in block for ref in refs)

    # An answer quoting the first reference and citing its code is grounded.
    answer = f"{refs[0].passage} ({refs[0].standard_code})"
    verdict = grounding.verify_grounding(answer, refs)
    assert verdict.uncited_codes == ()
    assert grounding.normalize_code(refs[0].standard_code) in verdict.cited_codes
    assert verdict.containment is not None and verdict.containment > 0.5


def test_coverage_is_the_gateways_verdict(built):
    _index, matrix = built
    gateway = CoverageMatrix.load(DEFAULT_COVERAGE_MATRIX_PATH)
    assert matrix.digest == gateway.digest
    for scope in (
        {"subject": "math", "gradeBand": "3-5", "language": "en", "jurisdiction": "US", "curriculum": "us-ccss"},
        {"subject": "MATH", "gradeBand": "3-5", "language": "en-US", "jurisdiction": "us", "curriculum": "US-CCSS"},
        {"subject": "math", "gradeBand": "K-2", "language": "en", "jurisdiction": "US", "curriculum": "us-ccss"},
        {"subject": "math", "gradeBand": "3-5", "language": "en", "jurisdiction": "US"},
        {"subject": "ela", "gradeBand": "3-5", "language": "en", "jurisdiction": "US", "curriculum": "us-ccss"},
        {"subject": "science", "gradeBand": "9-12", "language": "es", "jurisdiction": "MX", "curriculum": "x"},
    ):
        assert matrix.support_state(POOL, scope) == gateway.support_state(POOL, scope).state, scope
        assert matrix.support_state("aivo-reasoner", scope) == gateway.support_state("aivo-reasoner", scope).state


def test_unsupported_scope_is_answered_without_references(built):
    for scope in ({"grade_band": "9-12"}, {"subject": "science"}, {"grade_band": "6-8"}):
        selection = _select(built, "add numbers", ("3.NBT.A.2",), **scope)
        assert selection.coverage == "unsupported" and selection.references == []
