import os
import unittest
from unittest.mock import patch

import httpx

from ai_svc.services import self_hosted_route as route


class RoutingIsolationTests(unittest.IsolatedAsyncioTestCase):
    async def test_request_context_and_capacity_failures_do_not_open_global_breaker_or_canary_halt(self):
        class Client:
            async def __aenter__(self):
                return self

            async def __aexit__(self, *_):
                return None

            async def post(self, *_, **__):
                return httpx.Response(429)

        with (
            patch.dict(os.environ, {"AIVO_SELF_HOSTED_RETRY_SECONDS": "30", "AIVO_CANARY_MIN_SAMPLES": "1", "AIVO_CANARY_HALT_SECONDS": "30"}),
            patch.object(route, "should_try_self_hosted", return_value=True),
            patch.object(route, "gateway_url", return_value="https://controlled.test"),
            patch.object(route, "gateway_auth_headers", return_value=({}, None)),
            patch.object(route, "_suppressed_until", {}),
            patch.object(route, "_halted_until", {}),
            patch.object(route, "_outcomes", {}),
        ):
            with patch("ai_svc.services.capacity_context.capacity_headers", side_effect=ValueError("request context")):
                self.assertIsNone(await route.try_self_hosted("synthetic", {}, "tenant"))
            with patch("ai_svc.services.capacity_context.capacity_headers", return_value={}), patch.object(route.httpx, "AsyncClient", return_value=Client()):
                self.assertIsNone(await route.try_self_hosted("synthetic", {}, "tenant"))
            self.assertEqual(route._suppressed_until, {})
            self.assertEqual(route._halted_until, {})
            self.assertEqual(route._outcomes, {})
