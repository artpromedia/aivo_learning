"""Phase 4 (ADR 0011): supported vs independent evidence and access barriers.

Pins the three learning-science invariants the audit demanded:
  1. Supported mastery and independent mastery remain DISTINCT states.
  2. An access-barrier observation NEVER moves the ability posterior.
  3. The per-skill row exposes the counts/recency the monitor consumes.
"""

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from mastery_svc.models import tables  # noqa: F401 — register models on Base
from mastery_svc.models.database import Base
from mastery_svc.models.schemas import ObserveRequest
from mastery_svc.services import mastery_store


def make_session():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    return sessionmaker(bind=engine)()


def _observe(db, **kwargs):
    defaults: dict = {
        "learner_id": "lrn-p4",
        "skill_id": "math.addition",
        "subject": "math",
        "correct": True,
    }
    defaults.update(kwargs)
    row, dup = mastery_store.observe(db, ObserveRequest(**defaults))
    return row, dup


def test_supported_and_independent_counts_stay_distinct():
    db = make_session()
    _observe(db, event_id="e1", supported=True, support_level=2)
    _observe(db, event_id="e2", supported=False)
    row, _ = _observe(db, event_id="e3", source="lesson_step_supported", correct=False)
    assert row.supported_obs == 2  # explicit flag + legacy source tag
    assert row.independent_obs == 1
    assert row.last_supported_at is not None
    assert row.last_independent_at is not None


def test_access_barrier_never_moves_the_posterior():
    db = make_session()
    row, _ = _observe(db, event_id="b1", correct=True)
    p_before = row.p_mastery
    n_before = row.n_obs
    row, _ = _observe(db, event_id="b2", correct=False, access_barrier=True)
    assert row.p_mastery == p_before  # barrier ≠ ability
    assert row.n_obs == n_before  # not an ability observation
    assert row.access_barrier_count == 1


def test_mastery_flags_distinguish_support_dependence():
    db = make_session()
    # Supported successes only → mastered_with_support at threshold, never
    # mastered_independently.
    for i in range(8):
        row, _ = _observe(db, event_id=f"s{i}", supported=True, support_level=1)
    if row.p_mastery >= 0.8:
        assert row.mastered_with_support is True
        assert row.mastered_independently is False
    # Independent successes flip the state to independent mastery.
    for i in range(4):
        row, _ = _observe(db, event_id=f"i{i}", supported=False)
    assert row.p_mastery >= 0.8
    assert row.mastered_independently is True
    assert row.mastered_with_support is False


def test_uncertainty_shrinks_with_evidence():
    db = make_session()
    row1, _ = _observe(db, event_id="u1")
    u_early = row1.uncertainty
    for i in range(9):
        row1, _ = _observe(db, event_id=f"u{i + 2}")
    assert row1.uncertainty is not None and u_early is not None
    assert row1.uncertainty < u_early


def test_observation_row_records_the_full_evidence_contract():
    db = make_session()
    _observe(
        db,
        event_id="full-1",
        supported=True,
        support_level=2,
        prompt_level=1,
        hints_used=3,
        modality="visual",
        input_mode="aac",
    )
    from mastery_svc.models.tables import MasteryObservation

    obs = db.query(MasteryObservation).filter_by(event_id="full-1").one()
    assert obs.supported is True
    assert obs.support_level == 2
    assert obs.prompt_level == 1
    assert obs.hints_used == 3
    assert obs.modality == "visual"
    assert obs.input_mode == "aac"
