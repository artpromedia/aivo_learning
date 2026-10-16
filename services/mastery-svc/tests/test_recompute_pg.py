"""F1 adjudication against real Postgres (migration 0310).

``mastery_observations.learner_id`` is a ``uuid`` column, so psycopg2 hands
SQLAlchemy ``uuid.UUID`` objects while ``apply_adjudications`` receives the
request's ``learnerId`` as a string. SQLite tests store text and never
exercise the mismatch; this suite requires a real Postgres (DATABASE_URL or
MASTERY_SVC_TEST_DSN) and is skipped otherwise.
"""

from __future__ import annotations

import os
import uuid
from datetime import datetime, timedelta

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from mastery_svc.models import tables  # noqa: F401 — register models on Base
from mastery_svc.models.database import Base
from mastery_svc.models.schemas import ObserveRequest
from mastery_svc.models.tables import (
    LearnerSkillMastery,
    LearnerSkillMasteryRecompute,
    LearnerSkillMemory,
    MasteryObservation,
    MasteryObservationAdjudication,
)
from mastery_svc.services import mastery_store, skill_registry
from mastery_svc.services.recompute import apply_adjudications

DSN = os.environ.get("MASTERY_SVC_TEST_DSN") or os.environ.get(
    "DATABASE_URL", "postgresql://aivo:aivo_dev@localhost:5432/aivo_dev"
)

T0 = datetime(2026, 9, 1, 10, 0, 0)


@pytest.fixture(autouse=True)
def _registry_warn(monkeypatch):
    monkeypatch.setenv("AIVO_MASTERY_SKILL_REGISTRY", "warn")
    skill_registry._reset_for_tests()


@pytest.fixture()
def db():
    try:
        engine = create_engine(DSN)
        engine.connect().close()
    except Exception:
        pytest.skip(f"Postgres unavailable at {DSN}")
    Base.metadata.create_all(engine)  # CREATE IF NOT EXISTS: fills missing 0310 tables
    session = sessionmaker(bind=engine)()
    learner = str(uuid.uuid4())
    tenant = str(uuid.uuid4())
    session.learner_for_test = learner
    session.tenant_for_test = tenant
    try:
        yield session
    finally:
        for model in (
            MasteryObservationAdjudication,
            LearnerSkillMasteryRecompute,
            LearnerSkillMastery,
            LearnerSkillMemory,
            MasteryObservation,
        ):
            session.execute(text(f'DELETE FROM "{model.__tablename__}" WHERE learner_id = :lid'), {"lid": learner})
        session.commit()
        session.close()


def _observe(db, learner, event_id, correct, minutes, tenant):
    row, dup = mastery_store.observe(
        db,
        ObserveRequest(
            learner_id=learner,
            tenant_id=tenant,
            skill_id="math.add",
            subject="math",
            correct=correct,
            event_id=event_id,
            supported=False,
            observed_at=T0 + timedelta(minutes=minutes),
        ),
    )
    assert dup is False
    return row


def _body(event_ids, learner, tenant):
    return {
        "incidentKey": f"inc-{uuid.uuid4().hex[:8]}",
        "learnerId": learner,
        "tenantId": tenant,
        "sourceService": "learning-svc",
        "adjudications": [
            {
                "eventId": e,
                "adjudication": "retract",
                "correctedCorrect": None,
                "reason": "seeded bad key",
                "actorId": "platform-admin-1",
                "actorRole": "PLATFORM_ADMIN",
            }
            for e in event_ids
        ],
    }


def test_postgres_same_learner_passes_and_cross_learner_raises(db):
    """On Postgres learner_id is uuid.UUID; the request's string must compare equal."""
    learner, tenant = db.learner_for_test, db.tenant_for_test
    event_id = f"ev-{uuid.uuid4().hex[:8]}"
    _observe(db, learner, event_id, False, 1, tenant)
    obs = db.query(MasteryObservation).filter(MasteryObservation.event_id == event_id).first()
    # Prove the column really round-trips as uuid.UUID, else the test pins nothing.
    assert isinstance(obs.learner_id, uuid.UUID)

    cross = apply_adjudications(db, _body([event_id], str(uuid.uuid4()), tenant))
    assert cross["status"] == "rejected"
    assert cross["reasonCode"] == "CROSS_LEARNER_EVIDENCE"

    verdict = apply_adjudications(db, _body([event_id], learner, tenant))
    assert verdict["status"] == "accepted"
    assert verdict["recorded"] == 1
