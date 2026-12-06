"""CX1 fixture-only verification against the fully migrated PostgreSQL schema."""

import json
import os
from uuid import uuid4

import httpx
import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from brain_svc import auth
from brain_svc.models.schemas import BrainCloneRequest, RecommendationResolve
from brain_svc.routes import recommendations
from brain_svc.services import clone_pipeline, master_brain, plan_tutor_entitlements
from brain_svc.services.legacy_seed_amendments import (
    RESTORATION_SOURCE,
    propose_legacy_seed_amendments,
)

DB_URL = os.environ.get("AIVO_TEST_DATABASE_URL") or os.environ.get("DATABASE_URL") or ""
DB_URL = DB_URL.replace("postgres://", "postgresql://", 1) if DB_URL.startswith("postgres://") else DB_URL
LEGACY_LEVELS = ("SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC")


@pytest.fixture()
def fixtures():
    if not DB_URL:
        pytest.skip("no test database configured")
    engine = create_engine(DB_URL)
    with Session(engine) as db:
        tenant, parent = str(uuid4()), str(uuid4())
        learners = {level: str(uuid4()) for level in (*LEGACY_LEVELS, "DISCOVERY", "STANDARD", "NEW")}
        db.execute(
            text("INSERT INTO tenants (id, name, type) VALUES (:tenant, 'CX1 synthetic fixtures', 'B2C_FAMILY')"),
            {"tenant": tenant},
        )
        db.execute(
            text("INSERT INTO users (id, name, role, email) VALUES (:parent, 'CX1 Parent', 'PARENT', :email)"),
            {"parent": parent, "email": f"cx1-{parent}@test.local"},
        )
        db.execute(
            text("""INSERT INTO learners (id, tenant_id, user_id, parent_id, name)
                    VALUES (:learner, :tenant, :parent, :parent, 'CX1 Fixture')"""),
            [{"learner": learner, "tenant": tenant, "parent": parent} for learner in learners.values()],
        )
        db.commit()
        try:
            yield db, tenant, parent, learners
        finally:
            db.rollback()
            for table in ("brain_recommendations", "brain_state_snapshots", "brain_states", "discovery_brain_registry"):
                db.execute(text(f"DELETE FROM {table} WHERE learner_id = ANY(CAST(:ids AS uuid[]))"), {"ids": list(learners.values())})
            db.execute(text("DELETE FROM learners WHERE id = ANY(CAST(:ids AS uuid[]))"), {"ids": list(learners.values())})
            db.execute(text("DELETE FROM users WHERE id = :parent"), {"parent": parent})
            db.execute(text("DELETE FROM tenants WHERE id = :tenant"), {"tenant": tenant})
            db.commit()
    engine.dispose()


def _create_legacy_brains(db, tenant, learners):
    for fixture, learner in learners.items():
        level = "NON_VERBAL" if fixture == "DISCOVERY" else "SUPPORTED" if fixture == "NEW" else fixture
        profile = {"level": level}
        if fixture == "NEW":
            profile["seed_generation"] = "support_profile_v1"
        db.execute(text("""
            INSERT INTO brain_states (tenant_id, learner_id, mastery_levels, functioning_level_profile,
                active_tutors, active_accommodations, functional_curriculum, approval_status, version)
            VALUES (:tenant, :learner, '{"math": 0.8, "communication": 0.6}'::jsonb, CAST(:profile AS jsonb),
                '["nova"]'::jsonb, '["switch_scanning"]'::jsonb, '{"life_skills":["observed"]}'::jsonb, 'approved', 1)
            """), {"tenant": tenant, "learner": learner, "profile": json.dumps(profile)})
    db.execute(text("""
        INSERT INTO discovery_brain_registry (tenant_id, learner_id, brain_id)
        VALUES (:tenant, :learner, :brain)
        """), {"tenant": tenant, "learner": learners["DISCOVERY"], "brain": str(uuid4())})
    db.commit()


