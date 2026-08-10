"""ADR 0012 consolidation machinery (GL-A1-2/3/4) — drift detection between
the legacy web lifecycle store and the canonical brain_states, and the
provenance-preserving backfill.

Pins:
  * classification: missing_canonical / approval_mismatch / status_conflict,
    with honest scanned/truncated accounting;
  * the sweep is cadence-bounded and exception-safe (observability, never
    control flow);
  * backfill flips migrate ONLY the approval (with web-row provenance in the
    snapshot), re-checking state at apply time; missing canonical rows get a
    clone job ENQUEUED (built through the real gates), never fabricated;
    declines against teachable rows are surfaced for humans, not automated;
  * dry-run applies nothing and says so.
"""
from typing import ClassVar
from unittest.mock import MagicMock

import brain_svc.services.consolidation as consolidation
from brain_svc.services.consolidation import (
    detect_drift,
    execute_backfill,
    maybe_run_drift_sweep,
    plan_backfill,
)


class _R:
    def __init__(self, first=None, mapping=None, mappings_all=None, rowcount=1):
        self._first = first
        self._mapping = mapping
        self._all = mappings_all if mappings_all is not None else ([] if mapping is None else [mapping])
        self.rowcount = rowcount

    def first(self):
        return self._first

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
                return result(params) if callable(result) else result
        return _R(rowcount=1)

    db.execute.side_effect = execute
    return db


def _web_row(learner, status="approved", approved=True, revision=2):
    return {
        "id": f"lbp_{learner}",
        "learner_id": learner,
        "tenant_id": "t_1",
        "approval_status": status,
        "approved_by_parent": approved,
        "revision": revision,
        "updated_at": "2026-08-01T00:00:00Z",
    }


def _canonical_router(states):
    """brain_states lookup keyed by learner id → {approval_status, ...}."""

    def route(params):
        lid = params["lid"]
        row = states.get(lid)
        return _R(mapping=row)

    return route


class TestDetectDrift:
    def test_classifies_all_three_drift_classes(self):
        web_rows = [
            _web_row("lrn_missing"),                                  # no canonical row
            _web_row("lrn_mismatch"),                                 # canonical pending
            _web_row("lrn_conflict", status="declined", approved=False),  # canonical teachable
            _web_row("lrn_fine"),                                     # canonical approved
        ]
        canonical = {
            "lrn_mismatch": {"id": "bs_2", "approval_status": "pending_parent_review", "version": 1},
            "lrn_conflict": {"id": "bs_3", "approval_status": "approved", "version": 4},
            "lrn_fine": {"id": "bs_4", "approval_status": "approved", "version": 2},
        }
        db = _db([
            ("FROM learner_brain_profiles", _R(mappings_all=web_rows)),
            ("FROM brain_states", _canonical_router(canonical)),
        ])
        report = detect_drift(db)
        assert report["counts"] == {
            "missing_canonical": 1,
            "approval_mismatch": 1,
            "status_conflict": 1,
        }
        assert report["scanned"] == 4
        assert report["truncated"] is False
        mismatch = report["samples"]["approval_mismatch"][0]
        assert mismatch["learnerId"] == "lrn_mismatch"
        assert mismatch["canonicalStatus"] == "pending_parent_review"

    def test_capped_scan_reports_truncation(self):
        web_rows = [_web_row(f"lrn_{i}") for i in range(5)]
        db = _db([
            ("FROM learner_brain_profiles", _R(mappings_all=web_rows)),
            ("FROM brain_states", _canonical_router({})),
        ])
        report = detect_drift(db, limit=3)
        assert report["scanned"] == 3
        assert report["truncated"] is True


class TestSweep:
    def test_sweep_is_cadence_bounded(self, monkeypatch):
        monkeypatch.setitem(consolidation._sweep_state, "last", None)
        db = _db([
            ("FROM learner_brain_profiles", _R(mappings_all=[])),
        ])
        assert maybe_run_drift_sweep(db) is not None
        # Immediately again: inside the interval → skipped.
        assert maybe_run_drift_sweep(db) is None
        assert maybe_run_drift_sweep(db, force=True) is not None

    def test_sweep_failure_never_raises(self, monkeypatch):
        monkeypatch.setitem(consolidation._sweep_state, "last", None)
        db = MagicMock()
        db.execute.side_effect = RuntimeError("db down")
        assert maybe_run_drift_sweep(db) is None


class TestBackfill:
    def _drifted_db(self, canonical_states):
        web_rows = [
            _web_row("lrn_missing"),
            _web_row("lrn_mismatch"),
            _web_row("lrn_conflict", status="declined", approved=False),
        ]
        return _db([
            ("FROM learner_brain_profiles", _R(mappings_all=web_rows)),
            ("FROM brain_states", _canonical_router(canonical_states)),
            ("FROM brain_clone_jobs", _R(first=None)),
        ])

    CANONICAL: ClassVar[dict] = {
        "lrn_mismatch": {"id": "bs_2", "approval_status": "pending_parent_review", "version": 1},
        "lrn_conflict": {"id": "bs_3", "approval_status": "approved", "version": 4},
    }

    def test_plan_derives_one_action_per_drift_row(self):
        db = self._drifted_db(self.CANONICAL)
        actions = plan_backfill(db)
        kinds = sorted(a["action"] for a in actions)
        assert kinds == ["enqueue_build", "flip_approval", "manual_review"]

    def test_dry_run_applies_nothing(self):
        db = self._drifted_db(self.CANONICAL)
        actions = plan_backfill(db)
        result = execute_backfill(db, actions, dry_run=True)
        assert result["dryRun"] is True
        assert result["applied"] == 0
        assert not any(
            "UPDATE brain_states" in s or "INSERT INTO brain_clone_jobs" in s
            for s, _ in db.executed
        )

    def test_apply_flips_approval_with_provenance_and_enqueues_build(self):
        db = self._drifted_db(self.CANONICAL)
        actions = plan_backfill(db)
        result = execute_backfill(db, actions, dry_run=False)
        assert result["applied"] == 2  # flip + enqueue; manual_review skipped
        flip_sql = [s for s, _ in db.executed if "UPDATE brain_states" in s]
        assert flip_sql and "approval_status NOT IN" in flip_sql[0], (
            "the flip must re-check state at apply time"
        )
        snap = [p for s, p in db.executed if "brain_state_snapshots" in s]
        snap_sql = next(s for s, _ in db.executed if "brain_state_snapshots" in s)
        assert snap and "consolidation_backfill" in snap_sql
        assert "webProfileId" in (snap[0]["snap"] or "")
        job_inserts = [p for s, p in db.executed if "INSERT INTO brain_clone_jobs" in s]
        assert len(job_inserts) == 1
        manual = [r for r in result["receipts"] if r["action"] == "manual_review"]
        assert manual[0]["applied"] is False
        assert manual[0]["skippedReason"] == "requires_human_decision"

    def test_enqueue_skips_when_open_job_exists(self):
        web_rows = [_web_row("lrn_missing")]
        db = _db([
            ("FROM learner_brain_profiles", _R(mappings_all=web_rows)),
            ("FROM brain_states", _canonical_router({})),
            ("FROM brain_clone_jobs", _R(first=("bcj_open",))),
        ])
        actions = plan_backfill(db)
        result = execute_backfill(db, actions, dry_run=False)
        assert result["applied"] == 0
        assert result["receipts"][0]["skippedReason"] == "open_job_exists"
