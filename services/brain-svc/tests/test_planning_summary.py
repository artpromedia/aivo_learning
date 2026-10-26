"""Planning Assistant learner planning summary (WS11) — privacy boundary.

The summary is the ONLY learner context the parent planning assistant may
receive, so this suite pins the boundary in three ways:

  1. the closed field allowlist is byte-exact — adding a field fails here
     first, forcing a deliberate privacy review;
  2. against a real learner + brain state carrying diagnosis-shaped
     content, the response holds ONLY functional fields: unsafe
     accommodation labels are dropped, and no diagnosis / IEP narrative /
     parent-note text appears anywhere in the serialized payload;
  3. only service-role callers may read it; unknown learners 404.

Skips without a database (same convention as the other DB-gated suites).
"""
from __future__ import annotations

import json
import os
import uuid

import pytest

from brain_svc.auth import AuthClaims
from brain_svc.routes.planning_summary import (
    _SAFE_ACCOMMODATION_LABELS,
    PLANNING_SUMMARY_FIELDS,
    get_planning_summary,
)

DB_URL = os.environ.get("AIVO_TEST_DATABASE_URL") or os.environ.get("DATABASE_URL") or ""
# SQLAlchemy 2 refuses the libpq "postgres://" scheme CI's DATABASE_URL uses.
if DB_URL.startswith("postgres://"):
    DB_URL = "postgresql://" + DB_URL[len("postgres://") :]

pytestmark_db = pytest.mark.skipif(not DB_URL, reason="no test database configured")

if DB_URL:
    from sqlalchemy import create_engine, text
    from sqlalchemy.orm import sessionmaker

    engine = create_engine(DB_URL)
    SessionLocal = sessionmaker(bind=engine)


# ── 1. The allowlist itself is contract ───────────────────────────────────

def test_field_allowlist_is_exact():
    """Widening the summary is a deliberate act — this literal must be
    edited in the same change, forcing the privacy review."""
    assert frozenset(
        {
            "learnerId",
            "gradeTarget",
            "subjectDeliveryBands",
            "masteredObjectiveIds",
            "reinforcementObjectiveIds",
            "prerequisiteSkillIds",
            "modalityPreferences",
            "readingDemand",
            "responseModes",
            "visualSupport",
            "audioSupport",
            "recommendedSessionMinutes",
            "breakSupport",
            "workloadSensitivity",
            "approvedAccommodationLabels",
            "profileRevisionId",
            "brainStateId",
            "brainVersion",
        }
    ) == PLANNING_SUMMARY_FIELDS


def test_no_forbidden_field_names():
    joined = " ".join(sorted(PLANNING_SUMMARY_FIELDS)).lower()
    for banned in ("diagnos", "disability", "iep", "narrative", "note", "assessment", "answer", "token"):
        assert banned not in joined, f"forbidden concept '{banned}' in the summary fields"


def test_accommodation_labels_are_functional_only():
    for label in _SAFE_ACCOMMODATION_LABELS:
        assert label.replace("_", "").isalpha()
    for banned in ("autism", "adhd", "dyslexia", "diagnosis", "disorder"):
        assert all(banned not in label for label in _SAFE_ACCOMMODATION_LABELS)


# ── 2/3. Real DB behavior ─────────────────────────────────────────────────

