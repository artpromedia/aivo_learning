"""Actual canonical DB + HTTP fixture. Synthetic source, not human/model qualification."""

import hashlib
import os
from uuid import uuid4

import psycopg
import pytest
from fastapi.testclient import TestClient

from curriculum_svc.main import app


@pytest.mark.skipif(
    not os.environ.get("CURRICULUM_DATABASE_URL"), reason="requires disposable migrated PostgreSQL"
)
def test_grounding_retrieves_real_text_and_reauthorizes(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "local-grounding-fixture")
    tenant, other, user, learner, source, doc, version, unit, objective, assignment = [
        uuid4() for _ in range(10)
    ]
    text = "A unit rate is a rate for one. Twelve books in three bags means four books in each bag."
    with psycopg.connect(os.environ["CURRICULUM_DATABASE_URL"], autocommit=True) as db:
        db.execute(
            "INSERT INTO tenants(id,name) VALUES (%s,'Grounding fixture'),(%s,'Other tenant')",
            (tenant, other),
        )
        db.execute(
            "INSERT INTO users(id,tenant_id,name,email,role) VALUES (%s,%s,'Fixture','grounding-' || %s || '@test.invalid','PARENT')",
            (user, tenant, str(user)),
        )
        db.execute(
            "INSERT INTO learners(id,tenant_id,user_id,parent_id,name,grade_level) VALUES (%s,%s,%s,%s,'Fixture','6')",
            (learner, tenant, user, user),
        )
        db.execute(
            """INSERT INTO curriculum_sources(id,tenant_id,authority_type,authority_name,source_type,verification_status)
            VALUES (%s,%s,'classroom_teacher','Synthetic, not human approval','authored','verified')""",
            (source, tenant),
        )
        db.execute(
            """INSERT INTO curriculum_documents(id,source_id,tenant_id,storage_key,original_file_name,mime_type,sha256,uploaded_by,malware_scan_status,extraction_status,extracted_text)
            VALUES (%s,%s,%s,'fixture-only','fixture.txt','text/plain',%s,%s,'clean','extracted',%s)""",
            (doc, source, tenant, "0" * 64, user, text),
        )
        db.execute(
            """INSERT INTO curriculum_versions(id,tenant_id,source_id,document_id,title,subject,grade_level,status,created_by)
            VALUES (%s,%s,%s,%s,'Fixture','math','6','PUBLISHED',%s)""",
            (version, tenant, source, doc, user),
        )
        db.execute(
            "INSERT INTO curriculum_version_units(id,version_id,title,order_index) VALUES (%s,%s,'Rates',0)",
            (unit, version),
        )
        db.execute(
            "INSERT INTO curriculum_unit_objectives(id,unit_id,objective_text,order_index) VALUES (%s,%s,'Find unit rates',0)",
            (objective, unit),
        )
        db.execute(
            """INSERT INTO curriculum_objective_standards(objective_id,standard_code,framework,validation_status)
            VALUES (%s,'6.RP.A.2','US-CCSS','valid')""",
            (objective,),
        )
        db.execute(
            """INSERT INTO curriculum_assignments(id,curriculum_version_id,tenant_id,scope_type,scope_id,subject,effective_from,status,assigned_by)
            VALUES (%s,%s,%s,'LEARNER',%s,'math',CURRENT_DATE,'active',%s)""",
            (assignment, version, tenant, str(learner), user),
        )
        body = {
            "tenantId": str(tenant),
            "learnerId": str(learner),
            "versionId": str(version),
            "unitId": str(unit),
            "objectiveId": str(objective),
        }
        headers = {"X-Service-Token": "local-grounding-fixture"}
        with TestClient(app) as client:
            assert client.post("/api/curriculum/grounding-bundle", json=body).status_code == 401
            response = client.post("/api/curriculum/grounding-bundle", json=body, headers=headers)
            assert response.status_code == 200, response.text
            bundle = response.json()
            assert len(bundle["assignmentRefs"]) == 1
            assert bundle["assignmentRefs"][0].startswith(str(assignment) + ":LEARNER:" + str(learner))
            assert bundle["chunks"][0]["text"] == "Find unit rates"
            assert bundle["chunks"][1]["text"] == text
            assert (
                bundle["chunks"][1]["contentHash"]
                == "sha256:" + hashlib.sha256(text.encode()).hexdigest()
            )
            assert (
                client.post(
                    "/api/curriculum/grounding-bundle",
                    json={**body, "tenantId": str(other)},
                    headers=headers,
                ).status_code
                == 404
            )
            assert (
                client.post(
                    "/api/curriculum/grounding-bundle",
                    json={**body, "objectiveId": str(uuid4())},
                    headers=headers,
                ).status_code
                == 404
            )
            db.execute(
                "UPDATE curriculum_assignments SET status='revoked' WHERE id=%s", (assignment,)
            )
            assert (
                client.post(
                    "/api/curriculum/grounding-bundle", json=body, headers=headers
                ).status_code
                == 404
            )
            db.execute(
                "UPDATE curriculum_assignments SET status='active' WHERE id=%s", (assignment,)
            )
            db.execute(
                "UPDATE curriculum_sources SET verification_status='revoked' WHERE id=%s", (source,)
            )
            assert (
                client.post(
                    "/api/curriculum/grounding-bundle", json=body, headers=headers
                ).status_code
                == 404
            )
            db.execute(
                "UPDATE curriculum_sources SET verification_status='verified' WHERE id=%s",
                (source,),
            )
            db.execute(
                "UPDATE curriculum_documents SET malware_scan_status='infected' WHERE id=%s", (doc,)
            )
            assert (
                client.post(
                    "/api/curriculum/grounding-bundle", json=body, headers=headers
                ).status_code
                == 409
            )
            db.execute(
                "UPDATE curriculum_documents SET malware_scan_status='clean',extracted_text=NULL WHERE id=%s",
                (doc,),
            )
            assert (
                client.post(
                    "/api/curriculum/grounding-bundle", json=body, headers=headers
                ).status_code
                == 409
            )
