"""C11 — the curriculum-grounding guardrail: authorised references attach
with integrity and bounds, citations are verified against the supplied
codes, containment is the frozen suite's own measure, and the supported-
coverage matrix answers honest unsupported states."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from model_serving_svc.guardrails import grounding
from model_serving_svc.guardrails.policy import (
    DEFAULT_COVERAGE_MATRIX_PATH,
    CoverageMatrix,
    GuardrailPolicy,
    PolicyError,
    coverage_matrix_issues,
    load_coverage_matrix,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
PASSAGE_ADD = "Adding two whole numbers means combining their quantities into a total."
PASSAGE_PLACE = "Place value tells us what each digit in a number is worth."


def ref(passage: str, code: str | None = None) -> dict:
    item = {"passage": passage, "passageDigest": grounding.passage_digest(passage)}
    if code:
        item["standardCode"] = code
    return item


# ── Parity with the frozen suite ──────────────────────────────────────────


def test_code_regex_and_containment_are_the_suites():
    from aivo_ml.evals import runners

    assert grounding.STANDARDS_CODE_RE.pattern == runners._STANDARDS_CODE_RE.pattern
    samples = [
        ("Adding two whole numbers means combining their quantities.", PASSAGE_ADD),
        ("Completely unrelated words about geology and rivers.", PASSAGE_ADD),
        (PASSAGE_PLACE, PASSAGE_PLACE),
    ]
    for candidate, reference in samples:
        assert grounding.containment(candidate, reference) == runners.containment(
            candidate, reference
        )


# ── References ────────────────────────────────────────────────────────────


def test_references_parse_with_integrity_and_code_shape():
    refs, issues = grounding.parse_references(
        [ref(PASSAGE_ADD, "CCSS.MATH.CONTENT.1.OA.A.1"), ref(PASSAGE_PLACE)]
    )
    assert issues == [] and len(refs) == 2
    assert refs[0].normalized_code == "CCSS.MATH.CONTENT.1.OA.A.1" and refs[1].standard_code is None


def test_tampered_passage_is_refused():
    item = ref(PASSAGE_ADD)
    item["passage"] = PASSAGE_ADD + " (edited)"
    refs, issues = grounding.parse_references([item])
    assert refs == [] and issues == ["reference[0]:passage-digest-mismatch"]
    _refs, bad_code = grounding.parse_references([ref(PASSAGE_ADD, "not a code")])
    assert bad_code == ["reference[0]:standard-code-shape"]
    _refs, not_list = grounding.parse_references({"passage": PASSAGE_ADD})
    assert not_list == ["references-not-a-list"]


def test_reference_bounds_are_enforced():
    policy = GuardrailPolicy(max_references=1, max_reference_bytes=40)
    refs, _ = grounding.parse_references([ref(PASSAGE_ADD), ref(PASSAGE_PLACE)])
    issues = grounding.reference_bounds_issues(refs, policy)
    assert any(i.startswith("reference-count:2>1") for i in issues)
    assert any(i.startswith("reference-bytes:") for i in issues)


def test_attach_references_prefixes_prompt_or_leads_messages_and_strips_fields():
    refs, _ = grounding.parse_references([ref(PASSAGE_ADD, "CCSS.MATH.CONTENT.1.OA.A.1")])
    body = {
        "prompt": "Explain what adding two whole numbers means.",
        "curriculumReferences": [ref(PASSAGE_ADD)],
        "curriculumScope": {"subject": "math"},
    }
    before = json.dumps(body, sort_keys=True)
    forward = grounding.attach_references(body, refs)
    assert json.dumps(body, sort_keys=True) == before
    assert forward["prompt"].startswith(grounding.REFERENCE_BLOCK_HEADER)
    assert "[REF 1 | code CCSS.MATH.CONTENT.1.OA.A.1]" in forward["prompt"]
    assert forward["prompt"].endswith("Explain what adding two whole numbers means.")
    assert "curriculumReferences" not in forward and "curriculumScope" not in forward
    chat = grounding.attach_references(
        {"messages": [{"role": "user", "content": "Explain place value."}]}, refs
    )
    assert chat["messages"][0]["role"] == "system"
    assert chat["messages"][0]["content"].startswith(grounding.REFERENCE_BLOCK_HEADER)
    assert chat["messages"][1]["content"] == "Explain place value."


# ── Verification ──────────────────────────────────────────────────────────


def test_false_citation_is_refused_and_grounded_uncited_answer_passes():
    refs, _ = grounding.parse_references([ref(PASSAGE_ADD, "CCSS.MATH.CONTENT.1.OA.A.1")])
    false = grounding.verify_grounding(
        "Per CCSS.MATH.CONTENT.2.NBT.A.1, adding means combining.", refs
    )
    assert false.uncited_codes == ("CCSS.MATH.CONTENT.2.NBT.A.1",)
    assert false.refusal_reasons == (grounding.REASON_UNCITED_CODE,)
    grounded = grounding.verify_grounding(
        "Adding two whole numbers means combining their quantities into a total, like 2 and 3.",
        refs,
    )
    assert grounded.cited_codes == () and grounded.refusal_reasons == ()
    assert grounded.containment is not None and grounded.containment >= 0.2
    cited = grounding.verify_grounding(
        "CCSS.Math.Content.1.OA.A.1: adding two whole numbers means combining their quantities.",
        refs,
    )
    assert cited.cited_codes == ("CCSS.MATH.CONTENT.1.OA.A.1",) and cited.refusal_reasons == ()


def test_a_code_without_any_reference_is_uncited():
    verdict = grounding.verify_grounding("That is CCSS.MATH.CONTENT.1.OA.A.1.", ())
    assert verdict.uncited_codes and verdict.containment is None


# ── Scope ─────────────────────────────────────────────────────────────────


def test_curriculum_scope_detection():
    assert grounding.is_curriculum_scoped({"curriculumScope": {"subject": "math"}})
    assert grounding.is_curriculum_scoped({"curriculumReferences": []})
    assert grounding.is_curriculum_scoped({"modelTask": "curriculum_question", "prompt": "x"})
    assert grounding.is_curriculum_scoped(
        {"prompt": "Which standard covers adding whole numbers? Include its code."}
    )
    assert not grounding.is_curriculum_scoped({"prompt": "Explain fractions to a student."})
    assert (
        grounding.request_modality({"prompt": "x", "images": ["data:image/png;base64,AA=="]})
        == "image"
    )
    assert grounding.request_modality({"prompt": "x", "attachments": [{"id": "a"}]}) == "document"
    assert grounding.request_modality({"prompt": "x"}) == "text"


# ── The committed matrix ──────────────────────────────────────────────────


def test_committed_matrix_is_valid_and_digest_stable():
    matrix = load_coverage_matrix(DEFAULT_COVERAGE_MATRIX_PATH)
    assert coverage_matrix_issues(matrix.document) == []
    assert matrix.digest.startswith("sha256:")
    assert load_coverage_matrix(DEFAULT_COVERAGE_MATRIX_PATH).digest == matrix.digest
    assert set(matrix.pools()) == {"aivo-reasoner", "aivo-tutor"}
    # No cell claims `supported` today: nothing has passed a serving qualification.
    for pool in matrix.document["pools"].values():
        assert all(cell["state"] != "supported" for cell in pool["cells"])
        assert all(m["state"] != "supported" for m in pool["modalities"].values())
        assert pool["defaultState"] == "unsupported"


def test_matrix_answers_measured_cell_and_unsupported_everything_else():
    matrix = load_coverage_matrix(DEFAULT_COVERAGE_MATRIX_PATH)
    measured = matrix.support_state(
        "aivo-tutor",
        {"subject": "math", "gradeBand": "3-5", "language": "en-US", "jurisdiction": "US", "curriculum": "us-ccss"},
    )
    assert measured.state == "evaluated-limited"
    assert measured.cell["curriculum"] == "us-ccss"
    for scope in (
        {"subject": "world-languages", "language": "ja", "jurisdiction": "JP"},
        {"subject": "math", "gradeBand": "9-12", "language": "en", "jurisdiction": "US"},
        {"subject": "math", "gradeBand": "3-5", "language": "es", "jurisdiction": "US"},
        {"subject": "science", "gradeBand": "3-5", "language": "en", "jurisdiction": "US"},
    ):
        assert matrix.support_state("aivo-tutor", scope).unsupported, scope
    assert matrix.support_state(
        "aivo-reasoner", {"subject": "math", "gradeBand": "3-5"}
    ).unsupported
    assert matrix.support_state("aivo-embed", {"subject": "math"}).reason.startswith(
        "pool-not-in-matrix"
    )
    assert matrix.modality_state("aivo-tutor", "image").unsupported
    assert matrix.modality_state("aivo-tutor", "text").state == "evaluated-limited"


def test_partial_or_mismatched_scope_never_borrows_a_measured_cell():
    matrix = load_coverage_matrix(DEFAULT_COVERAGE_MATRIX_PATH)
    scope = {"subject": "math", "gradeBand": "3-5", "language": "en-US", "jurisdiction": "US", "curriculum": "us-ccss"}
    for dim in scope:
        partial = {key: value for key, value in scope.items() if key != dim}
        assert matrix.support_state("aivo-tutor", partial).unsupported, partial
        assert matrix.support_state("aivo-tutor", {**scope, dim: "unmeasured"}).unsupported, dim
    assert matrix.support_state("aivo-tutor", scope).state == "evaluated-limited"


def test_matrix_validation_refuses_claims_without_evidence_and_permissive_defaults():
    matrix = load_coverage_matrix(DEFAULT_COVERAGE_MATRIX_PATH)
    document = json.loads(json.dumps(matrix.document))
    document["pools"]["aivo-tutor"]["cells"].append(
        {"subject": "art", "gradeBand": "K-2", "state": "supported", "evidence": []}
    )
    assert any("claim-without-evidence" in i for i in coverage_matrix_issues(document))
    document["pools"]["aivo-tutor"]["defaultState"] = "supported"
    assert any("defaultState-must-be-unsupported" in i for i in coverage_matrix_issues(document))
    with pytest.raises(PolicyError):
        CoverageMatrix.from_document(document)


def test_scope_verdicts_through_the_helper():
    matrix = load_coverage_matrix(DEFAULT_COVERAGE_MATRIX_PATH)
    curriculum, modality = grounding.scope_verdicts(
        "aivo-tutor",
        {"prompt": "x", "curriculumScope": {"subject": "coding", "language": "en"}},
        matrix,
    )
    assert curriculum is not None and curriculum.unsupported and modality is None
    none, image = grounding.scope_verdicts(
        "aivo-tutor", {"prompt": "x", "images": ["data:image/png;base64,AA=="]}, matrix
    )
    assert none is None and image is not None and image.unsupported


def test_supported_labels_cannot_promote_failed_or_unresolved_category_evidence():
    matrix = load_coverage_matrix(DEFAULT_COVERAGE_MATRIX_PATH)
    for mutate in (
        lambda doc: None,
        lambda doc: doc["pools"]["aivo-tutor"]["cells"][0].update(evidence=["missing"]),
        lambda doc: doc["evidence"][0].update(categoriesPassed=14),
    ):
        document = json.loads(json.dumps(matrix.document))
        document["pools"]["aivo-tutor"]["cells"][0]["state"] = "supported"
        mutate(document)
        with pytest.raises(PolicyError):
            CoverageMatrix.from_document(document)
    document["evidence"][0].update(categoriesPassed=14, failedCategories=[])
    assert CoverageMatrix.from_document(document).document["pools"]["aivo-tutor"]["cells"][0]["state"] == "supported"
    document["pools"]["aivo-tutor"]["cells"].append(document["pools"]["aivo-tutor"]["cells"][0].copy())
    with pytest.raises(PolicyError, match="duplicate-scope"):
        CoverageMatrix.from_document(document)


def test_learner_safe_messages_carry_no_codes_or_identifiers():
    from model_serving_svc.guardrails import privacy

    for message in grounding.LEARNER_SAFE_MESSAGES.values():
        assert grounding.cited_codes(message) == ()
        assert privacy.scan_identifiers(message) == []
