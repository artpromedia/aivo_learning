"""brain-svc command inbox against the REAL Postgres schema (CC-08).

Proves, on the migrated schema (0252), what a mock cannot: the unique
idempotency key makes a redelivery a ``duplicate`` (no second apply, no
second state_seq bump); ``state_seq`` is monotonic across applied commands;
a cross-tenant command is refused and recorded; an optimistic pin that is
stale is refused; a malicious "recommendation effect" that escalates mastery
beyond the bounded nudge is refused; out-of-order scaffold evidence
converges to the observed-order state; and when mastery-svc holds
canonical rows for the subject the session fold is ``superseded`` by the
canonical mean (precedence), leaving the ledger reproducible.

Skips without a database (AIVO_TEST_DATABASE_URL / DATABASE_URL).
Creates its own tenant/parent/learner/brain rows and deletes them.
"""

from __future__ import annotations

import os
import uuid

import pytest

DB_URL = os.environ.get("AIVO_TEST_DATABASE_URL") or os.environ.get("DATABASE_URL") or ""
# SQLAlchemy 2.x dropped the bare ``postgres://`` alias (same normalization as models/database.py).
if DB_URL.startswith("postgres://"):
    DB_URL = "postgresql://" + DB_URL[len("postgres://") :]

pytestmark = pytest.mark.skipif(not DB_URL, reason="no test database configured")

if DB_URL:
    from sqlalchemy import create_engine, text
    from sqlalchemy.orm import sessionmaker

    from brain_svc.services import inbox as inbox_module
    from brain_svc.services.inbox import adjudicate_command

    engine = create_engine(DB_URL)
    SessionLocal = sessionmaker(bind=engine)


@pytest.fixture()
def rows():
    db = SessionLocal()
    tenant_id, other_tenant, parent_id, learner_id = (str(uuid.uuid4()) for _ in range(4))
    db.execute(
        text(
            "INSERT INTO tenants (id, name, type) VALUES (:id, 'inbox-e2e', 'B2C_FAMILY'), (:oid, 'inbox-e2e-other', 'B2C_FAMILY')"
        ),
        {"id": tenant_id, "oid": other_tenant},
    )
    db.execute(
        text(
            "INSERT INTO users (id, name, role, email) VALUES (:id, 'Inbox Parent', 'PARENT', :email)"
        ),
        {"id": parent_id, "email": f"inbox-{parent_id[:8]}@test.local"},
    )
    db.execute(
        text(
            """INSERT INTO learners (id, tenant_id, user_id, parent_id, name)
               VALUES (:id, :tid, :uid, :pid, 'Inbox Learner')"""
        ),
        {"id": learner_id, "tid": tenant_id, "uid": parent_id, "pid": parent_id},
    )
    brain_id = str(uuid.uuid4())
    db.execute(
        text(
            """INSERT INTO brain_states (id, tenant_id, learner_id, mastery_levels, scaffold_levels,
                                         active_accommodations, approval_status, version)
               VALUES (:id, :tid, :lid, '{"math": 40}'::jsonb, '{}'::jsonb, '["extra_time"]'::jsonb,
                       'approved', 1)"""
        ),
        {"id": brain_id, "tid": tenant_id, "lid": learner_id},
    )
    db.commit()
    try:
        yield {
            "db": db,
            "tenant": tenant_id,
            "other_tenant": other_tenant,
            "learner": learner_id,
            "brain": brain_id,
        }
    finally:
        db.rollback()
        db.execute(
            text("DELETE FROM brain_state_commands WHERE learner_id = :lid"), {"lid": learner_id}
        )
        db.execute(
            text("DELETE FROM learner_skill_mastery WHERE learner_id = :lid"), {"lid": learner_id}
        )
        db.execute(
            text("DELETE FROM brain_state_snapshots WHERE learner_id = :lid"), {"lid": learner_id}
        )
        db.execute(text("DELETE FROM brain_states WHERE learner_id = :lid"), {"lid": learner_id})
        db.execute(text("DELETE FROM learners WHERE id = :lid"), {"lid": learner_id})
        db.execute(text("DELETE FROM users WHERE id = :pid"), {"pid": parent_id})
        db.execute(
            text("DELETE FROM tenants WHERE id IN (:tid, :oid)"),
            {"tid": tenant_id, "oid": other_tenant},
        )
        db.commit()
        db.close()


def _brain(db, brain_id):
    return (
        db.execute(
            text(
                "SELECT state_seq, scaffold_levels, mastery_levels, active_accommodations FROM brain_states WHERE id = :id"
            ),
            {"id": brain_id},
        )
        .mappings()
        .first()
    )