@pytest.mark.asyncio
async def test_amendment_job_and_parent_resolution_against_real_schema(fixtures, monkeypatch):
    db, tenant, parent, learners = fixtures
    _create_legacy_brains(db, tenant, learners)
    def resolve(_tenant, _learner):
        return frozenset({"nova", "sage", "atlas"})

    # Scope is authoritative and cannot be overridden by passing foreign learner IDs.
    assert not propose_legacy_seed_amendments(
        db, str(uuid4()), learner_ids=list(learners.values()), resolve_entitlements=resolve,
    ).affected
    waiting = propose_legacy_seed_amendments(
        db, tenant, learner_ids=[learners["SUPPORTED"]], resolve_entitlements=lambda *_args: None,
    )
    assert (waiting.affected, waiting.proposed, waiting.entitlement_unavailable) == (1, 0, 1)

    result = propose_legacy_seed_amendments(db, tenant, learner_ids=list(learners.values()), resolve_entitlements=resolve)
    assert (result.affected, result.proposed, result.discovery_managed) == (5, 4, 1)
    repeated = propose_legacy_seed_amendments(db, tenant, learner_ids=list(learners.values()), resolve_entitlements=resolve)
    assert (repeated.proposed, repeated.already_proposed, repeated.discovery_managed) == (0, 4, 1)
    db.commit()
    assert db.execute(text("""
        SELECT count(*) FROM brain_states WHERE tenant_id = :tenant
          AND version = 1 AND active_tutors = '["nova"]'::jsonb
        """), {"tenant": tenant}).scalar_one() == len(learners)

    parent_auth = auth.AuthClaims(sub=parent, email="", role="PARENT", tenant_id=tenant)
    assert await recommendations.list_recommendations(learners["DISCOVERY"], db=db, auth=parent_auth) == []
    learner = learners["NON_VERBAL"]
    [proposal] = await recommendations.list_recommendations(learner, status="PENDING", db=db, auth=parent_auth)
    assert proposal["payload"]["source"] == RESTORATION_SOURCE
    assert proposal["payload"]["delta"] == {
        "added_skills": ["ela", "science", "history", "coding"],
        "added_tutors": ["atlas", "sage"],
    }
    recommendation_id = str(proposal["id"])
    decision = RecommendationResolve(status="APPROVED")
    stranger = auth.AuthClaims(sub=str(uuid4()), email="", role="PARENT", tenant_id=tenant)
    with pytest.raises(HTTPException) as unauthorized:
        await recommendations.resolve_recommendation(recommendation_id, decision, db, stranger)
    assert unauthorized.value.status_code == 403
    db.rollback()

    monkeypatch.setattr(master_brain, "fetch_plan_tutor_entitlements", lambda *_args: None)
    with pytest.raises(HTTPException) as unavailable:
        await recommendations.resolve_recommendation(recommendation_id, decision, db, parent_auth)
    assert unavailable.value.status_code == 503
    status = db.execute(text("SELECT status FROM brain_recommendations WHERE id = :id"), {"id": recommendation_id})
    assert status.scalar_one() == "PENDING"

    monkeypatch.setattr(master_brain, "fetch_plan_tutor_entitlements", lambda *_args: frozenset({"sage"}))
    with pytest.raises(HTTPException) as changed:
        await recommendations.resolve_recommendation(recommendation_id, decision, db, parent_auth)
    assert changed.value.status_code == 409

    monkeypatch.setattr(master_brain, "fetch_plan_tutor_entitlements", resolve)
    assert await recommendations.resolve_recommendation(recommendation_id, decision, db, parent_auth) == {
        "id": recommendation_id, "status": "APPROVED",
    }
    brain = db.execute(text("SELECT * FROM brain_states WHERE learner_id = :id"), {"id": learner}).mappings().one()
    assert brain["mastery_levels"] == {"math": 0.8, "communication": 0.6, "ela": 0, "science": 0, "history": 0, "coding": 0}
    assert brain["active_tutors"] == ["nova", "atlas", "sage"]
    assert brain["active_accommodations"] == ["switch_scanning"]
    assert brain["functional_curriculum"] == {"life_skills": ["observed"]}
    assert brain["functioning_level_profile"] == {"level": "NON_VERBAL"}
    snapshot = db.execute(
        text("SELECT snapshot FROM brain_state_snapshots WHERE learner_id = :id"), {"id": learner},
    ).scalar_one()
    assert snapshot["basis"] == RESTORATION_SOURCE
    assert snapshot["approved_by"] == parent
    assert master_brain.apply_master_upgrade(db, recommendation_id)["reason"] == "already_applied"


