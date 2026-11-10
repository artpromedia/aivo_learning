/**
 * Cross-domain learning support — learner/adult controls and the live
 * full-topic review ledger.
 *
 *   GET  /api/learning/learners/:learnerId/cross-domain
 *        What may shape this learner's lessons from their other subjects:
 *        whether it is permitted now (consent + controls, reason only — no
 *        consent record details), the active and past declines, the relations
 *        that could currently be offered and the supports they use. No source
 *        answers, no other learner, no diagnosis.
 *   POST /api/learning/learners/:learnerId/cross-domain/controls
 *        { clientRequestId, scope: all|relation|support, target?, reason? }
 *        Decline cross-domain support (everything, one relation or one
 *        support). Idempotent per clientRequestId. The learner may decline
 *        for themselves; guardians, caregivers, teachers and therapists with
 *        an active relationship may decline for the learner.
 *   POST /api/learning/learners/:learnerId/cross-domain/controls/:id/revoke
 *        Withdraw a decline. A learner may withdraw only their own; an
 *        authorized adult may withdraw any. History is kept.
 *   GET  /api/learning/cross-domain/coverage
 *        The live full-topic ledger (platform admin / named service).
 *
 * A decline takes effect at the next prepare; an in-progress lesson keeps
 * the steps it was served (work and cursor are never lost) and its target
 * trial is not recorded once permission is gone.
 */
import type { FastifyInstance } from "fastify";
import { and, desc, eq } from "drizzle-orm";
import { crossDomainSupportControls } from "@aivo/db";
import { SUPPORT_KEYS, relationIsServable } from "@aivo/pedagogy";
import { CLIENT_KEY_RE, UUID_RE, callerOf, refuse, requireLearnerRelationshipAccess } from "../lib/learning-experience.js";
import { emitLessonAudit } from "../lib/audit.js";
import { crossDomainCoverage, crossDomainPermission, effectiveRelations } from "../services/cross-domain-support.js";
import type { LearnerRelationship } from "@aivo/db";

const CONTRACT = "cross-domain-controls/v1";
const READ: readonly LearnerRelationship[] = ["self", "guardian", "caregiver", "teacher", "therapist", "case_manager", "sped_lead"];
const DECIDE: readonly LearnerRelationship[] = ["self", "guardian", "caregiver", "teacher", "therapist"];

function controlView(r: Record<string, any>) {
  return {
    id: r.id,
    scope: r.scope,
    target: r.target ?? null,
    reason: r.reason ?? null,
    decidedBy: r.actorRelationship,
    createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
    revokedAt: r.revokedAt ? (r.revokedAt instanceof Date ? r.revokedAt.toISOString() : r.revokedAt) : null,
  };
}

