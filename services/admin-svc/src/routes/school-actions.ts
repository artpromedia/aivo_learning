/**
 * School console ACTIONS (Round 2 of the customer-admin redesign) — the two
 * work-queue mutations the dashboard could not render before because no
 * backing endpoint existed. Both are tenant-pinned (the school IS a tenant),
 * verify the claimed condition against the real rows before acting, append a
 * hash-chained audit record with the school tenantId, and answer with a
 * server read-back — never an optimistic echo.
 *
 *   POST /admin/schools/:schoolId/iep/:learnerId/escalate
 *     SPED_LEAD | SCHOOL_ADMIN. Verifies the learner is under a FINALISED
 *     IEP with a real review date, then writes one durable, deduped
 *     notification_tasks row per active school admin — the same task-center
 *     the topbar bell reads (comms-svc BD-12). Escalating the same deadline
 *     twice while the first task is still open dedupes, and says so.
 *
 *   POST /admin/schools/:schoolId/consent/:learnerId/resend
 *     SCHOOL_ADMIN | SPED_LEAD. Verifies the learner still HAS a consent gap
 *     (no active consent record for the learner's user), then asks comms-svc
 *     to create the parent's in-app notification (+push mirror). Honest
 *     failure: 503 when comms is unconfigured, 502 when it refuses; a resend
 *     within 24h of the last audited one is refused 409 — the hash-chained
 *     audit trail is the rate-limit's source of truth.
 *
 * PLATFORM_ADMIN is deliberately ABSENT (redesign P0-4): these are CUSTOMER
 * mutations. Platform operators enter only through audited impersonation,
 * whose token carries the customer role + tenant + impersonatedBy.
 */
import type { FastifyInstance } from "fastify";
import { and, eq, gte, isNull, desc } from "drizzle-orm";
import {
  adminAuditLog,
  appendAudit,
  consentRecords,
  iepProfiles,
  learners,
} from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import { notifyTenantAdmins } from "../lib/admin-notify.js";

const ALLOWED_ROLES = new Set(["SCHOOL_ADMIN", "SPED_LEAD"]);

const IS_PROD = process.env.NODE_ENV === "production";
const RESEND_COOLDOWN_MS = 24 * 60 * 60 * 1000;

interface Actor {
  sub: string;
  role: string;
  tenantId: string;
  email?: string;
  impersonatedBy?: string;
}

/** Same tenant-pin contract as school-overview.ts: token tenant === :schoolId. */
async function requireSchoolActor(req: any, reply: any, schoolId: string): Promise<Actor | null> {
  const auth = req.headers.authorization as string | undefined;
  if (!auth?.startsWith("Bearer ")) {
    reply.code(401).send({ error: "missing_bearer_token" });
    return null;
  }
  try {
    const payload = (await verifyJWT(auth.slice(7).trim())) as Actor;
    if (!ALLOWED_ROLES.has(payload.role)) {
      reply.code(403).send({ error: "forbidden", required_roles: [...ALLOWED_ROLES] });
      return null;
    }
    if (payload.tenantId !== schoolId) {
      reply.code(403).send({ error: "forbidden_cross_tenant" });
      return null;
    }
    return payload;
  } catch {
    reply.code(401).send({ error: "invalid_token" });
    return null;
  }
}

/** Hash-chained audit append; impersonation maps to actor + onBehalfOf. */
async function auditSchoolAction(
  db: any,
  actor: Actor,
  action: string,
  resource: { type: string; id: string },
  details: Record<string, unknown>,
): Promise<void> {
  await appendAudit(db, "admin_audit_log", adminAuditLog, {
    action,
    actorId: actor.impersonatedBy || actor.sub,
    actorEmail: actor.email || "",
    actorRole: actor.role,
    onBehalfOfId: actor.impersonatedBy ? actor.sub : null,
    resourceType: resource.type,
    resourceId: resource.id,
    details,
    ipAddress: null,
    userAgent: null,
    tenantId: actor.tenantId,
  });
}

