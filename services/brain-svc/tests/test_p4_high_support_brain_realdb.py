"""E2E-10, acceptance steps S3 and S13: persona P4 through brain finalization.

P4 is a NON_VERBAL learner with an AAC symbol board and switch access,
enrolled in a district (docs/redteam-handoff-2026-11-27.md section 3). These
tests go through the real HTTP routes of the brain-svc app, over the real
Postgres schema, with real access control:

  1. the clone-job worker pass (`POST /api/brain/internal/clone-jobs/run-pass`,
     the path baseline finalization queues) builds a brain that carries the
     functioning level, the supports and the interests;
  2. the brain cannot teach until the parent approves it, and can afterwards;
  3. the direct clone route (`POST /api/brain/clone`) derives NON_VERBAL from
     the parent assessment when the learner row still says STANDARD
     (`derive_functioning_level`, the back-stop in clone_pipeline.py).

Stubbed at the HTTP seam only: assessment-svc's readiness answer, and the
outbound learning-path init calls (recorded and asserted). Everything else is
real. The expected brain lives in tests/fixtures/p4_high_support_persona.json,
which learning-svc's P4 route test also reads.

Skips without a database (AIVO_TEST_DATABASE_URL / DATABASE_URL), like the
other DB-gated suites. All rows are fictional and are deleted afterwards.
"""
from __future__ import annotations

import json
import os
import time
import uuid
from pathlib import Path

import pytest

DB_URL = os.environ.get("AIVO_TEST_DATABASE_URL") or os.environ.get("DATABASE_URL") or ""
if DB_URL.startswith("postgres://"):
    DB_URL = "postgresql://" + DB_URL[len("postgres://") :]

pytestmark = pytest.mark.skipif(not DB_URL, reason="no test database configured")

PERSONA = json.loads(
    (Path(__file__).parent / "fixtures" / "p4_high_support_persona.json").read_text(encoding="utf-8")
)
INPUTS = PERSONA["inputs"]
EXPECTED = PERSONA["expectedBrain"]
SERVICE_TOKEN = "p4-e2e-service-token"

if DB_URL:
    import jwt
    from cryptography.hazmat.primitives.asymmetric import rsa
    from fastapi.testclient import TestClient
    from sqlalchemy import create_engine, text
    from sqlalchemy.orm import sessionmaker

    import brain_svc.auth as auth_module
    import brain_svc.models.database as database_module
    import brain_svc.routes.brain as brain_routes
    import brain_svc.services.clone_job_worker as worker_module
    import brain_svc.services.clone_pipeline as pipeline_module
    from brain_svc.main import app
    from brain_svc.models.database import get_db

    engine = create_engine(DB_URL)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    SIGNING_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


def _parent_token(parent_id: str, tenant_id: str) -> str:
    """A parent JWT in identity-svc's shape, verified by the real `require_auth`."""
    return jwt.encode(
        {
            "sub": parent_id,
            "email": "synthetic-p4-guardian@test.local",
            "role": "PARENT",
            "tenantId": tenant_id,
            "iss": "aivo:identity-svc",
            "exp": int(time.time()) + 600,
        },
        SIGNING_KEY,
        algorithm="RS256",
    )


class _P4:
    def __init__(self, tenant_id: str, parent_id: str, learner_id: str, job_id: str):
        self.tenant_id = tenant_id
        self.parent_id = parent_id
        self.learner_id = learner_id
        self.job_id = job_id
        self.path_inits: list[dict] = []
        self.bearer = {"Authorization": f"Bearer {_parent_token(parent_id, tenant_id)}"}


