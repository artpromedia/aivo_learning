// Private read model for the web server, which uses a separate database.
// Callers must bind tenantId and learnerId to their authenticated learner.
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { matchesInternalServiceToken } from "@aivo/security/internal-service-token";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export async function registerDiscoveryServingRoute(app: FastifyInstance) {
  const db = (app as FastifyInstance & { db: ReturnType<typeof import("@aivo/db").createDb> }).db;
  app.get<{ Params: { tenantId: string; learnerId: string } }>(
    "/internal/discovery/serving/:tenantId/:learnerId", async (req, reply) => {
      reply.header("Cache-Control", "private, no-store");
      if (!matchesInternalServiceToken(req.headers["x-service-token"])) return reply.code(403).send();
      const { tenantId, learnerId } = req.params;
      if (!uuid.test(tenantId) || !uuid.test(learnerId)) return reply.code(400).send();
      // The same ID can identify either the learner record or its bound login.
      // An ambiguous match cannot safely select a child's profile.
      const result = await db.execute(sql`
        SELECT l.id, g.managed, g.active_revision_id AS revision,
          run.id AS session, run.phase, v.session_id AS "approvedSession",
          v.approved_at AS "approvedAt",
          CASE WHEN g.active_revision_id IS NOT NULL THEN jsonb_build_object(
            'mastery_levels',b.mastery_levels,'version',b.version) END AS snapshot
        FROM learners l
        CROSS JOIN LATERAL discovery_brain_gate(l.tenant_id,l.id) g
        LEFT JOIN discovery_brain_versions v ON v.revision_id=g.active_revision_id AND v.learner_id=l.id
        LEFT JOIN brain_states b ON b.id=g.brain_id AND b.tenant_id=l.tenant_id AND b.learner_id=l.id
        LEFT JOIN LATERAL (SELECT id,phase FROM discovery_player_runs
          WHERE tenant_id=l.tenant_id AND learner_id=l.id ORDER BY created_at DESC,id DESC LIMIT 1) run ON true
        WHERE l.tenant_id=${tenantId}::uuid AND (l.id=${learnerId}::uuid OR l.user_id=${learnerId}::uuid)
        LIMIT 2`);
      const rows = Array.isArray(result) ? result : (result as { rows: Record<string, unknown>[] }).rows;
      if (rows.length !== 1) return reply.code(404).send();
      const row = rows[0]!;
      if (!row.managed && !row.session) return { kind: "legacy" };
      if (row.revision && row.approvedSession && row.approvedAt && row.snapshot) {
        return { kind: "active", revision: row.revision, session: row.approvedSession,
          approvedAt: row.approvedAt, snapshot: row.snapshot };
      }
      if (row.revision && row.snapshot && !row.approvedSession) {
        // The gate has verified the pre-cutover approved brain and profile
        // revision. It has no generated discovery run to cite.
        return { kind: "active_legacy_revision", revision: row.revision, snapshot: row.snapshot };
      }
      const phase = String(row.phase);
      const stage = ["activity","paused","advance"].includes(phase) ? "resume"
        : phase === "finalizing" ? "finishing" : phase === "review" ? "review"
        : phase === "needs_evidence" ? "needs_evidence" : "access";
      return { kind: "held", stage, session: row.session ?? null };
    });
}