export function registerCrossDomainRoutes(app: FastifyInstance, db: any): void {
  app.get<{ Params: { learnerId: string } }>("/api/learning/learners/:learnerId/cross-domain", async (request, reply) => {
    const scope = await requireLearnerRelationshipAccess(db, request, reply, request.params.learnerId, READ);
    if (!scope) return;
    const now = new Date();
    const [permission, relations, rows] = await Promise.all([
      crossDomainPermission(db, { tenantId: scope.tenantId, learnerId: scope.learnerId }, now),
      effectiveRelations(db),
      db
        .select()
        .from(crossDomainSupportControls)
        .where(and(eq(crossDomainSupportControls.tenantId, scope.tenantId), eq(crossDomainSupportControls.learnerId, scope.learnerId)))
        .orderBy(desc(crossDomainSupportControls.createdAt)),
    ]);
    const servable = relations.filter((r) => relationIsServable(r, now));
    return {
      contract: CONTRACT,
      permitted: permission.permitted,
      reason: permission.reason,
      controls: rows.map(controlView),
      offerable: {
        relations: servable.map((r) => ({ id: r.id, kind: r.kind, sourceSubject: r.source.subject, targetSubject: r.target.subject, title: r.bridge?.title ?? null, supports: r.supports })),
        presentationSupports: ["read_aloud", "chunking"],
      },
      // Plain framing for every adult view.
      note: "Support from another subject only changes how a lesson is presented or adds a short bridge. It never gives credit, never blocks a lesson and never changes a learner's level.",
    };
  });

  app.post<{ Params: { learnerId: string } }>("/api/learning/learners/:learnerId/cross-domain/controls", async (request, reply) => {
    const scope = await requireLearnerRelationshipAccess(db, request, reply, request.params.learnerId, DECIDE);
    if (!scope) return;
    const b = (request.body ?? {}) as Record<string, any>;
    const fields: string[] = [];
    if (!CLIENT_KEY_RE.test(String(b.clientRequestId ?? ""))) fields.push("clientRequestId");
    if (!["all", "relation", "support"].includes(b.scope)) fields.push("scope");
    if (b.reason !== undefined && b.reason !== null && (typeof b.reason !== "string" || b.reason.length > 500)) fields.push("reason");
    let target: string | null = null;
    if (b.scope === "relation") {
      const known = (await effectiveRelations(db)).some((r) => r.id === b.target);
      if (typeof b.target !== "string" || !known) fields.push("target");
      else target = b.target;
    } else if (b.scope === "support") {
      if (!(SUPPORT_KEYS as readonly string[]).includes(b.target)) fields.push("target");
      else target = b.target;
    } else if (b.target !== undefined && b.target !== null) fields.push("target");
    if (fields.length) return refuse(reply, 400, "invalid_control", "some fields are missing or invalid", { fields });

    const values = {
      tenantId: scope.tenantId,
      learnerId: scope.learnerId,
      scope: b.scope,
      target,
      decision: "decline",
      reason: typeof b.reason === "string" ? b.reason.trim() || null : null,
      actorUserId: scope.caller.sub,
      actorRelationship: scope.relationship,
      clientRequestId: b.clientRequestId,
    };
    const inserted = await db.insert(crossDomainSupportControls).values(values).onConflictDoNothing().returning();
    let row = inserted[0];
    if (!row) {
      [row] = await db
        .select()
        .from(crossDomainSupportControls)
        .where(and(eq(crossDomainSupportControls.learnerId, scope.learnerId), eq(crossDomainSupportControls.clientRequestId, b.clientRequestId)))
        .limit(1);
      if (row.scope !== values.scope || (row.target ?? null) !== target) return refuse(reply, 409, "idempotency_key_conflict", "this request id was used for a different decision");
      return reply.code(200).send({ contract: CONTRACT, replayed: true, control: controlView(row) });
    }
    await emitLessonAudit({
      db, request, eventType: "CROSS_DOMAIN_SUPPORT_DECLINED", tenantId: scope.tenantId, learnerId: scope.learnerId,
      resourceType: "cross_domain_support_control", resourceId: row.id, details: { scope: row.scope, target: row.target, by: scope.relationship },
    });
    return reply.code(201).send({ contract: CONTRACT, replayed: false, control: controlView(row) });
  });

  app.post<{ Params: { learnerId: string; id: string } }>("/api/learning/learners/:learnerId/cross-domain/controls/:id/revoke", async (request, reply) => {
    const scope = await requireLearnerRelationshipAccess(db, request, reply, request.params.learnerId, DECIDE);
    if (!scope) return;
    if (!UUID_RE.test(request.params.id)) return refuse(reply, 400, "invalid_control_id", "control id must be a uuid");
    const [row] = await db
      .select()
      .from(crossDomainSupportControls)
      .where(and(eq(crossDomainSupportControls.id, request.params.id), eq(crossDomainSupportControls.learnerId, scope.learnerId), eq(crossDomainSupportControls.tenantId, scope.tenantId)))
      .limit(1);
    if (!row) return refuse(reply, 404, "control_not_found", "no such decision for this learner");
    if (scope.relationship === "self" && row.actorUserId !== scope.caller.sub) return refuse(reply, 403, "not_your_decision", "an adult made this decision; ask them to change it");
    if (row.revokedAt) return { contract: CONTRACT, replayed: true, control: controlView(row) };
    const [updated] = await db
      .update(crossDomainSupportControls)
      .set({ revokedAt: new Date(), revokedByUserId: scope.caller.sub })
      .where(eq(crossDomainSupportControls.id, row.id))
      .returning();
    await emitLessonAudit({
      db, request, eventType: "CROSS_DOMAIN_SUPPORT_DECLINE_REVOKED", tenantId: scope.tenantId, learnerId: scope.learnerId,
      resourceType: "cross_domain_support_control", resourceId: row.id, details: { scope: row.scope, target: row.target, by: scope.relationship },
    });
    return { contract: CONTRACT, replayed: false, control: controlView(updated) };
  });

  app.get("/api/learning/cross-domain/coverage", async (request, reply) => {
    const caller = callerOf(request);
    if (!caller) return refuse(reply, 401, "authentication_required", "sign in to continue");
    if (!(caller.role === "PLATFORM_ADMIN" || (caller.isService && caller.serviceName))) return refuse(reply, 403, "platform_admin_required", "the review ledger is an operator view");
    return { contract: CONTRACT, coverage: await crossDomainCoverage(db) };
  });
}