def _seed(db, *, learner_functioning_level: str) -> _P4:
    tenant_id, parent_id, learner_id = (str(uuid.uuid4()) for _ in range(3))
    job_id = f"p4-job-{uuid.uuid4()}"
    pa = INPUTS["parentAssessment"]
    db.execute(
        text("INSERT INTO tenants (id, name, type) VALUES (:id, :name, CAST(:type AS tenant_type))"),
        {"id": tenant_id, "name": INPUTS["tenant"]["name"], "type": INPUTS["tenant"]["type"]},
    )
    db.execute(
        text("INSERT INTO users (id, tenant_id, name, role, email) VALUES (:id, :tid, 'Synthetic Guardian P4', 'PARENT', :email)"),
        {"id": parent_id, "tid": tenant_id, "email": f"synthetic-p4-{parent_id[:8]}@test.local"},
    )
    db.execute(
        text(
            """INSERT INTO learners (id, tenant_id, user_id, parent_id, name, grade_level, functioning_level, curriculum_alignment)
               VALUES (:id, :tid, :uid, :pid, :name, :grade, CAST(:fl AS functioning_level), CAST(:ca AS jsonb))"""
        ),
        {
            "id": learner_id,
            "tid": tenant_id,
            "uid": parent_id,
            "pid": parent_id,
            "name": INPUTS["learner"]["name"],
            "grade": INPUTS["learner"]["gradeLevel"],
            "fl": learner_functioning_level,
            "ca": json.dumps({"grade_band": INPUTS["learner"]["gradeLevel"], "delivery_level": "2"}),
        },
    )
    db.execute(
        text(
            """INSERT INTO consents (tenant_id, subject_id, subject_type, consent_type, granted, actor_id, actor_role)
               VALUES (:tid, :lid, 'learner', 'child_data_collection', true, :pid, 'PARENT')"""
        ),
        {"tid": tenant_id, "lid": learner_id, "pid": parent_id},
    )
    db.execute(
        text(
            """INSERT INTO parent_assessments
                 (tenant_id, learner_id, communication_mode, device_interaction, response_method,
                  attention_span, diagnoses, responses, completed_at, submitted_by, submitter_relationship)
               VALUES (:tid, :lid, :cm, :di, :rm, :att, CAST(:dx AS jsonb), CAST(:resp AS jsonb), NOW(), :pid, 'parent')"""
        ),
        {
            "tid": tenant_id,
            "lid": learner_id,
            "cm": pa["communicationMode"],
            "di": pa["deviceInteraction"],
            "rm": pa["responseMethod"],
            "att": pa["attentionSpan"],
            "dx": json.dumps(pa["diagnoses"]),
            "resp": json.dumps(pa["responses"]),
            "pid": parent_id,
        },
    )
    db.execute(
        text(
            """INSERT INTO learner_profiles (tenant_id, learner_id, theta_placement, subject_thetas, baseline_completed_at)
               VALUES (:tid, :lid, :theta, CAST(:st AS jsonb), NOW())"""
        ),
        {
            "tid": tenant_id,
            "lid": learner_id,
            "theta": INPUTS["baseline"]["theta"],
            "st": json.dumps(INPUTS["baseline"]["subjectThetas"]),
        },
    )
    db.execute(
        text(
            """INSERT INTO adaptive_baseline_sessions (tenant_id, learner_id, status, state, finalized_at)
               VALUES (:tid, :lid, 'completed', '{}'::jsonb, NOW())"""
        ),
        {"tid": tenant_id, "lid": learner_id},
    )
    for slug in INPUTS["interestSignals"]:
        db.execute(
            text(
                """INSERT INTO learner_interest_signals (tenant_id, learner_id, slug, source, polarity)
                   VALUES (:tid, :lid, :slug, 'parent', 1)"""
            ),
            {"tid": tenant_id, "lid": learner_id, "slug": slug},
        )
    db.execute(
        text(
            """INSERT INTO iep_profiles (learner_id, accommodations, lifecycle_state, source)
               VALUES (:lid, CAST(:acc AS jsonb), 'finalised', 'uploaded')"""
        ),
        {"lid": learner_id, "acc": json.dumps(INPUTS["iepAccommodations"])},
    )
    now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    db.execute(
        text(
            """INSERT INTO brain_clone_jobs (id, tenant_id, learner_id, status, created_by, created_at, updated_at)
               VALUES (:id, :tid, :lid, 'queued', 'assessment-svc', :now, :now)"""
        ),
        {"id": job_id, "tid": tenant_id, "lid": learner_id, "now": now},
    )
    db.commit()
    return _P4(tenant_id, parent_id, learner_id, job_id)


def _cleanup(db, p4: _P4) -> None:
    db.rollback()
    for stmt in (
        "DELETE FROM brain_clone_job_events WHERE job_id = :job",
        "DELETE FROM brain_clone_jobs WHERE id = :job",
        "DELETE FROM brain_profile_changes WHERE learner_id = :lid",
        "DELETE FROM brain_state_snapshots WHERE learner_id = :lid",
        "DELETE FROM brain_states WHERE learner_id = :lid",
        "DELETE FROM iep_profiles WHERE learner_id = :lid",
        "DELETE FROM learner_interest_signals WHERE learner_id = :lid",
        "DELETE FROM adaptive_baseline_sessions WHERE learner_id = :lid",
        "DELETE FROM learner_profiles WHERE learner_id = :lid",
        "DELETE FROM parent_assessments WHERE learner_id = :lid",
        "DELETE FROM consents WHERE subject_id = :lid",
        "DELETE FROM learners WHERE id = :lid",
        "DELETE FROM users WHERE id = :pid",
        "DELETE FROM tenants WHERE id = :tid",
    ):
        try:
            with db.begin_nested():
                db.execute(
                    text(stmt),
                    {"job": p4.job_id, "lid": p4.learner_id, "pid": p4.parent_id, "tid": p4.tenant_id},
                )
        except Exception:  # a table this build does not have, or rows another table still references
            pass
    db.commit()


