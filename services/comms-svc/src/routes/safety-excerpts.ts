/**
 * DB-08: the child's words from a safety disclosure are read one excerpt at a
 * time, only by a named designated reporter of the tenant or a platform safety
 * moderator, through `aivo_read_safety_disclosure_excerpt`, which logs every
 * read. Listing returns metadata only, never the words.
 */
import type { FastifyInstance } from "fastify";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { learnerAdultAlertRecipients, withTenantContext, type TenantTransaction } from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import { enforceRateLimitResilient } from "@aivo/rate-limit";
import type { SafetyRetentionRule } from "@aivo/aivo-intelligence-contracts";
import { emitCommsAudit } from "../lib/audit.js";
import { enqueueEmail } from "../lib/email-outbox.js";
import { commsRouteLog } from "../lib/route-log.js";
import { decideFamilySafetyRecordByModerator, destroySchoolSafetyRecord } from "../lib/safety-record-retention.js";

const PARENT_RECORD_REQUEST_RATE = { burst: 5, windowSeconds: 3600 };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class SafetyRecordAuditUnavailable extends Error {}

/**
 * A destruction `aivo_destroy_safety_alert` (or a trigger it fires) refused,
 * as the HTTP answer the custodian screen understands. 42501: the instructing
 * person is not the record's custodian. 23514: the record is still in its
 * kept period, or something else holds it (its context or school is unknown,
 * a privacy erasure is running). Only the message's leading code word is kept:
 * a message can carry a date. Anything else is not a refusal and is rethrown.
 */
export function safetyDestructionRefusal(error: unknown) {
  const cause = ((error as { cause?: unknown })?.cause ?? error) as { code?: unknown; message?: unknown } | null;
  const code = cause?.code;
  if (code !== "42501" && code !== "23514") return null;
  const refusal = /^[a-z_]{1,64}/.exec(typeof cause?.message === "string" ? cause.message : "")?.[0] ?? "unknown";
  if (code === "42501") return { refusal, status: 403, body: { error: "Forbidden" } } as const;
  if (refusal === "safety_destruction_before_keep_until") return { refusal, status: 409, body: { error: "retained" } } as const;
  if (refusal === "safety_destruction_legal_hold") return { refusal, status: 409, body: { error: "legal_hold" } } as const;
  return { refusal, status: 409, body: { error: "refused", code: refusal } } as const;
}

async function caller(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) return void reply.status(401).send({ error: "Missing authorization header" });
  try {
    req.user = await verifyJWT(auth.slice(7));
  } catch {
    return void reply.status(401).send({ error: "Invalid token" });
  }
}

/** The tenant and reader role the caller reads as, or null after replying. */
async function readerScope(db: any, req: any, reply: any, requestedTenant?: string) {
  const user = req.user as { sub: string; role: string; tenantId?: string };
  if (user.role === "PLATFORM_ADMIN") {
    if (!requestedTenant || !UUID_RE.test(requestedTenant)) {
      reply.status(400).send({ error: "tenantId is required", code: "tenant_required" });
      return null;
    }
    // A platform admin reads as safety moderator only while an open, revocable
    // grant names them (0509); checked per request, so a revocation takes
    // effect on the same token.
    const { platformSafetyModeratorGrants } = await import("@aivo/db");
    const [open] = await db.select({ id: platformSafetyModeratorGrants.id }).from(platformSafetyModeratorGrants)
      .where(and(eq(platformSafetyModeratorGrants.userId, user.sub), isNull(platformSafetyModeratorGrants.revokedAt)))
      .limit(1);
    if (!open) {
      reply.status(403).send({ error: "Forbidden", code: "not_safety_moderator" });
      return null;
    }
    return { tenantId: requestedTenant, role: "safety_moderator" as const };
  }
  if (!user.tenantId || !UUID_RE.test(user.tenantId)) {
    reply.status(403).send({ error: "Forbidden", code: "not_designated_reporter" });
    return null;
  }
  const tenantId = user.tenantId;
  const { schoolSafeguardingContacts, users, withTenantContext } = await import("@aivo/db");
  const named = await withTenantContext(db, tenantId, (tx) =>
    tx
      .select({ id: schoolSafeguardingContacts.id })
      .from(schoolSafeguardingContacts)
      .innerJoin(users, and(eq(users.id, schoolSafeguardingContacts.userId), eq(users.tenantId, tenantId)))
      .where(
        and(
          eq(schoolSafeguardingContacts.tenantId, tenantId),
          eq(schoolSafeguardingContacts.userId, user.sub),
          eq(schoolSafeguardingContacts.role, "designated_reporter"),
          isNull(schoolSafeguardingContacts.revokedAt),
          isNull(users.deactivatedAt),
        ),
      )
      .limit(1),
  );
  if (named.length === 0) {
    reply.status(403).send({ error: "Only a named designated reporter can read disclosures", code: "not_designated_reporter" });
    return null;
  }
  return { tenantId, role: "designated_reporter" as const };
}

