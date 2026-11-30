"""Real-database Brain lifecycle E2E (WS1/WS8 closure).

create → review → approve → teach, against the REAL Postgres schema (the
same migrations production runs), with real access control — no mocked
sessions, no keyword-routed FakeDB. Proves the two release-gate claims the
offline tests could only assert against mocks:

  1. an UNAPPROVED LATEST revision cannot teach — the approved selector
     refuses it and can_teach() says no;
  2. an OLDER APPROVED revision stays pinned as the teaching revision
     while the newer one waits in review.

Approval evidence is checked in the durable rows themselves: the COPPA
consent + RAI acknowledgement land in xai_explanation, the version bumps,
and the parent_approved snapshot and one decision ledger entry are written.

Skips without a database (AIVO_TEST_DATABASE_URL / DATABASE_URL) — same
convention as the other DB-gated suites. Creates its own tenant/parent/
learner fixture rows and deletes them afterward.
"""
from __future__ import annotations

import os
import uuid

import pytest

DB_URL = os.environ.get("AIVO_TEST_DATABASE_URL") or os.environ.get("DATABASE_URL") or ""
# SQLAlchemy 2 refuses the libpq "postgres://" scheme CI's DATABASE_URL uses.
if DB_URL.startswith("postgres://"):
    DB_URL = "postgresql://" + DB_URL[len("postgres://") :]

pytestmark = pytest.mark.skipif(not DB_URL, reason="no test database configured")

if DB_URL:
    from fastapi import HTTPException
    from sqlalchemy import create_engine, text
    from sqlalchemy.orm import sessionmaker

    from brain_svc.contracts.approval_contract import can_teach
    from brain_svc.models.schemas import BrainAmendRequest, BrainApproveRequest, BrainDeclineRequest
    from brain_svc.routes import brain
    from brain_svc.routes.brain import (
        amend_brain,
        approve_brain,
        decline_brain,
        get_approved_brain_state,
        get_brain_review,
        get_brain_state,
    )

    engine = create_engine(DB_URL)
    SessionLocal = sessionmaker(bind=engine)


class _Auth:
    """Real PARENT claims — access control runs for real against the rows."""

    def __init__(self, sub: str, tenant_id: str):
        self.sub = sub
        self.user_id = sub
        self.email = "lifecycle-e2e@test.local"
        self.role = "PARENT"
        self.tenant_id = tenant_id


@pytest.fixture()
def fixture_rows(monkeypatch):
    """tenant → parent user → learner, deleted (with brain rows) afterward."""
    async def no_audit(**_event):
        return None

    monkeypatch.setattr(brain, "emit_brain_audit", no_audit)
    monkeypatch.setattr(brain, "_signal_contribution_acknowledgement", lambda *_args: None)
    monkeypatch.setattr(brain, "_init_learning_paths", lambda *_args: None)
    db = SessionLocal()
    tenant_id = str(uuid.uuid4())
    parent_id = str(uuid.uuid4())
    learner_id = str(uuid.uuid4())
    db.execute(
        text("INSERT INTO tenants (id, name, type) VALUES (:id, 'lifecycle-e2e', 'B2B_DISTRICT')"),
        {"id": tenant_id},
    )
    db.execute(
        text("""INSERT INTO users (id, tenant_id, name, role, email)
                VALUES (:id, :tid, 'Lifecycle Parent', 'PARENT', :email)"""),
        {"id": parent_id, "tid": tenant_id, "email": f"lifecycle-{parent_id[:8]}@test.local"},
    )
    db.execute(
        text(
            """INSERT INTO learners (id, tenant_id, user_id, parent_id, name)
               VALUES (:id, :tid, :uid, :pid, 'Lifecycle Learner')"""
        ),
        {"id": learner_id, "tid": tenant_id, "uid": parent_id, "pid": parent_id},
    )
    db.commit()
    try:
        yield db, tenant_id, parent_id, learner_id
    finally:
        db.rollback()
        for stmt in (
            "DELETE FROM brain_state_snapshots WHERE learner_id = :lid",
            "DELETE FROM brain_profile_approvals WHERE learner_id = :lid",
            "DELETE FROM brain_states WHERE learner_id = :lid",
            "DELETE FROM learner_adaptive_profiles WHERE learner_id = :lid",
            "DELETE FROM consents WHERE subject_id = :lid",
            "DELETE FROM learners WHERE id = :lid",
        ):
            db.execute(text(stmt), {"lid": learner_id})
        db.execute(text("DELETE FROM users WHERE id = :id"), {"id": parent_id})
        db.execute(text("DELETE FROM tenants WHERE id = :id"), {"id": tenant_id})
        db.commit()
        db.close()


