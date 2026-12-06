import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from mastery_svc.auth import AuthClaims
from mastery_svc.models import tables  # noqa: F401 — register models on Base
from mastery_svc.models.database import Base
from mastery_svc.models.schemas import ObserveRequest
from mastery_svc.routes.mastery import reading_evidence
from mastery_svc.services import mastery_store


@pytest.fixture()
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    try:
        yield session
    finally:
        session.close()


def test_observe_creates_row_and_moves_mastery(db):
    row, dup = mastery_store.observe(
        db,
        ObserveRequest(learner_id="L1", tenant_id="T1", skill_id="math.add", subject="math", correct=True, difficulty="medium", event_id="e1"),
    )
    assert dup is False
    assert row.n_obs == 1
    p1 = row.p_mastery

    row2, dup2 = mastery_store.observe(
        db,
        ObserveRequest(learner_id="L1", skill_id="math.add", subject="math", correct=True, event_id="e2"),
    )
    assert dup2 is False
    assert row2.p_mastery > p1
    assert row2.n_obs == 2


@pytest.mark.parametrize("decoding_correct", [True, False])
def test_print_decoding_and_read_aloud_comprehension_stay_independent(db, decoding_correct, monkeypatch):
    monkeypatch.setattr(mastery_store.config, "model_backend_for_subject", lambda _: "dkt")

    def fail_on_cross_skill_checkpoint():
        pytest.fail("Separate reading evidence cannot use the cross-skill DKT checkpoint")

    monkeypatch.setattr(mastery_store.dkt.service, "is_loaded", fail_on_cross_skill_checkpoint)
    decode = "ccss.ela.1.rf.3b"
    comprehend = "ccss.ela.1.rl.1"
    scope = {"learner_id": "reading-fixture", "tenant_id": "fixture-tenant"}
    for _ in range(8):
        mastery_store.observe(db, ObserveRequest(
            **scope, subject="reading", skill_id=decode, correct=decoding_correct, latency_ms=250,
        ))

    auth = AuthClaims(sub="service", email="", role="service")
    initial = reading_evidence(db=db, claims=auth, **scope)
    assert initial["comprehension"] == []
    assert len(initial["decoding"]) == 1

    for unverified_skill in (decode, "reading"):
        with pytest.raises(mastery_store.UnverifiedReadAloudEvidence):
            mastery_store.observe(db, ObserveRequest(
                **scope, subject="reading", skill_id=unverified_skill, correct=True, modality="target_read_aloud",
            ))
    for _ in range(8):
        mastery_store.observe(db, ObserveRequest(
            **scope, subject="reading", skill_id=comprehend, correct=True, modality="target_read_aloud",
        ))

    recovered = reading_evidence(db=db, claims=auth, **scope)
    assert recovered["decoding"] == initial["decoding"]
    result = mastery_store.get_skill(db, scope["learner_id"], comprehend)
    assert result.n_obs == result.independent_obs == 8
    assert result.p_mastery > 0.8
    assert len(recovered["comprehension"]) == 1
    other_scope = reading_evidence(scope["learner_id"], "another-tenant", db, auth)
    assert other_scope["decoding"] == other_scope["comprehension"] == []


def test_observe_is_idempotent_on_event_id(db):
    req = ObserveRequest(learner_id="L2", skill_id="math.add", subject="math", correct=True, event_id="dup-1")
    row, dup = mastery_store.observe(db, req)
    assert dup is False
    p, n = row.p_mastery, row.n_obs

    row_again, dup_again = mastery_store.observe(db, req)  # exact replay
    assert dup_again is True
    assert row_again.p_mastery == p
    assert row_again.n_obs == n  # not double-counted


def test_trend_rises_on_correct_streak(db):
    for i in range(5):
        mastery_store.observe(
            db,
            ObserveRequest(learner_id="L3", skill_id="s1", subject="math", correct=True, event_id=f"t{i}"),
        )
    row = mastery_store.get_skill(db, "L3", "s1")
    assert row.last_trend == "rising"


def test_next_skill_picks_lowest_mastery(db):
    mastery_store.observe(db, ObserveRequest(learner_id="L4", skill_id="easy", subject="math", correct=True, event_id="a1"))
    mastery_store.observe(db, ObserveRequest(learner_id="L4", skill_id="hard", subject="math", correct=False, event_id="b1"))
    nxt = mastery_store.next_skill(db, "L4", "math")
    assert nxt.skill_id == "hard"
