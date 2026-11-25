"""Exercise the production operator endpoints without a model provider or production database."""
import asyncio
import os
import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from ai_svc.routes import budget_admin
from ai_svc.services.budget_caps import BudgetExceeded, BudgetLedger, FleetBudgetLedger


class OfflineEngine:
    def begin(self):
        raise ConnectionError("disconnected")


class AdminBudgetAuthorityTest(unittest.TestCase):
    def setUp(self):
        self.environment = patch.dict(os.environ, {"INTERNAL_SERVICE_TOKEN": "test-operator"})
        self.environment.start()
        self.addCleanup(self.environment.stop)
        self.ledger = object.__new__(FleetBudgetLedger)
        BudgetLedger.__init__(self.ledger, default_cap_usd=1, default_warn_usd=.5)
        self.ledger._engine = OfflineEngine()
        asyncio.run(BudgetLedger.record(self.ledger, "tenant-a", 115))
        app = FastAPI()
        app.include_router(budget_admin.router)
        self.client = TestClient(app)
        replacement = patch.object(budget_admin, "get_ledger", return_value=self.ledger)
        replacement.start()
        self.addCleanup(replacement.stop)
        self.headers = {"X-Internal-Service-Token": "test-operator"}

    def test_unavailable_read_does_not_report_replica_balance_as_fleet_balance(self):
        response = self.client.get("/api/ai/admin/budget/tenant-a", headers=self.headers)
        self.assertEqual(response.status_code, 503)
        self.assertNotIn("spend_cents", response.json())

    def test_unconfirmed_reset_preserves_local_floor(self):
        response = self.client.post("/api/ai/admin/budget/tenant-a/reset", headers=self.headers)
        self.assertEqual(response.status_code, 503)
        self.assertNotIn("reset", response.json())
        with self.assertRaises(BudgetExceeded):
            asyncio.run(BudgetLedger.check(self.ledger, "tenant-a"))

    def test_untrusted_caller_is_rejected_before_ledger_resolution(self):
        self.assertEqual(self.client.get("/api/ai/admin/budget/tenant-a").status_code, 401)
        self.assertEqual(self.client.post("/api/ai/admin/budget/tenant-a/reset").status_code, 401)
        budget_admin.get_ledger.assert_not_called()
