import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { appendAudit, auditEvents } from "@aivo/db";
import { actorOf } from "./context.js";

const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
const rows = (r: any) => (Array.isArray(r) ? r : r.rows);
const shape = (row: any) =>
  row
    ? {
        id: row.id,
        scope: row.scope,
        learnerId: row.learner_id,
        status: row.status,
        requestedAt: new Date(row.requested_at).toISOString(),
        eligibleAt: new Date(new Date(row.requested_at).getTime() + 30 * 86400000).toISOString(),
        cancelledAt: row.cancelled_at ? new Date(row.cancelled_at).toISOString() : null,
        receipt: row.receipt ?? null,
        progressCode: row.progress_code ?? null,
        reason: row.reason ?? null,
        stores: row.billing_receipt?.stores ?? [],
      }
    : null;

/** Self-service requests run on the platform database, where the worker and ownership records live. */
export function registerFamilyDeletion(app: FastifyInstance, db: any) {
  const common = "/api/governance/family-deletion";
  app.route<{ Params: { learnerId?: string }; Body: { confirmation?: string; reason?: string } }>({
    method: ["POST", "GET", "DELETE"],
    url: common + "/:learnerId?",
    async handler(req, reply) {
      const { actorId, tenantId, actorRole } = actorOf(req);
      if (!db) return reply.code(503).send({ error: "privacy_storage_unavailable" });
      if (!actorId || !tenantId || !UUID.test(actorId) || !UUID.test(tenantId))
        return reply.code(403).send({ error: "account_owner_required" });
      const learnerId = req.params.learnerId;
      const list = learnerId === "learners";
      if (list && req.method !== "GET") return reply.code(405).send({ error: "method_not_allowed" });
      if (learnerId && !list && !UUID.test(learnerId))
        return reply.code(400).send({ error: "invalid_learner" });
      if (learnerId && actorRole !== "parent") return reply.code(403).send({ error: "parent_required" });
      if (!actorRole || ["learner", "service"].includes(actorRole))
        return reply.code(403).send({ error: "account_owner_required" });
      if (req.method === "POST" && learnerId && req.body?.confirmation !== "DELETE")
        return reply.code(400).send({ error: "confirmation_required" });
      if (
        req.body?.reason != null &&
        (typeof req.body.reason !== "string" || req.body.reason.length > 500)
      )
        return reply.code(400).send({ error: "invalid_reason" });
      return db.transaction(async (tx: any) => {
        await tx.execute(sql`SELECT set_config('app.tenant_id',${tenantId},true)`);
        const owned = sql`tenant_id=${tenantId}::uuid AND user_id=${actorId}::uuid`;
        if (list)
          return rows(
            await tx.execute(
              sql`SELECT * FROM account_deletion_requests WHERE ${owned} AND scope='learner' ORDER BY requested_at DESC`,
            ),
          ).map(shape);
        const scope = learnerId ? "learner" : "account";
        const scoped = sql`${owned} AND scope=${scope} AND learner_id IS NOT DISTINCT FROM ${learnerId ?? null}::uuid`;
        if (req.method === "GET") {
          return shape(
            rows(
              await tx.execute(
                sql`SELECT * FROM account_deletion_requests WHERE ${scoped} ORDER BY requested_at DESC LIMIT 1`,
              ),
            )[0],
          );
        }
        const audit = (action: string, requestId: string) =>
          appendAudit(tx, "audit_events", auditEvents, {
            tenantId,
            userId: actorId,
            eventType: action,
            resourceType: "account_deletion_request",
            resourceId: requestId,
            details: { scope },
          });
        if (req.method === "DELETE") {
          const cancelled = rows(
            await tx.execute(
              sql`UPDATE account_deletion_requests SET status='cancelled',cancelled_at=now(),confirmation_email=NULL WHERE ${scoped} AND status='pending' AND requested_at+interval '30 days'>now() RETURNING *`,
            ),
          )[0];
          if (cancelled) await audit("account_deletion_cancelled", cancelled.id);
          return cancelled
            ? shape(cancelled)
            : reply.code(409).send({ error: "no_cancellable_request" });
        }
        const [owner] = rows(
          await tx.execute(
            sql`SELECT role,email,email_verified FROM users WHERE id=${actorId}::uuid AND tenant_id=${tenantId}::uuid AND deactivated_at IS NULL FOR SHARE`,
          ),
        );
        if (!owner || String(owner.role).toLowerCase() !== actorRole || !owner.email_verified)
          return reply.code(403).send({ error: "verified_account_required" });
        if (learnerId) {
          const target = rows(
            await tx.execute(
              sql`SELECT id FROM learners WHERE id=${learnerId}::uuid AND parent_id=${actorId}::uuid AND tenant_id=${tenantId}::uuid FOR SHARE`,
            ),
          );
          if (!target.length) return reply.code(404).send({ error: "learner_not_found" });
        }
        const [inserted] = rows(
          await tx.execute(
            sql`INSERT INTO account_deletion_requests(tenant_id,user_id,scope,learner_id,confirmation_email,reason) VALUES(${tenantId}::uuid,${actorId}::uuid,${scope},${learnerId ?? null}::uuid,${owner.email},${req.body?.reason?.trim() || null}) ON CONFLICT DO NOTHING RETURNING *`,
          ),
        );
        if (!inserted) {
          const existing = rows(
            await tx.execute(
              sql`SELECT * FROM account_deletion_requests WHERE ${scoped} AND status IN ('pending','held','processing') LIMIT 1`,
            ),
          )[0];
          return existing
            ? { ...shape(existing), alreadyRequested: true }
            : reply.code(409).send({ error: "conflicting_request" });
        }
        if (!learnerId) {
          await tx.execute(
            sql`INSERT INTO family_deletion_subjects(request_id,subject_id,subject_type) VALUES(${inserted.id},${actorId},'user')`,
          );
        }
        if (actorRole === "parent") {
          const target = learnerId ? sql`AND l.id=${learnerId}::uuid` : sql``;
          await tx.execute(sql`INSERT INTO family_deletion_subjects(request_id,subject_id,subject_type,district_id,disposition)
            SELECT ${inserted.id},l.id,'learner',l.district_id,CASE WHEN t.type::text='B2C_FAMILY' THEN 'erase' ELSE 'school_retained' END
            FROM learners l JOIN tenants t ON t.id=l.tenant_id WHERE l.tenant_id=${tenantId}::uuid AND l.parent_id=${actorId}::uuid ${target}`);
        }
        await audit("account_deletion_requested", inserted.id);
        return { ...shape(inserted), alreadyRequested: false };
      });
    },
  });
}
