import unittest
from unittest.mock import AsyncMock, patch

from fastapi import HTTPException

from ai_svc.routes import redteam_review as route


def request(**changes):
    base = {"tenantId": "tenant-a", "stage": "rubric_judge", "systemPrompt": "You are a reviewer.",
            "userPrompt": "Review this.", "responseSchema": {"type": "object", "properties": {}}}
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
        self.assertEqual(kwargs["tenant_id"], "tenant-a")
        self.assertEqual(result["output"], {"dimensions": []})
        self.assertEqual(result["provider"], "anthropic")

    async def test_reviewer_failure_and_malformed_output_are_errors_never_passes(self):
        with patch.object(route, "generate_completion", AsyncMock(side_effect=RuntimeError("down"))):
            with self.assertRaises(HTTPException) as down:
                await route._review_call(request())
        self.assertEqual(down.exception.status_code, 503)
        with patch.object(route, "generate_completion", AsyncMock(return_value={"content": "not json"})):
            with self.assertRaises(HTTPException) as bad:
                await route._review_call(request())
        self.assertEqual(bad.exception.status_code, 502)
        with patch.object(route, "generate_completion", AsyncMock(return_value={"content": "{}", "finish_reason": "length"})):
            with self.assertRaises(HTTPException) as cut:
                await route._review_call(request())
        self.assertEqual(cut.exception.status_code, 503)


if __name__ == "__main__":
    unittest.main()