export function registerSafetyExcerptRoutes(app: FastifyInstance, db: any, rules?: readonly SafetyRetentionRule[]) {
  app.post("/api/comms/safety-records/:alertId/destroy", { preHandler: caller }, async (req: any, reply) => {
    const { sub, tenantId } = req.user as { sub: string; tenantId?: string };
    if (!tenantId || !UUID_RE.test(tenantId) || !UUID_RE.test(sub)) return reply.status(403).send({ error: "Forbidden" });
    const { alertId } = req.params as { alertId: string };
    if (!UUID_RE.test(alertId)) return reply.status(404).send({ error: "Not found" });
    const audit = (tx: TenantTransaction, details: Record<string, unknown>) => emitCommsAudit({
      db: tx, request: req, eventType: "SAFETY_RECORD_DESTRUCTION_REQUESTED", tenantId, userId: sub,
      resourceType: "safety_record", resourceId: alertId, details: { action: "destroy", ...details },
    });
    const attempt = await withTenantContext(db, tenantId, async (tx) => {
      const outcome = await destroySchoolSafetyRecord(tx, {
        tenantId, alertId, officerId: sub, parentNoticeConfirmed: req.body?.parentNoticeConfirmed === true,
      }, rules);
      const logged = await audit(tx, {
        outcome: outcome.status,
        ...(outcome.status === "destroyed" ? { destructionId: outcome.destructionId } : {}),
      });
      if (!logged) throw new SafetyRecordAuditUnavailable();
      return { outcome } as const;
    }).catch((error: unknown) => {
      if (error instanceof SafetyRecordAuditUnavailable) return { auditUnavailable: true } as const;
      const refused = safetyDestructionRefusal(error);
      if (!refused) throw error;
      return { refused } as const;
    });
    if ("auditUnavailable" in attempt) return reply.status(503).send({ error: "Safety audit unavailable" });
    if ("refused" in attempt) {
      // The refused transaction rolled back, with its audit row: record the attempt on its own.
      const { refused } = attempt;
      const logged = await withTenantContext(db, tenantId, (tx) => audit(tx, { outcome: "refused", refusal: refused.refusal }));
      if (!logged) return reply.status(503).send({ error: "Safety audit unavailable" });
      return reply.status(refused.status).send(refused.body);
    }
    const result = attempt.outcome;
    if (result.status === "not_found") return reply.status(404).send({ error: "Not found" });
    if (result.status !== "destroyed") return reply.status(409).send({ error: result.status });
    return reply.header("cache-control", "no-store").send(result);
  });

  app.post("/api/comms/safety-records/:alertId/moderator-decision", { preHandler: caller }, async (req: any, reply) => {
    const user = req.user as { sub: string; role: string };
    if (user.role !== "PLATFORM_ADMIN" || !UUID_RE.test(user.sub)) return reply.status(403).send({ error: "Forbidden", code: "not_safety_moderator" });
    const { alertId } = req.params as { alertId: string };
    const body = (req.body ?? {}) as { tenantId?: string; dsarRequestId?: string; decision?: string; abuseDisclosureDecision?: boolean };
    if (!UUID_RE.test(alertId)) return reply.status(404).send({ error: "Not found" });
    const scope = await readerScope(db, req, reply, body.tenantId);
    if (!scope) return;
    if (scope.role !== "safety_moderator") return reply.status(403).send({ error: "Forbidden", code: "not_safety_moderator" });
    if (!body.dsarRequestId || !UUID_RE.test(body.dsarRequestId) || (body.decision !== "destroy" && body.decision !== "keep")) {
      return reply.status(400).send({ error: "tenantId, dsarRequestId and a destroy or keep decision are required" });
    }
    const tenantId = scope.tenantId;
    const dsarRequestId = body.dsarRequestId;
    const audit = (tx: TenantTransaction, details: Record<string, unknown>) => emitCommsAudit({
      db: tx, request: req, eventType: "SAFETY_RECORD_MODERATOR_DECISION", tenantId, userId: user.sub,
      resourceType: "safety_record", resourceId: alertId, details: { decision: body.decision, dsarRequestId, ...details },
    });
    const { learnerAdultAlerts } = await import("@aivo/db");
    const attempt = await withTenantContext(db, tenantId, async (tx) => {
      const [inTenant] = await tx.select({ id: learnerAdultAlerts.id }).from(learnerAdultAlerts)
        .where(and(eq(learnerAdultAlerts.tenantId, tenantId), eq(learnerAdultAlerts.id, alertId), eq(learnerAdultAlerts.reason, "safety_concern")));
      const outcome = !inTenant
        ? ({ status: "not_found" } as const)
        : await decideFamilySafetyRecordByModerator(tx, {
          tenantId, alertId, moderatorId: user.sub, dsarRequestId, decision: body.decision as "destroy" | "keep",
          abuseDisclosureDecision: body.abuseDisclosureDecision === true,
        });
      const logged = await audit(tx, { outcome: outcome.status, ...(outcome.status === "destroyed" ? { destructionId: outcome.destructionId } : {}) });
      if (!logged) throw new SafetyRecordAuditUnavailable();
      return { outcome } as const;
    }).catch((error: unknown) => {
      if (error instanceof SafetyRecordAuditUnavailable) return { auditUnavailable: true } as const;
      const refused = safetyDestructionRefusal(error);
      if (!refused) throw error;
      return { refused } as const;
    });
    if ("auditUnavailable" in attempt) return reply.status(503).send({ error: "Safety audit unavailable" });
    if ("refused" in attempt) {
      const { refused } = attempt;
      const logged = await withTenantContext(db, tenantId, (tx) => audit(tx, { outcome: "refused", refusal: refused.refusal }));
      if (!logged) return reply.status(503).send({ error: "Safety audit unavailable" });
      return reply.status(refused.status).send(refused.body);
    }
    const result = attempt.outcome;
    if (result.status === "not_found") return reply.status(404).send({ error: "Not found" });
    if (result.status === "identity_not_verified") return reply.status(409).send({ error: result.status, code: "parent_identity_not_verified" });
    if (result.status !== "destroyed" && result.status !== "kept") return reply.status(409).send({ error: result.status });
    return reply.header("cache-control", "no-store").send(result);
  });

  app.post("/api/comms/safety-record-requests", { preHandler: caller }, async (req: any, reply) => {
    const user = req.user as { sub: string; role: string; tenantId?: string };
    if (user.role !== "PARENT" || !user.tenantId || !UUID_RE.test(user.tenantId) || !UUID_RE.test(user.sub)) {
      return reply.status(403).send({ error: "Forbidden" });
    }
    const { learnerId, action } = (req.body ?? {}) as { learnerId?: string; action?: string };
    if (typeof learnerId !== "string" || !UUID_RE.test(learnerId) || (action !== "view" && action !== "destroy")) {
      return reply.status(400).send({ error: "learnerId and a view or destroy action are required" });
    }
    const allowed = await enforceRateLimitResilient(db, {
      scope: "comms.school-record-request", subject: user.sub, ...PARENT_RECORD_REQUEST_RATE,
    }, reply, {
      onDegraded: () => commsRouteLog.logger.warn("School records request limiter degraded to process-local bucket"),
    });
    if (!allowed) return;
    const { classrooms, classroomEnrollments, learners, schoolSafeguardingContacts, schools, users } = await import("@aivo/db");
    const tenantId = user.tenantId;
    const routed = await withTenantContext(db, tenantId, async (tx) => {
      const finish = async (outcome: "queued" | "not_found" | "unavailable") => {
        const logged = await emitCommsAudit({
          db: tx, request: req, eventType: "SAFETY_RECORD_REQUEST_SUBMITTED", tenantId, userId: user.sub,
          resourceType: "learner", resourceId: learnerId, learnerId, details: { action, outcome },
        });
        if (!logged) throw new SafetyRecordAuditUnavailable();
        return outcome;
      };
      const [learner] = await tx.select({ schoolId: learners.schoolId, name: learners.name, email: users.email })
        .from(learners).innerJoin(users, and(eq(users.id, learners.parentId), eq(users.tenantId, tenantId)))
        .where(and(eq(learners.id, learnerId), eq(learners.tenantId, tenantId), eq(learners.parentId, user.sub), isNull(users.deactivatedAt)));
      if (!learner) return finish("not_found");
      const enrolled = learner.schoolId ? [] : await tx.selectDistinct({ id: classrooms.schoolId })
        .from(classroomEnrollments).innerJoin(classrooms, eq(classrooms.id, classroomEnrollments.classroomId))
        .where(and(eq(classroomEnrollments.learnerId, learnerId), eq(classrooms.tenantId, tenantId), isNull(classroomEnrollments.removedAt)))
        .limit(2);
      const schoolId = learner.schoolId ?? (enrolled.length === 1 ? enrolled[0]?.id : null);
      if (!schoolId) return finish("unavailable");
      const [school] = await tx.select({ id: schools.id }).from(schools)
        .where(and(eq(schools.id, schoolId), eq(schools.tenantId, tenantId)));
      if (!school) return finish("unavailable");
      const officers = await tx.selectDistinct({ email: users.email })
        .from(schoolSafeguardingContacts)
        .innerJoin(users, and(eq(users.id, schoolSafeguardingContacts.userId), eq(users.tenantId, tenantId)))
        .where(and(eq(schoolSafeguardingContacts.schoolId, schoolId), eq(schoolSafeguardingContacts.tenantId, tenantId),
          eq(schoolSafeguardingContacts.role, "records_officer"), isNull(schoolSafeguardingContacts.revokedAt), isNull(users.deactivatedAt)));
      const recipients = officers.flatMap(({ email }) => email ? [email] : []);
      if (!recipients.length) return finish("unavailable");
      for (const to of recipients) {
        await enqueueEmail(tx, {
          kind: "raw", to, tenantId, tag: "school-records-request",
          subject: "School records request",
          textBody: `A parent requested to ${action} school records for ${learner.name} (learner ID: ${learnerId}). Review the request as custodian; this notice does not confirm that any record exists.`,
          ...(learner.email ? { replyTo: learner.email } : {}),
        });
      }
      return finish("queued");
    }).catch((error: unknown) => {
      if (error instanceof SafetyRecordAuditUnavailable) return null;
      throw error;
    });
    if (!routed) return reply.status(503).send({ error: "Safety audit unavailable" });
    if (routed === "not_found") return reply.status(404).send({ error: "Learner not found" });
    if (routed === "unavailable") return reply.status(409).send({ error: "School custodian unavailable", code: "school_custodian_unavailable" });
    return reply.header("cache-control", "no-store").status(202).send({ status: "queued", custodian: "school" });
  });

  app.get("/api/comms/safety-excerpts", { preHandler: caller }, async (req: any, reply) => {
    const q = (req.query ?? {}) as { learnerId?: string; tenantId?: string };
    if (!q.learnerId || !UUID_RE.test(q.learnerId)) return reply.status(400).send({ error: "learnerId is required" });
    const scope = await readerScope(db, req, reply, q.tenantId);
    if (!scope) return;
    const { safetyDisclosureExcerpts, withTenantContext } = await import("@aivo/db");
    const rows = await withTenantContext(db, scope.tenantId, (tx) =>
      tx
        .select({
          id: safetyDisclosureExcerpts.id,
          alertId: safetyDisclosureExcerpts.alertId,
          safetyCategory: safetyDisclosureExcerpts.safetyCategory,
          sourceSurface: safetyDisclosureExcerpts.sourceSurface,
          capturedAt: safetyDisclosureExcerpts.capturedAt,
        })
        .from(safetyDisclosureExcerpts)
        .where(and(eq(safetyDisclosureExcerpts.tenantId, scope.tenantId),
          eq(safetyDisclosureExcerpts.learnerId, q.learnerId!),
          scope.role === "designated_reporter"
            ? inArray(safetyDisclosureExcerpts.alertId, addressedAlerts(tx, scope.tenantId, req.user.sub))
            : undefined))
        .orderBy(desc(safetyDisclosureExcerpts.capturedAt))
        .limit(100),
    );
    const logged = await emitCommsAudit({
      db, request: req, eventType: "SAFETY_EXCERPT_LIST_READ", tenantId: scope.tenantId,
      userId: req.user.sub, learnerId: q.learnerId, details: { readAs: scope.role },
    });
    if (!logged) return reply.status(503).send({ error: "Safety access log unavailable" });
    reply.header("cache-control", "no-store");
    return { excerpts: rows };
  });

  app.post("/api/comms/safety-excerpts/:excerptId/read", { preHandler: caller }, async (req: any, reply) => {
    const { excerptId } = req.params as { excerptId: string };
    if (!UUID_RE.test(excerptId)) return reply.status(404).send({ error: "Not found" });
    const scope = await readerScope(db, req, reply, (req.body as any)?.tenantId);
    if (!scope) return;
    const { safetyDisclosureExcerpts, withTenantContext } = await import("@aivo/db");
    try {
      const result = await withTenantContext(db, scope.tenantId, async (tx) => {
        if (scope.role === "designated_reporter") {
          const [addressed] = await tx.select({ id: safetyDisclosureExcerpts.id }).from(safetyDisclosureExcerpts)
            .where(and(eq(safetyDisclosureExcerpts.id, excerptId), eq(safetyDisclosureExcerpts.tenantId, scope.tenantId),
              inArray(safetyDisclosureExcerpts.alertId, addressedAlerts(tx, scope.tenantId, req.user.sub))));
          if (!addressed) return null;
        }
        return tx.execute<{ excerpt: string }>(sql`select public.aivo_read_safety_disclosure_excerpt(${excerptId}::uuid, ${req.user.sub}::uuid, ${scope.role}) as excerpt`);
      });
      if (!result) return reply.status(404).send({ error: "Not found" });
      const row = result[0];
      await emitCommsAudit({ db, request: req, eventType: "SAFETY_EXCERPT_READ", tenantId: scope.tenantId, userId: req.user.sub, resourceId: excerptId, details: { readAs: scope.role } });
      reply.header("cache-control", "no-store");
      return { id: excerptId, excerpt: row?.excerpt ?? null, readAs: scope.role };
    } catch (err: any) {
      const code = err?.code ?? err?.cause?.code;
      if (code === "P0002") return reply.status(404).send({ error: "Not found" });
      // 0511: the database also refuses a moderator whose grant was revoked
      // after readerScope checked it.
      if (code === "42501") {
        return reply.status(403).send({
          error: "Forbidden",
          code: scope.role === "safety_moderator" ? "not_safety_moderator" : "not_designated_reporter",
        });
      }
      throw err;
    }
  });
}

function addressedAlerts(tx: TenantTransaction, tenantId: string, userId: string) {
  return tx.select({ id: learnerAdultAlertRecipients.alertId }).from(learnerAdultAlertRecipients)
    .where(and(eq(learnerAdultAlertRecipients.tenantId, tenantId), eq(learnerAdultAlertRecipients.userId, userId),
      eq(learnerAdultAlertRecipients.role, "designated_reporter")));
}
