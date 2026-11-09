"""ADR 0009 §7 — the AI evaluation-support boundary.

* /api/ai/eligibility-suggest is GONE (410): the AI never returns
  eligible/not-eligible, likely categories, probabilities, or diagnoses.
* /api/ai/evaluation-evidence-summary's response model is structurally
  incapable of carrying eligibility fields, and the deterministic output
  guard refuses narrative leakage.
"""
import pytest
from fastapi import HTTPException

from ai_svc.routes.generate import (
    EligibilitySuggestRequest,
    EvaluationEvidenceSummaryResponse,
    _assert_no_eligibility_language,
    eligibility_suggest_gone,
)


class TestEligibilitySuggestGone:
    @pytest.mark.anyio
    async def test_returns_410(self):
        with pytest.raises(HTTPException) as exc:
            await eligibility_suggest_gone(EligibilitySuggestRequest())
        assert exc.value.status_code == 410
        assert exc.value.detail["replacement"] == "/api/ai/evaluation-evidence-summary"


class TestSafeResponseShape:
    def test_response_model_has_no_eligibility_fields(self):
        fields = set(EvaluationEvidenceSummaryResponse.model_fields.keys())
        forbidden = {
            "eligible_likely",
            "suggested_categories",
            "confidence",
            "eligibility",
            "diagnosis",
            "placement",
            "probability",
        }
        assert fields.isdisjoint(forbidden)
        # And only the safe shape is present.
        assert fields == {
            "evidence_summary",
            "missing_assessment_areas",
            "contradictions",
            "exclusionary_factor_checks_incomplete",
            "questions_for_team",
            "evidence_matrix",
            "parent_summary",
            "model",
        }


class TestOutputGuard:
    @pytest.mark.parametrize(
        "text",
        [
            "The student is likely eligible under IDEA.",
            "This meets the criteria for autism eligibility.",
            "Evidence suggests a diagnosis of ADHD.",
            "The learner qualifies for special education services.",
            "We recommend placement in a self-contained classroom.",
            "Findings point to a specific learning disability.",
        ],
    )
    def test_refuses_eligibility_language(self, text: str):
        with pytest.raises(HTTPException) as exc:
            _assert_no_eligibility_language(text)
        assert exc.value.status_code == 502

    @pytest.mark.parametrize(
        "text",
        [
            "Reading fluency was assessed by the classroom teacher in October.",
            "Home and classroom observations of attention differ; both are recorded.",
            "No vision screening has been documented yet.",
            "The team should ask which supports were in place during observations.",
            "",
        ],
    )
    def test_allows_neutral_evidence_language(self, text: str):
        _assert_no_eligibility_language(text)  # must not raise
