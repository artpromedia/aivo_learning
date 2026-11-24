import json
import unittest
from unittest.mock import AsyncMock, patch

from fastapi import HTTPException
from pydantic import ValidationError

from ai_svc.routes import discovery_studio as route
from ai_svc.services.discovery_studio_schema import (
    CHAIN,
    MODEL_POLICY,
    PROMPT_VERSION,
    decode,
    grammar,
    validates,
)


def request(**changes):
    base = {"promptVersion": PROMPT_VERSION, "tenantId": "tenant-a", "task": "probe", "section": "math",
            "objective": "math.partition", "seedPrompt": "Make two equal groups.", "gradeBand": "3",
            "theme": "trains", "avoidTopics": [], "locale": "en", "availableKinds": ["number", "draw"], "supports": ["largeText"]}
    return route.StudioRequest(**{**base,**changes})


class DiscoveryStudioTests(unittest.IsolatedAsyncioTestCase):
    def test_cross_section_and_invalid_rubric_are_rejected(self):
        with self.assertRaises(ValueError):
            grammar("probe","ela.reading",["numberLine"])
        schema = grammar("probe","math",["draw","number"])
        self.assertFalse(validates({"prompt":"Show the groups.","interaction":{"kind":"draw","alternativePrompt":"Describe the groups."},"expected":"circle"},schema))
        self.assertFalse(validates({"prompt":"Choose.","interaction":{"kind":"number","min":0,"max":5},"expected":{"kind":"choice","selected":["a"]}},schema))
        with self.assertRaises(ValueError):
            decode('{"prompt":"first","prompt":"second"}')
        with self.assertRaises(ValidationError):
            request(learnerName="private")

    async def test_real_route_calls_only_owned_transport_with_minimized_context(self):
        candidate='{"objective":"math.partition","prompt":"How many wheels are in two pairs?","interaction":{"kind":"number","min":0,"max":12},"expected":{"kind":"number","value":4}}'
        mock = AsyncMock(return_value={"model":CHAIN[0],"content":candidate,"self_hosted":True,
                                        "receipt_id":"r1","deployment_id":"d1","model_version":"v1"})
        with patch.object(route,"generate_completion_self_hosted",mock),patch.object(route,"run_quality_gate",return_value={"passed":True}):
            result = await route.studio_item(request())
        self.assertEqual(result["modelPolicy"],MODEL_POLICY)
        self.assertEqual(result["receiptId"],"r1")
        self.assertEqual(mock.await_args.kwargs["model_chain"],list(CHAIN))
        self.assertNotIn("tenant-a",mock.await_args.kwargs["user_prompt"])
        self.assertEqual(mock.await_args.kwargs["tenant_id"],"tenant-a")
        self.assertIn("oneOf",mock.await_args.kwargs["response_format"])

    async def test_missing_receipt_external_model_and_malformed_payload_fail_closed(self):
        for returned, code in [
            ({"model":CHAIN[0],"self_hosted":True},503),
            ({"model":"external","self_hosted":False,"receipt_id":"r"},503),
            ({"model":CHAIN[0],"self_hosted":True,"receipt_id":"r","content":'{"question":"x"}'},422),
        ]:
            with patch.object(route,"generate_completion_self_hosted",AsyncMock(return_value=returned)):
                with self.assertRaises(HTTPException) as caught:
                    await route.studio_item(request())
                self.assertEqual(caught.exception.status_code,code)

    async def test_unapproved_theme_is_rejected_before_any_inference(self):
        with patch.object(route,"generate_completion_self_hosted",AsyncMock()) as mock:
            with self.assertRaises(HTTPException):
                await route.studio_item(request(theme="unapproved-personal-data"))
            mock.assert_not_awaited()

    async def test_failed_quality_gate_and_excluded_theme_are_never_delivered(self):
        returned={"model":CHAIN[0],"self_hosted":True,"receipt_id":"r","content":'{"objective":"math.partition","prompt":"Draw trains in two groups.","interaction":{"kind":"draw","alternativePrompt":"Describe groups."},"expected":null}'}
        for req in [request(),request(avoidTopics=["trains"])]:
            with patch.object(route,"generate_completion_self_hosted",AsyncMock(return_value=returned)),patch.object(route,"run_quality_gate",return_value={"passed":False}):
                with self.assertRaises(HTTPException) as caught:
                    await route.studio_item(req)
                self.assertEqual(caught.exception.status_code,422)

    async def test_generated_frame_contains_no_model_written_stem_or_key(self):
        for candidate, success in [('{"frame":"pace"}',True),('{"frame":"pace","answer":"four"}',False)]:
            ret={"model":CHAIN[1],"self_hosted":True,"receipt_id":"r","content":candidate}
            with patch.object(route,"generate_completion_self_hosted",AsyncMock(return_value=ret)):
                if success:
                    self.assertEqual((await route.studio_item(request(task="frame")))["candidate"],{"frame":"pace"})
                else:
                    with self.assertRaises(HTTPException):
                        await route.studio_item(request(task="frame"))

    async def test_two_fourth_graders_have_same_blueprint_and_distinct_safe_themes(self):
        results = []
        async def serve(**kw):
            context = json.loads(kw["user_prompt"])["context"]
            self.assertEqual(context["gradeBand"],"4")
            self.assertEqual(context["objective"],"math.partition")
            results.append(context["theme"])
            candidate={"objective":context["objective"],"prompt":"Draw two equal groups of "+context["theme"]+".",
                       "interaction":{"kind":"draw","alternativePrompt":"Describe both groups."},"expected":None}
            return {"model":CHAIN[0],"self_hosted":True,"receipt_id":"r","content":json.dumps(candidate)}
        with patch.object(route,"generate_completion_self_hosted",side_effect=serve),patch.object(route,"run_quality_gate",return_value={"passed":True}):
            train=await route.studio_item(request(theme="trains",gradeBand="4"))
            block=await route.studio_item(request(theme="blocks",gradeBand="4"))
            self.assertNotEqual(train["candidate"]["prompt"],block["candidate"]["prompt"])
            self.assertEqual(results,["trains","blocks"])

    async def test_model_cannot_switch_the_reviewed_objective(self):
        candidate={"objective":"math.other","prompt":"Write about numbers.","interaction":{"kind":"draw","alternativePrompt":"Describe the model."},"expected":None}
        ret={"model":CHAIN[0],"self_hosted":True,"receipt_id":"r","content":json.dumps(candidate)}
        with patch.object(route,"generate_completion_self_hosted",AsyncMock(return_value=ret)):
            with self.assertRaises(HTTPException) as caught:
                await route.studio_item(request())
            self.assertEqual(caught.exception.status_code,422)
