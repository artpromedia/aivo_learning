"""Authorized read of the canonical published curriculum, not the graph snapshot."""

from __future__ import annotations

import hashlib
import os
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from curriculum_svc.auth import Principal, require_service_or_user

router = APIRouter()


class GroundingRequest(BaseModel):
    tenantId: UUID
    learnerId: UUID
    versionId: UUID
    unitId: UUID
    objectiveId: UUID


def _chunk(source_id: str, text: str, kind: str) -> dict:
    return {
        "sourceId": source_id,
        "text": text,
        "kind": kind,
        "contentHash": "sha256:" + hashlib.sha256(text.encode()).hexdigest(),
    }


@router.post("/grounding-bundle")
def grounding_bundle(
    body: GroundingRequest, principal: Principal = Depends(require_service_or_user)
):
    # This is an internal read delegated by learning-svc after learner authorization.
    if principal.mode != "service":
        raise HTTPException(403, "internal service required")
    dsn = os.environ.get("CURRICULUM_DATABASE_URL") or os.environ.get("DATABASE_URL")
    if not dsn:
        raise HTTPException(503, "canonical curriculum database unavailable")
    import psycopg
    from psycopg.rows import dict_row

    with psycopg.connect(dsn, row_factory=dict_row) as conn:
        conn.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
        row = conn.execute(
            """
            SELECT v.id, v.source_id, v.subject, v.grade_level, v.document_id,
                   u.title AS unit_title, o.objective_text,
                   ARRAY(SELECT a.id::text || ':' || a.scope_type || ':' || a.scope_id || ':' ||
                     a.effective_from::text || ':' || COALESCE(a.effective_to::text, '') || ':' || COALESCE(a.tenant_id::text, '')
                     FROM curriculum_assignments a
                     WHERE a.curriculum_version_id = v.id AND a.status = 'active'
                       AND (a.tenant_id IS NULL OR a.tenant_id = l.tenant_id)
                       AND a.effective_from <= CURRENT_DATE
                       AND (a.effective_to IS NULL OR a.effective_to >= CURRENT_DATE)
                       AND ((a.scope_type = 'LEARNER' AND a.scope_id = l.id::text)
                         OR (a.scope_type = 'SCHOOL' AND a.scope_id = l.school_id::text)
                         OR (a.scope_type = 'DISTRICT' AND a.scope_id = l.district_id)
                         OR (a.scope_type = 'CLASSROOM' AND EXISTS (
                           SELECT 1 FROM classroom_enrollments m JOIN classrooms c ON c.id = m.classroom_id
                           WHERE m.learner_id = l.id AND m.classroom_id::text = a.scope_id
                             AND m.removed_at IS NULL AND c.tenant_id = l.tenant_id)))
                     ORDER BY a.id) AS assignment_refs
            FROM curriculum_versions v
            JOIN curriculum_sources s ON s.id = v.source_id
            JOIN curriculum_version_units u ON u.version_id = v.id
            JOIN curriculum_unit_objectives o ON o.unit_id = u.id
            JOIN learners l ON l.id = %(learner)s AND l.tenant_id = %(tenant)s
            WHERE v.id = %(version)s AND u.id = %(unit)s AND o.id = %(objective)s
              AND v.status = 'PUBLISHED' AND s.verification_status = 'verified'
              AND (v.tenant_id IS NULL OR v.tenant_id = l.tenant_id)
              AND (s.tenant_id IS NULL OR s.tenant_id = l.tenant_id)
              AND (v.effective_from IS NULL OR v.effective_from <= CURRENT_DATE)
              AND (v.effective_to IS NULL OR v.effective_to >= CURRENT_DATE)
              AND EXISTS (
                SELECT 1 FROM curriculum_assignments a
                WHERE a.curriculum_version_id = v.id AND a.status = 'active'
                  AND (a.tenant_id IS NULL OR a.tenant_id = l.tenant_id)
                  AND a.effective_from <= CURRENT_DATE
                  AND (a.effective_to IS NULL OR a.effective_to >= CURRENT_DATE)
                  AND ((a.scope_type = 'LEARNER' AND a.scope_id = l.id::text)
                    OR (a.scope_type = 'SCHOOL' AND a.scope_id = l.school_id::text)
                    OR (a.scope_type = 'DISTRICT' AND a.scope_id = l.district_id)
                    OR (a.scope_type = 'CLASSROOM' AND EXISTS (
                      SELECT 1 FROM classroom_enrollments m JOIN classrooms c ON c.id = m.classroom_id
                      WHERE m.learner_id = l.id AND m.classroom_id::text = a.scope_id
                        AND m.removed_at IS NULL AND c.tenant_id = l.tenant_id
                    )))
              )
            """,
            {
                "tenant": body.tenantId,
                "learner": body.learnerId,
                "version": body.versionId,
                "unit": body.unitId,
                "objective": body.objectiveId,
            },
        ).fetchone()
        if row is None:
            raise HTTPException(404, "authorized published objective unavailable")
        standards = conn.execute(
            """SELECT standard_code FROM curriculum_objective_standards
            WHERE objective_id = %s AND validation_status = 'valid' ORDER BY standard_code""",
            (body.objectiveId,),
        ).fetchall()
        if not standards:
            raise HTTPException(409, "validated standards unavailable")
        chunks = [
            _chunk(f"objective:{body.objectiveId}", row["objective_text"], "published_objective")
        ]
        # Objective text establishes the requested construct, not the factual support of
        # a textbook. Include real extracted material only when its owning pipeline is clean.
        if row["document_id"]:
            doc = conn.execute(
                """SELECT id, extracted_text FROM curriculum_documents
                WHERE id = %s AND source_id = %s AND (tenant_id IS NULL OR tenant_id = %s)
                  AND malware_scan_status = 'clean' AND extraction_status = 'extracted'""",
                (row["document_id"], row["source_id"], body.tenantId),
            ).fetchone()
            if not doc or not doc["extracted_text"] or len(doc["extracted_text"]) > 120_000:
                raise HTTPException(
                    409, "required source text unavailable or exceeds bounded retrieval"
                )
            chunks.append(
                _chunk(f"document:{doc['id']}", doc["extracted_text"], "extracted_document")
            )
        return {
            "versionId": str(row["id"]),
            "sourceId": str(row["source_id"]),
            "assignmentRefs": row["assignment_refs"],
            "tenantId": str(body.tenantId),
            "learnerId": str(body.learnerId),
            "unitId": str(body.unitId),
            "objectiveId": str(body.objectiveId),
            "objective": row["objective_text"],
            "subject": row["subject"],
            "grade": row["grade_level"],
            "standards": [s["standard_code"] for s in standards],
            "chunks": chunks,
        }