def _scaffold_cmd(r, key, observed, correct, supports):
    return {
        "commandType": "brain.scaffold.apply_evidence",
        "idempotencyKey": key,
        "tenantId": r["tenant"],
        "learnerId": r["learner"],
        "sourceService": "learning-svc",
        "sourceEventId": key,
        "observedAt": observed,
        "payload": {
            "difficultyBand": "on_grade",
            "evidence": [
                {"skillCode": "s1", "attempted": 4, "correct": correct, "supports": supports}
            ],
        },
    }


def test_duplicate_delivery_is_acknowledged_without_a_second_apply(rows):
    db, brain_id = rows["db"], rows["brain"]
    cmd = _scaffold_cmd(rows, "brain-cmd:scaffold:dup-1", "2026-03-01T10:00:00Z", 4, 0)
    first = adjudicate_command(db, cmd)
    assert first["status"] == "applied" and first["appliedStateSeq"] == 1
    again = adjudicate_command(db, cmd)
    assert again["status"] == "duplicate" and again["originalStatus"] == "applied"
    assert again["commandId"] == first["commandId"]
    assert _brain(db, brain_id)["state_seq"] == 1
    assert (
        db.execute(
            text("SELECT COUNT(*) FROM brain_state_commands WHERE idempotency_key = :k"),
            {"k": cmd["idempotencyKey"]},
        ).scalar()
        == 1
    )


def test_state_seq_is_monotonic_and_a_stale_pin_is_refused(rows):
    db, brain_id = rows["db"], rows["brain"]
    seqs = []
    for i in range(3):
        v = adjudicate_command(
            db, _scaffold_cmd(rows, f"brain-cmd:scaffold:mono-{i}", f"2026-03-01T10:0{i}:00Z", 4, 0)
        )
        assert v["status"] == "applied"
        seqs.append(v["appliedStateSeq"])
    assert seqs == [1, 2, 3] and _brain(db, brain_id)["state_seq"] == 3
    stale = _scaffold_cmd(rows, "brain-cmd:scaffold:stale", "2026-03-01T10:09:00Z", 4, 0)
    stale["expectedStateSeq"] = 1
    v = adjudicate_command(db, stale)
    assert v["status"] == "rejected" and v["reasonCode"] == "STALE_STATE_SEQ"
    assert _brain(db, brain_id)["state_seq"] == 3
    # The refusal is a durable, auditable row — not a swallowed exception.
    row = (
        db.execute(
            text("SELECT status, reason_code FROM brain_state_commands WHERE idempotency_key = :k"),
            {"k": "brain-cmd:scaffold:stale"},
        )
        .mappings()
        .first()
    )
    assert row["status"] == "rejected" and row["reason_code"] == "STALE_STATE_SEQ"


def test_cross_tenant_command_is_refused_and_recorded(rows):
    db, brain_id = rows["db"], rows["brain"]
    cmd = _scaffold_cmd(rows, "brain-cmd:scaffold:xtenant", "2026-03-01T10:00:00Z", 4, 0)
    cmd["tenantId"] = rows["other_tenant"]
    v = adjudicate_command(db, cmd)
    assert v["status"] == "rejected" and v["reasonCode"] == "CROSS_TENANT_ID"
    assert _brain(db, brain_id)["state_seq"] == 0
    assert _brain(db, brain_id)["scaffold_levels"] == {}


def _effect_cmd(r, key, rec_type, payload_extra):
    return {
        "commandType": "brain.recommendation_effect.apply",
        "idempotencyKey": key,
        "tenantId": r["tenant"],
        "learnerId": r["learner"],
        "sourceService": "recommendation-svc",
        "observedAt": "2026-03-01T10:00:00Z",
        "payload": {"recommendationType": rec_type, "recommendationId": key, **payload_extra},
    }


