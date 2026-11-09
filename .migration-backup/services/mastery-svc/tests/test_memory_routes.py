"""Workstream 3 — retention routes over the real FastAPI app.

Pins the API contract and its auth/tenant seams:
  * POST /api/mastery/probe is INTERNAL — service token only; a user JWT is
    refused with a contract envelope (forbidden).
  * GET /{learner_id}/review-due is service-token only and tenant-scoped
    (422 without a scope; a user JWT is refused 403 whatever its tenant) and
    is not swallowed by /{learner_id}/{skill_id}.
  * GET /{learner_id}/{skill_id}/memory serves the LearnerSkillMemoryState
    wire dict, honest-synthetic for pre-engine rows, 404 across tenants.
  * GET /{learner_id}/{skill_id} carries the memory state (the read seam).
"""
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from mastery_svc.auth import AuthClaims, require_auth
from mastery_svc.main import app
from mastery_svc.models import tables  # noqa: F401 — register models on Base
from mastery_svc.models.database import Base, get_db
from mastery_svc.models.schemas import ObserveRequest
from mastery_svc.services import mastery_store

T0 = datetime(2026, 8, 1, 12, 0, 0)

SERVICE = AuthClaims(sub="service", email="", role="service")
PARENT_A = AuthClaims(sub="usr-1", email="p@example.com", role="parent", tenant_id="ten-A")


@pytest.fixture()
def db():
    # StaticPool: ONE shared connection, so the TestClient threadpool sees
    # the same in-memory database the fixture seeded.
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    try:
        yield session
    finally:
        session.close()
        app.dependency_overrides.clear()


def _client(db, claims: AuthClaims) -> TestClient:
    def override_db():
        yield db

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[require_auth] = lambda: claims
    return TestClient(app)


def _seed(db, *, at=T0, correct=True, supported=False, event_id="e1", **kw):
    defaults = {
        "learner_id": "lrn-ws3",
        "tenant_id": "ten-A",
        "skill_id": "math.add",
        "subject": "math",
    }
    defaults.update(kw)
    return mastery_store.observe(
        db,
        ObserveRequest(
            correct=correct, supported=supported, event_id=event_id, observed_at=at, **defaults
        ),
    )


def _probe_body(**kw):
    body = {
        "probe_id": "p1",
        "learner_id": "lrn-ws3",
        "tenant_id": "ten-A",
        "skill_id": "math.add",
        "subject": "math",
        "correct": True,
        "observed_at": (T0 + timedelta(days=3)).isoformat(),
    }
    body.update(kw)
    return body


def test_probe_requires_the_service_token_seam(db):
    res = _client(db, PARENT_A).post("/api/mastery/probe", json=_probe_body())
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "forbidden"


def test_probe_ingests_once_and_replays_as_duplicate(db):
    _seed(db)
    client = _client(db, SERVICE)
    first = client.post("/api/mastery/probe", json=_probe_body())
    assert first.status_code == 200
    body = first.json()
    assert body["applied"] is True and body["duplicate"] is False
    assert body["memory"]["retentionStatus"] == "retained"
    version = body["memory"]["observedStateVersion"]

    replay = client.post("/api/mastery/probe", json=_probe_body())
    assert replay.status_code == 200
    body2 = replay.json()
    assert body2["applied"] is False and body2["duplicate"] is True
    assert body2["memory"]["observedStateVersion"] == version  # unchanged


def test_probe_refuses_a_contradicting_tenant(db):
    _seed(db)  # stored tenant ten-A
    res = _client(db, SERVICE).post(
        "/api/mastery/probe", json=_probe_body(tenant_id="ten-B")
    )
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "tenant-scope-violation"


def test_review_due_requires_a_tenant_scope(db):
    res = _client(db, SERVICE).get("/api/mastery/lrn-ws3/review-due")
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "validation-failed"


def test_review_due_serves_the_tenant_scoped_queue(db):
    _seed(db)
    # Make it due: the first review is T0+3d, long past by now.
    res = _client(db, SERVICE).get(
        "/api/mastery/lrn-ws3/review-due", params={"tenant_id": "ten-A"}
    )
    assert res.status_code == 200
    body = res.json()
    assert body["policyVersion"] == "mastery-retention-v1"
    assert [s["skillId"] for s in body["due"]] == ["math.add"]
    assert body["due"][0]["retentionStatus"] == "scheduled"
    # Wrong tenant sees an EMPTY queue, not an error (no existence leak).
    other = _client(db, SERVICE).get(
        "/api/mastery/lrn-ws3/review-due", params={"tenant_id": "ten-B"}
    )
    assert other.status_code == 200
    assert other.json()["due"] == []


def test_review_due_refuses_user_jwts_even_in_the_learners_tenant(db):
    # Same-tenant membership is never a relationship (ADR 0011): review-due
    # is a service-token read, so a JWT is refused before any tenant scoping.
    _seed(db)
    client = _client(db, PARENT_A)  # JWT carries ten-A
    same = client.get("/api/mastery/lrn-ws3/review-due")
    assert same.status_code == 403
    assert same.json()["error"]["code"] == "forbidden"
    cross = client.get("/api/mastery/lrn-ws3/review-due", params={"tenant_id": "ten-B"})
    assert cross.status_code == 403
    assert cross.json()["error"]["code"] == "forbidden"


def test_memory_read_serves_contract_shape_and_isolates_tenants(db):
    _seed(db)
    res = _client(db, SERVICE).get("/api/mastery/lrn-ws3/math.add/memory")
    assert res.status_code == 200
    state = res.json()
    assert state["learnerId"] == "lrn-ws3"
    assert state["subjectId"] == "math"
    assert state["retentionStatus"] == "scheduled"
    assert state["policyVersion"] == "mastery-retention-v1"
    assert state["pCorrectNext"] != state["pMastery"]
    cross = _client(db, SERVICE).get(
        "/api/mastery/lrn-ws3/math.add/memory", params={"tenant_id": "ten-B"}
    )
    assert cross.status_code == 404


def test_per_skill_read_carries_memory_state(db):
    _seed(db)
    res = _client(db, SERVICE).get("/api/mastery/lrn-ws3/math.add")
    assert res.status_code == 200
    body = res.json()
    assert body["memory"]["retentionStatus"] == "scheduled"
    assert body["memory"]["nextReviewAt"] is not None
    # And the wire map route (codec-pinned shape) is untouched by WS3.
    all_res = _client(db, SERVICE).get("/api/mastery/lrn-ws3")
    assert set(all_res.json()["math.add"]) == {
        "p", "theta", "trend", "n_obs", "subject", "recent_p",
    }
