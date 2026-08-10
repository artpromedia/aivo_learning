"""GL-A6-6 — runtime scorecard gate for DKT serving.

A loaded checkpoint may only shape learner state when a PASSED
model_scorecards row matches its exact (model_version, artifact_digest).
No row / failed row / unavailable table ⇒ DKT refuses loudly and BKT keeps
serving. Served state carries the artifact digest.
"""
import os

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from mastery_svc import config
from mastery_svc.models import tables  # noqa: F401 — register models
from mastery_svc.models.database import Base
from mastery_svc.models.schemas import ObserveRequest
from mastery_svc.services import dkt, mastery_store

torch = pytest.importorskip("torch", reason="DKT extras (torch) not installed")


@pytest.fixture()
def loaded_model(tmp_path):
    sequences, _ = dkt.synthetic_sequences(num_learners=120, seed=5)
    vocab = dkt.build_vocab(sequences)
    model, _ = dkt.train(sequences, vocab, epochs=6, seed=5)
    path = str(tmp_path / "dkt.pt")
    dkt.save_checkpoint(model, vocab, path)
    assert dkt.service.load(path)
    assert dkt.service.artifact_digest and dkt.service.artifact_digest.startswith("sha256:")

    prev_backend = os.environ.get("AIVO_MODEL_BACKEND")
    prev_min = config.DKT_MIN_OBS
    os.environ["AIVO_MODEL_BACKEND"] = "dkt"
    os.environ.pop("AIVO_DKT_SCORECARD_GATE", None)  # default = on
    config.DKT_MIN_OBS = 3
    try:
        yield
    finally:
        dkt.service._loaded = False
        config.DKT_MIN_OBS = prev_min
        if prev_backend is None:
            os.environ.pop("AIVO_MODEL_BACKEND", None)
        else:
            os.environ["AIVO_MODEL_BACKEND"] = prev_backend


@pytest.fixture()
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    session.execute(
        text(
            "CREATE TABLE model_scorecards ("
            "  id text primary key, model_id text, model_version text,"
            "  artifact_digest text, passed boolean,"
            "  created_at timestamp default current_timestamp)"
        )
    )
    session.commit()
    try:
        yield session
    finally:
        session.close()


def _drive(db, learner="Lg", skill="s0", n=4):
    row = None
    for i in range(n):
        row, _ = mastery_store.observe(
            db,
            ObserveRequest(
                learner_id=learner,
                skill_id=skill,
                subject="math",
                correct=True,
                event_id=f"{learner}-{skill}-{i}",
            ),
        )
    return row


def _insert_scorecard(db, *, passed, digest=None, version=None):
    db.execute(
        text(
            "INSERT INTO model_scorecards (id, model_id, model_version, artifact_digest, passed) "
            "VALUES (:id, 'mastery-dkt', :version, :digest, :passed)"
        ),
        {
            "id": f"sc-{passed}-{version or 'v'}",
            "version": version or dkt.service.version,
            "digest": digest or dkt.service.artifact_digest,
            "passed": passed,
        },
    )
    db.commit()


def test_no_scorecard_refuses_dkt_and_keeps_bkt(loaded_model, db):
    row = _drive(db)
    # BKT still served the learner; the DKT version/digest never landed.
    assert row.model_version == config.MODEL_VERSION
    assert row.calibration_version != dkt.service.artifact_digest


def test_failed_scorecard_refuses(loaded_model, db):
    _insert_scorecard(db, passed=False)
    dkt.service._scorecard_verified = None  # fresh verification
    row = _drive(db, learner="Lf")
    assert row.model_version == config.MODEL_VERSION


def test_passed_scorecard_serves_and_stamps_digest(loaded_model, db):
    _insert_scorecard(db, passed=True)
    dkt.service._scorecard_verified = None
    row = _drive(db, learner="Lp")
    assert row.model_version == dkt.service.version
    assert row.calibration_version == dkt.service.artifact_digest


def test_digest_mismatch_refuses(loaded_model, db):
    _insert_scorecard(db, passed=True, digest="sha256:" + "0" * 64)
    dkt.service._scorecard_verified = None
    row = _drive(db, learner="Lm")
    assert row.model_version == config.MODEL_VERSION