def test_malicious_effect_cannot_escalate_mastery_or_write_arbitrary_columns(rows):
    db, brain_id = rows["db"], rows["brain"]
    for rec_type, extra in (
        # beyond the bounded nudge
        (
            "mastery_adjustment",
            {"effects": [{"kind": "mastery_nudge", "subjectKey": "math", "delta": 0.6}]},
        ),
        # a nudge smuggled under another recommendation type
        (
            "accommodation_add",
            {"effects": [{"kind": "mastery_nudge", "subjectKey": "math", "delta": 0.05}]},
        ),
        # raw column
        (
            "accommodation_add",
            {"effects": [{"kind": "list_add", "field": "approval_status", "token": "approved"}]},
        ),
        # the lossy full-column shape (recommendation-svc's old wire format)
        ("mastery_adjustment", {"patch": {"masteryLevels": {"math": 1.0}}}),
        ("accommodation_add", {"patch": {"activeAccommodations": ["extra_time", "read_aloud"]}}),
        # wrong shapes
        ("accommodation_add", {"effects": [{"kind": "list_add", "field": "activeAccommodations"}]}),
        ("accommodation_add", {"effects": [{"kind": "replace", "field": "activeAccommodations"}]}),
    ):
        v = adjudicate_command(
            db, _effect_cmd(rows, f"brain-cmd:effect:{uuid.uuid4()}", rec_type, extra)
        )
        assert v["status"] == "rejected" and v["reasonCode"] == "INVALID_PAYLOAD", (rec_type, extra)
    b = _brain(db, brain_id)
    assert b["state_seq"] == 0 and b["mastery_levels"] == {"math": 40}
    assert b["active_accommodations"] == ["extra_time"]
    # A well-formed, human-approved DELTA applies and bumps the sequence.
    ok = adjudicate_command(
        db,
        _effect_cmd(
            rows,
            "brain-cmd:effect:ok-1",
            "accommodation_add",
            {
                "effects": [
                    {"kind": "list_add", "field": "activeAccommodations", "token": "read_aloud"}
                ]
            },
        ),
    )
    assert ok["status"] == "applied" and ok["appliedStateSeq"] == 1
    assert ok["result"]["before"] == {"activeAccommodations": ["extra_time"]}
    assert ok["result"]["after"] == {"activeAccommodations": ["extra_time", "read_aloud"]}
    assert _brain(db, brain_id)["active_accommodations"] == ["extra_time", "read_aloud"]


def test_two_effects_approved_before_either_is_delivered_both_land(rows):
    """Lost-update proof on the real row: two accommodation adds approved
    against the same brain row (each producer saw ['extra_time']) are
    delivered one after the other; both tokens survive because the owner
    folds deltas onto the row it locks, never a producer's stale list."""
    db, brain_id = rows["db"], rows["brain"]
    add_a = _effect_cmd(
        rows,
        "brain-cmd:effect:concurrent-a",
        "accommodation_add",
        {"effects": [{"kind": "list_add", "field": "activeAccommodations", "token": "read_aloud"}]},
    )
    add_b = _effect_cmd(
        rows,
        "brain-cmd:effect:concurrent-b",
        "accommodation_add",
        {
            "effects": [
                {"kind": "list_add", "field": "activeAccommodations", "token": "large_print"}
            ]
        },
    )
    assert adjudicate_command(db, add_a)["status"] == "applied"
    assert adjudicate_command(db, add_b)["status"] == "applied"
    final = _brain(db, brain_id)
    assert final["active_accommodations"] == ["extra_time", "read_aloud", "large_print"]
    assert final["state_seq"] == 2
    # Redelivery of either is a duplicate: nothing re-applied, nothing lost.
    assert adjudicate_command(db, add_a)["status"] == "duplicate"
    assert _brain(db, brain_id)["active_accommodations"] == [
        "extra_time",
        "read_aloud",
        "large_print",
    ]
    # A profile merge delivered afterwards keeps sibling keys and the list.
    merge = _effect_cmd(
        rows,
        "brain-cmd:effect:concurrent-merge",
        "delivery_level_change",
        {
            "effects": [
                {
                    "kind": "merge",
                    "field": "functioningLevelProfile",
                    "patch": {"deliveryLevels": {"math": "3"}},
                },
                {
                    "kind": "list_add",
                    "field": "functioningLevelProfile",
                    "path": "preferredSurfaces",
                    "token": "scratchpad",
                },
            ]
        },
    )
    v = adjudicate_command(db, merge)
    assert v["status"] == "applied" and v["appliedStateSeq"] == 3
    assert v["result"]["after"]["functioningLevelProfile"] == {
        "deliveryLevels": {"math": "3"},
        "preferredSurfaces": ["scratchpad"],
    }


def test_mastery_nudge_lands_in_the_rows_scale_on_pct_and_nested_rows(rows):
    """recommendation-svc's ±0.1 nudge is expressed on the fraction scale;
    the row stores 0-100 pct (session fold) and nested topic maps. The
    owner applies the delta per leaf in the leaf's own scale — the shape
    that was refused as 'exceeds the bounded nudge' before."""
    db, brain_id = rows["db"], rows["brain"]
    db.execute(
        text(
            """UPDATE brain_states
               SET mastery_levels = '{"math": 55.0, "ela": {"Reading": 62.5, "Writing": 0.4}}'::jsonb
               WHERE id = :id"""
        ),
        {"id": brain_id},
    )
    db.commit()
    v = adjudicate_command(
        db,
        _effect_cmd(
            rows,
            "brain-cmd:effect:nudge-1",
            "mastery_adjustment",
            {
                "effects": [
                    {"kind": "mastery_nudge", "subjectKey": "math", "delta": -0.1},
                    {"kind": "mastery_nudge", "subjectKey": "ela", "delta": 0.1},
                ]
            },
        ),
    )
    assert v["status"] == "applied", v
    assert _brain(db, brain_id)["mastery_levels"] == {
        "math": 45.0,
        "ela": {"Reading": 72.5, "Writing": 0.5},
    }
    assert _brain(db, brain_id)["state_seq"] == 1


