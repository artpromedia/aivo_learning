import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from mastery_svc.models import tables  # noqa: F401 — register models
from mastery_svc.models.database import Base
from mastery_svc.models.schemas import ObserveRequest
from mastery_svc.services import mastery_store
from mastery_svc.services.aggregate import mastery_band, mean_p_by_subject


def test_mean_p_by_subject_matches_mean_of_skills():
    rows = [("math", 0.8), ("math", 0.4), ("reading", 0.6)]
    agg = mean_p_by_subject(rows)
    assert agg["math"] == 0.6  # (0.8 + 0.4) / 2 — the subject aggregate is the mean of its skills
    assert agg["reading"] == 0.6


def test_mean_p_by_subject_empty():
    assert mean_p_by_subject([]) == {}


def test_mastery_band_buckets_match_scoring_policy():
    assert mastery_band(0.10) == "not_started"
    assert mastery_band(0.30) == "emerging"
    assert mastery_band(0.50) == "approaching"
    assert mastery_band(0.80) == "on_grade_level"
    assert mastery_band(0.95) == "stretching"
    # boundaries are exclusive-upper, matching masteryLevelFromScore
    assert mastery_band(0.15) == "emerging"
    assert mastery_band(0.40) == "approaching"
    assert mastery_band(0.90) == "stretching"


@pytest.fixture()
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    try:
        yield session
    finally:
        session.close()


def test_subject_aggregate_tracks_each_session_no_lag(db):
    """P6 regression for the P2 fix: the subject aggregate reflects each session's per-skill update
    immediately — it never lags a stale snapshot."""
    def subject_mean():
        rows = mastery_store.list_skills(db, "L", "math")
        return mean_p_by_subject([(r.subject, r.p_mastery) for r in rows])["math"]

    mastery_store.observe(db, ObserveRequest(learner_id="L", skill_id="math.add", subject="math", correct=True, event_id="a1"))
    after_first = subject_mean()
    # A second correct answer on the same skill must move the SUBJECT aggregate in the same session.
    mastery_store.observe(db, ObserveRequest(learner_id="L", skill_id="math.add", subject="math", correct=True, event_id="a2"))
    after_second = subject_mean()
    assert after_second > after_first

    # Aggregate is always exactly the mean of the live per-skill rows (no stale copy).
    rows = mastery_store.list_skills(db, "L", "math")
    assert round(after_second, 4) == round(sum(r.p_mastery for r in rows) / len(rows), 4)


class _StubQuery:
    def __init__(self, tenant):
        self._tenant = tenant

    def filter(self, *_a):
        return self

    def limit(self, *_a):
        return self

    def scalar(self):
        return self._tenant


class _StubDb:
    def __init__(self, tenant):
        self.tenant = tenant
        self.executed = []

    def query(self, *_a):
        return _StubQuery(self.tenant)

    def execute(self, *a, **k):  # pragma: no cover — must never be called
        self.executed.append(a)
        raise AssertionError("mastery-svc must not write brain_states")

    def rollback(self):
        pass


def test_brain_aggregate_is_a_brain_svc_inbox_command_not_a_direct_write(monkeypatch):
    """J4.2: brain-svc is the only brain_states writer; mastery-svc sends the subject only."""
    from mastery_svc.services import aggregate

    sent = {}

    class _Res:
        status_code = 200

        def json(self):
            return {"status": "applied", "result": {"bandCrossed": True}}

    def fake_post(url, json, headers, timeout):
        sent.update(url=url, body=json, headers=headers)
        return _Res()

    monkeypatch.setattr(aggregate, "subject_mean", lambda *_a: 0.7)
    monkeypatch.setattr(aggregate, "INTERNAL_SERVICE_TOKEN", "tok")
    monkeypatch.setattr(aggregate.httpx, "post", fake_post)
    db = _StubDb("11111111-1111-4111-8111-111111111111")
    out = aggregate.sync_brain_state_aggregate(db, "22222222-2222-4222-8222-222222222222", "math")
    assert out == {"subject": "math", "mean": 0.7, "band_crossed": True}
    assert sent["url"].endswith("/api/brain/inbox/commands")
    assert sent["headers"] == {"x-service-token": "tok"}
    body = sent["body"]
    assert body["commandType"] == "brain.mastery_aggregate.sync"
    assert body["tenantId"] == "11111111-1111-4111-8111-111111111111"
    assert body["payload"] == {"subjectKey": "math"}
    assert db.executed == []


def test_brain_aggregate_without_a_tenant_sends_nothing(monkeypatch):
    from mastery_svc.services import aggregate

    monkeypatch.setattr(aggregate, "subject_mean", lambda *_a: 0.7)
    monkeypatch.setattr(aggregate, "INTERNAL_SERVICE_TOKEN", "tok")
    monkeypatch.setattr(
        aggregate.httpx, "post", lambda *a, **k: (_ for _ in ()).throw(AssertionError("sent"))
    )
    assert aggregate.sync_brain_state_aggregate(_StubDb(None), "L", "math") is None