def _insert_brain_row(db, tenant_id: str, learner_id: str, version: int, status: str) -> str:
    row_id = str(uuid.uuid4())
    db.execute(
        text(
            """INSERT INTO brain_states
                 (id, tenant_id, learner_id, version, approval_status,
                  mastery_levels, created_at, updated_at)
               VALUES
                 (:id, :tid, :lid, :v, CAST(:status AS brain_approval_status),
                  '{"math": 0.4}', NOW(), NOW())"""
        ),
        {"id": row_id, "tid": tenant_id, "lid": learner_id, "v": version, "status": status},
    )
    db.commit()
    return row_id


def _grant_consent(db, tenant_id: str, learner_id: str, parent_id: str):
    db.execute(
        text("""INSERT INTO consents (tenant_id, subject_id, consent_type, granted, actor_id, actor_role)
                VALUES (:tid, :lid, 'child_data_collection', true, :parent, 'PARENT')"""),
        {"tid": tenant_id, "lid": learner_id, "parent": parent_id},
    )
    db.commit()


def _decision(review, *, decision="approved", consent=True, rai=True):
    profile_id = review.get("learning_profile_revision_id")
    return BrainApproveRequest.model_validate({
        "parent_review": {
            "revision": {
                "brainId": str(review["id"]),
                "brainVersion": review["version"],
                "profileRevisionId": str(profile_id) if profile_id else None,
                "profileVersion": review.get("learning_profile_version"),
            },
            "decision": decision,
            "consentGiven": consent,
            "raiAcknowledged": rai,
            "consentVersion": "brain-review-consent-v1",
            "raiVersion": "brain-review-rai-v1",
        },
    })


def _ledger(db, learner_id: str):
    return db.execute(
        text("SELECT id, action, profile_revision, consent_version, rai_version "
             "FROM brain_profile_approvals WHERE learner_id = :lid"),
        {"lid": learner_id},
    ).mappings().all()


