import time
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch

import httpx

from model_serving_svc.routes import invoke as route
from model_serving_svc.shared_capacity import SharedCapacityLease


class RuntimeReleaseTests(unittest.IsolatedAsyncioTestCase):
    async def test_shadow_http_error_and_connect_failure_finish_but_read_timeout_retains(self):
        for result, error, uncertain in [((500, None), None, False), (None, httpx.ConnectError("controlled"), False), (None, httpx.ReadTimeout("controlled"), True)]:
            lease = SharedCapacityLease(None, "synthetic")
            call = AsyncMock(return_value=result, side_effect=error)
            with patch.object(route, "check_egress"), patch.object(route, "_post_to_runtime", call):
                self.assertIsNone(await route._call_runtime("aivo-educore", {}, time.monotonic() + 1, AsyncMock(return_value=False), url="https://controlled.test", shared_lease=lease))
            self.assertEqual(lease.runtime_unconfirmed, uncertain)
        lease = SharedCapacityLease(None, "synthetic")
        with patch.object(route, "_runtime_url", return_value=None):
            self.assertIsNone(await route._call_runtime("aivo-educore", {}, time.monotonic() + 1, AsyncMock(return_value=False), shared_lease=lease))
        self.assertFalse(lease.runtime_unconfirmed)

    async def test_invoke_releases_local_and_shared_slots_after_finished_runtime_errors(self):
        for response, error in [((500, None), None), (None, httpx.ConnectError("controlled"))]:
            shared = SharedCapacityLease(None, "synthetic")
            lease = SimpleNamespace(shared_lease=shared, release=Mock())
            admitted = SimpleNamespace(lease=lease, forward_body={}, deadline_at=time.monotonic() + 1)
            binding = {"deployment_id": "synthetic"}
            with (
                patch.object(route, "_kill_switch_block", return_value=None),
                patch.object(route, "_admit", AsyncMock(return_value=admitted)),
                patch.object(route.serving_ceiling, "invocation_issues", return_value=[]),
                patch.object(route.guardrail_hook, "pre_invoke", return_value=({}, SimpleNamespace(refused=False))),
                patch.object(route, "binding_lane", return_value="traffic"),
                patch.object(route, "_lookup_traffic_binding", return_value=("ok", binding)),
                patch.object(route, "traffic_binding_issues", return_value=[]),
                patch.object(route, "_runtime_url", return_value="https://controlled.test"),
                patch.object(route, "check_egress"),
                patch.object(route, "_client_disconnected", AsyncMock(return_value=False)),
                patch.object(route, "_post_to_runtime", AsyncMock(return_value=response, side_effect=error)),
            ):
                result = await route.invoke("aivo-educore", Mock(), SimpleNamespace(subject="synthetic"))
                self.assertEqual(result.status_code, 503)
            lease.release.assert_called_once_with(ok=False)
            self.assertFalse(shared.runtime_unconfirmed)
