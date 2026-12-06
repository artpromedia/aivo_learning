import os
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from mastery_svc.auth import AuthClaims
from mastery_svc.routes.observations import trial_evidence


@pytest.mark.skipif(not os.getenv("MASTERY_SVC_TEST_DSN"), reason="requires migrated Postgres")
def test_current_prompt_and_observation_evidence_never_becomes_accuracy():
    tenant, other_tenant, learner, parent, original = (uuid4() for _ in range(5))
    params = {"tenant": tenant, "other": other_tenant, "learner": learner, "parent": parent, "id": original}
    engine = create_engine(os.environ["MASTERY_SVC_TEST_DSN"])
    try:
        with Session(engine) as db:
            db.execute(text("INSERT INTO tenants (id, name, type) VALUES "
                            "(:tenant, 'trial-fixture', 'B2C_FAMILY'), (:other, 'trial-other', 'B2C_FAMILY')"), params)
            db.execute(text("INSERT INTO users (id, name, email, role) "
                            "VALUES (:parent, 'Fixture Parent', :email, 'PARENT')"),
                       {**params, "email": f"{parent}@test.local"})
            db.execute(text("INSERT INTO learners (id, tenant_id, parent_id, user_id, name) "
                            "VALUES (:learner, :tenant, :parent, :parent, 'Trial Fixture')"), params)
            db.execute(text("""
                INSERT INTO learner_trial_records
                    (id, tenant_id, learner_id, session_id, skill_id, trial_index, prompt_level,
                     response, setting, source, recorder_role, recorded_at, corrects_id)
                VALUES
                    (:id, :tenant, :learner, 'fixture', 'switch', 0, 'visual',
                     'incorrect', 'home', 'learner_response', 'teacher', now(), NULL),
                    (gen_random_uuid(), :tenant, :learner, 'fixture', 'switch', 0, 'gestural',
                     'correct', 'home', 'learner_response', 'teacher', now(), :id),
                    (gen_random_uuid(), :tenant, :learner, 'fixture', 'switch', 1, 'independent',
                     'engaged', 'home', 'adult_observation', 'teacher', now(), NULL),
                    (gen_random_uuid(), :tenant, :learner, 'fixture', 'switch', 2, 'independent',
                     'correct', 'home', 'learner_response', 'teacher', now(), NULL)
            """), params)

            auth = AuthClaims(sub="service", email="", role="service")
            report = trial_evidence(learner, tenant, "switch", db, auth)
            assert report["evidence"] == [
                {"kind": "observational", "promptLevel": "independent", "response": "engaged", "trials": 1},
                {"kind": "prompt_level", "promptLevel": "gestural", "response": "correct", "trials": 1},
            ]
            assert trial_evidence(learner, other_tenant, "switch", db, auth)["evidence"] == []
            assert db.execute(text("SELECT count(*) FROM mastery_observations WHERE learner_id = :learner"),
                              params).scalar_one() == 0
            assert db.execute(text("SELECT count(*) FROM learner_skill_mastery WHERE learner_id = :learner"),
                              params).scalar_one() == 0
    finally:
        engine.dispose()