@pytest.mark.asyncio
async def test_create_review_approve_teach_with_pin_proof(fixture_rows):
    db, tenant_id, parent_id, learner_id = fixture_rows
    auth = _Auth(parent_id, tenant_id)

    # ── CREATE: the clone is born pending_parent_review (v1). ────────────
    _insert_brain_row(db, tenant_id, learner_id, 1, "pending_parent_review")

    # ── REVIEW: latest shows the pending revision; the TEACH GATE is shut —
    # the approved selector refuses, and can_teach agrees.
    latest = await get_brain_state(learner_id, db=db, auth=auth)
    assert latest["approvalStatus"] == "pending_parent_review"
    assert can_teach(latest["approvalStatus"]) is False
    with pytest.raises(HTTPException) as refused:
        await get_approved_brain_state(learner_id, db=db, auth=auth)
    assert refused.value.status_code == 404

    # ── APPROVE: the real route handler, real access control, real rows. ──
    _grant_consent(db, tenant_id, learner_id, parent_id)
    review = await get_brain_review(learner_id, db=db, auth=auth)
    result = await approve_brain(learner_id, _decision(review), db=db, auth=auth)
    assert result["status"] == "approved"
    assert result["decision_receipt"]["revision"]["brainId"] == str(review["id"])
    assert _ledger(db, learner_id) == [{
        "id": result["decision_receipt"]["id"], "action": "approved", "profile_revision": 1,
        "consent_version": "brain-review-consent-v1", "rai_version": "brain-review-rai-v1",
    }]

    # Approval evidence is DURABLE: consent + RAI in xai_explanation, the
    # version bumped, and the parent_approved snapshot written.
    row = db.execute(
        text("SELECT version, approval_status, xai_explanation FROM brain_states WHERE learner_id = :lid ORDER BY version DESC LIMIT 1"),
        {"lid": learner_id},
    ).mappings().first()
    assert row["approval_status"] == "approved"
    assert row["version"] == 2
    xai = row["xai_explanation"]
    assert xai["coppa_consent"]["consent_given"] is True
    assert xai["coppa_consent"]["parent_id"] == parent_id
    assert xai["rai_acknowledgement"]["rai_acknowledged"] is True
    snapshot = db.execute(
        text("SELECT trigger FROM brain_state_snapshots WHERE learner_id = :lid"),
        {"lid": learner_id},
    ).mappings().all()
    assert any(s["trigger"] == "parent_approved" for s in snapshot)

    # ── TEACH: the approved selector now serves it, and can_teach opens. ──
    teaching = await get_approved_brain_state(learner_id, db=db, auth=auth)
    assert teaching["approvalStatus"] == "approved"
    assert can_teach(teaching["approvalStatus"]) is True

    # ── PIN PROOF: a rebuild lands as a NEWER revision back in review. ────
    _insert_brain_row(db, tenant_id, learner_id, 3, "pending_parent_review")

    # Review surfaces see the new pending revision (latest-wins by design)…
    latest_now = await get_brain_state(learner_id, db=db, auth=auth)
    assert latest_now["version"] == 3
    assert latest_now["approvalStatus"] == "pending_parent_review"
    assert can_teach(latest_now["approvalStatus"]) is False

    # …but the TEACHING revision stays pinned to the OLDER approved one:
    # the unapproved latest never gains teaching authority.
    pinned = await get_approved_brain_state(learner_id, db=db, auth=auth)
    assert pinned["approvalStatus"] == "approved"
    assert pinned["version"] == 2

    # The query form (?approved=true) answers identically.
    pinned_query = await get_brain_state(learner_id, approved=True, db=db, auth=auth)
    assert pinned_query["version"] == 2


@pytest.mark.asyncio
async def test_approve_refuses_without_consent_or_rai_and_replays_after_response_loss(fixture_rows, monkeypatch):
    db, tenant_id, parent_id, learner_id = fixture_rows
    auth = _Auth(parent_id, tenant_id)
    _insert_brain_row(db, tenant_id, learner_id, 1, "pending_parent_review")
    review = await get_brain_review(learner_id, db=db, auth=auth)

    # Consent and RAI acknowledgement are hard server-side gates.
    with pytest.raises(HTTPException) as missing_review:
        await approve_brain(learner_id, BrainApproveRequest(consent_given=True, rai_acknowledged=True), db=db, auth=auth)
    assert missing_review.value.status_code == 422
    with pytest.raises(HTTPException) as no_consent:
        await approve_brain(learner_id, _decision(review, consent=False), db=db, auth=auth)
    assert no_consent.value.status_code == 400
    with pytest.raises(HTTPException) as no_rai:
        await approve_brain(learner_id, _decision(review, rai=False), db=db, auth=auth)
    assert no_rai.value.status_code == 400
    with pytest.raises(HTTPException) as no_active_guardian_consent:
        await approve_brain(learner_id, _decision(review), db=db, auth=auth)
    assert no_active_guardian_consent.value.status_code == 409
    assert _ledger(db, learner_id) == []

    # A stranger parent (real row, wrong parent) is refused by REAL access control.
    stranger = _Auth(str(uuid.uuid4()), tenant_id)
    with pytest.raises(HTTPException) as forbidden:
        await approve_brain(learner_id, _decision(review), db=db, auth=stranger)
    assert forbidden.value.status_code == 403

    _grant_consent(db, tenant_id, learner_id, parent_id)

    async def fail_after_commit(**_event):
        raise RuntimeError("simulated response failure after commit")

    monkeypatch.setattr(brain, "emit_brain_audit", fail_after_commit)
    with pytest.raises(RuntimeError, match="after commit"):
        await approve_brain(learner_id, _decision(review), db=db, auth=auth)
    db.rollback()
    replay = await approve_brain(learner_id, _decision(review), db=db, auth=auth)
    recorded = _ledger(db, learner_id)
    assert len(recorded) == 1
    assert replay["decision_receipt"]["id"] == recorded[0]["id"]
    assert replay["version"] == 2
    snapshots = db.execute(
        text("SELECT count(*) FROM brain_state_snapshots WHERE learner_id = :lid AND trigger = 'parent_approved'"),
        {"lid": learner_id},
    ).scalar_one()
    assert snapshots == 1
    with pytest.raises(HTTPException) as conflict:
        await approve_brain(learner_id, _decision(review, decision="declined"), db=db, auth=auth)
    assert conflict.value.status_code == 409