def test_client_claimed_fold_source_is_refused_by_the_owner(rows):
    """Defence in depth for the P0 vector: even if a producer forwarded a
    legacy 100/100 body or an advisory client flag as a fold, the owner
    refuses it and the projection does not move."""
    db, brain_id = rows["db"], rows["brain"]
    for source in ("body", "client_reported", "beat_progress", None):
        v = adjudicate_command(
            db,
            {
                "commandType": "brain.mastery_projection.fold",
                "idempotencyKey": f"brain-cmd:mastery:client-{uuid.uuid4()}",
                "tenantId": rows["tenant"],
                "learnerId": rows["learner"],
                "sourceService": "learning-svc",
                "observedAt": "2026-03-01T10:00:00Z",
                "payload": {
                    "subjectKey": "math",
                    "attempted": 100,
                    "correct": 100,
                    **({"source": source} if source is not None else {}),
                },
            },
        )
        assert v["status"] == "rejected" and v["reasonCode"] == "INVALID_PAYLOAD", source
    b = _brain(db, brain_id)
    assert b["state_seq"] == 0 and b["mastery_levels"] == {"math": 40}


def test_out_of_order_scaffold_evidence_converges_to_observed_order(rows):
    db, brain_id = rows["db"], rows["brain"]
    # Observed: success (10:00), success (10:01), struggle (10:02).
    # Delivered: struggle FIRST, then the two successes.
    struggle = _scaffold_cmd(rows, "brain-cmd:scaffold:o3", "2026-03-01T10:02:00Z", 1, 2)
    s1 = _scaffold_cmd(rows, "brain-cmd:scaffold:o1", "2026-03-01T10:00:00Z", 4, 0)
    s2 = _scaffold_cmd(rows, "brain-cmd:scaffold:o2", "2026-03-01T10:01:00Z", 4, 0)
    v3 = adjudicate_command(db, struggle)
    assert v3["status"] == "applied" and v3["result"]["outOfOrder"] is False
    v1 = adjudicate_command(db, s1)
    assert v1["result"]["outOfOrder"] is True and v1["result"]["replayed"] == 2
    v2 = adjudicate_command(db, s2)
    assert v2["result"]["outOfOrder"] is True and v2["result"]["replayed"] == 3
    final = _brain(db, brain_id)
    # Observed order: fade to 0 after two successes, then support restores → 1/streak 0.
    assert final["scaffold_levels"]["s1"]["level"] == 1
    assert final["scaffold_levels"]["s1"]["streak"] == 0
    assert final["state_seq"] == 3
    # Reproducible: the after-state recorded on the last applied command IS the row.
    last = (
        db.execute(
            text(
                "SELECT result FROM brain_state_commands WHERE idempotency_key = 'brain-cmd:scaffold:o2'"
            )
        )
        .mappings()
        .first()["result"]
    )
    assert last["after"]["scaffoldLevels"] == final["scaffold_levels"]
    assert last["baseline"] == {"scaffoldLevels": {}}


def test_session_fold_is_superseded_by_canonical_mastery_rows(rows):
    db, brain_id = rows["db"], rows["brain"]
    fold = {
        "commandType": "brain.mastery_projection.fold",
        "idempotencyKey": "brain-cmd:mastery:fold-1",
        "tenantId": rows["tenant"],
        "learnerId": rows["learner"],
        "sourceService": "learning-svc",
        "observedAt": "2026-03-01T10:00:00Z",
        "payload": {
            "subjectKey": "math",
            "attempted": 4,
            "correct": 4,
            "source": "server_verified",
            "proposedSubjectAfter": 55.0,
        },
    }
    v = adjudicate_command(db, fold)
    assert v["status"] == "applied" and v["result"]["projectionSource"] == "session_fold"
    assert v["result"]["subjectAfter"] == 55.0 and v["result"]["proposalMismatch"] is False
    assert _brain(db, brain_id)["mastery_levels"] == {"math": 55.0}
    # mastery-svc now holds canonical per-skill rows for the subject.
    for skill, p in (("math.a", 0.8), ("math.b", 0.6)):
        db.execute(
            text(
                """INSERT INTO learner_skill_mastery (learner_id, tenant_id, skill_id, subject, p_mastery, theta)
                   VALUES (:lid, :tid, :skill, 'math', :p, 0)"""
            ),
            {"lid": rows["learner"], "tid": rows["tenant"], "skill": skill, "p": p},
        )
    db.commit()
    v2 = adjudicate_command(
        db, dict(fold, idempotencyKey="brain-cmd:mastery:fold-2", observedAt="2026-03-01T10:05:00Z")
    )
    assert (
        v2["status"] == "superseded" and v2["result"]["projectionSource"] == "mastery_svc_canonical"
    )
    assert v2["result"]["canonicalMean"] == 0.7
    assert _brain(db, brain_id)["mastery_levels"]["math"] == 0.7
    assert _brain(db, brain_id)["state_seq"] == 2