def test_clones_share_academic_seed_and_use_plan_tutor_keys(fixtures, monkeypatch):
    db, tenant, _, learners = fixtures
    profile = {
        "version": 1, "learnerId": learners["NON_VERBAL"],
        "communication": {"expressive": ["sign", "aac_symbols"]},
        "healthSafety": {"seizurePlanOnFile": False, "checkWhenUnresponsive": False},
        "access": {"inputs": ["switch_1", "eye_gaze", "partner_assisted"]},
    }
    db.execute(text("""
        UPDATE learners SET support_profile = CAST(:profile AS jsonb), support_profile_version = 1,
            support_profile_updated_at = now() WHERE id = :learner
        """), {"profile": json.dumps(profile), "learner": learners["NON_VERBAL"]})
    db.commit()
    monkeypatch.setattr(clone_pipeline, "fetch_plan_tutor_entitlements", lambda *_args: frozenset({"atlas", "sage"}))
    monkeypatch.setattr(clone_pipeline.httpx, "post", lambda *_args, **_kwargs: None)
    monkeypatch.setattr(clone_pipeline, "_seed_mastery_model", lambda *_args: None)
    for label in ("STANDARD", *LEGACY_LEVELS):
        learner = learners[label]
        args = BrainCloneRequest(learner_id=learner, tenant_id=tenant, functioning_level=label)
        result = clone_pipeline.clone_brain(db, args)
        assert result["functioning_level"] == label
        assert result["active_tutors"] == ["sage", "atlas"]
        if label == "NON_VERBAL":
            assert set(result["active_accommodations"]) == {
                "sign_language", "aac_integration", "switch_scanning", "eye_gaze", "partner_assisted",
            }
        else:
            assert result["active_accommodations"] == []
        mastery, lineage = db.execute(text("""
            SELECT mastery_levels, functioning_level_profile FROM brain_states WHERE learner_id = :learner
            """), {"learner": learner}).one()
        assert mastery == dict.fromkeys(("math", "ela", "science", "history", "coding"), 0)
        assert lineage["seed_generation"] == "support_profile_v1"
        assert lineage["master_brain_version"] >= 2


@pytest.mark.parametrize("status,payload,expected", [
    (200, {"tenantId": "tenant", "learnerId": "learner", "allowedTutorKeys": ["atlas"]}, frozenset({"atlas"})),
    (200, {"tenantId": "tenant", "learnerId": "learner", "allowedTutorKeys": []}, frozenset()),
    (200, {"tenantId": "other", "learnerId": "learner", "allowedTutorKeys": ["atlas"]}, None),
    (200, {"tenantId": "tenant", "learnerId": "learner", "allowedTutorKeys": [True]}, None),
    (503, {}, None),
])
def test_plan_authority_adapter_checks_scope_and_shape(monkeypatch, status, payload, expected):
    monkeypatch.setenv("BILLING_SVC_URL", "https://billing.invalid/")
    monkeypatch.setattr(plan_tutor_entitlements, "internal_sender_secret", lambda _name: "test-token")
    def http_get(url, headers, timeout):
        assert url == "https://billing.invalid/api/billing/internal/learners/learner/plan-tutor-entitlements"
        assert headers == {
            "x-internal-service": "brain-svc", "x-service-token": "test-token", "x-tenant-id": "tenant",
        }
        assert timeout == 5
        return httpx.Response(status, json=payload, request=httpx.Request("GET", url))
    monkeypatch.setattr(plan_tutor_entitlements.httpx, "get", http_get)
    assert plan_tutor_entitlements.fetch_plan_tutor_entitlements("tenant", "learner") == expected
