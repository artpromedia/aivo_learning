"""F1 — POST /api/mastery/observations/adjudicate over the real FastAPI app.

Pins the wire contract learning-svc's correction job depends on
(docs/product-success/feature-contracts.md#f1):
  * service identity only — a user JWT (any role, even PLATFORM_ADMIN) is
    refused with the contract envelope (403, UNAUTHORIZED_SOURCE);
  * a closed rejection is 422 with ``detail.details.reasonCode``;
  * an accepted body answers the verdict shape the job consumes
    (status/recorded/duplicates/unknownEventIds/skills[].outcome).
"""

from __future__ import annotations

from datetime import datetime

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
from mastery_svc.services import mastery_store, skill_registry

SERVICE = AuthClaims(sub="service", email="", role="service")
ADMIN = AuthClaims(sub="usr-admin", email="a@example.com", role="PLATFORM_ADMIN", tenant_id="ten-A")
LEARNER = "22222222-2222-4222-8222-222222222222"
TENANT = "44444444-4444-4444-8444-444444444444"


@pytest.fixture()
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    try:
        yield session
    finally:
        session.close()
        app.dependency_overrides.clear()


@pytest.fixture(autouse=True)
def _registry_warn(monkeypatch):
    monkeypatch.setenv("AIVO_MASTERY_SKILL_REGISTRY", "warn")
    skill_registry._reset_for_tests()


def _client(db, claims: AuthClaims) -> TestClient:
    def override_db():
        yield db

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[require_auth] = lambda: claims
    return TestClient(app)


def _body(event_ids, incident="inc-route-1"):
    return {
        "incidentKey": incident,
        "learnerId": LEARNER,
        "tenantId": TENANT,
        "sourceService": "learning-svc",
        "adjudications": [
            {"eventId": e, "adjudication": "retract", "correctedCorrect": None, "reason": "bad key", "actorId": "admin-1", "actorRole": "PLATFORM_ADMIN"}
            for e in event_ids
        ],
    }


def _seed(db):
    for i, correct in enumerate([True, False, True]):
        mastery_store.observe(
            db,
            ObserveRequest(
                learner_id=LEARNER,
                tenant_id=TENANT,
                skill_id="math.add",
                subject="math",
                correct=correct,
                event_id=f"e{i}",
                observed_at=datetime(2026, 9, 1, 10, i, 0),
            ),
        )


def test_user_jwt_is_refused_before_any_read(db):
    client = _client(db, ADMIN)
    res = client.post("/api/mastery/observations/adjudicate", json=_body(["e1"]))
    assert res.status_code == 403
    assert res.json()["error"]["details"]["reasonCode"] == "UNAUTHORIZED_SOURCE"


def test_closed_rejection_is_422_with_reason_code(db):
    _seed(db)
    client = _client(db, SERVICE)
    res = client.post("/api/mastery/observations/adjudicate", json=_body(["never-seen"]))
    assert res.status_code == 422
    assert res.json()["error"]["details"]["reasonCode"] == "UNKNOWN_EVIDENCE"
    bad = _body(["e1"])
    bad["adjudications"][0]["adjudication"] = "delete"
    res = client.post("/api/mastery/observations/adjudicate", json=bad)
    assert res.status_code == 422
    assert res.json()["error"]["details"]["reasonCode"] == "UNKNOWN_ADJUDICATION"


def test_accepted_verdict_shape_and_idempotent_redelivery(db):
    _seed(db)
    client = _client(db, SERVICE)
    res = client.post("/api/mastery/observations/adjudicate", json=_body(["e1"]))
    assert res.status_code == 200, res.text
    verdict = res.json()
    assert verdict["status"] == "accepted"
    assert verdict["recorded"] == 1 and verdict["duplicates"] == 0
    assert verdict["unknownEventIds"] == []
    skill = verdict["skills"][0]
    assert skill["skillId"] == "math.add"
    assert skill["outcome"] == "recomputed"
    assert skill["retracted"] == 1 and skill["observationsReplayed"] == 2
    assert set(skill["before"]) >= {"pMastery", "nObs"} and set(skill["after"]) >= {"pMastery", "nObs"}
    again = client.post("/api/mastery/observations/adjudicate", json=_body(["e1"]))
    assert again.status_code == 200
    assert again.json()["recorded"] == 0 and again.json()["duplicates"] == 1
    assert again.json()["skills"][0]["after"] == skill["after"]
