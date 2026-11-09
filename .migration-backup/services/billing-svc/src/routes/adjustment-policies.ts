import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { appendAudit, auditEvents } from "@aivo/db";
import {
  validAdjustmentPolicy,
  PROPOSED_ADJUSTMENT_POLICY,
  reconcileBillingAdjustment,
} from "../lib/adjustment-policy.js";
import { getStripe } from "../lib/stripe.js";

const rows = (r: any): any[] => (Array.isArray(r) ? r : r.rows);
const uuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
export function registerAdjustmentPolicyRoutes(
  app: FastifyInstance,
  db: any,
  authenticate: any,
  stepUp: any,
) {
  async function operator(request: any, reply: any, write = false) {
    const user = await authenticate(request, reply);
    if (!user) return null;
    if (user.imp || String(user.role).toUpperCase() !== "PLATFORM_ADMIN") {
      reply.code(403).send({ error: "forbidden" });
      return null;
    }
    if (write && !(await stepUp(user, request, reply, true))) return null;
    const current = rows(
      await db.execute(
        sql`SELECT 1 FROM users WHERE id=${user.sub}::uuid AND role='PLATFORM_ADMIN' AND deactivated_at IS NULL`,
      ),
    );
    if (!current.length) {
      reply.code(403).send({ error: "operator_access_revoked" });
      return null;
    }
    return user;
  }
  app.get("/api/billing/admin/adjustment-policies", async (request, reply) => {
    if (!(await operator(request, reply))) return;
    return {
      proposedDefault: PROPOSED_ADJUSTMENT_POLICY,
      policies: rows(
        await db.execute(
          sql`SELECT * FROM billing_adjustment_policies ORDER BY created_at DESC LIMIT 50`,
        ),
      ),
    };
  });
  app.post<{ Body: { version: string; policy: unknown } }>(
    "/api/billing/admin/adjustment-policies",
    async (request, reply) => {
      const user = await operator(request, reply, true);
      if (!user) return;
      if (
        !/^[a-zA-Z0-9_.-]{3,80}$/.test(request.body?.version ?? "") ||
        !validAdjustmentPolicy(request.body?.policy)
      )
        return reply.code(400).send({ error: "invalid_adjustment_policy" });
      try {
        return await db.transaction(async (tx: any) => {
          const record = rows(
            await tx.execute(
              sql`INSERT INTO billing_adjustment_policies(version,policy_json,status,proposed_by) VALUES(${request.body.version},${JSON.stringify(request.body.policy)}::jsonb,'draft',${user.sub}::uuid) ON CONFLICT(version) DO NOTHING RETURNING version`,
            ),
          )[0];
          if (!record)
            return reply.code(409).send({ error: "policy_version_exists" });
          await appendAudit(tx, "audit_events", auditEvents, {
            userId: user.sub,
            eventType: "billing.adjustment.policy_proposed",
            resourceType: "adjustment_policy",
            resourceId: record.version,
            details: { version: record.version },
          });
          return reply
            .code(201)
            .send({ version: record.version, status: "draft" });
        });
      } catch {
        return reply.code(503).send({ error: "policy_proposal_unavailable" });
      }
    },
  );
  app.post<{ Params: { version: string } }>(
    "/api/billing/admin/adjustment-policies/:version/approve",
    async (request, reply) => {
      const user = await operator(request, reply, true);
      if (!user) return;
      return db
        .transaction(async (tx: any) => {
          await tx.execute(
            sql`SELECT pg_advisory_xact_lock(hashtext('billing-adjustment-policy'))`,
          );
          const activeOperator = rows(
            await tx.execute(
              sql`SELECT 1 FROM users WHERE id=${user.sub}::uuid AND role='PLATFORM_ADMIN' AND deactivated_at IS NULL FOR SHARE`,
            ),
          );
          if (!activeOperator.length)
            return reply.code(403).send({ error: "operator_access_revoked" });
          const policy = rows(
            await tx.execute(
              sql`SELECT * FROM billing_adjustment_policies WHERE version=${request.params.version} FOR UPDATE`,
            ),
          )[0];
          if (!policy)
            return reply.code(404).send({ error: "policy_not_found" });
          if (policy.proposed_by === user.sub)
            return reply
              .code(403)
              .send({ error: "independent_policy_reviewer_required" });
          if (policy.status !== "draft")
            return reply.code(409).send({ error: "policy_not_draft" });
          await tx.execute(
            sql`UPDATE billing_adjustment_policies SET status='retired' WHERE status='active'`,
          );
          await tx.execute(
            sql`UPDATE billing_adjustment_policies SET status='active',approved_by=${user.sub}::uuid,approved_at=now() WHERE version=${policy.version}`,
          );
          await appendAudit(tx, "audit_events", auditEvents, {
            userId: user.sub,
            eventType: "billing.adjustment.policy_approved",
            resourceType: "adjustment_policy",
            resourceId: policy.version,
            details: {
              version: policy.version,
              proposedBy: policy.proposed_by,
            },
          });
          return { version: policy.version, status: "active" };
        })
        .catch(() =>
          reply.code(503).send({ error: "policy_activation_unavailable" }),
        );
    },
  );
  app.get<{ Querystring: { tenantId?: string } }>(
    "/api/billing/admin/adjustments",
    async (request, reply) => {
      if (!(await operator(request, reply))) return;
      const tenantId = request.query.tenantId;
      if (tenantId && !uuid(tenantId))
        return reply.code(400).send({ error: "invalid_tenant" });
      return {
        cases: rows(
          await db.execute(
            sql`SELECT id,event_id,event_type,event_created,tenant_id,subscription_id,policy_version,status,receipt_json,created_at,updated_at FROM billing_adjustment_cases ${tenantId ? sql`WHERE tenant_id=${tenantId}::uuid` : sql``} ORDER BY created_at DESC LIMIT 100`,
          ),
        ),
      };
    },
  );
  app.post<{ Params: { id: string } }>(
    "/api/billing/admin/adjustments/:id/reconcile",
    async (request, reply) => {
      if (!(await operator(request, reply, true))) return;
      if (!uuid(request.params.id))
        return reply.code(404).send({ error: "case_not_found" });
      const row = rows(
        await db.execute(
          sql`SELECT event_id FROM billing_adjustment_cases WHERE id=${request.params.id}::uuid`,
        ),
      )[0];
      if (!row) return reply.code(404).send({ error: "case_not_found" });
      try {
        return await reconcileBillingAdjustment(
          db,
          await getStripe().events.retrieve(row.event_id),
        );
      } catch {
        return reply.code(503).send({
          error: "adjustment_reconciliation_pending",
          retryable: true,
        });
      }
    },
  );
}