@pytest.fixture()
def client(monkeypatch):
    """The real app over the test database, with identity-svc's key and the
    two outbound HTTP seams (assessment-svc readiness, learning-path init)
    replaced. No lifespan: the background worker loop stays off, so the
    worker pass under test is the one the route runs."""

    def _get_db():
        db = SessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _get_db
    monkeypatch.setattr(database_module, "SessionLocal", SessionLocal)
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", SERVICE_TOKEN)
    monkeypatch.setattr(auth_module, "INTERNAL_SERVICE_TOKEN", SERVICE_TOKEN)
    monkeypatch.setattr(auth_module, "_key_cache", {"key": SIGNING_KEY.public_key(), "at": time.time()})
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.pop(get_db, None)


@pytest.fixture()
def p4(monkeypatch, request):
    level = getattr(request, "param", INPUTS["learner"]["functioningLevel"])
    db = SessionLocal()
    persona = _seed(db, learner_functioning_level=level)

    async def _readiness(learner_id: str):
        # assessment-svc's readiness answer for THIS learner only. Any other
        # queued job in a shared database parks instead of building.
        if learner_id == persona.learner_id:
            return {"canFinalize": True, "blockers": [], "policyHash": None}
        return None

    monkeypatch.setattr(worker_module, "fetch_baseline_readiness", _readiness)
    monkeypatch.setattr(brain_routes, "fetch_baseline_readiness", _readiness)

    class _Ok:
        status_code = 200

    def _record_post(url, json=None, headers=None, timeout=None):
        # `json` is httpx.post's own keyword; clone_brain passes it by name.
        persona.path_inits.append({"url": url, "json": json})
        return _Ok()

    monkeypatch.setattr(pipeline_module.httpx, "post", _record_post)
    try:
        yield persona
    finally:
        _cleanup(db, persona)
        db.close()


def _assert_p4_brain(brain: dict, *, source: str) -> None:
    profile = brain["functioningLevelProfile"]
    assert profile["level"] == "NON_VERBAL"
    assert profile["source"] == source
    assert profile["interests"] == EXPECTED["functioningLevelProfile"]["interests"]
    signals = brain["disabilitySignals"]
    assert signals["communication_mode"] == INPUTS["parentAssessment"]["communicationMode"]
    assert signals["communication_needs"] == signals["communication_mode"]
    # Switch access was explicit in intake. The finalized IEP supplies the other supports.
    assert set(brain["activeAccommodations"]) == {"switch_scanning", *INPUTS["iepAccommodations"]}
    assert set(brain["activeTutors"]) == {"nova", "sage", "spark", "chrono", "pixel", "echo", "harmony"}
    assert set(brain["masteryLevels"]) >= {"math", "ela", "science", "history", "coding"}
    assert brain["sensoryProfile"] == EXPECTED["sensoryProfile"]
    # ADR 0009 rule C: nothing in intake becomes a disability category.
    assert brain["iepProfile"]["disabilityCategories"] == []
    assert brain["iepProfile"]["functioningLevel"] == "NON_VERBAL"
    assert set(INPUTS["iepAccommodations"]) <= set(brain["iepProfile"]["accommodations"])


