"""Skill-id registry validation + evidence age (GL-A6-5, GL-A6-4).

New mastery rows are checked against the exported skill-graphs catalogue:
warn mode logs and still tracks (live learning never breaks on catalogue
lag), enforce mode rejects with the validation-failed envelope, an
unavailable registry degrades loudly instead of blocking learning, and
existing rows are grandfathered. Every observation stamps
last_evidence_at — including access barriers.
"""
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from mastery_svc.models import tables  # noqa: F401 — register models on Base
from mastery_svc.models.database import Base
from mastery_svc.models.schemas import ObserveRequest
from mastery_svc.services import mastery_store, skill_registry
from mastery_svc.services.skill_registry import (
    UnknownSkillId,
    check_new_skill,
    normalize_skill_id,
)

# The real exported catalogue (Workstream A4 artifact) — used as-is.
KNOWN_ID = "actfl.communities.12"


@pytest.fixture()
def db_session():
    # StaticPool: ONE shared connection, so the TestClient's worker thread
    # sees the same in-memory database the fixture created tables on.
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture(autouse=True)
def _fresh_registry(monkeypatch):
    skill_registry._reset_for_tests()
    monkeypatch.delenv("AIVO_SKILL_CATALOGUE_PATH", raising=False)
    monkeypatch.delenv("AIVO_MASTERY_SKILL_REGISTRY", raising=False)
    yield
    skill_registry._reset_for_tests()


def test_normalization_matches_curriculum_rule():
    assert normalize_skill_id("MATH-K.CC.1") == "math.k.cc.1"
    assert normalize_skill_id("math.k.cc.1") == "math.k.cc.1"
    assert normalize_skill_id("  ela-rl.2.3 ") == "ela.rl.2.3"


def test_known_id_passes_in_every_mode(monkeypatch):
    assert check_new_skill(KNOWN_ID) == "known"
    monkeypatch.setenv("AIVO_MASTERY_SKILL_REGISTRY", "enforce")
    assert check_new_skill(KNOWN_ID) == "known"
    # Legacy hyphen form of a catalogue id also matches.
    assert check_new_skill("ACTFL-communities.12") == "known"


def test_warn_mode_flags_but_does_not_block():
    assert check_new_skill("no-such.skill.999") == "unknown"


def test_enforce_mode_rejects_unknown(monkeypatch):
    monkeypatch.setenv("AIVO_MASTERY_SKILL_REGISTRY", "enforce")
    with pytest.raises(UnknownSkillId):
        check_new_skill("no-such.skill.999")


def test_off_mode_and_unavailable_registry_never_block(monkeypatch, tmp_path):
    monkeypatch.setenv("AIVO_MASTERY_SKILL_REGISTRY", "off")
    assert check_new_skill("anything.at.all") == "unchecked"
    # Enforce mode with an unreadable catalogue: degrade loudly, never block.
    monkeypatch.setenv("AIVO_MASTERY_SKILL_REGISTRY", "enforce")
    monkeypatch.setenv("AIVO_SKILL_CATALOGUE_PATH", str(tmp_path / "missing.json"))
    assert check_new_skill("no-such.skill.999") == "unchecked"


def test_custom_catalogue_path(monkeypatch, tmp_path):
    cat = tmp_path / "cat.json"
    cat.write_text(json.dumps({"skills": [{"id": "custom.skill.1"}]}))
    monkeypatch.setenv("AIVO_SKILL_CATALOGUE_PATH", str(cat))
    monkeypatch.setenv("AIVO_MASTERY_SKILL_REGISTRY", "enforce")
    assert check_new_skill("custom.skill.1") == "known"
    with pytest.raises(UnknownSkillId):
        check_new_skill(KNOWN_ID)  # not in the custom catalogue


def test_default_catalogue_resolution_never_raises(tmp_path):
    # The docker image mounts the module at /app/src/mastery_svc/services/ —
    # only five ancestors, where the old fixed parents[5] index raised
    # IndexError AT IMPORT and crash-looped the container (staging deploy
    # #439). Resolution must be total in ANY layout depth.
    shallow = skill_registry._default_catalogue("/app/src/mastery_svc/services/skill_registry.py")
    assert shallow == Path("/") / skill_registry._CATALOGUE_REL  # degrade path, no raise

    # An ancestor that carries the artifact (repo root / image /app) wins.
    site = tmp_path / "packages" / "skill-graphs" / "data"
    site.mkdir(parents=True)
    (site / "catalogue.generated.json").write_text(json.dumps({"skills": []}))
    module = tmp_path / "src" / "mastery_svc" / "services" / "skill_registry.py"
    module.parent.mkdir(parents=True)
    module.write_text("")
    assert skill_registry._default_catalogue(str(module)) == site / "catalogue.generated.json"

    # The real checkout resolves to the committed Workstream A4 artifact.
    assert skill_registry._DEFAULT_CATALOGUE.is_file()


def _observe(db, skill_id: str, *, correct=True, access_barrier=False, event_id=None):
    return mastery_store.observe(
        db,
        ObserveRequest(
            learner_id="l-reg",
            skill_id=skill_id,
            subject="world-languages",
            correct=correct,
            access_barrier=access_barrier,
            event_id=event_id,
        ),
    )


def test_observe_stamps_evidence_age_and_grandfathers_existing(db_session, monkeypatch):
    row, _ = _observe(db_session, KNOWN_ID)
    assert row.last_evidence_at is not None
    first_evidence = row.last_evidence_at

    # A barrier is evidence of contact — the stamp moves, the posterior not.
    p_before = row.p_mastery
    row2, _ = _observe(db_session, KNOWN_ID, access_barrier=True)
    assert row2.p_mastery == p_before
    assert row2.last_evidence_at >= first_evidence

    # Existing rows are grandfathered: enforce mode still accepts updates
    # to a row that was created before the id left the catalogue.
    monkeypatch.setenv(
        "AIVO_SKILL_CATALOGUE_PATH", "/nonexistent-but-row-exists.json"
    )
    monkeypatch.setenv("AIVO_MASTERY_SKILL_REGISTRY", "enforce")
    row3, _ = _observe(db_session, KNOWN_ID)
    assert row3.n_obs == row.n_obs


def test_enforce_mode_route_answers_validation_envelope(db_session, monkeypatch):
    from mastery_svc.auth import AuthClaims, require_auth
    from mastery_svc.main import app
    from mastery_svc.models.database import get_db

    monkeypatch.setenv("AIVO_MASTERY_SKILL_REGISTRY", "enforce")
    app.dependency_overrides[get_db] = lambda: db_session
    app.dependency_overrides[require_auth] = lambda: AuthClaims(
        sub="test", email="", role="service"
    )
    try:
        client = TestClient(app)
        res = client.post(
            "/api/mastery/observe",
            json={"learner_id": "l-reg2", "skill_id": "phantom.skill.1", "correct": True},
        )
    finally:
        app.dependency_overrides.pop(get_db, None)
        app.dependency_overrides.pop(require_auth, None)
    assert res.status_code == 422
    body = res.json()
    assert body["error"]["code"] == "validation-failed"
    assert body["error"]["details"]["skillId"] == "phantom.skill.1"
    assert body["error"]["details"]["reason"] == "not-in-skill-catalogue"
