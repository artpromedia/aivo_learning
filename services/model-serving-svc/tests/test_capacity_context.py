import hashlib
import json
import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from model_serving_svc.capacity_context import (
    CapacityContextRejected,
    validate_capacity_claims,
    verify_capacity_context,
)
from model_serving_svc.shared_capacity import configured_policy


class CapacityContextTests(unittest.TestCase):
    def setUp(self):
        self.body = {"prompt": "synthetic", "tenantId": "untrusted-payload"}
        self.principal = SimpleNamespace(
            auth_mode="identity", subject="verified-ai-service"
        )
        self.claims = {
            "sub": self.principal.subject,
            "aud": "aivo:model-serving:capacity/v1",
            "modelId": "model",
            "iat": 100,
            "nbf": 100,
            "exp": 130,
            "bodySha256": hashlib.sha256(
                json.dumps(self.body, sort_keys=True, separators=(",", ":")).encode()
            ).hexdigest(),
            "tenantBoundaryHash": "a" * 64,
            "workloadClass": "interactive",
        }

    def check(self, **overrides):
        with patch.dict(
            os.environ, {"AIVO_CAPACITY_CONTEXT_ISSUER": "capacity-issuer"}
        ):
            return validate_capacity_claims(
                {**self.claims, **overrides},
                issuer="capacity-issuer",
                principal=self.principal,
                model_id="model",
                body=self.body,
                now=110,
            )

    def test_verified_tenant_ignores_raw_payload_bucket(self):
        self.assertEqual(self.check(), ("a" * 64, "interactive"))

    def test_stale_changed_body_model_parent_and_class_are_rejected(self):
        with patch("model_serving_svc.workload_identity.get_state", return_value=SimpleNamespace(trust=lambda *_: None)), self.assertRaisesRegex(CapacityContextRejected, "trust_unavailable"):
            verify_capacity_context("synthetic", self.principal, "model", self.body)
        for changes in [
            {"exp": 109},
            {"bodySha256": "b" * 64},
            {"sub": "different-service"},
            {"modelId": "other"},
            {"workloadClass": "premium-bypass"},
            {"iat": True},
        ]:
            with self.assertRaises(CapacityContextRejected):
                self.check(**changes)

    def test_shared_policy_reserves_capacity_and_covers_runtime_horizon(self):
        policy = {
            "pool_slots": 4,
            "tenant_slots": 2,
            "background_slots": 1,
            "max_queued": 16,
            "tenant_queued": 4,
            "lease_seconds": 60,
        }
        with patch.dict(
            os.environ,
            {
                "AIVO_CAPACITY_RUNTIME_HARD_LIMIT_SECONDS": "30",
                "AIVO_CAPACITY_POOL_ID": "controlled-pool",
                "AIVO_SHARED_CAPACITY_POLICY": json.dumps(policy),
            },
        ):
            self.assertEqual(configured_policy(30)[1], policy)
            with self.assertRaises(ValueError):
                configured_policy(31)
