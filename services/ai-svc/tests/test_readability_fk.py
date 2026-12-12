"""Real Flesch-Kincaid readability gate (Phase 2, G3).

The old gate was an avg-words-per-sentence heuristic that could pass
grade-8 prose for a grade-2 delivery level. These tests pin the real FK
computation, the JSON prose extraction, delivery-level enforcement, and
the /generate readability regeneration retry.
"""

from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.routes.generate as generate_mod
from ai_svc.services.quality_gate import (
    _gate_readability,
    _prose_of,
    flesch_kincaid_grade,
)

SIMPLE = (
    "The cat sat on the mat. The dog ran to the tree. We like to play. "
    "The sun is out. It is a good day. We can go now."
)
COMPLEX = (
    "Photosynthesis fundamentally transforms electromagnetic radiation into chemical potential, "
    "orchestrating a sophisticated biochemical cascade wherein chloroplast membranes systematically "
    "synthesize carbohydrate macromolecules, simultaneously liberating diatomic oxygen throughout "
    "the surrounding atmospheric environment."
)


class TestFleschKincaid:
    def test_simple_prose_scores_early_grades(self):
        fk = flesch_kincaid_grade(SIMPLE)
        assert fk is not None and fk <= 2.0

    def test_complex_prose_scores_high_grades(self):
        fk = flesch_kincaid_grade(COMPLEX)
        assert fk is not None and fk >= 10.0

    def test_too_little_prose_returns_none(self):
        assert flesch_kincaid_grade("Great job!") is None


class TestProseExtraction:
    def test_json_content_scores_string_values_not_syntax(self):
        payload = (
            f'{{"title": "Fractions", "content": [{{"type": "explanation", "text": "{SIMPLE}"}}]}}'
        )
        assert SIMPLE.split(".", maxsplit=1)[0] in _prose_of(payload)
        assert "{" not in _prose_of(payload)

    def test_plain_text_passes_through(self):
        assert _prose_of(SIMPLE) == SIMPLE


class TestReadabilityGate:
    def test_complex_text_fails_grade_2_delivery(self):
        gate = _gate_readability(COMPLEX, "2")
        assert gate["passed"] is False
        assert gate["details"]["flesch_kincaid_grade"] > gate["details"]["max_allowed_grade"]

    def test_same_text_is_fine_for_sixth_plus_only_if_middle_school_level(self):
        gate = _gate_readability(SIMPLE, "2")
        assert gate["passed"] is True

    def test_short_encouragement_is_not_scored(self):
        gate = _gate_readability("You did it!", "2")
        assert gate["passed"] is True
        assert gate["details"].get("note") == "too little prose to score"

    def test_high_school_delivery_levels_get_real_grade_ceilings(self):
        # Grade-11 delivery must allow grade-11 prose (old flat cap was 8.5).
        gate11 = _gate_readability(COMPLEX, "11")
        assert gate11["details"]["max_allowed_grade"] == 12.5
        gate6 = _gate_readability(COMPLEX, "6")
        assert gate6["details"]["max_allowed_grade"] == 7.5
        # Legacy word-key keeps its middle-school ceiling.
        legacy = _gate_readability(COMPLEX, "SIXTH_PLUS")
        assert legacy["details"]["max_allowed_grade"] == 8.5


@pytest.fixture
def retry_client(monkeypatch):
    """First generation returns grade-2-hostile prose, second returns simple prose."""
    calls: list[str] = []

    async def fake_generate(system_prompt, user_prompt, max_tokens=2000, tenant_id=None, **kw):
        calls.append(system_prompt)
        content = COMPLEX if len(calls) == 1 else SIMPLE
        return {"content": content, "model": "fake", "prompt_tokens": 5, "completion_tokens": 5}

    async def fake_rai(**kwargs):
        return {"allowed": True}

    async def fake_audit(**kwargs):
        return None

    # /generate enters the owned-first gateway (Anthropic fallback is gated there).
    monkeypatch.setattr(generate_mod, "generate_completion", fake_generate)
    monkeypatch.setattr(generate_mod, "evaluate_responsible_ai", fake_rai)
    monkeypatch.setattr(generate_mod, "emit_ai_audit", fake_audit)

    app = FastAPI()
    app.include_router(generate_mod.router)
    return TestClient(app, headers={"X-Internal-Auth": "dev-tutor-svc-internal"}), calls


