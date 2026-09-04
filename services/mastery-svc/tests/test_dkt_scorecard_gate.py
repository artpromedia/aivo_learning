"""GL-A6-6 + CC-10 — runtime scorecard gate for DKT serving.

A loaded checkpoint may only shape learner state when a PASSED
model_scorecards row matches its exact (model_version, artifact_digest) AND
that row was written by the promotion authority on REAL evaluation data
(migration 0249: verification_state = 'verified', data_origin = 'real').
No row / failed row / unverified_legacy row / non-real-origin row /
unavailable table ⇒ DKT refuses loudly and BKT keeps serving. Served state
carries the artifact digest.

DB-less: the ledger is an in-memory SQLite table carrying the 0249 columns
and the 0249 column default (verification_state → 'unverified_legacy'), so
what is under test is the READER's predicate — the DKT reader is
stage-agnostic and the 0249 traffic CHECK never covers it.
"""

import os
import uuid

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
            "  data_origin text,"
            "  verification_state text not null default 'unverified_legacy',"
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


_INSERT = (
    "INSERT INTO model_scorecards (id, model_id, model_version, artifact_digest, passed, "
    "data_origin, verification_state, created_at) "
    "VALUES (:id, 'mastery-dkt', :version, :digest, :passed, :origin, :state, :created_at)"
)
#: The same row written WITHOUT naming a state — the column default applies.
_INSERT_DEFAULT_STATE = (
    "INSERT INTO model_scorecards (id, model_id, model_version, artifact_digest, passed, "
    "data_origin, created_at) "
    "VALUES (:id, 'mastery-dkt', :version, :digest, :passed, :origin, :created_at)"
)


def _insert_scorecard(
    db,
    *,
    passed,
    digest=None,
    version=None,
    verification_state="verified",
    data_origin="real",
    created_at="2026-01-01 00:00:00",
):
    """One ledger row for the loaded checkpoint. The defaults describe the
    row the promotion authority writes (verified, real data);
    ``verification_state=None`` leaves the column to its 0249 default."""
    params = {
        "id": f"sc-{uuid.uuid4().hex[:8]}",
        "version": version or dkt.service.version,
        "digest": digest or dkt.service.artifact_digest,
        "passed": passed,
        "origin": data_origin,
        "created_at": created_at,
    }
    if verification_state is None:
        db.execute(text(_INSERT_DEFAULT_STATE), params)
    else:
        db.execute(text(_INSERT), {**params, "state": verification_state})
    db.commit()


def _bkt_served(row) -> bool:
    """The deterministic BKT verdict stood: DKT's version/digest never landed."""
    return (
        row.model_version == config.MODEL_VERSION
        and row.calibration_version != dkt.service.artifact_digest
    )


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


# ── CC-10 / migration 0249: only the authority's verified real-data rows count ──


def test_unverified_legacy_passed_row_is_refused(loaded_model, db):
    """Every row that predates the promotion authority is 'unverified_legacy'.
    A PASSED verdict there is not a licence to serve — it is exactly the row
    the 0249 migration named so that no reader could grandfather it."""
    _insert_scorecard(db, passed=True, verification_state="unverified_legacy")
    dkt.service._scorecard_verified = None
    row = _drive(db, learner="Ll")
    assert _bkt_served(row)
    assert dkt.service.verify_scorecard(db) is False


def test_row_left_at_the_0249_default_state_is_refused(loaded_model, db):
    """A row written without naming a verification state takes the column
    default ('unverified_legacy'): nothing becomes verified by omission."""
    _insert_scorecard(db, passed=True, verification_state=None)
    dkt.service._scorecard_verified = None
    row = _drive(db, learner="Ld")
    assert _bkt_served(row)


@pytest.mark.parametrize("origin", ["synthetic", "mixed", None])
def test_verified_row_on_non_real_data_is_refused(loaded_model, db, origin):
    """A verified verdict measured on synthetic/mixed (or unrecorded) data
    cannot shape learner state — the reader requires data_origin = 'real'."""
    _insert_scorecard(db, passed=True, data_origin=origin)
    dkt.service._scorecard_verified = None
    row = _drive(db, learner=f"Lo-{origin}")
    assert _bkt_served(row)


def test_an_older_verified_real_row_serves_despite_a_newer_legacy_row(loaded_model, db):
    """The verdict is read from verified real-data rows ONLY: a newer legacy
    row (whatever it says) neither counts nor masks the authority's verdict."""
    _insert_scorecard(db, passed=True, created_at="2026-01-01 00:00:00")
    _insert_scorecard(
        db, passed=False, verification_state="unverified_legacy", created_at="2026-02-01 00:00:00"
    )
    dkt.service._scorecard_verified = None
    row = _drive(db, learner="Ln")
    assert row.model_version == dkt.service.version
    assert row.calibration_version == dkt.service.artifact_digest


def test_a_newer_legacy_passed_row_cannot_rescue_a_verified_failed_verdict(loaded_model, db):
    _insert_scorecard(db, passed=False, created_at="2026-01-01 00:00:00")
    _insert_scorecard(
        db, passed=True, verification_state="unverified_legacy", created_at="2026-02-01 00:00:00"
    )
    dkt.service._scorecard_verified = None
    row = _drive(db, learner="Lr")
    assert _bkt_served(row)
