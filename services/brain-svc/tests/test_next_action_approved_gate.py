"""REGRESSION: GET /api/brain/{learner_id}/next-action must adapt only from a
teach-gate-passing Brain revision.

Defect pinned here: the route selected `ORDER BY version DESC LIMIT 1` with no
approval filter, so a learner whose ONLY revision was pending_parent_review
(or declined) received a recommendation derived from mastery data no human had
approved — violating the invariant that no learned adaptation may depend on
ambiguous Brain state. The route now filters
`approval_status IN ('approved','amended')` (mirroring canTeach) and treats a
learner with no approved revision exactly like a learner with no Brain at all:
the cold-start suggestion, never unapproved-state-derived output.

Same direct-call + mocked-session pattern as
test_baseline_prerequisite_and_approved_read.py.
"""
import json
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest

import brain_svc.routes.brain as brain_module
from brain_svc.routes.brain import get_next_action


def _fake_auth(sub="parent_123", role="PARENT"):
    return SimpleNamespace(sub=sub, role=role, user_id=sub, tenant_id="t_1")


class _R:
    def __init__(self, mapping=None):
        self._mapping = mapping

    def mappings(self):
        m = MagicMock()
        m.first.return_value = self._mapping
        return m


def _db_returning(mapping):
    db = MagicMock()
    db.executed = []

    def execute(query, params=None):
        sql = " ".join(str(query).split())
        db.executed.append(sql)
        return _R(mapping)

    db.execute.side_effect = execute
    return db


@pytest.fixture(autouse=True)
def bypass_access(monkeypatch):
    monkeypatch.setattr(brain_module, "_verify_parent_access", lambda *a, **k: None)


@pytest.mark.asyncio
async def test_next_action_query_filters_on_teach_gate():
    db = _db_returning(None)
    await get_next_action("lrn_1", db=db, auth=_fake_auth())
    brain_reads = [s for s in db.executed if "FROM brain_states" in s]
    assert brain_reads, "route must read brain_states"
    for sql in brain_reads:
        assert "approval_status IN ('approved', 'amended')" in sql, (
            "next-action must never select a revision that fails the teach gate"
        )


@pytest.mark.asyncio
async def test_no_approved_revision_yields_cold_start_not_adaptation():
    """The db double returns None (as the filtered query would for a learner
    whose only revision is pending_parent_review): the route must answer the
    generic cold-start suggestion, not mastery-derived output."""
    db = _db_returning(None)
    result = await get_next_action("lrn_1", db=db, auth=_fake_auth())
    assert result["tutorKey"] == "nova"
    assert result["title"].startswith("Start learning")


@pytest.mark.asyncio
async def test_approved_revision_drives_weakest_domain_selection():
    approved_row = {
        "id": "bs_1",
        "learner_id": "lrn_1",
        "version": 3,
        "approval_status": "approved",
        "mastery_scores": json.dumps({"science": 20, "math": 80}),
    }
    db = _db_returning(approved_row)
    result = await get_next_action("lrn_1", db=db, auth=_fake_auth())
    assert result["tutorKey"] == "spark"
    assert result["title"].startswith("Continue with")