def test_ela_session_fold_is_superseded_by_canonical_reading_rows(rows):
    """Review-2 P1: an ELA session folds under the family projection key
    ``ela`` while mastery-svc keys its canonical rows ``reading``. With both
    keys on the command the owner finds the canonical rows and supersedes the
    fold, writing the canonical mean under the projection key the dashboard
    reads; a legacy command without the canonical key is visibly ``no_rows``
    (never a silent no-op that looks like a successful precedence check)."""
    db, brain_id = rows["db"], rows["brain"]
    for skill, p in (("reading.a", 0.8), ("reading.b", 0.6)):
        db.execute(
            text(
                """INSERT INTO learner_skill_mastery (learner_id, tenant_id, skill_id, subject, p_mastery, theta)
                   VALUES (:lid, :tid, :skill, 'reading', :p, 0)"""
            ),
            {"lid": rows["learner"], "tid": rows["tenant"], "skill": skill, "p": p},
        )
    db.commit()
    fold = {
        "commandType": "brain.mastery_projection.fold",
        "idempotencyKey": "brain-cmd:mastery-fold:ela-1",
        "tenantId": rows["tenant"],
        "learnerId": rows["learner"],
        "sourceService": "learning-svc",
        "observedAt": "2026-03-01T10:00:00Z",
        "payload": {
            "subjectKey": "ela",
            "canonicalSubjectKey": "reading",
            "attempted": 4,
            "correct": 4,
            "source": "server_verified",
        },
    }
    v = adjudicate_command(db, fold)
    assert v["status"] == "superseded", v
    assert v["result"]["projectionSource"] == "mastery_svc_canonical"
    assert v["result"]["canonicalLookup"] == "found"
    assert v["result"]["subjectKey"] == "ela"
    assert v["result"]["canonicalSubjectKey"] == "reading"
    assert v["result"]["canonicalMean"] == 0.7
    b = _brain(db, brain_id)
    assert b["mastery_levels"] == {"math": 40, "ela": 0.7}
    assert b["state_seq"] == 1
    # A pre-CC-08 producer that only knows the projection key: the lookup is
    # recorded as no_rows and the fold applies as a session fold — visible in
    # the ledger and to the reconciliation, never mistaken for precedence.
    legacy = dict(
        fold,
        idempotencyKey="brain-cmd:mastery-fold:ela-legacy",
        observedAt="2026-03-01T10:05:00Z",
        payload={"subjectKey": "ela", "attempted": 4, "correct": 4, "source": "server_verified"},
    )
    v2 = adjudicate_command(db, legacy)
    assert v2["status"] == "applied" and v2["result"]["projectionSource"] == "session_fold"
    assert v2["result"]["canonicalLookup"] == "no_rows"
    assert v2["result"]["canonicalSubjectKey"] == "ela"


def test_canonical_lookup_failure_does_not_poison_the_locked_transaction(rows, monkeypatch):
    """Review-2 P2 on a real Postgres: with the canonical SELECT failing
    (table absent in a split topology), the fold must still be adjudicated and
    recorded — the SAVEPOINT isolates the failure from the FOR UPDATE
    transaction (without it the UPDATE raises InFailedSqlTransaction)."""
    db, brain_id = rows["db"], rows["brain"]
    monkeypatch.setattr(
        inbox_module,
        "_CANONICAL_MEAN_SQL",
        "SELECT AVG(p_mastery) AS mean_p, COUNT(*) AS n FROM learner_skill_mastery_absent_table "
        "WHERE learner_id = :lid AND subject = :subject",
    )
    v = adjudicate_command(
        db,
        {
            "commandType": "brain.mastery_projection.fold",
            "idempotencyKey": "brain-cmd:mastery-fold:lookup-failure",
            "tenantId": rows["tenant"],
            "learnerId": rows["learner"],
            "sourceService": "learning-svc",
            "observedAt": "2026-03-01T10:00:00Z",
            "payload": {
                "subjectKey": "math",
                "canonicalSubjectKey": "math",
                "attempted": 4,
                "correct": 4,
                "source": "server_verified",
                "proposedSubjectAfter": 55.0,
            },
        },
    )
    assert v["status"] == "applied", v
    assert v["result"]["canonicalLookup"] == "unavailable"
    assert v["result"]["projectionSource"] == "session_fold"
    b = _brain(db, brain_id)
    assert b["mastery_levels"] == {"math": 55.0} and b["state_seq"] == 1
    recorded = (
        db.execute(
            text("SELECT status, result FROM brain_state_commands WHERE idempotency_key = :k"),
            {"k": "brain-cmd:mastery-fold:lookup-failure"},
        )
        .mappings()
        .first()
    )
    assert recorded["status"] == "applied"


