"""Sprint C-06 — approve / amend / decline emit audit events in parity with
BRAIN_CLONED.

Before this sprint only the clone route emitted an audit event; the parent's
approval (the most consequential act) left no hash-chained trail. These tests
capture the emit_brain_audit call the handlers now make and assert the event
type + payload.

Same direct-call pattern as test_approve_rai_gate.py.

Run with: pytest services/brain-svc/tests/test_approve_audit_event.py -v
"""
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest

import brain_svc.routes.brain as brain_module
from brain_svc.models.schemas import (
    BrainAmendRequest,
    BrainApproveRequest,
    BrainDeclineRequest,
    ParentBrainReviewDecision,
)
from brain_svc.routes.brain import amend_brain, approve_brain, decline_brain


def _fake_auth(sub: str = "parent_123", role: str = "PARENT"):
    return SimpleNamespace(sub=sub, role=role, user_id=sub, tenant_id="t_1")


def _parent_review(version: int, decision: str = "approved") -> ParentBrainReviewDecision:
    return ParentBrainReviewDecision.model_validate({
        "revision": {"brainId": "bs_1", "brainVersion": version, "profileRevisionId": None, "profileVersion": None},
        "decision": decision,
        "consentGiven": decision == "approved",
        "raiAcknowledged": decision == "approved",
        "consentVersion": "brain-review-consent-v1",
        "raiVersion": "brain-review-rai-v1",
    })


def _fake_db_with_brain(version: int = 1):
    """MagicMock Session returning one pending brain row from SELECT; the
    PARENT-scope SELECT is satisfied by returning a parent_id matching auth."""
    db = MagicMock()
    brain_row = {
        "id": "bs_1",
        "tenant_id": "t_1",
        "version": version,
        "approval_status": "pending_parent_review",
        "mastery_levels": {"math": 0.5},
        "active_accommodations": [],
        "active_tutors": [],
        "xai_explanation": {},
        "disability_signals": {},
        "functioning_level_profile": {"level": "STANDARD"},
        "iep_profile": None,
        "sensory_profile": None,
        "functional_curriculum": None,
        "episodic_memory": [],
        "visual_identity": None,
        # _verify_parent_access for PARENT role reads parent_id from a learner
        # row; first() returns this same mapping, so parent_id must match auth.
        "parent_id": "parent_123",
    }
    select_result = MagicMock()
    select_result.mappings.return_value.first.return_value = brain_row
    # _verify_parent_access uses .first() (not .mappings().first()) on the
    # learners SELECT — return a tuple whose [0] is the matching parent id.
    select_result.first.return_value = ("parent_123",)
    not_found = MagicMock()
    not_found.first.return_value = None
    not_found.mappings.return_value.first.return_value = None

    def execute(statement, _params=None):
        sql = " ".join(str(statement).split())
        if sql.startswith("SELECT id FROM brain_profile_approvals") or "FROM learner_adaptive_profiles" in sql:
            return not_found
        return select_result

    db.execute.side_effect = execute
    return db


class _AuditSpy:
    def __init__(self):
        self.calls = []

    async def __call__(self, **kwargs):
        self.calls.append(kwargs)
        return None


@pytest.fixture
def audit_spy(monkeypatch):
    spy = _AuditSpy()
    monkeypatch.setattr(brain_module, "emit_brain_audit", spy, raising=False)
    monkeypatch.setattr(brain_module, "_signal_contribution_acknowledgement", lambda *_args: None)
    monkeypatch.setattr(brain_module, "_init_learning_paths", lambda *_args: None)
    return spy


class TestApproveAuditEvent:
    @pytest.mark.asyncio
    async def test_approve_emits_brain_approved(self, audit_spy):
        request = BrainApproveRequest(parent_review=_parent_review(4))
        result = await approve_brain(
            learner_id="lr_1",
            request=request,
            db=_fake_db_with_brain(version=4),
            auth=_fake_auth(),
        )
        events = [c for c in audit_spy.calls if c.get("event_type") == "BRAIN_APPROVED"]
        assert len(events) == 1, f"expected one BRAIN_APPROVED, got {audit_spy.calls}"
        ev = events[0]
        assert ev["learner_id"] == "lr_1"
        assert ev["actor_user_id"] == "parent_123"
        assert ev["details"]["consent_version"] == "brain-review-consent-v1"
        assert ev["details"]["rai_version"] == "brain-review-rai-v1"
        assert ev["details"]["receipt_id"] == result["decision_receipt"]["id"]
        # New version is the reviewed version + 1.
        assert ev["details"]["version"] == 5

    @pytest.mark.asyncio
    async def test_service_amend_emits_brain_amended(self, audit_spy):
        await amend_brain(
            learner_id="lr_1",
            request=BrainAmendRequest(parent_notes="Add context: loves dinosaurs."),
            db=_fake_db_with_brain(version=2),
            auth=_fake_auth(sub="service", role="service"),
        )
        events = [c for c in audit_spy.calls if c.get("event_type") == "BRAIN_AMENDED"]
        assert len(events) == 1
        assert events[0]["details"]["version"] == 3
        assert events[0]["actor_role"] == "service"

    @pytest.mark.asyncio
    async def test_decline_emits_brain_declined(self, audit_spy):
        result = await decline_brain(
            learner_id="lr_1",
            request=BrainDeclineRequest(parent_review=_parent_review(1, decision="declined")),
            db=_fake_db_with_brain(version=1),
            auth=_fake_auth(),
        )
        events = [c for c in audit_spy.calls if c.get("event_type") == "BRAIN_DECLINED"]
        assert len(events) == 1
        assert events[0]["details"]["receipt_id"] == result["decision_receipt"]["id"]
        assert events[0]["details"]["version"] == 2
