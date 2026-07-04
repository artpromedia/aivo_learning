"""Regression tests for the /api/ai/generate and /api/ai/tutor/chat request
schemas.

learning-svc has always sent `current_mastery` / `mastery_trend` with lesson
generation requests, but until these fields were declared on ContentRequest
pydantic silently discarded them — which made every adaptive-scaffolding
prompt block unreachable in the live path. These tests pin the contract so an
undeclared-field regression cannot silently return.
"""

from ai_svc.routes.generate import ContentRequest, TutorChatRequest


BASE_CONTENT_PAYLOAD = {
    "subject": "Math",
    "topic": "Fractions",
    "grade_target": "4",
    "delivery_level": "2",
}


class TestContentRequestAdaptiveSignals:
    def test_mastery_fields_are_kept_not_dropped(self):
        req = ContentRequest(
            **BASE_CONTENT_PAYLOAD,
            current_mastery=0.42,
            mastery_trend="declining",
            attempts_on_current_topic=5,
        )
        assert req.current_mastery == 0.42
        assert req.mastery_trend == "declining"
        assert req.attempts_on_current_topic == 5

    def test_defaults_match_legacy_behaviour(self):
        req = ContentRequest(**BASE_CONTENT_PAYLOAD)
        assert req.current_mastery is None
        assert req.mastery_trend == "stable"
        assert req.attempts_on_current_topic == 0


class TestTutorChatRequestAdaptiveSignals:
    def test_mastery_fields_are_kept_not_dropped(self):
        req = TutorChatRequest(
            tutor_sku="ADDON_TUTOR_MATH",
            learner_id="L1",
            current_mastery=0.3,
            mastery_trend="stable",
            attempts_on_current_topic=3,
        )
        assert req.current_mastery == 0.3
        assert req.mastery_trend == "stable"
        assert req.attempts_on_current_topic == 3

    def test_defaults_match_legacy_behaviour(self):
        req = TutorChatRequest(tutor_sku="ADDON_TUTOR_MATH", learner_id="L1")
        assert req.current_mastery is None
        assert req.mastery_trend == "stable"
        assert req.attempts_on_current_topic == 0