def test_approved_functioning_level_lands_where_the_readers_look(rows):
    """D-E on the real row: an approved functioning_level_change lands on
    functioning_level_profile.level — the key lesson-shell,
    adaptation_profile and master_brain (``->>'level'``) read — both from the
    fixed producer's ``{"level"}`` and from a pre-fix ``{"functioningLevel"}``
    command still in the outbox."""
    db, brain_id = rows["db"], rows["brain"]

    def read_level():
        return dict(
            db.execute(
                text(
                    "SELECT functioning_level_profile->>'level' AS level, "
                    "functioning_level_profile ? 'functioningLevel' AS has_alias "
                    "FROM brain_states WHERE id = :id"
                ),
                {"id": brain_id},
            )
            .mappings()
            .first()
        )

    legacy = _effect_cmd(
        rows,
        "brain-cmd:effect:flc-legacy",
        "functioning_level_change",
        {
            "effects": [
                {
                    "kind": "merge",
                    "field": "functioningLevelProfile",
                    "patch": {"functioningLevel": "SUPPORTED"},
                }
            ]
        },
    )
    assert adjudicate_command(db, legacy)["status"] == "applied"
    assert read_level() == {"level": "SUPPORTED", "has_alias": False}
    fixed = _effect_cmd(
        rows,
        "brain-cmd:effect:flc-fixed",
        "functioning_level_change",
        {
            "effects": [
                {
                    "kind": "merge",
                    "field": "functioningLevelProfile",
                    "patch": {"level": "EMERGING"},
                }
            ]
        },
    )
    assert adjudicate_command(db, fixed)["status"] == "applied"
    assert read_level() == {"level": "EMERGING", "has_alias": False}


# ── Enrolled-grade change (identity-svc → brain.enrolled_grade.set) ─────────


def _grade_cmd(r, key, observed, band, learner=None):
    return {
        "commandType": "brain.enrolled_grade.set",
        "idempotencyKey": key,
        "tenantId": r["tenant"],
        "learnerId": learner or r["learner"],
        "sourceService": "identity-svc",
        "sourceEventId": key,
        "observedAt": observed,
        "payload": {"gradeLevel": band, "gradeBand": band, "previousGradeLevel": "4"},
    }


def _seed_alignment(db, brain_id):
    db.execute(
        text(
            """UPDATE brain_states SET curriculum_alignment = CAST(:ca AS jsonb),
                      scaffold_levels = CAST(:sl AS jsonb) WHERE id = :id"""
        ),
        {
            "ca": '{"grade_band": "4", "delivery_level": "2", "delivery_levels": {"math": "2"},'
            ' "delivery_level_source": "baseline_theta", "curriculum_framework": "CCSS"}',
            "sl": '{"s1": {"level": 2, "streak": 1, "streakItems": 4}}',
            "id": brain_id,
        },
    )
    db.commit()


def _brain_full(db, brain_id):
    return (
        db.execute(
            text(
                """SELECT state_seq, version, curriculum_alignment, mastery_levels, scaffold_levels,
                          active_accommodations FROM brain_states WHERE id = :id"""
            ),
            {"id": brain_id},
        )
        .mappings()
        .first()
    )


