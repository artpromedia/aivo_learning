"""Baseline-θ ↔ BKT-θ reconciliation (GL-A6-7).

Per-subject: the baseline anchor row vs the observation-weighted mean of
live BKT skill θs, drift classified in logit units, versions carried
together, and honest absence states instead of fabricated zero drift.
"""
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from mastery_svc.models import tables  # noqa: F401 — register models
from mastery_svc.models.database import Base
from mastery_svc.models.tables import LearnerSkillMastery
from mastery_svc.services.theta_reconciliation import (
    RECONCILIATION_VERSION,
    classify_drift,
    reconcile_learner_thetas,
)


@pytest.fixture()
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    try:
        yield session
    finally:
        session.close()


def _row(db, skill_id, subject, theta, n_obs, model_version="bkt-v1"):
    db.add(
        LearnerSkillMastery(
            learner_id="L1",
            skill_id=skill_id,
            subject=subject,
            p_mastery=0.5,
            theta=theta,
            p_init=0.5,
            n_obs=n_obs,
            model_version=model_version,
        )
    )
    db.commit()


def test_drift_bands():
    assert classify_drift(0.0) == "aligned"
    assert classify_drift(-0.5) == "aligned"
    assert classify_drift(0.51) == "drifted"
    assert classify_drift(-1.5) == "drifted"
    assert classify_drift(1.6) == "diverged"


def test_weighted_reconciliation_and_versions(db):
    _row(db, "baseline:math", "math", theta=0.0, n_obs=8, model_version="baseline-v2")
    _row(db, "math.add", "math", theta=1.0, n_obs=30)
    _row(db, "math.sub", "math", theta=0.0, n_obs=10)
    report = reconcile_learner_thetas(db, "L1")
    assert report["reconciliationVersion"] == RECONCILIATION_VERSION
    assert report["bktModelVersion"] and report["bktCalibrationVersion"]
    [math] = report["subjects"]
    # Observation-weighted mean: (1.0*30 + 0.0*10) / 40 = 0.75.
    assert math["bktTheta"] == 0.75
    assert math["drift"] == 0.75
    assert math["state"] == "drifted"
    assert math["anchorModelVersion"] == "baseline-v2"
    assert math["bktObservationCount"] == 40


def test_honest_absence_states(db):
    _row(db, "baseline:ela", "ela", theta=0.4, n_obs=6, model_version="baseline-v2")
    _row(db, "sci.cells", "science", theta=0.2, n_obs=4)
    # A zero-observation skill row is not evidence; with no anchor either,
    # the missing anchor is the more fundamental gap and is what's reported.
    _row(db, "art.color", "art", theta=0.9, n_obs=0)
    report = reconcile_learner_thetas(db, "L1")
    by_subject = {s["subject"]: s for s in report["subjects"]}
    assert by_subject["ela"]["state"] == "no-bkt-evidence"
    assert by_subject["science"]["state"] == "no-baseline-anchor"
    assert by_subject["art"]["state"] == "no-baseline-anchor"
    assert "drift" not in by_subject["ela"]  # absence, not a fabricated 0


def test_aligned_when_model_tracks_placement(db):
    _row(db, "baseline:math", "math", theta=0.5, n_obs=8, model_version="baseline-v2")
    _row(db, "math.add", "math", theta=0.6, n_obs=20)
    report = reconcile_learner_thetas(db, "L1")
    [math] = report["subjects"]
    assert math["state"] == "aligned"
