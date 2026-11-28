"""Exercise the real HTTP subscriber and scoped SQL against isolated PostgreSQL."""

import os
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from brain_svc.routes.governance import (
    _ADULT_REFS,
    _GLOBAL_CHILD,
    _SCOPED,
    get_db,
    router,
)

DB = os.getenv("AIVO_DELETION_TEST_DB")


@pytest.mark.skipif(not DB, reason="requires an isolated PostgreSQL test database")
def test_scoped_brain_receipt(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_KEY", "fixture-key")
    namespace = "test_brain_" + uuid4().hex
    engine = create_engine(DB.replace("postgres://", "postgresql://", 1))
    with engine.begin() as conn:
        conn.exec_driver_sql("CREATE SCHEMA " + namespace)
    scoped = create_engine(
        engine.url, connect_args={"options": "-c search_path=" + namespace}
    )
    sessions = sessionmaker(bind=scoped)
    app = FastAPI()
    app.include_router(router)

    def provide_session():
        with sessions() as db:
            yield db

    app.dependency_overrides[get_db] = provide_session
    client = TestClient(app)
    ids = {
        k: str(uuid4())
        for k in (
            "tenant",
            "other",
            "child",
            "login",
            "sibling",
            "parent",
            "dsar",
            "request",
            "job",
            "brain",
        )
    }
    body = {
        "tenantId": ids["tenant"],
        "subjectId": ids["child"],
        "subjectType": "learner",
        "dsarId": ids["dsar"],
    }
    headers = {"x-internal-key": "fixture-key"}

    def call():
        return client.post("/__governance/erase", json=body, headers=headers)

    def run(stmt, **params):
        with scoped.begin() as db:
            return db.execute(text(stmt), {**ids, **params})

    try:
        run("""
          CREATE TABLE family_erasure_owner_tasks(owner text,tenant_id uuid,dsar_id uuid,status text,next_attempt_at timestamptz);
          CREATE TABLE family_deletion_subjects(dsar_id uuid,request_id uuid,subject_id uuid,subject_type text,disposition text,district_id text);
          CREATE TABLE account_deletion_requests(id uuid,user_id uuid,tenant_id uuid,status text,billing_receipt jsonb);
          CREATE TABLE dsar_requests(id uuid PRIMARY KEY,subject_id uuid,subject_type text,tenant_id uuid,status text,identity_verified boolean,type text);
          CREATE TABLE tenants(id uuid,type text); CREATE TABLE learners(id uuid,tenant_id uuid,user_id uuid,parent_id uuid,district_id text);
          CREATE TABLE legal_holds(tenant_id uuid,scope_type text,scope_id text,released_at timestamptz,expires_at timestamptz);
          CREATE TABLE family_erasure_owner_proofs(tenant_id uuid,dsar_id uuid,owner text,proof jsonb);
          CREATE TABLE discovery_brain_registry(tenant_id uuid,learner_id uuid,brain_id uuid,erased boolean,candidate_revision_id uuid,active_revision_id uuid,legacy_revision_id uuid);
          CREATE TABLE discovery_brain_erasures(learner_id uuid);CREATE TABLE discovery_player_runs(tenant_id uuid,learner_id uuid);
          CREATE TABLE discovery_brain_events(learner_id uuid,revision_id uuid,action text,actor_id uuid);
          CREATE TABLE discovery_brain_versions(learner_id uuid,approved_by uuid);
        """)
        for name in (
            *_SCOPED,
            *_GLOBAL_CHILD,
            "brain_insights",
            "observation_corroborations",
            "brain_states",
            "brain_state_snapshots",
            "learner_adaptive_profiles",
            "school_calendars",
            "learner_pacing_plans",
        ):
            run(
                f"CREATE TABLE {name}(id uuid DEFAULT gen_random_uuid(),learner_id uuid,tenant_id uuid,brain_state_id uuid,scope_type text)"
            )
        for table, col in _ADULT_REFS:
            run(f"ALTER TABLE {table} ADD COLUMN IF NOT EXISTS {col} text")
        run("""
          CREATE TABLE learner_pacing_weeks(pacing_plan_id uuid);CREATE TABLE school_calendar_terms(calendar_id uuid);
          CREATE TABLE school_calendar_breaks(calendar_id uuid);
          CREATE TABLE pacing_application_receipts(tenant_id uuid,scope_type text,scope_id text,pending_learner_ids jsonb);
          CREATE TABLE pacing_curriculum_event_log(tenant_id uuid,payload jsonb);
          CREATE TABLE adaptive_event_outbox(tenant_id uuid,learner_id uuid,source_service text,payload jsonb);
        """)
        root = Path(__file__).resolve().parents[3]
        run(
            (
                root / "packages/db/drizzle/0465_family_brain_replay_fence.sql"
            ).read_text()
        )
        migration = (
            Path(__file__).resolve().parents[3]
            / "packages/db/drizzle/0433_discovery_brain_release.sql"
        ).read_text()
        routine = migration.split("CREATE FUNCTION erase_discovery_brain", 1)[1].split(
            "--> statement-breakpoint", 1
        )[0]
        run("CREATE FUNCTION erase_discovery_brain" + routine)
        run("""
          INSERT INTO tenants VALUES(:tenant,'B2C_FAMILY');
          INSERT INTO learners VALUES(:child,:tenant,:login,:parent,'district'),(:sibling,:tenant,gen_random_uuid(),:parent,'district');
          INSERT INTO account_deletion_requests VALUES(:request,:parent,:tenant,'processing','{}');
          INSERT INTO dsar_requests VALUES(:dsar,:child,'learner',:tenant,'fulfilling',true,'erasure');
          INSERT INTO family_deletion_subjects VALUES(:dsar,:request,:child,'learner','erase','district');
          INSERT INTO family_erasure_owner_tasks VALUES('brain-svc',:tenant,:dsar,'dispatching',now()+interval '5 minutes');
          INSERT INTO legal_holds VALUES(:tenant,'district','district',NULL,NULL);
          INSERT INTO brain_profile_changes(learner_id,tenant_id) VALUES(:child,:tenant),(:login,:tenant),(:sibling,:tenant),(:child,:other);
          INSERT INTO brain_state_snapshots(learner_id,brain_state_id) VALUES(:child,:brain),(:sibling,gen_random_uuid());
          INSERT INTO brain_clone_jobs(tenant_id,learner_id) VALUES(:tenant,:child);
          INSERT INTO discovery_brain_registry VALUES(:tenant,:child,:brain,false,NULL,NULL,NULL);
          INSERT INTO discovery_brain_events(learner_id,action) VALUES(:child,'finalized');
          INSERT INTO school_calendars(scope_type,tenant_id,learner_id) VALUES('DISTRICT',:tenant,NULL),('LEARNER',:tenant,:child);
          INSERT INTO pacing_application_receipts VALUES(:tenant,'DISTRICT','district',jsonb_build_array(CAST(:child AS text),CAST(:sibling AS text)));
          INSERT INTO adaptive_event_outbox VALUES(:tenant,:child,'brain-svc','{}'),(:tenant,:sibling,'brain-svc','{}');
        """)
        assert client.post("/__governance/erase", json=body).status_code == 401
        assert call().json()["detail"] == "legal_hold"
        run(
            "UPDATE legal_holds SET released_at=now();UPDATE tenants SET type='DISTRICT'"
        )
        assert call().json()["detail"] == "school_managed_learner"
        run(
            "UPDATE tenants SET type='B2C_FAMILY'; UPDATE family_erasure_owner_tasks SET status='queued'"
        )
        assert call().json()["detail"] == "brain_erasure_dispatch_required"
        run("UPDATE family_erasure_owner_tasks SET status='dispatching'")
        # A writer already holding the shared alias guard must finish first.
        # Observe the real database lock, then commit its last late write.
        with ThreadPoolExecutor(max_workers=1) as pool:
            with scoped.begin() as pending:
                pending.execute(
                    text(
                        "INSERT INTO brain_profile_changes(learner_id,tenant_id) VALUES(:child,:tenant)"
                    ),
                    ids,
                )
                response = pool.submit(call)
                wait_by = time.monotonic() + 5
                while time.monotonic() < wait_by:
                    waiting = run(
                        "SELECT count(*) FROM pg_stat_activity WHERE wait_event_type='Lock' AND query ILIKE '%family_brain_write_guards%'"
                    ).scalar_one()
                    if waiting:
                        break
                    time.sleep(0.01)
                assert waiting, (
                    "the erasure must wait for the outstanding profile write"
                )
            receipt = response.result(timeout=5)
        assert receipt.status_code == 200, receipt.text
        assert receipt.json()["counts"]["brain_profile_changes"] == 3
        assert receipt.json()["dsarId"] == ids["dsar"]
        assert run("SELECT count(*) FROM brain_profile_changes").scalar_one() == 2
        assert run("SELECT count(*) FROM adaptive_event_outbox").scalar_one() == 1
        assert (
            run(
                "SELECT count(*) FROM school_calendars WHERE scope_type='DISTRICT'"
            ).scalar_one()
            == 1
        )
        assert run(
            "SELECT pending_learner_ids FROM pacing_application_receipts"
        ).scalar_one() == [ids["sibling"]]
        assert (
            run(
                "SELECT count(*) FROM discovery_brain_events WHERE learner_id IS NOT NULL"
            ).scalar_one()
            == 0
        )
        assert call().json()["counts"]["brain_profile_changes"] == 0
        from sqlalchemy.exc import IntegrityError

        for alias in (ids["child"], ids["login"]):
            with pytest.raises(IntegrityError, match="family_brain_erasure_fenced"):
                run(
                    "INSERT INTO brain_profile_changes(learner_id,tenant_id) VALUES(:alias,:tenant)",
                    alias=alias,
                )
        run(
            "INSERT INTO brain_profile_changes(learner_id,tenant_id) VALUES(:sibling,:tenant)"
        )
        run(
            "INSERT INTO brain_profile_changes(learner_id,tenant_id) VALUES(:child,:other)"
        )

        run(
            "UPDATE family_deletion_subjects SET subject_type='user',subject_id=:parent; UPDATE dsar_requests SET subject_type='user',subject_id=:parent"
        )
        body.update(subjectId=ids["parent"], subjectType="user")
        assert call().json()["detail"] == "brain_adult_footprint_pending"
    finally:
        scoped.dispose()
        with engine.begin() as conn:
            conn.exec_driver_sql("DROP SCHEMA " + namespace + " CASCADE")
        engine.dispose()