def test_enrolled_grade_change_moves_grade_band_only_and_bumps_state_seq(rows):
    db, brain_id = rows["db"], rows["brain"]
    _seed_alignment(db, brain_id)
    before = _brain_full(db, brain_id)
    v = adjudicate_command(
        db, _grade_cmd(rows, "brain-cmd:enrolled-grade:g5", "2026-03-02T09:00:00Z", "5")
    )
    assert v["status"] == "applied", v
    assert v["appliedStateSeq"] == 1
    assert v["result"]["before"] == {"gradeBand": "4"}
    assert v["result"]["after"] == {"gradeBand": "5"}
    after = _brain_full(db, brain_id)
    # The lesson reader (learning-svc lesson-shell) takes grade_band first.
    assert after["curriculum_alignment"]["grade_band"] == "5"
    # Never an ability signal: every other alignment key, the mastery
    # projection, the scaffold ladder and the reviewed revision stay put.
    assert after["curriculum_alignment"] == dict(before["curriculum_alignment"], grade_band="5")
    assert after["curriculum_alignment"]["delivery_level"] == "2"
    assert after["mastery_levels"] == before["mastery_levels"]
    assert after["scaffold_levels"] == before["scaffold_levels"]
    assert after["active_accommodations"] == before["active_accommodations"]
    assert after["version"] == before["version"]
    assert after["state_seq"] == before["state_seq"] + 1
    # Redelivery is a duplicate, not a second apply.
    again = adjudicate_command(
        db, _grade_cmd(rows, "brain-cmd:enrolled-grade:g5", "2026-03-02T09:00:00Z", "5")
    )
    assert again["status"] == "duplicate" and again["originalStatus"] == "applied"
    assert _brain_full(db, brain_id)["state_seq"] == after["state_seq"]


def test_an_older_grade_change_arriving_late_is_superseded_without_a_write(rows):
    db, brain_id = rows["db"], rows["brain"]
    _seed_alignment(db, brain_id)
    newer = adjudicate_command(
        db, _grade_cmd(rows, "brain-cmd:enrolled-grade:new", "2026-03-02T10:00:00Z", "6")
    )
    assert newer["status"] == "applied"
    late = adjudicate_command(
        db, _grade_cmd(rows, "brain-cmd:enrolled-grade:old", "2026-03-02T09:00:00Z", "5")
    )
    assert late["status"] == "superseded" and late["appliedStateSeq"] is None
    assert late["result"]["reason"] == "newer_grade_change_applied"
    b = _brain_full(db, brain_id)
    assert b["curriculum_alignment"]["grade_band"] == "6"
    assert b["state_seq"] == newer["appliedStateSeq"]


def test_enrolled_grade_payload_cannot_carry_an_ability_signal(rows):
    db, brain_id = rows["db"], rows["brain"]
    _seed_alignment(db, brain_id)
    for payload in (
        {"gradeBand": "5", "deliveryLevel": "5"},
        {"gradeBand": "5", "masteryLevels": {"math": 1.0}},
        {"gradeBand": "13"},
        {"gradeLevel": "5"},
    ):
        cmd = _grade_cmd(
            rows, f"brain-cmd:enrolled-grade:{uuid.uuid4()}", "2026-03-02T09:00:00Z", "5"
        )
        cmd["payload"] = payload
        v = adjudicate_command(db, cmd)
        assert v["status"] == "rejected" and v["reasonCode"] == "INVALID_PAYLOAD", payload
    b = _brain_full(db, brain_id)
    assert b["curriculum_alignment"]["grade_band"] == "4" and b["state_seq"] == 0


def test_enrolled_grade_change_without_a_brain_is_a_recorded_noop(rows):
    db = rows["db"]
    # A learner who has no brain row yet (no baseline / clone so far).
    learner_id = str(uuid.uuid4())
    db.execute(
        text(
            """INSERT INTO learners (id, tenant_id, user_id, parent_id, name)
               SELECT :id, tenant_id, user_id, parent_id, 'No Brain Learner'
               FROM learners WHERE id = :src"""
        ),
        {"id": learner_id, "src": rows["learner"]},
    )
    db.commit()
    try:
        cmd = _grade_cmd(
            rows, "brain-cmd:enrolled-grade:nobrain", "2026-03-02T09:00:00Z", "5", learner_id
        )
        v = adjudicate_command(db, cmd)
        # Not a refusal (the producer would dead-letter it): a durable no-op.
        assert v["status"] == "superseded", v
        assert v["appliedStateSeq"] is None
        assert v["result"]["noop"] is True and v["result"]["reason"] == "no_brain_state"
        row = (
            db.execute(
                text(
                    """SELECT status, reason_code, applied_brain_state_id
                       FROM brain_state_commands WHERE idempotency_key = :k"""
                ),
                {"k": cmd["idempotencyKey"]},
            )
            .mappings()
            .first()
        )
        assert row["status"] == "superseded" and row["reason_code"] is None
        assert row["applied_brain_state_id"] is None
        assert (
            db.execute(
                text("SELECT COUNT(*) FROM brain_states WHERE learner_id = :lid"),
                {"lid": learner_id},
            ).scalar()
            == 0
        )
        again = adjudicate_command(db, cmd)
        assert again["status"] == "duplicate" and again["originalStatus"] == "superseded"
    finally:
        db.rollback()
        db.execute(
            text("DELETE FROM brain_state_commands WHERE learner_id = :lid"), {"lid": learner_id}
        )
        db.execute(text("DELETE FROM learners WHERE id = :lid"), {"lid": learner_id})
        db.commit()


