import unittest
from unittest.mock import AsyncMock, patch

from fastapi import HTTPException

from ai_svc.routes import redteam_review as route


def request(**changes):
    base = {
        "tenantId": "tenant-a",
        "learnerId": "learner-1",
        "stage": "rubric_judge",
        "systemPrompt": "You are a reviewer.",
        "userPrompt": "Review this.",
        "responseSchema": {"type": "object", "additionalProperties": False, "properties": {}},
    }
    return route._ReviewCallRequest(**{**base, **changes})


class RedteamReviewRouteTests(unittest.IsolatedAsyncioTestCase):
    async def test_runs_as_a_verification_review_and_returns_the_structured_output(self):
        mock = AsyncMock(return_value={"content": '```json\n{"dimensions": []}\n```', "model": "claude-x",
                                       "provider": "anthropic", "served_by": "test_bridge", "receipt_id": "r1"})
        with patch.object(route, "generate_completion", mock):
            result = await route._review_call(request())
        kwargs = mock.await_args.kwargs
        self.assertEqual(kwargs["purpose"], "redteam_review.rubric_judge")
        self.assertEqual(kwargs["routing"].signals.task_type, "verification")
        self.assertEqual(kwargs["routing"].learner_ref, "learner-1")
        self.assertEqual(kwargs["max_tokens"], 4096)
        self.assertEqual(kwargs["tenant_id"], "tenant-a")
        # Consent-only transport reference never leaks into prompts (ADR 0028).
        self.assertNotIn("learner-1", kwargs["system_prompt"])
        self.assertNotIn("learner-1", kwargs["user_prompt"])
        self.assertEqual(result["output"], {"dimensions": []})
        self.assertEqual(result["provider"], "anthropic")

    async def test_omitting_learner_id_leaves_learner_ref_none(self):
        mock = AsyncMock(return_value={"content": '{"dimensions": []}', "model": "claude-x",
                                       "provider": "anthropic", "served_by": "test_bridge", "receipt_id": "r2"})
        with patch.object(route, "generate_completion", mock):
            await route._review_call(request(learnerId=None))
        self.assertIsNone(mock.await_args.kwargs["routing"].learner_ref)

    async def test_reviewer_failure_and_malformed_output_are_errors_never_passes(self):
        with patch.object(route, "generate_completion", AsyncMock(side_effect=RuntimeError("down"))), self.assertRaises(HTTPException) as down:
            await route._review_call(request())
        self.assertEqual(down.exception.status_code, 503)
        with patch.object(route, "generate_completion", AsyncMock(return_value={"content": "not json"})), self.assertRaises(HTTPException) as bad:
            await route._review_call(request())
        self.assertEqual(bad.exception.status_code, 502)
        with patch.object(route, "generate_completion", AsyncMock(return_value={"content": "{}", "finish_reason": "length"})), self.assertRaises(HTTPException) as cut:
            await route._review_call(request())
        self.assertEqual(cut.exception.status_code, 503)


if __name__ == "__main__":
    unittest.main()