@pytest.mark.asyncio
async def test_decline_records_actual_checks_without_opening_teaching(fixture_rows):
    db, tenant_id, parent_id, learner_id = fixture_rows
    auth = _Auth(parent_id, tenant_id)
    _insert_brain_row(db, tenant_id, learner_id, 1, "pending_parent_review")
    review = await get_brain_review(learner_id, db=db, auth=auth)
    decision = _decision(review, decision="declined", consent=False, rai=True)

    with pytest.raises(HTTPException) as unversioned_decline:
        await decline_brain(learner_id, BrainDeclineRequest(reason="Set aside"), db=db, auth=auth)
    assert unversioned_decline.value.status_code == 422
    with pytest.raises(HTTPException) as unversioned_amend:
        await amend_brain(learner_id, BrainAmendRequest(parent_notes="New detail"), db=db, auth=auth)
    assert unversioned_amend.value.status_code == 422

    declined = await approve_brain(learner_id, decision, db=db, auth=auth)
    replay = await decline_brain(
        learner_id, BrainDeclineRequest(parent_review=decision.parent_review), db=db, auth=auth,
    )
    assert declined["decision_receipt"] == replay["decision_receipt"]
    assert declined["decision_receipt"]["consentGiven"] is False
    assert declined["decision_receipt"]["raiAcknowledged"] is True
    recorded = _ledger(db, learner_id)
    assert len(recorded) == 1 and recorded[0]["action"] == "declined"
    with pytest.raises(HTTPException) as refused:
        await get_approved_brain_state(learner_id, db=db, auth=auth)
    assert refused.value.status_code == 404


@pytest.mark.asyncio
async def test_approval_refuses_superseded_adaptive_profile(fixture_rows):
    db, tenant_id, parent_id, learner_id = fixture_rows
    auth = _Auth(parent_id, tenant_id)
    brain_id = _insert_brain_row(db, tenant_id, learner_id, 1, "pending_parent_review")
    first_profile_id = str(uuid.uuid4())
    insert_profile = text("""INSERT INTO learner_adaptive_profiles
        (id, tenant_id, learner_id, profile_version, enrolled_grade, target_curriculum_grade)
        VALUES (:id, :tenant, :learner, :version, '3', '3')""")
    db.execute(insert_profile, {"id": first_profile_id, "tenant": tenant_id, "learner": learner_id, "version": 1})
    db.execute(text("""UPDATE brain_states SET learning_profile_revision_id = :profile, learning_profile_version = 1
                       WHERE id = :id"""), {"profile": first_profile_id, "id": brain_id})
    _grant_consent(db, tenant_id, learner_id, parent_id)
    review = await get_brain_review(learner_id, db=db, auth=auth)
    db.execute(insert_profile, {"id": str(uuid.uuid4()), "tenant": tenant_id, "learner": learner_id, "version": 2})
    db.commit()

    with pytest.raises(HTTPException) as stale:
        await approve_brain(learner_id, _decision(review), db=db, auth=auth)
    assert stale.value.status_code == 409
    assert _ledger(db, learner_id) == []
    assert (await get_brain_review(learner_id, db=db, auth=auth))["approval_status"] == "pending_parent_review"
