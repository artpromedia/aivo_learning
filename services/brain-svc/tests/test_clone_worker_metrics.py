"""Phase 12 observability — clone-worker park metrics (ADR 0014 Decision 7).

Pins:
  * every park decision increments clone_waiting_required_inputs_total with a
    bounded, PII-safe reason label: consent_missing / readiness_unavailable /
    the blocker-code FAMILY (text before any ':' detail);
  * one park with N distinct blocker families counts each family once
    (duplicate codes and ':'-detailed variants collapse to the family);
  * every readiness recheck call records one observation into the
    clone_readiness_recheck_duration_seconds histogram — including the
    fail-closed unreachable path;
  * /metrics exposition includes histogram buckets, _sum and _count (the
    vendored exporter must not silently drop histograms).

Same MagicMock dispatching-db style as tests/test_clone_worker_readiness.py.
"""
from unittest.mock import MagicMock

import pytest

import brain_svc.services.clone_job_worker as worker_module
from brain_svc._observability import (
    _counters,
    export_metrics,
    record_histogram,
    reset_metrics_for_test,
)
from brain_svc.services.clone_job_worker import (
    CLONE_WAITING_METRIC,
    park_reason_families,
    process_one_job,
)


class _R:
    def __init__(self, first=None, mapping=None, mappings_all=None, rowcount=1):
        self._first = first
        self._mapping = mapping
        self._all = mappings_all if mappings_all is not None else ([] if mapping is None else [mapping])
        self.rowcount = rowcount

    def first(self):
        return self._first

    def scalar(self):
        return self._first[0] if self._first else None

    def mappings(self):
        m = MagicMock()
        m.first.return_value = self._mapping
        m.all.return_value = self._all
        return m


def _db(handlers):
    db = MagicMock()
    db.executed = []

    def execute(query, params=None):
        sql = " ".join(str(query).split())
        db.executed.append((sql, params))
        for substring, result in handlers:
            if substring in sql:
                return result() if callable(result) else result
        return _R(rowcount=1)

    db.execute.side_effect = execute
    return db


JOB = {
    "id": "bcj_m1",
    "tenant_id": "t_1",
    "learner_id": "lrn_1",
    "profile_revision": 3,
    "retry_count": 0,
    "status": "generating_profile",
    "updated_at": None,
    "policy_version": None,
}

CONSENT_OK = ("FROM consents", _R(first=(1,)))
CONSENT_MISSING = ("FROM consents", _R(first=None))
APPROVED_NONE = ("review_status = 'approved'", _R(mapping=None))


def _patch_readiness(monkeypatch, result):
    async def _fetch(learner_id):
        return result

    monkeypatch.setattr(worker_module, "fetch_baseline_readiness", _fetch)


def _park_counts() -> dict[str, float]:
    """{reason: value} snapshot of the park counter."""
    import json

    return {
        json.loads(labels_json).get("reason", ""): value
        for labels_json, value in _counters.get(CLONE_WAITING_METRIC, {}).items()
    }


@pytest.fixture(autouse=True)
def _clean_metrics():
    reset_metrics_for_test()
    yield
    reset_metrics_for_test()


@pytest.fixture
def clone_spy(monkeypatch):
    calls = {}

    def _clone(db, request):
        calls["request"] = request
        return calls.get("result", {"id": "bs_new", "version": 1})

    import brain_svc.services.clone_pipeline as pipeline

    monkeypatch.setattr(pipeline, "clone_brain", _clone)
    return calls


# ── park counter ─────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_consent_park_counts_consent_missing(monkeypatch, clone_spy):
    _patch_readiness(monkeypatch, {"canFinalize": True, "blockers": []})
    db = _db([CONSENT_MISSING])
    assert await process_one_job(db, dict(JOB)) == "awaiting_required_inputs"
    assert _park_counts() == {"consent_missing": 1.0}


@pytest.mark.asyncio
async def test_readiness_unavailable_park_counts_and_records_latency(monkeypatch, clone_spy):
    _patch_readiness(monkeypatch, None)
    db = _db([CONSENT_OK])
    assert await process_one_job(db, dict(JOB)) == "awaiting_required_inputs"
    assert _park_counts() == {"readiness_unavailable": 1.0}
    text = export_metrics()
    assert "clone_readiness_recheck_duration_seconds_count 1" in text


@pytest.mark.asyncio
async def test_blocked_park_counts_one_per_blocker_family(monkeypatch, clone_spy):
    _patch_readiness(monkeypatch, {
        "canFinalize": False,
        "policyHash": "sha256:x",
        "blockers": [
            {"code": "teacher_assessment_not_canonically_completed", "requirementId": "req_1"},
            {"code": "teacher_assessment_not_canonically_completed:detail_2", "requirementId": "req_2"},
            {"code": "relationship_suspended", "requirementId": "req_3"},
        ],
    })
    db = _db([CONSENT_OK])
    assert await process_one_job(db, dict(JOB)) == "awaiting_required_inputs"
    # ':'-detailed variants collapse into their family; families dedupe.
    assert _park_counts() == {
        "teacher_assessment_not_canonically_completed": 1.0,
        "relationship_suspended": 1.0,
    }


@pytest.mark.asyncio
async def test_successful_build_counts_no_park_but_records_latency(monkeypatch, clone_spy):
    _patch_readiness(monkeypatch, {"canFinalize": True, "policyHash": "h", "blockers": []})
    db = _db([CONSENT_OK, APPROVED_NONE])
    assert await process_one_job(db, dict(JOB)) == "review_required"
    assert _park_counts() == {}
    assert "clone_readiness_recheck_duration_seconds_count 1" in export_metrics()


def test_park_reason_families_bounded_and_never_empty():
    assert park_reason_families({"blockers": [{"code": "a:x"}, {"code": "a:y"}, {"code": "b"}]}) == ["a", "b"]
    assert park_reason_families({"blockers": [{"notACode": True}]}) == ["not_finalizable"]
    assert park_reason_families({}) == ["not_finalizable"]


# ── histogram exposition ─────────────────────────────────────────────────────

def test_export_metrics_emits_histogram_buckets_sum_count():
    record_histogram("clone_readiness_recheck_duration_seconds", 0.2)
    record_histogram("clone_readiness_recheck_duration_seconds", 3.0)
    text = export_metrics()
    assert "# TYPE clone_readiness_recheck_duration_seconds histogram" in text
    # 0.2 lands in le=0.25 and every larger bucket; 3.0 only from le=5 up.
    assert 'clone_readiness_recheck_duration_seconds_bucket{le="0.25"} 1' in text
    assert 'clone_readiness_recheck_duration_seconds_bucket{le="5"} 2' in text
    assert 'clone_readiness_recheck_duration_seconds_bucket{le="+Inf"} 2' in text
    assert "clone_readiness_recheck_duration_seconds_sum 3.2" in text
    assert "clone_readiness_recheck_duration_seconds_count 2" in text


def test_export_metrics_emits_labeled_histogram_series():
    record_histogram("http_request_duration_seconds", 0.01, {"method": "GET", "path": "/x"})
    text = export_metrics()
    assert 'http_request_duration_seconds_bucket{method="GET",path="/x",le="0.025"} 1' in text
    assert 'http_request_duration_seconds_count{method="GET",path="/x"} 1' in text
