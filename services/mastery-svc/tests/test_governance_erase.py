"""The actual FastAPI route, with an isolated SQL database and synthetic family."""
import os
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select, text
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from mastery_svc.main import app
from mastery_svc.models.database import Base, get_db
from mastery_svc.models.tables import LearnerSkillMemory


@pytest.fixture
def owner_fixture(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_KEY", "mastery-test-key")
    # A disposable PostgreSQL database can exercise PostgreSQL UUID and RLS
    # settings. SQLite provides a standalone default for the owner suite.
    url = os.environ.get("AIVO_MASTERY_ERASURE_TEST_DATABASE_URL")
    engine = create_engine(url) if url else create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool,
    )
    namespace = f"mastery_test_{uuid4().hex}"
    if url:
        with engine.begin() as conn:
            conn.execute(text(f"CREATE SCHEMA {namespace}"))
        engine.dispose()
        engine = create_engine(url, connect_args={"options": f"-c search_path={namespace}"})
    Base.metadata.create_all(engine)
    ids = {name: str(uuid4()) for name in ("tenant", "parent", "child", "sibling", "login", "request", "dsar")}
    uuid = "uuid" if url else "text"
    with engine.begin() as conn:
        for statement in (
            f"CREATE TABLE tenants (id {uuid}, type text)",
            f"CREATE TABLE learners (id {uuid}, tenant_id {uuid}, user_id {uuid}, parent_id {uuid}, district_id text)",
            f"CREATE TABLE account_deletion_requests (id {uuid}, tenant_id {uuid}, user_id {uuid}, scope text, learner_id {uuid}, status text, billing_receipt text)",
            f"CREATE TABLE dsar_requests (id {uuid}, tenant_id {uuid}, subject_id {uuid}, subject_type text, type text, status text, identity_verified boolean)",
            f"CREATE TABLE family_deletion_subjects (request_id {uuid}, dsar_id {uuid}, subject_id {uuid}, subject_type text, disposition text, district_id text)",
            f"CREATE TABLE legal_holds (tenant_id {uuid}, scope_type text, scope_id text, expires_at timestamp, released_at timestamp)",
            "INSERT INTO tenants VALUES (:tenant,'B2C_FAMILY')",
            "INSERT INTO learners VALUES (:child,:tenant,:login,:parent,NULL),(:sibling,:tenant,NULL,:parent,NULL)",
            "INSERT INTO account_deletion_requests VALUES (:request,:tenant,:parent,'learner',:child,'processing','receipt')",
            "INSERT INTO dsar_requests VALUES (:dsar,:tenant,:child,'learner','erasure','fulfilling',true)",
            "INSERT INTO family_deletion_subjects VALUES (:request,:dsar,:child,'learner','erase',NULL)",
        ):
            conn.execute(text(statement), ids)
    with Session(engine) as db:
        for child in ("child", "login", "sibling"):
            db.add(LearnerSkillMemory(learner_id=ids[child], tenant_id=ids["tenant"], subject="math", skill_id="s"))
        db.commit()

    def session():
        with Session(engine) as db:
            yield db
    app.dependency_overrides[get_db] = session
    try:
        yield TestClient(app), engine, ids
    finally:
        app.dependency_overrides.pop(get_db, None)
        if url:
            with engine.begin() as conn:
                conn.execute(text(f"DROP SCHEMA {namespace} CASCADE"))
        engine.dispose()


def test_request_is_bound_to_verified_scope_and_preserves_sibling(owner_fixture):
    client, engine, ids = owner_fixture
    body = {"subjectId": ids["child"], "subjectType": "learner", "tenantId": ids["tenant"], "dsarId": ids["dsar"]}
    def post(payload=body, key="mastery-test-key"):
        return client.post("/__governance/erase", headers={"x-internal-key": key}, json=payload)
    assert post(key="wrong").status_code == 401
    assert post({**body, "subjectId": ids["sibling"]}).status_code == 409
    with engine.begin() as conn:
        conn.execute(text("UPDATE dsar_requests SET identity_verified=false"))
    assert post().status_code == 409
    with engine.begin() as conn:
        conn.execute(text("UPDATE dsar_requests SET identity_verified=true"))
        conn.execute(text("INSERT INTO legal_holds (tenant_id,scope_type,scope_id) VALUES (:tenant,'learner',:child)"), ids)
    assert post().status_code == 409
    with engine.begin() as conn:
        conn.execute(text("DELETE FROM legal_holds"))
    receipt = post()
    assert receipt.status_code == 200, receipt.text
    assert receipt.json()["counts"]["learner_skill_memory"] == 2
    assert receipt.json()["dsarId"] == ids["dsar"]
    assert post().json()["counts"]["learner_skill_memory"] == 0
    with Session(engine) as db:
        assert list(db.scalars(select(LearnerSkillMemory.learner_id))) == [ids["sibling"]]


def test_unscoped_historical_row_holds_and_rolls_back(owner_fixture):
    client, engine, ids = owner_fixture
    with Session(engine) as db:
        db.add(LearnerSkillMemory(learner_id=ids["child"], skill_id="historic", subject="math", tenant_id=None))
        db.commit()
    response = client.post("/__governance/erase", headers={"x-internal-key": "mastery-test-key"}, json={
        "dsarId": ids["dsar"], "subjectId": ids["child"], "subjectType": "learner", "tenantId": ids["tenant"],
    })
    assert response.status_code == 409
    with Session(engine) as db:
        assert len(list(db.scalars(select(LearnerSkillMemory.id)))) == 4


def test_parent_account_erasure_anonymizes_only_the_adult_attribution(owner_fixture):
    from mastery_svc.models.tables import MasteryObservationAdjudication

    client, engine, ids = owner_fixture
    with engine.begin() as conn:
        for statement in (
            "UPDATE account_deletion_requests SET scope='account', learner_id=NULL",
            "UPDATE dsar_requests SET subject_type='user', subject_id=:parent",
            "UPDATE family_deletion_subjects SET subject_type='user', subject_id=:parent",
        ):
            conn.execute(text(statement), ids)
    with Session(engine) as db:
        db.add(MasteryObservationAdjudication(
            tenant_id=ids["tenant"], learner_id=ids["sibling"], actor_id=ids["parent"], actor_role="parent",
            skill_id="s", event_id="test-event", incident_key="test-incident", adjudication="correct",
            reason="reviewed", source_service="test",
        ))
        db.commit()
    response = client.post("/__governance/erase", headers={"x-internal-key": "mastery-test-key"}, json={
        "dsarId": ids["dsar"], "subjectId": ids["parent"], "subjectType": "user", "tenantId": ids["tenant"],
    })
    assert response.status_code == 200, response.text
    assert response.json()["anonymizedCounts"] == {"mastery_observation_adjudications": 1}
    with Session(engine) as db:
        assert db.scalar(select(MasteryObservationAdjudication.actor_id)) == "erased-actor"
        assert len(list(db.scalars(select(LearnerSkillMemory.id)))) == 3