def test_p4_worker_pass_builds_a_non_verbal_brain_that_teaches_only_after_parent_approval(client, p4):
    # The worker pass is service-only.
    assert client.post("/api/brain/internal/clone-jobs/run-pass", json={}).status_code == 401

    ran = client.post(
        "/api/brain/internal/clone-jobs/run-pass",
        json={"batchLimit": 100},
        headers={"x-service-token": SERVICE_TOKEN},
    )
    assert ran.status_code == 200, ran.text
    assert ran.json()["stats"]["review_required"] >= 1

    db = SessionLocal()
    try:
        job = db.execute(
            text("SELECT status, generator_version FROM brain_clone_jobs WHERE id = :id"), {"id": p4.job_id}
        ).mappings().first()
        assert job["status"] == "review_required"
        assert job["generator_version"]
        events = db.execute(
            text("SELECT explanation FROM brain_clone_job_events WHERE job_id = :id ORDER BY created_at"),
            {"id": p4.job_id},
        ).scalars().all()
    finally:
        db.close()
    built_from = next(m for m in events if m.startswith("Building the Brain profile"))
    for evidence in ("learner_functioning_level", "parent_assessment", "baseline", "iep_profile", "interest_signals"):
        assert evidence in built_from, built_from

    # The parent reviews the pending brain: level, supports and interests are on it.
    pending = client.get(f"/api/brain/{p4.learner_id}", headers=p4.bearer)
    assert pending.status_code == 200, pending.text
    brain = pending.json()
    assert brain["approvalStatus"] == "pending_parent_review"
    _assert_p4_brain(brain, source="explicit")
    assert brain["xaiExplanation"]["baseline_placement"]["subjectThetas"] == INPUTS["baseline"]["subjectThetas"]

    # brain-svc told learning-svc the level for every subject path it opened.
    assert p4.path_inits, "the clone must open learning paths"
    for call in p4.path_inits:
        assert f"/api/learning/path/{p4.learner_id}/" in call["url"]
        assert call["json"] == {"functioning_level": "NON_VERBAL"}

    # Teach gate: an unapproved brain is not served as the teaching revision.
    assert client.get(f"/api/brain/{p4.learner_id}/approved", headers=p4.bearer).status_code == 404

    refused = client.post(f"/api/brain/{p4.learner_id}/approve", json={"consent_given": True}, headers=p4.bearer)
    assert refused.status_code == 400, "Responsible-AI acknowledgement is required"
    approved = client.post(
        f"/api/brain/{p4.learner_id}/approve",
        json={"consent_given": True, "rai_acknowledged": True, "rai_version": "1"},
        headers=p4.bearer,
    )
    assert approved.status_code == 200, approved.text

    teaching = client.get(f"/api/brain/{p4.learner_id}/approved", headers=p4.bearer)
    assert teaching.status_code == 200, teaching.text
    taught = teaching.json()
    assert taught["approvalStatus"] == "approved"
    _assert_p4_brain(taught, source="explicit")

    # Older approved brains only stored communication_needs. The tutor's
    # normal read gets communication_mode without modifying that revision.
    with SessionLocal.begin() as db:
        db.execute(
            text("""UPDATE brain_states
                    SET disability_signals = disability_signals - 'communication_mode'
                    WHERE learner_id = :lid"""),
            {"lid": p4.learner_id},
        )
    legacy_teaching = client.get(f"/api/brain/{p4.learner_id}?approved=true", headers=p4.bearer)
    assert legacy_teaching.status_code == 200, legacy_teaching.text
    _assert_p4_brain(legacy_teaching.json(), source="explicit")
    with SessionLocal.begin() as db:
        stored_signals = db.execute(
            text("SELECT disability_signals FROM brain_states WHERE learner_id = :lid"),
            {"lid": p4.learner_id},
        ).scalar_one()
        assert "communication_mode" not in stored_signals


def test_p4_another_familys_parent_cannot_read_or_approve_the_brain(client, p4):
    client.post(
        "/api/brain/internal/clone-jobs/run-pass", json={"batchLimit": 100}, headers={"x-service-token": SERVICE_TOKEN}
    )
    stranger = {"Authorization": f"Bearer {_parent_token(str(uuid.uuid4()), p4.tenant_id)}"}
    assert client.get(f"/api/brain/{p4.learner_id}", headers=stranger).status_code == 403
    assert (
        client.post(
            f"/api/brain/{p4.learner_id}/approve",
            json={"consent_given": True, "rai_acknowledged": True},
            headers=stranger,
        ).status_code
        == 403
    )


@pytest.mark.parametrize("p4", ["STANDARD"], indirect=True)
def test_p4_clone_route_derives_non_verbal_when_the_learner_row_still_says_standard(client, p4):
    """derive_functioning_level's back-stop: the parent assessment was stored
    without the level router running, so `learners.functioning_level` is the
    STANDARD default. The brain must still be NON_VERBAL, and say why."""
    cloned = client.post("/api/brain/clone", json={"learner_id": p4.learner_id}, headers=p4.bearer)
    assert cloned.status_code == 200, cloned.text
    body = cloned.json()
    assert body["functioning_level"] == "NON_VERBAL"
    assert set(body["active_accommodations"]) == {"switch_scanning", *INPUTS["iepAccommodations"]}

    pending = client.get(f"/api/brain/{p4.learner_id}", headers=p4.bearer)
    assert pending.status_code == 200, pending.text
    _assert_p4_brain(pending.json(), source="parent_assessment_derivation")
