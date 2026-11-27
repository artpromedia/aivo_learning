import { fenceDocumentWrites } from "../lib/document-write-fence.js";
import type { FastifyInstance } from "fastify";
import {
  registerGovernanceSubscriber,
  type GovernanceSubjectRequest,
  type EraseResult,
  type ExportResult,
} from "@aivo/enterprise-core";
import {
  iepSourceDocuments,
  withFamilyErasureScope,
  iepIngestions,
  iepIngestionItems,
  learners,
} from "@aivo/db";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { isValidIepDocumentKey } from "../lib/iep-document-storage.js";
import { deleteIepDocumentDurably } from "../jobs/iep-document-retention.js";

/**
 * Data-governance subscriber for assessment-svc (WS7) — the erasure path for
 * IEP SOURCE DOCUMENTS and their ingestion review rows, mirroring
 * learning-svc's subscriber (services/learning-svc/src/routes/governance.ts).
 * data-governance-svc's orchestrator fans `subject.erasure.requested` out to
 * POST /__governance/erase here (registered in its subscribers.ts via
 * ASSESSMENT_SVC_URL); the subject id may be the learner row id or the
 * learner's user id (both shapes exist upstream — same duality loadLearner
 * handles), so both are resolved to learner rows first.
 *
 * Erasure deletes the STORED OBJECTS first, then the rows (hard delete — an
 * erased subject leaves no tombstones here). Export returns document METADATA
 * and review rows only, never the source bytes.
 */
