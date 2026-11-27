import type { FastifyInstance } from "fastify";
import {
  registerGovernanceSubscriber,
  type GovernanceHandlers,
  type GovernanceSubjectRequest,
  type EraseResult,
  type ExportResult,
} from "@aivo/enterprise-core";
import { auditEvents, withFamilyErasureScope } from "@aivo/db";
import { and, eq, or, sql } from "drizzle-orm";

interface StoredHashLink {
  prevHash: string | null;
  hash: string | null;
}

/**
 * Verify the stored forward links without recomputing payload hashes. DSAR
 * anonymization intentionally changes actor PII, but must never rewrite the
 * immutable link fields that make deletion/reordering detectable.
 */
export function verifyStoredHashLinks(rows: readonly StoredHashLink[]): boolean {
  for (let index = 1; index < rows.length; index += 1) {
    if ((rows[index]?.prevHash ?? "") !== (rows[index - 1]?.hash ?? "")) return false;
  }
  return true;
}

export function createGovernanceHandlers(db: any): GovernanceHandlers {
  return {
    service: "audit-svc",

    async erase(req: GovernanceSubjectRequest): Promise<EraseResult> {
      if (!db) throw new Error("audit_store_unavailable");
      // The ordinary DSAR endpoint also serves requests outside the family deletion workflow.
      if (req.dsarId && (await db.execute(sql`SELECT 1 FROM family_deletion_subjects
        WHERE dsar_id=${req.dsarId}::uuid LIMIT 1`)).length) {
        return withFamilyErasureScope(db, req, async (tx, scope) => {
          const aliases = scope.learnerAliases.length ? scope.learnerAliases : [scope.subjectId];
          const ids = sql.join(aliases.map(id => sql`${id}::uuid`), sql`, `);
          const refs = sql.join(aliases.map(id => sql`${id}::text`), sql`, `);
          const people = sql`('learner','student','user','account','person','guardian')`;
          // Migration 0005 forbids even in-place actor updates. The canonical /events
          // hash covers its actor and entity. The family receipt contract has no
          // approved per-subject disposition for retained, attributable audit evidence.
          const retained = await tx.execute(sql`SELECT 1 WHERE EXISTS (
            SELECT 1 FROM audit_events WHERE tenant_id=${scope.tenantId}::uuid AND
              (user_id IN (${ids}) OR on_behalf_of_id IN (${ids})
                OR (lower(resource_type) IN ${people} AND resource_id IN (${refs})))
            UNION ALL SELECT 1 FROM audit_events_v2 WHERE tenant_id=${scope.tenantId}::uuid AND
              (actor_id IN (${refs}) OR (lower(entity_type) IN ${people} AND entity_id IN (${refs})))
            UNION ALL SELECT 1 FROM enterprise_audit_events WHERE tenant_id=${scope.tenantId}::uuid AND
              (actor_id IN (${ids}) OR learner_id IN (${ids}) OR (lower(resource_type) IN ${people} AND resource_id IN (${refs})))
            UNION ALL SELECT 1 FROM operation_receipts WHERE tenant_id=${scope.tenantId}::uuid AND
              (actor_id IN (${refs}) OR impersonator_id IN (${refs}) OR (lower(resource_type) IN ${people} AND resource_id IN (${refs})))
            UNION ALL SELECT 1 FROM staff_audit_ledger WHERE envelope->>'tenantId'=${scope.tenantId} AND
              (envelope->>'actorRef' IN (${refs}) OR envelope->>'delegatedRef' IN (${refs}) OR envelope->>'subjectRef' IN (${refs})
                OR (lower(envelope->>'resourceType') IN ${people} AND envelope->>'resourceRef' IN (${refs})))
          )`);
          if (retained.length) throw new Error("attributable_audit_evidence_retained");
          return { counts: {}, anonymizedCounts: { audit_events: 0 } };
        });
      }
      const uid = req.subjectId;
      const actor = and(req.tenantId ? eq(auditEvents.tenantId, req.tenantId) : undefined,
        or(eq(auditEvents.userId, uid), eq(auditEvents.onBehalfOfId, uid)));

      // Rows where this subject appears as actor (userId or onBehalfOfId).
      // We report the affected rows as anonymizedCounts rather than counts
      // because we do NOT delete — the append-only hash chain must be kept.
      const rows = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(auditEvents)
        .where(actor);
      const n = rows[0]?.count ?? 0;

      // ADR 0034 §5: anonymize actor PII in place. The UPDATE nulls the
      // actor identity / network columns WITHOUT touching prevHash / hash,
      // so the forward chain (each row's prevHash still equals the prior
      // row's hash) remains intact and verifiable. Backward content
      // re-verification of these specific rows will now show NULL actors —
      // this is the expected, documented DSAR outcome (see the DSAR
      // runbook), not chain corruption.
      if (n > 0) {
        await db
          .update(auditEvents)
          .set({ userId: null, onBehalfOfId: null, ipAddress: null, userAgent: null })
          .where(actor);
      }

      return { counts: {}, anonymizedCounts: { audit_events: n } };
    },

    async export(req: GovernanceSubjectRequest): Promise<ExportResult> {
      if (!db) return { counts: {}, bundle: {} };
      const uid = req.subjectId;

      const rows = await db
        .select()
        .from(auditEvents)
        .where(or(eq(auditEvents.userId, uid), eq(auditEvents.onBehalfOfId, uid)));

      return {
        counts: { audit_events: rows.length },
        bundle: { audit_events: rows },
      };
    },
  };
}

// The family path refuses confirmation while attributable evidence remains in an
// immutable ledger. The legacy DSAR path retains its separate anonymization contract.
export function registerGovernanceRoutes(app: FastifyInstance, db: any): void {
  registerGovernanceSubscriber(app, createGovernanceHandlers(db));
}
