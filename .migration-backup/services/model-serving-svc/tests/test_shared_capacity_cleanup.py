import asyncio
import contextlib
import json
import os
import time
import unittest
from unittest.mock import patch

from model_serving_svc.admission import AdmissionRefused
from model_serving_svc.shared_capacity import acquire_shared_capacity


class SharedCleanupTests(unittest.IsolatedAsyncioTestCase):
    async def test_shared_outage_never_falls_back_to_local(self):
        with patch("model_serving_svc.db.get_engine", return_value=None):
            with self.assertRaises(AdmissionRefused) as error:
                await acquire_shared_capacity(
                    tenant="a" * 64,
                    workload_class="interactive",
                    wait_seconds=0.1,
                    max_runtime_seconds=1,
                )
            self.assertEqual(error.exception.status, 503)

    async def test_late_sql_claim_is_released_on_queue_cancellation(self):
        statements = []

        class Result:
            def mappings(self):
                return []

            def scalar_one(self):
                time.sleep(0.04)
                return "active"

        class Engine:
            @contextlib.contextmanager
            def begin(self):
                yield self

            def execute(self, statement, params):
                statements.append(str(statement))
                return Result()

        policy = {
            "pool_slots": 3,
            "tenant_slots": 1,
            "background_slots": 1,
            "max_queued": 8,
            "tenant_queued": 2,
            "lease_seconds": 60,
        }
        with (
            patch.dict(
                os.environ,
                {
                    "AIVO_CAPACITY_RUNTIME_HARD_LIMIT_SECONDS": "30",
                    "AIVO_CAPACITY_POOL_ID": "synthetic",
                    "AIVO_SHARED_CAPACITY_POLICY": json.dumps(policy),
                },
            ),
            patch("model_serving_svc.db.get_engine", return_value=Engine()),
        ):
            task = asyncio.create_task(
                acquire_shared_capacity(
                    tenant="a" * 64,
                    workload_class="interactive",
                    wait_seconds=1,
                    max_runtime_seconds=1,
                )
            )
            await asyncio.sleep(0.01)
            task.cancel()
            with self.assertRaises(asyncio.CancelledError):
                await task
        self.assertTrue(
            any("UPDATE model_serving_capacity_requests" in s for s in statements)
        )

    def test_uncertain_runtime_retains_shared_lease_instead_of_claiming_gpu_cancellation(
        self,
    ):
        from model_serving_svc.shared_capacity import SharedCapacityLease

        lease = SharedCapacityLease(None, "synthetic", workload_class="interactive")
        lease.begin_runtime()
        lease.release()  # Does not access an engine or relax the shared counter.
        self.assertTrue(lease.runtime_unconfirmed)

    def test_capacity_metrics_accept_only_bounded_classes_and_publish_histogram_buckets(
        self,
    ):
        from model_serving_svc import capacity_metrics

        capacity_metrics.probe("interactive", "active", 0.1)
        with self.assertRaises(ValueError):
            capacity_metrics.probe("learner-raw-id", "active")
        text = "\n".join(
            capacity_metrics.text_lines(
                lambda labels: json.dumps(labels, sort_keys=True)
            )
        )
        self.assertIn("aivo_shared_capacity_wait_seconds_bucket", text)
        self.assertNotIn("learner-raw-id", text)