export function registerSchoolActionRoutes(app: FastifyInstance, db: any): void {
  // ------------------------------------------------------------------
  // POST /admin/schools/:schoolId/iep/:learnerId/escalate
  // ------------------------------------------------------------------
  app.post<{ Params: { schoolId: string; learnerId: string }; Body: { note?: string } }>(
    "/admin/schools/:schoolId/iep/:learnerId/escalate",
    async (req, reply) => {
      const { schoolId, learnerId } = req.params;
      const actor = await requireSchoolActor(req, reply, schoolId);
      if (!actor) return;
      if (!db) return reply.code(503).send({ error: "database_unavailable" });

      const note = typeof req.body?.note === "string" ? req.body.note.slice(0, 500) : null;

      // The deadline must be REAL: a finalised IEP for a learner of this
      // school, carrying a review date. Escalation of anything else is a 404
      // — the dashboard never fabricates an escalatable row.
      const [profile] = await db
        .select({
          learnerId: iepProfiles.learnerId,
          learnerName: learners.name,
          reviewDate: iepProfiles.reviewDate,
        })
        .from(iepProfiles)
        .innerJoin(learners, eq(iepProfiles.learnerId, learners.id))
        .where(
          and(
            eq(learners.id, learnerId),
            eq(learners.tenantId, schoolId),
            eq(iepProfiles.lifecycleState, "finalised"),
          ),
        )
        .limit(1);
      if (!profile || !profile.reviewDate) {
        return reply.code(404).send({ error: "no_escalatable_iep_deadline" });
      }

      const reviewDay = new Date(profile.reviewDate).toISOString().slice(0, 10);
      const escalatedBy = actor.email || actor.sub;
      const result = await notifyTenantAdmins(db, {
        tenantId: schoolId,
        roles: ["SCHOOL_ADMIN"],
        kind: "iep_deadline_escalated",
        title: `IEP review deadline escalated: ${profile.learnerName}`,
        body:
          `${profile.learnerName}'s IEP review is due ${reviewDay}. ` +
          `Escalated by ${escalatedBy}.` +
          (note ? ` Note: ${note}` : ""),
        path: "/admin/school/sped",
        learnerId,
        priority: "high",
        dedupeKey: `iep_deadline_escalated:${learnerId}:${reviewDay}`,
      });
      if (result.recipients === 0) {
        // Nothing durable would exist — refuse rather than pretend.
        return reply.code(422).send({ error: "no_school_admin_recipients" });
      }

      await auditSchoolAction(db, actor, "iep_deadline_escalated", { type: "iep_profile", id: learnerId }, {
        schoolId,
        reviewDate: reviewDay,
        note,
        notified: result.notified.map((n) => n.userId),
        deduped: result.deduped,
      });

      return {
        escalated: result.notified.length > 0,
        alreadyEscalated: result.notified.length === 0 && result.deduped > 0,
        learnerId,
        reviewDate: reviewDay,
        notified: result.notified,
        deduped: result.deduped,
      };
    },
  );

  // ------------------------------------------------------------------
  // POST /admin/schools/:schoolId/consent/:learnerId/resend
  // ------------------------------------------------------------------
  app.post<{ Params: { schoolId: string; learnerId: string } }>(
    "/admin/schools/:schoolId/consent/:learnerId/resend",
    async (req, reply) => {
      const { schoolId, learnerId } = req.params;
      const actor = await requireSchoolActor(req, reply, schoolId);
      if (!actor) return;
      if (!db) return reply.code(503).send({ error: "database_unavailable" });

      const [learner] = await db
        .select({ id: learners.id, name: learners.name, userId: learners.userId, parentId: learners.parentId })
        .from(learners)
        .where(and(eq(learners.id, learnerId), eq(learners.tenantId, schoolId)))
        .limit(1);
      if (!learner) return reply.code(404).send({ error: "learner_not_found" });
      if (!learner.parentId) return reply.code(422).send({ error: "no_parent_on_record" });

      // The gap must still be REAL: an active (unrevoked) consent record for
      // the learner's user closes it, and a reminder then has no basis.
      if (learner.userId) {
        const [active] = await db
          .select({ id: consentRecords.id })
          .from(consentRecords)
          .where(and(eq(consentRecords.childId, learner.userId), isNull(consentRecords.revokedAt)))
          .limit(1);
        if (active) return reply.code(409).send({ error: "consent_already_active" });
      }

      // Rate limit from the audit trail (24h per learner), so the limit
      // survives restarts and is itself tamper-evident.
      const cutoff = new Date(Date.now() - RESEND_COOLDOWN_MS);
      const [recent] = await db
        .select({ createdAt: adminAuditLog.createdAt })
        .from(adminAuditLog)
        .where(
          and(
            eq(adminAuditLog.action, "consent_request_resent"),
            eq(adminAuditLog.tenantId, schoolId),
            eq(adminAuditLog.resourceId, learnerId),
            gte(adminAuditLog.createdAt, cutoff),
          ),
        )
        .orderBy(desc(adminAuditLog.createdAt))
        .limit(1);
      if (recent) {
        return reply.code(409).send({
          error: "resend_rate_limited",
          lastSentAt: recent.createdAt,
          retryAfterMs: RESEND_COOLDOWN_MS - (Date.now() - new Date(recent.createdAt).getTime()),
        });
      }

      // Real delivery through comms-svc (durable parent in-app row + push
      // mirror). Unconfigured/unreachable comms is an HONEST failure — the
      // console shows it; nothing pretends a reminder went out.
      const commsUrl = process.env.COMMS_SVC_URL || (IS_PROD ? "" : "http://localhost:3010");
      const internalKey =
        process.env.INTERNAL_SERVICE_TOKEN ||
        process.env.INTERNAL_SERVICE_KEY ||
        (IS_PROD ? "" : "aivo-internal-dev-key");
      if (!commsUrl || !internalKey) {
        return reply.code(503).send({ error: "comms_unconfigured" });
      }
      let commsNotificationId: string | null = null;
      try {
        const res = await fetch(`${commsUrl}/api/comms/internal/in-app-notify`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-internal-key": internalKey },
          body: JSON.stringify({
            parentId: learner.parentId,
            learnerId,
            category: "consent",
            template: "consent_request",
            title: `Consent needed for ${learner.name}`,
            body:
              `${learner.name}'s school needs your consent on file before services can proceed. ` +
              "Please review and grant consent in your parent portal.",
            link: "/parent",
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) {
          return reply.code(502).send({ error: "comms_refused", upstreamStatus: res.status });
        }
        const payload = (await res.json().catch(() => null)) as { id?: string } | null;
        commsNotificationId = payload?.id ?? null;
      } catch {
        return reply.code(502).send({ error: "comms_unreachable" });
      }

      await auditSchoolAction(db, actor, "consent_request_resent", { type: "consent_request", id: learnerId }, {
        schoolId,
        parentId: learner.parentId,
        commsNotificationId,
      });

      return {
        sent: true,
        learnerId,
        parentId: learner.parentId,
        notificationId: commsNotificationId,
        sentAt: new Date().toISOString(),
      };
    },
  );
}
