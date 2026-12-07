/**
 * Codex's CX13 re-check, finding 4 (migration 0510): an abuse disclosure is
 * never destroyed on a timer (D14), so its custodian sees a decision date and
 * decides. The custodian is the school's records officer for a school record
 * and a PLATFORM_ADMIN with an open safety moderator grant (0509) for a family
 * record. The database functions make the final check on custody, the grant,
 * the review date, keep-until and legal holds; these routes only choose the
 * role from the caller and keep the audit trail.
 *
 *   GET  /api/comms/safety-records/decisions                 the caller's decision dates, soonest first
 *   POST /api/comms/safety-records/:alertId/keep              keep it until a review date at most a year away
 *   POST /api/comms/safety-records/:alertId/decision-destroy  a moderator destroys a family abuse disclosure once its date has come
 *
 * Nothing here returns or logs the child's words or name: a record is named
 * by its id.
 */
import type { FastifyInstance } from "fastify";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  learnerAdultAlerts,
  platformSafetyModeratorGrants,
  safetyRecordDecisionTargets,
  safetyRecordKeepDecisions,
  schoolSafeguardingContacts,
  users,
  withTenantContext,
  type TenantTransaction,
} from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import { emitCommsAudit } from "../lib/audit.js";
import { safetyDestructionRefusal } from "./safety-excerpts.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIST_LIMIT = 200;

class DecisionAuditUnavailable extends Error {}

type Custodian =
  | { role: "safety_moderator"; tenantId: string; userId: string }
  | { role: "records_officer"; tenantId: string; userId: string; schoolIds: string[] };

async function caller(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) return void reply.status(401).send({ error: "Missing authorization header" });
  try {
    req.user = await verifyJWT(auth.slice(7));
  } catch {
    return void reply.status(401).send({ error: "Invalid token" });
  }
}

/** The custodian the caller acts as, or null after replying. */
async function custodianScope(db: any, req: any, reply: any, requestedTenant?: string): Promise<Custodian | null> {
  const user = req.user as { sub: string; role: string; tenantId?: string };
  if (!UUID_RE.test(user.sub ?? "")) {
    reply.status(403).send({ error: "Forbidden" });
    return null;
  }
  if (user.role === "PLATFORM_ADMIN") {
    if (!requestedTenant || !UUID_RE.test(requestedTenant)) {
      reply.status(400).send({ error: "tenantId is required", code: "tenant_required" });
      return null;
    }
    const [open] = await db.select({ id: platformSafetyModeratorGrants.id }).from(platformSafetyModeratorGrants)
      .where(and(eq(platformSafetyModeratorGrants.userId, user.sub), isNull(platformSafetyModeratorGrants.revokedAt)))
      .limit(1);
    if (!open) {
      reply.status(403).send({ error: "Forbidden", code: "not_safety_moderator" });
      return null;
    }
    return { role: "safety_moderator", tenantId: requestedTenant, userId: user.sub };
  }
  if (!user.tenantId || !UUID_RE.test(user.tenantId)) {
    reply.status(403).send({ error: "Forbidden", code: "not_records_officer" });
    return null;
  }
  const tenantId = user.tenantId;
  const schools = await withTenantContext(db, tenantId, (tx) =>
    tx.selectDistinct({ schoolId: schoolSafeguardingContacts.schoolId }).from(schoolSafeguardingContacts)
      .innerJoin(users, and(eq(users.id, schoolSafeguardingContacts.userId), eq(users.tenantId, tenantId)))
      .where(and(eq(schoolSafeguardingContacts.tenantId, tenantId), eq(schoolSafeguardingContacts.userId, user.sub),
        eq(schoolSafeguardingContacts.role, "records_officer"), isNull(schoolSafeguardingContacts.revokedAt),
        isNull(users.deactivatedAt))),
  );
  if (schools.length === 0) {
    reply.status(403).send({ error: "Forbidden", code: "not_records_officer" });
    return null;
  }
  return { role: "records_officer", tenantId, userId: user.sub, schoolIds: schools.map((s: { schoolId: string }) => s.schoolId) };
}