@pytest.fixture()
def learner_fixture():
    ids = {
        "tenant": str(uuid.uuid4()),
        "parent": str(uuid.uuid4()),
        "user": str(uuid.uuid4()),
        "learner": str(uuid.uuid4()),
        "brain": str(uuid.uuid4()),
    }
    db = SessionLocal()
    try:
        db.execute(
            text("INSERT INTO tenants (id, name) VALUES (:id, 'planning-summary-e2e')"),
            {"id": ids["tenant"]},
        )
        for uid, role in ((ids["parent"], "PARENT"), (ids["user"], "LEARNER")):
            db.execute(
                text(
                    """INSERT INTO users (id, tenant_id, email, name, role)
                       VALUES (:id, :tid, :email, 'PS Fixture', :role)"""
                ),
                {"id": uid, "tid": ids["tenant"], "email": f"ps-{uid}@test.local", "role": role},
            )
        db.execute(
            text(
                """INSERT INTO learners
                       (id, tenant_id, user_id, parent_id, name, grade_level, affiliation_status)
                   VALUES (:id, :tid, :uid, :pid, 'PS Learner', '4', 'independent')"""
            ),
            {"id": ids["learner"], "tid": ids["tenant"], "uid": ids["user"], "pid": ids["parent"]},
        )
        # A brain state deliberately carrying diagnosis-shaped content the
        # summary must NEVER forward.
        db.execute(
            text(
                """INSERT INTO brain_states
                       (id, tenant_id, learner_id, version, functioning_level_profile,
                        sensory_profile, active_accommodations, iep_profile,
                        disability_signals, parent_notes, created_at, updated_at)
                   VALUES (:id, :tid, :lid, 3, CAST(:flp AS jsonb), CAST(:sensory AS jsonb),
                           CAST(:acc AS jsonb), CAST(:iep AS jsonb), CAST(:dis AS jsonb),
                           :notes, NOW(), NOW())"""
            ),
            {
                "id": ids["brain"],
                "tid": ids["tenant"],
                "lid": ids["learner"],
                "flp": json.dumps(
                    {
                        "level": "SUPPORTED",
                        "subject_levels": {"math": "SUPPORTED", "reading": "EMERGING"},
                        "preferred_modalities": ["visual", "kinesthetic"],
                        "reading_demand": "reduced",
                        "response_modes": ["tap", "speech"],
                    }
                ),
                "sensory": json.dumps({"visual_support": True, "audio_support": False}),
                "acc": json.dumps(
                    [
                        "extended time",
                        "Movement breaks",
                        # These must be DROPPED — diagnosis-shaped/narrative.
                        "autism spectrum support plan",
                        "see IEP notes for medication schedule",
                    ]
                ),
                "iep": json.dumps({"goals": ["confidential IEP goal narrative"]}),
                "dis": json.dumps({"adhd": 0.91}),
                "notes": "Parent reports an ADHD diagnosis in 2024.",
            },
        )
        db.commit()
        yield ids, db
    finally:
        db.rollback()
        for stmt, key in (
            ("DELETE FROM brain_states WHERE id = :id", "brain"),
            ("DELETE FROM learners WHERE id = :id", "learner"),
            ("DELETE FROM users WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM tenants WHERE id = :id", "tenant"),
        ):
            db.execute(text(stmt), {"id": ids[key]})
        db.commit()
        db.close()


SERVICE = AuthClaims(sub="family-svc", email="", role="service")


@pytestmark_db
@pytest.mark.asyncio
async def test_summary_is_closed_and_functional(learner_fixture):
    ids, db = learner_fixture
    summary = await get_planning_summary(ids["learner"], db=db, auth=SERVICE)

    # Byte-exact key set — the runtime assert is repeated here as contract.
    assert set(summary.keys()) == PLANNING_SUMMARY_FIELDS
    assert summary["learnerId"] == ids["learner"]
    assert summary["gradeTarget"] == "4"
    assert summary["subjectDeliveryBands"] == {"math": "SUPPORTED", "reading": "EMERGING"}
    assert summary["modalityPreferences"] == ["visual", "kinesthetic"]
    assert summary["readingDemand"] == "reduced"
    assert summary["visualSupport"] is True
    assert summary["audioSupport"] is False
    # SUPPORTED level → 20-minute sessions, elevated workload sensitivity.
    assert summary["recommendedSessionMinutes"] == 20
    assert summary["workloadSensitivity"] == "elevated"
    assert summary["brainVersion"] == 3
    assert summary["profileRevisionId"] == f"brain:{ids['brain']}:v3"

    # Only allowlisted functional labels survive; diagnosis-shaped dropped.
    assert summary["approvedAccommodationLabels"] == ["extended_time", "movement_breaks"]

    # NOTHING diagnosis/narrative-shaped anywhere in the payload.
    serialized = json.dumps(summary).lower()
    for banned in ("autism", "adhd", "diagnosis", "medication", "iep", "confidential", "parent reports"):
        assert banned not in serialized, f"'{banned}' leaked into the planning summary"


@pytestmark_db
@pytest.mark.asyncio
async def test_non_service_callers_are_refused(learner_fixture):
    from fastapi import HTTPException

    ids, db = learner_fixture
    for role in ("PARENT", "TEACHER", "PLATFORM_ADMIN"):
        with pytest.raises(HTTPException) as err:
            await get_planning_summary(
                ids["learner"], db=db, auth=AuthClaims(sub="u", email="", role=role)
            )
        assert err.value.status_code == 403


@pytestmark_db
@pytest.mark.asyncio
async def test_unknown_learner_404():
    from fastapi import HTTPException

    db = SessionLocal()
    try:
        with pytest.raises(HTTPException) as err:
            await get_planning_summary(str(uuid.uuid4()), db=db, auth=SERVICE)
        assert err.value.status_code == 404
    finally:
        db.close()


@pytestmark_db
@pytest.mark.asyncio
async def test_learner_without_brain_state_degrades_to_defaults(learner_fixture):
    ids, db = learner_fixture
    db.execute(text("DELETE FROM brain_states WHERE id = :id"), {"id": ids["brain"]})
    db.commit()
    summary = await get_planning_summary(ids["learner"], db=db, auth=SERVICE)
    assert set(summary.keys()) == PLANNING_SUMMARY_FIELDS
    assert summary["brainStateId"] is None
    assert summary["recommendedSessionMinutes"] == 20  # STANDARD default
    assert summary["approvedAccommodationLabels"] == []