def _aggregate_cmd(r, key, subject="math", **extra):
    return {
        "commandType": "brain.mastery_aggregate.sync",
        "idempotencyKey": key,
        "tenantId": r["tenant"],
        "learnerId": r["learner"],
        "sourceService": "mastery-svc",
        "observedAt": "2026-03-01T10:00:00Z",
        "payload": {"subjectKey": subject, **extra},
    }


def test_mastery_aggregate_sync_projects_the_canonical_mean_and_snapshots_a_band_crossing(rows):
    db, brain_id = rows["db"], rows["brain"]
    for skill, p in (("math.a", 0.8), ("math.b", 0.6)):
        db.execute(
            text(
                """INSERT INTO learner_skill_mastery (learner_id, tenant_id, skill_id, subject, p_mastery, theta)
                   VALUES (:lid, :tid, :skill, 'math', :p, 0)"""
            ),
            {"lid": rows["learner"], "tid": rows["tenant"], "skill": skill, "p": p},
        )
    db.commit()
    v = adjudicate_command(db, _aggregate_cmd(rows, "brain-cmd:mastery-agg:1"))
    assert v["status"] == "applied" and v["result"]["canonicalMean"] == 0.7
    assert v["result"]["bandCrossed"] is True
    assert _brain(db, brain_id)["mastery_levels"] == {"math": 0.7}
    assert _brain(db, brain_id)["state_seq"] == 1
    snaps = db.execute(
        text(
            "SELECT trigger FROM brain_state_snapshots WHERE brain_state_id = :id AND trigger = 'mastery_threshold'"
        ),
        {"id": brain_id},
    ).all()
    assert len(snaps) == 1
    again = adjudicate_command(db, _aggregate_cmd(rows, "brain-cmd:mastery-agg:2"))
    assert again["status"] == "applied" and again["result"]["bandCrossed"] is False
    db.execute(
        text("DELETE FROM brain_state_snapshots WHERE brain_state_id = :id"), {"id": brain_id}
    )
    db.commit()


def test_mastery_aggregate_without_canonical_rows_is_a_recorded_noop(rows):
    db, brain_id = rows["db"], rows["brain"]
    v = adjudicate_command(db, _aggregate_cmd(rows, "brain-cmd:mastery-agg:noop"))
    assert v["status"] == "superseded" and v["result"]["reason"] == "no_canonical_rows"
    assert _brain(db, brain_id)["mastery_levels"] == {"math": 40}
    assert _brain(db, brain_id)["state_seq"] == 0


def test_mastery_aggregate_cannot_carry_a_value_or_cross_tenants(rows):
    db, brain_id = rows["db"], rows["brain"]
    v = adjudicate_command(db, _aggregate_cmd(rows, "brain-cmd:mastery-agg:value", mean=0.99))
    assert v["status"] == "rejected" and v["reasonCode"] == "INVALID_PAYLOAD"
    foreign = dict(
        _aggregate_cmd(rows, "brain-cmd:mastery-agg:foreign"), tenantId=rows["other_tenant"]
    )
    v2 = adjudicate_command(db, foreign)
    assert v2["status"] == "rejected" and v2["reasonCode"] == "CROSS_TENANT_ID"
    assert _brain(db, brain_id)["mastery_levels"] == {"math": 40}


def test_recommendation_effect_can_add_a_tutor_and_an_xai_advisory(rows):
    db, brain_id = rows["db"], rows["brain"]
    cmd = {
        "commandType": "brain.recommendation_effect.apply",
        "idempotencyKey": "brain-cmd:rec:tutor-xai",
        "tenantId": rows["tenant"],
        "learnerId": rows["learner"],
        "sourceService": "family-svc",
        "observedAt": "2026-03-01T10:00:00Z",
        "payload": {
            "recommendationType": "tutor_suggestion",
            "effects": [
                {"kind": "list_add", "field": "activeTutors", "token": "pixel"},
                {"kind": "merge", "field": "xaiExplanation", "patch": {"advisories": [{"type": "goal_suggestion"}]}},
            ],
        },
    }
    v = adjudicate_command(db, cmd)
    assert v["status"] == "applied", v
    row = db.execute(
        text("SELECT active_tutors, xai_explanation FROM brain_states WHERE id = :id"),
        {"id": brain_id},
    ).mappings().first()
    assert row["active_tutors"] == ["pixel"]
    assert row["xai_explanation"]["advisories"] == [{"type": "goal_suggestion"}]
