"""POST /api/brain/internal/clone-jobs/run-pass — the synchronous worker-pass
ops lever.

Pins the contract: service-token-only with the identical fail-closed posture
as /internal/readiness-recheck (503 unconfigured, 401 mismatch), delegates to
run_worker_pass (the exact code path the polling loop runs), honours a bounded
batchLimit, and answers the pass counters verbatim under "stats".
"""
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException

import brain_svc.routes.brain as brain_module
from brain_svc.routes.brain import clone_jobs_run_pass


@pytest.mark.asyncio
async def test_run_pass_fails_closed_when_token_unconfigured(monkeypatch):
    monkeypatch.delenv("INTERNAL_SERVICE_TOKEN", raising=False)
    with pytest.raises(HTTPException) as err:
        await clone_jobs_run_pass(body={}, db=MagicMock(), x_service_token="anything")
    assert err.value.status_code == 503


@pytest.mark.asyncio
async def test_run_pass_rejects_wrong_token(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "sekrit")
    for presented in (None, "", "wrong"):
        with pytest.raises(HTTPException) as err:
            await clone_jobs_run_pass(body={}, db=MagicMock(), x_service_token=presented)
        assert err.value.status_code == 401


@pytest.mark.asyncio
async def test_run_pass_runs_one_worker_pass_and_returns_stats(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "sekrit")
    seen = {}
    counters = {"claimed": 1, "review_required": 0, "superseded": 0, "awaiting": 0, "requeued": 0, "failed": 0}

    async def _spy(db, batch_limit=10):
        seen["batch_limit"] = batch_limit
        return counters

    monkeypatch.setattr(brain_module, "run_worker_pass", _spy)
    result = await clone_jobs_run_pass(body={}, db=MagicMock(), x_service_token="sekrit")
    assert result == {"stats": counters}
    assert seen["batch_limit"] == 10


@pytest.mark.asyncio
async def test_run_pass_bounds_batch_limit(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "sekrit")
    seen = {}

    async def _spy(db, batch_limit=10):
        seen["batch_limit"] = batch_limit
        return {"claimed": 0}

    monkeypatch.setattr(brain_module, "run_worker_pass", _spy)

    await clone_jobs_run_pass(body={"batchLimit": 25}, db=MagicMock(), x_service_token="sekrit")
    assert seen["batch_limit"] == 25

    # Out-of-range and non-int values fall back to the default, never crash.
    for bad in (0, -5, 101, "9", None, 3.5):
        await clone_jobs_run_pass(body={"batchLimit": bad}, db=MagicMock(), x_service_token="sekrit")
        assert seen["batch_limit"] == 10
