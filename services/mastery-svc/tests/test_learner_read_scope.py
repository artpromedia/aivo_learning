"""B03 / G-015 — learner-keyed mastery routes are service-token only.

mastery-svc holds no relationship tables, has no browser caller (not in the
web BFF registry) and every in-repo caller presents ``x-service-token``, so a
user JWT is refused (403 ``forbidden``) on every learner read and on
``POST /observe`` — whatever its tenant. The second half exercises the real
``require_auth`` dependency: the service token compares in constant time and a
user JWT can never claim the ``service`` role.
"""
import time
from datetime import datetime

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from mastery_svc import auth
from mastery_svc.auth import AuthClaims, require_auth
from mastery_svc.main import app
from mastery_svc.models import tables  # noqa: F401 — register models on Base
from mastery_svc.models.database import Base, get_db
from mastery_svc.models.schemas import ObserveRequest
from mastery_svc.services import mastery_store

LEARNER = "lrn-b03"
TENANT = "ten-A"
SERVICE = AuthClaims(sub="service", email="", role="service")
OTHER_TENANT_PARENT = AuthClaims(sub="usr-x", email="x@example.com", role="PARENT", tenant_id="ten-B")
SAME_TENANT_TEACHER = AuthClaims(sub="usr-t", email="t@example.com", role="TEACHER", tenant_id=TENANT)

READ_ROUTES = [
    f"/api/mastery/next-skill/{LEARNER}/math",
    f"/api/mastery/difficulty-target/{LEARNER}/math.add",
    f"/api/mastery/theta-reconciliation/{LEARNER}",
    f"/api/mastery/{LEARNER}/math.add",
    f"/api/mastery/{LEARNER}",
    f"/api/mastery/{LEARNER}/review-due?tenant_id={TENANT}",
    f"/api/mastery/{LEARNER}/math.add/memory",
]

OBSERVE_BODY = {
    "learner_id": LEARNER,
    "tenant_id": TENANT,
    "skill_id": "math.add",
    "subject": "math",
    "correct": True,
    "event_id": "b03-observe-1",
}


@pytest.fixture()
def db():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    mastery_store.observe(
        session,
        ObserveRequest(
            learner_id=LEARNER,
            tenant_id=TENANT,
            skill_id="math.add",
            subject="math",
            correct=True,
            event_id="seed-1",
            observed_at=datetime(2026, 8, 1, 12, 0, 0),
        ),
    )
    try:
        yield session
    finally:
        session.close()
        app.dependency_overrides.clear()


def _override_db(db) -> None:
    def override():
        yield db

    app.dependency_overrides[get_db] = override


def _client(db, claims: AuthClaims) -> TestClient:
    _override_db(db)
    app.dependency_overrides[require_auth] = lambda: claims
    return TestClient(app)


@pytest.mark.parametrize("path", READ_ROUTES)
def test_user_jwt_from_another_tenant_is_refused(db, path):
    res = _client(db, OTHER_TENANT_PARENT).get(path)
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "forbidden"


@pytest.mark.parametrize("path", READ_ROUTES)
def test_same_tenant_user_jwt_is_refused(db, path):
    res = _client(db, SAME_TENANT_TEACHER).get(path)
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "forbidden"


@pytest.mark.parametrize("path", READ_ROUTES)
def test_service_token_caller_reads(db, path):
    res = _client(db, SERVICE).get(path)
    assert res.status_code == 200, res.text


def test_observe_is_service_only(db):
    denied = _client(db, SAME_TENANT_TEACHER).post("/api/mastery/observe", json=OBSERVE_BODY)
    assert denied.status_code == 403
    assert denied.json()["error"]["code"] == "forbidden"
    assert mastery_store.get_skill(db, LEARNER, "math.add").n_obs == 1  # nothing written

    ok = _client(db, SERVICE).post("/api/mastery/observe", json=OBSERVE_BODY)
    assert ok.status_code == 200
    assert ok.json()["applied"] is True


# ── real require_auth dependency ─────────────────────────────────────────────

_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_PUBLIC_KEY = _KEY.public_key()


def _jwt(role: str, tenant_id: str = TENANT) -> str:
    now = int(time.time())
    return jwt.encode(
        {"sub": "usr-1", "role": role, "tenantId": tenant_id, "iss": "aivo:identity-svc", "iat": now, "exp": now + 300},
        _KEY,
        algorithm="RS256",
    )


@pytest.fixture()
def real_auth(db, monkeypatch):
    monkeypatch.setattr(auth, "INTERNAL_SERVICE_TOKEN", "b03-service-secret")
    monkeypatch.setattr(auth, "_fetch_public_key", lambda: _PUBLIC_KEY)
    _override_db(db)
    return TestClient(app)


def test_real_service_token_reads(real_auth):
    res = real_auth.get(f"/api/mastery/{LEARNER}", headers={"x-service-token": "b03-service-secret"})
    assert res.status_code == 200
    assert "math.add" in res.json()


def test_wrong_service_token_is_unauthenticated(real_auth):
    res = real_auth.get(f"/api/mastery/{LEARNER}", headers={"x-service-token": "b03-service-secreT"})
    assert res.status_code == 401


def test_real_user_jwt_is_refused_on_learner_reads(real_auth):
    res = real_auth.get(f"/api/mastery/{LEARNER}", headers={"authorization": f"Bearer {_jwt('PARENT')}"})
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "forbidden"


@pytest.mark.parametrize("role", ["service", "SERVICE"])
def test_user_jwt_cannot_claim_the_service_role(real_auth, role):
    headers = {"authorization": f"Bearer {_jwt(role)}"}
    read = real_auth.get(f"/api/mastery/{LEARNER}", headers=headers)
    assert read.status_code == 403
    intake = real_auth.post("/api/mastery/observe", json=OBSERVE_BODY, headers=headers)
    assert intake.status_code == 403