/** A refusal from the keep or destroy function, as the answer the custodian screen reads; null if it is not one. */
function decisionRefusal(error: unknown) {
  const cause = ((error as { cause?: unknown })?.cause ?? error) as { code?: unknown; message?: unknown } | null;
  const refusal = /^[a-z_]{1,64}/.exec(typeof cause?.message === "string" ? cause.message : "")?.[0] ?? "unknown";
  if (cause?.code === "P0002") return { refusal, status: 404, body: { error: "Not found" } } as const;
  if (cause?.code === "22023") return { refusal, status: 400, body: { error: "invalid", code: refusal } } as const;
  // The reason's own length check (chk_safety_record_keep_decisions_reason).
  if (cause?.code === "23514" && typeof cause.message === "string" && cause.message.includes("chk_safety_record_keep_decisions_reason")) {
    return { refusal: "reason", status: 400, body: { error: "invalid", code: "reason" } } as const;
  }
  return safetyDestructionRefusal(error);
}

export function registerSafetyRecordDecisionRoutes(app: FastifyInstance, db: any) {
  app.get("/api/comms/safety-records/decisions", { preHandler: caller }, async (req: any, reply) => {
    const { tenantId: requested } = (req.query ?? {}) as { tenantId?: string };
    const scope = await custodianScope(db, req, reply, requested);
    if (!scope) return;
    const items = await withTenantContext(db, scope.tenantId, async (tx: TenantTransaction) => {
      const t = safetyRecordDecisionTargets;
      const rows = await tx.select({
        alertId: t.alertId, serviceContext: t.serviceContext, retentionRuleIds: t.retentionRuleIds,
        ruleDueAt: t.ruleDueAt, decisionDueAt: t.decisionDueAt, escalatedAt: t.escalatedAt, escalationCount: t.escalationCount,
      }).from(t)
        .innerJoin(learnerAdultAlerts, and(eq(learnerAdultAlerts.id, t.alertId), eq(learnerAdultAlerts.tenantId, t.tenantId)))
        .where(and(eq(t.tenantId, scope.tenantId),
          scope.role === "safety_moderator"
            ? eq(t.serviceContext, "family")
            : and(eq(t.serviceContext, "school"), inArray(learnerAdultAlerts.schoolId, scope.schoolIds))))
        .orderBy(asc(t.decisionDueAt), asc(t.alertId))
        .limit(LIST_LIMIT);
      if (rows.length === 0) return [];
      const kept = await tx.select({
        alertId: safetyRecordKeepDecisions.alertId, decidedAt: safetyRecordKeepDecisions.decidedAt,
        reviewAt: safetyRecordKeepDecisions.reviewAt, deciderRole: safetyRecordKeepDecisions.deciderRole,
      }).from(safetyRecordKeepDecisions)
        .where(and(eq(safetyRecordKeepDecisions.tenantId, scope.tenantId), inArray(safetyRecordKeepDecisions.alertId, rows.map((r) => r.alertId))))
        .orderBy(desc(safetyRecordKeepDecisions.decidedAt));
      const now = Date.now();
      return rows.map((r) => {
        const last = kept.find((k) => k.alertId === r.alertId) ?? null;
        return {
          ...r,
          safetyCategory: "abuse_disclosure" as const,
          overdue: r.decisionDueAt.getTime() <= now,
          lastKeep: last && { decidedAt: last.decidedAt, reviewAt: last.reviewAt, deciderRole: last.deciderRole },
        };
      });
    });
    return reply.header("cache-control", "no-store").send({ items });
  });

  app.post("/api/comms/safety-records/:alertId/keep", { preHandler: caller }, async (req: any, reply) => {
    const { alertId } = req.params as { alertId: string };
    const body = (req.body ?? {}) as { tenantId?: string; reason?: unknown; reviewAt?: unknown };
    if (!UUID_RE.test(alertId)) return reply.status(404).send({ error: "Not found" });
    const scope = await custodianScope(db, req, reply, body.tenantId);
    if (!scope) return;
    const reviewAt = typeof body.reviewAt === "string" ? new Date(body.reviewAt) : null;
    if (typeof body.reason !== "string" || !body.reason.trim() || body.reason.trim().length > 500 || !reviewAt || !Number.isFinite(reviewAt.getTime())) {
      return reply.status(400).send({ error: "a reason of 1 to 500 characters and a reviewAt date are required" });
    }
    const reason = body.reason.trim();
    const audit = (tx: TenantTransaction, details: Record<string, unknown>) => emitCommsAudit({
      db: tx, request: req, eventType: "SAFETY_RECORD_KEEP_DECISION", tenantId: scope.tenantId, userId: scope.userId,
      resourceType: "safety_record", resourceId: alertId,
      details: { role: scope.role, reviewAt: reviewAt.toISOString(), reasonLength: reason.length, ...details },
    });
    const attempt = await withTenantContext(db, scope.tenantId, async (tx: TenantTransaction) => {
      const [kept] = await tx.execute<{ id: string }>(sql`
        select public.aivo_keep_abuse_disclosure(${alertId}::uuid, ${scope.userId}::uuid, ${scope.role}, ${reason}, ${reviewAt.toISOString()}::timestamptz) as id`);
      const [target] = await tx.select({ decisionDueAt: safetyRecordDecisionTargets.decisionDueAt }).from(safetyRecordDecisionTargets)
        .where(and(eq(safetyRecordDecisionTargets.tenantId, scope.tenantId), eq(safetyRecordDecisionTargets.alertId, alertId)));
      if (!(await audit(tx, { outcome: "kept", keepDecisionId: kept!.id }))) throw new DecisionAuditUnavailable();
      return { kept: { keepDecisionId: kept!.id, decisionDueAt: target?.decisionDueAt ?? null } } as const;
    }).catch((error: unknown) => {
      if (error instanceof DecisionAuditUnavailable) return { auditUnavailable: true } as const;
      const refused = decisionRefusal(error);
      if (!refused) throw error;
      return { refused } as const;
    });
    if ("auditUnavailable" in attempt) return reply.status(503).send({ error: "Safety audit unavailable" });
    if ("refused" in attempt) {
      const { refused } = attempt;
      const logged = await withTenantContext(db, scope.tenantId, (tx: TenantTransaction) => audit(tx, { outcome: "refused", refusal: refused.refusal }));
      if (!logged) return reply.status(503).send({ error: "Safety audit unavailable" });
      return reply.status(refused.status).send(refused.body);
    }
    return reply.header("cache-control", "no-store").status(201).send({ status: "kept", ...attempt.kept });
  });

  app.post("/api/comms/safety-records/:alertId/decision-destroy", { preHandler: caller }, async (req: any, reply) => {
    const { alertId } = req.params as { alertId: string };
    const body = (req.body ?? {}) as { tenantId?: string };
    if ((req.user as { role?: string }).role !== "PLATFORM_ADMIN") {
      return reply.status(403).send({ error: "Forbidden", code: "not_safety_moderator" });
    }
    if (!UUID_RE.test(alertId)) return reply.status(404).send({ error: "Not found" });
    const scope = await custodianScope(db, req, reply, body.tenantId);
    if (!scope) return;
    const audit = (tx: TenantTransaction, details: Record<string, unknown>) => emitCommsAudit({
      db: tx, request: req, eventType: "SAFETY_RECORD_MODERATOR_DECISION", tenantId: scope.tenantId, userId: scope.userId,
      resourceType: "safety_record", resourceId: alertId, details: { decision: "destroy", basis: "decision_date", ...details },
    });
    const attempt = await withTenantContext(db, scope.tenantId, async (tx: TenantTransaction) => {
      // The moderator names the tenant; the record must be in it. The
      // database function checks the same against app.tenant_id.
      const [inTenant] = await tx.select({ id: learnerAdultAlerts.id }).from(learnerAdultAlerts)
        .where(and(eq(learnerAdultAlerts.tenantId, scope.tenantId), eq(learnerAdultAlerts.id, alertId)));
      if (!inTenant) return { notFound: true } as const;
      const [destroyed] = await tx.execute<{ id: string }>(sql`
        select public.aivo_destroy_abuse_disclosure_at_decision(${alertId}::uuid, ${scope.userId}::uuid) as id`);
      if (!(await audit(tx, { outcome: "destroyed", destructionId: destroyed!.id }))) throw new DecisionAuditUnavailable();
      return { destructionId: destroyed!.id } as const;
    }).catch((error: unknown) => {
      if (error instanceof DecisionAuditUnavailable) return { auditUnavailable: true } as const;
      const refused = decisionRefusal(error);
      if (!refused) throw error;
      return { refused } as const;
    });
    if ("auditUnavailable" in attempt) return reply.status(503).send({ error: "Safety audit unavailable" });
    if ("notFound" in attempt) return reply.status(404).send({ error: "Not found" });
    if ("refused" in attempt) {
      const { refused } = attempt;
      const logged = await withTenantContext(db, scope.tenantId, (tx: TenantTransaction) => audit(tx, { outcome: "refused", refusal: refused.refusal }));
      if (!logged) return reply.status(503).send({ error: "Safety audit unavailable" });
      return reply.status(refused.status).send(refused.body);
    }
    return reply.header("cache-control", "no-store").send({ status: "destroyed", destructionId: attempt.destructionId });
  });
}
