import type { FastifyInstance } from "fastify";
import { registerGovernanceSubscriber } from "@aivo/enterprise-core";
import {
  deleteFamilyErasureRows,
  fenceFamilyPrivateWrites,
  withFamilyErasureScope,
  type Database,
} from "@aivo/db";
import { sql } from "drizzle-orm";

/** Owner of the private drafts and pre-plan family work. School plans, requests
 * shared into those plans and signed decisions remain with the school. Raw
 * uploaded documents and attachments are erased by assessment-svc. */
export function registerFamilyIepErasure(app: FastifyInstance, db: Database) {
  registerGovernanceSubscriber(app, {
    service: "iep-svc",
    erase: (request) =>
      withFamilyErasureScope(db, request, async (tx, scope) => {
        await fenceFamilyPrivateWrites(tx, scope);
        const tenant = sql`tenant_id=${scope.tenantId}::uuid`;
        const counts: Record<string, number> = {};
        if (!scope.learnerAliases.length) {
          counts.sped_family_drafts = await deleteFamilyErasureRows(
            tx,
            "sped_family_drafts",
            sql`${tenant} AND owner_person_id=${scope.subjectId}::uuid`,
          );
          return { counts };
        }
        const ids = sql.join(
          scope.learnerAliases.map((id) => sql`${id}::uuid`),
          sql`, `,
        );
        const child = sql`learner_id IN (${ids})`;
        counts.sped_family_drafts = await deleteFamilyErasureRows(
          tx,
          "sped_family_drafts",
          sql`${tenant} AND ${child}`,
        );
        const privateSessions = sql`${tenant} AND ${child} AND plan_id IS NULL AND audience IN ('parent_guardian','eligible_student')
      AND retention_class='operational_retention'`;
        counts.sped_agent_turns = await deleteFamilyErasureRows(
          tx,
          "sped_agent_turns",
          sql`${tenant} AND ${child}
      AND session_id IN (SELECT id FROM sped_agent_sessions WHERE ${privateSessions}) AND retention_class='operational_retention'`,
        );
        counts.sped_agent_sessions = await deleteFamilyErasureRows(tx, "sped_agent_sessions", privateSessions);
        counts.iep_drafts = await deleteFamilyErasureRows(
          tx,
          "iep_drafts",
          sql`(tenant_id=${scope.tenantId}::uuid OR tenant_id IS NULL)
      AND ${child} AND status='ai_draft' AND reviewed_by_user_id IS NULL AND approved_by_user_id IS NULL`,
        );
        return { counts };
      }),
  });
}