export function registerAssessmentGovernanceRoutes(app: FastifyInstance): void {
  const db = (app as any).db;
  registerGovernanceSubscriber(app, {
    service: "assessment-svc",

    async erase(req: GovernanceSubjectRequest): Promise<EraseResult> {
      if (!db) throw new Error("assessment_lifecycle_store_unavailable");
      const uid = req.subjectId;
      const learnerRows = await db
        .select({ id: learners.id, userId: learners.userId })
        .from(learners)
        .where(
          and(
            or(eq(learners.id, uid), eq(learners.userId, uid)),
            req.tenantId ? eq(learners.tenantId, req.tenantId) : undefined,
          ),
        );
      const learnerIds: string[] = learnerRows.map((r: { id: string }) => r.id);
      if (learnerIds.length === 0) {
        return {
          counts: {
            iep_source_documents: 0,
            iep_ingestions: 0,
            iep_ingestion_items: 0,
          },
        };
      }

      const familyBound = req.dsarId && (await db.execute(sql`SELECT 1 FROM family_deletion_subjects WHERE dsar_id=${req.dsarId}::uuid`)).length > 0;
      if (familyBound) {
        await withFamilyErasureScope(db, req, async (tx, scope) => {
          // An attachment accepted into a school record is under separate control.
          const retained = await tx.execute(sql`SELECT 1 FROM sped_family_requests r
            JOIN sped_family_request_events e ON e.request_id=r.id AND e.tenant_id=r.tenant_id
            CROSS JOIN LATERAL jsonb_array_elements(e.evidence_refs) AS ref
            JOIN iep_source_documents d ON d.id::text=ref->>'documentId'
            WHERE r.tenant_id=${scope.tenantId}::uuid AND r.learner_id=${scope.subjectId}::uuid
              AND d.tenant_id=r.tenant_id AND d.learner_id=r.learner_id AND d.deleted_at IS NULL LIMIT 1`);
          if (retained.length) throw new Error("school_attachment_disposition_required");
        });
      }
      await fenceDocumentWrites(
        db,
        learnerIds,
        [uid, ...learnerRows.flatMap((r: any) => [r.id, r.userId])].filter(
          Boolean,
        ),
      );
      // Objects first — every pre-fence write has drained at this barrier.
      const docs = await db
        .select()
        .from(iepSourceDocuments)
        .where(and(inArray(iepSourceDocuments.learnerId, learnerIds), req.tenantId ? eq(iepSourceDocuments.tenantId, req.tenantId) : undefined));
      if (docs.some((doc: typeof iepSourceDocuments.$inferSelect) => !isValidIepDocumentKey(doc.storageKey) ||
          !doc.storageKey.startsWith(`iep-documents/${doc.tenantId?.toLowerCase() ?? "untenanted"}/`)))
        throw new Error("document_object_scope_unverified");
      for (const doc of docs) {
        const status = await deleteIepDocumentDurably(db, doc.id, new Date(), undefined, true);
        if (status !== "completed")
          throw new Error(`IEP_DOCUMENT_ERASURE_${status.toUpperCase()}`);
      }

      const ingRows = await db
        .select({ id: iepIngestions.id })
        .from(iepIngestions)
        .where(and(inArray(iepIngestions.learnerId, learnerIds), req.tenantId ? eq(iepIngestions.tenantId, req.tenantId) : undefined));
      const ingIds: string[] = ingRows.map((r: { id: string }) => r.id);

      return db.transaction(async (tx: any) => {
        const currentDocs = await tx
          .select()
          .from(iepSourceDocuments)
          .where(and(inArray(iepSourceDocuments.learnerId, learnerIds), req.tenantId ? eq(iepSourceDocuments.tenantId, req.tenantId) : undefined))
          .for("update");
        if (
          currentDocs.some(
            (d: any) =>
              !d.deletedAt || d.deletionStatus !== "completed" || d.legalHold,
          )
        )
          throw new Error("IEP_DOCUMENT_ERASURE_RECONCILIATION_REQUIRED");
        const items =
          ingIds.length > 0
            ? await tx
                .delete(iepIngestionItems)
                .where(inArray(iepIngestionItems.ingestionId, ingIds))
                .returning({ id: iepIngestionItems.id })
            : [];
        const ingestions =
          ingIds.length > 0
            ? await tx
                .delete(iepIngestions)
                .where(inArray(iepIngestions.id, ingIds))
                .returning({ id: iepIngestions.id })
            : [];
        const documents =
          docs.length > 0
            ? await tx
                .delete(iepSourceDocuments)
                .where(
                  inArray(
                    iepSourceDocuments.id,
                    docs.map((d: any) => d.id),
                  ),
                )
                .returning({ id: iepSourceDocuments.id })
            : [];

        return {
          counts: {
            iep_source_documents: documents.length,
            iep_ingestions: ingestions.length,
            iep_ingestion_items: items.length,
          },
        };
      });
    },

    async export(req: GovernanceSubjectRequest): Promise<ExportResult> {
      if (!db) throw new Error("assessment_lifecycle_store_unavailable");
      const uid = req.subjectId;
      const learnerRows = await db
        .select({ id: learners.id, userId: learners.userId })
        .from(learners)
        .where(
          and(
            or(eq(learners.id, uid), eq(learners.userId, uid)),
            req.tenantId ? eq(learners.tenantId, req.tenantId) : undefined,
          ),
        );
      const learnerIds: string[] = learnerRows.map((r: { id: string }) => r.id);
      if (learnerIds.length === 0) return { counts: {}, bundle: {} };

      const docs = await db
        .select({
          id: iepSourceDocuments.id,
          fileName: iepSourceDocuments.fileName,
          mimeType: iepSourceDocuments.mimeType,
          sizeBytes: iepSourceDocuments.sizeBytes,
          sha256: iepSourceDocuments.sha256,
          scanStatus: iepSourceDocuments.scanStatus,
          extractionStatus: iepSourceDocuments.extractionStatus,
          retentionMode: iepSourceDocuments.retentionMode,
          createdAt: iepSourceDocuments.createdAt,
          deletedAt: iepSourceDocuments.deletedAt,
        })
        .from(iepSourceDocuments)
        .where(and(inArray(iepSourceDocuments.learnerId, learnerIds), req.tenantId ? eq(iepSourceDocuments.tenantId, req.tenantId) : undefined));
      const ingestions = await db
        .select()
        .from(iepIngestions)
        .where(and(inArray(iepIngestions.learnerId, learnerIds), req.tenantId ? eq(iepIngestions.tenantId, req.tenantId) : undefined));
      const ingIds: string[] = ingestions.map((r: { id: string }) => r.id);
      const items =
        ingIds.length > 0
          ? await db
              .select()
              .from(iepIngestionItems)
              .where(inArray(iepIngestionItems.ingestionId, ingIds))
          : [];

      return {
        counts: {
          iep_source_documents: docs.length,
          iep_ingestions: ingestions.length,
          iep_ingestion_items: items.length,
        },
        bundle: {
          iep_source_documents: docs, // metadata only — never source bytes
          iep_ingestions: ingestions,
          iep_ingestion_items: items,
        },
      };
    },
  });
}