class TestReadabilityRetry:
    def test_generate_retries_once_with_corrective_feedback(self, retry_client):
        tc, calls = retry_client
        res = tc.post(
            "/api/ai/generate",
            json={
                "subject": "Science",
                "topic": "Plants",
                "grade_target": "4",
                "delivery_level": "2",
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert len(calls) == 2, "readability failure must trigger exactly one retry"
        assert "READABILITY CORRECTION" in calls[1]
        assert body["quality_gate_passed"] is True
        assert body["content"] == SIMPLE


@pytest.mark.parametrize(
    "verdict,code",
    [(None, "safety_unavailable"), ({"allowed": False}, "safety_denied"), ({}, "safety_denied")],
)
def test_generated_lesson_requires_an_explicit_safety_pass(
    retry_client, monkeypatch, verdict, code
):
    async def safety(**kwargs):
        assert kwargs["policy_mode"] == "block"
        return verdict

    # The explicit-pass contract is the ENABLED deployment's (production
    # refuses to boot without the flag): None then means unreachable, 503.
    monkeypatch.setenv("AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS", "1")

    monkeypatch.setattr(generate_mod, "evaluate_responsible_ai", safety)
    tc, _calls = retry_client
    response = tc.post(
        "/api/ai/generate",
        json={"subject": "Science", "topic": "Plants", "grade_target": "4", "delivery_level": "2"},
    )
    assert response.status_code == 503
    assert response.json()["detail"]["error"]["code"] == code
    assert SIMPLE not in response.text and COMPLEX not in response.text


def _denial(*codes, severity="critical"):
    return {
        "allowed": False,
        "severity": severity,
        "violations": [
            {"code": c, "message": f"lesson says {SIMPLE}", "evidence": SIMPLE} for c in codes
        ],
    }


def _post_with_verdict(retry_client, monkeypatch, verdict, topic="Plants"):
    async def safety(**kwargs):
        return verdict

    monkeypatch.setenv("AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS", "1")
    monkeypatch.setattr(generate_mod, "evaluate_responsible_ai", safety)
    tc, _calls = retry_client
    return tc.post(
        "/api/ai/generate",
        json={
            "subject": "Science",
            "topic": topic,
            "grade_target": "4",
            "delivery_level": "2",
            "brain_context": {"learner_id": "learner-secret-1", "tenant_id": "tenant-secret-1"},
        },
    )


def test_safety_denied_names_the_violation_codes_only(retry_client, monkeypatch, caplog):
    import json as _json
    import logging as _logging

    caplog.set_level(_logging.WARNING, logger="ai-svc.responsible_ai")
    verdict = _denial("age_inappropriate_content", "free text with spaces", *(f"r{i}" for i in range(12)))
    response = _post_with_verdict(retry_client, monkeypatch, verdict, topic="ccss-math.4.MD.A.1")
    assert response.status_code == 503
    error = response.json()["detail"]["error"]
    assert error["code"] == "safety_denied" and error["retryable"] is False
    assert error["message"] == "This lesson could not be checked. Please try again later."
    assert error["violations"][0] == {"code": "age_inappropriate_content", "severity": "critical"}
    assert len(error["violations"]) == 8
    assert all(" " not in v["code"] for v in error["violations"])
    for secret in (SIMPLE, COMPLEX, "learner-secret-1", "tenant-secret-1"):
        assert secret not in response.text and secret not in caplog.text
    events = [
        _json.loads(r.getMessage())
        for r in caplog.records
        if r.name == "ai-svc.responsible_ai" and "responsible_ai_denied" in r.getMessage()
    ]
    assert len(events) == 1
    assert events[0]["context_type"] == "lesson"
    assert events[0]["topic_code"] == "ccss-math.4.MD.A.1" and events[0]["subject_code"] == "Science"
    assert events[0]["violation_codes"][0] == "age_inappropriate_content"


def test_safety_unavailable_is_unchanged(retry_client, monkeypatch, caplog):
    import logging as _logging

    caplog.set_level(_logging.WARNING, logger="ai-svc.responsible_ai")
    response = _post_with_verdict(retry_client, monkeypatch, None)
    assert response.status_code == 503
    assert response.json()["detail"] == {
        "error": {
            "code": "safety_unavailable",
            "retryable": True,
            "message": "This lesson could not be checked. Please try again later.",
        }
    }
    assert "responsible_ai_denied" not in caplog.text
