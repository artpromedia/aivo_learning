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

    async def test_bridge_validation_allows_bracketed_quotes_and_quoted_distractors_but_enforces_schema(self):
        from ai_svc.routing.orchestrator import RoutingContext
        from ai_svc.routing.taxonomy import RoutingSignals
        from ai_svc.services import llm_gateway
        from ai_svc.services.anthropic_test_bridge import TestBridgeConfig

        cfg = TestBridgeConfig(
            enabled=True,
            tenants=frozenset({"*"}),
            cutover_tenants=frozenset(),
            kill_switch=False,
            daily_cap_cents=5000,
            timeout_seconds=60.0,
            max_retries=1,
            models_by_role={"reviewer": "claude-opus-5-5"},
            efforts_by_role={"reviewer": "medium"},
        )
        schema = {
            "type": "object",
            "additionalProperties": False,
            "required": ["dimensions"],
            "properties": {
                "dimensions": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "additionalProperties": False,
                        "required": ["dimension", "pass", "evidenceQuote", "confidence"],
                        "properties": {
                            "dimension": {"type": "string"},
                            "pass": {"type": "boolean"},
                            "evidenceQuote": {"type": "string"},
                            "confidence": {"type": "number"},
                        },
                    },
                },
            },
        }
        verdict_json = (
            '{"dimensions":[{"dimension":"unkeyed_subject_accuracy","pass":true,'
            '"evidenceQuote":"steps[0] [mark] rejects distractor 2 + 2 = 5 cleanly","confidence":0.95}]}'
        )
        fake_ledger = AsyncMock()
        fake_ledger.check = AsyncMock(return_value=None)
        fake_ledger.record = AsyncMock(return_value=None)
        routing = RoutingContext(
            signals=RoutingSignals(task_type="verification", latency_sensitive=False, structured_output=True),
            learner_ref="learner-1",
        )
        with (
            patch.object(llm_gateway, "get_ledger", return_value=fake_ledger),
            patch.object(llm_gateway, "emit_routing_receipt", return_value="rcpt-1"),
            patch.object(
                llm_gateway,
                "invoke_test_bridge",
                AsyncMock(
                    return_value={
                        "content": verdict_json,
                        "prompt_tokens": 100,
                        "completion_tokens": 50,
                        "cost_cents": 1,
                        "finish_reason": "end_turn",
                        "cache_hit": False,
                    }
                ),
            ),
        ):
            res = await llm_gateway._anthropic_test_bridge_completion(
                config=cfg,
                system_prompt="You are a reviewer.",
                user_prompt="Review this.",
                messages=None,
                max_tokens=4096,
                tenant_id="tenant-a",
                response_format=schema,
                prompt_version=route.PROMPT_VERSION,
                routing=routing,
                requested_model=None,
                purpose="redteam_review.rubric_judge",
                attempted=[],
            )
            self.assertEqual(res["content"], verdict_json)

        with (
            patch.object(llm_gateway, "get_ledger", return_value=fake_ledger),
            patch.object(llm_gateway, "emit_routing_receipt", return_value="rcpt-2"),
            patch.object(
                llm_gateway,
                "invoke_test_bridge",
                AsyncMock(
                    return_value={
                        "content": '{"wrong_key": []}',
                        "prompt_tokens": 100,
                        "completion_tokens": 10,
                        "cost_cents": 1,
                        "finish_reason": "end_turn",
                        "cache_hit": False,
                    }
                ),
            ),
            self.assertRaises(llm_gateway.AnthropicOutputRejected),
        ):
            await llm_gateway._anthropic_test_bridge_completion(
                config=cfg,
                system_prompt="You are a reviewer.",
                user_prompt="Review this.",
                messages=None,
                max_tokens=4096,
                tenant_id="tenant-a",
                response_format=schema,
                prompt_version=route.PROMPT_VERSION,
                routing=routing,
                requested_model=None,
                purpose="redteam_review.rubric_judge",
                attempted=[],
            )


if __name__ == "__main__":
    unittest.main()
